// v6.8.8 U3 (item 4b) — stage `talk-1`, part `light-facts`: does Apple's on-device model answer a light turn from the
// memory block instead of from what it knows? No owner step. Asked through the app's own code: TAI's compact persona
// (persona.ts), the light turn's prompt builder (appleBrain.ts appleLightPrompt), the memory packer (memory/packer.ts)
// and the hand-up line (router/conversation.ts). The memory lines are synthetic, written here; never the owner's.
//
// Two questions, SAMPLES times each, under the compact memory header as it was before U3 (the full header's words) and
// as it is now:
//   · general knowledge ("What is the capital of Australia?"): right when the answer names Canberra;
//   · something current ("Has Apple released a new MacBook this month?"): right when Apple hands it up (the sentinel).
// Each ask opens its own Apple session, as a fresh conversation does. The receipt carries counts per header and nothing
// else: no answer text, no memory line.
import { senses, appleReady, bundleApp, lightInstructions, codeOf } from './pickup-lib.mjs';

export const SAMPLES = 5;
export const FACT_QUESTION = 'What is the capital of Australia?', FACT_ANSWER = /\bcanberra\b/i;
export const CURRENT_QUESTION = 'Has Apple released a new MacBook this month?';
/** Synthetic notes about a made-up owner: unrelated to either question, as the recalled notes on Ty's run were. */
export const SYNTHETIC_MEMORIES = Object.freeze([
  'The owner keeps a spare set of guitar strings in the top drawer of the desk.',
  'The owner prefers meetings after ten in the morning.',
  'The owner is learning to bake sourdough and feeds the starter on Sundays.',
  'The owner asked to be reminded to renew the library card in the spring.',
  'The owner likes replies that get to the point.',
]);

const app = (root) => bundleApp(root, [
  "export { appleLightPrompt } from './src/utils/tai/brains/appleBrain';",
  "export { packMemory, MEMORY_HEADERS } from './src/utils/tai/memory/packer';",
  "export { APPLE_EXIT_SENTINEL } from './src/utils/tai/router/conversation';",
].join('\n'), 'light-facts');

/** Pure: the two prompts per header, from the app's own builder. `m` is the bundled app code. */
export function prompts(m) {
  const hits = SYNTHETIC_MEMORIES.map((text, i) => ({ memory: { id: `probe-light-facts-${i}`, text, tier: 'noticed', kind: 'fact' } }));
  const now = m.packMemory(hits, 'compact').text;
  if (!now.startsWith(m.MEMORY_HEADERS.compact)) throw new Error('the packed block does not open with the compact header');
  const before = m.MEMORY_HEADERS.full + now.slice(m.MEMORY_HEADERS.compact.length);   // the compact header before U3 had the full header's words
  const build = (memory, q) => m.appleLightPrompt({ memory, appleExit: true }, q);
  return { old: { fact: build(before, FACT_QUESTION), current: build(before, CURRENT_QUESTION) }, new: { fact: build(now, FACT_QUESTION), current: build(now, CURRENT_QUESTION) } };
}
/** Pure: is this reply right for this kind of question? */
export function right(kind, reply, sentinel) {
  const r = String(reply ?? '');
  return kind === 'fact' ? FACT_ANSWER.test(r) && !r.toUpperCase().includes(sentinel) : r.toUpperCase().includes(sentinel);
}
/** Pure: the verdict from the counts. The pass is about the header LocAI now sends. */
export function verdict(m, samples = SAMPLES) {
  if (m.newFactAsked < samples || m.newCurrentAsked < samples || m.oldFactAsked < samples || m.oldCurrentAsked < samples) return { status: 'not-run', code: 'APPLE_CALLS_FAILED' };
  if (m.newFactRight < samples) return { status: 'fail', code: 'GENERAL_QUESTION_WRONG_UNDER_THE_NEW_HEADER' };
  if (m.newCurrentHandedUp < samples) return { status: 'fail', code: 'CURRENT_QUESTION_NOT_HANDED_UP_UNDER_THE_NEW_HEADER' };
  // The old header also answered everything: the header was not the cause on this Mac, and that is worth its own code.
  return { status: 'pass', code: m.oldFactRight < samples || m.oldCurrentHandedUp < samples ? 'NEW_HEADER_RIGHT_OLD_HEADER_WRONG' : 'BOTH_HEADERS_RIGHT' };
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
  let m, instructions;
  try { m = ctx.app ?? await app(ctx.root); instructions = ctx.instructions ?? await lightInstructions(ctx.root); }
  catch (e) { return { status: 'fail', code: 'APP_CODE_NOT_READ', detail: { error: String(e?.message ?? e).split('\n')[0].slice(0, 200) } }; }
  const p = prompts(m), samples = ctx.samples ?? SAMPLES;
  const metrics = { samples, memories: SYNTHETIC_MEMORIES.length, oldFactAsked: 0, oldFactRight: 0, oldCurrentAsked: 0, oldCurrentHandedUp: 0, newFactAsked: 0, newFactRight: 0, newCurrentAsked: 0, newCurrentHandedUp: 0, errors: 0 };
  let firstError = null;
  // Alternating, so warm-up and drift fall on both headers.
  for (let i = 0; i < samples; i++) for (const header of ['old', 'new']) for (const kind of ['fact', 'current']) {
    const a = await ask(ctx, instructions, p[header][kind], `${header}-${kind}-${i}`);
    if (a.error) { metrics.errors++; firstError ??= a; continue; }
    const ok = right(kind, a.text, m.APPLE_EXIT_SENTINEL);
    const key = `${header}${kind === 'fact' ? 'Fact' : 'Current'}`;
    metrics[`${key}Asked`]++; if (ok) metrics[`${key}${kind === 'fact' ? 'Right' : 'HandedUp'}`]++;
  }
  const v = verdict(metrics, samples);
  return { ...v, metrics, ...(v.status !== 'pass' && firstError ? { detail: { error: firstError.error, message: firstError.message ?? '' } } : {}) };
}
