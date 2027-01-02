// v6.8.8.8 session 10, Track 2, Gate P: "Ask Cloud Pro, …" said or typed, proven on the request body at each engine's seam (house rules 13, 22).
// Real at every layer of the turn path (the rig is v6888-s9a-gate-d.ts's): brains/hybridBrain.ts createHybridBrain (deep brain first),
// brains/deepChoice.ts askedBrainOf, brains/deepSeat.ts createDeepSeat (cloudProFirst, the hand-off), qwenResponder.ts createQwenResponder over
// the private cloud's transport and Cloud Pro's, brains/cloudPro.ts cloudProGenerate (the body it is handed, and the text its shortcut is
// handed), turn/deepTools.ts, hands/events.ts, brains/pccAccount.ts and sessionProtocol.ts reduceTaiSession. The stand-ins obey the real
// gates (rule 22): the launcher's account is its own accountOf over the rows each call logs; the shortcut run refuses what runRefusal
// refuses and anything over SHORTCUT_LIMITS.maxInputChars. Made-up sentences, a fixed made-up clock (never today), no Mac, no model, no network. $0.
// Proves: (a) the asked turn is 1 Cloud Pro call and 0 private-cloud calls, the address taken off, the bridge line in its body, the command
// read never asked, and the next turn is the standing Deep brain's; (b) three other spellings; (c) the hand-off token sends that turn on to
// the private cloud with its tools (token never said, one shortcut run); (d) the missing shortcut says how to add it; (e) "Ask Cloud Pro."
// alone marks the next message; (f) under the standing choice an asked turn is by 'picked'; (g) askedBrainOf by the one name rule; (h) the
// early yes or no is not begun for such a sentence.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { createDeepSeat, saveDeepBrain, CLOUD_PRO_HANDOFF_TOKEN, CLOUD_PRO_BRIDGE_LINE, PCC_HANDOFF_WORK_ID, PCC_HANDOFF_THINKING, CLOUD_PRO_WORK_ID, isHandOff, cloudProCannotLine, loadDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { resetDeepChoiceForTests, askedBrainOf, ASKABLE_BRAINS, askWhatLine } from '../../src/utils/tai/brains/deepChoice';
import { DEEP_BRAIN_LABEL } from '../../src/utils/tai/brains/deepBrainNames';
import { cloudProGenerate, cloudProReadiness, resetCloudProForTests, CLOUD_PRO_SHORTCUT, CLOUD_PRO_RECIPE } from '../../src/utils/tai/brains/cloudPro';
import { paidGenerate, paidReadiness, paidName, draftFor, setPaidChoice, setPaidKeysForTests, resetPaidBrainForTests, type PaidEngines } from '../../src/utils/tai/brains/paidBrain';
import { withheldOf, setPaidMaySee, setAllPaidSight, paidMaySee } from '../../src/utils/tai/brains/paidSight';
import { setPccAccountTransportForTests, resetPccAccountForTests, invalidatePccAccount } from '../../src/utils/tai/brains/pccAccount';
import { createTypedRouter, EARLY_COMMAND_GATE, type Decide, type Facts } from '../../src/utils/tai/router/router';
import { setArrangementForRun } from '../../src/utils/tai/router/intents';
import { createQwenResponder, PCC_IDENTITY } from '../../src/utils/tai/qwenResponder';
// v6.9.1 s1 (rule 19): a deep brain is given the one list (turn/tools.ts spineTools).
import { spineTools, LOOK_UP_RULE } from '../../src/utils/tai/turn/tools';
import { offeredActions } from '../../src/utils/tai/turn/spine';
import { runDeepTool } from '../../src/utils/tai/turn/deepTools';
import type { WindowRead } from '../../src/utils/tai/hands/appHands';
import { runRefusal, SHORTCUT_LIMITS, ShortcutRunError, type ShortcutRunResult, type runShortcut } from '../../src/utils/tai/senses/shortcuts';
import { beginEarly, takeEarly, resetEarlyStartForTests } from '../../src/utils/tai/floor/earlyStart';
import { resetCommandKindsForTests } from '../../src/utils/tai/router/commandRead';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { currentWork } from '../../src/utils/tai/hands/events';
import { newTaiSession, reduceTaiSession, type TaiSessionV1, type TaiSessionEvent, type TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { accountOf } from '../../scripts/locai-pcc-account.mjs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const T0 = Date.UTC(2031, 6, 14, 15, 0, 0);   // a made-up fixed afternoon (never today)
const PRO_ANSWER = 'A gentle cut near 300 Hz on the pads clears room for the voice; then check the bass and the kick do not share a note.';
const PCC_ANSWER = 'A cut near 300 Hz usually helps.';
const PAID_ANSWER = 'The paid brain says: thin out the low mids.';
const Q_PLAIN = 'Why does my mix sound muddy when the pads come in?', Q_TOOL = 'What is twelve times seven?', Q_SCREEN = "What's on the page in front of me?";

/* ── the launcher's account: its own accountOf over the rows each call logs ── */
let now = T0;
const rows: Array<Record<string, unknown>> = [];
const logRow = (r: { ok: boolean; route: 'pcc' | 'cloud-pro'; limit?: boolean; code?: string | null; conversation?: string }) => {
  rows.push({ at: now, ok: r.ok, httpStatus: null, via: r.route === 'cloud-pro' ? 'shortcut' : 'fm-serve', purpose: 'turn', route: r.route, limit: r.ok === false && r.limit === true, ...(r.code ? { code: r.code } : {}), override: false, conversation: r.conversation });
  invalidatePccAccount();
};
setPccAccountTransportForTests((async (url: string) => String(url).endsWith('/tai/pcc/account') ? new Response(JSON.stringify(accountOf(rows, now))) : new Response('{}', { status: 404 })) as unknown as typeof fetch);

/* ── Cloud Pro's seam: the body its generate receives (captured), then the shortcut run with the real gate ── */
const runResult = (o: Partial<ShortcutRunResult>): ShortcutRunResult => ({ name: CLOUD_PRO_SHORTCUT, outcome: 'ok', text: PRO_ANSWER, exitCode: 0, ms: 5, outputBytes: PRO_ANSWER.length, outputKind: 'text', stderr: '', heartbeats: 0, killed: false, receipt: null, ...o });
const proBodies: Array<Record<string, any>> = [];
const runs: Array<{ text: string }> = [];
let proMode: 'answer' | 'quota' = 'answer', proText = PRO_ANSWER;
const run = (async (name: string, text: string | null, opts: Parameters<typeof runShortcut>[2]) => {
  const refused = runRefusal(name, opts.auth, now, text); if (refused) throw new Error(`the run gate refused it: ${refused}`);
  if (text != null && [...text].length > SHORTCUT_LIMITS.maxInputChars) throw new Error('over the shortcut\'s input bound');
  runs.push({ text: text ?? '' });
  if (proMode === 'quota') throw new ShortcutRunError('nonzero-exit', 'The shortcut failed', runResult({ outcome: 'nonzero-exit', text: null, exitCode: 1, stderr: 'Error: daily limit reached' }));
  return runResult({ text: proText, outputBytes: proText.length });
}) as typeof runShortcut;
let listed: string[] = [CLOUD_PRO_SHORTCUT];
const list = async () => ({ names: listed, folderMissing: false, ms: 1 });

/* ── the private cloud's launcher: /status ready; /generate captures the body, the stage's work line, and answers from the script ── */
const bodies: Array<Record<string, any>> = [];
const workAtPcc: Array<{ id: string; caption: string } | null> = [];
let script: Array<'tool' | 'text'> = [];
const nd = (id: string, ...lines: Array<Record<string, unknown>>) => lines.map(l => JSON.stringify({ requestId: id, ...l })).join('\n') + '\n';
const pccFetch = (async (url: string, init?: RequestInit) => {
  if (String(url).endsWith('/status')) return new Response(JSON.stringify({ state: 'ready', pccCheck: { available: true } }));
  const body = JSON.parse(String(init?.body)); bodies.push(body); const w = currentWork(); workAtPcc.push(w ? { id: w.id, caption: w.caption } : null); logRow({ ok: true, route: 'pcc' });
  const next = script.shift() ?? 'text';
  return new Response(next === 'tool' ? nd(body.requestId, { type: 'started', identity: PCC_IDENTITY }, { type: 'tool', id: `call_${bodies.length}`, name: 'calculate', arguments: JSON.stringify({ expression: '12 * 7' }) }, { type: 'completed' })
    : nd(body.requestId, { type: 'started', identity: PCC_IDENTITY }, { type: 'text', text: PCC_ANSWER }, { type: 'completed' }), { status: 200 });
}) as unknown as typeof fetch;

/* ── the paid engine's seam: it captures what it is handed (tools with descriptions) and answers text ── */
const paidRequests: Array<{ tools: Array<{ name: string; description?: string }> }> = [];
const engines: PaidEngines = { claude: (async (_k: string, _t: unknown, opts: { clientTools?: Array<{ name: string; description?: string }> }, onChunk: (t: string) => void) => { paidRequests.push({ tools: (opts.clientTools ?? []).map(t => ({ name: t.name, description: t.description })) }); onChunk(PAID_ANSWER); }) as never };

const commandAsked: string[] = [];
function app(o: { commandFirst?: (text: string) => unknown } = {}) {
  setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
  const pcc = createQwenResponder({ transport: 'pcc', fetchImpl: pccFetch, pollMs: 1 } as never);
  const paid = createQwenResponder({ transport: 'paid', paid: { generate: (body, signal, onReceipt) => paidGenerate(body as never, signal, engines, onReceipt), readiness: paidReadiness } } as never);
  const cloudPro = createQwenResponder({ transport: 'cloud-pro', cloudPro: {
    generate: (body: { requestId: string; messages: Array<{ role: string; content: string }> }, signal?: AbortSignal) => { proBodies.push(JSON.parse(JSON.stringify(body))); return cloudProGenerate(body, signal, { run, log: (ok, limit, code, conversation) => logRow({ ok, route: 'cloud-pro', limit, code, conversation }) }); },
    readiness: () => cloudProReadiness({ fresh: true, list }) } } as never);
  const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async () => { throw new Error('Qwen is never the seat here'); } } as unknown as TaiResponder;
  // host.ts's own tool list for each brain (s9A D3: the paid brain's screen is the desk switch alone)
  const seat = createDeepSeat({ pcc, qwen, paid, cloudPro, setting: () => loadDeepBrain(), tools: () => true, cloudAllowed: () => true, limit: async () => null, fallback: () => 'cloud-pro-ask',
    paidState: (c) => { const r = paidReadiness(); return { chosen: !!paidName(), name: paidName(), ready: r.ready, ...(r.ready ? {} : { why: r.why }), withheld: withheldOf(c.readFrom)?.words ?? null }; },
    cloudProState: () => cloudProReadiness({ fresh: true, list }), toolList: (_c, brain) => spineTools({ screen: brain !== 'paid' || paidMaySee('desk') }) });
  const decide: Decide = (async () => ({ values: {}, ms: 1 })) as unknown as Decide, facts: Facts = (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts;
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => ({ id: 'r' }), discardReply: () => {},
    respond: async () => { throw new Error('Apple is never asked under deep brain first'); } };
  return createHybridBrain({ qwen: seat as never, apple: apple as never, route: createTypedRouter({ decide, facts, rules: async () => ({ rules: [] }) as never, record: () => {} }), hub: null,
    localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0, deepFirstReady: async () => true,
    commandFirst: (async (text: string) => { commandAsked.push(text); return o.commandFirst?.(text) ?? null; }) as never,
    errand: { follows: () => false, revise: async () => null, start: async () => 'unused' }, errandArmed: () => false } as never) as unknown as TaiResponder;
}

type Seen = { reply: string; said: string[]; turn: Extract<TaiTurnV1, { role: 'assistant' }>; route: Record<string, any>; bodies: number; runs: number; pccCalls: number; proCalls: number };
async function converse(a: TaiResponder, says: readonly string[]): Promise<Seen[]> {
  await a.prepare!(new AbortController().signal);
  let s: TaiSessionV1 = newTaiSession({ sessionId: 's-p10', mode: 'qwen-text', at: now });
  const fold = (e: Omit<TaiSessionEvent, 'epoch'>) => { s = reduceTaiSession(s, { ...e, epoch: s.epoch } as TaiSessionEvent); };
  fold({ type: 'session.connected', at: now });
  const out: Seen[] = [];
  for (let n = 0; n < says.length; n++) {
    now += 60_000;
    const b0 = bodies.length, r0 = runs.length, p0 = rows.filter(r => r.route === 'pcc').length, c0 = rows.filter(r => r.route === 'cloud-pro').length, said: string[] = [];
    const turnId = `u${n + 1}`, responseId = `r${n + 1}`;
    fold({ type: 'user.typed', at: now, turnId, text: says[n]! });
    fold({ type: 'response.started', at: now, responseId, source: 'qwen-local', speechSource: 'none' });
    const reply = await a.respond(says[n]!, { turnIndex: n + 1, origin: 'typed', currentTurnId: turnId, sessionId: 's-p10', history: s.turns, signal: new AbortController().signal,
      onText: (delta: string) => { said.push(delta); fold({ type: 'response.generated', at: now, responseId, text: delta, cumulative: false }); },
      onRoute: (route: Record<string, unknown>) => fold({ type: 'response.route', at: now, responseId, route: route as never }) } as unknown as TaiResponderContext);
    fold({ type: 'response.completed', at: now, responseId, audible: false });
    const turn = s.turns.filter((t): t is Extract<TaiTurnV1, { role: 'assistant' }> => t.role === 'assistant').at(-1)!;
    out.push({ reply, said, turn, route: (turn.route ?? {}) as Record<string, any>, bodies: bodies.length - b0, runs: runs.length - r0, pccCalls: rows.filter(r => r.route === 'pcc').length - p0, proCalls: rows.filter(r => r.route === 'cloud-pro').length - c0 });
  }
  return out;
}
function fresh(choice: 'pcc' | 'cloud-pro', paidOn = false) {
  rows.length = 0; commandAsked.length = 0; bodies.length = 0; runs.length = 0; proBodies.length = 0; paidRequests.length = 0; workAtPcc.length = 0; script = []; proMode = 'answer'; proText = PRO_ANSWER; listed = [CLOUD_PRO_SHORTCUT];
  resetDeepChoiceForTests(); resetCloudProForTests(); resetPccAccountForTests(); resetPaidBrainForTests(); setAllPaidSight(false); setArrangementForRun(null);
  saveDeepBrain(choice);
  if (paidOn) { setPaidKeysForTests(() => 'made-up-key'); setPaidChoice(draftFor('anthropic')); }
}
const toolsOf = (b: Record<string, any>): Array<{ function: { name: string; description?: string } }> => (Array.isArray(b.tools) ? b.tools : []);
const lookUpsIn = (b: unknown): string[] => { const found: string[] = []; const walk = (v: any) => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') { if ((v.name === 'look_up' || v.function?.name === 'look_up')) found.push(String(v.description ?? v.function?.description)); Object.values(v).forEach(walk); } }; walk(b); return found; };


const askedOwnerText = (b: Record<string, any>): string => String([...(b.messages ?? [])].filter((m: any) => m.role === 'user').at(-1)?.content ?? '');
const noCommandRead = (said: string) => assert.ok(!commandAsked.includes(said), `the command read was never asked his sentence (${JSON.stringify(commandAsked)})`);

/* ───────────────────────── (a) ───────────────────────── */
await provesAsync({ ...C, id: 'v6888.s10.p2.ask_cloud_pro_said_is_one_cloud_pro_call_and_no_private_cloud_call_the_address_off_and_the_next_turn_the_standing_brains', sourceRef: 'hybridBrain.ts askedBrainOf pick → deepSeat.ts askCloudProPicked/cloudProFirst → cloudPro.ts cloudProGenerate body' }, async () => {
  fresh('pcc');
  const [t1, t2] = await converse(app(), ['Ask Cloud Pro, why is the sky orange at sunset?', Q_PLAIN]);
  assert.equal(t1!.proCalls, 1); assert.equal(t1!.runs, 1); assert.equal(t1!.pccCalls, 0); assert.equal(t1!.bodies, 0);
  assert.equal(t1!.reply, PRO_ANSWER); assert.equal(t1!.turn.generatedText, PRO_ANSWER);
  assert.equal(t1!.route.deepBrain, 'cloud-pro'); assert.equal(t1!.route.deepWhy, 'chosen-cloud-pro'); assert.deepEqual(t1!.route.cloudProTurn, { by: 'picked', pccAsked: false, tool: false });
  assert.match(String(t1!.route.reason), /by name/);
  const body = JSON.stringify(proBodies[0]);
  assert.ok(body.includes(CLOUD_PRO_BRIDGE_LINE), 'the bridge line is in the body Cloud Pro received'); assert.ok(body.includes('why is the sky orange at sunset?'));
  assert.ok(!body.includes('Ask Cloud Pro'), 'the address is taken off at the seam');
  assert.ok(runs[0]!.text.endsWith('why is the sky orange at sunset?'), `what the shortcut was handed ends with his question (${runs[0]!.text.slice(-80)})`);
  noCommandRead('Ask Cloud Pro, why is the sky orange at sunset?');
  assert.equal(t2!.runs, 0); assert.equal(t2!.pccCalls, 1); assert.equal(t2!.route.deepBrain, 'pcc'); assert.equal(t2!.route.cloudProTurn, undefined); assert.equal(t2!.reply, PCC_ANSWER);
});

/* ───────────────────────── (b) ───────────────────────── */
await provesAsync({ ...C, id: 'v6888.s10.p2.use_cloud_pro_cloudpro_and_the_cloud_pro_are_the_same_ask_and_cloud_pros_body_ends_with_his_question', sourceRef: 'deepChoice.ts askedBrainOf (nameFold) → cloudPro.ts cloudProGenerate body' }, async () => {
  for (const said of ['use cloud pro: what is a fjord?', 'Ask CloudPro what is a fjord?', 'Ask the Cloud Pro, what is a fjord?']) {
    fresh('pcc');
    const [t] = await converse(app(), [said]);
    assert.equal(t!.proCalls, 1, `${said}: one Cloud Pro call`); assert.equal(t!.pccCalls, 0, `${said}: no private-cloud call`);
    const owner = askedOwnerText(proBodies[0]!); assert.ok(owner.endsWith('what is a fjord?'), `${said}: Cloud Pro's owner text ends with his question (${owner.slice(-80)})`);
    assert.ok(!JSON.stringify(proBodies[0]).toLowerCase().includes('cloud pro:') && !JSON.stringify(proBodies[0]).includes(said), `${said}: the address is off`);
  }
});

/* ───────────────────────── (c) ───────────────────────── */
await provesAsync({ ...C, id: 'v6888.s10.p2.an_asked_turn_cloud_pro_hands_off_goes_to_the_private_cloud_with_its_tools_once_the_token_never_said_and_the_next_turn_is_the_private_clouds', sourceRef: 'deepSeat.ts cloudProFirst, chart(…, proHandedOff) → qwenResponder pcc body tools' }, async () => {
  fresh('pcc'); proText = CLOUD_PRO_HANDOFF_TOKEN; script = ['tool', 'text'];
  const [t1, t2] = await converse(app(), ['Ask Cloud Pro, what is twelve times seven?', Q_PLAIN]);
  assert.equal(t1!.proCalls, 1); assert.equal(t1!.pccCalls, 2); assert.equal(t1!.runs, 1, 'Cloud Pro is not asked again');
  assert.ok(offeredActions(toolsOf(bodies[0]!), 'web').includes('calculate'), 'the private cloud was offered its tools');
  assert.ok(!JSON.stringify(bodies[0]).includes('Ask Cloud Pro'), 'the private cloud got his words without the address');
  assert.ok(!t1!.said.some(d => d.includes(CLOUD_PRO_HANDOFF_TOKEN)), `the token never reached onText (${JSON.stringify(t1!.said)})`);
  assert.ok(!t1!.reply.includes(CLOUD_PRO_HANDOFF_TOKEN) && !t1!.turn.generatedText?.includes(CLOUD_PRO_HANDOFF_TOKEN));
  assert.equal(t1!.reply, PCC_ANSWER); assert.equal(t1!.route.deepBrain, 'pcc'); assert.equal(t1!.route.deepWhy, 'needs-tool');
  assert.deepEqual(t1!.route.cloudProTurn, { by: 'picked', pccAsked: true, tool: true, handOff: true });
  assert.deepEqual(workAtPcc[0], { id: PCC_HANDOFF_WORK_ID, caption: PCC_HANDOFF_THINKING }); assert.equal(currentWork(), null, 'the stage line is gone after');
  assert.equal(t2!.runs, 0); assert.equal(t2!.pccCalls, 1);
});

/* ───────────────────────── (d) ───────────────────────── */
await provesAsync({ ...C, id: 'v6888.s10.p2.ask_cloud_pro_with_the_shortcut_not_on_this_mac_says_how_to_add_it_and_the_private_cloud_answers', sourceRef: 'deepSeat.ts askCloudProPicked; cloudPro.ts cloudProReadiness (not-set-up), CLOUD_PRO_RECIPE' }, async () => {
  fresh('pcc'); listed = ['TAI Cloud'];
  const [t] = await converse(app(), ['Ask Cloud Pro, why is the sky orange at sunset?']);
  assert.equal(t!.runs, 0); assert.equal(t!.pccCalls, 1);
  assert.ok(t!.reply.startsWith(cloudProCannotLine('not-set-up'))); assert.ok(t!.reply.includes(CLOUD_PRO_RECIPE)); assert.ok(t!.reply.endsWith(PCC_ANSWER));
  assert.equal(t!.route.cloudProTurn?.fellBack, 'not-set-up');
});

/* ───────────────────────── (e) ───────────────────────── */
await provesAsync({ ...C, id: 'v6888.s10.p2.ask_cloud_pro_alone_asks_what_and_marks_the_next_message_for_cloud_pro_and_the_one_after_goes_back', sourceRef: 'hybridBrain.ts (askedBrainOf with no question → armCloudPro, askWhatLine) → takeDeepPick' }, async () => {
  fresh('pcc');
  const [t1, t2, t3] = await converse(app(), ['Ask Cloud Pro.', 'Why is the sea blue?', Q_PLAIN]);
  assert.equal(t1!.reply, askWhatLine('Cloud Pro')); assert.equal(t1!.runs, 0); assert.equal(t1!.bodies, 0); assert.equal(t1!.proCalls, 0); assert.equal(t1!.pccCalls, 0);
  assert.equal(t2!.proCalls, 1); assert.equal(t2!.pccCalls, 0); assert.ok(JSON.stringify(proBodies[0]).includes('Why is the sea blue?'));
  assert.equal(t3!.pccCalls, 1); assert.equal(t3!.runs, 0); noCommandRead('Ask Cloud Pro.'); noCommandRead('Why is the sea blue?');
});

/* ───────────────────────── (f) ───────────────────────── */
await provesAsync({ ...C, id: 'v6888.s10.p2.under_the_standing_cloud_pro_choice_an_asked_turn_is_by_picked', sourceRef: 'deepSeat.ts cloudProFirst (by: picked) over the standing choice' }, async () => {
  fresh('cloud-pro');
  const [t] = await converse(app(), ['Ask Cloud Pro, why is the sky orange at sunset?']);
  assert.equal(t!.proCalls, 1); assert.equal(t!.pccCalls, 0); assert.equal(t!.route.cloudProTurn?.by, 'picked');
});

/* ───────────────────────── (g) ───────────────────────── */
proves({ ...C, id: 'v6888.s10.p2.askedBrainOf_by_the_one_name_rule_the_question_after_the_name_and_null_for_every_other_sentence', sourceRef: 'deepChoice.ts askedBrainOf, ASKABLE_BRAINS' }, () => {
  assert.deepEqual(askedBrainOf('Ask Cloud Pro, why is the sky orange at sunset?'), { pick: 'cloud-pro', name: 'Cloud Pro', question: 'why is the sky orange at sunset?' });
  assert.equal(askedBrainOf('Ask CloudPro: hi')?.question, 'hi'); assert.equal(askedBrainOf('Ask cloud-pro — why?')?.question, 'why?');
  assert.equal(askedBrainOf('Ask Cloud Pro.')?.question, ''); assert.equal(askedBrainOf('ask the Cloud Pro why')?.question, 'why');
  for (const no of ['Ask Cloud Pros why', 'Please ask Cloud Pro why', 'Ask Qwen why', 'Ask Cloud', 'Ask Cloud Professional why', '']) assert.equal(askedBrainOf(no), null, `not an ask: ${JSON.stringify(no)}`);
  assert.deepEqual(ASKABLE_BRAINS.map(b => b.name), [DEEP_BRAIN_LABEL['cloud-pro']]);
});

/* ───────────────────────── (h) ───────────────────────── */
await provesAsync({ ...C, id: 'v6888.s10.p2.the_early_yes_or_no_is_not_begun_for_an_ask_by_name_and_is_for_another_sentence', sourceRef: 'hybridBrain.ts earlyGateWhen (!askedBrainOf); floor/earlyStart.ts beginEarly' }, async () => {
  const { setArrangementForRun: arrange } = await import('../../src/utils/tai/router/intents');
  const asked: string[] = [];
  setNativeTransportForTests((async (_url: string, init?: { body?: string }) => { asked.push(String(init?.body ?? '')); return new Response('{}', { status: 503 }); }) as never);
  const tick = (ms = 20) => new Promise<void>(r => setTimeout(r, ms));
  const build = () => {
    const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => ({ id: 'r' }), discardReply: () => {}, respond: async () => 'Apple answers.' };
    const deep = { source: 'qwen-local', label: 'deep', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async (_t: string, c: TaiResponderContext) => { c.onText?.('Deep answers.'); return 'Deep answers.'; } };
    return createHybridBrain({ qwen: deep as never, apple: apple as never, hub: null, localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0,
      route: createTypedRouter({ decide: (async () => ({ values: { intent: 'quick-fact', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false }, ms: 1 })) as unknown as Decide, facts: (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts, rules: async () => ({ rules: [] }) as never, record: () => {} }),
      deepFirstReady: async () => true } as never) as unknown as TaiResponder & { prepare(s: AbortSignal): Promise<void>; close(): Promise<void> };
  };
  try {
    for (const [text, asksOnDevice] of [['Ask Cloud Pro, why is the sky orange', false], ['Open made up studio', true]] as const) {
      resetEarlyStartForTests(); resetCommandKindsForTests(['timer', 'open_app']);   /* v6.9.1 s1 (rule 19): the read is off by default; his pills put it on */ asked.length = 0; arrange({ arrangement: 'deep-first', deepTools: true });
      const b = build(); await b.prepare(new AbortController().signal);
      beginEarly(text); await tick();
      const yesNo = asked.filter(a => (JSON.parse(a) as { op?: string }).op === 'decide' && a.includes('TaiMacCommandAct'));
      const anyDecide = asked.filter(a => (JSON.parse(a) as { op?: string }).op === 'decide');
      if (!asksOnDevice) assert.deepEqual(anyDecide.map(a => (JSON.parse(a) as { args: { schema: { name: string } } }).args.schema.name), [], `${text}: the on-device model was asked nothing`);
      assert.equal(yesNo.length, asksOnDevice ? 1 : 0, `${text}: the on-device model was asked the yes or no ${asksOnDevice ? 'once' : 'never'}`);
      if (!asksOnDevice) { const gate = takeEarly(EARLY_COMMAND_GATE, text); assert.equal(gate ? await gate : null, null, 'the early gate answers nothing'); }
      await b.close();
    }
  } finally { arrange(null as never); setNativeTransportForTests(null); resetCommandKindsForTests(); resetEarlyStartForTests(); }
});

setArrangementForRun(null); resetPaidBrainForTests(); setPccAccountTransportForTests(null); resetPccAccountForTests(); resetDeepChoiceForTests(); resetCloudProForTests(); saveDeepBrain('pcc');
finishEvidenceSuite('v6.8.8.8 s10 Gate P: "Ask Cloud Pro, …" said or typed at the engines\' seams');
