// v6.8.7.2 insights-a (D10): exact token counts on the Apple route. LocAI Senses' `countTokens` answers with Apple's own
// count on the macOS 27 SDK; the context packer then marks Apple-route packs exact. Fixed sentences only.
import { invokeNative } from './native-client.mjs';
const TEXTS = ['Hello there, TAI.', 'What is on my calendar today?', 'One two three four five six seven eight nine ten.'];
export async function run(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const t0 = Date.now();
  const r = await invokeNative(ctx, 'appleModel', 'countTokens', { texts: TEXTS }, 15000);
  if (r.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  const ms = Date.now() - t0, b = r.body;
  if (b.t === 'error') return { status: 'fail', code: `COUNT_${String(b.code ?? 'error').toUpperCase().replace(/\W+/g, '_')}`, metrics: { ms }, detail: { message: String(b.message ?? '(empty)').slice(0, 200) } };
  const counts = b.result?.counts;
  const ok = Array.isArray(counts) && counts.length === TEXTS.length && counts.every(n => Number.isInteger(n) && n > 0);
  const metrics = { ms, native: b.result?.basis === 'native', ...(ok ? Object.fromEntries(counts.map((n, i) => [`text${i + 1}Tokens`, n])) : {}) };
  if (!ok) return { status: 'fail', code: 'COUNT_RESULT_INVALID', metrics };
  return metrics.native ? { status: 'pass', code: 'EXACT', metrics } : { status: 'fail', code: 'NOT_NATIVE', metrics };
}
