import { useId, useState, type ReactNode } from 'react';

type Layout = { width: 'balanced' | 'wide'; density: 'comfortable' | 'compact' };
const DEFAULT: Layout = { width: 'wide', density: 'comfortable' };
function read(area: string): Layout {
  try { const v = JSON.parse(localStorage.getItem(`locai.tai.workspace.${area}.v1`) ?? 'null'); return { width: v?.width === 'balanced' ? 'balanced' : 'wide', density: v?.density === 'compact' ? 'compact' : 'comfortable' }; } catch { return DEFAULT; }
}
/** Presentation presets only. Children keep identity while editing/saving; no session, permission or widget is hidden. */
export function TaiWorkspaceFrame({ area, children }: { area: string; children: ReactNode }) {
  const [saved, setSaved] = useState(() => read(area)), [draft, setDraft] = useState<Layout | null>(null), [note, setNote] = useState('');
  const id = useId(), layout = draft ?? saved;
  return <div className="tai-workspace" data-tai-workspace={area} data-layout-width={layout.width} data-layout-density={layout.density} data-customizing={!!draft}>
    <div className="tai-workspace-tools">
      <span>{draft ? 'Customize workspace' : 'Workspace layout'}</span>
      <button type="button" className="locai-pill" aria-expanded={!!draft} aria-controls={id} onClick={() => { setDraft({ ...saved }); setNote(''); }}>Customize</button>
    </div>
    <div className="tai-workspace-customize" id={id} hidden={!draft}>
      <p>Choose how this workspace fits your screen. All tools and safety controls stay available.</p>
      <label>Canvas width<select value={layout.width} onChange={e => setDraft({ ...layout, width: e.target.value as Layout['width'] })}><option value="wide">Use available space</option><option value="balanced">Centered workbench</option></select></label>
      <label>Panel spacing<select value={layout.density} onChange={e => setDraft({ ...layout, density: e.target.value as Layout['density'] })}><option value="comfortable">Comfortable</option><option value="compact">Compact</option></select></label>
      <div className="tl-actions"><button type="button" className="btn btn-primary" onClick={() => { try { localStorage.setItem(`locai.tai.workspace.${area}.v1`, JSON.stringify(layout)); setSaved(layout); setDraft(null); setNote('Layout saved for this workspace.'); } catch { setNote('This browser could not save the layout. Your changes are still here.'); } }}>Save layout</button><button type="button" className="btn btn-ghost" onClick={() => { setDraft(null); setNote('Layout changes cancelled.'); }}>Cancel</button><button type="button" className="btn btn-ghost" onClick={() => setDraft({ ...DEFAULT })}>Reset to default</button></div>
    </div>
    {note && <p className="tai-fine" role="status">{note}</p>}
    <div className="tai-workspace-content">{children}</div>
  </div>;
}
