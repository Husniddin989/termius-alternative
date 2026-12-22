import { useEffect, useMemo, useState } from "react";
import { type AuthMethod, type Host, secretsApi } from "../api";
import { forgetSessionAuth } from "../useConnector";
import { IS_MOBILE } from "../platform";
import { DetailsPanel, Field, Section } from "./DetailsPanel";
import { OsIcon } from "./OsIcon";
import { ChevronDown, EyeIcon, EyeOffIcon, GroupIcon, KeyIcon, LockIcon, UserIcon } from "./icons";

export const emptyHost: Host = {
  id: "",
  label: "",
  host: "",
  port: 22,
  username: "root",
  authMethod: "password",
  keyPath: "~/.ssh/id_ed25519",
  group: null,
  jumpHostId: null,
  os: null,
};

interface Props {
  host: Host;
  hosts: Host[];
  /** Saves the host (and the secret, if one was typed) and returns the stored host. */
  onSave: (host: Host, secret: string | null, privateKey?: string, rememberPassphrase?: boolean) => Promise<Host>;
  onConnect: (host: Host) => void;
  onDuplicate: (host: Host) => void;
  onDelete: (host: Host) => void;
  onClose: () => void;
}

const AUTH_LABELS: Record<AuthMethod, string> = {
  password: "Password",
  key: "Key",
  agent: "Agent",
};

export function HostDetails({ host: initial, hosts, onSave, onConnect, onDuplicate, onDelete, onClose }: Props) {
  const [host, setHost] = useState<Host>(initial);
  const [secret, setSecret] = useState("");
  const [importing, setImporting] = useState(false);
  const [keyText, setKeyText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [rememberPassphrase, setRememberPassphrase] = useState(false);
  const [saving, setSaving] = useState(false);
  const managed = host.keyPath?.startsWith("myterm-key:");
  const [showSecret, setShowSecret] = useState(false);
  const [hasSecret, setHasSecret] = useState(false);
  const [more, setMore] = useState(!!initial.jumpHostId);
  const [error, setError] = useState<string | null>(null);
  const isNew = !initial.id;

  useEffect(() => {
    setHost(initial);
    setImporting(false);
    setFile(null);
    setKeyText("");
    setRememberPassphrase(false);
    setShowSecret(false);
    setSecret("");
    setError(null);
    setMore(!!initial.jumpHostId);
    if (initial.id)
      secretsApi.get(initial.id).then(
        (s) => setHasSecret(s !== null),
        () => setHasSecret(false),
      );
    else setHasSecret(false);
  }, [initial]);

  const set = <K extends keyof Host>(key: K, value: Host[K]) => setHost((h) => ({ ...h, [key]: value }));

  const groups = useMemo(() => [...new Set(hosts.map((h) => h.group).filter((g): g is string => !!g))].sort(), [hosts]);
  const jumpCandidates = hosts.filter((h) => h.id !== host.id && h.jumpHostId !== host.id);
  const changeSource = (importKey: boolean) => {
    setImporting(importKey);
    setFile(null);
    setRememberPassphrase(false);
    setKeyText("");
    setSecret("");
    setShowSecret(false);
    setError(null);
  };
  const savedSecret = hasSecret && !importing && host.authMethod === initial.authMethod && host.keyPath === initial.keyPath;
  const dirty = importing || isNew || secret !== "" || JSON.stringify(host) !== JSON.stringify(initial);

  const normalized = (): Host => ({
    ...host,
    host: host.host.trim(),
    label: host.label.trim() || host.host.trim(),
    group: host.group?.trim() || null,
    keyPath: host.authMethod === "key" ? host.keyPath : null,
    jumpHostId: host.jumpHostId || null,
  });

  const save = async (): Promise<Host | null> => {
    if (!host.host.trim()) {
      setError("Enter an IP address or hostname.");
      return null;
    }
    if (saving) return null;
    setSaving(true);
    try {
      if (file && file.size > 65536) throw new Error("Choose a private key up to 64 KiB.");
      const key = importing ? (file ? await file.text() : keyText).trim() : undefined;
      if (importing && !key) throw new Error("Choose a file or paste your private key.");
      if (host.authMethod === "key" && !importing && !host.keyPath?.trim()) throw new Error("Enter a key path or import a key.");
      const saved = await onSave(normalized(), host.authMethod === "agent" ? null : secret || (key ? "" : null), key, rememberPassphrase);
      setSecret("");
      setError(null);
      return saved;
    } catch (e) {
      setError(String(e));
      return null;
    } finally {
      setSaving(false);
    }
  };

  const connect = async () => {
    const saved = dirty ? await save() : initial;
    if (saved) onConnect(saved);
  };

  const forgetSecret = async () => {
    await secretsApi.remove(host.id);
    forgetSessionAuth(host.id);
    setHasSecret(false);
  };

  return (
    <DetailsPanel
      title={isNew ? "New host" : "Edit host"}
      subtitle={isNew ? undefined : host.label}
      onClose={onClose}
      menu={
        isNew
          ? []
          : [
              { label: "Duplicate", onClick: () => onDuplicate(initial) },
              { label: "Delete", onClick: () => onDelete(initial), danger: true },
            ]
      }
      footer={
        <>
          {error && <p className="error small">{error}</p>}
          <div className="foot-buttons">
            {dirty && (
              <button className="secondary" disabled={saving} onClick={save}>
                Save
              </button>
            )}
            <button className="primary wide" disabled={saving} onClick={connect}>
              Connect
            </button>
          </div>
        </>
      }
    >
      <Section title="Connection">
        <div className="address-row">
          <OsIcon os={host.os} size={40} />
          <Field
            autoFocus={isNew}
            placeholder="IP address or hostname"
            value={host.host}
            onChange={(e) => set("host", e.target.value)}
          />
          <input
            className="port-input"
            type="number"
            min={1}
            max={65535}
            title="SSH port"
            value={host.port}
            onChange={(e) => set("port", Number(e.target.value))}
          />
        </div>
      </Section>

      <Section title="Details">
        <Field placeholder="Name (optional)" value={host.label} onChange={(e) => set("label", e.target.value)} />
        <Field
          icon={<GroupIcon size={15} />}
          placeholder="Group (optional)"
          list="group-options"
          value={host.group ?? ""}
          onChange={(e) => set("group", e.target.value)}
        />
        <datalist id="group-options">
          {groups.map((g) => (
            <option key={g} value={g} />
          ))}
        </datalist>
      </Section>

      <Section title="Authentication">
        <Field
          icon={<UserIcon size={15} />}
          placeholder="Username"
          value={host.username}
          onChange={(e) => set("username", e.target.value)}
        />

        <div className="segmented">
          {(Object.keys(AUTH_LABELS) as AuthMethod[])
            .filter((m) => !(IS_MOBILE && m === "agent")) // no SSH agent on phones
            .map((m) => (
              <button key={m} className={host.authMethod === m ? "on" : ""} onClick={() => { if (host.authMethod !== m) { changeSource(false); set("authMethod", m); } }}>
                {AUTH_LABELS[m]}
              </button>
            ))}
        </div>

        {host.authMethod === "key" && (
          <>
            <div className="segmented">
              <button className={!importing ? "on" : ""} onClick={() => changeSource(false)}>
                {managed ? "Saved key" : "File path"}
              </button>
              <button className={importing ? "on" : ""} onClick={() => changeSource(true)}>
                {managed ? "Replace key" : "Import key"}
              </button>
            </div>
            {importing ? (
              <>
                <label className="key-picker">
                  <KeyIcon size={16} />
                  <span>{file?.name ?? "Choose private key file"}</span>
                  <input type="file" aria-label="Choose private key file" onChange={e => {
                    setFile(e.target.files?.[0] ?? null);
                    setKeyText("");
                  }} />
                </label>
                {file ? <button className="link" onClick={() => changeSource(true)}>Use pasted key instead</button> : (
                  <textarea rows={4} aria-label="Paste private key" placeholder="Or paste an OpenSSH or PEM private key"
                    value={keyText} autoComplete="off" autoCorrect="off" spellCheck={false} autoCapitalize="none"
                    onChange={e => setKeyText(e.target.value)} />
                )}
                <p className="muted small">Myterm keeps a private copy with its original protection. Enter the key’s passphrase below if encrypted. Sync includes this key and saved passphrase in your encrypted vault when enabled.</p>
              </>
            ) : managed ? (
              <>
                <p className="muted small">Private key saved in Myterm.</p>
                <button className="link" onClick={() => { changeSource(false); set("keyPath", ""); }}>
                  Switch to a file path
                </button>
              </>
            ) : (
              <Field icon={<KeyIcon size={15} />} placeholder="Private key path, e.g. ~/.ssh/id_ed25519"
                value={host.keyPath ?? ""} onChange={e => set("keyPath", e.target.value)} />
            )}
          </>
        )}
        {host.authMethod !== "agent" ? (
          <Field
            icon={<LockIcon size={15} />}
            type={showSecret ? "text" : "password"}
            placeholder={
              savedSecret ? "•••••• saved" : host.authMethod === "key" ? "Passphrase (optional)" : "Password"
            }
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
            trailing={
              <button type="button" className="icon-btn" onClick={() => setShowSecret((s) => !s)} title="Show">
                {showSecret ? <EyeOffIcon size={15} /> : <EyeIcon size={15} />}
              </button>
            }
          />
        ) : (
          <p className="muted small">Uses the keys loaded in your SSH agent (ssh-add).</p>
        )}
        {importing && secret && (
          <label className="check">
            <input type="checkbox" checked={rememberPassphrase} onChange={e => setRememberPassphrase(e.target.checked)} />
            Save passphrase for future connections
          </label>
        )}
        {savedSecret && host.authMethod !== "agent" && (
          <button className="link small" onClick={forgetSecret}>
            Forget saved {host.authMethod === "key" ? "passphrase" : "password"}
          </button>
        )}
      </Section>

      <Section
        title={
          <button className="link section-toggle" onClick={() => setMore((m) => !m)}>
            Advanced <ChevronDown size={14} className={more ? "flip" : ""} />
          </button>
        }
      >
        {more && (
          <label className="field select">
            <span className="field-label">Jump host</span>
            <select value={host.jumpHostId ?? ""} onChange={(e) => set("jumpHostId", e.target.value || null)}>
              <option value="">None — connect directly</option>
              {jumpCandidates.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.label} ({h.username}@{h.host})
                </option>
              ))}
            </select>
          </label>
        )}
      </Section>
    </DetailsPanel>
  );
}
