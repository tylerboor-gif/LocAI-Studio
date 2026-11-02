// v6.8.6.2 Gate S Round 3 corrections (owner Mac results of f31b105): Notes verification matches title and body as Apple
// Notes keeps them (CORR-01); a calendar duplicate whose earlier event TAI confirmed deleted no longer blocks forever,
// while existing and unknown stay protected (CORR-02); the Round 3 ghost event — calendar off, a deleted event in an
// earlier build's verified memory — gets LocAI's own sentence, calendar turns never recall calendar-action memories, and
// earlier builds' memories of confirmed-deleted events are reconciled (CORR-03); only events overlapping the asked days,
// across DST (CORR-04). Fixture twins, real launcher routes and stores on loopback; $0.
process.env.TZ = 'America/New_York';   // the owner's zone; set before any Date is made (CORR-04 boundaries)
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { setNativeTransportForTests, nativeConsentArm, nativeConsentDisarm } from '../../src/utils/tai/nativeClient';
import { setActivityTransportForTests } from '../../src/utils/tai/activity/client';
import { setMemoryTransportForTests, memoryList, memoryPut } from '../../src/utils/tai/memory/client';
import { verifyAfterAct, notesExpectedBody } from '../../src/utils/tai/capabilities/verify';
import { declaredCapability } from '../../src/utils/tai/capabilities/declared';
import { dispatchCapability, resetDispatcherForTests, setDispatchInputsForTests, registerCapabilityExecutor, confirmCapabilityRun } from '../../src/utils/tai/capabilities/dispatch';
import { installCapabilityPhase2, calendarEventStillExists, reconcileCalendarMemories } from '../../src/utils/tai/capabilities/phase2';
import { inRange, previewEvent, createConfirmedEvent, deleteCreatedEvent, requestCalendarAccess, type CalendarEvent } from '../../src/utils/tai/senses/calendar';
import { calendarRange } from '../../src/utils/tai/senses/calendarRange';
import { recallFor, withMemory, isCalendarActionMemory } from '../../src/utils/tai/memory/withMemory';
import { createSenseContext } from '../../src/utils/tai/senses/senseContext';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import type { AppleBrain } from '../../src/utils/tai/brains/appleBrain';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnRoute } from '../../src/utils/tai/sessionProtocol';
import { setCapabilitySwitch, resetShortcutPrefsForTests } from '../../src/utils/tai/shortcutPrefs';
import { SMOKE_CHECKS, SMOKE_ROUND, ASSERTS_EVENTS } from '../../src/utils/tai/v6862Smoke';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: ['v6862.gate_s_r3'] };
const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
const fixtureInputs = () => ({ asOf: Date.now(), native: { apps: { senses: { state: 'ready', modules: [mod('calendar', { operations: ['upcoming', 'create', 'deleteCreated', 'createdStatus'], permission: { calendar: 'granted' } })] }, voice: { state: 'ready', modules: [] } } },
  consent: { capabilities: [{ id: 'calendar-read', kind: 'standing', armed: true }] }, shortcuts: { version: 1, shortcuts: [], listedAt: null, folderMissing: null }, cloud: { appleCloud: false, autoEscalate: false, macgptShare: false },
  reserved: { 'TAI Save to Notes': true, 'TAI Read Note': true, 'TAI Cloud': false, 'TAI ChatGPT': false }, navigator: true }) as never;

/* ── CORR-01: Notes verification ── */
await provesAsync({ ...C, id: 'v6862.s3.notes_title_and_body', evidence: 'production-behavior', sourceRef: 'verify.ts verifyAfterAct → expectationArgs → notesExpectedBody (title = identity via TAI Read Note, body = content)' }, async () => {
  resetDispatcherForTests(); setDispatchInputsForTests(fixtureInputs);
  const payload = 'LocAI smoke note 2026-11-01 17:20\nFixed text for the v6.8.6.2 Gate S check.';
  assert.equal(notesExpectedBody(payload), 'Fixed text for the v6.8.6.2 Gate S check.'); assert.equal('Fixed text for the v6.8.6.2 Gate S check.'.length, 41, 'Round 3’s 41-character body');
  assert.equal(notesExpectedBody('Only a title'), 'Only a title'); assert.equal(notesExpectedBody('Title\r\nLine one\r\n\r\nLine two\n'), 'Line one\n\nLine two');
  const c = { ...declaredCapability('minutes.notes-send')!, verification: { ...declaredCapability('minutes.notes-send')!.verification!, postcheck: { ...declaredCapability('minutes.notes-send')!.verification!.postcheck, retry: { afterMs: 1, times: 1 } } } } as never;
  const record = (body: string) => ({ capability: c, request: { id: 'minutes.notes-send', requestedBy: 'owner-intent', args: { body, title: body.split('\n')[0] } }, status: 'ran', reason: '', at: Date.now(), ms: 1, approval: null, activityId: 'act-r3' }) as never;
  const titlesAsked: string[] = [];
  const readBack = (text: string) => registerCapabilityExecutor('notes.read', async (a) => { titlesAsked.push(String(a.title)); return { value: text, evidence: { text, readBack: { kind: text ? 'found' : 'empty', ms: 3, outputBytes: text.length, titleChars: 10 } } }; });
  const run = async (text: string, body = payload) => (await verifyAfterAct(record(body), { sleep: async () => undefined })).outcome;
  readBack('Fixed text for the v6.8.6.2 Gate S check.');            assert.equal(await run(''), 'verified', 'Round 3: the body alone, as Apple Notes returns it');
  assert.equal(titlesAsked.at(-1), 'LocAI smoke note 2026-11-01 17:20', 'the note is identified by its title');
  readBack(payload);                                                 assert.equal(await run(''), 'verified', 'a body that repeats the title line');
  readBack('<div>Fixed text for the v6.8.6.2&nbsp;Gate S check.</div>'); assert.equal(await run(''), 'verified', 'rich text normalized');
  readBack('Something else entirely.');                              assert.equal(await run(''), 'unverified', 'wrong body');
  readBack('');                                                      assert.equal(await run(''), 'unverified', 'missing note');
  readBack('Fixed text for the');                                    assert.equal(await run(''), 'unverified', 'a partial body never verifies');
  // Duplicate title: TAI Read Note returns the NEWEST note with that title; if that one holds other text, an older note
  // with the right text cannot verify this save.
  readBack('An older save with the same title but different words.');  assert.equal(await run(''), 'unverified', 'duplicate-title ambiguity: the newest note decides');
  readBack('Only a title');                                          assert.equal(await run('', 'Only a title'), 'verified', 'a one-line note');
  setDispatchInputsForTests(null);
});

/* ── CORR-02: existence of an earlier event ── */
await provesAsync({ ...C, id: 'v6862.s3.duplicate_existence_resolution', evidence: 'production-behavior', sourceRef: 'phase2.ts calendarEventStillExists (createdStatus → Activity delete proof → null) + the duplicate guard bound' }, async () => {
  const cal = declaredCapability('sense.calendar.create') as never;
  const entry = (eventId?: string) => async () => ({ id: 'act-old', undo: eventId ? { kind: 'capability', capabilityId: 'sense.calendar.delete-created', instructions: null, args: { eventId } } : null }) as never;
  const del = (eventId: string, extra: Record<string, unknown> = { deleted: true }) => async () => [{ capabilityId: 'sense.calendar.delete-created', status: 'ran', evidence: { eventId, ...extra } }] as never;
  const status = (row: Record<string, unknown> | null) => async () => ({ events: row ? [row as never] : [] });
  assert.equal(await calendarEventStillExists(cal, 'a', { entry: entry('E1'), status: status({ eventId: 'E1', ours: true, exists: true }), list: del('E1') }), true, 'LocAI Senses says it exists: still a duplicate (even with an old delete record)');
  assert.equal(await calendarEventStillExists(cal, 'a', { entry: entry('E1'), status: status({ eventId: 'E1', ours: true, exists: false }), list: async () => [] }), false, 'LocAI Senses says TAI’s event is gone');
  assert.equal(await calendarEventStillExists(cal, 'a', { entry: entry('E1'), status: status({ eventId: 'E1', ours: false }), list: del('E1') }), false, 'Round 3: forgotten by LocAI Senses after TAI’s confirmed delete');
  assert.equal(await calendarEventStillExists(cal, 'a', { entry: entry('E1'), status: status({ eventId: 'E1', ours: false }), list: del('E1', { alreadyGone: true, deleted: false }) }), false, 'already gone when TAI tried to delete it');
  assert.equal(await calendarEventStillExists(cal, 'a', { entry: entry('E1'), status: status({ eventId: 'E1', ours: false }), list: async () => [] }), null, 'not ours and no delete record: unknown, fail closed');
  assert.equal(await calendarEventStillExists(cal, 'a', { entry: entry('E1'), status: status({ eventId: 'E1', ours: false }), list: del('E1', { deleted: false }) }), null, 'a delete that did not happen proves nothing');
  assert.equal(await calendarEventStillExists(cal, 'a', { entry: entry('E1'), status: status({ eventId: 'E1', ours: false }), list: del('E2') }), null, 'another event’s delete proves nothing');
  assert.equal(await calendarEventStillExists(cal, 'a', { entry: entry(), status: status({ eventId: 'E1', ours: true, exists: false }), list: async () => [] }), null, 'missing event id');
  assert.equal(await calendarEventStillExists(cal, 'a', { entry: entry('E1'), status: async () => { throw new Error('LocAI Senses is not running'); }, list: del('E1') }), null, 'LocAI Senses unavailable: unknown (an old delete record is not consulted without its answer)');
  assert.equal(await calendarEventStillExists(cal, 'a', { entry: async () => { throw new Error('ledger down'); }, status: status(null), list: async () => [] }), null, 'Activity Ledger unavailable');
  // Timed out: the guard's bound answers unknown and still asks (never treated as absent).
  resetDispatcherForTests(); setDispatchInputsForTests(fixtureInputs);
  const off = installCapabilityPhase2({ duplicate: async () => ({ id: 'act-old', at: Date.now() - 1000, title: 'x', outcome: 'verified' }), stillExists: () => new Promise(() => undefined), append: async () => undefined as never, event: async () => undefined as never, remember: async () => null });
  const bind = { title: 'LocAI smoke event', start: new Date(2026, 10, 3, 9).toISOString(), end: new Date(2026, 10, 3, 9, 15).toISOString(), notes: '' };
  const t0 = Date.now();
  const r = await dispatchCapability({ id: 'sense.calendar.create', args: bind, requestedBy: 'owner-intent', confirmation: confirmCapabilityRun('sense.calendar.create', bind), readinessCheckedByBinding: true, exec: async () => { throw new Error('must not write'); } });
  assert.equal(r.status, 'duplicate'); assert.equal(r.duplicate?.stillExists, null); assert.ok(Date.now() - t0 < 3500, 'bounded');
  off(); setDispatchInputsForTests(null);
});

/* ── CORR-04: only overlapping events, across DST ── */
proves({ ...C, id: 'v6862.s3.calendar_day_boundaries', evidence: 'production-behavior', sourceRef: 'senses/calendar.ts inRange (half-open, absolute ms) + calendarRange local days; TZ America/New_York' }, () => {
  const now = new Date(2026, 10, 1, 12);   // Sunday, Nov 1, 2026 (the day US DST ends)
  const tomorrow = calendarRange("What's on my calendar tomorrow?", now);
  assert.equal(tomorrow.start.getDate(), 2); assert.equal(tomorrow.end.getDate(), 3);
  const ev = (title: string, a: Date, b: Date, allDay = false): CalendarEvent => ({ title, start: a.toISOString(), end: b.toISOString(), allDay, calendar: 'US Holidays', location: '' });
  const election = ev('Election Day', new Date(2026, 10, 3), new Date(2026, 10, 4), true), monday = ev('Mix review', new Date(2026, 10, 2, 9), new Date(2026, 10, 2, 10));
  assert.deepEqual(inRange([election, monday], tomorrow.start, tomorrow.end).map(e => e.title), ['Mix review'], 'Election Day (Tuesday) is not Monday’s, even when EventKit hands it over at the boundary');
  const nov3 = calendarRange('anything on November 3?', now);
  assert.deepEqual(inRange([election, monday], nov3.start, nov3.end).map(e => e.title), ['Election Day']);
  // DST end (Nov 1 has 25 hours) and start (Mar 8, 2026 has 23 hours): local-day ranges and late events.
  const sunday = calendarRange('today', now);
  assert.equal((sunday.end.getTime() - sunday.start.getTime()) / 3600000, 25, 'the DST-end day is 25 hours long');
  assert.deepEqual(inRange([ev('Late', new Date(2026, 10, 1, 23, 30), new Date(2026, 10, 1, 23, 50)), ev('Next', new Date(2026, 10, 2, 0, 0), new Date(2026, 10, 2, 0, 30))], sunday.start, sunday.end).map(e => e.title), ['Late']);
  const spring = calendarRange('today', new Date(2026, 2, 8, 12));
  assert.equal((spring.end.getTime() - spring.start.getTime()) / 3600000, 23, 'the DST-start day is 23 hours long');
  assert.deepEqual(inRange([ev('Spring late', new Date(2026, 2, 8, 23, 0), new Date(2026, 2, 8, 23, 30)), ev('Spring next', new Date(2026, 2, 9), new Date(2026, 2, 10), true)], spring.start, spring.end).map(e => e.title), ['Spring late']);
  assert.deepEqual(inRange([ev('Starts at start, zero length', tomorrow.start, tomorrow.start), ev('Ends at start', new Date(2026, 10, 1, 23), tomorrow.start)], tomorrow.start, tomorrow.end).map(e => e.title), ['Starts at start, zero length']);
});

/* ── launcher-backed: the Round 3 ghost event, reconciliation, a recreate after a confirmed delete ── */
async function launcher() {
  const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => ({ LOCAI_TAI_NATIVE_FIXTURE: '1' } as Record<string, string>)[k], platform: 'linux' });
  const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(url, req, json, res))) json(404, {}); });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
  const port = (server.address() as { port: number }).port;
  const t = ((input: string, init?: RequestInit) => fetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch;
  setNativeTransportForTests(t); setActivityTransportForTests(t); setMemoryTransportForTests(t);
  return { tai, close: async () => { setNativeTransportForTests(null); setActivityTransportForTests(null); setMemoryTransportForTests(null); await tai.native.shutdown(); await new Promise<void>(r => server.close(() => r())); } };
}
const apple = (): AppleBrain => ({ manifest: {} as never, source: 'apple-intelligence', label: 'Apple (test)', streaming: true, model: { requested: 'a', resolved: 'a' }, lastMetrics: null, readiness: 'available',
  async prepare() {}, async prewarm() {}, async summarize() { return { summary: '', ms: 0 }; }, toolNames: () => [], offeredToolNames: () => [], async respond() { throw new Error('Apple must not answer'); } }) as never;

const L = await launcher();
try {
  await provesAsync({ ...C, id: 'v6862.s3.round3_ghost_event', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'withMemory(hybrid) → memory.recall (calendar-action memories filtered) → hybridBrain calendarBlocked → host sentence; launcher memory store with an earlier build’s verified memory' }, async () => {
    resetDispatcherForTests(); setDispatchInputsForTests(null); resetShortcutPrefsForTests();
    await requestCalendarAccess(); await nativeConsentArm('calendar-read', { minutes: 5 });
    // The memory an earlier build (8941602) wrote for Round 2's smoke event, which was later deleted, in its old wording.
    const { activityAppend } = await import('../../src/utils/tai/activity/client');
    const created = await activityAppend({ id: `act-r2-${Date.now().toString(36)}`, capabilityId: 'sense.calendar.create', title: 'Add a calendar event', method: 'native-sense', effect: 'create', status: 'ran', reason: 'ran',
      why: { turnId: null, sessionId: null, paraphrase: 'Gate S check 6', requestedBy: 'owner-intent' }, where: { app: 'senses', shortcut: null, module: 'calendar' }, approval: null, inputs: '', verification: { spec: 'sense.calendar.read · all', channel: 'independent' },
      duplicateKey: null, undo: { kind: 'capability', capabilityId: 'sense.calendar.delete-created', instructions: null, args: { eventId: 'evt-r2-ghost' } }, evidence: { eventId: 'evt-r2-ghost' }, money: null, globalLedgerRefs: [] });
    const { activityEvent } = await import('../../src/utils/tai/activity/client');
    await activityEvent(created.id, 'verification', { outcome: 'verified', reason: 'Found through sense.calendar.read.', evidenceRefs: [], attempt: 1, basis: 'deterministic' });
    const ghost = await memoryPut({ text: 'Added “LocAI smoke event” to the calendar for Nov 2, 9:00 AM (on Nov 1, 12:24 PM).', kind: 'event', source: 'tai-verified', sourceRefs: [`activity:${created.id}`, 'eventId:evt-r2-ghost'] }, { by: 'verifier' });
    assert.ok(ghost.memory, 'the earlier build’s verified memory is in the store');
    const owner = await memoryPut({ text: 'The owner likes morning meetings before 10.', kind: 'preference', source: 'owner' } as never, { by: 'owner' } as never).catch(() => null);
    // Calendar questions never recall calendar-action memories (calendar on or off); other turns still recall memory.
    assert.ok(isCalendarActionMemory(ghost.memory!));
    const calRecall = await recallFor("What's on my calendar tomorrow? LocAI smoke event");
    assert.ok(!calRecall || !calRecall.full.ids.includes(ghost.memory!.id), 'a calendar turn does not recall it');
    const other = await recallFor('Tell me what you remember about the LocAI smoke event.');
    assert.ok(other?.full.ids.includes(ghost.memory!.id), 'it stays a memory of what LocAI did, for non-calendar questions');
    // The Round 3 scenario: calendar reading switched off, the same question twice (Let TAI decide off, then the switch off).
    setCapabilitySwitch('sense.calendar.read', false);
    const seen: TaiResponderContext[] = [];
    const qwen: TaiResponder = { source: 'qwen-local', label: 'Qwen (test)', streaming: false, model: { requested: 'q', resolved: 'q' }, async respond(_t, c) { seen.push(c); const t = 'You have the LocAI smoke event tomorrow at 9:00 AM.'; c.onText?.(t); return t; } };
    const brain = withMemory(createHybridBrain({ qwen, apple: apple(), senses: createSenseContext(), route: async () => ({ decisionId: 'd', answer: 'qwen', tier: 'apple-model', reason: 't', intent: 'calendar' }) }));
    await brain.prepare!(new AbortController().signal);
    const texts: string[] = [], routes: TaiTurnRoute[] = [];
    const reply = await brain.respond("What's on my calendar tomorrow?", { turnIndex: 1, currentTurnId: 'r3-12', onText: t => texts.push(t), onRoute: r => routes.push(r) });
    assert.equal(seen.length, 0, 'no model answered, so nothing could be listed from memory or history');
    assert.match(reply, /^I can’t check your calendar right now, so I can’t tell you what’s on it\. Calendar reading is switched off in What TAI can do\.$/);
    assert.ok(!ASSERTS_EVENTS.test(reply), 'no event named'); assert.deepEqual(texts, [reply]);
    assert.equal(routes.find(r => r.tier === 'rules')?.answeredBy, 'none');
    setCapabilitySwitch('sense.calendar.read', true);
    // Consent off (macOS still allows it): LocAI's sentence says so, still no model.
    await nativeConsentDisarm('calendar-read');
    assert.match(await brain.respond('am I free tomorrow?', { turnIndex: 2 }), /^I can’t check your calendar right now[\s\S]*off in LocAI \(macOS still allows it/);
    assert.equal(seen.length, 0);
    // Earlier builds' memories: the ghost (its event was deleted by TAI, confirmed) is reconciled away; unknown and owner memories stay.
    await nativeConsentArm('calendar-read', { minutes: 5 });
    await activityAppend({ ...created, id: `act-r2-del-${Date.now().toString(36)}`, capabilityId: 'sense.calendar.delete-created', title: 'Delete an event TAI added', effect: 'delete', undo: null, evidence: { deleted: true, alreadyGone: false, eventId: 'evt-r2-ghost' } } as never);
    const unknown = await memoryPut({ text: 'Added “Something” to the calendar for Nov 9, 2026, 9:00 AM.', kind: 'event', source: 'tai-verified', sourceRefs: [`activity:${created.id}`, 'eventId:evt-unknown'] }, { by: 'verifier' });
    const r = await reconcileCalendarMemories();
    assert.deepEqual(r.removed, [ghost.memory!.id], 'only the memory of the confirmed-deleted event');
    const left = (await memoryList({ limit: 500 })).map(m => m.id);
    assert.ok(!left.includes(ghost.memory!.id)); assert.ok(left.includes(unknown.memory!.id), 'unknown kept (and never recalled on calendar turns)');
    if (owner?.memory) assert.ok(left.includes(owner.memory.id), 'owner memories untouched');
  });

  await provesAsync({ ...C, id: 'v6862.s3.recreate_after_confirmed_delete', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'createConfirmedEvent → duplicate guard → calendarEventStillExists (LocAI Senses forgot the id; the Activity Ledger holds the confirmed delete) → create' }, async () => {
    resetDispatcherForTests(); setDispatchInputsForTests(null);
    const off = installCapabilityPhase2({ sleep: async () => undefined, remember: async () => null, forgetEvent: async () => [] });
    const day = new Date(2026, 10, 3, 9);
    const p = previewEvent({ title: 'R3 smoke event', start: day, end: new Date(day.getTime() + 900000) });
    const first = await createConfirmedEvent(p); await first.pendingVerification;
    const again = await createConfirmedEvent(p);
    assert.equal(again.created, false); assert.equal(again.duplicate?.stillExists, true, 'still on the calendar: duplicate protection kept');
    const d = await deleteCreatedEvent(first.eventId!, confirmCapabilityRun('sense.calendar.delete-created', { eventId: first.eventId! }));
    assert.equal(d.deleted, true); await new Promise(r => setTimeout(r, 400));
    const third = await createConfirmedEvent(p);
    assert.equal(third.created, true, 'Round 3: a confirmed-deleted earlier event no longer blocks a new one'); assert.ok(third.eventId && third.eventId !== first.eventId);
    await third.pendingVerification;
    await deleteCreatedEvent(third.eventId!, confirmCapabilityRun('sense.calendar.delete-created', { eventId: third.eventId! }));
    off();
  });
} finally { await L.close(); }

proves({ ...C, id: 'v6862.s3.round4_scope', evidence: 'production-behavior', sourceRef: 'v6862Smoke.ts SMOKE_CHECKS / SMOKE_ROUND' }, () => {
  assert.equal(SMOKE_ROUND, 4);
  assert.deepEqual(SMOKE_CHECKS.filter(c => c.round2 === 'rerun').map(c => c.id), ['4', '5', '6', '8', '9', '12'], 'Round 4: the failed/blocked checks, plus 4 (CORR-04 changed calendar read filtering)');
});

finishEvidenceSuite('v6.8.6.2 Gate S Round 3 corrections · fixture twins, launcher routes, temp stores · $0');
