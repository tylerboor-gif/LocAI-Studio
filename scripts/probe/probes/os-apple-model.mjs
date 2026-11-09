// Probe (os-check): is Apple's on-device model available on this macOS, asked of LocAI Senses (read only). Unavailable is a
// fact to compare across the upgrade, not a failure of the probe; only an answer that cannot be read is a failure.
import { launcher } from './launcher-client.mjs';

export async function run(ctx) {
  const r = await launcher(ctx, '/tai/native/invoke', { app: 'senses', module: 'appleModel', op: 'availability', args: {}, deadlineMs: 15000 }, 30_000);
  if (r.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (r.body?.t !== 'result') return { status: 'fail', code: String(r.body?.code ?? (r.status ? `HTTP_${r.status}` : 'ERROR')).toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 40) };
  const state = String(r.body.result?.state ?? 'unknown');
  const available = state === 'available' || state === 'ready';
  const metrics = { appleModelAvailable: available, appleModelKnown: state !== 'unknown', guardrailModes: Array.isArray(r.body.result?.guardrailModes) ? r.body.result.guardrailModes.length : 0,
    ...(typeof r.body.result?.contextTokens === 'number' ? { appleContextTokens: r.body.result.contextTokens } : {}) };
  return { status: 'pass', code: available ? 'AVAILABLE' : `UNAVAILABLE_${state.toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 30)}`, metrics };
}
