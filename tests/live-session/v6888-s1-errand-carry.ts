// v6.8.8.8 session 1, Gate D1: the errand that comes back. An errand's turn is LocAI's own line (host-marked whole), so the carry
// left her line out and carried Ty's errand request alone; the new conversation opened on an unanswered errand request. Real
// memory/thread.ts (errandExchanges, errandOpenFrom, carryThread, resolveThread with stub deps), the real hostText.modelTurn, the
// real errands/errand.ts (errandQuestion over a question asked with and without a conversation) and turn/tools.ts. Made-up trip and
// conversations, fixed clocks; no network, no model. $0.
// Proves: the cause (modelTurn strips her errand line, so the request was carried alone before); carryThread carries neither his
// request nor her errand line, and with an errand open adds one waiting-in-Today line (no question, no ask to carry on) that is
// absent otherwise; other earlier turns are still carried; a booking turn counts; errandOpenFrom reads named and started-in errands
// and never a closed one; resolveThread reads the store only when there are errand exchanges and a failing read says nothing; an
// errand's question is offered only in its own conversation (not another, not a turn with no conversation) and the deep seat's tool
// list does not say it there (v6.9 s6: one errand tool, whose description carries the question; no answer_errand); nothing in a new conversation's start is an errand request.
import '../support/setup';
import { strict as assert } from 'node:assert';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { modelTurn } from '../../src/utils/tai/hostText';
import { carryThread, resolveThread, errandExchanges, errandOpenFrom, ERRAND_WAITING_LINE, type PriorConversation } from '../../src/utils/tai/memory/thread';
import type { TaiHistoryIndex, TaiTranscriptRecord } from '../../src/utils/tai/transcriptStore';
import type { Errand } from '../../src/utils/tai/standing/client';
import { errandQuestion, startErrand, resetErrandsForTests, type ErrandDeps } from '../../src/utils/tai/errands/errand';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createErrandStore } from '../../scripts/tai-standing/errands.mjs';
// v6.9.1 s1 (rule 19): the one list and its one rule; the errand tool is `errand`.
import { spineTools, errandTool, spineRule } from '../../src/utils/tai/turn/tools';
import { sentBody } from '../support/sentBody';
import type { TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const T0 = new Date(2026, 11, 6, 9, 0).getTime(), END = T0 + 600_000, NOW = END + 120_000;
const REQUEST = 'Book parking for my Chicago trip on the practice site, Central lot.';
const ERRAND_LINE = 'Which day do you leave for Chicago?';
const u = (id: string, text: string, extra: Record<string, unknown> = {}): TaiTurnV1 => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: T0, updatedAt: T0, revisions: 0, ...extra } as unknown as TaiTurnV1);
const a = (id: string, text: string, route?: Record<string, unknown>): TaiTurnV1 => ({ id, role: 'assistant', responseId: `r-${id}`, source: 'qwen-local', generatedText: text, heardText: text, heardMs: 1, delivery: 'heard', startedAt: T0, updatedAt: T0, ...(route ? { route } : {}) } as unknown as TaiTurnV1);
const errandRoute = { errand: { id: 'er-1', state: 'asking' }, host: { kind: 'status', whole: true } };
const bookingRoute = { booking: { id: 'bk-1', state: 'asking' }, host: { kind: 'status', whole: true } };
const EARLIER = [u('e1', 'Help me plan a quiet weekend with the garden.'), a('e2', 'A slow morning in the garden, then a long lunch.'), u('e3', 'What would I plant by the fence?'), a('e4', 'Sweet peas climb a fence well.')];
const ERRAND_PAIR = [u('p1', REQUEST), a('p2', ERRAND_LINE, errandRoute)];
const prior = (turns: TaiTurnV1[], sessionId = 'conv-A'): PriorConversation => ({ sessionId, mode: 'qwen-apple', endedAt: END, turns, restrictionsKnown: true });
const text = (t: TaiTurnV1) => (t.role === 'user' ? t.text : t.generatedText);
const erand = (id: string, state: Errand['state'], sessionId: string): Errand => ({ id, goal: 'Find my Chicago trip', kind: 'trip', place: 'Chicago', state, fields: {}, missing: [], evidence: [], tried: [], revisions: [], createdAt: T0, updatedAt: T0, rev: 1, sessionId } as unknown as Errand);

proves({ ...C, id: 'v6888.s1.d1.modelTurn_strips_her_errand_line_so_the_request_was_carried_alone_before', sourceRef: 'hostText.ts modelTurn; errands/errand.ts routeOf host whole' }, () => {
  const [req, line] = ERRAND_PAIR as [TaiTurnV1, TaiTurnV1 & { role: 'assistant' }];
  assert.equal(text(modelTurn(line)), '', 'her errand line is host text, read as nothing by a model');
  assert.equal(text(modelTurn(req)), REQUEST, 'his request is read as his words');
  // the cause: without the fix a carry through modelTurn left only the request; now neither
  const c = carryThread(prior([...EARLIER.slice(0, 2), ...ERRAND_PAIR]), null, NOW)!;
  assert.ok(c.turns.every(t => !text(t).includes('parking')), 'his request is not carried');
});

proves({ ...C, id: 'v6888.s1.d1.carryThread_carries_neither_request_nor_errand_line_and_other_turns_still_come', sourceRef: 'memory/thread.ts carryThread, errandExchanges' }, () => {
  const turns = [...EARLIER, ...ERRAND_PAIR];
  const c = carryThread(prior(turns), null, NOW)!;
  assert.ok(c, 'something is carried'); const all = c.turns.map(text).join(' | ');
  assert.ok(!all.includes('Chicago') && !all.includes('parking') && !all.includes('Central lot'), 'no errand words');
  assert.ok(c.turns.some(t => t.id === 'carried:e3') && c.turns.some(t => t.id === 'carried:e4'), 'the two turns before the errand are carried');
  assert.equal(c.turns.some(t => t.id.startsWith('carried-errand:')), false, 'no errand line without errandOpen');
  const same = carryThread(prior(turns), null, NOW, false)!; assert.deepEqual(same.turns.map(t => t.id), c.turns.map(t => t.id));
  // only an errand exchange: nothing to carry at all
  assert.equal(carryThread(prior(ERRAND_PAIR), null, NOW), null, 'only the errand and no open errand: nothing carried');
  // a summary alone still carries
  assert.ok(carryThread(prior(ERRAND_PAIR), 'They planned a weekend.', NOW)!.turns.some(t => t.id === 'carried-summary:conv-A'));
});

proves({ ...C, id: 'v6888.s1.d1.with_an_errand_open_one_line_says_it_waits_in_today_and_asks_nothing', sourceRef: 'memory/thread.ts carryThread errandOpen, ERRAND_WAITING_LINE' }, () => {
  const c = carryThread(prior([...EARLIER, ...ERRAND_PAIR]), null, NOW, true)!;
  const line = c.turns.find(t => t.id === 'carried-errand:conv-A')!; assert.ok(line, 'the waiting line is there'); assert.equal(line.role, 'user'); assert.equal(c.turns[c.turns.length - 1], line, 'last');
  assert.match(text(line), /^\(From the earlier conversation that ended at \d\d?:\d\d/); assert.ok(text(line).endsWith(ERRAND_WAITING_LINE));
  assert.match(text(line), /waiting in Today/); assert.ok(!text(line).includes('?'), 'no question mark');
  assert.ok(!/continue|carry on|keep going|go on|resume/i.test(text(line)), 'never asks to continue or carry on');
  assert.match(ERRAND_WAITING_LINE, /not Ty.s words/, 'it says whose words they are');
  assert.equal(c.turns.filter(t => t.id.startsWith('carried-errand:')).length, 1, 'exactly one');
  // with only the errand exchange the line is all there is, and it is carried
  const only = carryThread(prior(ERRAND_PAIR), null, NOW, true)!; assert.deepEqual(only.turns.map(t => t.id), ['carried-errand:conv-A']); assert.equal(only.carriedTurns, 0);
  // errandOpen with no errand exchange adds nothing
  assert.equal(carryThread(prior(EARLIER), null, NOW, true)!.turns.some(t => t.id.startsWith('carried-errand:')), false, 'no errand exchange: no line');
});

proves({ ...C, id: 'v6888.s1.d1.the_waiting_line_carries_the_restrictions_of_the_turns_it_stands_for', sourceRef: 'memory/thread.ts carryThread (restrictedSources)' }, () => {
  const turns = [...EARLIER, u('p1', REQUEST, { restrictedSources: ['mail'], paidSources: ['calendar'] }), a('p2', ERRAND_LINE, errandRoute)];
  const line = carryThread(prior(turns), null, NOW, true)!.turns.find(t => t.id === 'carried-errand:conv-A') as unknown as { restrictedSources?: string[]; paidSources?: string[] };
  assert.ok(line.restrictedSources?.includes('mail'), 'a restricted request marks its line');
  assert.ok(line.paidSources?.includes('calendar'), 'and what only a paid brain is held from goes along as that (v6.8.8.13 s5)');
  assert.equal('restrictedSources' in (carryThread(prior([...EARLIER, ...ERRAND_PAIR]), null, NOW, true)!.turns.find(t => t.id === 'carried-errand:conv-A') as object), false, 'unrestricted: no mark');
});

proves({ ...C, id: 'v6888.s1.d1.errandExchanges_takes_each_errand_or_booking_reply_and_the_user_turn_it_answered', sourceRef: 'memory/thread.ts errandExchanges' }, () => {
  const x = errandExchanges([...EARLIER, ...ERRAND_PAIR, u('b1', 'Yes, go ahead.'), a('b2', 'Booked.', bookingRoute)]);
  assert.deepEqual([...x.ids].sort(), ['b1', 'b2', 'p1', 'p2']); assert.deepEqual([...x.errandIds], ['er-1'], 'a booking has no errand id');
  assert.deepEqual([...errandExchanges(EARLIER).ids], []); assert.deepEqual([...errandExchanges([]).errandIds], []);
  // a reply with no user turn before it is still taken, alone
  assert.deepEqual([...errandExchanges([a('p2', ERRAND_LINE, errandRoute)]).ids], ['p2']);
  // the nearest earlier user turn is the one it answered
  assert.deepEqual([...errandExchanges([u('x1', 'Hello'), a('x2', 'Hi.'), u('x3', REQUEST), a('x4', ERRAND_LINE, errandRoute)]).ids].sort(), ['x3', 'x4']);
  // a booking turn alone is carried as an exchange too
  assert.equal(carryThread(prior([u('b1', 'Book it.'), a('b2', 'Booked.', bookingRoute)]), null, NOW), null);
});

proves({ ...C, id: 'v6888.s1.d1.errandOpenFrom_is_true_for_a_named_or_started_here_errand_that_is_not_closed', sourceRef: 'memory/thread.ts errandOpenFrom' }, () => {
  const p = { sessionId: 'conv-A' }, none = new Set<string>(), named = new Set(['er-1']);
  assert.equal(errandOpenFrom(p, named, [erand('er-1', 'asking', 'conv-Z')]), true, 'named, open');
  assert.equal(errandOpenFrom(p, none, [erand('er-9', 'finding', 'conv-A')]), true, 'started in that conversation');
  assert.equal(errandOpenFrom(p, named, [erand('er-1', 'closed', 'conv-A')]), false, 'closed');
  assert.equal(errandOpenFrom(p, named, [erand('er-2', 'asking', 'conv-Z')]), false, 'another errand of another conversation');
  assert.equal(errandOpenFrom(p, named, []), false); assert.equal(errandOpenFrom(p, named, null), false, 'an unread store');
});

const stub = (turns: TaiTurnV1[], errands: () => Promise<{ errands: Errand[] }>, reads = { n: 0 }) => ({
  now: () => NOW, summary: async () => null, replay: () => false,
  index: async () => ({ version: 1, preferences: { enabled: true, maxSessions: 20, maxAgeDays: 30 }, deletedIds: [], entries: [{ id: 'conv-A', title: '', mode: 'qwen-apple', startedAt: T0, updatedAt: END, bytes: 1, state: 'stopped' }] }) as TaiHistoryIndex,
  load: async () => ({ version: 1, retainedAt: T0, rawAudioPersisted: false, restrictionsKept: true, session: { sessionId: 'conv-A', mode: 'qwen-apple', endedAt: END, state: 'stopped', turns } }) as unknown as TaiTranscriptRecord,
  errands: async () => { reads.n++; return errands(); },
});

await provesAsync({ ...C, id: 'v6888.s1.d1.resolveThread_says_the_errand_waits_only_while_one_is_open_and_never_starts_one', sourceRef: 'memory/thread.ts resolveThread (deps.errands)' }, async () => {
  const turns = [...EARLIER, ...ERRAND_PAIR];
  const reads = { n: 0 };
  const open = await resolveThread('conv-B', stub(turns, async () => ({ errands: [erand('er-1', 'asking', 'conv-A')] }), reads));
  assert.equal(reads.n, 1); assert.ok(open.thread!.turns.some(t => t.id === 'carried-errand:conv-A'), 'open: the waiting line');
  const hist = open.thread!.turns.filter(t => t.role === 'user').map(text).join(' | ');
  assert.ok(!hist.includes(REQUEST) && !/parking|Central lot/.test(hist), '(c) no user turn at a new conversation\'s start is an errand request');
  const closed = await resolveThread('conv-B', stub(turns, async () => ({ errands: [erand('er-1', 'closed', 'conv-A')] })));
  assert.ok(!closed.thread!.turns.some(t => t.id.startsWith('carried-errand:')), 'closed: no line'); assert.ok(!closed.thread!.turns.map(text).join(' ').includes('parking'));
  const failing = await resolveThread('conv-B', stub(turns, async () => { throw new Error('store down'); }));
  assert.ok(!failing.thread!.turns.some(t => t.id.startsWith('carried-errand:')), 'a failing read: no line'); assert.ok(failing.thread!.turns.some(t => t.id === 'carried:e3'), 'the rest is still carried');
  const quiet = { n: 0 }; const plain = await resolveThread('conv-B', stub(EARLIER, async () => ({ errands: [] }), quiet));
  assert.equal(quiet.n, 0, 'no errand exchange: the store is not read'); assert.ok(plain.thread);
  const onlyErrand = await resolveThread('conv-B', stub(ERRAND_PAIR, async () => ({ errands: [] })));
  assert.equal(onlyErrand.thread, null, 'an errand-only conversation with none open carries nothing');
});

// ── an errand's question is offered only in its own conversation ──
const ctx = (sessionId: string | undefined, turn: string) => ({ turnIndex: 2, ...(sessionId === undefined ? {} : { sessionId }), currentTurnId: turn, history: [], origin: 'typed', onRoute: () => {}, onText: () => {} }) as unknown as TaiResponderContext;
const TRIP = { eventId: 'ev-flight', title: 'Flight to Chicago', start: new Date(2026, 11, 11, 9).toISOString(), end: new Date(2026, 11, 13, 18).toISOString(), allDay: false, calendar: 'Home', location: 'O Hare' };
function world(): ErrandDeps {
  const store = createErrandStore({ dir: mkdtempSync(join(tmpdir(), 'locai-errand-carry-')), now: () => T0 });
  return {
    now: () => NOW, sources: async () => ({ calendar: true, mail: false, spotlight: false, shelf: [] }), calendar: async () => [TRIP] as never, mail: async () => [] as never, shelf: async () => [] as never, spotlight: async () => [] as never,
    decide: async () => ({ goal: 'Find my Chicago trip', needs_trip: true, place: 'Chicago' }),
    list: async () => ({ errands: store.list() as never }),
    save: (async (e: Errand, base?: number) => { const r = store.save({ errand: e, ...(base != null ? { baseRev: base } : {}) }); if (!r.ok) throw new Error(r.error); return { ok: true, errand: r.errand }; }) as never,
    close: (async () => ({ ok: true })) as never,
  };
}

await provesAsync({ ...C, id: 'v6888.s1.d1.an_errands_question_is_offered_only_in_its_own_conversation_and_not_to_a_sessionless_turn', sourceRef: 'errands/errand.ts waitsHere, errandQuestion; qwenResponder.ts qwenTurnNote; turn/tools.ts spineTools' }, async () => {
  resetErrandsForTests(); const deps = world();
  await startErrand('Find my Chicago trip', ctx('conv-A', 'a-1'), deps);
  assert.match(errandQuestion(ctx('conv-A', 'a-2'), NOW)!, /Chicago/, 'its own conversation is offered the question');
  assert.equal(errandQuestion(ctx('conv-B', 'b-1'), NOW), null, 'a different conversation is not');
  assert.equal(errandQuestion(ctx(undefined, 'n-1'), NOW), null, 'a turn with no conversation is not');
  assert.equal(errandQuestion(ctx('conv-A', 'a-1'), NOW), null, 'nor the turn that asked it');
  // v6.9 s7 (A1): one errand tool, the same whatever waits; the turn's note says what waits, and only in the conversation it was asked in.
  const list = spineTools();
  const sent = (c: TaiResponderContext) => sentBody({ errandQuestion: errandQuestion(c, NOW) ?? undefined, turnTools: { tools: list, rule: spineRule(), onCall: () => {} } });
  const noted = async (c: TaiResponderContext) => { const b = await sent(c); assert.deepEqual(b.tools, list, 'the same tools'); assert.ok(!JSON.stringify(b.messages.slice(0, -1)).includes('Chicago'), 'nothing before the turn\'s message'); return String(b.messages.at(-1)!.content).includes('Chicago'); };
  assert.equal(await noted(ctx('conv-A', 'a-2')), true, 'its own conversation: the note is told of the question');
  assert.equal(await noted(ctx('conv-B', 'b-1')), false, 'a new conversation: not told'); assert.equal(await noted(ctx(undefined, 'n-1')), false);
  assert.equal(list.some(t => t.function.name === 'answer_errand'), false);
  assert.equal(errandTool(), spineTools().find(t => t.function.name === 'errand'));
  // a question asked with no conversation never matches a sessionless turn either (null no longer matches null)
  resetErrandsForTests(); await startErrand('Find my Chicago trip', ctx(undefined, 'a-1'), world());
  assert.equal(errandQuestion(ctx(undefined, 'n-2'), NOW), null, 'asked with no conversation: nobody is offered it'); assert.equal(errandQuestion(ctx('conv-A', 'a-2'), NOW), null);
  resetErrandsForTests();
});

finishEvidenceSuite();
