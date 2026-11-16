// v6.8.7.4 onit-a Step 8 (D1.10, report only): Apple against Qwen on the same five pictures. The route stays Qwen.
//
// The five pictures are drawn inside the probe (onit-a-apple-picture-pictures.mjs), never the owner's. Each goes to Apple's
// on-device model through LocAI Senses' trial operation `appleModel.respondImage` (fresh session, no tools, no history),
// with one fixed question. The answer is compared with the expected words HERE and never leaves the probe: the receipt
// carries counts, milliseconds and true/false only.
//
// Qwen: the launcher's Qwen service takes a picture only by the reference of a camera or screen look the owner confirmed
// (scripts/locai-qwen-service.mjs holdImage: source camera|screen; /tai/local/generate image = {ref, sha256} only; the
// worker's validate_image refuses any other source). There is no route for a probe-supplied picture, so Qwen cannot be
// asked about these five without changing the Qwen service. The step then measures Apple alone: MEASURED_APPLE_ONLY.
// `ctx.qwenAsk` (tests) stands in for a future route and turns the step into the full comparison, code MEASURED.
//
// Codes: pass MEASURED | MEASURED_APPLE_ONLY; fail APPLE_ANSWERED_NO_PICTURE (every picture refused or failed);
// not-run LOCAI_NOT_RUNNING | APPLE_TAKES_NO_PICTURE_ON_THIS_BRIDGE (an older LocAI Senses without the operation) |
// APPLE_PICTURE_UNAVAILABLE_ON_THIS_MAC (the operation answers unavailable: no macOS 27 SDK/runtime, or Apple's model off).
import { launcher } from './launcher-client.mjs';
import { invokeNative } from './native-client.mjs';
import { PICTURES, answerHits, pictureImage } from './onit-a-apple-picture-pictures.mjs';

export const APPLE_PICTURE_OP = 'respondImage';
/** Whole-step budget: the probe list gives the step its own timeout; pictures not asked in time are counted, not hidden. */
export const BUDGET_MS = 25_000;
const CALL_DEADLINE_MS = 20_000;
const now = () => performance.now();
const camel = (id) => id.replace(/-([a-z])/g, (_, c) => c.toUpperCase()).replace(/^./, (c) => c.toUpperCase());

export function median(values) {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

/** The running LocAI Senses' appleModel operations, or null when they cannot be read. */
export async function appleOperations(ctx) {
  const r = await launcher(ctx, '/tai/native/status');
  if (r.notRunning) return { notRunning: true, ops: null };
  const ops = r.ok ? (r.body?.apps?.senses?.manifest ?? []).find((x) => x?.id === 'appleModel')?.operations ?? null : null;
  return { notRunning: false, ops: Array.isArray(ops) ? ops.map(String) : null };
}

/** One picture to Apple. `{ ok, text, ms, ttftMs, wallMs }` or `{ ok: false, code }` (the bridge's error code). */
export async function appleAsk(ctx, picture, deadlineMs = CALL_DEADLINE_MS) {
  const t0 = now();
  const r = await invokeNative(ctx, 'appleModel', APPLE_PICTURE_OP, { prompt: picture.question, image: pictureImage(picture.id) }, deadlineMs);
  const wallMs = now() - t0;
  if (r.notRunning) return { ok: false, code: 'not-running', wallMs };
  if (r.body?.t !== 'result') return { ok: false, code: String(r.body?.code ?? 'error'), wallMs };
  const res = r.body.result ?? {};
  return { ok: typeof res.text === 'string' && res.text.trim().length > 0, code: 'empty', text: String(res.text ?? ''), ms: Number.isFinite(res.ms) ? res.ms : wallMs, ttftMs: Number.isFinite(res.ttftMs) ? res.ttftMs : null, wallMs };
}

/** Ask every picture in turn within the budget, then summarise into `<prefix>…` metrics. Answer text stays here. */
export async function measure(ctx, prefix, ask, { budgetMs = BUDGET_MS, startedAt = now(), firstAnswer = null } = {}) {
  const m = {}, ms = [], ttft = [];
  let answered = 0, hits = 0, guardrail = 0, errors = 0, skipped = 0;
  for (const [i, p] of PICTURES.entries()) {
    const left = budgetMs - (now() - startedAt);
    if (left < 1500 && !(i === 0 && firstAnswer)) { skipped++; continue; }
    ctx.event?.(`${prefix}: picture ${i + 1} of ${PICTURES.length}`);
    const a = i === 0 && firstAnswer ? firstAnswer : await ask(ctx, p, Math.round(Math.min(CALL_DEADLINE_MS, Math.max(1000, left - 500))));
    if (a.ok) {
      answered++; ms.push(a.ms); if (a.ttftMs != null) ttft.push(a.ttftMs);
      const hit = answerHits(p, a.text); if (hit) hits++;
      m[`${prefix}Hit${camel(p.id)}`] = hit;
    } else if (a.code === 'guardrail-refusal') guardrail++;
    else errors++;
  }
  Object.assign(m, { [`${prefix}Asked`]: PICTURES.length - skipped, [`${prefix}Answered`]: answered, [`${prefix}KeywordHits`]: hits, [`${prefix}Guardrail`]: guardrail, [`${prefix}Errors`]: errors, [`${prefix}SkippedForTime`]: skipped });
  const med = median(ms), medTtft = median(ttft);
  if (med != null) m[`${prefix}MedianMs`] = Math.round(med);
  if (medTtft != null) m[`${prefix}TtftMedianMs`] = Math.round(medTtft);
  m[`${prefix}TtftKnown`] = ttft.length;
  return m;
}

export async function applePictureMeasureStep(ctx) {
  const startedAt = now();
  const bridge = await appleOperations(ctx);
  if (bridge.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING', metrics: {} };
  const metrics = { pictures: PICTURES.length, bridgeRead: Array.isArray(bridge.ops), appleOperations: bridge.ops?.length ?? 0, appleTakesPicture: !!bridge.ops?.includes(APPLE_PICTURE_OP) };
  if (!metrics.appleTakesPicture) return { status: 'not-run', code: 'APPLE_TAKES_NO_PICTURE_ON_THIS_BRIDGE', metrics };
  // The first picture also tells whether this Mac can do it at all.
  const first = await appleAsk(ctx, PICTURES[0]);
  if (!first.ok && first.code === 'unavailable') return { status: 'not-run', code: 'APPLE_PICTURE_UNAVAILABLE_ON_THIS_MAC', metrics: { ...metrics, appleAvailable: false } };
  if (!first.ok && first.code === 'not-running') return { status: 'not-run', code: 'LOCAI_NOT_RUNNING', metrics };
  Object.assign(metrics, { appleAvailable: true }, await measure(ctx, 'apple', appleAsk, { startedAt, firstAnswer: first, budgetMs: ctx.budgetMs ?? BUDGET_MS }));
  const qwenAsk = typeof ctx.qwenAsk === 'function' ? ctx.qwenAsk : null;
  metrics.qwenTakesProbePicture = !!qwenAsk;
  if (qwenAsk) Object.assign(metrics, await measure(ctx, 'qwen', qwenAsk, { startedAt: now(), budgetMs: ctx.budgetMs ?? BUDGET_MS }));
  if (metrics.appleAnswered === 0) return { status: 'fail', code: 'APPLE_ANSWERED_NO_PICTURE', metrics };
  return { status: 'pass', code: qwenAsk ? 'MEASURED' : 'MEASURED_APPLE_ONLY', metrics };
}
