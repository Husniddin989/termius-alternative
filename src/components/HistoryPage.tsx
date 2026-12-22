import { useEffect, useState } from "react";
import { confirm } from "@tauri-apps/plugin-dialog";
import type { SshSession } from "../api";
import { loadHistory, removeCommand, visibleCommand } from "../history";
import { CopyIcon, SearchIcon, TrashIcon } from "./icons";

type Tab = { key: string; title: string; closed: boolean; session: SshSession };

export function HistoryPage({ tabs }: { tabs: Tab[] }) {
  const [source, setSource] = useState("");
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<string[]>(loadHistory);
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const session = tabs.find(t => t.key === source && !t.closed)?.session;

  useEffect(() => {
    let current = true;
    setNotice("");
    setLoading(!!session);
    setRows(session ? [] : loadHistory());
    if (!session) setSource("");
    else session.history().then(
      commands => { if (current) setRows(commands.filter(visibleCommand)); },
      () => { if (current) setNotice("Could not read shell history."); },
    ).finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [session]);

  async function remove(command?: string) {
    if (!command && !(await confirm("Clear Myterm history on this device? Shell history will stay unchanged."))) return;
    try {
      removeCommand(command);
      setRows(loadHistory());
      setNotice("");
    } catch { setNotice("Unable to update local history."); }
  }

  async function copy(command: string) {
    try {
      await navigator.clipboard.writeText(command);
      setNotice("Command copied.");
    } catch { setNotice("Clipboard unavailable. Select the command to copy it."); }
  }

  const filtered = rows.filter(row => row.toLowerCase().includes(query.trim().toLowerCase())).reverse();
  return (
    <div className="page history">
      <div className="page-head">
        <h1>History</h1>
        {!session && <button className="secondary" onClick={() => void remove()}>Clear all</button>}
      </div>
      <select aria-label="History source" value={source} onChange={e => setSource(e.target.value)}>
        <option value="">Myterm · This device</option>
        {tabs.filter(t => !t.closed).map(t => <option key={t.key} value={t.key}>Shell · {t.title}</option>)}
      </select>
      <p className="muted small">{session ? "Read-only Bash and Zsh history. Some shells save commands on exit." :
        "Up to 500 distinct commands seen at shell prompts on this device. Some commands may be omitted."}</p>
      <div className="omnibar">
        <SearchIcon size={18} />
        <input type="search" aria-label="Search commands" placeholder="Search commands" value={query}
          autoCapitalize="none" spellCheck={false} onChange={e => setQuery(e.target.value)} />
        <span className="muted">{filtered.length}</span>
      </div>
      <div role="status">{notice}</div>
      <div className="page-scroll">
        {!filtered.length && <p className="muted">{loading ? "Loading…" : query ? "No matches." : "No commands yet."}</p>}
        {filtered.map(command => (
          <div className="history-row" key={command}>
            <code dir="ltr">{command}</code>
            <button className="icon-btn" title="Copy command" onClick={() => void copy(command)}><CopyIcon /></button>
            {!session && <button className="icon-btn danger" title="Remove command" onClick={() => void remove(command)}><TrashIcon /></button>}
          </div>
        ))}
      </div>
    </div>
  );
}
