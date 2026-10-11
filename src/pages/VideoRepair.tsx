import { useState, useEffect, useCallback } from 'react';
import { idbGet, idbPut, idbKeys } from '../utils/idb';

// ── Repair videos (v3.0) ─────────────────────────────────────────────────────
// Video clips used to be deleted once an entry aged past the 50-entry history
// cap — images survived via their permanent 640px preview, but a video had no
// permanent tier, so the blob WAS the only copy. That's fixed going forward;
// this tool re-attaches the clips you still have on disk to the entries that
// lost them. Matching is by id in the filename, then by timestamp proximity,
// and every proposed pair can be overridden by hand before anything is written.

const VIDEO_MODES = ['image-to-video', 'text-to-video', 'video-edit', 'video-extend', 'reference-to-video'];

interface RepairRecord {
  id: string;
  mode: string;
  prompt?: string;
  timestamp?: number;
  thumb?: string;
  provider?: string;
}

interface Pairing {
  file: File;
  entryId: string | null;
  confidence: 'id' | 'time' | 'none';
}

export function VideoRepair({ records, onChanged }: { records: RepairRecord[]; onChanged?: () => void }) {
  const [open, setOpen] = useState(false);
  const [orphans, setOrphans] = useState<RepairRecord[]>([]);
  const [scanning, setScanning] = useState(false);
  const [pairs, setPairs] = useState<Pairing[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [status, setStatus] = useState('');
  const [applying, setApplying] = useState(false);

  const videoRecords = records.filter(r => VIDEO_MODES.includes(r.mode));

  const scan = useCallback(async () => {
    setScanning(true);
    try {
      const have = new Set((await idbKeys('out:')).map(k => k.slice(4)));
      const missing: RepairRecord[] = [];
      for (const r of videoRecords) {
        if (have.has(r.id)) {
          // A key can exist but hold a still rather than a clip — verify the type.
          const v = await idbGet(`out:${r.id}`);
          const isClip = v instanceof Blob
            ? (v.type.startsWith('video') || v.size > 200_000)
            : typeof v === 'string' && v.startsWith('data:video');
          if (isClip) continue;
        }
        missing.push(r);
      }
      setOrphans(missing);
      setStatus(missing.length === 0
        ? `All ${videoRecords.length} video entries have their clip stored.`
        : `${missing.length} of ${videoRecords.length} video entries are missing their clip.`);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Scan failed');
    } finally {
      setScanning(false);
    }
  }, [records]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (open) void scan(); }, [open, scan]);

  function matchFiles(files: File[]) {
    const used = new Set<string>();
    const next: Pairing[] = files.map(file => {
      const name = file.name.toLowerCase();

      // 1. The id (or its first 8 characters) appearing in the filename is decisive.
      const byId = orphans.find(o =>
        !used.has(o.id) && (name.includes(o.id.toLowerCase()) || name.includes(o.id.slice(0, 8).toLowerCase())));
      if (byId) { used.add(byId.id); return { file, entryId: byId.id, confidence: 'id' as const }; }

      // 2. A 13-digit epoch in the filename, or the file's own modified time,
      //    matched to the nearest entry within six hours.
      const stamp = /(\d{13})/.exec(name);
      const fileTime = stamp ? Number(stamp[1]) : file.lastModified;
      let best: RepairRecord | null = null;
      let bestGap = Infinity;
      for (const o of orphans) {
        if (used.has(o.id) || !o.timestamp) continue;
        const gap = Math.abs(o.timestamp - fileTime);
        if (gap < bestGap) { bestGap = gap; best = o; }
      }
      if (best && bestGap < 6 * 60 * 60 * 1000) {
        used.add(best.id);
        return { file, entryId: best.id, confidence: 'time' as const };
      }
      return { file, entryId: null, confidence: 'none' as const };
    });
    setPairs(next);
  }

  function handleFiles(list: FileList | null) {
    if (!list) return;
    const vids = Array.from(list).filter(f => f.type.startsWith('video') || /\.(mp4|webm|mov|m4v)$/i.test(f.name));
    if (!vids.length) { setStatus('No video files in that drop.'); return; }
    matchFiles(vids);
  }

  async function apply() {
    setApplying(true);
    let written = 0;
    try {
      for (const p of pairs) {
        if (!p.entryId) continue;
        await idbPut(`out:${p.entryId}`, p.file);
        written++;
      }
      setStatus(`Re-attached ${written} clip${written === 1 ? '' : 's'}. They play from the Gallery now.`);
      setPairs([]);
      await scan();
      onChanged?.();
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Write failed — storage may be full');
    } finally {
      setApplying(false);
    }
  }

  const matched = pairs.filter(p => p.entryId).length;

  return (
    <div className="card" style={{ marginTop: 16 }}>
      <button onClick={() => setOpen(o => !o)}
        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: 'var(--text)', fontFamily: 'var(--font-sans)' }}>
        <span style={{ fontSize: 13 }}>⛭</span>
        <span style={{ fontSize: 13, fontWeight: 600 }}>Repair videos</span>
        <span style={{ fontSize: 11, color: 'var(--text-dimmer)' }}>re-attach clips to entries that lost them</span>
        <span style={{ marginLeft: 'auto', fontSize: 12, color: 'var(--text-dimmer)', transform: open ? 'rotate(90deg)' : 'none', transition: 'transform 0.15s' }}>›</span>
      </button>

      {open && (
        <div style={{ marginTop: 12 }}>
          <div style={{ fontSize: 11.5, color: 'var(--text-dim)', lineHeight: 1.6, marginBottom: 10 }}>
            Older clips were deleted when their entry aged past the 50-entry history cap —
            images kept a permanent preview, videos did not. That no longer happens.
            Drop the .mp4 files you still have and they'll be matched back to their entries.
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <button className="btn btn-ghost" style={{ fontSize: 11.5 }} disabled={scanning} onClick={() => void scan()}>
              {scanning ? 'Scanning…' : '↻ Rescan'}
            </button>
            {status && <span style={{ fontSize: 11.5, color: 'var(--text-dim)' }}>{status}</span>}
          </div>

          {orphans.length > 0 && (
            <>
              <label
                onDragOver={e => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={e => { e.preventDefault(); setDragOver(false); handleFiles(e.dataTransfer.files); }}
                style={{
                  display: 'block', textAlign: 'center', cursor: 'pointer',
                  border: `1.5px dashed ${dragOver ? 'var(--accent)' : 'var(--border)'}`,
                  background: dragOver ? 'var(--accent-bg)' : 'var(--bg3)',
                  borderRadius: 12, padding: '18px 14px', marginBottom: 12,
                }}>
                <input type="file" accept="video/*,.mp4,.webm,.mov,.m4v" multiple
                  onChange={e => handleFiles(e.target.files)} style={{ display: 'none' }} />
                <div style={{ fontSize: 20, color: 'var(--text-dimmer)', marginBottom: 4 }}>＋</div>
                <div style={{ fontSize: 12, color: 'var(--text-dim)' }}>Drop video files, or click to browse</div>
                <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', marginTop: 3 }}>Nothing is written until you confirm the matches</div>
              </label>

              {pairs.length > 0 && (
                <>
                  <div style={{ fontSize: 11.5, color: 'var(--text-dim)', marginBottom: 8 }}>
                    {matched} of {pairs.length} matched — change any row before applying.
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 320, overflowY: 'auto', marginBottom: 12 }}>
                    {pairs.map((p, i) => {
                      const target = orphans.find(o => o.id === p.entryId);
                      return (
                        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 9, background: 'var(--bg3)', borderRadius: 10, padding: '7px 9px' }}>
                          {target?.thumb
                            ? <img src={target.thumb} alt="" style={{ width: 34, height: 34, objectFit: 'cover', borderRadius: 6, flexShrink: 0 }} />
                            : <div style={{ width: 34, height: 34, borderRadius: 6, background: 'var(--bg2)', flexShrink: 0 }} />}
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--text-dim)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.file.name}</div>
                            <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)' }}>
                              {(p.file.size / 1e6).toFixed(1)} MB
                              {p.confidence === 'id' && ' · matched by id'}
                              {p.confidence === 'time' && ' · matched by time'}
                              {p.confidence === 'none' && ' · no match found'}
                            </div>
                          </div>
                          <select
                            value={p.entryId ?? ''}
                            onChange={e => setPairs(prev => prev.map((q, j) => j === i ? { ...q, entryId: e.target.value || null } : q))}
                            style={{ fontSize: 11, padding: '5px 8px', maxWidth: 220, borderRadius: 8, background: 'var(--bg2)', color: 'var(--text-dim)', border: '1px solid var(--border)' }}>
                            <option value="">— skip this file —</option>
                            {orphans.map(o => (
                              <option key={o.id} value={o.id}>
                                {new Date(o.timestamp ?? 0).toLocaleDateString()} · {(o.prompt ?? 'untitled').slice(0, 44)}
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    })}
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className="btn btn-primary" style={{ fontSize: 12 }} disabled={!matched || applying} onClick={() => void apply()}>
                      {applying ? 'Writing…' : `✓ Re-attach ${matched} clip${matched === 1 ? '' : 's'}`}
                    </button>
                    <button className="btn btn-ghost" style={{ fontSize: 12 }} onClick={() => setPairs([])}>Clear</button>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

