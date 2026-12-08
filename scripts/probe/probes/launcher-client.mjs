// Shared by the Gate 6 probes: calls the running LocAI launcher on loopback with the LocAI client header. Numbers come back;
// nothing the probes send contains the owner's words (fixed sentences only).
export const LAUNCHER = 'http://127.0.0.1:8890';
const H = { 'x-locai-client': 'locai-app', 'content-type': 'application/json' };
export async function launcher(ctx, path, body, timeoutMs = 20_000) {
  const f = ctx.fetchImpl ?? fetch;
  try {
    const r = await f(LAUNCHER + path, { method: body === undefined ? 'GET' : 'POST', headers: H, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(timeoutMs), redirect: 'error' });
    const b = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, body: b };
  } catch (e) {
    const code = e?.cause?.code ?? e?.code;
    return { ok: false, status: 0, notRunning: code === 'ECONNREFUSED', timeout: e?.name === 'TimeoutError', body: {} };
  }
}
/** The owner's first installed Pocket voice (or the one named by LOCAI_PROBE_POCKET_VOICE), or a not-run result. */
export async function pocketVoice(ctx) {
  const r = await launcher(ctx, '/tai/pocket/voices');
  if (r.notRunning) return { notRun: { status: 'not-run', code: 'LOCAI_NOT_RUNNING' } };
  if (!r.ok) return { notRun: { status: 'fail', code: `HTTP_${r.status || 'ERROR'}` } };
  if (!r.body.ok) return { notRun: { status: 'not-run', code: 'POCKET_NOT_SET_UP' } };
  const wanted = process.env.LOCAI_PROBE_POCKET_VOICE;
  const v = (r.body.voices ?? []).find(x => x.installed && (!wanted || x.id === `pocket:${wanted}`));
  if (!v) return { notRun: { status: 'not-run', code: 'NO_POCKET_VOICE_INSTALLED' } };
  return { voiceId: v.id, installed: (r.body.voices ?? []).filter(x => x.installed).length, listed: (r.body.voices ?? []).length };
}
export const sleep = (ms) => new Promise(r => setTimeout(r, ms));
/** v6.8.8.7 s2 (Gate A4): before a probe spends Apple's cloud, it asks the launcher's account whether it may spend `planned`
 *  calls on that route now, and says the answer in words (what it will spend and what is left, or why not). An older
 *  launcher without the account, or one that does not answer, allows nothing. */
export async function planCalls(ctx, { planned, route = 'pcc', purpose = 'probe' }) {
  const r = await launcher(ctx, '/tai/pcc/plan', { purpose, planned, route });
  const p = r.notRunning ? { allowed: false, why: 'locai-not-running', line: 'LocAI is not running, so nothing was sent.' }
    : r.ok && typeof r.body?.allowed === 'boolean' ? r.body : { allowed: false, why: 'no-account', line: "LocAI could not read its account of private-cloud calls, so nothing was sent." };
  try { (ctx.out ?? process.stdout).write(`  ${p.line}\n`); } catch { /* no terminal */ }
  return p;
}
/** The step's result when the account did not allow it: NOT RUN with the account's reason as its code. Pure. */
export const allowanceNotRun = (p) => ({ status: 'not-run', code: `ALLOWANCE_${String(p?.why ?? 'no-account').toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 40)}` });
