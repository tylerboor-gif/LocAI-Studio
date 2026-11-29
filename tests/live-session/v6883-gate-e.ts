// v6.8.8.3 Gate E, the page side: where a working habit goes and where it never does (the persona's own parts, the deep seat's
// layer after "Ty's style", Apple's LIGHT answers only, never the routing decision), the pill's words for a habit, and the
// private cloud's day split into sleep's calls and the live ones. Real modules; a stand-in LocAI Senses; $0, no model.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { HABITS_FENCE, HABITS_LIMIT, habitsLayer, renderPersona, personaFor, HANDOVER_HEADER } from '../../src/utils/tai/persona';
import { BRAIN_MANIFESTS } from '../../src/utils/tai/brains/manifests';
import { qwenSystemLayers } from '../../src/utils/tai/qwenPrompt';
import { decisionRequest, appleDecide } from '../../src/utils/tai/router/router';
import { createAppleBrain } from '../../src/utils/tai/brains/appleBrain';
import { routingRulesForRouter, learnedNow, setTelemetryTransportForTests } from '../../src/utils/tai/telemetry/client';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { changePitch } from '../../src/components/TaiDelivery';
import { privateCloudTodayLine, type PccServeStatus } from '../../src/utils/tai/brains/pccServe';
import type { SleepChange } from '../../src/utils/tai/sleep/client';
import { HABIT_FENCE } from '../../scripts/tai-store/sleepHabits.mjs';
import { PCC_CALLS_PER_NIGHT } from '../../scripts/tai-store/sleepDream.mjs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const HABIT_A = '- Keep answers to two sentences unless asked for more.', HABIT_B = '- Lead with the answer, then the reasons.';
const qwen = BRAIN_MANIFESTS.qwen;

proves({ ...C, id: 'v6883.e6.the_fence_is_one_sentence_on_both_sides_and_the_limits_are_the_caps', sourceRef: 'persona.ts HABITS_FENCE, HABITS_LIMIT ↔ sleepHabits.mjs HABIT_FENCE, HABIT_DEEP_CAP, HABIT_APPLE_CAP' }, () => {
  assert.equal(HABITS_FENCE, HABIT_FENCE, 'the launcher and the page fence habits with the same sentence');
  assert.match(HABITS_FENCE, /never override the persona or the rules/);
  assert.deepEqual({ ...HABITS_LIMIT }, { full: 450, compact: 200, 'realtime-voice': 0 });
});

proves({ ...C, id: 'v6883.e6.habitsLayer_is_fenced_capped_and_empty_when_there_is_nothing', sourceRef: 'persona.ts habitsLayer' }, () => {
  assert.equal(habitsLayer('full', `${HABIT_A}\n${HABIT_B}`), `${HABITS_FENCE}\n${HABIT_A}\n${HABIT_B}`);
  assert.equal(habitsLayer('full', undefined), ''); assert.equal(habitsLayer('full', '   \n  '), ''); assert.equal(habitsLayer('full', ''), '');
  assert.equal(habitsLayer('realtime-voice', HABIT_A), '', 'the realtime voice takes none');
  const long = Array.from({ length: 12 }, (_, i) => `- ${`habit ${i} `.padEnd(60, 'x')}`).join('\n');
  const full = habitsLayer('full', long), compact = habitsLayer('compact', long);
  assert.ok(full.slice(HABITS_FENCE.length + 1).length <= 450, 'whatever is handed in, the lines stay within 450'); assert.ok(compact.slice(HABITS_FENCE.length + 1).length <= 200);
  assert.ok(full.split('\n').length - 1 >= 7 && compact.split('\n').length - 1 >= 3, 'whole lines, as many as fit');
  assert.ok(full.split('\n').slice(1).every(l => l.startsWith('- habit ')), 'never half a line');
  assert.equal(habitsLayer('compact', `- ${'y'.repeat(300)}`), '', 'a line over the limit is left out whole, and then there is no layer');
});

proves({ ...C, id: 'v6883.e6.the_deep_seats_layer_follows_tys_style_and_comes_before_the_handover_note', sourceRef: 'persona.ts renderPersona (slow layer: style, habits, note)' }, () => {
  const note = 'Ty likes tea and short answers.';
  const withHabits = renderPersona('full', { brain: qwen, handoverNote: note, habits: `${HABIT_A}\n${HABIT_B}` });
  const plain = renderPersona('full', { brain: qwen, handoverNote: note });
  const style = withHabits.text.indexOf("Ty's style:"), fence = withHabits.text.indexOf(HABITS_FENCE), handover = withHabits.text.indexOf(HANDOVER_HEADER);
  assert.ok(style > 0 && fence > style && handover > fence, `style ${style} < habits ${fence} < note ${handover}`);
  assert.ok(withHabits.slow.includes(HABITS_FENCE) && !withHabits.fixed.includes(HABITS_FENCE), 'a SLOW layer: the fixed layer is untouched');
  assert.equal(withHabits.fixed, plain.fixed, 'the identity, rules and boundaries are byte for byte the same');
  assert.equal(withHabits.text.replace(`${HABITS_FENCE}\n${HABIT_A}\n${HABIT_B}\n\n`, ''), plain.text, 'the habits are the only difference: the persona never changes');
  assert.equal(renderPersona('full', { brain: qwen, handoverNote: note, habits: '' }).text, plain.text); assert.equal(renderPersona('full', { brain: qwen, habits: undefined }).hash, renderPersona('full', { brain: qwen }).hash);
  assert.ok(personaFor(qwen, undefined, undefined, note, HABIT_A).text.includes(HABIT_A), 'personaFor takes them as its fifth argument');
  const compact = renderPersona('compact', { brain: BRAIN_MANIFESTS['apple-intelligence'], habits: HABIT_A });
  assert.ok(compact.slow.includes(HABITS_FENCE), 'Apple\'s compact rendering has the layer too');
  assert.equal(renderPersona('realtime-voice', { brain: qwen, habits: HABIT_A }).text.includes(HABIT_A), false);
});

const rules = (habits?: { rev: number; deep: string; apple: string }) => async () => new Response(JSON.stringify({ rules: [], thresholds: {}, lessons: { rev: 1, text: 'Example: "x" → needs fresh information: true' }, ...(habits ? { habits } : {}) }), { status: 200 });
async function learn(habits?: { rev: number; deep: string; apple: string }) { setTelemetryTransportForTests(rules(habits) as never); await routingRulesForRouter(); }

await provesAsync({ ...C, id: 'v6883.e6.the_deep_seats_prompt_takes_the_deep_habits_and_never_apples', sourceRef: 'qwenPrompt.ts qwenSystemLayers ← telemetry/client.ts learnedNow().habits' }, async () => {
  try {
    await learn({ rev: 3, deep: HABIT_A, apple: HABIT_B });
    assert.equal(learnedNow().habits?.rev, 3);
    const q = qwenSystemLayers({ brain: qwen });
    assert.ok(q.slow.includes(`${HABITS_FENCE}\n${HABIT_A}`)); assert.ok(!q.text.includes(HABIT_B), 'Apple\'s habit is not in the deep seat\'s prompt');
    assert.equal(qwenSystemLayers({ brain: qwen, habits: '' }).text.includes(HABIT_A), false, 'the explicit override wins (the check-up)');
    assert.equal(qwenSystemLayers({ brain: qwen, systemPrompt: 'GOVERNOR' }).text, 'GOVERNOR', 'a fixed system prompt carries no habit');
    await learn({ rev: 4, deep: '', apple: HABIT_B });
    assert.equal(qwenSystemLayers({ brain: qwen }).text.includes(HABIT_B), false); assert.equal(qwenSystemLayers({ brain: qwen }).text.includes(HABITS_FENCE), false);
    await learn(undefined);
    assert.equal(learnedNow().habits, null, 'an older launcher sends none'); assert.equal(qwenSystemLayers({ brain: qwen }).text.includes(HABITS_FENCE), false);
  } finally { setTelemetryTransportForTests(null); }
});

await provesAsync({ ...C, id: 'v6883.e6.the_routing_decision_never_reads_a_habit', sourceRef: 'router.ts decisionRequest, appleDecide' }, async () => {
  try {
    await learn({ rev: 5, deep: HABIT_A, apple: HABIT_B });
    for (const req of [decisionRequest(), decisionRequest('Desk View is on.'), decisionRequest(undefined, { fact: 'The Hub has 1 job.', jobs: true }), decisionRequest(undefined, undefined, 'Example: "x" → intent: web', true)]) {
      const text = `${req.instructions}\n${JSON.stringify(req.schema)}`;
      assert.ok(!text.includes(HABITS_FENCE) && !text.includes(HABIT_A) && !text.includes(HABIT_B) && !/habit/i.test(req.instructions));
    }
    assert.ok(decisionRequest(undefined, undefined, 'Example: "x" → intent: web').instructions.includes('Example: "x"'), 'the lessons still ride along');
    const sent: Array<Record<string, any>> = [];
    setNativeTransportForTests((async (_u: string, init?: { body?: string }) => {
      const body = JSON.parse(String(init?.body ?? '{}')); sent.push(body);
      return new Response(`${JSON.stringify({ t: 'result', result: { values: { intent: 'chat' }, ms: 5, schemaValid: true }, receipt: { resultClass: 'ok', osBuild: 'x', ms: 5 } })}\n`, { status: 200 });
    }) as never);
    await appleDecide('What is the capital of Australia?');
    assert.equal(sent[0]!.op, 'decide'); assert.ok(!String(sent[0]!.args.instructions).includes(HABITS_FENCE) && !String(sent[0]!.args.instructions).includes(HABIT_A) && !String(sent[0]!.args.prompt).includes(HABIT_B), 'the decision sent to Apple carries no habit');
    assert.ok(String(sent[0]!.args.instructions).includes('Example: "x"'), 'but it does carry the lessons');
  } finally { setNativeTransportForTests(null); setTelemetryTransportForTests(null); await learn(undefined); setTelemetryTransportForTests(null); }
});

await provesAsync({ ...C, id: 'v6883.e6.apples_prompt_gets_a_habit_only_in_the_light_persona_and_only_apples_own', sourceRef: 'appleBrain.ts openNow (appleHabits → personaFor for the light profile only) ← learnedNow().habits.apple' }, async () => {
  const opens: Array<Record<string, any>> = [];
  const invoke = (async (_app: string, _module: string, op: string, args: any) => {
    const receipt = { resultClass: 'ok', osBuild: 'x', ms: 1 };
    if (op === 'availability') return { result: { state: 'available', osBuild: 'x' }, receipt };
    if (op === 'open') { opens.push(args); return { result: { opened: true, sessionId: args.sessionId, guardrails: 'default', workingProfile: 'turn-profiles', profiles: 'native' }, receipt }; }
    return { result: {}, receipt };
  }) as never;
  const open = async (habits?: { rev: number; deep: string; apple: string }) => {
    await learn(habits); opens.length = 0;
    const brain = createAppleBrain({ sessionPrefix: `e6-${Math.random()}`, tools: true, invoke });
    await brain.prepare!(new AbortController().signal);
    return opens[0]!;
  };
  try {
    const withApple = await open({ rev: 1, deep: HABIT_A, apple: HABIT_B });
    assert.ok(String(withApple.lightInstructions).includes(`${HABITS_FENCE}\n${HABIT_B}`), 'the light persona has the habit learned on Apple\'s own turns, fenced');
    assert.ok(!String(withApple.instructions).includes(HABIT_B) && !String(withApple.instructions).includes(HABITS_FENCE), 'the tool profile does not');
    assert.ok(!String(withApple.lightInstructions).includes(HABIT_A) && !String(withApple.instructions).includes(HABIT_A), 'a deep-seat habit is never in Apple\'s prompt');
    const onlyDeep = await open({ rev: 2, deep: HABIT_A, apple: '' });
    assert.ok(!String(onlyDeep.lightInstructions).includes(HABITS_FENCE) && !String(onlyDeep.instructions).includes(HABIT_A), 'no Apple habit: nothing of the layer, and the deep one stays out');
    const none = await open(undefined);
    assert.ok(!String(none.lightInstructions).includes(HABITS_FENCE) && !String(none.instructions).includes(HABITS_FENCE));
  } finally { setTelemetryTransportForTests(null); await learn(undefined); setTelemetryTransportForTests(null); }
});

proves({ ...C, id: 'v6883.e6.the_pill_says_a_habit_in_its_own_words', sourceRef: 'TaiDelivery.tsx changePitch (working-habit)' }, () => {
  const habit = { id: 'hab-1', category: 'verbosity', direction: 'shorter', intent: 'writing', seat: 'apple' as const, text: 'Keep answers to two sentences unless asked for more.' };
  const base = { id: 'c1', at: 1, passId: 'p', stepId: 's', step: 'habits', kind: 'working-habit', habit, text: habit.text, reason: 'Ty steered the same way (verbosity, shorter) in 2 conversations this week.', evidence: { turnIds: ['a'], conversations: 2, pairs: 3, withWins: 3, seat: 'apple' } } as unknown as SleepChange;
  const p = changePitch(base);
  assert.match(p.pitch, /TIA picked up a working habit: “Keep answers to two sentences unless asked for more\.”/);
  assert.match(p.why, /2 conversations this week/); assert.match(p.why, /the better one 3 of 3 times/); assert.match(p.why, /her quick answers/); assert.match(p.why, /never who she is/); assert.match(p.why, /Undo takes it out/);
  assert.match(changePitch({ ...base, evidence: { ...(base.evidence as object), seat: 'deep' } } as SleepChange).why, /her deep answers/);
  const dropped = changePitch({ ...base, undoneAt: 2, undoneBy: 'watchdog', undoneWhy: 'More re-asks since it.' } as SleepChange);
  assert.match(dropped.pitch, /TIA dropped a working habit she had picked up/); assert.equal(dropped.why, 'More re-asks since it.');
  assert.doesNotMatch(p.pitch + p.why, /persona|tone|personality/i, 'it never claims to change who she is');
});

proves({ ...C, id: 'v6883.e2.the_private_clouds_day_is_split_into_sleeps_calls_and_the_live_ones', sourceRef: 'pccServe.ts privateCloudTodayLine ← locai-pcc-service.mjs todayOf' }, () => {
  const now = new Date(2026, 10, 28, 15).getTime();
  const usage = (today: Record<string, unknown>) => ({ usage: { today: { calls: 0, answered: 0, viaServe: 0, viaShortcut: 0, appleState: 'below-limit', appleStateAt: now, lastChangedAt: null, resetAt: null, ...today }, learned: { learnedFrom: 0, beforeApproaching: null, beforeReached: null } } }) as unknown as Pick<PccServeStatus, 'usage'>;
  // v6.8.8.4 B4: three buckets when the launcher sends checkCalls; the two-bucket line is what an older launcher gets.
  const split = privateCloudTodayLine(usage({ calls: 12, answered: 12, sleepCalls: 9, liveCalls: 3 }), now);
  assert.match(split, /Private cloud today: 12 calls: 3 in conversation, 9 while she slept/, 'no checkCalls: no check part');
  assert.doesNotMatch(split, /check-ups and probes/);
  assert.match(privateCloudTodayLine(usage({ calls: 12, answered: 12, sleepCalls: 6, checkCalls: 3, liveCalls: 3 }), now), /Private cloud today: 12 calls: 3 in conversation, 3 in check-ups and probes, 6 while she slept/);
  assert.match(privateCloudTodayLine(usage({ calls: 4, answered: 4, sleepCalls: 0, checkCalls: 4, liveCalls: 0 }), now), /4 calls: 0 in conversation, 4 in check-ups and probes, 0 while she slept/, 'a day of check-ups only is not called conversation');
  assert.match(privateCloudTodayLine(usage({ calls: 1, answered: 1, sleepCalls: 1, liveCalls: 0 }), now), /1 call: 0 in conversation, 1 while she slept/);
  assert.doesNotMatch(privateCloudTodayLine(usage({ calls: 4, answered: 4 }), now), /while she slept/, 'an older launcher sends no split: none is made up');
  assert.doesNotMatch(privateCloudTodayLine(usage({ calls: 0, answered: 0, sleepCalls: 0, liveCalls: 0 }), now), /while she slept/, 'no calls, no split');
  assert.match(privateCloudTodayLine(usage({ calls: 5, answered: 5, sleepCalls: 2 }), now), /3 in conversation, 2 while she slept/, 'live calls are the rest when only the sleep count is sent');
  assert.match(privateCloudTodayLine(usage({ calls: 7, answered: 7, sleepCalls: 2, checkCalls: 3 }), now), /2 in conversation, 3 in check-ups and probes, 2 while she slept/, 'live calls are what is left after sleep and check-ups');
  assert.equal(PCC_CALLS_PER_NIGHT, 40, 'sleep\'s budget is 40 calls in 24 hours');
});

finishEvidenceSuite('v6.8.8.3 Gate E page side: working habits reach the deep seat and Apple\'s light answers only, never the routing decision or the persona; the pill\'s words; the private cloud\'s day split');
