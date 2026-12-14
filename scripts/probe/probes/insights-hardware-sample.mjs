// v6.8.7.2 insights-a (D10): one hardware sample from the running launcher, with every field present. LocAI's own
// processes and system totals only; numbers and fixed words, never another app's name.
// v6.8.7.3 Gate 0 (pickup-a): also available memory (free plus what macOS can reclaim, from vm_stat) and Qwen's real
// footprint (its whole process tree, by top's MEM column, else vmmap, else resident size; the basis is a flag).
import { launcher } from './launcher-client.mjs';
import { invokeNative } from './native-client.mjs';
const MB = (b) => (Number.isFinite(b) ? Math.round(b / 1048576) : -1);
/** v6.8.8.9 s1 Gate D (D2): the Mac's memory as this step reads it (available, free, pressure), for a step that measures
 *  before and after a load. -1 and 'unknown' when it cannot be read. */
export async function memoryReading(ctx) {
  if (ctx.platform === 'darwin') await invokeNative(ctx, 'system', 'ping', {}, 15000).catch(() => undefined);
  const r = await launcher(ctx, '/tai/insights/health', undefined, 15000), s = r.ok ? r.body ?? {} : {};
  return { availableMb: MB(s.availableMemBytes), freeMb: MB(s.freeMemBytes), pressureNormal: s.memoryPressure === 'normal', pressureKnown: !!s.memoryPressure && s.memoryPressure !== 'unknown' };
}
export async function run(ctx) {
  // The sampler never starts an app; LocAI Senses is woken first (a ping) so memory pressure and heat can be read.
  if (ctx.platform === 'darwin') await invokeNative(ctx, 'system', 'ping', {}, 15000);
  const r = await launcher(ctx, '/tai/insights/health', undefined, 15000);
  if (r.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!r.ok) return { status: 'fail', code: `HTTP_${r.status || 'ERROR'}` };
  const s = r.body, p = s.processes ?? {}, q = p.qwen ?? {};
  const metrics = {
    pressureKnown: s.memoryPressure && s.memoryPressure !== 'unknown', pressureNormal: s.memoryPressure === 'normal',
    thermalKnown: s.thermalState && s.thermalState !== 'unknown', thermalNominal: s.thermalState === 'nominal',
    lowPowerKnown: typeof s.lowPowerMode === 'boolean', totalMb: MB(s.totalMemBytes), freeMb: MB(s.freeMemBytes), otherMb: MB(s.otherBytes),
    availableMb: MB(s.availableMemBytes), availableFromVmStat: s.availableBasis === 'vm_stat',
    ...Object.fromEntries(['voice', 'senses', 'browser', 'qwen', 'launcher'].flatMap(k => [[`${k}Running`, p[k]?.running === true], [`${k}Mb`, MB(p[k]?.residentBytes)]])),
    // Corrective round 2 (Q4): running but too busy to answer the sampler's question in 1.5 s (it used to read as off).
    voiceBusy: p.voice?.busy === true, sensesBusy: p.senses?.busy === true,
    qwenFootprintMb: MB(q.footprintBytes), qwenRssMb: MB(q.rssBytes), qwenProcesses: Number.isInteger(q.processCount) ? q.processCount : -1,
    qwenFootprintFromTop: q.memoryBasis === 'footprint-top', qwenFootprintFromVmmap: q.memoryBasis === 'footprint-vmmap',
  };
  const missing = ['pressureKnown', 'thermalKnown', 'lowPowerKnown'].filter(k => !metrics[k]).concat(['voice', 'senses', 'browser', 'qwen', 'launcher'].filter(k => !p[k]).map(k => `${k}Missing`), metrics.totalMb < 0 ? ['totalMissing'] : [], metrics.availableMb < 0 ? ['availableMissing'] : []);
  if (missing.length) return { status: 'fail', code: 'FIELDS_MISSING', metrics, detail: { missing: missing.join(','), systemSource: String(s.systemSource ?? '(empty)') } };
  if (ctx.platform === 'darwin' && !metrics.availableFromVmStat) return { status: 'fail', code: 'AVAILABLE_NOT_FROM_VM_STAT', metrics };
  // Qwen running but its footprint could not be read: the figure is the resident size, which misses the weights.
  if (ctx.platform === 'darwin' && q.running === true && metrics.qwenFootprintMb < 0) return { status: 'fail', code: 'QWEN_FOOTPRINT_NOT_READ', metrics, detail: { basis: String(q.memoryBasis ?? '(none)') } };
  return { status: 'pass', code: 'OK', metrics };
}
