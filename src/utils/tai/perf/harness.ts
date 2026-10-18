// ── perf/harness.ts (v6.8.5 M10) — speed pass: end-to-end turns per local option, cold and warm ──
//
// Each option is started the way Test Lab starts it (the same adapters, brains, memory and LocAI Voice), then asked a
// fixed set of short questions by typing. From the session's own events: time to the first generated text, to the
// first audio, and to the end of the spoken reply. "Cold" is the first turn after the session starts (whether the
// model was already loaded is recorded, never assumed); "warm" are the turns after it. Each run is stored in the
// launcher's benchmark store with the environment fingerprint, kind "perf". The first complete run per option on a
// macOS build is its baseline unless the owner marks another; later runs are flagged against it. Owner-started only:
// it speaks aloud and uses the microphone like a session.
import { createTaiController } from '../host';
import type { TaiSessionEvent } from '../sessionProtocol';
import { currentFingerprintId } from '../telemetry/fingerprint';
import { putBenchRun } from '../telemetry/client';
import type { EnvironmentFingerprint } from '../telemetry/types';
import { PERF_PROMPTS, PERF_VERSION, perfSuiteHash, type PerfMetric, type PerfMode, type PerfRun, type PerfTurn } from './baselines';
export * from './baselines';

const TURN_DEADLINE_MS = 120_000;

const pct = (xs: number[], p: number) => { const a = [...xs].sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.max(0, Math.ceil((p / 100) * a.length) - 1))] : null; };
function summarize(values: Array<number | null>): PerfMetric {
  const xs = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  return { value: pct(xs, 50), n: xs.length, p50: pct(xs, 50), p90: pct(xs, 90), unit: 'ms' };
}

type Controller = ReturnType<typeof createTaiController>;
export interface PerfOptions {
  createController?: (observe: (e: TaiSessionEvent) => void) => Controller;
  qwenLoaded?: () => Promise<boolean | null>;
  store?: (run: Record<string, unknown>) => Promise<unknown>;
  now?: () => number;
  signal?: AbortSignal;
  onProgress?: (mode: PerfMode, done: number, total: number) => void;
}
const defaultQwenLoaded = async () => {
  try { const r = await fetch('/launcher/tai/local/status', { headers: { 'X-LocAI-Client': 'locai-app' } }); return r.ok ? (await r.json()).state === 'ready' : null; } catch { return null; }
};

/** One option, end to end. Never throws: a failure is stored as a failed run. */
export async function runPerfMode(mode: PerfMode, opts: PerfOptions = {}): Promise<PerfRun> {
  const now = opts.now ?? (() => Date.now());
  const at = now();
  const base = { id: `perf-${mode}-${at.toString(36)}`, kind: 'perf' as const, suiteId: `perf-${mode}` as const, suiteVersion: PERF_VERSION, suiteHash: await perfSuiteHash(), at, fingerprintId: null as string | null, fingerprint: null as EnvironmentFingerprint | null };
  // The fingerprint is taken once the session runs, so LocAI Senses is up and the macOS build (the baseline key) is known.
  const fingerprint = async () => { const fp = await currentFingerprintId(true).catch(() => null); base.fingerprintId = fp?.id ?? null; base.fingerprint = fp?.fingerprint ?? null; };
  const events: TaiSessionEvent[] = [];
  const c = (opts.createController ?? (observe => createTaiController({ observe })))(e => { events.push(e); });
  const notes: string[] = [];
  const cases: PerfTurn[] = [];
  let run: PerfRun;
  try {
    const qwenBefore = mode === 'apple-intelligence' ? null : await (opts.qwenLoaded ?? defaultQwenLoaded)();
    if (qwenBefore !== null) notes.push(`Qwen was ${qwenBefore ? 'already loaded' : 'not loaded'} before the cold turn.`);
    const t0 = now();
    await c.start(mode);
    const connected = events.find(e => e.type === 'session.connected');
    if (!connected) throw new Error(c.getSnapshot().error?.reason ?? 'The session did not connect.');
    const connectMs = connected.at - t0;
    await fingerprint();
    for (let i = 0; i < PERF_PROMPTS.length; i++) {
      if (opts.signal?.aborted) { notes.push('Stopped by the owner.'); break; }
      const from = events.length, start = now();
      await Promise.race([c.say(PERF_PROMPTS[i]), new Promise((_, reject) => setTimeout(() => reject(new Error(`Turn ${i + 1} took longer than ${TURN_DEADLINE_MS / 1000} s.`)), TURN_DEADLINE_MS))]);
      const mine = events.slice(from);
      const started = mine.find(e => e.type === 'response.started') as Extract<TaiSessionEvent, { type: 'response.started' }> | undefined;
      const id = started?.responseId;
      const of = <T extends TaiSessionEvent['type']>(t: T) => mine.find(e => e.type === t && 'responseId' in e && e.responseId === id) as Extract<TaiSessionEvent, { type: T }> | undefined;
      const text = of('response.generated'), audio = of('playback.started'), ended = of('playback.ended'), route = of('response.route');
      const delivery = ended ? (ended.completed ? 'heard' : 'interrupted') : of('response.cancelled') ? 'cancelled' : 'unknown';
      cases.push({ index: i, cold: i === 0, firstTextMs: text ? text.at - start : null, firstAudioMs: audio ? audio.at - start : null, turnMs: ended ? ended.at - start : null,
        answeredBy: (route?.route as { answeredBy?: string } | undefined)?.answeredBy ?? null, delivery, ok: delivery === 'heard' });
      opts.onProgress?.(mode, i + 1, PERF_PROMPTS.length);
    }
    const ok = cases.filter(t => t.ok), cold = ok.filter(t => t.cold), warm = ok.filter(t => !t.cold);
    if (cases.length - ok.length) notes.push(`${cases.length - ok.length} turn(s) were not heard to the end (interrupted or cancelled) and are left out of the timings.`);
    const metrics: Record<string, PerfMetric> = { connectMs: summarize([connectMs]) };
    for (const [k, set] of [['cold', cold], ['warm', warm]] as const) for (const f of ['firstTextMs', 'firstAudioMs', 'turnMs'] as const) metrics[`${k}.${f}`] = summarize(set.map(t => t[f]));
    run = { ...base, durationMs: now() - at, status: opts.signal?.aborted ? 'partial' : 'complete', result: { metrics, cases, notes } };
  } catch (e) {
    if (!base.fingerprint) await fingerprint();
    run = { ...base, durationMs: now() - at, status: opts.signal?.aborted ? 'partial' : 'failed', result: { metrics: {}, cases, notes }, error: String((e as Error).message ?? e).slice(0, 400) };
  } finally { await c.stop('speed pass finished').catch(() => undefined); }
  await (opts.store ?? putBenchRun)(run as unknown as Record<string, unknown>).catch(() => undefined);
  return run;
}

