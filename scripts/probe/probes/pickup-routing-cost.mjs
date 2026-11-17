// v6.8.7.3 pickup-a (D1): what the typed routing decision costs a light turn on this Mac. N light turns from Apple's
// on-device model alone, and N with the typed decision (`decide`, the router's own schema and instructions from
// src/utils/tai/router/intents.ts) started at the same moment, alternating so warm-up and drift fall on both. Each turn
// opens its own Apple session (as a fresh conversation does), so no turn carries another's history. First words are the
// first streamed chunk as the launcher delivers it. The plan's rule: if the parallel decision costs a light turn more
// than 150 ms, the build switches to the pre-screen arrangement. Fixed prompt; numbers only.
import { senses, appleReady, median, routerSpec, lightInstructions, codeOf } from './pickup-lib.mjs';

export const LIGHT_PROMPT = 'Good morning. Say hello back in one short sentence.';
export const SAMPLES = 5;
export const LIMIT_MS = 150;

/** The verdict from the measured samples (ms). Pure: tested on Linux. */
export function summarize({ alone, parallel, decide }, limitMs = LIMIT_MS) {
  const aloneTtftMs = median(alone), parallelTtftMs = median(parallel), decideMs = median(decide);
  const parallelCostMs = parallelTtftMs - aloneTtftMs;
  return { aloneTtftMs, parallelTtftMs, parallelCostMs, decideMs, over150ms: parallelCostMs > limitMs, samples: Math.min(alone.length, parallel.length) };
}

async function lightTurn(ctx, i, withDecision, spec) {
  const sessionId = `probe-pickup-cost-${Date.now()}-${i}-${withDecision ? 'p' : 'a'}`;
  const opened = await senses(ctx, 'appleModel', 'open', { sessionId, instructions: spec.light }, { deadlineMs: 20000 });
  if (!opened.ok) return { error: codeOf('OPEN', opened.code), message: opened.message };
  try {
    const answer = senses(ctx, 'appleModel', 'respond', { sessionId, prompt: LIGHT_PROMPT, stream: true, maxTokens: 40, temperature: 0 }, { deadlineMs: 30000 });
    const decision = withDecision ? senses(ctx, 'appleModel', 'decide', { prompt: LIGHT_PROMPT, instructions: spec.instructions, schema: spec.schema, temperature: 0 }, { deadlineMs: 8000 }) : null;
    const [a, d] = await Promise.all([answer, decision]);
    if (!a.ok) return { error: codeOf('RESPOND', a.code), message: a.message };
    if (d && !d.ok) return { error: codeOf('DECIDE', d.code), message: d.message };
    if (a.result.fixture === true && !ctx.twin) return { error: 'FIXTURE_SENSES' };
    // First words: the first streamed chunk; a reply that arrived in one piece counts its whole time.
    return { ttftMs: a.firstChunkMs ?? a.totalMs, decideMs: d ? (Number.isFinite(d.result.ms) ? d.result.ms : d.totalMs) : null, nativeTtftMs: Number.isFinite(a.result.ttftMs) ? a.result.ttftMs : null };
  } finally { await senses(ctx, 'appleModel', 'close', { sessionId }, { deadlineMs: 5000 }); }
}

export async function run(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const notReady = await appleReady(ctx);
  if (notReady) return notReady;
  // v6.8.7.4 (grid question 8): the light instructions are TAI's own, from persona.ts (Apple's compact rendering).
  const spec = { ...(ctx.routerSpec ?? await routerSpec(ctx.root)), light: ctx.lightInstructions ?? await lightInstructions(ctx.root) };
  const n = ctx.samples ?? SAMPLES;
  const alone = [], parallel = [], decide = [], native = { alone: [], parallel: [] };
  ctx.event?.('warm-up turn');
  const warm = await lightTurn(ctx, 0, false, spec);   // not counted: the first call after idle pays for loading
  if (warm.error) return { status: 'fail', code: warm.error, detail: { step: 'warm-up', ...(warm.message ? { error: warm.message } : {}) } };
  for (let i = 1; i <= n; i++) {
    for (const withDecision of i % 2 ? [false, true] : [true, false]) {
      ctx.event?.(`turn ${i} ${withDecision ? 'with the decision' : 'alone'}`);
      const t = await lightTurn(ctx, i, withDecision, spec);
      if (t.error) return { status: 'fail', code: t.error, metrics: { samplesDone: alone.length + parallel.length }, detail: { step: `turn ${i} ${withDecision ? 'parallel' : 'alone'}`, ...(t.message ? { error: t.message } : {}) } };
      (withDecision ? parallel : alone).push(t.ttftMs);
      if (t.nativeTtftMs != null) native[withDecision ? 'parallel' : 'alone'].push(t.nativeTtftMs);
      if (withDecision) decide.push(t.decideMs);
    }
  }
  const s = summarize({ alone, parallel, decide });
  const metrics = { ...s, aloneNativeTtftMs: median(native.alone), parallelNativeTtftMs: median(native.parallel) };
  return { status: 'pass', code: s.over150ms ? 'PARALLEL_OVER_150MS' : 'PARALLEL_WITHIN_150MS', metrics };
}
