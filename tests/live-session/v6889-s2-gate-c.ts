// v6.8.8.9 session 2, Gate C (C1 to C5): a keep claim stands only on a keep the turn's record shows, for every seat; LocAI's own
// line when a tool ran and she said nothing; a sentence said once; an exchange whose action was not done is not carried or
// summarised; two Mac-history cases ask again after a failure. Proved at the engine's seam (house rules 7, 13, 22): the real
// deep seat (brains/deepSeat.ts createDeepSeat) over the real qwenResponder.ts (the local transport and the private cloud's),
// behind the real capabilities/actionTruth.ts withActionTruth, and the body each worker's fetch (or the paid and Cloud Pro
// engines' generate) is handed. The stand-in launcher answers /launcher/tai/{local,pcc}/* as scripts/locai-qwen-worker.py and
// fm serve do (status ready with a valid identity equal to the profile in scripts/local-models.json; NDJSON frames started, text,
// tool {id,name,arguments}, metrics, completed). What her calls reach is real: turn/deepTools.ts runDeepTool (remember over a
// stand-in keeper that returns the keeper's own outcomes, calculate exactly). Made-up sentences, a fixed clock, no Mac, no model,
// no network. $0.
// Proves: C1 a keep claim ("I've got that down: …") with no remember call ends as KEEP_NOT_DONE with route keepClaim 'replaced', on
//   the local seat and the private cloud; with remember run and kept it stands, on both; a keep the keeper refused is not a keep;
//   a memory.remember action 'verified' on the turn lets it stand, any other state says 'Correction: ' + what the action's record says; a reply that claims nothing is unchanged; claimsKeep
//   reads the forms of a keep claim and not an offer. C2 remember kept and the seat's second answer empty (or its worker refusing)
//   gives "Kept in your Memory." as the reply, marked as LocAI's on the route (host.whole), on the local seat and the private cloud;
//   calculate gives "<expression> is <result>."; words of hers beside the call keep their place and the line is a marked tail;
//   keptSaidLine for each outcome. C3 the local seat's second request carries the said-before line; the private cloud's, Cloud
//   Pro's and the paid brain's request bodies are byte-identical with and without saidThisTurn; a sentence already said is said
//   once (withoutRepeats and through the seat). C4 carryThread leaves out an exchange whose action was not done and carries a done
//   one; the observer's summary and noticer input leave it out; an echo still is left out; actionNotDone reads macCommand
//   outcome/then/steps and deepTool failed. C5 the two Mac-history cases and their histories render a not-done call through
//   qwenHistory, the app's own rendering of the history a request carries.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createDeepSeat, saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { QWEN_TOOLS_KEY, setQwenTools } from '../../src/utils/tai/brains/localSeat';
import { resetPaidChoiceForTests, setPaidChoice } from '../../src/utils/tai/brains/paidChoice';
import { paidModelOf, PAID_DEFAULT_MODEL, paidIdentity } from '../../src/utils/tai/brains/paidBrain';
import { CLOUD_PRO_IDENTITY } from '../../src/utils/tai/brains/cloudPro';
import { createQwenResponder, saidBeforeLine, qwenHistory } from '../../src/utils/tai/qwenResponder';
// v6.9.1 s1 (rule 19): one list for every deep brain (spineTools): remember is memory, calculate is web, Mac commands are mac_hands.
import { spineTools } from '../../src/utils/tai/turn/tools';
import { keptSaidLine, NOT_CALCULATED_SAID, withoutRepeats, type DeepToolDeps } from '../../src/utils/tai/turn/deepTools';
import { withActionTruth, KEEP_NOT_DONE, KEEP_NOT_KNOWN } from '../../src/utils/tai/capabilities/actionTruth';
import { claimsKeep, setActionState, resetActionStatesForTests, actionSentence } from '../../src/utils/tai/capabilities/actionState';
import { leftOutTurns, actionNotDone, summaryToSave } from '../../src/utils/tai/memory/rollingSummary';
import { carryThread } from '../../src/utils/tai/memory/thread';
import { createMemoryObserver, endedSession, notDoneIds } from '../../src/utils/tai/memory/observer';
import { offeredNames } from '../../src/utils/tai/turn/deepHistory';
import type { TaiSessionV1, TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
// @ts-expect-error the probe kit's own module, plain JavaScript
import { MAC_HISTORY_SENTENCES, FAILED_HISTORIES, historyOf, MAC_HISTORY_TURNS } from '../../scripts/probe/probes/replay-readers-lib.mjs';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const NOW = new Date(2031, 0, 6, 9, 0, 0);   // a made-up fixed morning (never today)
const CLAIM = "I've got that down: your brother's name is Oswin.";

const PROFILE = (JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { profiles: Array<{ key: string; id: string; runtime: string; runtimeVersion: string; contextTokens: number }> }).profiles.find(p => p.key === 'qwen3.5-4b')!;
const IDENTITY = { id: PROFILE.id, runtime: PROFILE.runtime, runtimeVersion: PROFILE.runtimeVersion, configSha256: 'a'.repeat(64), contextTokens: PROFILE.contextTokens, fixture: false };
const PCC = { id: 'apple-private-cloud-compute', configSha256: 'fm-serve', runtime: 'fm-serve', runtimeVersion: 'macos-27', fixture: false, contextTokens: 0 };

type Frame = Record<string, unknown>;
type Body = Record<string, any>;
const reply = (text: string): Frame[] => (text ? [{ type: 'text', text }] : []);
const callFrame = (name: string, args: Record<string, unknown>, id = 'call_1'): Frame => ({ type: 'tool', id, name, arguments: JSON.stringify(args) });
/** The stand-in launcher for /launcher/tai/{local,pcc}/*: every path is kept; the Nth generate (of either route) is answered by `script(n, body, route)`;
 *  a script that returns 'refuse' is answered 503 (the worker refusing). */
function launcher(script: (n: number, body: Body, route: 'local' | 'pcc') => Frame[] | 'refuse') {
  const urls: string[] = [], gens: Body[] = [];
  const json = (x: unknown) => new Response(JSON.stringify(x), { headers: { 'Content-Type': 'application/json' } });
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input); urls.push(path); const body: Body = init?.body ? JSON.parse(String(init.body)) : {};
    if (path.endsWith('/status')) return json({ state: 'ready', configured: { pythonExists: true, modelExists: true, profileKnown: true }, health: { identity: IDENTITY } });
    if (path.endsWith('/launch') || path.endsWith('/stop') || path.endsWith('/cancel')) return json({ ok: true });
    if (path.endsWith('/prime')) return json({ remembered: true, ms: 1 });
    if (!path.endsWith('/generate')) return new Response('{}', { status: 404 });
    gens.push(body);
    const route = path.includes('/pcc/') ? 'pcc' : 'local', out = script(gens.length, body, route);
    if (out === 'refuse') return new Response(JSON.stringify({ code: 'worker-refused' }), { status: 503, headers: { 'Content-Type': 'application/json' } });
    const frames: Frame[] = [{ type: 'started', identity: route === 'pcc' ? PCC : IDENTITY }, ...out, { type: 'metrics', outputTokens: 4, promptTokens: 60 }, { type: 'completed', metrics: { completionMs: 3 } }];
    return new Response(frames.map(f => JSON.stringify({ ...f, requestId: body.requestId })).join('\n') + '\n', { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
  }) as typeof fetch;
  return { fetchImpl, urls, gens };
}
const lastUser = (b: Body): string => String((b.messages as Array<{ role: string; content: string }>).at(-1)!.content);
const sansId = (b: Body) => { const { requestId: _r, ...rest } = b; return rest; };
const same = (b: Body) => JSON.stringify(sansId(b)).replace(/Right now it is .*?by Ty's Mac clock\./g, 'NOW');   // the turn's clock line masked (the one sentence that reads the Mac's clock)
const user = (id: string, text: string) => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', status: 'final', revisions: 0, startedAt: 1, updatedAt: 1, text }) as unknown as TaiTurnV1;

type Seat = 'local' | 'pcc';
interface Ran { out: string; said: string[]; routes: Array<Record<string, any>>; gens: Body[]; urls: string[] }
interface Rig { seat: Seat; script: (n: number, body: Body, route: Seat) => Frame[] | 'refuse'; deps?: DeepToolDeps; truth?: boolean; say?: string; sessionId: string; turnId?: string; before?: () => void; /** false: no onText (the reply is what the seat returns) */ stream?: boolean }
let turnNo = 0;
/** One turn through the real deep seat (behind the real action-truth guard unless `truth` is false) over the real responders and the stand-in launcher. */
async function converse(o: Rig): Promise<Ran> {
  globalThis.localStorage.removeItem(QWEN_TOOLS_KEY); resetPaidChoiceForTests(); resetActionStatesForTests();
  if (o.seat === 'local') { setQwenTools(true); saveDeepBrain('qwen'); } else saveDeepBrain('pcc');
  const L = launcher(o.script), routes: Array<Record<string, any>> = [], said: string[] = [];
  const qwen = createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1 } as never) as TaiResponder;
  const pcc = createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1, transport: 'pcc' } as never) as TaiResponder;
  const seat = createDeepSeat({ pcc, qwen, setting: () => o.seat === 'local' ? 'qwen' : 'pcc', cloudAllowed: () => true, limit: async () => null, preference: () => 'automatic',
    toolList: () => spineTools({ screen: true }), toolDeps: { now: () => NOW, browsers: () => [], ...(o.deps ?? {}) }, idleStopMs: 1 } as never);
  await seat.prepare!(new AbortController().signal);
  o.before?.();
  const top = o.truth === false ? seat : withActionTruth(seat);
  const turnId = o.turnId ?? `c-turn-${++turnNo}`;
  const out = await top.respond(o.say ?? 'Remember that my brother is Oswin.', { turnIndex: 1, origin: 'typed', currentTurnId: turnId, sessionId: o.sessionId, history: [], signal: new AbortController().signal,
    ...(o.stream === false ? {} : { onText: (t: string) => { said.push(t); } }), onReceipt: () => {}, onRoute: (r: Record<string, any>) => { routes.push(r); } } as unknown as TaiResponderContext);
  await seat.close!();
  return { out, said, routes, gens: L.gens, urls: L.urls };
}
const keeper = (outcome: Record<string, unknown>, calls: Array<Record<string, unknown>> = []) => (async (o: Record<string, unknown>) => { calls.push(o); return { line: 'Kept: Oswin.', ...outcome }; }) as never;
const routeOf = (r: Ran, key: string) => r.routes.find(x => key in x);
const reset = () => { globalThis.localStorage.removeItem(QWEN_TOOLS_KEY); resetPaidChoiceForTests(); resetActionStatesForTests(); saveDeepBrain('pcc'); };
const SEATS: Seat[] = ['local', 'pcc'];

/* ───────────────────────── C1: a keep claim stands only on a keep the turn's record shows ───────────────────────── */
proves({ ...C, id: 'v6889.s2.c1.claimsKeep_reads_the_forms_of_a_keep_claim_and_not_an_offer_or_a_plain_sentence', sourceRef: 'capabilities/actionState.ts claimsKeep (KEEP_CLAIM)' }, () => {
  for (const s of ["I've got that down: your brother's name is Oswin.", "I'll remember that.", "I have noted that down for you.", "I've saved that.", "I've made a note of it.", "I will keep that in mind and I'll remember it.", "I’ve got it down."]) assert.equal(claimsKeep(s), true, s);
  for (const s of ['Your brother is called Oswin.', 'Do you want me to remember that?', 'Oswin is a lovely name.', "I've added it to your list.", 'He wrote that down himself.']) assert.equal(claimsKeep(s), false, s);
});

for (const seat of SEATS) {
  await provesAsync({ ...C, id: `v6889.s2.c1.${seat}_seat_a_keep_claim_with_no_remember_call_ends_as_KEEP_NOT_DONE_and_the_route_says_replaced`, sourceRef: 'capabilities/actionTruth.ts withActionTruth (claimsKeep, KEEP_NOT_DONE) around brains/deepSeat.ts' }, async () => {
    reset(); const calls: Array<Record<string, unknown>> = [];
    const r = await converse({ seat, sessionId: `c1-none-${seat}`, deps: { keep: keeper({ outcome: 'kept' }, calls) }, script: () => reply(CLAIM) });
    assert.equal(r.gens.length, 1, 'she answered once and called nothing'); assert.equal(calls.length, 0, 'the keeper was never asked');
    assert.equal(r.out, KEEP_NOT_DONE, 'her claim is replaced by LocAI\'s own words'); assert.equal(r.said.join(''), KEEP_NOT_DONE, 'and the claim itself was never shown');
    assert.ok(!r.out.includes('Oswin') && !r.said.join('').includes('got that down'));
    assert.equal(routeOf(r, 'keepClaim')!.keepClaim, 'replaced'); assert.equal(routeOf(r, 'kept'), undefined, 'nothing kept on the record');
    assert.equal(r.routes.find(x => x.deepBrain)!.deepBrain, seat === 'local' ? 'qwen' : 'pcc');
  });

  await provesAsync({ ...C, id: `v6889.s2.c1.${seat}_seat_with_remember_run_and_kept_the_claim_stands`, sourceRef: 'capabilities/actionTruth.ts withActionTruth (doneOnRoute kept); turn/deepTools.ts runDeepTool remember' }, async () => {
    reset(); const calls: Array<Record<string, unknown>> = [];
    const r = await converse({ seat, sessionId: `c1-kept-${seat}`, deps: { keep: keeper({ outcome: 'kept', memoryId: 'mem-9' }, calls) }, script: () => [...reply(CLAIM), callFrame('memory', { action: 'remember', fact: "Ty's brother is called Oswin." })] });
    assert.equal(calls.length, 1, 'the keeper ran once'); assert.equal(calls[0]!.text, "Ty's brother is called Oswin."); assert.equal(calls[0]!.explicit, true);
    assert.equal(r.out, CLAIM, 'her sentence stands'); assert.equal(r.said.join(''), CLAIM); assert.equal(routeOf(r, 'keepClaim'), undefined, 'nothing replaced');
    assert.equal(routeOf(r, 'kept')!.kept.outcome, 'kept'); assert.equal(r.gens.length, 1, 'her words were enough: no second request');
  });

  await provesAsync({ ...C, id: `v6889.s2.c1.${seat}_seat_a_keep_the_keeper_refused_is_not_a_keep_and_her_claim_is_replaced`, sourceRef: 'withActionTruth: done has no kept; runDeepTool remember (not-kept: LocAI says why)' }, async () => {
    reset();
    const r = await converse({ seat, sessionId: `c1-refused-${seat}`, deps: { keep: keeper({ outcome: 'not-kept', refused: 'not-explicit', line: '' }) }, script: () => [...reply(CLAIM), callFrame('memory', { action: 'remember', fact: "Ty's brother is called Oswin." })] });
    assert.ok(r.out.startsWith(KEEP_NOT_DONE), `the claim is replaced first: ${r.out}`); assert.ok(!r.out.includes('got that down') && !r.out.includes('Oswin'));
    assert.equal(routeOf(r, 'keepClaim')!.keepClaim, 'replaced'); assert.equal(routeOf(r, 'kept')!.kept.outcome, 'not-kept');
  });
}

await provesAsync({ ...C, id: 'v6889.s2.c1.a_memory_remember_action_on_the_turn_lets_a_keep_claim_stand_only_when_verified_and_otherwise_says_what_is_known', sourceRef: 'withActionTruth (actionStatesFor memory.remember: verified stands; else Correction + actionSentence)' }, async () => {
  reset();
  for (const state of ['authorized', 'executing', 'verified', 'unknown', 'failed', 'refused'] as const) {
    const stands = state === 'verified';
    const turnId = `c1-action-${state}`;
    const r = await converse({ seat: 'pcc', sessionId: `c1-action-${state}`, turnId, script: () => reply(CLAIM), before: () => setActionState({ turnId, capabilityId: 'memory.remember', title: 'Remember', state }) });
    assert.equal(r.out, stands ? CLAIM : ['failed', 'refused'].includes(state) ? `Correction: ${actionSentence({ turnId, capabilityId: 'memory.remember', title: 'Remember', state, at: 0 } as never)}` : KEEP_NOT_KNOWN, `memory.remember ${state}`);   // v6.9 s6 (C1.3): a state that says nothing of the result is said as that
  }
  const plain = await converse({ seat: 'local', sessionId: 'c1-plain', script: () => reply('Your brother is called Oswin, you said.') });
  assert.equal(plain.out, 'Your brother is called Oswin, you said.', 'a reply that claims no keep is unchanged'); assert.equal(routeOf(plain, 'keepClaim'), undefined);
});

/* ───────────────────────── C2: LocAI's own line when a tool ran and she said nothing ───────────────────────── */
proves({ ...C, id: 'v6889.s2.c2.keptSaidLine_is_LocAIs_own_words_for_each_outcome_of_the_keeper', sourceRef: 'turn/deepTools.ts keptSaidLine' }, () => {
  assert.equal(keptSaidLine('kept'), 'Kept in your Memory.'); assert.equal(keptSaidLine('already'), 'That is already in your Memory.'); assert.equal(keptSaidLine('corrected'), 'Your Memory is corrected.'); assert.equal(keptSaidLine('removed'), 'That is out of your Memory now.');
});

for (const seat of SEATS) {
  for (const how of ['empty', 'refused'] as const) {
    await provesAsync({ ...C, id: `v6889.s2.c2.${seat}_seat_remember_kept_and_the_second_answer_${how}_gives_Kept_in_your_Memory_as_LocAIs_line`, sourceRef: 'turn/deepTools.ts runDeepTool remember → orLine (host.whole)' }, async () => {
      reset();
      const r = await converse({ seat, sessionId: `c2-${how}-${seat}`, deps: { keep: keeper({ outcome: 'kept', memoryId: 'mem-2' }) }, script: n => (n === 1 ? [callFrame('memory', { action: 'remember', fact: "Ty's brother is called Oswin." })] : how === 'empty' ? [] : 'refuse') });
      assert.equal(r.gens.length, 2, 'the call, then the second answer (which said nothing)');
      assert.equal(r.out, 'Kept in your Memory.'); assert.equal(r.said.join(''), 'Kept in your Memory.', 'it is also what was shown');
      const host = r.routes.find(x => x.host?.kind === 'status')!; assert.equal(host.host.whole, true, 'marked as LocAI\'s whole reply'); assert.equal(host.answeredBy, 'none'); assert.match(host.reason, /said nothing\. LocAI said its own line \(C2\)/);
      assert.equal(routeOf(r, 'kept')!.kept.outcome, 'kept'); assert.equal(routeOf(r, 'keepClaim'), undefined, 'a line of LocAI\'s is not a claim of hers');
    });
  }
}

await provesAsync({ ...C, id: 'v6889.s2.c2.calculate_with_an_empty_second_answer_is_LocAIs_own_result_and_a_sum_it_cannot_do_is_said_so', sourceRef: 'turn/deepTools.ts runDeepTool calculate → orLine, NOT_CALCULATED_SAID' }, async () => {
  reset();
  const ok = await converse({ seat: 'local', sessionId: 'c2-calc', say: 'What is 15% of 80?', script: n => (n === 1 ? [callFrame('web', { action: 'calculate', expression: '15% * 80' })] : []) });
  assert.match(ok.out, /^.*15.* is 12\.$/); assert.equal(ok.said.join(''), ok.out); assert.equal(ok.routes.find(x => x.host?.kind === 'status')!.host.whole, true);
  const bad = await converse({ seat: 'pcc', sessionId: 'c2-calc-bad', say: 'What is the made-up sum?', script: n => (n === 1 ? [callFrame('web', { action: 'calculate', expression: 'sin(3)' })] : 'refuse') });
  assert.equal(bad.out, NOT_CALCULATED_SAID); assert.equal(bad.said.join(''), NOT_CALCULATED_SAID);
});

await provesAsync({ ...C, id: 'v6889.s2.c2.words_of_hers_beside_a_calculate_call_keep_their_place_and_LocAIs_line_is_a_marked_tail', sourceRef: 'orLine (tailChars)' }, async () => {
  reset();
  const r = await converse({ seat: 'local', sessionId: 'c2-tail', say: 'What is 15% of 80?', script: n => (n === 1 ? [...reply('Let me work that out.'), callFrame('web', { action: 'calculate', expression: '15% * 80' })] : []) });
  assert.ok(r.out.startsWith('Let me work that out. ') && /is 12\.$/.test(r.out), r.out);
  const host = r.routes.find(x => x.host?.kind === 'status')!; assert.equal(host.host.whole, undefined); assert.equal(host.host.tailChars, r.out.length - 'Let me work that out.'.length, 'the tail is LocAI\'s line after a space');
  assert.equal(r.said.join(''), r.out);
});

/* ───────────────────────── C3: a sentence said once; the said-before line only on the local transport ───────────────────────── */
proves({ ...C, id: 'v6889.s2.c3.withoutRepeats_drops_the_sentences_already_in_her_words_and_nothing_else', sourceRef: 'turn/deepTools.ts withoutRepeats' }, () => {
  assert.equal(withoutRepeats('Let me work that out.', 'Let me work that out. It is 12.'), 'It is 12.');
  assert.equal(withoutRepeats('Let me work that out.', '“LET me  work that out! It is 12.”'), 'It is 12.”', 'case, spaces and quote marks aside (the closing mark stays on the sentence that carries it)');
  assert.equal(withoutRepeats('Let me work that out.', 'Let me work that out.'), '');
  assert.equal(withoutRepeats('', 'It is 12.'), 'It is 12.'); assert.equal(withoutRepeats('It is 12.', 'It is 120.'), 'It is 120.', 'a different sentence stays');
});

for (const seat of SEATS) {
  await provesAsync({ ...C, id: `v6889.s2.c3.${seat}_seat_${seat === 'local' ? 'the_second_request_carries_the_said_before_line' : 'the_second_request_has_no_said_before_line'}_and_the_reply_the_seat_returns_says_a_sentence_once`, sourceRef: 'deepTools.ts runDeepTool (again.saidThisTurn, said/withoutRepeats); qwenResponder.ts saidBeforeLine (local transport only)' }, async () => {
    reset(); const WORDS = 'Let me work that out.';
    const script = (n: number) => (n === 1 ? [...reply(WORDS), callFrame('web', { action: 'calculate', expression: '15% * 80' })] : reply(`${WORDS} It is 12.`));
    const r = await converse({ seat, sessionId: `c3-${seat}`, say: 'What is 15% of 80?', script, stream: false, truth: false });
    assert.equal(r.gens.length, 2); assert.ok(r.urls.some(u => u.includes(`/tai/${seat === 'local' ? 'local' : 'pcc'}/generate`)) && r.urls.every(u => seat === 'local' ? !u.includes('/pcc/') : !u.includes('/tai/local/generate')), 'the route of the seat was asked');
    assert.equal(lastUser(r.gens[1]!).includes(saidBeforeLine(WORDS)), seat === 'local', seat === 'local' ? 'the second request tells her what she already said' : 'the private cloud\'s second request does not');
    assert.equal(JSON.stringify(r.gens[0]).includes('You already said this'), false, 'the first request does not');
    if (seat === 'pcc') for (const b of r.gens) assert.equal(JSON.stringify(b).includes('You already said this'), false, 'no said-before line on any private-cloud body');
    assert.equal(r.out, `${WORDS} It is 12.`, 'the sentence she already said is not said again'); assert.equal(r.out.split(WORDS).length - 1, 1);
    // no words before the call: nothing to tell her
    const none = await converse({ seat, sessionId: `c3-none-${seat}`, say: 'What is 15% of 80?', script: n => (n === 1 ? [callFrame('web', { action: 'calculate', expression: '15% * 80' })] : reply('It is 12.')), stream: false, truth: false });
    assert.equal(JSON.stringify(none.gens[1]).includes('You already said this'), false);
  });

  /* The streamed path (what the app uses: onText is set): what is shown and spoken is what is streamed. */
  await provesAsync({ ...C, id: `v6889.s2.c3.${seat}_seat_streamed_the_shown_text_says_a_sentence_once`, sourceRef: 'deepTools.ts runDeepTool (again carries context.onText; withoutRepeats on the returned value only)' }, async () => {
    reset(); const WORDS = 'Let me work that out.';
    const r = await converse({ seat, sessionId: `c3-stream-${seat}`, say: 'What is 15% of 80?', script: n => (n === 1 ? [...reply(WORDS), callFrame('web', { action: 'calculate', expression: '15% * 80' })] : reply(`${WORDS} It is 12.`)) });
    assert.equal(r.said.join('').split(WORDS).length - 1, 1, `what was shown: ${r.said.join('')}`); assert.equal(r.out, `${WORDS} It is 12.`);
  });
}

await provesAsync({ ...C, id: 'v6889.s2.c3.the_private_cloud_cloud_pro_and_paid_request_bodies_are_byte_identical_with_and_without_saidThisTurn_and_the_local_one_differs_by_the_line_alone', sourceRef: 'qwenResponder.ts request body (pcc, cloud-pro, paid transports; local transport)' }, async () => {
  reset(); resetPaidChoiceForTests();
  const ctx = (said?: string) => ({ turnIndex: 1, origin: 'typed', currentTurnId: 'c3-bytes', sessionId: 'c3-bytes', history: [user('u-0', 'Hello there.')], signal: new AbortController().signal, afterTool: true,
    calculated: 'LocAI worked out 15% * 80 exactly: it is 12. Give Ty this result; do not work it out yourself.', onText: () => {}, onReceipt: () => {}, onRoute: () => {}, ...(said ? { saidThisTurn: said } : {}) }) as unknown as TaiResponderContext;
  const frames = (id: string, identity: unknown) => new Response([{ type: 'started', identity }, { type: 'text', text: 'It is 12.' }, { type: 'metrics' }, { type: 'completed' }].map(p => JSON.stringify({ requestId: id, ...p })).join('\n') + '\n', { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
  const seen: Record<string, Body[]> = { local: [], pcc: [], 'cloud-pro': [], paid: [] };
  const model = paidModelOf(PAID_DEFAULT_MODEL)!; setPaidChoice({ model: model.id, level: model.defaultLevel, maxOutput: 2048 });
  const L = launcher((_n, b, route) => { seen[route]!.push(b); return reply('It is 12.'); });
  const make: Record<string, () => TaiResponder> = {
    local: () => createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1 } as never) as TaiResponder,
    pcc: () => createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1, transport: 'pcc' } as never) as TaiResponder,
    'cloud-pro': () => createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1, transport: 'cloud-pro', cloudPro: { generate: (async (b: Body) => { seen['cloud-pro']!.push(b); return frames(b.requestId, CLOUD_PRO_IDENTITY); }) as never, readiness: async () => ({ ready: true as const }) } } as never) as TaiResponder,
    paid: () => createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1, transport: 'paid', paid: { generate: (async (b: Body) => { seen.paid!.push(b); return frames(b.requestId, paidIdentity(model)); }) as never, readiness: () => ({ ready: true as const, model }) } } as never) as TaiResponder,
  };
  const SAID = 'Let me work that out.';
  for (const key of ['pcc', 'cloud-pro', 'paid', 'local']) {
    const r = make[key]!(); await r.prepare!(new AbortController().signal);
    await r.respond('What is 15% of 80?', ctx()); await r.respond('What is 15% of 80?', ctx(SAID));
    const [without, withSaid] = seen[key]!.filter(b => Array.isArray(b.messages));
    assert.ok(without && withSaid, `${key}: two request bodies were handed to the engine`);
    if (key === 'local') {
      assert.notEqual(same(without), same(withSaid), 'local: the requests differ'); assert.ok(lastUser(withSaid).includes(saidBeforeLine(SAID))); assert.equal(lastUser(without).includes('You already said this'), false);
      assert.equal(JSON.stringify(withSaid.messages[0]), JSON.stringify(without.messages[0]), 'local: the system message is the same');
      assert.equal(JSON.stringify(withSaid.messages.slice(0, -1)), JSON.stringify(without.messages.slice(0, -1)), 'local: every message before the final one is the same');
      assert.equal(JSON.stringify({ ...sansId(withSaid), messages: 0 }), JSON.stringify({ ...sansId(without), messages: 0 }), 'local: every other field of the body is the same');
      const tail = (b: Body) => lastUser(b).replace(saidBeforeLine(SAID), '').replace(/\n{3,}/g, '\n\n');
      assert.equal(tail(withSaid), tail(without), 'local: with the line taken out the final message is the same');
    } else assert.equal(same(withSaid), same(without), `${key}: byte-identical with and without saidThisTurn`);
    assert.equal(JSON.stringify(withSaid).includes('You already said this'), key === 'local', `${key}: the line is only on the local transport`);
    await r.close?.();
  }
  resetPaidChoiceForTests();
});

/* ───────────────────────── C4: an exchange whose action was not done is not carried or summarised ───────────────────────── */
const notDoneRoute = { answeredBy: 'none', host: { kind: 'status', whole: true }, macCommand: { kind: 'type_in_app', outcome: 'not-done', by: 'deep-brain', steps: [{ cmd: { kind: 'type_text' }, line: 'I could not type that just now.', outcome: 'not-done' }] } };
const doneRoute = { answeredBy: 'none', host: { kind: 'status', whole: true }, macCommand: { kind: 'set_timer', outcome: 'done', by: 'deep-brain', steps: [{ cmd: { kind: 'set_timer', seconds: 30 }, line: 'Timer set for 30 seconds.', outcome: 'done' }] } };
let at = 0;
const u = (id: string, text: string) => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', revisions: 0, startedAt: ++at, updatedAt: at }) as unknown as TaiTurnV1;
const r = (id: string, text: string, route?: unknown) => ({ id, role: 'assistant', responseId: `resp-${id}`, source: 'qwen-local', generatedText: text, heardText: text, heardMs: 1, delivery: 'completed', status: 'final', ...(route ? { route } : {}), startedAt: ++at, updatedAt: at }) as unknown as TaiTurnV1;
const prior = (turns: TaiTurnV1[]) => ({ sessionId: 'c4-run', mode: 'qwen-apple', endedAt: 10_000, turns, restrictionsKnown: true });
const carried = (turns: TaiTurnV1[]) => carryThread(prior(turns), null, 10_000 + 60_000)?.turns.map(t => t.id) ?? [];

proves({ ...C, id: 'v6889.s2.c4.actionNotDone_reads_the_records_of_a_command_and_a_tool_never_words', sourceRef: 'memory/rollingSummary.ts actionNotDone' }, () => {
  assert.equal(actionNotDone(notDoneRoute), true); assert.equal(actionNotDone(doneRoute), false);
  assert.equal(actionNotDone({ macCommand: { outcome: 'done', then: { outcome: 'not-done' } } }), true, 'the second command of a pair');
  assert.equal(actionNotDone({ macCommand: { outcome: 'done', steps: [{ outcome: 'done' }, { outcome: 'not-done' }] } }), true, 'any step of a chain');
  assert.equal(actionNotDone({ deepTool: { called: ['look_up'], ran: 'look_up', outcome: 'failed' } }), true); assert.equal(actionNotDone({ deepTool: { ran: 'calculate', outcome: 'done' } }), false);
  for (const x of [undefined, null, {}, 'not-done', { macCommand: null }, { macCommand: { outcome: 'asked' } }]) assert.equal(actionNotDone(x), false, JSON.stringify(x));
  assert.equal(actionNotDone({ generatedText: 'I could not do that.' }), false, 'her words say nothing about it');
});

// A reply of hers that carries the failed record beside her own words (a tool of hers that failed, her words kept): in the model's words.
const failedTool = { answeredBy: 'qwen', deepTool: { called: ['look_up'], ran: null, outcome: 'failed' } };
proves({ ...C, id: 'v6889.s2.c4.carryThread_leaves_out_a_not_done_exchange_and_keeps_a_done_one_and_an_echo_is_still_left_out', sourceRef: 'memory/thread.ts carryThread → rollingSummary.ts leftOutTurns(notDone)' }, () => {
  const ASK = 'Look up the made-up studio hours.';
  assert.deepEqual(carried([u('u1', 'Where does the shelf go?'), r('r1', 'Above the desk.'), u('u2', ASK), r('r2', 'I could not read a page for that.', failedTool)]), ['carried:u1', 'carried:r1'], 'the ask and the reply that says so are not carried');
  assert.deepEqual(carried([u('u2', 'What is 15% of 80?'), r('r2', 'It is 12.', { answeredBy: 'qwen', deepTool: { called: ['calculate'], ran: 'calculate', outcome: 'done' } })]), ['carried:u2', 'carried:r2'], 'a done exchange is carried');
  assert.deepEqual(carried([u('u2', ASK), r('r2', 'I could not read a page for that.', failedTool), u('u3', 'What time is it in Pixelburg?'), r('r3', 'It is nine there.')]), ['carried:u3', 'carried:r3']);
  const ECHO = 'Above the desk, about two feet from the wall, is where the shelf would go.';
  assert.deepEqual(carried([u('u1', 'Where does the shelf go?'), r('r1', ECHO), u('u2', ECHO), r('r2', 'Did you mean to say something?')]), ['carried:u1', 'carried:r1'], 'an echo still is left out');
  assert.equal(carryThread(prior([u('u2', ASK), r('r2', 'I could not read a page for that.', failedTool)]), null, 70_000), null, 'nothing else to carry: no thread');
  const turns = [{ id: 'a', role: 'user' }, { id: 'b', role: 'assistant' }, { id: 'c', role: 'user' }, { id: 'd', role: 'assistant' }];
  assert.deepEqual([...leftOutTurns(turns, () => 'words', t => t.id === 'd')].sort(), ['c', 'd'], 'leftOutTurns: the reply and the ask it answered'); assert.deepEqual([...leftOutTurns(turns, () => 'words')], [], 'with no notDone it is what it was');
});

/* The record of a Mac command LocAI could not do carries `host.whole` (mac/commands.ts), LocAI's own line: the model's turn is empty (hostText.ts modelTurn). */
proves({ ...C, id: 'v6889.s2.c4.carryThread_leaves_out_the_ask_whose_mac_command_was_not_done_as_the_app_records_it', sourceRef: 'memory/thread.ts carryThread (delivered filter, then leftOutTurns notDone); mac/commands.ts route host.whole' }, () => {
  const TYPED = 'Type milk and eggs in Notes.';
  assert.deepEqual(carried([u('u1', 'Where does the shelf go?'), r('r1', 'Above the desk.'), u('u2', TYPED), r('r2', 'I could not type that just now.', notDoneRoute)]), ['carried:u1', 'carried:r1'], 'the ask and LocAI\'s line are not carried');
  assert.equal(carryThread(prior([u('u2', TYPED), r('r2', 'I could not type that just now.', notDoneRoute)]), null, 70_000), null, 'nothing else to carry: no thread');
  assert.deepEqual(carried([u('u1', 'Where does the shelf go?'), r('r1', 'Above the desk.'), u('u2', 'Set a timer for 30 seconds.'), r('r2', 'Timer set for 30 seconds.', doneRoute)]).includes('carried:u2'), true, 'a done exchange: its ask is still carried');
});

const obsRun = async (s: TaiSessionV1) => {
  const ended: Array<{ turns: Array<{ id: string; role: string; text: string }>; summary?: string }> = [];
  const obs = createMemoryObserver({ learn: async () => null, used: (async () => []) as never, ended: (async (x: never) => { ended.push(x); return { queued: 1 }; }) as never, active: (async () => ({})) as never, handover: async () => null });
  obs.observe({ type: 'session.stopped', at: 3, epoch: 1 } as never, s);
  for (let i = 0; i < 400 && !ended.length; i++) await new Promise(res => setTimeout(res, 5));
  return ended[0]!;
};
const assistant = (id: string, text: string, route?: unknown) => ({ id, role: 'assistant', generatedText: text, delivery: 'completed', status: 'final', text: '', ...(route ? { route } : {}) });
const user2 = (id: string, text: string) => ({ id, role: 'user', text, status: 'final' });
const session = (turns: unknown[]) => ({ sessionId: 'sess-c4', mode: 'qwen-apple', startedAt: 1, turns }) as unknown as TaiSessionV1;

await provesAsync({ ...C, id: 'v6889.s2.c4.the_observers_summary_and_noticer_input_leave_out_an_exchange_whose_tool_failed', sourceRef: 'memory/observer.ts leftOutOf, notDoneIds, endedSession; rollingSummary.ts summaryToSave' }, async () => {
  const s = session([user2('u1', 'Where should the shelf go?'), assistant('a1', 'Above the desk.'), user2('u2', 'Look up the made-up studio hours.'), assistant('a2', 'I could not read a page for that.', failedTool), user2('u3', 'What is 15% of 80?'), assistant('a3', 'It is 12.', { answeredBy: 'qwen', deepTool: { ran: 'calculate', outcome: 'done' } })]);
  assert.deepEqual([...notDoneIds(s)], ['a2']);
  assert.deepEqual(endedSession(s).turns.map(t => t.id), ['u1', 'a1', 'u3', 'a3'], 'the noticer\'s input and the episode have the done exchanges only');
  assert.deepEqual((await obsRun(s)).turns.map(t => t.id), ['u1', 'a1', 'u3', 'a3'], 'what the observer hands the noticer');
  const all = s.turns.map(t => ({ id: t.id, role: t.role, text: String((t as { text?: string }).text || (t as { generatedText?: string }).generatedText || '') }));
  const out = leftOutTurns(all, t => t.text, t => t.id === 'a2');
  assert.equal(summaryToSave({ ids: ['u1', 'a1'], summary: 'Ty asked where the shelf goes.' }, all, undefined, out), 'Ty asked where the shelf goes. After that: Ty: What is 15% of 80? TIA: It is 12.', 'the saved summary has no not-done exchange');
});

await provesAsync({ ...C, id: 'v6889.s2.c4.the_observers_summary_and_noticer_input_leave_out_the_ask_whose_mac_command_was_not_done_as_the_app_records_it', sourceRef: 'memory/observer.ts leftOutOf (turns without the host-whole reply) over notDoneIds; mac/commands.ts route host.whole' }, async () => {
  const s = session([user2('u1', 'Where should the shelf go?'), assistant('a1', 'Above the desk.'), user2('u2', 'Type milk and eggs in Notes.'), assistant('a2', 'I could not type that just now.', notDoneRoute), user2('u3', 'What is 15% of 80?'), assistant('a3', 'It is 12.', { answeredBy: 'qwen', deepTool: { ran: 'calculate', outcome: 'done' } })]);
  assert.ok(!endedSession(s).turns.some(t => t.id === 'u2'), 'his ask that LocAI could not do is not given to the noticer');
  assert.ok(!(await obsRun(s)).turns.some(t => t.id === 'u2'), 'nor by the observer at the end of the session');
});

/* ───────────────────────── C5: the two Mac-history cases ask again after a failure ───────────────────────── */
proves({ ...C, id: 'v6889.s2.c5.the_two_cases_carry_histories_with_a_not_done_call_that_qwenHistory_renders_as_her_call_and_a_not_done_result', sourceRef: 'scripts/probe/probes/replay-readers-lib.mjs MAC_HISTORY_SENTENCES mh9 mh10, FAILED_HISTORIES, historyOf; qwenResponder.ts qwenHistory; hostText.ts deedCalls' }, () => {
  const cases = (MAC_HISTORY_SENTENCES as Array<{ id: string; text: string; history?: string; mac?: Record<string, unknown> }>).filter(t => t.history);
  assert.deepEqual(cases.map(t => [t.id, t.history]), [['mh9', 'failed-play'], ['mh10', 'failed-open']]);
  assert.equal(historyOf(MAC_HISTORY_SENTENCES[0]), MAC_HISTORY_TURNS, 'the other eight keep the timer history');
  const offered = offeredNames(spineTools());
  const want: Record<string, { ask: string; line: string; args: Record<string, unknown> }> = {
    mh9: { ask: 'Play something by Nina Simone in Music.', line: 'Music did not start playing just now.', args: { action: 'media', media_action: 'play', app: 'music', what: 'Nina Simone', what_is: 'artist' } },
    mh10: { ask: 'Open the Podcasts app.', line: 'Podcasts did not open just now.', args: { action: 'open_app', app: 'Podcasts' } } };
  for (const t of cases) {
    const h = historyOf(t) as TaiTurnV1[]; assert.ok(actionNotDone(h.find(x => x.role === 'assistant')!.route), `${t.id}: the history's reply is a not-done record`);
    const ms = qwenHistory(h, undefined, null, offered).messages as Array<Record<string, any>>, w = want[t.id]!;
    assert.deepEqual(ms.map(m => m.role), ['user', 'assistant', 'tool', 'assistant'], `${t.id}: ask, her call, the result, LocAI's line`);
    assert.equal(ms[0]!.content, w.ask); assert.equal(ms[1]!.tool_calls[0].function.name, 'mac_hands'); assert.deepEqual(JSON.parse(ms[1]!.tool_calls[0].function.arguments), w.args);
    assert.equal(ms[2]!.content, `Not done on that turn. LocAI told Ty then: "${w.line}"`, 'a call that failed is rendered as not done, not as done'); assert.equal(ms[2]!.tool_call_id, ms[1]!.tool_calls[0].id); assert.equal(ms[3]!.content, w.line);
    assert.ok(!JSON.stringify(ms).includes('Done on that turn'));
  }
  assert.deepEqual(Object.keys(FAILED_HISTORIES), ['failed-play', 'failed-open']);
  assert.equal(MAC_HISTORY_SENTENCES.length, 10);
});

reset();
finishEvidenceSuite('v6.8.8.9 s2 Gate C: a keep claim stands only on a keep the record shows (both seats), LocAI\'s own line, a sentence said once, a not-done exchange not carried or summarised, two histories after a failure');
