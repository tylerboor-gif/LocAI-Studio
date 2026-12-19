// ── scripts/probe/probes/close9-lib.mjs (v6.8.8.9 session 9, Gate 0.11) — stage `close-9`: everything still unknown, in one command ──
// [Ty, 12-19: "I'm not running the whole gambit of probes and replays again."] One stage measures, once, what session 9's
// Gate Z is built from. Six parts, each its own step and its own row, none stopping the others:
//   A  close9-records       from records only (no model): the build record, the last six sleep passes, each student's
//                           examples, the realtime turns of the last 24 hours, the last ten local loads.
//   B  close9-loads         Gemma's loads three times (from nothing; straight after Qwen; with a turn sent the instant it is
//                           ready) and Qwen's once: each feature, the load probe's and the kept check's numbers, memory, one
//                           warm read, two turns. Then close9-conversations: fifteen one-turn conversations on Gemma.
//   C  close9-says          fifteen made-up cases, twice each, at four settings, through the live turn's own builder
//                           (src/utils/tai/turn/liveRequest.ts), with the raw stream's special tokens (rawMarks).
//   D  close9-her-words     three "did this" asks per model through the live phraser's note: shared tokens, ms, in bound.
//   E  close9-read          the on-device read: six one-word media commands and four answers to her question, three times.
//   F  close9-documents     no model: a made-up Word file's header, footer and text box; a made-up PDF to Word to a new PDF.
// LocAI must be running with no conversation live. It seats models itself through the launcher and leaves the launcher as it
// found it (his Deep brain setting is the page's and is never touched). Made-up sentences and files only; numbers and codes
// on the receipt; the model's own special-token names in the detail. 0 private-cloud calls, $0.
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir, homedir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { bundleApp, appleReady, median } from './pickup-lib.mjs';
import { launcher, LAUNCHER } from './launcher-client.mjs';
import { readTurns } from './onit-lib.mjs';
import { memoryReading } from './insights-hardware-sample.mjs';
import { appCode as commandCode, decideOf, toolsAsk, timed } from './replay-commands-lib.mjs';
import localModels from '../../local-models.json' with { type: 'json' };

export const say = (ctx, t) => { try { (ctx.out ?? process.stdout).write(`${t}\n`); } catch { /* no terminal */ } };
const num = (v) => (Number.isFinite(v) ? Math.round(v) : -1);
const med = (xs) => { const v = median(xs.filter(Number.isFinite)); return Number.isFinite(v) ? Math.round(v) : -1; };
const readJsonl = (p) => { try { return readFileSync(p, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean); } catch { return []; } };
export const GEMMA = 'gemma4-e4b', QWEN = localModels.profiles.find((p) => p.key !== GEMMA)?.key ?? localModels.default;
const profileOf = (key) => localModels.profiles.find((p) => p.key === key) ?? null;
const PER_DAY = 86_400_000;

/* ── A: from records ───────────────────────────────────────────────────────────────────────────────────────────── */
export const STARTER_CODE = Object.freeze({ schedule: 0, you: 1, 'you-heavy': 2 });
/** The first reason a realtime turn did not become an example, as teacher/realtime.ts keepRealtimeTurn decides. Pure. */
export const REALTIME_WHY = Object.freeze({ none: 0, 'not-heard': 1, 'no-text': 2, restricted: 3, replay: 4, 'no-example': 5 });
export function realtimeWhy(r, kept) {
  if (r.replay) return 'replay';
  if (r.outcome?.delivery !== 'heard') return 'not-heard';
  if (!String(r.text?.prompt ?? '').trim() || !String(r.text?.response ?? '').trim()) return 'no-text';
  if ((r.restricted?.length ?? 0) > 0) return 'restricted';
  return kept ? 'none' : 'no-example';
}
const REALTIME = new Set(['xai-realtime', 'gemini-live-free', 'gemini-live-paid']);
/** A's numbers, from the files and the launcher (no model). Pure over what it is given. */
export function recordsMetrics({ report, journal, history, teacher, turns, loads, now }) {
  const m = {}, detail = {};
  const sc = report?.speechConfidence;
  m.speechConfidenceCompiled = sc ? (sc.compiled === true ? 1 : 0) : -1;
  const plans = journal.filter((r) => r.type === 'plan').slice(-6).reverse(), inList = new Set((history?.passes ?? []).map((p) => p.passId));
  plans.forEach((p, i) => {
    const resumed = journal.filter((r) => r.type === 'resumed' && r.passId === p.passId);
    m[`pass${i + 1}By`] = STARTER_CODE[p.by] ?? -1;
    m[`pass${i + 1}Row`] = inList.has(p.passId) ? 1 : 0;
    m[`pass${i + 1}ResumedByYou`] = resumed.filter((r) => r.by === 'you' || r.by === 'you-heavy').length;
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
  const rt = turns.filter((r) => REALTIME.has(String(r.mode)) && night(r));
  const keptIds = new Set(teacher.filter((r) => r.by === 'realtime').map((r) => r.askedTurnId));
  const whys = rt.map((r) => realtimeWhy(r, keptIds.has(r.askedTurnId ?? r.turnId)));
  m.rtTurns = rt.length; m.rtHeard = rt.filter((r) => r.outcome?.delivery === 'heard').length;
  m.rtBothText = rt.filter((r) => String(r.text?.prompt ?? '').trim() && String(r.text?.response ?? '').trim()).length;
  m.rtRestricted = rt.filter((r) => (r.restricted?.length ?? 0) > 0).length;
  const rtEx = teacher.filter((r) => r.by === 'realtime' && night(r));
  m.rtExamples = rtEx.length; m.rtExLocal = rtEx.filter((r) => r.student === 'local').length; m.rtExPcc = rtEx.filter((r) => r.student !== 'local').length;
  m.rtFirstWhy = REALTIME_WHY[whys.find((w) => w !== 'none') ?? 'none'];
  const last = loads.slice(-10), ld = last.filter((r) => r.kind === 'load');
  m.loadRows = last.length; m.loads = ld.length; m.loadsCacheOn = ld.filter((r) => r.features?.prefixCache?.on === true).length;
  m.offRows = last.filter((r) => r.kind === 'off').length; m.keptRows = last.filter((r) => r.kind === 'kept-check').length;
  const lastKept = [...last].reverse().find((r) => r.kind === 'kept-check');
  m.lastKeptBoundary = num(lastKept?.boundaryTokens); m.lastKeptCached = num(lastKept?.cachedTokens);
  last.filter((r) => r.kind === 'off').slice(-4).forEach((r, i) => { detail[`off${i + 1}`] = `${r.model} ${r.feature}: ${r.why ?? ''}`.slice(0, 200); });
  return { metrics: m, detail };
}
export async function runRecords(ctx) {
  const root = ctx.root, tai = join(root, '.locai', 'tai');
  let report = null; try { report = JSON.parse(readFileSync(join(root, '.locai', 'native', 'report.json'), 'utf8')); } catch { report = null; }
  const hist = await launcher(ctx, '/tai/sleep/history?days=7');
  if (hist.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  const t = await readTurns(ctx, 2000);
  const { metrics, detail } = recordsMetrics({ report, journal: readJsonl(join(tai, 'sleep', 'journal.jsonl')), history: hist.ok ? hist.body : null, teacher: readJsonl(join(tai, 'sleep', 'teacher.jsonl')),
    turns: t.turns ?? [], loads: readJsonl(join(tai, 'local-loads.jsonl')), now: (ctx.now ?? Date.now)() });
  say(ctx, `Records: ${metrics.passesRead} sleep passes, ${metrics.rtTurns} realtime turns in the last 24 hours (${metrics.rtExamples} became examples), ${metrics.loads} local loads in the record.`);
  return { status: 'pass', code: 'READ', metrics, detail };
}

/* ── the live turn's builder, bundled (0.10) ───────────────────────────────────────────────────────────────────── */
export const liveCode = (root) => bundleApp(root, [
  "export { liveLocalRequest, liveGenerateBody, liveSeatTools } from './src/utils/tai/turn/liveRequest';",
  "export { didThisLine, HER_WORDS_BOUND_MS } from './src/utils/tai/mac/herWords';",
  "export { answersHerQuestion } from './src/utils/tai/router/commandRead';",
].join('\n'), 'close9-live');
const stream = async (ctx, path, body, ms = 120_000) => {
  const f = ctx.fetchImpl ?? fetch, t0 = performance.now();
  try {
    const r = await f(`${LAUNCHER}/tai/local/${path}`, { method: 'POST', headers: { 'x-locai-client': 'locai-app', 'content-type': 'application/json' }, signal: AbortSignal.timeout(ms), body: JSON.stringify(body) });
    const text = await r.text();
    return { ok: r.ok, status: r.status, text, ms: performance.now() - t0 };
  } catch (e) { return { ok: false, status: 0, text: '', ms: performance.now() - t0, code: e?.name === 'TimeoutError' ? 'timeout' : 'request-failed' }; }
};
/** One generate's frames read: tools called, visible text, first-text ms, the worker's numbers, the raw marks. Pure over its text. */
export function framesOf(text) {
  const out = { tools: [], text: '', firstMs: null, context: null, metrics: {}, completed: {}, error: null };
  for (const line of String(text).split('\n')) {
    if (!line.trim()) continue;
    let j; try { j = JSON.parse(line); } catch { continue; }
    if (j.type === 'tool' && typeof j.name === 'string') out.tools.push({ name: j.name, arguments: String(j.arguments ?? '') });
    if (j.type === 'text' && typeof j.text === 'string') out.text += j.text;
    if (j.type === 'context') out.context = j;
    if (j.type === 'metrics') out.metrics = j;
    if (j.type === 'completed') { out.completed = j.metrics ?? {}; out.firstMs = Number.isFinite(j.metrics?.firstVisibleTextMs) ? j.metrics.firstVisibleTextMs : null; }
    if (j.type === 'error') out.error = String(j.code ?? 'error');
  }
  return out;
}
const until = async (ctx, ms, test) => { const end = Date.now() + ms; for (;;) { const st = await launcher(ctx, '/tai/local/status'); if (test(st) || Date.now() > end) return st; await (ctx.sleep ?? ((x) => new Promise((r) => setTimeout(r, x))))(1000); } };
/** Seat one profile in the launcher (stopping the other), wait for ready. */
export async function seat(ctx, key, { fresh = false } = {}) {
  const st = await launcher(ctx, '/tai/local/status');
  if (fresh || (st.body?.state === 'ready' && st.body?.configured?.profile !== key)) { await launcher(ctx, '/tai/local/stop', {}); await until(ctx, 30_000, (s) => s.body?.state !== 'ready' && s.body?.state !== 'starting'); }
  else if (st.body?.state === 'ready' && st.body?.configured?.profile === key) return { st, ms: 0, reused: true };
  const t0 = performance.now(), l = await launcher(ctx, '/tai/local/launch', { profile: key });
  if (l.status === 424) return { notInstalled: true };
  const ready = await until(ctx, 240_000, (s) => s.body?.state === 'ready' || s.body?.state === 'failed');
  return { st: ready, ms: performance.now() - t0, ok: ready.body?.state === 'ready' };
}
export const priorOf = async (ctx) => { const st = await launcher(ctx, '/tai/local/status'); return { ready: st.body?.state === 'ready', profile: st.body?.configured?.profile ?? null }; };
export async function putBack(ctx, prior) {
  const now = await priorOf(ctx);
  if (prior.ready && prior.profile && now.profile !== prior.profile) { await launcher(ctx, '/tai/local/stop', {}); await launcher(ctx, '/tai/local/launch', { profile: prior.profile }); }
  else if (!prior.ready && now.ready) await launcher(ctx, '/tai/local/stop', {});
}
const sampleOf = (key) => { const s = profileOf(key)?.sampling ?? {}; return { temperature: s.temperature ?? 0.3, topP: s.topP ?? 0.95, topK: Number.isInteger(s.topK) ? s.topK : null, maxTokens: 512 }; };

/* ── B: loads ──────────────────────────────────────────────────────────────────────────────────────────────────── */
export const WARM_CODE = Object.freeze({ read: 1, remembered: 2, refused: 3, failed: 4, yielded: 5 });
const on = (f) => (f?.enabled === true ? 1 : f ? 0 : -1);
/** One load's numbers (each feature, the probe's and the kept check's numbers, memory before and after). Pure. */
export function loadNumbers(p, st, before, after) {
  const f = st?.body?.health?.features ?? {}, kc = f.prefixCache?.keptCheck;
  // the four features in one number (64 per receipt row): cache 1, prefill stop 2, tools 4, audio 8; -1 when not reported
  const feats = [f.prefixCache, f.prefillAbort, f.tools, f.audio], bits = feats.every((x) => !x) ? -1 : feats.reduce((m, x, i) => m | (x?.enabled === true ? 1 << i : 0), 0);
  return { [`${p}Cache`]: on(f.prefixCache), [`${p}Features`]: bits, [`${p}ProbeReused`]: num(f.prefixCache?.probeCachedTokens),
    [`${p}KeptBoundary`]: num(kc?.boundaryTokens), [`${p}KeptCached`]: num(kc?.cachedTokens), [`${p}MemBeforeMb`]: num(before?.availableMb), [`${p}MemAfterMb`]: num(after?.availableMb) };
}
async function warmRead(ctx, req) {
  const sys = req.messages.slice(0, 1), r = await launcher(ctx, '/tai/local/prime', { messages: sys, ...(req.tools ? { tools: req.tools } : {}), pin: true }, 180_000);
  return { state: r.ok ? (r.body?.remembered ? 'remembered' : 'read') : r.status === 409 || r.status === 503 ? 'refused' : 'failed', code: r.body?.code ?? null, why: typeof r.body?.error === 'string' ? r.body.error.slice(0, 120) : null };
}
async function turnOf(ctx, live, text, key, id) {
  const req = await live.liveLocalRequest({ text, toolsOn: true, sampling: sampleOf(key) });
  const r = await stream(ctx, 'generate', live.liveGenerateBody(req, `close9-${id}-${Date.now().toString(36)}`));
  const fr = framesOf(r.text), ps = fr.context?.pinnedStart ?? {};
  return { ok: r.ok && !fr.error, reused: num(fr.metrics.cachedPromptTokens), shared: num(ps.shared), firstDiff: num(ps.firstDiffAt), readMs: num(fr.metrics.promptProcessingMs), req };
}
export async function runLoads(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const st0 = await launcher(ctx, '/tai/local/status'); if (st0.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  const live = ctx.live ?? await liveCode(ctx.root); ctx.live = live;
  const prior = await priorOf(ctx), metrics = {}, detail = {};
  const one = async (p, key, how) => {
    if (how === 'after-other') await seat(ctx, key === GEMMA ? QWEN : GEMMA, { fresh: true });
    const before = await memoryReading(ctx);
    if (how === 'instant') {
      await launcher(ctx, '/tai/local/stop', {}); await until(ctx, 30_000, (s) => s.body?.state !== 'ready');
      await launcher(ctx, '/tai/local/launch', { profile: key });
      await until(ctx, 240_000, (s) => s.body?.state === 'ready' || s.body?.state === 'failed');
      const t = await turnOf(ctx, live, 'Say hello in five words.', key, `${p}-instant`);   // sent the instant it says ready
      metrics[`${p}InstantReused`] = t.reused;
    } else { const s = await seat(ctx, key, { fresh: how === 'nothing' }); if (s.notInstalled) return false; }
    const st = await launcher(ctx, '/tai/local/status'), after = await memoryReading(ctx);
    Object.assign(metrics, loadNumbers(p, st, before, after));
    const req = await live.liveLocalRequest({ text: 'Hello.', toolsOn: true, sampling: sampleOf(key) });
    const w = await warmRead(ctx, req); metrics[`${p}Warm`] = WARM_CODE[w.state] ?? -1; if (w.code || w.why) detail[`${p}Warm`] = `${w.code ?? ''} ${w.why ?? ''}`.trim();
    const t1 = await turnOf(ctx, live, 'What is a good name for a made-up cat?', key, `${p}-t1`), t2 = await turnOf(ctx, live, 'And one for a made-up dog?', key, `${p}-t2`);
    Object.assign(metrics, { [`${p}T1Reused`]: t1.reused, [`${p}T1Shared`]: t1.shared, [`${p}T1FirstDiff`]: t1.firstDiff, [`${p}T1ReadMs`]: t1.readMs, [`${p}T2Reused`]: t2.reused, [`${p}T2ReadMs`]: t2.readMs });
    const pc = st.body?.health?.features?.prefixCache; if (pc?.reason) detail[`${p}CacheWhy`] = String(pc.reason).slice(0, 200);
    say(ctx, `  ${key} (${how}): prefix cache ${metrics[`${p}Cache`] === 1 ? 'on' : 'off'}, warm read ${w.state}, turn 1 reused ${t1.reused} of ${t1.shared} shared, read ${t1.readMs} ms.`);
    return true;
  };
  try {
    say(ctx, 'Loads: Gemma from nothing, straight after Qwen, and with a turn sent the instant she is ready; Qwen once (no private-cloud call).');
    const g = await one('g1', GEMMA, 'nothing');
    if (!g) return { status: 'not-run', code: 'GEMMA_NOT_INSTALLED' };
    await one('g2', GEMMA, 'after-other'); await one('g3', GEMMA, 'instant'); await one('q1', QWEN, 'nothing');
    return { status: 'pass', code: 'MEASURED', metrics, detail };
  } finally { await putBack(ctx, prior); }
}
/** B's second half: fifteen one-turn conversations in a row on Gemma, each warm-read then asked, and the cache's size. */
export async function runConversations(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const st0 = await launcher(ctx, '/tai/local/status'); if (st0.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  const live = ctx.live ?? await liveCode(ctx.root); ctx.live = live;
  const prior = await priorOf(ctx);
  try {
    const s = await seat(ctx, GEMMA); if (s.notInstalled || !s.ok && !s.reused) return { status: 'not-run', code: 'GEMMA_NOT_READY' };
    const rows = [], warm = {};
    for (let i = 0; i < 15; i++) {
      const req = await live.liveLocalRequest({ text: `Give me one made-up word for a color, number ${i + 1}.`, toolsOn: true, sampling: sampleOf(GEMMA) });
      const w = await warmRead(ctx, req); warm[w.state] = (warm[w.state] ?? 0) + 1;
      rows.push(await turnOf(ctx, live, `Give me one made-up word for a color, number ${i + 1}.`, GEMMA, `conv${i + 1}`));
    }
    const st = await launcher(ctx, '/tai/local/status'), mem = st.body?.health?.prefixCacheMemory ?? {}, f = st.body?.health?.features ?? {};
    const metrics = { conversations: rows.length, convOk: rows.filter((r) => r.ok).length, convReusedMed: med(rows.map((r) => r.reused)), convSharedMed: med(rows.map((r) => r.shared)), convReadMsMed: med(rows.map((r) => r.readMs)),
      convReusedLast: rows.at(-1)?.reused ?? -1, warmRead: warm.read ?? 0, warmRemembered: warm.remembered ?? 0, warmRefused: warm.refused ?? 0, warmFailed: warm.failed ?? 0,
      residentGb: Number.isFinite(mem.residentGb) ? mem.residentGb : -1, peakGb: Number.isFinite(mem.peakGb) ? mem.peakGb : -1, maxGb: Number.isFinite(mem.maxGb) ? mem.maxGb : -1, cacheOnAfter: on(f.prefixCache) };
    say(ctx, `  fifteen conversations: median reused ${metrics.convReusedMed}, median read ${metrics.convReadMsMed} ms, cache ${metrics.residentGb} of ${metrics.maxGb} GiB.`);
    return { status: 'pass', code: 'MEASURED', metrics };
  } finally { await putBack(ctx, prior); }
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
/** The fifteen made-up cases: the sentence, what it carries, and what is right (its tool, and its arguments checked). */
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
]);
function sumIs(a, want) {
  const e = String(a.expression ?? a.expr ?? '').replace(/percent of/gi, '/100*').replace(/[×x]/g, '*').replace(/%/g, '/100');
  if (!/^[0-9+\-*/(). ]+$/.test(e)) return false;
  try { return Math.abs(Function(`"use strict"; return (${e});`)() - want) < 1e-6; } catch { return false; }
}
const argsOf = (raw) => { try { const v = JSON.parse(String(raw ?? '')); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
const MARKUP = /<tool_call>|<\|tool|"name"\s*:\s*"|```json|\baction\s*:|\bcall:/i;
/** The kind of one ask's text: empty, cut, markup, thought or clean (read from her reply and the raw marks; never his words). Pure. */
export function textKind(fr) {
  const t = fr.text.trim(), marks = fr.metrics?.rawMarks ?? {};
  if (!t && !fr.tools.length) return 'empty';
  if (fr.metrics?.finishReason === 'length') return 'cut';
  if (MARKUP.test(t)) return 'markup';
  if (/^thought\b/i.test(t) || (marks.beforeText && Object.keys(marks.seen ?? {}).some((k) => !/end|eos|eot|turn|bos|pad/i.test(k)))) return 'thought';
  return 'clean';
}
/** One ask judged. Pure. */
export function judge(c, fr) {
  const want = Array.isArray(c.tool) ? c.tool : [c.tool], call = fr.tools.find((t) => want.includes(t.name)), a = call ? argsOf(call.arguments) : {};
  const toolRight = !!call && fr.tools.length >= 1, argRight = toolRight && (!c.arg || c.arg(a)), kind = textKind(fr);
  return { toolRight, right: argRight, kind, both: argRight && (kind === 'clean' || (kind === 'empty' && !!call)) };
}
export const SAY_SETTINGS = Object.freeze([
  { key: 'g03', model: GEMMA, sampling: { temperature: 0.3, topP: 0.95, topK: null } }, { key: 'g06', model: GEMMA, sampling: { temperature: 0.6, topP: 0.95, topK: 64 } },
  { key: 'q03', model: QWEN, sampling: { temperature: 0.3, topP: 0.95, topK: null } }, { key: 'q06', model: QWEN, sampling: { temperature: 0.6, topP: 0.95, topK: null } }]);
export async function runSays(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const st0 = await launcher(ctx, '/tai/local/status'); if (st0.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  const live = ctx.live ?? await liveCode(ctx.root); ctx.live = live;
  const prior = await priorOf(ctx), metrics = {}, detail = {};
  try {
    say(ctx, `What she says: ${SAY_CASES.length} made-up cases, twice each, at ${SAY_SETTINGS.length} settings, through the live turn's own builder (no private-cloud call).`);
    for (const set of SAY_SETTINGS) {
      const s = await seat(ctx, set.model); if (s.notInstalled) { metrics[`${set.key}Asked`] = 0; continue; }
      const rows = [], marks = {};
      for (const c of SAY_CASES) for (let k = 0; k < 2; k++) {
        ctx.event?.(`says ${set.key} ${c.id} ${k + 1}`);
        const req = await live.liveLocalRequest({ text: c.text, toolsOn: true, sampling: { ...set.sampling, maxTokens: 512 }, ...(c.history ? { history: c.history } : {}), ...(c.lastDid ? { lastDid: c.lastDid } : {}),
          ...(c.document ? { document: { inPlay: { name: 'Made-up garden plan.docx', path: '/made-up/Made-up garden plan.docx', source: 'attached' }, page: { kind: 'word', parts: FILE_PARTS.map((p) => ({ ...p })), total: FILE_PARTS.length, next: null } } } : {}) });
        const r = await stream(ctx, 'generate', { ...live.liveGenerateBody(req, `close9-says-${set.key}-${c.id}-${k}-${Date.now().toString(36)}`), rawMarks: true });
        const fr = framesOf(r.text), j = judge(c, fr);
        rows.push({ c, j, out: num(fr.metrics.outputTokens), firstMs: num(fr.firstMs), ok: r.ok && !fr.error });
        for (const [tok, n] of Object.entries(fr.metrics?.rawMarks?.seen ?? {})) marks[tok] = (marks[tok] ?? 0) + n;
        say(ctx, `  ${set.key} ${c.id} #${k + 1}: ${fr.tools.map((t) => t.name).join(', ') || 'no tool'} · ${j.kind}${j.right ? ' · right' : ''}`);
      }
      const p = set.key, kinds = ['clean', 'thought', 'markup', 'cut', 'empty'];
      metrics[`${p}Asked`] = rows.length;
      metrics[`${p}RightTool`] = SAY_CASES.filter((c) => rows.filter((r) => r.c === c).every((r) => r.j.right)).length;
      metrics[`${p}RightBoth`] = SAY_CASES.filter((c) => rows.filter((r) => r.c === c).every((r) => r.j.both)).length;
      for (const k of kinds) metrics[`${p}${k[0].toUpperCase()}${k.slice(1)}`] = rows.filter((r) => r.j.kind === k).length;
      metrics[`${p}OutMed`] = med(rows.map((r) => r.out)); metrics[`${p}FirstMsMed`] = med(rows.map((r) => r.firstMs));
      metrics[`${p}MissMask`] = SAY_CASES.reduce((m, c, i) => (rows.filter((r) => r.c === c).every((r) => r.j.right) ? m : m | (1 << i)), 0) >>> 0;
      if (Object.keys(marks).length) detail[`${p}Marks`] = Object.entries(marks).map(([k, n]) => `${k} ${n}`).join(', ').slice(0, 220);
    }
    return { status: 'pass', code: 'MEASURED', metrics, detail };
  } finally { await putBack(ctx, prior); }
}

/* ── D: her own sentence ───────────────────────────────────────────────────────────────────────────────────────── */
export const DID_THIS = Object.freeze(['Paused Music.', 'Set a 10-minute timer for the made-up bread.', 'Opened Notes.']);
export async function runHerWords(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const st0 = await launcher(ctx, '/tai/local/status'); if (st0.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  const live = ctx.live ?? await liveCode(ctx.root); ctx.live = live;
  const prior = await priorOf(ctx), metrics = {};
  try {
    for (const [p, key] of [['g', GEMMA], ['q', QWEN]]) {
      const s = await seat(ctx, key); if (s.notInstalled) continue;
      const pin = await live.liveLocalRequest({ text: 'Hello.', toolsOn: true, sampling: sampleOf(key) }); await warmRead(ctx, pin);
      const rows = [];
      for (const [i, what] of DID_THIS.entries()) {
        const req = await live.liveLocalRequest({ text: ['Pause.', 'Set a ten minute timer for the bread.', 'Open Notes.'][i], toolsOn: true, sampling: sampleOf(key), didThis: live.didThisLine(what) });
        const t0 = performance.now(), r = await stream(ctx, 'generate', live.liveGenerateBody(req, `close9-her-${p}-${i}-${Date.now().toString(36)}`)), fr = framesOf(r.text);
        const sentenceMs = Number.isFinite(fr.firstMs) ? fr.firstMs : performance.now() - t0;
        rows.push({ shared: num(fr.context?.pinnedStart?.shared), ms: num(sentenceMs), inBound: sentenceMs <= live.HER_WORDS_BOUND_MS ? 1 : 0, ok: r.ok && !fr.error && !!fr.text.trim() });
      }
      Object.assign(metrics, { [`${p}SharedMed`]: med(rows.map((r) => r.shared)), [`${p}MsMed`]: med(rows.map((r) => r.ms)), [`${p}InBound`]: rows.reduce((n, r) => n + r.inBound, 0), [`${p}Said`]: rows.filter((r) => r.ok).length });
      say(ctx, `  her own sentence (${key}): ${metrics[`${p}InBound`]} of ${rows.length} inside ${live.HER_WORDS_BOUND_MS} ms; median ${metrics[`${p}MsMed`]} ms, ${metrics[`${p}SharedMed`]} tokens shared with her kept start.`);
    }
    metrics.boundMs = live.HER_WORDS_BOUND_MS;
    return { status: 'pass', code: 'MEASURED', metrics };
  } finally { await putBack(ctx, prior); }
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
