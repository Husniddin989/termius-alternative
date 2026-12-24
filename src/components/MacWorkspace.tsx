import { createContext, useContext, useState, type CSSProperties } from "react";
import { type Host } from "../api";
import { labels, matches } from "../keyword";
import { IS_MAC_DESKTOP } from "../platform";
import { KeyIcon, SearchIcon } from "./icons";

const fonts = ["Menlo", "Monaco", "SF Mono", "Courier New", "monospace"];
const defaults = {
  width: 248, ui: 14, size: 14, font: "Menlo", highlight: false, custom: false,
  palette: ["#10151d", "#19212d", "#e6eef6", "#73e2c1"],
  tones: ["#ff7479", "#ffce39", "#8cdb70", "#64afff", "#a49bff", "#ec79b7"],
};
type Prefs = typeof defaults;
const key = "myterm.mac.design.v1";
export const MacContext = createContext({ prefs: defaults, update: (_: Partial<Prefs>) => {} });
const clamp = (v:number, min:number, max:number) => Math.max(min, Math.min(max, Math.round(v)));
function initial(): Prefs {
  if (!IS_MAC_DESKTOP) return defaults;
  try {
    const p: Prefs = JSON.parse(localStorage.getItem(key) || "null");
    if (!p || !fonts.includes(p.font) || ![p.width,p.ui,p.size].every(Number.isFinite) ||
        p.tones.length !== 6 || p.palette.length !== 4 ||
        ![...p.palette,...p.tones].every(v => /^#[0-9a-f]{6}$/i.test(v))) return defaults;
    return {...defaults, ...p, width:clamp(p.width,214,320), ui:clamp(p.ui,12,16), size:clamp(p.size,12,24)};
  } catch { return defaults; }
}
export function useMacDesign(midnight: boolean) {
  const [prefs, set] = useState(initial);
  function update(patch: Partial<Prefs>) {
    const next = {...prefs, ...patch};
    set(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* Session only */ }
  }
  const [bg, side, fg, accent] = prefs.custom ? prefs.palette : defaults.palette;
  const ink = [1,3,5].reduce((sum,i,j) => sum + parseInt(accent.slice(i,i+2),16)*[.299,.587,.114][j],0);
  const style = !IS_MAC_DESKTOP ? undefined : {
    "--rail": "min("+prefs.width+"px, 34vw)", "--ui": prefs.ui+"px",
    "--term-size": prefs.size+"px", "--term-font": '"'+prefs.font+'", monospace',
    ...(prefs.custom || midnight ? {"--bg":bg,"--surface":side,"--surface-2":side,"--input":bg,
      "--mac-rail":side,"--mac-surface":side,"--mac-panel":side,"--mac-canvas":bg,
      "--text":fg,"--muted":"color-mix(in srgb,var(--text) 74%,var(--bg))",
      "--accent":accent,"--mac-tint":accent,"--accent-strong":accent,
      "--accent-ink":ink>145?"#111723":"#ffffff","--accent-soft":"color-mix(in srgb,var(--accent) 14%,transparent)"} : {}),
  } as CSSProperties;
  return { prefs, update, style, palette: prefs.custom ? prefs.palette : defaults.palette };
}

export function RailHandle() {
  const {prefs, update} = useContext(MacContext);
  return <div className="rail-handle" role="separator" aria-label="Sidebar width" aria-orientation="vertical"
    aria-valuemin={214} aria-valuemax={320} aria-valuenow={prefs.width} tabIndex={0}
    onPointerDown={e => e.currentTarget.setPointerCapture(e.pointerId)}
    onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) update({width:clamp(e.clientX,214,320)}); }}
    onDoubleClick={() => update({width:248})}
    onKeyDown={e => { if (["ArrowLeft","ArrowRight"].includes(e.key)) update({width:clamp(prefs.width+(e.key==="ArrowLeft"?-8:8),214,320)}); }} />;
}

export function KeychainPage({hosts, edit}: {hosts:Host[]; edit:(h:Host)=>void}) {
  const [q,set] = useState("");
  const rows = hosts.filter(h => h.authMethod !== "agent" && [h.label,h.username,h.host].some(s=>s.toLowerCase().includes(q.trim().toLowerCase())));
  return <div className="page"><div className="page-head"><h1>Keychain</h1></div>
    <p className="muted">Host credentials · Open a host to manage its password or SSH key.</p>
    <div className="omnibar"><SearchIcon/><input type="search" placeholder="Search credentials" value={q} onChange={e=>set(e.target.value)} /></div>
    <div className="page-scroll">{rows.map(h=><button key={h.id} className="credential-row" onClick={()=>edit(h)}>
      <KeyIcon/><span className="card-text"><strong>{h.label}</strong><span>{h.username}@{h.host}</span></span>
      <span>{h.authMethod==="password"?"Password":h.keyPath?.startsWith("myterm-key:")?"Saved SSH key":"SSH key file"}</span>
      <span className="link">Manage</span></button>)}
      {!rows.length && <p className="muted">No matching password or SSH key hosts.</p>}</div></div>;
}

export function MacAppearance() {
  const {prefs:p,update} = useContext(MacContext);
  function picker(group:"palette"|"tones",label:string,i:number) {
    return <label key={label}>{label}<input type="color" value={p[group][i]} onChange={e=>{
      const next=p[group].slice(); next[i]=e.target.value;update({[group]:next});
    }}/></label>;
  }
  const log = ["ERROR Connection refused 10.0.2.12","WARN Retry in 5s","INFO Connecting to replica","DEBUG MAC 02:42:ac:11:00:02","OK Connected"];
  return <>
    <section className="settings-card mac-appearance">
      <h2>Typography & colours</h2>
      <div className="pref-grid">
        <label>Terminal font<select value={p.font} onChange={e=>update({font:e.target.value})}>{fonts.map(f=><option key={f}>{f}</option>)}</select></label>
        {(["ui","size"] as const).map(k=><label key={k}>{k==="ui"?"Interface":"Terminal"} size
          <select value={p[k]} onChange={e=>update({[k]:Number(e.target.value)})}>{Array.from({length:k==="ui"?5:13},(_,i)=><option key={i} value={12+i}>{12+i} px</option>)}</select></label>)}
        <label>Custom theme<input type="checkbox" checked={p.custom} onChange={e=>update({custom:e.target.checked})}/></label>
        {p.custom && ["Background","Sidebar","Text","Accent"].map((name,i)=>picker("palette",name,i))}
      </div>
    </section>
    <section className="settings-card mac-appearance">
      <label className="setting-row"><strong>Keyword highlighting</strong>
        <input type="checkbox" checked={p.highlight} onChange={e=>update({highlight:e.target.checked})}/></label>
      {p.highlight && <div className="pref-grid">{labels.map((name,i)=>picker("tones",name,i))}</div>}
      <div className="terminal-preview">{log.map(line=>{
        let end=0;
        return <div key={line}>{p.highlight && matches(line).map(({start,length,kind})=>{
          const before=line.slice(end,start);end=start+length;
          return <span key={start}>{before}<span style={{color:p.tones[kind]}}>{line.slice(start,end)}</span></span>;
        })}{line.slice(end)}</div>;
      })}</div>
      <button className="secondary" onClick={()=>update({...defaults,width:p.width})}>Reset fonts & colours</button>
    </section>
  </>;
}
