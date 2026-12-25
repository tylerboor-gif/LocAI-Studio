import { createZip } from './zip';
import { embedMetadata, type EmbeddedMeta } from './metadata';
// Detect the real image format from magic bytes so the saved file's extension and
// MIME type match its actual contents. This matters for macOS Finder / QuickLook,
// which fails to generate thumbnails when a file's extension lies about its bytes
// (e.g. JPEG data saved as ".png"). xAI's Imagine API can return JPEG, PNG, or WebP
// depending on model/resolution, so we sniff rather than assume.
function sniffImageType(bytes: Uint8Array): { mime: string; ext: string } {
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (bytes.length >= 8 &&
      bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
      bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) {
    return { mime: 'image/png', ext: 'png' };
  }
  // JPEG: FF D8 FF
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }
  // WebP: "RIFF" .... "WEBP"
  if (bytes.length >= 12 &&
      bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) {
    return { mime: 'image/webp', ext: 'webp' };
  }
  // GIF: "GIF8"
  if (bytes.length >= 4 &&
      bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
    return { mime: 'image/gif', ext: 'gif' };
  }
  return { mime: 'image/png', ext: 'png' }; // safe default
}

// Replace whatever extension the caller passed with the one that matches the real bytes.
function withCorrectExtension(filename: string, ext: string): string {
  const base = filename.replace(/\.(png|jpe?g|webp|gif)$/i, '');
  return `${base}.${ext}`;
}

// Download a batch of image data URIs as ONE .zip file. Browsers only honor a
// single programmatic download per user gesture, so multi-image generations were
// silently losing every image after the first — a zip sidesteps that entirely.
// Each image is sniffed so its in-zip extension matches its real bytes.
export function downloadDataUrisAsZip(dataUris: string[], baseName: string, meta?: EmbeddedMeta): void {
  try {
    const entries = dataUris.map((uri, i) => {
      const b64 = uri.split(',')[1] ?? '';
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let j = 0; j < bin.length; j++) bytes[j] = bin.charCodeAt(j);
      const { ext } = sniffImageType(bytes);
      // C1: stamp the generation record into each file (PNG iTXt / JPEG COM)
      const data = meta ? embedMetadata(bytes, { ...meta, resultSetIndex: i, resultSetCount: dataUris.length }) : bytes;
      return { name: `${baseName}-${i + 1}.${ext}`, data };
    });
    const blob = createZip(entries);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${baseName}-${new Date().toISOString().slice(0, 10)}.zip`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  } catch (e) {
    console.warn('[download] zip batch failed, falling back to first image:', e);
    if (dataUris[0]) downloadDataUri(dataUris[0], `${baseName}-1.png`);
  }
}

// Download a data URI as a file. Detects the true image format from its bytes and
// saves with a matching extension + MIME, so macOS Finder reliably thumbnails it.
/* ── v6.4.2 (§9) — A HUMAN FILENAME, SEPARATE FROM THE DEDUPE IDENTITY ───────
   v6.4 (A1) made the auto-download claim key on an immutable `resultId`, which
   fixed duplicate downloads — and then reused that id AS THE FILENAME, so saved
   work landed in Downloads as `grok-image-9f3a21c0.png`. The id must stay
   opaque and stable; the filename must not. They are now two different things.

   Extension is deliberately absent: `downloadDataUri` sniffs the real bytes and
   applies the correct extension itself, so naming a format here would be a
   guess that `withCorrectExtension` then has to undo. */
export function generationFilename(baseName: string, opts: { prompt?: string; at?: number; index?: number; total?: number } = {}): string {
  const d = new Date(Number.isFinite(opts.at) ? (opts.at as number) : Date.now());
  const pad = (n: number) => String(n).padStart(2, '0');
  const pad3 = (n: number) => String(n).padStart(3, '0');
  /* v6.5.1 — restore opaque Downloads names. Prompt belongs in embedded
     metadata (PNG iTXt / JPEG COM), not the filename. Format:
     {provider-mode}-{MMDDYYYY}{HHMMSSmmm}  e.g. grok-edit-09152026142300000 */
  const date = `${pad(d.getMonth() + 1)}${pad(d.getDate())}${d.getFullYear()}`;
  const ident = `${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}${pad3(d.getMilliseconds())}`;
  const seq = opts.total && opts.total > 1 && opts.index !== undefined ? `-${opts.index + 1}of${opts.total}` : '';
  return `${baseName}-${date}${ident}${seq}`;
}

export function downloadDataUri(dataUri: string, filename: string, meta?: EmbeddedMeta): void {
  try {
    const b64 = dataUri.split(',')[1] ?? '';
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

    const { mime, ext } = sniffImageType(bytes);
    const correctedName = withCorrectExtension(filename, ext);

    // C1: stamp the generation record into the file (PNG iTXt / JPEG COM), so it
    // can round-trip back into the Gallery with prompt + settings intact.
    const stamped = meta ? embedMetadata(bytes, meta) : bytes;
    const blob = new Blob([stamped], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = correctedName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    // Fallback to direct link (keeps original filename)
    const a = document.createElement('a');
    a.href = dataUri;
    a.download = filename;
    a.click();
  }
}



/** A saved text as a Markdown file. It is text, so none of the picture handling above applies to it. */
export function downloadMarkdown(text: string, filename: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filename}.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** v6.3 — save a result set as individual files without browser download races.
 * Chromium exposes File System Access behind a user gesture; when unavailable we
 * return false and the caller offers the existing ZIP fallback. No permission is
 * requested until the user explicitly clicks "Save all to folder". */
export async function downloadDataUrisToFolder(
  dataUris: string[],
  baseName: string,
  meta?: EmbeddedMeta,
): Promise<boolean> {
  type FileHandle = { createWritable: () => Promise<{ write: (blob: Blob) => Promise<void>; close: () => Promise<void> }> };
  type DirHandle = { getFileHandle: (name: string, opts: { create: boolean }) => Promise<FileHandle> };
  const picker = (window as unknown as { showDirectoryPicker?: () => Promise<DirHandle> }).showDirectoryPicker;
  if (!picker) return false;
  try {
    const dir = await picker.call(window);
    for (let i = 0; i < dataUris.length; i++) {
      const uri = dataUris[i];
      const b64 = uri.split(',')[1] ?? '';
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let j = 0; j < bin.length; j++) bytes[j] = bin.charCodeAt(j);
      const { mime, ext } = sniffImageType(bytes);
      const stamped = meta ? embedMetadata(bytes, { ...meta, resultSetIndex: i }) : bytes;
      const handle = await dir.getFileHandle(`${baseName}-${i + 1}.${ext}`, { create: true });
      const writable = await handle.createWritable();
      await writable.write(new Blob([stamped], { type: mime }));
      await writable.close();
    }
    return true;
  } catch (e) {
    // AbortError means the user changed their mind; anything else is logged and
    // falls back to ZIP at the caller's discretion.
    if (!(e instanceof DOMException && e.name === 'AbortError')) console.warn('[download] folder save failed:', e);
    return false;
  }
}
