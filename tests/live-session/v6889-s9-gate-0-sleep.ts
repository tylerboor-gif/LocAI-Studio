// v6.8.8.9 session 9, Gate 0 (0.6): a sleep pass he started says so. The real scripts/tai-store/sleep.mjs createSleepService (its journal in a temp folder,
// a stand-in memory store with nothing in it, no model, no private cloud) and utils/tai/sleep/client.ts (starterWords, studentName, teachingLine).
// Made-up times (a counter, never the clock). No Mac, no network. $0.
// Proves:
//   1 a pass he started with "Run sleep now" (run-now) writes a plan row `by: 'you'`, with the heavier step `'you-heavy'`, one that ran on its own `'schedule'`;
//     history() gives each pass its `by`, an empty `resumed` and `lastAt`.
//   2 a hand-started run that resumes the pass left open at 9:02 journals {type:'resumed', by:'you'} and finishes that pass: history() lists it with
//     `resumed: [{at, by: 'you'}]`, `lastAt` at the time he started it (not its own start), `startedAt` unchanged, and sorts it above a pass that finished
//     between the two; a resume by the schedule is journaled by 'schedule'.
//   3 an old row with no `by` reads 'unknown' ("started before this was recorded"); teacher sums of both students are kept in `teachers`, the local one
//     with its model's name; the words: started by you / on its own / heavier step; the teaching line says who was asked, how many, what differed.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, appendFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMemoryStore } from '../../scripts/tai-store/memory.mjs';
import { createSleepService } from '../../scripts/tai-store/sleep.mjs';
import { starterWords, studentName, teachingLine, type SleepPass } from '../../src/utils/tai/sleep/client';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const MIN = 60_000, HOUR = 60 * MIN;
const DAY = new Date(2026, 10, 27, 0, 0).getTime();   // a made-up day
let t = DAY + 10 * HOUR;
const roots: string[] = [];
function rig() {
  const store = createMemoryStore({ dir: mkdtempSync(join(tmpdir(), 's9-sleep-mem-')), now: () => t });
  const dir = mkdtempSync(join(tmpdir(), 's9-sleep-dir-')); roots.push(dir);
  const svc = createSleepService({ dir, memory: () => store, turns: () => [], decide: async () => ({ values: {} }), now: () => t, autoTick: false, pcc: { ready: () => false, quota: async () => ({}), chat: async () => ({}) },
    conversationLive: () => false, critical: () => false, idleWork: () => true, routingSet: () => ({ samples: [], router: { instructions: 'R', schema: { name: 'R', fields: [] } } }), rules: () => ({ rules: [] }), setPin: () => {} });
  const journal = (rows: unknown[]) => appendFileSync(join(dir, 'journal.jsonl'), rows.map(r => JSON.stringify(r)).join('\n') + '\n');
  const rows = () => readFileSync(join(dir, 'journal.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l) as Record<string, any>);
  return { svc, journal, rows };
}
const OPEN = (passId: string, at: number, extra: Record<string, unknown> = {}) => ({ type: 'plan', passId, at, steps: [{ id: 'watch', kind: 'watch' }, { id: 'note', kind: 'note' }], ...extra, summary: { looked: { turns: 0, memories: 0 }, quiet: true, candidates: 0, drafts: 0, privateCloud: { available: false, why: 'made-up' } } });
const FINISHED = (passId: string, at: number) => ({ type: 'finished', passId, at, steps: 2, changes: 0, looked: { turns: 0, memories: 0 }, candidates: 0, kept: 0, dropped: 0, brains: 'on-device only', pccCalls: 0, seen: {}, quiet: true });

await provesAsync({ ...C, id: 'v6889.s9.0_6.a_pass_he_started_is_a_row_that_says_by_you_and_the_heavier_one_says_so_and_one_on_its_own_says_schedule', sourceRef: 'scripts/tai-store/sleep.mjs pass (startedBy), history (by)' }, async () => {
  const you = rig(); t = DAY + 10 * HOUR; await you.svc.run({ scheduled: false });
  assert.equal(you.rows().find(r => r.type === 'plan')?.by, 'you', JSON.stringify(you.rows().map(r => r.type)));
  const heavy = rig(); t += HOUR; await heavy.svc.run({ scheduled: false, heavy: true }); assert.equal(heavy.rows().find(r => r.type === 'plan')?.by, 'you-heavy');
  const own = rig(); t += HOUR; await own.svc.run({ scheduled: true }); assert.equal(own.rows().find(r => r.type === 'plan')?.by, 'schedule', 'a scheduled pass says so');
  const [p] = you.svc.history({ days: 7 }).passes as SleepPass[];
  assert.equal(p!.by, 'you'); assert.deepEqual(p!.resumed, []); assert.equal(p!.lastAt, p!.finishedAt ?? p!.startedAt, 'lastAt is its latest activity'); assert.deepEqual(p!.teachers!.map(z => [z.student, z.qualified, z.why]), [['pcc', 0, 'no-paid-turns']], 'the teacher step ran with nothing to teach from, and says so');
});

await provesAsync({ ...C, id: 'v6889.s9.0_6.a_hand_started_run_that_resumed_the_open_pass_is_journaled_with_who_and_listed_at_the_time_he_started_it', sourceRef: 'scripts/tai-store/sleep.mjs pass (resumed row), history (lastAt, resumed, sort)' }, async () => {
  // the pass left open at 9:02; another pass finished at 9:40; he presses "Run sleep now" 47 minutes after the open pass started (the 12-19 case)
  const x = rig(); const nine02 = DAY + 9 * HOUR + 2 * MIN;
  x.journal([OPEN('sleep-open', nine02), OPEN('sleep-later', nine02 + 30 * MIN, { by: 'schedule' }), { type: 'done', passId: 'sleep-later', stepId: 'watch', at: nine02 + 31 * MIN, changes: [] }, { type: 'done', passId: 'sleep-later', stepId: 'note', at: nine02 + 32 * MIN, changes: [] }, FINISHED('sleep-later', nine02 + 33 * MIN)]);
  t = nine02 + 47 * MIN;
  const r = await x.svc.run({ scheduled: false });
  assert.equal(r.ran, true); assert.equal(r.passId, 'sleep-open', 'the open pass is the one finished (it is resumed, not a new one)');
  const resumed = x.rows().filter(row => row.type === 'resumed'); assert.deepEqual(resumed.map(row => [row.passId, row.by, row.at]), [['sleep-open', 'you', nine02 + 47 * MIN]], 'one row: who resumed it and when');
  const passes = x.svc.history({ days: 7 }).passes as SleepPass[];
  assert.deepEqual(passes.map(p => p.passId), ['sleep-open', 'sleep-later'], 'the pass he started is first: it is listed by its latest activity, not by its 9:02 start');
  const open = passes[0]!;
  assert.equal(open.startedAt, nine02, 'its own start is as it was'); assert.equal(open.lastAt, nine02 + 47 * MIN); assert.deepEqual(open.resumed, [{ at: nine02 + 47 * MIN, by: 'you' }]); assert.equal(open.by, 'unknown', 'its plan row carried no `by`: it was planned before this was recorded');
  assert.equal(passes[1]!.by, 'schedule'); assert.deepEqual(passes[1]!.resumed, []);
  // a resume by the schedule says so
  const y = rig(); y.journal([OPEN('sleep-open2', nine02, { by: 'you' })]); t = nine02 + 2 * HOUR; await y.svc.run({ scheduled: true });
  const row = y.rows().find(r2 => r2.type === 'resumed'); assert.ok(row, 'the schedule resumed it'); assert.equal(row!.by, 'schedule');
  const [p2] = y.svc.history({ days: 7 }).passes as SleepPass[]; assert.equal(p2!.by, 'you', 'it was started by him; the schedule only resumed it'); assert.deepEqual(p2!.resumed.map(z => z.by), ['schedule']);
});

await provesAsync({ ...C, id: 'v6889.s9.0_6.an_old_row_reads_unknown_and_each_students_teacher_sum_is_kept_the_local_one_with_its_model', sourceRef: 'scripts/tai-store/sleep.mjs history (by unknown, teachers)' }, async () => {
  const x = rig(); const at = DAY + 3 * HOUR; t = at + HOUR;
  x.journal([OPEN('sleep-old', at), { type: 'teacher-sum', passId: 'sleep-old', at: at + 1000, stepId: 'teacher', student: 'pcc', qualified: 6, free: 6, diffs: { route: 2 }, candidates: 2, kept: 1, why: null, lessonWaiting: false },
    { type: 'teacher-sum', passId: 'sleep-old', at: at + 2000, stepId: 'teacher', student: 'local', model: 'Gemma 4 E4B', qualified: 4, free: 3, diffs: {}, candidates: 0, kept: 0, why: 'no-candidate', lessonWaiting: false }, FINISHED('sleep-old', at + 3000)]);
  const [p] = x.svc.history({ days: 7 }).passes as SleepPass[];
  assert.equal(p!.by, 'unknown'); assert.deepEqual(p!.teachers!.map(z => [z.student, z.model ?? null]), [['pcc', null], ['local', 'Gemma 4 E4B']], 'one entry for each student asked, the local one with its model\'s name');
  assert.equal(p!.teacher!.qualified, 4, 'the one-teacher field is the last, as it was');
  assert.deepEqual(p!.teachers!.map(z => teachingLine(z)), ['the private cloud asked 6 of 6 · differed: route 2 · 1 kept', 'Gemma 4 E4B asked 3 of 4 · no difference · 0 kept (no-candidate)']);
});

proves({ ...C, id: 'v6889.s9.0_6.the_words_for_who_started_a_pass_and_who_was_taught', sourceRef: 'sleep/client.ts starterWords, studentName, teachingLine' }, () => {
  assert.equal(starterWords('you'), 'started by you'); assert.equal(starterWords('you-heavy'), 'started by you (heavier step)'); assert.equal(starterWords('schedule'), 'started on its own');
  assert.equal(starterWords('unknown'), 'started before this was recorded'); assert.equal(starterWords(undefined), 'started before this was recorded');
  assert.equal(studentName({ student: 'pcc' }), 'the private cloud'); assert.equal(studentName({ student: 'local' }), 'the model on this Mac'); assert.equal(studentName({ student: 'local', model: 'Qwen 3.5 4B' }), 'Qwen 3.5 4B');
});

for (const d of roots) rmSync(d, { recursive: true, force: true });
finishEvidenceSuite('v6889-s9-gate-0-sleep');
