// ── insights/workbench.ts (v6.8.7.2 D8) — the Workbench's two model calls and the arithmetic on their timings ──
// Apple goes through the same Senses calls the old Apple probe used (bench/runner.ts runAppleProbe); Qwen through the same
// responder the benchmarks used. Nothing here runs by itself: the Workbench calls `ask` on the owner's click.
// Verdicts are not computed here (insights/verdicts.ts owns them); this only turns raw timings into numbers.
import { runAppleProbe } from '../bench/runner';
import { createQwenResponder } from '../qwenResponder';
import { validateTypedRoute } from '../router/intents';
import { wordsPerSecond } from './bands';

export type AskModel = 'apple' | 'qwen';
export type AnswerFormat = 'text' | 'route';
export type Style = 'precise' | 'balanced' | 'creative';
export type Length = 'short' | 'medium' | 'long';
export interface AskSettings { personality: boolean; warm: boolean; format: AnswerFormat; style: Style; length: Length }
export const STYLE_TEMPERATURE: Record<Style, number> = { precise: 0.2, balanced: 0.7, creative: 1.1 };
export const LENGTH_TOKENS: Record<Length, number> = { short: 80, medium: 200, long: 500 };
export const DEFAULT_SETTINGS: AskSettings = { personality: true, warm: true, format: 'text', style: 'balanced', length: 'medium' };

export interface AskOutcome {
  model: AskModel;
  /** Whether the model was able to start, and what it said when it was not. */
  ready: { ok: boolean; detail: string };
  text: string;
  /** A routing decision, when the format asked for one. */
  values: Record<string, unknown> | null;
  valid: boolean | null;
  problems: string[];
  firstWordsMs: number | null;
  totalMs: number | null;
  /** Output length in tokens, and whether the model counted them (otherwise characters / 4). */
  tokens: number | null;
  tokensExact: boolean;
  error: string | null;
  raw: unknown;
}
export interface Ask { prompt: string; settings: AskSettings; signal?: AbortSignal; onText: (delta: string) => void }
export type Runner = (a: Ask) => Promise<AskOutcome>;

const blank = (model: AskModel): AskOutcome => ({ model, ready: { ok: false, detail: '' }, text: '', values: null, valid: null, problems: [], firstWordsMs: null, totalMs: null, tokens: null, tokensExact: false, error: null, raw: null });
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export const askApple: Runner = async ({ prompt, settings, signal, onText }) => {
  const rec = await runAppleProbe({ prompt, persona: settings.personality, schema: settings.format === 'route' ? 'router' : 'none', temperature: STYLE_TEMPERATURE[settings.style],
    maxTokens: LENGTH_TOKENS[settings.length], prewarm: settings.warm, signal, onChunk: onText }) as unknown as { readiness: { state: string; detail: string }; result: Record<string, unknown>; error: string | null };
  const o = blank('apple'), r = rec.result ?? {};
  o.ready = { ok: rec.readiness?.state === 'available', detail: rec.readiness?.detail ?? '' };
  o.raw = rec; o.error = rec.error;
  if (settings.format === 'route') {
    o.values = (r.values as Record<string, unknown>) ?? null; o.totalMs = num(r.ms);
    if (o.values) { const v = validateTypedRoute(o.values); o.valid = v.ok; o.problems = v.ok ? [] : v.problems; }
  } else {
    o.text = typeof r.text === 'string' ? r.text : ''; o.firstWordsMs = num(r.ttftMs); o.totalMs = num(r.totalMs);
    const exact = num(r.tokens) ?? num(r.tokenCount);
    o.tokensExact = exact != null; o.tokens = exact ?? num(r.estTokens) ?? (o.text ? Math.ceil(o.text.length / 4) : null);
  }
  return o;
};

export const askQwen: Runner = async ({ prompt, settings, signal, onText }) => {
  const o = blank('qwen');
  if (settings.format === 'route') { o.error = "Qwen doesn't make routing decisions; Apple does."; return o; }
  let receiptTokens: number | null = null, receiptFirst: number | null = null;
  const qwen = createQwenResponder({ stopOnClose: false, ...(settings.personality ? {} : { systemPrompt: '' }),
    getSampling: () => ({ temperature: STYLE_TEMPERATURE[settings.style], topP: 0.9, maxTokens: LENGTH_TOKENS[settings.length], configId: 'workbench' }) });
  const ac = signal ?? new AbortController().signal;
  const avail = await qwen.availability?.().catch(() => null);
  if (avail && !avail.available) { o.ready = { ok: false, detail: avail.reason ?? 'Qwen is not available.' }; o.error = o.ready.detail; return o; }
  // Qwen must be started before it can answer. With "Warm up first" that wait is kept out of the timings; without it, it is counted.
  let t0 = performance.now();
  try { await qwen.prepare!(ac); } catch (e) { o.ready = { ok: false, detail: String((e as Error).message ?? e) }; o.error = o.ready.detail; return o; }
  o.ready = { ok: true, detail: 'Qwen is running.' };
  if (settings.warm) t0 = performance.now();
  let first: number | null = null, text = '';
  try {
    text = await qwen.respond(prompt, { turnIndex: 1, signal: ac, onText: d => { first ??= Math.round(performance.now() - t0); onText(d); },
      onReceipt: r => { receiptTokens = r.outputTokens ?? null; receiptFirst = r.firstVisibleTextMs ?? null; } });
  } catch (e) { o.error = (e as Error).name === 'AbortError' ? 'Stopped.' : String((e as Error).message ?? e); }
  o.text = text; o.totalMs = Math.round(performance.now() - t0); o.firstWordsMs = settings.warm && receiptFirst != null ? receiptFirst : first;
  o.tokensExact = receiptTokens != null; o.tokens = receiptTokens ?? (text ? Math.ceil(text.length / 4) : null);
  o.raw = { text, firstWordsMs: o.firstWordsMs, totalMs: o.totalMs, outputTokens: receiptTokens };
  return o;
};

let runners: Record<AskModel, Runner> = { apple: askApple, qwen: askQwen };
export function setWorkbenchRunnersForTests(r: Partial<Record<AskModel, Runner>> | null): void { runners = { apple: r?.apple ?? askApple, qwen: r?.qwen ?? askQwen }; }
export const ask = (model: AskModel, a: Ask): Promise<AskOutcome> => runners[model](a);

/** Words per second the model wrote at, or null when there is nothing to measure. */
export function writingSpeedWps(o: Pick<AskOutcome, 'tokens' | 'firstWordsMs' | 'totalMs'>): number | null {
  if (o.tokens == null || o.firstWordsMs == null || o.totalMs == null || o.totalMs <= o.firstWordsMs || o.tokens < 2) return null;
  return Math.round(wordsPerSecond(o.tokens / ((o.totalMs - o.firstWordsMs) / 1000)) * 10) / 10;
}
export const seconds = (ms: number | null) => (ms == null ? null : Math.round(ms / 100) / 10);

/** The labelled fields of a routing decision, in Ty's words. */
export const ROUTE_FIELDS: ReadonlyArray<{ key: string; label: string; format: (v: unknown) => string }> = [
  { key: 'intent', label: 'What it thinks you want', format: v => String(v).replace(/-/g, ' ') },
  { key: 'fast_lane_ok', label: 'Apple can answer it on this Mac', format: v => (v === true ? 'Yes' : v === false ? 'No' : 'Missing') },
  { key: 'needs_fresh_information', label: 'Needs today\'s information', format: v => (v === true ? 'Yes' : v === false ? 'No' : 'Missing') },
  { key: 'reasoning_depth', label: 'How much thought it needs', format: v => String(v ?? 'Missing') },
  { key: 'needs_frontier', label: 'Needs a cloud model', format: v => (v === true ? 'Yes' : v === false ? 'No' : 'Missing') },
];
