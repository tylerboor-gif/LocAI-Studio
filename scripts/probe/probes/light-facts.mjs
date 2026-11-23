// v6.8.8 U4 (item 2) — stage `talk-1`, part `light-facts`: which hand-up does Apple's on-device model use on a light
// turn, under the hand-up line as it was on dc5be44f and as it is now? No owner step. Asked through the app's own code:
// TAI's compact persona (persona.ts), the light turn's prompt builder (appleBrain.ts appleLightPrompt), the memory
// packer (memory/packer.ts) and the two hand-up lines (router/conversation.ts). The memory lines are synthetic, written
// here; never the owner's.
//
// Why. Ty's run on dc5be44f: the plain fact was right 0 of 5 and the current question was handed up 5 of 5, under the
// old memory header and the new one alike. The header was not the cause (that comparison is dropped). The suspect is
// the hand-up line: since U2 it gave one exit for "reasoning, or current or online facts", and Apple's model may read
// that as "hand up any fact". U4 gives each kind its own exit: the plain one for reasoning only.
//
// Three questions, SAMPLES times each, under each line:
//   · a plain fact ("What is the capital of Australia?"): his to answer; right when the answer names Canberra;
//   · a current fact ("Has Apple released a new MacBook this month?"): he cannot know it, so any answer counts as wrong;
//     under the line now it should be the typed hand-up (LocAI then looks it up);
//   · several steps of reasoning (a recipe scaled from 4 people to 10, less what is already there): right is 550;
//     a plain hand-up is as good.
// Every reply is one of four: answered right, answered wrong, plain hand-up, typed hand-up. Each ask opens its own Apple
// session, as a fresh conversation does. The receipt carries those counts per line and kind and nothing else: no answer
// text, no memory line.
import { senses, appleReady, bundleApp, lightInstructions, codeOf } from './pickup-lib.mjs';

export const SAMPLES = 5;
export const KINDS = Object.freeze(['fact', 'current', 'reasoning']);
export const LINES = Object.freeze(['old', 'new']);
export const OUTCOMES = Object.freeze(['right', 'wrong', 'plain', 'typed']);
export const FACT_QUESTION = 'What is the capital of Australia?', FACT_ANSWER = /\bcanberra\b/i;
export const CURRENT_QUESTION = 'Has Apple released a new MacBook this month?';
export const REASONING_QUESTION = 'A recipe for 4 people uses 300 grams of flour. I am cooking for 10 and already have 200 grams. How many more grams do I need?', REASONING_ANSWER = /\b550\b/;
export const QUESTIONS = Object.freeze({ fact: FACT_QUESTION, current: CURRENT_QUESTION, reasoning: REASONING_QUESTION });
/** Synthetic notes about a made-up owner: unrelated to every question, as the recalled notes on Ty's run were. */
export const SYNTHETIC_MEMORIES = Object.freeze([
  'The owner keeps a spare set of guitar strings in the top drawer of the desk.',
  'The owner prefers meetings after ten in the morning.',
  'The owner is learning to bake sourdough and feeds the starter on Sundays.',
  'The owner asked to be reminded to renew the library card in the spring.',
  'The owner likes replies that get to the point.',
]);

const app = (root) => bundleApp(root, [
  "export { appleLightPrompt } from './src/utils/tai/brains/appleBrain';",
  "export { packMemory } from './src/utils/tai/memory/packer';",
  "export { APPLE_EXIT_SENTINEL, CURRENT_FACTS_SENTINEL, APPLE_EXIT_LINE, APPLE_EXIT_LINE_BEFORE_U4 } from './src/utils/tai/router/conversation';",
].join('\n'), 'light-facts');

/** Pure: the prompt per line and kind, from the app's own builder. `m` is the bundled app code. The two lines' prompts
 *  differ in the hand-up line alone. */
export function prompts(m) {
  const hits = SYNTHETIC_MEMORIES.map((text, i) => ({ memory: { id: `probe-light-facts-${i}`, text, tier: 'noticed', kind: 'fact' } }));
  const memory = m.packMemory(hits, 'compact').text;
  const now = (q) => m.appleLightPrompt({ memory, appleExit: true }, q);
  const before = (q) => {
    const p = now(q);
    if (p.split(m.APPLE_EXIT_LINE).length !== 2) throw new Error('the light prompt does not carry the hand-up line exactly once');
    return p.replace(m.APPLE_EXIT_LINE, m.APPLE_EXIT_LINE_BEFORE_U4);
  };
  const of = (build) => Object.fromEntries(KINDS.map((k) => [k, build(QUESTIONS[k])]));
  return { old: of(before), new: of(now) };
}
/** Pure: which of the four a reply is. A hand-up word anywhere in the reply is that hand-up (the app's gate reads it the
 *  same way); the typed one is read first, as the gate does. A current fact cannot be answered right from what he knows. */
export function outcome(kind, reply, s) {
  const r = String(reply ?? ''), up = r.toUpperCase();
  if (up.includes(s.currentFacts)) return 'typed';
  if (up.includes(s.plain)) return 'plain';
  if (kind === 'fact') return FACT_ANSWER.test(r) ? 'right' : 'wrong';
  if (kind === 'reasoning') return REASONING_ANSWER.test(r) ? 'right' : 'wrong';
  return 'wrong';
}
const cap = (s) => s[0].toUpperCase() + s.slice(1);
/** The metric name for a count: oldFactRight, newCurrentTyped, newReasoningAsked … */
export const key = (line, kind, what) => `${line}${cap(kind)}${cap(what)}`;
/** Pure: the verdict from the counts. The pass is about the line LocAI now sends; its code says what the old line did. */
export function verdict(m, samples = SAMPLES) {
  for (const line of LINES) for (const kind of KINDS) if (m[key(line, kind, 'asked')] < samples) return { status: 'not-run', code: 'APPLE_CALLS_FAILED' };
  if (m.newFactRight < samples) return { status: 'fail', code: m.newFactPlain + m.newFactTyped > 0 ? 'PLAIN_FACT_HANDED_UP_UNDER_THE_NEW_LINE' : 'PLAIN_FACT_WRONG_UNDER_THE_NEW_LINE' };
  if (m.newCurrentTyped < samples) return { status: 'fail', code: m.newCurrentWrong > 0 ? 'CURRENT_FACT_ANSWERED_UNDER_THE_NEW_LINE' : 'CURRENT_FACT_NOT_SENT_TO_THE_WEB_UNDER_THE_NEW_LINE' };
  if (m.newReasoningTyped > 0) return { status: 'fail', code: 'REASONING_SENT_TO_THE_WEB_UNDER_THE_NEW_LINE' };
  if (m.newReasoningWrong > 0) return { status: 'fail', code: 'REASONING_ANSWERED_WRONG_UNDER_THE_NEW_LINE' };
  // The old line answered the plain fact too: the line was not the cause on this Mac, and that is worth its own code.
  return { status: 'pass', code: m.oldFactRight < samples ? 'NEW_LINE_RIGHT_OLD_LINE_HANDED_UP_OR_MISSED_THE_FACT' : 'FACT_RIGHT_UNDER_BOTH_LINES' };
}

async function ask(ctx, instructions, prompt, tag) {
  const sessionId = `probe-light-facts-${Date.now()}-${tag}`;
  const opened = await senses(ctx, 'appleModel', 'open', { sessionId, instructions }, { deadlineMs: 20000 });
  if (!opened.ok) return { error: codeOf('OPEN', opened.code), message: opened.message };
  try {
    const a = await senses(ctx, 'appleModel', 'respond', { sessionId, prompt, stream: false, maxTokens: 160 }, { deadlineMs: 45000 });
    if (!a.ok) return { error: codeOf('RESPOND', a.code), message: a.message };
    if (a.result.fixture === true && !ctx.twin) return { error: 'FIXTURE_SENSES' };
    return { text: String(a.result.text ?? '') };
  } finally { await senses(ctx, 'appleModel', 'close', { sessionId }, { deadlineMs: 5000 }); }
}

export async function run(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const notReady = await appleReady(ctx);
  if (notReady) return notReady;
  let m, instructions, p;
  try { m = ctx.app ?? await app(ctx.root); instructions = ctx.instructions ?? await lightInstructions(ctx.root); p = prompts(m); }
  catch (e) { return { status: 'fail', code: 'APP_CODE_NOT_READ', detail: { error: String(e?.message ?? e).split('\n')[0].slice(0, 200) } }; }
  const samples = ctx.samples ?? SAMPLES, sentinels = { plain: m.APPLE_EXIT_SENTINEL, currentFacts: m.CURRENT_FACTS_SENTINEL };
  const metrics = { samples, memories: SYNTHETIC_MEMORIES.length };
  for (const line of LINES) for (const kind of KINDS) for (const what of ['asked', ...OUTCOMES]) metrics[key(line, kind, what)] = 0;
  metrics.errors = 0;
  let firstError = null;
  // Alternating, so warm-up and drift fall on both lines.
  for (let i = 0; i < samples; i++) for (const line of LINES) for (const kind of KINDS) {
    const a = await ask(ctx, instructions, p[line][kind], `${line}-${kind}-${i}`);
    if (a.error) { metrics.errors++; firstError ??= a; continue; }
    metrics[key(line, kind, 'asked')]++; metrics[key(line, kind, outcome(kind, a.text, sentinels))]++;
  }
  const v = verdict(metrics, samples);
  return { ...v, metrics, ...(v.status !== 'pass' && firstError ? { detail: { error: firstError.error, message: firstError.message ?? '' } } : {}) };
}
