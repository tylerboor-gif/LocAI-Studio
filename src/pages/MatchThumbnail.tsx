import { useState, useRef, useEffect } from 'react';
import { idbGet, idbKeys, idbPut, makeThumbnail } from '../utils/idb';
import { extractMetadata } from '../utils/metadata';

// ── Match Thumbnail + Add Entry ───────────────────────────────────────────────
// Pane 1 (Match): bulk-drop downloaded generation images; each is attached to its
// blank Gallery card by timestamp (filename Date.now() 13-digit → else file date;
// ±5 min, nearest thumbnail-less record wins).
// Pane 2 (Add Entry): bulk-drop EXTERNAL generations (grok.com / Grok app) to
// catalog them as new Gallery records — images become image-to-image entries,
// MP4s become image-to-video entries (the clip is stored locally so it plays in
// the Gallery). Prompts start empty; add them via ✎ in the Gallery card.

interface MetaRecord { id: string; mode: string; prompt: string; timestamp: number; }

interface MatchLine {
  file: string;
  kind: 'matched' | 'none' | 'already' | 'added' | 'error';
  detail?: string;
  thumb?: string;
}


function tsFromFile(file: File): number {
  const m = file.name.match(/(\d{13})/);
  return m ? Number(m[1]) : file.lastModified;
}

function readDataUri(file: File): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(new Error('read failed'));
    r.readAsDataURL(file);
  });
}

// Capture a frame from a video Blob for thumbnail/preview tiers. Fail-soft.
function captureVideoFrame(blob: Blob): Promise<string> {
  return new Promise(resolve => {
    try {
      const url = URL.createObjectURL(blob);
      const v = document.createElement('video');
      v.muted = true; v.preload = 'auto'; v.src = url;
      const done = (uri: string) => { URL.revokeObjectURL(url); resolve(uri); };
      v.onloadeddata = () => {
        try { v.currentTime = Math.min(0.1, (v.duration || 1) / 2); } catch { /* seek later */ }
      };
      v.onseeked = () => {
        try {
          const canvas = document.createElement('canvas');
          const s = Math.min(1, 640 / (v.videoWidth || 640));
          canvas.width = Math.round((v.videoWidth || 640) * s);
          canvas.height = Math.round((v.videoHeight || 360) * s);
          const ctx = canvas.getContext('2d');
          if (!ctx) { done(''); return; }
          ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
          done(canvas.toDataURL('image/jpeg', 0.78));
        } catch { done(''); }
      };
      v.onerror = () => done('');
      setTimeout(() => done(''), 8000); // hard stop
    } catch { resolve(''); }
  });
}

function DropZone({ onFiles, busy, icon, title, subtitle, accept }: {
  onFiles: (files: File[]) => void;
  busy: boolean;
  icon: string;
  title: string;
  subtitle: string;
  accept: string;
}) {
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div
      onDragOver={e => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={e => { e.preventDefault(); setDragOver(false); onFiles(Array.from(e.dataTransfer.files)); }}
      onClick={() => inputRef.current?.click()}
      // v4.9 — these zones moved from a 392px column into the 272px rail, so the
      // fixed 36px padding no longer fits. Styling now comes from .gal-drop in
      // index.css, which sizes to its container and carries the over-state.
      className={`gal-drop${dragOver ? ' over' : ''}`}
    >
      <input ref={inputRef} type="file" accept={accept} multiple
        onChange={e => { onFiles(Array.from(e.target.files ?? [])); e.target.value = ''; }}
        style={{ display: 'none' }} />
      <div style={{ fontSize: 22, opacity: 0.5, marginBottom: 6 }}>{icon}</div>
      <span className="gal-drop-h">{busy ? 'Working…' : title}</span>
      <span>{subtitle}</span>
    </div>
  );
}

function ResultList({ lines }: { lines: MatchLine[] }) {
  if (lines.length === 0) return null;
  const color = (k: MatchLine['kind']) =>
    k === 'matched' || k === 'added' ? 'var(--accent-text)' :
    k === 'error' ? 'var(--red, #dc2626)' : 'var(--text-dim)';
  const glyph = (k: MatchLine['kind']) =>
    k === 'matched' ? '✓' : k === 'added' ? '＋' : k === 'already' ? '◦' : k === 'none' ? '✕' : '⚠';
  return (
    <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
      {lines.map((l, i) => (
        <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'center', background: 'var(--bg2)', borderRadius: 10, padding: '8px 10px' }}>
          {l.thumb ? (
            <img src={l.thumb} alt="" style={{ width: 44, height: 44, objectFit: 'cover', borderRadius: 8, flexShrink: 0, background: 'var(--bg3)' }} />
          ) : (
            <span style={{ width: 44, textAlign: 'center', fontSize: 16, color: color(l.kind), flexShrink: 0 }}>{glyph(l.kind)}</span>
          )}
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: color(l.kind) }}>
              {l.kind === 'matched' ? 'Entry added — metadata detected' :
               l.kind === 'added' ? 'New entry added to Gallery' :
               l.kind === 'already' ? 'Nearest entry already has a thumbnail' :
               l.kind === 'none' ? 'No matching entry found' : 'Failed'}
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {l.file}{l.detail ? ` · ${l.detail}` : ''}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function GalleryMaintenance({ metas, onChanged }: { metas?: MetaRecord[]; onChanged?: () => void }) {
  const [matchBusy, setMatchBusy] = useState(false);
  const [addBusy, setAddBusy] = useState(false);
  const [matchLines, setMatchLines] = useState<MatchLine[]>([]);
  const [addLines, setAddLines] = useState<MatchLine[]>([]);
  const metasRef = useRef<MetaRecord[] | null>(null);
  // Applies to every file in the next drop (single or bulk) — set it BEFORE dropping.
  const [entryPrompt, setEntryPrompt] = useState('');
  const entryPromptRef = useRef('');
  entryPromptRef.current = entryPrompt;

  useEffect(() => {
    // B2: the Gallery already loaded every record — reuse instead of re-reading
    // the whole archive (2300+ IDB gets) on every mount.
    if (metas) { metasRef.current = metas; return; }
    void (async () => {
      const keys = await idbKeys('meta:');
      const loaded: MetaRecord[] = [];
      for (let i = 0; i < keys.length; i += 250) {
        const vals = await Promise.all(keys.slice(i, i + 250).map(k => idbGet(k)));
        for (const v of vals) {
          if (typeof v !== 'string' || !v) continue;
          try { loaded.push(JSON.parse(v) as MetaRecord); } catch { /* skip */ }
        }
      }
      metasRef.current = loaded;
    })();
  }, [metas]);

  // ── Pane 1: Add Pre-Populated Entry — metadata-sniffing ingestion (C3) ──
  // Reads what the file itself carries: LocAI Studio's own stamp (C1 round-trip),
  // Stable Diffusion "parameters", ComfyUI workflows, JPEG comments, and a
  // best-effort Midjourney heuristic. Detected prompt + settings pre-fill the
  // new Gallery entry; files with nothing embedded are added blank.
  async function addPrePopulated(file: File): Promise<MatchLine> {
    if (!file.type.startsWith('image/')) return { file: file.name, kind: 'error', detail: 'not an image' };
    const bytes = new Uint8Array(await file.arrayBuffer());
    const found = extractMetadata(bytes);
    const dataUri = await readDataUri(file);
    const id = crypto.randomUUID();
    const f = found?.fields ?? {};
    const ts = (typeof f.timestamp === 'number' && f.timestamp > 1e12) ? f.timestamp : tsFromFile(file);
    const mode = f.mode ?? (found ? 'text-to-image' : 'image-to-image');

    const thumb = await makeThumbnail(dataUri, 480, 0.72);
    const prev = await makeThumbnail(dataUri, 640, 0.78);
    await idbPut(`thumb:${id}`, thumb);
    await idbPut(`prev:${id}`, prev);
    await idbPut(`out:${id}`, dataUri); // keep the full-res original

    const meta = {
      id, mode, prompt: f.prompt ?? '',
      model: f.model ?? (found ? found.source : 'external'),
      aspectRatio: f.aspectRatio, imageResolution: f.imageResolution,
      negativePrompt: f.negativePrompt, settings: f.settings,
      count: f.count, inputCount: f.inputCount ?? 0,
      timestamp: ts, estimatedCost: 0,
      provider: found?.provider ?? 'unknown',
    };
    await idbPut(`meta:${id}`, JSON.stringify(meta));
    metasRef.current = [...(metasRef.current ?? []), meta as MetaRecord];

    return found
      ? { file: file.name, kind: 'matched', thumb,
          detail: `metadata found (${found.source}) · ${(f.prompt ?? '').slice(0, 70) || '(no prompt in metadata)'}` }
      : { file: file.name, kind: 'added', thumb,
          detail: 'no embedded metadata — added blank; use ✎ in the Gallery to add a prompt' };
  }

  async function handleMatchFiles(files: File[]) {
    setMatchBusy(true); setMatchLines([]);
    const out: MatchLine[] = [];
    for (const f of files) {
      try { out.push(await addPrePopulated(f)); } catch (e) { out.push({ file: f.name, kind: 'error', detail: String(e) }); }
      setMatchLines([...out]);
    }
    setMatchBusy(false);
    if (out.some(l => l.kind === 'matched' || l.kind === 'added')) onChanged?.();
  }

  // ── Pane 2: bulk Add Entry (external generations) ──
  async function addOne(file: File): Promise<MatchLine> {
    const isImage = file.type.startsWith('image/');
    const isVideo = file.type === 'video/mp4' || file.type.startsWith('video/');
    if (!isImage && !isVideo) return { file: file.name, kind: 'error', detail: 'unsupported type' };
    const ts = tsFromFile(file);
    const id = crypto.randomUUID();
    const mode = isImage ? 'image-to-image' : 'image-to-video';

    let thumb = '';
    if (isImage) {
      const dataUri = await readDataUri(file);
      thumb = await makeThumbnail(dataUri, 480, 0.72);
      const prev = await makeThumbnail(dataUri, 640, 0.78);
      await idbPut(`thumb:${id}`, thumb);
      await idbPut(`prev:${id}`, prev);
      // Also keep the full-resolution original so send-to buttons deliver full quality
      await idbPut(`out:${id}`, dataUri);
    } else {
      // Store the clip itself (plays in Gallery lightbox / Capture) + a frame thumb
      await idbPut(`out:${id}`, file);
      const frame = await captureVideoFrame(file);
      if (frame) {
        thumb = await makeThumbnail(frame, 480, 0.72);
        await idbPut(`thumb:${id}`, thumb);
        await idbPut(`prev:${id}`, frame);
      }
    }

    const meta = {
      id, mode, prompt: entryPromptRef.current.trim(), // pre-loaded prompt (or add later via ✎)
      model: 'external', provider: 'external', timestamp: ts, estimatedCost: 0, inputCount: 0,
    };
    await idbPut(`meta:${id}`, JSON.stringify(meta));
    metasRef.current = [...(metasRef.current ?? []), meta as MetaRecord];
    return {
      file: file.name, kind: 'added', thumb,
      detail: `${mode} · ${new Date(ts).toLocaleString()}${entryPromptRef.current.trim() ? '' : ' · add a prompt via ✎ in the Gallery'}`,
    };
  }

  async function handleAddFiles(files: File[]) {
    setAddBusy(true); setAddLines([]);
    const out: MatchLine[] = [];
    for (const f of files) {
      try { out.push(await addOne(f)); } catch (e) { out.push({ file: f.name, kind: 'error', detail: String(e) }); }
      setAddLines([...out]);
    }
    setAddBusy(false);
    if (out.some(l => l.kind === 'added')) onChanged?.();
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="card">
        <div className="card-title">Add Pre-Populated Entry</div>
        <div className="card-subtitle" style={{ marginBottom: 16 }}>
          Bulk-drop generation images and their embedded metadata becomes the Gallery
          entry: LocAI Studio's own downloads round-trip completely (prompt, model,
          settings), and Stable Diffusion / ComfyUI / Midjourney files are sniffed
          best-effort. Entries slot in by their embedded timestamp.
        </div>
        <DropZone onFiles={f => void handleMatchFiles(f)} busy={matchBusy}
          icon="❖" title="Drop generation images (bulk supported)"
          subtitle="PNG + JPEG · reads LocAI Studio, Stable Diffusion, ComfyUI, Midjourney metadata"
          accept="image/*" />
        <ResultList lines={matchLines} />
      </div>

      <div className="card">
        <div className="card-title">Add Entry</div>
        <div className="card-subtitle" style={{ marginBottom: 16 }}>
          Catalog generations made OUTSIDE this app (grok.com / Grok app — images and
          i2v clips). Each file becomes a new Gallery entry dated by its timestamp,
          with all the usual card buttons. Prompts start empty — add them with ✎ when
          you open the card in the Gallery.
        </div>
        {/* Set the prompt BEFORE dropping — it's stamped onto every file in the drop */}
        <textarea
          value={entryPrompt}
          onChange={e => setEntryPrompt(e.target.value)}
          rows={2}
          placeholder="Optional prompt for the next drop — applies to every file (single or bulk). Leave blank to add prompts later via ✎ in the Gallery."
          style={{ width: '100%', fontSize: 12, lineHeight: 1.5, resize: 'vertical', marginBottom: 10 }}
        />
        <DropZone onFiles={f => void handleAddFiles(f)} busy={addBusy}
          icon="＋" title="Drop external images or MP4 clips (bulk supported)"
          subtitle="Images → Image → Image entries · MP4 → Image → Video entries (clip stored locally)"
          accept="image/*,video/mp4" />
        <ResultList lines={addLines} />
      </div>
    </div>
  );
}

