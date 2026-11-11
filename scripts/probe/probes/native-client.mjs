import { LAUNCHER } from './launcher-client.mjs';
// Native invokes are NDJSON even when model streaming is disabled. Fixed loopback only.
export async function invokeNative(ctx, module, op, args = {}, deadlineMs = 60000, consentRef) {
  try {
    const response = await (ctx.fetchImpl ?? fetch)(LAUNCHER + '/tai/native/invoke', {
      method: 'POST', headers: { 'x-locai-client': 'locai-app', 'content-type': 'application/json' },
      body: JSON.stringify({ app: 'senses', module, op, args, deadlineMs, ...(consentRef?{consentRef}:{}) }), signal: AbortSignal.timeout(deadlineMs + 5000), redirect: 'error',
    });
    const text = await response.text();
    if (!response.ok || text.length > 1048576) return { body: { t: 'error' } };
    const frames = text.trim().split('\n').filter(Boolean).map(line => JSON.parse(line));
    return { body: frames.findLast(frame => frame.t === 'result' || frame.t === 'error') ?? {} };
  } catch (error) { return { notRunning: error?.cause?.code === 'ECONNREFUSED', body: {} }; }
}
