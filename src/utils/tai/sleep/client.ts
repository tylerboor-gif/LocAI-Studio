// ── sleep/client.ts (v6.8.8.2 Gate D) — the page's view of the sleep pass (scripts/tai-store/sleep.mjs) ──
// Health's "Sleep" line and its buttons, the changes it made (with Why and Undo, for Gate E's pill and drawer), and the
// handover note's rewrite once the pass says the cleaned set is ready. The pass itself runs in the launcher.

import type { NightReport } from '../../../../scripts/tai-store/nightReport.mjs';
import { sayDate } from '../dateWords';

type Fetch = typeof fetch;
let fetchImpl: Fetch = (...a) => fetch(...a);
export function setSleepTransportForTests(f: Fetch | null): void { fetchImpl = f ?? ((...a) => fetch(...a)); }
const HEADERS = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };

export type SleepWhy = 'paused' | 'idle-work-off' | 'conversation' | 'memory-critical' | 'not-yet' | 'overnight' | 'quiet' | 'asked';
export interface SleepStatus {
  state: 'running' | 'paused' | 'off' | 'resumable' | 'idle'; paused: boolean; idleWork: boolean; mayRunNow: boolean; why: SleepWhy;
  /** v6.8.8.11 s2 (Gate A): when the run now going began; null when none is (absent: an older launcher). */ runningSince?: number | null;
  lastRunAt: number | null; lastFinishedAt: number | null;
  /** v6.8.8.2 Gate S (S4): what the pass looked at, its candidates, how many were kept and dropped, which brains dreamt, and
   *  the friction it saw that nothing in sleep's reach can change (absent on passes finished before Gate S). */
  lastPass: { passId: string; steps: number; changes: number; undone: number; looked?: { turns: number; memories: number }; candidates?: number; kept?: number; dropped?: number; brains?: string; seen?: Record<string, number> } | null;
  open: { passId: string; steps: number; done: number } | null;
  lastYield: { at: number; why: string } | null; unseen: number; noteDue: boolean;
  window: { startHour: number; endHour: number; quietMinutes: number; everyHours: number };
  /** v6.8.8.8 s8 (Gate M): the private-cloud calls a pass may make in any 24 hours, and the teacher's share (absent: an
   *  older launcher). */
  cap?: { privateCloud: number; teacher: number; teacherUsed: number };
  /** v6.8.8.9 s8 (T8): one line per student: examples kept by who gave them, what it was asked last night, habits proven. */
  students?: Array<{ student: 'pcc' | 'local'; key?: string | null; label?: string | null; examples: { total: number; paid: number; pcc: number; realtime: number; favorite: number; lesson: number }; askedLastNight: number; habitsProven: number }>;
}
/** The cap in words, for Health › Sleep. Pure. */
export const sleepCapLine = (c: SleepStatus['cap']): string | null => (c ? `Sleep makes at most ${c.privateCloud} private-cloud calls in any 24 hours (fewer when the launcher's account says so); learning from the paid model's answers takes at most ${c.teacher} of them (${c.teacherUsed} used in the last 24 hours).` : null);
export interface SleepChange {
  id: string; at: number; passId: string; stepId: string; step: string; kind: 'memory-retire' | 'memory-demote' | 'memory-rewrite' | 'routing-pin' | 'decision-lesson' | 'note-rewrite' | 'working-habit' | 'playbook';
  /** v6.8.8.2 Gate S (S3): who proposed the change and who judged it. */
  brains?: { proposed: 'rules' | 'afm' | 'pcc'; judged: 'rules' | 'afm' };
  memoryId?: string; keptId?: string | null; reason: string; text: string | null; evidence?: Record<string, unknown>; undoneAt?: number; undoneBy?: string;
  /** v6.8.8.2 D5–D7: a learned pin or lesson: its intent, the lesson, the replay's scores, and why the watchdog undid it. */
  intent?: string; pin?: string; lesson?: { id: string; text: string; fields: Record<string, unknown> }; undoneWhy?: string; proven?: boolean;
  /** v6.8.8.3 Gate E6: a working habit: its category, the sentence and the seat it applies to. */
  habit?: { id: string; category: string; direction?: string; intent?: string | null; seat: 'deep' | 'apple'; text: string };
  replay?: { keep: boolean; sources: { n: number; before: number; after: number }; set: { n: number; before?: number; after?: number; lost: string[]; gained: string[] }; guardrail: string; /** Gate E */ heavy?: HeavyReplay };
  /** v6.8.8.6 session 4 (Gate E): a change the heavier overnight step composed (every lesson it added; Undo removes all). */
  heavy?: boolean; lessons?: Array<{ id: string; text: string; fields: Record<string, unknown> }>;
}
/** Gate E: what the heavier step compared. `now`: cases right as she is; A, B and composed: against "now". */
export interface HeavyArm { fixed: number; broke: number; unrun: number; right: number }
export interface HeavyReplay { cases: number; now: number; A: HeavyArm; B: HeavyArm; composed: HeavyArm; set: { lost: number; unrun: number; n: number | null }; supported: number; parts: Array<{ arm: 'A' | 'B'; text: string }>; proposed: string }

async function call<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetchImpl(`/launcher/tai/sleep/${path}`, body === undefined ? { headers: HEADERS } : { method: 'POST', headers: HEADERS, body: JSON.stringify(body) });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error((out as { error?: string; code?: string }).error ?? (out as { code?: string }).code ?? `LocAI answered ${r.status}.`), { code: (out as { code?: string }).code });
  return out as T;
}
export const sleepStatus = () => call<SleepStatus>('status');
export const sleepChanges = (o: { unseen?: boolean; limit?: number } = {}) => call<{ changes: SleepChange[] }>(`changes?${o.unseen ? 'unseen=1' : `limit=${o.limit ?? 100}`}`).then(r => (Array.isArray(r?.changes) ? r.changes : []));   // an older launcher, or a stand-in, may say nothing
/** v6.8.8.3 Gate E4: one sleep pass, for Check-up › System & Spend › Sleep. */
export interface SleepPass {
  passId: string; startedAt: number; finishedAt: number | null; durationMs: number | null; finished: boolean; quiet: boolean; steps: number; yields: number;
  looked: { turns: number | null; memories: number | null };
  found: { candidates: number; drafts: number; unjudgeable: number; signals: Record<string, number> };
  privateCloud: { available: boolean; why: string | null; calls: number };
  /** Each candidate the pass judged: its kind, and the bar it missed when it was not kept. */
  verdicts: Array<{ kind: string; kept: boolean; why: string | null }>;
  changes: Array<Pick<SleepChange, 'id' | 'at' | 'kind' | 'step' | 'reason' | 'text'> & { brains: SleepChange['brains'] | null; intent: string | null; pin: string | null; lesson: SleepChange['lesson'] | null;
    habit: SleepChange['habit'] | null; heavy?: boolean; lessons?: SleepChange['lessons']; replay: SleepChange['replay'] | null; evidence: Record<string, unknown> | null;
    watch: { seen: number; of: number; verdict: string } | null; proven: boolean; undoneAt: number | null; undoneBy: string | null; undoneWhy: string | null }>;
  practice: Array<{ scenario: string | null; passed: boolean; steps: number | null; retries: number | null; why: string | null }>;
  /** v6.8.8.6 session 4 (Gate E/M): null for a light pass; for an overnight-style pass, what its heavier step did. */
  /** v6.8.8.8 s9 (Y8): the teacher's counts for this pass (absent: it did not run in this pass); s9A (E3) reads its why. */
  teacher?: { qualified: number; free: number; candidates: number; kept: number; why: string | null; lessonWaiting: boolean } | null;
  /** v6.8.8.9 s9 (0.6): who started the pass (on its own, or he did, with the heavier step or not); each time it was resumed
   *  and by whom; its latest activity (the list's order); and every student taught in it (who was asked, how many, what
   *  differed by category). Absent on passes from before 0.6. */
  by?: SleepStarter; resumed?: Array<{ at: number; by: SleepStarter }>; lastAt?: number;
  teachers?: Array<{ student: 'pcc' | 'local'; model?: string; qualified: number; free: number; diffs: Record<string, number>; candidates: number; kept: number; why: string | null }>;
  heavy?: { asked: boolean; window: boolean; stop: string | null; label?: string | null; candidates?: number; arms?: number; cases?: number; decisions?: number; supported?: number; kept?: number; libraryLookedUp?: number; libraryWritten?: number; hubLessonsRead?: number; proposed?: string } | null;
}
export type SleepStarter = 'schedule' | 'you' | 'you-heavy' | 'unknown';
/** 0.6: who started a pass, in words. Pure. */
export const starterWords = (by: SleepStarter | undefined): string => (by === 'you' ? 'started by you' : by === 'you-heavy' ? 'started by you (heavier step)' : by === 'schedule' ? 'started on its own' : 'started before this was recorded');
/** 0.6: the student's name in a pass's teaching line. Pure. */
export const studentName = (t: { student: 'pcc' | 'local'; model?: string }): string => (t.student === 'local' ? (t.model ?? 'the model on this Mac') : 'the private cloud');
/** 0.6: one teaching line: who was asked, how many, and what differed. Pure. */
export function teachingLine(t: NonNullable<SleepPass['teachers']>[number]): string {
  const diffs = Object.entries(t.diffs ?? {}).filter(([, n]) => Number(n) > 0).map(([k, n]) => `${k} ${n}`);
  return `${studentName(t)} asked ${t.free} of ${t.qualified} · ${diffs.length ? `differed: ${diffs.join(', ')}` : 'no difference'} · ${t.kept} kept${t.why && !t.kept ? ` (${t.why})` : ''}`;
}
export const sleepHistory = (days = 7) => call<{ days: number; watchTurns: number; passes: SleepPass[] }>(`history?days=${days}`).then(r => ({ days: r?.days ?? days, watchTurns: r?.watchTurns ?? 25, passes: Array.isArray(r?.passes) ? r.passes : [] }));
/** v6.8.8.3 corrective G2: Ty's current working habits, for Memory › Working habits. */
export interface WorkingHabit { id: string; text: string; category: string | null; seat: string | null; at: number | null; proven: boolean; changeId: string | null; reason: string | null;
  evidence: { conversations: number | null; turns: number } | null; watch: { seen: number; of: number } }
export const sleepHabits = () => call<{ rev: number; watchTurns: number; habits: WorkingHabit[] }>('habits').then(r => (Array.isArray(r?.habits) ? r.habits : []));
/** Delete a working habit (it may form again); Undo (sleepUndo) also means "not this one again". */
export const sleepHabitDelete = (changeId: string) => call<{ ok: boolean; code?: string }>('habit-delete', { changeId });
/** v6.8.8.8 s2 (S2): every kept change that still stands (those learned from a test run first, `testRun`), and the memories
 *  and note lines a test run taught, for TIA › Today. Nothing is undone by reading it. */
export interface SleepKept { changes: Array<SleepChange & { testRun: boolean }>; memories: Array<{ id: string; text: string; kind: string; source: string; createdAt: number }>; noteLines: Array<{ text: string }>; counts: { standing: number; testRun: number } }
export const sleepKept = () => call<Partial<SleepKept>>('kept').then((r): SleepKept => ({ changes: Array.isArray(r?.changes) ? r.changes : [], memories: Array.isArray(r?.memories) ? r.memories : [], noteLines: Array.isArray(r?.noteLines) ? r.noteLines : [],
  counts: { standing: r?.counts?.standing ?? 0, testRun: r?.counts?.testRun ?? 0 } }));
/** Ty's one press beside the per-change Undo: undo everything a test run taught (each by its own Undo). */
/** v6.9 S1 (Gate B): the surfaces that say how many of her changes he has not looked at hear when one is kept or undone here, and read them again. */
const changeListeners = new Set<() => void>();
export function subscribeSleepChanges(f: () => void): () => void { changeListeners.add(f); return () => { changeListeners.delete(f); }; }
const told = <T>(p: Promise<T>) => p.then(r => { for (const f of [...changeListeners]) { try { f(); } catch { /* a reader never breaks what he did */ } } return r; });
export const sleepUndoTestRuns = () => told(call<{ ok: boolean; changes: number; memories: number; noteLines: number; failed: Array<{ id: string; code?: string }> }>('undo-test-runs', {}));
export const sleepUndo = (changeId: string) => told(call<{ ok: boolean; already?: boolean; code?: string }>('undo', { changeId }));
export const sleepSeen = (ids?: string[]) => told(call<{ ok: boolean; unseen: number }>('seen', ids ? { ids } : {}));
export const sleepPause = (paused: boolean) => call<SleepStatus>('pause', { paused });
/** v6.8.8.6 session 4 (Gate M): the last 24 hours of sleep, as counts and codes (the night-1 probe's own read). */
export async function sleepNight(): Promise<NightReport | null> {
  const r = await fetchImpl('/launcher/tai/diagnostics/g0?part=night', { headers: HEADERS });
  if (!r.ok) return null;
  const b = await r.json().catch(() => null) as { report?: NightReport } | null;
  return b?.report && typeof b.report === 'object' ? b.report : null;
}
export const sleepRunNow = (o: { heavy?: boolean } = {}) => call<{ ran: boolean; why?: string; finished?: boolean; yielded?: string; passId?: string; changes?: number | string[]; tookMs?: number; pccCalls?: number }>('run-now', o.heavy ? { heavy: true } : {});
/** How many changes a run made (the launcher answers with their ids; an older one with a count). Pure. */
export const changesMade = (c: number | string[] | undefined): number => (Array.isArray(c) ? c.length : typeof c === 'number' ? c : 0);
/* v6.8.8.6 session 4 (Gate E): the Hub's job lessons (src/utils/hubLessons.ts JobLesson, kept in this page's IndexedDB by
   telemetry.ts recordJobLesson) reach the launcher here: the heartbeat (standing/live.ts) posts them, at most 20, clipped,
   without their spend, when they changed. The night reads them as practice material for Hub-related turns. */
let sharedHub = '';
export async function shareHubLessons(read: () => Promise<Array<{ jobId: string; jobName: string; at: number; ended: string; applies: string; lessons: string[]; evidence: string[] }>> = async () => (await import('../../telemetry')).getJobLessons()): Promise<'shared' | 'same' | 'failed'> {
  let list; try { list = (await read()).slice(-20); } catch { return 'failed'; }
  const key = list.map(l => `${l.jobId}@${l.at}`).join('|');
  if (!list.length || key === sharedHub) return 'same';   // nothing to share: no request at all
  const clip = (x: unknown, n: number) => String(x ?? '').slice(0, n);
  try {
    await call('hub-lessons', { lessons: list.map(l => ({ jobId: clip(l.jobId, 80), jobName: clip(l.jobName, 80), at: l.at, ended: l.ended, applies: clip(l.applies, 200), lessons: (l.lessons ?? []).slice(0, 3).map(x => clip(x, 200)), evidence: (l.evidence ?? []).slice(0, 3).map(x => clip(x, 200)) })) });
    sharedHub = key; return 'shared';
  } catch { return 'failed'; }
}
export const sleepNoteDone = () => call<{ ok: boolean }>('note-done', {});

const WHY_WORDS: Record<string, string> = {
  paused: 'paused by you', 'idle-work-off': '“Idle work” is off in Abilities › Automations & Retention', conversation: 'waiting for the conversation to end',
  'memory-critical': 'waiting: memory pressure is critical', 'not-yet': 'next after 30 quiet minutes or overnight', overnight: 'overnight', quiet: 'the Mac has been quiet', asked: 'asked',
};
const ago = (t: number, now: number) => { const m = Math.round((now - t) / 60_000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : sayDate(t, { now }); };   // v6.8.8.8 s7 Gate S: dateWords.ts

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** Health › "Sleep: last ran …". v6.8.8.2 Gate S (S4): what the pass looked at, its candidates and what it kept, and which
 *  brains dreamt: "Last ran 19 min ago · looked at 38 turns and 52 memories · 2 candidates, 1 kept · on-device + private
 *  cloud". A pass finished before Gate S says its steps and changes, as before. */
export function sleepLine(s: SleepStatus | null, now = Date.now()): string {
  if (!s) return 'Sleep: not read yet.';
  if (s.state === 'running') return `Sleep: running now${s.open ? ` (${s.open.done} of ${s.open.steps} steps)` : ''}.`;
  const p = s.lastPass;
  if (p && s.lastFinishedAt && p.looked && Number.isFinite(p.candidates)) {
    const open = s.open ? ` · ${s.open.done} of ${s.open.steps} steps done; it carries on later` : '';
    const why = s.paused ? ' · paused by you' : !s.idleWork ? ` · off: ${WHY_WORDS['idle-work-off']}` : '';
    const changed = p.changes ? ` · ${plural(p.changes, 'change')}${p.undone ? ` (${p.undone} undone)` : ''}` : '';
    return `Last ran ${ago(s.lastFinishedAt, now)} · looked at ${plural(p.looked.turns, 'turn')} and ${plural(p.looked.memories, 'memory', 'memories')} · ${plural(p.candidates!, 'candidate')}, ${p.kept ?? 0} kept${changed}${p.brains ? ` · ${p.brains}` : ''}${open}${why}`;
  }
  const last = s.lastPass && s.lastFinishedAt ? `last ran ${ago(s.lastFinishedAt, now)}, ${s.lastPass.steps} step${s.lastPass.steps === 1 ? '' : 's'}, ${s.lastPass.changes} change${s.lastPass.changes === 1 ? '' : 's'}${s.lastPass.undone ? ` (${s.lastPass.undone} undone)` : ''}` : 'has not run yet';
  const open = s.open ? ` · ${s.open.done} of ${s.open.steps} steps done; it carries on later` : '';
  const why = s.paused ? ' · paused by you' : !s.idleWork ? ` · off: ${WHY_WORDS['idle-work-off']}` : !s.mayRunNow ? ` · ${WHY_WORDS[s.why] ?? s.why}` : '';
  return `Sleep: ${last}${open}${why}.`;
}

/** The heartbeat's hook (standing/live.ts): once the sleep pass has changed memories, the handover note is rewritten from
 *  the cleaned set by the page's own writer (Apple's on-device model, in idle time, as a job), then marked done. Read only
 *  until then; never while a conversation is live (scheduleHandoverNote waits for the noticer's idle). */
let noteRun: Promise<unknown> | null = null;
export async function noteAfterSleep(rewrite: () => Promise<unknown> = async () => (await import('../memory/handoverNote')).scheduleHandoverNote()): Promise<'written' | 'not-due' | 'not-written' | 'busy'> {
  if (noteRun) return 'busy';
  let s: SleepStatus; try { s = await sleepStatus(); } catch { return 'not-due'; }
  if (!s.noteDue) return 'not-due';
  noteRun = rewrite();
  try { const note = await noteRun; if (!note) return 'not-written'; await sleepNoteDone(); return 'written'; }
  catch { return 'not-written'; }
  finally { noteRun = null; }
}
/** v6.8.8.8 s8 (Gate M, M2's N3): one teacher row kept on this Mac beside the turn's id (scripts/tai-store/sleepTeacher.mjs
 *  teacherRow): the private cloud's request for the turn, the paid answer and its first tool; for one of Ty's lessons
 *  (`askedFor`) also the private cloud's own answer then. */
export interface TeacherRowIn { askedTurnId: string; sessionId?: string; at: number; intent?: string; model: string; reference: { text: string; tool: string | null };
  request: { messages: readonly unknown[]; tools?: readonly unknown[] }; askedFor?: boolean; free?: { text: string; tool: string | null }; costUsd?: number | null;
  /** v6.8.8.9 s8 (Gate T): whose request this is (the private cloud's, or the model on this Mac's), who gave the reference, and a star. */
  student?: 'pcc' | 'local'; by?: 'paid' | 'pcc' | 'realtime' | 'favorite' | 'lesson'; favorite?: boolean }
export const keepTeacherRow = (row: TeacherRowIn) => call<{ ok: boolean; askedFor?: boolean }>('teacher', row);
/** v6.8.8.9 s8 (T5): a star pressed again removes its example; (T7) a conversation's examples go with it. */
export const forgetTeacherRow = (askedTurnId: string, student?: 'pcc' | 'local') => call<{ ok: boolean; removed: number }>('teacher-forget', { askedTurnId, ...(student ? { student } : {}) });
export const forgetConversationExamples = (sessionId: string) => call<{ ok: boolean; removed: number }>('teacher-forget-conversation', { sessionId });
/** v6.8.8.8 s8 (Gate R3): the week's on-device read on his own sentences (scripts/tai-store/sleepRead.mjs readScoreWeek). */
export type { ReadWeek } from '../../../../scripts/tai-store/sleepRead.mjs';
export const sleepReadScore = () => call<{ week: import('../../../../scripts/tai-store/sleepRead.mjs').ReadWeek; perNight: number; wired: boolean }>('read-score');
/** v6.8.8.9 s8 (T8): a student's line for Check-up › System & Spend › Sleep ("Gemma 4 E4B: 14 examples kept (6 paid, 3 private cloud,
 *  4 realtime, 1 favorite) · 9 asked last night · 0 habits proven"). Pure. */
export function studentLine(s: NonNullable<SleepStatus['students']>[number]): string {
  const name = s.student === 'local' ? s.label ?? 'The model on this Mac' : 'Private cloud', e = s.examples;
  const parts = [[e.paid, 'paid'], [e.pcc, 'private cloud'], [e.realtime, 'realtime'], [e.favorite, e.favorite === 1 ? 'favorite' : 'favorites'], [e.lesson, e.lesson === 1 ? 'lesson' : 'lessons']].filter(([n]) => (n as number) > 0).map(([n, w]) => `${n} ${w}`);
  return `${name}: ${e.total} example${e.total === 1 ? '' : 's'} kept${parts.length ? ` (${parts.join(', ')})` : ''} · ${s.askedLastNight} asked last night · ${s.habitsProven} habit${s.habitsProven === 1 ? '' : 's'} proven`;
}
