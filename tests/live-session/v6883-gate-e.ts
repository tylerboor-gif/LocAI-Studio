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
import { accountDetail, type PccAccount } from '../../src/utils/tai/brains/pccAccount';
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


/* v6.8.8.7 s2 (Gate A3): a made-up account, as the launcher's /tai/pcc/account sends it. */
const acct = (pcc: Record<string, unknown> = {}, pro: Record<string, unknown> = {}): PccAccount => {
  const route = (r: string, o: Record<string, unknown>) => ({ route: r, used: 0, answered: 0, refused: 0, notReached: 0, byKind: { conversation: 0, sleep: 0, checks: 0, overrides: 0, proving: 0 }, refusals: [], limit: { value: r === 'pcc' ? 140 : 50, basis: 'outside-estimate', at: null, from: 0 }, left: 0, limited: null, turnFirst: false, reserve: r === 'pcc' ? 77 : 28, ...o });
  return { at: 0, windowMs: 86_400_000, routes: { pcc: route('pcc', pcc), 'cloud-pro': route('cloud-pro', pro) }, checks: { used: 3, budget: 40, left: 37, sleepUsed: 1, sleepCap: 15, sleepLeft: 14 } } as unknown as PccAccount;
};

proves({ ...C, id: 'v6883.e2.the_private_clouds_day_is_split_into_sleeps_calls_and_the_live_ones', sourceRef: 'pccAccount.ts accountDetail ← locai-pcc-account.mjs byKind (replaced privateCloudTodayLine, v6.8.8.7 s2)' }, () => {
  const now = new Date(2026, 10, 28, 15).getTime();
  const day = (conversation: number, checks: number, sleep: number) => accountDetail(acct({ used: conversation + checks + sleep, answered: conversation + checks + sleep, byKind: { conversation, checks, sleep, overrides: 0, proving: 0 } }), null, now);
  assert.match(day(3, 3, 6), /last 24 hours: 12 answered: 3 in conversation, 3 in check-ups and probes, 6 while she slept/);
  assert.match(day(0, 4, 0), /4 answered: 0 in conversation, 4 in check-ups and probes, 0 while she slept/, 'a day of check-ups only is not called conversation');
  assert.match(day(0, 0, 1), /1 answered: 0 in conversation, 0 in check-ups and probes, 1 while she slept/);
  assert.match(day(2, 3, 2), /7 answered: 2 in conversation, 3 in check-ups and probes, 2 while she slept/, 'every kind is counted by itself');
  assert.equal(PCC_CALLS_PER_NIGHT, 15, 'sleep\'s share is at most 15 of the checks\' 40 in 24 hours');
});

finishEvidenceSuite('v6.8.8.3 Gate E page side: working habits reach the deep seat and Apple\'s light answers only, never the routing decision or the persona; the pill\'s words; the private cloud\'s day split');
