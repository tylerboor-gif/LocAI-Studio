// v6.8.8.6 session 5A, Gate K (evidence), the parts that run in this process.
// K4 (the heard-word check, the offer's subject and the five-word rule) was retired in session 5B R4: heardWord.ts is deleted and the
//   query writer replaces it (tests/live-session/v6886-s5b-gate-r-query.ts).
// K5: the first turn's decision carries the lessons, and Apple's session opens with the learned habits. Real modules:
//   telemetry/client.ts (readLearned, learnedRead, setLearnedForTests), router.ts createTypedRouter on its default decision
//   (the native transport and the telemetry transport are scripted), appleBrain.ts (prepare, appleLightOpened) and
//   insights/client.ts (appleLightForEvals through evalsRun).
// Made-up data only; no test reads today's date. $0, no network beyond loopback.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { createTypedRouter, RULES_READ_BOUND_MS } from '../../src/utils/tai/router/router';
import { createAppleBrain, appleLightOpened, APPLE_IDENTITY_LINE, NO_TOOLS_NEEDED_LINE } from '../../src/utils/tai/brains/appleBrain';
import { readLearned, learnedRead, learnedNow, setLearnedForTests, setTelemetryTransportForTests } from '../../src/utils/tai/telemetry/client';
import { evalsRun } from '../../src/utils/tai/insights/client';
import type { TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const realSetTimeout = globalThis.setTimeout;
const settle = (ms = 60) => new Promise<void>(r => realSetTimeout(r, ms));
const until = async (f: () => boolean, label: string, ms = 4000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await new Promise<void>(r => realSetTimeout(r, 5)); } };

/* ── K5: the learned copy is read before the first decision and before Apple's session opens ── */
const LESSONS_TEXT = 'Lessons from your own turns: a question about a tide table is a web lookup.';
const rulesBody = (extra: Record<string, unknown> = {}) => ({ thresholds: { minSamples: 5, demoteRate: 0.3, windowTurns: 50 }, rules: [], changes: [], lessons: { rev: 3, text: LESSONS_TEXT }, fit: { minScore: null }, habits: { rev: 2, deep: '', apple: 'Keep light answers to one short sentence.' }, ...extra });
/** The telemetry launcher with the first rules read held by the test (`reads[0].release()` answers it; later reads answer at once); `count` counts the reads. */
function rulesLauncher(mode: 'at-once' | 'held' | 'failing' = 'held') {
  const reads: Array<{ release: () => void }> = []; let count = 0;
  const f = (async (input: RequestInfo | URL) => {
    if (!String(input).includes('/telemetry/rules')) return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    count++;
    if (mode === 'failing') return new Response(JSON.stringify({ error: 'down' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
    if (mode === 'at-once' || count > 1) return new Response(JSON.stringify(rulesBody()), { status: 200, headers: { 'Content-Type': 'application/json' } });   // 'held' holds the first read only
    return new Promise<Response>(res => reads.push({ release: () => res(new Response(JSON.stringify(rulesBody()), { status: 200, headers: { 'Content-Type': 'application/json' } })) }));
  }) as typeof fetch;
  return { f, reads, count: () => count };
}
const NO_LESSONS = { lessons: null, fit: null, habits: null };
proves({ ...C, id: 'v6886.s5a.k5_setLearnedForTests_sets_the_copy_and_whether_it_was_read', sourceRef: 'telemetry/client.ts setLearnedForTests, learnedRead, learnedNow' }, () => {
  setLearnedForTests(NO_LESSONS, false); assert.equal(learnedRead(), false, 'a fresh page has read nothing');
  setLearnedForTests({ lessons: { rev: 1, text: 'x' }, fit: null, habits: null }); assert.equal(learnedRead(), true, 'by default a test copy counts as read'); assert.equal(learnedNow().lessons?.text, 'x');
  setLearnedForTests(NO_LESSONS, false);
});
await provesAsync({ ...C, id: 'v6886.s5a.k5_readLearned_awaits_the_first_read_bounded_and_is_immediate_once_read', sourceRef: 'telemetry/client.ts readLearned(boundMs, read), routingRulesForRouter' }, async () => {
  try {
    // an injected read that finishes in time: the copy is read (the injected read sets nothing itself, so the flag stays down)
    setLearnedForTests(NO_LESSONS, false);
    const L = rulesLauncher('held'); setTelemetryTransportForTests(L.f);
    const p = readLearned(2000); await until(() => L.reads.length === 1, 'the rules read started');
    assert.equal(learnedRead(), false, 'not read until the launcher answers'); L.reads[0].release();
    assert.equal(await p, true, 'read within the bound'); assert.equal(learnedRead(), true); assert.equal(learnedNow().lessons?.text, LESSONS_TEXT); assert.equal(learnedNow().habits?.apple, 'Keep light answers to one short sentence.');
    // once read: immediate, no second read
    const t0 = Date.now(); assert.equal(await readLearned(5000), true); assert.ok(Date.now() - t0 < 100, 'immediate once read'); assert.equal(L.count(), 1, 'no second read');
    // a read slower than the bound: the bound ends the wait, the answer is false, nothing throws, the copy stays empty
    setLearnedForTests(NO_LESSONS, false); const S = rulesLauncher('held'); setTelemetryTransportForTests(S.f);
    const slow = await readLearned(30); assert.equal(slow, false, 'bounded: the read was not finished'); assert.equal(learnedNow().lessons, null);
    S.reads[0].release(); await settle(30); assert.equal(learnedRead(), true, 'the read that was still in flight lands later and the copy fills');
    // a failing read: false, no throw, the copy stays empty
    setLearnedForTests(NO_LESSONS, false); const F = rulesLauncher('failing'); setTelemetryTransportForTests(F.f);
    assert.equal(await readLearned(500), false); assert.equal(learnedRead(), false); assert.equal(learnedNow().lessons, null);
    // an injected read function is the one used
    let called = 0; assert.equal(await readLearned(50, async () => { called++; }), false, 'an injected read that sets nothing leaves the flag down'); assert.equal(called, 1);
    assert.equal(await readLearned(50, () => { throw new Error('sync throw'); }).catch(() => 'threw'), 'threw', 'a read that throws before it returns a promise is the caller\'s fault');
  } finally { setTelemetryTransportForTests(null); setLearnedForTests(NO_LESSONS, false); }
});

/** The default router (its own decision and facts over the scripted native transport) on a text no light rule recognizes. */
const TURN1 = 'Could you walk me through how glaciers carve a valley over thousands of years?';
function nativeDecisions() {
  const decisions: Array<{ instructions: string; schema: string }> = [];
  const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (!String(input).endsWith('/tai/native/invoke')) return new Response('{}', { status: 404, headers: { 'Content-Type': 'application/json' } });
    const b = JSON.parse(String(init?.body)); if (b.op !== 'decide') return new Response('{}', { status: 404 });
    const schema = String(b.args.schema.name); const values = schema === 'TaiTurnFacts' ? { request: 'none' } : schema === 'TaiTurnAct' ? { act_for_me: false } : { intent: 'unknown', fast_lane_ok: false, needs_fresh_information: false, reasoning_depth: 'moderate', needs_frontier: false, about_ty: false };
    if (schema === 'TaiTurnRoute') decisions.push({ instructions: String(b.args.instructions), schema });   // only the routing decision (TaiTurnRoute) is counted: the facts, own-call (TaiTurnAct) and the on-device command read (TaiMacCommandAct, live since Gate L) run beside it and carry no lessons
    return new Response(JSON.stringify({ t: 'result', result: { values, ms: 5 }, receipt: {} }) + '\n', { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
  }) as typeof fetch;
  return { decisions, f };
}
const ctxFor = (id: string) => ({ turnIndex: 1, sessionId: 'k5', currentTurnId: id, history: [], onText: () => undefined, onRoute: () => undefined }) as unknown as TaiResponderContext;
await provesAsync({ ...C, id: 'v6886.s5a.k5_the_first_decision_of_a_page_carries_the_lessons_when_the_rules_read_lands_in_time', sourceRef: 'router.ts createTypedRouter (awaits the bounded first rules read before decide), telemetry/client.ts learnedRead' }, async () => {
  const N = nativeDecisions(); setNativeTransportForTests(N.f);
  try {
    assert.ok(RULES_READ_BOUND_MS >= 200, 'the bound leaves room for a read that takes 120 ms');
    // turn 1 of a page: nothing read yet, the read answers 120 ms later (inside the bound)
    setLearnedForTests(NO_LESSONS, false);
    const L = rulesLauncher('held'); setTelemetryTransportForTests(L.f);
    const route = createTypedRouter({ record: () => undefined });
    const run = route(TURN1, ctxFor('t1'), { appleReady: true });
    await until(() => L.reads.length >= 1, 'the rules read started');
    assert.equal(N.decisions.length, 0, 'the decision waits for the first read (it did not run on the empty copy)');
    await settle(120); L.reads[0].release();
    const d1 = await run;
    assert.equal(N.decisions.length, 1, 'one decision'); assert.ok(N.decisions[0].instructions.includes(LESSONS_TEXT), 'the first decision\'s instructions carry the lessons');
    assert.equal(d1.tier, 'apple-model', 'a model decision, not a light rule');
    // turn 2 asks again with the copy already read: no wait on a read, the lessons are there
    const before = Date.now(); const route2 = await route(TURN1 + ' Please.', ctxFor('t2'), { appleReady: true });
    assert.equal(N.decisions.length, 2); assert.ok(N.decisions[1].instructions.includes(LESSONS_TEXT)); assert.ok(Date.now() - before < RULES_READ_BOUND_MS, 'turn 2 did not wait on a read'); assert.equal(route2.tier, 'apple-model');
  } finally { setNativeTransportForTests(null); setTelemetryTransportForTests(null); setLearnedForTests(NO_LESSONS, false); }
});
await provesAsync({ ...C, id: 'v6886.s5a.k5_a_rules_read_slower_than_the_bound_does_not_hold_the_first_decision_and_a_failing_read_does_not_stop_it', sourceRef: 'router.ts RULES_READ_BOUND_MS, readLearned never throws' }, async () => {
  const N = nativeDecisions(); setNativeTransportForTests(N.f);
  try {
    setLearnedForTests(NO_LESSONS, false);
    const S = rulesLauncher('held'); setTelemetryTransportForTests(S.f);
    const route = createTypedRouter({ record: () => undefined });
    const late = realSetTimeout(() => S.reads[0]?.release(), RULES_READ_BOUND_MS + 400);   // the stuck read lands after the bound (a live timer keeps the test's loop open; the router's own bound timer is not)
    const t0 = Date.now(); const d = await route(TURN1, ctxFor('s1'), { appleReady: true }); const took = Date.now() - t0;
    assert.equal(d.tier, 'apple-model'); assert.equal(N.decisions.length, 1);
    assert.ok(took >= RULES_READ_BOUND_MS - 50, `the decision waited for the bound (${took} ms), not for the stuck read`); assert.ok(took < RULES_READ_BOUND_MS + 1500, `and not much longer (${took} ms)`);
    assert.ok(!N.decisions[0].instructions.includes(LESSONS_TEXT), 'the read had not landed: the decision runs without lessons rather than hold the turn');
    await until(() => learnedRead(), 'the late read landed', 3000); clearTimeout(late); assert.ok(learnedNow().lessons?.text === LESSONS_TEXT, 'it fills the copy for the turns after');
    // a failing read: the decision still runs, once
    setLearnedForTests(NO_LESSONS, false); const F = rulesLauncher('failing'); setTelemetryTransportForTests(F.f); N.decisions.length = 0;
    const route2 = createTypedRouter({ record: () => undefined });
    const d2 = await route2(TURN1, ctxFor('s2'), { appleReady: true }); assert.equal(d2.tier, 'apple-model'); assert.equal(N.decisions.length, 1, 'one decision');
  } finally { setNativeTransportForTests(null); setTelemetryTransportForTests(null); setLearnedForTests(NO_LESSONS, false); }
});

/* ── K5: Apple's session opens with the learned habits; the check-up asks under what a light turn runs under ── */
const posted: Array<Record<string, any>> = [];
async function evalsPosted(): Promise<string | undefined> {
  const realFetch = globalThis.fetch; posted.length = 0;
  globalThis.fetch = (async (_u: unknown, init?: { body?: string }) => { posted.push(JSON.parse(init?.body ?? '{}')); return new Response(JSON.stringify({ runId: 'r' }), { headers: { 'content-type': 'application/json' } }); }) as never;
  try { await evalsRun({ skillIds: ['carries-conversation'], subjects: ['apple'], size: 'quick' }); } finally { globalThis.fetch = realFetch; }
  return posted[0]?.appleLightInstructions;
}
const HABIT = 'Keep light answers to one short sentence.';
await provesAsync({ ...C, id: 'v6886.s5a.k5_before_any_session_the_checkup_asks_under_the_light_persona_with_the_learned_habits', sourceRef: 'insights/client.ts appleLightForEvals (readLearned, appleLightOpened null)' }, async () => {
  try {
    assert.equal(appleLightOpened(), null, 'the premise: no Apple session has opened in this page');
    setLearnedForTests(NO_LESSONS, false);
    const L = rulesLauncher('held'); setTelemetryTransportForTests(L.f);
    const p = evalsPosted(); await until(() => L.reads.length >= 1, 'the check-up read the learned copy'); L.reads[0].release();
    const light = await p;
    assert.ok(light, 'the run carries light instructions'); assert.ok(light!.includes(HABIT), 'the learned habit is in what the check-up asks under');
    assert.ok(light!.endsWith(`${APPLE_IDENTITY_LINE}\n\n${NO_TOOLS_NEEDED_LINE}`), 'and it still closes on the identity line and the no-tools sentence');
  } finally { setTelemetryTransportForTests(null); setLearnedForTests(NO_LESSONS, false); }
});

type Sent = Array<{ op: string; args: Record<string, any> }>;
const appleStandIn = (sent: Sent) => (async (_app: string, _module: string, op: string, args: Record<string, any>) => {
  sent.push({ op, args });
  if (op === 'availability') return { result: { state: 'available', detail: '', osBuild: 'test' }, receipt: {} };
  if (op === 'open') return { result: { guardrails: 'default', workingProfile: 'turn-profiles', profiles: 'native', turnLine: true }, receipt: {} };
  if (op === 'countTokens') return { result: { counts: (args.texts as string[]).map(t => Math.ceil(t.length / 4)) }, receipt: {} };
  return { result: {}, receipt: {} };
}) as never;
await provesAsync({ ...C, id: 'v6886.s5a.k5_apples_session_opens_with_the_learned_habits_and_prepare_never_waits_past_the_bound', sourceRef: 'appleBrain.ts prepare (readLearned(800) beside the note), appleLightOpened' }, async () => {
  try {
    // the rules read lands 100 ms into prepare: the session opens with the habits, so the light profile carries them from its first turn
    setLearnedForTests(NO_LESSONS, false);
    const L = rulesLauncher('held'); setTelemetryTransportForTests(L.f);
    const sent: Sent = [], brain = createAppleBrain({ invoke: appleStandIn(sent), tools: true, sessionPrefix: 'k5', loadNote: async () => undefined });
    const prep = brain.prepare!(new AbortController().signal); await until(() => L.reads.length === 1, 'prepare read the learned copy');
    assert.equal(sent.filter(s => s.op === 'open').length, 0, 'the session is not opened before the read is in'); await settle(100); L.reads[0].release(); await prep;
    const opens = sent.filter(s => s.op === 'open'); assert.ok(opens.length >= 1);
    const withLight = opens.find(o => o.args.lightInstructions); assert.ok(withLight, 'the tool session opened with the light profile');
    assert.ok(String(withLight!.args.lightInstructions).includes(HABIT), 'the light instructions carry the learned habit from the first open');
    assert.equal(appleLightOpened(), withLight!.args.lightInstructions, 'the brain keeps what its session opened with, for the check-up');
    assert.equal(opens.filter(o => o.args.lightInstructions).length, 1, 'opened once, not reopened when the habits arrived'); await brain.close?.();
    // read already done: prepare adds no second read
    const sent2: Sent = [], b2 = createAppleBrain({ invoke: appleStandIn(sent2), tools: true, sessionPrefix: 'k5b', loadNote: async () => undefined });
    await b2.prepare!(new AbortController().signal); assert.equal(L.count(), 1, 'a copy already read is not read again'); await b2.close?.();
    // a read that never lands: prepare still finishes inside its bound (800 ms) and the session opens without habits
    setLearnedForTests(NO_LESSONS, false); const S = rulesLauncher('held'); setTelemetryTransportForTests(S.f);
    const sent3: Sent = [], b3 = createAppleBrain({ invoke: appleStandIn(sent3), tools: true, sessionPrefix: 'k5c', loadNote: async () => undefined });
    const t0 = Date.now(); await b3.prepare!(new AbortController().signal); const took = Date.now() - t0;
    assert.ok(took < 800 + 2500, `prepare did not wait on a stuck read (${took} ms)`); assert.ok(sent3.some(s => s.op === 'open'), 'the session opened without habits');
    assert.ok(!String(sent3.find(s => s.op === 'open' && s.args.lightInstructions)?.args.lightInstructions ?? '').includes(HABIT), 'no habit was invented'); await b3.close?.();
  } finally { setTelemetryTransportForTests(null); setLearnedForTests(NO_LESSONS, false); }
});
await provesAsync({ ...C, id: 'v6886.s5a.k5_after_a_session_opened_the_checkup_asks_under_exactly_what_it_opened_with', sourceRef: 'insights/client.ts appleLightForEvals → appleLightOpened()' }, async () => {
  try {
    assert.ok(appleLightOpened(), 'the premise: the test above opened a session with light instructions');
    setLearnedForTests(NO_LESSONS);   // the copy says nothing now; the opened text is what counts
    assert.equal(await evalsPosted(), appleLightOpened(), 'the check-up carries what the last session really opened with');
  } finally { setLearnedForTests(NO_LESSONS, false); }
});

finishEvidenceSuite('v6.8.8.6 session 5A Gate K (K5 only; K4 retired in 5B R4): the first decision carries the lessons and Apple opens with the learned habits (K5): all production assertions passed');
