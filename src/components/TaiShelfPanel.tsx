// ── TaiShelfPanel.tsx (v6.8.6.5 Gate 6) — the Shelf: folders Ty chose, previewed first, read on this Mac only ────────────
// Shared blocks only (docs/DESIGN_RULES.md). Nothing is read until Ty previews a folder; nothing is indexed until he adds it.
// Each folder shows its indexing state, last scan, what was left out and what failed, with Pause and Remove.
import { useCallback, useEffect, useState } from 'react';
import { Badge, Button, ButtonRow, Card, CardGrid, DetailPill, Field, Readout, ReadoutGrid, Surface, SurfaceHead, Toggle } from './ui';
import {
  addShelfFolder, indexShelfFolder, onShelfChange, pauseShelfFolder, previewShelfFolder, recentShelfAnswers, reconcileShelfOnce, resolveShelfCitation, resumeShelfFolder, revokeShelfFolder, setShelfPhone,
  shelfIndexing, shelfSources, shelfStatus, type ShelfAnswerRecord, type ShelfCitation, type ShelfFolder, type ShelfIndexReport, type ShelfPhone, type ShelfPreview, type ShelfSourceRecord, type ShelfStatus,
} from '../utils/knowing/shelf';
import { openPreview } from '../utils/preview';

const REASONS: Record<string, string> = {
  credential: 'Looks like a credential or secret', hidden: 'Hidden folders and app data', 'version-control': 'Version-control data', 'dependency-or-build': 'Build, dependency and cache folders',
  'app-package': 'App and library packages', 'model-file': 'Model files', symlink: 'Links (never followed)', 'not-a-file': 'Not regular files', 'cloud-placeholder': 'Not downloaded from iCloud',
  'archive-excluded': 'Archives (not read in this build)', 'unsupported-type': 'Other file types', 'too-large': 'Larger than the per-file limit', 'over-limit': 'Past the file-count or total-size limit', 'too-deep': 'Nested too deeply', unreadable: 'Couldn’t be read',
};
const TYPE: Record<string, string> = { text: 'Text', markdown: 'Markdown', pdf: 'PDF', docx: 'Word' };
const mb = (n: number) => n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024)).toLocaleString()} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
const when = (at: number | null) => at ? new Date(at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Not yet';
const STOPPED: Record<NonNullable<ShelfIndexReport['stopped']>, string> = { cancelled: 'Stopped.', paused: 'Paused before it finished.', revoked: 'Removed from the Shelf.', offline: 'The folder isn’t available (its drive may be disconnected).', 'not-local': 'Stopped: the folder’s drive isn’t confirmed as attached to this Mac, so it isn’t read.' };

/** v6.9 S1 (C2): what a phone he paired may find of these folders, beyond their documents by name. Both are off until he turns one on here. */
const ON_PHONE: ReadonlyArray<{ key: keyof ShelfPhone; title: string; says: string }> = [
  { key: 'pictures', title: 'Include Shelf pictures on your phone', says: 'Your phone also lists the pictures in these folders (PNG, JPEG, WebP, GIF and HEIC) and can open them. TIA does not read or look at them because of this.' },
  { key: 'spotlight', title: 'Let your phone search files in approved folders with Spotlight', says: 'What you type in Files on your phone is also looked for inside these files, in this Mac’s own index. Only the folders below, never the whole Mac, and no card asks you each time.' },
];

export function TaiShelfPanel() {
  const [status, setStatus] = useState<ShelfStatus | null>(null), [error, setError] = useState('');
  const [sources, setSources] = useState<ShelfSourceRecord[]>([]), [answers, setAnswers] = useState<ShelfAnswerRecord[]>([]);
  const [path, setPath] = useState(''), [preview, setPreview] = useState<ShelfPreview | null>(null), [busy, setBusy] = useState(''), [note, setNote] = useState('');
  const [reports, setReports] = useState<Record<string, ShelfIndexReport>>({});
  const load = useCallback(async () => {
    try { setStatus(await shelfStatus()); setError(''); } catch (e) { setError((e as Error).message); }
    setSources(await shelfSources()); setAnswers(await recentShelfAnswers());
  }, []);
  useEffect(() => { void load(); void reconcileShelfOnce(); return onShelfChange(() => { void load(); }); }, [load]);
  // A phone can turn one of its two off while this is open: how they stand is read again when he comes back to the page.
  useEffect(() => { const back = () => { if (document.visibilityState === 'visible') void load(); }; document.addEventListener('visibilitychange', back); window.addEventListener('focus', back); return () => { document.removeEventListener('visibilitychange', back); window.removeEventListener('focus', back); }; }, [load]);

  const run = async (label: string, fn: () => Promise<void>) => { setBusy(label); setNote(''); try { await fn(); } catch (e) { setNote((e as Error).message); } finally { setBusy(''); void load(); } };
  const index = (id: string) => run(`index:${id}`, async () => { const r = await indexShelfFolder(id); setReports(x => ({ ...x, [id]: r })); });
  const doPreview = () => run('preview', async () => { setPreview(null); setPreview(await previewShelfFolder(path)); });
  const doAdd = () => preview && run('add', async () => { const f = await addShelfFolder(preview.path, preview.digest); setPreview(null); setPath(''); void index(f.id); });

  return <div className="tai-shelf" data-tai-shelf>
    <Surface aria-labelledby="shelf-title">
      <SurfaceHead id="shelf-title" level={2} title="Shelf" help="Folders of your own documents that TIA can read and cite. Read and searched on this Mac only; no cloud model sees them. An iPhone you paired can open them, straight from this Mac." />
      {error && <p className="tai-fine" role="alert">{error}</p>}
      {status?.loadError && <p className="tai-fine" role="alert">{status.loadError}</p>}
      <p className="tai-fine">Ask TIA with the word “Shelf”, for example: “Check my Shelf: when does the warranty end?” Answers cite the file and lines. Search is by words in this build.</p>
    </Surface>

    <Surface aria-labelledby="shelf-phone" data-shelf-phone>
      <SurfaceHead id="shelf-phone" title="On your phone" help="A phone you paired opens the documents in these folders, by name. These two let it find more. Your phone can turn them off; only this Mac turns them on." />
      <CardGrid>{ON_PHONE.map(x => { const on = status?.phone?.[x.key] === true; return <Card key={x.key} data-shelf-phone-card={x.key} title={x.title} status={<Badge>{!status ? 'Unknown' : on ? 'On' : 'Off'}</Badge>} description={x.says}
        control={<Toggle checked={on} disabled={!status || !!status.loadError || !!busy} label={x.title} showState={false} data-shelf-phone-toggle={x.key} onChange={v => void run(`phone:${x.key}`, async () => { await setShelfPhone({ [x.key]: v }); })} />} />; })}</CardGrid>
    </Surface>

    <Surface aria-labelledby="shelf-add">
      <SurfaceHead id="shelf-add" title="Add a folder" help="Preview first: you see what would be read and what is left out before anything is opened." />
      <ButtonRow>
        <Field width="lg" aria-label="Folder path" placeholder="/Users/you/Documents/Shelf" value={path} onChange={e => { setPath(e.target.value); setPreview(null); }} />
        <Button onClick={() => void doPreview()} disabled={!path.trim() || !!busy}>{busy === 'preview' ? 'Looking…' : 'Preview'}</Button>
      </ButtonRow>
      {preview && <div data-shelf-preview>
        <ReadoutGrid>
          <Readout label="Will be read" value={preview.summary.included.toLocaleString()} unit=" files" hint={mb(preview.summary.bytes)} />
          <Readout label="Left out" value={preview.summary.excluded.toLocaleString()} hint="Reasons below" tone={preview.summary.excluded ? 'warn' : undefined} />
          {Object.entries(preview.summary.byType).map(([t, n]) => <Readout key={t} label={TYPE[t] ?? t} value={n.toLocaleString()} />)}
        </ReadoutGrid>
        <p className="tai-fine">{preview.path}{preview.truncated ? ' · the folder is very large; only part of it was looked at' : ''}</p>
        <ul className="tai-fine">{Object.entries(preview.summary.byReason).map(([r, n]) => <li key={r}>{REASONS[r] ?? r}: {n.toLocaleString()}</li>)}</ul>
        <DetailPill title="Files that will be read" hint={`${preview.included.length.toLocaleString()} shown`}><ul className="tai-fine">{preview.included.map(f => <li key={f.rel}>{f.rel} · {TYPE[f.type]} · {mb(f.size)}</li>)}</ul></DetailPill>
        <DetailPill title="Left out, and why" hint={`${preview.excluded.length.toLocaleString()} shown`}><ul className="tai-fine">{preview.excluded.map(f => <li key={f.rel}>{f.rel}{f.dir ? '/' : ''} · {REASONS[f.reason] ?? f.reason}</li>)}</ul></DetailPill>
        <p className="tai-fine">The Shelf skips credentials, hidden app data, version control, build and dependency folders, model files and links, but no list can catch every secret. Choose a folder that only holds documents you're happy for TIA to read.</p>
        <ButtonRow><Button variant="primary" onClick={() => void doAdd()} disabled={!!busy || !preview.summary.included}>{busy === 'add' ? 'Adding…' : 'Add to Shelf and index'}</Button><Button variant="quiet" onClick={() => setPreview(null)}>Cancel</Button></ButtonRow>
      </div>}
      {note && <p className="tai-fine" role="status">{note}</p>}
    </Surface>

    {status?.folders.map(f => <FolderCard key={f.id} folder={f} sources={sources.filter(s => s.folderId === f.id)} report={reports[f.id]} busy={busy}
      onIndex={() => void index(f.id)} onPause={() => void run(`pause:${f.id}`, async () => { await pauseShelfFolder(f.id); })} onResume={() => void run(`resume:${f.id}`, async () => { await resumeShelfFolder(f.id); void index(f.id); })}
      onRemove={() => void run(`remove:${f.id}`, async () => { const r = await revokeShelfFolder(f.id); setNote(`Removed ${f.label} from the Shelf: ${r.removed} document(s) out of TIA's reach.${r.launcher === 'unreachable' ? ' The launcher didn’t answer; it will refuse the folder once it does.' : ''}`); })} />)}

    {answers.length > 0 && <Surface aria-labelledby="shelf-citations">
      <SurfaceHead id="shelf-citations" title="Citations from recent answers" help="Opens the exact lines TIA was given. If the document changed or left the Shelf since, it says so." />
      {answers.map(a => <DetailPill key={`${a.turnId}${a.at}`} title={when(a.at)} hint={`${a.citations.length} source(s)${a.dropped.length ? ` · ${a.dropped.length} left out` : ''}`}>
        <ButtonRow>{a.citations.map(c => <CitationButton key={c.label} c={c} />)}</ButtonRow>
      </DetailPill>)}
    </Surface>}
  </div>;
}

function FolderCard({ folder: f, sources, report, busy, onIndex, onPause, onResume, onRemove }: { folder: ShelfFolder; sources: ShelfSourceRecord[]; report?: ShelfIndexReport; busy: string; onIndex: () => void; onPause: () => void; onResume: () => void; onRemove: () => void }) {
  const indexed = sources.filter(s => s.revision.lifecycle === 'active' && !s.failure), failed = sources.filter(s => s.failure);
  const indexing = shelfIndexing(f.id);
  const state = f.availability !== 'online' ? (f.availability === 'offline' ? 'Not available · drive disconnected?' : 'Replaced by a different folder · not read') : f.state === 'paused' ? 'Paused · not indexed and not read' : indexing ? 'Indexing…' : 'Ready';
  return <Surface level={1} data-shelf-folder={f.id} aria-label={`Shelf folder ${f.label}`}>
    <SurfaceHead title={f.label} help={f.path} actions={<ButtonRow>
      {f.state === 'active' ? <Button variant="quiet" size="sm" onClick={onIndex} disabled={indexing || !!busy || f.availability !== 'online'}>Check for changes</Button> : null}
      {f.state === 'active' ? <Button variant="quiet" size="sm" onClick={onPause} disabled={!!busy}>Pause</Button> : <Button size="sm" onClick={onResume} disabled={!!busy}>Resume</Button>}
      <Button variant="danger" size="sm" onClick={onRemove} disabled={!!busy}>Remove</Button>
    </ButtonRow>} />
    <ReadoutGrid>
      <Readout label="State" value={state} tone={f.availability !== 'online' ? 'bad' : f.state === 'paused' ? 'warn' : 'ok'} />
      <Readout label="Documents indexed" value={indexed.length.toLocaleString()} hint={`${indexed.reduce((n, s) => n + s.chunks, 0).toLocaleString()} passages`} />
      <Readout label="Couldn’t read" value={failed.length.toLocaleString()} tone={failed.length ? 'warn' : undefined} />
      <Readout label="Last scan" value={when(f.lastScanAt)} hint={`Consent ${when(f.consentedAt)} · ${f.policyRevision}`} />
    </ReadoutGrid>
    {report && <p className="tai-fine" role="status">{report.stopped ? STOPPED[report.stopped] : 'Up to date.'} {report.added} added · {report.updated} updated · {report.moved} moved · {report.removed} removed · {report.unchanged} unchanged{report.failed.length ? ` · ${report.failed.length} couldn’t be read` : ''}</p>}
    {failed.length > 0 && <DetailPill title="Couldn’t read" hint={`${failed.length}`}><ul className="tai-fine">{failed.map(s => <li key={s.sourceId}>{s.rel} · {s.failure!.detail}</li>)}</ul></DetailPill>}
  </Surface>;
}

function CitationButton({ c }: { c: ShelfCitation }) {
  const [gone, setGone] = useState('');
  const open = async () => {
    const r = await resolveShelfCitation(c);
    if (!r.ok) { setGone(r.detail); return; }
    openPreview({ kind: 'file', title: `${r.rel} · lines ${r.range.start}–${r.range.end}`, name: 'cited-lines.txt', text: r.text, source: 'Shelf · the exact version TIA was given' });
  };
  return <span data-shelf-citation={c.label}><Button variant="quiet" size="sm" onClick={() => void open()}>[{c.label}] {c.rel}, lines {c.range.start}–{c.range.end}</Button>{gone && <span className="tai-fine" role="status"> Unavailable: {gone}</span>}</span>;
}
