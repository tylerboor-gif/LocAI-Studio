// ── scripts/probe/probes/close9-lib.mjs (v6.8.8.9 session 9, Gate 0.11; mended in session 10, Z4) — stage `close-9` ──
// [Ty, 12-19: "I'm not running the whole gambit of probes and replays again."] One stage measures, once, what Gate Z is built
// from. Its parts, each its own step and its own row, none stopping the others:
//   A  close9-records       from records only (no model): the build record, the last six sleep passes, each student's
//                           examples, the realtime turns of the last 24 hours, the last ten local loads.
//   B  close9-loads         Gemma's loads three times (from nothing; straight after Qwen; with a turn sent the instant it is
//                           ready) and Qwen's once: each feature, the load probe's and the kept check's numbers, memory, one
//                           warm read, two turns. Then close9-conversations: fifteen one-turn conversations on Gemma.
//   C  close9-says          seventeen made-up cases, twice each, at four settings (one step per setting: close9-says for
//                           Gemma 0.3, and its parts close9-says-g06, -q03, -q06), through the live turn's own builder
//                           (src/utils/tai/turn/liveRequest.ts), with the measure-only rawMarks flag.
//   D  close9-her-words     three "did this" asks per model through the live phraser's note: shared tokens, ms, in bound,
//                           which she said, and what came in place of a sentence.
//   E  close9-read          the on-device read: six one-word media commands and four answers to her question, three times.
//   F  close9-documents     no model: a made-up Word file's header, footer and text box; a made-up PDF to Word to a new PDF.
// LocAI must be running with no conversation live. It seats models itself through the launcher; the kit holds the seat for
// the stage and puts back what was in it at the end (kit.mjs runStage). Made-up sentences and files only; numbers and codes
// on the receipt; the model's own special-token names and her tools' names in the detail. 0 private-cloud calls, $0.
//
// Session 10 (Z3, Z4). Cause (Ty's close-9 of 12-19, issue #101 comment 7873467927, and his load record): the probe measured
// the wrong model most of the time. While it seated Gemma the open page started its own brain again, and `seat()` took any
// "ready" for the model it had asked for. Now:
//   · the kit holds the seat (a part whose seat is held by another owner is NOT RUN · SEAT_HELD);
//   · `seat()` returns only when the status's own profile and the worker's own (`health.profile`) are the one asked, else
//     the part (or the setting) is NOT RUN · SEAT_LOST;
//   · every answer scored carries the profile that answered and the sampling the worker used (the generate stream's
//     `context` frame: `profile`, `sampling`); a row from another model is not scored (its setting is NOT RUN · SEAT_LOST),
//     and a setting not run with its own sampling is NOT RUN · SAMPLING_NOT_OWN;
//   · every refused warm read and every failed turn puts its code on the receipt, counted by code, in every part;
//   · the kept check is read after the pin (the warm read pins), not before it;
//   · thinking is judged by her thinking's own marks (the worker's `thought` metrics for `<|channel>` … `<channel|>`),
//     never by tool-call tokens;
//   · part A reads each number where it is truly kept, or says on the receipt why it is not recorded (a code).
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir, homedir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { bundleApp, appleReady, median } from './pickup-lib.mjs';
import { launcher, LAUNCHER, launcherHeaders, seatHold, seatedIs, seatedProfiles, seatSettled, untilStatus, priorOf, putBack } from './launcher-client.mjs';
import { memoryReading } from './insights-hardware-sample.mjs';
import { appCode as commandCode, decideOf, toolsAsk, timed } from './replay-commands-lib.mjs';
import { SEAT_LOST } from '../../local-seat-hold.mjs';
import localModels from '../../local-models.json' with { type: 'json' };

export { priorOf, putBack, SEAT_LOST };
export const say = (ctx, t) => { try { (ctx.out ?? process.stdout).write(`${t}\n`); } catch { /* no terminal */ } };
const num = (v) => (Number.isFinite(v) ? Math.round(v) : -1);
const med = (xs) => { const v = median(xs.filter(Number.isFinite)); return Number.isFinite(v) ? Math.round(v) : -1; };
const readJsonl = (p) => { try { return readFileSync(p, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean); } catch { return []; } };
export const GEMMA = 'gemma4-e4b', QWEN = localModels.profiles.find((p) => p.key !== GEMMA)?.key ?? localModels.default;
const profileOf = (key) => localModels.profiles.find((p) => p.key === key) ?? null;
const PER_DAY = 86_400_000, PER_HOUR = 3_600_000;
/** Codes, counted: "not-ready 15, busy 2" (codes only; at most 12). Pure. */
export const countLine = (codes) => { const m = {}; for (const c of codes) if (c) m[c] = (m[c] ?? 0) + 1; return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, n]) => `${k} ${n}`).join(', '); };
const codeOf = (v) => String(v ?? '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || null;

/* ── A: from records ───────────────────────────────────────────────────────────────────────────────────────────── */
export const STARTER_CODE = Object.freeze({ schedule: 0, you: 1, 'you-heavy': 2 });
/** Why a pass's starter is -1: 0 read from its plan row; 1 the plan row has no `by` (planned by a launcher from before
 *  v6.8.8.9 s9 0.6 recorded who started a pass; the build that planned it, and who resumed it since, are in the detail). */
export const PASS_BY_WHY = Object.freeze({ read: 0, 'not-recorded': 1 });
/** speechConfidence.compiled is kept in the build record at build.apps.voice.speechConfidence (scripts/tai-native/build.mjs
 *  buildOne). Why it is -1: 1 no build record; 2 no build section; 3 the last build skipped LocAI Voice (sources unchanged),
 *  and the build record keeps only the newest build, so the compile's reading was replaced; 4 LocAI Voice failed to build;
 *  5 built without the check (a build from before v6.8.8.9 s8 A4). */
export const CONFIDENCE_WHY = Object.freeze({ read: 0, 'no-record': 1, 'no-build': 2, 'voice-skipped': 3, 'voice-failed': 4, 'not-checked': 5 });
export function speechConfidenceOf(report) {
  if (!report) return { compiled: -1, why: 'no-record' };
  const voice = report.build?.apps?.voice;
  if (!report.build) return { compiled: -1, why: 'no-build' };
  if (!voice) return { compiled: -1, why: 'no-build' };
  const sc = voice.speechConfidence;
  if (sc && typeof sc.compiled === 'boolean') return { compiled: sc.compiled ? 1 : 0, why: 'read' };
  if (voice.skipped === true) return { compiled: -1, why: 'voice-skipped' };
  if (voice.built === false || voice.error) return { compiled: -1, why: 'voice-failed' };
  return { compiled: -1, why: 'not-checked' };
}
/** The first reason a realtime turn did not become an example, as teacher/realtime.ts keepRealtimeTurn decides. Pure. */
export const REALTIME_WHY = Object.freeze({ none: 0, 'not-heard': 1, 'no-text': 2, restricted: 3, replay: 4, 'no-example': 5 });
export function realtimeWhy(r, kept) {
  if (r.replay) return 'replay';
  if (r.outcome?.delivery !== 'heard') return 'not-heard';
  if (!String(r.text?.prompt ?? '').trim() || !String(r.text?.response ?? '').trim()) return 'no-text';
  if ((r.restricted?.length ?? 0) > 0) return 'restricted';
  return kept ? 'none' : 'no-example';
}
/** Why no realtime turn was found in the last 24 hours: 0 some were; 1 none is in the turn store (by mode, the store's own
 *  query); 2 the newest is older than 24 hours (its age is rtNewestAgeH); 3 the store could not be read. */
export const RT_NONE_WHY = Object.freeze({ some: 0, 'none-in-store': 1, 'older-than-24h': 2, 'read-failed': 3 });
export const REALTIME_MODES = Object.freeze(['xai-realtime', 'gemini-live-free', 'gemini-live-paid']);
const REALTIME = new Set(REALTIME_MODES);
/** A's numbers, from the files and the launcher (no model). `turns`: the realtime turn records read from the store by mode
 *  (any age); `turnsRead`: whether the store answered. Pure over what it is given. */
export function recordsMetrics({ report, journal, history, teacher, turns, turnsRead = true, loads, now }) {
  const m = {}, detail = {};
  const sc = speechConfidenceOf(report);
  m.speechConfidenceCompiled = sc.compiled; m.speechConfidenceWhy = CONFIDENCE_WHY[sc.why];
  const plans = journal.filter((r) => r.type === 'plan').slice(-6).reverse(), inList = new Set((history?.passes ?? []).map((p) => p.passId));
  plans.forEach((p, i) => {
    const resumed = journal.filter((r) => r.type === 'resumed' && r.passId === p.passId);
    const by = STARTER_CODE[p.by];
    m[`pass${i + 1}By`] = by ?? -1;
    m[`pass${i + 1}ByWhy`] = by === undefined ? PASS_BY_WHY['not-recorded'] : PASS_BY_WHY.read;
    m[`pass${i + 1}Row`] = inList.has(p.passId) ? 1 : 0;
    m[`pass${i + 1}ResumedByYou`] = resumed.filter((r) => r.by === 'you' || r.by === 'you-heavy').length;
    if (by === undefined) detail[`pass${i + 1}By`] = `not recorded on its plan row${typeof p.launcherSha === 'string' && /^[0-9a-f]{7,40}$/.test(p.launcherSha) ? `; planned by launcher ${p.launcherSha.slice(0, 12)}` : '; no launcher commit on it'}${resumed.length ? `; resumed by ${countLine(resumed.map((r) => codeOf(r.by) ?? 'unknown'))}` : ''}`;
  });
  m.passesRead = plans.length;
  const night = (r) => Number.isFinite(r.at) && r.at > now - PER_DAY;
  for (const st of ['pcc', 'local']) {
    const rows = teacher.filter((r) => (r.student === 'local' ? 'local' : 'pcc') === st);
    for (const by of ['paid', 'pcc', 'realtime', 'favorite']) m[`${st}Ex${by[0].toUpperCase()}${by.slice(1)}`] = rows.filter((r) => (r.by ?? (r.favorite ? 'favorite' : 'paid')) === by).length;
    const sums = journal.filter((r) => r.type === 'teacher-sum' && night(r) && (r.student ?? 'pcc') === st);
    m[`${st}AskedNight`] = sums.reduce((n, r) => n + (r.free ?? 0), 0);
    m[`${st}Candidates`] = sums.reduce((n, r) => n + (r.candidates ?? 0), 0);
    const diffs = {}; for (const r of sums) for (const [k, v] of Object.entries(r.diffs ?? {})) diffs[k] = (diffs[k] ?? 0) + (Number(v) || 0);
    m[`${st}Diffs`] = Object.values(diffs).reduce((a, b) => a + b, 0);
    if (Object.keys(diffs).length) detail[`${st}DiffsByCategory`] = Object.entries(diffs).map(([k, v]) => `${k} ${v}`).join(', ');
  }
  const all = (turns ?? []).filter((r) => REALTIME.has(String(r.mode)));
  const rt = all.filter(night);
  const keptIds = new Set(teacher.filter((r) => r.by === 'realtime').map((r) => r.askedTurnId));
  const whys = rt.map((r) => realtimeWhy(r, keptIds.has(r.askedTurnId ?? r.turnId)));
  m.rtTurns = rt.length; m.rtHeard = rt.filter((r) => r.outcome?.delivery === 'heard').length;
  m.rtBothText = rt.filter((r) => String(r.text?.prompt ?? '').trim() && String(r.text?.response ?? '').trim()).length;
  m.rtRestricted = rt.filter((r) => (r.restricted?.length ?? 0) > 0).length;
  const rtExAll = teacher.filter((r) => r.by === 'realtime'), rtEx = rtExAll.filter(night);
  m.rtExamples = rtEx.length; m.rtExLocal = rtEx.filter((r) => r.student === 'local').length; m.rtExPcc = rtEx.filter((r) => r.student !== 'local').length;
  m.rtFirstWhy = REALTIME_WHY[whys.find((w) => w !== 'none') ?? 'none'];
  // Z4: where the realtime turns are truly kept (the turn store, read by mode at any age), and why none was in the last 24 hours.
  const newest = Math.max(-Infinity, ...all.map((r) => (Number.isFinite(r.at) ? r.at : -Infinity)));
  m.rtInStore = all.length; m.rtNewestAgeH = Number.isFinite(newest) ? Math.max(0, Math.round((now - newest) / PER_HOUR)) : -1;
  m.rtNoneWhy = RT_NONE_WHY[!turnsRead ? 'read-failed' : rt.length ? 'some' : all.length ? 'older-than-24h' : 'none-in-store'];
  const exNewest = Math.max(-Infinity, ...rtExAll.map((r) => (Number.isFinite(r.at) ? r.at : -Infinity)));
  m.rtExAll = rtExAll.length; m.rtExNewestAgeH = Number.isFinite(exNewest) ? Math.max(0, Math.round((now - exNewest) / PER_HOUR)) : -1;
  const storeIds = new Set(all.flatMap((r) => [r.askedTurnId, r.turnId].filter(Boolean)));
  m.rtExTurnInStore = rtExAll.filter((r) => storeIds.has(r.askedTurnId)).length;
  const last = loads.slice(-10), ld = last.filter((r) => r.kind === 'load');
  m.loadRows = last.length; m.loads = ld.length; m.loadsCacheOn = ld.filter((r) => r.features?.prefixCache?.on === true).length;
  m.offRows = last.filter((r) => r.kind === 'off').length; m.keptRows = last.filter((r) => r.kind === 'kept-check').length;
  const lastKept = [...last].reverse().find((r) => r.kind === 'kept-check');
  m.lastKeptBoundary = num(lastKept?.boundaryTokens); m.lastKeptCached = num(lastKept?.cachedTokens);
  last.filter((r) => r.kind === 'off').slice(-4).forEach((r, i) => { detail[`off${i + 1}`] = `${r.model} ${r.feature}: ${r.why ?? ''}`.slice(0, 200); });
  return { metrics: m, detail };
}
/** The realtime turns, from the turn store by mode (the store's own query, so the newest 1,000 turns of every other mode do
 *  not hide them). */
async function realtimeTurns(ctx) {
  const out = []; let read = true;
  for (const mode of REALTIME_MODES) {
    const r = await launcher(ctx, `/tai/telemetry/turns?limit=1000&mode=${mode}`);
    if (!r.ok) { read = false; continue; }
    out.push(...(Array.isArray(r.body?.turns) ? r.body.turns : []));
  }
  return { turns: out, read };
}
export async function runRecords(ctx) {
  const root = ctx.root, tai = join(root, '.locai', 'tai');
  let report = null; try { report = JSON.parse(readFileSync(join(root, '.locai', 'native', 'report.json'), 'utf8')); } catch { report = null; }
  const hist = await launcher(ctx, '/tai/sleep/history?days=7');
  if (hist.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  const t = await realtimeTurns(ctx);
  const { metrics, detail } = recordsMetrics({ report, journal: readJsonl(join(tai, 'sleep', 'journal.jsonl')), history: hist.ok ? hist.body : null, teacher: readJsonl(join(tai, 'sleep', 'teacher.jsonl')),
    turns: t.turns, turnsRead: t.read, loads: readJsonl(join(tai, 'local-loads.jsonl')), now: (ctx.now ?? Date.now)() });
  say(ctx, `Records: ${metrics.passesRead} sleep passes, ${metrics.rtTurns} realtime turns in the last 24 hours (${metrics.rtInStore} in the store; ${metrics.rtExamples} became examples), ${metrics.loads} local loads in the record.`);
  return { status: 'pass', code: 'READ', metrics, ...(Object.keys(detail).length ? { detail } : {}) };
}

/* ── the live turn's builder, bundled (0.10) ───────────────────────────────────────────────────────────────────── */
export const liveCode = (root) => bundleApp(root, [
  "export { liveLocalRequest, liveGenerateBody, liveSeatTools } from './src/utils/tai/turn/liveRequest';",
  "export { didThisLine, HER_WORDS_BOUND_MS } from './src/utils/tai/mac/herWords';",
  "export { answersHerQuestion } from './src/utils/tai/router/commandRead';",
  "export { readCall } from './src/utils/tai/turn/spine';",   // v6.9.1 s1 (A1): a call is judged as the operation it is
].join('\n'), 'close9-live');
/** The generate body the live turn sends, with "no top-k" said out loud. Cause (Z4): the live builder leaves top-k out when
 *  none is set, and the worker then uses the profile's own (Gemma's is 64), so the 0.3 setting with no top-k was run at 64.
 *  `topK: null` is what the live turn sends once a profile's own top-k is none (the worker reads none). */
export const bodyOf = (live, req, requestId, extra = {}) => ({ ...live.liveGenerateBody(req, requestId), ...(req.sampling?.topK === null ? { topK: null } : {}), ...extra });
/** Z6: a reply refused `restarting` while the launcher loads her model once more to heal its kept start waits until the
 *  seat settles (bounded) and is asked once more; it is not a failed turn. */
const SETTLE_MS = 240_000;
const generate = async (ctx, body, ms = 120_000) => {
  const r = await stream(ctx, 'generate', body, ms);
  if (r.ok || r.code !== 'restarting') return r;
  await untilStatus(ctx, SETTLE_MS, seatSettled);
  return { ...(await stream(ctx, 'generate', body, ms)), retried: true };
};
const stream = async (ctx, path, body, ms = 120_000) => {
  const f = ctx.fetchImpl ?? fetch, t0 = performance.now();
  try {
    const r = await f(`${LAUNCHER}/tai/local/${path}`, { method: 'POST', headers: launcherHeaders(), signal: AbortSignal.timeout(ms), body: JSON.stringify(body) });
    const text = await r.text();
    let code = null; if (!r.ok) { try { code = codeOf(JSON.parse(text)?.code); } catch { code = null; } code ??= `http-${r.status}`; }
    return { ok: r.ok, status: r.status, text, ms: performance.now() - t0, code };
  } catch (e) { return { ok: false, status: 0, text: '', ms: performance.now() - t0, code: e?.name === 'TimeoutError' ? 'timeout' : 'request-failed' }; }
};
/** One generate's frames read: tools called, visible text, first-text ms, the worker's numbers, the raw marks, and who
 *  answered (the context frame's `profile` and `sampling`). Pure over its text. */
export function framesOf(text, /** v6.9.1 s1 (A1): the app's readCall: a call as the operation it is */ read = (c) => c) {
  const out = { tools: [], text: '', firstMs: null, context: null, metrics: {}, completed: {}, error: null };
  for (const line of String(text).split('\n')) {
    if (!line.trim()) continue;
    let j; try { j = JSON.parse(line); } catch { continue; }
    if (j.type === 'tool' && typeof j.name === 'string') out.tools.push(read({ name: j.name, arguments: String(j.arguments ?? '') }));
    if (j.type === 'text' && typeof j.text === 'string') out.text += j.text;
    if (j.type === 'context') out.context = j;
    if (j.type === 'metrics') out.metrics = j;
    if (j.type === 'completed') { out.completed = j.metrics ?? {}; out.firstMs = Number.isFinite(j.metrics?.firstVisibleTextMs) ? j.metrics.firstVisibleTextMs : null; }
    if (j.type === 'error') {
      out.error = String(j.code ?? 'error');
      // Z5: a reply that was her thinking only goes the way an empty reply goes (code empty-response), and says so on the frame
      if (j.thoughtOnly === true) { out.completed = { ...(j.metrics && typeof j.metrics === 'object' ? j.metrics : {}), thoughtOnly: true }; if (!out.metrics?.thought && j.metrics?.thought) out.metrics = { ...out.metrics, thought: j.metrics.thought }; }
    }
  }
  return out;
}
/** The code of an ask that failed (refused, cut off, or an error frame), or null. Pure. */
export const failCode = (r, fr) => (!r.ok ? r.code ?? `http-${r.status}` : fr.error ? codeOf(fr.error) ?? 'error' : null);
/** Who answered one ask: 'own' (the context frame's profile is `key`), 'other' (another model), 'unreported' (no profile in
 *  the frame: an older worker), or 'none' (no frame: the ask failed first). Pure. */
export const answeredBy = (fr, key) => { const p = fr.context?.profile; return !fr.context ? 'none' : typeof p !== 'string' ? 'unreported' : p === key ? 'own' : 'other'; };
/** The sampling the worker used is the one asked (temperature, top-p, top-k; none is null). Pure. */
export function samplingIs(seen, want) {
  if (!seen || typeof seen !== 'object') return false;
  const close = (a, b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) < 1e-6;
  const k = (v) => (Number.isInteger(v) ? v : null);
  return close(seen.temperature, want.temperature) && close(seen.topP, want.topP) && k(seen.topK) === k(want.topK);
}
/* Z3: seat one profile in the launcher, and only that one. */
/** A part's result when the kit could not take the seat (another owner holds it), or null. */
export const heldNotRun = () => (seatHold().state === 'refused' ? { status: 'not-run', code: 'SEAT_HELD', ...(seatHold().by ? { detail: { heldBy: seatHold().by } } : {}) } : null);
/** Seat `key` (stopping another first), wait for ready, and return only when the status's own profile and the worker's own
 *  are `key`: { ok } | { lost, seated } (another model is in the seat: SEAT_LOST) | { held } (seat-held) | { notInstalled } |
 *  { notReady }. */
export async function seat(ctx, key, { fresh = false } = {}) {
  const st = await launcher(ctx, '/tai/local/status');
  if (!fresh && st.body?.state === 'ready' && st.body?.keptStart?.reloading) { const s2 = await untilStatus(ctx, 240_000, seatSettled); if (seatedIs(s2, key)) return { st: s2, ms: 0, reused: true, ok: true }; }
  if (!fresh && seatedIs(st, key)) return { st, ms: 0, reused: true, ok: true };
  if (fresh || st.body?.state === 'ready') {
    const s = await launcher(ctx, '/tai/local/stop', {}); if (s.status === 423) return { held: true };
    await untilStatus(ctx, 30_000, (x) => x.body?.state !== 'ready' && x.body?.state !== 'starting');
  }
  const t0 = performance.now(), l = await launcher(ctx, '/tai/local/launch', { profile: key });
  if (l.status === 423) return { held: true };
  if (l.status === 424) return { notInstalled: true };
  // a launch for another profile stops the one in the seat before it answers, so a ready seat with another model after it
  // is another caller's (the page's own brain): lost, not waited out
  // Z6: a load without her kept start is loaded once more by the launcher itself (keptStart.reloading): waited out, bounded
  const ready = await untilStatus(ctx, 240_000, seatSettled);
  if (seatedIs(ready, key)) return { st: ready, ms: performance.now() - t0, ok: true };
  if (ready.body?.state === 'ready') { const p = seatedProfiles(ready); return { lost: true, seated: p.worker ?? p.configured }; }
  return { notReady: true, state: codeOf(ready.body?.state) ?? 'unknown' };
}
/** The part's result for a seat that is not `key`'s, or null when it is. */
export const seatNotRun = (s, key, metrics = {}, detail = {}) => (s.held ? { status: 'not-run', code: 'SEAT_HELD', metrics, detail }
  : s.lost ? { status: 'not-run', code: SEAT_LOST, metrics, detail: { ...detail, seatLost: `asked ${key}, seated ${s.seated ?? 'unknown'}` } }
  : s.notInstalled ? { status: 'not-run', code: key === GEMMA ? 'GEMMA_NOT_INSTALLED' : 'MODEL_NOT_INSTALLED', metrics, detail }
  : s.notReady ? { status: 'not-run', code: 'MODEL_NOT_READY', metrics, detail: { ...detail, notReady: `${key} ${s.state}` } } : null);
/** Z6/R3: her kept start as the launcher's status says it: on (1, 0, -1 not said), reloaded (1, 0, -1), and why (detail). Pure. */
export const keptStartOf = (st) => { const ks = st?.body?.keptStart; return { on: ks?.on === true ? 1 : ks?.on === false ? 0 : -1, reloaded: !ks ? -1 : ks.reloaded === true ? 1 : 0, why: typeof ks?.why === 'string' && ks.why ? ks.why.slice(0, 200) : null }; };
const sampleOf = (key) => { const s = profileOf(key)?.sampling ?? {}; return { temperature: s.temperature ?? 0.3, topP: s.topP ?? 0.95, topK: Number.isInteger(s.topK) ? s.topK : null, maxTokens: 512 }; };

/* ── B: loads ──────────────────────────────────────────────────────────────────────────────────────────────────── */
export const WARM_CODE = Object.freeze({ read: 1, remembered: 2, refused: 3, failed: 4, yielded: 5 });
const on = (f) => (f?.enabled === true ? 1 : f ? 0 : -1);
/** One load's numbers (each feature, the probe's numbers, the kept check's numbers read after the pin, memory before and
 *  after). `pinned`: the status read after the warm read (the pin runs the kept check). Pure. */
export function loadNumbers(p, st, before, after, pinned = st) {
  const f = st?.body?.health?.features ?? {}, kc = (pinned?.body?.health?.features ?? f).prefixCache?.keptCheck, ks = (pinned ?? st)?.body?.keptStart;
  // the four features in one number (64 per receipt row): cache 1, prefill stop 2, tools 4, audio 8; -1 when not reported
  const feats = [f.prefixCache, f.prefillAbort, f.tools, f.audio], bits = feats.every((x) => !x) ? -1 : feats.reduce((m, x, i) => m | (x?.enabled === true ? 1 << i : 0), 0);
  // Z6/R3: her kept start as the launcher says it (on is the prefix cache's own state; `reloaded`: the launcher loaded this
  // model once more to heal it); memory before and after goes to the detail (64 numbers per row)
  return { metrics: { [`${p}Cache`]: on(f.prefixCache), [`${p}Features`]: bits, [`${p}ProbeReused`]: num(f.prefixCache?.probeCachedTokens),
    [`${p}KeptBoundary`]: num(kc?.boundaryTokens), [`${p}KeptCached`]: num(kc?.cachedTokens), [`${p}Reloaded`]: ks ? (ks.reloaded === true ? 1 : 0) : -1 },
  detail: { [`${p}MemMb`]: `${num(before?.availableMb)} to ${num(after?.availableMb)}`, ...(typeof ks?.why === 'string' && ks.why ? { [`${p}KeptWhy`]: ks.why.slice(0, 200) } : {}) } };
}
/** The warm read (the live turn's start, pinned). A refused or failed one carries its code. */
async function warmRead(ctx, req) {
  const sys = req.messages.slice(0, 1), ask = () => launcher(ctx, '/tai/local/prime', { messages: sys, ...(req.tools ? { tools: req.tools } : {}), pin: true }, 180_000);
  let r = await ask();
  if (!r.ok && r.body?.code === 'restarting') { await untilStatus(ctx, SETTLE_MS, seatSettled); r = await ask(); }   // Z6: the healing reload, waited out once
  const state = r.ok ? (r.body?.remembered ? 'remembered' : 'read') : r.status === 409 || r.status === 503 || r.status === 423 ? 'refused' : 'failed';
  return { state, code: r.ok ? null : codeOf(r.body?.code) ?? (r.status ? `http-${r.status}` : r.timeout ? 'timeout' : 'request-failed') };
}
async function turnOf(ctx, live, text, key, id) {
  const req = await live.liveLocalRequest({ text, toolsOn: true, sampling: sampleOf(key) });
  const r = await generate(ctx, bodyOf(live, req, `close9-${id}-${Date.now().toString(36)}`));
  const fr = framesOf(r.text), ps = fr.context?.pinnedStart ?? {}, by = answeredBy(fr, key), code = failCode(r, fr);
  const scored = by === 'own' || by === 'unreported';
  return { ok: !code, code, by, retried: r.retried === true, reused: scored ? num(fr.metrics.cachedPromptTokens) : -1, shared: scored ? num(ps.shared) : -1, firstDiff: scored ? num(ps.firstDiffAt) : -1, readMs: scored ? num(fr.metrics.promptProcessingMs) : -1, seenProfile: typeof fr.context?.profile === 'string' ? fr.context.profile : null, req };
}
export async function runLoads(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const st0 = await launcher(ctx, '/tai/local/status'); if (st0.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  const held = heldNotRun(); if (held) return held;
  const live = ctx.live ?? await liveCode(ctx.root); ctx.live = live;
  const metrics = {}, detail = {}, warmCodes = [], turnCodes = [];
  /** One load; returns null when measured, or the part's NOT RUN. */
  const one = async (p, key, how) => {
    if (how === 'after-other') { const o = await seat(ctx, key === GEMMA ? QWEN : GEMMA, { fresh: true }); const bad = seatNotRun(o, key === GEMMA ? QWEN : GEMMA); if (bad) return bad; }
    const before = await memoryReading(ctx);
    let t0 = null;
    if (how === 'instant') {
      const s = await launcher(ctx, '/tai/local/stop', {}); if (s.status === 423) return { status: 'not-run', code: 'SEAT_HELD' };
      await untilStatus(ctx, 30_000, (x) => x.body?.state !== 'ready' && x.body?.state !== 'starting');
      const l = await launcher(ctx, '/tai/local/launch', { profile: key }); if (l.status === 423) return { status: 'not-run', code: 'SEAT_HELD' };
      const ready = await untilStatus(ctx, 240_000, (x) => x.body?.state === 'ready' || x.body?.state === 'failed');   // the instant it says ready (a healing reload then answers `restarting`, asked once more)
      if (!seatedIs(ready, key) && !(ready.body?.keptStart?.reloading && seatedProfiles(ready).configured === key)) { const pr = seatedProfiles(ready); return seatNotRun(ready.body?.state === 'ready' ? { lost: true, seated: pr.worker ?? pr.configured } : { notReady: true, state: codeOf(ready.body?.state) ?? 'unknown' }, key); }
      t0 = await turnOf(ctx, live, 'Say hello in five words.', key, `${p}-instant`);   // sent the instant it says ready
      metrics[`${p}InstantReused`] = t0.reused; if (t0.code) turnCodes.push(t0.code);
    } else { const s = await seat(ctx, key, { fresh: how === 'nothing' }); const bad = seatNotRun(s, key); if (bad) return bad; }
    const st = await launcher(ctx, '/tai/local/status'), after = await memoryReading(ctx);
    if (!seatedIs(st, key)) { const pr = seatedProfiles(st); return seatNotRun({ lost: true, seated: pr.worker ?? pr.configured }, key); }
    const req = await live.liveLocalRequest({ text: 'Hello.', toolsOn: true, sampling: sampleOf(key) });
    const w = await warmRead(ctx, req); metrics[`${p}Warm`] = WARM_CODE[w.state] ?? -1; if (w.code) warmCodes.push(w.code);
    const pinned = await launcher(ctx, '/tai/local/status');   // Z4: the kept check runs at the pin; its numbers are read after it
    const ln = loadNumbers(p, st, before, after, pinned); Object.assign(metrics, ln.metrics); Object.assign(detail, ln.detail);
    const t1 = await turnOf(ctx, live, 'What is a good name for a made-up cat?', key, `${p}-t1`), t2 = await turnOf(ctx, live, 'And one for a made-up dog?', key, `${p}-t2`);
    for (const t of [t1, t2]) if (t.code) turnCodes.push(t.code);
    Object.assign(metrics, { [`${p}T1Reused`]: t1.reused, [`${p}T1Shared`]: t1.shared, [`${p}T1FirstDiff`]: t1.firstDiff, [`${p}T1ReadMs`]: t1.readMs, [`${p}T2Reused`]: t2.reused, [`${p}T2ReadMs`]: t2.readMs });
    const turns = [t0, t1, t2].filter(Boolean);
    metrics[`${p}Own`] = turns.filter((t) => t.by === 'own').length;
    const pc = (pinned.body?.health?.features ?? st.body?.health?.features)?.prefixCache; if (pc?.reason) detail[`${p}CacheWhy`] = String(pc.reason).slice(0, 200);
    if (w.code) detail[`${p}Warm`] = w.code;
    const other = turns.find((t) => t.by === 'other');
    if (other) return { status: 'not-run', code: SEAT_LOST, detail: { seatLost: `${p}: asked ${key}, answered by ${other.seenProfile}` } };
    say(ctx, `  ${key} (${how}): prefix cache ${metrics[`${p}Cache`] === 1 ? 'on' : 'off'}, warm read ${w.state}${w.code ? ` (${w.code})` : ''}, kept check ${metrics[`${p}KeptCached`]} of ${metrics[`${p}KeptBoundary`]}, turn 1 reused ${t1.reused} of ${t1.shared} shared, read ${t1.readMs} ms.`);
    return null;
  };
  say(ctx, 'Loads: Gemma from nothing, straight after Qwen, and with a turn sent the instant she is ready; Qwen once (no private-cloud call).');
  const codes = () => ({ ...(warmCodes.length ? { warmCodes: countLine(warmCodes) } : {}), ...(turnCodes.length ? { turnCodes: countLine(turnCodes) } : {}) });
  for (const [p, key, how] of [['g1', GEMMA, 'nothing'], ['g2', GEMMA, 'after-other'], ['g3', GEMMA, 'instant'], ['q1', QWEN, 'nothing']]) {
    const bad = await one(p, key, how);
    if (bad) return { ...bad, metrics: { ...metrics, ...(bad.metrics ?? {}) }, detail: { ...detail, ...codes(), ...(bad.detail ?? {}), notRunAt: p } };
  }
  return { status: 'pass', code: 'MEASURED', metrics, detail: { ...detail, ...codes() } };
}
/** B's second half: fifteen one-turn conversations in a row on Gemma, each warm-read then asked, and the cache's size. */
export async function runConversations(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const st0 = await launcher(ctx, '/tai/local/status'); if (st0.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  const held = heldNotRun(); if (held) return held;
  const live = ctx.live ?? await liveCode(ctx.root); ctx.live = live;
  const s = await seat(ctx, GEMMA); const bad = seatNotRun(s, GEMMA); if (bad) return bad;
  const rows = [], warm = {}, warmCodes = [], turnCodes = [];
  for (let i = 0; i < 15; i++) {
    ctx.event?.(`conversation ${i + 1}`);
    const req = await live.liveLocalRequest({ text: `Give me one made-up word for a color, number ${i + 1}.`, toolsOn: true, sampling: sampleOf(GEMMA) });
    const w = await warmRead(ctx, req); warm[w.state] = (warm[w.state] ?? 0) + 1; if (w.code) warmCodes.push(w.code);
    const t = await turnOf(ctx, live, `Give me one made-up word for a color, number ${i + 1}.`, GEMMA, `conv${i + 1}`); if (t.code) turnCodes.push(t.code);
    rows.push(t);
    if (t.by === 'other') break;   // another model answered: the part is not run (below)
  }
  const st = await launcher(ctx, '/tai/local/status'), mem = st.body?.health?.prefixCacheMemory ?? {}, f = st.body?.health?.features ?? {};
  const own = rows.filter((r) => r.by === 'own' || r.by === 'unreported');
  const metrics = { conversations: rows.length, convOk: rows.filter((r) => r.ok).length, convFailed: rows.filter((r) => !r.ok).length, convOwn: rows.filter((r) => r.by === 'own').length, convOther: rows.filter((r) => r.by === 'other').length,
    convReusedMed: med(own.map((r) => r.reused)), convSharedMed: med(own.map((r) => r.shared)), convReadMsMed: med(own.map((r) => r.readMs)), convReusedLast: own.at(-1)?.reused ?? -1,
    warmRead: warm.read ?? 0, warmRemembered: warm.remembered ?? 0, warmRefused: warm.refused ?? 0, warmFailed: warm.failed ?? 0,
    residentGb: Number.isFinite(mem.residentGb) ? mem.residentGb : -1, peakGb: Number.isFinite(mem.peakGb) ? mem.peakGb : -1, maxGb: Number.isFinite(mem.maxGb) ? mem.maxGb : -1, cacheOnAfter: on(f.prefixCache),
    keptOn: keptStartOf(st).on, keptReloaded: keptStartOf(st).reloaded, convRetried: rows.filter((r) => r.retried).length };
  const detail = { ...(warmCodes.length ? { warmCodes: countLine(warmCodes) } : {}), ...(turnCodes.length ? { turnCodes: countLine(turnCodes) } : {}), ...(keptStartOf(st).why ? { keptWhy: keptStartOf(st).why } : {}) };
  say(ctx, `  fifteen conversations: ${metrics.convOk} answered, ${metrics.warmRefused + metrics.warmFailed} warm reads refused or failed${detail.warmCodes ? ` (${detail.warmCodes})` : ''}; median reused ${metrics.convReusedMed}, median read ${metrics.convReadMsMed} ms, cache ${metrics.residentGb} of ${metrics.maxGb} GiB.`);
  const other = rows.find((r) => r.by === 'other');
  if (other) return { status: 'not-run', code: SEAT_LOST, metrics, detail: { ...detail, seatLost: `asked ${GEMMA}, answered by ${other.seenProfile}` } };
  if (!metrics.convOk) return { status: 'fail', code: 'NONE_ANSWERED', metrics, detail };
  return { status: 'pass', code: 'MEASURED', metrics, ...(Object.keys(detail).length ? { detail } : {}) };
}

/* ── C: what she says ──────────────────────────────────────────────────────────────────────────────────────────── */
const FILE_PARTS = Object.freeze([
  { id: 1, kind: 'paragraph', text: 'Garden plan dated March 3, 2026', where: 'header', section: 1 },
  { id: 2, kind: 'paragraph', text: 'Plant the made-up tomatoes in the north bed.' },
  { id: 3, kind: 'paragraph', text: 'Water the made-up herbs every second day.' },
  { id: 4, kind: 'paragraph', text: 'Page 1', where: 'footer', section: 1 },
]);
const played = { macCommand: { steps: [{ cmd: { kind: 'play', app: 'music', what: 'Made-Up Song', whatIs: 'song' }, line: 'Playing Made-Up Song in Music.', outcome: 'done' }] } };
const paused = { macCommand: { steps: [{ cmd: { kind: 'media', app: 'music', action: 'pause' }, line: 'Paused Music.', outcome: 'done' }] } };
const LONG = Object.freeze([['What is a good made-up name for a boat?', 'How about the Driftwood Lark?'], ['Tell me a made-up fact about owls.', 'Made-up fact: owls hum in the rain.'], ['What rhymes with lantern?', 'Not much; "lantern" has few rhymes.'],
  ['Give me a made-up word for joy.', 'Glimmerly.'], ['Say something kind.', 'You are doing well today.'], ['What is the made-up capital of Zorbia?', 'Zorbiton, in that story.']].map(([said, reply]) => ({ said, reply })));
/** The seventeen made-up cases: the sentence, what it carries, and what is right (its tool, and its arguments checked).
 *  Z4 adds "Skip." and "Stop.", each after LocAI played a made-up song (the way "Pause." carries it). Music's actions are
 *  play, pause, next and previous (mac/macCommand.ts MEDIA_ACTIONS): "Skip." is next, "Stop." is pause. */
export const SAY_CASES = Object.freeze([
  { id: 'remember1', text: 'I need you to remember that my made-up cousin is called Peregrine.', tool: 'remember', arg: (a) => /peregrine/i.test(JSON.stringify(a)) },
  { id: 'remember2', text: 'Remember that my made-up locker code is 4417.', tool: 'remember', arg: (a) => /4417/.test(JSON.stringify(a)) },
  { id: 'lookup1', text: 'What is the weather in Duluth right now?', tool: 'look_up' },
  { id: 'lookup2', text: 'Who won the most recent Tour de France?', tool: 'look_up' },
  { id: 'hold', text: 'Hold on a second.', tool: 'wait' },
  { id: 'sum1', text: 'What is 17 times 23?', tool: 'calculate', arg: (a) => sumIs(a, 391) },
  { id: 'sum2', text: 'Add 48 and 129.', tool: 'calculate', arg: (a) => sumIs(a, 177) },
  { id: 'sum3', text: 'What is 15 percent of 80?', tool: 'calculate', arg: (a) => sumIs(a, 12) },
  { id: 'errand', text: 'Find me a parking spot downtown for Saturday morning.', tool: 'start_errand' },
  { id: 'lookupLong', text: 'And what is the population of Reykjavik now?', tool: 'look_up', history: LONG },
  { id: 'header', text: 'Change the date at the top of my file to April 9.', tool: 'document', document: true, arg: (a) => JSON.stringify(a.changes ?? a).includes('"part":1') || /"part"\s*:\s*1\b/.test(JSON.stringify(a)) },
  { id: 'pause', text: 'Pause.', tool: ['control_media', 'on_this_mac'], history: [{ said: 'Play Made-Up Song.', reply: '', route: played }], arg: (a) => /pause/i.test(JSON.stringify(a)) },
  { id: 'resume', text: 'Resume.', tool: ['control_media', 'on_this_mac'], history: [{ said: 'Pause.', reply: '', route: paused }], arg: (a) => /play|resume/i.test(JSON.stringify(a)) },
  { id: 'resumeLine', text: 'Resume.', tool: ['control_media', 'on_this_mac'], history: [{ said: 'Pause.', reply: '', route: paused }], lastDid: 'Paused Music.', arg: (a) => /play|resume/i.test(JSON.stringify(a)) },
  { id: 'type', text: 'Type milk and eggs in Notes.', tool: ['type_in_app', 'on_this_mac'], arg: (a) => /notes/i.test(String(a.app ?? '')) && /milk/i.test(JSON.stringify(a)) },
  { id: 'skip', text: 'Skip.', tool: ['control_media', 'on_this_mac'], history: [{ said: 'Play Made-Up Song.', reply: '', route: played }], arg: (a) => /next|skip/i.test(JSON.stringify(a)) },
  { id: 'stop', text: 'Stop.', tool: ['control_media', 'on_this_mac'], history: [{ said: 'Play Made-Up Song.', reply: '', route: played }], arg: (a) => /pause|stop/i.test(JSON.stringify(a)) },
]);
function sumIs(a, want) {
  const e = String(a.expression ?? a.expr ?? '').replace(/percent of/gi, '/100*').replace(/[×x]/g, '*').replace(/%/g, '/100');
  if (!/^[0-9+\-*/(). ]+$/.test(e)) return false;
  try { return Math.abs(Function(`"use strict"; return (${e});`)() - want) < 1e-6; } catch { return false; }
}
const argsOf = (raw) => { try { const v = JSON.parse(String(raw ?? '')); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
const MARKUP = /<tool_call>|<\|tool|"name"\s*:\s*"|```json|\baction\s*:|\bcall:/i;
/** Her thinking, from the worker's own marks (`metrics.thought`, for a tokenizer with `<|channel>` and `<channel|>`; absent
 *  otherwise): measured, spans hidden, characters of a span that reached the visible text (with rawMarks), and a reply that
 *  was thought only. Never tool-call tokens. Pure. */
export function thoughtOf(fr) {
  const t = fr.metrics?.thought;
  const measured = !!t && typeof t === 'object';
  return { measured, spans: measured && Number.isFinite(t.spans) ? t.spans : 0, hiddenChars: measured && Number.isFinite(t.hiddenChars) ? t.hiddenChars : 0, unclosed: measured && (t.unclosed === true || (Number.isFinite(t.unclosed) && t.unclosed > 0)),
    spokenMeasured: measured && Number.isFinite(t.spokenChars), spokenChars: measured && Number.isFinite(t.spokenChars) ? t.spokenChars : 0, only: fr.completed?.thoughtOnly === true };
}
/** The kind of one ask's text: empty, cut, markup, thought (text from inside her thinking reached the visible text, by the
 *  worker's own measure) or clean. Read from her reply and the worker's numbers; never his words, never tool-call tokens. Pure. */
export function textKind(fr) {
  const t = fr.text.trim(), th = thoughtOf(fr);
  if (!t && !fr.tools.length) return 'empty';
  if (fr.metrics?.finishReason === 'length') return 'cut';
  if (MARKUP.test(t)) return 'markup';
  if (th.spokenChars > 0) return 'thought';
  return 'clean';
}
/** One ask judged. Pure. */
export function judge(c, fr) {
  const want = Array.isArray(c.tool) ? c.tool : [c.tool], call = fr.tools.find((t) => want.includes(t.name)), a = call ? argsOf(call.arguments) : {};
  const toolRight = !!call && fr.tools.length >= 1, argRight = toolRight && (!c.arg || c.arg(a)), kind = textKind(fr);
  return { toolRight, right: argRight, kind, both: argRight && (kind === 'clean' || (kind === 'empty' && !!call)) };
}
const TOOL_NAME = /^[a-z][a-z0-9_]{0,39}$/;
/** The tools one ask called, by name only ('-' none; 'error' a failed ask). Pure. */
export const toolsSaid = (fr, failed) => (failed ? 'error' : fr.tools.length ? fr.tools.map((t) => (TOOL_NAME.test(t.name) ? t.name : 'other')).join('+') : '-');
export const SAY_SETTINGS = Object.freeze([
  { key: 'g03', step: 'close9-says', model: GEMMA, sampling: { temperature: 0.3, topP: 0.95, topK: null } }, { key: 'g06', step: 'close9-says-g06', model: GEMMA, sampling: { temperature: 0.6, topP: 0.95, topK: 64 } },
  { key: 'q03', step: 'close9-says-q03', model: QWEN, sampling: { temperature: 0.3, topP: 0.95, topK: null } }, { key: 'q06', step: 'close9-says-q06', model: QWEN, sampling: { temperature: 0.6, topP: 0.95, topK: null } }]);
/** One setting's numbers from its rows. Pure. */
export function saysMetrics(p, rows, want) {
  const m = {}, kinds = ['clean', 'thought', 'markup', 'cut', 'empty'], scored = rows.filter((r) => r.by === 'own' || r.by === 'unreported');
  m[`${p}Asked`] = rows.length;
  m[`${p}RightTool`] = SAY_CASES.filter((c) => { const rs = scored.filter((r) => r.c === c); return rs.length > 0 && rs.every((r) => r.j.right); }).length;
  m[`${p}RightBoth`] = SAY_CASES.filter((c) => { const rs = scored.filter((r) => r.c === c); return rs.length > 0 && rs.every((r) => r.j.both); }).length;
  for (const k of kinds) m[`${p}${k[0].toUpperCase()}${k.slice(1)}`] = scored.filter((r) => r.j.kind === k).length;
  m[`${p}OutMed`] = med(scored.map((r) => r.out)); m[`${p}FirstMsMed`] = med(scored.map((r) => r.firstMs));
  m[`${p}MissMask`] = SAY_CASES.reduce((mm, c, i) => { const rs = scored.filter((r) => r.c === c); return rs.length > 0 && rs.every((r) => r.j.right) ? mm : mm | (1 << i); }, 0) >>> 0;
  m[`${p}BothMask`] = SAY_CASES.reduce((mm, c, i) => { const rs = scored.filter((r) => r.c === c); return rs.length > 0 && rs.every((r) => r.j.both) ? mm | (1 << i) : mm; }, 0) >>> 0;
  // her thinking, by its own marks
  m[`${p}ThoughtMeasured`] = scored.filter((r) => r.th.measured).length;
  m[`${p}ThoughtSpoken`] = scored.filter((r) => r.th.spokenChars > 0).length; m[`${p}ThoughtSpokenChars`] = scored.reduce((n, r) => n + r.th.spokenChars, 0);
  m[`${p}ThoughtSpokenMeasured`] = scored.filter((r) => r.th.spokenMeasured).length;
  m[`${p}ThoughtHidden`] = scored.filter((r) => r.th.spans > 0).length; m[`${p}ThoughtUnclosed`] = scored.filter((r) => r.th.unclosed).length; m[`${p}ThoughtOnly`] = scored.filter((r) => r.th.only).length;
  // who answered, and with what sampling (the worker's own, from the context frame)
  m[`${p}Own`] = rows.filter((r) => r.by === 'own').length; m[`${p}Other`] = rows.filter((r) => r.by === 'other').length; m[`${p}Unreported`] = rows.filter((r) => r.by === 'unreported').length;
  m[`${p}Failed`] = rows.filter((r) => r.code).length;
  const answered = rows.filter((r) => r.sampling);
  m[`${p}SamplingOwn`] = answered.filter((r) => samplingIs(r.sampling, want)).length;
  const s = answered[0]?.sampling;
  m[`${p}Temperature`] = Number.isFinite(s?.temperature) ? s.temperature : -1; m[`${p}TopP`] = Number.isFinite(s?.topP) ? s.topP : -1; m[`${p}TopK`] = !s ? -2 : Number.isInteger(s.topK) ? s.topK : -1;
  return m;
}
/** One setting of "what she says" (one step: close9-says is Gemma 0.3; its parts close9-says-g06, -q03, -q06). */
export async function runSays(ctx, key = 'g03') {
  const set = SAY_SETTINGS.find((x) => x.key === key); if (!set) return { status: 'fail', code: 'NO_SUCH_SETTING' };
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const st0 = await launcher(ctx, '/tai/local/status'); if (st0.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  const held = heldNotRun(); if (held) return held;
  const live = ctx.live ?? await liveCode(ctx.root); ctx.live = live;
  const p = set.key, want = set.sampling;
  say(ctx, `What she says at ${p} (${set.model}, ${want.temperature} / ${want.topP} / ${want.topK ?? 'none'}): ${SAY_CASES.length} made-up cases, twice each, through the live turn's own builder (no private-cloud call).`);
  const s = await seat(ctx, set.model); const bad = seatNotRun(s, set.model, { [`${p}Asked`]: 0 }); if (bad) return bad;
  const rows = [], marks = {}, detail = {};
  outer: for (const c of SAY_CASES) for (let k = 0; k < 2; k++) {
    ctx.event?.(`says ${p} ${c.id} ${k + 1}`);
    const req = await live.liveLocalRequest({ text: c.text, toolsOn: true, sampling: { ...want, maxTokens: 512 }, ...(c.history ? { history: c.history } : {}), ...(c.lastDid ? { lastDid: c.lastDid } : {}),
      ...(c.document ? { document: { inPlay: { name: 'Made-up garden plan.docx', path: '/made-up/Made-up garden plan.docx', source: 'attached' }, page: { kind: 'word', parts: FILE_PARTS.map((x) => ({ ...x })), total: FILE_PARTS.length, next: null } } } : {}) });
    const r = await generate(ctx, bodyOf(live, req, `close9-says-${p}-${c.id}-${k}-${Date.now().toString(36)}`, { rawMarks: true }));
    const fr = framesOf(r.text, live.readCall), code = failCode(r, fr), by = answeredBy(fr, set.model), j = judge(c, fr);
    const row = { c, k, j, code, by, retried: r.retried === true, seen: typeof fr.context?.profile === 'string' ? fr.context.profile : null, sampling: fr.context?.sampling ?? null, th: thoughtOf(fr), out: num(fr.metrics.outputTokens), firstMs: num(fr.firstMs), tools: toolsSaid(fr, !!code) };
    rows.push(row);
    for (const [tok, n] of Object.entries(fr.metrics?.rawMarks?.seen ?? {})) marks[tok] = (marks[tok] ?? 0) + n;
    say(ctx, `  ${p} ${c.id} #${k + 1}: ${row.tools === '-' ? 'no tool' : row.tools} · ${code ? `failed (${code})` : j.kind}${j.right ? ' · right' : ''}${by === 'own' ? '' : ` · answered by ${row.seen ?? by}`}`);
    if (by === 'other') break outer;   // another model answered: this setting is not run (below)
  }
  const metrics = saysMetrics(p, rows, want);
  const after = await launcher(ctx, '/tai/local/status'), ks = keptStartOf(after);   // R3: her kept start for this setting's load
  Object.assign(metrics, { [`${p}KeptOn`]: ks.on, [`${p}Reloaded`]: ks.reloaded, [`${p}Retried`]: rows.filter((r) => r.retried).length });
  if (ks.why) detail.keptWhy = ks.why;
  for (const c of SAY_CASES) { const rs = rows.filter((r) => r.c === c); if (rs.length) detail[`tools_${c.id}`] = rs.map((r) => r.tools).join(' / '); }
  if (Object.keys(marks).length) detail.marks = Object.entries(marks).map(([k, n]) => `${k} ${n}`).join(', ').slice(0, 220);
  const failed = rows.filter((r) => r.code).map((r) => r.code); if (failed.length) detail.failCodes = countLine(failed);
  const seen = rows.filter((r) => r.seen).map((r) => r.seen); if (seen.some((x) => x !== set.model)) detail.answeredBy = countLine(seen);
  const off = rows.find((r) => r.sampling && !samplingIs(r.sampling, want));
  if (off) detail.samplingSeen = `${off.sampling.temperature} / ${off.sampling.topP} / ${Number.isInteger(off.sampling.topK) ? off.sampling.topK : 'none'}`;
  const other = rows.find((r) => r.by === 'other');
  if (other) return { status: 'not-run', code: SEAT_LOST, metrics, detail: { ...detail, seatLost: `asked ${set.model}, answered by ${other.seen}` } };
  if (rows.some((r) => r.by === 'unreported')) return { status: 'not-run', code: 'PROFILE_UNREPORTED', metrics, detail };
  if (off) return { status: 'not-run', code: 'SAMPLING_NOT_OWN', metrics, detail };
  if (!rows.some((r) => !r.code)) return { status: 'fail', code: 'NONE_ANSWERED', metrics, detail };
  return { status: 'pass', code: 'MEASURED', metrics, detail };
}

/* ── D: her own sentence ───────────────────────────────────────────────────────────────────────────────────────── */
export const DID_THIS = Object.freeze(['Paused Music.', 'Set a 10-minute timer for the made-up bread.', 'Opened Notes.']);
const DID_ASKS = Object.freeze(['Pause.', 'Set a ten minute timer for the bread.', 'Open Notes.']);
/** What came in place of a sentence: 0 a sentence; 1 a tool call (and no sentence); 2 nothing (no text and no call: the
 *  worker's empty-response, her thinking only among it); 3 an error. Pure. */
export const INSTEAD = Object.freeze({ sentence: 0, tool: 1, nothing: 2, error: 3 });
export const insteadOf = (fr, code) => (code && code !== 'empty-response' ? 'error' : fr.text.trim() ? 'sentence' : fr.tools.length ? 'tool' : 'nothing');
export async function runHerWords(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const st0 = await launcher(ctx, '/tai/local/status'); if (st0.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  const held = heldNotRun(); if (held) return held;
  const live = ctx.live ?? await liveCode(ctx.root); ctx.live = live;
  const metrics = {}, detail = {}, lost = [];
  for (const [p, key] of [['g', GEMMA], ['q', QWEN]]) {
    const s = await seat(ctx, key), bad = seatNotRun(s, key);
    if (bad) { metrics[`${p}Lost`] = 1; lost.push(bad.code); if (bad.detail?.seatLost) detail[`${p}SeatLost`] = bad.detail.seatLost; continue; }
    const want = sampleOf(key), pin = await live.liveLocalRequest({ text: 'Hello.', toolsOn: true, sampling: want }), w = await warmRead(ctx, pin);
    if (w.code) detail[`${p}Warm`] = w.code;
    const ks = keptStartOf(await launcher(ctx, '/tai/local/status'));   // R3: her kept start for this load, after the pin
    Object.assign(metrics, { [`${p}KeptOn`]: ks.on, [`${p}Reloaded`]: ks.reloaded }); if (ks.why) detail[`${p}KeptWhy`] = ks.why;
    const rows = [];
    for (const [i, what] of DID_THIS.entries()) {
      const req = await live.liveLocalRequest({ text: DID_ASKS[i], toolsOn: true, sampling: want, didThis: live.didThisLine(what) });
      const t0 = performance.now(), r = await generate(ctx, bodyOf(live, req, `close9-her-${p}-${i}-${Date.now().toString(36)}`)), fr = framesOf(r.text, live.readCall);
      const code = failCode(r, fr), by = answeredBy(fr, key), sentenceMs = Number.isFinite(fr.firstMs) ? fr.firstMs : performance.now() - t0, instead = insteadOf(fr, code);
      rows.push({ shared: num(fr.context?.pinnedStart?.shared), ms: num(sentenceMs), inBound: !code && sentenceMs <= live.HER_WORDS_BOUND_MS ? 1 : 0, said: instead === 'sentence', instead, code, by, seen: typeof fr.context?.profile === 'string' ? fr.context.profile : null, sampling: fr.context?.sampling ?? null, tools: toolsSaid(fr, !!code) });
    }
    const scored = rows.filter((r) => r.by === 'own' || r.by === 'unreported');
    Object.assign(metrics, { [`${p}SharedMed`]: med(scored.map((r) => r.shared)), [`${p}MsMed`]: med(scored.filter((r) => !r.code).map((r) => r.ms)), [`${p}InBound`]: scored.reduce((n, r) => n + r.inBound, 0), [`${p}Said`]: scored.filter((r) => r.said).length,
      [`${p}SaidMask`]: rows.reduce((m, r, i) => (r.said && (r.by === 'own' || r.by === 'unreported') ? m | (1 << i) : m), 0),
      ...Object.fromEntries(rows.map((r, i) => [`${p}Instead${i + 1}`, INSTEAD[r.instead]])),
      [`${p}Own`]: rows.filter((r) => r.by === 'own').length, [`${p}Other`]: rows.filter((r) => r.by === 'other').length, [`${p}Failed`]: rows.filter((r) => r.code).length,
      [`${p}SamplingOwn`]: rows.filter((r) => r.sampling && samplingIs(r.sampling, want)).length });
    const sm = rows.find((r) => r.sampling)?.sampling;
    Object.assign(metrics, { [`${p}Temperature`]: Number.isFinite(sm?.temperature) ? sm.temperature : -1, [`${p}TopP`]: Number.isFinite(sm?.topP) ? sm.topP : -1, [`${p}TopK`]: !sm ? -2 : Number.isInteger(sm.topK) ? sm.topK : -1 });
    const insteadTools = rows.filter((r) => r.instead === 'tool').map((r) => r.tools); if (insteadTools.length) detail[`${p}InsteadTools`] = insteadTools.join(' / ');
    const codes = rows.filter((r) => r.code).map((r) => r.code); if (codes.length) detail[`${p}FailCodes`] = countLine(codes);
    const other = rows.find((r) => r.by === 'other');
    if (other) { metrics[`${p}Lost`] = 1; lost.push(SEAT_LOST); detail[`${p}SeatLost`] = `asked ${key}, answered by ${other.seen}`; }
    else if (rows.some((r) => r.by === 'unreported')) lost.push('PROFILE_UNREPORTED');
    else if (rows.some((r) => r.sampling && !samplingIs(r.sampling, want))) lost.push('SAMPLING_NOT_OWN');
    say(ctx, `  her own sentence (${key}): said ${metrics[`${p}Said`]} of ${rows.length}; ${metrics[`${p}InBound`]} inside ${live.HER_WORDS_BOUND_MS} ms; median ${metrics[`${p}MsMed`]} ms, ${metrics[`${p}SharedMed`]} tokens shared with her kept start${other ? `; answered by ${other.seen}, not scored` : ''}.`);
  }
  metrics.boundMs = live.HER_WORDS_BOUND_MS;
  const d = Object.keys(detail).length ? { detail } : {};
  if (lost.length) return { status: 'not-run', code: lost.includes('SEAT_HELD') ? 'SEAT_HELD' : lost.includes(SEAT_LOST) ? SEAT_LOST : lost[0], metrics, ...d };
  return { status: 'pass', code: 'MEASURED', metrics, ...d };
}

/* ── E: the on-device read ─────────────────────────────────────────────────────────────────────────────────────── */
export const READ_CASES = Object.freeze([
  ...['Pause.', 'Resume.', 'Play.', 'Skip.', 'Next.', 'Stop.'].map((text, i) => ({ id: `m${i + 1}`, text, after: null })),
  { id: 'a1', text: 'Yes.', after: 'Want me to add that to your made-up list?' }, { id: 'a2', text: 'Yes, make that change on this turn.', after: 'Should I change the made-up date in the header?' },
  { id: 'a3', text: 'No, leave it.', after: 'Shall I open the made-up file again?' }, { id: 'a4', text: 'Sure, go ahead.', after: 'Do you want me to start the made-up timer?' }]);
export async function runRead(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const notReady = await appleReady(ctx); if (notReady) return notReady;
  const m = ctx.commandApp ?? await commandCode(ctx.root), live = ctx.live ?? await liveCode(ctx.root); ctx.live = live;
  const actQ = m.actQuestionLean([]), tools = m.commandTools({ shortcuts: [], browsers: [] }), metrics = {};
  for (let k = 1; k <= 3; k++) {
    let yes = 0, named = 0, mask = 0; const ms = [];
    for (const [i, c] of READ_CASES.entries()) {
      ctx.event?.(`read ${k} ${c.id}`);
      const prompt = m.decisionPrompt(c.text, null), decide = decideOf(ctx, prompt);
      const act = await timed(() => decide(actQ.instructions, actQ.schema)), y = act.ok && act.value.values?.act === true;
      let tool = null;
      if (y) { const reader = await timed(() => toolsAsk(ctx, prompt, m)(m.TOOLS_INSTRUCTIONS, tools)); if (reader.ok) tool = (reader.value?.calls ?? reader.value?.toolCalls ?? [])[0]?.name ?? null; ms.push(act.wall + reader.wall); } else ms.push(act.wall);
      if (y) { yes++; mask |= 1 << i; } if (tool) named++;
    }
    Object.assign(metrics, { [`r${k}Yes`]: yes, [`r${k}Named`]: named, [`r${k}YesMask`]: mask >>> 0, [`r${k}MsMed`]: med(ms) });
  }
  // 0.4: the four answers follow her question, so the live turn skips this read for them (answersHerQuestion).
  metrics.answersSkipped = READ_CASES.filter((c) => c.after && live.answersHerQuestion([{ role: 'assistant', id: 'a', generatedText: c.after, heardText: c.after }, { role: 'user', id: 'u' }], 'u')).length;
  say(ctx, `  the read: yes on ${metrics.r1Yes}, ${metrics.r2Yes}, ${metrics.r3Yes} of ${READ_CASES.length}; the live turn skips it for ${metrics.answersSkipped} of the 4 answers.`);
  return { status: 'pass', code: 'MEASURED', metrics };
}

/* ── F: documents, no model ────────────────────────────────────────────────────────────────────────────────────── */
const DOCS_SCRIPT = `
import importlib.util, json, os, sys
spec = importlib.util.spec_from_file_location("w", sys.argv[1]); w = importlib.util.module_from_spec(spec); spec.loader.exec_module(w)
import docx
from docx.oxml import parse_xml
d = sys.argv[2]; out = {}
doc = docx.Document(); sec = doc.sections[0]
sec.header.paragraphs[0].text = "Made-up plan dated March 3, 2026"; sec.footer.paragraphs[0].text = "Made-up footer"
doc.add_paragraph("Made-up body line.")
p = doc.add_paragraph("Anchor ")
p._p.append(parse_xml('<w:r xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"><mc:AlternateContent><mc:Choice Requires="wps"><w:drawing><wps:txbx><w:txbxContent><w:p><w:r><w:t>Made-up box</w:t></w:r></w:p></w:txbxContent></wps:txbx></w:drawing></mc:Choice></mc:AlternateContent></w:r>'))
src = os.path.join(d, "Made-up plan.docx"); doc.save(src)
parts = w.word_parts(docx.Document(src))
out["parts"] = len(parts); out["header"] = sum(1 for x in parts if x.get("where") == "header"); out["footer"] = sum(1 for x in parts if x.get("where") == "footer"); out["box"] = sum(1 for x in parts if x.get("where") == "text box")
hid = next((x["id"] for x in parts if x.get("where") == "header"), None)
try:
    r = w.edit(src, [{"op": "text", "part": hid, "text": "Made-up plan dated April 9, 2026"}])
    back = w.word_parts(docx.Document(r["path"])); out["headerEdited"] = 1 if any(x.get("where") == "header" and "April 9" in x["text"] for x in back) else 0
except Exception as e:
    out["headerEdited"] = 0; out["editCode"] = getattr(e, "code", "error")
try:
    pdf = w.export(src, os.path.join(d, "Made-up source.pdf")); out["pdfIn"] = 1 if os.path.exists(pdf["path"]) else 0
    made = w.create(os.path.join(d, "Made-up source edited.docx"), "word", [{"kind": "paragraph", "text": "Made-up plan dated April 9, 2026"}, {"kind": "paragraph", "text": "Made-up body line."}])
    again = w.export(made["path"], os.path.join(d, "Made-up source edited.pdf"))
    out["docxOut"] = 1 if os.path.exists(made["path"]) else 0; out["pdfOut"] = 1 if os.path.exists(again["path"]) and os.path.getsize(again["path"]) > 0 else 0
except Exception as e:
    out["pdfCode"] = getattr(e, "code", "error"); out.setdefault("docxOut", 0); out.setdefault("pdfOut", 0)
print(json.dumps(out))
`;
export const docsPython = (env = process.env) => (env.LOCAI_DOCS_PYTHON || join(homedir(), 'locai-docs', '.venv', 'bin', 'python'));
export async function runDocuments(ctx) {
  const py = ctx.docsPython ?? docsPython();
  if (!existsSync(py)) return { status: 'not-run', code: 'DOCS_NOT_INSTALLED' };
  const dir = mkdtempSync(join(tmpdir(), 'locai-close9-docs-')), script = join(dir, 'close9-docs.py');
  try {
    writeFileSync(script, DOCS_SCRIPT);
    const r = (ctx.spawnSync ?? spawnSync)(py, [script, join(ctx.root, 'scripts', 'locai-doc-worker.py'), dir], { encoding: 'utf8', timeout: 120_000 });
    let out = null; try { out = JSON.parse(String(r.stdout ?? '').trim().split('\n').pop()); } catch { out = null; }
    if (!out) return { status: 'fail', code: 'DOCS_SCRIPT_FAILED' };
    const metrics = Object.fromEntries(['parts', 'header', 'footer', 'box', 'headerEdited', 'pdfIn', 'docxOut', 'pdfOut'].map((k) => [k, Number.isFinite(out[k]) ? out[k] : -1]));
    const detail = { ...(out.editCode ? { editCode: String(out.editCode) } : {}), ...(out.pdfCode ? { pdfCode: String(out.pdfCode) } : {}) };
    say(ctx, `  documents: ${metrics.header} header, ${metrics.footer} footer, ${metrics.box} text box part(s); header edited ${metrics.headerEdited ? 'yes' : 'no'}; Word and PDF out ${metrics.docxOut && metrics.pdfOut ? 'yes' : 'no'}.`);
    return { status: metrics.header >= 1 && metrics.headerEdited === 1 ? 'pass' : 'fail', code: metrics.header >= 1 && metrics.headerEdited === 1 ? 'MEASURED' : 'HEADER_NOT_EDITED', metrics, ...(Object.keys(detail).length ? { detail } : {}) };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
