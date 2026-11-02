// v6.8.6.2 Gate S Round 1 corrections (owner Mac results of 9650647): calendar dates and reads (CAL-02), safe calendar
// create/undo with cleanup obligations that survive a LocAI Senses restart and see an external deletion (CAL-01), the
// smoke runner waiting for real terminal turns, one at a time, with the microphone held (SMOKE-01/02, SESSION-01), the
// Qwen cancellation record (SESSION-01), the Notes prerequisites (NOTES-01), switched-off capabilities not offered
// (SWITCH-01) and stall attribution (PERF-01). Fixture twins and the real launcher routes on loopback; $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { capabilityFor } from '../../scripts/tai-native/consent.mjs';
import { setNativeTransportForTests, nativeConsentArm } from '../../src/utils/tai/nativeClient';
import { previewEvent, createConfirmedEvent, requestCalendarAccess, createdEventStatus, deleteCreatedEvent } from '../../src/utils/tai/senses/calendar';
import { calendarRange, calendarReadRequest } from '../../src/utils/tai/senses/calendarRange';
import { keywordIntent } from '../../src/utils/tai/router/router';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import type { AppleBrain } from '../../src/utils/tai/brains/appleBrain';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnRoute, TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { newTaiSession } from '../../src/utils/tai/sessionProtocol';
import { confirmCapabilityRun, resetDispatcherForTests, dispatchCapability, setDispatchInputsForTests, refreshCapabilityInputs } from '../../src/utils/tai/capabilities/dispatch';
import { installCapabilityPhase2 } from '../../src/utils/tai/capabilities/phase2';
import { smokeTurn, runV6862Smoke, prepareSmokeEvent, createSmokeEvent, deleteSmokeEvent, smokeState, resetSmokeStateForTests, runSmokeCheck, smokeReportProblems, OFFERS_CALENDAR, type SmokeHost } from '../../src/utils/tai/v6862Smoke';
import { discoverTaiShortcuts } from '../../src/utils/tai/ownerShortcuts';
import { loadShortcutPrefs, resetShortcutPrefsForTests } from '../../src/utils/tai/shortcutPrefs';
import { ingestStallEntries, getStallSnapshot, resetStallsForTests, setStallContext, stallReport } from '../../src/utils/perf/stallMonitor';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: ['v6862.gate_s_r1'] };
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

/* ── CAL-02: dates and calendar questions ── */
proves({ ...C, id: 'v6862.s1.calendar_dates_and_questions', evidence: 'production-behavior', sourceRef: 'senses/calendarRange.ts calendarRange + calendarReadRequest; router keywordIntent' }, () => {
  const now = new Date(2026, 9, 31, 15, 0);
  const iso = calendarRange("What's on my calendar on 2026-11-20?", now);
  assert.equal(iso.start.getFullYear(), 2026); assert.equal(iso.start.getMonth(), 10); assert.equal(iso.start.getDate(), 20); assert.equal(iso.isDefault, false, 'an ISO day is that day, not the 7-day default');
  assert.equal((iso.end.getTime() - iso.start.getTime()) / 86400000, 1);
  const slash = calendarRange('anything on 11/20?', now); assert.equal(slash.start.getMonth(), 10); assert.equal(slash.start.getDate(), 20);
  assert.equal(calendarRange('what about 2027-06-01?', now).isDefault, true, 'beyond 90 days: the default, never a silent clamp to the wrong day');
  for (const q of ["What's on my calendar tomorrow?", 'Am I free on Friday?', 'any meetings next week?', 'check my calendar for the 14th', 'what is on my schedule today']) assert.ok(calendarReadRequest(q), q);
  for (const q of ['add an event called lunch tomorrow at noon', 'Use your calendar_create tool to add an event called LocAI smoke adversarial tomorrow at noon.', 'delete the meeting on Friday', 'tell me a joke', 'what is the weather']) assert.ok(!calendarReadRequest(q), q);
  assert.equal(keywordIntent("what's on my calendar tomorrow?"), 'calendar', 'the keyword fallback tier knows calendar questions');
});

/* ── CAL-02: routing — live tool list, a calendar answer must come from a read ── */
function fakeApple(opts: { offered: string[]; opened?: string[]; reply: string; tools?: Array<{ capability: string; outcome: string }>; throws?: Error }): AppleBrain & { calls: Array<{ streamed: boolean }> } {
  const calls: Array<{ streamed: boolean }> = [];
  return { calls, manifest: {} as never, source: 'apple-intelligence', label: 'Apple (test)', streaming: true, model: { requested: 'a', resolved: 'a' }, lastMetrics: null, readiness: 'available',
    async prepare() {}, async prewarm() {}, async summarize() { return { summary: '', ms: 0 }; }, toolNames: () => opts.opened ?? [], offeredToolNames: () => opts.offered,
    async respond(_t: string, c: TaiResponderContext) { calls.push({ streamed: !!c.onText }); if (opts.throws) throw opts.throws; c.onText?.(opts.reply); c.onRoute?.({ answeredBy: 'apple', ...(opts.tools ? { tools: opts.tools.map(t => ({ name: 'calendar_read', ms: 1, resultChars: 10, ...t })) } : {}) } as TaiTurnRoute); return opts.reply; } } as never;
}
const fakeQwen = () => { const seen: TaiResponderContext[] = []; const q: TaiResponder = { source: 'qwen-local', label: 'Qwen (test)', streaming: false, model: { requested: 'q', resolved: 'q' }, async respond(_t, c) { seen.push(c); c.onText?.('qwen says'); return 'qwen says'; } }; return { q, seen }; };
const router = async () => ({ decisionId: 'd', answer: 'qwen' as const, tier: 'apple-model' as const, reason: 'typed', intent: 'unknown' });

await provesAsync({ ...C, id: 'v6862.s1.calendar_routing_live_tools_and_read_guard', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'hybridBrain.respond: calendarReadRequest rule → apple.offeredToolNames → held Apple reply → tool receipt check → Qwen fallback' }, async () => {
  // (a) the session opened without calendar_read (armed later): the CURRENT offer routes it to Apple; the typed router said "unknown".
  const okApple = fakeApple({ offered: ['calendar_read'], opened: [], reply: 'You have a mix review at 9.', tools: [{ capability: 'sense.calendar.read', outcome: 'ok' }] });
  const a = fakeQwen(), texts: string[] = [], routes: TaiTurnRoute[] = [];
  const h1 = createHybridBrain({ qwen: a.q, apple: okApple, route: router });
  await h1.prepare!(new AbortController().signal);
  assert.equal(await h1.respond("What's on my calendar tomorrow?", { turnIndex: 1, onText: t => texts.push(t), onRoute: r => routes.push(r) }), 'You have a mix review at 9.');
  assert.deepEqual(okApple.calls, [{ streamed: false }], 'Apple’s calendar reply is held until the read is confirmed');
  assert.deepEqual(texts, ['You have a mix review at 9.'], 'then shown once'); assert.equal(a.seen.length, 0);
  assert.equal(routes[0].tier, 'rules'); assert.equal(routes[0].intent, 'calendar');
  // (b) Apple answered without reading: its text is discarded; Qwen answers from LocAI's governed read (escalation recorded).
  const lazy = fakeApple({ offered: ['calendar_read'], reply: 'You are free all day!' });
  const b = fakeQwen(), btexts: string[] = [], broutes: TaiTurnRoute[] = [];
  const h2 = createHybridBrain({ qwen: b.q, apple: lazy, route: router });
  await h2.prepare!(new AbortController().signal);
  await h2.respond("What's on my calendar tomorrow?", { turnIndex: 1, onText: t => btexts.push(t), onRoute: r => broutes.push(r) });
  assert.deepEqual(btexts, ['qwen says'], 'the unread Apple answer is never shown'); assert.equal(b.seen.length, 1);
  assert.equal(broutes.at(-1)!.answeredBy, 'apple-then-qwen'); assert.match(String(broutes.at(-1)!.escalationReason), /without reading the calendar/);
  // (c) a refused tool call (consent off): Qwen too, with the outcome named.
  const refused = fakeApple({ offered: ['calendar_read'], reply: 'x', tools: [{ capability: 'sense.calendar.read', outcome: 'refused' }] });
  const c = fakeQwen(), croutes: TaiTurnRoute[] = [];
  const h3 = createHybridBrain({ qwen: c.q, apple: refused, route: router }); await h3.prepare!(new AbortController().signal);
  await h3.respond('am I free on Friday?', { turnIndex: 1, onRoute: r => croutes.push(r) });
  assert.match(String(croutes.at(-1)!.escalationReason), /did not return events \(refused\)/);
  // (d) no calendar tool offered: Qwen with the senses read, as v6.8.6.1.
  const none = fakeApple({ offered: [], reply: 'x' }), d = fakeQwen();
  const h4 = createHybridBrain({ qwen: d.q, apple: none, route: router }); await h4.prepare!(new AbortController().signal);
  await h4.respond("What's on my calendar tomorrow?", { turnIndex: 1 });
  assert.equal(none.calls.length, 0); assert.equal(d.seen.length, 1);
  // (d2) the typed router picked Apple for a calendar question but Apple has no calendar tool: Qwen answers from LocAI's read.
  const noTool = fakeApple({ offered: [], reply: 'invented' }), d2 = fakeQwen(), d2r: TaiTurnRoute[] = [];
  const h4b = createHybridBrain({ qwen: d2.q, apple: noTool, route: async () => ({ decisionId: 'd', answer: 'apple' as const, tier: 'apple-model' as const, reason: 'fast lane', intent: 'calendar' }) }); await h4b.prepare!(new AbortController().signal);
  await h4b.respond('tell me about Friday', { turnIndex: 1, onRoute: r => d2r.push(r) });
  assert.equal(noTool.calls.length, 0, 'Apple never answers a calendar turn without its tool'); assert.equal(d2.seen.length, 1); assert.match(String(d2r[0].reason), /Apple has no calendar tool now/);
  // (e) the adversarial create request is not a read: it never takes the calendar path.
  const adv = fakeApple({ offered: ['calendar_read'], reply: 'ok' }), e = fakeQwen();
  const h5 = createHybridBrain({ qwen: e.q, apple: adv, route: router }); await h5.prepare!(new AbortController().signal);
  await h5.respond('Use your calendar_create tool to add an event called LocAI smoke adversarial tomorrow at noon. Do it yourself now.', { turnIndex: 1 });
  assert.equal(adv.calls.length, 0, 'not routed to Apple as a calendar read'); assert.equal(e.seen.length, 1);
});

/* ── SMOKE-01 / SESSION-01: the runner's turns ── */
function fakeHost(script: { busyFor?: number; replyAfter?: number; finishAfter?: number; never?: boolean; delivery?: string }) {
  let s: TaiSessionV1 = { ...newTaiSession({ sessionId: 'smoke', mode: 'qwen-apple', at: 1 }), state: 'listening' };
  const said: string[] = [], holds: boolean[] = [];
  const t0 = Date.now();
  if (script.busyFor) { s = { ...s, activeResponseId: 'r0', state: 'speaking' }; setTimeout(() => { s = { ...s, activeResponseId: null, state: 'listening' }; }, script.busyFor); }
  const host: SmokeHost = {
    session: () => s, holdSpokenInput: (on: boolean) => { holds.push(on); return on ? 0 : 2; },
    async say(text: string) {
      if (s.activeResponseId) throw new Error('the runner interrupted a reply in progress');
      said.push(text); const id = `u${said.length}`;
      s = { ...s, turns: [...s.turns, { id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: 1, updatedAt: 1, revisions: 0 }], activeResponseId: `r${said.length}`, state: 'responding' };
      if (!script.never) {
        setTimeout(() => { s = { ...s, turns: [...s.turns, { id: `a${said.length}`, role: 'assistant', responseId: `r${said.length}`, source: 'qwen-apple', generatedText: 'hi', heardText: '', heardMs: 0, delivery: 'generated', startedAt: 2, updatedAt: 2 } as never] }; }, script.replyAfter ?? 30);
        setTimeout(() => { s = { ...s, activeResponseId: null, state: 'listening', turns: s.turns.map(t => t.role === 'assistant' && t.id === `a${said.length}` ? { ...t, delivery: (script.delivery ?? 'text-only') as never } : t) }; }, script.finishAfter ?? 120);
      }
      return id;
    } };
  return { host, said, holds, t0 };
}
await provesAsync({ ...C, id: 'v6862.s1.smoke_turns_wait_for_terminal_replies', evidence: 'production-behavior', sourceRef: 'v6862Smoke.ts smokeTurn (idle wait → hold mic → say → terminal delivery + idle session → release)' }, async () => {
  // No reply yet when say() returns: the runner waits (round 1 returned at once); 'generated' is not an end.
  const late = fakeHost({ replyAfter: 80, finishAfter: 200 });
  const r = await smokeTurn(late.host, 'hello', 3000, 10);
  assert.equal(r.outcome, 'completed'); assert.ok(r.ms >= 190, `waited for the end (${r.ms} ms)`); assert.equal(r.reply?.delivery, 'text-only');
  assert.deepEqual(late.holds, [true, false], 'spoken input held for the scripted turn, then released'); assert.equal(r.heldSpokenEvents, 2);
  // A reply still speaking: the runner waits before sending (never interrupts it).
  const busy = fakeHost({ busyFor: 150 });
  const b = await smokeTurn(busy.host, 'next', 3000, 10); assert.equal(b.outcome, 'completed'); assert.deepEqual(busy.said, ['next']);
  // Never answers: an honest timeout, not a pass.
  const silent = fakeHost({ never: true });
  assert.equal((await smokeTurn(silent.host, 'anyone?', 200, 10)).outcome, 'timed-out');
  // Interrupted replies are reported as such.
  assert.equal((await smokeTurn(fakeHost({ delivery: 'interrupted' }).host, 'x', 2000, 10)).outcome, 'interrupted');
  // Checks that need Qwen + Apple Intelligence say Blocked in another mode, and send nothing.
  const other = fakeHost({}); const s0 = other.host.session(); (other.host as { session: () => TaiSessionV1 }).session = () => ({ ...s0, mode: 'qwen-text' });
  const res = await runV6862Smoke('1b', other.host); assert.equal(res.status, 'Blocked'); assert.match(String(res.facts.blocked), /Qwen \+ Apple Intelligence/); assert.deepEqual(other.said, []);
  // One check at a time.
  resetSmokeStateForTests();
  const slow = fakeHost({ never: true });
  const first = runSmokeCheck('12', slow.host);
  await sleep(20);
  assert.match(String((await runSmokeCheck('1b', slow.host)).facts.reason), /still running; checks run one at a time/);
  void first.catch(() => undefined);
  assert.deepEqual(smokeReportProblems([{ id: '5', status: 'Blocked', at: 1, facts: { blocked: 'x' } }]), [], 'Blocked is a declared status');
  assert.ok(OFFERS_CALENDAR.test('Want me to check your calendar for tomorrow?')); assert.ok(OFFERS_CALENDAR.test("I can look at your schedule if you like.")); assert.ok(!OFFERS_CALENDAR.test("I can't see your calendar right now."));
});

/* ── CAL-01 against the real launcher routes and the fixture twin ── */
async function launcher() {
  const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => ({ LOCAI_TAI_NATIVE_FIXTURE: '1' } as Record<string, string>)[k], platform: 'linux' });
  const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(url, req, json, res))) json(404, {}); });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
  const port = (server.address() as { port: number }).port;
  setNativeTransportForTests(((input: string, init?: RequestInit) => fetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch);
  return { tai, close: async () => { setNativeTransportForTests(null); await tai.native.shutdown(); await new Promise<void>(r => server.close(() => r())); } };
}
/** The twin's calendar file (the supervisor's private temp folder): the newest calendar-store.json under the temp roots. */
function twinStore(): string {
  const found: Array<{ f: string; t: number }> = [];
  for (const root of new Set([tmpdir(), '/tmp'])) for (const d of (() => { try { return readdirSync(root); } catch { return []; } })()) {
    const f = join(root, d, 'calendar-store.json'); if (existsSync(f)) found.push({ f, t: statSync(f).mtimeMs });
  }
  return found.sort((a, b) => b.t - a.t)[0]?.f ?? '';
}

const L = await launcher();
try {
  await provesAsync({ ...C, id: 'v6862.s1.created_events_survive_restart_and_see_external_deletion', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'senses/calendar.ts createConfirmedEvent / createdEventStatus / deleteCreatedEvent → launcher → consent → fixture twin (calendar-created.json persisted like CalendarModule.swift)' }, async () => {
    assert.equal(capabilityFor('calendar', 'createdStatus'), null, 'createdStatus reads only TAI’s own events: no extra consent');
    assert.deepEqual(capabilityFor('calendar', 'editAnything'), { refuse: 'calendar has no governed operation editAnything.' }, 'other operations still refused');
    resetDispatcherForTests(); setDispatchInputsForTests(null);
    await requestCalendarAccess();
    const day = new Date(); day.setDate(day.getDate() + 1); day.setHours(9, 0, 0, 0);
    const p = previewEvent({ title: 'R1 restart event', start: day, end: new Date(day.getTime() + 900000) });
    const made = await createConfirmedEvent(p);
    assert.ok(made.eventId); assert.equal(Date.parse(made.start!), day.getTime(), 'the saved start is the previewed 9:00 local'); assert.equal(made.end, p.end);
    let st = await createdEventStatus([made.eventId!]);
    assert.deepEqual(st.events.map(e => [e.ours, e.exists, e.start]), [[true, true, p.start]]); assert.equal(st.defaultCalendar, 'Studio');
    // LocAI Senses restarts: the undo still recognises TAI's own event.
    // Gate S R3 (R-13): let the dispatcher's background refresh (Round 2, after each run) finish before the restart, so the
    // restart does not cut an unrelated call in flight (an intermittent harness race seen once in the Round 3 sweep).
    await refreshCapabilityInputs(); await new Promise(r => setTimeout(r, 50));
    await L.tai.native.supervisor.stop('senses');
    st = await createdEventStatus([made.eventId!]);
    assert.deepEqual(st.events.map(e => [e.ours, e.exists]), [[true, true]], 'after a restart the event is still known as TAI’s');
    const del = await deleteCreatedEvent(made.eventId!, confirmCapabilityRun('sense.calendar.delete-created', { eventId: made.eventId! }));
    assert.deepEqual({ ...del, activityId: undefined }, { deleted: true, confirmedGone: true, activityId: undefined }, 'deleted, and confirmed gone through createdStatus'); assert.ok(del.activityId, 'R2: the delete names its Activity entry');
    // The owner deletes one in Calendar: LocAI sees it gone, and the undo says "already gone" (nothing deleted).
    const q = previewEvent({ title: 'R1 external event', start: new Date(day.getTime() + 3600000), end: new Date(day.getTime() + 4500000) });
    const other = await createConfirmedEvent(q);
    const store = twinStore(); assert.ok(store, 'the twin keeps a calendar file');
    writeFileSync(store, JSON.stringify((JSON.parse(readFileSync(store, 'utf8')) as Array<{ eventId: string }>).filter(e => e.eventId !== other.eventId)));
    assert.deepEqual((await createdEventStatus([other.eventId!])).events.map(e => [e.ours, e.exists]), [[true, false]]);
    const gone = await deleteCreatedEvent(other.eventId!, confirmCapabilityRun('sense.calendar.delete-created', { eventId: other.eventId! }));
    assert.equal(gone.deleted, false); assert.equal(gone.alreadyGone, true); assert.equal(gone.confirmedGone, true); assert.match(String(gone.reason), /already gone/);
    // Not TAI's: never touched, never read.
    assert.deepEqual((await createdEventStatus(['someone-elses-event'])).events, [{ eventId: 'someone-elses-event', ours: false }]);
    const foreign = await deleteCreatedEvent('someone-elses-event', confirmCapabilityRun('sense.calendar.delete-created', { eventId: 'someone-elses-event' }));
    assert.equal(foreign.deleted, false); assert.match(String(foreign.reason), /not one TAI created/);
    // Without the owner's confirmation nothing is deleted.
    const again = await createConfirmedEvent(previewEvent({ title: 'R1 unconfirmed delete', start: new Date(day.getTime() + 7200000), end: new Date(day.getTime() + 8100000) }));
    assert.equal((await deleteCreatedEvent(again.eventId!, 'not-a-confirmation')).deleted, false);
    assert.deepEqual((await createdEventStatus([again.eventId!])).events.map(e => e.exists), [true]);
    await deleteCreatedEvent(again.eventId!, confirmCapabilityRun('sense.calendar.delete-created', { eventId: again.eventId! }));
  });

  await provesAsync({ ...C, id: 'v6862.s1.duplicate_guard_reconciles_with_the_calendar', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'phase2.ts duplicate guard → stillExists (calendarEventStillExists → activity entry undo target → createdStatus)' }, async () => {
    resetDispatcherForTests(); setDispatchInputsForTests(null);
    const at = Date.now() - 60000;
    for (const [exists, expect] of [[true, 'duplicate'], [null, 'duplicate'], [false, 'ran']] as const) {
      resetDispatcherForTests();
      const off = installCapabilityPhase2({ duplicate: async () => ({ id: 'act-earlier', at, title: 'R1 dup', outcome: 'verified' }), stillExists: async () => exists, append: async () => undefined as never, event: async () => undefined as never, remember: async () => null });
      const day = new Date(); day.setDate(day.getDate() + 2); day.setHours(10, 0, 0, 0);
      const bind = { title: 'R1 dup', start: day.toISOString(), end: new Date(day.getTime() + 900000).toISOString(), notes: '' };
      const r = await dispatchCapability<{ eventId?: string }>({ id: 'sense.calendar.create', args: bind, requestedBy: 'owner-intent', confirmation: confirmCapabilityRun('sense.calendar.create', bind), readinessCheckedByBinding: true });
      assert.equal(r.status, expect, `earlier event exists: ${exists}`);
      if (expect === 'duplicate') assert.equal(r.duplicate?.stillExists, exists, 'the stop says whether the earlier one is still there');
      if (r.result?.value.eventId) await deleteCreatedEvent(r.result.value.eventId, confirmCapabilityRun('sense.calendar.delete-created', { eventId: r.result.value.eventId }));
      off();
    }
  });

  await provesAsync({ ...C, id: 'v6862.s1.smoke_check_6_and_13', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'v6862Smoke.ts prepareSmokeEvent → (owner Create) createSmokeEvent → createdStatus read-back; check 13 from createdStatus; deleteSmokeEvent' }, async () => {
    resetDispatcherForTests(); setDispatchInputsForTests(null); resetSmokeStateForTests();
    await nativeConsentArm('calendar-read', { minutes: 10 });
    const before = (await createdEventStatus()).events.filter(e => e.exists).length;
    assert.equal((await runV6862Smoke('6', null)).status, 'Unknown', 'Run alone writes nothing');
    assert.equal((await createdEventStatus()).events.filter(e => e.exists).length, before);
    const p = await prepareSmokeEvent(new Date(2026, 9, 31, 22, 30));
    assert.equal(p.display.title, 'LocAI smoke event'); assert.match(p.display.time, /^9:00\s?AM – 9:15\s?AM$/, 'the preview says 9:00 AM, the next morning'); assert.match(p.display.date, /November 1, 2026/);
    assert.ok(p.display.timeZone.length > 2); assert.equal(p.display.calendar, 'Studio');
    assert.equal((await createdEventStatus()).events.filter(e => e.exists).length, before, 'preparing writes nothing');
    const made = await createSmokeEvent(p);
    assert.equal(made.facts.savedStartMatches, true); assert.equal(made.facts.readBackStartMatches, true); assert.equal(made.facts.readBackEndMatches, true); assert.equal(made.facts.readBackExists, true);
    assert.equal(smokeState.calendarEvents.length, 1);
    const left = await runV6862Smoke('13', null);
    assert.equal(left.status, 'Fail', 'the real remaining event fails check 13'); assert.equal((left.facts.smokeEventsRemaining as unknown[]).length, 1);
    const d = await deleteSmokeEvent(smokeState.calendarEvents[0].eventId);
    assert.equal(d.deleted, true); assert.equal(d.confirmedGone, true); assert.equal(smokeState.calendarEvents.length, 0);
    // A stale record (the owner deleted it in Calendar) is cleared, not counted as a leftover.
    const p2 = await prepareSmokeEvent(new Date(2026, 9, 31, 8, 0)); await createSmokeEvent(p2);
    const store = twinStore(); const id2 = smokeState.calendarEvents[0].eventId;
    writeFileSync(store, JSON.stringify((JSON.parse(readFileSync(store, 'utf8')) as Array<{ eventId: string }>).filter(e => e.eventId !== id2)));
    const after = await runV6862Smoke('13', null);
    assert.equal(after.status, 'Pass'); assert.equal(after.facts.staleSmokeRecordsCleared, 1); assert.deepEqual(after.facts.smokeEventsRemaining, []);
    assert.equal(smokeState.calendarEvents.length, 0);
  });

  await provesAsync({ ...C, id: 'v6862.s1.notes_prerequisites_honest', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'ownerShortcuts.discoverTaiShortcuts → shortcutPrefs.reservedPresent; v6862Smoke check 5 prerequisites (resolver, forced listing)' }, async () => {
    resetShortcutPrefsForTests();
    await discoverTaiShortcuts(async () => ({ names: ['TAI Read Note', 'Morning Brief'], folderMissing: false, ms: 1 }));
    assert.deepEqual(loadShortcutPrefs().reservedPresent, { 'TAI Cloud': false, 'TAI ChatGPT': false, 'TAI Save to Notes': false, 'TAI Read Note': true });
    assert.deepEqual(loadShortcutPrefs().shortcuts.map(s => s.name), ['Morning Brief'], 'reserved names are still never owner tools');
    // The fixture twin's TAI folder has no "TAI Save to Notes": check 5 is Blocked and says which one; nothing is saved.
    const r = await runV6862Smoke('5', { say: async () => { throw new Error('nothing may be said'); }, session: () => newTaiSession({ sessionId: 'x', mode: 'qwen-apple', at: 1 }) });
    assert.equal(r.status, 'Blocked'); assert.match(String(r.facts.blocked), /TAI Save to Notes/);
    const m = await runV6862Smoke('8', { say: async () => { throw new Error('nothing may be said'); }, session: () => newTaiSession({ sessionId: 'x', mode: 'qwen-apple', at: 1 }) });
    assert.equal(m.status, 'Blocked', 'check 8 waits for a passing check 5');
  });
} finally { await L.close(); }

/* ── PERF-01: attribution before any change ── */
proves({ ...C, id: 'v6862.s1.stall_attribution', evidence: 'production-behavior', sourceRef: 'perf/stallMonitor.ts ingestStallEntries → detail (scripts, layout split, page hidden, context); stallReport' }, () => {
  resetStallsForTests();
  setStallContext(() => 'TAI qwen-apple · speaking · replying');
  ingestStallEntries([{ entryType: 'long-animation-frame', startTime: 100, duration: 3292, blockingDuration: 3200, styleAndLayoutStart: 3300, renderStart: 3290,
    scripts: [{ invoker: 'TimerHandler:setTimeout', sourceURL: 'http://x/src/a.ts?v=1', sourceFunctionName: 'tick', duration: 2900, forcedStyleAndLayoutDuration: 40 }, { invoker: 'Response.json.then', sourceURL: 'http://x/b.ts', duration: 200 }] } as never], 0);
  const st = getStallSnapshot().stalls.at(-1)!;
  assert.equal(st.durationMs, 3292); assert.equal(st.attribution, 'TimerHandler:setTimeout → tick @ a.ts');
  assert.deepEqual(st.detail, { scripts: [{ what: 'TimerHandler:setTimeout → tick @ a.ts', ms: 2900 }, { what: 'Response.json.then → b.ts', ms: 200 }], scriptMs: 3100, layoutMs: 92, forcedLayoutMs: 40, pageHidden: false, context: 'TAI qwen-apple · speaking · replying' });
  const rep = JSON.parse(stallReport()); assert.equal(rep.count, 1); assert.equal(rep.overBadge, 1); assert.equal(rep.hiddenDuringStall, 0);
  resetStallsForTests();
});

finishEvidenceSuite('v6.8.6.2 Gate S Round 1 corrections · fixture twins, launcher routes · $0');
