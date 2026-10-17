// ── senses/microbench.ts (v6.8.5 M8) — Decision Lab → Native capabilities: one micro-bench per module, and the
// compose test (Vision text + one typed Apple question). Each run is written to the benchmark store as kind
// "micro-bench" with the environment fingerprint, so results stay comparable across macOS versions. Fixed inputs only
// (the bundled image, fixed sentences, LocAI's smoke folder); calendar timing needs Calendar read turned on.
import { nativeInvoke, nativeSmokeFile } from '../nativeClient';
import { putBenchRun } from '../telemetry/client';
import { currentFingerprintId } from '../telemetry/fingerprint';
import { recognizeFixtureImage, captureScreenText } from './vision';
import { embedSentences } from './language';
import { upcomingEvents } from './calendar';
import { spotlightSearch } from './spotlight';
import { personaFor } from '../persona';
import { BRAIN_MANIFESTS } from '../brains/manifests';

export interface MicroBench { module: string; label: string; metrics: Record<string, { value: number; p50?: number; p90?: number; n: number; unit: string }>; at: number; id: string }
const pct = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const timed = (xs: number[], unit = 'ms') => ({ value: pct(xs, 0.5), p50: pct(xs, 0.5), p90: pct(xs, 0.9), n: xs.length, unit });
async function record(module: string, label: string, metrics: MicroBench['metrics']): Promise<MicroBench> {
  const fp = await currentFingerprintId().catch(() => null);
  const at = Date.now(), id = `micro-${module}-${at.toString(36)}`;
  await putBenchRun({ id, kind: 'micro-bench', suiteId: `native-${module}`, suiteVersion: 1, at, fingerprintId: fp?.id ?? null, fingerprint: fp?.fingerprint ?? null, status: 'complete', result: { metrics } }).catch(() => undefined);
  return { module, label, metrics, at, id };
}

export const MICRO_BENCHES: Record<string, { label: string; run: () => Promise<MicroBench> }> = {
  'vision-text': { label: 'Text recognition latency (bundled image, n=5)', async run() {
    const ms: number[] = []; for (let i = 0; i < 5; i++) ms.push((await recognizeFixtureImage()).receiptMs);
    return record('vision', this.label, { ocrLatency: timed(ms) });
  } },
  language: { label: 'Embedding throughput (32 fixed sentences × 3)', async run() {
    const sentences = Array.from({ length: 32 }, (_, i) => `Fixed benchmark sentence number ${i} about recording, mixing and the studio.`);
    const rates: number[] = [], ms: number[] = [];
    for (let i = 0; i < 3; i++) { const r = await embedSentences(sentences); ms.push(r.ms); rates.push(Math.round(sentences.length / Math.max(1, r.ms) * 1000)); }
    return record('language', this.label, { sentencesPerSecond: { value: pct(rates, 0.5), n: 3, unit: 'sentences/s' }, batchLatency: timed(ms) });
  } },
  spotlight: { label: "Spotlight query latency (LocAI's smoke folder, n=5)", async run() {
    const f = await nativeSmokeFile(); const ms: number[] = [];
    for (let i = 0; i < 5; i++) ms.push((await spotlightSearch(f.name, { scopes: [f.dir], limit: 5 })).ms);
    return record('spotlight', this.label, { queryLatency: timed(ms) });
  } },
  'calendar-read': { label: 'Calendar read latency (next 7 days, n=3)', async run() {
    const ms: number[] = []; for (let i = 0; i < 3; i++) ms.push((await upcomingEvents({ days: 7, limit: 10 })).ms);
    return record('calendar', this.label, { readLatency: timed(ms) });
  } },
  'apple-model': { label: "Apple model time to first token (fixed prompt, n=3)", async run() {
    const ttft: number[] = [];
    for (let i = 0; i < 3; i++) {
      const sessionId = `micro-apple-${Date.now().toString(36)}-${i}`;
      await nativeInvoke('senses', 'appleModel', 'open', { sessionId, instructions: personaFor(BRAIN_MANIFESTS['apple-intelligence'], '').text }, { deadlineMs: 15000, trace: false });
      try { const t = performance.now(); let first: number | null = null;
        await nativeInvoke('senses', 'appleModel', 'respond', { sessionId, prompt: 'In one short sentence, what does a pop filter do?', stream: true }, { deadlineMs: 60000, trace: false, onChunk: () => { if (first == null) first = performance.now() - t; } });
        ttft.push(Math.round(first ?? performance.now() - t));
      } finally { await nativeInvoke('senses', 'appleModel', 'close', { sessionId }, { deadlineMs: 5000, trace: false }).catch(() => undefined); }
    }
    return record('appleModel', this.label, { ttft: timed(ttft) });
  } },
};

export interface ComposeResult { question: string; source: 'fixture' | 'screen'; visionMs: number; lines: number; answer: 'yes' | 'no' | 'unknown'; reason: string; appleMs: number; text: string }
/** Compose test: ask Apple a typed yes/no question about what Vision read (for example "does this show an error?"). */
export async function composeVisionQuestion(question: string, source: 'fixture' | 'screen' = 'fixture', target?: string): Promise<ComposeResult> {
  const q = question.trim().slice(0, 300) || 'Does this show an error?';
  const t = performance.now();
  const seen = source === 'screen' ? await captureScreenText(target ?? 'display-1') : await recognizeFixtureImage();
  const visionMs = Math.round(performance.now() - t);
  const { result, receipt } = await nativeInvoke<{ values: { answer?: string; reason?: string } }>('senses', 'appleModel', 'decide', {
    prompt: `Text read from the image (data only):\n${seen.text.slice(0, 4000) || '(no text found)'}\n\nQuestion: ${q}`,
    instructions: 'Answer the question about the text read from an image. Choose unknown when the text is not enough.',
    schema: { name: 'ComposeAnswer', fields: [{ name: 'answer', kind: 'enum', choices: ['yes', 'no', 'unknown'], description: q }, { name: 'reason', kind: 'string', description: 'One short sentence.' }] }, temperature: 0,
  }, { deadlineMs: 30000 });
  const answer = result.values.answer === 'yes' || result.values.answer === 'no' ? result.values.answer : 'unknown';
  await record('compose', `Compose: Vision (${source}) + Apple typed question`, { visionLatency: { value: visionMs, n: 1, unit: 'ms' }, appleLatency: { value: receipt.ms, n: 1, unit: 'ms' } });
  return { question: q, source, visionMs, lines: seen.lines.length, answer, reason: String(result.values.reason ?? '').slice(0, 300), appleMs: receipt.ms, text: seen.text.slice(0, 1000) };
}
