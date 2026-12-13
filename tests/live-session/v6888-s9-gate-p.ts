// v6.8.8.8 session 9, Track 2, Gate P: Cloud Pro when he asks for it, proven at the engines' seams (house rule 22).
// Real here, at every layer of the turn path: brains/hybridBrain.ts createHybridBrain (deep brain first, router/intents.ts
// setArrangementForRun; his pick taken by the real deepChoice.ts takeDeepPick), brains/deepSeat.ts createDeepSeat (the standing
// choice read by the real loadDeepBrainChoice from the saved Deep brain setting), qwenResponder.ts createQwenResponder over the
// private cloud's transport and Cloud Pro's, brains/cloudPro.ts cloudProGenerate and cloudProReadiness, turn/deepTools.ts
// runDeepTool (the calculate tool), brains/pccAccount.ts readPccAccount, and sessionProtocol.ts reduceTaiSession (the turn the
// voice reads is what the reducer makes of the events). The stand-ins obey the real gates: the launcher's account is the
// launcher's own accountOf (scripts/locai-pcc-account.mjs) over the rows each call logs, in the service's row shape; the
// shortcut run refuses what senses/shortcuts.ts runRefusal refuses and anything over SHORTCUT_LIMITS.maxInputChars; the
// private cloud's /generate captures each body and answers from a script (a tool call or text). LocAI Senses' Shortcuts list
// is a made-up list. Made-up sentences, a fixed made-up clock (never today), no Mac, no model, no network. $0.
// Proves: P1 after "Ask Cloud Pro" the next turn goes to the shortcut (its text carries his sentence, inside the bound) and no
// body goes to the private cloud; the stage said "Thinking it over with Cloud Pro" while the shortcut ran; the whole reply is
// the turn's text; the turn after goes to the private cloud and not to the shortcut. P2 (s9A D2: Cloud Pro first) under the
// standing choice a plain turn goes to Cloud Pro alone (1 shortcut run, no private-cloud call); a turn that needs a tool is the
// private cloud's only through Cloud Pro's hand-off token (1 shortcut run, then the private cloud with its tools; the token is
// never said); a Mac command the read named and could not do (`tried`) goes to the private cloud without asking Cloud Pro.
// The limit: Cloud Pro refusing for its limit gives the private cloud's answer with the limit line (one private-cloud call);
// the account then reads Cloud Pro limited, so the next turn sends the shortcut nothing and the line is not said again.
// Not set up: the pick says how to add it and the private cloud answers.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { createDeepSeat, saveDeepBrain, CLOUD_PRO_HANDOFF_TOKEN, loadDeepBrain, loadDeepBrainChoice, DEEP_BRAIN_OPTIONS, CLOUD_PRO_THINKING, cloudProCannotLine } from '../../src/utils/tai/brains/deepSeat';
import { armCloudPro, cloudProArmed, resetDeepChoiceForTests } from '../../src/utils/tai/brains/deepChoice';
import { cloudProGenerate, cloudProReadiness, resetCloudProForTests, CLOUD_PRO_SHORTCUT, CLOUD_PRO_RECIPE } from '../../src/utils/tai/brains/cloudPro';
import { setPccAccountTransportForTests, resetPccAccountForTests, invalidatePccAccount } from '../../src/utils/tai/brains/pccAccount';
import { createTypedRouter, type Decide, type Facts } from '../../src/utils/tai/router/router';
import { setArrangementForRun } from '../../src/utils/tai/router/intents';
import { createQwenResponder, PCC_IDENTITY } from '../../src/utils/tai/qwenResponder';
import { turnToolsFor } from '../../src/utils/tai/turn/tools';
import { runRefusal, SHORTCUT_LIMITS, ShortcutRunError, type ShortcutRunResult, type runShortcut } from '../../src/utils/tai/senses/shortcuts';
import { currentWork } from '../../src/utils/tai/hands/events';
import { newTaiSession, reduceTaiSession, type TaiSessionV1, type TaiSessionEvent, type TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { accountOf } from '../../scripts/locai-pcc-account.mjs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const T0 = Date.UTC(2031, 2, 3, 14, 0, 0);   // a made-up fixed afternoon (never today)
const PRO_ANSWER = 'Start with the low mids: a gentle cut near 300 Hz on the pads clears room for the voice. Then check the bass and the kick do not share the same note. Last, listen at a low level: what still sounds muddy there is the part to thin out.';
const PCC_ANSWER = 'A cut near 300 Hz usually helps.';

/* ── the launcher's account: its own accountOf over the rows each call logs (the service's row shape) ── */
let now = T0;
const rows: Array<Record<string, unknown>> = [];
const logRow = (r: { ok: boolean; route: 'pcc' | 'cloud-pro'; limit?: boolean; code?: string | null; conversation?: string }) => {
  rows.push({ at: now, ok: r.ok, httpStatus: null, via: r.route === 'cloud-pro' ? 'shortcut' : 'fm-serve', purpose: 'turn', route: r.route, limit: r.ok === false && r.limit === true, ...(r.code ? { code: r.code } : {}), override: false, conversation: r.conversation });
  invalidatePccAccount();
};
setPccAccountTransportForTests((async (url: string) => String(url).endsWith('/tai/pcc/account') ? new Response(JSON.stringify(accountOf(rows, now))) : new Response('{}', { status: 404 })) as unknown as typeof fetch);

/* ── the shortcut's seam: what LocAI Senses would be handed (name, text, the lane), with the real run gate ── */
const runResult = (o: Partial<ShortcutRunResult>): ShortcutRunResult => ({ name: CLOUD_PRO_SHORTCUT, outcome: 'ok', text: PRO_ANSWER, exitCode: 0, ms: 5, outputBytes: PRO_ANSWER.length, outputKind: 'text', stderr: '', heartbeats: 0, killed: false, receipt: null, ...o });
const runs: Array<{ name: string; text: string; stage: string | null }> = [];
let proMode: 'answer' | 'quota' = 'answer';
let proText = PRO_ANSWER;   // what the stand-in Cloud Pro says (the hand-off token on a tool turn)
const run = (async (name: string, text: string | null, opts: Parameters<typeof runShortcut>[2]) => {
  const refused = runRefusal(name, opts.auth, now, text); if (refused) throw new Error(`the run gate refused it: ${refused}`);
  if (text != null && [...text].length > SHORTCUT_LIMITS.maxInputChars) throw new Error('over the shortcut\'s input bound');
  runs.push({ name, text: text ?? '', stage: currentWork()?.caption ?? null });
  if (proMode === 'quota') throw new ShortcutRunError('nonzero-exit', 'The shortcut failed', runResult({ outcome: 'nonzero-exit', text: null, exitCode: 1, stderr: 'Error: daily limit reached' }));
  return runResult({ text: proText, outputBytes: proText.length });
}) as typeof runShortcut;
let listed: string[] = [CLOUD_PRO_SHORTCUT];
const list = async () => ({ names: listed, folderMissing: false, ms: 1 });

/* ── the private cloud's launcher: /status ready; /generate captures the body and answers from the script ── */
const bodies: Array<Record<string, any>> = [];
let script: Array<'tool' | 'text'> = [];
const nd = (id: string, ...lines: Array<Record<string, unknown>>) => lines.map(l => JSON.stringify({ requestId: id, ...l })).join('\n') + '\n';
const pccFetch = (async (url: string, init?: RequestInit) => {
  if (String(url).endsWith('/status')) return new Response(JSON.stringify({ state: 'ready', pccCheck: { available: true } }));
  const body = JSON.parse(String(init?.body)); bodies.push(body); logRow({ ok: true, route: 'pcc' });
  const next = script.shift() ?? 'text';
  return new Response(next === 'tool' ? nd(body.requestId, { type: 'started', identity: PCC_IDENTITY }, { type: 'tool', id: `call_${bodies.length}`, name: 'calculate', arguments: JSON.stringify({ expression: '12 * 7' }) }, { type: 'completed' })
    : nd(body.requestId, { type: 'started', identity: PCC_IDENTITY }, { type: 'text', text: PCC_ANSWER }, { type: 'completed' }), { status: 200 });
}) as unknown as typeof fetch;

function app(o: { commandFirst?: (text: string) => unknown } = {}) {
  setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
  const pcc = createQwenResponder({ transport: 'pcc', fetchImpl: pccFetch, pollMs: 1 } as never);
  const cloudPro = createQwenResponder({ transport: 'cloud-pro', cloudPro: {
    generate: (body: { requestId: string; messages: Array<{ role: string; content: string }> }, signal?: AbortSignal) => cloudProGenerate(body, signal, { run, log: (ok, limit, code, conversation) => logRow({ ok, route: 'cloud-pro', limit, code, conversation }) }),
    readiness: () => cloudProReadiness({ fresh: true, list }) } } as never);
  const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async () => { throw new Error('Qwen is never the seat here'); } } as unknown as TaiResponder;
  const seat = createDeepSeat({ pcc, qwen, cloudPro, setting: () => loadDeepBrain(), tools: () => true, cloudAllowed: () => true, limit: async () => null, fallback: () => 'cloud-pro-ask',
    cloudProState: () => cloudProReadiness({ fresh: true, list }), toolList: () => turnToolsFor('short') });
  const decide: Decide = (async () => ({ values: {}, ms: 1 })) as unknown as Decide, facts: Facts = (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts;
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => ({ id: 'r' }), discardReply: () => {},
    respond: async () => { throw new Error('Apple is never asked under deep brain first'); } };
  return createHybridBrain({ qwen: seat as never, apple: apple as never, route: createTypedRouter({ decide, facts, rules: async () => ({ rules: [] }) as never, record: () => {} }), hub: null,
    localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0, deepFirstReady: async () => true,
    commandFirst: (async (text: string) => o.commandFirst?.(text) ?? null) as never,
    errand: { follows: () => false, revise: async () => null, start: async () => 'unused' }, errandArmed: () => false } as never) as unknown as TaiResponder;
}

type Seen = { reply: string; turn: Extract<TaiTurnV1, { role: 'assistant' }>; route: Record<string, any>; bodies: number; runs: number; pccCalls: number; proCalls: number };
/** His sentences, one turn each, through the app's real path; what each turn sent and what the session kept. */
async function converse(a: TaiResponder, says: readonly string[], before?: (n: number) => void): Promise<Seen[]> {
  await a.prepare!(new AbortController().signal);
  let s: TaiSessionV1 = newTaiSession({ sessionId: 's-p', mode: 'qwen-text', at: now });
  const fold = (e: Omit<TaiSessionEvent, 'epoch'>) => { s = reduceTaiSession(s, { ...e, epoch: s.epoch } as TaiSessionEvent); };
  fold({ type: 'session.connected', at: now });
  const out: Seen[] = [];
  for (let n = 0; n < says.length; n++) {
    before?.(n); now += 60_000;
    const b0 = bodies.length, r0 = runs.length, p0 = rows.filter(r => r.route === 'pcc').length, c0 = rows.filter(r => r.route === 'cloud-pro').length;
    const turnId = `u${n + 1}`, responseId = `r${n + 1}`;
    fold({ type: 'user.typed', at: now, turnId, text: says[n]! });
    fold({ type: 'response.started', at: now, responseId, source: 'qwen-local', speechSource: 'none' });
    const reply = await a.respond(says[n]!, { turnIndex: n + 1, origin: 'typed', currentTurnId: turnId, sessionId: 's-p', history: s.turns, signal: new AbortController().signal,
      onText: (delta: string) => fold({ type: 'response.generated', at: now, responseId, text: delta, cumulative: false }),
      onRoute: (route: Record<string, unknown>) => fold({ type: 'response.route', at: now, responseId, route: route as never }) } as unknown as TaiResponderContext);
    fold({ type: 'response.completed', at: now, responseId, audible: false });
    const turn = s.turns.filter((t): t is Extract<TaiTurnV1, { role: 'assistant' }> => t.role === 'assistant').at(-1)!;
    out.push({ reply, turn, route: (turn.route ?? {}) as Record<string, any>, bodies: bodies.length - b0, runs: runs.length - r0, pccCalls: rows.filter(r => r.route === 'pcc').length - p0, proCalls: rows.filter(r => r.route === 'cloud-pro').length - c0 });
  }
  return out;
}
function fresh(choice: 'pcc' | 'cloud-pro') {
  rows.length = 0; bodies.length = 0; runs.length = 0; script = []; proMode = 'answer'; proText = PRO_ANSWER; listed = [CLOUD_PRO_SHORTCUT];
  resetDeepChoiceForTests(); resetCloudProForTests(); resetPccAccountForTests(); setArrangementForRun(null);
  saveDeepBrain(choice);
}
const Q1 = 'Why does my mix sound muddy when the pads come in?', Q2 = 'And what about the vocals?', Q3 = 'What is twelve times seven?';

proves({ ...C, id: 'v6888.s9.p2.cloud_pro_sits_between_private_cloud_and_qwen_with_its_line_and_keeps_the_private_cloud_in_the_seat', sourceRef: 'brains/deepSeat.ts DEEP_BRAIN_OPTIONS, loadDeepBrain, loadDeepBrainChoice, saveDeepBrain' }, () => {
  assert.deepEqual(DEEP_BRAIN_OPTIONS.map(o => o.value), ['pcc', 'cloud-pro', 'qwen']);
  const line = DEEP_BRAIN_OPTIONS[1]!.line ?? '';
  for (const part of [/deeper thinking/, /whole reply after a wait/, /no tools/, /about 50 a day/]) assert.match(line, part);
  saveDeepBrain('cloud-pro');
  assert.equal(loadDeepBrainChoice(), 'cloud-pro'); assert.equal(loadDeepBrain(), 'pcc', 'the seat is the private cloud\'s: the cloud consent, deep brain first and the command read stay as they are');
  saveDeepBrain('pcc'); assert.equal(loadDeepBrainChoice(), 'pcc');
});

await provesAsync({ ...C, id: 'v6888.s9.p1.after_ask_cloud_pro_the_next_turn_goes_to_the_shortcut_whole_and_the_one_after_to_the_private_cloud', sourceRef: 'deepChoice.ts armCloudPro → hybridBrain.ts takeDeepPick → deepSeat.ts askCloudProPicked → qwenResponder cloud-pro → cloudPro.ts cloudProGenerate → the shortcut run' }, async () => {
  fresh('pcc');
  armCloudPro(true, Date.now()); assert.equal(cloudProArmed(), true);
  const [t1, t2] = await converse(app(), [Q1, Q2]);
  // turn 1: the shortcut, nothing to the private cloud
  assert.equal(t1!.runs, 1, 'one shortcut run'); assert.equal(t1!.bodies, 0, 'no body went to the private cloud'); assert.equal(t1!.pccCalls, 0);
  const r = runs[0]!;
  assert.equal(r.name, CLOUD_PRO_SHORTCUT); assert.ok(r.text.endsWith(Q1) || r.text.includes(Q1), 'the shortcut was handed his sentence'); assert.ok([...r.text].length <= SHORTCUT_LIMITS.maxInputChars);
  assert.equal(r.stage, CLOUD_PRO_THINKING, 'while it worked the stage said she is thinking it over with Cloud Pro'); assert.equal(currentWork(), null, 'and the line is gone after');
  assert.equal(t1!.reply, PRO_ANSWER); assert.equal(t1!.turn.generatedText, PRO_ANSWER, 'the whole reply is the turn\'s text (what her voice reads)');
  assert.equal(t1!.route.deepBrain, 'cloud-pro'); assert.equal(t1!.route.deepWhy, 'chosen-cloud-pro'); assert.deepEqual(t1!.route.cloudProTurn, { by: 'picked', pccAsked: false, tool: false });
  assert.match(String(t1!.route.reason), /Ask Cloud Pro/);
  assert.equal(t1!.proCalls, 1, 'counted on Cloud Pro\'s own route in the account'); assert.equal(cloudProArmed(), false, 'the mark is spent');
  // turn 2: back to the private cloud
  assert.equal(t2!.runs, 0, 'the turn after sends the shortcut nothing'); assert.equal(t2!.bodies, 1, 'its body goes to the private cloud');
  assert.equal(t2!.reply, PCC_ANSWER); assert.equal(t2!.route.deepBrain, 'pcc'); assert.equal(t2!.route.cloudProTurn, undefined);
});

await provesAsync({ ...C, id: 'v6888.s9.p2.under_the_standing_choice_a_plain_turn_goes_to_cloud_pro_alone_and_a_tool_turn_only_through_the_hand_off_token', sourceRef: 'deepSeat.ts chart (s9A D2: Cloud Pro first; CLOUD_PRO_HANDOFF_TOKEN sends the same turn to the private cloud with its tools)' }, async () => {
  fresh('cloud-pro');
  proText = CLOUD_PRO_HANDOFF_TOKEN; script = ['tool', 'text'];   // turn 1: Cloud Pro hands off, then the private cloud calls calculate and answers
  const a = app();
  const [t1] = await converse(a, [Q3]);
  assert.equal(t1!.runs, 1, 'Cloud Pro was asked first, once'); assert.equal(t1!.proCalls, 1); assert.equal(t1!.bodies, 2, 'then the private cloud\'s call and its call after the tool');
  assert.ok(Array.isArray(bodies[0]!.tools) && bodies[0]!.tools.some((t: { function: { name: string } }) => t.function.name === 'calculate'), 'the private cloud was offered its tools');
  assert.equal(t1!.route.deepBrain, 'pcc'); assert.equal(t1!.route.deepWhy, 'needs-tool'); assert.deepEqual(t1!.route.cloudProTurn, { by: 'chosen', pccAsked: true, tool: true, handOff: true });
  assert.equal(t1!.route.deepTool?.called?.[0], 'calculate', 'the tool ran'); assert.equal(t1!.reply, PCC_ANSWER); assert.ok(!t1!.reply.includes(CLOUD_PRO_HANDOFF_TOKEN) && !t1!.turn.generatedText?.includes(CLOUD_PRO_HANDOFF_TOKEN), 'the token is never said');
  proText = PRO_ANSWER;
  const [t2] = await converse(a, [Q1]);
  assert.equal(t2!.runs, 1, 'a plain turn: Cloud Pro answered'); assert.equal(t2!.bodies, 0, 'no private-cloud body'); assert.equal(t2!.pccCalls, 0); assert.equal(t2!.proCalls, 1, 'one Cloud Pro call and no private-cloud call');
  assert.equal(t2!.reply, PRO_ANSWER); assert.equal(t2!.turn.generatedText, PRO_ANSWER);
  assert.equal(t2!.route.deepBrain, 'cloud-pro'); assert.equal(t2!.route.deepWhy, 'cloud-pro-chosen'); assert.deepEqual(t2!.route.cloudProTurn, { by: 'chosen', pccAsked: false, tool: false });
});

await provesAsync({ ...C, id: 'v6888.s9.p2.a_command_the_read_named_and_could_not_do_goes_to_the_private_cloud_without_asking_cloud_pro', sourceRef: 'deepSeat.ts chart (context.tried); hybridBrain.ts deep-first (commandFirst tried)' }, async () => {
  fresh('cloud-pro');
  const [t] = await converse(app({ commandFirst: () => ({ way: 'simple', ms: 1, commands: [], named: 1, tried: 'open the app “Made Up Studio” (no match)' }) }), ['Open Made Up Studio for me.']);
  assert.equal(t!.runs, 0); assert.equal(t!.bodies, 1); assert.equal(t!.route.deepWhy, 'needs-tool'); assert.deepEqual(t!.route.cloudProTurn, { by: 'chosen', pccAsked: true, tool: true });
});

await provesAsync({ ...C, id: 'v6888.s9.p2.at_its_limit_the_private_cloud_answers_said_once', sourceRef: 'cloudPro.ts cloudProGenerate (quota) → the account (accountOf) → cloudProReadiness limited → deepSeat.ts cloudProCannotLine once' }, async () => {
  fresh('cloud-pro');
  proMode = 'quota';
  const [t1, t2] = await converse(app(), [Q1, Q2]);
  assert.equal(t1!.runs, 1, 'the shortcut was tried'); assert.equal(t1!.proCalls, 1, 'its refusal is logged'); assert.equal(rows.filter(r => r.route === 'cloud-pro' && r.limit === true).length, 1);
  assert.equal(t1!.bodies, 1, 'one private-cloud call: Cloud Pro refused, so it answers');
  assert.equal(t1!.reply, `${cloudProCannotLine('limited')} ${PCC_ANSWER}`); assert.equal(t1!.turn.generatedText, t1!.reply);
  assert.equal(t1!.route.deepBrain, 'pcc'); assert.equal(t1!.route.cloudProTurn?.fellBack, 'limited');
  // the account now reads Cloud Pro limited: the shortcut is sent nothing, and the line is not said again
  const until = (accountOf(rows, now + 60_000) as { routes: Record<string, { limited: { until: number } | null }> }).routes['cloud-pro']!.limited?.until;
  assert.ok(until, 'the launcher\'s account has Cloud Pro limited');
  assert.equal(t2!.runs, 0); assert.equal(t2!.bodies, 1); assert.equal(t2!.reply, PCC_ANSWER, 'said once: the next turn has no line');
  assert.equal(t2!.route.cloudProTurn?.fellBack, 'limited');
});

await provesAsync({ ...C, id: 'v6888.s9.p1.a_pick_with_the_shortcut_not_on_this_mac_says_how_to_add_it_and_the_private_cloud_answers', sourceRef: 'deepSeat.ts askCloudProPicked; cloudPro.ts cloudProReadiness (not-set-up), CLOUD_PRO_RECIPE' }, async () => {
  fresh('pcc'); listed = ['TAI Cloud'];
  armCloudPro(true, Date.now());
  const [t] = await converse(app(), [Q1]);
  assert.equal(t!.runs, 0, 'nothing is run'); assert.equal(t!.bodies, 1);
  assert.ok(t!.reply.startsWith(cloudProCannotLine('not-set-up')), 'the line first'); assert.ok(t!.reply.includes(CLOUD_PRO_RECIPE), 'it says how to add it'); assert.ok(t!.reply.endsWith(PCC_ANSWER));
  assert.equal(t!.route.cloudProTurn?.fellBack, 'not-set-up');
});

setArrangementForRun(null); setPccAccountTransportForTests(null); resetPccAccountForTests(); resetDeepChoiceForTests(); resetCloudProForTests(); saveDeepBrain('pcc');
finishEvidenceSuite('v6.8.8.8 s9 Gate P: Cloud Pro when he asks for it, at the engines\' seams');
