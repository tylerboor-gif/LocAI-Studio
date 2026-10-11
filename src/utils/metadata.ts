import { crc32 } from './zip';

// ── Generation metadata embed/extract ────────────────────────────────────────
// C1 (v2.5): every image LocAI Studio downloads carries its full generation
// record inside the file itself — prompt, model, settings, provider, timestamp —
// so a file can round-trip back into the Gallery years later with everything
// intact. PNG gets an iTXt chunk (keyword "grokstudio", UTF-8 JSON); JPEG gets a
// COM segment ("GROKSTUDIO:" + JSON) right after SOI. Both are ignored by every
// image viewer and survive normal file copying (though NOT screenshots or
// re-exports, and chat apps often strip them — that's physics, not a bug).
//
// extractMetadata also reads what OTHER tools embed:
//   • Stable Diffusion frontends (A1111/Forge): PNG tEXt/iTXt "parameters"
//   • ComfyUI: PNG "prompt" chunk (raw workflow JSON)
//   • Generic JPEG comments that look like prompts
//   • A loose Midjourney-style heuristic on JPEG APP1 text (best-effort)

export interface EmbeddedMeta {
  tool?: string;
  provider?: string;
  mode?: string;
  prompt?: string;
  model?: string;
  aspectRatio?: string;
  imageResolution?: string;
  count?: number;
  inputCount?: number;
  timestamp?: number;
  version?: string;
  negativePrompt?: string;
  /** Raw generation settings blob (Steps/Sampler/CFG/Seed/… for SD) */
  settings?: string;
  /** v6.3 relationship + provider-control provenance. All optional so old files
   * continue to round-trip. The pixels still live in ordinary Gallery entries. */
  quality?: 'auto' | 'low' | 'medium';
  imageQuality?: string;
  resultSetId?: string;
  originSurface?: string;
  referenceSets?: Array<{ id: string; name: string; members: Array<{ entryId: string; role: string; note?: string }>; voiceIds: string[] }>;
  resultSetIndex?: number;
  resultSetCount?: number;
  editSessionId?: string;
  editParentId?: string;
  editSequence?: number;
  editSessionTitle?: string;
  referenceCollectionId?: string;
  referenceGuidance?: string;
  videoComposition?: string;
  videoInputRoles?: Array<'start' | 'reference' | 'end'>;
  generateAudio?: boolean;
  voiceIds?: string[];
}

export interface ExtractResult {
  source: 'grok-studio' | 'stable-diffusion' | 'comfyui' | 'jpeg-comment' | 'midjourney';
  provider: string;
  fields: EmbeddedMeta;
}

const te = new TextEncoder();
const tdUtf8 = new TextDecoder('utf-8');
const tdLatin1 = new TextDecoder('latin1');

const isPng = (b: Uint8Array) => b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47;
const isJpeg = (b: Uint8Array) => b.length > 4 && b[0] === 0xFF && b[1] === 0xD8;

// ── Embedding ────────────────────────────────────────────────────────────────

export function embedMetadata(bytes: Uint8Array, meta: EmbeddedMeta): Uint8Array {
  try {
    let json = JSON.stringify(meta);
    if (json.length > 60000) json = JSON.stringify({ ...meta, prompt: (meta.prompt ?? '').slice(0, 50000) });
    if (isPng(bytes)) return embedPngItxt(bytes, json);
    if (isJpeg(bytes)) return embedJpegCom(bytes, json);
    return bytes; // WebP etc — pass through unchanged
  } catch {
    return bytes; // never break a download over metadata
  }
}

function embedPngItxt(bytes: Uint8Array, json: string): Uint8Array {
  // iTXt data: keyword \0 compressionFlag(0) compressionMethod(0) langTag \0 translatedKeyword \0 text(UTF-8)
  const keyword = te.encode('grokstudio');
  const text = te.encode(json);
  const data = new Uint8Array(keyword.length + 5 + text.length);
  data.set(keyword, 0);
  // bytes at keyword.length .. +4 are already 0 (null separators + flags)
  data.set(text, keyword.length + 5);

  const type = te.encode('iTXt');
  const chunk = new Uint8Array(4 + 4 + data.length + 4);
  const dv = new DataView(chunk.buffer);
  dv.setUint32(0, data.length);
  chunk.set(type, 4);
  chunk.set(data, 8);
  const crcBuf = new Uint8Array(4 + data.length);
  crcBuf.set(type, 0); crcBuf.set(data, 4);
  dv.setUint32(8 + data.length, crc32(crcBuf) >>> 0);

  // Insert right after IHDR (8-byte signature + 25-byte IHDR chunk)
  const insertAt = 8 + 4 + 4 + 13 + 4;
  const out = new Uint8Array(bytes.length + chunk.length);
  out.set(bytes.subarray(0, insertAt), 0);
  out.set(chunk, insertAt);
  out.set(bytes.subarray(insertAt), insertAt + chunk.length);
  return out;
}

function embedJpegCom(bytes: Uint8Array, json: string): Uint8Array {
  const payload = te.encode('GROKSTUDIO:' + json);
  if (payload.length > 65531) return bytes;
  const seg = new Uint8Array(4 + payload.length);
  seg[0] = 0xFF; seg[1] = 0xFE; // COM
  const len = payload.length + 2;
  seg[2] = (len >> 8) & 0xFF; seg[3] = len & 0xFF;
  seg.set(payload, 4);
  const out = new Uint8Array(bytes.length + seg.length);
  out.set(bytes.subarray(0, 2), 0); // SOI
  out.set(seg, 2);
  out.set(bytes.subarray(2), 2 + seg.length);
  return out;
}

// ── Extraction ───────────────────────────────────────────────────────────────

export function extractMetadata(bytes: Uint8Array): ExtractResult | null {
  try {
    if (isPng(bytes)) return extractFromPng(bytes);
    if (isJpeg(bytes)) return extractFromJpeg(bytes);
    return null;
  } catch {
    return null;
  }
}

function extractFromPng(bytes: Uint8Array): ExtractResult | null {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let off = 8;
  const texts: Array<{ keyword: string; text: string }> = [];
  while (off + 12 <= bytes.length) {
    const len = dv.getUint32(off);
    const type = tdLatin1.decode(bytes.subarray(off + 4, off + 8));
    const dataStart = off + 8;
    if (type === 'tEXt' || type === 'iTXt') {
      const data = bytes.subarray(dataStart, dataStart + len);
      const nul = data.indexOf(0);
      if (nul > 0) {
        const keyword = tdLatin1.decode(data.subarray(0, nul));
        let text = '';
        if (type === 'tEXt') {
          text = tdLatin1.decode(data.subarray(nul + 1));
        } else {
          // iTXt: skip compressionFlag+method, then two null-terminated strings
          const flag = data[nul + 1];
          let p = nul + 3;
          for (let s = 0; s < 2; s++) { while (p < data.length && data[p] !== 0) p++; p++; }
          if (flag === 0) text = tdUtf8.decode(data.subarray(p)); // skip compressed
        }
        if (text) texts.push({ keyword, text });
      }
    }
    if (type === 'IEND') break;
    off = dataStart + len + 4;
  }

  const ours = texts.find(t => t.keyword === 'grokstudio');
  if (ours) {
    try {
      const fields = JSON.parse(ours.text) as EmbeddedMeta;
      return { source: 'grok-studio', provider: fields.provider ?? 'xai', fields };
    } catch { /* fall through */ }
  }
  const params = texts.find(t => t.keyword === 'parameters');
  if (params) {
    // A1111 format: prompt lines, then "Negative prompt: …", then "Steps: …"
    const cut = params.text.search(/\n(?:Negative prompt:|Steps:)/);
    const prompt = (cut > 0 ? params.text.slice(0, cut) : params.text).trim();
    const negMatch = /\nNegative prompt:\s*([\s\S]*?)(?=\nSteps:|$)/.exec(params.text);
    const stepsIdx = params.text.search(/\nSteps:/);
    const settings = stepsIdx > 0 ? params.text.slice(stepsIdx + 1).trim() : undefined;
    const modelMatch = /Model:\s*([^,\n]+)/.exec(params.text);
    const sizeMatch = /Size:\s*(\d+x\d+)/.exec(params.text);
    return {
      source: 'stable-diffusion', provider: 'stable-diffusion',
      fields: {
        prompt, model: modelMatch?.[1]?.trim(), mode: 'text-to-image',
        negativePrompt: negMatch?.[1]?.trim() || undefined,
        settings, imageResolution: sizeMatch?.[1],
      },
    };
  }
  const comfy = texts.find(t => t.keyword === 'prompt');
  if (comfy) {
    return {
      source: 'comfyui', provider: 'stable-diffusion',
      fields: { prompt: comfy.text.slice(0, 4000), mode: 'text-to-image', model: 'comfyui-workflow' },
    };
  }
  return null;
}

function extractFromJpeg(bytes: Uint8Array): ExtractResult | null {
  let off = 2;
  let app1Text = '';
  while (off + 4 <= bytes.length) {
    if (bytes[off] !== 0xFF) break;
    const marker = bytes[off + 1];
    if (marker === 0xDA || marker === 0xD9) break; // SOS / EOI — image data begins
    const len = (bytes[off + 2] << 8) | bytes[off + 3];
    const payload = bytes.subarray(off + 4, off + 2 + len);
    if (marker === 0xFE) { // COM
      const text = tdUtf8.decode(payload);
      if (text.startsWith('GROKSTUDIO:')) {
        try {
          const fields = JSON.parse(text.slice('GROKSTUDIO:'.length)) as EmbeddedMeta;
          return { source: 'grok-studio', provider: fields.provider ?? 'xai', fields };
        } catch { /* keep scanning */ }
      } else if (text.length > 20 && /^[\x20-\x7E\s]+$/.test(text.slice(0, 200))) {
        return { source: 'jpeg-comment', provider: 'unknown', fields: { prompt: text.trim().slice(0, 4000) } };
      }
    } else if (marker === 0xE1) { // APP1 (Exif/XMP) — keep for the heuristic below
      app1Text += tdLatin1.decode(payload);
    }
    off += 2 + len;
  }
  // Best-effort Midjourney-style: prompt text containing MJ flags inside APP1/XMP
  const mj = /([\x20-\x7E]{12,600}?\s--(?:ar|v|chaos|stylize|niji)\s?[\d.:]+[\x20-\x7E]{0,120})/.exec(app1Text);
  if (mj) {
    return { source: 'midjourney', provider: 'midjourney', fields: { prompt: mj[1].trim(), mode: 'text-to-image' } };
  }
  return null;
}
