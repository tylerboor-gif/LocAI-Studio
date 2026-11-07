// Probe (Gate 6): Python package vs Kyutai's standalone `pocket-tts` binary, same voices and cache. The build never
// installs the binary: absent → NOT RUN (BINARY_NOT_INSTALLED) with the Python numbers kept. Present → its whole-sentence
// time and peak memory are measured with /usr/bin/time -l. VERIFY: the binary's CLI flags (`generate --voice --text
// --output-path`); a non-zero exit reports BINARY_CLI_UNVERIFIED, never a guess. First-audio and cancel latency cannot be
// seen from a file-writing CLI, so the binary is recommended only if it streams and cancels (not measurable here → no).
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { launcher, pocketVoice } from './launcher-client.mjs';
const TEXT = 'Good morning. Here is a short sentence to measure how quickly my voice starts.';
export async function run(ctx) {
  const v = await pocketVoice(ctx);
  if (v.notRun) return v.notRun;
  const py = await launcher(ctx, '/tai/pocket/measure', { voiceId: v.voiceId }, 240_000);
  const metrics = {};
  if (py.ok && py.body.ok) for (const k of ['coldLoadMs', 'warmFirstAudioMs', 'rtf', 'rssMb', 'cancelToStopMs']) if (typeof py.body[k] === 'number') metrics[`python_${k}`] = Math.round(py.body[k] * 1000) / 1000;
  let manifest = {};
  try { manifest = JSON.parse(readFileSync(process.env.LOCAI_POCKET_MANIFEST || join(homedir(), 'locai-pocket', 'pocket-voices.json'), 'utf8')); } catch { /* reported below */ }
  const bin = String(manifest.binary ?? manifest.engine?.binary ?? '').replace(/^~\//, homedir() + '/');
  if (!bin || !existsSync(bin)) return { status: 'not-run', code: 'BINARY_NOT_INSTALLED', metrics: { ...metrics, binaryPresent: false, recommendBinary: false } };
  const exec = ctx.exec ?? ((c, a, o) => spawnSync(c, a, { encoding: 'utf8', timeout: 180_000, ...o }));
  const dir = mkdtempSync(join(tmpdir(), 'locai-pocket-bench-'));
  try {
    const t0 = performance.now();
    const r = exec('/usr/bin/time', ['-l', bin, 'generate', '--voice', v.voiceId.slice('pocket:'.length), '--text', TEXT, '--output-path', join(dir, 'out.wav')]);
    const totalMs = performance.now() - t0;
    if (r.status !== 0) return { status: 'fail', code: 'BINARY_CLI_UNVERIFIED', metrics: { ...metrics, binaryPresent: true, recommendBinary: false } };
    const rss = /(\d+)\s+maximum resident set size/.exec(String(r.stderr ?? ''));
    return { status: 'pass', code: 'OK', metrics: { ...metrics, binaryPresent: true, binaryTotalMs: Math.round(totalMs), ...(rss ? { binaryRssMb: Math.round(Number(rss[1]) / 1048576) } : {}), binaryStreamingMeasured: false, recommendBinary: false } };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
