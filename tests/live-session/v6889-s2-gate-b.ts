// v6.8.8.9 session 2, Gate B (B1, B2, B5): what each brain in the deep seat is given of her tools. v6.9.1 s1 (rule 19): there were three
// wordings (W0, W1, W2) and a run could set one; there is one list in one wording now (turn/tools.ts spineTools, SPINE_RULE and the
// Capability Card), so this proves that. The proofs of W1's and W2's own words and of toolWordingNow went with the things they proved.
// Proved at the engine's seam (house rule 22): the real deep seat (brains/deepSeat.ts createDeepSeat) over the real qwenResponder.ts (the local
// transport, the private cloud's, and the paid brain's with a stand-in `paid.generate`), under router/intents.ts setArrangementForRun; the body
// the local worker's /launcher/tai/local/generate fetch receives is kept and read. Made-up sentences, no Mac, no model, no network beyond
// loopback. $0.
// Proves: every brain is handed the same tools; the local seat's request carries them with the rule and the card at the end of its system
//   message (not in the turn's message), the same whether a run holds its settings or not and whether an errand waits; the warm read carries the
//   very tools and start; the private cloud's and the paid brain's bodies carry the rule in the turn's message and are byte-identical with and
//   without a run. No sentence of the replay's script is in the tools or their rule.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createDeepSeat, saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { loadTaiBehavior } from '../../src/utils/tai/behaviorPrefs';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { QWEN_TOOLS_KEY, setQwenTools } from '../../src/utils/tai/brains/localSeat';
import { setArrangementForRun } from '../../src/utils/tai/router/intents';
import { spineTools, SPINE_RULE } from '../../src/utils/tai/turn/tools';
import { liveSeatTools } from '../../src/utils/tai/turn/liveRequest';
import { paidIdentity } from '../../src/utils/tai/brains/paidBrain';
import { paidModelOf, PAID_DEFAULT_MODEL, resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const LIST = spineTools();
const RULE = liveSeatTools(false).rule;   // SPINE_RULE and the Capability Card of what is offered, as host.ts builds it
const SAY = 'Tell me something.';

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
const ctxOf = (id = 'c-1') => ({ turnIndex: 1, origin: 'typed', currentTurnId: id, sessionId: 's-b', history: [], signal: new AbortController().signal, behaviorText: loadTaiBehavior().text, onText: () => {}, onReceipt: () => {}, onRoute: () => {} }) as unknown as TaiResponderContext;
const other = (name: string): TaiResponder => ({ source: 'qwen-local', label: name, streaming: true, model: { requested: name, resolved: name }, async availability() { return { available: true, state: 'ready' }; }, async prepare() {}, async close() {}, async respond() { throw new Error(`${name} must not be asked here`); } }) as unknown as TaiResponder;
const reset = () => { setArrangementForRun(null); globalThis.localStorage.removeItem(QWEN_TOOLS_KEY); resetPaidChoiceForTests(); saveDeepBrain('pcc'); };
/** A run's settings (v6.9.1 s1: an arrangement and whether the tools are on; no list and no wording to name). */
const run = (held: boolean) => setArrangementForRun(held ? { arrangement: 'deep-first', deepTools: true } : null);
const toolList = () => spineTools();
const toolRule = () => RULE;

/** One turn on the local seat (his Deep brain Qwen, the trial switch on); the warm read is the host's (seatTools, seatRule). */
async function localTurn(held: boolean, extra: Record<string, unknown> = {}) {
  reset(); setQwenTools(true); saveDeepBrain('qwen'); run(held);
  const L = launcher();
  const qwen = createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1, seatTools: () => toolList(), seatRule: () => RULE } as never) as unknown as TaiResponder;   // v6.8.8.9 s3 (A2): the host passes the seat's rule; it ends her system message
  const seat = createDeepSeat({ pcc: other('pcc'), qwen, setting: () => 'qwen', cloudAllowed: () => true, limit: async () => null, preference: () => 'automatic', toolList, toolRule, idleStopMs: 1 } as never);
  await seat.prepare!(new AbortController().signal); await until(() => L.primes.length >= 1);
  const out = await seat.respond(SAY, { ...ctxOf(), ...extra } as TaiResponderContext);
  await seat.close!(); setArrangementForRun(null);
  return { L, out };
}
/** One turn on the private cloud (transport pcc), with or without a run. */
async function pccTurn(held: boolean) {
  reset(); run(held);
  const L = launcher();
  const pcc = createQwenResponder({ transport: 'pcc', fetchImpl: L.fetchImpl, pollMs: 1 } as never) as unknown as TaiResponder;
  const seat = createDeepSeat({ pcc, qwen: other('qwen'), setting: () => 'pcc', cloudAllowed: () => true, limit: async () => null, preference: () => 'automatic', toolList, toolRule, idleStopMs: 1 } as never);
  await seat.prepare!(new AbortController().signal);
  const out = await seat.respond(SAY, ctxOf());
  await seat.close!(); setArrangementForRun(null);
  return { L, out };
}
/** One turn on the paid brain (transport paid, a stand-in `paid.generate`), with or without a run. */
async function paidTurn(held: boolean) {
  reset(); run(held);
  const gens: Body[] = [];
  const generate = (async (body: Body) => { gens.push(JSON.parse(JSON.stringify(body))); return new Response(frames(body.requestId, paidIdentity(PAID)), { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } }); }) as never;
  const paid = createQwenResponder({ transport: 'paid', pollMs: 1, fetchImpl: (async () => new Response('{}', { status: 404 })) as typeof fetch, paid: { generate, readiness: () => ({ ready: true, model: PAID }) } } as never) as unknown as TaiResponder;
  await paid.prepare!(new AbortController().signal);
  const seat = createDeepSeat({ pcc: other('pcc'), qwen: other('qwen'), paid, paidState: () => ({ chosen: true, name: PAID.label, ready: true, withheld: null }), setting: () => 'pcc', cloudAllowed: () => true, limit: async () => null, preference: () => 'automatic', toolList, toolRule, idleStopMs: 1 } as never);
  await seat.prepare!(new AbortController().signal);
  const out = await seat.respond(SAY, ctxOf());
  await seat.close!(); setArrangementForRun(null);
  return { gens, out };
}

/* ───────────────────────── the one wording (turn/tools.ts) ───────────────────────── */
proves({ ...C, id: 'v6889.s2.b1.w0_is_todays_the_same_tool_objects_and_the_rule_exactly_and_w1_and_w2_change_three_descriptions_and_the_rule', sourceRef: 'turn/tools.ts spineTools, SPINE_RULE; turn/liveRequest.ts liveSeatTools' }, () => {
  // v6.9.1 s1 (rule 19): one list and one rule; the same inputs give the same text, and the rule is SPINE_RULE with the card after it.
  assert.equal(JSON.stringify(spineTools()), JSON.stringify(LIST), 'the same list word for word');
  assert.equal(liveSeatTools(false).rule, RULE); assert.ok(RULE.startsWith(`${SPINE_RULE}\n\n## Capabilities (live)`), 'the rule, then the card');
  assert.deepEqual(liveSeatTools(false).tools, LIST, 'the seat\'s own list is that list');
});

/* ───────────────────────── the local seat's request body ───────────────────────── */
const local = { none: await localTurn(false), held: await localTurn(true), waits: await localTurn(false, { errandQuestion: 'Which made-up day do you leave?' }) };

await provesAsync({ ...C, id: 'v6889.s2.b1.under_w0_the_local_workers_body_carries_todays_descriptions_and_turn_tools_rule_exactly', sourceRef: 'brains/deepSeat.ts toolsOffer → qwenResponder.ts local request' }, async () => {
  const { L, out } = local.none; assert.equal(out, 'Pixelburg is the capital.'); assert.equal(L.gens.length, 1);
  assert.ok(L.urls.every(u => u.startsWith('/launcher/tai/local/')), `only the local worker was asked: ${[...new Set(L.urls)].join(', ')}`);
  assert.equal(JSON.stringify(L.gens[0]!.tools), JSON.stringify(LIST), 'the one list, description for description');
  const sys = sysOf(L.gens[0]!); assert.ok(sys.endsWith(RULE), 'the rule and the card, at the end of her system message (v6.8.8.9 s3 A2)'); assert.equal(lastUser(L.gens[0]!).includes(SPINE_RULE), false, 'and not in the turn\'s message');
});

await provesAsync({ ...C, id: 'v6889.s2.b2.the_system_message_differs_across_the_three_wordings_by_its_rule_only_and_so_does_all_but_the_tools_while_the_turns_message_is_identical', sourceRef: 'qwenResponder.ts stableLayout (the rule rides in the system message); nothing of a run or a waiting errand costs the warm read' }, async () => {
  const [a, b, c] = [local.none, local.held, local.waits].map(x => x.L.gens[0]!);
  assert.equal(a!.messages[0].role, 'system'); assert.equal(sysOf(b!), sysOf(a!), 'the same system message under a run'); assert.equal(sysOf(c!), sysOf(a!), 'and while an errand waits');
  assert.deepEqual(b!.tools, a!.tools); assert.deepEqual(c!.tools, a!.tools, 'the same tools whatever waits');
  assert.equal(lastUser(b!), lastUser(a!), 'the turn\'s own message is the same under a run');
  assert.ok(lastUser(c!).includes('Which made-up day do you leave?') && !JSON.stringify([c!.tools, sysOf(c!)]).includes('made-up day'), 'what waits rides in the turn\'s message only');
  for (const [name, x] of Object.entries(local)) {   // the warm read before the turn carries the very tools and start
    const { L } = x; assert.ok(L.primes.length >= 1, `${name}: a warm read`); assert.deepEqual(L.primes[0]!.tools, L.gens[0]!.tools, `${name}: the first warm read carries the tools`);
    assert.equal(JSON.stringify(L.primes[0]!.messages[0]), JSON.stringify(L.gens[0]!.messages[0]), `${name}: and the very system message the request starts with`);
  }
});

/* ───────────────────────── the private cloud and the paid brain ───────────────────────── */
await provesAsync({ ...C, id: 'v6889.s2.b1.the_private_clouds_body_is_byte_identical_whatever_wording_a_run_sets_and_as_with_no_run', sourceRef: 'brains/deepSeat.ts toolsOffer; transport pcc, /launcher/tai/pcc/generate' }, async () => {
  const none = await pccTurn(false), held = await pccTurn(true);
  assert.equal(none.L.gens.length, 1); assert.ok(none.L.urls.some(u => u === '/launcher/tai/pcc/generate'), 'the private cloud\'s route'); assert.ok(none.L.urls.every(u => !u.includes('/local/')), 'never the local worker');
  assert.deepEqual(none.L.gens[0]!.tools, LIST, 'it is handed the same tools as the local seat');
  assert.equal(held.L.gens.length, 1); assert.equal(same(held.L.gens[0]!), same(none.L.gens[0]!), 'byte-identical to the request with no run'); assert.ok(held.L.urls.every(u => u.startsWith('/launcher/tai/pcc/')), 'only the private cloud\'s routes');
  assert.ok(lastUser(none.L.gens[0]!).includes(SPINE_RULE), 'the rule rides in the turn\'s message');
});

await provesAsync({ ...C, id: 'v6889.s2.b1.the_paid_brains_body_is_byte_identical_whatever_wording_a_run_sets_and_as_with_no_run', sourceRef: 'brains/deepSeat.ts toolsOffer; transport paid (paid.generate)' }, async () => {
  const none = await paidTurn(false), held = await paidTurn(true);
  assert.equal(none.gens.length, 1); assert.deepEqual(none.gens[0]!.tools, LIST, 'it is handed the same tools'); assert.ok(lastUser(none.gens[0]!).includes(SPINE_RULE));
  assert.equal(held.gens.length, 1); assert.equal(same(held.gens[0]!), same(none.gens[0]!), 'byte-identical to the request with no run');
});

/* ───────────────────────── no sentence of the replay is in any wording ───────────────────────── */
proves({ claim: undefined as never, evidence: 'source-static' as const, id: 'v6889.s2.b2.no_sentence_of_the_replay_script_is_in_any_wording_of_the_descriptions_the_rules_or_the_persona_line', sourceRef: 'turn/tools.ts (spineTools, SPINE_RULE); scripts/probe/replay-script.json' }, () => {
  const turns = (JSON.parse(readFileSync('scripts/probe/replay-script.json', 'utf8')) as { turns: Array<{ id: string; text: string }> }).turns;
  assert.equal(turns.length, 30); const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ');
  const text = norm([RULE, ...spineTools({ desktop: ['finder', 'browser_tab', 'clipboard'], vision: true, document: true, code: true, webErrands: true }).map(t => `${t.function.name} ${t.function.description} ${JSON.stringify(t.function.parameters)}`)].join('\n'));
  for (const t of turns) { assert.ok(t.text.trim().length > 0); assert.equal(text.includes(norm(t.text)), false, `the tools hold the replay's sentence ${t.id}`); }
  assert.ok(text.length > 200, 'the check reads real text');
});

finishEvidenceSuite('v6.8.8.9 s2 Gate B: one list of tools in one wording for every brain in the deep seat (v6.9.1 s1, rule 19)');
