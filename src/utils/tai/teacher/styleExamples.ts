// ── teacher/styleExamples.ts (v6.8.8.10 session 1, Gate A, A4) — his starred replies, as her tone's examples ──
// Ty (12-19): the replies he stars should teach her how he likes her to sound, now, not only at night. The launcher keeps each
// starred reply as an example on this Mac (teacher/realtime.ts starReply, scripts/tai-store/sleepTeacher.mjs); it gives back
// the newest three, at most 600 characters in all (styleExamples, route /launcher/tai/sleep/style-examples). They ride in the
// local seat's slow layer (qwenPrompt.ts), read once into her kept start, so a turn reads them from cache. Only the model on
// this Mac is given them (house rule 1: his replies stay on his Mac); read again when a star is pressed.
import { subscribeFavorites } from './favorites';

export const STYLE_EXAMPLES_MAX = 3, STYLE_EXAMPLES_CHARS = 600;
type Fetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
let fetchImpl: Fetch = (...a) => fetch(...a);
let examples: readonly string[] = Object.freeze([]), started = false, revision = 0;
/** v6.8.8.10 s2 (0.3): the first read since start (settles when it answers or fails). */
let firstRead: Promise<unknown> | null = null;
const listeners = new Set<() => void>();
/** The examples now (empty until read, or when he has starred none). */
export const styleExamplesNow = (): readonly string[] => examples;
export const subscribeStyleExamples = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const styleExamplesRevision = () => revision;
/** The launcher's answer, held to the bounds here too (an older or a stand-in launcher is never trusted for them). Pure. */
export function boundedExamples(v: unknown): string[] {
  const out: string[] = []; let left = STYLE_EXAMPLES_CHARS;
  for (const x of Array.isArray(v) ? v : []) {
    if (typeof x !== 'string' || out.length >= STYLE_EXAMPLES_MAX) continue;
    const t = x.replace(/\s+/g, ' ').trim().slice(0, left);
    if (t.length < 4) continue;
    out.push(t); left -= t.length;
    if (left < 40) break;
  }
  return out;
}
/** Read them from the launcher; a change tells the subscribers (her slow layer is read again once). Never throws. */
export async function refreshStyleExamples(): Promise<readonly string[]> {
  try {
    const r = await fetchImpl('/launcher/tai/sleep/style-examples', { headers: { 'X-LocAI-Client': 'locai-app' } });
    if (!r.ok) return examples;
    const next = boundedExamples(((await r.json().catch(() => null)) as { examples?: unknown } | null)?.examples);
    if (JSON.stringify(next) !== JSON.stringify(examples)) { examples = Object.freeze(next); revision++; for (const f of [...listeners]) { try { f(); } catch { /* a reader never breaks it */ } } }
  } catch { /* no launcher: none */ }
  return examples;
}
/** Read once, and again whenever a star is pressed. */
export function startStyleExamples(): void {
  if (started) return;
  started = true;
  firstRead = refreshStyleExamples();
  subscribeFavorites(() => { void refreshStyleExamples(); });
}
/** v6.8.8.10 s2 (0.3): resolves once the first read since start has answered, or after `ms`, whichever is first (at
 *  once when it never started). Never rejects. */
export function styleExamplesReady(ms: number): Promise<void> {
  if (!firstRead) return Promise.resolve();
  let t: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([firstRead.then(() => undefined, () => undefined), new Promise<void>(r => { t = setTimeout(r, Math.max(0, ms)); })]).finally(() => clearTimeout(t));
}
export function setStyleExamplesForTests(xs: readonly string[] | null, f?: Fetch | null): void { examples = Object.freeze([...(xs ?? [])]); revision++; if (f !== undefined) fetchImpl = f ?? ((...a) => fetch(...a)); started = false; firstRead = null; listeners.clear(); }
