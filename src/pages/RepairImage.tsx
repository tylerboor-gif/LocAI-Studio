import { useState, useRef } from 'react';
import { createZip } from '../utils/zip';

// Re-encodes images through a canvas at native resolution to produce clean, well-formed
// PNGs that macOS Finder/QuickLook can thumbnail. Supports bulk drop; a single file
// downloads directly, multiple files download together as a .zip.

interface RepairItem {
  name: string;
  width: number;
  height: number;
  originalBytes: number;
  repairedBytes: number;
  url: string;          // object URL for preview / single download
  bytes: Uint8Array;    // repaired PNG bytes (for zipping)
  status: 'ok' | 'error';
  error?: string;
}

function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

async function repairOne(file: File): Promise<RepairItem> {
  const base = file.name.replace(/\.(png|jpe?g|webp|gif|bmp|tiff?)$/i, '');
  const name = `${base}.png`;
  try {
    const dataUri = await new Promise<string>((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result));
      r.onerror = () => rej(new Error('read failed'));
      r.readAsDataURL(file);
    });
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('decode failed'));
      i.src = dataUri;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas unavailable');
    ctx.drawImage(img, 0, 0);
    const blob: Blob = await new Promise((res, rej) =>
      canvas.toBlob(b => b ? res(b) : rej(new Error('encode failed')), 'image/png'));
    const bytes = new Uint8Array(await blob.arrayBuffer());
    return {
      name, width: img.naturalWidth, height: img.naturalHeight,
      originalBytes: file.size, repairedBytes: bytes.length,
      url: URL.createObjectURL(blob), bytes, status: 'ok',
    };
  } catch (e) {
    return {
      name, width: 0, height: 0, originalBytes: file.size, repairedBytes: 0,
      url: '', bytes: new Uint8Array(), status: 'error',
      error: e instanceof Error ? e.message : 'failed',
    };
  }
}

export function RepairImagePage() {
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [items, setItems] = useState<RepairItem[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleFiles(files: File[]) {
    const images = files.filter(f => f.type.startsWith('image/'));
    if (images.length === 0) return;
    setBusy(true); setItems([]);
    const results: RepairItem[] = [];
    for (const f of images) {
      // Sequential to keep peak memory low with large batches.
      results.push(await repairOne(f));
      setItems([...results]);
    }
    setBusy(false);

    // Auto-download: single file → PNG; multiple → one zip.
    const ok = results.filter(r => r.status === 'ok');
    if (ok.length === 1) {
      downloadItem(ok[0]);
    } else if (ok.length > 1) {
      const zip = createZip(ok.map(r => ({ name: r.name, data: r.bytes })));
      const url = URL.createObjectURL(zip);
      const a = document.createElement('a');
      a.href = url; a.download = `repaired-images-${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    }
  }

  function downloadItem(item: RepairItem) {
    const a = document.createElement('a');
    a.href = item.url; a.download = item.name;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
  }

  function downloadAllZip() {
    const ok = items.filter(r => r.status === 'ok');
    if (ok.length === 0) return;
    const zip = createZip(ok.map(r => ({ name: r.name, data: r.bytes })));
    const url = URL.createObjectURL(zip);
    const a = document.createElement('a');
    a.href = url; a.download = `repaired-images-${new Date().toISOString().slice(0, 10)}.zip`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  const okCount = items.filter(i => i.status === 'ok').length;

  return (
    <div className="card" style={{ maxWidth: 760 }}>
      <div className="card-title">Repair Image Thumbnail</div>
      <div className="card-subtitle" style={{ marginBottom: 20 }}>
        Drop one or many images (e.g. PNGs that won’t show a thumbnail in Finder). Each is
        re-encoded cleanly at its original resolution, keeping its filename. A single image
        downloads as a PNG; multiple download together as a .zip.
      </div>

      <div
        onDragOver={e => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={e => { e.preventDefault(); setDragOver(false); handleFiles(Array.from(e.dataTransfer.files)); }}
        onClick={() => inputRef.current?.click()}
        style={{
          border: `1.5px dashed ${dragOver ? 'var(--accent)' : 'var(--border)'}`,
          borderRadius: 18, padding: '44px 24px', textAlign: 'center', cursor: 'pointer',
          background: dragOver ? 'var(--accent-bg)' : 'var(--bg)', transition: 'all 0.15s',
        }}
      >
        <input ref={inputRef} type="file" accept="image/*" multiple
          onChange={e => { handleFiles(Array.from(e.target.files ?? [])); e.target.value = ''; }}
          style={{ display: 'none' }} />
        <div style={{ fontSize: 30, opacity: 0.5, marginBottom: 8 }}>🖼</div>
        <div style={{ fontSize: 13, color: 'var(--text-dim)', marginBottom: 2 }}>
          {busy ? `Repairing… (${items.length} done)` : 'Drop images, or click to browse'}
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-dimmer)' }}>PNG · JPG · WebP · bulk supported · resolution preserved</div>
      </div>

      {items.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <span style={{ fontSize: 12, color: 'var(--text-dim)' }}>
              {okCount} repaired{items.length - okCount > 0 ? ` · ${items.length - okCount} failed` : ''}
            </span>
            {okCount > 1 && (
              <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={downloadAllZip}>⬇ Download .zip again</button>
            )}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {items.map((item, i) => (
              <div key={i} style={{
                display: 'flex', gap: 12, alignItems: 'center',
                background: 'var(--bg2)', borderRadius: 12, padding: 10,
                boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
              }}>
                {item.status === 'ok' ? (
                  <img src={item.url} alt={item.name} style={{ width: 56, height: 56, objectFit: 'contain', background: '#0a0a10', borderRadius: 8, flexShrink: 0 }} />
                ) : (
                  <div style={{ width: 56, height: 56, borderRadius: 8, background: 'var(--bg3)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, fontSize: 20 }}>⚠</div>
                )}
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.name}</div>
                  {item.status === 'ok' ? (
                    <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', marginTop: 2 }}>
                      {item.width} × {item.height} px · {fmtBytes(item.originalBytes)} → {fmtBytes(item.repairedBytes)}
                    </div>
                  ) : (
                    <div style={{ fontSize: 10.5, color: 'var(--red, #dc2626)', marginTop: 2 }}>Failed: {item.error}</div>
                  )}
                </div>
                {item.status === 'ok' && (
                  <button className="btn btn-ghost btn-icon" title="Download this PNG" onClick={() => downloadItem(item)}>↓</button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', marginTop: 16, lineHeight: 1.6 }}>
        Re-encoding preserves pixel dimensions but produces fresh PNG bytes, so file size may
        differ. Image metadata (EXIF) is not carried over. Large batches are processed one at a
        time to keep memory low.
      </div>
    </div>
  );
}

