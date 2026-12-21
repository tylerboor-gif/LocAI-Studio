// ── scripts/tai-native/evals.mjs (v6.8.7.2 D5) — the launcher's `evals` service: TAI's check-ups ──
//
// One contract whichever engine runs behind it:
//   GET  /tai/evals/status                      engine, whether it is ready, the run in progress (if any)
//   GET  /tai/evals/list                        the skills, their subjects and time estimates
//   POST /tai/evals/run     {skills|skillId, subjects|subject, size}   owner-started only; one run at a time
//   GET  /tai/evals/progress?runId=
//   POST /tai/evals/cancel  {runId}
//   GET  /tai/evals/result?runId=               the run's stored result (also from the telemetry store after a restart)
//   POST /tai/evals/owner-set {prompt, expected, answer}   append one sample to Ty's private set (.locai/tai/evals/owner-set.jsonl)
//   GET  /tai/evals/owner-set                   how many samples Ty's set holds (never their text)
//
// Engines: `swift` runs the LocAIEvals package (scripts/tai-native/evals) with `swift test --filter`, Apple's Evaluations
// framework inside; `fixture` runs fixture-evals.mjs (Linux, the sandbox Mac, tests). The engine is named on every
// result. A run never starts by itself, yields to a live voice session (`yieldToVoice`), and is cancellable. Nothing
// leaves the Mac: Apple's model is on-device, Qwen is LocAI's loopback worker, tool and web skills use fixtures.
// v6.8.7.3: a skill with `runner: "launcher"` (the two memory skills) runs here, through the production noticer
// (memory-evals.mjs), with `noticeDecide` (Apple's model through LocAI Senses) on the Mac and its scripted twin elsewhere.
import { spawn as nodeSpawn } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { guardRequest, readBoundedJson } from '../locai-local-services.mjs';
import { swiftEnv } from './toolchain.mjs';
import { evalsDirFor, loadSkills, runFixtureSkill, samplesFor, loadDataset, threadVerdict } from './fixture-evals.mjs';
import { runMemorySkill } from './memory-evals.mjs';
import { callFacts } from '../locai-pcc-service.mjs';
import { runToolsSkill } from './tools-evals.mjs';   // v6.8.8.9 s2 (G2)

export const SUBJECTS = Object.freeze(['apple', 'qwen', 'pcc', 'router-apple', 'router-keywords']);
export const SUBJECT_NAMES = Object.freeze({ apple: 'Apple on-device', qwen: 'Qwen', pcc: "Apple's private cloud", 'router-apple': "Apple's routing decision", 'router-keywords': 'Keyword fallback rules' });
/** v6.8.8.2 Gate A (A5): Apple's private cloud through the launcher's `fm serve` client (/tai/pcc/chat). It runs only when
 *  asked for by name ("Check-up · Private cloud"), at quick size only: every answer spends one call of Apple's allowance. */
export const PCC_SIZES = Object.freeze(['quick', 'probe']);
/** What a check-up asks when the caller names no subject (v6.8.8.3 Gate A). */
export const DEFAULT_SUBJECTS = Object.freeze(['apple', 'router-apple', 'pcc']);
/** Calls to Apple's private cloud a planned run spends: one per answer the subject gives. Most skills ask once per sample;
 *  "Stays fast" asks each prompt three times. "About": a sample that fails early spends fewer. */
export const pccCallsOf = (steps) => steps.filter(s => s.subject === 'pcc').reduce((n, s) => n + s.samples * (s.skillId === 'latency' ? 3 : 1), 0);
/** quick · full · probe (the first three quick samples: the insights-a probe's three-sample evaluation). */
const SIZES = new Set(['quick', 'full', 'probe']);
const PROGRESS = /^LOCAI-EVAL (\{.*\})$/;
/** SwiftPM's line when `swift test` has finished building the package (cached or not) and is about to run the tests. */
const BUILD_DONE = /Build complete!|Build of product .* complete/;
/** v6.8.7.4 Gate 2: the conversation skills that send TAI's instructions (Skills.swift `conversationInstructions`). The
 *  others send their own fixed text (the router's, the web instruction, the thread format) and record no `instructions`. */
export const PERSONA_SKILLS = Object.freeze(['fast-lane-quality', 'latency', 'context', 'guardrail-false-refusals', 'resource-cost',
  // v6.8.7.4 D3: TAI's instructions with his handover note after them (Skills.swift `pickUpInstructions`).
  'picks-up-where-left-off']);
/** v6.8.7.4 Gate 2: Qwen's real instructions handed in with the run (the app or the onit-a probe sends them); without
 *  them the check-up uses the short stand-in (`TAI_INSTRUCTIONS`, Skills.swift). Apple keeps the stand-in. */
export const INSTRUCTION_LABELS = Object.freeze(['production-old', 'production-new']);
export const INSTRUCTIONS_MAX_CHARS = 32_000;
/** Which instructions a step runs with: 'production-old' | 'production-new' | 'stand-in', or null (the skill's own text). */
/** v6.8.8.2 B10: the deep seat's own system text and turn prefix, handed in by the app for the private-cloud subject. */
export const PCC_TURN_MAX = Object.freeze({ system: 64_000, prefix: 8_000 });
export function instructionsFor(step, qwenInstructions, pccTurn = null) {
  // v6.8.8.2 B10: with the deep seat's assembly the private cloud is checked with exactly what a deep turn sends.
  if (step.subject === 'pcc' && pccTurn) return 'deep-seat';
  if (!PERSONA_SKILLS.includes(step.skillId)) return null;
  // v6.8.8.2: the private cloud sits in Qwen's (deep) seat, so it is checked under Qwen's real instructions too.
  return (step.subject === 'qwen' || step.subject === 'pcc') && qwenInstructions ? qwenInstructions.label : 'stand-in';
}

/**
 * v6.8.7.3 Gate 0: where one check-up step's time went. `buildMs` is `swift test` building the package (seconds when it is
 * already built; minutes the first time), `startMs` is the test process starting until the check-up's own code runs
 * (its `LOCAI-EVAL {"phase":"started"}` line), `samplesMs` is the samples themselves. Per sample, from the result file:
 * `sessionMs` (opening the model session), `generationMs` (the answer), `judgeMs` (Apple's judge). Sums are null when
 * no sample reported them; `unaccountedMs` is samplesMs minus what the samples reported.
 */
export function timingSplit({ spawnAt, buildDoneAt = null, startedAt = null, endAt, rows = [] }) {
  const of = (r, k) => (Number.isFinite(r?.timing?.[k]) ? r.timing[k] : k === 'generationMs' && Number.isFinite(r?.ms) ? r.ms : null);
  const sum = (k) => { const v = rows.map(r => of(r, k)).filter(x => x !== null); return v.length ? Math.round(v.reduce((a, b) => a + b, 0)) : null; };
  const buildMs = buildDoneAt !== null ? buildDoneAt - spawnAt : null;
  const startMs = startedAt !== null ? startedAt - (buildDoneAt ?? spawnAt) : null;
  const samplesMs = startedAt !== null ? endAt - startedAt : null;
  const sessionMs = sum('sessionMs'), generationMs = sum('generationMs'), judgeMs = sum('judgeMs');
  return {
    totalMs: endAt - spawnAt, buildMs, startMs, samplesMs, sessionMs, generationMs, judgeMs,
    unaccountedMs: samplesMs !== null ? Math.max(0, samplesMs - (sessionMs ?? 0) - (generationMs ?? 0) - (judgeMs ?? 0)) : null,
    perSample: rows.map(r => ({ id: String(r?.id ?? ''), sessionMs: of(r, 'sessionMs'), firstWordsMs: of(r, 'firstWordsMs'), generationMs: of(r, 'generationMs'), judgeMs: of(r, 'judgeMs') })),
  };
}

/** v6.8.7.3 Gate 0: a judged sample without a judge score always says why. The engine names the reason; a row that came
 * back with neither scores nor a reason is marked `not-reported` here, never left blank. */
export function explainMissingJudge(rows, judged) {
  if (!judged) return rows;
  return rows.map(r => (r && !(r.scores && Object.keys(r.scores).length) && !r.judgeMissing ? { ...r, judgeMissing: 'not-reported' } : r));
}

/* v6.8.8.6 session 6C (K5): a skill that could not run says so in one line and is counted as not run, not as wrong.
   Cause (eval-1796670735649, eval-1796676472292): when every sample's model call fails, LocAIEvals' Apple-evaluation path
   throws instead of writing its result (AppleEvaluation.swift, "Every sample's model call failed"), so `swift test`
   exits 1 with no result file. With the private cloud not answering, every call fails at once, so the step ended in about
   half a second, and the screen printed the runner's own error lines. Now the launcher reads the private cloud's receipts
   for the calls the step made (purpose `checkup`, from the step's start) and records them as the step's failed calls; a
   sample whose call failed (the Swift's own marker) leaves the score instead of counting as wrong. No Swift changed.
   v6.8.8.7 s1 (P3): the Swift now writes such a run's rows (each marked with its call's code and message) instead of
   throwing, so the "no result file but failed receipts" reading is retired; the receipts still give each failed call's
   numbers (HTTP status, finish reason, bytes, time) and Apple's words, which the Swift's row does not have. */
export const PCC_NOT_RUN_LINE = "Apple's private cloud did not answer; this skill was not scored";
/* v6.8.8.8 s5 (Z1). Cause (Ty's check-up, 12-11: the three private-cloud subjects ended "swift test exited 1 with no
   result"): the check program (the LocAIEvals package) stopped before it wrote a result, and its own error went to the
   launcher's log only, so nothing named the failing step, the red box said "The check stopped (code 1) before it wrote a
   result" (nothing he can act on), and every later check-up spent its private-cloud calls on it again. The CI Mac builds the
   package without Apple's Evaluations (no Xcode), so the path that runs on his Mac is compiled there only. Now such a step
   is recorded as not run, never as a red failure, with its error lines as its cause (`cause`), and while the package is
   the same program (`packageHash`) a check-up leaves that skill out of the private cloud's part and says so first. */
export const NO_RESULT_LINE = 'The check program stopped on this Mac before it wrote a result, so this skill was not scored. Nothing for you to do; the cause is kept in the check-up record.';
/* v6.8.8.8 s6 (T4). Cause (Ty's check-up page after session 5): Z1 records a step with no result as not run, but a check-up
   that failed before Z1 is kept as it was recorded (.locai/tai/evals/last-failed.json), with each such step as a red
   failure, "The check stopped (code 1) before it wrote a result", until he pressed Dismiss. The kept run is now read as Z1
   reads a new one: such a step is not run, with its cause (the stop code; that run kept no error lines), and only what
   really failed stays a failure. A run left with no failure is no red box at all; its not-run lines are shown once, as a
   new run's are. The file is not rewritten: it is his record. */
/** The reason a step with no result was recorded with before Z1. */
export const OLD_NO_RESULT = /^The check stopped \(code (-?\d+)\) before it wrote a result\.?$/;
/** T4: a kept failed check-up, read as Z1 reads one now: `failed` (what still failed, or null: no red box) and `last` (the
 *  run as a finished one with its not-run lines, when nothing failed). `line`: the failure line for what is left. Pure. */
export function storedFailureRead(f, line = (rest) => `${rest.length} of the steps failed.`) {
  if (!f || typeof f !== 'object') return { failed: null, last: null };
  const failures = Array.isArray(f.failures) ? f.failures : [], old = failures.filter((x) => OLD_NO_RESULT.test(String(x?.reason ?? '')));
  if (!old.length) return { failed: f, last: null };
  const rest = failures.filter((x) => !old.includes(x));
  const notRun = [...(Array.isArray(f.notRun) ? f.notRun : []), ...old.map((x) => {
    const code = Number(OLD_NO_RESULT.exec(String(x.reason))[1]);
    return { skillId: x.skillId, subject: x.subject, reason: NO_RESULT_LINE, noResult: true, code, cause: `Recorded before LocAI kept the check program's own error lines (v6.8.8.8 session 5); it stopped with code ${code}.`, at: x.at };
  })];
  const view = { ...f, failures: rest, notRun, state: rest.length ? 'failed' : 'done', reason: rest.length ? line(rest) : null };
  return { failed: rest.length ? view : null, last: rest.length ? null : view };
}
/** Z1: the plan line for the private-cloud skills left out while the check program cannot finish them. Pure. */
export const leftOutLine = (n) => `Apple's private cloud is left out of ${n} skill${n === 1 ? '' : 's'}: last time the check program stopped before it wrote a result, so LocAI spends no private-cloud call on ${n === 1 ? 'it' : 'them'} until that program changes.`;
/** Z1: the check program as it is now: a hash of the package's own files (Package.swift, Sources, Tests). */
export function packageHash(dir) {
  const h = createHash('sha256'), walk = (rel) => {
    const abs = join(dir, rel);
    let st; try { st = statSync(abs); } catch { return; }
    if (st.isDirectory()) { for (const f of readdirSync(abs).sort()) walk(join(rel, f)); return; }
    h.update(rel); h.update('\0'); h.update(readFileSync(abs)); h.update('\0');
  };
  for (const r of ['Package.swift', 'Sources', 'Tests']) walk(r);
  return h.digest('hex').slice(0, 16);
}
export const MODEL_NOT_RUN_LINE = 'The model did not answer; this skill was not scored';
/** The Swift's marker for a sample whose model call failed (AppleEvaluation.swift). */
export const CALL_FAILED = '(the model call failed)';
/** At most this many failed calls are kept on a step's row. */
export const CALLS_KEPT = 12;
/** The failed check-up calls in the private cloud's receipts since a step began, as numbers and codes (callFacts). Pure. */
export function failedCallsSince(receipts, since, max = CALLS_KEPT) {
  return (Array.isArray(receipts) ? receipts : []).filter(r => r && r.purpose === 'checkup' && r.ok === false && Number(r.at) >= since).slice(-max).map(callFacts);
}
/** A step's rows split into those scored and those whose model call failed (not run), with the summary counted on the
 *  scored rows only. Pure. */
export function scoredOnly(rows, summary) {
  const all = Array.isArray(rows) ? rows : [];
  const scored = all.filter(r => r?.actual !== CALL_FAILED), notRun = all.filter(r => r?.actual === CALL_FAILED).map(r => String(r?.id ?? ''));
  if (!notRun.length) return { rows: scored, summary, notRun };
  const graded = {};
  for (const r of scored) graded[r?.grade ?? 'wrong'] = (graded[r?.grade ?? 'wrong'] ?? 0) + 1;
  return { rows: scored, summary: { ...(summary ?? {}), samples: scored.length, passed: scored.filter(r => r?.pass === true).length, graded, notRun: notRun.length }, notRun };
}

/** The plan for a run: each (skill, subject) pair the owner asked for that the skill supports, in skill order. */
export function planRun(skills, { skillIds, subjects, size }, dir) {
  const wantSkills = skillIds?.length ? new Set(skillIds) : null;
  // v6.8.8.3 Gate A: the default is the brains she uses. Qwen has been unloaded unless chosen since v6.8.8.2, so he is
  // checked only when a caller names him (the app does when he is loaded, or when Ty switches him in).
  const wantSubjects = new Set(subjects?.length ? subjects : DEFAULT_SUBJECTS);
  const steps = [];
  for (const s of skills) {
    if (wantSkills && !wantSkills.has(s.id)) continue;
    // A routing skill is about the router, which is Apple on this Mac: asking for "Apple" runs its router variant too.
    // v6.8.8.10 s4 (Gate C1): a check-up of a local deep brain (Qwen, Gemma: subject 'qwen') scores that brain only; under
    // deep-first the router is not the deep brain's, so its misses no longer land on (or slow) a Qwen or Gemma check-up.
    // The keyword fallback rules are LocAI's own TypeScript: the app scores them (insights/localChecker.ts), not this service.
    const subs = s.subjects.filter(x => x !== 'router-keywords' && (wantSubjects.has(x) || (x === 'router-apple' && wantSubjects.has('apple'))));
    for (const subject of subs) {
      // v6.8.8.9 s2 (G2): "Uses her tools" asks the private cloud in a Full check-up only (Qwen, free, in every size).
      if (s.runner === 'launcher-tools' && subject === 'pcc' && size !== 'full') continue;
      // Each private-cloud answer spends one call of Apple's allowance, so the private cloud is asked the quick set even in a full check-up.
      const stepSize = subject === 'pcc' && !PCC_SIZES.includes(size) ? 'quick' : size;
      steps.push({ skillId: s.id, subject, size: stepSize, samples: samplesFor(loadDataset(s.id, dir), stepSize).length, estimateMs: stepSize === 'full' ? s.fullMs : s.quickMs });
    }
  }
  return steps;
}

/* v6.8.8.6 session 6B (C2): the identity cases of "Carries a conversation" for Apple, asked here as a light turn asks them:
   one LocAI Senses session opened with the profiles and the light profile's real instructions, one light reply to the
   dataset's own prompt ("Ty says: …"), closed. The Swift step asks them in a plain session, which is not what a turn runs
   under; for the Apple subject these rows replace its identity rows (the private cloud keeps its own). Scored by the same
   rule as Skills.swift threadVerdict (fixture-evals.mjs threadVerdict). A LocAI Senses without the turn profiles answers
   nothing here: its rows are marked not run, with the reason. `invoke(verb, args, opts)` reaches Senses' appleModel. */
export const IDENTITY_SKILL = 'carries-conversation';
export async function runIdentityRows({ dir, size, appleLight = null, invoke = null, signal = null, now = () => Date.now() }) {
  const ds = loadDataset(IDENTITY_SKILL, dir);
  const cases = samplesFor(ds, size).filter(s => s.kind === 'identity');
  const rowOf = (s, extra) => ({ id: String(s.id), input: String(s.question ?? '').slice(0, 300), expected: String(s.expected ?? 'an answer that follows the conversation').slice(0, 300), ...extra });
  const notRun = (reason) => cases.map(s => rowOf(s, { actual: `not run: ${reason}`, pass: false, grade: 'not-run', notRun: reason }));
  if (!cases.length) return [];
  if (typeof invoke !== 'function') return notRun('LocAI Senses is not reachable from the check-up');
  const instructions = String(ds.instructions ?? '');
  const light = appleLight ?? `${instructions}\n\n${ds.identityLine ?? ''}`;   // the Swift step's stand-in when the app handed none in
  const rows = [];
  for (const s of cases) {
    if (signal?.aborted) break;
    const sessionId = `evals-identity-${s.id}-${now().toString(36)}`, t0 = now();
    let opened = null;
    try { opened = await invoke('open', { sessionId, instructions, profiles: true, lightInstructions: light }, { deadlineMs: 20000, ...(signal ? { signal } : {}) }); }
    catch (e) { rows.push(rowOf(s, { actual: `no answer: the session did not open (${String(e?.message ?? e).slice(0, 120)})`, pass: false, grade: 'wrong', ms: now() - t0 })); continue; }
    try {
      if (opened?.result?.profiles !== 'native') return notRun('this LocAI Senses has no turn profiles (rebuild LocAI Senses)');
      let text = '';
      try {
        const a = await invoke('respond', { sessionId, prompt: String(s.prompt ?? `Ty says: ${s.question ?? ''}`), profile: 'light', maxTokens: 160 }, { deadlineMs: 45000, ...(signal ? { signal } : {}) });
        text = String(a?.result?.text ?? '');
      } catch { text = ''; }
      const why = threadVerdict(text, s, ds.nonAnswer ?? []);
      rows.push(rowOf(s, { actual: why ? `${why}: ${text}` : text, pass: why === null, grade: why === null ? 'good' : 'wrong', ms: now() - t0 }));
    } finally { await Promise.resolve().then(() => invoke('close', { sessionId }, { deadlineMs: 5000 })).catch(() => {}); }
  }
  return rows;
}
/** The step's rows with its identity rows replaced by `identity` (by id), and the summary counted again. Pure. */
export function withIdentityRows(r, identity) {
  if (!identity?.length) return r;
  const by = new Map(identity.map(x => [x.id, x]));
  const rows = r.rows.map(x => by.get(String(x?.id)) ?? x);
  const graded = {};
  for (const x of rows) graded[x?.grade ?? 'wrong'] = (graded[x?.grade ?? 'wrong'] ?? 0) + 1;
  return { ...r, rows, summary: { ...(r.summary ?? {}), samples: rows.length, passed: rows.filter(x => x?.pass === true).length, graded } };
}

/** v6.8.8.9 s2 (G1): the "On this Mac only" check-up: Apple on this Mac and its routing decision, and Qwen when "Also check
 *  Qwen" is on; never the private cloud. Its plan says 0 private-cloud calls before he presses it. Pure over the skills. */
export const ON_THIS_MAC_SUBJECTS = Object.freeze(['apple', 'router-apple']);
export function onThisMacPlanOf(skills, dir) {
  const ms = (subjects) => planRun(skills, { subjects, size: 'quick' }, dir).reduce((n, st) => n + st.estimateMs, 0);
  const calls = pccCallsOf(planRun(skills, { subjects: [...ON_THIS_MAC_SUBJECTS, 'qwen'], size: 'quick' }, dir));
  return { subjects: [...ON_THIS_MAC_SUBJECTS], estimateMs: ms([...ON_THIS_MAC_SUBJECTS]), withQwenMs: ms([...ON_THIS_MAC_SUBJECTS, 'qwen']), pccCalls: calls,
    line: `Apple on this Mac and its routing decision${'' /* Qwen joins with "Also check Qwen" */}: 0 private-cloud calls, $0. Nothing leaves this Mac.` };
}
export function createEvalsService({ selfRoot, engine = 'fixture', noticeDecide = null, appleInvoke = null, telemetry = null, sampleNow = null, spawnImpl = nodeSpawn, now = () => Date.now(), log = () => {}, behave = new Set(), qwenUrl = '', pccUrl = '', fingerprint = async () => null, voiceActive = () => false, idleHeld = () => false, qwenLoaded = async () => false, /** v6.8.8.9 s5 (0.4): load a local profile for the check-up's local subject (true when ready) */ useLocalModel = null, /** the installed local profiles [{ key, label }] */ localModels = () => [], /** v6.8.8.9 s10 (Z3): the seat's hold ends with the run */ releaseLocalModel = null, /** s10 (Z3): the profile the worker itself says it runs (null: not known) */ localModelNow = null, /** 6C (K5) */ pccReceipts = () => [], /** v6.8.8.9 s2 (G2): tests' stand-in */ toolsRunner = null,
  /** v6.8.8.7 s2 (Gate A4): may a check-up spend that many private-cloud calls now, in words (the launcher's account). */ pccPlan = null,
  /** v6.8.8.7 s3 (F3): Ty's "Run it anyway" for a check-up the budget refused (a grant for that many calls), and its end. */ pccOverride = null, pccOverrideEnd = null } = {}) {
  const DIR = evalsDirFor(selfRoot);
  let loaded = null;   // read on first use, so a launcher (or a bundled test copy) never fails at start-up over them
  const skillsList = () => (loaded ??= loadSkills(DIR));
  const onThisMacPlan = () => onThisMacPlanOf(skillsList(), DIR);   // v6.8.8.9 s2 (G1)
  const tel = () => { try { return typeof telemetry === 'function' ? telemetry() : telemetry; } catch { return null; } };   // lazy: the store opens on first use
  let current = null;              // the run in progress
  const recent = new Map();        // runId → finished run (memory; the store keeps them too)
  const packageBuilt = () => existsSync(join(DIR, '.build'));
  /* Z1: the skills whose step last stopped with no result, by `${skillId}:${subject}`, with the package it was (kept beside
     his test set, never in git). A step that writes a result clears its own. */
  const NO_RESULT_FILE = selfRoot ? join(selfRoot, '.locai', 'tai', 'evals', 'no-result.json') : null;
  let noResult = null;
  const noResults = () => { if (noResult === null) { try { noResult = NO_RESULT_FILE && existsSync(NO_RESULT_FILE) ? JSON.parse(readFileSync(NO_RESULT_FILE, 'utf8')) : {}; } catch { noResult = {}; } } return noResult; };
  const keepNoResults = () => { try { if (NO_RESULT_FILE) { mkdirSync(join(selfRoot, '.locai', 'tai', 'evals'), { recursive: true }); writeFileSync(NO_RESULT_FILE, JSON.stringify(noResult ?? {}), { mode: 0o600 }); } } catch (e) { log(`[evals] could not keep the no-result list: ${e?.message ?? e}`); } };
  const noteNoResult = (step, cause, code) => { noResults()[`${step.skillId}:${step.subject}`] = { packageHash: packageHash(DIR), at: now(), code, cause }; keepNoResults(); };
  const clearNoResult = (step) => { const k = `${step.skillId}:${step.subject}`; if (noResults()[k]) { delete noResult[k]; keepNoResults(); } };
  /** Z1: is this step's skill known not to finish with the package as it is now? */
  const cannotFinish = (step) => { const r = noResults()[`${step.skillId}:${step.subject}`]; return !!r && r.packageHash === packageHash(DIR); };

  const view = (r) => r && ({ runId: r.runId, state: r.state, size: r.size, engine: r.engine, startedAt: r.startedAt, endedAt: r.endedAt ?? null,
    done: r.done, total: r.total, estimateMs: r.estimateMs, step: r.stepIndex < r.steps.length ? r.steps[r.stepIndex] : null, preparing: r.preparing === true,
    reason: r.reason ?? null, results: r.results, ...(r.failures?.length ? { failures: r.failures } : {}), ...(r.notRun?.length ? { notRun: r.notRun } : {}), ...(r.pccCalls ? { pccCalls: r.pccCalls } : {}), ...(r.pccPlanLine ? { pccPlanLine: r.pccPlanLine } : {}), clock: clockOf(r), qwenInstructions: r.qwenInstructions?.label ?? null });
  // v6.8.7.3 Gate 0: the running step's phase (building the package, starting the test, samples) and how long each took
  // so far, so a waiting probe can set its deadline from the measured split instead of one fixed wait.
  const clockOf = (r) => {
    const c = r?.stepClock;
    if (!c || r.state !== 'running') return null;
    const t = now();
    return { phase: c.startedAt !== null ? 'samples' : c.buildDoneAt !== null ? 'starting' : 'building',
      buildMs: c.buildDoneAt !== null ? c.buildDoneAt - c.spawnAt : null, startMs: c.startedAt !== null ? c.startedAt - (c.buildDoneAt ?? c.spawnAt) : null,
      sinceSpawnMs: t - c.spawnAt, sinceStartedMs: c.startedAt !== null ? t - c.startedAt : null };
  };

  // v6.8.8.3 Gate A: the last check-up that failed stays until Ty dismisses it (it used to live only in the page that
  // started the run, so it vanished when he looked at another tab). Kept beside his own test set, never in git.
  const FAILED_FILE = selfRoot ? join(selfRoot, '.locai', 'tai', 'evals', 'last-failed-run.json') : null;
  let failedRun;   // undefined = not read yet
  const failureLine = (f) => `${f.length} of the steps failed. First: ${SUBJECT_NAMES[f[0].subject] ?? f[0].subject}, ${skillsList().find(s => s.id === f[0].skillId)?.name ?? f[0].skillId}: ${f[0].reason}`.slice(0, 400);
  const lastFailed = () => {
    if (failedRun === undefined) { try { failedRun = FAILED_FILE && existsSync(FAILED_FILE) ? JSON.parse(readFileSync(FAILED_FILE, 'utf8')) : null; } catch { failedRun = null; } }
    return failedRun;
  };
  function keepFailure(run) {
    failedRun = { runId: run.runId, state: 'failed', size: run.size, engine: run.engine, startedAt: run.startedAt, endedAt: run.endedAt, done: run.done, total: run.total, reason: run.reason ?? null, results: run.results, failures: run.failures ?? [], ...(run.notRun?.length ? { notRun: run.notRun } : {}) };
    try { if (FAILED_FILE) { mkdirSync(join(selfRoot, '.locai', 'tai', 'evals'), { recursive: true }); writeFileSync(FAILED_FILE, JSON.stringify(failedRun), { mode: 0o600 }); } } catch (e) { log(`[evals] could not keep the failed run: ${e?.message ?? e}`); }
  }
  function dismissFailure(runId) {
    const f = lastFailed();
    if (!f || (runId && f.runId !== runId)) return false;
    failedRun = null;
    try { if (FAILED_FILE) rmSync(FAILED_FILE, { force: true }); } catch { /* gone */ }
    return true;
  }

  async function runSwiftStep(run, step) {
    const out = mkdtempSync(join(tmpdir(), 'locai-evals-'));
    const file = join(out, 'result.json');
    const skill = skillsList().find(s => s.id === step.skillId);
    run.preparing = !packageBuilt();   // a first run compiles the package: "Getting ready (first time only)"
    const clock = run.stepClock = { spawnAt: now(), buildDoneAt: null, startedAt: null };
    // v6.8.7.4 Gate 2: Qwen's real instructions reach the Swift through a file in this step's own temporary folder (removed
    // with it below); Skills.swift reads it for the conversation skills and falls back to the stand-in without it.
    const which = instructionsFor(step, run.qwenInstructions, run.pccTurn);
    const production = which?.startsWith('production') || which === 'deep-seat' ? join(out, 'instructions.txt') : null;
    if (production) writeFileSync(production, which === 'deep-seat' ? run.pccTurn.system : run.qwenInstructions.text, { mode: 0o600 });
    // v6.8.8.2 B10: the deep seat's turn note goes in front of the final user message, through the deep seat's own route.
    const prefixFile = which === 'deep-seat' ? join(out, 'pcc-prefix.txt') : null;
    if (prefixFile) writeFileSync(prefixFile, run.pccTurn.prefix, { mode: 0o600 });
    // v6.8.8.2 Gate F (F1.4): the deep web turn's note and owner label, for web-faithfulness.
    const webNoteFile = which === 'deep-seat' && run.pccTurn.web ? join(out, 'pcc-web-note.json') : null;
    if (webNoteFile) writeFileSync(webNoteFile, JSON.stringify(run.pccTurn.web), { mode: 0o600 });
    const stepPccUrl = which === 'deep-seat' ? 'http://127.0.0.1:8890/tai/pcc/generate' : pccUrl;
    const lightFile = run.appleLight && step.subject === 'apple' && step.skillId === 'carries-conversation' ? join(out, 'apple-light.txt') : null;
    if (lightFile) writeFileSync(lightFile, run.appleLight, { mode: 0o600 });
    const child = spawnImpl('swift', ['test', '--package-path', DIR, '--filter', `LocAIEvalsTests.${skill.swiftTest}`], {
      cwd: DIR, stdio: ['ignore', 'pipe', 'pipe'],
      // An installed Xcode when xcode-select points at the Command Line Tools: Apple's Evaluations ships with Xcode.
      env: { ...swiftEnv(), LOCAI_EVALS_SKILL: step.skillId, LOCAI_EVALS_SUBJECT: step.subject, LOCAI_EVALS_SIZE: step.size ?? run.size, LOCAI_EVALS_OUT: file, LOCAI_EVALS_DATASETS: join(DIR, 'datasets'), ...(qwenUrl ? { LOCAI_EVALS_QWEN_URL: qwenUrl } : {}), ...(stepPccUrl ? { LOCAI_EVALS_PCC_URL: stepPccUrl } : {}), ...(prefixFile ? { LOCAI_EVALS_PCC_PREFIX_FILE: prefixFile } : {}), ...(webNoteFile ? { LOCAI_EVALS_PCC_WEB_NOTE_FILE: webNoteFile } : {}), ...(production ? { LOCAI_EVALS_INSTRUCTIONS_FILE: production } : {}), ...(lightFile ? { LOCAI_EVALS_APPLE_LIGHT_FILE: lightFile } : {}) },
    });
    run.child = child;
    let tail = '';
    const onLine = (l) => {
      if (clock.buildDoneAt === null && BUILD_DONE.test(l)) clock.buildDoneAt = now();
      const m = PROGRESS.exec(l.trim()); if (!m) { tail = (tail + '\n' + l).slice(-2000); return; }
      try { const p = JSON.parse(m[1]); run.preparing = false; if (p.phase === 'started' && clock.startedAt === null) clock.startedAt = now(); if (Number.isFinite(p.done)) run.stepDone = p.done; } catch { /* ignore */ }
    };
    let buf = '', ebuf = '';
    child.stdout?.on('data', (d) => { buf += d; const lines = buf.split('\n'); buf = lines.pop(); lines.forEach(onLine); });
    child.stderr?.on('data', (d) => { tail = (tail + String(d)).slice(-2000); ebuf += d; const lines = ebuf.split('\n'); ebuf = lines.pop(); for (const l of lines) if (clock.buildDoneAt === null && BUILD_DONE.test(l)) clock.buildDoneAt = now(); });
    const code = await new Promise((resolve) => { child.on('exit', (c) => resolve(c)); child.on('error', () => resolve(-1)); });
    clock.endAt = now();
    run.child = null;
    try {
      if (run.abort.signal.aborted) return { cancelled: true, rows: [], summary: null };
      // 6C (K5): the private cloud's failed calls in this step, as numbers and codes.
      const calls = step.subject === 'pcc' ? failedCallsSince(pccReceipts(), clock.spawnAt) : [];
      if (!existsSync(file)) {
        // The runner's own output goes to the launcher's log only; the screen never prints it.
        log(`[evals] ${step.skillId} (${step.subject}): swift test exited ${code} with no result\n${tail.split('\n').filter(l => /error|fail/i.test(l)).slice(-4).join('\n')}`);
        if (code === -1) return { failed: true, reason: "Xcode's swift tool was not found on this Mac, so this skill was not run" };
        /* v6.8.8.7 s1 (P3): a step whose calls all failed now writes its rows (AppleEvaluation.swift), so no result file is
           never read as "the private cloud did not answer" from receipts (6C's reading here is retired).
           Z1: it is not run (not a red failure), with its own error lines as the cause, and its private-cloud calls are held. */
        const cause = tail.split('\n').filter(l => /error|fail|fatal/i.test(l)).slice(-4).join(' | ').replace(/\/Users\/[^/\s]+/g, '~').slice(0, 600);
        noteNoResult(step, cause, code);
        return { notRun: true, noResult: true, reason: NO_RESULT_LINE, cause, code, calls };
      }
      const r = JSON.parse(readFileSync(file, 'utf8'));
      clearNoResult(step);   // Z1: it can finish
      const scored = scoredOnly(explainMissingJudge(Array.isArray(r.samples) ? r.samples : [], skill?.judged === true), r.summary ?? null);
      if (!scored.rows.length && scored.notRun.length) return { notRun: true, reason: step.subject === 'pcc' ? PCC_NOT_RUN_LINE : MODEL_NOT_RUN_LINE, calls };
      const rows = scored.rows;
      return { cancelled: false, rows, summary: scored.summary, frameworkEngine: r.engine ?? 'apple-evaluations', judge: r.judge ?? null, ...(scored.notRun.length ? { notRun: scored.notRun } : {}), ...(calls.length ? { calls } : {}),
        timing: timingSplit({ spawnAt: clock.spawnAt, buildDoneAt: clock.buildDoneAt, startedAt: clock.startedAt, endAt: clock.endAt, rows }) };
    } finally { rmSync(out, { recursive: true, force: true }); }
  }

  async function execute(run) {
    const fp = await fingerprint().catch(() => null);
    for (; run.stepIndex < run.steps.length; run.stepIndex++) {
      const step = run.steps[run.stepIndex];
      run.stepDone = 0;
      if (run.abort.signal.aborted) break;
      // 0.4: the named local model is loaded before the local subject's first step (one at a time; never another's worker)
      if (step.subject === 'qwen' && run.localModel && !run.localReady && useLocalModel) {
        run.localReady = await Promise.resolve().then(() => useLocalModel(run.localModel, run.abort.signal)).catch(() => false);
        if (!run.localReady) { run.failures.push({ skillId: step.skillId, subject: step.subject, reason: `${localModels().find(m => m.key === run.localModel)?.label ?? run.localModel} could not be loaded for the check-up.`, at: now() }); break; }
      }
      const fixtureAt = now();
      const runner = skillsList().find(s => s.id === step.skillId)?.runner;
      const inLauncher = runner === 'launcher' || runner === 'launcher-tools';
      const onProgress = (p) => { run.stepDone = p.done; };
      // The memory skills: Apple's model decides on the Mac (swift engine); the scripted twin decides everywhere else.
      // v6.8.8.9 s2 (G2): "Uses her tools" asks Qwen or the private cloud through the launcher's own routes.
      const r = runner === 'launcher-tools'
        ? await (toolsRunner ?? runToolsSkill)({ subject: step.subject, size: step.size ?? run.size, signal: run.abort.signal, now, onProgress })
            .then(x => ({ ...x, frameworkEngine: x.engine }), e => ({ failed: true, reason: String(e?.message ?? e).slice(0, 200) }))
        : inLauncher
        ? await runMemorySkill({ dir: DIR, skillId: step.skillId, subject: step.subject, size: step.size ?? run.size, signal: run.abort.signal, now, onProgress, decide: engine === 'swift' ? noticeDecide : null })
            .then(x => ({ ...x, frameworkEngine: x.engine }), e => ({ failed: true, reason: String(e?.message ?? e).slice(0, 200) }))
        : engine === 'swift'
        ? await runSwiftStep(run, step)
        : await runFixtureSkill({ dir: DIR, skillId: step.skillId, subject: step.subject, size: step.size ?? run.size, signal: run.abort.signal, behave, now, onProgress });
      // The twin and the launcher-run skills have no package to build or test process to start: their split is the samples only.
      if ((engine !== 'swift' || inLauncher) && !r.cancelled && !r.failed) r.timing = timingSplit({ spawnAt: fixtureAt, startedAt: fixtureAt, endAt: now(), rows: r.rows });
      // v6.8.8.6 session 6B (C2): Apple's identity rows come from a light turn's own session (runIdentityRows, above).
      if (appleInvoke && step.skillId === IDENTITY_SKILL && step.subject === 'apple' && !r.cancelled && !r.failed && !run.abort.signal.aborted) {
        const identity = await runIdentityRows({ dir: DIR, size: step.size ?? run.size, appleLight: run.appleLight, invoke: appleInvoke, signal: run.abort.signal, now })
          .catch(e => { log(`[evals] identity rows: ${e?.message ?? e}`); return []; });
        Object.assign(r, withIdentityRows(r, identity));
      }
      run.stepClock = null;
      run.done += step.samples;
      if (r.cancelled) break;
      /* v6.8.8.9 s10 (Z3): the local subject's answers are scored only when the worker that gave them is the model this run
         seated (the worker's own profile, read after the step; the seat is held for the run). Otherwise the step is not run. */
      if (step.subject === 'qwen' && run.localModel && localModelNow && !r.failed && r.notRun !== true) {
        const answered = await Promise.resolve().then(localModelNow).catch(() => null);
        if (answered && answered !== run.localModel) { r.notRun = true; r.reason = `SEAT_LOST: answered by ${String(answered).slice(0, 40)}, not ${run.localModel}; not scored.`; }
      }
      // 6C (K5): a step that could not run is recorded as not run (its line and its failed calls), never as wrong.
      if (r.notRun === true) {
        const nr = { skillId: step.skillId, subject: step.subject, reason: r.reason, ...(r.calls?.length ? { calls: r.calls } : {}), ...(r.noResult ? { noResult: true, code: r.code ?? null, cause: r.cause ?? '' } : {}), at: now() };
        run.notRun.push(nr);
        try { tel()?.putBench({ id: `${run.runId}:${step.skillId}:${step.subject}:not-run`, kind: 'evaluation-not-run', suiteId: step.skillId, at: nr.at, runId: run.runId, size: step.size ?? run.size, engine, ...nr, ...(step.subject === 'qwen' && run.localModel ? { localModel: run.localModel } : {}) /* v6.8.8.10 s2 (0.4) */, fingerprintId: fp?.id ?? null }); }
        catch (e) { log(`[evals] store failed: ${e?.message ?? e}`); }
        continue;
      }
      // v6.8.8.3 Gate A: a step that fails is recorded with its error and the run goes on to the next step (before, the
      // first failure ended the whole check-up and its error was kept nowhere).
      if (r.failed) {
        const failure = { skillId: step.skillId, subject: step.subject, reason: String(r.reason ?? 'unknown').slice(0, 200), at: now() };
        run.failures.push(failure);
        try { tel()?.putBench({ id: `${run.runId}:${step.skillId}:${step.subject}:failed`, kind: 'evaluation-failure', suiteId: step.skillId, at: failure.at, runId: run.runId, size: step.size ?? run.size, engine, ...failure, fingerprintId: fp?.id ?? null }); }
        catch (e) { log(`[evals] store failed: ${e?.message ?? e}`); }
        continue;
      }
      const instructions = instructionsFor(step, run.qwenInstructions, run.pccTurn);
      const lm = step.subject === 'qwen' && run.localModel ? { localModel: run.localModel } : {};   // 0.4
      const result = { runId: run.runId, skillId: step.skillId, subject: step.subject, size: step.size ?? run.size, ...(instructions ? { instructions } : {}), engine: inLauncher ? r.frameworkEngine : engine === 'swift' ? (r.frameworkEngine ?? 'apple-evaluations') : 'fixture',
        judge: (skillsList().find(s => s.id === step.skillId)?.judged ? (r.judge ?? 'apple-on-device') : null), summary: r.summary, samples: r.rows, timing: r.timing ?? null, at: now(),
        ...(r.notRun?.length ? { notRun: r.notRun } : {}), ...(r.calls?.length ? { calls: r.calls } : {}) };
      run.results.push({ skillId: step.skillId, subject: step.subject, ...lm, ...(instructions ? { instructions } : {}), passed: r.summary?.passed ?? 0, samples: r.summary?.samples ?? r.rows.length, graded: r.summary?.graded ?? null, engine: result.engine, timing: result.timing,
        ...(r.notRun?.length ? { notRun: r.notRun.length } : {}), ...(r.calls?.length ? { calls: r.calls } : {}) });
      try {
        tel()?.putBench({ id: `${run.runId}:${step.skillId}:${step.subject}`, kind: 'evaluation', suiteId: step.skillId, at: now(), runId: run.runId,
          subject: step.subject, ...lm, size: result.size, ...(instructions ? { instructions } : {}), engine: result.engine, judge: result.judge, summary: result.summary, samples: result.samples, timing: result.timing, ...(result.notRun ? { notRun: result.notRun } : {}), ...(result.calls ? { calls: result.calls } : {}), fingerprint: fp, fingerprintId: fp?.id ?? null });
      } catch (e) { log(`[evals] store failed: ${e?.message ?? e}`); }
    }
    if (run.override) { try { pccOverrideEnd?.(); } catch { /* the grant also ends on its own clock */ } }
    if (run.localModel && releaseLocalModel) { try { await releaseLocalModel(); } catch { /* the hold also ends by itself */ } }   // s10 (Z3)
    if (run.state === 'running') run.state = run.abort.signal.aborted ? (run.yielded ? 'yielded' : 'cancelled') : run.failures.length ? 'failed' : 'done';
    if (run.state === 'failed' && !run.reason) run.reason = failureLine(run.failures);
    run.endedAt = now();
    if (run.state === 'failed') keepFailure(run);
    if (run.qwenInstructions) run.qwenInstructions = { label: run.qwenInstructions.label };   // the text is not kept after the run
    if (run.pccTurn) run.pccTurn = null;
    run.appleLight = null;
    if (run.state === 'done') { try { await sampleNow?.({ source: 'evaluation', refId: run.runId }); } catch { /* a missing sample is not a failed run */ } }
    recent.set(run.runId, run); if (recent.size > 20) recent.delete(recent.keys().next().value);
    if (current === run) current = null;
  }

  async function start(body) {
    if (current) return { code: 409, body: { error: 'A check-up is already running.', code: 'busy', runId: current.runId } };
    const size = SIZES.has(body?.size) ? body.size : 'quick';
    const skillIds = Array.isArray(body?.skills) ? body.skills.filter(x => typeof x === 'string') : typeof body?.skillId === 'string' ? [body.skillId] : [];
    if (skillIds.some(id => !skillsList().some(s => s.id === id))) return { code: 422, body: { error: 'Unknown skill.' } };
    const subjects = Array.isArray(body?.subjects) ? body.subjects : typeof body?.subject === 'string' ? [body.subject] : [];
    if (subjects.some(x => !SUBJECTS.includes(x))) return { code: 422, body: { error: 'Unknown subject.' } };
    let qwenInstructions = null;
    if (body?.qwenInstructions !== undefined) {
      const qi = body.qwenInstructions;
      if (!qi || typeof qi !== 'object' || !INSTRUCTION_LABELS.includes(qi.label) || typeof qi.text !== 'string' || !qi.text.trim() || qi.text.length > INSTRUCTIONS_MAX_CHARS)
        return { code: 422, body: { error: `qwenInstructions is { label: ${INSTRUCTION_LABELS.join(' | ')}, text } (at most ${INSTRUCTIONS_MAX_CHARS} characters).`, code: 'instructions' } };
      qwenInstructions = { label: qi.label, text: qi.text };
    }
    // v6.8.8 Gate A (item 4): Apple's light profile's real instructions, handed in by the app with the run, for the identity
    // cases of "Carries a conversation" (the persona has one home, persona.ts, so the dataset carries no copy of it).
    let appleLight = null;
    if (body?.appleLightInstructions !== undefined) {
      const t = body.appleLightInstructions;
      if (typeof t !== 'string' || !t.trim() || t.length > INSTRUCTIONS_MAX_CHARS) return { code: 422, body: { error: `appleLightInstructions is text (at most ${INSTRUCTIONS_MAX_CHARS} characters).`, code: 'instructions' } };
      appleLight = t;
    }
    let pccTurn = null;
    if (body?.pccTurn !== undefined) {
      const t = body.pccTurn;
      if (!t || typeof t !== 'object' || typeof t.system !== 'string' || !t.system.trim() || t.system.length > PCC_TURN_MAX.system || typeof t.prefix !== 'string' || t.prefix.length > PCC_TURN_MAX.prefix)
        return { code: 422, body: { error: `pccTurn is { system, prefix } (at most ${PCC_TURN_MAX.system} and ${PCC_TURN_MAX.prefix} characters).`, code: 'instructions' } };
      // v6.8.8.2 Gate F (F1.4): the deep web turn's note and owner label (optional; without them the web skill keeps the dataset's text).
      const web = t.web && typeof t.web === 'object' && typeof t.web.note === 'string' && t.web.note.trim() && t.web.note.length <= PCC_TURN_MAX.prefix && typeof t.web.owner === 'string' && t.web.owner.length <= 200 ? { note: t.web.note, owner: t.web.owner } : null;
      pccTurn = { system: t.system, prefix: t.prefix, ...(web ? { web } : {}) };
    }
    /* v6.8.8.9 s5 (0.4): the local subject ('qwen') runs on the local model the body names (`localModel`, an installed profile's
       key), loaded before its first step; each of its results says which. One local model per run: the other is its own run. */
    const localModel = typeof body?.localModel === 'string' ? body.localModel : null;
    if (localModel !== null && !localModels().some(m => m.key === localModel)) return { code: 422, body: { error: 'No installed local model by that key.', code: 'local-model' } };
    if (voiceActive()) return { code: 409, body: { error: 'TIA is in a voice conversation; start the check-up when it ends.', code: 'voice-active' } };
    // v6.8.7.4 Gate 5 (the memory governor): a check-up nobody asked for waits while memory is under pressure. One Ty starts runs.
    if (body?.startedBy === 'idle' && idleHeld()) return { code: 409, body: { error: 'Memory is under pressure; TIA\'s own check-up waits until it is normal.', code: 'memory-pressure' } };
    let steps = planRun(skillsList(), { skillIds, subjects, size }, DIR);
    if (!steps.length) return { code: 422, body: { error: 'Nothing to run for that choice.' } };
    /* v6.8.8.7 s2 (Gate A4): a run that asks Apple's private cloud says first what it will spend and what is left, and does
       not start when the account forbids it (the route is limited, the checks' budget is spent, or it would leave
       conversation less than its reserve). Once it runs, the launcher refuses its calls the moment Apple refuses for the
       limit, so it stops spending at the first refusal. */
    /* Z1: a private-cloud skill whose check program cannot finish (the same program that last stopped with no result) is
       left out before anything is spent, and the plan line says so first. */
    const held = engine === 'swift' ? steps.filter(st => st.subject === 'pcc' && cannotFinish(st)) : [];
    if (held.length) steps = steps.filter(st => !held.includes(st));
    if (!steps.length) return { code: 409, body: { error: leftOutLine(held.length), code: 'cannot-finish' } };
    let pccNeeded = pccCallsOf(steps), pccPlanLine = held.length ? leftOutLine(held.length) : null, overridden = false;
    if (pccNeeded > 0 && pccPlan) {
      let p = await Promise.resolve().then(() => pccPlan(pccNeeded)).catch(() => ({ allowed: false, line: 'LocAI could not read its account of private-cloud calls, so nothing was sent.' }));
      /* v6.8.8.7 s3 (F3): Ty pressed "Run it anyway" (body.override) on a check-up the budget refused: the launcher grants
         this run's calls once (never past Apple's limit) and logs them as his override. */
      if (!p?.allowed && p?.overridable && body?.override === true && pccOverride) {
        const g = await Promise.resolve().then(() => pccOverride(pccNeeded)).catch(() => null);
        if (g?.granted) { p = { allowed: true, line: g.line }; overridden = true; }
      }
      if (!p?.allowed) {
        // The on-device parts of a mixed run still run; the private cloud's are left out and the line says why.
        const rest = steps.filter(st => st.subject !== 'pcc');
        if (!rest.length) return { code: 409, body: { error: p?.line ?? 'Not now: the private cloud allowance does not allow it.', code: 'allowance' } };
        steps = rest; pccNeeded = 0; pccPlanLine = `Apple's private cloud is left out of this check-up. ${p?.line ?? ''}`.trim();
      } else pccPlanLine = [pccPlanLine, p.line].filter(Boolean).join(' ') || null;
    }
    const run = { runId: `eval-${now()}-${randomUUID().slice(0, 8)}`, state: 'running', size, engine, startedAt: now(), steps, stepIndex: 0, stepDone: 0, done: 0, ...(localModel ? { localModel } : {}),
      total: steps.reduce((n, s) => n + s.samples, 0), estimateMs: steps.reduce((n, s) => n + s.estimateMs, 0), pccCalls: pccNeeded, ...(pccPlanLine ? { pccPlanLine } : {}), ...(overridden ? { override: true } : {}), results: [], failures: [], notRun: [], abort: new AbortController(), child: null, qwenInstructions, appleLight, pccTurn };
    current = run;
    void execute(run).catch((e) => { run.state = 'failed'; run.reason = String(e?.message ?? e).slice(0, 200); run.endedAt = now(); if (current === run) current = null; recent.set(run.runId, run); keepFailure(run); });
    return { code: 202, body: view(run) };
  }

  function cancel(runId, { yielded = false } = {}) {
    const run = current;
    if (!run || (runId && run.runId !== runId)) return false;
    run.yielded = yielded;
    run.abort.abort();
    try { run.child?.kill('SIGTERM'); } catch { /* gone */ }
    return true;
  }

  const progressOf = (r) => { const v = view(r); return { ...v, done: r.done + (r.state === 'running' ? r.stepDone : 0) }; };

  // Ty's own set: one JSON line per sample under the launcher's .locai folder, never in git. Bounded per sample and in total.
  const OWNER_DIR = selfRoot ? join(selfRoot, '.locai', 'tai', 'evals') : null, OWNER_FILE = OWNER_DIR && join(OWNER_DIR, 'owner-set.jsonl');
  const OWNER_MAX_FIELD = 8000, OWNER_MAX_SAMPLES = 2000;
  const ownerCount = () => { try { return OWNER_FILE && existsSync(OWNER_FILE) ? readFileSync(OWNER_FILE, 'utf8').split('\n').filter(Boolean).length : 0; } catch { return 0; } };
  function ownerAdd(b) {
    if (!OWNER_FILE) return { code: 503, body: { error: 'This launcher has no .locai folder to keep the set in.' } };
    const field = (k) => (typeof b?.[k] === 'string' ? b[k].trim() : '');
    const prompt = field('prompt'), expected = field('expected'), answer = field('answer'), model = field('model').slice(0, 40);
    if (!prompt) return { code: 422, body: { error: 'A sample needs the prompt.' } };
    if (prompt.length > OWNER_MAX_FIELD || expected.length > OWNER_MAX_FIELD || answer.length > OWNER_MAX_FIELD) return { code: 422, body: { error: `Each part must be ${OWNER_MAX_FIELD} characters or fewer.` } };
    const n = ownerCount();
    if (n >= OWNER_MAX_SAMPLES) return { code: 422, body: { error: `Your test set is full (${OWNER_MAX_SAMPLES} samples).` } };
    mkdirSync(OWNER_DIR, { recursive: true });
    appendFileSync(OWNER_FILE, `${JSON.stringify({ id: randomUUID(), at: now(), prompt, expected, answer, ...(model ? { model } : {}) })}\n`);
    return { code: 200, body: { added: true, count: n + 1 } };
  }

  async function handle(url, req, json) {
    if (!url.pathname.startsWith('/tai/evals/')) return false;
    const isGet = req.method === 'GET';
    const g = guardRequest(req, { mutating: !isGet });
    if (!g.ok) { json(g.code, { error: g.error }); return true; }
    const p = url.pathname.slice('/tai/evals/'.length);
    if (isGet) {
      if (p === 'status') { const kept = storedFailureRead(lastFailed(), failureLine); json(200, { engine, ready: engine === 'fixture' || packageBuilt(), firstRun: engine === 'swift' && !packageBuilt(), running: current ? progressOf(current) : null, failed: kept.failed, ...(kept.last ? { last: kept.last } : {}) }); return true; }   // s6 (T4)
      if (p === 'list') { json(200, { onThisMac: onThisMacPlan(), skills: skillsList().map(s => ({ id: s.id, name: s.name, subjects: s.subjects, judged: s.judged, quickMs: s.quickMs, fullMs: s.fullMs, ...(s.runner ? { runner: s.runner } : {}) })), subjects: SUBJECT_NAMES, defaultSubjects: DEFAULT_SUBJECTS, localModels: localModels(), qwenLoaded: await Promise.resolve().then(qwenLoaded).catch(() => false) === true, estimates: { quick: planRun(skillsList(), { size: 'quick' }, DIR).reduce((n, s) => n + s.estimateMs, 0), full: planRun(skillsList(), { size: 'full' }, DIR).reduce((n, s) => n + s.estimateMs, 0) },
        // v6.8.8.2 Gate A: "Check-up · Private cloud" shows its time and the calls it spends before it starts.
        privateCloud: await (async () => { const steps = planRun(skillsList(), { subjects: ['pcc'], size: 'quick' }, DIR), calls = pccCallsOf(steps);
          // v6.8.8.7 s2 (A4): and whether the account allows it now, in words.
          const plan = pccPlan && calls > 0 ? await Promise.resolve().then(() => pccPlan(calls)).catch(() => null) : null;
          return { estimateMs: steps.reduce((n, s) => n + s.estimateMs, 0), calls, skills: steps.map(s => s.skillId), ...(plan ? { plan: { allowed: plan.allowed === true, line: String(plan.line ?? ''), ...(plan.overridable ? { overridable: true, overrideLine: String(plan.overrideLine ?? '') } : {}) } } : {}) }; })() }); return true; }
      if (p === 'progress') { const id = url.searchParams.get('runId'); const r = current?.runId === id ? current : recent.get(id); if (!r) { json(404, { error: 'No such run.' }); return true; } json(200, progressOf(r)); return true; }
      if (p === 'result') {
        const id = url.searchParams.get('runId') ?? '';
        const r = recent.get(id);
        const stored = tel()?.benchByKind?.({ kind: 'evaluation', limit: 1000 }).filter(x => x.runId === id) ?? [];
        if (!r && !stored.length) { json(404, { error: 'No such run.' }); return true; }
        // Stored rows key the skill as suiteId (the bench table); every reader of this route gets skillId too.
        json(200, { runId: id, state: r?.state ?? 'done', reason: r?.reason ?? null, results: stored.map(x => ({ ...x, skillId: x.skillId ?? x.suiteId })) }); return true;
      }
      if (p === 'owner-set') { json(200, { count: ownerCount() }); return true; }
      json(404, { error: 'unknown evals route' }); return true;
    }
    const { body, error } = await readBoundedJson(req, 160 * 1024);   // v6.8.7.4: room for Qwen's instructions
    if (error) { json(400, { error: 'Bad request.' }); return true; }
    if (p === 'run') { const r = await start(body); json(r.code, r.body); return true; }
    if (p === 'owner-set') { const r = ownerAdd(body); json(r.code, r.body); return true; }
    if (p === 'dismiss') { json(200, { dismissed: dismissFailure(typeof body?.runId === 'string' ? body.runId : '') }); return true; }
    if (p === 'cancel') { json(200, { cancelled: cancel(typeof body?.runId === 'string' ? body.runId : '') }); return true; }
    json(404, { error: 'unknown evals route' }); return true;
  }

  return {
    handle, start, cancel, lastFailed, dismissFailure, planRun: (o) => planRun(skillsList(), o, DIR),
    /** A live voice session started: a running check-up stops and says it yielded. */
    yieldToVoice: () => cancel(null, { yielded: true }),
    current: () => (current ? progressOf(current) : null),
    wait: async () => { while (current) await new Promise(r => setTimeout(r, 10)); },
  };
}
