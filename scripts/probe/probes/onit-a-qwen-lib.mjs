// v6.8.7.4 onit-a — Gate 2's steps ("Qwen stops re-reading"). Same method as onit-a-lib.mjs: LocAI's own turn records and
// the launcher's status are read on loopback, a record's text is compared to the script's fixed sentences and never leaves
// this file, and a step returns only a status, a code and numbers or true/false.
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { launcher } from './launcher-client.mjs';
import { getScriptSince, loadScript, readTurns, scriptTurns } from './onit-lib.mjs';
import { TARGETS, isLook, median } from '../../tai-store/turn-measures.mjs';
import { startRun, pollUntil, cancelRun, q, empty } from './insights-lib.mjs';

const put = (m, k, v) => { if (v != null && Number.isFinite(v)) m[k] = Math.round(v); };
const nowOf = (ctx) => (ctx.now ?? Date.now)();
const camel = (id) => String(id).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
const num = (v) => (Number.isFinite(v) ? v : null);

/** What the worker ran with and what priming did (launcher status → health). Numbers and booleans only. */
export function cacheSettingsMetrics(status) {
  const h = status?.health ?? {}, s = h.cacheSettings ?? {}, pc = h.features?.prefixCache ?? {}, p = h.prime ?? {};
  const m = {};
  put(m, 'checkpointIntervalTokens', num(s.checkpointIntervalTokens)); put(m, 'checkpointEntries', num(s.checkpointEntries));
  if (typeof s.intervalSource === 'string') m.checkpointSettingsConfigured = s.intervalSource === 'config' || s.entriesSource === 'config';
  if (s.intervalSource === 'invalid' || s.entriesSource === 'invalid') m.checkpointSettingInvalid = true;
  if (typeof s.primeHistory === 'boolean') m.primeHistoryOn = s.primeHistory;
  m.prefixCacheEnabled = pc.enabled === true;
  if (typeof pc.warmAbort === 'boolean') m.warmAbort = pc.warmAbort;
  put(m, 'probeCachedTokens', num(pc.probeCachedTokens));
  if (typeof p.supported === 'boolean') m.primeSupported = p.supported;
  for (const k of ['runs', 'remembered', 'yielded', 'systemOnly', 'withHistory']) put(m, `prime${k[0].toUpperCase()}${k.slice(1)}`, num(p[k]));
  if (p.last) { put(m, 'lastPrimeTokens', num(p.last.promptTokens)); put(m, 'lastPrimeBoundaryTokens', num(p.last.boundaryTokens)); put(m, 'lastPrimeMs', num(p.last.ms)); if (typeof p.last.exactBoundary === 'boolean') m.lastPrimeExact = p.last.exactBoundary; }
  return m;
}

/** Step: `onit-a-qwen-cache`. `script` = the speed check's records (kind, record) in order; `all` = every turn record. */
export function qwenCacheMetrics(found, all) {
  const m = {};
  const qwenFound = found.filter((t) => t.record?.qwen);
  m.qwenTurns = qwenFound.length;
  if (!qwenFound.length) return { metrics: m, code: 'NO_QWEN_TURNS' };
  // The conversation's first Qwen turn (over every record of the speed check's conversation, not only scripted ones).
  const sessions = new Map();
  for (const t of found) { const s = t.record?.sessionId; if (s) sessions.set(s, (sessions.get(s) ?? 0) + 1); }
  const session = [...sessions.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const inSession = (Array.isArray(all) ? all : []).filter((r) => r && r.qwen && (session ? r.sessionId === session : true)).sort((a, b) => a.at - b.at);
  const first = inSession[0] ?? qwenFound[0].record;
  m.firstTurnInScript = qwenFound.some((t) => t.record === first || (t.record.turnId && t.record.turnId === first.turnId));
  put(m, 'firstTurnCachedTokens', num(first.qwen.cachedPromptTokens)); put(m, 'firstTurnPromptTokens', num(first.qwen.promptTokens)); put(m, 'firstTurnReadMs', num(first.qwen.promptReadMs));
  m.firstTurnWarm = (first.qwen.cachedPromptTokens ?? 0) > 0;
  const later = qwenFound.map((t) => t.record).filter((r) => r !== first && r.turnId !== first.turnId);
  m.laterTurns = later.length;
  const cached = later.map((r) => num(r.qwen.cachedPromptTokens)), prompt = later.map((r) => num(r.qwen.promptTokens));
  put(m, 'laterCachedTokensMedian', median(cached)); put(m, 'laterPromptTokensMedian', median(prompt));
  const sumC = cached.reduce((a, b) => a + (b ?? 0), 0), sumP = prompt.reduce((a, b) => a + (b ?? 0), 0);
  if (sumP > 0) m.laterCachedSharePct = Math.round((sumC / sumP) * 1000) / 10;
  m.laterTurnsWithCache = later.filter((r) => (r.qwen.cachedPromptTokens ?? 0) > 0).length;
  const read = median(later.map((r) => num(r.qwen.promptReadMs)));
  put(m, 'laterReadMedianMs', read); m.readTargetMs = TARGETS.qwenPromptReadMs;
  if (read != null) m.readTargetMet = read <= TARGETS.qwenPromptReadMs;
  // The generation receipt's layer sizes, when the turn record carries them (characters, never text).
  const layers = qwenFound.map((t) => t.record.qwen.promptLayers ?? t.record.promptLayers).filter((x) => x && typeof x === 'object');
  m.promptLayersOnRecord = layers.length > 0;
  if (layers.length) for (const k of ['fixedChars', 'slowChars', 'turnChars']) put(m, `${k}Median`, median(layers.map((x) => num(x[k]))));
  const code = later.length && !m.laterTurnsWithCache ? 'LATER_TURNS_UNCACHED' : !m.firstTurnWarm ? 'FIRST_TURN_COLD' : m.readTargetMet === false ? 'READ_TARGET_MISSED' : 'CACHE_WARM_FROM_FIRST_TURN';
  return { metrics: m, code };
}
export async function qwenCacheStep(ctx) {
  const read = await readTurns(ctx); if (read.notRun) return read.notRun;
  const script = ctx.script ?? loadScript(ctx.root);
  const found = scriptTurns(read.turns, script, getScriptSince(nowOf(ctx)));
  const { metrics, code } = qwenCacheMetrics(found, read.turns);
  const st = await launcher(ctx, '/tai/local/status');
  if (st.ok) Object.assign(metrics, cacheSettingsMetrics(st.body)); else metrics.workerStatusRead = false;
  if (code === 'NO_QWEN_TURNS') return { status: 'not-run', code, metrics };
  return { status: code === 'LATER_TURNS_UNCACHED' || code === 'FIRST_TURN_COLD' ? 'fail' : 'pass', code, metrics };
}

/** Step: `onit-a-qwen-picture-cache`. mlx-vlm 0.7.8 cannot reuse a text prefix on a picture turn: its prefix-cache key
 *  includes the image's content hash (stream_generate: semantic_extra_hash(image_hash=…)), and a restored prefix must
 *  contain every image token (media_safe_prefix_min) while the picture sits in the last user message. So the worker has
 *  no picture-cache setting and this step reports that, with the week's look turns' read numbers for comparison. */
export async function pictureCacheStep(ctx) {
  const st = await launcher(ctx, '/tai/local/status');
  if (st.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  const metrics = { pictureCacheSetting: st.body?.health?.cacheSettings?.pictureCache === true };
  const read = await readTurns(ctx, 200);
  if (!read.notRun) {
    const since = nowOf(ctx) - 7 * 86_400_000;
    const looks = read.turns.filter((r) => r && r.at >= since && r.qwen && isLook(r));
    metrics.lookTurnsWeek = looks.length;
    put(metrics, 'lookPromptReadMedianMs', median(looks.map((r) => num(r.qwen.promptReadMs))));
    put(metrics, 'lookPromptTokensMedian', median(looks.map((r) => num(r.qwen.promptTokens))));
    metrics.lookTurnsWithCache = looks.filter((r) => (r.qwen.cachedPromptTokens ?? 0) > 0).length;
  }
  if (metrics.pictureCacheSetting) return { status: 'not-run', code: 'PICTURE_CACHE_STEP_NOT_BUILT', metrics };
  return { status: 'not-run', code: 'PICTURE_CACHE_NOT_SUPPORTED', metrics };
}

/** Step: `onit-a-follow-up-shadow` (report only). Plain follow-ups against the ones with the routing decision run
 *  alongside (route.shadowDecision): Qwen's first words (the cost), the decision's time, how many arrived first, and how
 *  many would have said Apple. */
export function shadowMetrics(found) {
  const plain = found.filter((t) => t.kind === 'follow-up' && t.record?.qwen).map((t) => t.record);
  const shadowed = found.filter((t) => t.kind === 'follow-up-shadow').map((t) => t.record).filter((r) => r?.route?.shadowDecision);
  const m = { plainFollowUps: plain.length, shadowedFollowUps: shadowed.length, shadowScripted: found.filter((t) => t.kind === 'follow-up-shadow').length };
  put(m, 'plainFirstWordsMedianMs', median(plain.map((r) => num(r.qwen.ttftMs))));
  put(m, 'shadowedFirstWordsMedianMs', median(shadowed.map((r) => num(r.qwen?.ttftMs) ?? num(r.route.shadowDecision.firstWordsMs))));
  if (m.plainFirstWordsMedianMs != null && m.shadowedFirstWordsMedianMs != null) m.shadowCostMs = m.shadowedFirstWordsMedianMs - m.plainFirstWordsMedianMs;
  put(m, 'decisionMedianMs', median(shadowed.map((r) => num(r.route.shadowDecision.decisionMs))));
  m.arrivedBeforeFirstWords = shadowed.filter((r) => r.route.shadowDecision.arrivedBeforeFirstWords === true).length;
  m.wouldAnswerApple = shadowed.filter((r) => r.route.shadowDecision.wouldAnswer === 'apple').length;
  m.wouldAnswerQwen = shadowed.filter((r) => r.route.shadowDecision.wouldAnswer === 'qwen').length;
  return m;
}
export async function shadowStep(ctx) {
  const read = await readTurns(ctx); if (read.notRun) return read.notRun;
  const found = scriptTurns(read.turns, ctx.script ?? loadScript(ctx.root), getScriptSince(nowOf(ctx)));
  const metrics = shadowMetrics(found);
  if (!metrics.shadowedFollowUps) return { status: 'not-run', code: 'NO_SHADOWED_TURN', metrics };
  return { status: 'pass', code: 'MEASURED', metrics };
}

/* ── Step: `onit-a-checkup-layouts` — the quick check-up for Qwen twice, with its real instructions in the old and the new
   layout, side by side (and Apple once). The instructions come from the app's own code (`qwenCheckupInstructions`), read
   here through esbuild; they travel to the launcher's check-up on loopback and are never in the receipt. ── */
export const PERSONA_SKILLS = Object.freeze(['fast-lane-quality', 'latency', 'context', 'guardrail-false-refusals', 'resource-cost', 'picks-up-where-left-off']);   // the last: v6.8.7.4 D3
const INSTRUCTION_SOURCES = ['src/utils/tai/qwenResponder.ts', 'src/utils/tai/persona.ts'];
/** { old, new } from the app's `qwenCheckupInstructions('old' | 'new')`, or { error: CODE }. */
export async function loadCheckupInstructions(root) {
  const rel = INSTRUCTION_SOURCES.find((f) => existsSync(join(root, f)) && /export\s+(?:async\s+)?(?:function|const)\s+qwenCheckupInstructions\b/.test(readFileSync(join(root, f), 'utf8')));
  if (!rel) return { error: 'CHECKUP_INSTRUCTIONS_NOT_EXPORTED' };
  try {
    const esbuild = createRequire(import.meta.url)('esbuild');
    const out = await esbuild.build({ stdin: { contents: `export { qwenCheckupInstructions } from './${rel}';`, resolveDir: root, loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', write: false, logLevel: 'silent' });
    const mod = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);
    const o = await mod.qwenCheckupInstructions('old'), n = await mod.qwenCheckupInstructions('new');
    if (typeof o !== 'string' || typeof n !== 'string' || !o.trim() || !n.trim()) return { error: 'CHECKUP_INSTRUCTIONS_EMPTY' };
    return { old: o, new: n };
  } catch { return { error: 'CHECKUP_INSTRUCTIONS_UNREADABLE' }; }
}
/** Per-skill pass counts, old against new; which persona skills dropped. Pure (tested on Linux). */
export function compareLayouts(oldRows, newRows, appleRows = []) {
  const m = {}, dropped = [];
  const by = (rows) => new Map(rows.filter((r) => r.subject === 'qwen').map((r) => [r.skillId ?? r.suiteId, r]));
  const o = by(oldRows), n = by(newRows);
  let oldLabelled = 0, newLabelled = 0;
  for (const id of PERSONA_SKILLS) {
    const a = o.get(id), b = n.get(id), k = camel(id);
    if (a) { m[`${k}OldPassed`] = a.summary?.passed ?? 0; m[`${k}Samples`] = a.summary?.samples ?? 0; if (a.instructions === 'production-old') oldLabelled++; }
    if (b) { m[`${k}NewPassed`] = b.summary?.passed ?? 0; if (b.instructions === 'production-new') newLabelled++; }
    if (a && b && (b.summary?.passed ?? 0) < (a.summary?.passed ?? 0)) { m[`${k}Dropped`] = true; dropped.push(id); }
  }
  for (const [id, r] of o) if (!PERSONA_SKILLS.includes(id)) m[`${camel(id)}QwenPassed`] = r.summary?.passed ?? 0;
  for (const r of appleRows.filter((x) => x.subject !== 'qwen')) m[`${camel(r.skillId ?? r.suiteId)}${r.subject === 'apple' ? 'Apple' : 'Router'}Passed`] = r.summary?.passed ?? 0;
  m.personaSkillsCompared = PERSONA_SKILLS.filter((id) => o.has(id) && n.has(id)).length;
  m.skillsDropped = dropped.length; m.oldLabelled = oldLabelled; m.newLabelled = newLabelled;
  const code = m.personaSkillsCompared < PERSONA_SKILLS.length ? 'CHECKUP_INCOMPLETE'
    : oldLabelled < PERSONA_SKILLS.length || newLabelled < PERSONA_SKILLS.length ? 'INSTRUCTIONS_NOT_APPLIED'
    : dropped.length ? 'CHECKUP_NEW_WORSE' : 'CHECKUP_NEW_AT_LEAST_OLD';
  return { metrics: m, code, dropped };
}
async function runCheckup(ctx, body) {
  const s = await startRun(ctx, body);
  if (s.out) return { out: s.out };
  const { p, timedOut } = await pollUntil(ctx, s.runId, (x) => x.state !== 'running', ctx.deadlineMs ?? 1_700_000);   // two runs inside the step's hour
  if (timedOut || !p) { await cancelRun(ctx, s.runId); return { out: { status: 'fail', code: 'CHECKUP_TIMEOUT' } }; }
  if (p.state !== 'done') return { out: { status: 'fail', code: `CHECKUP_${String(p.state).toUpperCase()}`, detail: { reason: empty(p.reason).slice(0, 300) } } };
  const res = await launcher(ctx, `/tai/evals/result?runId=${q(s.runId)}`);
  if (!res.ok) return { out: { status: 'fail', code: `RESULT_HTTP_${res.status || 'ERROR'}` } };
  return { rows: (res.body?.results ?? []).map((r) => ({ ...r, skillId: r.skillId ?? r.suiteId })) };
}
export async function checkupLayoutsStep(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const status = await launcher(ctx, '/tai/evals/status');
  if (status.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!status.ok) return { status: 'fail', code: `STATUS_HTTP_${status.status || 'ERROR'}` };
  if (status.body.engine !== 'swift') return { status: 'fail', code: 'ENGINE_NOT_SWIFT', metrics: { engineIsSwift: false } };
  const text = await (ctx.checkupInstructions ?? loadCheckupInstructions)(ctx.root);
  if (text.error) return { status: 'not-run', code: text.error };
  const t0 = Date.now();
  const first = await runCheckup(ctx, { subjects: ['apple', 'qwen'], size: 'quick', qwenInstructions: { label: 'production-old', text: text.old } });
  if (first.out) return { ...first.out, code: `OLD_${first.out.code}` };
  const second = await runCheckup(ctx, { subjects: ['qwen'], skills: [...PERSONA_SKILLS], size: 'quick', qwenInstructions: { label: 'production-new', text: text.new } });
  if (second.out) return { ...second.out, code: `NEW_${second.out.code}` };
  const { metrics, code } = compareLayouts(first.rows, second.rows, first.rows);
  metrics.durationMs = Date.now() - t0; metrics.oldChars = text.old.length; metrics.newChars = text.new.length;
  return { status: code === 'CHECKUP_NEW_AT_LEAST_OLD' ? 'pass' : 'fail', code, metrics };
}
