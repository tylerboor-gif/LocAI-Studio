import { createContext, useContext, useId, useState, type CSSProperties, type ReactNode } from 'react';

type Span = 4 | 6 | 8 | 12;
type Arrangement = { order: string[]; spans: Record<string, Span> };
type Layout = { width: 'balanced' | 'wide'; density: 'comfortable' | 'compact'; boards?: Record<string, Arrangement> };
const DEFAULT: Layout = { width: 'wide', density: 'comfortable' };
function read(area: string): Layout {
  try { const v = JSON.parse(localStorage.getItem(`locai.tai.workspace.${area}.v1`) ?? 'null'); return { width: v?.width === 'balanced' ? 'balanced' : 'wide', density: v?.density === 'compact' ? 'compact' : 'comfortable', boards: v?.boards && typeof v.boards === 'object' ? v.boards : {} }; } catch { return DEFAULT; }
}
const BoardContext = createContext<{ layout: Layout; editing: boolean; arrange: (id: string, value: Arrangement) => void }>({ layout: DEFAULT, editing: false, arrange() {} });
/** Per-subspace layout only. Save/Cancel never remount a widget or change its authority. */
export function TaiWorkspaceFrame({ area, children }: { area: string; children: ReactNode }) {
  const [saved, setSaved] = useState(() => read(area)), [draft, setDraft] = useState<Layout | null>(null), [note, setNote] = useState('');
  const id = useId(), layout = draft ?? saved;
  const arrange = (board: string, value: Arrangement) => setDraft(d => d ? { ...d, boards: { ...d.boards, [board]: value } } : d);
  return <BoardContext.Provider value={{ layout, editing: !!draft, arrange }}><div className="tai-workspace" data-tai-workspace={area} data-layout-width={layout.width} data-layout-density={layout.density} data-customizing={!!draft}>
    <div className="tai-workspace-tools"><span>{draft ? 'Arrange your workbench' : 'Your workspace'}</span><button type="button" className="locai-pill" aria-expanded={!!draft} aria-controls={id} disabled={!!draft} onClick={() => { setDraft(structuredClone(saved)); setNote(''); }}>Customize</button></div>
    <div className="tai-workspace-customize" id={id} hidden={!draft}>
      <p>Move panels earlier or later and choose their width using the controls above each panel. Nothing is hidden. Changes stay in preview until you save.</p>
      <label>Canvas width<select value={layout.width} onChange={e => setDraft({ ...layout, width: e.target.value as Layout['width'] })}><option value="wide">Use available space</option><option value="balanced">Centered workbench</option></select></label>
      <label>Panel spacing<select value={layout.density} onChange={e => setDraft({ ...layout, density: e.target.value as Layout['density'] })}><option value="comfortable">Comfortable</option><option value="compact">Compact</option></select></label>
      <div className="tl-actions"><button type="button" className="btn btn-primary" onClick={() => { try { localStorage.setItem(`locai.tai.workspace.${area}.v1`, JSON.stringify(layout)); setSaved(layout); setDraft(null); setNote('Layout saved for this workspace.'); } catch { setNote('This browser could not save the layout. Your preview is still here.'); } }}>Save layout</button><button type="button" className="btn btn-ghost" onClick={() => { setDraft(null); setNote('Layout changes cancelled.'); }}>Cancel</button><button type="button" className="btn btn-ghost" onClick={() => setDraft({ ...DEFAULT })}>Reset to default</button></div>
    </div>
    {note && <p className="tai-fine" role="status">{note}</p>}
    <div className="tai-workspace-content">{children}</div>
  </div></BoardContext.Provider>;
}
export type TaiBoardPanel = { id: string; title: string; span: Span; content: ReactNode };
/** Stable keyed panels preserve live instruments through reorder, resize, Save, Cancel and Reset. */
export function TaiBoard({ id, panels }: { id: string; panels: TaiBoardPanel[] }) {
  const { layout, editing, arrange } = useContext(BoardContext), saved = layout.boards?.[id];
  const order = Array.isArray(saved?.order) ? saved.order : [];
  const ordered = [...panels].sort((a,b) => { const rank = (p: TaiBoardPanel) => order.includes(p.id) ? order.indexOf(p.id) : order.length + panels.indexOf(p); return rank(a)-rank(b); });
  const spans = Object.fromEntries(panels.map(p => [p.id, [4,6,8,12].includes(saved?.spans?.[p.id] ?? 0) ? saved!.spans[p.id] : p.span])) as Record<string, Span>;
  const move = (index: number, delta: number) => { const next = ordered.map(p => p.id); [next[index],next[index+delta]]=[next[index+delta],next[index]]; arrange(id,{ order: next, spans }); };
  return <div className="tai-board" data-tai-board={id}>{ordered.map((p,i) => <div key={p.id} className="tai-board-panel" data-tai-panel={p.id} style={{ '--tai-panel-span': spans[p.id] } as CSSProperties}>
    {editing && <div className="tai-panel-arrange" role="group" aria-label={`Arrange ${p.title}`}><strong>{p.title}</strong><button type="button" className="locai-pill" disabled={i===0} aria-label={`Move ${p.title} earlier`} onClick={() => move(i,-1)}>↑ Earlier</button><button type="button" className="locai-pill" disabled={i===ordered.length-1} aria-label={`Move ${p.title} later`} onClick={() => move(i,1)}>↓ Later</button><label>Width<select aria-label={`${p.title} panel width`} value={spans[p.id]} onChange={e => arrange(id,{ order: ordered.map(x => x.id), spans: { ...spans, [p.id]: Number(e.target.value) as Span } })}>{([[4,'One third'],[6,'Half'],[8,'Two thirds'],[12,'Full']] as const).map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label></div>}
    {p.content}
  </div>)}</div>;
}
