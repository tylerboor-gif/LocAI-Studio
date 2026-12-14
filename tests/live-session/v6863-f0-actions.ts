// v6.8.6.3 Stage 3 F0 — action authority: the D.5 remote calendar path, origin isolation, and action truthfulness.
// Production code: calendarDraft.ts, calendarIntent.ts (the conversational host rule), the REAL governed dispatcher
// (dispatch.ts) with origin bound per turn (origin/turnOrigin.ts), actionState.ts / actionTruth.ts. The calendar WRITE
// is a recording stand-in registered as the capability's executor (no EventKit here); the launcher grant binding is
// covered by the existing calendar tests. Nothing here is evidence about the owner's Mac, iPhone or calendar.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { dispatchCapability, setDispatchInputsForTests, resetDispatcherForTests, onCapabilityPhase2, registerCapabilityExecutor, setDuplicateGuard, type Phase2Record, type ApprovalAnswer } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { loadShortcutPrefs } from '../../src/utils/tai/shortcutPrefs';
import { loadCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import '../../src/utils/tai/senses/calendar';
import { draftCalendarEvent } from '../../src/utils/tai/senses/calendarDraft';
import { withCalendarRequests, addEventFromWords, type CalendarIntentDeps } from '../../src/utils/tai/senses/calendarIntent';
import { bindTurnOrigin, closeTurnOrigin, bindSignalToTurn, resetTurnOriginsForTests, type TurnOrigin } from '../../src/utils/tai/origin/turnOrigin';
import { actionStatesFor, resetActionStatesForTests, subscribeActionStates, type TaiActionState } from '../../src/utils/tai/capabilities/actionState';
import { withActionTruth, NOTHING_DONE } from '../../src/utils/tai/capabilities/actionTruth';
import { approvalSummary } from '../../src/utils/tai/origin/approvalSummary';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
const inputs = (): ResolverInputs => ({ asOf: Date.now(), native: { apps: { senses: { state: 'ready', modules: [mod('calendar', { operations: ['upcoming', 'create', 'deleteCreated'], permission: { calendar: 'granted' } }), mod('imageSource', { operations: ['look'] })] } } } as never,
  consent: { capabilities: [{ id: 'calendar-read', kind: 'standing', armed: true }] as never[] }, shortcuts: loadShortcutPrefs(), cloud: loadCloudPrefs(), reserved: {}, navigator: true });
const writes: Array<Record<string, unknown>> = [];
const phase2: Phase2Record[] = [];
async function reset() {
  await new Promise(r => setTimeout(r, 15));   // let the previous check's phase-2 work land before clearing
  resetDispatcherForTests(); setDispatchInputsForTests(inputs); resetTurnOriginsForTests(); resetActionStatesForTests(); writes.length = 0; phase2.length = 0;
  onCapabilityPhase2(r => { phase2.push(r); });
  registerCapabilityExecutor('sense.calendar.create', async (args) => { writes.push({ ...args }); return { value: { created: true, calendar: 'Home', eventId: `ev-${writes.length}` }, evidence: { created: true } }; });
}
const NOW = new Date(2026, 10, 4, 10, 0);
// v6.8.8.8 s7B Gate L: the word rule for "add … event" is gone; the on-device read (kind calendar_event) and the deep brain's
// add_event tool both reach addEventFromWords, so `readBy` is a brain that does what they do for an add sentence, with the deps given.
const readBy = (deps: CalendarIntentDeps): TaiResponder => ({ ...brain, respond: async (text: string, ctx: TaiResponderContext) => {
  if (!/\badd\b[^.?!]*\bevent\b/i.test(text)) return `brain: ${text}`;
  const r = await addEventFromWords(text, ctx, deps); ctx.onRoute?.({ answeredBy: 'none', tier: 'rules', intent: 'calendar', reason: r.reason } as never); ctx.onText?.(r.text); return r.text;
} } as TaiResponder);
const calWith = (d: CalendarIntentDeps) => withCalendarRequests(readBy(d), d);
const brain: TaiResponder = { source: 'qwen-local', model: { requested: 'stand-in', resolved: 'stand-in' }, streaming: false, availability: async () => ({ available: true }),
  respond: async (text: string) => `brain: ${text}` } as unknown as TaiResponder;
const ctx = (turnId: string, extra: Partial<TaiResponderContext> = {}): TaiResponderContext => ({ turnIndex: 1, origin: 'typed', currentTurnId: turnId, sessionId: 's1', ...extra } as TaiResponderContext);
/** A remote origin whose phone answers with `answer` and records what it was shown. */
const phone = (answer: boolean | 'none', shown: Array<{ id: string; args: Record<string, unknown>; text: string }>): TurnOrigin => ({ kind: 'remote', deviceId: 'dev-1', deviceName: 'Ty iPhone', lookSenses: false,
  approve: async (c, args): Promise<ApprovalAnswer> => { shown.push({ id: c.id, args, text: approvalSummary(c, args).text }); return answer === 'none' ? { approved: false, by: 'no answer' } : { approved: answer }; } });
const D5 = 'Please add a five-minute test event on November 5, 2026 at 2 PM.';

await reset();

await provesAsync({ claim: 'v6863.f0_action_authority', id: 'v6863.f0.d5_phrase_becomes_an_exact_draft', evidence: ['production-behavior'], sourceRef: 'senses/calendarDraft.ts draftCalendarEvent' }, async () => {
  const d = draftCalendarEvent(D5, NOW); assert.equal(d.kind, 'draft');
  if (d.kind !== 'draft') return;
  assert.equal(d.title, 'Test event'); assert.equal(d.start.getTime(), new Date(2026, 10, 5, 14, 0).getTime()); assert.equal(d.end.getTime() - d.start.getTime(), 5 * 60000); assert.deepEqual(d.assumed, []);
  // Never guessed: AM/PM, the day, the title.
  const u = draftCalendarEvent('add an event tomorrow at 2', NOW); assert.equal(u.kind, 'unclear');
  if (u.kind === 'unclear') { assert.ok(u.missing.includes('what to call it')); assert.ok(u.missing.includes('whether the time is AM or PM')); assert.match(u.sentence, /didn’t add anything/); }
  const past = draftCalendarEvent('add Dentist on November 3, 2026 at 9 AM', NOW); assert.equal(past.kind, 'unclear');
  const len = draftCalendarEvent('Schedule a meeting with Sam tomorrow at 3pm', NOW); assert.ok(len.kind === 'draft' && len.title === 'Meeting with Sam' && len.assumed.includes('length'));
});

await provesAsync({ claim: 'v6863.f0_action_authority', id: 'v6863.f0.remote_calendar_request_reaches_the_phone_review_and_writes_once', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'calendarIntent.withCalendarRequests → dispatchCapability(sense.calendar.create) → remote approval by turn origin → executor; actionState' }, async () => {
  await reset();
  const shown: Array<{ id: string; args: Record<string, unknown>; text: string }> = [];
  const r = calWith({ now: () => NOW, verifyWaitMs: 10 });
  bindTurnOrigin('rt-1', phone(true, shown));
  const states: TaiActionState[] = []; const off = subscribeActionStates(() => { const s = actionStatesFor('rt-1')[0]?.state; if (s && states.at(-1) !== s) states.push(s); });
  const reply = await r.respond(D5, ctx('rt-1')); off(); closeTurnOrigin('rt-1');
  assert.equal(shown.length, 1, 'exactly one review, on the phone'); assert.equal(shown[0].id, 'sense.calendar.create');
  assert.equal(shown[0].args.title, 'Test event'); assert.equal(shown[0].args.start, new Date(2026, 10, 5, 14, 0).toISOString()); assert.equal(shown[0].args.end, new Date(2026, 10, 5, 14, 5).toISOString());
  assert.match(shown[0].text, /Test event/);
  assert.equal(writes.length, 1, 'written once, after approval'); assert.deepEqual(writes[0], { ...shown[0].args });
  assert.match(reply, /^Added “Test event” in Home/); assert.doesNotMatch(reply, /checked: it’s on your calendar/, 'never "verified" without verification');
  assert.deepEqual(states, ['awaiting-approval', 'authorized', 'executing', 'unknown']);
  await new Promise(res => setTimeout(res, 5));
  const rec = phase2.find(p => p.capability.id === 'sense.calendar.create')!;
  assert.equal(rec.request.origin, 'remote:Ty iPhone'); assert.equal(rec.approval?.by, 'owner on Ty iPhone'); assert.equal(rec.status, 'ran');
});

await provesAsync({ claim: 'v6863.f0_action_authority', id: 'v6863.f0.decline_no_answer_and_edited_review_write_nothing', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'calendarIntent create / macCalendarReview (sameArgs) / dispatch declined' }, async () => {
  await reset();
  const r = calWith({ now: () => NOW, verifyWaitMs: 10, review: (async (q: { args: Record<string, unknown> }) => ({ approved: true, args: { ...q.args, title: 'Edited' } })) as never });
  const shown: Array<{ id: string; args: Record<string, unknown>; text: string }> = [];
  bindTurnOrigin('rt-2', phone(false, shown)); const declined = await r.respond(D5, ctx('rt-2')); closeTurnOrigin('rt-2');
  assert.match(declined, /didn’t add “Test event”. Nothing was written/); assert.equal(actionStatesFor('rt-2')[0].state, 'refused'); assert.equal(actionStatesFor('rt-2')[0].by, 'owner');
  bindTurnOrigin('rt-3', phone('none', shown)); const silent = await r.respond(D5, ctx('rt-3')); closeTurnOrigin('rt-3');
  assert.match(silent, /no one approved/);
  // On the Mac: a review whose fields were changed is a decline (the grant is bound to what was shown).
  const mac = await r.respond(D5, ctx('typed-4'));
  assert.match(mac, /didn’t add/); assert.equal(writes.length, 0, 'nothing written by any of the three');
  await new Promise(res => setTimeout(res, 5));
  const recs = phase2.filter(p => p.capability.id === 'sense.calendar.create');
  assert.deepEqual(recs.map(p => p.status), ['declined', 'declined', 'declined']); assert.equal(recs[2].request.origin, 'local');
});

await provesAsync({ claim: 'v6863.f0_action_authority', id: 'v6863.f0.duplicate_suppression_and_add_again', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'dispatch duplicate guard (before the card and again before execution) + calendarIntent "add it again"' }, async () => {
  await reset();
  // v6.8.8.8 s10Z (F6): the guard is asked before the card and again before execution, so it answers by what was written, not by call count.
  setDuplicateGuard(() => writes.length ? { at: NOW.getTime(), title: 'Test event' } : null);
  const r = calWith({ now: () => NOW, verifyWaitMs: 10, review: (async (q: { args: Record<string, unknown> }) => ({ approved: true, args: q.args })) as never });
  await r.respond(D5, ctx('t-1')); assert.equal(writes.length, 1);
  const dup = await r.respond(D5, ctx('t-2')); assert.match(dup, /didn’t add it again/); assert.equal(writes.length, 1, 'the duplicate is stopped');
  const again = await r.respond('add it again', ctx('t-3')); assert.match(again, /^Added/); assert.equal(writes.length, 2, 'the owner asked again and approved again');
  const late = await r.respond('add it again', ctx('t-4')); assert.equal(late, 'brain: add it again', '"add it again" is single-use');
});

await provesAsync({ claim: 'v6863.f0_action_authority', id: 'v6863.f0.modify_requests_are_refused_honestly', evidence: ['production-behavior'], sourceRef: 'calendarIntent calendarModifyRequest' }, async () => {
  await reset();
  const r = calWith({ now: () => NOW });
  const out = await r.respond('Please delete my dentist appointment on Friday', ctx('m-1'));
  assert.match(out, /can’t move, change or delete/); assert.equal(writes.length, 0); assert.equal(phase2.length, 0);
});

await provesAsync({ claim: 'v6863.f0_action_authority', id: 'v6863.f0.overlapping_origins_never_share_authority', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'origin/turnOrigin.ts resolveOrigin (turnId, then signal) + dispatch.ts F0.2' }, async () => {
  await reset();
  const args = { title: 'X', start: '2026-11-05T09:00:00.000Z', end: '2026-11-05T09:30:00.000Z', notes: '' };
  // A remote turn holds its phone approval open while a Mac turn runs start to finish.
  let releasePhone!: (a: ApprovalAnswer) => void; const phoneAsked: string[] = [];
  bindTurnOrigin('remote-A', { kind: 'remote', deviceId: 'd', deviceName: 'Ty iPhone', lookSenses: false, approve: (c) => { phoneAsked.push(c.id); return new Promise(r => { releasePhone = r; }); } });
  const A = dispatchCapability({ id: 'sense.calendar.create', args, requestedBy: 'owner-intent', turnId: 'remote-A', approve: async () => { throw new Error('the Mac card must not be used for a remote turn'); } });
  await new Promise(r => setTimeout(r, 5));
  const macAsked: string[] = [];
  const B = await dispatchCapability({ id: 'sense.calendar.create', args: { ...args, title: 'Y' }, requestedBy: 'owner-intent', turnId: 'typed-B', approve: async (c) => { macAsked.push(c.id); return { approved: true }; } });
  assert.equal(B.status, 'ran'); assert.deepEqual(macAsked, ['sense.calendar.create'], 'the Mac turn is asked on the Mac'); assert.deepEqual(phoneAsked, ['sense.calendar.create'], 'only A was asked on the phone');
  // A request that names no turn while the remote turn is in flight: approval-needing → refused (cannot attribute).
  const unbound = await dispatchCapability({ id: 'sense.calendar.create', args: { ...args, title: 'Z' }, requestedBy: 'owner-intent', approve: async () => ({ approved: true }) });
  assert.equal(unbound.status, 'refused'); assert.match(unbound.reason, /couldn’t tell which conversation asked/);
  // A read with no turn still runs (local, no authority to borrow).
  registerCapabilityExecutor('sense.calendar.read', async () => ({ value: { events: [], ms: 1 } }));
  assert.equal((await dispatchCapability({ id: 'sense.calendar.read', requestedBy: 'system', args: { start: args.start, end: args.end } })).status, 'ran');
  // The turn's own abort signal carries its origin (dispatches that pass only the signal).
  const sig = new AbortController().signal; bindSignalToTurn(sig, 'remote-A');
  const look = await dispatchCapability({ id: 'sense.look', args: { source: 'screen' }, requestedBy: 'owner-intent', signal: sig, readinessCheckedByBinding: true, approve: async () => ({ approved: true }), exec: async () => ({ value: 'jpeg' }) });
  assert.equal(look.status, 'refused'); assert.match(look.reason, /off for requests from your phone/);
  releasePhone({ approved: true }); const a = await A; assert.equal(a.status, 'ran'); closeTurnOrigin('remote-A');
  await new Promise(r => setTimeout(r, 5));
  const byTitle = Object.fromEntries(phase2.filter(p => p.capability.id === 'sense.calendar.create' && p.status === 'ran').map(p => [String(p.request.args?.title), p]));
  assert.equal(byTitle.X.request.origin, 'remote:Ty iPhone'); assert.equal(byTitle.X.approval?.by, 'owner on Ty iPhone');
  assert.equal(byTitle.Y.request.origin, 'local'); assert.equal(byTitle.Y.approval?.by, 'owner');
  // After the remote turn ended, an unbound approval-needing request is an ordinary local one again.
  assert.equal((await dispatchCapability({ id: 'sense.calendar.create', args: { ...args, title: 'W' }, requestedBy: 'owner-intent', approve: async () => ({ approved: true }) })).status, 'ran');
});

await provesAsync({ claim: 'v6863.f0_action_authority', id: 'v6863.f0.trigger_origin_never_approves_or_looks_or_egresses', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'dispatch.ts trigger branch (unattended approval → declined; look/mic refused; cloud off unless allowed)' }, async () => {
  await reset();
  const filed: string[] = [];
  bindTurnOrigin('trig-run-1', { kind: 'trigger', triggerId: 'trg-1', name: 'Morning', allowCloud: false, approve: async (c) => { filed.push(c.id); return { approved: false, by: 'unattended (trigger): pending approval filed' }; } });
  const create = await dispatchCapability({ id: 'sense.calendar.create', args: { title: 'T', start: '2026-11-05T09:00:00.000Z', end: '2026-11-05T09:30:00.000Z', notes: '' }, requestedBy: 'system', turnId: 'trig-run-1', approve: async () => ({ approved: true }) });
  assert.equal(create.status, 'declined'); assert.deepEqual(filed, ['sense.calendar.create'], 'filed as pending, never approved'); assert.equal(writes.length, 0);
  // Ty's 11-22 ruling (v6.8.8 decision 6): what she shows or says reads TIA.
  assert.match(create.reason, /waiting for you in TIA Activity/);
  const look = await dispatchCapability({ id: 'sense.look', args: { source: 'camera' }, requestedBy: 'system', turnId: 'trig-run-1', readinessCheckedByBinding: true, exec: async () => ({ value: 'x' }) });
  assert.equal(look.status, 'refused'); assert.match(look.reason, /never runs unattended/);
  await new Promise(r => setTimeout(r, 5));
  assert.equal(phase2.find(p => p.capability.id === 'sense.calendar.create')?.request.origin, 'trigger:trg-1');
  closeTurnOrigin('trig-run-1');
});

await provesAsync({ claim: 'v6863.f0_action_authority', id: 'v6863.f0.reply_never_claims_an_action_that_did_not_run', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'capabilities/actionTruth.ts withActionTruth + actionState.claimsAction' }, async () => {
  await reset();
  const liar: TaiResponder = { ...brain, respond: async () => 'Done! I’ve added the five-minute test event to your calendar for November 5.' } as TaiResponder;
  let streamed = '';
  const out = await withActionTruth(liar).respond(D5, ctx('lie-1', { onText: d => { streamed += d; } }));
  assert.ok(out.endsWith(NOTHING_DONE)); assert.ok(streamed.includes(NOTHING_DONE), 'the correction is shown and spoken');
  // With a real run on the turn, no correction.
  const honest = withActionTruth(calWith({ now: () => NOW, verifyWaitMs: 10, review: (async (q: { args: Record<string, unknown> }) => ({ approved: true, args: q.args })) as never }));
  const ok = await honest.respond(D5, ctx('ok-1')); assert.ok(!ok.includes(NOTHING_DONE)); assert.match(ok, /^Added/);
  assert.equal(await withActionTruth(brain).respond('what is 2 plus 2', ctx('q-1')), 'brain: what is 2 plus 2');
});

finishEvidenceSuite('v6.8.6.3 Stage 3 F0 — remote calendar path through the existing governed approval, per-turn origin isolation and action truthfulness (Linux, stand-in calendar write; the owner\'s Mac, iPhone and calendar not claimed): all production assertions passed. $0 — no provider, no network.');
