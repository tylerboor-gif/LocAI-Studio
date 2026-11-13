// v6.8.7.2 insights-a (D10): one hardware sample from the running launcher, with every field present. LocAI's own
// processes and system totals only; numbers and fixed words, never another app's name.
import { launcher } from './launcher-client.mjs';
import { invokeNative } from './native-client.mjs';
const MB = (b) => (Number.isFinite(b) ? Math.round(b / 1048576) : -1);
export async function run(ctx) {
  // The sampler never starts an app; LocAI Senses is woken first (a ping) so memory pressure and heat can be read.
  if (ctx.platform === 'darwin') await invokeNative(ctx, 'system', 'ping', {}, 15000);
  const r = await launcher(ctx, '/tai/insights/health', undefined, 15000);
  if (r.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!r.ok) return { status: 'fail', code: `HTTP_${r.status || 'ERROR'}` };
  const s = r.body, p = s.processes ?? {};
  const metrics = {
    pressureKnown: s.memoryPressure && s.memoryPressure !== 'unknown', pressureNormal: s.memoryPressure === 'normal',
    thermalKnown: s.thermalState && s.thermalState !== 'unknown', thermalNominal: s.thermalState === 'nominal',
    lowPowerKnown: typeof s.lowPowerMode === 'boolean', totalMb: MB(s.totalMemBytes), freeMb: MB(s.freeMemBytes), otherMb: MB(s.otherBytes),
    ...Object.fromEntries(['voice', 'senses', 'browser', 'qwen', 'launcher'].flatMap(k => [[`${k}Running`, p[k]?.running === true], [`${k}Mb`, MB(p[k]?.residentBytes)]])),
  };
  const missing = ['pressureKnown', 'thermalKnown', 'lowPowerKnown'].filter(k => !metrics[k]).concat(['voice', 'senses', 'browser', 'qwen', 'launcher'].filter(k => !p[k]).map(k => `${k}Missing`), metrics.totalMb < 0 ? ['totalMissing'] : []);
  if (missing.length) return { status: 'fail', code: 'FIELDS_MISSING', metrics, detail: { missing: missing.join(','), systemSource: String(s.systemSource ?? '(empty)') } };
  return { status: 'pass', code: 'OK', metrics };
}
