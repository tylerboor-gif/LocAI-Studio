// v6.8.7.3 pickup-a (D1): one real escalation to Apple's Private Cloud Compute through the owner's "TAI Cloud" shortcut
// (LANE_SHORTCUTS['apple-cloud'] in src/utils/tai/senses/shortcuts.ts), run by LocAI Senses' shortcuts module exactly as
// TAI runs it (op run, one fixed harmless prompt). It uses a little of the owner's quota, so it asks first; without an
// answer (--no-ask) it is NOT RUN. Reports the time, the size of the answer and the outcome; never the answer itself
// (only whether it was the one word asked for).
import { senses, codeOf } from './pickup-lib.mjs';

export const SHORTCUT = 'TAI Cloud';
export const PROMPT = 'Reply with the single word ready.';
export const DEADLINE_MS = 90_000;
const QUOTA_WORDS = /\b(quota|limit|too many requests|try again later|usage)\b/i;

/** Receipt from LocAI Senses' answer. Pure: tested on Linux. */
export function escalationResult(r, { twin = false } = {}) {
  if (r.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!r.ok) {
    const code = r.code === 'busy' ? 'SHORTCUT_BUSY' : r.code === 'deadline' || r.code === 'timeout' ? 'SHORTCUT_TIMED_OUT' : codeOf('SHORTCUT', r.code);
    return { status: 'fail', code, metrics: { ms: r.totalMs ?? 0, outputBytes: 0, answered: false }, detail: { errorCode: String(r.code).slice(0, 40), ...(r.message ? { error: r.message } : {}) } };
  }
  const x = r.result ?? {};
  if (x.fixture === true && !twin) return { status: 'not-run', code: 'FIXTURE_SENSES' };
  const outcome = String(x.outcome ?? 'unknown'), text = typeof x.text === 'string' ? x.text : '';
  const metrics = { ms: Number.isFinite(x.ms) ? x.ms : r.totalMs ?? 0, outputBytes: Number.isFinite(x.outputBytes) ? x.outputBytes : Buffer.byteLength(text), answered: outcome === 'ok' && text.trim().length > 0,
    saidReady: /^\W*ready\W*$/i.test(text), exitCode: Number.isInteger(x.exitCode) ? x.exitCode : -1, heartbeats: Number.isFinite(x.heartbeats) ? x.heartbeats : 0 };
  if (metrics.answered) return { status: 'pass', code: metrics.saidReady ? 'ESCALATION_ANSWERED' : 'ESCALATION_ANSWERED_OTHER_WORDS', metrics };
  const stderr = String(x.stderr ?? '');
  const code = QUOTA_WORDS.test(stderr) ? 'QUOTA_ERROR' : outcome === 'ok' ? 'SHORTCUT_EMPTY' : codeOf('SHORTCUT', outcome);
  return { status: 'fail', code, metrics, detail: { outcome: outcome.slice(0, 40), ...(stderr.trim() ? { stderr: stderr.split('\n').map(s => s.trim()).find(Boolean).slice(0, 200) } : {}) } };
}

export async function run(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  const ok = await ctx.ask([
    "Apple's private cloud, one real call (about 10–60 seconds).",
    `LocAI will run your "${SHORTCUT}" shortcut once with the fixed prompt "${PROMPT}". It uses a little of your private cloud quota.`,
    'Start? Type y (yes) or s (skip):',
  ].join('\n'));
  if (!/^y/i.test(String(ok ?? '').trim())) return { status: 'not-run', code: 'OWNER_SKIPPED' };
  ctx.event?.('running the TAI Cloud shortcut');
  const r = await senses(ctx, 'shortcuts', 'run', { name: SHORTCUT, inputText: PROMPT, deadlineMs: DEADLINE_MS }, { deadlineMs: DEADLINE_MS + 5000 });
  return escalationResult(r, { twin: !!ctx.twin });
}
