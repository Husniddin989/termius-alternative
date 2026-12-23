import { useEffect, useRef, useState, type RefObject } from "react";
import type { Terminal } from "@xterm/xterm";
import type { SshSession } from "../api";

export function MacScroll({ session, termRef, active }: {
  session: SshSession; termRef: RefObject<Terminal | null>; active: boolean;
}) {
  const [up, setUp] = useState(false);
  const [snapshot, setSnapshot] = useState<string | null>(null);
  const view = useRef<HTMLPreElement>(null);
  const busy = useRef(false);
  const request = useRef(0);
  function live() {
    request.current++;
    busy.current = false;
    setSnapshot(null);
    termRef.current?.scrollToBottom();
    termRef.current?.focus();
  }
  async function previous() {
    if (busy.current) return;
    busy.current = true;
    const id = ++request.current;
    setSnapshot("Loading tmux history…");
    try {
      const text = await session.scrollback();
      if (id === request.current) setSnapshot(text.trimEnd());
    } catch {
      if (id === request.current) setSnapshot("Could not load tmux history. Return to the terminal to retry.");
    }
  }
  useEffect(() => {
    if (view.current) {
      view.current.scrollTop = view.current.scrollHeight - view.current.clientHeight - 120;
      view.current.focus();

    }
  }, [snapshot, termRef]);
  useEffect(() => {
    if (!active) {
      request.current++;
      busy.current = false;
      setSnapshot(null);
      return;
    }
    // Parent initializes xterm after child effects.
    let cleanup: (() => void) | undefined;
    const frame = requestAnimationFrame(() => {
      const term = termRef.current;
      if (!term?.element) return;
      const host = term.element;
      const update = () => setUp(term.buffer.active.viewportY < term.buffer.active.baseY);
      const wheel = (event: WheelEvent) => {
        if (!session.resumeId || term.buffer.active.type !== "alternate" ||
            term.modes.mouseTrackingMode !== "none" || event.deltaY >= 0 || event.ctrlKey) return;
        event.preventDefault();
        event.stopPropagation();
        void previous();
      };
      host.addEventListener("wheel", wheel, { capture: true, passive: false });
      const subs = [term.onScroll(update), term.onResize(update), term.buffer.onBufferChange(update)];
      update();
      cleanup = () => {
        host.removeEventListener("wheel", wheel, true);
        subs.forEach(s => s.dispose());
      };
    });
    return () => { cancelAnimationFrame(frame); cleanup?.(); };
  }, [active, session, termRef]);
  return <>
    {snapshot !== null && <pre ref={view} className="tmux-snapshot" tabIndex={0}
      aria-label="Read-only tmux output" onKeyDown={e => { if (e.key === "Escape") live(); }}>{snapshot}</pre>}
    {(snapshot !== null || up || session.resumeId) && <button className="scroll-live secondary"
      onClick={snapshot !== null || up ? live : previous}>
      {snapshot !== null ? "↓ Live terminal" : up ? "↓ Oxiriga" : "↑ tmux scrollback"}
    </button>}
  </>;
}
