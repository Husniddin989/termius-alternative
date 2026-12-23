import { useEffect, useMemo, useRef, useState } from "react";
import type { Host } from "../api";
import { useContextMenu } from "./ContextMenu";
import { OsIcon } from "./OsIcon";
import { KeyIcon, LockIcon, UserIcon, ChevronLeft, CloseIcon, DownloadIcon, EditIcon, GridIcon, GroupIcon, ListIcon, PlusIcon, SearchIcon, TerminalIcon } from "./icons";
import { IS_MAC_DESKTOP, IS_MOBILE } from "../platform";

interface Props {
  macGroup: string | null;
  hosts: Host[];
  selectedId: string | null;
  onSelect: (host: Host) => void;
  onConnect: (host: Host) => void;
  onSftp: (host: Host) => void;
  onNew: (group: string | null) => void;
  onDuplicate: (host: Host) => void;
  onDelete: (host: Host) => void;
  onQuickConnect: (host: Host) => void;
  /** Not offered on phones. */
  onLocalTerminal?: () => void;
  /** Opens the import dialog (desktop only). */
  onImport?: () => void;
}

/** Parses "user@host", "user@host:port" or "ssh user@host -p port". */
export function parseQuickConnect(input: string): Host | null {
  const text = input.trim().replace(/^ssh\s+/, "");
  const portFlag = text.match(/\s-p\s*(\d+)/);
  const target = text.replace(/\s-p\s*\d+/, "").trim();
  const m = target.match(/^([^@\s]+)@([^\s:@]+|\[[^\]]+\])(?::(\d+))?$/);
  if (!m) return null;
  const port = Number(portFlag?.[1] ?? m[3] ?? 22);
  if (!(port > 0 && port < 65536)) return null;
  const host = m[2].replace(/^\[|\]$/g, "");
  return {
    id: "",
    label: `${m[1]}@${host}`,
    host,
    port,
    username: m[1],
    authMethod: "password",
    keyPath: null,
    group: null,
    jumpHostId: null,
    os: null,
  };
}

export function HostsPage(props: Props) {
  const {
    hosts,
    selectedId,
    onSelect,
    onConnect,
    onSftp,
    onNew,
    onDuplicate,
    onDelete,
    onQuickConnect,
    onLocalTerminal,
    onImport,
  } = props;
  // Opening details immediately can move the row before the second click.
  const pendingEdit = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(pendingEdit.current), [props.macGroup]);
  const [query, setQuery] = useState("");
  const [folder, setGroup] = useState<string | null>(null);
  const group = IS_MAC_DESKTOP ? props.macGroup : folder;
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!IS_MAC_DESKTOP) return;
    setQuery("");
    const focusSearch = (e: KeyboardEvent) => {
      if (e.metaKey && e.key.toLowerCase() === "f" && search.current?.getClientRects().length &&
          !document.querySelector(".modal-backdrop, .details")) {
        e.preventDefault();
        search.current.focus();
        search.current.select();
      }
    };
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, [props.macGroup]);
  const [layout, setLayout] = useState<"grid" | "list">(IS_MOBILE || IS_MAC_DESKTOP ? "list" : "grid");
  const menu = useContextMenu();
  const quick = parseQuickConnect(query);

  const groups = useMemo(() => {
    const counts = new Map<string, number>();
    for (const h of hosts) if (h.group) counts.set(h.group, (counts.get(h.group) ?? 0) + 1);
    return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [hosts]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (IS_MAC_DESKTOP) {
      return hosts.filter(h => (!group || group === h.group) &&
        (!q || [h.label, h.host, h.username, h.group, h.os].some(v => v?.toLowerCase().includes(q))));
    }
    if (q) {
      return hosts.filter((h) =>
        [h.label, h.host, h.username, h.group ?? ""].some((v) => v.toLowerCase().includes(q)),
      );
    }
    return hosts.filter((h) => (group ? h.group === group : !h.group));
  }, [hosts, query, group]);

  const sorted = [...visible].sort((a, b) => a.label.localeCompare(b.label));
  const showGroups = !IS_MAC_DESKTOP && !query.trim() && !group && groups.length > 0;

  const hostMenu = (e: React.MouseEvent, h: Host) =>
    menu.open(e, [
      { label: "Connect", onClick: () => onConnect(h) },
      ...(IS_MOBILE ? [] : [{ label: "Open SFTP", onClick: () => onSftp(h) }]),
      { label: "Edit", onClick: () => onSelect(h) },
      { label: "Duplicate", onClick: () => onDuplicate(h) },
      { label: "Delete", onClick: () => onDelete(h), danger: true },
    ]);

  return (
    <div className="page hosts-page">
      {IS_MAC_DESKTOP && (
        <header className="mac-host-header">
          <h1 title={group ?? "All hosts"}>{group ?? "All hosts"}</h1>
          <button className="secondary" title="Import hosts" onClick={onImport}>
            <DownloadIcon size={16} /><span>Import</span>
          </button>
          <button className="primary" onClick={() => onNew(group)}><PlusIcon size={16} />New host</button>
        </header>
      )}
      <form
        className="omnibar"
        onSubmit={(e) => {
          e.preventDefault();
          if (quick) onQuickConnect(quick);
          else if (sorted.length === 1) onConnect(sorted[0]);
        }}
      >
        <SearchIcon size={16} className="muted" />
        <input
          ref={search}
          placeholder={IS_MOBILE ? "Search or enter user@host" : "Search hosts, or type user@host to connect"}
          aria-label="Search hosts or connect"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {IS_MAC_DESKTOP && !query && <kbd>⌘ F</kbd>}
        {(IS_MOBILE || IS_MAC_DESKTOP) && query && (
          <button type="button" className="icon-btn" aria-label="Clear search" onClick={() => setQuery("")}>
            <CloseIcon size={18} />
          </button>
        )}
        {(quick || (query && sorted.length === 1)) && (
          <button type="submit" className="omnibar-connect">
            {IS_MOBILE ? "Connect" : "Connect ↵"}
          </button>
        )}
      </form>

      <div className="toolbar host-tools">
        {IS_MAC_DESKTOP ? (
          <strong className="mac-count">{sorted.length} {sorted.length === 1 ? "host" : "hosts"}</strong>
        ) : <>
          <button className="toolbar-btn" onClick={() => onNew(group)}>
            <PlusIcon size={16} /> New host
          </button>
          {onLocalTerminal && (
            <button className="toolbar-btn" onClick={onLocalTerminal}>
              <TerminalIcon size={16} /> Local terminal
            </button>
          )}
          {onImport && (
            <button className="toolbar-btn" onClick={onImport}>
              <DownloadIcon size={16} /> Import
            </button>
          )}
        </>}
        <div className="spacer" />
        <button className={`icon-btn ${layout === "grid" ? "on" : ""}`} onClick={() => setLayout("grid")} title="Grid">
          <GridIcon size={17} />
        </button>
        <button className={`icon-btn ${layout === "list" ? "on" : ""}`} onClick={() => setLayout("list")} title="List">
          <ListIcon size={17} />
        </button>
      </div>

      <div className="page-scroll">
        {!IS_MAC_DESKTOP && group && !query.trim() && (
          <div className="crumbs">
            <button className="link" onClick={() => setGroup(null)}>
              <ChevronLeft size={16} /> Hosts
            </button>
            <span className="muted">/</span>
            <strong>{group}</strong>
          </div>
        )}

        {showGroups && (
          <>
            <h2 className="section-title">Groups</h2>
            <div className={`cards ${layout}`}>
              {groups.map(([name, count]) => (
                <div key={name} className="card" onClick={() => setGroup(name)}>
                  <span className="group-icon">
                    <GroupIcon size={22} />
                  </span>
                  <div className="card-text">
                    <strong>{name}</strong>
                    <span>
                      {count} {count === 1 ? "Host" : "Hosts"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {!IS_MAC_DESKTOP && (sorted.length > 0 || !showGroups) && <h2 className="section-title">Hosts</h2>}
        {hosts.length === 0 && (
          <div className="empty-state">
            {IS_MOBILE && <TerminalIcon size={32} />}
            <p>No hosts yet. Add one, or type <code>ssh user@hostname</code> above to connect right away.</p>
            {!IS_MOBILE && <div className="empty-actions">
              <button className="primary" onClick={() => onNew(null)}>
                <PlusIcon size={16} /> New host
              </button>
              {onImport && (
                <button className="secondary" onClick={onImport}>
                  <DownloadIcon size={16} /> Import from Termius / SSH config
                </button>
              )}
            </div>}
          </div>
        )}
        {hosts.length > 0 && sorted.length === 0 && (
          <p className="muted">{query ? "No hosts match your search." : "No hosts in this group."}</p>
        )}
        <div className={`cards host-cards ${layout}`}>
          {IS_MAC_DESKTOP && layout === "list" && sorted.length > 0 && (
            <div className="mac-columns" aria-hidden="true">
              <span>Server</span><span className="mac-folder">Group</span><span className="mac-auth">Authentication</span><span />
            </div>
          )}
          {sorted.map((h) => (
            <div
              key={h.id}
              className={`card ${selectedId === h.id ? "selected" : ""}`}
              // Phones: tap connects, long-press or ✎ edits. Desktop: click edits, double-click connects.
              onClick={e => {
                if (IS_MOBILE) return onConnect(h);
                if (!IS_MAC_DESKTOP) return onSelect(h);
                window.clearTimeout(pendingEdit.current);
                if (e.detail === 1) pendingEdit.current = window.setTimeout(() => onSelect(h), 280);
              }}
              onDoubleClick={() => {
                window.clearTimeout(pendingEdit.current);
                if (!IS_MOBILE) onConnect(h);
              }}
              onContextMenu={(e) => hostMenu(e, h)}
              title={IS_MOBILE ? undefined : "Double-click to connect"}
            >
              <OsIcon os={h.os} />
              <div className="card-text">
                <strong>{h.label}</strong>
                <span>
                  {h.username}@{h.host}
                  {h.port !== 22 && `:${h.port}`}
                  {h.jumpHostId && ` · via ${hosts.find((j) => j.id === h.jumpHostId)?.label ?? "?"}`}
                </span>
              </div>
              {IS_MAC_DESKTOP && (
                <>
                  <span className="mac-folder" title={h.group ?? "Ungrouped"}>{h.group || "—"}</span>
                  <span className="mac-auth">
                    {h.authMethod === "key" ? <KeyIcon size={15} /> : h.authMethod === "agent" ? <UserIcon size={15} /> : <LockIcon size={15} />}
                    {h.authMethod === "key" ? "SSH key" : h.authMethod === "agent" ? "Agent" : "Password"}
                  </span>
                  <span className="mac-actions" onDoubleClick={e => e.stopPropagation()}>
                    <button className="icon-btn" aria-label={`Edit ${h.label}`} title="Edit host"
                      onClick={e => { e.stopPropagation(); onSelect(h); }}><EditIcon size={16} /></button>
                    <button className="mac-connect" aria-label={`Connect to ${h.label}`} title="Connect"
                      onClick={e => { e.stopPropagation(); if (e.detail < 2) onConnect(h); }}>
                      <TerminalIcon size={16} /><span>Connect</span>
                    </button>
                  </span>
                </>
              )}
              {IS_MOBILE && (
                <button
                  className="icon-btn card-edit"
                  aria-label={`Edit ${h.label}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect(h);
                  }}
                >
                  <EditIcon size={17} />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
      {menu.element}
    </div>
  );
}
