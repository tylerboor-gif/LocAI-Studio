// ── senses/reminderCreate.ts (v6.8.8.6 session 2, Gate B3) — "remind me to …": one reminder, exactly as Ty confirmed ──────
// The calendar's path (calendarIntent.ts), for Reminders. Ty's words become an EXACT draft (title, list, due) or an honest
// question for what is missing (a title, or a time that could be AM or PM). The draft goes through the governed
// dispatcher as capability `sense.reminders.create` (effect create, asks every time): the review card (the same block the
// calendar review uses, in TIA's approvals), the launcher's per-use grant bound to exactly those fields, A5's one-claim
// launcher guard, the write, then a read back by the new reminder's id (`sense.reminders.created-status`, which reads only
// reminders LocAI Senses made). Her reply says what actually happened, never what was hoped. Nothing here completes,
// edits or deletes a reminder.
// The minutes' "Make a reminder" (TaiMinutes, B4) opens the same review through `proposeReminder`.
import type { TaiResponderContext } from '../responder';
import { dispatchCapability, registerCapabilityExecutor, type ApprovalAnswer } from '../capabilities/dispatch';
import { requestToolApproval } from '../../toolApproval';
import { actionStatesFor } from '../capabilities/actionState';
import { nativeConsentGrant, nativeInvoke } from '../nativeClient';
import { dayOf, timesOf, quotedTitle } from './calendarDraft';
import { tidy, dueWords, draftReminder } from './reminderDraft';
import { PERSONA_RECORD } from '../personaRecord';
import { sayDate } from '../dateWords';

export const REMINDER_REVIEW_TOOL = 'tai_reminder_create';
const REVIEW_MS = 5 * 60_000;
const DAY = 86400000;

/** Exactly what would be written. `listId` '' means the default Reminders list. `due` is ISO or null (no due date). */
export interface ReminderPreview { title: string; listId: string; list: string; due: string | null; allDay: boolean; summary: string; /** words that could not be made a due time (shown on the card) */ said?: string;
  /** v6.8.8.6 2B: a length of time from now and the exact time it gave ("in 20 minutes, from 3:22 PM: 3:42 PM"), on the card */ workedOut?: string }
export interface MadeReminder { created: boolean; reminderId: string; title: string; list: string; listId: string; due?: string; allDay: boolean }

export { lengthFromNow, draftReminder, type ReminderDraft } from './reminderDraft';

/** Validate and describe a reminder before anything is written. Pure. */
export function previewReminder(input: { title: string; due: Date | string | null; allDay?: boolean; listId?: string; list?: string; said?: string; workedOut?: string }): ReminderPreview {
  const title = input.title.trim();
  if (!title || title.length > 200) throw new Error('A reminder needs a title of up to 200 characters.');
  let due: string | null = null;
  if (input.due != null) { const d = new Date(input.due); if (!Number.isFinite(d.getTime())) throw new Error('The due time is not a date.'); due = d.toISOString(); }
  const allDay = due != null && input.allDay === true, list = input.list?.trim() || 'your default list';
  return { title, listId: input.listId ?? '', list, due, allDay, summary: `${title} · ${due ? `due ${dueWords(due, allDay)}` : 'no due date'} · ${list}`, ...(input.said ? { said: input.said.slice(0, 80) } : {}), ...(input.workedOut ? { workedOut: input.workedOut.slice(0, 80) } : {}) };
}

/** v6.8.8.6 B4: a minutes action item as a reminder to review. Its "when" (free words from the meeting) becomes a due time
 *  only when it names a day and/or an unambiguous time still ahead; otherwise the card shows no due date and the words
 *  as said, and Ty declines or approves it as shown. Never written by itself: the caller opens the review. Pure. */
export function reminderFromActionItem(item: { what: string; when?: string | null }, now = new Date()): { preview: ReminderPreview; unresolved: string | null } {
  const title = item.what.trim().replace(/[.\s]+$/, '').slice(0, 200);
  const when = (item.when ?? '').trim();
  if (!when) return { preview: previewReminder({ title, due: null }), unresolved: null };
  const t = tidy(when).toLowerCase(), day = dayOf(t, now), times = timesOf(t);
  const asIs = () => ({ preview: previewReminder({ title, due: null, said: when }), unresolved: when });
  if ((!day && !times) || times?.start === 'ambiguous') return asIs();
  const base = day?.day ?? new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!times) return base.getTime() + DAY <= now.getTime() ? asIs() : { preview: previewReminder({ title, due: base, allDay: true }), unresolved: null };
  const c = times.start as { h: number; m: number }, due = new Date(base.getFullYear(), base.getMonth(), base.getDate(), c.h, c.m);
  return due.getTime() < now.getTime() ? asIs() : { preview: previewReminder({ title, due, allDay: false }), unresolved: null };
}
/** The reviewed fields. `list` is the list's name, shown on the card; the grant binds title, listId, due and allDay. */
const bindOf = (p: ReminderPreview) => ({ title: p.title, listId: p.listId, list: p.list, due: p.due ?? '', allDay: p.allDay, ...(p.said ? { said: p.said } : {}), ...(p.workedOut ? { workedOut: p.workedOut } : {}) });

/* ── the capabilities' executors: the write (behind the per-use grant) and the read back by id ── */
registerCapabilityExecutor('sense.reminders.create', async (args) => {
  const bind = { title: String(args.title ?? ''), listId: String(args.listId ?? ''), due: String(args.due ?? ''), allDay: args.allDay === true };
  const grant = await nativeConsentGrant('reminders-create', { bind });
  const result = (await nativeInvoke<MadeReminder>('senses', 'reminders', 'create', bind, { consentRef: grant.consentRef, deadlineMs: 15000 })).result;
  return { value: result, evidence: { created: result.created === true, reminderId: result.reminderId ?? '', list: result.list ?? '', savedDue: result.due ?? '', savedTitle: bind.title.slice(0, 200) } };
});
registerCapabilityExecutor('sense.reminders.created-status', async (args, { signal }) => {
  const ids = (Array.isArray(args.reminderIds) ? args.reminderIds : []).map(String).filter(Boolean).slice(0, 20);
  const { result } = await nativeInvoke<{ items: Array<Partial<MadeReminder> & { reminderId: string; ours: boolean; exists?: boolean }> }>('senses', 'reminders', 'createdStatus', { reminderIds: ids }, { signal, deadlineMs: 8000 });
  const found = result.items.filter(r => r.ours && r.exists);
  return { value: result, evidence: { items: found.map(r => ({ reminderId: r.reminderId, title: r.title ?? '', due: r.due ?? '' })), count: found.length } };
});

/** The Mac's review card (exact fields, read-only). A changed card is a decline: the grant is bound to what was shown. */
export function reminderReview(preview: ReminderPreview, signal?: AbortSignal, review: typeof requestToolApproval = requestToolApproval) {
  return async (_c: unknown, args: Record<string, unknown>): Promise<ApprovalAnswer> => {
    const s = AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(REVIEW_MS)]);
    const a = await review({ name: REMINDER_REVIEW_TOOL, args, provider: 'tai-local', providerLabel: `${PERSONA_RECORD.writtenName} · make one reminder on this Mac · ${preview.summary}`, signal: s });
    if (!a.approved) return { approved: false, by: s.aborted && !signal?.aborted ? 'no answer' : 'owner (reminder review)' };
    const same = !!a.args && Object.keys(args).every(k => a.args![k] === args[k]) && Object.keys(a.args).every(k => k in args);
    return same ? { approved: true, by: 'owner (reminder review)' } : { approved: false, by: 'owner (changed the review)' };
  };
}

export type ReminderOutcome =
  | { kind: 'made'; sentence: string; checked: 'verified' | 'not-found' | 'not-yet'; reminder: MadeReminder }
  | { kind: 'not-made'; sentence: string; why: 'declined' | 'no-answer' | 'duplicate' | 'refused' | 'failed' | 'unconfirmed' };
export interface ReminderDeps { dispatch?: typeof dispatchCapability; review?: typeof requestToolApproval; verifyWaitMs?: number; lists?: () => Promise<Array<{ id: string; name: string }>>;
  /** the Activity entry's verification outcome, read once the check finished (TIA Activity's own record) */
  entry?: (activityId: string) => Promise<{ outcome?: string; outcomeReason?: string }> }

/** Review, write, read back: one reminder. The one path for a conversation and for the minutes' button. */
export async function proposeReminder(preview: ReminderPreview, ctx: { turnId?: string; sessionId?: string; signal?: AbortSignal; why?: string; actionId?: string }, deps: ReminderDeps = {}): Promise<ReminderOutcome> {
  const bind = bindOf(preview);
  const run = await (deps.dispatch ?? dispatchCapability)<MadeReminder>({ id: 'sense.reminders.create', args: bind, requestedBy: 'owner-intent', turnId: ctx.turnId, sessionId: ctx.sessionId, signal: ctx.signal,
    why: ctx.why ?? `Make the reminder ${quotedTitle(preview.title)} (your request)`, approve: reminderReview(preview, ctx.signal, deps.review), ...(ctx.actionId ? { actionId: ctx.actionId } : {}) });
  if (run.status === 'cancelled' && ctx.signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
  if (run.status === 'duplicate') return { kind: 'not-made', why: 'duplicate', sentence: `I didn’t make it again: ${quotedTitle(run.duplicate?.title ?? preview.title)} was already made${run.duplicate ? ` on ${sayDate(run.duplicate.at, { time: true })}` : ''}.` };
  if (run.status === 'declined') {
    const noAnswer = actionStatesFor(ctx.turnId ?? '').some(a => a.capabilityId === 'sense.reminders.create' && a.by === 'no answer');
    return noAnswer ? { kind: 'not-made', why: 'no-answer', sentence: `Nothing was made: no one approved ${quotedTitle(preview.title)} in time.` } : { kind: 'not-made', why: 'declined', sentence: `Okay, I didn’t make ${quotedTitle(preview.title)}. Nothing was added to Reminders.` };
  }
  if (run.status === 'refused') return { kind: 'not-made', why: 'refused', sentence: `I didn’t make ${quotedTitle(preview.title)}: ${run.reason}` };
  if (run.status !== 'ran') return { kind: 'not-made', why: 'failed', sentence: `Making ${quotedTitle(preview.title)} failed: ${run.reason} TIA Activity has the record.` };
  const made = run.result?.value;
  if (!made?.created) return { kind: 'not-made', why: 'unconfirmed', sentence: `Reminders didn’t confirm that ${quotedTitle(preview.title)} was made. I can’t say it’s there; TIA Activity has the record.` };
  // The read back by id: verified, not found (the check ran and did not find it), or not finished within the wait.
  const done = run.pendingVerification ? await Promise.race([run.pendingVerification.then(() => true, () => true), new Promise<false>(r => setTimeout(() => r(false), deps.verifyWaitMs ?? 6000))]) : false;
  const state = actionStatesFor(ctx.turnId ?? '').find(a => a.capabilityId === 'sense.reminders.create' && a.activityId === run.activityId)?.state;
  const entry = done && run.activityId ? await (deps.entry ?? (async (id: string) => (await import('../activity/client')).activityEntry(id)))(run.activityId).catch(() => null) : null;
  const checked = state === 'verified' || entry?.outcome === 'verified' ? 'verified'
    : state === 'failed' || (entry?.outcome === 'unverified' && /^Not found/.test(entry.outcomeReason ?? '')) ? 'not-found' : 'not-yet';
  const when = made.due ? `, due ${dueWords(made.due, made.allDay)}` : ', with no due date';
  const tail = checked === 'verified' ? ' I read it back: it’s in Reminders.' : checked === 'not-found' ? ' But when I read it back I couldn’t find it; please look. It’s in TIA Activity.' : ' I haven’t read it back yet; TIA Activity will show the check.';
  return { kind: 'made', checked, reminder: made, sentence: `Made ${quotedTitle(made.title || preview.title)} in ${made.list || preview.list}${when}.${tail}` };
}

/** The list Ty named, by its name in Reminders (read from LocAI Senses; names only). Null: not found. */
async function listNamed(name: string, deps: ReminderDeps): Promise<{ id: string; name: string } | null> {
  const lists = await (deps.lists ?? (async () => (await nativeInvoke<{ lists: Array<{ id: string; name: string }> }>('senses', 'reminders', 'lists', {}, { deadlineMs: 8000 })).result.lists))();
  const want = name.toLowerCase();
  return lists.find(l => l.name.toLowerCase() === want) ?? null;
}

/* v6.8.8.8 s3 (C5): adding a reminder is a command like the others: the deep brain's add_reminder tool and the command
   read's reminder kind (mac/commands.ts) draft from his words through this same path, as the word rule below does. The
   path returns LocAI's line; each caller says it its own way. */
export interface ReminderLine { text: string; reason: string; /** the reminder was made */ made: boolean }
/** C5: a reminder from his words: the exact draft or what it still needs, then the same review and write as ever. LocAI's
 *  line is returned, not said. Never writes without his review. */
export async function addReminderFromWords(text: string, context: TaiResponderContext, deps: ReminderDeps & { now?: () => Date; /** v6.8.8.9 s6 (E1) */ fields?: import('./draftFields').DraftFields } = {}): Promise<ReminderLine> {
  const d = draftReminder(text, (deps.now ?? (() => new Date()))(), deps.fields);
  if (d.kind === 'unclear' && d.repeats) return { text: d.sentence, reason: 'Reminder request: one that repeats, which LocAI cannot make; nothing was drafted.', made: false };   // v6.9 s5 (B1)
  if (d.kind === 'unclear') return { text: d.sentence, reason: `Reminder request: draft incomplete (${d.missing.length} missing).`, made: false };
  let list: { id: string; name: string } | null = null;
  if (d.listName) {
    list = await listNamed(d.listName, deps).catch(() => null);
    if (!list) return { text: `I didn’t make a reminder: I couldn’t find a Reminders list called “${d.listName}”. Say it again with another list, or leave the list out for your default one.`, reason: 'Reminder request: list not found.', made: false };
  }
  let preview: ReminderPreview;
  try { preview = previewReminder({ title: d.title, due: d.due, allDay: d.allDay, listId: list?.id ?? '', list: list?.name, ...(d.workedOut ? { workedOut: d.workedOut } : {}) }); }
  catch (e) { return { text: `I didn’t make anything: ${(e as Error).message}`, reason: 'Reminder request: draft invalid.', made: false }; }
  const out = await proposeReminder(preview, { turnId: context.currentTurnId, sessionId: context.sessionId, signal: context.signal }, deps);
  return { text: out.sentence, reason: out.kind === 'made' ? 'Reminder made through the governed dispatcher.' : `Reminder not made (${out.why}).`, made: out.kind === 'made' };
}
/* v6.8.8.8 s7B (Gate L, L1c): the word rule (`reminderCreateRequest`, `withReminderRequests`) is gone: a reminder is read on
   this Mac (router/commandRead.ts, kind reminder, live) or by the deep brain's add_reminder tool; both reach
   addReminderFromWords, the draft above. */
