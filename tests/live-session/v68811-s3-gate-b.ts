// v6.8.8.11 session 3, Gate B: one transcript, one projection per deep brain. Claims about what a brain is sent are proven on the request body its
// engine's seam receives (house rule 22).
// Real here: context/budget.ts, turn/deepHistory.ts, createHybridBrain, createDeepSeat and four real createQwenResponder instances (local, private
// cloud, Cloud Pro, paid), the seat settings (saveDeepBrain, the paid card, his Paid brain permission), scripts/locai-pcc-service.mjs cleanMessages.
// Stand-ins: the local launcher and the private cloud's routes, the paid engine, the "TAI Cloud Pro" shortcut, Apple (its summary), the router,
// made-up words and a made-up key. No network, no model, no date. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { historyBudgetCharsFor, requestLimitsFor, compactsFrom, contextWindow, sliceChars, sliceTokens, packContext, COMPACTION_FROM_CHARS, COMPACTION_SHARE, QWEN_CONTEXT_TOKENS } from '../../src/utils/tai/context/budget';
import { qwenHistory, messageChars, conversationChars, QWEN_HISTORY_BUDGET_CHARS } from '../../src/utils/tai/turn/deepHistory';
import { createHybridBrain, ASSIST_COMPACTION, ASSIST_REUSE_MAX_UNCOVERED } from '../../src/utils/tai/brains/hybridBrain';
import { createDeepSeat, saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { createQwenResponder, PCC_IDENTITY } from '../../src/utils/tai/qwenResponder';
import { CLOUD_PRO_IDENTITY } from '../../src/utils/tai/brains/cloudPro';
import { paidReadiness, paidName, paidIdentity, paidModelOf, PAID_DEFAULT_MODEL, selectPaidCard, paidChoice, setPaidKeysForTests, resetPaidBrainForTests } from '../../src/utils/tai/brains/paidBrain';
import { setPaidChoice } from '../../src/utils/tai/brains/paidChoice';
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
import { PCC_PROMPT_BUDGET_CHARS, cleanMessages } from '../../scripts/locai-pcc-service.mjs';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
globalThis.fetch = (async () => new Response('{}', { status: 404 })) as typeof fetch;

/* ───────── the one table ───────── */
proves({ ...C, id: 'v68811.s3.b.each_route_has_its_window_history_request_and_compaction_numbers', sourceRef: 'context/budget.ts contextWindow, historyBudgetCharsFor, requestLimitsFor, compactsFrom' }, () => {
  assert.equal(QWEN_CONTEXT_TOKENS, 16384);
  assert.deepEqual(contextWindow('qwen'), { route: 'qwen', tokens: 16384, basis: 'configured' });
  assert.equal(contextWindow('apple').route, 'apple'); assert.equal(contextWindow('apple').tokens, 4096, 'nothing reported: the fallback, as before');
  assert.deepEqual(contextWindow('pcc'), { route: 'pcc', tokens: 32_000, basis: 'configured' });
  assert.deepEqual(contextWindow('paid'), { route: 'paid', tokens: 64_000, basis: 'configured' });
  assert.deepEqual((['qwen', 'pcc', 'paid'] as const).map(historyBudgetCharsFor), [7371, 24_000, 60_000]);
  assert.equal(historyBudgetCharsFor('qwen'), QWEN_HISTORY_BUDGET_CHARS); assert.equal(historyBudgetCharsFor('apple'), sliceChars('apple', 'history'));
  assert.deepEqual(requestLimitsFor('qwen'), { maxMessages: 64, maxBytes: 230 * 1024 });
  assert.deepEqual(requestLimitsFor('apple'), requestLimitsFor('qwen'));
  assert.deepEqual(requestLimitsFor('pcc'), { maxMessages: 80, maxBytes: 256 * 1024 });
  assert.deepEqual(requestLimitsFor('paid'), { maxMessages: 160, maxBytes: 384 * 1024 });
  assert.deepEqual([COMPACTION_FROM_CHARS, COMPACTION_SHARE, ASSIST_COMPACTION.minChars], [6000, 0.85, 6000]);
  assert.deepEqual((['qwen', 'apple', 'pcc', 'paid'] as const).map(compactsFrom), [6000, 6000, 20_400, 51_000]);
  for (const route of ['qwen', 'apple', 'pcc', 'paid'] as const) {
    const slice = packContext({ route, instructions: 'i', message: 'm' }).manifest.slices.history;
    assert.equal(slice.budget, sliceTokens(contextWindow(route), 'history'), route);
    assert.equal(slice.budget * 3, historyBudgetCharsFor(route), `${route}: the manifest's history slice is the history budget`);
  }
});

proves({ ...C, id: 'v68811.s3.b.the_private_clouds_bounds_fit_its_service', sourceRef: 'scripts/locai-pcc-service.mjs cleanMessages, PCC_PROMPT_BUDGET_CHARS' }, () => {
  const msgs = (n: number) => Array.from({ length: n }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: 'x' }));
  assert.ok(cleanMessages(msgs(requestLimitsFor('pcc').maxMessages)), 'the most LocAI sends is taken');
  assert.equal(cleanMessages(msgs(requestLimitsFor('pcc').maxMessages + 1)), null, 'one more is not');
  assert.equal(PCC_PROMPT_BUDGET_CHARS, 64_000);
  assert.ok(historyBudgetCharsFor('pcc') < PCC_PROMPT_BUDGET_CHARS);
  assert.ok(contextWindow('pcc').tokens * 3 > PCC_PROMPT_BUDGET_CHARS, 'the window is planned around the service\'s own character bound');
});

/* ───────── the conversation ───────── */
const userTurn = (i: number, text: string, extra: Record<string, unknown> = {}) => ({ id: `u${i}`, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: i + 1, updatedAt: i + 1, revisions: 0, ...extra }) as unknown as TaiTurnV1;
const herTurn = (i: number, text: string, extra: Record<string, unknown> = {}) => ({ id: `a${i}`, role: 'assistant', responseId: `r${i}`, source: 'qwen-local', generatedText: text, heardText: text, heardBasis: 'text-shown', delivery: 'delivered', status: 'final', route: {}, startedAt: i + 1, updatedAt: i + 1, ...extra }) as unknown as TaiTurnV1;
const tag = (i: number) => `[T${String(i).padStart(3, '0')}]`;
const words = (i: number, chars: number) => `${tag(i)} ${'made-up words '.repeat(Math.ceil(chars / 14))}`.slice(0, chars);
/** n turns, his and hers in turn, each `chars` long. */
const talk = (n: number, chars: number): TaiTurnV1[] => Array.from({ length: n }, (_, i) => (i % 2 ? herTurn(i, words(i, chars)) : userTurn(i, words(i, chars))));
const textOf = (t: TaiTurnV1) => (t.role === 'user' ? t.text : t.generatedText);
const LONG = talk(30, 834);   // ~25,000 characters

proves({ ...C, id: 'v68811.s3.b.qwen_history_takes_its_budget_and_keeps_the_local_one_by_default', sourceRef: 'turn/deepHistory.ts qwenHistory(budgetChars), conversationChars' }, () => {
  assert.equal(conversationChars(LONG), 30 * 834);
  const before = structuredClone(LONG);
  const d = qwenHistory(LONG, undefined, null), e = qwenHistory(LONG, undefined, null, null, QWEN_HISTORY_BUDGET_CHARS);
  assert.deepEqual(d, e, 'the default is the local budget');
  assert.ok(d.messages.reduce((n, m) => n + messageChars(m), 0) <= 7371); assert.ok(d.dropped > 0);
  for (const [budget, whole] of [[24_000, false], [60_000, true]] as const) {
    const h = qwenHistory(LONG, undefined, null, null, budget);
    assert.ok(h.messages.reduce((n, m) => n + messageChars(m), 0) <= budget);
    assert.equal(h.dropped === 0, whole, `${budget}`); assert.equal(h.messages.at(-1)!.content, textOf(LONG.at(-1)!));
  }
  assert.deepEqual(LONG, before, 'the transcript is not touched');
});

/* ───────── the stand-ins at each engine's seam ───────── */
type Msg = { role: string; content: string };
type Body = { requestId: string; messages: Msg[] };
type Brain = 'local' | 'pcc' | 'cloudPro' | 'paid';
const LOCAL_ID = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', configSha256: 'a'.repeat(64), contextTokens: 16384, fixture: false };
const SUMMARY_HEAD = 'Earlier in this conversation (a summary prepared by Apple Intelligence';
const ndjson = (requestId: string, identity: unknown) => new Response([{ type: 'started', identity }, { type: 'text', text: 'Fine.' }, { type: 'completed' }].map(p => JSON.stringify({ requestId, ...p })).join('\n') + '\n', { status: 200 });

interface Rig {
  sent: Array<{ brain: Brain; body: Body }>; summaries: string[]; holdSummaries: boolean; limitedUntil: number | null; paidFails: boolean;
  turn(history: TaiTurnV1[], text?: string): Promise<{ brain: Brain; body: Body; all: Brain[]; routes: Array<Record<string, any>>; receipt: Record<string, any> | undefined }>;
  close(): Promise<void>;
}
const settle = async () => { for (let i = 0; i < 4; i++) await new Promise<void>(r => setImmediate(r)); };
function reset() {
  localStorage.clear(); resetPaidBrainForTests(); setPaidKeysForTests(() => 'made-up-key'); saveDeepBrain('pcc');
}
const usePaid = () => { saveDeepBrain('pcc'); setPaidBrainAllowed(true); const m = paidModelOf(PAID_DEFAULT_MODEL)!; setPaidChoice({ model: m.id, level: m.defaultLevel, maxOutput: 2048 }); assert.ok(paidChoice()); };
const useLocal = () => { selectPaidCard(false); saveDeepBrain('qwen'); };
const usePcc = () => { selectPaidCard(false); saveDeepBrain('pcc'); };

async function rig(): Promise<Rig> {
  const sent: Rig['sent'] = [], summaries: string[] = [];
  const state = { holdSummaries: false, limitedUntil: null as number | null, paidFails: false };
  const local = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    if (path.endsWith('/status')) return Response.json({ state: 'ready', configured: { pythonExists: true, modelExists: true, profileKnown: true }, health: { identity: LOCAL_ID } });
    if (path === '/launcher/tai/local/generate') { const body = JSON.parse(String(init!.body)) as Body; sent.push({ brain: 'local', body }); return ndjson(body.requestId, LOCAL_ID); }
    return Response.json({ ok: true, remembered: true });
  }) as typeof fetch;
  const pccFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    if (path.endsWith('/status')) return Response.json({ state: 'ready', pccCheck: { available: true } });
    if (path === '/launcher/tai/pcc/generate') { const body = JSON.parse(String(init!.body)) as Body; sent.push({ brain: 'pcc', body }); return ndjson(body.requestId, PCC_IDENTITY); }
    return Response.json({ ok: true });
  }) as typeof fetch;
  const model = paidModelOf(PAID_DEFAULT_MODEL)!;
  const qwen = createQwenResponder({ fetchImpl: local, pollMs: 1 });
  const pcc = createQwenResponder({ fetchImpl: pccFetch, transport: 'pcc', pollMs: 1 });
  const cloudPro = createQwenResponder({ fetchImpl: pccFetch, transport: 'cloud-pro', pollMs: 1, cloudPro: { readiness: async () => ({ ready: true }) as never,
    generate: async body => { sent.push({ brain: 'cloudPro', body: body as Body }); return ndjson(body.requestId, CLOUD_PRO_IDENTITY); } } });
  const paid = createQwenResponder({ fetchImpl: (async () => assert.fail('the paid brain asks no launcher')) as never, transport: 'paid', pollMs: 1,
    paid: { readiness: paidReadiness, generate: (async (body: Body) => { sent.push({ brain: 'paid', body }); if (state.paidFails) throw new Error('made-up paid failure'); return ndjson(body.requestId, paidIdentity(model)); }) as never } });
  const seat = createDeepSeat({ pcc, qwen, cloudPro, paid, paidState: () => { const r = paidReadiness(); return { chosen: !!paidChoice(), name: paidName(), ready: r.ready, ...(r.ready ? {} : { why: r.why }), withheld: null }; },
    preference: () => 'automatic', fallback: () => 'cloud-pro-ask', cloudAllowed: () => true, limit: async () => state.limitedUntil, offer: () => {}, idleStopMs: 3_600_000 });
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], lastReplyRef: () => ({ id: 'r' }), discardReply: () => {}, respond: async () => assert.fail('Apple answers nothing here'),
    summarize: async (transcript: string) => { summaries.push(transcript); if (state.holdSummaries) await new Promise(() => {}); return { summary: `SUMMARY ${summaries.length}: a made-up account of the earlier turns.`, ms: 1 }; } };
  const brain = createHybridBrain({ qwen: seat as never, apple: apple as never, route: async () => ({ decisionId: 'd', answer: 'qwen', tier: 'rules', reason: 'test' }), qwenHeadStart: () => false, decisionHoldMs: 0, lateDecisionCapMs: 0,
    commandFirst: (async () => null) as never, deepFirstReady: async () => true } as never) as unknown as TaiResponder & { prepare(s: AbortSignal): Promise<void>; close(): Promise<void> };
  await brain.prepare(new AbortController().signal);
  let n = 0;
  return Object.assign(state, { sent, summaries,
    async turn(history: TaiTurnV1[], text = 'And what should I try next?') {
      n++; const routes: Array<Record<string, any>> = [], receipts: Array<Record<string, any>> = [], from = sent.length;
      const out = await brain.respond(text, { turnIndex: n, history, currentTurnId: `now-${n}`, sessionId: 'gate-b', origin: 'typed', signal: new AbortController().signal,
        onRoute: (r: Record<string, unknown>) => { routes.push(r); }, onText: () => {}, onReceipt: (r: Record<string, unknown>) => { receipts.push(r); } } as unknown as TaiResponderContext);
      assert.ok(out.includes('Fine.'), out);
      await settle();
      const mine = sent.slice(from); assert.ok(mine.length, 'something was sent');
      return { ...mine.at(-1)!, all: mine.map(s => s.brain), routes, receipt: receipts.at(-1) };
    },
    close: () => brain.close() }) as unknown as Rig;
}
/** The earlier conversation a body carries: everything between the system message and this turn's own message. */
const earlier = (b: Body) => b.messages.slice(b.messages[0]!.role === 'system' ? 1 : 0, -1);
const assistsOf = (routes: Array<Record<string, any>>) => routes.flatMap(r => (r.assists ?? []) as Array<Record<string, any>>);
const verbatim = (b: Body, history: TaiTurnV1[], what: string) => {
  assert.deepEqual(earlier(b).map(m => [m.role, m.content]), history.map(t => [t.role, textOf(t)]), `${what}: every turn as it was said`);
  assert.ok(!JSON.stringify(b).includes(SUMMARY_HEAD), `${what}: no summary`);
};
const noTurnDropped = (receipt: Record<string, any> | undefined, route: string, tokens: number, what: string) => {
  assert.ok(receipt, `${what}: a receipt`); assert.ok(!receipt.historyBudgetDropped, `${what}: ${receipt.historyBudgetDropped}`);
  assert.equal(receipt.contextManifest.route, route, what); assert.equal(receipt.contextManifest.windowTokens, tokens, what);
  assert.equal(receipt.contextManifest.slices.history.budget * 3, historyBudgetCharsFor(route as never), what);
  assert.ok(!receipt.contextManifest.omitted.some((o: { reason: string }) => o.reason === 'history-budget'), what);
};
/** The compact view as a body carries it: the summary first, then the turns it does not cover and the recent ones, as said. */
const compacted = (b: Body, history: TaiTurnV1[], budget: number, what: string) => {
  assert.equal(b.messages[0]!.role, 'system', what);
  const h = earlier(b); assert.ok(h[0]!.content.startsWith(SUMMARY_HEAD), `${what}: the summary first: ${h[0]!.content.slice(0, 80)}`);
  const rest = h.slice(1); assert.ok(rest.length >= ASSIST_COMPACTION.keepRecent && rest.length < history.length, what);
  assert.deepEqual(rest.map(m => m.content), history.slice(-rest.length).map(textOf), `${what}: the newest turns as said`);
  assert.ok(h.reduce((n, m) => n + messageChars(m as never), 0) <= budget, `${what}: within ${budget}`);
};
/** A conversation whose summary has caught up with it (Apple's input holds 20,000 characters at a time). */
async function caughtUp(r: Rig, history: TaiTurnV1[]) { await r.turn(history); await r.turn(history); await r.turn(history); }

await provesAsync({ ...C, evidence: 'provider-request-shape', id: 'v68811.s3.b.thirty_turns_stay_whole_for_the_paid_brain_are_projected_for_the_local_model_and_come_back_whole', sourceRef: 'hybridBrain.ts assisted (historyViews); qwenResponder.ts respond (budgetRoute, packContext); deepHistory.ts qwenHistory' }, async () => {
  reset(); const r = await rig(), history = structuredClone(LONG), canonical = structuredClone(LONG);
  try {
    usePaid();
    for (let i = 0; i < 3; i++) {
      const t = await r.turn(history);
      assert.equal(t.brain, 'paid'); verbatim(t.body, history, `paid ${i}`); noTurnDropped(t.receipt, 'paid', 64_000, `paid ${i}`);
      assert.deepEqual(assistsOf(t.routes).filter(a => a.reused), [], 'no assist is recorded on a turn that used no summary');
      assert.deepEqual(assistsOf(t.routes), [], 'nor a summary being made: the paid window does not need one');
    }
    assert.ok(r.summaries.length >= 1, 'the summary is kept ready under Paid');

    useLocal();
    const local = await r.turn(history);
    assert.equal(local.brain, 'local'); compacted(local.body, history, 7371, 'local');
    assert.equal(local.receipt!.contextManifest.route, 'qwen'); assert.equal(local.receipt!.contextManifest.windowTokens, 16384);
    assert.equal(assistsOf(local.routes).filter(a => a.reused).length, 1, 'recorded once');
    assert.deepEqual(history, canonical, 'the transcript is unchanged');

    usePaid();
    const back = await r.turn(history);
    assert.equal(back.brain, 'paid'); verbatim(back.body, history, 'paid again'); noTurnDropped(back.receipt, 'paid', 64_000, 'paid again'); assert.deepEqual(assistsOf(back.routes), []);

    usePcc();
    const within = history.slice(0, 24);   // ~20,000 characters: under its 20,400
    assert.ok(conversationChars(within) < compactsFrom('pcc'));
    const whole = await r.turn(within);
    assert.equal(whole.brain, 'pcc'); verbatim(whole.body, within, 'private cloud'); noTurnDropped(whole.receipt, 'pcc', 32_000, 'private cloud'); assert.deepEqual(assistsOf(whole.routes), []);
    const over = await r.turn(history);
    assert.equal(over.brain, 'pcc'); compacted(over.body, history, 24_000, 'private cloud, past its own 85%'); assert.equal(over.receipt!.contextManifest.route, 'pcc');
    assert.deepEqual(history, canonical);
  } finally { await r.close(); reset(); }
});

await provesAsync({ ...C, id: 'v68811.s3.b.under_paid_the_summary_is_asked_for_from_6000_characters_and_not_before', sourceRef: 'hybridBrain.ts assisted (ASSIST_COMPACTION.minChars)' }, async () => {
  reset(); const r = await rig();
  try {
    usePaid();
    const under = talk(8, 700); const a = await r.turn(under);
    assert.equal(r.summaries.length, 0, `${conversationChars(under)} characters: none`); verbatim(a.body, under, 'under');
    const at = talk(8, 750); const b = await r.turn(at);
    assert.equal(r.summaries.length, 1, `${conversationChars(at)} characters: asked`); verbatim(b.body, at, 'still whole'); assert.deepEqual(assistsOf(b.routes), []);
  } finally { await r.close(); reset(); }
});

await provesAsync({ ...C, evidence: 'provider-request-shape', id: 'v68811.s3.b.a_turn_that_falls_from_the_paid_brain_to_the_local_model_or_cloud_pro_carries_that_brains_view', sourceRef: 'deepSeat.ts chart; qwenResponder.ts context.historyViews' }, async () => {
  reset(); let r = await rig();
  try {
    usePaid(); await caughtUp(r, LONG);
    r.paidFails = true; saveDeepBrain('qwen');   // the card stays chosen; the setting behind it is the model on this Mac
    const local = await r.turn(LONG);
    assert.deepEqual(local.all, ['paid', 'local']); assert.equal(earlier(r.sent.at(-2)!.body).length, 30, 'the paid brain was sent the whole');
    compacted(local.body, LONG, 7371, 'fell to the local model'); assert.equal(assistsOf(local.routes).filter(a => a.reused).length, 1);
    await r.close();

    reset(); r = await rig(); usePaid(); await caughtUp(r, LONG);
    r.paidFails = true; r.limitedUntil = 4_102_444_800_000;
    const pro = await r.turn(LONG);
    assert.deepEqual(pro.all, ['paid', 'cloudPro']); assert.equal(pro.brain, 'cloudPro');
    compacted(pro.body, LONG, 24_000, 'fell to Cloud Pro'); assert.equal(assistsOf(pro.routes).filter(a => a.reused).length, 1, 'the summary it used is recorded');
    const short = LONG.slice(0, 20);
    const whole = await r.turn(short);
    assert.equal(whole.brain, 'cloudPro'); verbatim(whole.body, short, 'Cloud Pro under its own threshold'); assert.deepEqual(assistsOf(whole.routes), []);
  } finally { await r.close(); reset(); }
});

await provesAsync({ ...C, evidence: 'provider-request-shape', id: 'v68811.s3.b.a_restricted_mail_turn_stays_restricted_inside_the_summary', sourceRef: 'hybridBrain.ts assisted (summaryTurn restrictedSources); sourcePolicy.ts cloudSafeHistory' }, async () => {
  reset(); const r = await rig();
  try {
    const history = talk(30, 1800);   // over the paid brain's 51,000 as well
    history[2] = userTurn(2, `[T002] Read my mail: the made-up gate code is ZEBRA-42. ${'x '.repeat(800)}`, { restrictedSources: ['mail'] });
    assert.ok(conversationChars(history) >= compactsFrom('paid'));
    useLocal(); await caughtUp(r, history); await r.turn(history);
    const local = await r.turn(history);
    assert.equal(local.brain, 'local'); assert.ok(earlier(local.body)[0]!.content.startsWith(SUMMARY_HEAD), 'the model on this Mac is sent it');
    usePaid();
    const paid = await r.turn(history);
    assert.equal(paid.brain, 'paid');
    const text = JSON.stringify(paid.body);
    assert.ok(!text.includes(SUMMARY_HEAD), 'the summary that stands for a mail turn does not leave'); assert.ok(!text.includes('ZEBRA-42'));
    assert.ok(paid.routes.some(x => x.paidSent?.withheld.includes('mail') && x.paidSent.turnsLeftOut >= 1), 'and the record says so');
  } finally { await r.close(); reset(); }
});

await provesAsync({ ...C, evidence: 'provider-request-shape', id: 'v68811.s3.b.more_than_64_messages_reach_the_paid_brain_and_at_most_80_the_private_cloud', sourceRef: 'context/budget.ts requestLimitsFor; qwenResponder.ts trim loop' }, async () => {
  reset(); const r = await rig(), history = talk(100, 100);
  try {
    assert.ok(conversationChars(history) < compactsFrom('pcc'));
    usePaid(); const paid = await r.turn(history);
    assert.equal(paid.body.messages.length, 102); verbatim(paid.body, history, 'paid');
    usePcc(); const pcc = await r.turn(history);
    assert.ok(pcc.body.messages.length > 64 && pcc.body.messages.length <= 80, `${pcc.body.messages.length}`);
    assert.ok(cleanMessages(pcc.body.messages), 'its service takes it');
    assert.equal(earlier(pcc.body).at(-1)!.content, textOf(history.at(-1)!), 'the newest stay');
    useLocal(); const local = await r.turn(history);
    assert.ok(local.body.messages.length <= 64, `${local.body.messages.length}`);
  } finally { await r.close(); reset(); }
});

await provesAsync({ ...C, evidence: 'provider-request-shape', id: 'v68811.s3.b.a_summary_far_behind_is_still_used_once_the_whole_no_longer_fits_the_local_window', sourceRef: 'hybridBrain.ts assisted (ASSIST_REUSE_MAX_UNCOVERED, historyBudgetCharsFor qwen)' }, async () => {
  reset(); const r = await rig();
  try {
    useLocal();
    const all = talk(24, 600);
    const first = all.slice(0, 11);   // 6,600 characters: the summary covers the older 9
    await r.turn(first); assert.equal(r.summaries.length, 1);
    r.holdSummaries = true;   // no later summary ever arrives
    const fits = [...first, ...talk(17, 100).slice(11)];   // 7,200: 6 turns uncovered, the whole still fits 7,371
    assert.equal(fits.slice(0, -2).length - 9, 6); assert.ok(fits.slice(0, -2).length - 9 > ASSIST_REUSE_MAX_UNCOVERED && conversationChars(fits) <= 7371);
    const a = await r.turn(fits); verbatim(a.body, fits, 'it still fits: the whole');
    const over = all.slice(0, 17);   // 10,200: 6 uncovered, too long
    const b = await r.turn(over); compacted(b.body, over, 7371, 'it no longer fits: the summary, however far behind');
    assert.ok(assistsOf(b.routes).some(x => x.reused && x.uncoveredTurns === 6), JSON.stringify(assistsOf(b.routes)));
  } finally { await r.close(); reset(); }
});

finishEvidenceSuite('v68811-s3-gate-b');
