// ── senses/calendarIntent.ts (v6.8.6.3 Stage 3 F0.1) — "add … to my calendar", by voice, typing, the phone or Ask TIA ──────
// A host rule, in the micIntent/navIntent pattern (never the model): the owner's words become an EXACT draft
// (calendarDraft.ts) or an honest "I need …"; the draft goes through the SAME governed path the preview card uses —
// capability `sense.calendar.create` (effect create, default Ask, per-use grant bound to the reviewed fields), through
// the dispatcher, whose approval is:
//   · on the Mac: a review card in TAI's approvals (exact title, start, end; read-only: an edited card is a decline);
//   · for a phone turn: the remote page's "Waiting for your approval" (the dispatcher routes it there by the turn's
//     origin; the Mac card is not used);
//   · for a trigger: never approved unattended (filed as a pending approval).
// Then the launcher's grant is bound to exactly those fields, the duplicate guard runs, the event is written, verified
// and recorded in TAI Activity with its origin and approver. TIA's reply states what actually happened (actionState.ts),
// never what a model hoped. Moving, changing or deleting existing events is not offered from a conversation (said so).
import type { TaiResponder, TaiResponderContext } from '../responder';
import { dispatchCapability, type ApprovalAnswer } from '../capabilities/dispatch';
import { requestToolApproval } from '../../toolApproval';
import { actionStatesFor } from '../capabilities/actionState';
import { previewEvent, type CalendarPreview, type CreatedEvent } from './calendar';
import { calendarCreateRequest, calendarModifyRequest, draftCalendarEvent } from './calendarDraft';
import { PERSONA_RECORD } from '../personaRecord';

export const CALENDAR_REVIEW_TOOL = 'tai_calendar_create';
const REVIEW_MS = 5 * 60_000, AGAIN_MS = 2 * 60_000;
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const timeOnly = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const sameArgs = (a: Record<string, unknown> | undefined, b: Record<string, unknown>) => !!a && Object.keys(b).every(k => a[k] === b[k]) && Object.keys(a).every(k => k in b);

export interface CalendarIntentDeps { now?: () => Date; dispatch?: typeof dispatchCapability; review?: typeof requestToolApproval; verifyWaitMs?: number;
  /** the Activity entry's verification outcome, read once the check finished (TIA Activity's own record; reminderCreate.ts's seam) */
  entry?: (activityId: string) => Promise<{ outcome?: string; outcomeReason?: string }> }

/** The Mac's review card (exact fields, read-only). A changed card is a decline: the grant is bound to what was shown. */
export function macCalendarReview(preview: CalendarPreview, signal?: AbortSignal, review: typeof requestToolApproval = requestToolApproval) {
  return async (_c: unknown, args: Record<string, unknown>): Promise<ApprovalAnswer> => {
    const s = AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(REVIEW_MS)]);
    const a = await review({ name: CALENDAR_REVIEW_TOOL, args, provider: 'tai-local', providerLabel: `${PERSONA_RECORD.writtenName} · add one event to your calendar on this Mac · ${preview.summary}`, signal: s });
    if (!a.approved) return { approved: false, by: s.aborted && !signal?.aborted ? 'no answer' : 'owner (calendar review)' };
    if (!sameArgs(a.args, args)) return { approved: false, by: 'owner (changed the review)' };
    return { approved: true, by: 'owner (calendar review)' };
  };
}

/* v6.8.8.8 s3 (C5): adding an event is a command like the others: the deep brain's add_event tool and the command read's
   calendar_event kind (mac/commands.ts) draft from his words through this same path, as the word rule below does. Each
   path says LocAI's line its own way, so the path returns it. "Add it again" after the duplicate guard is one per
   conversation, whichever path asked. */
export interface AddedLine { text: string; reason: string; /** the event was written */ made: boolean }
const again = new Map<string, { preview: CalendarPreview; expiresAt: number }>();
async function create(preview: CalendarPreview, context: TaiResponderContext, duplicateConfirmed: boolean, assumedLength: boolean, deps: CalendarIntentDeps): Promise<AddedLine> {
  const line = (text: string, reason: string, made = false): AddedLine => ({ text, reason, made });
  const bind = { title: preview.title, start: preview.start, end: preview.end, notes: preview.notes };
  const run = await (deps.dispatch ?? dispatchCapability)<CreatedEvent>({ id: 'sense.calendar.create', args: bind, requestedBy: 'owner-intent', turnId: context.currentTurnId, sessionId: context.sessionId, signal: context.signal,
    why: `Add “${preview.title}” to the calendar (your request)`, approve: macCalendarReview(preview, context.signal, deps.review), ...(duplicateConfirmed ? { duplicateConfirmed: true } : {}) });
  const key = context.sessionId ?? '';
  if (run.status === 'cancelled' && context.signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
  const span = `${when(preview.start)} to ${timeOnly(preview.end)}`;
  if (run.status === 'duplicate') { again.set(key, { preview, expiresAt: Date.now() + AGAIN_MS }); return line(`I didn’t add it again: you already have “${run.duplicate?.title ?? preview.title}” from ${run.duplicate ? new Date(run.duplicate.at).toLocaleString() : 'earlier'}. Say “add it again” if you want a second one.`, 'Calendar create stopped by the duplicate guard.'); }
  if (run.status === 'declined') {
    const noAnswer = actionStatesFor(context.currentTurnId ?? '').some(a => a.capabilityId === 'sense.calendar.create' && a.by === 'no answer');
    return line(noAnswer ? `Nothing was added: no one approved “${preview.title}” in time.` : `Okay, I didn’t add “${preview.title}”. Nothing was written to your calendar.`, 'Calendar create declined.');
  }
  if (run.status === 'refused') return line(`I didn’t add “${preview.title}”: ${run.reason}`, 'Calendar create refused.');
  if (run.status === 'failed' || run.status === 'cancelled') return line(`Adding “${preview.title}” failed: ${run.reason} Nothing should be on your calendar from this; TIA Activity has the record.`, 'Calendar create failed.');
  const created = run.result?.value;
  if (!created?.created) return line(`Your calendar didn’t confirm that “${preview.title}” was created. I can’t say it’s there; TIA Activity has the record.`, 'Calendar create ran without a confirmed write.');
  // Verified only when verification says so (bounded wait; it keeps going in the background and updates the chip).
  /* v6.8.8.6 session 3 (Gate N): the read-back has the reminders' "not found" fix (reminderCreate.ts). Cause: a check that
     ran and did not find the event ends `unverified` with a "Not found" reason, not `failed`, so the chip state alone
     said "I haven’t confirmed it yet" about an event the check had looked for and missed. Once the check finished
     within the wait, the Activity entry's own outcome decides: verified, not found, or not yet. */
  const done = run.pendingVerification ? await Promise.race([run.pendingVerification.then(() => true, () => true), new Promise<false>(r => setTimeout(() => r(false), deps.verifyWaitMs ?? 6000))]) : false;
  const state = actionStatesFor(context.currentTurnId ?? '').find(a => a.capabilityId === 'sense.calendar.create' && a.activityId === run.activityId)?.state;
  const entry = done && run.activityId ? await (deps.entry ?? (async (id: string) => (await import('../activity/client')).activityEntry(id)))(run.activityId).catch(() => null) : null;
  const checked = state === 'verified' || entry?.outcome === 'verified' ? 'verified'
    : state === 'failed' || (entry?.outcome === 'unverified' && /^Not found/.test(entry.outcomeReason ?? '')) ? 'not-found' : 'not-yet';
  const where = created.calendar ? ` in ${created.calendar}` : '';
  const tail = checked === 'verified' ? ' I checked: it’s on your calendar.' : checked === 'not-found' ? ' But when I checked, I couldn’t find it on your calendar; please look. It’s in TIA Activity.' : ' I haven’t confirmed it’s on your calendar yet; TIA Activity will show the check.';
  return line(`Added “${preview.title}”${where}: ${span}.${assumedLength ? ' (You didn’t say how long, so it’s 30 minutes.)' : ''}${tail}`, `Calendar create ran through the governed dispatcher (read back: ${checked}).`, true);
}
/** C5: an event from his words: the exact draft (calendarDraft.ts) or what it still needs, then the same review and write
 *  as ever. LocAI's line is returned, not said. Never writes without his review. */
export async function addEventFromWords(text: string, context: TaiResponderContext, deps: CalendarIntentDeps = {}): Promise<AddedLine> {
  const d = draftCalendarEvent(text, (deps.now ?? (() => new Date()))());
  if (d.kind === 'unclear') return { text: d.sentence, reason: `Calendar request: draft incomplete (${d.missing.length} missing).`, made: false };
  let preview: CalendarPreview;
  try { preview = previewEvent({ title: d.title, start: d.start, end: d.end }); }
  catch (e) { return { text: `I didn’t add anything: ${(e as Error).message}`, reason: 'Calendar request: draft invalid.', made: false }; }
  return create(preview, context, false, d.assumed.includes('length'), deps);
}
export function resetCalendarRequestsForTests(): void { again.clear(); }

export function withCalendarRequests<T extends TaiResponder>(responder: T, deps: CalendarIntentDeps = {}): T {
  const wrapped = Object.create(responder) as T;
  const say = (context: TaiResponderContext, r: AddedLine) => { context.onRoute?.({ answeredBy: 'none', tier: 'rules', intent: 'calendar', reason: r.reason }); context.onText?.(r.text); return r.text; };
  wrapped.respond = async (text: string, context: TaiResponderContext) => {
    const key = context.sessionId ?? '', pend = again.get(key);
    if (pend) {
      again.delete(key);
      if (pend.expiresAt > Date.now() && /^\s*(?:yes[,.]?\s*)?(?:please\s+)?add (?:it|that) again\b/i.test(text)) return say(context, await create(pend.preview, context, true, false, deps));
    }
    if (calendarModifyRequest(text) && !calendarCreateRequest(text))
      return say(context, { text: 'I can’t move, change or delete calendar events from a conversation. I can add a new event, and an event I added can be undone from its entry in TIA Activity.', reason: 'Calendar change outside what TIA may do (host rule).', made: false });
    // C5: the word rule stays until the on-device read is live (Gate L); the read and the deep brain's tool reach the same path.
    if (!calendarCreateRequest(text)) return responder.respond(text, context);
    return say(context, await addEventFromWords(text, context, deps));
  };
  return wrapped;
}
