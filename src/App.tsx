import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { confirm, message } from "@tauri-apps/plugin-dialog";
import {
  type ForwardRule,
  forwardApi,
  forwardsApi,
  type Host,
  hostsApi,
  secretsApi,
  type Settings,
  settingsApi,
  type Snippet,
  snippetsApi,
  SshSession,
} from "./api";
import { HistoryPage } from "./components/HistoryPage";
import { HostsPage } from "./components/HostsPage";
import { emptyHost, HostDetails } from "./components/HostDetails";
import { TerminalView } from "./components/TerminalView";
import { SftpPage } from "./components/SftpPage";
import { SnippetsPage } from "./components/SnippetsPage";
import { ForwardsPage } from "./components/ForwardsPage";
import { KnownHostsPage } from "./components/KnownHostsPage";
import { SettingsPage } from "./components/SettingsPage";
import { ImportDialog } from "./components/ImportDialog";
import { LIBRARY_VERSION, missingBatch } from "./snippetLibrary";
import { applyTheme, AUTO, storedThemeId, type Theme, terminalTheme } from "./themes";
import { OsIcon } from "./components/OsIcon";
import {
  CloseIcon,
  FingerprintIcon,
  FolderIcon,
  ForwardIcon,
  HostsIcon,
  HistoryIcon,
  PlusIcon,
  SettingsIcon,
  SnippetIcon,
  TerminalIcon,
  VaultIcon,
} from "./components/icons";
import { forgetSessionAuth, useConnector } from "./useConnector";
import { IS_MAC_DESKTOP, IS_MOBILE } from "./platform";
import { useSync } from "./useSync";
import { networkFailure, retryDelay } from "./recovery";
import "./App.css";
import "./Mac.css";
import { KeyIcon } from "./components/icons";
import { KeychainPage, MacContext, RailHandle, useMacDesign } from "./components/MacWorkspace";

interface TerminalTab {
  key: string;
  title: string;
  os: string | null;
  /** The saved host this tab connects to; null for the local terminal. */
  host: Host | null;
  session: SshSession;
  closed: boolean;
  /** Dropped by the network rather than ended by the user (exit, logout). */
  lost: boolean;
  retries?: number;
  retrySince?: number;
}

declare global {
  interface Window {
    /** Present in the Android app: keeps the process alive while sessions are open. */
    AndroidSessions?: { setCount(count: number): void };
  }
}

const SECTIONS = [
  { key: "hosts", label: "Hosts", icon: HostsIcon },
  { key: "keychain", label: "Keychain", icon: KeyIcon },
  { key: "forwards", label: "Port Forwarding", icon: ForwardIcon },
  { key: "snippets", label: "Snippets", icon: SnippetIcon },
  { key: "history", label: "History", icon: HistoryIcon },
  { key: "known", label: "Known Hosts", icon: FingerprintIcon },
  { key: "settings", label: "Settings", icon: SettingsIcon },
] as const;
type Section = (typeof SECTIONS)[number]["key"];

/** The phone app covers hosts and terminals; the rest stays desktop-only. */
const MOBILE_SECTIONS: string[] = ["hosts", "history", "known", "settings"];

const HOME = "home";
const SFTP = "sftp";

export default function App() {
  const [hosts, setHosts] = useState<Host[]>([]);
  const [snippets, setSnippets] = useState<Snippet[]>([]);
  const [rules, setRules] = useState<ForwardRule[]>([]);
  const [activeForwards, setActiveForwards] = useState<Record<string, string>>({});
  const [tabs, setTabs] = useState<TerminalTab[]>([]);
  const [active, setActive] = useState<string>(HOME);
  const [tools, setTools] = useState<HTMLDivElement | null>(null);
  const focused = IS_MAC_DESKTOP && active !== HOME && active !== SFTP;
  const activeTab = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (IS_MOBILE || IS_MAC_DESKTOP) activeTab.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [active]);
  const [section, setSection] = useState<Section>("hosts");
  const [macGroup, setMacGroup] = useState<string | null>(null);
  const macGroups = useMemo(() => {
    const counts = new Map<string, number>();
    if (IS_MAC_DESKTOP) for (const {group} of hosts) {
      if (group) counts.set(group, (counts.get(group) ?? 0) + 1);
    }
    return [...counts].sort(([a], [b]) => a.localeCompare(b));
  }, [hosts]);
  const currentGroup = macGroups.some(([name]) => name === macGroup) ? macGroup : null;
  const [details, setDetails] = useState<Host | null>(null);
  const [sftpRequest, setSftpRequest] = useState<{ host: Host; nonce: number } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [settings, setSettings] = useState<Settings>({
    aiProvider: "ollama",
    ollamaUrl: "http://127.0.0.1:11434",
    ollamaModel: "qwen2.5-coder:3b",
    aiModel: "claude-opus-5-5",
    aiIncludeOutput: false,
    librarySeeded: true,
    libraryVersion: LIBRARY_VERSION,
    persistentSsh: false,
    theme: storedThemeId(),
  });
  const [theme, setTheme] = useState<Theme>(() => applyTheme(storedThemeId()));
  const design = useMacDesign(theme.id === "midnight");
  const { prefs: { custom }, palette } = design;
  const termTheme = useMemo(() => {
    const base = terminalTheme(theme);
    if (!IS_MAC_DESKTOP || (!custom && theme.id !== "midnight")) return base;
    const [background, , foreground, cursor] = palette;
    return { ...base, background, foreground, cursor, cursorAccent: background,
      selectionBackground: cursor + "55" };
  }, [theme, custom, palette]);

  // Apply the chosen theme; "auto" also follows OS light/dark changes live.
  useEffect(() => {
    setTheme(applyTheme(settings.theme));
    if (settings.theme !== AUTO) return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => setTheme(applyTheme(AUTO));
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [settings.theme]);
  const { connectWith, dialogs } = useConnector(hosts);

  const fail = (e: unknown) => setLoadError(String(e));
  const reloadHosts = useCallback(() => hostsApi.list().then(setHosts, fail), []);
  const reloadSnippets = useCallback(() => void snippetsApi.list().then(setSnippets, fail), []);
  const reloadRules = useCallback(() => {
    forwardsApi.list().then(setRules, fail);
    forwardApi.active().then(setActiveForwards, fail);
  }, []);
  useEffect(() => {
    reloadHosts();
    reloadRules();
    // Existing installations receive only the new batch.
    settingsApi
      .get()
      .then(async (s) => {
        setSettings(s);
        const batch = missingBatch(s.librarySeeded, s.libraryVersion);
        if (batch.length) {
          await snippetsApi.seed(batch, LIBRARY_VERSION);
          setSettings({ ...s, librarySeeded: true, libraryVersion: LIBRARY_VERSION });
        }
      })
      .catch(fail)
      .finally(reloadSnippets);
  }, [reloadHosts, reloadSnippets, reloadRules]);

  const sync = useSync(() => {
    reloadHosts();
    reloadSnippets();
    reloadRules();
  });

  // ---- Hosts ----------------------------------------------------------------

  const saveHost = async (host: Host, secret: string | null, privateKey?: string, rememberPassphrase = false) => {
    const previous = hosts.find(h => h.id === host.id);
    const saved = privateKey ? await hostsApi.importKey(host, privateKey, secret) : await hostsApi.save(host);
    // Any change to how we log in invalidates what this session remembered.
    forgetSessionAuth(saved.id);
    if (privateKey && secret && !rememberPassphrase) {
      if (previous) await secretsApi.remove(saved.id);
    } else if (secret !== null) await secretsApi.set(saved.id, secret);
    else if (previous && (previous.authMethod !== saved.authMethod || previous.keyPath !== saved.keyPath))
      await secretsApi.remove(saved.id);
    await reloadHosts();
    setDetails(saved);
    return saved;
  };

  const duplicateHost = async (host: Host) => {
    const copy = await hostsApi.save({ ...host, id: "", label: `${host.label} copy` });
    await reloadHosts();
    setDetails(copy);
  };

  const deleteHost = async (host: Host) => {
    const dependants = hosts.filter((h) => h.jumpHostId === host.id).map((h) => h.label);
    const note = dependants.length ? `\n\nIt is the jump host for: ${dependants.join(", ")}.` : "";
    if (!(await confirm(`Delete host "${host.label}"?${note}`, { kind: "warning" }))) return;
    await hostsApi.remove(host.id);
    if (details?.id === host.id) setDetails(null);
    reloadHosts();
  };

  const openTerminal = async (host: Host) => {
    const session = await connectWith(host, (req) => SshSession.open(req, settings.persistentSsh));
    if (!session) return;
    const os = session.os ?? host.os ?? null;
    setTabs((t) => [...t, { key: session.id, title: host.label, os, host, session, closed: false, lost: false }]);
    setActive(session.id);
    if (host.id && session.os && session.os !== host.os) {
      await hostsApi.save({ ...host, os: session.os });
      reloadHosts();
    }
  };

  const openLocalTerminal = async () => {
    try {
      const session = await SshSession.openLocal();
      setTabs((t) => [
        ...t,
        { key: session.id, title: "Local", os: "local", host: null, session, closed: false, lost: false },
      ]);
      setActive(session.id);
    } catch (e) {
      await message(String(e), { title: "Local terminal", kind: "error" });
    }
  };

  const openSftp = (host: Host) => {
    setSftpRequest({ host, nonce: Date.now() });
    setActive(SFTP);
  };

  // ---- Port forwarding ------------------------------------------------------

  const startForward = async (rule: ForwardRule) => {
    const host = hosts.find((h) => h.id === rule.hostId);
    if (!host) return;
    await connectWith(host, (req) => forwardApi.start(rule.id, req)).catch((e) =>
      message(String(e), { kind: "error" }),
    );
    reloadRules();
  };

  const stopForward = async (rule: ForwardRule) => {
    await forwardApi.stop(rule.id);
    reloadRules();
  };

  // ---- Tabs -----------------------------------------------------------------

  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;
  const hostsRef = useRef(hosts);
  hostsRef.current = hosts;
  const markClosed = useCallback((key: string, id: string, reason: string | null) => {
    setTabs((tabs) => tabs.map((tab) => tab.key === key && tab.session.id === id
      ? { ...tab, closed: true, lost: !!tab.host && networkFailure(reason), retries: 0, retrySince: Date.now() }
      : tab));
  }, []);

  const reconnecting = useRef(new Set<string>());
  const cancelled = useRef(new Set<string>());
  const reconnect = useCallback(
    async (key: string, silent = false) => {
      const tab = tabsRef.current.find((t) => t.key === key);
      if (!tab?.closed || reconnecting.current.has(key)) return;
      if (silent && (!tab.lost || !tab.host || document.hidden || !navigator.onLine)) return;
      reconnecting.current.add(key);
      try {
        const host = tab.host && (hostsRef.current.find((h) => h.id === tab.host!.id) ?? tab.host);
        if (tab.host && host && (host.host !== tab.host.host || host.port !== tab.host.port ||
            host.username !== tab.host.username || host.jumpHostId !== tab.host.jumpHostId ||
            (tab.host.id && !hostsRef.current.some((h) => h.id === tab.host!.id)))) {
          throw new Error("Host changed or was removed. Open a new tab.");
        }
        const resumeId = tab.lost ? tab.session.resumeId : null;
        const session = host
          ? await connectWith(host, (req) => SshSession.open(req, !!resumeId || settings.persistentSsh, resumeId), { silent })
          : await SshSession.openLocal();
        if (!session) return;
        if (cancelled.current.has(key)) {
          await session.close();
          return;
        }
        setTabs((tabs) => tabs.map((x) => x.key === key
          ? { ...x, session, closed: false, lost: false, retries: 0 } : x));
      } catch (e) {
        if (silent) {
          setTabs((tabs) => tabs.map((x) => x.key === key && x.session === tab.session
            ? { ...x, retrySince: Date.now(), retries: networkFailure(e) ? (x.retries ?? 0) + 1 : Infinity } : x));
        } else {
          await message(String(e), { title: "Reconnect", kind: "error" });
        }
      } finally {
        cancelled.current.delete(key);
        reconnecting.current.delete(key);
      }
    },
    [connectWith, settings.persistentSsh],
  );

  // Android: a foreground service keeps the app alive while sessions are open.
  const openCount = tabs.filter((t) => !t.closed).length;
  useEffect(() => {
    window.AndroidSessions?.setCount(openCount);
  }, [openCount]);

  // One timer per dropped SSH tab. Never replay terminal input.
  useEffect(() => {
    const timers: number[] = [];
    const schedule = () => {
      timers.splice(0).forEach((timer) => window.clearTimeout(timer));
      for (const tab of tabs) {
        if (!tab.closed || !tab.lost || !tab.host) continue;
        const ms = retryDelay(tab.retries ?? 0, !document.hidden, navigator.onLine);
        if (ms !== null) {
          const remaining = ms - (Date.now() - (tab.retrySince ?? Date.now()));
          timers.push(window.setTimeout(() => void reconnect(tab.key, true), Math.max(0, Math.min(ms, remaining))));
        }
      }
    };
    schedule();
    document.addEventListener("visibilitychange", schedule);
    window.addEventListener("online", schedule);
    window.addEventListener("offline", schedule);
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      document.removeEventListener("visibilitychange", schedule);
      window.removeEventListener("online", schedule);
      window.removeEventListener("offline", schedule);
    };
  }, [tabs, reconnect]);

  const closeTab = (key: string) => {
    if (reconnecting.current.has(key)) cancelled.current.add(key);
    tabs.find((t) => t.key === key)?.session.close();
    const rest = tabs.filter((t) => t.key !== key);
    setTabs(rest);
    if (active === key) setActive(rest[rest.length - 1]?.key ?? HOME);
  };

  return (
    <MacContext.Provider value={design}>
    <div className="app" style={design.style}>
      <nav className={focused ? "topbar session-bar" : "topbar"}>
        {IS_MAC_DESKTOP && !focused && <strong className="mac-brand"><span><TerminalIcon size={19} /></span>Myterm</strong>}
        {IS_MOBILE && tabs.length === 0 ? (
          <div className="mobile-brand"><TerminalIcon size={23} /> Myterm</div>
        ) : (
          <>
            <button className={`tab fixed ${active === HOME ? "active" : ""}`} onClick={() => setActive(HOME)}>
              <VaultIcon size={16} /> Home
            </button>
            {!IS_MOBILE && (
              <button className={`tab fixed ${active === SFTP ? "active" : ""}`} onClick={() => setActive(SFTP)}>
                <FolderIcon size={16} /> SFTP
              </button>
            )}
            <div className="tab-strip">
              {tabs.map((tab) => (
                <div
                  key={tab.key}
                  ref={active === tab.key ? activeTab : null}
                  className={`tab ${active === tab.key ? "active" : ""} ${tab.closed ? "closed" : ""}`}
                  onClick={() => setActive(tab.key)}
                  onMouseDown={(e) => e.button === 1 && closeTab(tab.key)}
                >
                  <OsIcon os={tab.os} size={18} />
                  <span className="tab-title">{tab.title}</span>
                  <button
                    className="tab-close"
                    aria-label={`Close ${tab.title}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      closeTab(tab.key);
                    }}
                  >
                    <CloseIcon size={13} />
                  </button>
                </div>
              ))}
              {!IS_MOBILE && (
                <button className="icon-btn new-tab" title="Local terminal" onClick={openLocalTerminal}>
                  <TerminalIcon size={16} />
                </button>
              )}
              <button
                className="icon-btn new-tab"
                title="New connection"
                onClick={() => {
                  setSection("hosts");
                  if (IS_MAC_DESKTOP) { setMacGroup(null); setDetails(null); }
                  setActive(HOME);
                }}
              >
                <PlusIcon size={16} />
              </button>
            </div>
          </>
        )}
        {IS_MAC_DESKTOP && <div ref={setTools} className="session-tools" hidden={!focused} />}
      </nav>

      <div className="body">
        <div className="home" hidden={active !== HOME}>
          <aside className="sidebar">
            {IS_MAC_DESKTOP && <h2>Workspace</h2>}
            {SECTIONS.filter(s => (IS_MAC_DESKTOP ? s.key !== "history" : s.key !== "keychain") && (!IS_MOBILE || MOBILE_SECTIONS.includes(s.key))).map(({ key, label, icon: Icon }) => (
              <button key={key} className={`nav-item ${section === key && !(key === "hosts" && currentGroup) ? "active" : ""}`}
                onClick={() => {
                  if (IS_MAC_DESKTOP && key === "hosts") { setMacGroup(null); setDetails(null); }
                  if (IS_MAC_DESKTOP) setActive(HOME);
                  setSection(key);
                }}>
                <Icon size={IS_MOBILE ? 21 : 18} />
                {label}
                {IS_MAC_DESKTOP && key === "hosts" && <small>{hosts.length}</small>}
              </button>
            ))}
            {IS_MAC_DESKTOP && macGroups.length > 0 && (
              <div className="mac-groups">
                <h2>Groups</h2>
                <div className="group-scroll">
                {macGroups.map(([name, count]) => (
                  <button key={name} title={name} className={`nav-item ${section === "hosts" && name === currentGroup ? "active" : ""}`}
                    onClick={() => { setDetails(null); setMacGroup(name); setActive(HOME); setSection("hosts"); }}>
                    <FolderIcon size={18} /><span>{name}</span><small>{count}</small>
                  </button>
                ))}
                </div>
              </div>
            )}
            {IS_MAC_DESKTOP && <RailHandle />}
          </aside>

          <main className="content" hidden={active !== HOME}>
            {section === "keychain" && <KeychainPage hosts={hosts} edit={h => {
              setSection("hosts"); setMacGroup(h.group || null); setDetails(h);
            }} />}
            {loadError && <p className="error banner">{loadError}</p>}
            {notice && (
              <p className="notice banner" onClick={() => setNotice(null)}>
                {notice}
              </p>
            )}
            {section === "hosts" && (
              <div className="with-details">
                <HostsPage
                  macGroup={currentGroup}
                  hosts={hosts}
                  selectedId={details?.id || null}
                  onSelect={setDetails}
                  onConnect={openTerminal}
                  onSftp={openSftp}
                  onNew={(group) => setDetails({ ...emptyHost, group })}
                  onDuplicate={duplicateHost}
                  onDelete={deleteHost}
                  onQuickConnect={openTerminal}
                  onLocalTerminal={IS_MOBILE ? undefined : openLocalTerminal}
                  onImport={IS_MOBILE ? undefined : () => setImportOpen(true)}
                />
                {details && (
                  <HostDetails
                    host={details}
                    hosts={hosts}
                    onSave={saveHost}
                    onConnect={openTerminal}
                    onDuplicate={duplicateHost}
                    onDelete={deleteHost}
                    onClose={() => setDetails(null)}
                  />
                )}
              </div>
            )}
            {section === "forwards" && (
              <ForwardsPage
                rules={rules}
                hosts={hosts}
                active={activeForwards}
                onStart={startForward}
                onStop={stopForward}
                onChanged={reloadRules}
              />
            )}
            {section === "snippets" && <SnippetsPage snippets={snippets} onChanged={reloadSnippets} />}
            {section === "history" && active === HOME && <HistoryPage tabs={tabs} />}
            {section === "known" && <KnownHostsPage active={active === HOME && section === "known"} />}
            {section === "settings" && (
              <SettingsPage
                settings={settings}
                onSettingsChange={setSettings}
                onSnippetsChanged={reloadSnippets}
                sync={sync}
              />
            )}
          </main>
        </div>

        {!IS_MOBILE && (
          <div className="sftp-host" hidden={active !== SFTP}>
            <SftpPage hosts={hosts} connectWith={connectWith} request={sftpRequest} />
          </div>
        )}

        {tabs.map((tab) => (
          <TerminalView
            key={tab.key}
            tools={tools}
            session={tab.session}
            openHistory={() => { setSection("history"); setActive(HOME); }}
            active={active === tab.key}
            snippets={snippets}
            includeOutput={settings.aiIncludeOutput}
            termTheme={termTheme}
            aiLabel={settings.aiProvider === "ollama" ? `local · ${settings.ollamaModel}` : settings.aiModel}
            onClosed={(reason) => markClosed(tab.key, tab.session.id, reason)}
            onReconnect={() => reconnect(tab.key)}
            onSnippetSaved={reloadSnippets}
          />
        ))}
      </div>
      {dialogs}
      {importOpen && (
        <ImportDialog
          hosts={hosts}
          onClose={() => setImportOpen(false)}
          onImported={(added) => {
            reloadHosts();
            setNotice(`Imported ${added} host${added === 1 ? "" : "s"}.`);
            setTimeout(() => setNotice(null), 6000);
          }}
        />
      )}
    </div>
    </MacContext.Provider>
  );
}
