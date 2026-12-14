// v6.8.8.9 session 2, Gate B (B1, B2, B5): three wordings of her tools (W0 today's, W1 and W2), per seat. Proved at the engine's seam (house
// rule 22): the real deep seat (brains/deepSeat.ts createDeepSeat) over the real qwenResponder.ts (the local transport, the private cloud's, and
// the paid brain's with a stand-in `paid.generate`), under router/intents.ts setArrangementForRun({ ..., wording }); the body the local worker's
// /launcher/tai/local/generate fetch receives is kept and read. Made-up sentences, no Mac, no model, no network beyond loopback. $0.
// Proves: with his Deep brain Qwen and the trial switch on, W0's request carries today's tools and TURN_TOOLS_RULE exactly; W1's carries the
//   reworded wait, remember and look_up descriptions (the other tools untouched, the same order) and the rule with W1's line; W2's the same and
//   the persona line in the turn's own message; the system message is byte-identical across the three, as is everything in the request but the
//   tools and the rule; the first warm read carries the wording's tools. The private cloud's body (transport pcc) and the paid brain's (transport
//   paid) are byte-identical whatever wording a run sets, and as with no run at all. toolWordingNow: W0 always for the private cloud and the paid
//   brain, the run's wording or LIVE_TOOL_WORDING for the local seat; LIVE_TOOL_WORDING is W0 for the private cloud and the paid brain (the local seat's moved to W1 in v6.8.8.9 s3). No sentence of the replay's script
//   is in any wording of the descriptions, the rules or the persona line.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createDeepSeat, saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { loadTaiBehavior } from '../../src/utils/tai/behaviorPrefs';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { QWEN_TOOLS_KEY, setQwenTools } from '../../src/utils/tai/brains/localSeat';
import { setArrangementForRun, toolWordingNow, deepToolList, LIVE_TOOL_WORDING } from '../../src/utils/tai/router/intents';
import { turnToolsFor, wordedTools, toolRuleFor, TURN_TOOLS_RULE, W1_RULE_LINE, TOOLS_PERSONA_LINE, TOOL_WORDINGS, type ToolWording } from '../../src/utils/tai/turn/tools';
import { paidIdentity } from '../../src/utils/tai/brains/paidBrain';
import { paidModelOf, PAID_DEFAULT_MODEL, resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const LIST = turnToolsFor('short', { screen: true });   // the short list as the seat offers it, in today's words
const SAY = 'Tell me something.';
const REWORDED = ['wait', 'remember', 'look_up'];
const WORDINGS: readonly ToolWording[] = ['W0', 'W1', 'W2'];

const PROFILE = (JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { profiles: Array<{ key: string; id: string; runtime: string; runtimeVersion: string; contextTokens: number }> }).profiles.find(p => p.key === 'qwen3.5-4b')!;
const IDENTITY = { id: PROFILE.id, runtime: PROFILE.runtime, runtimeVersion: PROFILE.runtimeVersion, configSha256: 'a'.repeat(64), contextTokens: PROFILE.contextTokens, fixture: false };
const PCC = { id: 'apple-private-cloud-compute', configSha256: 'fm-serve', runtime: 'fm-serve', runtimeVersion: 'macos-27', fixture: false, contextTokens: 0 };
const PAID = paidModelOf(PAID_DEFAULT_MODEL)!;

type Body = Record<string, any>;
const json = (x: unknown) => new Response(JSON.stringify(x), { headers: { 'Content-Type': 'application/json' } });
const frames = (id: string, identity: unknown) => [{ type: 'started', identity }, { type: 'text', text: 'Pixelburg is the capital.' }, { type: 'metrics', outputTokens: 4, promptTokens: 60 }, { type: 'completed', metrics: { completionMs: 3 } }].map(f => JSON.stringify({ ...f, requestId: id })).join('\n') + '\n';
/** The stand-in launcher for /launcher/tai/{local,pcc}/*: every url and body is kept. */
function launcher() {
  const urls: string[] = [], gens: Body[] = [], primes: Body[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input); urls.push(path); const body: Body = init?.body ? JSON.parse(String(init.body)) : {};
    if (path.endsWith('/status')) return json({ state: 'ready', pccCheck: { available: true }, configured: { pythonExists: true, modelExists: true, profileKnown: true }, health: { identity: IDENTITY } });
    if (path.endsWith('/launch') || path.endsWith('/stop') || path.endsWith('/cancel')) return json({ ok: true });
    if (path.endsWith('/prime')) { primes.push(body); return json({ remembered: true, ms: 1 }); }
    if (!path.endsWith('/generate')) return new Response('{}', { status: 404 });
    gens.push(body);
    return new Response(frames(body.requestId, path.includes('/pcc/') ? PCC : IDENTITY), { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
  }) as typeof fetch;
  return { fetchImpl, urls, gens, primes };
}
const settle = (ms = 40) => new Promise<void>(r => setTimeout(r, ms));
const until = async (f: () => boolean) => { for (let i = 0; i < 400 && !f(); i++) await settle(5); };
const sansId = (b: Body) => { const { requestId: _r, ...rest } = b; return rest; };
/** A body with the turn's clock line masked (the one sentence that reads the Mac's clock), so two requests compare. */
const same = (b: Body) => JSON.stringify(sansId(b)).replace(/Right now it is .*?by Ty's Mac clock\./g, 'NOW');
const sysOf = (b: Body): string => String(b.messages[0].content);
const lastUser = (b: Body): string => String(b.messages.at(-1).content).replace(/Right now it is .*?by Ty's Mac clock\./g, 'NOW');
const toolNames = (b: Body): string[] => (b.tools ?? []).map((t: { function: { name: string } }) => t.function.name);
const descOf = (tools: readonly any[], n: string): string => tools.find(t => t.function.name === n).function.description;
const ctxOf = (id = 'c-1') => ({ turnIndex: 1, origin: 'typed', currentTurnId: id, sessionId: 's-b', history: [], signal: new AbortController().signal, behaviorText: loadTaiBehavior().text, onText: () => {}, onReceipt: () => {}, onRoute: () => {} }) as unknown as TaiResponderContext;
const other = (name: string): TaiResponder => ({ source: 'qwen-local', label: name, streaming: true, model: { requested: name, resolved: name }, async availability() { return { available: true, state: 'ready' }; }, async prepare() {}, async close() {}, async respond() { throw new Error(`${name} must not be asked here`); } }) as unknown as TaiResponder;
const reset = () => { setArrangementForRun(null); globalThis.localStorage.removeItem(QWEN_TOOLS_KEY); resetPaidChoiceForTests(); saveDeepBrain('pcc'); };
/** A run's settings holding a wording and its seat's own list (the private cloud's is the short list, the paid brain's the full one), so only the wording differs from no run. */
const run = (w: ToolWording | null, list: 'short' | 'full' = 'short') => setArrangementForRun(w ? { arrangement: 'deep-first', deepTools: true, toolList: list, wording: w } : null);
const toolList = (_c: unknown, brain?: 'pcc' | 'paid' | 'local') => turnToolsFor(deepToolList(brain), { screen: true });

/** One turn on the local seat (his Deep brain Qwen, the trial switch on) under a wording; the warm read is the host's (seatTools in the wording). */
async function localTurn(w: ToolWording) {
  reset(); setQwenTools(true); saveDeepBrain('qwen'); run(w);
  const L = launcher();
  const qwen = createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1, seatTools: () => wordedTools(toolList(undefined, 'local'), toolWordingNow('local')), seatRule: () => toolRuleFor(toolWordingNow('local')) } as never)   // v6.8.8.9 s3 (A2): the host passes the seat's rule; it ends her system message as unknown as TaiResponder;
  const seat = createDeepSeat({ pcc: other('pcc'), qwen, setting: () => 'qwen', cloudAllowed: () => true, limit: async () => null, preference: () => 'automatic', toolList, idleStopMs: 1 } as never);
  await seat.prepare!(new AbortController().signal); await until(() => L.primes.length >= 1);
  const out = await seat.respond(SAY, ctxOf());
  await seat.close!(); setArrangementForRun(null);
  return { L, out };
}
/** One turn on the private cloud (transport pcc) under a run's wording (null: no run at all). */
async function pccTurn(w: ToolWording | null) {
  reset(); run(w);
  const L = launcher();
  const pcc = createQwenResponder({ transport: 'pcc', fetchImpl: L.fetchImpl, pollMs: 1 } as never) as unknown as TaiResponder;
  const seat = createDeepSeat({ pcc, qwen: other('qwen'), setting: () => 'pcc', cloudAllowed: () => true, limit: async () => null, preference: () => 'automatic', toolList, idleStopMs: 1 } as never);
  await seat.prepare!(new AbortController().signal);
  const out = await seat.respond(SAY, ctxOf());
  await seat.close!(); setArrangementForRun(null);
  return { L, out };
}
/** One turn on the paid brain (transport paid, a stand-in `paid.generate`) under a run's wording. */
async function paidTurn(w: ToolWording | null) {
  reset(); run(w, 'full');
  const gens: Body[] = [];
  const generate = (async (body: Body) => { gens.push(JSON.parse(JSON.stringify(body))); return new Response(frames(body.requestId, paidIdentity(PAID)), { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } }); }) as never;
  const paid = createQwenResponder({ transport: 'paid', pollMs: 1, fetchImpl: (async () => new Response('{}', { status: 404 })) as typeof fetch, paid: { generate, readiness: () => ({ ready: true, model: PAID }) } } as never) as unknown as TaiResponder;
  await paid.prepare!(new AbortController().signal);
  const seat = createDeepSeat({ pcc: other('pcc'), qwen: other('qwen'), paid, paidState: () => ({ chosen: true, name: PAID.label, ready: true, withheld: null }), setting: () => 'pcc', cloudAllowed: () => true, limit: async () => null, preference: () => 'automatic', toolList, idleStopMs: 1 } as never);
  await seat.prepare!(new AbortController().signal);
  const out = await seat.respond(SAY, ctxOf());
  await seat.close!(); setArrangementForRun(null);
  return { gens, out };
}

/* ───────────────────────── the wordings themselves (turn/tools.ts) ───────────────────────── */
proves({ ...C, id: 'v6889.s2.b1.w0_is_todays_the_same_tool_objects_and_the_rule_exactly_and_w1_and_w2_change_three_descriptions_and_the_rule', sourceRef: 'turn/tools.ts wordedTools, toolRuleFor, TOOL_WORDINGS, W1_RULE_LINE, TOOLS_PERSONA_LINE' }, () => {
  assert.deepEqual([...TOOL_WORDINGS], WORDINGS);
  const w0 = wordedTools(LIST, 'W0'); assert.equal(w0.length, LIST.length); w0.forEach((t, i) => assert.equal(t, LIST[i], 'W0: the very same tool objects'));
  assert.equal(toolRuleFor('W0'), TURN_TOOLS_RULE, 'W0\'s rule is TURN_TOOLS_RULE exactly');
  assert.equal(toolRuleFor('W1'), `${TURN_TOOLS_RULE} ${W1_RULE_LINE}`); assert.equal(toolRuleFor('W2'), `${TURN_TOOLS_RULE} ${W1_RULE_LINE} ${TOOLS_PERSONA_LINE}`);
  for (const w of ['W1', 'W2'] as const) {
    const t = wordedTools(LIST, w); assert.deepEqual(t.map(x => x.function.name), LIST.map(x => x.function.name), `${w}: the same tools in the same order`);
    for (const x of t) { const was = LIST.find(y => y.function.name === x.function.name)!; if (REWORDED.includes(x.function.name)) assert.notEqual(x.function.description, was.function.description, `${w}: ${x.function.name} is reworded`); else assert.equal(x, was, `${w}: ${x.function.name} is untouched`); assert.deepEqual(x.function.parameters, was.function.parameters, `${w}: ${x.function.name}'s parameters are as they were`); }
  }
  assert.deepEqual(wordedTools(LIST, 'W1'), wordedTools(LIST, 'W2'), 'W2 words the tools as W1 does; its difference is the persona line');
  assert.ok(!JSON.stringify(LIST).includes(W1_RULE_LINE) && !TURN_TOOLS_RULE.includes(TOOLS_PERSONA_LINE));
});

/* ───────────────────────── the local seat's request body, per wording ───────────────────────── */
const local: Record<string, Awaited<ReturnType<typeof localTurn>>> = {};
for (const w of WORDINGS) local[w] = await localTurn(w);

await provesAsync({ ...C, id: 'v6889.s2.b1.under_w0_the_local_workers_body_carries_todays_descriptions_and_turn_tools_rule_exactly', sourceRef: 'brains/deepSeat.ts toolsOffer (wordedTools, toolRuleFor) → qwenResponder.ts local request; router/intents.ts toolWordingNow' }, async () => {
  const { L, out } = local.W0!; assert.equal(out, 'Pixelburg is the capital.'); assert.equal(L.gens.length, 1);
  assert.ok(L.urls.every(u => u.startsWith('/launcher/tai/local/')), `only the local worker was asked: ${[...new Set(L.urls)].join(', ')}`);
  assert.deepEqual(L.gens[0]!.tools, LIST, 'today\'s tools, description for description'); assert.equal(JSON.stringify(L.gens[0]!.tools), JSON.stringify(LIST));
  const sys = sysOf(L.gens[0]!); assert.ok(sys.endsWith(TURN_TOOLS_RULE), 'the rule is TURN_TOOLS_RULE, at the end of her system message (v6.8.8.9 s3 A2)'); assert.ok(!sys.includes(W1_RULE_LINE) && !sys.includes(TOOLS_PERSONA_LINE), 'with no line of W1 or W2'); assert.equal(lastUser(L.gens[0]!).includes(TURN_TOOLS_RULE), false, 'and not in the turn\'s message');
});

await provesAsync({ ...C, id: 'v6889.s2.b1.under_w1_wait_remember_and_look_up_are_reworded_and_the_rule_gains_its_line', sourceRef: 'turn/tools.ts W1_DESCRIPTIONS, W1_RULE_LINE via brains/deepSeat.ts toolsOffer' }, async () => {
  const { L } = local.W1!; assert.equal(L.gens.length, 1); const b = L.gens[0]!;
  assert.deepEqual(toolNames(b), LIST.map(t => t.function.name)); assert.deepEqual(b.tools, wordedTools(LIST, 'W1'));
  for (const n of REWORDED) assert.notEqual(descOf(b.tools, n), descOf(LIST, n), `${n} is reworded`);
  for (const t of LIST.filter(x => !REWORDED.includes(x.function.name))) assert.deepEqual(b.tools.find((x: any) => x.function.name === t.function.name), t, `${t.function.name} is as it was`);
  const sys = sysOf(b); assert.ok(sys.endsWith(`${TURN_TOOLS_RULE} ${W1_RULE_LINE}`), 'the rule with W1\'s line, ending her system message'); assert.ok(!sys.includes(TOOLS_PERSONA_LINE), 'and not W2\'s persona line');
});

await provesAsync({ ...C, id: 'v6889.s2.b2.under_w2_the_persona_line_rides_in_the_system_message_with_the_rule_and_the_tools_are_w1s', sourceRef: 'turn/tools.ts TOOLS_PERSONA_LINE, toolRuleFor(W2) via brains/deepSeat.ts toolsOffer' }, async () => {
  const { L } = local.W2!; const b = L.gens[0]!;
  assert.deepEqual(b.tools, wordedTools(LIST, 'W2')); assert.deepEqual(b.tools, local.W1!.L.gens[0]!.tools, 'the tools are W1\'s');
  assert.ok(sysOf(b).endsWith(toolRuleFor('W2')), 'the rule, W1\'s line and the persona line, ending her system message (v6.8.8.9 s3 A2)');
  assert.equal(lastUser(b).includes(TOOLS_PERSONA_LINE), false, 'not in the turn\'s own message');
});

await provesAsync({ ...C, id: 'v6889.s2.b2.the_system_message_differs_across_the_three_wordings_by_its_rule_only_and_so_does_all_but_the_tools_while_the_turns_message_is_identical', sourceRef: 'qwenResponder.ts stableLayout (the rule rides in the turn\'s message); a wording never costs the warm read' }, async () => {
  const [a, b, c] = WORDINGS.map(w => local[w]!.L.gens[0]!);
  assert.equal(a!.messages[0].role, 'system'); assert.equal(sysOf(b!).replace(toolRuleFor('W1'), TURN_TOOLS_RULE), sysOf(a!), 'the system message differs by the rule only (W1)');
  assert.equal(sysOf(c!).replace(toolRuleFor('W2'), TURN_TOOLS_RULE), sysOf(a!), 'the system message differs by the rule only (W2)');
  assert.equal(lastUser(b!), lastUser(a!), 'the turn\'s own message is the same (W1): the rule is not in it (v6.8.8.9 s3 A2)'); assert.equal(lastUser(c!), lastUser(a!), 'and the same (W2)');
  const { tools: _t0, messages: _m0, ...r0 } = sansId(a!), { tools: _t1, messages: _m1, ...r1 } = sansId(b!), { tools: _t2, messages: _m2, ...r2 } = sansId(c!);
  assert.deepEqual(r1, r0); assert.deepEqual(r2, r0);
  for (const w of WORDINGS) {   // the warm read before the turn carries the wording's tools and the same start
    const { L } = local[w]!; assert.ok(L.primes.length >= 1, `${w}: a warm read`); assert.deepEqual(L.primes[0]!.tools, L.gens[0]!.tools, `${w}: the first warm read carries the wording's tools`);
    assert.equal(JSON.stringify(L.primes[0]!.messages[0]), JSON.stringify(L.gens[0]!.messages[0]), `${w}: and the very system message the request starts with`);
  }
});

/* ───────────────────────── the private cloud and the paid brain: whatever wording a run sets ───────────────────────── */
await provesAsync({ ...C, id: 'v6889.s2.b1.the_private_clouds_body_is_byte_identical_whatever_wording_a_run_sets_and_as_with_no_run', sourceRef: 'router/intents.ts toolWordingNow (W0 for pcc) → brains/deepSeat.ts toolsOffer; transport pcc, /launcher/tai/pcc/generate' }, async () => {
  const none = await pccTurn(null), runs = [await pccTurn('W0'), await pccTurn('W1'), await pccTurn('W2')];
  assert.equal(none.L.gens.length, 1); assert.ok(none.L.urls.some(u => u === '/launcher/tai/pcc/generate'), 'the private cloud\'s route'); assert.ok(none.L.urls.every(u => !u.includes('/local/')), 'never the local worker');
  assert.ok(Array.isArray(none.L.gens[0]!.tools) && none.L.gens[0]!.tools.length > 0, 'it is handed her tools'); assert.deepEqual(none.L.gens[0]!.tools, LIST, 'in today\'s words');
  for (const [i, r] of runs.entries()) { assert.equal(r.L.gens.length, 1); assert.equal(same(r.L.gens[0]!), same(none.L.gens[0]!), `${WORDINGS[i]}: byte-identical to the request with no run`); assert.ok(r.L.urls.every(u => u.startsWith('/launcher/tai/pcc/')), 'only the private cloud\'s routes'); }
  assert.ok(lastUser(none.L.gens[0]!).includes(TURN_TOOLS_RULE) && !lastUser(none.L.gens[0]!).includes(W1_RULE_LINE));
});

await provesAsync({ ...C, id: 'v6889.s2.b1.the_paid_brains_body_is_byte_identical_whatever_wording_a_run_sets_and_as_with_no_run', sourceRef: 'router/intents.ts toolWordingNow (W0 for paid) → brains/deepSeat.ts toolsOffer; transport paid (paid.generate)' }, async () => {
  const none = await paidTurn(null), runs = [await paidTurn('W0'), await paidTurn('W1'), await paidTurn('W2')];
  assert.equal(none.gens.length, 1); assert.ok(Array.isArray(none.gens[0]!.tools) && none.gens[0]!.tools.length > 0, 'it is handed her tools'); assert.ok(lastUser(none.gens[0]!).includes(TURN_TOOLS_RULE));
  for (const [i, r] of runs.entries()) { assert.equal(r.gens.length, 1); assert.equal(same(r.gens[0]!), same(none.gens[0]!), `${WORDINGS[i]}: byte-identical to the request with no run`); }
  assert.ok(!same(none.gens[0]!).includes(W1_RULE_LINE) && !same(none.gens[0]!).includes(TOOLS_PERSONA_LINE));
});

/* ───────────────────────── which wording a seat is given ───────────────────────── */
proves({ ...C, id: 'v6889.s2.b1.toolWordingNow_is_w0_for_the_private_cloud_and_the_paid_brain_always_and_the_local_seats_is_the_runs_or_the_live_table', sourceRef: 'router/intents.ts toolWordingNow, LIVE_TOOL_WORDING, setArrangementForRun' }, () => {
  setArrangementForRun(null);
  // v6.8.8.9 s3 (0.1): the local seat's live wording is W1 (pinned in v6889-s3-gate-0.ts); here it is read from the table.
  assert.equal(LIVE_TOOL_WORDING.pcc, 'W0'); assert.equal(LIVE_TOOL_WORDING.paid, 'W0'); assert.ok(WORDINGS.includes(LIVE_TOOL_WORDING.local), 'the local seat\'s live wording is one of the three');
  for (const b of ['pcc', 'paid', 'local'] as const) assert.equal(toolWordingNow(b), LIVE_TOOL_WORDING[b], `${b}: no run`);
  for (const w of WORDINGS) { run(w); assert.equal(toolWordingNow('local'), w, `local: the run's ${w}`); assert.equal(toolWordingNow('pcc'), 'W0', `pcc: W0 under a run of ${w}`); assert.equal(toolWordingNow('paid'), 'W0', `paid: W0 under a run of ${w}`); }
  setArrangementForRun({ arrangement: 'deep-first', deepTools: true, toolList: 'short' }); assert.equal(toolWordingNow('local'), LIVE_TOOL_WORDING.local, 'a run that sets no wording: the live one');
  setArrangementForRun(null); assert.equal(toolWordingNow('local'), LIVE_TOOL_WORDING.local, 'the run is cleared');
});

/* ───────────────────────── no sentence of the replay is in any wording ───────────────────────── */
proves({ claim: undefined as never, evidence: 'source-static' as const, id: 'v6889.s2.b2.no_sentence_of_the_replay_script_is_in_any_wording_of_the_descriptions_the_rules_or_the_persona_line', sourceRef: 'turn/tools.ts (W1_DESCRIPTIONS, W1_RULE_LINE, TOOLS_PERSONA_LINE); scripts/probe/replay-script.json' }, () => {
  const turns = (JSON.parse(readFileSync('scripts/probe/replay-script.json', 'utf8')) as { turns: Array<{ id: string; text: string }> }).turns;
  assert.equal(turns.length, 30); const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ');
  const text = (w: ToolWording) => norm([toolRuleFor(w), TOOLS_PERSONA_LINE, ...wordedTools(LIST, w).map(t => `${t.function.name} ${t.function.description} ${JSON.stringify(t.function.parameters)}`)].join('\n'));
  for (const w of ['W1', 'W2'] as const) for (const t of turns) { assert.ok(t.text.trim().length > 0); assert.equal(text(w).includes(norm(t.text)), false, `${w} holds the replay's sentence ${t.id}`); }
  for (const w of WORDINGS) assert.ok(text(w).length > 200, 'the check reads real text');
});

finishEvidenceSuite('v6.8.8.9 s2 Gate B: three wordings of her tools per seat (W0 is today\'s; W1 and W2 on the local seat only; the private cloud and the paid brain byte for byte)');
