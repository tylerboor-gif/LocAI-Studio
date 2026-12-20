// ── preview.ts (v5.5.1) ──────────────────────────────────────────────────────
// The preview pane's store. One event, one host, many senders: a file card in
// a reply, a row in the Files pane, a Roundtable file — every selectable thing
// calls `openPreview` with a SNAPSHOT of what to show. The pane never reaches
// into a project store; the sender already has the file, so it hands it over.
// Same subscribe shape as attention.ts / workLog.ts, so React reads it with
// useSyncExternalStore and nothing re-renders on a store it does not watch.

export interface PreviewRevision { text: string; at: number; by?: string; why?: string }

export type PreviewTarget =
  | {
      kind: 'file';
      /** Shown in the pane header. */
      title: string;
      /** File name — the renderer is picked from its extension. */
      name: string;
      text: string;
      /** Previous contents, newest first, when the source keeps history. */
      revisions?: PreviewRevision[];
      /** Where it came from, for the header line. */
      source?: string;
      /** Project source identity enables structured rendering and original download. */
      fileId?: string;
      mime?: string;
      processingWarning?: string;
      /** v6.8.8.9 s9 (0.5): the file's own bytes, in hand (a copy TIA wrote on this Mac); the pane opens on its original view. */
      original?: Blob;
    }
  | { kind: 'image'; title: string; src: string; source?: string }
  | { kind: 'diff'; title: string; diff: string; source?: string };

interface PreviewState { target: PreviewTarget | null; openedAt: number }

const WIDTH_KEY = 'locai-preview-width-v1';
export const PREVIEW_MIN_W = 480;
export const PREVIEW_DEFAULT_W = 600;

const empty: PreviewState = { target: null, openedAt: 0 };
let state = empty;
let scope = 'home';
const scopes = new Map<string, PreviewState>();
export function setPreviewScope(next: string): void {
  if (scope === next) return;
  scopes.set(scope, state); scope = next; state = scopes.get(next) ?? empty; emit();
}
const listeners = new Set<() => void>();
function emit() { for (const fn of [...listeners]) { try { fn(); } catch { /* one bad subscriber must not stop the rest */ } } }

export function subscribePreview(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
export function getPreview(): PreviewState { return state; }

/** Open (or replace) the preview. Opening pins the pane; there is no "toggle". */
export function openPreview(target: PreviewTarget): void {
  state = { target, openedAt: Date.now() };
  emit();
}
export function closePreview(): void {
  if (!state.target) return;
  state = { target: null, openedAt: 0 };
  emit();
}

export function readPreviewWidth(): number {
  try {
    const n = Number(localStorage.getItem(WIDTH_KEY));
    return Number.isFinite(n) && n >= PREVIEW_MIN_W ? n : PREVIEW_DEFAULT_W;
  } catch { return PREVIEW_DEFAULT_W; }
}
export function savePreviewWidth(w: number): void {
  try { localStorage.setItem(WIDTH_KEY, String(Math.round(w))); } catch { /* quota */ }
}

/** Renderer choice from a file name. A registry, not an if-chain: a new kind is
 *  one row here and one branch in the pane. */
export type PreviewKind = 'markdown' | 'code' | 'text' | 'json' | 'csv' | 'html' | 'svg' | 'image' | 'docx' | 'pdf' | 'unsupported';
const EXT_KIND: Record<string, PreviewKind> = {
  md: 'markdown', markdown: 'markdown', txt: 'text', rtf: 'text', log: 'text',
  json: 'json',
  ts: 'code', tsx: 'code', js: 'code', jsx: 'code', mjs: 'code', cjs: 'code', css: 'code', html: 'html',
  py: 'code', rs: 'code', go: 'code', java: 'code', c: 'code', h: 'code', cpp: 'code', sh: 'code',
  yml: 'code', yaml: 'code', toml: 'code', xml: 'code', sql: 'code', svg: 'svg', csv: 'csv', env: 'code',
  png: 'image', jpg: 'image', jpeg: 'image', webp: 'image', gif: 'image',
  docx: 'docx', pdf: 'pdf',
};
export function previewKindFor(name: string): PreviewKind {
  const ext = (name.split('.').pop() ?? '').toLowerCase();
  return EXT_KIND[ext] ?? (ext ? 'text' : 'text');
}
