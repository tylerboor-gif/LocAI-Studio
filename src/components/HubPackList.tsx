import { useEffect, useState } from 'react';
import { Surface, SurfaceHead, Toggle } from './ui';
import { folderLabel, formatPackBytes, loadPack, packCountLine, packKindLine, savePackChoice, toggleFolder, type PackView } from '../utils/hubPacks';

/* v6.8.7.5 Gate 6b — what a remote check would receive from this code job: a pre-ticked folder list with the entry count
   against the cap and the total size. Unticking a folder narrows what is sent; nothing leaves the Mac from here. */
export function HubPackList({ jobId, onChange, disabled }: { jobId: string; /** v6.8.7.5 Gate 7 — the consent sheet hears every change, so a changed pack clears the approval. */ onChange?: (view: PackView) => void; disabled?: boolean }) {
  const [view, setView] = useState<PackView | null>(null);
  const [busy, setBusy] = useState(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- onChange is the caller's listener, not an input to the load
  useEffect(() => { let live = true; void loadPack(jobId).then(v => { if (live) { setView(v); onChange?.(v); } }); return () => { live = false; }; }, [jobId]);
  if (!view) return null;
  if (!view.ok || !view.pack) return <p className="hub-fine" role="status" data-pack-list>Pack unavailable: {view.error ?? 'no answer from the launcher'}</p>;
  const pack = view.pack;
  const tick = async (folder: string, on: boolean) => {
    setBusy(true);
    try { const next = await savePackChoice(jobId, toggleFolder(view.choice, folder, on)); setView(next.ok ? next : { ...view, error: next.error }); if (next.ok) onChange?.(next); } finally { setBusy(false); }
  };
  return (
    <Surface level={2} className="hub-pack-list" aria-label="What a remote check receives" data-pack-list>
      <SurfaceHead level={4} title="What a remote check receives" help={packKindLine(pack)} />
      <p className={pack.overCap ? 'hub-attention' : 'hub-fine'} role="status" data-pack-count>
        {packCountLine(pack)}{pack.overCap ? ' · over the limit: untick a folder before a remote check can run' : ''}
      </p>
      {view.error && <p role="alert" className="hub-fine">{view.error}</p>}
      <ul className="hub-pack-folders">
        {pack.folders.map(f => (
          <li key={f.path} className="hub-pack-folder">
            <Toggle checked={f.ticked} disabled={busy || disabled} label={`Send ${folderLabel(f)}`} onChange={on => void tick(f.path, on)} />
            <span>{folderLabel(f)}</span>
            <span className="hub-fine">{f.ticked ? `${f.entries}${f.partial ? ` of ${f.total}` : ''} files · ${formatPackBytes(f.bytes)}` : `${f.total} files stay on this Mac`}</span>
          </li>
        ))}
      </ul>
    </Surface>
  );
}
