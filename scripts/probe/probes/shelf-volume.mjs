// Probe (v6.8.6.6 Gate 3a, ready-b): LocAI Senses classifies a folder's volume with macOS itself. Asks about the LocAI
// checkout (an internal or attached drive on Ty's Mac): it must answer local. Booleans only; no path is posted.
import { launcher } from './launcher-client.mjs';

export async function run(ctx) {
  const r = await launcher(ctx, '/tai/native/invoke', { app: 'senses', module: 'volume', op: 'classify', args: { path: ctx.root ?? process.cwd() }, deadlineMs: 5000 });
  if (r.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (r.body?.t !== 'result') return { status: 'fail', code: `VOLUME_${String(r.body?.code ?? r.status).toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 24)}` };
  const v = r.body.result ?? {};
  const metrics = { local: v.local === true, network: v.network === true, mntLocal: v.mntLocal === true, ...(typeof v.internal === 'boolean' ? { internal: v.internal } : {}), resourceValues: v.resourceValues !== 'unavailable' };
  return v.local === true && v.network === false ? { status: 'pass', code: 'LOCAL', metrics } : { status: 'fail', code: 'CHECKOUT_NOT_LOCAL', metrics };
}
