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
  // v6.8.6.6 third corrective: TAI's saved voice (the app's own trace), then Jean; never just the first installed voice.
  const st = await launcher(ctx, '/tai/pocket/status');
  const saved = (Array.isArray(st.body?.appTrace) ? st.body.appTrace : []).find(t => t.kind === 'pass' && t.voiceSource === 'saved')?.voiceId;
  const wanted = process.env.LOCAI_PROBE_POCKET_VOICE ? `pocket:${process.env.LOCAI_PROBE_POCKET_VOICE}` : null, vs = r.body.voices ?? [];
  const v = (wanted && vs.find(x => x.installed && x.id === wanted)) || (!wanted && ((saved && vs.find(x => x.installed && x.id === saved)) || vs.find(x => x.installed && x.id === 'pocket:jean') || vs.find(x => x.installed))) || null;
  if (!v) return { notRun: { status: 'not-run', code: 'NO_POCKET_VOICE_INSTALLED' } };
  return { voiceId: v.id, installed: (r.body.voices ?? []).filter(x => x.installed).length, listed: (r.body.voices ?? []).length };
}
export const sleep = (ms) => new Promise(r => setTimeout(r, ms));
