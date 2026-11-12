// Probe: the running LocAI launcher answers on loopback. Reads /status only (which backends are up); posts nothing.
export const LAUNCHER_URL = 'http://127.0.0.1:8890/status';
export async function run(ctx) {
  const fetchImpl = ctx.fetchImpl ?? fetch;
  const t = performance.now();
  let res;
  try { res = await fetchImpl(LAUNCHER_URL, { headers: { 'x-locai-client': 'locai-app' }, signal: AbortSignal.timeout(5000), redirect: 'error' }); }
  catch (e) {
    const code = e?.cause?.code ?? e?.code;
    if (code === 'ECONNREFUSED') return { status: 'not-run', code: 'LOCAI_NOT_RUNNING', detail: { url: LAUNCHER_URL, errorCode: 'ECONNREFUSED' } };
    return { status: 'fail', code: e?.name === 'TimeoutError' ? 'TIMEOUT' : 'UNREACHABLE', detail: { url: LAUNCHER_URL, errorCode: String(code ?? e?.name ?? 'unknown'), error: String(e?.message ?? e) } };
  }
  const latencyMs = performance.now() - t;
  if (res.status !== 200) return { status: 'fail', code: `HTTP_${res.status}`, metrics: { latencyMs }, detail: { url: LAUNCHER_URL } };
  let body = null; try { body = await res.json(); } catch { /* checked below */ }
  if (!body || body.repo !== true) return { status: 'fail', code: 'UNEXPECTED_STATUS_BODY', metrics: { latencyMs } };
  return { status: 'pass', code: 'OK', metrics: { latencyMs } };   // v6.8.7.1.1: ollamaUp removed (LocAI no longer uses Ollama)
}
