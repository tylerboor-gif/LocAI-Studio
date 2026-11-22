// ── browser/browserIntent.ts (v6.8.7.1 Gate 1) — "open apple.com": the host opens the page in LocAI Browser ──────────
//
// A turn whose whole content asks to open a web address ("open apple.com", "TAI, go to bbc.co.uk/news", "pull up
// https://example.org") is answered by the HOST, never the model: it runs capability `browser.open` through the one
// dispatcher (Read tier, consent `browser-read`, armed by the owner), and TIA's sentence is said only after the page
// has loaded, or is the truthful refusal. LocAI's own destinations ("open Gallery") stay with navIntent; questions and
// quoted text are not requests. The page's text is never read into the conversation by this step.
import type { TaiResponder, TaiResponderContext } from '../responder';
import { dispatchCapability, registerCapabilityExecutor } from '../capabilities/dispatch';
import { nativeInvoke, type NativeCallError } from '../nativeClient';
import { unquoted } from '../senses/look';
import { recordBrowserStep, newBrowserTaskId } from './browserTask';
import { recordBrowserActivity } from './browserActivity';
import { captureBrowserEvidence, type BrowserEvidence } from '../nativeClient';

export const HTTP_REFUSAL = 'LocAI Browser opens only secure (https) pages. That address is http, so I didn’t open it.';
export const BROWSER_CONSENT_OFF = 'Web pages are off. To let me open them, turn on “Let TIA open, search and read web pages” in TAI’s Capabilities, beside the other readers. Pages load from the internet when it’s on.';

const VERB = /^(?:please\s+)?(?:can you\s+|could you\s+|would you\s+)?(?:open(?: up)?|go to|visit|pull up|load|show me|bring up|navigate to|take me to)\s+/i;

/** An https URL from the owner's words ("apple.com" → https://apple.com/), the raw address for other schemes, or null. */
export function addressFromWords(words: string): string | null {
  const t = words.trim().replace(/[.,;!?]+$/, '');
  if (!t || /\s/.test(t) || t.length > 2000) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(t)) return t;
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d{2,5})?(\/\S*)?$/i.test(t)) return null;
  if (!/[a-z]/i.test(t.split(/[/:]/)[0].split('.').pop() ?? '')) return null;   // "3.5" is a number, not a site
  return `https://${t}`;
}

/** The address an owner turn asks to open, or null (not a browser turn). */
export function browserOpenRequest(text: string): { url: string; said: string } | null {
  let t = unquoted(text).replace(/^\s*(?:hey\s+|ok(?:ay)?\s+)?tai\b[\s,.:!-]*/i, '').trim();
  if (!t || (/\?\s*$/.test(t) && !/^(?:can|could|would) you\b/i.test(t))) return null;
  t = t.replace(/[.!\s]+$/, '').replace(/\s*,?\s*(?:please|thanks|thank you|now)$/i, '').trim().replace(/\?$/, '');
  const m = VERB.exec(t);
  if (!m) return null;
  const rest = t.slice(m[0].length).replace(/^(?:the\s+)?(?:website|site|page)\s+/i, '').trim();
  const url = addressFromWords(rest);
  return url ? { url, said: rest } : null;
}

type OpenResult = { url: string; origin: string; title: string; loadMs?: number; statusCode?: number };

registerCapabilityExecutor('browser.open', async (args, { signal }) => {
  const out = await nativeInvoke<OpenResult>('browser', 'browser', 'open', { url: String(args.url), taskId: String(args.taskId) }, { signal, deadlineMs: 20000 });
  return { value: out.result, evidence: { origin: out.result.origin, title: out.result.title.slice(0, 120), loadMs: out.result.loadMs ?? null } };
});

const titleOf = (r: OpenResult) => r.title?.trim() || r.origin.replace(/^https?:\/\//, '');

/** Run a browser turn on the host and return TIA's truthful sentence, or null when the turn is not one. */
export async function hostBrowse(text: string, turn: { turnId?: string; sessionId?: string; signal?: AbortSignal } = {}): Promise<{ text: string; reason: string } | null> {
  const req = browserOpenRequest(text);
  if (!req) return null;
  const taskId = newBrowserTaskId();
  const run = await dispatchCapability<OpenResult>({ id: 'browser.open', args: { url: req.url, taskId }, requestedBy: 'owner-intent', ...(turn.turnId ? { turnId: turn.turnId } : {}), ...(turn.sessionId ? { sessionId: turn.sessionId } : {}), ...(turn.signal ? { signal: turn.signal } : {}), why: `Open ${req.said}` });
  if (run.status === 'refused') return { text: /consent|is off/i.test(run.reason ?? '') ? BROWSER_CONSENT_OFF : run.reason ?? 'I can’t open web pages right now.', reason: `browser.open refused by the capability policy: ${run.reason}` };
  if (run.status === 'ran' && run.result) {
    const r = run.result.value;
    // D4: the claimed outcome ("Here's …") is backed by a frame LocAI captures from the page now, never by TIA's words.
    let frame: BrowserEvidence | null = null, frameError: string | null = null;
    try { frame = await captureBrowserEvidence(taskId, 'outcome', 1); } catch (e) { frameError = String((e as Error)?.message ?? e).slice(0, 200); }
    const summary = `Opened ${titleOf(r)}`;
    await recordBrowserActivity({ taskId, step: 1, capabilityId: 'browser.open', title: `Opened ${titleOf(r)}`, taiSummary: summary, status: 'ran', reason: `Loaded in ${r.loadMs ?? '?'} ms.`, goal: `Open ${req.said}`, ...(turn.turnId ? { turnId: turn.turnId } : {}), ...(turn.sessionId ? { sessionId: turn.sessionId } : {}), frame, frameError, origin: r.origin, url: r.url, pageTitle: r.title }, 'done');
    return { text: `Here's ${titleOf(r)}. It's open in LocAI Browser.`, reason: `browser.open loaded ${r.origin} in ${r.loadMs ?? '?'} ms; said after the page loaded; ${frame ? `evidence frame ${frame.frameId} captured by LocAI` : `no evidence frame (${frameError})`}.` };
  }
  const e = run.error as NativeCallError | undefined, code = e?.code ?? '';
  recordBrowserStep({ taskId, step: 1, caption: `Could not open ${req.said}`, origin: '', title: '', state: 'stopped', goal: `Open ${req.said}` });
  const said = code === 'http-refused' ? HTTP_REFUSAL
    : code === 'consent' ? BROWSER_CONSENT_OFF
    : code === 'download-refused' ? 'That address is a download. LocAI Browser doesn’t download files.'
    : code === 'load-timeout' ? `${req.said} didn’t finish loading within 12 seconds.`
    : code === 'unsupported-platform' ? 'LocAI Browser runs on the Mac only.'
    : `I couldn’t open ${req.said}.`;
  return { text: said, reason: `browser.open did not load (${code || run.status}); no page claimed.` };
}

/** Wrap a responder: a clear "open <address>" turn is answered by the host, never the model. */
export function withBrowser<T extends TaiResponder>(responder: T): T {
  const wrapped = Object.create(responder) as T;
  wrapped.respond = async (text: string, context: TaiResponderContext) => {
    const r = await hostBrowse(text, { turnId: context.currentTurnId, sessionId: context.sessionId, signal: context.signal });
    if (!r) return responder.respond(text, context);
    context.onRoute?.({ answeredBy: 'none', tier: 'rules', reason: r.reason });
    context.onText?.(r.text);
    return r.text;
  };
  return wrapped;
}
