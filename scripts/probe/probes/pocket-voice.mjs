// Probe (Gate 6, claim v6864.pocket_first_audio): Kyutai Pocket TTS on this Mac, measured by the running LocAI. Warm
// first-audio time is reported, never gated (the owner judges by ear). Also: cold load, real-time factor, worker memory,
// cancel-to-stop, whether the worker streamed, and how many manifest voices are installed. Nothing is played or posted
// except these numbers.
import { launcher, pocketVoice } from './launcher-client.mjs';
export async function run(ctx) {
  const v = await pocketVoice(ctx);
  if (v.notRun) return v.notRun;
  const m = await launcher(ctx, '/tai/pocket/measure', { voiceId: v.voiceId }, 240_000);
  if (!m.ok || !m.body.ok) return { status: 'fail', code: String(m.body.code ?? (m.timeout ? 'TIMEOUT' : `HTTP_${m.status}`)).toUpperCase().replace(/[^A-Z0-9]+/g, '_'), metrics: { voicesInstalled: v.installed, voicesListed: v.listed } };
  const b = m.body, num = (x) => (typeof x === 'number' && Number.isFinite(x) ? Math.round(x * 1000) / 1000 : null);
  const metrics = Object.fromEntries(Object.entries({ coldLoadMs: num(b.coldLoadMs), warmFirstAudioMs: num(b.warmFirstAudioMs), rtf: num(b.rtf), rssMb: num(b.rssMb), cancelToStopMs: num(b.cancelToStopMs),
    streaming: typeof b.streaming === 'boolean' ? b.streaming : null, voicesInstalled: v.installed, voicesListed: v.listed }).filter(([, x]) => x !== null));
  return { status: 'pass', code: b.streaming === false ? 'OK_NOT_STREAMING' : 'OK', metrics };
}
