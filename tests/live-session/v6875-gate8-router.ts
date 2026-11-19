// v6.8.7.5 Gate 8 item 5 — size decides. Whether a request is answered in the conversation or becomes a Hub job is the
// turn's own routing decision (its `work_size` field), judged by the amount of work; rules only guard. A quick lookup is
// never a job. There is no phrase list: the same words go either way with the decision, and words that sound like a
// build stay a reply when the decision says so. Real router, real hybrid brain, real hub/hubTurn.ts; the model that takes
// the decision and the Hub's commands are stand-ins. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createTypedRouter, decisionRequest, type Decide } from '../../src/utils/tai/router/router';
import { ROUTER_SCHEMA, ROUTER_INSTRUCTIONS, DESK_ROUTER_SCHEMA, hubFieldsOf, WORK_SIZE_FIELD } from '../../src/utils/tai/router/intents';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import type { HubSense } from '../../src/utils/tai/hub/seam';
import { taiHubSense, AMBIENT_HUB_LINE } from '../../src/utils/tai/hub/hubTurn';
import { HUB_OFF, setTaiHubHost, resetTaiHubForTests } from '../../src/utils/tai/hub/taiHub';
import { resetHubBridgeForTests, refusedWhileOff } from '../../src/utils/tai/hub/hubBridge';
import { saveHubLimits } from '../../src/utils/tai/hub/hubLimits';
import { HUB_CAPABILITY_ID } from '../../src/utils/tai/capabilities/declared';
import { setDispatchInputsForTests, resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests, setCapabilitySwitch } from '../../src/utils/tai/shortcutPrefs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6875.gate8.size_decides' };
const LOOKUP = 'What is the population of Lisbon?';
const BUILD = 'Make me a small web page with a countdown to Friday at five and a button that resets it, and check that it works.';
const base = { intent: 'unknown', fast_lane_ok: false, needs_fresh_information: false, reasoning_depth: 'moderate', needs_frontier: false };
const FACT = { fact: 'The owner also has the Hub.', jobs: false, listed: [] as string[] };

proves({ ...C, id: 'v6875.gate8.the_decision_gains_one_field_and_is_unchanged_without_the_hub', evidence: 'production-behavior', sourceRef: 'router/router.ts decisionRequest; router/intents.ts hubRouterSchema / hubFieldsOf' }, () => {
  assert.deepEqual(decisionRequest(), { instructions: ROUTER_INSTRUCTIONS, schema: ROUTER_SCHEMA }, 'without the Hub: exactly the decision as it was');
  assert.deepEqual(decisionRequest('desk fact').schema, DESK_ROUTER_SCHEMA);
  const names = (r: ReturnType<typeof decisionRequest>) => r.schema.fields.map(f => (f as { name: string }).name);
  assert.deepEqual(names(decisionRequest(undefined, FACT)), [...ROUTER_SCHEMA.fields.map(f => f.name), 'work_size'], 'with the Hub: one more field');
  assert.deepEqual(names(decisionRequest(undefined, { ...FACT, jobs: true })).slice(-3), ['work_size', 'hub_request', 'hub_job'], 'and two more while TAI has Hub jobs of its own');
  assert.ok(names(decisionRequest('desk fact', FACT)).includes('needs_desk_look'));
  assert.ok(decisionRequest(undefined, FACT).instructions.endsWith(FACT.fact));
  assert.match(WORK_SIZE_FIELD.description, /How much work does the message ask for\?/, 'the field asks about the amount of work');
  assert.deepEqual(hubFieldsOf({ work_size: 'job', fast_lane_ok: false }), { workSize: 'job', hubRequest: 'none', hubJob: null });
  assert.equal(hubFieldsOf({ work_size: 'job', fast_lane_ok: true }).workSize, 'reply', 'a turn the same decision calls a quick answer is never a job');
  assert.equal(hubFieldsOf({ work_size: 'enormous' }).workSize, 'reply', 'anything that is not a choice is a reply');
  assert.deepEqual(hubFieldsOf({ hub_request: 'stop', hub_job: '2' }), { workSize: 'reply', hubRequest: 'stop', hubJob: 2 });
  assert.deepEqual(hubFieldsOf({ hub_request: 'launch', hub_job: '9' }), { workSize: 'reply', hubRequest: 'none', hubJob: null });
});

/** A decision model whose answer is scripted per message; it records what it was asked with. */
function decider(sizes: Record<string, Record<string, unknown>>) {
  const calls: Array<{ prompt: string; hub?: { fact: string; jobs: boolean } }> = [];
  const decide: Decide = async (prompt, _signal, _desk, hub) => { calls.push({ prompt, ...(hub ? { hub } : {}) }); return { values: { ...base, ...(sizes[prompt] ?? {}) }, ms: 5 }; };
  return { decide, calls };
}
const router = (decide: Decide) => createTypedRouter({ decide, rules: async () => ({ rules: [] }) as never, record: () => {} });

await provesAsync({ ...C, id: 'v6875.gate8.a_small_lookup_is_a_reply_and_a_larger_build_is_a_job', evidence: 'production-behavior', sourceRef: 'router/router.ts createTypedRouter (state.hub) → RouteDecision.workSize' }, async () => {
  const d = decider({ [LOOKUP]: { work_size: 'reply', fast_lane_ok: true, reasoning_depth: 'light', intent: 'quick-fact' }, [BUILD]: { work_size: 'job' } });
  const route = router(d.decide);
  const small = await route(LOOKUP, { turnIndex: 1 }, { appleReady: true, hub: FACT });
  const large = await route(BUILD, { turnIndex: 2 }, { appleReady: true, hub: FACT });
  assert.equal(small.workSize, 'reply'); assert.equal(large.workSize, 'job');
  assert.deepEqual(d.calls.map(c => c.hub?.fact), [FACT.fact, FACT.fact], 'the decision was told about the Hub');
  // No phrase matching: the same two sentences with the decision the other way round go the other way.
  const flipped = router(decider({ [LOOKUP]: { work_size: 'job' }, [BUILD]: { work_size: 'reply' } }).decide);
  assert.equal((await flipped(LOOKUP, { turnIndex: 1 }, { appleReady: true, hub: FACT })).workSize, 'job');
  assert.equal((await flipped(BUILD, { turnIndex: 2 }, { appleReady: true, hub: FACT })).workSize, 'reply');
  // Without the Hub the decision carries no size at all.
  assert.equal((await route(BUILD, { turnIndex: 3 }, { appleReady: true })).workSize, undefined);
  // LocAI's own light rules never ask the model, so they can never become a job.
  const sums = decider({});
  const light = await router(sums.decide)('What is 17 times 23?', { turnIndex: 4 }, { appleReady: true, hub: FACT });
  assert.deepEqual([light.tier, light.workSize, sums.calls.length], ['rules', undefined, 0]);
});

/* ── through the brain ── */
function models() {
  const asked = { apple: 0, qwen: 0 };
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], respond: async () => { asked.apple++; return 'apple answer'; }, summarize: async () => ({ summary: '', ms: 0 }) };
  const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async () => { asked.qwen++; return 'qwen answer'; } };
  return { apple, qwen, asked };
}
function sense(awaited: boolean) {
  const runs: Array<{ decision: unknown; text: string }> = [];
  const s: HubSense = { fact: () => FACT, awaited: () => awaited, run: async (decision, text) => { runs.push({ decision, text }); return decision.workSize === 'job' ? 'I’ve started it.' : null; } };
  return { s, runs };
}

await provesAsync({ ...C, id: 'v6875.gate8.the_brain_acts_on_the_decision_and_a_lookup_is_answered_inline', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'brains/hybridBrain.ts respond (hub) → hub/seam.ts HubSense.run' }, async () => {
  const d = decider({ [LOOKUP]: { work_size: 'reply' }, [BUILD]: { work_size: 'job' }, 'Build a case for moving to Lisbon.': { work_size: 'reply' } });
  const m = models(), h = sense(true);
  const brain = createHybridBrain({ qwen: m.qwen as never, apple: m.apple as never, route: router(d.decide), hub: h.s });
  await brain.prepare(new AbortController().signal);
  const routes: Array<Record<string, unknown>> = [], shown: string[] = [];
  const ctx = (i: number) => ({ turnIndex: i, currentTurnId: `t${i}`, history: [], onRoute: (r: Record<string, unknown>) => routes.push(r), onText: (t: string) => shown.push(t) }) as never;
  // A small lookup: answered in the conversation by a model; the Hub is not touched.
  const a1 = await brain.respond(LOOKUP, ctx(1));
  assert.ok(a1 === 'qwen answer' || a1 === 'apple answer'); assert.equal(h.runs.length, 0, 'a lookup never reaches the Hub');
  assert.equal(d.calls.length, 1, 'one decision for the turn');
  // A larger build: the decision says job, LocAI acts through the Hub, and no model writes the reply.
  const before = { ...m.asked };
  const a2 = await brain.respond(BUILD, ctx(2));
  assert.equal(a2, 'I’ve started it.'); assert.deepEqual(m.asked, before, 'no model answered');
  assert.deepEqual(h.runs.map(r => [r.text, (r.decision as { workSize: string }).workSize]), [[BUILD, 'job']], 'Ty\'s words go to the Hub as said');
  assert.equal(d.calls.length, 2, 'still one decision per turn: the one taken first is reused');
  assert.deepEqual([routes.at(-1)!.answeredBy, routes.at(-1)!.intent], ['none', 'hub']);
  assert.match(String(routes.at(-1)!.reason), /by the amount of work/);
  assert.equal(shown.at(-1), 'I’ve started it.');
  // Words that sound like a build, a decision that says reply: answered inline.
  await brain.respond('Build a case for moving to Lisbon.', ctx(3));
  assert.equal(h.runs.length, 1, 'the wording decided nothing');
  // LocAI's own light turns never take the decision, so they can never become a job.
  await brain.respond('What is 17 times 23?', ctx(4));
  assert.equal(d.calls.length, 3); assert.equal(h.runs.length, 1);
  // With no Hub registered the brain is exactly as before: the decision is asked without the Hub's field.
  const d2 = decider({ [BUILD]: { work_size: 'job' } }), m2 = models();
  const plain = createHybridBrain({ qwen: m2.qwen as never, apple: m2.apple as never, route: router(d2.decide), hub: null });
  await plain.prepare(new AbortController().signal);
  assert.equal(await plain.respond(BUILD, ctx(5)), 'qwen answer'); assert.equal(d2.calls[0].hub, undefined);
});

await provesAsync({ ...C, id: 'v6875.gate8.rules_only_guard_the_switch_the_limits_and_who_is_asking', evidence: 'production-behavior', sourceRef: 'hub/hubTurn.ts taiHubSense.run → hub/taiHub.ts' }, async () => {
  resetDispatcherForTests(); resetShortcutPrefsForTests(); resetTaiHubForTests(); resetHubBridgeForTests(); saveHubLimits({ perJobUsd: null, perDayUsd: null });
  setDispatchInputsForTests(() => ({ asOf: Date.now(), native: null, consent: null, shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: {}, navigator: true }));
  const started: string[] = [], jobs: unknown[] = [];
  setTaiHubHost({ jobs: () => jobs as never, crew: () => ({ roles: [{ id: 'lead' }] as never }), view: () => ({ phase: 'planning', needs: [] }),
    commands: { start: (b: { ask?: string }) => { started.push(b.ask ?? ''); jobs.push({ id: 'j1', name: 'Countdown page', tai: { startedAt: Date.now() }, tasks: [], roles: [], status: 'planning' }); return { ok: true, jobId: 'j1', planning: true }; } } as never });
  const fact = taiHubSense.fact()!;
  assert.ok(fact && !fact.jobs, 'the Hub is there; TAI has no jobs yet');
  const job = { workSize: 'job' as const }, me = { origin: 'active-speech', currentTurnId: 't1', sessionId: 's1' };
  assert.equal(await taiHubSense.run({ workSize: 'reply' }, LOOKUP, me, fact), null, 'a reply is not a Hub turn');
  // The switch is off: the decision still says job, and the rule refuses in plain words. Nothing waits on the decision.
  assert.equal(taiHubSense.awaited(), false);
  assert.equal(await taiHubSense.run(job, BUILD, me, fact), HUB_OFF); assert.equal(refusedWhileOff(), 1);
  setCapabilitySwitch(HUB_CAPABILITY_ID, true);
  assert.equal(taiHubSense.awaited(), true, 'on: the brain takes the decision for a turn its light rules do not recognize');
  assert.match((await taiHubSense.run(job, BUILD, me, fact))!, /per-job and per-day limits are not set/, 'a missing limit is named');
  saveHubLimits({ perJobUsd: 1, perDayUsd: 3 });
  assert.equal(await taiHubSense.run(job, BUILD, { ...me, origin: 'ambient-wake' }, fact), AMBIENT_HUB_LINE, 'heard through the wake word alone: nothing is spent');
  assert.deepEqual(started, [], 'nothing started so far');
  const said = await taiHubSense.run(job, BUILD, me, fact);
  assert.match(said!, /^I’ve started it: “Countdown page” is in the Hub/); assert.deepEqual(started, [BUILD], 'started from Ty\'s words, exactly as said');
  // With a job of its own, the decision can be about it.
  const withJob = taiHubSense.fact()!;
  assert.equal(withJob.jobs, true); assert.deepEqual(withJob.listed, ['j1']); assert.match(withJob.fact, /1\. “Countdown page” \(being planned\)/);
  assert.match((await taiHubSense.run({ hubRequest: 'report', hubJob: 1 }, 'How is it going?', me, withJob))!, /I’ve started “Countdown page”: the Lead is still planning it\./);
  assert.match((await taiHubSense.run({ hubRequest: 'decide' }, 'Accept it for me.', me, withJob))!, /yours to do, not mine/);
  setCapabilitySwitch(HUB_CAPABILITY_ID, false);
  assert.equal(await taiHubSense.run({ hubRequest: 'report', hubJob: 1 }, 'How is it going?', me, withJob), HUB_OFF, 'off again: everything refuses with the one sentence');
  resetTaiHubForTests();
});

finishEvidenceSuite('v6.8.7.5 Gate 8 item 5 · size decides: the routing decision, not the wording · $0');
