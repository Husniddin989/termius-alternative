// Only record input the terminal visibly echoed at a shell prompt. Never
// assume that a keystroke followed by Enter is a command (e.g. sudo).
const KEY = "myterm.echoedCommands";
const LEGACY = "commandHistory";
const LIMIT = 500;

export function visibleCommand(text: string) {
  return !!text && text.length <= 500 && text === text.trim() &&
    !/[\p{Cc}\p{Cf}\u2028\u2029]/u.test(text) &&
    !/(password|passwd|passphrase|secret|token|authorization|api[-_]?key|private[-_ ]key|bearer\s|gh[pousr]_|github_pat_|sk-[\w-]{12}|:\/\/[^/\s]+@|(?:^|\s)(?:-p\S+|--pass|-u\s+\S+:)|\b\w+=\S+)/i.test(text);
}

export function echoed(command: string, screen: string) {
  if (!visibleCommand(command) || !screen.endsWith(command)) return false;
  const prefix = screen.slice(0, -command.length);
  return /[$#%>❯➜] $/.test(prefix) && !/password|passphrase|token|secret/i.test(prefix);
}

export function loadHistory(): string[] {
  try {
    const entries: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(entries) ? entries.filter(x => typeof x === "string" && visibleCommand(x)).slice(-LIMIT) : [];
  } catch {
    return [];
  }
}

export function rememberCommand(command: string, screen: string) {
  if (!echoed(command, screen)) return;
  try {
    const next = loadHistory().filter(x => x !== command);
    localStorage.setItem(KEY, JSON.stringify([...next, command].slice(-LIMIT)));
  } catch {
    // Storage may be unavailable. Never interrupt the terminal.
  }
}

export function removeCommand(command?: string) {
  if (command === undefined) {
    localStorage.removeItem(LEGACY);
    localStorage.removeItem(KEY);
  } else {
    localStorage.setItem(KEY, JSON.stringify(loadHistory().filter(x => x !== command)));
  }
}
