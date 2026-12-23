/** v6.8.8.2 Gate D — the sleep pass, version 1 (launcher side). PLAN.md, Gate D; Ty's rulings: memory stays (it is improved
 *  by consolidating, never by cutting), the pass applies its changes itself ("let her rip"), every change is logged, shown
 *  and undoable, and it is not gated on memory pressure "warning", only "critical".
 *
 *  D1  the scheduler and the journal: overnight 01:00–06:00, and in any 30-minute stretch with no conversation, at most one
 *      pass every SLEEP_EVERY_MS. Work is small idempotent steps, each saved to `.locai/tai/sleep/journal.jsonl` as it
 *      finishes, so an interruption loses at most the step in hand and the pass resumes where it stopped. It yields at once
 *      when a conversation starts and under critical memory pressure. Paused by Ty (Health) or with "Idle work" off in
 *      What TIA may do without asking, it stays stopped until he turns it back on (house rule 3).
 *  D2  which brain: AFM screens (a typed judgement on two memories). v6.8.8.2 Gate S (S3): Apple's private cloud writes
 *      (merged memories, the note's about-Ty lines, lesson drafts, second opinions) when it is reachable and Apple's quota
 *      is "below the limit" (v6.8.8.7 s2: when the launcher's account allows it), within PCC_CALLS_PER_NIGHT; AFM decides every one (sleepDream.mjs). Without it AFM does it all
 *      and the pass journals "private cloud unavailable: on-device only".
 *  D3  consolidation, applied: duplicates merged, outdated ones superseded, noticed memories re-grounded in Ty's own words,
 *      memories used in replies he corrected or re-asked demoted, anything from a scripted run and LocAI's own text dropped.
 *  D7  only memory and note contents (and, in a later slice, routing pins and the lessons slice) may change; everything
 *      else is refused by `assertAllowed`. Every change is kept with its reason and the row it changed, for Undo.
 *
 *  No word lists: duplicates and subjects come from the store's own similarity and subject key, grounding from the
 *  noticer's own check, LocAI's own text from the host mark (C2) on its turns, scripted runs from Gate M's windows. */
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { wordSimilarity, NEAR_DUPLICATE, subjectKey } from './memory.mjs';
import { grounding, GROUNDING, inventedSpecifics } from './noticer.mjs';
import { replyUsed } from './memoryUse.mjs';
import { guardRequest, readBoundedJson } from '../locai-local-services.mjs';
import { FIT, recallFit, mineFriction, replayLesson, replayPin, lessonsSlice, watchdog, previousInSession, frictionOf, SIGNALS, SIGNALS_NEW_ONLY, REMEDY, MINE_WINDOW_DAYS, LESSON_TEXT_CHARS, LESSONS_PER_NIGHT, candidateKey, lessonIntent, WATCH_TURNS, replayVariations, UNAVAILABLE, caseOk } from './sleepLearn.mjs';
import { testRunOf, memoryFromTestRun, evidenceFromTestRun } from './testRun.mjs';
import { heavyFriction, libraryStore, hubLessonsStore, hubRelated, libraryEntry, HEAVY_HUB_LESSONS } from './sleepHeavy.mjs';
import { PCC_CALLS_PER_NIGHT, PCC_NIGHT_MS, privateCloudFor, brainsWords, mergeMessages, checkMerged, noteMessages, checkNoteLines, lessonMessages, checkLessonDraft, pairMessages, pairVerdict, afmUnsure, exchangePrompt, jsonIn, NOTE_MEMORIES_MAX, variationMessages, checkVariations, VARIATIONS, VARIATIONS_MUST_FIX, VARIATION_INSTRUCTIONS, VARIATION_SCHEMA } from './sleepDream.mjs';
import { playbookStore, practiceStep, playbookWatch, PRACTICE_TASK, WATCH_RUNS as PLAYBOOK_WATCH_RUNS } from './sleepPractice.mjs';
import { practiceShape } from '../tai-native/practice-shape.mjs';
import { steeringPairs, steerPrompt, steerKey, habitCandidates, habitMessages, checkHabitDraft, habitsSlice, dreamTest, habitWatch, STEER_INSTRUCTIONS, STEER_SCHEMA, HABIT_DRAFT_INSTRUCTIONS, HABIT_DRAFT_SCHEMA, ABOUT_INSTRUCTIONS, ABOUT_SCHEMA, DREAM_ANSWER_SCHEMA, JUDGE_INSTRUCTIONS, JUDGE_SCHEMA, HABIT_FENCE, HABIT_WINDOW_DAYS, HABITS_PER_PASS, HABIT_LABELS_PER_PASS, HABIT_WATCH_TURNS, HABIT_MIN_CONVERSATIONS } from './sleepHabits.mjs';
import { exampleKey, examplesKept, examplesCount, countedDifference, LOCAL_TEACHER_PER_NIGHT, styleExamples } from './sleepTeacher.mjs';   // v6.8.8.9 s8 (Gate T)
import { teacherRow, teacherPairs, toolDirection, referenceLabel, referenceHabitMessages, referenceDreamTest, teacherBudget, diffPrompt, DIFF_INSTRUCTIONS, DIFF_SCHEMA, REF_JUDGE_INSTRUCTIONS, REF_JUDGE_SCHEMA, TEACHER_FREE_PER_NIGHT, TEACHER_HABITS_PER_PASS, TEACHER_CALLS_PER_NIGHT, TEACHER_ROWS_KEPT, TEACHER_DREAM_SOURCES } from './sleepTeacher.mjs';
import { readLabelOf, scoreRead, readScoreWeek, READ_SCORE_PER_NIGHT } from './sleepRead.mjs';
export { PCC_CALLS_PER_NIGHT, TEACHER_CALLS_PER_NIGHT };

export const SLEEP_WINDOW = Object.freeze({ startHour: 1, endHour: 6 });   // [default] 01:00–06:00, local time
export const QUIET_MS = 30 * 60_000;                                        // [default] 30 minutes with no conversation
export const SLEEP_EVERY_MS = 4 * 3_600_000;                                // Ty, 11-25: at most one pass every four hours
export const TICK_MS = 60_000;
export const SCREEN_PAIRS_PER_PASS = 30;
export const SCREEN_BAND = Object.freeze({ min: 0.45, max: NEAR_DUPLICATE });
export const JOURNAL_KEEP_DAYS = 60;
/** D7: what the sleep pass may change, and what it may never change. */
// v6.8.8.2 Gate S (S3): memory-rewrite, a merged memory's better sentence (memory contents; undoable like the rest).
// v6.8.8.3 Gate E6: working-habit, an operational preference in a typed category (sleepHabits.mjs). It is NOT the persona:
// `persona` stays forbidden below, a habit never writes a persona part, and it reaches a prompt only inside its fence.
// v6.8.8.3 Gate F: playbook, a change to a practice playbook's steps (local fixture only).
export const ALLOWED_CHANGES = Object.freeze(['memory-retire', 'memory-demote', 'memory-rewrite', 'note-rewrite', 'routing-pin', 'decision-lesson', 'working-habit', 'playbook']);
export const FORBIDDEN_CHANGES = Object.freeze(['capability', 'approval', 'permission', 'spend', 'consent', 'persona', 'house-rule', 'source-permission']);
export function assertAllowed(kind) {
  if (!ALLOWED_CHANGES.includes(kind)) throw Object.assign(new Error(`The sleep pass may not change "${String(kind).slice(0, 40)}".`), { code: 'forbidden-change' });
  return kind;
}

const TIER_RANK = { core: 3, known: 2, noticed: 1 };
const LEARNED_SOURCES = new Set(['tai-learned', 'tai-noticed']);
const norm = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
const local = (t) => new Date(t);
export const inSleepWindow = (t) => { const h = local(t).getHours(); return h >= SLEEP_WINDOW.startHour && h < SLEEP_WINDOW.endHour; };
const dayKey = (t) => { const d = local(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** May a pass run (or go on) now? Pure. `scheduled` asks also whether it is time (the window, or a quiet stretch). */
export function mayRun({ now, live, critical, idleWork, paused, lastConversationAt, scheduled = true }) {
  if (paused) return { ok: false, why: 'paused' };
  if (!idleWork) return { ok: false, why: 'idle-work-off' };
  if (live) return { ok: false, why: 'conversation' };
  if (critical) return { ok: false, why: 'memory-critical' };
  if (!scheduled) return { ok: true, why: 'asked' };
  if (inSleepWindow(now)) return { ok: true, why: 'overnight' };
  if (Number.isFinite(lastConversationAt) && now - lastConversationAt >= QUIET_MS) return { ok: true, why: 'quiet' };
  if (!Number.isFinite(lastConversationAt)) return { ok: true, why: 'quiet' };
  return { ok: false, why: 'not-yet' };
}

/** LocAI's own text on its turns (C2's host mark): the whole reply, or the lead said before her answer. Pure. */
export function hostTextsOf(turns) {
  const out = new Set();
  for (const t of turns ?? []) {
    const h = t?.route?.host, said = String(t?.text?.response ?? '');
    if (!h || !said) continue;
    const piece = h.whole ? said : Number.isInteger(h.leadChars) && h.leadChars > 0 ? said.slice(0, h.leadChars) : '';
    const n = norm(piece);
    if (n.length >= 12) out.add(n);
  }
  return [...out];
}
const refsOf = (m, prefix) => (m.sourceRefs ?? []).filter(r => typeof r === 'string' && r.startsWith(prefix)).map(r => r.slice(prefix.length));
/* v6.8.8.11 s4 (Gate A2): what Ty pinned to the Briefing Card is his word that it matters and is right: sleep never retires,
   demotes or rewords it. Of two memories that say the same, the pinned one stays; when both are pinned, both do. A newer
   memory on a pinned one's subject leaves both standing: he decides. */
const better = (a, b) => (a.pinnedToBriefing ? 1 : 0) - (b.pinnedToBriefing ? 1 : 0) || (TIER_RANK[a.tier] ?? 0) - (TIER_RANK[b.tier] ?? 0) || (a.reinforcedCount ?? 0) - (b.reinforcedCount ?? 0) || b.createdAt - a.createdAt;   // > 0: a is the one to keep

/** D3: the consolidation steps for the memories as they are now. Pure; each memory is in at most one step. */
export function planConsolidation({ memories, turns = [], scriptedWindows = [], hostTexts = null }) {
  const live = (memories ?? []).filter(m => !m.deletedAt && m.kind !== 'handover' && m.source !== 'tai-verified');
  const host = hostTexts ?? hostTextsOf(turns);
  const taken = new Set(), steps = [], pinned = new Set(live.filter(m => m.pinnedToBriefing).map(m => m.id));
  const add = (step, ids) => { if (pinned.has(step.memoryId) || pinned.has(step.otherId)) return; if (ids.some(id => taken.has(id))) return; ids.forEach(id => taken.add(id)); steps.push({ id: `${step.kind}:${ids.join('+')}`, ...step }); };
  // 1. Anything TIA picked up during a scripted run (Gate M's windows) is not Ty's.
  for (const m of live) {
    if (!LEARNED_SOURCES.has(m.source)) continue;
    if (scriptedWindows.some(w => Number.isFinite(w?.startedAt) && m.createdAt >= w.startedAt && m.createdAt <= (w.endedAt ?? Infinity))) add({ kind: 'drop-scripted', memoryId: m.id }, [m.id]);
  }
  // 2. LocAI's own words (a reminder, a brief, a status) taken in as if Ty had said them (C2).
  for (const m of live) {
    if (!LEARNED_SOURCES.has(m.source) || !host.length) continue;
    const t = norm(m.text);
    if (host.some(h => t.includes(h))) add({ kind: 'drop-host-text', memoryId: m.id }, [m.id]);
  }
  // 3. A noticed memory must still be in Ty's own words: the noticer's grounding and its invented-specifics check,
  //    against what he said in that conversation (the turn records' prompts). Episodes are summaries: not checked.
  const said = new Map();
  for (const t of turns ?? []) { const p = String(t?.text?.prompt ?? '').trim(); if (p && t.sessionId) { if (!said.has(t.sessionId)) said.set(t.sessionId, []); said.get(t.sessionId).push(p); } }
  for (const m of live) {
    if (m.source !== 'tai-noticed' || m.kind === 'episode') continue;
    const prompts = refsOf(m, 'session:').flatMap(s => said.get(s) ?? []);
    if (!prompts.length) continue;   // nothing to check against: left as it is
    const ok = prompts.some(p => grounding(m.text, p) >= GROUNDING && !inventedSpecifics(m.text, p).length);
    if (!ok) add({ kind: 'reground', memoryId: m.id }, [m.id]);
  }
  // 4. Duplicates: the store's own near-duplicate measure; the stronger memory stays.
  const facts = live.filter(m => m.kind !== 'episode').slice(0, 2000);
  for (let i = 0; i < facts.length; i++) for (let j = i + 1; j < facts.length; j++) {
    const a = facts[i], b = facts[j];
    if (wordSimilarity(a.text, b.text) < NEAR_DUPLICATE) continue;
    const [keep, drop] = better(a, b) >= 0 ? [a, b] : [b, a];
    add({ kind: 'merge-duplicate', memoryId: drop.id, keptId: keep.id }, [drop.id, keep.id]);
  }
  // 5. Outdated: the same subject and category said twice; the later stays, unless only the earlier is one Ty asked for.
  for (let i = 0; i < facts.length; i++) for (let j = i + 1; j < facts.length; j++) {
    const a = facts[i], b = facts[j], k = subjectKey(a.subject);
    if (!k || k !== subjectKey(b.subject) || (a.category ?? null) !== (b.category ?? null)) continue;
    let [keep, drop] = a.createdAt >= b.createdAt ? [a, b] : [b, a];
    if (drop.tier === 'core' && keep.tier !== 'core') [keep, drop] = [drop, keep];
    add({ kind: 'supersede-outdated', memoryId: drop.id, keptId: keep.id }, [drop.id, keep.id]);
  }
  // 6. Used in a reply Ty corrected, or asked again within 30 s: a known memory is demoted to noticed (it fades unless
  //    used again uncorrected). Never one Ty asked TIA to remember (core).
  const byId = new Map(live.map(m => [m.id, m]));
  const blamed = new Map();
  for (const t of turns ?? []) {
    const o = t?.outcome;
    if (!o || !(o.ownerCorrection || o.reaskedWithin30s)) continue;
    /* v6.8.8.6 session 4 (D1): only a memory the reply used (memoryUse.mjs replyUsed, the page's own measure) is blamed.
       Before, every memory the turn was given was demoted, used or not. A record without its reply blames none. */
    const said = String(t?.text?.response ?? '');
    for (const s of t?.route?.contextManifest?.supplied ?? []) if (byId.has(s?.id) && said && replyUsed(said, byId.get(s.id).text)) { if (!blamed.has(s.id)) blamed.set(s.id, []); blamed.get(s.id).push(String(t.turnId ?? '').slice(0, 80)); }
  }
  for (const [id, turnIds] of blamed) if (byId.get(id).tier === 'known') add({ kind: 'demote-corrected', memoryId: id, turnIds: turnIds.slice(0, 5) }, [id]);
  // 7. AFM screens pairs the measure cannot settle (similar, same category): the same fact, or one contradicting the other.
  const pairs = [];
  for (let i = 0; i < facts.length && pairs.length < SCREEN_PAIRS_PER_PASS; i++) for (let j = i + 1; j < facts.length && pairs.length < SCREEN_PAIRS_PER_PASS; j++) {
    const a = facts[i], b = facts[j];
    if ((a.category ?? null) !== (b.category ?? null) || taken.has(a.id) || taken.has(b.id) || pinned.has(a.id) || pinned.has(b.id)) continue;
    const sim = wordSimilarity(a.text, b.text);
    if (sim >= SCREEN_BAND.min && sim < SCREEN_BAND.max) pairs.push([a, b]);
  }
  for (const [a, b] of pairs) add({ kind: 'screen-pair', memoryId: a.id, otherId: b.id }, [a.id, b.id]);
  return steps;
}

export const SCREEN_INSTRUCTIONS = 'You compare two things an assistant remembers about its owner, Ty. Say whether they state the same fact (one is a repeat of the other), or whether one contradicts the other (they cannot both be true now). Judge only from the two sentences.';
/* v6.8.8.2 Gate S. Cause found while building S3: these fields said `type: 'boolean'`, and LocAI Senses reads a field's
   `kind` (AppleModelModule.swift, the decide schema: name, kind enum|boolean|string), so the pair screen never had a valid
   schema on the Mac and Gate D's step 7 could not judge a pair. They say `kind` now, as every other typed decision does. */
export const SCREEN_SCHEMA = Object.freeze({ name: 'MemoryPair', fields: [
  { name: 'same_fact', kind: 'boolean', description: 'True if both sentences state the same fact about Ty.' },
  { name: 'contradicts', kind: 'boolean', description: 'True if both cannot be true at the same time.' },
] });

const REASONS = {
  'drop-scripted': 'Picked up during a scripted test run, not from Ty.',
  'drop-host-text': "LocAI's own words (a reminder or status), taken in as if Ty had said them.",
  reground: "Not in Ty's own words from that conversation.",
  'merge-duplicate': 'The same as another memory, which stays.',
  'supersede-outdated': 'An older memory on the same subject; the newer one stays.',
  'demote-corrected': 'Used in a reply Ty corrected or asked again; it now fades unless used again without a correction.',
  'screen-same': 'The same fact as another memory (Apple judged), which stays.',
  'screen-contradicts': 'Contradicted by a newer memory (Apple judged), which stays.',
  'merge-written': 'The same as another memory; the two are now one sentence (Apple\'s private cloud wrote it, Apple on device checked it).',
  'note-private-cloud': 'The note\'s about-Ty lines, rewritten from the tidied memories by Apple\'s private cloud (each line checked against them).',
};
/** v6.8.8.3 Gate 0 (G0.3): the sleep pass's own reason sentences → their step kinds, so a retired memory's learned-log row
 *  can be counted by kind (g0Diagnostics.mjs memoryLife) without reading anything Ty said. */
export const SLEEP_REASON_STEPS = Object.freeze(Object.fromEntries(Object.entries(REASONS).map(([k, v]) => [v, k])));
/** v6.8.8.2 Gate S (S3): who proposed a change and who judged it (rules: LocAI's own measure; afm: Apple on device; pcc:
 *  Apple's private cloud). */
const BRAINS = Object.freeze({ pccReplay: { proposed: 'pcc', judged: 'replay' }, rules: { proposed: 'rules', judged: 'rules' }, afm: { proposed: 'afm', judged: 'afm' }, rulesAfm: { proposed: 'rules', judged: 'afm' }, pccAfm: { proposed: 'pcc', judged: 'afm' }, pccRules: { proposed: 'pcc', judged: 'rules' }, afmAfm: { proposed: 'afm', judged: 'afm' } });

/** The journal and the change log: append-only JSON lines, folded on read. */
function jsonl(file) {
  return {
    file,
    append(row) { mkdirSync(join(file, '..'), { recursive: true }); appendFileSync(file, JSON.stringify(row) + '\n', { mode: 0o600 }); return row; },
    rows() { if (!existsSync(file)) return []; const out = []; for (const l of readFileSync(file, 'utf8').split('\n')) { if (!l.trim()) continue; try { out.push(JSON.parse(l)); } catch { /* a torn last line is skipped */ } } return out; },
    rewrite(rows) { const tmp = `${file}.tmp`; writeFileSync(tmp, rows.map(r => JSON.stringify(r) + '\n').join(''), { mode: 0o600 }); renameSync(tmp, file); },
  };
}

export function sleepDirFor(selfRoot) { return join(selfRoot, '.locai', 'tai', 'sleep'); }

/**
 * @param deps { dir, memory: () => store, turns: () => records (newest first), decide?(prompt, instructions, schema, signal),
 *   conversationLive(), critical(), idleWork(), now?, log?, setTimer?, clearTimer?, autoTick? }
 */
export function createSleepService({ dir, memory, turns = () => [], decide = null, conversationLive = () => false, critical = () => false, idleWork = () => true,
  now = () => Date.now(), log = () => {}, setTimer = setInterval, clearTimer = clearInterval, autoTick = true,
  /* v6.8.8.2 D5–D7: the routing rules (owner pins win), setting a pin, and the routing set the replay guards with
     ({ samples, router: { instructions, schema } }, scripts/tai-native/evals/datasets/routing-accuracy.json). */
  rules = () => ({ rules: [] }), setPin = null, routingSet = () => null,
  /* v6.8.8.9 s8 (Gate T, T1): the model on this Mac, for the local student's free answers and its dream tests: { key(), label(),
     loaded(), load(), unload(), ask({ messages, tools, signal }) → { text, tool } | null }. Null: no local student. */
  local = null,
  /* v6.8.8.2 Gate S (S3): Apple's private cloud through the launcher's fm serve client: { ready(), quota() → {appleState},
     chat({messages, signal}) → {text, receipt} }. Null: on-device only. */
  pcc = null,
  /* v6.8.8.3 Gate F: practice. { dir (the playbooks folder), browser() → a LocAI Browser session on loopback with the
     made-up practice site (sleepPractice.mjs) }. Null: no practice step. */
  practice = null,
  /* v6.8.8.8 s2 (S2): the records of named turns and of their conversations' first turns, for evidence the newest records
     no longer hold (telemetry.mjs turnsWithConversations). Null: the newest records only. */
  turnsByIds = null,
  /* v6.8.8.8 s8 (Gate R2): the app's own command read on this Mac (the probe's bundle, through LocAI Senses; nothing runs):
     { read(text, choices) → CommandRead, kindOf: READ_KIND_OF }. Null: the score step is skipped. */
  commandReader = null,
  /* v6.8.8.8 s10 (A6): the commit the launcher was started from (git rev-parse HEAD), kept on each pass's plan row so night-1
     says which build planned a pass. Null: not known. */
  launcherSha = null } = {}) {
  const launcherCommit = typeof launcherSha === 'string' && /^[0-9a-f]{7,40}$/.test(launcherSha) ? launcherSha.slice(0, 12) : null;
  const journal = jsonl(join(dir, 'journal.jsonl')), changes = jsonl(join(dir, 'changes.jsonl'));
  const stateFile = join(dir, 'state.json'), lessonsFile = join(dir, 'lessons.json');
  /* D7: the learned-lessons slice the routing decision reads (its revision rises with every change). */
  // E6: the working habits kept (each with its seat, category, text and whether its watch has proven it).
  const habitsFile = join(dir, 'habits.json');
  const readHabits = () => { try { const j = JSON.parse(readFileSync(habitsFile, 'utf8')); return { rev: Number(j.rev) || 0, habits: Array.isArray(j.habits) ? j.habits : [] }; } catch { return { rev: 0, habits: [] }; } };
  const writeHabits = (habits) => { const next = { rev: readHabits().rev + 1, habits }; mkdirSync(dir, { recursive: true }); writeFileSync(habitsFile, JSON.stringify(next), { mode: 0o600 }); return next; };
  /* v6.8.8.8 s8 (Gate M): the teacher's rows (sleepTeacher.mjs), kept on this Mac beside each turn's id: what the page sent
     (the private cloud's request for a paid turn, the paid answer and its first tool; or one of Ty's lessons, `askedFor`)
     and the free answers sleep got for them. Append-only, folded on read, pruned to the newest TEACHER_ROWS_KEPT. */
  const teacher = jsonl(join(dir, 'teacher.jsonl'));
  /* v6.8.8.8 s8 (Gate R2): one row per scored sentence (its turn id, kinds and codes; never his words). */
  const readScores = jsonl(join(dir, 'read-score.jsonl'));
  const readWeek = () => readScoreWeek(readScores.rows(), { now: now() });
  const teacherRows = () => {
    const by = new Map();
    // v6.8.8.9 s8 (T1): one row per turn and student (exampleKey); a free answer names its student (none: the private cloud).
    for (const r of teacher.rows()) {
      const k = exampleKey(r);
      if (r?.kind === 'ask' && r.askedTurnId) by.set(k, { ...(by.get(k)?.free ? { free: by.get(k).free } : {}), ...r });
      else if (r?.kind === 'free' && by.has(k)) by.set(k, { ...by.get(k), free: { text: r.text ?? '', tool: r.tool ?? null, at: r.at, by: 'sleep' } });
      else if (r?.kind === 'forget') by.delete(k);
    }
    return [...by.values()].sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  };
  const keepTeacherRow = (body) => {
    const row = teacherRow(body, now());
    if (!row) return { ok: false, code: 'not-a-row' };
    teacher.append({ kind: 'ask', ...row });
    // T5, T7: favorites are never trimmed; the rest by rows and bytes, newest kept.
    const rows = teacherRows(), keep = examplesKept(rows);
    if (keep.size < rows.length) teacher.rewrite(teacher.rows().filter(r => r?.kind !== 'forget' && keep.has(exampleKey(r))));
    return { ok: true, askedFor: row.askedFor };
  };
  /** T5: a star pressed again removes its example; T7: a conversation deleted takes its examples with it. */
  const forgetExamples = (pick) => { const rows = teacher.rows(), left = rows.filter(r => !pick(r)); if (left.length === rows.length) return 0; teacher.rewrite(left.filter(r => r?.kind !== 'forget')); return rows.length - left.length; };
  const readLessons = () => { try { const j = JSON.parse(readFileSync(lessonsFile, 'utf8')); return { rev: Number(j.rev) || 0, lessons: Array.isArray(j.lessons) ? j.lessons : [] }; } catch { return { rev: 0, lessons: [] }; } };
  const writeLessons = (lessons) => { const next = { rev: readLessons().rev + 1, lessons }; mkdirSync(dir, { recursive: true }); const tmp = `${lessonsFile}.tmp`; writeFileSync(tmp, JSON.stringify(next), { mode: 0o600 }); renameSync(tmp, lessonsFile); return next; };
  const readState = () => { try { return { paused: false, noteDue: false, seenUpTo: 0, lastConversationAt: null, ...JSON.parse(readFileSync(stateFile, 'utf8')) }; } catch { return { paused: false, noteDue: false, seenUpTo: 0, lastConversationAt: null }; } };
  const writeState = (patch) => { const next = { ...readState(), ...patch }; mkdirSync(dir, { recursive: true }); const tmp = `${stateFile}.tmp`; writeFileSync(tmp, JSON.stringify(next), { mode: 0o600 }); renameSync(tmp, stateFile); return next; };
  let running = null, runningSince = null, ctl = null, lastYield = null, ticker = null;
  /** S2b: the replay's "before" results per schema shape, for the pass in hand (keyed inside by the live lessons slice). */
  const baselines = new Map();
  // v6.8.8.6 session 4 (Gate E): the lesson library and the Hub's job lessons the page shares (sleepHeavy.mjs).
  const library = libraryStore(dir), hubLessons = hubLessonsStore(dir);

  const conversationAt = () => { const st = readState(); const latest = (() => { try { return turns()?.[0]?.at ?? null; } catch { return null; } })(); return Math.max(st.lastConversationAt ?? 0, latest ?? 0) || null; };
  /* v6.8.8.8 s2 (S1): every part of sleep reads Ty's turns through this one door, never the replay's or any scripted
     window's (testRun.mjs): working habits, routing lessons and drafts, the heavier step, practice's and the lessons'
     watch, the fit, the week's friction and the dry run. Only "when did he last talk" (conversationAt) reads them all. */
  const ownTurns = () => { let recs = []; try { recs = turns() ?? []; } catch { recs = []; } return testRunNow(recs).own(recs); };
  function testRunNow(recs) { let windows = []; try { windows = memory()?.scriptedWindows?.() ?? []; } catch { windows = []; } return testRunOf({ turns: recs, windows }); }
  const gate = (scheduled) => mayRun({ now: now(), live: !!conversationLive(), critical: !!critical(), idleWork: idleWork() !== false, paused: readState().paused, lastConversationAt: conversationAt(), scheduled });

  /* v6.8.8.2 Gate S (S3): the private cloud's calls in the last PCC_NIGHT_MS (journal `pcc` rows), and one call. */
  const pccUsed = () => journal.rows().filter(r => r.type === 'pcc' && r.at > now() - PCC_NIGHT_MS).length;
  /* v6.8.8.7 s2 (A4): the launcher's account decides (pcc.plan: the limit, the checks' budget, sleep's share, the reserve),
     not Apple's gauge. `planned` is what the pass may still spend; the plan says, in words, what fits now. */
  async function pccNow() {
    if (!pcc) return { available: false, why: 'not-wired', left: 0 };
    let ready = false, plan = null;
    try { ready = !!pcc.ready(); } catch { ready = false; }
    const used = pccUsed();
    if (ready) { try { plan = (await pcc.plan?.(Math.max(1, PCC_CALLS_PER_NIGHT - used))) ?? null; } catch { plan = null; } }
    return privateCloudFor({ ready, plan, used });
  }
  /* v6.8.8.3 Gate 0 (G0.2): the step each call was spent on (`stepNow`, set by the pass), so the journal says what the
     night's calls bought; and a quiet pass (no new turns since the last pass that mined) makes none. */
  let stepNow = null;
  const quietPasses = new Set();
  /** One private-cloud call when it may be made now (fm serve ready, quota below the limit, the nightly cap). Journalled. */
  /* v6.8.8.8 s8 (Gate M): `tools` offers her turn tools (none is run: the first one called is only noted, `tool`);
     `evenQuiet` lets the teacher spend in a quiet pass on rows it has not used yet. */
  async function pccAsk(passId, what, messages, signal, { tools = null, evenQuiet = false } = {}) {
    if (quietPasses.has(passId) && !evenQuiet) return { text: null, why: 'no-new-turns' };
    const may = await pccNow();
    if (!may.available) return { text: null, why: may.why };
    let tool = null;
    const r = await pcc.chat({ messages, signal, ...(tools?.length ? { tools, onTool: (name) => { tool ??= typeof name === 'string' ? name.slice(0, 40) : null; } } : {}) });
    journal.append({ type: 'pcc', passId, at: now(), what, ...(stepNow ? { stepId: stepNow.id, step: stepNow.kind } : {}), ok: !!r?.receipt?.ok, ms: r?.receipt?.totalMs ?? null });
    return r?.receipt?.ok ? { text: String(r.text ?? ''), tool } : { text: null, tool: null, why: String(r?.receipt?.error?.code ?? 'failed').slice(0, 40) };
  }
  /** Gate M: the teacher's private-cloud calls in the last PCC_NIGHT_MS (its journal `pcc` rows: what `teacher-…`). */
  const teacherUsed = () => journal.rows().filter(r => r.type === 'pcc' && typeof r.what === 'string' && r.what.startsWith('teacher-') && r.at > now() - PCC_NIGHT_MS).length;
  const afmValues = async (prompt, instructions, schema, signal) => (decide ? (await decide(prompt, instructions, schema, signal))?.values ?? null : null);
  const afmPair = async (x, y, signal) => { const v = await afmValues(`First: ${x}\nSecond: ${y}`, SCREEN_INSTRUCTIONS, SCREEN_SCHEMA, signal); return pairVerdict(v); };
  /** S1: a candidate tried, with its replay verdict, remembered (skipped later unless new evidence arrives). */
  // G0.2: keyed by what the candidate is about (sleepLearn.mjs candidateKey), never its wording.
  /* v6.8.8.6 session 4 (D4, D5): a verdict that is pending (a check could not run) or interrupted (a conversation started,
     or the pass yielded) is not evidence: the candidate is not remembered as tried, so a later pass tries it again. */
  const rememberTried = (c, verdict) => { if (verdict?.pending || verdict?.interrupted) return; const t = readState().tried ?? {}; t[c.key ?? candidateKey(c)] = { at: now(), keep: !!verdict?.keep, ...(c.fields ? { fields: Object.keys(c.fields) } : {}) }; const keys = Object.keys(t); for (const k of keys.slice(0, Math.max(0, keys.length - 500))) delete t[k]; writeState({ tried: t }); };

  /** The pass the journal has not finished (it resumes there), and when the last one finished. */
  function journalState() {
    const rows = journal.rows();
    const plans = new Map(), done = new Map(), finished = new Map();
    for (const r of rows) {
      if (r.type === 'plan') plans.set(r.passId, r);
      else if (r.type === 'done') { if (!done.has(r.passId)) done.set(r.passId, new Set()); done.get(r.passId).add(r.stepId); }
      else if (r.type === 'finished') finished.set(r.passId, r);
    }
    const open = [...plans.values()].filter(p => !finished.has(p.passId)).at(-1) ?? null;
    const last = [...finished.values()].at(-1) ?? null;
    return { open, done: open ? done.get(open.passId) ?? new Set() : new Set(), lastFinished: last, rows };
  }

  /** G0.2: what a pass would learn from. `quiet` when no turn arrived since the last pass that mined (then it plans no
   *  learn or draft steps); `draftsLeft` is the nightly cap (LESSONS_PER_NIGHT, Ty's "up to 3 drafted lessons a night")
   *  less the drafts already made in the last PCC_NIGHT_MS (journal `dream` lesson rows) and this pass's rule lessons. */
  function planLearning(recs, st, rows) {
    const pins = Object.fromEntries((safeRules().rules ?? []).filter(r => r.pin).map(r => [r.intent, r.pin]));
    const draftsUsed = (rows ?? []).filter(r => r.type === 'dream' && r.what === 'lesson' && r.at > now() - PCC_NIGHT_MS).length;
    const mined = mineFriction(recs, { since: now() - MINE_WINDOW_DAYS * 86_400_000, known: { pins, lessons: readLessons().lessons }, dismissed: st.dismissed ?? [], tried: st.tried ?? {}, draftsLeft: LESSONS_PER_NIGHT - draftsUsed });
    const draftsLeft = Math.max(0, LESSONS_PER_NIGHT - draftsUsed - mined.candidates.filter(c => c.kind === 'decision-lesson').length);
    mined.draftable = mined.draftable.slice(0, draftsLeft);
    const newest = Math.max(0, ...(recs ?? []).map(r => (Number.isFinite(r?.at) ? r.at : 0)));
    const lastMinedAt = st.lastMined?.at ?? st.minedUpTo ?? null;
    return { mined, quiet: Number.isFinite(lastMinedAt) && !(newest > lastMinedAt), draftsLeft, draftsUsed, lastMinedAt };
  }

  function record(change) {
    assertAllowed(change.kind);
    return changes.append({ type: 'change', id: `chg-${randomBytes(6).toString('hex')}`, at: now(), ...change });
  }

  function safeRules() { try { return rules() ?? { rules: [] }; } catch { return { rules: [] }; } }
  /** D6–D7: one candidate replayed, and applied when it is kept. A dropped candidate is journalled with its scores. */
  async function learn(c, passId, stepId, signal) {
    if (c.kind === 'routing-pin') {
      const owner = (safeRules().rules ?? []).find(r => r.intent === c.intent && r.pin);
      if (owner || !setPin) return { result: [], verdict: { keep: false, why: owner ? 'owner-pin' : 'no-pin-store' } };
      const verdict = replayPin({ candidate: c });   // S2b: evidence, not a replay
      if (!verdict.keep) return { result: [], verdict };
      setPin(c.intent, 'deep', `Sleep pass: ${c.why}`.slice(0, 300));
      return { result: [record({ kind: 'routing-pin', passId, stepId, intent: c.intent, pin: 'deep', previous: null, candidateId: c.id, candidateKey: c.key ?? candidateKey(c), reason: c.why, evidence: { turnIds: c.sources, rates: c.evidence ?? null }, brains: BRAINS.rules })], verdict };
    }
    if (c.kind === 'decision-lesson') {
      const set = routingSet();
      if (!decide || !set?.router) return { result: [], verdict: { keep: false, why: 'no-model' } };
      const all = ownTurns() ?? [], live = readLessons().lessons;
      /* v6.8.8.2 Gate S (S2): a continues_topic lesson is replayed as such decisions are asked: with the exchange its turn
         continued (the record before it in the conversation), and the schema with that field (the routing set's
         `exchangeField`, the app's router/intents.ts CONTINUES_TOPIC_FIELD). */
      const topic = Object.prototype.hasOwnProperty.call(c.fields ?? {}, 'continues_topic');
      if (topic && !set.exchangeField) return { result: [], verdict: { keep: false, why: 'no-exchange-field' } };
      const prevOf = topic ? previousInSession(all) : null;
      const sources = c.sources.map(id => all.find(r => r.turnId === id)).filter(Boolean).map(r => {
        const text = String(r.text?.prompt ?? ''), p = prevOf?.get(r);
        return { text: topic && p ? exchangePrompt(text, { said: String(p.text?.prompt ?? '').slice(0, 300), reply: String(p.text?.response ?? '').slice(-500) }) : text };
      }).filter(s => s.text);
      const schema = topic ? { ...set.router.schema, fields: [...set.router.schema.fields, set.exchangeField] } : set.router.schema;
      // S2b: the routing set's "before" side, cached for this pass while the live lessons stay the same.
      const full = await replayLesson({ lesson: c, sources, dataset: set.samples, decide, instructions: set.router.instructions, schema, live, signal, baseline: baselines.get(topic ? 'topic' : 'plain') ?? null });
      baselines.set(topic ? 'topic' : 'plain', full.baseline);
      const { baseline: _b, ...verdict } = full;
      if (!verdict.keep) return { result: [], verdict };
      /* v6.8.8.3 Gate E5: each source turn said three other ways (the private cloud writes them, inside its budget; Apple on
         device when it cannot), kept only in the journal. Written only for a lesson the replay accepted. Without at least two
         usable variations per source a lesson cannot be shown to be more than one sentence, so it is not kept. */
      const variations = [];
      for (const r of c.sources.map(id => all.find(x => x.turnId === id)).filter(Boolean)) {
        const text = String(r.text?.prompt ?? '').replace(/\s+/g, ' ').trim();
        if (!text) continue;
        const asked = await pccAsk(passId, 'variations', variationMessages({ text }), signal);
        let list = asked.text != null ? checkVariations(asked.text, { text }) : [], by = 'pcc';
        if (list.length < VARIATIONS) { by = 'afm'; const v = await afmValues(`The message: ${text}`, VARIATION_INSTRUCTIONS, VARIATION_SCHEMA, signal).catch(e => { if (signal?.aborted) throw e; return null; });   /* D5: a cut-off call is not evidence */ list = v ? checkVariations(v, { text }) : list; }
        journal.append({ type: 'dream', passId, at: now(), stepId, what: 'variations', proposed: list.length ? by : 'none', verdict: list.length >= VARIATIONS_MUST_FIX ? 'written' : 'none', turnId: r.turnId, variations: list });
        const p = prevOf?.get(r);
        variations.push(list.map(t => ({ text: topic && p ? exchangePrompt(t, { said: String(p.text?.prompt ?? '').slice(0, 300), reply: String(p.text?.response ?? '').slice(-500) }) : t })));
      }
      const varied = await replayVariations({ lesson: c, variations, decide, instructions: set.router.instructions, schema, live, signal, mustFix: VARIATIONS_MUST_FIX });
      verdict.variations = { n: varied.n, fixed: varied.fixed, mustFix: varied.mustFix, ...(varied.unavailable ? { unavailable: varied.unavailable } : {}) };
      if (varied.pending) return { result: [], verdict: { ...verdict, keep: false, pending: true, why: 'check-unavailable' } };
      if (!varied.keep) return { result: [], verdict: { ...verdict, keep: false, why: varied.n ? 'variations-not-fixed' : 'no-variations' } };
      const lesson = { id: `lsn-${randomBytes(4).toString('hex')}`, text: c.text, fields: c.fields, intent: c.intent, at: now(), proven: false, candidateId: c.id };
      const { kept, dropped } = lessonsSlice([...live, lesson]);
      writeLessons(kept);
      const out = [record({ kind: 'decision-lesson', passId, stepId, intent: c.intent, lesson, candidateId: c.id, candidateKey: c.key ?? candidateKey(c), reason: c.why, replay: verdict, evidence: { turnIds: c.sources }, brains: c.proposedBy === 'pcc' ? BRAINS.pccAfm : c.proposedBy === 'afm' ? BRAINS.afmAfm : BRAINS.rulesAfm })];
      for (const d of dropped) out.push(record({ kind: 'decision-lesson', passId, stepId, intent: d.intent, lesson: d, removed: true, reason: 'The lessons slice is full; the oldest unproven lesson left first.' }));
      return { result: out, verdict };
    }
    return { result: [], verdict: { keep: false, why: 'unknown-kind' } };
  }
  /** v6.8.8.3 Gate E6: working habits (sleepHabits.mjs). Apple labels this week's steering turns (a typed judgement, cached
   *  per turn so no turn is labelled twice); a kind of steering seen in two separate conversations is drafted into one
   *  sentence (the private cloud, else Apple), Apple checks the sentence is about that category and nothing else, and the
   *  dream test decides: the seat's own brain answers the source turns with and without it and Apple judges each pair
   *  against what Ty said. At most HABITS_PER_PASS a pass. A deep-seat habit needs the private cloud for its test; when
   *  it is not available the candidate waits (nothing is spent on it and nothing is remembered against it). */
  async function learnHabits(passId, stepId, signal) {
    if (!decide) return [];
    let recs = []; try { recs = ownTurns() ?? []; } catch { recs = []; }
    const st = readState(), labels = { ...(st.habitLabels ?? {}) };
    const pairs = steeringPairs(recs, { since: now() - HABIT_WINDOW_DAYS * 86_400_000 });
    let asked = 0;
    for (const p of pairs) {
      if (signal?.aborted) return [];
      if (Object.prototype.hasOwnProperty.call(labels, p.nextTurnId) || asked >= HABIT_LABELS_PER_PASS) continue;
      asked++;
      const v = await afmValues(steerPrompt(p), STEER_INSTRUCTIONS, STEER_SCHEMA, signal).catch(e => { if (signal?.aborted) throw e; return undefined; });
      if (v === undefined) continue;   // Apple did not answer: asked again another night
      labels[p.nextTurnId] = steerKey(p, v);
    }
    const keys = Object.keys(labels); for (const k of keys.slice(0, Math.max(0, keys.length - 400))) delete labels[k];
    writeState({ habitLabels: labels });
    const live = readHabits().habits;
    const candidates = habitCandidates(pairs.map(pair => ({ pair, label: labels[pair.nextTurnId] ?? null })), { now: now(), known: live, dismissed: st.dismissed ?? [] })
      .filter(c => !(st.tried ?? {})[c.key] || (st.tried[c.key].evidenceAt ?? 0) < c.evidenceAt);
    const out = [];
    /* v6.8.8.6 session 4 (D5). Before, every Apple call here ended in .catch(() => null), which also swallowed a call cut
       off by a conversation starting: the dream test then read an empty answer or a 'same' judgment, and the habit was
       remembered as rejected until newer evidence came. Now a cut-off call ends the step (the pass yields; nothing is
       recorded and it runs again later), and a call that failed is unavailable: the candidate waits, not rejected. */
    const cut = (e) => { if (signal?.aborted) throw e; return UNAVAILABLE; };
    const waits = (c, why) => journal.append({ type: 'dream', passId, at: now(), stepId, what: 'habit', verdict: 'waiting', why, key: c.key });
    for (const c of candidates.slice(0, HABITS_PER_PASS)) {
      if (signal?.aborted) break;
      const cloud = await pccNow();
      if (c.seat === 'deep' && !cloud.available) { journal.append({ type: 'dream', passId, at: now(), stepId, what: 'habit', verdict: 'waiting', why: `private-cloud:${cloud.why}`, key: c.key }); continue; }
      // The sentence: the private cloud writes it when it may, Apple on device otherwise.
      const drafted = await pccAsk(passId, 'habit', habitMessages(c), signal);
      let text = drafted.text != null ? checkHabitDraft(drafted.text) : null, proposed = 'pcc';
      if (!text) { proposed = 'afm'; const v = await afmValues(habitMessages(c)[1].content, HABIT_DRAFT_INSTRUCTIONS, HABIT_DRAFT_SCHEMA, signal).catch(cut); if (v === UNAVAILABLE) { waits(c, 'check-unavailable:draft'); continue; } text = checkHabitDraft(v); }
      const fail = (why, extra = {}) => { journal.append({ type: 'dream', passId, at: now(), stepId, what: 'habit', proposed: text ? proposed : 'none', verdict: 'rejected', why, key: c.key, ...extra }); const t = readState().tried ?? {}; t[c.key] = { at: now(), keep: false, evidenceAt: c.evidenceAt }; writeState({ tried: t }); };
      if (!text) { fail('no-draft'); continue; }
      const aboutV = await afmValues(text, ABOUT_INSTRUCTIONS, ABOUT_SCHEMA, signal).catch(cut);
      if (aboutV === UNAVAILABLE) { waits(c, 'check-unavailable:about'); continue; }
      const about = aboutV?.about;
      if (about !== c.category) { fail(`about:${String(about ?? 'unknown').slice(0, 24)}`); continue; }
      const answer = c.seat === 'apple'
        ? async (system, question) => { const v = await afmValues(question, system, DREAM_ANSWER_SCHEMA, signal).catch(cut); return v === UNAVAILABLE ? '' : v?.answer ?? ''; }
        : async (system, question) => (await pccAsk(passId, 'habit-dream', [{ role: 'system', content: system }, { role: 'user', content: question }], signal)).text ?? '';
      const judge = async (prompt) => { const v = await afmValues(prompt, JUDGE_INSTRUCTIONS, JUDGE_SCHEMA, signal).catch(cut); return v === UNAVAILABLE ? null : v?.better ?? 'same'; };
      const test = await dreamTest({ habit: text, fence: HABIT_FENCE, sources: c.sources, answer, judge });
      if (signal?.aborted) break;   // D5: a test cut short by a conversation is not evidence
      // D6: comparisons from fewer than two conversations decide nothing yet: the candidate waits for more.
      if (test.conversations < HABIT_MIN_CONVERSATIONS) { waits(c, `too-few-conversations:${test.conversations}`); continue; }
      if (!test.keep) { fail('dream-test', { pairs: test.pairs, withWins: test.withWins, withoutWins: test.withoutWins, conversations: test.conversations }); continue; }
      const habit = { id: `hab-${randomBytes(4).toString('hex')}`, key: c.key, category: c.category, direction: c.direction, intent: c.intent, seat: c.seat, text, at: now(), proven: false };
      const all = [...live, habit], slice = habitsSlice(all, c.seat);
      const keptIds = new Set([...slice.kept.map(h => h.id), ...all.filter(h => h.seat !== c.seat).map(h => h.id)]);
      if (!keptIds.has(habit.id)) { fail('no-room'); continue; }   // only proven habits fill the cap: the new one would be the one left out
      writeHabits(all.filter(h => keptIds.has(h.id)));
      journal.append({ type: 'dream', passId, at: now(), stepId, what: 'habit', proposed, judged: 'afm', verdict: 'kept', key: c.key, pairs: test.pairs, withWins: test.withWins });
      out.push(record({ kind: 'working-habit', passId, stepId, intent: c.intent, habit, candidateId: c.key, candidateKey: c.key, text,
        reason: `Ty steered the same way (${c.category}, ${c.direction}) in ${c.conversations} conversations this week.`,
        evidence: { turnIds: c.sources.map(p => p.turnId), conversations: c.conversations, judgedConversations: test.conversations, pairs: test.pairs, withWins: test.withWins, withoutWins: test.withoutWins, seat: c.seat }, brains: proposed === 'pcc' ? BRAINS.pccAfm : BRAINS.afmAfm }));
      for (const d of slice.dropped) out.push(record({ kind: 'working-habit', passId, stepId, intent: d.intent, habit: d, removed: true, text: d.text, reason: 'The habits layer is full; the oldest unproven habit left first.' }));
    }
    return out;
  }
  /** v6.8.8.8 s8 (Gate R1, R2): his own sentences a deep brain read, labelled (sleepRead.mjs readLabelOf), read again on
   *  this Mac by the app's own read, at most READ_SCORE_PER_NIGHT a night, newest first; no private-cloud call. */
  async function scoreReads(passId, stepId, signal) {
    if (!commandReader) return [];
    /* v6.8.8.8 s9 (Y7). Ty's night of 12-12 read 0 sentences in six passes, and this step wrote nothing when it scored
       nothing, so no receipt could say why. Every pass now journals what it found, as counts and one code: `wired` false
       never reaches here (the step is not planned); 'no-labels' (no turn a deep brain read on this Mac this week: a turn
       of a test run is left out, `testRun` counts them), 'all-scored', 'cap' (the night's READ_SCORE_PER_NIGHT reached),
       'stopped' (a conversation began), 'scored'. A turn of a probe's scripted window that he spoke (not the replay's
       made-up turns, `replay: true`) is his sentence and is scored: the score only measures, it changes nothing. */
    let all = []; try { all = turns() ?? []; } catch { all = []; }
    const tr = testRunNow(all), recs = all.filter(r => r?.replay !== true);
    const done = new Set(readScores.rows().map(r => r.turnId)), night = readScores.rows().filter(r => (r.scoredAt ?? 0) > now() - PCC_NIGHT_MS).length;
    const withLabel = recs.map(r => ({ r, label: readLabelOf(r) })).filter(x => x.label && x.r.turnId);
    const labelled = withLabel.filter(x => !done.has(x.r.turnId)).sort((a, b) => (b.r.at ?? 0) - (a.r.at ?? 0));
    // The choices the read is given: his browsers (LocAI Senses) and the shortcuts his own turns ran.
    const shortcuts = [...new Set(recs.flatMap(r => (r?.route?.macCommand?.steps ?? []).filter(s => s?.cmd?.kind === 'shortcut' && typeof s.cmd.name === 'string').map(s => s.cmd.name)))].slice(0, 20);
    let n = 0, failed = 0, code = !withLabel.length ? 'no-labels' : !labelled.length ? 'all-scored' : 'scored';
    for (const { r, label } of labelled) {
      if (signal?.aborted) { code = 'stopped'; break; }
      if (n + night >= READ_SCORE_PER_NIGHT) { code = 'cap'; break; }
      let read;
      try { read = await commandReader.read(String(r.text.prompt), { shortcuts, ...(Number.isFinite(r.at) ? { at: r.at } : {}) }, signal); }   // s10 (A2): his sentence's drafts read at its own time
      catch (e) { if (signal?.aborted) throw e; failed++; read = { commands: [], error: String(e?.code ?? 'failed'), trace: { why: null, calls: [] } }; }
      readScores.append({ ...scoreRead({ turnId: r.turnId, at: r.at, label, read, kindOf: commandReader.kindOf ?? {} }), scoredAt: now(), passId });
      n++;
    }
    // v6.8.8.9 s1 Gate E (E2): `readBound`, his turns since the last night whose read on this Mac reached its bound.
    journal.append({ type: 'read-score', passId, at: now(), stepId, scored: n, failed, labelled: withLabel.length, waiting: labelled.length - n,
      readBound: recs.filter(x => x?.route?.commandFirst?.readBound === true && (x.at ?? 0) > now() - PCC_NIGHT_MS).length, testRun: all.filter(r => r?.replay === true).length, scriptedSpoken: recs.filter(r => tr.turn(r)).length, code });
    return [];
  }
  /** v6.8.8.8 s8 (Gate M2, N2): the week's own turns the private cloud answered and Ty re-asked or corrected (frictionOf),
   *  with no restricted source, not yet taught: each with his words, its answer and first tool, and the conversation's
   *  exchanges before it (for the paid model to be asked the same turn). Text stays on this Mac (loopback only). */
  // v6.8.8.9 s8 (T6): for the seat in use (`brain`: pcc, or qwen for the model on this Mac).
  function teacherCases({ limit = 10, brain = 'pcc' } = {}) {
    let recs = []; try { recs = ownTurns() ?? []; } catch { recs = []; }
    const taught = new Set(teacherRows().filter(r => r.askedFor).map(r => r.askedTurnId)), since = now() - HABIT_WINDOW_DAYS * 86_400_000;
    const prevOf = previousInSession(recs.filter(r => r?.mode === 'qwen-apple'));
    const bySession = new Map();
    for (const r of recs) if (r?.sessionId) { if (!bySession.has(r.sessionId)) bySession.set(r.sessionId, []); bySession.get(r.sessionId).push(r); }
    const out = [];
    for (const r of [...recs].sort((a, b) => (b.at ?? 0) - (a.at ?? 0))) {
      if (out.length >= limit) break;
      if ((r?.at ?? 0) < since || r?.route?.deepBrain !== brain || !r.askedTurnId || taught.has(r.askedTurnId) || r.route?.macCommand) continue;
      if (Array.isArray(r.restricted) && r.restricted.length) continue;
      const f = frictionOf(r, prevOf.get(r) ?? null);
      if (!(f.includes('re-asked') || f.includes('corrected'))) continue;
      const prompt = String(r.text?.prompt ?? '').trim(), response = String(r.text?.response ?? '').trim();
      if (!prompt || !response) continue;
      const before = (bySession.get(r.sessionId) ?? []).filter(x => (x.at ?? 0) < r.at && !(Array.isArray(x.restricted) && x.restricted.length)).sort((a, b) => a.at - b.at).slice(-4)
        .map(x => ({ prompt: String(x.text?.prompt ?? '').slice(0, 2000), response: String(x.text?.response ?? '').slice(0, 2000) }));
      out.push({ askedTurnId: r.askedTurnId, sessionId: r.sessionId, at: r.at, intent: typeof r.route?.intent === 'string' ? r.route.intent : 'unknown', prompt: prompt.slice(0, 2000), response: response.slice(0, 4000),
        tool: Array.isArray(r.route?.deepTool?.called) ? r.route.deepTool.called[0] ?? null : null, history: before, why: f.includes('corrected') ? 'corrected' : 're-asked' });
    }
    return out;
  }
  /** v6.8.8.8 s8 (Gate M, and M2's N4): the teacher (sleepTeacher.mjs). M2: the private cloud answers up to
   *  TEACHER_FREE_PER_NIGHT of his qualifying paid turns as the deep seat would be asked them (tools offered, none run).
   *  M3: LocAI compares the first tools; Apple on device says how the words differ. M4: a difference seen in two
   *  conversations is drafted, about-checked and proven against the paid answers (referenceDreamTest), inside the teacher's
   *  own cap within sleep's. Kept as a working habit with `source: 'reference'` (the private cloud's prompt only). */
  /* v6.8.8.9 s8 (Gate T): `student` 'local' asks the model on this Mac (localAsk), never the private cloud: its free answers
     and its dream tests, at most LOCAL_TEACHER_PER_NIGHT a night, outside the teacher's private-cloud cap; the model is
     loaded for the pass and left as it was found. Its habits carry `student: 'local'` (routerExtras habits.local). */
  async function learnFromReference(passId, stepId, signal, student = 'pcc') {
    const isLocal = student === 'local';
    if (isLocal ? !local : !pcc) return [];
    let loadedHere = false;
    if (isLocal) { try { if (!local.loaded()) { await local.load(); loadedHere = true; } } catch { journal.append({ type: 'teacher-sum', passId, at: now(), stepId, student, qualified: 0, free: 0, diffs: {}, candidates: 0, kept: 0, why: 'local-not-loaded' }); return []; } }
    try { return await learnFor(passId, stepId, signal, student); }
    finally { if (loadedHere) { try { await local.unload(); } catch { /* left loaded: the launcher's idle stop ends it */ } } }
  }
  /** T1: the local student's asks in the last PCC_NIGHT_MS (its journal rows). */
  const localUsed = () => journal.rows().filter(r => r.type === 'local-ask' && r.at > now() - PCC_NIGHT_MS).length;
  async function localAsk(passId, what, request, signal) {
    if (localUsed() >= LOCAL_TEACHER_PER_NIGHT) return { text: null, why: 'local-budget' };
    if (conversationLive()) return { text: null, why: 'conversation-live' };
    let r = null; try { r = await local.ask({ messages: request.messages, tools: request.tools ?? null, signal }); } catch { r = null; }
    journal.append({ type: 'local-ask', passId, at: now(), what, ok: !!r });
    return r ? { text: String(r.text ?? ''), tool: typeof r.tool === 'string' ? r.tool.slice(0, 40) : null } : { text: null, why: 'failed' };
  }
  async function learnFor(passId, stepId, signal, student) {
    const isLocal = student === 'local';
    const ask = (what, request) => (isLocal ? localAsk(passId, what, request, signal) : pccAsk(passId, what, request.messages, signal, { tools: request.tools ?? null, evenQuiet: true }));
    /* v6.8.8.8 s9 (Y8): what the teacher did this pass, journaled once (counts and codes, never words): the paid turns that
       qualified (pairs), the free answers it made, the differences found by kind, the candidates, how many were kept, the
       code for why none was, and whether one of his lessons' rows was waiting. */
    const sum = { qualified: 0, free: 0, diffs: {}, candidates: 0, kept: 0, why: null, lessonWaiting: false };
    let model = null; if (isLocal) { try { model = local.label?.() ?? null; } catch { model = null; } }   // 0.6: who was asked
    const summed = (out) => { journal.append({ type: 'teacher-sum', passId, at: now(), stepId, student, ...(model ? { model: String(model).slice(0, 60) } : {}), ...sum, why: sum.kept ? null : sum.why ?? (sum.qualified ? (sum.candidates ? 'not-kept' : 'no-candidate') : 'no-paid-turns') }); return out; };
    let recs = []; try { recs = ownTurns() ?? []; } catch { recs = []; }
    const st = readState(), labels = { ...(st.teacherLabels ?? {}) };
    const say = (verdict, why, extra = {}) => { if (verdict !== 'kept') sum.why = String(why ?? verdict).split(':')[0]; journal.append({ type: 'dream', passId, at: now(), stepId, what: 'teacher', verdict, why, ...extra }); };
    // T1: this student's rows only; a label is kept per turn and student (the private cloud's keys are as before).
    const lk = (p) => (isLocal ? `local|${p.askedTurnId}` : p.askedTurnId);
    let pairs = teacherPairs(recs, teacherRows().filter(r => (r.student === 'local') === isLocal), { now: now() });
    sum.qualified = pairs.length;
    sum.lessonWaiting = teacherRows().some(r => (r.student === 'local') === isLocal && r.askedFor && !Object.prototype.hasOwnProperty.call(labels, lk(r)));
    // M2: the free answers (Ty's lessons carry theirs). T1: the local student's from the model on this Mac.
    const freeMade = teacher.rows().filter(r => r.kind === 'free' && (r.student === 'local') === isLocal && r.at > now() - PCC_NIGHT_MS).length;
    let freeLeft = isLocal ? LOCAL_TEACHER_PER_NIGHT : Math.max(0, TEACHER_FREE_PER_NIGHT - freeMade);
    for (const p of pairs) {
      if (signal?.aborted) { sum.why = 'stopped'; return summed([]); }
      if (p.free || freeLeft <= 0) continue;
      if (!isLocal && teacherBudget(teacherUsed()).left <= 0) { say('waiting', 'teacher-budget'); break; }
      const r = await ask('teacher-free', p.request);
      if (r.text == null) { say('waiting', `free:${r.why ?? 'failed'}`); break; }
      freeLeft--; sum.free++;
      teacher.append({ kind: 'free', ...(isLocal ? { student: 'local' } : {}), askedTurnId: p.askedTurnId, at: now(), text: r.text.slice(0, 4000), tool: r.tool });
      p.free = { text: r.text, tool: r.tool, at: now(), by: 'sleep' };
    }
    // M3: how they differ (cached per turn, so no pair is judged twice). T4: what LocAI counts itself comes first.
    let judged = 0;
    for (const p of pairs) {
      if (signal?.aborted) { sum.why = 'stopped'; return summed([]); }
      if (!p.free || Object.prototype.hasOwnProperty.call(labels, lk(p)) || judged >= HABIT_LABELS_PER_PASS) continue;
      const toolDir = toolDirection(p.reference?.tool, p.free.tool);
      if (toolDir) { labels[lk(p)] = referenceLabel(p, { toolDir }); continue; }
      const counted = countedDifference(p.free.text, p.reference?.text);
      if (counted) { labels[lk(p)] = referenceLabel(p, { counted }); continue; }
      if (!decide || !String(p.free.text ?? '').trim() || !String(p.reference?.text ?? '').trim()) { labels[lk(p)] = null; continue; }
      judged++;
      const v = await afmValues(diffPrompt(p, p.free.text), DIFF_INSTRUCTIONS, DIFF_SCHEMA, signal).catch(e => { if (signal?.aborted) throw e; return undefined; });
      if (v === undefined) continue;   // Apple did not answer: asked again another night
      labels[lk(p)] = referenceLabel(p, { values: v });
    }
    for (const p of pairs) { const l = labels[lk(p)]; if (l?.category) sum.diffs[l.category] = (sum.diffs[l.category] ?? 0) + 1; }
    const keys = Object.keys(labels); for (const k of keys.slice(0, Math.max(0, keys.length - 400))) delete labels[k];
    writeState({ teacherLabels: labels });
    // M4: candidates through the habits' own path.
    const live = readHabits().habits;
    const labelled = pairs.filter(p => p.free).map(pair => ({ pair, label: labels[lk(pair)] ?? null }));
    const candidates = habitCandidates(labelled, { now: now(), known: live, dismissed: st.dismissed ?? [] })
      .filter(c => !(st.tried ?? {})[c.key] || (st.tried[c.key].evidenceAt ?? 0) < c.evidenceAt)
      .map(c => ({ ...c, sources: c.sources.slice(0, TEACHER_DREAM_SOURCES), model: c.sources.find(x => x.model)?.model ?? null, askedFor: c.sources.filter(x => x.askedFor).length }));
    sum.candidates = candidates.length;
    const cut = (e) => { if (signal?.aborted) throw e; return UNAVAILABLE; };
    const out = [];
    for (const c of candidates.slice(0, TEACHER_HABITS_PER_PASS)) {
      if (signal?.aborted) break;
      // T1: the local student's habit is drafted by Apple on this Mac and proven by the local model: no private-cloud call.
      if (isLocal && LOCAL_TEACHER_PER_NIGHT - localUsed() < 2 * c.sources.length) { say('waiting', 'local-budget', { key: c.key }); continue; }
      if (!isLocal && !teacherBudget(teacherUsed()).candidateFits) { say('waiting', 'teacher-budget', { key: c.key }); continue; }
      const cloud = isLocal ? { available: false, left: 0 } : await pccNow();
      if (!isLocal && (!cloud.available || cloud.left < 1 + 2 * c.sources.length)) { say('waiting', `private-cloud:${cloud.available ? 'cap' : cloud.why}`, { key: c.key }); continue; }
      const drafted = isLocal ? { text: null } : await pccAsk(passId, 'teacher-habit', referenceHabitMessages(c), signal, { evenQuiet: true });
      let text = drafted.text != null ? checkHabitDraft(drafted.text) : null, proposed = 'pcc';
      if (!text) { proposed = 'afm'; const v = await afmValues(referenceHabitMessages(c)[1].content, HABIT_DRAFT_INSTRUCTIONS, HABIT_DRAFT_SCHEMA, signal).catch(cut); if (v === UNAVAILABLE) { say('waiting', 'check-unavailable:draft', { key: c.key }); continue; } text = checkHabitDraft(v); }
      const fail = (why, extra = {}) => { say('rejected', why, { key: c.key, proposed: text ? proposed : 'none', ...extra }); const t = readState().tried ?? {}; t[c.key] = { at: now(), keep: false, evidenceAt: c.evidenceAt }; writeState({ tried: t }); };
      if (!text) { fail('no-draft'); continue; }
      const aboutV = await afmValues(text, ABOUT_INSTRUCTIONS, ABOUT_SCHEMA, signal).catch(cut);
      if (aboutV === UNAVAILABLE) { say('waiting', 'check-unavailable:about', { key: c.key }); continue; }
      if (aboutV?.about !== c.category) { fail(`about:${String(aboutV?.about ?? 'unknown').slice(0, 24)}`); continue; }
      const answer = async (request) => { const r = await ask('teacher-dream', request); return r.text == null ? null : { text: r.text, tool: r.tool }; };
      const judge = async (prompt) => { const v = await afmValues(prompt, REF_JUDGE_INSTRUCTIONS, REF_JUDGE_SCHEMA, signal).catch(cut); return v === UNAVAILABLE ? null : v?.nearer ?? 'same'; };
      const test = await referenceDreamTest({ habit: text, category: c.category, sources: c.sources, answer, judge, fence: HABIT_FENCE });
      if (signal?.aborted) break;
      if (test.conversations < HABIT_MIN_CONVERSATIONS) { say('waiting', `too-few-conversations:${test.conversations}`, { key: c.key }); continue; }
      if (!test.keep) { fail('dream-test', { pairs: test.pairs, withWins: test.withWins, withoutWins: test.withoutWins, conversations: test.conversations }); continue; }
      const habit = { id: `hab-${randomBytes(4).toString('hex')}`, key: c.key, category: c.category, direction: c.direction, intent: c.intent, seat: 'deep', source: 'reference', ...(isLocal ? { student: 'local' } : {}), ...(c.model ? { model: c.model } : {}), text, at: now(), proven: false };
      const all = [...live, habit], slice = habitsSlice(all, 'deep');
      const keptIds = new Set([...slice.kept.map(h => h.id), ...all.filter(h => h.seat !== 'deep').map(h => h.id)]);
      if (!keptIds.has(habit.id)) { fail('no-room'); continue; }
      writeHabits(all.filter(h => keptIds.has(h.id)));
      sum.kept++;
      say('kept', null, { key: c.key, proposed, judged: c.category === 'tool-order' ? 'rules' : 'afm', pairs: test.pairs, withWins: test.withWins });
      out.push(record({ kind: 'working-habit', passId, stepId, intent: c.intent, habit, candidateId: c.key, candidateKey: c.key, text,
        reason: `Compared with ${c.model ?? 'the paid model'}'s answers in ${c.conversations} conversations, her private cloud answered differently the same way (${c.category}, ${c.direction}).`,
        evidence: { source: 'reference', ...(c.model ? { model: c.model } : {}), turnIds: c.sources.map(p => p.turnId), conversations: c.conversations, judgedConversations: test.conversations, pairs: test.pairs, withWins: test.withWins, withoutWins: test.withoutWins, seat: 'deep', ...(c.askedFor ? { askedFor: c.askedFor } : {}) },
        brains: proposed === 'pcc' ? (c.category === 'tool-order' ? BRAINS.pccRules : BRAINS.pccAfm) : BRAINS.afmAfm }));
      for (const d of slice.dropped) out.push(record({ kind: 'working-habit', passId, stepId, intent: d.intent, habit: d, removed: true, text: d.text, reason: 'The habits layer is full; the oldest unproven habit left first.' }));
    }
    return summed(out);
  }
  /* v6.8.8.3 Gate F: CHOOSE (Apple on device, a typed choice): which of the page's controls a step means, when its label
     is not on the page. The host validates the pick (practice-run.mjs). */
  const CHOOSE_INSTRUCTIONS = 'You help follow a practice playbook on a made-up parking website. Pick the control on the page that does what the step says. Answer none when no listed control does.';
  const choosePick = decide ? async ({ intent, wanted, role, names }) => {
    const choices = [...new Set(names.filter(Boolean))].slice(0, 12);
    if (!choices.length) return null;
    const r = await decide(`Step: ${intent}. The playbook calls its ${role} "${wanted}". The ${role}s on the page: ${choices.map(n => `"${n}"`).join(', ')}.`, CHOOSE_INSTRUCTIONS,
      { name: 'PracticeChoice', fields: [{ name: 'control', kind: 'enum', choices: [...choices, 'none'], description: 'The control the step means, or none.' }] }, ctl?.signal ?? null);
    const v = r?.values?.control;
    return typeof v === 'string' && v !== 'none' ? v : null;
  } : null;
  const practiceRuns = () => journalState().rows.filter(r => r.type === 'practice' && (r.task ?? PRACTICE_TASK) === PRACTICE_TASK && typeof r.passed === 'boolean').map(r => ({ at: r.at, passed: r.passed }));
  async function practiceSleep(passId, stepId, signal) {
    if (!practice) return [];
    const store = playbookStore(practice.dir);
    const r = await practiceStep({ store, browser: practice.browser, choose: choosePick, propose: (messages) => pccAsk(passId, 'playbook', messages, signal), signal });
    if (r.unavailable) { journal.append({ type: 'practice-skipped', passId, at: now(), stepId, why: r.unavailable }); return []; }
    for (const run of r.runs) journal.append({ type: 'practice', passId, at: now(), stepId, task: PRACTICE_TASK, scenario: run.scenario, passed: run.passed, steps: run.steps, retries: run.retries, why: run.why, ...(run.commitPressed ? { commitPressed: true } : {}) });
    // v6.8.8.6 session 6 (H7): each site playbook learned from a run Ty watched, practised on the practice site's copy of
    // its shape (practice-shape.mjs). The real site is never visited in sleep; nothing is pressed past an interact step.
    for (const pb of (practice.sitePlaybooks?.() ?? []).slice(0, 3)) {
      if (signal?.aborted) break;
      let b = null;
      try { b = await practice.browser(); const run = await practiceShape({ b, playbook: pb }); journal.append({ type: 'practice', passId, at: now(), stepId, task: `site:${pb.origin}`, passed: run.passed, steps: run.steps, retries: 0, why: run.why }); }
      catch (e) { journal.append({ type: 'practice-skipped', passId, at: now(), stepId, why: String(e?.code ?? e?.message ?? 'browser').slice(0, 60) }); }
      finally { await Promise.resolve(b?.close?.()).catch(() => {}); }
    }
    if (r.proposal) journal.append({ type: 'dream', passId, at: now(), stepId, what: 'playbook', proposed: 'pcc', verdict: r.change ? 'kept' : 'rejected', why: r.proposal.why ?? null });
    if (!r.change) return [];
    const written = store.write(r.change.playbook), rp = r.change.replay;
    return [record({ kind: 'playbook', passId, stepId, step: 'practice', task: PRACTICE_TASK, playbookRev: written.rev, previous: r.change.previous, playbook: r.change.playbook, playbookStep: r.change.step, label: r.change.label,
      replay: rp, brains: BRAINS.pccReplay, text: `Step ${r.change.step} also answers to "${r.change.label}"`,
      reason: `Practice: step ${r.change.step} of the parking playbook also answers to "${r.change.label}". Replayed: the failing run passes, ${rp.heldOutPassed} of ${rp.heldOut} held-out runs pass, steps and retries ${rp.costAfter} (were ${rp.costBefore}).` })];
  }
  /** D7 watchdog: each learned change still standing and not yet proven, over its intent's next real turns. */
  function watch() {
    const all = ownTurns() ?? [], out = [];
    for (const c of changeList({ limit: 500 })) {
      if (c.undoneAt || c.removed || c.proven || (c.kind !== 'routing-pin' && c.kind !== 'decision-lesson' && c.kind !== 'working-habit' && c.kind !== 'playbook')) continue;
      if (c.kind === 'playbook') {   // Gate F: the practice pass rate over the next runs, against before
        const w = playbookWatch({ change: c, runs: practiceRuns() });
        if (w.verdict === 'revert') { const u = undo(c.id, { by: 'watchdog', why: `Practice passed less often since it (${Math.round(w.after.rate * 100)}% of ${w.after.n} runs, against ${Math.round(w.before.rate * 100)}% before).` }); if (u.ok) out.push({ ...w, changeId: c.id, verdict: 'reverted' }); }
        else if (w.verdict === 'proven') { changes.append({ type: 'proven', changeId: c.id, at: now(), ...w }); out.push({ changeId: c.id, verdict: 'proven' }); }
        continue;
      }
      if (c.kind === 'working-habit') {   // E6: the same watch, on the habit's seat (and intent)
        const w = habitWatch({ change: c, records: all });
        if (w.verdict === 'revert') { const u = undo(c.id, { by: 'watchdog', why: `More re-asks and corrections since it (${Math.round(w.after.rate * 100)}% of ${w.after.n} turns, against ${Math.round(w.before.rate * 100)}% before).` }); if (u.ok) out.push({ ...w, changeId: c.id, verdict: 'reverted' }); }
        else if (w.verdict === 'proven') { changes.append({ type: 'proven', changeId: c.id, at: now(), ...w }); writeHabits(readHabits().habits.map(h => (h.id === c.habit?.id ? { ...h, proven: true } : h))); out.push({ changeId: c.id, verdict: 'proven' }); }
        continue;
      }
      const w = watchdog({ change: c, records: all });
      if (w.verdict === 'revert') { const u = undo(c.id, { by: 'watchdog', why: `More re-asks, corrections or hand-ups for ${c.intent} since it (${Math.round(w.after.rate * 100)}% of ${w.after.n} turns, against ${Math.round(w.before.rate * 100)}% before).` }); if (u.ok) out.push({ ...w, changeId: c.id, verdict: 'reverted' }); }
      else if (w.verdict === 'proven') { changes.append({ type: 'proven', changeId: c.id, at: now(), ...w }); if (c.kind === 'decision-lesson') { const ls = readLessons().lessons.map(l => (l.id === c.lesson?.id ? { ...l, proven: true } : l)); writeLessons(ls); } out.push({ changeId: c.id, verdict: 'proven' }); }
    }
    return out;
  }

  /** Gate E: one heavy step for one friction problem (sleepHeavy.mjs heavyFriction), with this pass's calls. */
  async function heavyStep(step, passId, signal) {
    const stepId = step.id, all = ownTurns() ?? [], r = all.find(x => x.turnId === step.turnId), set = routingSet();
    const note = (row) => journal.append({ type: 'heavy', passId, at: now(), stepId, ...row });
    const text = String(r?.text?.prompt ?? '').replace(/\s+/g, ' ').trim();
    // continues_topic is asked with an exchange in its own call (router G4); the heavy step corrects the routing decision's own fields.
    const fields = lessonFields().filter(f => f.name !== 'continues_topic');
    if (!r || !text || text.length > LESSON_TEXT_CHARS || !fields.length || !decide || !set?.router) { note({ stop: 'nothing-to-try', why: !decide || !set?.router ? 'no-model' : 'no-turn' }); step.verdict = { keep: false, why: 'nothing-to-try' }; return []; }
    const p = previousInSession(all).get(r), exchange = p ? { said: String(p.text?.prompt ?? '').slice(0, 300), reply: String(p.text?.response ?? '').slice(-500) } : null;
    const decided = { intent: r.route?.intent, fast_lane_ok: r.route?.fastLaneOk, needs_fresh_information: r.route?.needsFreshInformation, reasoning_depth: r.route?.reasoningDepth, needs_frontier: r.route?.needsFrontier, about_ty: r.route?.aboutTy };
    const label = String(r.route?.intent ?? 'unknown');
    const lib = library.lookup('friction', label), hub = hubRelated(r) ? hubLessons.read().slice(-HEAVY_HUB_LESSONS) : [];
    const live = readLessons().lessons, schema = set.router.schema;
    const ask = async (t, lessons) => {
      const extra = lessonsSlice([...live, ...lessons]).text, ins = extra ? `${set.router.instructions}\n${extra}` : set.router.instructions;
      try { return (await decide(t, ins, schema, signal))?.values ?? null; } catch (e) { if (signal?.aborted) throw e; return null; }
    };
    const variations = async (t) => {
      const asked = await pccAsk(passId, 'variations', variationMessages({ text: t }), signal);
      let list = asked.text != null ? checkVariations(asked.text, { text: t }) : [];
      if (list.length < VARIATIONS) { const v = await afmValues(`The message: ${t}`, VARIATION_INSTRUCTIONS, VARIATION_SCHEMA, signal).catch(e => { if (signal?.aborted) throw e; return null; }); list = v ? checkVariations(v, { text: t }) : list; }
      return list;
    };
    const draftOnDevice = async () => {
      const enums = fields.filter(f => f.kind === 'enum'), choices = [...new Set(enums.flatMap(f => f.choices ?? []))];
      const v = await afmValues(`${text}\nThe decision said: ${JSON.stringify(decided)}\nThis went wrong: ${step.signals.join(', ')}.`,
        'You review one routing decision that went wrong. Choose the one field that should have been different and its right value. Choose field none when no field was wrong.',
        { name: 'LessonDraft', fields: [{ name: 'field', kind: 'enum', choices: ['none', ...fields.map(f => f.name)], description: 'The field that should have differed.' },
          { name: 'boolean_value', kind: 'boolean', description: 'Its right value, when the field is true or false.' }, ...(choices.length ? [{ name: 'choice_value', kind: 'enum', choices, description: 'Its right value, when the field is a choice.' }] : [])] }, signal).catch(e => { if (signal?.aborted) throw e; return null; });
      const f = fields.find(x => x.name === v?.field);
      const got = f ? checkLessonDraft(JSON.stringify({ field: f.name, value: f.kind === 'boolean' ? v?.boolean_value : v?.choice_value }), { fields, decided }) : null;
      return got?.ok ? { fix: got.fields, A: [text], B: [text] } : null;   // without the private cloud both candidates are his own words: a weaker test, said in the proof
    };
    const setCheck = async (lessons) => {
      const lost = []; let unrun = 0;
      for (const c of set.samples ?? []) {
        const input = c.input ?? c.text, key = `heavy\u0000${c.id}`;
        if (!baselines.has(key)) { const v = await ask(input, []); if (v === null) { unrun++; continue; } baselines.set(key, caseOk(c, v)); }
        const after = await ask(input, lessons);
        if (after === null) { unrun++; continue; }
        if (baselines.get(key) && !caseOk(c, after)) lost.push(c.id);
      }
      return { lost, unrun, n: (set.samples ?? []).length };
    };
    const out = await heavyFriction({ problem: { text, decided, signals: step.signals, exchange, turnId: r.turnId, intent: step.intent ?? null }, fields, label, library: lib, hub,
      draft: (messages) => pccAsk(passId, 'heavy', messages, signal), draftOnDevice, variations, ask, setCheck, signal });
    const f = out.facts;
    journal.append({ type: 'dream', passId, at: now(), stepId, what: 'lesson', heavy: true, proposed: f.proposed, verdict: f.candidates ? 'drafted' : 'none', why: f.candidates ? null : out.why ?? out.stop });   // counts as one of the night's drafts
    note({ stop: out.stop, label, candidates: f.candidates, arms: f.arms, cases: f.cases, decisions: f.decisions, supported: f.supported, kept: f.kept, libraryLookedUp: f.libraryLookedUp, hubLessonsRead: f.hubLessonsRead, libraryWritten: out.stop === 'kept' ? 1 : 0, proposed: f.proposed });
    step.verdict = { keep: out.stop === 'kept', why: out.stop, heavy: true, ...(out.stop === 'check-unavailable' ? { pending: true } : {}) };
    if (out.stop !== 'kept') return [];
    const at = now(), lessons = out.keep.lines.map(t => ({ id: `lsn-${randomBytes(4).toString('hex')}`, text: t, fields: out.keep.fix, intent: step.intent ?? null, at, proven: false, candidateId: step.key }));
    const { kept, dropped } = lessonsSlice([...live, ...lessons]);
    if (!lessons.every(l => kept.some(k => k.id === l.id))) { note({ stop: 'composed-failed', why: 'no-room' }); step.verdict = { keep: false, why: 'no-room', heavy: true }; return []; }
    writeLessons(kept);
    const change = record({ kind: 'decision-lesson', passId, stepId, intent: step.intent ?? null, lesson: lessons[0], lessons, heavy: true, candidateId: step.key, candidateKey: step.key,
      reason: `The night compared two candidate lessons for a "${label}" turn that went wrong (${step.signals.join(', ')}) and kept the parts the comparison supported.`,
      replay: { heavy: { cases: f.cases, now: f.compared.now, A: f.compared.A, B: f.compared.B, composed: f.composed, set: f.set, supported: f.supported, parts: out.keep.parts, proposed: f.proposed } },
      evidence: { turnIds: [r.turnId], sources: f.evidence }, brains: f.proposed === 'pcc' ? BRAINS.pccAfm : BRAINS.afmAfm });
    library.add(libraryEntry({ kept: out.keep, problem: { turnId: r.turnId }, label, changeId: change.id, facts: f, at }));
    return [change, ...dropped.map(d => record({ kind: 'decision-lesson', passId, stepId, intent: d.intent, lesson: d, removed: true, reason: 'The lessons slice is full; the oldest unproven lesson left first.' }))];
  }
  /** S3: the fields of the routing decision a lesson may correct (the routing set's own schema, and continues_topic). */
  function lessonFields() {
    const set = routingSet();
    return set?.router?.schema ? [...set.router.schema.fields.filter(f => f.kind === 'boolean' || f.kind === 'enum'), ...(set.exchangeField ? [set.exchangeField] : [])] : [];
  }
  async function draftLesson(turnId, signals, passId, signal) {
    const all = ownTurns() ?? [], r = all.find(x => x.turnId === turnId);
    const text = String(r?.text?.prompt ?? '').replace(/\s+/g, ' ').trim(), fields = lessonFields();
    if (!r || !text || text.length > LESSON_TEXT_CHARS || !fields.length) return null;
    const p = previousInSession(all).get(r), exchange = p ? { said: String(p.text?.prompt ?? '').slice(0, 300), reply: String(p.text?.response ?? '').slice(-500) } : null;
    const decided = { intent: r.route?.intent, fast_lane_ok: r.route?.fastLaneOk, needs_fresh_information: r.route?.needsFreshInformation, reasoning_depth: r.route?.reasoningDepth, needs_frontier: r.route?.needsFrontier, about_ty: r.route?.aboutTy, request: r.route?.request, continues_topic: r.route?.continuesTopic };
    let proposedBy = 'pcc', got = null;
    const asked = await pccAsk(passId, 'lesson', lessonMessages({ text, decided, signals, exchange, fields }), signal);
    if (asked.text != null) got = checkLessonDraft(asked.text, { fields, decided });
    else if (decide) {
      // Without the private cloud, Apple on device drafts it (a typed choice of field and value).
      proposedBy = 'afm';
      const enums = fields.filter(f => f.kind === 'enum'), choices = [...new Set(enums.flatMap(f => f.choices ?? []))];
      const v = await afmValues(`${exchange ? exchangePrompt(text, exchange) : text}\nThe decision said: ${JSON.stringify(decided)}\nThis went wrong: ${signals.join(', ')}.`,
        'You review one routing decision that went wrong. Choose the one field that should have been different and its right value. Choose field none when no field was wrong.',
        { name: 'LessonDraft', fields: [{ name: 'field', kind: 'enum', choices: ['none', ...fields.map(f => f.name)], description: 'The field that should have differed.' },
          { name: 'boolean_value', kind: 'boolean', description: 'Its right value, when the field is true or false.' }, ...(choices.length ? [{ name: 'choice_value', kind: 'enum', choices, description: 'Its right value, when the field is a choice.' }] : [])] }, signal);
      const f = fields.find(x => x.name === v?.field);
      got = f ? checkLessonDraft(JSON.stringify({ field: f.name, value: f.kind === 'boolean' ? v?.boolean_value : v?.choice_value }), { fields, decided }) : { ok: false, why: 'no-field' };
    }
    journal.append({ type: 'dream', passId, at: now(), what: 'lesson', proposed: asked.text != null ? 'pcc' : decide ? 'afm' : 'none', verdict: got?.ok ? 'drafted' : 'none', why: got?.ok ? null : got?.why ?? asked.why ?? 'no-model' });
    if (!got?.ok) return null;
    return { id: `lesson:${JSON.stringify(got.fields)}:${text.toLowerCase()}`, kind: 'decision-lesson', text, fields: got.fields, intent: lessonIntent(r, got.fields), sources: [r.turnId], evidenceAt: r.at ?? 0, why: `drafted from a turn that went wrong (${signals.join(', ')})`, proposedBy };
  }
  /** S3: the handover note's about-Ty lines rewritten from the cleaned set by the private cloud, each line checked against
   *  the memories; Ty's pinned and edited lines stay first. Without the private cloud (or too few lines pass) the page's
   *  own writer rewrites it (noteDue), as before. */
  async function writeNote(passId, stepId, signal) {
    const store = memory();
    if (typeof store.handoverGet !== 'function' || typeof store.handoverPut !== 'function') { writeState({ noteDue: true }); return []; }
    let rawTurns = []; try { rawTurns = turns() ?? []; } catch { rawTurns = []; }
    const test = testRunNow(rawTurns);   // S1: the about-Ty rewrite never reads what a test run taught (testRun.mjs)
    const mems = store.list({ limit: 10_000 }).filter(m => !m.deletedAt && m.kind !== 'episode' && m.kind !== 'handover' && !memoryFromTestRun(test, m)).sort((a, b) => (TIER_RANK[b.tier] ?? 0) - (TIER_RANK[a.tier] ?? 0) || (b.reinforcedCount ?? 0) - (a.reinforcedCount ?? 0)).slice(0, NOTE_MEMORIES_MAX);
    if (!mems.length) return [];
    const asked = await pccAsk(passId, 'note', noteMessages(mems), signal);
    const c = asked.text != null ? checkNoteLines(asked.text, mems) : null;
    journal.append({ type: 'dream', passId, at: now(), stepId, what: 'note', proposed: asked.text != null ? 'pcc' : 'none', verdict: c && c.kept.length >= 3 ? 'kept' : 'page-writer', kept: c?.kept.length ?? 0, dropped: c?.dropped ?? 0, why: asked.why ?? null });
    if (!c || c.kept.length < 3) { writeState({ noteDue: true }); return []; }
    const before = store.handoverGet();
    const owners = (before?.sections?.about ?? []).filter(l => l.pinned || l.edited);
    const about = [...owners, ...c.kept.filter(t => !owners.some(o => o.text === t)).map(text => ({ text }))].slice(0, 12);
    const note = store.handoverPut({ schema: 'locai-tai-handover/1', writtenAt: now(), by: 'private-cloud', sections: { about, inProgress: before?.sections?.inProgress ?? [], lately: before?.sections?.lately ?? [] } });
    writeState({ noteDue: false });
    return [record({ kind: 'note-rewrite', passId, stepId, reason: REASONS['note-private-cloud'], previous: before, writtenAt: note.writtenAt, lines: { kept: c.kept.length, dropped: c.dropped }, brains: BRAINS.pccRules })];
  }

  async function runStep(step, passId, signal) {
    const store = memory();
    const reasonFor = (k) => REASONS[k] ?? k;
    const retire = (id, why, keptId = null, extra = {}) => {
      const snapshot = store.sleepRetire(id, { reason: why, keptId });
      return snapshot ? [record({ kind: 'memory-retire', passId, stepId: step.id, step: step.kind, memoryId: id, keptId, reason: why, snapshot, brains: BRAINS.rules, ...extra })] : [];
    };
    /* S3: two memories that say the same thing. With the private cloud: one better sentence, checked against both
       originals (grounding, invented specifics), then judged by Apple on device (the same fact as each). Kept only when
       both pass; otherwise the stronger memory's own words stay, as before. */
    const mergeBoth = async (keep, drop, reasonKind) => {
      if (keep.pinnedToBriefing) return retire(drop.id, reasonFor(reasonKind), keep.id);   // s4: his pinned words stay as they are
      const asked = await pccAsk(passId, 'merge', mergeMessages(keep.text, drop.text), signal);
      if (asked.text != null) {
        const c = checkMerged(asked.text, keep.text, drop.text);
        if (!c.ok) { journal.append({ type: 'dream', passId, at: now(), stepId: step.id, what: 'merge', proposed: 'pcc', verdict: 'rejected', why: c.why }); }
        else {
          const same = decide ? ((await afmPair(c.merged, keep.text, signal)) === 'same' && (await afmPair(c.merged, drop.text, signal)) === 'same') : false;
          journal.append({ type: 'dream', passId, at: now(), stepId: step.id, what: 'merge', proposed: 'pcc', judged: 'afm', verdict: same ? 'kept' : 'rejected', why: same ? 'same-fact' : 'afm-disagrees' });
          if (same) {
            const snap = store.sleepRewrite(keep.id, c.merged, { reason: REASONS['merge-written'] });
            if (snap) return [record({ kind: 'memory-rewrite', passId, stepId: step.id, step: 'merge-written', memoryId: keep.id, reason: REASONS['merge-written'], snapshot: snap, brains: BRAINS.pccAfm }), ...retire(drop.id, REASONS['merge-written'], keep.id, { brains: BRAINS.pccAfm })];
          }
        }
      }
      return retire(drop.id, reasonFor(reasonKind), keep.id);
    };
    switch (step.kind) {
      case 'drop-scripted': case 'drop-host-text': case 'reground': return retire(step.memoryId, reasonFor(step.kind));
      case 'supersede-outdated': return store.get(step.keptId)?.deletedAt ? [] : retire(step.memoryId, reasonFor(step.kind), step.keptId);
      case 'merge-duplicate': {
        const keep = store.get(step.keptId), drop = store.get(step.memoryId);
        if (!keep || keep.deletedAt || !drop || drop.deletedAt) return [];
        return mergeBoth(keep, drop, step.kind);
      }
      case 'demote-corrected': {
        const snapshot = store.sleepDemote(step.memoryId, { reason: reasonFor(step.kind) });
        return snapshot ? [record({ kind: 'memory-demote', passId, stepId: step.id, step: step.kind, memoryId: step.memoryId, reason: reasonFor(step.kind), snapshot, evidence: { turnIds: step.turnIds ?? [] } })] : [];
      }
      case 'screen-pair': {
        if (!decide) return [];
        const a = store.get(step.memoryId), b = store.get(step.otherId);
        if (!a || !b || a.deletedAt || b.deletedAt) return [];
        let verdict = await afmPair(a.text, b.text, signal), brains = BRAINS.afm;
        /* S3: AFM screens; the private cloud reviews only AFM's uncertain verdicts (both, or neither for a pair this alike).
           When they disagree nothing changes and the pass journals it. */
        if (afmUnsure(verdict, wordSimilarity(a.text, b.text))) {
          const asked = await pccAsk(passId, 'second-opinion', pairMessages(a.text, b.text), signal);
          const second = asked.text != null ? pairVerdict(jsonIn(asked.text)) : null;
          const agrees = second && (verdict === 'unsure' ? second === 'same' || second === 'contradicts' : second === 'neither');
          journal.append({ type: 'dream', passId, at: now(), stepId: step.id, what: 'pair', afm: verdict, pcc: second ?? asked.why ?? 'none', verdict: agrees ? 'agree' : second ? 'disagree' : 'no-second-opinion' });
          if (!agrees) return [];
          verdict = second; brains = BRAINS.pccAfm;
        }
        if (verdict === 'same') { const [keep, drop] = better(a, b) >= 0 ? [a, b] : [b, a]; return retire(drop.id, reasonFor('screen-same'), keep.id, { evidence: { judged: 'same_fact' }, brains }); }
        if (verdict === 'contradicts') {
          let [keep, drop] = a.createdAt >= b.createdAt ? [a, b] : [b, a];
          if (drop.tier === 'core' && keep.tier !== 'core') return [];   // a noticed memory never overrides one Ty asked for
          return retire(drop.id, reasonFor('screen-contradicts'), keep.id, { evidence: { judged: 'contradicts' }, brains });
        }
        return [];
      }
      case 'fit': {
        const fit = recallFit(ownTurns() ?? [], { memoryText: (id) => store.get(id)?.text ?? null });
        writeState({ fit: { ...fit, at: now() } });
        return [];
      }
      case 'heavy': { const made = await heavyStep(step, passId, signal); rememberTried({ key: step.key }, step.verdict); return made; }
      case 'learn': { const { result, verdict } = await learn(step.candidate, passId, step.id, signal); step.verdict = verdict; rememberTried(step.candidate, verdict); return result; }
      case 'draft': {
        /* S3: a lesson drafted from a turn whose record shows a lesson signal no rule turned into a lesson: the private
           cloud proposes the one typed field that should have differed (AFM, more slowly, when it cannot), and AFM's
           replay decides (learn). */
        // G0.2: the draft is remembered under its stable key whatever comes of it (no field, rejected, kept or dropped),
        // so the same turn is not drafted again until newer evidence arrives.
        const draftKey = step.key ?? candidateKey({ kind: 'draft', signals: step.signals, intent: step.intent, sources: [step.turnId] });
        const c = await draftLesson(step.turnId, step.signals, passId, signal);
        step.key = draftKey;
        if (!c) { rememberTried({ key: draftKey }, { keep: false }); return []; }   // no draft: no candidate, as before
        c.key = candidateKey(c);
        step.candidate = c;
        const { result, verdict } = await learn(c, passId, step.id, signal); step.verdict = verdict; rememberTried(c, verdict); rememberTried({ key: draftKey }, verdict);
        return result;
      }
      case 'note': {   // only when this pass changed memory (or Undo did: noteDue)
        const changed = journalState().rows.some(r => r.type === 'done' && r.passId === passId && r.stepId !== 'note' && (r.changes?.length ?? 0) > 0);
        return changed || readState().noteDue ? writeNote(passId, step.id, signal) : [];
      }
      case 'habits': return learnHabits(passId, step.id, signal);
      case 'teacher': return learnFromReference(passId, step.id, signal);   // v6.8.8.8 s8 (Gate M)
      case 'teacher-local': return learnFromReference(passId, step.id, signal, 'local');   // v6.8.8.9 s8 (Gate T, T1)
      case 'read-score': return scoreReads(passId, step.id, signal);   // v6.8.8.8 s8 (Gate R2)
      case 'practice': return practiceSleep(passId, step.id, signal);
      case 'watch': { step.watched = watch(); return []; }
      /* v6.8.8.11 s4 (Gate A2): her labels and links put in order (memory.mjs sleepTidy: bounded, the same twice, never what Ty
         chose), after the memories themselves are. The Briefing Card is made from them as it is read, so it is in order too.
         No memory's words change, so there is nothing to undo: the journal keeps the counts. */
      case 'tidy': { const t = store.sleepTidy?.({ signal }); if (t) journal.append({ type: 'tidy', passId, at: now(), stepId: step.id, ...t }); return []; }
      default: return [];
    }
  }

  /** One pass: resume the open one or plan a new one, then step by step until done or told to yield. */
  async function pass({ scheduled = true, heavy = false } = {}) {
    const js = journalState();
    let plan = js.open, done = js.done;
    /* v6.8.8.9 s9 (0.6). Cause (Ty's 12-19: he pressed "Run sleep now"; the line read "Last ran 47 min ago" and the newest row
       was 9:02 AM): a pass he started resumed the pass left open at 9:02, whose row keeps its own start, and nothing said who
       started either. Each plan row says who started it (`by`: on its own, or you, or you with the heavier step), and a pass
       resumed is journaled with who resumed it, so the pane lists it at the time he started it (history's `lastAt`). The
       pane's list also re-reads when a run it started ends (SleepHealth.tsx). */
    const startedBy = scheduled ? 'schedule' : heavy ? 'you-heavy' : 'you';
    if (plan) journal.append({ type: 'resumed', passId: plan.passId, at: now(), by: startedBy });
    if (!plan) {
      if (scheduled && js.lastFinished && now() - js.lastFinished.at < SLEEP_EVERY_MS) return { ran: false, why: 'ran-recently' };
      const store = memory();
      let recs = []; try { recs = ownTurns() ?? []; } catch { recs = []; }
      const cut = now() - JOURNAL_KEEP_DAYS * 86_400_000;
      if (js.rows.length && js.rows[0].at < cut) journal.rewrite(js.rows.filter(r => r.at >= cut));
      const mems = store.list({ limit: 10_000 });
      const steps = planConsolidation({ memories: mems, turns: recs, scriptedWindows: store.scriptedWindows?.() ?? [] });
      // D4–D7: what fits a turn, the friction as candidates (each replayed, then kept or dropped), and the watchdog.
      // S1: a rolling MINE_WINDOW_DAYS, every candidate tried remembered (skipped unless new evidence arrived).
      const st = readState();
      const learning = planLearning(recs, st, js.rows), { mined, draftsLeft } = learning;
      /* Gate M: a pass Ty asks for (`node scripts/sleep-heavy.mjs`) is never quiet: it mines the window even with no new turn (each
         candidate already tried is still skipped unless new evidence arrived, so it re-tries nothing). */
      const quiet = learning.quiet && !heavy;
      // S3: which brains dream tonight. Lessons drafted from turns no rule turned into one go to the private cloud when
      // it may write, otherwise to Apple on device; the note is rewritten when this pass changed memory.
      const cloud = await pccNow();
      /* G0.2 (bug 2): a quiet pass (no turn arrived since the last pass that mined) plans no learn or draft steps and
         makes no private-cloud calls; the fit and the watch still run. */
      /* v6.8.8.6 session 4 (Gate E): the heavier step runs only in the overnight window (or when Ty asks for one, Gate M's
         `node scripts/sleep-heavy.mjs`), never in a quiet-time pass. It takes the night's first drafted problem; that turn is not
         also drafted the light way. Its stop code is planned here when there is nothing for it. */
      const heavyWanted = heavy || inSleepWindow(now());
      const heavyPick = heavyWanted && !quiet ? mined.draftable[0] ?? null : null;
      const drafts = heavyPick ? mined.draftable.slice(1) : mined.draftable;
      const heavyPlan = !heavyWanted ? null : { asked: heavy, window: inSleepWindow(now()), ...(heavyPick ? {} : { stop: quiet ? 'nothing-to-try' : draftsLeft <= 0 ? 'cap' : 'nothing-to-try' }) };
      steps.push({ id: 'fit', kind: 'fit' }, ...(quiet ? [] : mined.candidates.map((c, i) => ({ id: `learn-${i}`, kind: 'learn', candidate: c }))),
        ...(heavyPick ? [{ id: 'heavy', kind: 'heavy', turnId: heavyPick.turnId, signals: heavyPick.signals, intent: heavyPick.intent, key: heavyPick.key }] : []),
        ...(quiet ? [] : drafts.map((d, i) => ({ id: `draft-${i}`, kind: 'draft', turnId: d.turnId, signals: d.signals, intent: d.intent, key: d.key }))),
        ...(quiet ? [] : [{ id: 'habits', kind: 'habits' }]),   // E6: working habits, from this week's steering
        // v6.8.8.8 s8 (Gate M, N4): the teacher, when the private cloud is wired; in a quiet pass only for rows not used yet.
        ...(pcc && (!quiet || teacherRows().some(r => r.student !== 'local' && (!r.free || !Object.prototype.hasOwnProperty.call(st.teacherLabels ?? {}, r.askedTurnId)))) ? [{ id: 'teacher', kind: 'teacher' }] : []),
        // v6.8.8.9 s8 (Gate T, T1): the local student, when the model on this Mac is wired and it has rows (sleep's own quiet rule holds the pass).
        ...(local && teacherRows().some(r => r.student === 'local' && (!r.free || !Object.prototype.hasOwnProperty.call(st.teacherLabels ?? {}, `local|${r.askedTurnId}`))) ? [{ id: 'teacher-local', kind: 'teacher-local' }] : []),
        ...(commandReader ? [{ id: 'read-score', kind: 'read-score' }] : []),   // v6.8.8.8 s8 (Gate R2): on this Mac only
        ...(practice ? [{ id: 'practice', kind: 'practice' }] : []),   // Gate F: practice runs every pass (proposals only when the private cloud may write)
        { id: 'watch', kind: 'watch' }, { id: 'tidy', kind: 'tidy' }, { id: 'note', kind: 'note' });
      const looked = { turns: mined.turns, memories: mems.filter(m => !m.deletedAt && m.kind !== 'handover').length };
      if (!quiet) writeState({ minedUpTo: now(), lastMined: { turns: mined.turns, candidates: mined.candidates.length, at: now(), windowDays: MINE_WINDOW_DAYS, signals: mined.signals, seen: mined.seen, skipped: mined.skipped } });
      plan = journal.append({ type: 'plan', passId: `sleep-${dayKey(now())}-${randomBytes(3).toString('hex')}`, at: now(), steps, by: startedBy, ...(launcherCommit ? { launcherSha: launcherCommit } : {}),
        summary: { looked, quiet, ...(heavyPlan ? { heavy: heavyPlan } : {}), candidates: quiet ? 0 : mined.candidates.length, drafts: quiet ? 0 : mined.draftable.length, draftsLeft, unjudgeable: mined.unjudgeable, signals: mined.signals, seen: mined.seen, skipped: mined.skipped, privateCloud: { available: cloud.available && !quiet, why: quiet ? 'no-new-turns' : cloud.why } } });
      const may = cloud.available && !quiet, why = quiet ? 'no-new-turns' : cloud.why;
      // v6.8.8.7 s2 (A4): before it starts, what sleep will spend and what is left, in words (the launcher's plan).
      journal.append({ type: 'brains', passId: plan.passId, at: now(), privateCloud: may, why, line: may ? 'private cloud available: on-device + private cloud' : `private cloud unavailable (${why}): on-device only`, ...(cloud.line ? { plan: cloud.line } : {}) });
      done = new Set();
      log(`Sleep pass ${plan.passId}: ${steps.length} step${steps.length === 1 ? '' : 's'} planned.`);
    }
    if (plan.summary?.quiet) quietPasses.add(plan.passId);
    ctl = new AbortController();
    baselines.clear();   // S2b: one baseline per pass (a resumed pass computes it again once)
    let made = 0;
    for (const step of plan.steps) {
      if (done.has(step.id)) continue;
      const g = gate(false);
      if (!g.ok || ctl.signal.aborted) { lastYield = { at: now(), why: ctl.signal.aborted ? 'conversation' : g.why }; journal.append({ type: 'yield', passId: plan.passId, at: now(), why: lastYield.why }); return { ran: true, yielded: lastYield.why, passId: plan.passId }; }
      let result = [];
      stepNow = step;
      try { result = await runStep(step, plan.passId, ctl.signal); }
      catch (e) {
        if (ctl.signal.aborted) { lastYield = { at: now(), why: 'conversation' }; journal.append({ type: 'yield', passId: plan.passId, at: now(), why: 'conversation' }); return { ran: true, yielded: 'conversation', passId: plan.passId }; }
        journal.append({ type: 'done', passId: plan.passId, stepId: step.id, at: now(), error: String(e?.code ?? e?.message ?? e).slice(0, 80) }); continue;
      }
      made += result.length;
      journal.append({ type: 'done', passId: plan.passId, stepId: step.id, at: now(), changes: result.map(c => c.id), ...(step.verdict ? { verdict: step.verdict, candidate: step.candidate?.id } : {}), ...(step.key || step.candidate?.key ? { candidateKey: step.key ?? step.candidate.key } : {}), ...(step.watched?.length ? { watched: step.watched } : {}) });
    }
    const rows = journalState().rows.filter(r => r.passId === plan.passId);
    const doneRows = rows.filter(r => r.type === 'done');
    const all = doneRows.reduce((n, r) => n + (r.changes?.length ?? 0), 0);
    // S4: what the pass looked at, its candidates, how many were kept and dropped, and which brains dreamt.
    const verdicts = doneRows.filter(r => r.verdict), kept = verdicts.filter(r => r.verdict.keep).length;
    const pccCalls = rows.filter(r => r.type === 'pcc').length;
    const sum = plan.summary ?? {};
    journal.append({ type: 'finished', passId: plan.passId, at: now(), steps: plan.steps.length, changes: all,
      looked: sum.looked ?? null, candidates: verdicts.length, kept, dropped: verdicts.length - kept, brains: brainsWords(pccCalls > 0), pccCalls, seen: sum.seen ?? {}, ...(sum.quiet ? { quiet: true } : {}) });
    stepNow = null;
    if (all && !doneRows.some(r => r.stepId === 'note' && (r.changes?.length ?? 0) > 0)) writeState({ noteDue: true });
    log(`Sleep pass ${plan.passId} finished: ${all} change${all === 1 ? '' : 's'}.`);
    return { ran: true, finished: true, passId: plan.passId, changes: all, madeNow: made };
  }

  async function run({ scheduled = true, heavy = false } = {}) {
    if (running) return running;
    const g = gate(scheduled);
    if (!g.ok) return { ran: false, why: g.why };
    runningSince = now();   // v6.8.8.11 s2 (Gate A): when this run began (a resumed pass keeps an older plan row)
    running = pass({ scheduled, heavy }).finally(() => { running = null; runningSince = null; ctl = null; });
    return running;
  }

  /** Every change with its undo state, newest first. */
  function changeList({ limit = 100 } = {}) {
    const rows = changes.rows(), undone = new Map(), proven = new Set();
    for (const r of rows) { if (r.type === 'undo') undone.set(r.changeId, r); else if (r.type === 'proven') proven.add(r.changeId); }
    return rows.filter(r => r.type === 'change').reverse().slice(0, Math.max(1, Math.min(500, limit))).map(c => ({ ...c, ...(proven.has(c.id) ? { proven: true } : {}), ...(undone.has(c.id) ? { undoneAt: undone.get(c.id).at, undoneBy: undone.get(c.id).by, ...(undone.get(c.id).why ? { undoneWhy: undone.get(c.id).why } : {}) } : {}) }));
  }
  /** v6.8.8.3 Gate E4: the pass history for Check-up › Health › Sleep: the passes of the last `days` days, newest first.
   *  Each says when it ran and for how long, whether it was quiet, what it looked at, what it found (candidates, and the
   *  bar each one that was not kept missed), what it changed (each change with its replay or evidence, who proposed and
   *  who judged it, its watch progress and whether it was undone), and the private-cloud calls it used. Read from the
   *  journal and the change log; nothing is written. */
  function history({ days = 7 } = {}) {
    const since = now() - Math.max(1, Math.min(30, days)) * 86_400_000, rows = journal.rows();
    const all = changeList({ limit: 500 });
    let recs = []; try { recs = ownTurns() ?? []; } catch { recs = []; }
    const passes = new Map();
    for (const r of rows) {
      if (r.type === 'plan' && r.at >= since) {
        const sum = r.summary ?? {};
        passes.set(r.passId, { passId: r.passId, startedAt: r.at, lastAt: r.at, by: r.by === 'you' || r.by === 'you-heavy' || r.by === 'schedule' ? r.by : 'unknown', resumed: [], teachers: [], finishedAt: null, durationMs: null, finished: false, quiet: sum.quiet === true, steps: Array.isArray(r.steps) ? r.steps.length : 0,
          looked: { turns: sum.looked?.turns ?? null, memories: sum.looked?.memories ?? null },
          found: { candidates: sum.candidates ?? 0, drafts: sum.drafts ?? 0, unjudgeable: sum.unjudgeable ?? 0, signals: sum.signals ?? {} },
          privateCloud: { available: sum.privateCloud?.available === true, why: sum.privateCloud?.why ?? null, calls: 0 }, verdicts: [], yields: 0, changes: [], practice: [],
          stepKinds: Object.fromEntries((Array.isArray(r.steps) ? r.steps : []).map(x => [x.id, x.kind])),
          // s10 (A6): the launcher commit that planned this pass (null: a plan row from before session 10).
          launcherSha: typeof r.launcherSha === 'string' && /^[0-9a-f]{7,40}$/.test(r.launcherSha) ? r.launcherSha : null,
          // Gate E/M: overnight-style or light, and what the heavy step did (null: this pass had none).
          heavy: sum.heavy ? { asked: sum.heavy.asked === true, window: sum.heavy.window === true, stop: sum.heavy.stop ?? null } : null });
        continue;
      }
      const p = passes.get(r.passId);
      if (!p) continue;
      if (Number.isFinite(r.at) && r.at > p.lastAt) p.lastAt = r.at;   // 0.6: the pass's latest activity, for the list's order
      if (r.type === 'resumed') { p.resumed.push({ at: r.at, by: r.by === 'you' || r.by === 'you-heavy' || r.by === 'schedule' ? r.by : 'unknown' }); continue; }
      if (r.type === 'pcc') p.privateCloud.calls++;
      else if (r.type === 'heavy') p.heavy = { ...(p.heavy ?? { asked: false, window: false }), stop: r.stop ?? null, label: r.label ?? null, candidates: r.candidates ?? 0, arms: r.arms ?? 0, cases: r.cases ?? 0, decisions: r.decisions ?? 0, supported: r.supported ?? 0, kept: r.kept ?? 0, libraryLookedUp: r.libraryLookedUp ?? 0, libraryWritten: r.libraryWritten ?? 0, hubLessonsRead: r.hubLessonsRead ?? 0, proposed: r.proposed ?? 'none' };
      else if (r.type === 'yield') { p.yields++; p.lastYield = String(r.why ?? 'yield').slice(0, 40); }
      else if (r.type === 'done' && p.stepKinds[r.stepId] === 'read-score') p.readDone = { error: r.error ? String(r.error).slice(0, 40) : null };
      // v6.8.8.8 s9 (Y7, Y8): the read-score step's and the teacher's own counts for this pass (codes and numbers only).
      else if (r.type === 'read-score') p.readScore = { scored: r.scored ?? 0, failed: r.failed ?? 0, labelled: r.labelled ?? 0, waiting: r.waiting ?? 0, testRun: r.testRun ?? 0, scriptedSpoken: r.scriptedSpoken ?? 0, code: r.code ?? null };
      else if (r.type === 'teacher-sum') { p.teacher = { qualified: r.qualified ?? 0, free: r.free ?? 0, diffs: r.diffs ?? {}, candidates: r.candidates ?? 0, kept: r.kept ?? 0, why: r.why ?? null, lessonWaiting: r.lessonWaiting === true };
        // 0.6: every student asked in this pass (the private cloud's and the local model's sums are each kept).
        p.teachers.push({ student: r.student === 'local' ? 'local' : 'pcc', ...(typeof r.model === 'string' ? { model: r.model.slice(0, 60) } : {}), ...p.teacher }); }
      else if (r.type === 'done' && r.verdict) p.verdicts.push({ kind: p.stepKinds[r.stepId] ?? 'step', kept: r.verdict.keep === true, why: r.verdict.keep === true ? null : String(r.verdict.why ?? 'not-kept').slice(0, 60) });
      else if (r.type === 'practice') p.practice.push({ scenario: r.scenario ?? null, passed: r.passed === true, steps: r.steps ?? null, retries: r.retries ?? null, why: r.why ?? null });
      else if (r.type === 'finished') { p.finished = true; p.finishedAt = r.at; p.durationMs = Math.max(0, r.at - p.startedAt); if (Number.isFinite(r.pccCalls)) p.privateCloud.calls = r.pccCalls; }
    }
    for (const c of all) {
      const p = passes.get(c.passId);
      if (!p) continue;
      const learned = c.kind === 'routing-pin' || c.kind === 'decision-lesson' || c.kind === 'working-habit' || c.kind === 'playbook';
      let watch = null;
      if (learned && !c.undoneAt && (c.kind === 'routing-pin' || c.kind === 'decision-lesson')) { const w = watchdog({ change: c, records: recs }); watch = { seen: w.after.n, of: WATCH_TURNS, verdict: c.proven ? 'proven' : w.verdict }; }
      else if (c.kind === 'working-habit' && !c.undoneAt && !c.removed) { const w = habitWatch({ change: c, records: recs }); watch = { seen: w.after.n, of: HABIT_WATCH_TURNS, verdict: c.proven ? 'proven' : w.verdict }; }
      else if (c.kind === 'playbook' && !c.undoneAt) { const w = playbookWatch({ change: c, runs: practiceRuns() }); watch = { seen: w.after.n, of: PLAYBOOK_WATCH_RUNS, verdict: c.proven ? 'proven' : w.verdict, ...(w.after.rate != null ? { passRate: Math.round(w.after.rate * 100) } : {}) }; }
      else if (learned && c.watch) watch = c.watch;
      p.changes.push({ id: c.id, at: c.at, kind: c.kind, step: c.step, reason: c.reason, text: c.text ?? null, brains: c.brains ?? null, intent: c.intent ?? null, pin: c.pin ?? null, lesson: c.lesson ?? null, habit: c.habit ?? null, ...(c.heavy ? { heavy: true, lessons: Array.isArray(c.lessons) ? c.lessons : [] } : {}),
        replay: c.replay ?? null, evidence: c.evidence ?? null, watch, proven: c.proven === true, undoneAt: c.undoneAt ?? null, undoneBy: c.undoneBy ?? null, undoneWhy: c.undoneWhy ?? null });
    }
    /* v6.8.8.8 s9A (E2): from each pass's own plan row, whether read-score was planned, whether it ran (its own row, or the
       step's done row), and how it ended, as one code: its own code (scored, no-labels, all-scored, cap, stopped); 'error-…'
       when the step threw before writing its row; 'yielded-…' (the pass stopped before it, and why); 'not-reached' (an open
       pass); 'not-planned' (the launcher had no command reader). */
    for (const p of passes.values()) {
      const planned = Object.values(p.stepKinds).includes('read-score'), ran = !!p.readScore || !!p.readDone;
      const code = p.readScore?.code ? p.readScore.code : p.readDone?.error ? `error-${p.readDone.error}` : !planned ? 'not-planned' : p.readDone ? 'no-row' : p.lastYield ? `yielded-${p.lastYield}` : 'not-reached';
      p.readStep = { planned, ran, code: String(code).toLowerCase().replace(/[^a-z0-9-]+/g, '-').slice(0, 40) };
      delete p.readDone; delete p.lastYield;
    }
    return { days, watchTurns: WATCH_TURNS, passes: [...passes.values()].map(({ stepKinds, ...p }) => p).sort((a, b) => (b.lastAt ?? b.startedAt) - (a.lastAt ?? a.startedAt)) };   // 0.6: by latest activity
  }
  /** v6.8.8.3 corrective G2: Ty's current working habits (habits.json), each with the change that made it: its evidence
   *  (which conversations, when) and its watch (turns seen of HABIT_WATCH_TURNS). For Memory › Working habits. */
  function habitsView() {
    const h = readHabits(), all = changeList({ limit: 500 }), recs = (() => { try { return ownTurns() ?? []; } catch { return []; } })();
    return { rev: h.rev, watchTurns: HABIT_WATCH_TURNS, habits: h.habits.map(habit => {
      const c = all.find(x => x.kind === 'working-habit' && !x.removed && !x.undoneAt && x.habit?.id === habit.id) ?? null;
      const w = c && !habit.proven ? habitWatch({ change: c, records: recs }) : null;
      return { id: habit.id, text: habit.text, category: habit.category ?? null, seat: habit.seat ?? null, at: habit.at ?? null, proven: habit.proven === true,
        changeId: c?.id ?? null, reason: c?.reason ?? null, evidence: c?.evidence ? { conversations: c.evidence.conversations ?? null, turns: Array.isArray(c.evidence.turnIds) ? c.evidence.turnIds.length : 0 } : null, watch: { seen: habit.proven ? HABIT_WATCH_TURNS : w?.after?.n ?? 0, of: HABIT_WATCH_TURNS } };
    }) };
  }
  function undo(changeId, { by = 'owner', why = null } = {}) {
    const c = changeList({ limit: 500 }).find(x => x.id === changeId);
    if (!c) return { ok: false, code: 'not-found' };
    if (c.undoneAt) return { ok: true, already: true };
    // D7: a learned pin goes back to the evidence (auto) unless Ty pinned the intent since; a lesson leaves the slice.
    // Ty's Undo also means "not this pattern again" (the candidate is never proposed again).
    if (c.kind === 'routing-pin' || c.kind === 'decision-lesson') {
      if (c.kind === 'routing-pin') {
        const now_ = (safeRules().rules ?? []).find(r => r.intent === c.intent);
        if (now_?.pin && now_.pin !== 'deep') return { ok: false, code: 'changed-since' };
        try { setPin?.(c.intent, 'auto', `Undone (${by}): ${c.reason}`.slice(0, 300)); } catch { return { ok: false, code: 'pin-store' }; }
      } else if (c.removed) return { ok: false, code: 'not-undoable' };
      else { const ids = new Set([c.lesson?.id, ...(Array.isArray(c.lessons) ? c.lessons.map(l => l.id) : [])].filter(Boolean)); writeLessons(readLessons().lessons.filter(l => !ids.has(l.id))); if (c.heavy) library.markUndone(changeId, now()); }   // Gate E: a composed change leaves whole, and its library entry with it
      changes.append({ type: 'undo', changeId, at: now(), by, ...(why ? { why } : {}) });
      if (by === 'owner' && c.candidateId) writeState({ dismissed: [...(readState().dismissed ?? []), c.candidateId, ...(c.candidateKey && c.candidateKey !== c.candidateId ? [c.candidateKey] : [])].slice(-300) });
      return { ok: true };
    }
    if (c.kind === 'working-habit') {   // E6: the layer as it was before the habit; Ty's Undo also means "not this one again"
      if (c.removed) return { ok: false, code: 'not-undoable' };
      writeHabits(readHabits().habits.filter(h => h.id !== c.habit?.id));
      changes.append({ type: 'undo', changeId, at: now(), by, ...(why ? { why } : {}) });
      if (by === 'owner' && c.candidateKey) writeState({ dismissed: [...(readState().dismissed ?? []), c.candidateKey].slice(-300) });
      return { ok: true };
    }
    if (c.kind === 'playbook') {   // Gate F: the playbook as it was, unless practice changed it again since
      if (!practice || !c.previous) return { ok: false, code: 'not-undoable' };
      const store = playbookStore(practice.dir);
      if (store.read(c.task ?? PRACTICE_TASK).rev !== c.playbookRev) return { ok: false, code: 'changed-since' };
      try { store.write(c.previous); } catch { return { ok: false, code: 'playbook-store' }; }
      changes.append({ type: 'undo', changeId, at: now(), by, ...(why ? { why } : {}) });
      return { ok: true };
    }
    if (c.kind === 'note-rewrite') {   // S3: the note as it was, unless it was written again since
      const store = memory(), cur = store.handoverGet?.();
      if (!cur || cur.writtenAt !== c.writtenAt) return { ok: false, code: 'changed-since' };
      if (c.previous) store.handoverPut(c.previous); else writeState({ noteDue: true });
      changes.append({ type: 'undo', changeId, at: now(), by });
      return { ok: true };
    }
    if (c.kind !== 'memory-retire' && c.kind !== 'memory-demote' && c.kind !== 'memory-rewrite') return { ok: false, code: 'not-undoable' };
    const r = memory().sleepRestore(c.snapshot, { changedAt: c.at, by, reason: `Undone: ${c.reason}` });
    if (!r.restored) return { ok: false, code: r.reason };
    changes.append({ type: 'undo', changeId, at: now(), by });
    writeState({ noteDue: true });
    return { ok: true };
  }
  /* v6.8.8.8 s2 (S2): what test runs already taught, found and shown, never removed by itself. A change learned from turns
     (a working habit, a routing lesson or pin, the heavier step's lessons) is marked `testRun` when every turn its
     evidence names is a known turn of a test run (testRun.mjs evidenceFromTestRun); a memory she kept when every
     conversation or turn it names is (memoryFromTestRun); a line of the note's About Ty when it stands only on such
     memories (the note's own grounding check, noticer.mjs). Tidying and practice learn from no turn of his: never marked. */
  const LEARNED_FROM_TURNS = new Set(['working-habit', 'decision-lesson', 'routing-pin']);
  const changeFromTestRun = (test, c) => LEARNED_FROM_TURNS.has(c.kind) && evidenceFromTestRun(test, { turnIds: Array.isArray(c.evidence?.turnIds) ? c.evidence.turnIds : [] });
  /** Every kept change that still stands, the marked ones first, and the memories and note lines a test run taught. Reads only. */
  function keptView() {
    let raw = []; try { raw = turns() ?? []; } catch { raw = []; }
    const store = memory(), all = changeList({ limit: 500 }), mems = (store.list?.({ limit: 10_000 }) ?? []).filter(m => !m.deletedAt && m.kind !== 'handover');
    // The evidence the newest records do not hold is looked up by id, with each conversation's first record.
    const held = new Set(raw.map(r => r?.turnId)), named = [...all.filter(c => LEARNED_FROM_TURNS.has(c.kind)).flatMap(c => (Array.isArray(c.evidence?.turnIds) ? c.evidence.turnIds : [])),
      ...mems.flatMap(m => (m.sourceRefs ?? []).filter(r => typeof r === 'string' && r.startsWith('turn:')).map(r => r.slice(5)))].filter(id => typeof id === 'string' && !held.has(id));
    let extra = []; try { extra = named.length && turnsByIds ? turnsByIds(named) ?? [] : []; } catch { extra = []; }
    const test = testRunNow([...raw, ...extra]);
    const standing = all.filter(c => !c.undoneAt && !c.removed).map(({ snapshot, previous: _p, ...c }) => ({ ...c, text: snapshot?.text ?? c.text ?? null, testRun: changeFromTestRun(test, c) }));
    const marked = mems.filter(m => memoryFromTestRun(test, m)), markedIds = new Set(marked.map(m => m.id));
    const markedSource = marked.map(m => m.text).join(' '), realSource = mems.filter(m => !markedIds.has(m.id)).map(m => m.text).join(' ');
    const note = store.handoverGet?.() ?? null;
    const noteLines = marked.length ? (note?.sections?.about ?? []).filter(l => l?.text && !l.pinned && !l.edited && grounding(l.text, markedSource) >= GROUNDING && grounding(l.text, realSource) < GROUNDING).map(l => ({ text: l.text })) : [];
    return { changes: [...standing.filter(c => c.testRun), ...standing.filter(c => !c.testRun)],
      memories: marked.map(m => ({ id: m.id, text: m.text, kind: m.kind, source: m.source, createdAt: m.createdAt })), noteLines,
      counts: { standing: standing.length, testRun: standing.filter(c => c.testRun).length + marked.length + noteLines.length } };
  }
  /** Ty's one press: undo every change, memory and note line a test run taught (each by its own Undo path, his). */
  function undoTestRuns() {
    const v = keptView(), store = memory(), out = { changes: 0, memories: 0, noteLines: 0, failed: [] };
    for (const c of v.changes.filter(x => x.testRun)) { const r = undo(c.id, { by: 'owner', why: 'Learned from a test run.' }); if (r.ok) out.changes++; else out.failed.push({ id: c.id, code: r.code }); }
    for (const m of v.memories) { if (store.remove(m.id, { by: 'owner', reason: 'scripted-run' })?.removed) out.memories++; else out.failed.push({ id: m.id, code: 'not-removed' }); }
    if (v.noteLines.length) {
      const note = store.handoverGet?.(), drop = new Set(v.noteLines.map(l => l.text));
      if (note) { store.handoverPut({ ...note, writtenAt: now(), sections: { ...note.sections, about: (note.sections?.about ?? []).filter(l => !drop.has(l.text)) } }); out.noteLines = v.noteLines.length; }
    }
    return { ok: out.failed.length === 0, ...out };
  }
  // D7: a change the watchdog reverted is announced too ("the change reverts itself and says so"); a lesson that only left
  // the full slice is not.
  const unseen = () => { const st = readState(), kept = new Set(st.seenIds ?? []), since = st.seenUpTo ?? 0; return changeList({ limit: 500 }).filter(c => !c.removed && !kept.has(c.id) && ((!c.undoneAt && c.at > since) || (c.undoneBy === 'watchdog' && c.undoneAt > since))); };

  function status() {
    const st = readState(), js = journalState();
    const g = gate(true);
    const last = js.lastFinished;
    const lastPassChanges = last ? changeList({ limit: 500 }).filter(c => c.passId === last.passId) : [];
    return {
      // v6.8.8.8 s8 (Gate M): the most private-cloud calls a pass may make in 24 hours, and the teacher's share of them.
      cap: { privateCloud: PCC_CALLS_PER_NIGHT, teacher: TEACHER_CALLS_PER_NIGHT, teacherUsed: teacherUsed() },
      /* v6.8.8.9 s8 (T8): one line per student: its examples by who gave them, what it was asked last night, its habits proven. */
      students: (() => { const rows = teacherRows(), habits = readHabits().habits, sums = js.rows.filter(r => r.type === 'teacher-sum' && r.at > now() - PCC_NIGHT_MS);
        return ['pcc', ...(local ? ['local'] : [])].map(st => ({ student: st, ...(st === 'local' ? { key: (() => { try { return local.key(); } catch { return null; } })(), label: (() => { try { return local.label(); } catch { return null; } })() } : {}),
          examples: examplesCount(rows, st), askedLastNight: sums.filter(r => (r.student ?? 'pcc') === st).reduce((n, r) => n + (r.free ?? 0), 0),
          habitsProven: habits.filter(h => h.source === 'reference' && (h.student === 'local') === (st === 'local')).length })); })(),
      state: running ? 'running' : st.paused ? 'paused' : idleWork() === false ? 'off' : js.open ? 'resumable' : 'idle', runningSince: running ? runningSince : null,
      paused: !!st.paused, idleWork: idleWork() !== false, mayRunNow: g.ok, why: g.why,
      lastRunAt: js.rows.filter(r => r.type === 'plan').at(-1)?.at ?? null, lastFinishedAt: last?.at ?? null,
      lastPass: last ? { passId: last.passId, steps: last.steps, changes: last.changes, undone: lastPassChanges.filter(c => c.undoneAt).length,
        ...(last.looked ? { looked: last.looked } : {}), ...(Number.isFinite(last.candidates) ? { candidates: last.candidates, kept: last.kept, dropped: last.dropped } : {}), ...(last.brains ? { brains: last.brains } : {}), ...(last.seen ? { seen: last.seen } : {}) } : null,
      open: js.open ? { passId: js.open.passId, steps: js.open.steps.length, done: js.done.size } : null,
      lastYield, unseen: unseen().length, noteDue: !!st.noteDue,
      fit: st.fit ?? null, lessons: (() => { const l = readLessons(); return { rev: l.rev, count: l.lessons.length, chars: lessonsSlice(l.lessons).text.length }; })(), lastMined: st.lastMined ?? null,
      window: { ...SLEEP_WINDOW, quietMinutes: QUIET_MS / 60_000, everyHours: SLEEP_EVERY_MS / 3_600_000 },
    };
  }

  /** v6.8.8.2 Gate S (S0): what a pass would look at and plan, on the real stores, changing nothing. Counts and settings
   *  only: no memory or turn text (the probe stage sleep-1 posts it). */
  async function dryRun() {
    const store = memory(), t = now(), DAYMS = 86_400_000;
    const mems = store.list({ limit: 10_000, includeDeleted: true }).filter(m => m.kind !== 'handover');
    const tally = (xs, key) => xs.reduce((o, x) => { const k = String(key(x) ?? 'none'); o[k] = (o[k] ?? 0) + 1; return o; }, {});
    const live = mems.filter(m => !m.deletedAt), retired = mems.filter(m => m.deletedAt);
    let recs = []; try { recs = ownTurns() ?? []; } catch { recs = []; }
    const turnCounts = (since) => { const xs = recs.filter(r => (r?.at ?? 0) >= since); return { n: xs.length, byMode: tally(xs, r => r.mode), byTier: tally(xs, r => r.route?.tier), byAnsweredBy: tally(xs, r => r.answeredBy), byDeepBrain: tally(xs, r => r.route?.deepBrain), withRoute: xs.filter(r => r.route).length, withMemoryIds: xs.filter(r => Array.isArray(r.route?.memory?.ids)).length, withMemoryIdsNonEmpty: xs.filter(r => r.route?.memory?.ids?.length).length,
      deepWithMemory: xs.filter(r => r.route?.deepBrain && Array.isArray(r.route?.memory?.ids)).length, deepTurns: xs.filter(r => r.route?.deepBrain).length }; };
    const st = readState(), js = journalState();
    const week = t - MINE_WINDOW_DAYS * DAYMS;
    const { mined, quiet, draftsLeft, draftsUsed } = planLearning(recs, st, js.rows);
    const prevOf = previousInSession(recs.filter(r => r?.mode === 'qwen-apple'));
    const f6 = (r) => ['continuesTopic', 'offer', 'offerAccepted', 'lookup', 'deepDeclined', 'repeatedOwnLine'].some(k => r?.route?.[k] !== undefined);
    const weekRecs = recs.filter(r => (r?.at ?? 0) >= week && r?.route && r?.mode === 'qwen-apple');
    const byAge = { newRecords: weekRecs.filter(f6).length, oldRecords: weekRecs.filter(r => !f6(r)).length, newSignals: {}, oldSignals: {} };
    for (const r of weekRecs) for (const k of frictionOf(r, prevOf.get(r) ?? null)) { const o = f6(r) ? byAge.newSignals : byAge.oldSignals; o[k] = (o[k] ?? 0) + 1; }
    const steps = planConsolidation({ memories: mems.filter(m => !m.deletedAt), turns: recs, scriptedWindows: store.scriptedWindows?.() ?? [] });
    const fit = recallFit(recs, { memoryText: (id) => store.get(id)?.text ?? null });
    const cloud = await pccNow();
    let appleState = null; try { appleState = pcc ? (await pcc.quota())?.appleState ?? null : null; } catch { appleState = null; }
    const passes = [...new Map(js.rows.filter(r => r.type === 'finished').map(r => [r.passId, r])).values()].slice(-10).map(r => ({ at: r.at, steps: r.steps, changes: r.changes, yields: js.rows.filter(y => y.type === 'yield' && y.passId === r.passId).length, ...(r.brains ? { brains: r.brains } : {}), ...(Number.isFinite(r.candidates) ? { candidates: r.candidates, kept: r.kept } : {}), pccCalls: Number.isFinite(r.pccCalls) ? r.pccCalls : js.rows.filter(y => y.type === 'pcc' && y.passId === r.passId).length }));
    // G0.2 (item 3): which records carry no intent, by tier, and how many of those were held for a late decision.
    const weekAll = recs.filter(r => (r?.at ?? 0) >= week && r?.route), noIntent = weekAll.filter(r => typeof r.route.intent !== 'string');
    const intent = { missing: noIntent.length, unknown: weekAll.filter(r => r.route.intent === 'unknown').length, missingLate: noIntent.filter(r => r.route.decisionLate === true).length, missingByTier: tally(noIntent, r => r.route.tier),
      // v6.8.8.3 Gate E3.3: what the typed-`unknown` turns were, by tier and by friction signal (no text).
      unknownByTier: tally(weekAll.filter(r => r.route.intent === 'unknown'), r => r.route.tier), unknownBySignal: (() => { const o = {}; for (const r of weekAll.filter(x => x.route.intent === 'unknown')) for (const k of frictionOf(r)) o[k] = (o[k] ?? 0) + 1; return o; })() };
    return {
      memories: { live: live.length, retired: retired.length, liveByTier: tally(live, m => m.tier), liveBySource: tally(live, m => m.source), liveByKind: tally(live, m => m.kind), retiredBySource: tally(retired, m => m.source) },
      turns: { day: turnCounts(t - DAYMS), week: { ...turnCounts(week), intent } },
      friction: { signals: mined.signals, seen: mined.seen, remedies: REMEDY, signalsNewOnly: SIGNALS_NEW_ONLY, known: SIGNALS, ...byAge },
      consolidation: { steps: tally(steps, x => x.kind) },
      candidates: { byKind: tally(mined.candidates, c => c.kind), skipped: mined.skipped, draftable: mined.draftable.length, misses: mined.misses, unjudgeable: mined.unjudgeable, quiet, draftsLeft, draftsUsed },
      fit: { used: fit.used.n, unused: fit.unused.n, minScore: fit.minScore, basis: fit.basis, needed: FIT.minUsed },
      privateCloud: { reachable: !!(pcc && (() => { try { return pcc.ready(); } catch { return false; } })()), appleState, mayWrite: cloud.available, why: cloud.why, callsLeft: cloud.left, perNight: PCC_CALLS_PER_NIGHT, used: pccUsed(), teacher: { perNight: TEACHER_CALLS_PER_NIGHT, used: teacherUsed(), rows: teacherRows().length } },
      passes, windowDays: MINE_WINDOW_DAYS,
    };
  }

  /** A conversation started (voice or typed): yield at once; it resumes after a quiet stretch. */
  function conversationStarted() { writeState({ lastConversationAt: now() }); ctl?.abort(); }
  function conversationActivity() { writeState({ lastConversationAt: now() }); }

  async function handle(url, req, json) {
    if (!url.pathname.startsWith('/tai/sleep/')) return false;
    const p = url.pathname.slice('/tai/sleep/'.length), isGet = req.method === 'GET';
    const g = guardRequest(req, { mutating: !isGet });
    if (!g.ok) { json(g.code, { error: g.error }); return true; }
    if (isGet && p === 'status') { json(200, status()); return true; }
    if (isGet && p === 'history') { json(200, history({ days: Number(url.searchParams.get('days')) || 7 })); return true; }   // E4
    if (isGet && p === 'habits') { json(200, habitsView()); return true; }
    if (isGet && p === 'read-score') { json(200, { week: readWeek(), perNight: READ_SCORE_PER_NIGHT, wired: !!commandReader }); return true; }   // v6.8.8.8 s8 (R3)
    if (isGet && p === 'teacher-cases') { json(200, { cases: teacherCases({ limit: Math.min(10, Number(url.searchParams.get('limit')) || 10), brain: url.searchParams.get('brain') === 'qwen' ? 'qwen' : 'pcc' }) }); return true; }   // v6.8.8.8 s8 (N2)
    if (isGet && p === 'style-examples') { json(200, { examples: styleExamples(teacher.rows()) }); return true; }   // v6.8.8.10 s1 (A4): his starred replies, for the local seat only
    if (isGet && p === 'kept') { json(200, keptView()); return true; }   // v6.8.8.8 s2 (S2): TIA › Today   // v6.8.8.3 corrective G2: Memory › Working habits
    if (isGet && p === 'dry-run') { json(200, await dryRun()); return true; }   // S0: counts only; changes nothing
    if (isGet && p === 'changes') { const unseenOnly = url.searchParams.get('unseen') === '1'; json(200, { changes: (unseenOnly ? unseen() : changeList({ limit: Number(url.searchParams.get('limit')) || 100 })).map(({ snapshot, ...c }) => ({ ...c, text: snapshot?.text ?? null })) }); return true; }
    if (isGet) { json(404, { error: 'Unknown sleep route.' }); return true; }
    const { body, error } = await readBoundedJson(req, p === 'teacher' ? 640 * 1024 : 64 * 1024);   // Gate M: a turn's request is large
    if (error) { json(400, { error: 'Bad request.' }); return true; }
    /* Gate M: `{ heavy: true }` asks for one overnight-style pass now, outside the window, with the same caps; it still never
       runs while a conversation is live, paused, or with idle work off (the gate is the same). */
    if (p === 'run-now') { const t0 = now(); const r = await run({ scheduled: false, heavy: body?.heavy === true }); json(200, { ...r, ...(body?.heavy === true ? { tookMs: Math.max(0, now() - t0), pccCalls: r?.passId ? journal.rows().filter(x => x.type === 'pcc' && x.passId === r.passId).length : 0 } : {}) }); return true; }
    // Gate E: the page shares its Hub job lessons (src/utils/hubLessons.ts, kept in IndexedDB) as practice material for the night.
    if (p === 'hub-lessons') { json(200, hubLessons.put(body?.lessons)); return true; }
    // v6.8.8.8 s8 (Gate M, M2's N3): the page keeps a paid turn's teacher row (or one of Ty's lessons) on this Mac.
    if (p === 'teacher') { const r = keepTeacherRow(body); json(r.ok ? 200 : 400, r); return true; }
    // v6.8.8.9 s8 (T5): a star pressed again removes its example; (T7) a conversation deleted takes its examples with it.
    if (p === 'teacher-forget') { const id = String(body?.askedTurnId ?? ''), st = body?.student === 'local' ? 'local' : body?.student === 'pcc' ? 'pcc' : null;
      json(200, { ok: true, removed: id ? forgetExamples(r => r?.askedTurnId === id && (!st || (r.student === 'local' ? 'local' : 'pcc') === st)) : 0 }); return true; }
    if (p === 'teacher-forget-conversation') { const sid = String(body?.sessionId ?? ''); json(200, { ok: true, removed: sid ? forgetExamples(r => r?.sessionId === sid) : 0 }); return true; }
    if (p === 'pause') { const paused = body?.paused === true; writeState({ paused }); if (paused) ctl?.abort(); json(200, status()); return true; }
    if (p === 'undo-test-runs') { json(200, undoTestRuns()); return true; }   // S2: only his press (ok false names what could not be undone)
    if (p === 'undo') { const r = undo(String(body?.changeId ?? '')); json(r.ok ? 200 : r.code === 'not-found' ? 404 : 409, r); return true; }
    // v6.8.8.3 corrective G2: Delete a working habit from Memory. Like Undo it removes the habit; unlike Undo it does not
    // mean "never this one again" (the same steering may form it again).
    if (p === 'habit-delete') { const id = String(body?.changeId ?? ''), c = changeList({ limit: 500 }).find(x => x.id === id); if (!c || c.kind !== 'working-habit') { json(404, { ok: false, code: 'not-found' }); return true; } const r = undo(id, { by: 'owner-delete' }); json(r.ok ? 200 : 409, r); return true; }
    if (p === 'seen') {
      // One change kept ("Keep" in the drawer), or every change seen so far.
      const ids = Array.isArray(body?.ids) ? body.ids.filter(x => typeof x === 'string' && x.length <= 40).slice(0, 100) : null;
      if (ids) writeState({ seenIds: [...(readState().seenIds ?? []), ...ids].slice(-500) }); else writeState({ seenUpTo: now() });
      json(200, { ok: true, unseen: unseen().length }); return true;
    }
    if (p === 'note-done') { writeState({ noteDue: false }); json(200, { ok: true }); return true; }
    if (p === 'conversation') { if (body?.started === true) conversationStarted(); else conversationActivity(); json(200, { ok: true }); return true; }
    json(404, { error: 'Unknown sleep route.' }); return true;
  }

  /** What the routing decision and recall read (through the routing rules read): the lessons slice and the fit. */
  function routerExtras() { const l = readLessons(), st = readState(), h = readHabits(); return { lessons: { rev: l.rev, text: lessonsSlice(l.lessons).text }, fit: { minScore: st.fit?.minScore ?? null },
    /* E6: the habit lines for each seat's ANSWER prompt (persona.ts adds the fence). The routing decision never reads them. */
    /* v6.8.8.8 s8 (M5): a habit learned from a paid model's answers (`source: 'reference'`) goes to the private cloud's prompt
       only (`pcc`); `deep` (the paid brain, Qwen, Cloud Pro) never carries it. */
    /* v6.8.8.9 s8 (T2): a habit is kept per student: one proven on the local seat (`student: 'local'`) goes to the local seat's
       prompt only (`local`); the private cloud's stay the private cloud's; `deep` (the paid brain, Cloud Pro) carries neither. */
    habits: { rev: h.rev, deep: habitsSlice(h.habits.filter(x => x.source !== 'reference'), 'deep').text, pcc: habitsSlice(h.habits.filter(x => x.student !== 'local'), 'deep').text,
      local: habitsSlice(h.habits.filter(x => x.source !== 'reference' || x.student === 'local'), 'deep').text, apple: habitsSlice(h.habits, 'apple').text } }; }
  const tick = () => run({ scheduled: true }).catch(e => { log(`Sleep pass stopped: ${e?.message ?? e}`); return { ran: false, why: 'error' }; });
  if (autoTick) { ticker = setTimer(() => { void tick(); }, TICK_MS); ticker?.unref?.(); }
  /** G0.3: the journal and the change list, for the g0 diagnostics (counted there, never posted as rows). */
  const diagnosticsRows = () => ({ journal: journal.rows(), changes: changeList({ limit: 500 }) });
  return { readWeek, /** s10 (A6): whether this service was given the command reader (read-score is planned only then) */ readerWired: () => !!commandReader, handle, run, tick, status, dryRun, history, diagnosticsRows, changeList, undo, unseen, keptView, undoTestRuns, conversationStarted, conversationActivity, record, routerExtras, lessons: () => readLessons(), habits: () => readHabits(), shutdown() { if (ticker) clearTimer(ticker); ticker = null; ctl?.abort(); } };
}
