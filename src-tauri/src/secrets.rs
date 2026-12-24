//! Host passwords, key passphrases and API keys.
//!
//! Desktop and iOS use the OS keychain (macOS/iOS Keychain, Windows
//! Credential Manager, Secret Service on Linux). Android has no keychain the
//! `keyring` crate can reach, so there secrets go into a file in the app's
//! private data directory, which other apps cannot read.

use std::path::PathBuf;
use std::sync::OnceLock;

static DATA_DIR: OnceLock<PathBuf> = OnceLock::new();

/// Must be called once at startup with the app data directory.
pub fn init(data_dir: PathBuf) {
    let _ = DATA_DIR.set(data_dir);
}

#[cfg(not(target_os = "android"))]
mod store {
    const SERVICE: &str = "termius-alternative";

    #[cfg(any(target_os = "linux", target_os = "freebsd", target_os = "openbsd"))]
    use keyring_core as keyring;

    // Keep the same Secret Service attributes and encrypted DBus transport.
    #[cfg(any(target_os = "linux", target_os = "freebsd", target_os = "openbsd"))]
    fn entry(account: &str) -> keyring::Result<keyring::Entry> {
        let store: std::sync::Arc<keyring::CredentialStore> =
            dbus_secret_service_keyring_store::Store::new()?;
        keyring::Entry::new_in_store(&store, SERVICE, account)
    }

    #[cfg(not(any(target_os = "linux", target_os = "freebsd", target_os = "openbsd")))]
    fn entry(account: &str) -> keyring::Result<keyring::Entry> {
        keyring::Entry::new(SERVICE, account)
    }

    pub fn get(account: &str) -> anyhow::Result<Option<String>> {
        match entry(account)?.get_password() {
            Ok(secret) => Ok(Some(secret)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(e) => Err(e.into()),
        }
    }

    pub fn set(account: &str, secret: &str) -> anyhow::Result<()> {
        Ok(entry(account)?.set_password(secret)?)
    }

    pub fn delete(account: &str) -> anyhow::Result<()> {
        match entry(account)?.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(e) => Err(e.into()),
        }
    }
}

#[cfg(any(target_os = "android", test))]
mod file_store {
    use std::collections::BTreeMap;
    use std::path::Path;

    type Secrets = BTreeMap<String, String>;

    fn load(path: &Path) -> anyhow::Result<Secrets> {
        match std::fs::read_to_string(path) {
            Ok(text) => Ok(serde_json::from_str(&text)?),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(Secrets::new()),
            Err(e) => Err(e.into()),
        }
    }

    fn save(path: &Path, secrets: &Secrets) -> anyhow::Result<()> {
        if let Some(dir) = path.parent() {
            std::fs::create_dir_all(dir)?;
        }
        let tmp = path.with_extension("tmp");
        std::fs::write(&tmp, serde_json::to_string(secrets)?)?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            std::fs::set_permissions(&tmp, std::fs::Permissions::from_mode(0o600))?;
        }
        std::fs::rename(tmp, path)?;
        Ok(())
    }

    pub fn get(path: &Path, account: &str) -> anyhow::Result<Option<String>> {
        Ok(load(path)?.remove(account))
    }

    pub fn set(path: &Path, account: &str, secret: &str) -> anyhow::Result<()> {
        let mut secrets = load(path)?;
        secrets.insert(account.into(), secret.into());
        save(path, &secrets)
    }

    pub fn delete(path: &Path, account: &str) -> anyhow::Result<()> {
        let mut secrets = load(path)?;
        if secrets.remove(account).is_some() {
            save(path, &secrets)?;
        }
        Ok(())
    }
}

#[cfg(target_os = "android")]
mod store {
    use super::{file_store, DATA_DIR};
    use std::path::PathBuf;

    fn path() -> anyhow::Result<PathBuf> {
        Ok(DATA_DIR
            .get()
            .ok_or_else(|| anyhow::anyhow!("secret storage is not initialised"))?
            .join("secrets.json"))
    }

    pub fn get(account: &str) -> anyhow::Result<Option<String>> {
        file_store::get(&path()?, account)
    }

    pub fn set(account: &str, secret: &str) -> anyhow::Result<()> {
        file_store::set(&path()?, account, secret)
    }

    pub fn delete(account: &str) -> anyhow::Result<()> {
        file_store::delete(&path()?, account)
    }
}

// The legacy macOS Keychain UI setting is process-wide. Serialize every
// Myterm Keychain operation and restore it before releasing the lock.
// Never hold the lock or the interaction guard across an await.
#[cfg(target_os = "macos")]
static ACCESS: std::sync::Mutex<()> = std::sync::Mutex::new(());

/// Runs a Keychain operation; `quiet` makes it fail instead of prompting.
#[cfg(target_os = "macos")]
fn access<T>(quiet: bool, operation: impl FnOnce() -> anyhow::Result<T>) -> anyhow::Result<T> {
    use security_framework::os::macos::keychain::SecKeychain;
    let _lock = ACCESS.lock().map_err(|_| anyhow::anyhow!("Keychain unavailable"))?;
    let _guard = if quiet && SecKeychain::user_interaction_allowed()? {
        Some(SecKeychain::disable_user_interaction()?)
    } else {
        None
    };
    operation()
}

/// One Keychain item holding every secret.
///
/// macOS grants access per item, and asks again after each update of an app
/// without a permanent signature. With one item per host that meant hundreds
/// of prompts; with a single item it is one. Secrets saved by older versions
/// in their own items are moved here when they are first read.
#[cfg(target_os = "macos")]
mod bundle {
    use std::collections::BTreeMap;
    use std::sync::Mutex;

    pub const ACCOUNT: &str = "all-secrets-v1";

    /// Account → secret. None marks one the user removed, so that a leftover
    /// item from an older version is not picked up again.
    type Secrets = BTreeMap<String, Option<String>>;

    /// Individual Keychain items; `quiet` fails instead of prompting.
    pub trait Items {
        fn read(&self, account: &str, quiet: bool) -> anyhow::Result<Option<String>>;
        fn write(&self, account: &str, secret: &str, quiet: bool) -> anyhow::Result<()>;
    }

    pub struct Bundle<I> {
        items: I,
        cache: Mutex<Option<Secrets>>,
    }

    impl<I: Items> Bundle<I> {
        pub const fn new(items: I) -> Self {
            Self { items, cache: Mutex::new(None) }
        }

        fn with<T>(&self, quiet: bool, f: impl FnOnce(&mut Secrets) -> anyhow::Result<T>) -> anyhow::Result<T> {
            let mut cache = self.cache.lock().map_err(|_| anyhow::anyhow!("Keychain unavailable"))?;
            if cache.is_none() {
                *cache = Some(match self.items.read(ACCOUNT, quiet)? {
                    Some(text) => serde_json::from_str(&text)
                        .map_err(|_| anyhow::anyhow!("The saved passwords in the Keychain are damaged"))?,
                    None => Secrets::new(),
                });
            }
            f(cache.as_mut().expect("loaded above"))
        }

        /// Keychain first, memory second: a failed write changes nothing.
        fn store(&self, secrets: &mut Secrets, next: Secrets, quiet: bool) -> anyhow::Result<()> {
            if next != *secrets {
                self.items.write(ACCOUNT, &serde_json::to_string(&next)?, quiet)?;
                *secrets = next;
            }
            Ok(())
        }

        pub fn get(&self, account: &str, quiet: bool) -> anyhow::Result<Option<String>> {
            self.with(quiet, |secrets| {
                if let Some(saved) = secrets.get(account) {
                    return Ok(saved.clone());
                }
                let old = self.items.read(account, quiet)?;
                if old.is_some() {
                    let mut next = secrets.clone();
                    next.insert(account.into(), old.clone());
                    self.store(secrets, next, quiet)?;
                }
                Ok(old)
            })
        }

        pub fn update(&self, changes: Vec<(String, Option<String>)>, quiet: bool) -> anyhow::Result<()> {
            self.with(quiet, |secrets| {
                let mut next = secrets.clone();
                next.extend(changes);
                self.store(secrets, next, quiet)
            })
        }
    }
}

#[cfg(target_os = "macos")]
struct Keychain;

#[cfg(target_os = "macos")]
impl bundle::Items for Keychain {
    fn read(&self, account: &str, quiet: bool) -> anyhow::Result<Option<String>> {
        access(quiet, || store::get(account))
    }
    fn write(&self, account: &str, secret: &str, quiet: bool) -> anyhow::Result<()> {
        access(quiet, || store::set(account, secret))
    }
}

#[cfg(target_os = "macos")]
static BUNDLE: bundle::Bundle<Keychain> = bundle::Bundle::new(Keychain);

#[cfg(target_os = "macos")]
fn read(account: &str, quiet: bool) -> anyhow::Result<Option<String>> {
    BUNDLE.get(account, quiet)
}

#[cfg(target_os = "macos")]
fn update(changes: Vec<(String, Option<String>)>, quiet: bool) -> anyhow::Result<()> {
    BUNDLE.update(changes, quiet)
}

// Elsewhere secrets are separate entries, and reading them never prompts.
#[cfg(not(target_os = "macos"))]
fn read(account: &str, _quiet: bool) -> anyhow::Result<Option<String>> {
    store::get(account)
}

#[cfg(not(target_os = "macos"))]
fn update(changes: Vec<(String, Option<String>)>, _quiet: bool) -> anyhow::Result<()> {
    for (account, secret) in changes {
        match secret {
            Some(secret) => store::set(&account, &secret)?,
            None => store::delete(&account)?,
        }
    }
    Ok(())
}

pub fn get(account: &str) -> anyhow::Result<Option<String>> {
    read(account, false)
}

pub fn set(account: &str, secret: &str) -> anyhow::Result<()> {
    update(vec![(account.into(), Some(secret.into()))], false)
}

pub fn delete(account: &str) -> anyhow::Result<()> {
    update(vec![(account.into(), None)], false)?;
    // Also drop the item an older version may have left, if that needs no prompt.
    #[cfg(target_os = "macos")]
    let _ = access(true, || store::delete(account));
    Ok(())
}

/// Set once the user refuses Keychain access, so background sync stops asking
/// until they press the button in Settings (or restart the app).
static REFUSED: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

/// Keychain access for one sync round.
pub struct SyncAccess;

impl SyncAccess {
    /// `requested` means the user explicitly asked to be prompted again.
    pub fn new(requested: bool) -> Self {
        if requested {
            REFUSED.store(false, std::sync::atomic::Ordering::Relaxed);
        }
        Self
    }

    /// The GitHub token or sync password. May prompt, unless refused before.
    pub fn credential(&self, account: &str, label: &str) -> anyhow::Result<Option<String>> {
        use std::sync::atomic::Ordering::Relaxed;
        read(account, REFUSED.load(Relaxed)).map_err(|_| {
            REFUSED.store(true, Relaxed);
            anyhow::anyhow!("Keychain access required for {label}.")
        })
    }

    /// Host secrets never prompt: the vault usually has them already.
    pub fn read(&self, account: &str) -> anyhow::Result<Option<String>> {
        read(account, true)
    }

    pub fn update(&self, changes: Vec<(String, Option<String>)>) -> anyhow::Result<()> {
        update(changes, true).map_err(|_| anyhow::anyhow!("Keychain access required for saved passwords."))
    }
}

#[cfg(all(test, target_os = "macos"))]
mod bundle_tests {
    use super::bundle::{Bundle, Items, ACCOUNT};
    use std::cell::RefCell;
    use std::collections::{BTreeMap, BTreeSet};

    /// Items made by an older build need a prompt, which quiet access refuses.
    #[derive(Default)]
    struct Fake {
        items: RefCell<BTreeMap<String, String>>,
        foreign: RefCell<BTreeSet<String>>,
        prompts: RefCell<Vec<String>>,
        writes: RefCell<usize>,
    }

    impl Fake {
        fn allow(&self, account: &str, quiet: bool) -> anyhow::Result<()> {
            if self.foreign.borrow().contains(account) {
                anyhow::ensure!(!quiet, "interaction is not allowed");
                self.prompts.borrow_mut().push(account.into());
                self.foreign.borrow_mut().remove(account);
            }
            Ok(())
        }
    }

    impl Items for &Fake {
        fn read(&self, account: &str, quiet: bool) -> anyhow::Result<Option<String>> {
            self.allow(account, quiet)?;
            Ok(self.items.borrow().get(account).cloned())
        }
        fn write(&self, account: &str, secret: &str, quiet: bool) -> anyhow::Result<()> {
            self.allow(account, quiet)?;
            *self.writes.borrow_mut() += 1;
            self.items.borrow_mut().insert(account.into(), secret.into());
            Ok(())
        }
    }

    fn old_items(n: usize) -> Fake {
        let fake = Fake::default();
        for i in 0..n {
            fake.items.borrow_mut().insert(format!("h{i}"), format!("pw{i}"));
            fake.foreign.borrow_mut().insert(format!("h{i}"));
        }
        fake
    }

    #[test]
    fn an_updated_app_asks_once_for_everything() {
        let fake = Fake::default();
        let changes = (0..300).map(|i| (format!("h{i}"), Some(format!("pw{i}")))).collect();
        Bundle::new(&fake).update(changes, true).unwrap();
        assert_eq!(*fake.writes.borrow(), 1, "one Keychain write for a whole sync");

        // The next build is a stranger to macOS again.
        fake.foreign.borrow_mut().insert(ACCOUNT.into());
        let updated = Bundle::new(&fake);
        assert!(updated.get("h1", true).is_err());
        for i in 0..300 {
            assert_eq!(updated.get(&format!("h{i}"), false).unwrap(), Some(format!("pw{i}")));
        }
        assert_eq!(*fake.prompts.borrow(), [ACCOUNT]);
    }

    #[test]
    fn secrets_from_older_versions_move_over_once() {
        let fake = old_items(2);
        let bundle = Bundle::new(&fake);
        assert!(bundle.get("h0", true).is_err(), "quiet reads must not prompt");
        assert_eq!(bundle.get("h0", false).unwrap().as_deref(), Some("pw0"));
        assert_eq!(bundle.get("h0", true).unwrap().as_deref(), Some("pw0"));
        assert_eq!(Bundle::new(&fake).get("h0", true).unwrap().as_deref(), Some("pw0"));
        assert_eq!(*fake.prompts.borrow(), ["h0"]);
        assert_eq!(bundle.get("missing", true).unwrap(), None);
    }

    #[test]
    fn removed_secrets_stay_removed() {
        let fake = old_items(1);
        let bundle = Bundle::new(&fake);
        bundle.update(vec![("h0".into(), None)], true).unwrap();
        assert_eq!(bundle.get("h0", false).unwrap(), None);
        assert_eq!(Bundle::new(&fake).get("h0", false).unwrap(), None);
        assert!(fake.prompts.borrow().is_empty());
    }

    #[test]
    fn damaged_or_refused_items_are_never_overwritten() {
        let fake = Fake::default();
        fake.items.borrow_mut().insert(ACCOUNT.into(), "not json".into());
        let set = |quiet| Bundle::new(&fake).update(vec![("a".into(), Some("b".into()))], quiet);
        assert!(set(false).is_err());
        fake.items.borrow_mut().insert(ACCOUNT.into(), r#"{"old":"pw"}"#.into());
        fake.foreign.borrow_mut().insert(ACCOUNT.into());
        assert!(set(true).is_err());
        assert_eq!(fake.items.borrow()[ACCOUNT], r#"{"old":"pw"}"#);
        assert_eq!(*fake.writes.borrow(), 0);
    }

    #[test]
    fn quiet_access_restores_prompts_afterwards() {
        use security_framework::os::macos::keychain::SecKeychain;
        let allowed = || super::access(false, || Ok(SecKeychain::user_interaction_allowed()?)).unwrap();
        let initial = allowed();
        let result = super::access(true, || -> anyhow::Result<()> {
            assert!(!SecKeychain::user_interaction_allowed()?);
            anyhow::bail!("fixture")
        });
        assert!(result.is_err());
        assert_eq!(allowed(), initial);
    }
}

#[cfg(test)]
mod tests {
    use super::file_store;

    #[test]
    fn file_store_roundtrip_is_private() {
        let dir = std::env::temp_dir().join(format!("secrets-{}", uuid::Uuid::new_v4()));
        let path = dir.join("secrets.json");
        assert_eq!(file_store::get(&path, "h1").unwrap(), None);
        file_store::set(&path, "h1", "pw1").unwrap();
        file_store::set(&path, "h2", "pw2").unwrap();
        assert_eq!(file_store::get(&path, "h1").unwrap().as_deref(), Some("pw1"));
        file_store::delete(&path, "h1").unwrap();
        assert_eq!(file_store::get(&path, "h1").unwrap(), None);
        assert_eq!(file_store::get(&path, "h2").unwrap().as_deref(), Some("pw2"));
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mode = std::fs::metadata(&path).unwrap().permissions().mode() & 0o777;
            assert_eq!(mode, 0o600);
        }
        std::fs::remove_dir_all(dir).unwrap();
    }
}
