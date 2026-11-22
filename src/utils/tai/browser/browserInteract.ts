// ── browser/browserInteract.ts (v6.8.7.1 D1/D2, Gate 5) — the Interact tier: "search that site for X" ────────────────
//
// TIA types and presses on the page open in LocAI Browser, with one approval for the task and that site:
//   1. The HOST observes the page, picks the search field and its button, and classifies each step with the one rule set
//      (commitRules.ts). Any Commit step → "That step needs you." Nothing is done, and no override exists.
//   2. TIA reads the exact steps back and asks once for this task and site. "Go ahead" or "yes" approves only while it is
//      the single pending approval; "no" declines. The launcher's `browser-interact` approval is bound to the task and
//      the origin and ends with the task (a new task, close, Stop).
//   3. Each step runs through the one dispatcher (`browser.act`, effect `interact`, recorded in Activity): LocAI Browser
//      draws the ring, waits the telegraph delay (Stop during it cancels the step), re-checks the page, then acts with
//      script-driven events. LocAI captures a frame before and after; TIA's sentence is only a caption.
//   4. Any real mouse or key event in LocAI Browser's window is Ty: the step finds the observation stale (owner-input),
//      the task pauses, and TIA says "You took over. Say 'go ahead' to resume."
import type { TaiResponder, TaiResponderContext } from '../responder';
import { dispatchCapability, registerCapabilityExecutor } from '../capabilities/dispatch';
import { nativeInvoke, nativeConsentGrant, browserEndTask, captureBrowserEvidence, type BrowserEvidence, type NativeCallError } from '../nativeClient';
import { currentExecution, publishExecution } from '../hands/events';
import { recordBrowserActivity } from './browserActivity';
import { emitBrowserEvent, onBrowserTaskStop } from './browserTask';
import { classifyStep, COMMIT_REFUSAL, type ActKind, type ObservedControl } from './commitRules';
import { webPagesOn } from './webLookup';
import { BROWSER_CONSENT_OFF } from './browserIntent';

export const TAKEOVER_LINE = 'You took over. Say “go ahead” to resume.';
export const DEFAULT_TELEGRAPH_MS = 700;
let telegraphMs = DEFAULT_TELEGRAPH_MS;
/** The telegraph delay setting, 0–2,000 ms. */
export function setTelegraphMs(ms: number) { telegraphMs = Math.min(2000, Math.max(0, Math.round(Number(ms) || 0))); }

interface Observation { observationId: string; url: string; origin: string; title: string; elements: ObservedControl[]; ownerRevision?: number }
interface Step { kind: ActKind; ref: string; name: string; value?: string }
interface Pending { taskId: string; origin: string; query: string; question: string; at: number; paused?: boolean; consentRef?: string; abort: AbortController }

let pending: Pending | null = null;
/** Approvals already given: task → origin → consent reference (ended with the task). */
const approved = new Map<string, { origin: string; consentRef: string }>();
/** v6.8.7.1.3: a paused Interact task that "go ahead" would resume (the live view's Play button sends exactly that). */
export function browserInteractResumable(taskId: string): boolean { return !!pending && pending.taskId === taskId && !!pending.paused && Date.now() - pending.at < 5 * 60_000; }
export function resetBrowserInteractForTests() { pending = null; approved.clear(); setTelegraphMs(DEFAULT_TELEGRAPH_MS); }

registerCapabilityExecutor('browser.act', async (args, { signal }) => {
  const out = await nativeInvoke<Record<string, unknown>>('browser', 'browser', 'act', { observationId: args.observationId, ref: args.ref, kind: args.kind, ...(args.value != null ? { value: args.value } : {}), telegraphMs: args.telegraphMs, expectedOrigin: args.expectedOrigin, taskId: args.taskId }, { signal, deadlineMs: 15000, ...(typeof args.consentRef === 'string' ? { consentRef: args.consentRef } : {}) });
  return { value: out.result, evidence: { kind: String(args.kind), origin: String(args.expectedOrigin), url: String(out.result.url ?? '') } };
});

// ── what the owner asked ─────────────────────────────────────────────────────────────────────────────────────────
/**
 * "search this site for X" / "search that site for X" / "search the page for X" → X, or null.
 * v6.8.7.1.3 (Ty, Checkpoint B: "search within the page for a specific reference to a bridge" was not recognised):
 * also "search within / in / on / through this page for X", "search (this site) for X on this site", and "look for X on
 * this page"; the lead-in words ("a specific reference to", "any mention of"…) are left out of what is typed.
 */
const PLACE = String.raw`(?:this|that|the)\s+(?:site|page|website|web\s?page|web\s?site)`;
const SITE_SEARCH = [
  new RegExp(String.raw`^(?:search|look)\s+(?:within|in|on|through|across)?\s*${PLACE}\s+for\s+(.+)$`, 'i'),
  new RegExp(String.raw`^(?:search|look)\s+for\s+(.+?)\s+(?:with)?(?:in|on)\s+${PLACE}$`, 'i'),
];
const FILLER = /^(?:(?:a|any|some)\s+)?(?:specific\s+)?(?:references?|mentions?|information|info|results?|anything)\s+(?:to|of|on|about|for)\s+/i;
export function siteSearchRequest(text: string): string | null {
  const t = String(text ?? '').replace(/^\s*(?:hey\s+|ok(?:ay)?\s+)?tai\b[\s,.:!-]*/i, '').trim().replace(/[.!?\s]+$/, '')
    .replace(/^(?:please\s+)?(?:(?:can|could|would|will)\s+you\s+)?(?:please\s+)?/i, '');
  for (const re of SITE_SEARCH) {
    const m = re.exec(t);
    if (!m) continue;
    const q = m[1].replace(/^["“]|["”]$/g, '').trim().replace(FILLER, '').replace(/^(?:a|an)\s+/i, '').trim().slice(0, 200);
    return q || null;
  }
  return null;
}
const YES = /^\s*(?:yes|yeah|yep|go ahead|ok(?:ay)?|sure|do it|please do|resume)\b[\s,.!]*(?:please)?[\s.!]*$/i;
const NO = /^\s*(?:no|nope|don'?t|do not|cancel|stop|never ?mind)\b/i;

// ── the plan for a site search, from one observation ─────────────────────────────────────────────────────────────
/** The search field and its button on the observed page, or why there is none. */
export function planSiteSearch(o: Observation, query: string): { steps: Step[] } | { none: string } {
  const els = o.elements.filter(e => e.enabled);
  const fieldScore = (e: ObservedControl) => (e.role === 'searchbox' || e.inputType === 'search' ? 3 : 0) + (/search|find|query/i.test(e.name) ? 2 : 0) + (e.form?.method === 'get' && e.form.onlyTextInputs ? 1 : 0);
  const fields = els.filter(e => (e.tag === 'input' || e.tag === 'textarea') && !e.submit && ['text', 'search', undefined].includes(e.inputType) && fieldScore(e) > 0).sort((a, b) => fieldScore(b) - fieldScore(a));
  const field = fields[0];
  if (!field) return { none: 'I don’t see a search box on this page.' };
  const sameForm = (e: ObservedControl) => !!e.form && !!field.form && e.form.method === field.form.method && e.form.actionOrigin === field.form.actionOrigin;
  const button = els.find(e => e.submit && sameForm(e)) ?? els.find(e => (e.role === 'button') && /^(search|go|find)\b/i.test(e.name));
  if (!button) return { none: 'This page’s search box has no search button I can press.' };
  return { steps: [{ kind: 'type', ref: field.ref, name: field.name || 'the search box', value: query }, { kind: 'press', ref: button.ref, name: button.name || 'Search' }] };
}
/** The Commit rule that refuses any step of the plan, or null. */
export function commitIn(o: Observation, steps: readonly Step[]): { step: Step; rules: string[] } | null {
  for (const s of steps) { const el = o.elements.find(e => e.ref === s.ref); if (!el) continue; const d = classifyStep(el, s.kind); if (d.tier === 'commit') return { step: s, rules: d.rules }; }
  return null;
}
export const readBack = (origin: string, steps: readonly Step[]) => `On ${origin.replace(/^https?:\/\//, '')} I’d ${steps.map(s => s.kind === 'type' ? `type “${s.value}” into ${s.name}` : `press “${s.name}”`).join(', then ')}. May I, for this task? Say “go ahead” or “no”.`;

async function observe(signal?: AbortSignal): Promise<Observation> {
  return (await nativeInvoke<Observation>('browser', 'browser', 'observe', {}, { signal, deadlineMs: 8000 })).result;
}

// ── running the approved steps ───────────────────────────────────────────────────────────────────────────────────
type RunOutcome = { said: string; reason: string };
async function runSearch(p: Pending, context: TaiResponderContext): Promise<RunOutcome> {
  const ids = { ...(context.currentTurnId ? { turnId: context.currentTurnId } : {}), ...(context.sessionId ? { sessionId: context.sessionId } : {}) };
  let before: BrowserEvidence | null = null;
  try { before = await captureBrowserEvidence(p.taskId, 'before', 2); } catch { /* recorded below */ }
  // v6.8.7.1.1: each step re-looks at the page, so a click Ty made BETWEEN steps used to be absorbed by the next look.
  // LocAI Browser counts every real input in its window (ownerRevision); if it moved since this run began, Ty took over.
  let ownerRevision: number | null = null;
  for (let attempt = 0, i = 0; i < 2; attempt++) {
    if (p.abort.signal.aborted) return { said: 'Stopped. Nothing more was done.', reason: 'Stop: the task was stopped before the next step.' };
    const o = await observe(p.abort.signal);
    if (typeof o.ownerRevision === 'number') {
      if (ownerRevision != null && o.ownerRevision !== ownerRevision) { p.paused = true; return { said: TAKEOVER_LINE, reason: 'owner input in LocAI Browser between steps: the task paused' }; }
      ownerRevision = o.ownerRevision;
    }
    if (o.origin !== p.origin) return { said: `The page moved to another site (${o.origin.replace(/^https?:\/\//, '')}), so I stopped.`, reason: 'origin changed; the approval covers one site' };
    const plan = planSiteSearch(o, p.query);
    if ('none' in plan) return { said: plan.none, reason: 'no search box after a re-look' };
    const commit = commitIn(o, plan.steps);
    if (commit) return { said: `${COMMIT_REFUSAL} (${commit.step.name})`, reason: `Commit rule: ${commit.rules.join(', ')}` };
    const step = plan.steps[i];
    publishExecution({ taskId: p.taskId, step: 2 + i, caption: step.kind === 'type' ? `Typing “${p.query}”` : `Pressing “${step.name}”`, state: 'working', origin: p.origin, title: o.title });
    const run = await dispatchCapability<Record<string, unknown>>({
      id: 'browser.act', requestedBy: 'owner-intent', why: `Search ${p.origin} for ${p.query}`, signal: p.abort.signal, ...ids,
      args: { observationId: o.observationId, ref: step.ref, kind: step.kind, ...(step.value != null ? { value: step.value } : {}), telegraphMs, expectedOrigin: p.origin, taskId: p.taskId, consentRef: p.consentRef },
      approve: async () => ({ approved: true, by: 'owner (one approval for this task and site)' }),
    });
    if (run.status === 'ran') { i++; attempt = 0; continue; }
    const code = (run.error as NativeCallError | undefined)?.code ?? run.status;
    if (p.paused) return { said: 'Paused. Nothing more was done. Say “go ahead” to resume.', reason: 'Hold on during the step: it was cancelled before acting; the task waits for the owner.' };
    if (p.abort.signal.aborted || code === 'cancelled') return { said: 'Stopped. Nothing more was done.', reason: 'Stop during the telegraph delay: the step was cancelled before acting.' };
    if (code === 'stale-observation' && /owner-input/.test(String((run.error as Error | undefined)?.message ?? run.reason ?? ''))) { p.paused = true; return { said: TAKEOVER_LINE, reason: 'owner input in LocAI Browser: the task paused' }; }
    if (code === 'stale-observation' && attempt < 2) continue;   // the page changed: look again
    if (code === 'site-ignored-input') return { said: 'The site ignored what I typed, so I stopped.', reason: 'site-ignored-input' };
    return { said: `I couldn’t do that step (${code}), so I stopped.`, reason: `browser.act ${run.status}: ${run.reason}` };
  }
  // Done: LocAI's frame of the result is the proof; TIA's sentence is the caption.
  await new Promise(r => setTimeout(r, 300));
  const st = (await nativeInvoke<{ url: string; title: string; origin: string }>('browser', 'browser', 'status', {}, { deadlineMs: 4000 }).catch(() => null))?.result;
  let frame: BrowserEvidence | null = null, frameError: string | null = null;
  try { frame = await captureBrowserEvidence(p.taskId, 'outcome', 4); } catch (e) { frameError = String((e as Error)?.message ?? e).slice(0, 200); }
  const caption = `Searched ${p.origin.replace(/^https?:\/\//, '')} for “${p.query}”`;
  await recordBrowserActivity({ taskId: p.taskId, step: 4, capabilityId: 'browser.act', title: caption, taiSummary: caption, status: 'ran', reason: `Typed and pressed after your approval for this task and site.${before ? ` Before: frame ${before.frameId}.` : ''}`, goal: `Search ${p.origin} for ${p.query}`, ...ids, frame, frameError, origin: st?.origin ?? p.origin, url: st?.url ?? '', pageTitle: st?.title ?? '' }, 'done');
  void emitBrowserEvent('browser.step', p.taskId, { step: 4, done: true });
  return { said: `Done. I searched ${p.origin.replace(/^https?:\/\//, '')} for “${p.query}”${st?.title ? `; the page now shows “${st.title}”` : ''}.`, reason: `browser.act typed and pressed; ${frame ? `outcome frame ${frame.frameId} captured by LocAI` : `no outcome frame (${frameError})`}.` };
}

/** Stop or end the task: the pending approval and the launcher's task approval end now. */
export async function endInteractTask(taskId: string, state: 'stopped' | 'done' = 'stopped') {
  if (pending?.taskId === taskId) { pending.abort.abort(); pending = null; }
  approved.delete(taskId);
  await browserEndTask(taskId);
  publishExecution({ taskId, state, caption: state === 'stopped' ? 'You stopped TIA.' : 'Done.' });
}

// "Hold on" pauses (the step in its telegraph delay is cancelled; nothing resumes until "go ahead"); "stop" ends the task.
onBrowserTaskStop((taskId, state) => {
  if (!pending || pending.taskId !== taskId) return;
  pending.abort.abort();
  if (state === 'stopped') void endInteractTask(taskId);
  else { pending.paused = true; pending.abort = new AbortController(); }
});

/** Wrap a responder: site-search requests and their approvals are handled by the host. */
export function withBrowserInteract<T extends TaiResponder>(responder: T): T {
  const wrapped = Object.create(responder) as T;
  wrapped.respond = async (text: string, context: TaiResponderContext) => {
    const say = (s: string, reason: string) => { context.onRoute?.({ answeredBy: 'none', tier: 'rules', intent: 'browser-interact', reason } as Parameters<NonNullable<TaiResponderContext['onRoute']>>[0]); context.onText?.(s); return s; };
    if (pending && Date.now() - pending.at < 5 * 60_000) {
      const p = pending;
      if (NO.test(text)) { await endInteractTask(p.taskId); return say('Okay. I stopped and did nothing more.', 'The owner declined or stopped the Interact task; its approval ended.'); }
      if (YES.test(text)) {
        // "Go ahead" approves only this single pending approval, which TIA read back word for word.
        if (!p.consentRef) {
          const prior = approved.get(p.taskId);
          if (prior && prior.origin === p.origin) p.consentRef = prior.consentRef;
          else { const g = await nativeConsentGrant('browser-interact', { bind: { taskId: p.taskId, origin: p.origin } }); p.consentRef = g.consentRef; approved.set(p.taskId, { origin: p.origin, consentRef: g.consentRef }); }
        }
        p.paused = false; p.at = Date.now();
        const out = await runSearch(p, context);
        if (!p.paused) pending = null;
        else publishExecution({ taskId: p.taskId, state: 'paused', caption: out.said });   // v6.8.7.1.3: the view offers Resume
        return say(out.said, out.reason);
      }
    }
    const query = siteSearchRequest(text);
    if (!query) return responder.respond(text, context);
    if (!(await webPagesOn())) return say(BROWSER_CONSENT_OFF, 'Web pages are off: nothing was done.');
    const view = currentExecution();
    let o: Observation;
    try { o = await observe(); } catch { return say('Open a site first, then ask me to search it.', 'No page open in LocAI Browser.'); }
    const taskId = view?.environment === 'browser' && view.taskId ? view.taskId : '';
    const status = (await nativeInvoke<{ taskId: string }>('browser', 'browser', 'status', {}, { deadlineMs: 4000 }).catch(() => null))?.result;
    const task = status?.taskId || taskId;
    if (!task) return say('Open a site first, then ask me to search it.', 'No browser task.');
    const plan = planSiteSearch(o, query);
    if ('none' in plan) return say(plan.none, 'No search box on the observed page; nothing done.');
    const commit = commitIn(o, plan.steps);
    if (commit) return say(`${COMMIT_REFUSAL} (${commit.step.name})`, `Commit rule on the observed control: ${commit.rules.join(', ')}. Nothing was done; no override exists.`);
    const question = readBack(o.origin, plan.steps);
    pending = { taskId: task, origin: o.origin, query, question, at: Date.now(), abort: new AbortController() };
    const prior = approved.get(task);
    if (prior && prior.origin === o.origin) {   // already approved for this task and site: no second question
      pending.consentRef = prior.consentRef;
      const out = await runSearch(pending, context);
      if (!pending?.paused) pending = null;
      else publishExecution({ taskId: pending.taskId, state: 'paused', caption: out.said });   // v6.8.7.1.3: the view offers Resume
      return say(out.said, `${out.reason} (approved earlier in this task)`);
    }
    publishExecution({ taskId: task, step: 1, caption: 'Waiting for your go-ahead', state: 'waiting-approval', origin: o.origin, title: o.title });
    void emitBrowserEvent('browser.approval', task, { asked: true });
    return say(question, 'Interact tier: TIA read the exact steps back and asked once for this task and site; nothing was done yet.');
  };
  return wrapped;
}
