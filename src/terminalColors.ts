import type { Terminal, IMarker } from "@xterm/xterm";
import { matches } from "./keyword";

// Keep only visible markers, outside the byte stream and the copied text.
export function colorOutput(term: Terminal, colors: string[], tmux = false) {
  const marked = new Map<number, { text: string; markers: IMarker[] }>();
  let frame = 0;
  function refresh() {
    frame = 0;
    const buf = term.buffer.active;
    const first = buf.viewportY;
    const end = buf.type === "normal" || tmux ? first + term.rows : first;
    for (const [row, entry] of marked) {
      if (row < first || row >= end || entry.markers.some(m => m.isDisposed || m.line !== row) ||
          buf.getLine(row)?.translateToString(true) !== entry.text) {
        entry.markers.forEach(m => m.dispose());
        marked.delete(row);
      }
    }
    for (let row = first; row < end; row++) {
      if (marked.has(row)) continue;
      const line = buf.getLine(row);
      if (!line) continue;
      const text = line.translateToString(true);
      const markers: IMarker[] = [];
      const hits = matches(text);
      let column = 0, offset = 0;
      for (const hit of hits) {
        while (offset < hit.start && column < line.length) {
          const cell = line.getCell(column++);
          if (cell?.getWidth()) offset += cell.getChars().length || 1;
        }
        while (column < line.length && !line.getCell(column)?.getWidth()) column++;
        if (column + hit.length > line.length) continue;
        // Respect explicit ANSI colours from the remote program.
        if (!line.getCell(column)?.isFgDefault()) continue;
        const marker = term.registerMarker(row - buf.baseY - buf.cursorY);
        if (!marker) continue;
        if (term.registerDecoration({marker, x: column, width: hit.length, foregroundColor: colors[hit.kind]}))
          markers.push(marker);
        else marker.dispose();
      }
      marked.set(row, {text, markers});
    }
  }
  const queue = () => { if (!frame) frame = requestAnimationFrame(refresh); };
  const clear = () => {
    marked.forEach(entry => entry.markers.forEach(m => m.dispose()));
    marked.clear();
  };
  const subs = [term.onWriteParsed(queue), term.onScroll(queue), term.onResize(queue),
    term.buffer.onBufferChange(() => { clear(); queue(); })];
  queue();
  return () => {
    cancelAnimationFrame(frame);
    subs.forEach(s => s.dispose());
    clear();
  };
}
