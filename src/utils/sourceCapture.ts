// ── sourceCapture.ts (v6.6.3.1 Gate G) — exact provenance for imported sources ──
// A capped revision array index is not an identity. The CONTENT HASH is.
export interface SourceCapture {
  kind: 'roundtable';
  roundtableId: string;
  sessionId?: string;
  fileId: string;
  fileName: string;
  /** sha256 of the exact captured bytes (UTF-8). The immutable revision identity. */
  sha256: string;
  bytes: number;
  capturedAt: number;
}

export async function sha256Hex(text: string | Uint8Array): Promise<string> {
  const data = typeof text === 'string' ? new TextEncoder().encode(text) : text;
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

/** Capture exact bytes + identity for files leaving a Roundtable. */
export async function captureRoundtableFiles(roundtableId: string, files: Array<{ id: string; name: string; text?: string }>, sessionId?: string): Promise<Array<{ name: string; text: string; provenance: SourceCapture }>> {
  const now = Date.now();
  return Promise.all(files.map(async f => {
    const text = f.text ?? '';
    return {
      name: f.name, text,
      provenance: { kind: 'roundtable' as const, roundtableId, sessionId, fileId: f.id, fileName: f.name, sha256: await sha256Hex(text), bytes: new TextEncoder().encode(text).length, capturedAt: now },
    };
  }));
}

export const shortHash = (h: string) => h.slice(0, 12);
