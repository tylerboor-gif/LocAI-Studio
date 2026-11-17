// v6.8.7.4 onit-0 (D0): Qwen's "Follows instructions exactly" came back as one identical default form five times. Is that
// the check-up's doing or the model's? This sends the check-up's five quick messages to Qwen twice through the same
// launcher route the check-up uses: once as the check-up used to ask (field names only), once as it asks now (each
// field's allowed values listed). It reports, for each wording, how many answers were valid and how many were distinct.
//   HARNESS: the old wording gave one form (or invalid ones) and the new wording gives valid, varied answers.
//   MODEL:   the new wording still gives one identical form for five different messages.
// Fixed messages from the dataset; answers are compared and counted here and never leave this file.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LAUNCHER } from './launcher-client.mjs';
import { typedOutputPrompt, typedOutputPromptOld, validTypedOutput } from '../../tai-native/fixture-evals.mjs';

const H = { 'x-locai-client': 'locai-app', 'content-type': 'application/json' };
async function ask(ctx, system, user, i) {
  const f = ctx.fetchImpl ?? fetch, t0 = performance.now();
  const r = await f(`${LAUNCHER}/tai/local/generate`, { method: 'POST', headers: H, body: JSON.stringify({ requestId: `probe-onit-typed-${Date.now()}-${i}`, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], maxTokens: 400, temperature: 0 }), signal: AbortSignal.timeout(120_000), redirect: 'error' });
  if (!r.ok) return { error: `HTTP_${r.status}` };
  let text = '', failed = null;
  for (const line of (await r.text()).split('\n')) { let e; try { e = JSON.parse(line); } catch { continue; } if (e.type === 'text') text += e.text ?? ''; if (e.type === 'error') failed = String(e.code ?? 'error'); }
  return failed ? { error: `QWEN_${failed.toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 30)}` } : { text, ms: Math.round(performance.now() - t0) };
}
const norm = (t) => String(t).replace(/\s+/g, ' ').trim().toLowerCase();

/** The verdict from the two sets of answers. Pure: tested on Linux. */
export function compare(oldAnswers, newAnswers, schema) {
  const side = (xs) => ({ valid: xs.filter((t) => validTypedOutput(t, schema)).length, distinct: new Set(xs.map(norm)).size, empty: xs.filter((t) => !norm(t)).length });
  const o = side(oldAnswers), n = side(newAnswers), total = newAnswers.length;
  const metrics = { messages: total, oldValid: o.valid, oldDistinct: o.distinct, oldEmpty: o.empty, newValid: n.valid, newDistinct: n.distinct, newEmpty: n.empty };
  const code = n.distinct <= 1 && total > 1 ? 'MODEL_ONE_FORM_EVEN_WITH_VALUES_LISTED' : n.valid < total ? 'MODEL_INVALID_WITH_VALUES_LISTED'
    : o.distinct <= 1 || o.valid < total ? 'HARNESS_OLD_WORDING_WAS_THE_CAUSE' : 'BOTH_WORDINGS_FINE';
  return { status: 'pass', code, metrics };
}

export async function run(ctx) {
  const st = await (ctx.fetchImpl ?? fetch)(`${LAUNCHER}/tai/local/status`, { headers: H, signal: AbortSignal.timeout(8000) }).then((r) => r.json().then((b) => ({ ok: r.ok, b })), (e) => ({ down: (e?.cause?.code ?? e?.code) === 'ECONNREFUSED' }));
  if (st.down) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  const ds = JSON.parse(readFileSync(join(ctx.root, 'scripts', 'tai-native', 'evals', 'datasets', 'typed-output.json'), 'utf8'));
  const schema = ds.router.schema, system = ds.router.instructions;
  const samples = ds.quick.map((id) => ds.samples.find((s) => s.id === id)).filter(Boolean);
  const oldAnswers = [], newAnswers = [], times = [];
  for (const [i, s] of samples.entries()) {
    ctx.event?.(`message ${i + 1} of ${samples.length}`);
    const a = await ask(ctx, system, typedOutputPromptOld(s.prompt), `o${i}`);
    if (a.error) return { status: 'not-run', code: a.error === 'HTTP_409' || a.error === 'HTTP_503' ? 'QWEN_NOT_READY' : a.error, metrics: { messagesDone: i } };
    const b = await ask(ctx, system, typedOutputPrompt(s.prompt, schema), `n${i}`);
    if (b.error) return { status: 'not-run', code: b.error, metrics: { messagesDone: i } };
    oldAnswers.push(a.text); newAnswers.push(b.text); times.push(b.ms);
  }
  const out = compare(oldAnswers, newAnswers, schema);
  out.metrics.newMedianMs = [...times].sort((x, y) => x - y)[times.length >> 1] ?? 0;
  return out;
}
