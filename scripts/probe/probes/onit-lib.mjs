// v6.8.7.4 onit-0 — shared by the "On It" probes. They read LocAI's own turn records from the running launcher
// (loopback only) and report numbers and codes: counts, milliseconds, token counts. A record's text never leaves this
// file: the speed check's turns are found by comparing the prompt to the script's fixed sentences, and only the
// sentence's id and kind are used after that.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { launcher } from './launcher-client.mjs';

export const median = (xs) => { const a = xs.filter(Number.isFinite).sort((p, q) => p - q); if (!a.length) return null; const m = a.length >> 1; return a.length % 2 ? a[m] : Math.round((a[m - 1] + a[m]) / 2); };
export const worstTenth = (xs) => { const a = xs.filter(Number.isFinite).sort((p, q) => p - q); return a.length ? a[Math.min(a.length - 1, Math.ceil(a.length * 0.9) - 1)] : null; };
const put = (m, k, v) => { if (v != null && Number.isFinite(v)) m[k] = Math.round(v); };
const cap = (s) => s.replace(/(^|-)([a-z0-9])/g, (_, __, c) => c.toUpperCase());

export const loadScript = (root) => JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'onit-script.json'), 'utf8')).turns;

// The stage's first owner step sets when the speed check began; the probes after it read the same turns.
let scriptSince = null;
export const setScriptSince = (t) => { scriptSince = t; };
export const getScriptSince = (now = Date.now()) => scriptSince ?? now - 30 * 60_000;

/** The speed check's turn records since `since`: the newest record per scripted sentence, as { id, kind, record }. */
export function scriptTurns(records, script, since) {
  const byText = new Map(script.map((t) => [t.text.trim().toLowerCase(), t]));
  const found = new Map();
  for (const r of [...(Array.isArray(records) ? records : [])].sort((a, b) => a.at - b.at)) {
    if (!(r.at >= since)) continue;
    const t = byText.get(String(r.text?.prompt ?? '').trim().toLowerCase());
    if (t) found.set(t.id, { id: t.id, kind: t.kind, record: r });
  }
  return script.map((t) => found.get(t.id)).filter(Boolean);
}

const start = (s) => s.speechEnd ?? s.transcriptFinal;
const span = (s, from, to) => { const a = from === 'start' ? start(s) : s[from], b = s[to]; return Number.isFinite(a) && Number.isFinite(b) && b >= a ? b - a : null; };
/** First sound: the acknowledgment if one played before the answer's first sound. */
export const soundMs = (s) => { const a = start(s), ends = [s.ackOut, s.firstAudioOut].filter(Number.isFinite); return Number.isFinite(a) && ends.length && Math.min(...ends) >= a ? Math.min(...ends) - a : null; };
const SPLITS = [['toRouteStartMs', 'start', 'routeStart'], ['routingMs', 'routeStart', 'routeEnd'], ['toBrainRequestMs', 'start', 'brainRequestStart'], ['brainToFirstWordsMs', 'brainRequestStart', 'brainFirstToken'],
  ['toFirstWordsMs', 'start', 'brainFirstToken'], ['wordsToVoiceRequestMs', 'brainFirstToken', 'voiceRequest'], ['voiceToSoundMs', 'voiceRequest', 'firstAudioOut'], ['toAnswerSoundMs', 'start', 'firstAudioOut'],
  ['toAckMs', 'start', 'ackOut'], ['wholeTurnMs', 'start', 'turnEnd']];
const REASONS = ['owner-stop', 'talked-over', 'replaced', 'desk-event', 'error', 'conversation-ended', 'unknown'];
const beforeMs = (r) => (Array.isArray(r.waits) ? r.waits.filter((w) => (w.phase === 'before-routing' || w.phase === 'before-reply') && !['routing-decision', 'web-follow-up', 'end-of-speech-delay'].includes(w.name)).reduce((n, w) => n + (Number.isFinite(w.ms) ? w.ms : 0), 0) : null);

/** Numbers for a set of turn records (one kind of the speed check, or any other set). */
export function turnMetrics(records) {
  const m = { turns: records.length };
  const sound = records.map((r) => soundMs(r.stages ?? {}));
  m.withSound = sound.filter((x) => x != null).length;
  put(m, 'soundMedianMs', median(sound)); put(m, 'soundWorstTenthMs', worstTenth(sound));
  for (const [k, a, b] of SPLITS) put(m, `${k.replace(/Ms$/, '')}MedianMs`, median(records.map((r) => span(r.stages ?? {}, a, b))));
  put(m, 'beforeRoutingMedianMs', median(records.map(beforeMs))); put(m, 'beforeRoutingWorstTenthMs', worstTenth(records.map(beforeMs)));
  m.withWaits = records.filter((r) => Array.isArray(r.waits)).length;
  for (const who of ['apple', 'qwen', 'apple-then-qwen', 'cloud', 'none']) m[`by${cap(who)}`] = records.filter((r) => r.answeredBy === who).length;
  const unheard = records.filter((r) => r.outcome?.delivery === 'interrupted' || r.outcome?.delivery === 'cancelled');
  m.neverHeard = unheard.length; m.textOnly = records.filter((r) => r.outcome?.delivery === 'text-only').length;
  for (const why of REASONS) { const n = unheard.filter((r) => r.outcome?.unheardReason === why).length; if (n) m[`unheard${cap(why)}`] = n; }
  const q = records.filter((r) => r.qwen);
  m.qwenTurns = q.length;
  put(m, 'qwenPromptTokensMedian', median(q.map((r) => r.qwen.promptTokens))); put(m, 'qwenPromptReadMedianMs', median(q.map((r) => r.qwen.promptReadMs)));
  put(m, 'qwenCachedTokensMedian', median(q.map((r) => r.qwen.cachedPromptTokens))); m.qwenTurnsWithCache = q.filter((r) => r.qwen.cachedPromptTokens > 0).length;
  put(m, 'qwenFirstWordsMedianMs', median(q.map((r) => r.qwen.ttftMs)));
  put(m, 'appleFirstTokenMedianMs', median(records.map((r) => r.apple?.ttftMs)));
  m.pressureWarning = records.filter((r) => r.resources?.memoryPressure === 'warning').length; m.pressureCritical = records.filter((r) => r.resources?.memoryPressure === 'critical').length;
  return m;
}

/** Every named wait across the records: median and worst tenth per name (the slowest names first, within the kit's limit). */
export function waitMetrics(records, limit = 30) {
  const by = new Map();
  for (const r of records) for (const w of Array.isArray(r.waits) ? r.waits : []) if (w && /^[a-z][a-z0-9-]{0,30}$/.test(String(w.name)) && Number.isFinite(w.ms)) { if (!by.has(w.name)) by.set(w.name, []); by.get(w.name).push(w.ms); }
  const m = { turns: records.length, withWaits: records.filter((r) => Array.isArray(r.waits)).length, names: by.size };
  for (const [name, xs] of [...by.entries()].sort((a, b) => worstTenth(b[1]) - worstTenth(a[1])).slice(0, limit)) { put(m, `${cap(name).replace(/^./, (c) => c.toLowerCase())}MedianMs`, median(xs)); put(m, `${cap(name).replace(/^./, (c) => c.toLowerCase())}WorstMs`, worstTenth(xs)); }
  return m;
}

/** The launcher's turn records (newest first), or why not. */
export async function readTurns(ctx, limit = 1000) {
  const r = await launcher(ctx, `/tai/telemetry/turns?limit=${limit}`);
  if (r.notRunning) return { notRun: { status: 'not-run', code: 'LOCAI_NOT_RUNNING' } };
  if (!r.ok) return { notRun: { status: 'fail', code: `HTTP_${r.status || 'ERROR'}` } };
  return { turns: Array.isArray(r.body.turns) ? r.body.turns : [] };
}
/** One kind of the speed check, from the records the first step left. */
export async function kindResult(ctx, kind, want) {
  const read = await readTurns(ctx); if (read.notRun) return read.notRun;
  const found = scriptTurns(read.turns, ctx.script ?? loadScript(ctx.root), getScriptSince((ctx.now ?? Date.now)())).filter((t) => t.kind === kind);
  const metrics = { scripted: want, ...turnMetrics(found.map((t) => t.record)) };
  if (!found.length) return { status: 'not-run', code: 'NO_SPEED_CHECK_TURNS', metrics };
  if (found.length < want) return { status: 'fail', code: 'SPEED_CHECK_INCOMPLETE', metrics };
  if (!metrics.withSound) return { status: 'fail', code: 'NO_REPLY_HAD_A_SOUND', metrics };
  return { status: 'pass', code: 'MEASURED', metrics };
}
