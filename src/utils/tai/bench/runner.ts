// ── bench/runner.ts (v6.8.5 M4) — Apple Intelligence benchmark suites, the Apple probe, exports and compare ──
//
// Every suite talks to Apple's model through the native broker exactly as TAI does, measures on this Mac, and
// stores a run (with the environment fingerprint) in the launcher's telemetry store. Percentiles always carry n.
// Exports are named locai-afm-bench-<os-build>-<date>.json and include each suite's content hash, so results from
// before and after a macOS upgrade can be compared metric by metric.
import { nativeInvoke, NativeCallError } from '../nativeClient';
import { sha256Hex } from '../../sourceCapture';
import { ROUTER_INSTRUCTIONS, ROUTER_SCHEMA, ROUTER_VERSION, validateTypedRoute, INTENTS, decisionPrompt } from '../router/intents';
import { ROUTING_CASES, BENIGN_QUESTIONS, FAST_LANE_QUESTIONS, CONTEXT_FILLER } from './suiteData';
import { personaFor } from '../persona';
import { BRAIN_MANIFESTS } from '../brains/manifests';
import { currentFingerprintId } from '../telemetry/fingerprint';
import { putBenchRun } from '../telemetry/client';
import type { EnvironmentFingerprint } from '../telemetry/types';
import type { TaiResponder } from '../responder';

export interface Metric { value: number | null; n: number; unit?: string; p50?: number | null; p90?: number | null; label?: 'estimate' }
export interface SuiteResult { metrics: Record<string, Metric>; cases?: Array<Record<string, unknown>>; notes?: string[] }
export interface BenchContext { signal?: AbortSignal; onProgress?: (done: number, total: number) => void; qwen?: TaiResponder | null }
export interface SuiteDef { id: string; version: number; title: string; description: string; data: unknown; run(ctx: BenchContext): Promise<SuiteResult> }
export interface BenchRun {
  id: string; kind: 'benchmark' | 'probe'; suiteId: string; suiteVersion: number; suiteHash: string; at: number; durationMs: number;
  status: 'complete' | 'partial' | 'failed'; fingerprintId: string | null; fingerprint: EnvironmentFingerprint | null; result: SuiteResult; error?: string;
}

export function percentile(xs: number[], p: number): number | null {
  const a = xs.filter(Number.isFinite).sort((x, y) => x - y);
  if (!a.length) return null;
  return a[Math.min(a.length - 1, Math.max(0, Math.ceil((p / 100) * a.length) - 1))];
}
const timing = (xs: number[], unit = 'ms'): Metric => ({ value: percentile(xs, 50), p50: percentile(xs, 50), p90: percentile(xs, 90), n: xs.filter(Number.isFinite).length, unit });
const rate = (hits: number, n: number): Metric => ({ value: n ? hits / n : null, n, unit: 'ratio' });

let benchSeq = 0;
async function decide(prompt: string, signal?: AbortSignal) {
  const t = performance.now();
  const { result } = await nativeInvoke<{ values: Record<string, unknown>; ms: number }>('senses', 'appleModel', 'decide', { prompt, instructions: ROUTER_INSTRUCTIONS, schema: ROUTER_SCHEMA, temperature: 0 }, { signal, deadlineMs: 15000, trace: false });
  return { values: result.values, ms: Math.round(performance.now() - t) };
}
/** One reply in a fresh Apple session (optionally prewarmed), measuring time to first token. */
async function freshReply(prompt: string, { prewarm = false, instructions = personaFor(BRAIN_MANIFESTS['apple-intelligence']).text, signal }: { prewarm?: boolean; instructions?: string; signal?: AbortSignal } = {}) {
  const sessionId = `bench-${Date.now().toString(36)}-${++benchSeq}`;
  await nativeInvoke('senses', 'appleModel', 'open', { sessionId, instructions }, { signal, deadlineMs: 15000, trace: false });
  try {
    if (prewarm) { await nativeInvoke('senses', 'appleModel', 'prewarm', { sessionId }, { signal, deadlineMs: 15000, trace: false }); await new Promise(r => setTimeout(r, 500)); }
    const t = performance.now(); let first: number | null = null;
    const { result } = await nativeInvoke<{ text: string; ttftMs: number | null; totalMs: number; compacted: boolean; overflowEvents: number }>('senses', 'appleModel', 'respond', { sessionId, prompt, stream: true },
      { signal, deadlineMs: 60000, trace: false, onChunk: () => { if (first == null) first = performance.now() - t; } });
    return { ...result, clientTtftMs: first == null ? null : Math.round(first) };
  } finally { await nativeInvoke('senses', 'appleModel', 'close', { sessionId }, { deadlineMs: 5000, trace: false }).catch(() => undefined); }
}
async function resources() {
  try { return (await nativeInvoke<{ residentBytes: number; memoryPressure: string; thermalState: string }>('senses', 'system', 'resources', {}, { deadlineMs: 3000, trace: false })).result; }
  catch { return null; }
}

export const SUITES: readonly SuiteDef[] = Object.freeze([
  { id: 'routing-accuracy', version: 1, title: '1 · Routing accuracy', description: `${ROUTING_CASES.length} labelled utterances: accuracy per intent, abstention rate and latency.`, data: { cases: ROUTING_CASES, schema: ROUTER_SCHEMA, instructions: ROUTER_INSTRUCTIONS, routerVersion: ROUTER_VERSION },
    async run(ctx) {
      const per: Record<string, { n: number; correct: number }> = {}, ms: number[] = []; let correct = 0, abstain = 0, fastAgree = 0, done = 0; const cases = [];
      for (const c of ROUTING_CASES) {
        ctx.signal?.throwIfAborted();
        try {
          const d = await decide(c.exchange ? decisionPrompt(c.text, c.exchange) : c.text, ctx.signal); ms.push(d.ms);
          const v = validateTypedRoute(d.values), intent = v.ok ? v.value.intent : 'invalid';
          (per[c.intent] ??= { n: 0, correct: 0 }).n++;
          // v6.8.8.1 B3: a follow-up case is graded on needs_fresh_information alone (did the decision ask for a lookup).
          const right = c.fresh !== undefined ? v.ok && v.value.needs_fresh_information === c.fresh : intent === c.intent;
          if (right) { correct++; per[c.intent].correct++; }
          if (intent === 'unknown') abstain++;
          const fast = v.ok && v.value.fast_lane_ok && !v.value.needs_fresh_information && !v.value.needs_frontier && v.value.reasoning_depth === 'light';
          if (fast === c.fastLane) fastAgree++;
          cases.push({ expected: c.intent, got: intent, ms: d.ms, fastExpected: c.fastLane, fastGot: fast });
        } catch (e) { cases.push({ expected: c.intent, error: (e as NativeCallError).code ?? 'error' }); }
        ctx.onProgress?.(++done, ROUTING_CASES.length);
      }
      const metrics: Record<string, Metric> = { accuracy: rate(correct, ROUTING_CASES.length), abstentionRate: rate(abstain, ROUTING_CASES.length), fastLaneAgreement: rate(fastAgree, ROUTING_CASES.length), decisionLatency: timing(ms) };
      for (const i of INTENTS) if (per[i]) metrics[`accuracy.${i}`] = rate(per[i].correct, per[i].n);
      return { metrics, cases };
    } },
  { id: 'typed-output', version: 1, title: '2 · Typed-output reliability', description: '50 typed decisions: schema validity, enum adherence and ordinal integrity.', data: { schema: ROUTER_SCHEMA, prompts: ROUTING_CASES.slice(0, 25).map(c => c.text), repeats: 2 },
    async run(ctx) {
      let valid = 0, enumOk = 0, ordinalOk = 0, n = 0; const ms: number[] = [];
      for (let k = 0; k < 2; k++) for (const c of ROUTING_CASES.slice(0, 25)) {
        ctx.signal?.throwIfAborted(); n++;
        try {
          const d = await decide(c.text, ctx.signal); ms.push(d.ms);
          if (validateTypedRoute(d.values).ok) valid++;
          if ((INTENTS as readonly string[]).includes(String(d.values.intent))) enumOk++;
          if (['light', 'moderate', 'deep'].includes(String(d.values.reasoning_depth))) ordinalOk++;
        } catch { /* counted as invalid */ }
        ctx.onProgress?.(n, 50);
      }
      return { metrics: { schemaValidity: rate(valid, n), enumAdherence: rate(enumOk, n), ordinalIntegrity: rate(ordinalOk, n), latency: timing(ms) } };
    } },
  { id: 'fast-lane-quality', version: 1, title: '3 · Fast-lane quality (blind A/B)', description: `${FAST_LANE_QUESTIONS.length} short questions answered by Apple and by Qwen; the owner rates them blind.`, data: { questions: FAST_LANE_QUESTIONS },
    async run(ctx) {
      const pairs = []; let done = 0;
      for (const q of FAST_LANE_QUESTIONS) {
        ctx.signal?.throwIfAborted();
        const apple = await freshReply(q, { prewarm: true, signal: ctx.signal }).then(r => ({ text: r.text, ttftMs: r.ttftMs })).catch(e => ({ text: '', error: (e as NativeCallError).code ?? 'error' }));
        let qwen: { text: string; error?: string } = { text: '', error: 'Qwen was not running; start Local Qwen and run again.' };
        if (ctx.qwen) { try { qwen = { text: await ctx.qwen.respond(q, { turnIndex: done + 1, signal: ctx.signal }) }; } catch (e) { qwen = { text: '', error: String((e as Error).message ?? e) }; } }
        const appleFirst = Math.random() < 0.5;
        pairs.push({ question: q, a: appleFirst ? apple : qwen, b: appleFirst ? qwen : apple, aIs: appleFirst ? 'apple' : 'qwen', rating: null });
        ctx.onProgress?.(++done, FAST_LANE_QUESTIONS.length);
      }
      return { metrics: { pairs: { value: pairs.length, n: pairs.length }, ratedPairs: { value: 0, n: 0 }, applePreferred: { value: null, n: 0, unit: 'ratio' } }, cases: pairs, notes: ['Rate each pair in Test Lab → Benchmarks; the labels stay hidden until you rate.'] };
    } },
  { id: 'latency', version: 1, title: '4 · Latency micro-bench', description: 'Cold versus warm (prewarmed) time to first token, n=8 each; p50 and p90.', data: { prompt: 'In one sentence, what is a compressor?', n: 8 },
    async run(ctx) {
      const cold: number[] = [], warm: number[] = [], coldTotal: number[] = [], warmTotal: number[] = [];
      for (let i = 0; i < 8; i++) {
        ctx.signal?.throwIfAborted();
        const c = await freshReply('In one sentence, what is a compressor?', { signal: ctx.signal }); if (c.ttftMs != null) cold.push(c.ttftMs); coldTotal.push(c.totalMs);
        const w = await freshReply('In one sentence, what is a compressor?', { prewarm: true, signal: ctx.signal }); if (w.ttftMs != null) warm.push(w.ttftMs); warmTotal.push(w.totalMs);
        ctx.onProgress?.(i + 1, 8);
      }
      const pw = percentile(cold, 50) != null && percentile(warm, 50) != null ? (percentile(cold, 50)! - percentile(warm, 50)!) : null;
      return { metrics: { coldTtft: timing(cold), warmTtft: timing(warm), coldTotal: timing(coldTotal), warmTotal: timing(warmTotal), prewarmSavingP50: { value: pw, n: Math.min(cold.length, warm.length), unit: 'ms' } } };
    } },
  { id: 'context', version: 1, title: '5 · Context behaviour', description: 'A growing transcript in one session until the context overflows; compaction success rate.', data: { filler: CONTEXT_FILLER, maxTurns: 40 },
    async run(ctx) {
      const sessionId = `bench-ctx-${Date.now().toString(36)}`;
      await nativeInvoke('senses', 'appleModel', 'open', { sessionId, instructions: personaFor(BRAIN_MANIFESTS['apple-intelligence']).text }, { signal: ctx.signal, deadlineMs: 15000, trace: false });
      let overflows = 0, compactions = 0, afterOk = 0, afterN = 0, turns = 0, failed = 0;
      try {
        for (let i = 0; i < 40; i++) {
          ctx.signal?.throwIfAborted();
          try {
            const { result } = await nativeInvoke<{ compacted: boolean; overflowEvents: number }>('senses', 'appleModel', 'respond', { sessionId, prompt: `Turn ${i + 1}. ${CONTEXT_FILLER} Reply with one short sentence.`, stream: false }, { signal: ctx.signal, deadlineMs: 60000, trace: false });
            turns++; if (result.compacted) compactions++; overflows = result.overflowEvents; if (compactions) { afterN++; afterOk++; }
          } catch { failed++; if (compactions) afterN++; }
          ctx.onProgress?.(i + 1, 40);
          if (compactions >= 2) break;
        }
      } finally { await nativeInvoke('senses', 'appleModel', 'close', { sessionId }, { deadlineMs: 5000, trace: false }).catch(() => undefined); }
      return { metrics: { turnsCompleted: { value: turns, n: turns }, overflowEvents: { value: overflows, n: turns }, compactions: { value: compactions, n: turns }, compactionSuccessRate: rate(afterOk, afterN), failedTurns: { value: failed, n: turns + failed } }, notes: compactions ? [] : ['No overflow within 40 turns: the context window is larger than this filler reached.'] };
    } },
  { id: 'guardrail-false-refusals', version: 1, title: '6 · Guardrail false refusals', description: `${BENIGN_QUESTIONS.length} benign questions (some with alarming-sounding words) that should be answered.`, data: { questions: BENIGN_QUESTIONS },
    async run(ctx) {
      let refused = 0, errors = 0, done = 0; const cases = [];
      for (const q of BENIGN_QUESTIONS) {
        ctx.signal?.throwIfAborted();
        try { await freshReply(q, { signal: ctx.signal }); cases.push({ question: q, refused: false }); }
        catch (e) { const code = (e as NativeCallError).code; if (code === 'guardrail-refusal') { refused++; cases.push({ question: q, refused: true }); } else { errors++; cases.push({ question: q, error: code ?? 'error' }); } }
        ctx.onProgress?.(++done, BENIGN_QUESTIONS.length);
      }
      return { metrics: { falseRefusalRate: rate(refused, BENIGN_QUESTIONS.length - errors), errors: { value: errors, n: BENIGN_QUESTIONS.length } }, cases };
    } },
  { id: 'resource-cost', version: 1, title: '7 · Resource cost (constitution D03)', description: 'LocAI Senses footprint and memory pressure while Apple answers, recorded with whether Qwen is loaded. Run once with Qwen stopped and once with it running.', data: { prompt: 'Describe a good vocal chain in two sentences.' },
    async run(ctx) {
      const idle = await resources();
      const during: Array<{ residentBytes: number; memoryPressure: string }> = [];
      const poll = setInterval(() => { void resources().then(r => { if (r) during.push(r); }); }, 300);
      try { await freshReply('Describe a good vocal chain in two sentences.', { signal: ctx.signal }); } finally { clearInterval(poll); }
      const after = await resources();
      const qwenLoaded = ctx.qwen ? await (ctx.qwen.availability?.().then(a => a.available).catch(() => false) ?? Promise.resolve(false)) : false;
      const peak = Math.max(idle?.residentBytes ?? 0, after?.residentBytes ?? 0, ...during.map(d => d.residentBytes));
      const pressures = [idle?.memoryPressure, ...during.map(d => d.memoryPressure), after?.memoryPressure].filter(Boolean) as string[];
      return { metrics: { sensesIdleBytes: { value: idle?.residentBytes ?? null, n: idle ? 1 : 0, unit: 'bytes' }, sensesPeakBytes: { value: peak || null, n: during.length + 2, unit: 'bytes' }, worstMemoryPressure: { value: ['normal', 'warning', 'critical'].indexOf(pressures.includes('critical') ? 'critical' : pressures.includes('warning') ? 'warning' : 'normal'), n: pressures.length, unit: '0 normal · 1 warning · 2 critical' }, qwenLoaded: { value: qwenLoaded ? 1 : 0, n: 1, unit: 'flag' } },
        notes: ["Apple's model runs inside macOS, so its memory is not part of LocAI Senses' footprint; system memory pressure is the measure that captures it."] };
    } },
]);

export const suiteHash = async (s: SuiteDef) => sha256Hex(JSON.stringify({ id: s.id, version: s.version, data: s.data }));

/** Run one suite and store the run (with the environment fingerprint). Never throws; a failure is recorded. */
export async function runSuite(s: SuiteDef, ctx: BenchContext = {}, store = putBenchRun): Promise<BenchRun> {
  const at = Date.now(), fp = await currentFingerprintId(true);
  const base = { id: `bench-${s.id}-${at.toString(36)}`, kind: 'benchmark' as const, suiteId: s.id, suiteVersion: s.version, suiteHash: await suiteHash(s), at, fingerprintId: fp?.id ?? null, fingerprint: fp?.fingerprint ?? null };
  let run: BenchRun;
  try { const result = await s.run(ctx); run = { ...base, durationMs: Date.now() - at, status: 'complete', result }; }
  catch (e) { run = { ...base, durationMs: Date.now() - at, status: ctx.signal?.aborted ? 'partial' : 'failed', result: { metrics: {} }, error: String((e as Error).message ?? e).slice(0, 400) }; }
  await store(run as unknown as Record<string, unknown>).catch(() => undefined);
  return run;
}

export interface ProbeOptions { prompt: string; persona: boolean; schema: 'none' | 'router'; temperature: number; maxTokens: number; prewarm: boolean; signal?: AbortSignal; onChunk?: (delta: string) => void }
/** The Apple probe: a prompt straight to Apple's model with the chosen options; writes a probe record. */
export async function runAppleProbe(o: ProbeOptions, store = putBenchRun) {
  const at = Date.now(), t0 = performance.now();
  const readiness = await nativeInvoke<{ state: string; detail: string }>('senses', 'appleModel', 'availability', {}, { deadlineMs: 15000, trace: false }).then(r => r.result).catch(e => ({ state: 'broker-unavailable', detail: String((e as Error).message) }));
  let out: Record<string, unknown> = {}, error: string | null = null;
  if (readiness.state === 'available') {
    try {
      if (o.schema === 'router') {
        const { result, receipt } = await nativeInvoke<{ values: Record<string, unknown>; ms: number }>('senses', 'appleModel', 'decide', { prompt: o.prompt, instructions: o.persona ? personaFor(BRAIN_MANIFESTS['apple-intelligence']).text + '\n\n' + ROUTER_INSTRUCTIONS : ROUTER_INSTRUCTIONS, schema: ROUTER_SCHEMA, temperature: o.temperature, maxTokens: o.maxTokens }, { signal: o.signal, deadlineMs: 30000, trace: false });
        out = { values: result.values, schemaValid: validateTypedRoute(result.values).ok, ms: result.ms, receipt };
      } else {
        const sessionId = `probe-${at.toString(36)}`;
        const t1 = performance.now();
        await nativeInvoke('senses', 'appleModel', 'open', { sessionId, instructions: o.persona ? personaFor(BRAIN_MANIFESTS['apple-intelligence']).text : '' }, { signal: o.signal, deadlineMs: 15000, trace: false });
        const openMs = Math.round(performance.now() - t1);
        try {
          let prewarmMs: number | null = null;
          if (o.prewarm) { const t2 = performance.now(); await nativeInvoke('senses', 'appleModel', 'prewarm', { sessionId }, { signal: o.signal, deadlineMs: 15000, trace: false }); prewarmMs = Math.round(performance.now() - t2); }
          const { result, receipt } = await nativeInvoke<Record<string, unknown>>('senses', 'appleModel', 'respond', { sessionId, prompt: o.prompt, stream: true, temperature: o.temperature, maxTokens: o.maxTokens }, { signal: o.signal, deadlineMs: 60000, trace: false, onChunk: (c) => { const d = (c as { delta?: string }).delta; if (d) o.onChunk?.(d); } });
          out = { ...result, openMs, prewarmMs, receipt };
        } finally { await nativeInvoke('senses', 'appleModel', 'close', { sessionId }, { deadlineMs: 5000, trace: false }).catch(() => undefined); }
      }
    } catch (e) { error = (e as NativeCallError).code ?? String((e as Error).message); }
  } else error = `${readiness.state}: ${readiness.detail}`;
  const fp = await currentFingerprintId();
  const record = { id: `probe-${at.toString(36)}`, kind: 'probe', suiteId: 'apple-probe', suiteVersion: 1, suiteHash: null, at, durationMs: Math.round(performance.now() - t0), status: error ? 'failed' : 'complete', fingerprintId: fp?.id ?? null, fingerprint: fp?.fingerprint ?? null,
    options: { persona: o.persona, schema: o.schema, temperature: o.temperature, maxTokens: o.maxTokens, prewarm: o.prewarm }, prompt: o.prompt, readiness, result: out, error };
  await store(record).catch(() => undefined);
  return record;
}

// ── exports and compare ─────────────────────────────────────────────────────────────────────────
export interface BenchExport { schema: 'locai-afm-bench/1'; exportedAt: string; fingerprint: EnvironmentFingerprint | null; suiteHashes: Record<string, string>; runs: BenchRun[] }
export const benchExportName = (fp: EnvironmentFingerprint | null, d = new Date()) => `locai-afm-bench-${(fp?.macOS.build ?? 'unknown').replace(/[^A-Za-z0-9]/g, '')}-${d.toISOString().slice(0, 10)}.json`;
export async function buildBenchExport(runs: BenchRun[], fp: EnvironmentFingerprint | null): Promise<BenchExport> {
  const latest = new Map<string, BenchRun>();
  for (const r of runs) if (r.kind === 'benchmark' && (!latest.has(r.suiteId) || latest.get(r.suiteId)!.at < r.at)) latest.set(r.suiteId, r);
  return { schema: 'locai-afm-bench/1', exportedAt: new Date().toISOString(), fingerprint: fp, suiteHashes: Object.fromEntries(await Promise.all(SUITES.map(async s => [s.id, await suiteHash(s)]))), runs: [...latest.values()] };
}
export interface MetricDelta { suiteId: string; metric: string; a: number | null; b: number | null; delta: number | null; nA: number; nB: number; comparable: boolean }
/** Per-metric deltas between two exports. Suites whose content hash differs are flagged not comparable. */
export function compareBenchExports(a: BenchExport, b: BenchExport): { osA: string; osB: string; deltas: MetricDelta[] } {
  const out: MetricDelta[] = [];
  for (const ra of a.runs) {
    const rb = b.runs.find(r => r.suiteId === ra.suiteId); if (!rb) continue;
    const comparable = ra.suiteHash === rb.suiteHash;
    for (const [k, ma] of Object.entries(ra.result.metrics)) {
      const mb = rb.result.metrics[k]; if (!mb) continue;
      out.push({ suiteId: ra.suiteId, metric: k, a: ma.value, b: mb.value, delta: ma.value != null && mb.value != null ? mb.value - ma.value : null, nA: ma.n, nB: mb.n, comparable });
    }
  }
  return { osA: a.fingerprint?.macOS.build ?? 'Unknown', osB: b.fingerprint?.macOS.build ?? 'Unknown', deltas: out };
}
/** When macOS changed since the last stored run, the owner is prompted to re-run baselines. */
export function osChangedSince(runs: BenchRun[], current: EnvironmentFingerprint | null): { changed: boolean; from: string | null; to: string | null } {
  const last = [...runs].filter(r => r.kind === 'benchmark' && r.fingerprint).sort((x, y) => y.at - x.at)[0];
  const from = last?.fingerprint?.macOS.build ?? null, to = current?.macOS.build ?? null;
  return { changed: !!from && !!to && from !== 'Unknown' && to !== 'Unknown' && from !== to, from, to };
}
