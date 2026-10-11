import { useState, useEffect, useRef, useCallback } from 'react';
import {
  planExport, buildPart, readStorage, formatBytes, importArchivePart,
  MAX_PART_BYTES,
  type ArchivePlan, type StorageReadout,
} from '../utils/archiveExport';
import {
  getLastArchiveExportAt, setLastArchiveExportAt, isArchiveExportStale,
  collectStateBundle, ARCHIVE_STALE_DAYS,
} from '../hooks/useStorage';
import type { HistoryEntry } from '../types';

interface Props {
  /** In-memory sidebar history — carried in state.json alongside the archive */
  history: HistoryEntry[];
  /** Called after an import so the Gallery re-reads IndexedDB */
  onImported?: () => void;
  /** Restores prompts/projects from a part-1 state.json, if the caller wants them */
  onRestoreState?: (state: unknown) => void;
}

type Phase = 'idle' | 'scanning' | 'ready' | 'building' | 'staged' | 'done' | 'importing' | 'error';

function relTime(ts: number): string {
  if (!ts) return 'never';
  const d = Math.floor((Date.now() - ts) / 86400000);
  if (d === 0) return 'today';
  if (d === 1) return 'yesterday';
  return `${d} days ago`;
}

/**
 * ArchiveBackup — the real backup surface for the spine (v3.6).
 *
 * Lives in the Gallery because the archive is provider-neutral and the Gallery is
 * its home; the per-space Account tabs keep their small settings/prompt JSON.
 *
 * Safari cancels concurrent programmatic downloads, so multi-part exports are
 * STAGED: build one part, hand it over, wait for the user to click for the next.
 * Nothing here ever triggers two downloads in one gesture.
 */
export function ArchiveBackup({ history, onImported, onRestoreState }: Props) {
  const [storage, setStorage] = useState<StorageReadout | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [plan, setPlan] = useState<ArchivePlan | null>(null);
  const [nextPart, setNextPart] = useState(1);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [lastAt, setLastAt] = useState(() => getLastArchiveExportAt());
  const fileRef = useRef<HTMLInputElement>(null);
  /** v5.5.0.2 — part numbers already restored this session, so the same file
   *  twice is named rather than silently re-applied. */
  const donePartsRef = useRef<string[]>([]);
  const [lastFile, setLastFile] = useState('');
  const urlRef = useRef<string>('');

  const refreshStorage = useCallback(() => { void readStorage().then(setStorage); }, []);
  useEffect(() => { refreshStorage(); }, [refreshStorage]);
  // Release the last object URL when this card unmounts — a part can be hundreds
  // of megabytes and an un-revoked URL pins all of it.
  useEffect(() => () => { if (urlRef.current) URL.revokeObjectURL(urlRef.current); }, []);

  const stale = isArchiveExportStale(lastAt);

  /* v5.5.0.3 — the two exports the Chrome migration actually needed.
     `sinceOverride` is a user-picked date (media included) so the entries a
     broken part left without pictures can be re-exported without a full run.
     `stateOnly` is the "everything that is not a picture" export — collections,
     favourites, references, memory, settings, spend — a few MB, importable on
     its own, so a bad part can never take the library state down with it. */
  async function scan(
    incremental: boolean,
    includeMedia = true,
    opts: { sinceOverride?: number; stateOnly?: boolean } = {},
  ) {
    setError(''); setPlan(null); setNextPart(1);
    setPhase('scanning');
    setMessage('Measuring the archive…');
    try {
      const since = opts.sinceOverride ?? (incremental ? getLastArchiveExportAt() : 0);
      setMessage(opts.stateOnly ? 'Gathering library state (no media)…'
        : includeMedia ? 'Measuring the archive…' : 'Measuring records (no media)…');
      const p = await planExport(since, (done, total) => setProgress({ done, total }),
        { includeMedia, stateOnly: opts.stateOnly });
      setPlan(p);
      setPhase('ready');
      if (p.mode === 'state') {
        setMessage(`Library state: ${p.collections.length} collections, ${p.chatProjects.length} projects/roundtables, `
          + `${p.appState.filter(r => r.key.startsWith('mem:')).length} memory files, ${p.settings.length} settings.`);
      } else if (p.entries.length === 0) {
        setMessage(since > 0
          ? 'Nothing new since that date.'
          : 'The archive is empty — nothing to export yet.');
      } else {
        setMessage('');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPhase('error');
    }
  }

  async function downloadPart(index: number) {
    if (!plan) return;
    setPhase('building');
    setMessage(`Packaging part ${index} of ${plan.parts.length}…`);
    setProgress({ done: 0, total: 0 });
    try {
      const built = await buildPart(
        plan, index, collectStateBundle(history as unknown[]),
        (done, total) => setProgress({ done, total }),
      );

      // One download per user gesture. Safari cancels a second programmatic
      // download that starts while the first is still being handed to the disk,
      // which is exactly how a multi-part backup silently loses parts.
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      const url = URL.createObjectURL(built.blob);
      urlRef.current = url;
      const a = document.createElement('a');
      a.href = url; a.download = built.filename;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(() => { if (urlRef.current === url) { URL.revokeObjectURL(url); urlRef.current = ''; } }, 60000);

      if (index >= plan.parts.length) {
        // A records-only export deliberately does NOT reset the staleness clock.
        // It carries no pixels, so treating it as a backup would mark you safe
        // while the thing that cannot be regenerated is still unprotected.
        const now = Date.now();
        if (plan.mode !== 'records' && plan.mode !== 'state') { setLastArchiveExportAt(now); setLastAt(now); }
        setPhase('done');
        setMessage(plan.parts.length > 1
          ? `All ${plan.parts.length} parts saved. Keep them together — an import needs every part.`
          : `Saved ${built.filename} (${formatBytes(built.bytes)}).`);
        refreshStorage();
      } else {
        setNextPart(index + 1);
        setPhase('staged');
        setMessage(`Part ${index} of ${plan.parts.length} saved (${formatBytes(built.bytes)}). When your browser has finished writing it, download the next part.`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPhase('error');
    }
  }

  async function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    setPhase('importing'); setError(''); setMessage('Restoring…');
    let entries = 0, media = 0, colls = 0;
    /* ⚠️ v5.5.0.2 — SAY WHAT CAME IN, AND REFUSE THE SAME PART TWICE.
       Ty restored a full backup, some of it arrived, and nothing on screen said
       which parts had been read or what each contained. He also uploaded one
       part twice by accident and the app took it silently and then misbehaved,
       which turned a slip into a reboot.
       A part is identified by its manifest's part number; seeing the same one
       again is a mistake worth naming rather than absorbing. */
    const seen = new Set(donePartsRef.current);
    const skipped: string[] = [];
    const missing = new Set<string>();
    let appState = 0, settings = 0, memFiles = 0;
    const failed: string[] = [];
    try {
      // Sorted by name so part1 (which carries state.json) lands first.
      for (const f of files.sort((a, b) => a.name.localeCompare(b.name))) {
        setMessage(`Restoring ${f.name}…`);
        const res = await importArchivePart(f, (done, total) => setProgress({ done, total }));
        // v5.5.0.3 — the mode is part of the identity: a library-state zip is
        // "part 1 of 1" too, and must not be refused because a full part 1 was.
        const tag = `${res.mode} ${res.part}/${res.parts}`;
        for (const x of res.failed) failed.push(`${f.name} → ${x}`);
        if (seen.has(tag)) { skipped.push(`${f.name} (part ${tag} already restored)`); continue; }
        seen.add(tag);
        entries += res.entries; media += res.media; colls += res.collections;
        appState += res.restored.appStateKeys;
        settings += res.restored.settingsKeys;
        memFiles += res.restored.memoryFiles;
        for (const a of res.absent) missing.add(a);
        setLastFile(`${f.name} · part ${tag}`);
        if (res.state && onRestoreState) onRestoreState(res.state);
      }
      donePartsRef.current = Array.from(seen);
      setPhase('done');
      setMessage(
        `Restored ${entries} records, ${media} media, ${colls} collections, `
        + `${memFiles} memory files, ${appState} app-state keys, ${settings} settings.`
        + (skipped.length ? ` Skipped: ${skipped.join('; ')}.` : '')
        + (missing.size
          ? ` NOT IN THIS BACKUP — ${Array.from(missing).join('; ')}. `
            + 'That backup was written by an older build; re-export and try again.'
          : '')
        + (failed.length
          ? ` COULD NOT RESTORE — ${failed.join('; ')}. Everything else in those files landed; `
            + 'a "Library state only" export from the source browser replaces what failed.'
          : '')
        + ' Reloading in a few seconds so restored settings and spend totals take effect.',
      );
      onImported?.();
      refreshStorage();
      /* ⚠️ v5.5.0.3 — RELOAD, BECAUSE THE APP CACHES WHAT WE JUST OVERWROTE.
         Lifetime spend, board layouts, prompts and stances are read from
         localStorage ONCE at boot into React state. An import rewrote the
         storage; the state still held the boot values, and the next paid turn
         wrote stale + amount back over the imported total. That is why "spend
         history did not import" — it did, and was then overwritten. A reload is
         the one fix that covers every cached setting rather than the five
         someone remembered. */
      window.setTimeout(() => { window.location.reload(); }, 6000);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setPhase('error');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  const busy = phase === 'scanning' || phase === 'building' || phase === 'importing';
  const pct = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : -1;
  const usedPct = storage && storage.quota > 0 ? (storage.usage / storage.quota) * 100 : -1;

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <div className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        Archive backup
        {stale && (
          <span style={{
            fontSize: 10, fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase',
            color: '#b45309', background: 'color-mix(in srgb, #f59e0b 18%, transparent)',
            border: '0.5px solid color-mix(in srgb, #f59e0b 40%, transparent)',
            borderRadius: 999, padding: '2px 8px',
          }}>
            {lastAt ? 'Out of date' : 'Never backed up'}
          </span>
        )}
      </div>
      <div className="card-subtitle">
        Everything in the Gallery — records, thumbnails, previews, full-resolution
        images, video clips, collections and prompts. This is the one export that
        actually contains your library.
      </div>

      {/* Storage readout (item 2) */}
      <div style={{ marginTop: 12, fontSize: 12, color: 'var(--text-dim)' }}>
        {storage?.supported ? (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
              <span>Browser storage in use</span>
              <span style={{ color: 'var(--text)' }}>
                <strong>{formatBytes(storage.usage)}</strong>
                {storage.quota > 0 && <> of {formatBytes(storage.quota)}</>}
              </span>
            </div>
            {usedPct >= 0 && (
              <div style={{ height: 6, borderRadius: 999, background: 'var(--bg3)', overflow: 'hidden' }}>
                <div style={{
                  width: `${Math.min(100, Math.max(1.5, usedPct))}%`, height: '100%',
                  background: usedPct > 85 ? '#dc2626' : usedPct > 65 ? '#f59e0b' : 'var(--accent)',
                  transition: 'width 0.4s',
                }} />
              </div>
            )}
            <div style={{ fontSize: 11, color: 'var(--text-dimmer)', marginTop: 6 }}>
              {storage.persisted
                ? 'Storage is marked persistent — the browser should not evict it automatically.'
                : 'Storage is NOT marked persistent: the browser may evict this archive under disk pressure. A backup is the only real protection.'}
            </div>
          </>
        ) : (
          <div style={{ fontSize: 11, color: 'var(--text-dimmer)' }}>
            This browser does not report a storage estimate.
          </div>
        )}
        <div style={{ marginTop: 8, fontSize: 11, color: stale ? '#b45309' : 'var(--text-dimmer)' }}>
          Last archive backup: <strong>{relTime(lastAt)}</strong>
          {stale && ` — anything older than ${ARCHIVE_STALE_DAYS} days is worth refreshing.`}
        </div>
      </div>

      {/* Export controls */}
      <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
        <button className="btn btn-primary" disabled={busy} onClick={() => scan(false)}>
          ⬇ Full export
        </button>
        <button className="btn btn-ghost" disabled={busy || !lastAt} onClick={() => scan(true)}
          title={lastAt ? 'Only entries created since your last archive backup' : 'Run a full export first'}>
          ⬇ Since last export
        </button>
        <button className="btn btn-ghost" disabled={busy} onClick={() => scan(false, false)}
          title="Records, settings, collections and prompts only — no images or clips. A few MB instead of gigabytes.">
          ⬇ Records only
        </button>
        <button className="btn btn-ghost" disabled={busy} onClick={() => scan(false, true, { stateOnly: true })}
          title="Collections, favourites, references, memory, settings and spend — no archive entries, no media. Import this on its own to repair a library whose pictures already arrived.">
          ⬇ Library state only
        </button>
        <label className="btn btn-ghost" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: busy ? 'default' : 'pointer', opacity: busy ? 0.6 : 1 }}
          title="Every entry created on or after this date, with media. Use it to re-export the entries a broken part left without pictures.">
          ⬇ Since a date
          <input type="datetime-local" disabled={busy}
            style={{ fontSize: 11, background: 'transparent', color: 'inherit', border: '0.5px solid var(--border, rgba(255,255,255,0.18))', borderRadius: 6, padding: '2px 4px' }}
            onChange={e => {
              const t = new Date(e.target.value).getTime();
              if (Number.isFinite(t) && t > 0) void scan(false, true, { sinceOverride: t });
            }} />
        </label>
        <button className="btn btn-ghost" disabled={busy} onClick={() => fileRef.current?.click()}>
          ⬆ Restore from backup
        </button>
        <input ref={fileRef} type="file" accept=".zip" multiple hidden onChange={handleImport} />
        {lastFile && (
          <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', marginTop: 6 }}>
            Last read: {lastFile}
          </div>
        )}
      </div>

      {/* Progress / plan / staging */}
      {(busy || message || error) && (
        <div style={{
          marginTop: 12, padding: '10px 12px', borderRadius: 10,
          background: 'var(--bg3)', fontSize: 12, color: 'var(--text-dim)',
        }}>
          {error ? (
            <span style={{ color: '#dc2626' }}>{error}</span>
          ) : (
            <>
              {message && <div>{message}</div>}
              {busy && pct >= 0 && (
                <div style={{ marginTop: 8, height: 4, borderRadius: 999, background: 'var(--bg2)', overflow: 'hidden' }}>
                  <div style={{ width: `${pct}%`, height: '100%', background: 'var(--accent)', transition: 'width 0.2s' }} />
                </div>
              )}
              {busy && progress.total > 0 && (
                <div style={{ fontSize: 11, color: 'var(--text-dimmer)', marginTop: 5 }}>
                  {progress.done} / {progress.total}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* v5.5.1 — a state-only plan has ZERO entries by design; gating the download
          on entries.length hid the button for exactly the export it was built for. */}
      {plan && (phase === 'ready' || phase === 'staged') && (plan.entries.length > 0 || plan.mode === 'state') && (
        <div style={{
          marginTop: 12, padding: '12px', borderRadius: 10,
          border: '0.5px solid var(--border)', fontSize: 12,
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
            <span style={{ color: 'var(--text-dim)' }}>
              {plan.mode === 'incremental' ? 'New entries' : 'Entries'}
            </span>
            <strong>{plan.entries.length.toLocaleString()}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
            <span style={{ color: 'var(--text-dim)' }}>Projected size</span>
            <strong>{formatBytes(plan.totalBytes)}</strong>
          </div>
          {plan.skipped > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <span style={{ color: 'var(--text-dim)' }}>Already backed up</span>
              <span style={{ color: 'var(--text-dimmer)' }}>{plan.skipped.toLocaleString()}</span>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--text-dim)' }}>Files</span>
            <strong>
              {plan.parts.length === 1
                ? '1 zip'
                : `${plan.parts.length} parts (max ${formatBytes(MAX_PART_BYTES)} each)`}
            </strong>
          </div>

          {plan.mode === 'state' && (
            <div style={{ fontSize: 11, color: 'var(--text-dimmer)', marginTop: 8, lineHeight: 1.5 }}>
              Library state only — collections, favourites, references, memory,
              settings and spend totals. No entries, no media, does not reset the
              backup clock. Restore it on its own; it never touches your pictures.
            </div>
          )}
          {plan.mode === 'records' && (
            <div style={{ fontSize: 11, color: 'var(--text-dimmer)', marginTop: 8, lineHeight: 1.5 }}>
              Metadata only — prompts, settings, collections, stars and projects.
              No images or clips, so this does not reset the backup clock.
            </div>
          )}
          {plan.parts.length > 1 && (
            <div style={{ fontSize: 11, color: 'var(--text-dimmer)', marginTop: 8, lineHeight: 1.5 }}>
              Safari cancels downloads that start while another is still saving, so
              parts are handed over one at a time — download each, then click for the
              next. Every part is needed to restore in full.
            </div>
          )}

          <button className="btn btn-primary btn-full" style={{ marginTop: 10 }}
            disabled={busy}
            onClick={() => downloadPart(nextPart)}>
            {plan.mode === 'state'
              ? '⬇ Download library state'
              : plan.parts.length === 1
              ? `⬇ Download backup (${formatBytes(plan.totalBytes)})`
              : `⬇ Download part ${nextPart} of ${plan.parts.length}`}
          </button>
        </div>
      )}
    </div>
  );
}
