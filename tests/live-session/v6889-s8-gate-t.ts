// v6.8.8.9 session 8, Gate T (the teacher for the brain on this Mac), the page's side, proved at the engines' seams. Real here:
// brains/deepSeat.ts createDeepSeat (askPaid's local student), teacher/teacher.ts keepTeacherAsk and keepExample (pccRequestFor, dry),
// qwenResponder.ts createQwenResponder over the local and private-cloud transports (the dry request and the real send, habits.local),
// router/intents.ts (the local seat's wording), telemetry/client.ts learnedNow, teacher/realtime.ts keepRealtimeTurn, starReply and
// unstarReply, teacher/favorites.ts toggleFavorite and saidByOf, teacher/lesson.ts lessonCases, replayMissCases, runLesson and lessonLine.
// Stubbed: the launcher's fetch (it CAPTURES every body and counts every call), the paid claude engine, the teacher's keep (rows are
// collected, not posted). Made-up wording, a fixed clock, made-up keys. No Mac, no model, no network, no private-cloud or paid call. $0.
// Proves: (1) a paid turn with a model on this Mac as his Deep brain keeps two rows (the private cloud's and the local student's), the
// local one built dry by the local responder in her tool wording, with no local-worker request at all; with the private cloud as his Deep
// brain only one; (3) the local seat's real request body carries the local habit line and the private cloud's never does; (4) a realtime
// turn heard in full becomes a row by 'realtime' with the conversation's earlier exchanges as its history, and a cancelled, interrupted,
// replay, restricted or text-only one does not; (5) a star keeps a row by 'favorite' (a local reply teaches the private cloud) and its
// removal asks the launcher to forget it; (8) lessonCases for the local student asks the launcher for brain=qwen and replayMissCases picks
// the local seat's misses; runLesson builds the local request when the local seat is seated.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createDeepSeat } from '../../src/utils/tai/brains/deepSeat';
import { createQwenResponder, PCC_IDENTITY } from '../../src/utils/tai/qwenResponder';
import { paidGenerate, paidReadiness, paidName, draftFor, setPaidChoice as choosePaidModel, setPaidKeysForTests, resetPaidBrainForTests, type PaidEngines } from '../../src/utils/tai/brains/paidBrain';
import { withheldOf } from '../../src/utils/tai/brains/paidSight';
import { turnToolsFor, wordedTools, toolRuleFor, TOOLS_PERSONA_LINE, W1_RULE_LINE } from '../../src/utils/tai/turn/tools';
import { setArrangementForRun } from '../../src/utils/tai/router/intents';
import { setLearnedForTests } from '../../src/utils/tai/telemetry/client';
import { keepTeacherAsk, keepExample, type TeacherInput } from '../../src/utils/tai/teacher/teacher';
import { keepRealtimeTurn, starReply, unstarReply, studentFor, historyOfExchanges, stopRealtimeExamplesForTests, REALTIME_MODES } from '../../src/utils/tai/teacher/realtime';
import { toggleFavorite, saidByOf, isFavorite, resetFavoritesForTests } from '../../src/utils/tai/teacher/favorites';
import { lessonCases, replayMissCases, runLesson, lessonLine, type LessonCase } from '../../src/utils/tai/teacher/lesson';
import { setTeacherSeat, type TeacherSeat } from '../../src/utils/tai/teacher/seat';
import { REPLAY_TURNS } from '../../src/utils/tai/telemetry/replay';
import { REPLAY_SUITE } from '../../scripts/probe/probes/replay-lib.mjs';
import { newTaiSession, reduceTaiSession, type TaiSessionEvent, type TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TeacherRowIn } from '../../src/utils/tai/sleep/client';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
// v6.8.8.10 s5 (Z0.2, rule 19): the paid brain answers only while his Paid brain permission is on, so every choice here is made with it on.
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
const setPaidChoice: typeof choosePaidModel = c => { setPaidBrainAllowed(true); choosePaidModel(c); };

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const T0 = Date.UTC(2031, 0, 6, 9, 0, 0);   // a made-up fixed morning (never today)
const MIN = 60_000;
const ASKED = 'Which is bigger, 17 times 23 or 400?';
const ANSWER = 'Seventeen times twenty-three is bigger than four hundred.';
const PROFILE = (JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { profiles: Array<{ key: string; id: string; runtime: string; runtimeVersion: string; contextTokens: number }> }).profiles.find(p => p.key === 'qwen3.5-4b')!;
const IDENTITY = { id: PROFILE.id, runtime: PROFILE.runtime, runtimeVersion: PROFILE.runtimeVersion, configSha256: 'a'.repeat(64), contextTokens: PROFILE.contextTokens, fixture: false };
const HABITS = { rev: 1, deep: '- D-line', apple: '', pcc: '- D-line\n- PCC-line', local: '- D-line\n- LOCAL-line' };
setLearnedForTests({ lessons: null, fit: null, habits: HABITS });

type Body = Record<string, any>;
/** the stand-in launcher for /launcher/tai/{local,pcc}/*: /status ready, /generate captures the body (by path) and answers a text. */
function launcher() {
  const seen = { fetches: 0, local: [] as Body[], pcc: [] as Body[] };
  const json = (x: unknown) => new Response(JSON.stringify(x), { headers: { 'Content-Type': 'application/json' } });
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    seen.fetches++; const path = String(input), body: Body = init?.body ? JSON.parse(String(init.body)) : {};
    if (path.endsWith('/status')) return json({ state: 'ready', pccCheck: { available: true }, configured: { pythonExists: true, modelExists: true, profileKnown: true }, health: { identity: IDENTITY } });
    if (path.endsWith('/launch') || path.endsWith('/stop') || path.endsWith('/cancel')) return json({ ok: true });
    if (path.endsWith('/prime')) return json({ remembered: false, ms: 1 });
    if (!path.endsWith('/generate')) return new Response('{}', { status: 404 });
    (path.includes('/pcc/') ? seen.pcc : seen.local).push(body);
    const frames = [{ type: 'started', identity: path.includes('/pcc/') ? PCC_IDENTITY : IDENTITY }, { type: 'text', text: 'Made-up answer.' }, { type: 'metrics', outputTokens: 4, promptTokens: 60 }, { type: 'completed', metrics: { completionMs: 3 } }];
    return new Response(frames.map(f => JSON.stringify({ ...f, requestId: body.requestId })).join('\n') + '\n', { status: 200 });
  }) as typeof fetch;
  return { seen, fetchImpl };
}
const userTurns = (text: string, sessionId = 's-t') => {
  let s = newTaiSession({ sessionId, mode: 'qwen-text', at: T0 });
  const fold = (e: Omit<TaiSessionEvent, 'epoch'>) => { s = reduceTaiSession(s, { ...e, epoch: s.epoch } as TaiSessionEvent); };
  fold({ type: 'session.connected', at: T0 }); fold({ type: 'user.typed', at: T0 + 1000, turnId: 'u1', text });
  return s.turns as TaiTurnV1[];
};
const ctxFor = (over: Partial<TaiResponderContext> = {}): TaiResponderContext => ({ turnIndex: 1, origin: 'typed', currentTurnId: 'u1', sessionId: 's-t', history: userTurns(ASKED), signal: new AbortController().signal, ...over } as TaiResponderContext);
const sysOf = (messages: ReadonlyArray<any>) => String(messages.find(m => m.role === 'system')?.content ?? '');
const makeLocal = (L: ReturnType<typeof launcher>) => createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1 } as never) as unknown as TaiResponder;
const makePcc = (L: ReturnType<typeof launcher>) => createQwenResponder({ transport: 'pcc', fetchImpl: L.fetchImpl, pollMs: 1 } as never) as unknown as TaiResponder;
const keeper = () => { const rows: TeacherRowIn[] = []; return { rows, deps: { keep: async (r: TeacherRowIn) => { rows.push(r); return { ok: true }; }, now: () => T0, replay: () => false } }; };

/* ── T1: a paid turn with the local seat as his Deep brain keeps both requests ── */
async function paidTurn(o: { setting: 'qwen' | 'pcc'; teacher: (i: TeacherInput) => Promise<unknown> }) {
  const L = launcher(), calls: string[] = [];
  const engines: PaidEngines = { claude: (async (_k: string, _t: unknown, _o: unknown, onChunk: (t: string) => void) => { calls.push('paid'); onChunk(ANSWER); }) as never };
  resetPaidBrainForTests(); setPaidKeysForTests(() => 'made-up-key'); setPaidChoice(draftFor('anthropic')); setArrangementForRun({ arrangement: 'deep-first', deepTools: true, wording: 'W2' });
  try {
    const paid = createQwenResponder({ transport: 'paid', paid: { generate: (body, signal, onReceipt) => paidGenerate(body as never, signal, engines, onReceipt), readiness: paidReadiness } } as never) as unknown as TaiResponder;
    const qwen = makeLocal(L), pcc = makePcc(L);
    const seat = createDeepSeat({ pcc, qwen, paid, setting: () => o.setting, tools: () => true, cloudAllowed: () => true, limit: async () => null,
      paidState: (c) => { const r = paidReadiness(); return { chosen: !!paidName(), name: paidName(), ready: r.ready, ...(r.ready ? {} : { why: r.why }), withheld: withheldOf(c.readFrom)?.words ?? null }; },
      toolList: (_c, brain) => turnToolsFor(brain === 'paid' ? 'full' : 'short'), runTool: (async () => 'unused') as never, teacher: o.teacher });
    await seat.prepare!(new AbortController().signal);
    const reply = await seat.respond(ASKED, ctxFor());
    return { L, reply, calls };
  } finally { setArrangementForRun(null); setPaidChoice(null); resetPaidBrainForTests(); }
}
await provesAsync({ ...C, id: 'v6889.s8.t1.a_paid_turn_with_the_local_seat_as_his_deep_brain_keeps_two_rows_the_local_one_built_dry_in_her_wording', sourceRef: 'brains/deepSeat.ts askPaid (localStudent); teacher/teacher.ts keepTeacherAsk, keepExample' }, async () => {
  const k = keeper(), pending: Array<Promise<unknown>> = [];
  const r = await paidTurn({ setting: 'qwen', teacher: i => { const p = keepTeacherAsk(i, k.deps); pending.push(p); return p; } });
  await Promise.all(pending);
  assert.ok(r.reply.endsWith(ANSWER)); assert.equal(r.calls.length, 1, 'the paid brain answered');
  assert.equal(r.L.seen.local.length, 0, 'the local worker was never asked for a reply'); assert.equal(r.L.seen.pcc.length, 0, 'nor the private cloud');
  assert.equal(k.rows.length, 2, 'two rows');
  const local = k.rows.find(x => x.student === 'local')!, pcc = k.rows.find(x => (x.student ?? 'pcc') === 'pcc')!;
  assert.ok(local && pcc);
  assert.equal(local.by, 'paid'); assert.deepEqual(local.reference, { text: ANSWER, tool: null }); assert.equal(local.askedTurnId, 'u1'); assert.equal(local.sessionId, 's-t'); assert.equal(local.at, T0);
  assert.equal(String((local.request.messages as any[]).at(-1).content).endsWith(ASKED), true, 'it ends with his words');
  assert.ok(sysOf(local.request.messages as never).length > 0, 'a system layer built by the local responder');
  assert.ok(sysOf(local.request.messages as never).includes('LOCAL-line'), 'the local seat\'s own habit line'); assert.ok(!sysOf(local.request.messages as never).includes('PCC-line'));
  assert.ok(sysOf(pcc.request.messages as never).includes('PCC-line') && !sysOf(pcc.request.messages as never).includes('LOCAL-line'), 'and the private cloud\'s row is its own');
  // her tools in her wording (W2): the descriptions and the rule differ from the private cloud's W0
  const w2 = wordedTools(turnToolsFor('short'), 'W2');
  assert.deepEqual(local.request.tools, w2, 'the local seat\'s tools in her wording');
  assert.deepEqual(pcc.request.tools, turnToolsFor('short'), 'the private cloud\'s in today\'s');
  assert.notDeepEqual(local.request.tools, pcc.request.tools);
  assert.ok(toolRuleFor('W2').includes(W1_RULE_LINE) && toolRuleFor('W2').includes(TOOLS_PERSONA_LINE));
  assert.equal(JSON.stringify(local.request.messages).includes(TOOLS_PERSONA_LINE), true, 'the rule in her wording rides in the request');
  assert.equal(JSON.stringify(pcc.request.messages).includes(TOOLS_PERSONA_LINE), false);
  // with the private cloud as his Deep brain there is no local student
  const k2 = keeper(), p2: Array<Promise<unknown>> = [];
  await paidTurn({ setting: 'pcc', teacher: i => { const p = keepTeacherAsk(i, k2.deps); p2.push(p); return p; } }); await Promise.all(p2);
  assert.equal(k2.rows.length, 1); assert.ok((k2.rows[0]!.student ?? 'pcc') === 'pcc');
});

await provesAsync({ ...C, id: 'v6889.s8.t1.keepExample_keeps_no_row_for_a_replay_a_host_read_a_mac_command_a_restricted_source_or_nothing_to_say', sourceRef: 'teacher/teacher.ts keepExample' }, async () => {
  const L = launcher(), local = makeLocal(L); await local.prepare!(new AbortController().signal);
  const seat = { seat: local, tools: null, rule: toolRuleFor('W0') };
  const base = { text: ASKED, context: ctxFor(), model: 'm', reference: { text: ANSWER, tool: null as string | null }, student: 'local' as const, by: 'realtime' as const, seat };
  const k = keeper();
  assert.ok(await keepExample(base, k.deps)); assert.equal(k.rows.length, 1); assert.equal(k.rows[0]!.student, 'local'); assert.equal(k.rows[0]!.by, 'realtime');
  assert.equal(L.seen.local.length, 0, 'the local worker is never asked for a request that is not sent');
  const none = async (x: Parameters<typeof keepExample>[0], d = k.deps) => { const n = k.rows.length; await keepExample(x, d); return k.rows.length === n; };
  assert.ok(await none(base, { ...k.deps, replay: () => true }), 'a replay');
  assert.ok(await none({ ...base, context: ctxFor({ hostRead: { text: 'x' } as never }) }), 'a host read');
  assert.ok(await none({ ...base, context: ctxFor({ hostData: { text: 'x' } as never }) }), 'host data');
  assert.ok(await none({ ...base, context: ctxFor({ currentTurnId: undefined }) }), 'no turn id');
  assert.ok(await none({ ...base, reference: { text: '', tool: 'set_timer' } }), 'a Mac tool');
  assert.ok(await none({ ...base, reference: { text: '  ', tool: null } }), 'nothing to say');
  assert.ok(await none({ ...base, restricted: true }), 'a restricted source');
  assert.equal(await keepExample({ ...base, seat: { ...seat, seat: { ...local, respond: async () => { throw new Error('down'); } } as unknown as TaiResponder } }, k.deps), null, 'a failure keeps nothing and never throws');
  const star = await keepExample({ ...base, by: 'favorite', favorite: true, model: null as never }, k.deps);
  assert.equal(star!.favorite, true); assert.equal(star!.model, 'favorite', 'no model named: the kind of reference');
});

/* A model on this Mac that is not up yet: its dry request is still built (nothing is sent, nothing is loaded). */
await provesAsync({ ...C, id: 'v6889.s8.t1.a_local_seat_that_is_not_up_still_builds_its_dry_request_and_keeps_its_row', sourceRef: 'qwenResponder.ts requestOnly with no identity; teacher/teacher.ts keepExample (prepare: false)' }, async () => {
  const L = launcher(), local = makeLocal(L);   // never prepared: no identity
  const k = keeper();
  const row = await keepExample({ text: ASKED, context: ctxFor(), model: 'm', reference: { text: ANSWER, tool: null }, student: 'local', by: 'realtime', seat: { seat: local, tools: null, rule: toolRuleFor('W0') } }, k.deps);
  assert.ok(row, 'the row is kept without readying the model'); assert.equal(L.seen.fetches, 0, 'and the launcher is not asked anything');
});

/* ── T2: the local habit reaches only the local seat's request body ── */
await provesAsync({ ...C, id: 'v6889.s8.t2.the_local_seats_real_request_body_carries_the_local_habit_line_and_the_private_clouds_does_not', sourceRef: 'qwenResponder.ts (pccHabits: habits.pcc for the private cloud, habits.local for the local seat); sleep.mjs routerExtras' }, async () => {
  const L = launcher(), local = makeLocal(L), pcc = makePcc(L);
  await local.prepare!(new AbortController().signal); await pcc.prepare!(new AbortController().signal);
  await local.respond(ASKED, ctxFor()); await pcc.respond(ASKED, ctxFor());
  assert.equal(L.seen.local.length, 1); assert.equal(L.seen.pcc.length, 1);
  const ls = sysOf(L.seen.local[0]!.messages), ps = sysOf(L.seen.pcc[0]!.messages);
  assert.ok(ls.includes('LOCAL-line') && ls.includes('D-line'), 'the local seat reads the local line'); assert.ok(!ls.includes('PCC-line'));
  assert.ok(ps.includes('PCC-line') && ps.includes('D-line'), 'the private cloud reads its own'); assert.ok(!ps.includes('LOCAL-line'), 'never the local one');
  assert.equal(ls.split('LOCAL-line').length - 1, 1, 'once');
  // the paid brain reads habits.deep only: neither line
  setLearnedForTests({ lessons: null, fit: null, habits: { ...HABITS, local: '', pcc: '' } });
  const L2 = launcher(), quiet = makeLocal(L2); await quiet.prepare!(new AbortController().signal); await quiet.respond(ASKED, ctxFor());
  assert.ok(!sysOf(L2.seen.local[0]!.messages).includes('LOCAL-line'), 'no local line learned: none sent');
  setLearnedForTests({ lessons: null, fit: null, habits: HABITS });
});

/* ── T4: a realtime turn becomes a row ── */
const rec = (id: string, o: Record<string, unknown> = {}) => ({ turnId: `r-${id}`, askedTurnId: `a-${id}`, sessionId: 'rt-1', at: T0 + Number(id) * MIN, mode: 'xai-realtime', text: { prompt: `his words ${id}`, response: `her heard reply ${id}` }, outcome: { delivery: 'heard' }, route: {}, ...o }) as never;
/** the teacher's seat; the local responder is readied first (the model on this Mac is up), so only its dry request is in question here. */
async function seatOf(L: ReturnType<typeof launcher>, localSeated: boolean, ready = true): Promise<TeacherSeat> {
  const pcc = makePcc(L), local = makeLocal(L);
  if (ready) await local.prepare!(new AbortController().signal);
  return { pcc, paid: pcc, toolsFor: () => null, local, localRule: () => toolRuleFor('W0'), localSeated: () => localSeated };
}
await provesAsync({ ...C, id: 'v6889.s8.t4.a_realtime_turn_heard_in_full_is_a_row_by_realtime_with_the_earlier_exchanges_and_a_cancelled_one_is_not', sourceRef: 'teacher/realtime.ts keepRealtimeTurn, studentFor, historyOfExchanges' }, async () => {
  stopRealtimeExamplesForTests();
  assert.ok(['xai-realtime', 'gemini-live-free', 'gemini-live-paid'].every(m => REALTIME_MODES.has(m)));
  const L = launcher(), k = keeper(), seat = await seatOf(L, false);
  const keep = (r: unknown, s: TeacherSeat | null = seat) => keepRealtimeTurn(r as never, { ...k.deps, seat: s });
  assert.equal(await keep(rec('1')), true, 'first realtime turn');
  assert.equal(k.rows.length, 1);
  const a = k.rows[0]!;
  assert.equal(a.by, 'realtime'); assert.equal((a.student ?? 'pcc'), 'pcc'); assert.equal(a.askedTurnId, 'a-1'); assert.equal(a.sessionId, 'rt-1'); assert.equal(a.model, 'xai-realtime');
  assert.deepEqual(a.reference, { text: 'her heard reply 1', tool: null }); assert.equal(String((a.request.messages as any[]).at(-1).content).endsWith('his words 1'), true);
  assert.equal(JSON.stringify(a.request.messages).includes('her heard reply 1'), false, 'no earlier exchange yet');
  // the second turn carries the first as history
  assert.equal(await keep(rec('2')), true, 'second realtime turn');
  const b = k.rows[1]!;
  assert.ok(JSON.stringify(b.request.messages).includes('his words 1') && JSON.stringify(b.request.messages).includes('her heard reply 1'), 'the earlier exchange is the history');
  // not kept: cancelled, interrupted, text-only (undelivered), replay, restricted, no words, not a realtime mode
  const n0 = k.rows.length;
  for (const [id, o] of [['3', { outcome: { delivery: 'cancelled' } }], ['4', { outcome: { delivery: 'interrupted' } }], ['5', { outcome: { delivery: 'text-only' } }], ['6', { replay: true }],
    ['7', { restricted: ['mail'] }], ['8', { text: { prompt: '  ', response: 'x' } }], ['9', { text: { prompt: 'x', response: '' } }], ['10', { mode: 'qwen-apple' }]] as Array<[string, Record<string, unknown>]>)
    assert.equal(await keep(rec(id, o)), false, id);
  assert.equal(k.rows.length, n0, 'nothing more was kept');
  assert.equal(await keep(rec('11'), null), false, 'no teacher seat registered: no row');
  // a cancelled reply is not part of the next turn's history
  assert.equal(await keep(rec('12')), true, 'twelfth');
  const c = JSON.stringify(k.rows.at(-1)!.request.messages);
  assert.ok(!c.includes('his words 3') && !c.includes('his words 4'), 'a cancelled or interrupted exchange is never history');
  // history is at most four earlier exchanges
  for (const id of ['13', '14', '15', '16']) await keep(rec(id));
  const d = JSON.stringify(k.rows.at(-1)!.request.messages);
  assert.ok(!d.includes('his words 1"') && d.includes('his words 15'), 'only the last four');
  assert.equal(L.seen.fetches > 0 ? L.seen.pcc.length : 0, 0, 'nothing was sent as a reply request');
  // with the local seat seated the student is the local one and its worker is never asked
  stopRealtimeExamplesForTests();
  const L2 = launcher(), k2 = keeper(), localSeat = await seatOf(L2, true);
  assert.equal(await keepRealtimeTurn(rec('1', { sessionId: 'rt-2' }) as never, { ...k2.deps, seat: localSeat }), true);
  assert.equal(k2.rows[0]!.student, 'local'); assert.equal(k2.rows[0]!.by, 'realtime'); assert.equal(L2.seen.local.length, 0, 'the local worker is never asked for a reply');
  assert.deepEqual(historyOfExchanges([{ prompt: 'p', response: 'r' }]).map(t => (t as any).role), ['user', 'assistant']);
  stopRealtimeExamplesForTests();
});

/* ── T5: a star ── */
const convo = (): TaiTurnV1[] => { const t = (id: string, role: string, text: string, o: Record<string, unknown> = {}) => ({ id, role, text, generatedText: role === 'assistant' ? text : undefined, heardText: role === 'assistant' ? text : undefined, status: 'final', startedAt: 1, updatedAt: 1, ...o }) as unknown as TaiTurnV1;
  return [t('u1', 'user', 'first ask'), t('a1', 'assistant', 'first reply'), t('u2', 'user', 'second ask'), t('a2', 'assistant', 'second reply, the good one'), t('u3', 'user', 'third ask'), t('a3', 'assistant', 'third reply', { restricted: ['mail'] })]; };
await provesAsync({ ...C, id: 'v6889.s8.t5.a_star_keeps_a_row_by_favorite_for_the_free_student_a_local_reply_teaches_the_private_cloud_and_unstar_forgets_it', sourceRef: 'teacher/realtime.ts starReply, unstarReply; teacher/favorites.ts toggleFavorite, saidByOf' }, async () => {
  const turns = convo(), L = launcher(), k = keeper();
  assert.equal(await starReply({ sessionId: 's-star', turns, replyId: 'a2', saidBy: 'realtime', seat: await seatOf(L, false), ...k.deps }), true);
  const r = k.rows[0]!;
  assert.equal(r.by, 'favorite'); assert.equal(r.favorite, true); assert.equal((r.student ?? 'pcc'), 'pcc'); assert.equal(r.askedTurnId, 'u2'); assert.equal(r.sessionId, 's-star');
  assert.deepEqual(r.reference, { text: 'second reply, the good one', tool: null });
  assert.ok(JSON.stringify(r.request.messages).includes('first ask') && JSON.stringify(r.request.messages).includes('first reply'), 'the exchange before it is the history');
  // with the local seat seated, the free student is the local one
  const kl = keeper(); await starReply({ sessionId: 's-star', turns, replyId: 'a2', saidBy: 'paid', seat: await seatOf(launcher(), true), ...kl.deps });
  assert.equal(kl.rows[0]!.student, 'local');
  // a star on the local seat's own reply teaches the other student (the private cloud)
  const ks = keeper(); await starReply({ sessionId: 's-star', turns, replyId: 'a2', saidBy: 'local', seat: await seatOf(launcher(), true), ...ks.deps });
  assert.equal((ks.rows[0]!.student ?? 'pcc'), 'pcc', 'a local reply teaches the private cloud');
  // nothing kept for a restricted reply, the first turn (nothing earlier is fine), a missing reply or no seat
  const kn = keeper();
  assert.equal(await starReply({ sessionId: 's', turns, replyId: 'a3', seat: await seatOf(launcher(), false), ...kn.deps }), false, 'a reply that read a restricted source');
  assert.equal(await starReply({ sessionId: 's', turns, replyId: 'nope', seat: await seatOf(launcher(), false), ...kn.deps }), false);
  assert.equal(await starReply({ sessionId: 's', turns, replyId: 'u1', seat: await seatOf(launcher(), false), ...kn.deps }), false, 'a user turn is not a reply');
  assert.equal(await starReply({ sessionId: 's', turns, replyId: 'a2', seat: null, ...kn.deps }), false);
  assert.equal(kn.rows.length, 0);
  // unstar asks the launcher to forget the turn he asked
  const forgot: string[] = [];
  assert.equal(await unstarReply({ turns, replyId: 'a2' }, (async (id: string) => { forgot.push(id); return { ok: true, removed: 1 }; }) as never), true); assert.deepEqual(forgot, ['u2']);
  assert.equal(await unstarReply({ turns, replyId: 'a2' }, (async () => ({ ok: true, removed: 0 })) as never), false);
  assert.equal(await unstarReply({ turns, replyId: 'a2' }, (async () => { throw new Error('offline'); }) as never), false);
  assert.equal(await unstarReply({ turns, replyId: 'u1' }), false, 'a reply with nothing asked before it');
  // saidByOf from the record's route
  assert.equal(saidByOf({ route: { deepBrain: 'qwen' } } as never), 'local'); assert.equal(saidByOf({ route: { deepBrain: 'pcc' } } as never), 'pcc'); assert.equal(saidByOf({ route: { deepBrain: 'paid' } } as never), 'paid');
  assert.equal(saidByOf({} as never), 'other'); assert.equal(saidByOf({ route: { deepBrain: 'qwen' } } as never, 'xai-realtime'), 'realtime', 'a realtime mode wins');
  // toggleFavorite: on only once kept; off removes
  resetFavoritesForTests();
  const stars: string[] = [], unstars: string[] = [];
  const deps = { star: (async (o: { replyId: string }) => { stars.push(o.replyId); return o.replyId !== 'a3'; }) as never, unstar: (async (o: { replyId: string }) => { unstars.push(o.replyId); return true; }) as never };
  assert.equal(await toggleFavorite({ sessionId: 's', turns, replyId: 'a3' }, deps), false); assert.equal(isFavorite('a3'), false, 'not kept: the star is not pressed');
  assert.equal(await toggleFavorite({ sessionId: 's', turns, replyId: 'a2' }, deps), true); assert.equal(isFavorite('a2'), true);
  assert.equal(await toggleFavorite({ sessionId: 's', turns, replyId: 'a2' }, deps), false); assert.equal(isFavorite('a2'), false); assert.deepEqual(unstars, ['a2']);
  assert.equal(await toggleFavorite({ sessionId: 's', turns, replyId: 'a2' }, { ...deps, star: (async () => { throw new Error('x'); }) as never }), false, 'a failing keep is not a star');
  resetFavoritesForTests();
});

/* ── T6: teach her for the seat in use ── */
const run = (startedAt: number, o: Record<string, unknown> = {}) => ({ suiteId: REPLAY_SUITE, event: 'replay-run', state: 'finished', metrics: { startedAt, endedAt: startedAt + 10 * MIN, ...(o.metrics as object ?? {}) }, ...Object.fromEntries(Object.entries(o).filter(([k]) => k !== 'metrics')) });
const turnOf = (id: string) => REPLAY_TURNS.find(t => t.id === id)!;
const miss = (id: string, at: number, deepBrain: string, tag = id) => ({ at, sessionId: `sess-${tag}`, askedTurnId: `asked-${tag}`, text: { prompt: turnOf(id).text, response: 'Made-up reply.' }, route: { intent: 'chat', deepBrain } }) as never;
const START = T0 + 5 * 60 * MIN;
proves({ ...C, id: 'v6889.s8.t6.replayMissCases_picks_the_local_seats_misses_for_qwen_and_the_private_clouds_by_default', sourceRef: 'teacher/lesson.ts replayMissCases (brain)' }, () => {
  const records = [miss('a1', START + MIN, 'pcc', 'pcc1'), miss('a1', START + 2 * MIN, 'qwen', 'qwen1')];   // both miss (no "TIA"), by different seats
  const ids = (cs: LessonCase[]) => cs.map(c => c.askedTurnId);
  assert.deepEqual(ids(replayMissCases([run(START)] as never, records)), ['asked-pcc1'], 'default: the private cloud\'s');
  assert.deepEqual(ids(replayMissCases([run(START)] as never, records, 'pcc')), ['asked-pcc1']);
  const q = ids(replayMissCases([run(START)] as never, records, 'qwen'));
  assert.deepEqual(q, ['asked-qwen1'], 'only the local seat\'s miss, not the private cloud\'s');
  assert.deepEqual(replayMissCases([run(START)] as never, [miss('a1', START + MIN, 'pcc')], 'qwen'), [], 'no local miss: nothing');
});
await provesAsync({ ...C, id: 'v6889.s8.t6.lessonCases_for_the_local_student_asks_the_launcher_for_brain_qwen_and_the_line_names_the_model_on_this_mac', sourceRef: 'teacher/lesson.ts lessonCases (student), lessonLine (student)' }, async () => {
  const urls: string[] = [];
  const f = (async (url: string) => { urls.push(String(url)); return { ok: true, json: async () => ({ cases: [] }) } as Response; }) as unknown as typeof fetch;
  const runs = async () => ({ runs: [run(START)] as never }), turns = async () => ({ turns: [miss('a1', START + MIN, 'qwen', 'qwen1'), miss('a1', START + 2 * MIN, 'pcc', 'pcc1')] as never });
  const local = await lessonCases({ fetch: f, runs, turns, student: 'local' });
  assert.equal(urls[0], '/launcher/tai/sleep/teacher-cases?limit=10&brain=qwen'); assert.ok(local.length === 1 && local[0]!.askedTurnId === 'asked-qwen1', 'the local seat\'s miss only');
  const pcc = await lessonCases({ fetch: f, runs, turns, student: 'pcc' });
  assert.equal(urls[1], '/launcher/tai/sleep/teacher-cases?limit=10&brain=pcc'); assert.deepEqual(pcc.map(c => c.askedTurnId), ['asked-pcc1']);
  // with no student named it follows the registered seat
  setTeacherSeat(await seatOf(launcher(), true)); await lessonCases({ fetch: f, runs, turns }); assert.ok(urls[2]!.endsWith('brain=qwen'), 'the local seat is seated');
  setTeacherSeat(await seatOf(launcher(), false)); await lessonCases({ fetch: f, runs, turns }); assert.ok(urls[3]!.endsWith('brain=pcc'));
  setTeacherSeat(null);
  assert.match(lessonLine({ cases: 0, model: 'Made Up Model', usd: 0, student: 'local' }), /^Nothing to teach right now: the model on this Mac has no missed replay sentence/);
  assert.match(lessonLine({ cases: 0, model: 'Made Up Model', usd: 0 }), /^Nothing to teach right now: her private cloud has no missed/);
  assert.equal(lessonLine({ cases: 2, model: 'M', usd: 0.5, student: 'local' }), lessonLine({ cases: 2, model: 'M', usd: 0.5 }), 'with cases the line is the same');
});
await provesAsync({ ...C, id: 'v6889.s8.t6.runLesson_with_the_local_seat_seated_keeps_the_local_students_request_built_dry_and_never_loads_it', sourceRef: 'teacher/lesson.ts runLesson (local)' }, async () => {
  const L = launcher(), seen = { paidAsked: 0 };
  const paid = { source: 'paid', label: 'p', streaming: true, model: { requested: 'p', resolved: 'p' }, prepare: async () => {}, respond: async () => { seen.paidAsked++; return 'Paid lesson answer.'; } } as unknown as TaiResponder;
  const pcc = makePcc(L), local = makeLocal(L); await local.prepare!(new AbortController().signal);
  const mk = (seated: boolean): TeacherSeat => ({ pcc, paid, toolsFor: () => null, local, localRule: () => toolRuleFor('W0'), localSeated: () => seated });
  const cases: LessonCase[] = [{ askedTurnId: 'lu0', sessionId: 'ls0', at: T0, intent: 'chat', prompt: 'Lesson ask', response: 'Her own answer', tool: null, history: [{ prompt: 'before ask', response: 'before answer' }], from: 'week' }];
  const rows: TeacherRowIn[] = [];
  resetPaidBrainForTests(); setPaidKeysForTests(() => 'made-up-key'); setPaidChoice(draftFor('anthropic'));
  const o = (seat: TeacherSeat) => ({ seat, keep: async (r: TeacherRowIn) => { rows.push(r); return { ok: true }; }, now: () => T0 });
  try {
    await runLesson(cases, o(mk(true)));
    assert.equal(rows.length, 1, JSON.stringify(rows)); assert.equal(rows[0]!.student, 'local'); assert.equal(rows[0]!.by, 'lesson'); assert.equal(rows[0]!.askedFor, true);
    assert.ok(sysOf(rows[0]!.request.messages as never).includes('LOCAL-line'), 'the local responder\'s own request');
    assert.deepEqual(rows[0]!.free, { text: 'Her own answer', tool: null }); assert.deepEqual(rows[0]!.reference, { text: 'Paid lesson answer.', tool: null });
    assert.equal(L.seen.local.length, 0, 'the local worker was never asked');
    rows.length = 0; await runLesson(cases, o(mk(false)));
    assert.equal(rows.length, 1); assert.ok((rows[0]!.student ?? 'pcc') === 'pcc'); assert.ok(sysOf(rows[0]!.request.messages as never).includes('PCC-line'));
  } finally { setPaidChoice(null); resetPaidBrainForTests(); }
});

finishEvidenceSuite('v6.8.8.9 s8 Gate T: the teacher for the brain on this Mac, at the engines\' seams');
