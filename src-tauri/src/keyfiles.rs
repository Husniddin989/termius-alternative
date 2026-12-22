//! Private key files referenced by hosts (`keyPath`).
//!
//! A key that arrives through sync is stored in the app's private data
//! directory, never in `~/.ssh`. When connecting, the real file at the host's
//! key path wins; the synced copy is used only where that file doesn't exist
//! (e.g. on a phone).

use std::io::Write;
use std::path::{Path, PathBuf};

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;

/// Larger files are not private keys and are not synced.
pub const MAX_KEY_SIZE: u64 = 64 * 1024;

pub fn expand_home(path: &str) -> PathBuf {
    match path.strip_prefix("~/") {
        Some(rest) => std::env::home_dir()
            .map(|home| home.join(rest))
            .unwrap_or_else(|| PathBuf::from(path)),
        None => PathBuf::from(path),
    }
}

/// Where the synced copy of `key_path` lives inside `synced_dir`.
pub fn synced_copy(synced_dir: &Path, key_path: &str) -> PathBuf {
    synced_dir.join(URL_SAFE_NO_PAD.encode(key_path.as_bytes()))
}

/// The file to load for `key_path` on this device.
pub fn resolve(synced_dir: &Path, key_path: &str) -> PathBuf {
    if managed(key_path) {
        return synced_copy(synced_dir, key_path);
    }
    let real = expand_home(key_path);
    if real.exists() {
        return real;
    }
    let copy = synced_copy(synced_dir, key_path);
    if copy.exists() {
        copy
    } else {
        real
    }
}

/// Reads a key file as text, with its modification time in ms. None if it
/// is missing, too large or not text.
pub fn read(path: &Path) -> Option<(String, i64)> {
    let meta = std::fs::metadata(path).ok()?;
    if !meta.is_file() || meta.len() > MAX_KEY_SIZE {
        return None;
    }
    let text = std::fs::read_to_string(path).ok()?;
    let modified = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0);
    Some((text, modified))
}

/// Writes a synced key readable only by this app's user.
pub fn write_private(path: &Path, content: &str) -> anyhow::Result<()> {
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir)?;
    }
    let tmp = path.with_extension(uuid::Uuid::new_v4().to_string());
    let mut options = std::fs::OpenOptions::new();
    options.create_new(true).write(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    let mut file = options.open(&tmp)?;
    let result = file.write_all(content.as_bytes()).and_then(|_| {
        drop(file);
        std::fs::rename(&tmp, path)
    });
    if result.is_err() {
        let _ = std::fs::remove_file(&tmp);
    }
    Ok(result?)
}

pub fn managed(path: &str) -> bool {
    path.strip_prefix("myterm-key:")
        .is_some_and(|id| uuid::Uuid::parse_str(id).is_ok())
}

/// Validate before writing. Preserve the original passphrase protection.
/// Use a new reference on replacement so duplicated hosts keep their key.
pub fn import(dir: &Path, input: &str, passphrase: Option<&str>) -> anyhow::Result<String> {
    anyhow::ensure!(input.len() <= MAX_KEY_SIZE as usize, "Key exceeds 64 KiB");
    let text = format!("{}\n", input.trim().replace("\r\n", "\n"));
    anyhow::ensure!(
        text.starts_with("-----BEGIN ")
            && text.matches("-----BEGIN ").count() == 1
            && text.trim_end().ends_with("PRIVATE KEY-----"),
        "Choose a single private key, not a public key"
    );
    russh::keys::decode_secret_key(&text, passphrase.filter(|s| !s.is_empty()))
        .map_err(|_| anyhow::anyhow!("Unable to read private key. Check its format and passphrase."))?;
    let path = format!("myterm-key:{}", uuid::Uuid::new_v4());
    write_private(&synced_copy(dir, &path), &text)?;
    Ok(path)
}

pub fn remove_unused(dir: &Path, path: Option<&str>, hosts: &[crate::store::Host]) -> anyhow::Result<()> {
    if let Some(key) = path.filter(|p| managed(p)) {
        if !hosts.iter().any(|h| h.key_path.as_deref() == Some(key)) {
            match std::fs::remove_file(synced_copy(dir, key)) {
                Err(e) if e.kind() != std::io::ErrorKind::NotFound => return Err(e.into()),
                _ => {}
            }
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn managed_import_roundtrip() {
        use russh::keys::{ssh_key::LineEnding, Algorithm, PrivateKey};
        let dir = std::env::temp_dir().join(format!("keys-{}", uuid::Uuid::new_v4()));
        assert!(import(&dir, "ssh-ed25519 invalid", None).is_err());
        assert!(import(
            &dir,
            "-----BEGIN OPENSSH PRIVATE KEY-----\ninvalid\n-----END OPENSSH PRIVATE KEY-----",
            None
        )
        .is_err());
        assert!(!dir.exists());
        let key = PrivateKey::random(&mut rand::rng(), Algorithm::Ed25519).unwrap();
        let text = key.to_openssh(LineEnding::LF).unwrap();
        let id = import(&dir, &text, None).unwrap();
        let path = resolve(&dir, &id);
        assert!(managed(&id));
        let loaded = russh::keys::load_secret_key(&path, None).unwrap();
        assert_eq!(key.public_key(), loaded.public_key());
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(std::fs::metadata(&path).unwrap().permissions().mode() & 0o777, 0o600);
        }
        let host = serde_json::from_value(serde_json::json!({
            "id":"copy", "label":"test", "host":"localhost", "port":22,
            "username":"test", "authMethod":"key", "keyPath":id
        }))
        .unwrap();
        remove_unused(&dir, Some(&id), &[host]).unwrap();
        assert!(path.exists());
        remove_unused(&dir, Some(&id), &[]).unwrap();
        assert!(!path.exists());
        std::fs::remove_dir(dir).unwrap();
    }

    #[test]
    fn imported_key_retains_its_passphrase() {
        use russh::keys::{ssh_key::LineEnding, Algorithm, PrivateKey};
        let dir = std::env::temp_dir().join(format!("keys-{}", uuid::Uuid::new_v4()));
        let key = PrivateKey::random(&mut rand::rng(), Algorithm::Ed25519).unwrap();
        let protected = key.encrypt(&mut rand::rng(), "fixture").unwrap();
        let text = protected.to_openssh(LineEnding::LF).unwrap();
        assert!(import(&dir, &text, None).is_err());
        assert!(!dir.exists());
        let id = import(&dir, &text, Some("fixture")).unwrap();
        let path = resolve(&dir, &id);
        assert!(russh::keys::load_secret_key(&path, None).is_err());
        let loaded = russh::keys::load_secret_key(&path, Some("fixture")).unwrap();
        assert_eq!(key.public_key(), loaded.public_key());
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn real_file_wins_over_synced_copy() {
        let dir = std::env::temp_dir().join(format!("keys-{}", uuid::Uuid::new_v4()));
        let real = dir.join("id_test");
        let real_str = real.to_str().unwrap();
        let synced = dir.join("synced");

        // Neither exists: the real path is returned so the error names it.
        assert_eq!(resolve(&synced, real_str), real);

        let copy = synced_copy(&synced, real_str);
        write_private(&copy, "synced key").unwrap();
        assert_eq!(resolve(&synced, real_str), copy);
        assert_eq!(read(&copy).unwrap().0, "synced key");

        std::fs::write(&real, "real key").unwrap();
        assert_eq!(resolve(&synced, real_str), real);
        std::fs::remove_dir_all(dir).unwrap();
    }
}
