import { taiPrefGet, taiPrefSet } from '../utils/tai/prefsStore';
import { createContext, useContext, useId, useState, type CSSProperties, type ReactNode } from 'react';
import { Select, SettingLayout } from './ui';

type Span = 4 | 6 | 8 | 12;
type Arrangement = { order: string[]; spans: Record<string, Span> };
type Layout = { width: 'balanced' | 'wide'; density: 'comfortable' | 'compact'; boards?: Record<string, Arrangement> };
const DEFAULT: Layout = { width: 'wide', density: 'comfortable' };
function read(area: string): Layout {
  try { const v = JSON.parse(taiPrefGet(`locai.tai.workspace.${area}.v1`) ?? 'null'); return { width: v?.width === 'balanced' ? 'balanced' : 'wide', density: v?.density === 'compact' ? 'compact' : 'comfortable', boards: v?.boards && typeof v.boards === 'object' ? v.boards : {} }; } catch { return DEFAULT; }
}
const BoardContext = createContext<{ layout: Layout; editing: boolean; arrange: (id: string, value: Arrangement) => void }>({ layout: DEFAULT, editing: false, arrange() {} });
/** Per-subspace layout only. Save/Cancel never remount a widget or change its authority. */
/** `arrangeable` false: the page has no panels to arrange (the Desk Lab), so it shows no Customize control. */
export function TaiWorkspaceFrame({ area, children, arrangeable = true }: { area: string; children: ReactNode; arrangeable?: boolean }) {
  const [saved, setSaved] = useState(() => read(area)), [draft, setDraft] = useState<Layout | null>(null), [note, setNote] = useState('');
  const id = useId(), layout = draft ?? saved;
  const arrange = (board: string, value: Arrangement) => setDraft(d => d ? { ...d, boards: { ...d.boards, [board]: value } } : d);
  return <BoardContext.Provider value={{ layout, editing: !!draft, arrange }}><div className="tai-workspace" data-tai-workspace={area} data-layout-width={layout.width} data-layout-density={layout.density} data-customizing={!!draft}>
    {arrangeable && <div className="tai-workspace-tools"><span>{draft ? 'Arrange your workbench' : 'Your workspace'}</span><button type="button" className="locai-pill" aria-expanded={!!draft} aria-controls={id} disabled={!!draft} onClick={() => { setDraft(structuredClone(saved)); setNote(''); }}>Customize</button></div>}
    <div className="tai-workspace-customize" id={id} hidden={!draft}>
      <p>Move panels earlier or later and choose their width using the controls above each panel. Nothing is hidden. Changes stay in preview until you save.</p>
      <SettingLine label="Canvas width"><Select label="Canvas width" value={layout.width} onChange={v => setDraft({ ...layout, width: v })} options={[{ value: 'wide', label: 'Use available space' }, { value: 'balanced', label: 'Centered workbench' }]} /></SettingLine>
      <SettingLine label="Panel spacing"><Select label="Panel spacing" value={layout.density} onChange={v => setDraft({ ...layout, density: v })} options={[{ value: 'comfortable', label: 'Comfortable' }, { value: 'compact', label: 'Compact' }]} /></SettingLine>
      <div className="tl-actions"><button type="button" className="btn btn-primary" onClick={() => { try { taiPrefSet(`locai.tai.workspace.${area}.v1`, JSON.stringify(layout)); setSaved(layout); setDraft(null); setNote('Layout saved for this workspace.'); } catch { setNote('This browser could not save the layout. Your preview is still here.'); } }}>Save layout</button><button type="button" className="btn btn-ghost" onClick={() => { setDraft(null); setNote('Layout changes cancelled.'); }}>Cancel</button><button type="button" className="btn btn-ghost" onClick={() => setDraft({ ...DEFAULT })}>Reset to default</button></div>
    </div>
    {note && <p className="tai-fine" role="status">{note}</p>}
    {/* v6.8.8.3 corrective G2: on TIA's pages a setting's control sits beside its label (ui SettingLayout). */}
    <div className="tai-workspace-content"><SettingLayout kind="beside">{children}</SettingLayout></div>
  </div></BoardContext.Provider>;
}
/** v6.8.6.4 Gate 5: a label beside its control (the frame's own settings), not a native select inside a label. */
function SettingLine({ label, children }: { label: string; children: ReactNode }) { return <div className="tai-workspace-setting"><span>{label}</span>{children}</div>; }
export type TaiBoardPanel = { id: string; title: string; span: Span; content: ReactNode };
/** Stable keyed panels preserve live instruments through reorder, resize, Save, Cancel and Reset. */
export function TaiBoard({ id, panels }: { id: string; panels: TaiBoardPanel[] }) {
  const { layout, editing, arrange } = useContext(BoardContext), saved = layout.boards?.[id];
  const order = Array.isArray(saved?.order) ? saved.order : [];
  const ordered = [...panels].sort((a,b) => { const rank = (p: TaiBoardPanel) => order.includes(p.id) ? order.indexOf(p.id) : order.length + panels.indexOf(p); return rank(a)-rank(b); });
  const spans = Object.fromEntries(panels.map(p => [p.id, [4,6,8,12].includes(saved?.spans?.[p.id] ?? 0) ? saved!.spans[p.id] : p.span])) as Record<string, Span>;
  const move = (index: number, delta: number) => { const next = ordered.map(p => p.id); [next[index],next[index+delta]]=[next[index+delta],next[index]]; arrange(id,{ order: next, spans }); };
  return <div className="tai-board" data-tai-board={id}>{ordered.map((p,i) => <div key={p.id} className="tai-board-panel" data-tai-panel={p.id} style={{ '--tai-panel-span': spans[p.id] } as CSSProperties}>
    {editing && <div className="tai-panel-arrange" role="group" aria-label={`Arrange ${p.title}`}><strong>{p.title}</strong><button type="button" className="locai-pill" disabled={i===0} aria-label={`Move ${p.title} earlier`} onClick={() => move(i,-1)}>↑ Earlier</button><button type="button" className="locai-pill" disabled={i===ordered.length-1} aria-label={`Move ${p.title} later`} onClick={() => move(i,1)}>↓ Later</button><Select label={`${p.title} panel width`} width="sm" value={String(spans[p.id]) as `${Span}`} onChange={v => arrange(id,{ order: ordered.map(x => x.id), spans: { ...spans, [p.id]: Number(v) as Span } })} options={([[4,'One third'],[6,'Half'],[8,'Two thirds'],[12,'Full']] as const).map(([value,label]) => ({ value: String(value) as `${Span}`, label }))} /></div>}
    {p.content}
  </div>)}</div>;
}
