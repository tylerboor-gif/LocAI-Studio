// Probe (v6.8.6.6 ready-a, Gate 1b): the cost of warming the OTHER installed voices, measured after everything else (never
// during the contention steps), so Ty can decide whether to warm them all later. For each installed voice that is not the
// selected one: load time and the Pocket worker's memory after loading. Reported, never gated. The selected voice is not
// touched; the extra voices unload at the usual idle time.
import { launcher } from './launcher-client.mjs';
import { selectedVoice } from './ready-voice-lib.mjs';

export async function run(ctx, { now = () => Date.now() } = {}) {
  const v = await selectedVoice(ctx);
  if (v.notRun) return v.notRun;
  const extra = v.installed.filter(id => id !== v.voiceId);
  if (!extra.length) return { status: 'pass', code: 'NO_OTHER_VOICE', metrics: { otherVoices: 0 } };
  const rss0 = (await launcher(ctx, '/tai/pocket/status')).body?.worker?.rssMb;
  const loads = []; let failed = 0;
  for (const id of extra.slice(0, 8)) {
    const t0 = now(); const r = await launcher(ctx, '/tai/pocket/warm', { voiceId: id }, 120_000);
    if (r.body?.ok) loads.push(typeof r.body.loadMs === 'number' ? r.body.loadMs : now() - t0); else failed++;
  }
  const rss1 = (await launcher(ctx, '/tai/pocket/status')).body?.worker?.rssMb;
  const sorted = [...loads].sort((a, b) => a - b);
  const metrics = { otherVoices: extra.length, otherVoicesLoaded: loads.length, otherVoicesFailed: failed,
    ...(sorted.length ? { otherVoiceLoadP50Ms: sorted[sorted.length >> 1], otherVoiceLoadMaxMs: sorted.at(-1) } : {}),
    ...(typeof rss0 === 'number' ? { workerRssBeforeMb: Math.round(rss0) } : {}), ...(typeof rss1 === 'number' ? { workerRssAllWarmMb: Math.round(rss1) } : {}),
    ...(typeof rss0 === 'number' && typeof rss1 === 'number' && loads.length ? { rssPerExtraVoiceMb: Math.round((rss1 - rss0) / loads.length) } : {}) };
  return { status: 'pass', code: 'OK', metrics };
}
