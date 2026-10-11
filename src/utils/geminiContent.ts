// ── geminiContent.ts (v6.7) — ONE PARSER FOR LocAI CONTENT → GEMINI MEDIA ────
// LocAI's composer content is OpenAI-flavoured (`image_url`, `input_audio`).
// Both Gemini wires need the same facts out of it — text, an image's mime+bytes,
// an audio clip's mime+bytes — but spell them differently:
//   generateContent →  { text } / { inlineData:{ mimeType, data } }
//   Interactions    →  { type:'text' } / { type:'image', data, mime_type }
// The semantic extraction lives here once; each wire only maps the result.
// (v6.6.6 §Audio: an unknown audio format is DROPPED, never sent under a guessed
// mime type, and a part we do not recognise is dropped rather than stringified.)

/** Audio containers Gemini documents for inline input → the mime type it expects. */
export const AUDIO_MIME: Record<string, string> = {
  wav: 'audio/wav', mp3: 'audio/mp3', mpeg: 'audio/mpeg',
  aac: 'audio/aac', ogg: 'audio/ogg', flac: 'audio/flac',
  m4a: 'audio/mp4', mp4: 'audio/mp4',
};

export type SemanticPart =
  | { kind: 'text'; text: string }
  | { kind: 'image' | 'audio' | 'video' | 'document'; mimeType: string; data?: string; uri?: string };

export function semanticParts(content: unknown): SemanticPart[] {
  if (typeof content === 'string') return [{ kind: 'text', text: content }];
  if (!Array.isArray(content)) return [{ kind: 'text', text: String(content ?? '') }];
  const out: SemanticPart[] = [];
  for (const raw of content) {
    const part = raw as {
      type?: string; text?: string; mime_type?: string; data?: string; uri?: string;
      image_url?: { url?: string };
      input_audio?: { data?: string; format?: string };
    };
    if (part?.type === 'text' && typeof part.text === 'string') { out.push({ kind: 'text', text: part.text }); continue; }
    if (part?.type === 'input_audio' && part.input_audio?.data) {
      const mime = AUDIO_MIME[(part.input_audio.format ?? '').toLowerCase()];
      if (mime) out.push({ kind: 'audio', mimeType: mime, data: part.input_audio.data });
      continue;
    }
    if (['image', 'audio', 'video', 'document'].includes(part?.type ?? '') && part.mime_type && (part.data || part.uri)) {
      out.push({ kind: part.type as 'image' | 'audio' | 'video' | 'document', mimeType: part.mime_type, data: part.data, uri: part.uri }); continue;
    }
    const uri = part?.image_url?.url ?? '';
    const match = /^data:([^;]+);base64,(.+)$/.exec(uri);
    if (match) { out.push({ kind: 'image', mimeType: match[1], data: match[2] }); continue; }
    if (typeof part?.text === 'string') out.push({ kind: 'text', text: part.text });
  }
  return out.length ? out : [{ kind: 'text', text: '' }];
}

/** generateContent parts — byte-identical to the pre-v6.7 `geminiParts` output. */
export function generateContentParts(content: unknown): Array<Record<string, unknown>> {
  return semanticParts(content).map(p =>
    p.kind === 'text' ? { text: p.text } : p.uri ? { fileData: { mimeType: p.mimeType, fileUri: p.uri } } : { inlineData: { mimeType: p.mimeType, data: p.data } });
}

/** Interactions content blocks. */
export function interactionsContent(content: unknown): Array<Record<string, unknown>> {
  return semanticParts(content).map(p =>
    p.kind === 'text' ? { type: 'text', text: p.text } : { type: p.kind, ...(p.uri ? { uri: p.uri } : { data: p.data }), mime_type: p.mimeType });
}
