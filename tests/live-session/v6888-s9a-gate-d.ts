// v6.8.8.8 session 9A, Track 2, Gate D (D1 to D3), proven on the request body at each engine's seam (house rules 13, 22).
// Real at every layer of the turn path: brains/hybridBrain.ts createHybridBrain (deep brain first), brains/deepSeat.ts
// createDeepSeat (the standing choice read by the real loadDeepBrainChoice), qwenResponder.ts createQwenResponder over the
// private cloud's transport, the paid transport (brains/paidBrain.ts paidGenerate) and Cloud Pro's (brains/cloudPro.ts
// cloudProGenerate, which flattens the body into the one text its shortcut is handed), turn/tools.ts spineTools, turn/deepTools.ts
// runDeepTool, hands/events.ts (the stage's work line), brains/pccAccount.ts and sessionProtocol.ts reduceTaiSession. The stand-ins
// obey the real gates (rule 22): the launcher's account is its own accountOf over the rows each call logs; the shortcut run
// refuses what senses/shortcuts.ts runRefusal refuses and anything over SHORTCUT_LIMITS.maxInputChars; the paid engine and the
// private cloud's /generate capture each body. Made-up sentences, a fixed made-up clock, no Mac, no model, no network. $0.
// Proves: D1 look_up's description is LOOK_UP_RULE in the tools the private cloud's fetch and the paid engine receive (and
// no body Cloud Pro receives carries a look_up of any other words); D2 under the standing choice Cloud Pro answers first and
// alone (its body holds the bridge line; no private-cloud call), the hand-off token (bare, with spaces and a full stop, bold) is
// never said and sends the same turn to the private cloud with its tools while the stage says so, the limit falls back with
// the line said once, a turn LocAI already tried a command on skips Cloud Pro, and isHandOff is not fooled by a sentence;
// D3 the paid brain is handed read_window on the desk switch alone, and a window read it answers is marked desk, not hands.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { createDeepSeat, saveDeepBrain, CLOUD_PRO_HANDOFF_TOKEN, CLOUD_PRO_BRIDGE_LINE, PCC_HANDOFF_WORK_ID, PCC_HANDOFF_THINKING, CLOUD_PRO_WORK_ID, isHandOff, cloudProCannotLine, loadDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { resetDeepChoiceForTests } from '../../src/utils/tai/brains/deepChoice';
import { cloudProGenerate, cloudProReadiness, resetCloudProForTests, CLOUD_PRO_SHORTCUT } from '../../src/utils/tai/brains/cloudPro';
import { paidGenerate, paidReadiness, paidName, draftFor, setPaidChoice as choosePaidModel, setPaidKeysForTests, resetPaidBrainForTests, type PaidEngines } from '../../src/utils/tai/brains/paidBrain';
import { withheldOf, setPaidMaySee, setAllPaidSight, paidMaySee } from '../../src/utils/tai/brains/paidSight';
import { setPccAccountTransportForTests, resetPccAccountForTests, invalidatePccAccount } from '../../src/utils/tai/brains/pccAccount';
import { createTypedRouter, type Decide, type Facts } from '../../src/utils/tai/router/router';
import { setArrangementForRun } from '../../src/utils/tai/router/intents';
import { createQwenResponder, PCC_IDENTITY } from '../../src/utils/tai/qwenResponder';
// v6.9.1 s1 (rule 19): one list for every deep brain; search is `web` (action search), the two window reads are actions of mac_hands.
import { spineTools, LOOK_UP_RULE } from '../../src/utils/tai/turn/tools';
import { runDeepTool } from '../../src/utils/tai/turn/deepTools';
import type { WindowRead } from '../../src/utils/tai/hands/appHands';
import { runRefusal, SHORTCUT_LIMITS, ShortcutRunError, type ShortcutRunResult, type runShortcut } from '../../src/utils/tai/senses/shortcuts';
import { currentWork } from '../../src/utils/tai/hands/events';
import { newTaiSession, reduceTaiSession, type TaiSessionV1, type TaiSessionEvent, type TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { accountOf } from '../../scripts/locai-pcc-account.mjs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
// v6.8.8.10 s5 (Z0.2, rule 19): the paid brain answers only while his Paid brain permission is on, so every choice here is made with it on.
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
const setPaidChoice: typeof choosePaidModel = c => { setPaidBrainAllowed(true); choosePaidModel(c); };

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const T0 = Date.UTC(2031, 5, 9, 15, 0, 0);   // a made-up fixed afternoon (never today)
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
  return new Response(next === 'tool' ? nd(body.requestId, { type: 'started', identity: PCC_IDENTITY }, { type: 'tool', id: `call_${bodies.length}`, name: 'web', arguments: JSON.stringify({ action: 'calculate', expression: '12 * 7' }) }, { type: 'completed' })
    : nd(body.requestId, { type: 'started', identity: PCC_IDENTITY }, { type: 'text', text: PCC_ANSWER }, { type: 'completed' }), { status: 200 });
}) as unknown as typeof fetch;

/* ── the paid engine's seam: it captures what it is handed (tools with descriptions) and answers text ── */
const paidRequests: Array<{ tools: Array<{ name: string; description?: string; json: string }> }> = [];
const engines: PaidEngines = { claude: (async (_k: string, _t: unknown, opts: { clientTools?: Array<{ name: string; description?: string }> }, onChunk: (t: string) => void) => { paidRequests.push({ tools: (opts.clientTools ?? []).map(t => ({ name: t.name, description: t.description, json: JSON.stringify(t) })) }); onChunk(PAID_ANSWER); }) as never };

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
    commandFirst: (async (text: string) => o.commandFirst?.(text) ?? null) as never,
    errand: { follows: () => false, revise: async () => null, start: async () => 'unused' }, errandArmed: () => false } as never) as unknown as TaiResponder;
}

type Seen = { reply: string; said: string[]; turn: Extract<TaiTurnV1, { role: 'assistant' }>; route: Record<string, any>; bodies: number; runs: number; pccCalls: number; proCalls: number };
async function converse(a: TaiResponder, says: readonly string[]): Promise<Seen[]> {
  await a.prepare!(new AbortController().signal);
  let s: TaiSessionV1 = newTaiSession({ sessionId: 's-d', mode: 'qwen-text', at: now });
  const fold = (e: Omit<TaiSessionEvent, 'epoch'>) => { s = reduceTaiSession(s, { ...e, epoch: s.epoch } as TaiSessionEvent); };
  fold({ type: 'session.connected', at: now });
  const out: Seen[] = [];
  for (let n = 0; n < says.length; n++) {
    now += 60_000;
    const b0 = bodies.length, r0 = runs.length, p0 = rows.filter(r => r.route === 'pcc').length, c0 = rows.filter(r => r.route === 'cloud-pro').length, said: string[] = [];
    const turnId = `u${n + 1}`, responseId = `r${n + 1}`;
    fold({ type: 'user.typed', at: now, turnId, text: says[n]! });
    fold({ type: 'response.started', at: now, responseId, source: 'qwen-local', speechSource: 'none' });
    const reply = await a.respond(says[n]!, { turnIndex: n + 1, origin: 'typed', currentTurnId: turnId, sessionId: 's-d', history: s.turns, signal: new AbortController().signal,
      onText: (delta: string) => { said.push(delta); fold({ type: 'response.generated', at: now, responseId, text: delta, cumulative: false }); },
      onRoute: (route: Record<string, unknown>) => fold({ type: 'response.route', at: now, responseId, route: route as never }) } as unknown as TaiResponderContext);
    fold({ type: 'response.completed', at: now, responseId, audible: false });
    const turn = s.turns.filter((t): t is Extract<TaiTurnV1, { role: 'assistant' }> => t.role === 'assistant').at(-1)!;
    out.push({ reply, said, turn, route: (turn.route ?? {}) as Record<string, any>, bodies: bodies.length - b0, runs: runs.length - r0, pccCalls: rows.filter(r => r.route === 'pcc').length - p0, proCalls: rows.filter(r => r.route === 'cloud-pro').length - c0 });
  }
  return out;
}
function fresh(choice: 'pcc' | 'cloud-pro', paidOn = false) {
  rows.length = 0; bodies.length = 0; runs.length = 0; proBodies.length = 0; paidRequests.length = 0; workAtPcc.length = 0; script = []; proMode = 'answer'; proText = PRO_ANSWER; listed = [CLOUD_PRO_SHORTCUT];
  resetDeepChoiceForTests(); resetCloudProForTests(); resetPccAccountForTests(); resetPaidBrainForTests(); setAllPaidSight(false); setArrangementForRun(null);
  saveDeepBrain(choice);
  if (paidOn) { setPaidKeysForTests(() => 'made-up-key'); setPaidChoice(draftFor('anthropic')); }
}
const toolsOf = (b: Record<string, any>): Array<{ function: { name: string; description?: string } }> => (Array.isArray(b.tools) ? b.tools : []);
const lookUpsIn = (b: unknown): string[] => { const found: string[] = []; const walk = (v: any) => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') { if ((v.name === 'web' || v.function?.name === 'web')) found.push(String(v.description ?? v.function?.description)); Object.values(v).forEach(walk); } }; walk(b); return found; };

/* ───────────────────────── D1 ───────────────────────── */
await provesAsync({ ...C, id: 'v6888.s9a.d1.look_up_carries_the_one_rule_in_the_private_clouds_body_the_paid_requests_and_no_other_words_at_cloud_pro', sourceRef: 'turn/tools.ts LOOK_UP_RULE → qwenResponder.ts private cloud body; paidBrain.ts paidGenerate clientTools; cloudPro.ts cloudProGenerate' }, async () => {
  // the private cloud's fetch (deep brain pcc, tools on)
  fresh('pcc');
  await converse(app(), [Q_PLAIN]);
  assert.equal(bodies.length, 1);
  const pccLook = lookUpsIn(bodies[0]); assert.ok(pccLook.length >= 1, 'the private cloud\'s body offers web'); for (const d of pccLook) assert.ok(d.includes(`search: ${LOOK_UP_RULE}`), 'its search line is the one rule');
  // the paid transport (the paid brain chosen)
  fresh('pcc', true);
  const [p] = await converse(app(), [Q_PLAIN]);
  assert.ok(p!.reply.endsWith(PAID_ANSWER), `the paid brain answered (${p!.reply})`); assert.equal(bodies.length, 0, 'the private cloud was not asked'); assert.equal(paidRequests.length, 1);
  const paidLook = paidRequests[0]!.tools.filter(t => t.name === 'web'); assert.equal(paidLook.length, 1, 'the paid engine is handed web once');
  assert.ok(paidLook[0]!.description!.includes(`search: ${LOOK_UP_RULE}`), 'with the one rule as its search line');
  // Cloud Pro (the standing choice): its body holds no look_up under any other words
  fresh('cloud-pro');
  const [c] = await converse(app(), [Q_PLAIN]);
  assert.equal(c!.reply, PRO_ANSWER); assert.equal(proBodies.length, 1);
  for (const d of lookUpsIn(proBodies[0])) assert.ok(d.includes(`search: ${LOOK_UP_RULE}`), 'any web tool in Cloud Pro\'s body carries the one rule');
  assert.equal(toolsOf(proBodies[0]!).length, 0, 'Cloud Pro takes no tools: its body carries none');
  setPaidChoice(null);
});

/* ───────────────────────── D2 ───────────────────────── */
await provesAsync({ ...C, id: 'v6888.s9a.d2.a_plain_turn_under_the_standing_choice_is_one_cloud_pro_call_and_no_private_cloud_call_with_the_bridge_line_in_its_body', sourceRef: 'deepSeat.ts chart (D2: Cloud Pro first and alone) → cloudPro.ts cloudProGenerate; CLOUD_PRO_BRIDGE_LINE through context.capabilities' }, async () => {
  fresh('cloud-pro');
  const [t] = await converse(app(), [Q_PLAIN]);
  assert.equal(t!.proCalls, 1, 'one Cloud Pro call'); assert.equal(t!.runs, 1); assert.equal(t!.pccCalls, 0, 'no private-cloud call'); assert.equal(t!.bodies, 0);
  assert.equal(t!.reply, PRO_ANSWER); assert.equal(t!.turn.generatedText, PRO_ANSWER, 'the turn\'s text is Cloud Pro\'s');
  assert.equal(t!.route.deepBrain, 'cloud-pro'); assert.equal(t!.route.deepWhy, 'cloud-pro-chosen'); assert.deepEqual(t!.route.cloudProTurn, { by: 'chosen', pccAsked: false, tool: false });
  assert.equal(proBodies.length, 1);
  assert.ok(JSON.stringify(proBodies[0]).includes(CLOUD_PRO_BRIDGE_LINE), 'the body Cloud Pro received holds the bridge line');
  assert.ok(runs[0]!.text.includes(CLOUD_PRO_BRIDGE_LINE) && runs[0]!.text.includes(Q_PLAIN), 'and so does what the shortcut was handed, with his sentence');
  assert.equal(currentWork(), null, 'the stage line is gone after');
});

for (const [label, variant] of [['the bare token', CLOUD_PRO_HANDOFF_TOKEN], ['the token with spaces and a full stop', ` ${CLOUD_PRO_HANDOFF_TOKEN}. `], ['the token in bold', `**${CLOUD_PRO_HANDOFF_TOKEN}**`]] as const) {
  await provesAsync({ ...C, id: `v6888.s9a.d2.cloud_pro_replying_${label.replace(/[^a-z]+/g, '_')}_hands_the_turn_to_the_private_cloud_with_its_tools_and_the_token_is_never_said`, sourceRef: 'deepSeat.ts chart (isHandOff → handedOff, PCC_HANDOFF_WORK_ID) → qwenResponder pcc body tools' }, async () => {
    fresh('cloud-pro'); proText = variant; script = ['tool', 'text'];
    const [t] = await converse(app(), [Q_TOOL]);
    assert.equal(t!.proCalls, 1, 'one Cloud Pro call'); assert.equal(t!.pccCalls, 2, 'then the private cloud: its call and its call after the tool');
    assert.ok(toolsOf(bodies[0]!).some(x => x.function.name === 'web'), 'the private cloud was offered its tools');
    assert.ok(!t!.said.some(d => d.includes(CLOUD_PRO_HANDOFF_TOKEN)), `the token never reached onText (${JSON.stringify(t!.said)})`);
    assert.ok(!t!.reply.includes(CLOUD_PRO_HANDOFF_TOKEN) && !t!.turn.generatedText?.includes(CLOUD_PRO_HANDOFF_TOKEN), 'nor the returned text nor the turn\'s');
    assert.equal(t!.reply, PCC_ANSWER);
    assert.equal(t!.route.deepBrain, 'pcc'); assert.equal(t!.route.deepWhy, 'needs-tool'); assert.deepEqual(t!.route.cloudProTurn, { by: 'chosen', pccAsked: true, tool: true, handOff: true });
    assert.deepEqual(workAtPcc[0], { id: PCC_HANDOFF_WORK_ID, caption: PCC_HANDOFF_THINKING }, 'beginWork: at the private cloud\'s first request the stage says "Apple\'s private cloud is handling this"');
    assert.notEqual(workAtPcc[0]?.id, CLOUD_PRO_WORK_ID, 'and Cloud Pro\'s own line had ended');
    assert.equal(currentWork(), null, 'endWork: the line is gone when the turn is done');
  });
}

await provesAsync({ ...C, id: 'v6888.s9a.d2.cloud_pro_refusing_for_its_limit_says_the_line_once_and_the_private_cloud_answers', sourceRef: 'deepSeat.ts chart (cannotOf → fellBack, proNoteSaid) ← cloudPro.ts cloudProGenerate quota' }, async () => {
  fresh('cloud-pro'); proMode = 'quota';
  const [t1, t2] = await converse(app(), [Q_PLAIN, 'And what about the vocals?']);
  assert.equal(t1!.proCalls, 1, 'Cloud Pro was tried'); assert.equal(t1!.pccCalls, 1, 'one private-cloud call'); assert.equal(t1!.bodies, 1);
  assert.equal(t1!.reply, `${cloudProCannotLine('limited')} ${PCC_ANSWER}`, 'the line once, then the private cloud\'s answer'); assert.equal(t1!.route.cloudProTurn?.fellBack, 'limited');
  assert.equal(t2!.runs, 0, 'the account reads Cloud Pro limited: nothing is sent to it'); assert.equal(t2!.pccCalls, 1); assert.equal(t2!.reply, PCC_ANSWER, 'the line is not said again');
});

await provesAsync({ ...C, id: 'v6888.s9a.d2.a_turn_with_a_command_tried_goes_to_the_private_cloud_and_cloud_pro_is_not_asked', sourceRef: 'deepSeat.ts chart (context.tried → needs-tool, no Cloud Pro)' }, async () => {
  fresh('cloud-pro');
  const [t] = await converse(app({ commandFirst: () => ({ way: 'simple', ms: 1, commands: [], named: 1, tried: 'open the app “Made Up Studio” (no match)' }) }), ['Open Made Up Studio for me.']);
  assert.equal(t!.proCalls, 0, 'no Cloud Pro call'); assert.equal(t!.runs, 0); assert.equal(proBodies.length, 0); assert.equal(t!.pccCalls, 1);
  assert.equal(t!.route.deepWhy, 'needs-tool'); assert.deepEqual(t!.route.cloudProTurn, { by: 'chosen', pccAsked: true, tool: true });
});

proves({ ...C, id: 'v6888.s9a.d2.isHandOff_is_the_whole_reply_only_a_sentence_that_names_the_token_is_not_one', sourceRef: 'deepSeat.ts isHandOff' }, () => {
  assert.equal(isHandOff('LOCAI_TOOLS_NEEDED is what I need'), false);
  assert.equal(isHandOff(`I think ${CLOUD_PRO_HANDOFF_TOKEN}.`), false);
  assert.equal(isHandOff(CLOUD_PRO_HANDOFF_TOKEN), true); assert.equal(isHandOff(` “${CLOUD_PRO_HANDOFF_TOKEN}”! `), true);
});

/* ───────────────────────── D3 ───────────────────────── */
await provesAsync({ ...C, id: 'v6888.s9a.d3.the_paid_brain_is_handed_read_window_on_the_desk_switch_alone', sourceRef: 'host.ts toolList (screen: brain !== paid || paidMaySee desk); turn/tools.ts spineTools; paidBrain.ts paidGenerate clientTools' }, async () => {
  fresh('pcc', true); setPaidMaySee('desk', true); setPaidMaySee('hands', false);
  assert.equal(paidMaySee('desk'), true); assert.equal(paidMaySee('hands'), false);
  await converse(app(), [Q_SCREEN]);
  const mac = () => paidRequests[0]!.tools.find(t => t.name === 'mac_hands')?.json ?? '';
  const on = mac();
  assert.ok(on.includes('"read_window"'), `desk on, hands off: read_window (${on})`); assert.ok(!on.includes('"private_cloud_reads_window"'), 'and not the private cloud\'s read');
  fresh('pcc', true); setPaidMaySee('desk', false); setPaidMaySee('hands', true);
  await converse(app(), [Q_SCREEN]);
  const off = mac();
  assert.ok(off.includes('"private_cloud_reads_window"'), `desk off, hands on: the private cloud's read (${off})`); assert.ok(!off.includes('"read_window"'), 'and not read_window');
  setAllPaidSight(false); setPaidChoice(null);
});

await provesAsync({ ...C, id: 'v6888.s9a.d3.a_window_read_the_paid_brain_answers_is_marked_desk_and_not_hands', sourceRef: 'turn/deepTools.ts runDeepTool (windowCall readFrom desk)' }, async () => {
  const read: WindowRead = { app: 'TextEdit', bundleId: 'com.apple.TextEdit', text: 'Made-up note: two lemons.', chars: 25, truncated: false, sensitiveOmitted: false, pictureRead: false, pictureWhy: '' };
  const seen: Array<{ readFrom?: readonly string[] }> = [];
  const seat = { respond: async (_t: string, c: TaiResponderContext) => { seen.push({ readFrom: c.readFrom }); return 'From the window.'; } } as unknown as TaiResponder;
  const out = await runDeepTool({ text: Q_SCREEN, words: '', calls: [{ id: 'c1', name: 'read_window', arguments: '{}' }], context: { turnIndex: 1, origin: 'typed', currentTurnId: 't', sessionId: 's' } as never, seat,
    deps: { readWindow: async () => ({ ok: true, read }) as never } });
  assert.equal(out, 'From the window.'); assert.equal(seen.length, 1);
  assert.ok(seen[0]!.readFrom?.includes('desk'), 'readFrom has desk'); assert.ok(!seen[0]!.readFrom?.includes('hands' as never), 'and not hands');
});

setArrangementForRun(null); setPaidChoice(null); setAllPaidSight(false); resetPaidBrainForTests(); setPccAccountTransportForTests(null); resetPccAccountForTests(); resetDeepChoiceForTests(); resetCloudProForTests(); saveDeepBrain('pcc');
finishEvidenceSuite('v6.8.8.8 s9A Gate D: look_up\'s one rule, Cloud Pro first with the hand-off token, the desk switch alone, at the engines\' seams');
