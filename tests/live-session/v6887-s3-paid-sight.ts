// v6.8.8.7 session 3, Gate L2: what the paid deep brain may see. Real paidSight.ts, real sourcePolicy.ts, the real reducer and
// transcript projection, the real read paths that mark a turn (the calendar host read, the Shelf reader, the Hands task
// context, the Spotlight search of the conductor), the real paid transport of the responder and the real deep seat, with
// stand-in engines: the paid transport's `generate` is a recorder (no provider is called), the seat's other brains are
// scripted, and the Spotlight search runs against the loopback launcher's fixture. Made-up questions and notes, no clock
// reads of today's date, no network. $0.
// Proves: every toggle is off until Ty turns it on (and unreadable storage reads all off); a route marks a turn with the
// sources it carried and the reducer and the transcript keep them; the paid lane's history leaves out marked turns and the
// turns that came after them locally, and keeps what he permitted; the old callers (no `paid`) see no difference at all;
// the host sets `readFrom` for a calendar read, a Shelf answer, a Hands task and a Spotlight search; the paid transport
// refuses before sending, packs the history without the withheld turns, leaves memory out until memory is on, and records
// what it sent and withheld; the deep seat says what it may not see once, lets the next brain answer, offers no pill for
// the paid brain, and does not ask it to write the search while the last turns carry something withheld.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { setNativeTransportForTests, nativeConsentArm, nativeConsentDisarm, nativeReceipts } from '../../src/utils/tai/nativeClient';
import { getPendingApprovals, settleApproval, subscribeApprovals } from '../../src/utils/toolApproval';
import { PAID_SIGHT_KEY, PAID_SIGHT_OF_CAPABILITY, loadPaidSight, setPaidMaySee, paidLaneRow, paidMaySee, withheldOf, paidSightRevision, subscribePaidSight } from '../../src/utils/tai/brains/paidSight';
import { PAID_SEEABLE, paidSourceLabel, ownRestrictions, effectiveRestrictions, cloudSafeHistory, sourceLocalNotice, type PaidSeeable } from '../../src/utils/tai/sourcePolicy';
import { newTaiSession, reduceTaiSession, paidSourcesOfRoute, type TaiSessionEvent, type TaiTurnRoute, type TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { taiTranscriptRecord } from '../../src/utils/tai/transcriptStore';
import { taiPrefGet, taiPrefSet } from '../../src/utils/tai/prefsStore';
import { answerFromHostRead, type HostCalendarRead } from '../../src/utils/tai/senses/hostFirst';
import { withShelf } from '../../src/utils/tai/senses/shelfReader';
import { setShelfTransportForTests, resetShelfForTests, previewShelfFolder, addShelfFolder, indexShelfFolder } from '../../src/utils/knowing/shelf';
import { createShelf } from '../../scripts/tai-store/shelf.mjs';
import { withHandsTaskContext } from '../../src/utils/tai/hands/taskContext';
import { HandsPilot } from '../../src/utils/tai/hands/pilot';
import { createQwenConductor } from '../../src/utils/tai/qwenConductor';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { createDeepSeat, paidCannotLine } from '../../src/utils/tai/brains/deepSeat';
import { paidModelOf, setPaidChoice as choosePaidModel, setPaidKeysForTests, resetPaidBrainForTests, paidIdentity, PAID_DEFAULT_MODEL } from '../../src/utils/tai/brains/paidBrain';
import { writeQuery, setQueryWriterChain, type QueryWriterId, type QueryAsk } from '../../src/utils/tai/browser/queryWriter';
import { governorContext } from '../support/governorFixtures';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
// v6.8.8.10 s5 (Z0.2, rule 19): the paid brain answers only while his Paid brain permission is on, so every choice here is made with it on.
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
const setPaidChoice: typeof choosePaidModel = c => { setPaidBrainAllowed(true); choosePaidModel(c); };

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const clearSight = () => taiPrefSet(PAID_SIGHT_KEY, null);
const NAME = 'Gemini 4 Hydrogen';

/* ── turns ── */
const user = (id: string, text: string, extra: Record<string, unknown> = {}) => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: 1, updatedAt: 1, revisions: 0, ...extra }) as TaiTurnV1;
const reply = (id: string, text: string, extra: Record<string, unknown> = {}) => ({ id, role: 'assistant', responseId: `r-${id}`, source: 'qwen-local', generatedText: text, status: 'final', route: { answeredBy: 'qwen' }, startedAt: 1, updatedAt: 1, ...extra }) as unknown as TaiTurnV1;

/* ── the toggles ── */
proves({ ...C, id: 'v6887.s3.l2.every_toggle_is_off_by_default_and_unreadable_storage_reads_all_off', sourceRef: 'brains/paidSight.ts loadPaidSight, paidMaySee' }, () => {
  clearSight();
  assert.deepEqual(loadPaidSight(), {}, 'nothing is on until he turns it on'); assert.deepEqual(paidLaneRow(), {});
  for (const s of PAID_SEEABLE) assert.equal(paidMaySee(s.source), false, `${s.source} is off`);
  assert.ok(PAID_SEEABLE.length >= 12, 'at least the twelve sources of v6.8.8.7, each with words for him'); assert.equal(new Set(PAID_SEEABLE.map(s => s.source)).size, PAID_SEEABLE.length, 'each source once');
  assert.deepEqual(PAID_SEEABLE.map(s => s.source).slice(0, 12), ['calendar', 'mail', 'reminders', 'contacts', 'notes', 'spotlight', 'shelf', 'hands', 'desk', 'look', 'errand', 'memory'], 'the first twelve are in their order'); assert.deepEqual(PAID_SEEABLE.slice(12).map(s => s.source), ['documents', 'desktop', 'locaiCode'], 'and v6.8.8.9 s3 D3 adds "your documents" after them, v6.8.8.10 s2 (Gate A, rule 19) "what you have open", v6.8.8.13 s5 (Gate A, rule 19) "LocAI\'s own source code"');
  assert.ok(PAID_SEEABLE.every(s => s.label.length > 3 && paidSourceLabel(s.source) === s.label));
  for (const bad of ['not json', '[1,2]', 'null', '{"calendar":"yes","mail":1,"nonsense":true}', '{"calendar":false}']) { taiPrefSet(PAID_SIGHT_KEY, bad); assert.deepEqual(loadPaidSight(), {}, `${bad}: reads all off`); }
  taiPrefSet(PAID_SIGHT_KEY, '{"calendar":true,"mail":"true","nonsense":true}'); assert.deepEqual(loadPaidSight(), { calendar: true }, 'only a true value of a known source counts');
  assert.deepEqual(PAID_SIGHT_OF_CAPABILITY, { 'sense.calendar.read': 'calendar', 'sense.mail.read': 'mail', 'sense.reminders.read': 'reminders', 'sense.contacts.read': 'contacts', 'notes.read': 'notes', 'sense.spotlight.search': 'spotlight', 'sense.desk.look': 'desk', 'sense.look': 'look', 'memory.recall': 'memory', /* v6.8.8.10 s2 (Gate A, rule 19) */ 'sense.desktop.finder': 'desktop', 'sense.desktop.browser': 'desktop', 'sense.desktop.clipboard': 'desktop', /* v6.8.8.13 s5 (Gate A, rule 19) */ 'locai.code.read': 'locaiCode' }, 'which ability card carries which toggle');
  assert.ok(Object.isFrozen(PAID_SIGHT_OF_CAPABILITY));
  clearSight();
});

proves({ ...C, id: 'v6887.s3.l2.a_toggle_persists_on_this_mac_notifies_and_off_removes_it', sourceRef: 'brains/paidSight.ts setPaidMaySee' }, () => {
  clearSight(); const heard: number[] = [], off = subscribePaidSight(() => heard.push(paidSightRevision()));
  const r0 = paidSightRevision();
  setPaidMaySee('calendar', true); setPaidMaySee('memory', true);
  assert.deepEqual(loadPaidSight(), { calendar: true, memory: true }); assert.equal(paidMaySee('calendar'), true); assert.equal(paidMaySee('mail'), false);
  assert.deepEqual(JSON.parse(taiPrefGet(PAID_SIGHT_KEY)!), { calendar: true, memory: true }, 'kept in the one preference key');
  assert.equal(heard.length, 2, 'a reader is told on every change'); assert.ok(paidSightRevision() > r0);
  setPaidMaySee('calendar', false); assert.deepEqual(JSON.parse(taiPrefGet(PAID_SIGHT_KEY)!), { memory: true }, 'off is not stored as false: it is gone');
  setPaidMaySee('nonsense' as PaidSeeable, true); assert.deepEqual(loadPaidSight(), { memory: true }, 'a source that is not one is ignored'); assert.equal(heard.length, 3, 'and tells no one');
  off(); setPaidMaySee('memory', false); assert.equal(heard.length, 3, 'unsubscribed');
  assert.deepEqual(loadPaidSight(), {}); clearSight();
});

proves({ ...C, id: 'v6887.s3.l2.withheld_of_names_the_sources_he_left_off_in_words', sourceRef: 'brains/paidSight.ts withheldOf' }, () => {
  assert.equal(withheldOf(undefined, {}), null); assert.equal(withheldOf([], {}), null);
  assert.deepEqual(withheldOf(['calendar'], {}), { sources: ['calendar'], words: 'your calendar' });
  assert.deepEqual(withheldOf(['calendar', 'mail'], {}), { sources: ['calendar', 'mail'], words: 'your calendar and your Mail' });
  assert.deepEqual(withheldOf(['calendar', 'mail', 'shelf'], {})!.words, 'your calendar, your Mail and your Shelf documents');
  assert.deepEqual(withheldOf(['calendar', 'calendar'], {}), { sources: ['calendar'], words: 'your calendar' }, 'a source named twice is one');
  assert.deepEqual(withheldOf(['calendar', 'mail'], { calendar: true }), { sources: ['mail'], words: 'your Mail' }, 'what he allowed is not withheld');
  assert.equal(withheldOf(['calendar', 'mail'], { calendar: true, mail: true }), null);
  clearSight(); assert.deepEqual(withheldOf(['spotlight'])!.sources, ['spotlight'], 'with no row given, the stored toggles decide');
  setPaidMaySee('spotlight', true); assert.equal(withheldOf(['spotlight']), null); clearSight();
});

/* ── marks from routes ── */
proves({ ...C, id: 'v6887.s3.l2.a_route_marks_the_turn_with_the_sources_it_carried', sourceRef: 'sessionProtocol.ts paidSourcesOfRoute' }, () => {
  const R = (r: Partial<TaiTurnRoute>) => paidSourcesOfRoute(r).sort();
  assert.deepEqual(paidSourcesOfRoute(undefined), []); assert.deepEqual(R({ answeredBy: 'qwen' }), []);
  assert.deepEqual(R({ senses: [{ kind: 'calendar', count: 2, ms: 3 }] }), ['calendar'], 'the calendar sense');
  assert.deepEqual(R({ intent: 'calendar', read: 'host-first' }), ['calendar'], 'a calendar intent LocAI read first');
  assert.deepEqual(R({ intent: 'calendar' }), [], 'a calendar intent it did not read is not a calendar turn');
  assert.deepEqual(R({ deepTool: { called: ['read_calendar'], ran: 'read_calendar' } }), ['calendar'], 'the deep brain asked and LocAI ran the calendar tool');
  assert.deepEqual(R({ deepTool: { called: ['read_calendar'], ran: null } }), [], 'asked but never run: nothing carried');
  assert.deepEqual(R({ pictureBy: 'qwen' }), ['look']); assert.deepEqual(R({ intent: 'look' }), ['look']);
  assert.deepEqual(R({ intent: 'desk-look' }), ['desk']); assert.deepEqual(R({ intent: 'desk' }), ['desk']);
  assert.deepEqual(R({ errand: { id: 'e1', state: 'asking' } }), ['errand']);
  assert.deepEqual(R({ memory: { recalled: 2, basis: 'embedding', ms: 1 } }), ['memory'], 'something recalled');
  assert.deepEqual(R({ memory: { recalled: 0, basis: 'none', ms: 1 } }), [], 'nothing recalled');
  for (const outcome of ['kept', 'already', 'corrected', 'removed'] as const) assert.deepEqual(R({ kept: { outcome } }), ['memory'], `${outcome}: she kept or changed a memory`);
  for (const outcome of ['not-kept', 'failed', 'late'] as const) assert.deepEqual(R({ kept: { outcome } }), [], `${outcome}: no memory was touched`);
  assert.deepEqual(R({ paidSources: ['spotlight'], pictureBy: 'pcc' } as Partial<TaiTurnRoute>), ['look', 'spotlight'], 'explicit marks and derived ones together');
});

proves({ ...C, id: 'v6887.s3.l2.the_reducer_puts_paid_sources_on_the_reply_and_the_transcript_keeps_them', sourceRef: 'sessionProtocol.ts reduceTaiSession response.route; transcriptStore.ts taiTranscriptRecord' }, () => {
  let s = newTaiSession({ sessionId: 's-l2', mode: 'qwen-local', at: 1 });
  const step = (e: Record<string, unknown>) => { s = reduceTaiSession(s, { epoch: s.epoch, at: 2, ...e } as TaiSessionEvent); };
  step({ type: 'user.typed', turnId: 'u1', text: 'What is on my calendar tomorrow?' });
  step({ type: 'response.started', responseId: 'r1', source: 'qwen-local' }); step({ type: 'response.generated', responseId: 'r1', text: 'A dentist visit.', cumulative: true });
  step({ type: 'response.route', responseId: 'r1', route: { answeredBy: 'qwen', intent: 'calendar', read: 'host-first' } });
  step({ type: 'response.route', responseId: 'r1', route: { answeredBy: 'qwen', paidSources: ['spotlight'] } });
  step({ type: 'user.typed', turnId: 'u2', text: 'And what is the capital of Peru?' });
  step({ type: 'response.started', responseId: 'r2', source: 'qwen-local' }); step({ type: 'response.generated', responseId: 'r2', text: 'Lima.', cumulative: true });
  step({ type: 'response.route', responseId: 'r2', route: { answeredBy: 'qwen' } });
  const a1 = s.turns.find(t => t.role === 'assistant' && t.responseId === 'r1')!, a2 = s.turns.find(t => t.role === 'assistant' && t.responseId === 'r2')!;
  assert.deepEqual([...(a1.paidSources ?? [])].sort(), ['calendar', 'spotlight'], 'a later route adds to the marks, never drops one');
  assert.equal(a2.paidSources, undefined, 'a turn that read nothing carries no mark'); assert.equal(a2.restrictedSources, undefined, 'and the private-source policy is not touched');
  const saved = taiTranscriptRecord(s).session.turns, back = saved.find(t => t.role === 'assistant' && t.responseId === 'r1')!;
  assert.deepEqual([...(back.paidSources ?? [])].sort(), ['calendar', 'spotlight'], 'the saved transcript keeps them');
  assert.equal(saved.find(t => t.role === 'assistant' && t.responseId === 'r2')!.paidSources, undefined);
});

/* ── the paid lane's history ── */
const lineage: TaiTurnV1[] = [
  user('u1', 'What is in my notes about the demo?'), reply('a1', 'NOTES-ANSWER the demo is on Friday.', { paidSources: ['notes'] }),
  user('u2', 'Thanks, now something general'), reply('a2', 'LOCAL-FOLLOW-UP you are welcome.'),
  user('u3', 'What is the capital of Peru?'), reply('a3', 'CLOUD-ANSWER Lima.', { route: { answeredBy: 'cloud' } }),
];
proves({ ...C, id: 'v6887.s3.l2.the_paid_lane_leaves_out_marked_turns_and_the_local_answers_after_them_and_keeps_what_he_permitted', sourceRef: 'sourcePolicy.ts ownRestrictions, effectiveRestrictions, cloudSafeHistory ({ paid: true })' }, () => {
  const off = cloudSafeHistory(lineage, {}, { paid: true });
  assert.deepEqual(off.history.map(t => t.id), ['u1', 'u2', 'u3', 'a3'], 'the marked reply and the local reply after it are left out; a cloud answer does not inherit');
  assert.deepEqual(off.withheld, [{ id: 'a1', sources: ['notes'] }, { id: 'a2', sources: ['notes'] }]);
  assert.equal(off.notice, 'your notes stays on this Mac, so the cloud answer did not see it.', 'said in his words');
  const on = cloudSafeHistory(lineage, { notes: true }, { paid: true });
  assert.deepEqual(on.history.map(t => t.id), lineage.map(t => t.id), 'with notes allowed, everything is kept'); assert.deepEqual(on.withheld, []); assert.equal(on.notice, '');
  const other = cloudSafeHistory(lineage, { calendar: true, memory: true }, { paid: true });
  assert.deepEqual(other.withheld.map(w => w.id), ['a1', 'a2'], 'another source allowed does not open this one');
  const two = cloudSafeHistory([user('u1', 'q'), reply('a1', 'x', { paidSources: ['calendar'], restrictedSources: ['mail'] })], { calendar: true }, { paid: true });
  assert.deepEqual(two.withheld, [{ id: 'a1', sources: ['mail'] }], 'a private source and a paid one on one turn: the one not allowed');
  // lineage and carried turns
  const carried = [reply('carried-1', 'From an earlier talk: I like jazz.'), user('u9', 'ok')];
  assert.deepEqual(effectiveRestrictions(carried, { paid: true }).get('carried-1'), ['memory'], 'a carried turn is her memory of him');
  assert.deepEqual(cloudSafeHistory(carried, {}, { paid: true }).withheld.map(w => w.id), ['carried-1']);
  assert.deepEqual(cloudSafeHistory(carried, { memory: true }, { paid: true }).withheld, [], 'kept once memory is on');
  assert.deepEqual(effectiveRestrictions([reply('assist-summary', 'Summary.')], { paid: true }).get('assist-summary'), ['memory'], 'so is Apple\'s summary of earlier turns');
  assert.deepEqual(ownRestrictions(reply('a1', 'x', { paidSources: ['desk', 'look'] }), { paid: true }).sort(), ['desk', 'look']);
});

proves({ ...C, id: 'v6887.s3.l2.old_callers_are_unchanged_a_paid_source_alone_restricts_nothing_for_them', sourceRef: 'sourcePolicy.ts ownRestrictions, effectiveRestrictions, cloudSafeHistory without { paid }' }, () => {
  const marked = [user('u1', 'q'), reply('a1', 'x', { paidSources: ['calendar', 'notes', 'memory', 'look'] }), reply('carried-1', 'earlier talk'), reply('assist-summary', 'summary'), reply('a2', 'y')];
  assert.deepEqual(ownRestrictions(marked[1]!), [], 'no paid source counts without { paid }'); assert.deepEqual(ownRestrictions(marked[2]!), [], 'nor a carried id'); assert.deepEqual(ownRestrictions(marked[3]!), []);
  assert.ok([...effectiveRestrictions(marked).values()].every(v => v.length === 0), 'no turn is restricted for the private cloud, Cloud Pro, MacGPT, memory noticing or the web');
  const safe = cloudSafeHistory(marked, {});
  assert.equal(safe.history.length, marked.length); assert.deepEqual(safe.withheld, []); assert.equal(safe.notice, '');
  const mail = [user('u1', 'q'), reply('a1', 'x', { restrictedSources: ['mail'], paidSources: ['calendar'] }), reply('a2', 'y')];
  assert.deepEqual(cloudSafeHistory(mail, {}).withheld, [{ id: 'a1', sources: ['mail'] }, { id: 'a2', sources: ['mail'] }], 'a private source behaves as before, and only as itself');
  assert.deepEqual(cloudSafeHistory(mail, { mail: true }).withheld, [], 'its own permission still opens it');
  assert.deepEqual(effectiveRestrictions([reply('a1', 'x', { mailDerived: true })]).get('a1'), ['mail']);
  assert.equal(sourceLocalNotice(['mail']), 'Mail stays on this Mac, so the cloud answer did not see it.');
  assert.equal(sourceLocalNotice(['mail', 'shelf']), 'Mail and Shelf documents stays on this Mac, so the cloud answer did not see it.', 'the five words are the ones they were');
  assert.equal(sourceLocalNotice(['reminders', 'calendar', 'memory']), 'Reminders, your calendar and her memory of you stays on this Mac, so the cloud answer did not see it.');
});

/* ── readFrom is set where the host reads ── */
await provesAsync({ ...C, id: 'v6887.s3.l2.a_calendar_host_read_sets_read_from_calendar', sourceRef: 'senses/hostFirst.ts answerFromHostRead' }, async () => {
  const seen: TaiResponderContext[] = [];
  const brain = { source: 'qwen-local', label: 'b', streaming: true, async respond(_t: string, c: TaiResponderContext) { seen.push(c); return ''; } } as unknown as TaiResponder;
  const read = { range: { start: new Date('2027-03-02T00:00:00Z'), end: new Date('2027-03-03T00:00:00Z'), label: 'a made-up day', isDefault: false }, events: [], ms: 1, text: 'No events.' } as unknown as HostCalendarRead;
  await answerFromHostRead(brain, 'what is on my calendar', { turnIndex: 1 }, read);
  assert.deepEqual(seen[0]!.readFrom, ['calendar'], 'the brain is told this turn carries the calendar');
  await answerFromHostRead(brain, 'and again', { turnIndex: 2, readFrom: ['look', 'calendar'] }, read);
  assert.deepEqual([...seen[1]!.readFrom!].sort(), ['calendar', 'look'], 'added to what was already read, once');
});

await provesAsync({ ...C, id: 'v6887.s3.l2.a_shelf_answer_sets_read_from_shelf', sourceRef: 'senses/shelfReader.ts withShelf' }, async () => {
  // A real Shelf in a temporary folder of made-up documents, driven in process as v6865-shelf.ts does.
  const base = mkdtempSync(join(tmpdir(), 'locai-l2-shelf-')), root = join(base, 'Shelf'), stateDir = join(base, 'state');
  mkdirSync(root, { recursive: true });
  writeFileSync(join(root, 'warranty.md'), ['# Dishwasher', '', 'Bought in March 2026.', 'The warranty covers parts and labour for two years.', 'Register online within 30 days.'].join('\n'));
  const launcher = createShelf({ dir: stateDir, locationPolicy: () => null, volumeCheck: async () => ({ verdict: 'local', detail: 'An internal drive.' }) } as never) as unknown as { handleLocal: (...a: unknown[]) => Promise<unknown> };
  setShelfTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
    const u = new URL(String(input).replace('/launcher', 'http://launcher.invalid')); let code = 0, body: unknown = null;
    await launcher.handleLocal(u, { method: init?.method ?? 'GET' }, (c: number, b: unknown) => { code = c; body = b; }, async () => ({ body: init?.body ? JSON.parse(String(init.body)) : {} }));
    return new Response(JSON.stringify(body), { status: code || 404 });
  }) as typeof fetch);
  try {
    const p = await previewShelfFolder(root), f = await addShelfFolder(root, p.digest); await indexShelfFolder(f.id);
    const seen: TaiResponderContext[] = [];
    const brain = { source: 'qwen-local', label: 'fake', async respond(_t: string, c: TaiResponderContext) { seen.push(c); c.onText?.('Two years [S1].'); return 'Two years [S1].'; } } as unknown as TaiResponder;
    await withShelf(brain).respond('Check my shelf: how long is the warranty?', { turnIndex: 1, readFrom: ['look'] } as TaiResponderContext);
    assert.equal(seen.length, 1); assert.deepEqual([...seen[0]!.readFrom!].sort(), ['look', 'shelf'], 'the local brain is handed a context that says the Shelf was read, added to what was');
    const none = await withShelf(brain).respond('what time is it', { turnIndex: 2 } as TaiResponderContext);
    assert.equal(none, 'Two years [S1].'); assert.equal(seen[1]!.readFrom, undefined, 'a question that is not about the Shelf reads nothing from it');
  } finally { resetShelfForTests(); setShelfTransportForTests(null); }
});

await provesAsync({ ...C, id: 'v6887.s3.l2.a_hands_task_sets_read_from_hands_and_no_task_sets_nothing', sourceRef: 'hands/taskContext.ts withHandsTaskContext' }, async () => {
  const plain = { turnIndex: 1 } as TaiResponderContext;
  assert.equal((await withHandsTaskContext('hello', plain)).readFrom, undefined, 'no Hands task: the context is returned as it was');
  let saved: string | undefined;
  const p = new HandsPilot({ read: async () => saved, write: async v => { saved = v; }, now: () => Date.parse('2027-01-11T12:00:00Z'), execute: async () => { throw new Error('never'); }, observeOutcome: async () => null } as never);
  try {
    await p.open(); await p.startSimulation('standard', true);
    const c = await withHandsTaskContext('Where were we?', { turnIndex: 2, readFrom: ['calendar'] } as TaiResponderContext);
    assert.deepEqual([...c.readFrom!].sort(), ['calendar', 'hands'], 'a task is open: this turn carries it, added to what was read');
    assert.ok(c.hostData?.items.some(i => i.kind === 'hands-task'));
  } finally { p.dispose(); }
});

// Spotlight: the conductor reads file names through the loopback launcher's fixture.
const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => ({ LOCAI_TAI_NATIVE_FIXTURE: '1' } as Record<string, string>)[k], platform: 'linux' });
const server = createServer(async (req, res) => { const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(new URL(req.url || '/', 'http://127.0.0.1'), req, json, res))) json(404, {}); });
await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
const port = (server.address() as { port: number }).port;
setNativeTransportForTests(((input: string, init?: RequestInit) => fetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch);
const folder = mkdtempSync(join(tmpdir(), 'locai-l2-folder-')); writeFileSync(join(folder, 'Nashville Mix v2.wav'), 'x');
const identity = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', contextTokens: 16384, fixture: false, configSha256: 'a'.repeat(64) };
const qwenFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input), body = init?.body ? JSON.parse(String(init.body)) : {};
  if (url.endsWith('/status')) return Response.json({ state: 'ready', configured: { pythonExists: true, modelExists: true }, health: { identity } });
  if (!url.endsWith('/generate')) return Response.json({ ok: true });
  return new Response([{ type: 'started', identity }, { type: 'text', text: 'Here is what I found.' }, { type: 'completed', metrics: {} }].map(p => JSON.stringify({ ...p, requestId: body.requestId })).join('\n') + '\n');
}) as typeof fetch;
const nextApproval = () => new Promise<ReturnType<typeof getPendingApprovals>[number]>(resolve => {
  const check = () => { const p = getPendingApprovals().find(a => a.provider === 'tai-local'); if (p) { off(); resolve(p); } };
  const off = subscribeApprovals(check); check();
});
const spotlightCalls = async () => (await nativeReceipts()).receipts.filter(r => r.module === 'spotlight');
try {
  await provesAsync({ ...C, id: 'v6887.s3.l2.a_spotlight_search_marks_the_reply_as_carrying_file_results', sourceRef: 'qwenConductor.ts file-search branch → onRoute paidSources, readFrom' }, async () => {
    clearSight(); await nativeConsentArm('spotlight', { scopes: [folder], minutes: 5 });
    const conductor = createQwenConductor({ getEvidenceContext: () => governorContext, fetchImpl: qwenFetch });
    await conductor.prepare!(new AbortController().signal);
    const routes: TaiTurnRoute[] = [];
    const answer = conductor.respond('Find my Nashville session file', { turnIndex: 1, onRoute: r => routes.push(r) } as TaiResponderContext);
    const card = await nextApproval(); settleApproval(card.id, { approved: true, args: card.args });
    assert.equal(await answer, 'Here is what I found.');
    assert.ok(routes.some(r => (r as { paidSources?: string[] }).paidSources?.includes('spotlight')), 'the route marks the reply as carrying Spotlight results');
    assert.deepEqual(paidSourcesOfRoute(routes.find(r => (r as { paidSources?: string[] }).paidSources)!), ['spotlight']);
    const q = await conductor.respond('What is the capital of Peru?', { turnIndex: 2, onRoute: r => routes.push(r) } as TaiResponderContext);
    assert.equal(q, 'Here is what I found.'); assert.equal(routes.filter(r => (r as { paidSources?: string[] }).paidSources).length, 1, 'a turn with no file search marks nothing');
    await nativeConsentDisarm('spotlight');
  });

  await provesAsync({ ...C, id: 'v6887.s3.l2.the_paid_transport_refuses_a_file_search_before_any_card_or_search_unless_spotlight_is_on', sourceRef: 'qwenConductor.ts respond (transport paid, withheld before nativeConsent)' }, async () => {
    resetPaidBrainForTests(); clearSight(); setPaidKeysForTests(() => 'made-up-key');
    const h = paidModelOf(PAID_DEFAULT_MODEL)!; setPaidChoice({ model: h.id, level: h.defaultLevel, maxOutput: 2048 });
    await nativeConsentArm('spotlight', { scopes: [folder], minutes: 5 });
    const conductor = createQwenConductor({ getEvidenceContext: () => governorContext, transport: 'paid' });
    await conductor.prepare!(new AbortController().signal);
    const before = (await spotlightCalls()).length;
    const err = await conductor.respond('Find my Nashville session file', { turnIndex: 1 } as TaiResponderContext).then(() => null, (e: unknown) => e as Error & { code?: string; withheld?: string; sources?: string[] });
    assert.ok(err, 'refused'); assert.equal(err!.code, 'withheld'); assert.equal(err!.withheld, 'your files (Spotlight results)'); assert.deepEqual(err!.sources, ['spotlight']);
    assert.equal(getPendingApprovals().filter(a => a.provider === 'tai-local').length, 0, 'no approval card was raised');
    assert.equal((await spotlightCalls()).length, before, 'no search was dispatched');
    // with the toggle on it goes on as before: the card is raised. He stops the turn at the card, so nothing is sent to a provider.
    setPaidMaySee('spotlight', true);
    const stop = new AbortController();
    const going = conductor.respond('Find my Nashville session file', { turnIndex: 2, signal: stop.signal } as TaiResponderContext).then(() => null, (e: unknown) => e as Error);
    const card = await nextApproval(); assert.equal(card.providerLabel, `TIA · read on this Mac, then sent to Gemini 4 Hydrogen on your own key`, 'the approval card is raised, and says where the read goes');   // v6.8.8.13 s5: a paid turn's card names the paid brain
    stop.abort(); settleApproval(card.id, { approved: false, args: {} });
    const e2 = await going;
    assert.ok(e2 && (e2 as { code?: string }).code !== 'withheld', 'not refused as withheld once allowed (it was stopped at the card)');
    assert.equal((await spotlightCalls()).length, before, 'and the stopped turn searched nothing');
    await nativeConsentDisarm('spotlight'); clearSight(); resetPaidBrainForTests();
  });
} finally { setNativeTransportForTests(null); await new Promise<void>(r => server.close(() => r())); }

/* ── the paid transport ── */
const model = paidModelOf(PAID_DEFAULT_MODEL)!;
type Sent = { requestId: string; messages: Array<{ role: string; content: string }> };
function paidResponder() {
  const sent: Sent[] = [];
  const generate = async (body: Sent) => new Response([{ type: 'started', identity: paidIdentity(model) }, { type: 'text', text: 'Paid says hi.' }, { type: 'metrics' }, { type: 'completed' }].map(p => JSON.stringify({ requestId: body.requestId, ...p })).join('\n') + '\n', { status: (sent.push(body), 200) });
  const r = createQwenResponder({ fetchImpl: (async () => new Response('{}', { status: 404 })) as typeof fetch, transport: 'paid', pollMs: 1, paid: { generate: generate as never, readiness: () => ({ ready: true, model }) } });
  return { r, sent, all: () => sent.map(s => s.messages.map(m => m.content).join('\n')).join('\n----\n') };
}
const MEMORY = { full: { text: 'MEMORY-PACK Ty mixes in Logic.', ids: ['m1'] }, compact: { text: '', ids: [] }, ms: 1 };

await provesAsync({ ...C, id: 'v6887.s3.l2.the_paid_transport_refuses_before_sending_a_turn_that_carries_a_source_he_left_off', sourceRef: 'qwenResponder.ts respond (paid) → withheldOf(context.readFrom)' }, async () => {
  clearSight(); const { r, sent } = paidResponder(); await r.prepare!(new AbortController().signal);
  const routes: TaiTurnRoute[] = [];
  const e = await r.respond('What is on my calendar?', { turnIndex: 1, readFrom: ['calendar', 'mail'], onRoute: x => routes.push(x) } as TaiResponderContext).then(() => null, (x: unknown) => x as Error & { code?: string; withheld?: string; sources?: string[] });
  assert.ok(e); assert.equal(e!.code, 'withheld'); assert.equal(e!.withheld, 'your calendar and your Mail'); assert.deepEqual(e!.sources, ['calendar', 'mail']); assert.match(e!.message, /may not see your calendar and your Mail/);
  assert.equal(sent.length, 0, 'nothing was sent'); assert.ok(!routes.some(x => x.paidSent), 'and no record of a send');
  setPaidMaySee('calendar', true);
  const e2 = await r.respond('And now?', { turnIndex: 2, readFrom: ['calendar', 'mail'] } as TaiResponderContext).then(() => null, (x: unknown) => x as { withheld?: string });
  assert.equal(e2!.withheld, 'your Mail', 'what he allowed is not named'); assert.equal(sent.length, 0);
  setPaidMaySee('mail', true);
  const out = await r.respond('And now?', { turnIndex: 3, readFrom: ['calendar', 'mail'] } as TaiResponderContext);
  assert.equal(out, 'Paid says hi.'); assert.equal(sent.length, 1, 'every source allowed: it is sent');
  clearSight();
});

await provesAsync({ ...C, id: 'v6887.s3.l2.the_paid_transport_packs_the_history_without_withheld_turns_and_records_paid_sent', sourceRef: 'qwenResponder.ts respond (paid) → cloudSafeHistory(paid), route paidSent' }, async () => {
  clearSight(); const { r, sent, all } = paidResponder(); await r.prepare!(new AbortController().signal);
  const routes: TaiTurnRoute[] = [];
  await r.respond('Where were we?', { turnIndex: 4, currentTurnId: 'u4', history: [...lineage, user('u4', 'Where were we?')], onRoute: x => routes.push(x) } as TaiResponderContext);
  const first = all();
  for (const gone of ['NOTES-ANSWER', 'LOCAL-FOLLOW-UP']) assert.ok(!first.includes(gone), `${gone} was left out`);
  for (const stays of ['What is in my notes about the demo?', 'Thanks, now something general', 'CLOUD-ANSWER Lima.']) assert.ok(first.includes(stays), `${stays} stays`);
  const sentRoute = routes.find(x => x.paidSent)!.paidSent!;
  assert.deepEqual(sentRoute, { sources: [], withheld: ['notes'], turnsLeftOut: 2 }, 'the record says what it was sent and what was kept back');
  setPaidMaySee('notes', true); sent.length = 0; routes.length = 0;
  await r.respond('Where were we?', { turnIndex: 4, currentTurnId: 'u4', history: [...lineage, user('u4', 'Where were we?')], onRoute: x => routes.push(x) } as TaiResponderContext);
  assert.ok(all().includes('NOTES-ANSWER') && all().includes('LOCAL-FOLLOW-UP'), 'with notes allowed the earlier turns go');
  assert.deepEqual(routes.find(x => x.paidSent)!.paidSent, { sources: [], withheld: [], turnsLeftOut: 0 });
  clearSight();
});

await provesAsync({ ...C, id: 'v6887.s3.l2.her_memory_and_the_handover_note_go_to_the_paid_brain_only_while_memory_is_on', sourceRef: 'qwenResponder.ts respond (paid) memory, handoverNote' }, async () => {
  clearSight(); const { r, all, sent } = paidResponder(); await r.prepare!(new AbortController().signal);
  const routes: TaiTurnRoute[] = [];
  const ctx = (): TaiResponderContext => ({ turnIndex: 1, memory: MEMORY, handoverNote: 'HANDOVER-NOTE Ty likes quiet mixes.', readFrom: ['calendar'], onRoute: x => routes.push(x) } as unknown as TaiResponderContext);
  setPaidMaySee('calendar', true);
  await r.respond('Plan my Friday', ctx());
  assert.ok(!all().includes('MEMORY-PACK') && !all().includes('HANDOVER-NOTE'), 'memory off: neither the pack nor the note is sent');
  assert.deepEqual(routes.find(x => x.paidSent)!.paidSent, { sources: ['calendar'], withheld: ['memory'], turnsLeftOut: 0 }, 'and the record says memory was kept back');
  setPaidMaySee('memory', true); sent.length = 0; routes.length = 0;
  await r.respond('Plan my Friday', ctx());
  assert.ok(all().includes('MEMORY-PACK Ty mixes in Logic.'), 'memory on: the pack goes'); assert.ok(all().includes('HANDOVER-NOTE Ty likes quiet mixes.'), 'and the note');
  assert.deepEqual(routes.find(x => x.paidSent)!.paidSent, { sources: ['calendar', 'memory'], withheld: [], turnsLeftOut: 0 }, 'memory is among what it was sent');
  clearSight();
});

await provesAsync({ ...C, id: 'v6887.s3.l2.the_other_transports_are_not_touched_by_the_toggles', sourceRef: 'qwenResponder.ts respond (only `paid` is gated)' }, async () => {
  clearSight(); const sent: Sent[] = [];
  const generate = async (body: Sent) => { sent.push(body); return new Response([{ type: 'started', identity: { id: 'cloud-pro', configSha256: 'x', runtime: 'shortcut', runtimeVersion: '1', fixture: false, contextTokens: 0 } }, { type: 'text', text: 'ok' }, { type: 'metrics' }, { type: 'completed' }].map(p => JSON.stringify({ requestId: body.requestId, ...p })).join('\n') + '\n', { status: 200 }); };
  const { CLOUD_PRO_IDENTITY } = await import('../../src/utils/tai/brains/cloudPro');
  const pro = createQwenResponder({ fetchImpl: (async () => new Response('{}', { status: 404 })) as typeof fetch, transport: 'cloud-pro', pollMs: 1,
    cloudPro: { generate: (async (b: Sent) => { sent.push(b); return new Response([{ type: 'started', identity: CLOUD_PRO_IDENTITY }, { type: 'text', text: 'ok' }, { type: 'metrics' }, { type: 'completed' }].map(p => JSON.stringify({ requestId: b.requestId, ...p })).join('\n') + '\n', { status: 200 }); }) as never, readiness: async () => ({ ready: true }) } });
  void generate; await pro.prepare!(new AbortController().signal);
  assert.equal(await pro.respond('Q', { turnIndex: 1, readFrom: ['calendar', 'notes'], history: lineage, memory: MEMORY } as unknown as TaiResponderContext), 'ok', 'Cloud Pro answers a turn the paid brain would refuse');
  const all = sent.map(s => s.messages.map(m => m.content).join('\n')).join('\n');
  assert.ok(all.includes('MEMORY-PACK') && all.includes('NOTES-ANSWER'), 'and gets the memory and the notes turn as before (a paid source is not a private one)');
});

/* ── the deep seat ── */
type Opt = { paidReal?: ReturnType<typeof paidResponder>; paidFails?: boolean; pccFails?: boolean; proFails?: boolean; paidMayWrite?: (h: TaiResponderContext['history']) => boolean };
function seatOf(o: Opt = {}) {
  const calls: string[] = [], offers: Array<Record<string, unknown>> = [];
  const responder = (name: string): TaiResponder => ({ source: 'qwen-local', label: name, streaming: true, model: { requested: name, resolved: name },
    async availability() { return { available: true }; }, async prepare() {}, async close() {},
    async respond(_t, c) {
      calls.push(`${name}:respond`);
      if (name === 'paid' && o.paidFails) throw new Error('Gemini 4 Hydrogen did not answer: upstream 500');
      if (name === 'pcc' && o.pccFails) throw new Error("Apple's private cloud did not answer (http-500).");
      if (name === 'pro' && o.proFails) throw new Error('Cloud Pro did not answer.');
      c.onText?.(`${name} says hi`); return `${name} says hi`;
    } });
  const paid: TaiResponder = o.paidReal ? { ...o.paidReal.r, respond: async (t: string, c: TaiResponderContext) => { calls.push('paid:respond'); return o.paidReal!.r.respond(t, c); } } as TaiResponder : responder('paid');
  const seat = createDeepSeat({ pcc: responder('pcc'), qwen: responder('qwen'), cloudPro: responder('pro'), apple: responder('apple'), paid,
    // the host's own paidState (host.ts): this turn's sources, against his toggles
    paidState: (c: TaiResponderContext) => ({ chosen: true, name: NAME, ready: true, withheld: withheldOf(c.readFrom)?.words ?? null }),
    paidMayWrite: o.paidMayWrite, setting: () => 'pcc', preference: () => 'automatic', fallback: () => 'cloud-pro-ask', limit: async () => null, cloudAllowed: () => true,
    offer: x => { offers.push(x as never); } } as never);
  return { seat, calls, offers };
}
const turn = async (seat: TaiResponder, text: string, extra: Partial<TaiResponderContext> = {}) => { const routes: Array<Record<string, unknown>> = [], said: string[] = []; const out = await seat.respond(text, { onRoute: r => routes.push(r as Record<string, unknown>), onText: t => said.push(t), ...extra } as TaiResponderContext); return { out, routes, said }; };
const Q = 'What is on my calendar tomorrow?';

proves({ ...C, id: 'v6887.s3.l2.the_withheld_line_names_the_model_and_what_it_may_not_see', sourceRef: 'brains/deepSeat.ts paidCannotLine' }, () => {
  assert.equal(paidCannotLine(NAME, 'withheld', 'your calendar and your Mail'), 'Gemini 4 Hydrogen may not see your calendar and your Mail, so the next brain in line answers.');
});

await provesAsync({ ...C, id: 'v6887.s3.l2.a_withheld_turn_is_said_once_and_the_next_brain_answers_without_asking_the_paid_one', sourceRef: 'brains/deepSeat.ts respond (paidState.withheld, route paidWithheld)' }, async () => {
  clearSight(); const s = seatOf();
  const t1 = await turn(s.seat, Q, { readFrom: ['calendar'] });
  assert.equal(t1.said[0], 'Gemini 4 Hydrogen may not see your calendar, so the next brain in line answers. ', 'LocAI says so first, in its own words');
  assert.ok(t1.out.endsWith('pcc says hi'), 'the private cloud answers'); assert.ok(!s.calls.includes('paid:respond'), 'the paid brain was never asked');
  assert.ok(t1.routes.some(r => r.paidWithheld === 'your calendar'), 'the route says what it may not see');
  const t2 = await turn(s.seat, 'And the day after?', { readFrom: ['calendar'] });
  assert.deepEqual(t2.said, ['pcc says hi'], 'not said again while it stays the same'); assert.ok(t2.routes.some(r => r.paidWithheld === 'your calendar'), 'but each turn still records it');
  const t3 = await turn(s.seat, 'What is the capital of Peru?');
  assert.ok(!t3.out.includes('may not see') && s.calls.includes('paid:respond'), 'a turn that reads nothing is the paid brain\'s again');
  setPaidMaySee('calendar', true); const s2 = seatOf(); const t4 = await turn(s2.seat, Q, { readFrom: ['calendar'] });
  assert.ok(s2.calls.includes('paid:respond') && !t4.out.includes('may not see'), 'with the calendar on it answers'); clearSight();
});

await provesAsync({ ...C, id: 'v6887.s3.l2.the_responders_own_refusal_is_read_the_same_way', sourceRef: 'brains/deepSeat.ts respond catch (code withheld) ← qwenResponder.ts paid refusal' }, async () => {
  clearSight(); const real = paidResponder(); await real.r.prepare!(new AbortController().signal);
  // the seat's state does not see the turn's sources (a host that did not set them); the responder still refuses
  const calls: string[] = [], offers: Array<Record<string, unknown>> = [];
  const other = (name: string): TaiResponder => ({ source: 'qwen-local', label: name, streaming: true, model: { requested: name, resolved: name }, async availability() { return { available: true }; }, async prepare() {}, async close() {}, async respond(_t, c) { calls.push(name); c.onText?.(`${name} says hi`); return `${name} says hi`; } });
  const seat = createDeepSeat({ pcc: other('pcc'), qwen: other('qwen'), cloudPro: other('pro'), apple: other('apple'), paid: real.r, paidState: () => ({ chosen: true, name: NAME, ready: true, withheld: null }),
    setting: () => 'pcc', preference: () => 'automatic', fallback: () => 'cloud-pro-ask', limit: async () => null, cloudAllowed: () => true, offer: x => { offers.push(x as never); } } as never);
  const t1 = await turn(seat, Q, { readFrom: ['calendar', 'notes'] });
  assert.equal(t1.said[0], 'Gemini 4 Hydrogen may not see your calendar and your notes, so the next brain in line answers. ', 'the refusal\'s words, not a failure');
  assert.ok(!/didn't answer that/.test(t1.out), 'not said as a failure'); assert.ok(t1.out.endsWith('pcc says hi')); assert.equal(real.sent.length, 0, 'nothing was sent');
  assert.ok(t1.routes.some(r => r.paidWithheld === 'your calendar and your notes')); assert.ok(!t1.routes.some(r => typeof r.paidError === 'string'), 'no paid error');
  const t2 = await turn(seat, 'Again?', { readFrom: ['calendar', 'notes'] }); assert.deepEqual(t2.said, ['pcc says hi'], 'said once');
  assert.deepEqual(calls, ['pcc', 'pcc']); clearSight();
});

await provesAsync({ ...C, id: 'v6887.s3.l2.the_pills_offer_the_paid_brain_only_when_it_may_see_the_turn', sourceRef: 'brains/deepSeat.ts ask offer (paidName)' }, async () => {
  clearSight();
  const w = seatOf({ pccFails: true, proFails: true }); const t = await turn(w.seat, Q, { readFrom: ['calendar'] });
  assert.match(t.out, /Cloud Pro couldn't answer either/); assert.doesNotMatch(t.out, /own key/, 'no mention of asking the paid brain');
  assert.deepEqual(w.offers, [{ text: Q, retry: true, until: null, paid: null }], 'the offer has no paid brain while it may not see the turn');
  setPaidMaySee('calendar', true);
  const ok = seatOf({ paidFails: true, pccFails: true, proFails: true }); const t2 = await turn(ok.seat, Q, { readFrom: ['calendar'] });
  assert.match(t2.out, /ask Gemini 4 Hydrogen on your own key/); assert.equal(ok.offers[0]!.paid, NAME, 'allowed: offered by name'); clearSight();
});

await provesAsync({ ...C, id: 'v6887.s3.l2.the_paid_brain_writes_the_search_only_while_the_last_four_turns_carry_nothing_withheld', sourceRef: 'brains/deepSeat.ts availability chain (paidMayWrite) ← host.ts paidMayWrite' }, async () => {
  const chain = async () => { const asked: QueryWriterId[] = []; const one = (w: QueryWriterId): QueryAsk => async () => { asked.push(w); throw new Error('down'); };
    await writeQuery('x', {}, { asks: { apple: one('apple'), pcc: one('pcc'), 'cloud-pro': one('cloud-pro'), paid: one('paid') } }); return asked; };
  // the host's expression (host.ts): the last four turns of what the writer would quote, against his row, with the paid lane's rules
  const hostMayWrite = (h: TaiResponderContext['history']) => cloudSafeHistory((h ?? []).slice(-4), paidLaneRow(), { paid: true }).withheld.length === 0;
  try {
    clearSight(); const s = seatOf({ paidMayWrite: hostMayWrite });
    await turn(s.seat, 'Capital of Peru?', { history: [user('u1', 'hi'), reply('a1', 'hello')] });
    assert.deepEqual(await chain(), ['paid', 'pcc', 'cloud-pro', 'apple'], 'nothing withheld in the last turns: the paid brain writes first');
    await turn(s.seat, 'Capital of Peru?', { history: lineage.slice(0, 4) });
    assert.deepEqual(await chain(), ['pcc', 'cloud-pro', 'apple'], 'a notes turn is in the last four: the paid brain is not asked to quote it');
    await turn(s.seat, 'Capital of Peru?', { history: [...lineage, user('u4', 'x'), reply('a4', 'y', { route: { answeredBy: 'cloud' } }), user('u5', 'z'), reply('a5', 'w', { route: { answeredBy: 'cloud' } })] });
    assert.deepEqual(await chain(), ['paid', 'pcc', 'cloud-pro', 'apple'], 'the marked turn is older than the last four: it may write again');
    await turn(s.seat, 'Capital of Peru?', { history: lineage.slice(0, 4) }); setPaidMaySee('notes', true);
    assert.deepEqual(await chain(), ['paid', 'pcc', 'cloud-pro', 'apple'], 'and once he allows notes');
  } finally { setQueryWriterChain(null); clearSight(); }
});

finishEvidenceSuite('v6.8.8.7 s3 Gate L2: what the paid deep brain may see (toggles, marks, the paid lane\'s history, the read paths, the transport\'s refusal and packing, the deep seat\'s line, pills and writer chain)');
