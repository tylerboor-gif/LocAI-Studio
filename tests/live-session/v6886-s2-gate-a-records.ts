// v6.8.8.6 session 2, Gate A6 — "Did you save yesterday's notes?" is answered from the action records.
// Old fault: only a verified memory reached the brains, so an action that never finished (or ended uncertain) left nothing in
// the memory pack and the answer was a guess. Now the browser's action records of the last seven days join the pack both
// brains read. Real actionRecords + withMemory + packer with a stub memory search; fixed times; made-up data. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { beginAction, finishAction, resetActionRecordsForTests, simulateReloadForTests, actionRecords } from '../../src/utils/tai/capabilities/actionRecords';
import { recallFor, recordedActionLines, ACTION_RECORD_DAYS } from '../../src/utils/tai/memory/withMemory';
import { packMemory } from '../../src/utils/tai/memory/packer';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: ['v6886.s2.gate_a_records'] };
const HOUR = 3_600_000, DAY = 86_400_000, NOW = Date.parse('2026-11-22T12:00:00Z');
const Q = "Did you save yesterday's notes?";
const noHits = (async () => ({ hits: [], basis: 'none' })) as never;
const begin = (actionId: string, title: string, params: string, attemptedAt: number) =>
  beginAction({ actionId, activityId: `act-${actionId}`, capabilityId: 'x.y', title, paramsDigest: 'p-0', params, approval: null, attemptedAt, turnId: null });

resetActionRecordsForTests();
await provesAsync({ ...C, id: 'v6886.s2a.an_uncertain_record_reaches_the_pack', evidence: 'production-behavior', sourceRef: 'withMemory.recordedActionLines ← actionRecords (no outcome after a reload)' }, async () => {
  assert.deepEqual(recordedActionLines(Q, NOW, actionRecords()), [], 'OLD: with no record there was nothing to say (and an unfinished action left no trace either)');
  begin('save-notes-1', 'Save to Apple Notes', 'title: Harbor notes', NOW - DAY);
  simulateReloadForTests();   // the page that began it is gone: no outcome, not running anywhere
  const lines = recordedActionLines(Q, NOW, actionRecords());
  assert.equal(lines.length, 1, 'OLD: nothing; the answer to "did you save?" was a guess');
  assert.match(lines[0].line, /Save to Apple Notes/); assert.match(lines[0].line, /Uncertain: it started .*no record of how it ended, so whether it happened is not known\./);
  assert.doesNotMatch(lines[0].line, /recorded it as done/);
  // An unfinished record comes along whatever Ty asked.
  assert.equal(recordedActionLines('What is the weather?', NOW, actionRecords()).length, 1, 'an uncertain record is always given');
  // Older than seven days: not given.
  assert.equal(recordedActionLines(Q, NOW + (ACTION_RECORD_DAYS + 2) * DAY, actionRecords()).length, 0);
});

resetActionRecordsForTests();
await provesAsync({ ...C, id: 'v6886.s2a.finished_records_only_when_the_question_names_them', evidence: 'production-behavior', sourceRef: 'withMemory.recordedActionLines (4-letter word shared)' }, async () => {
  begin('cal-1', 'Add to calendar', 'title: Dentist', NOW - 2 * DAY); finishAction('cal-1', 'completed', null);
  begin('notes-2', 'Save to Apple Notes', 'title: Harbor notes', NOW - DAY); finishAction('notes-2', 'completed', null);
  const lines = recordedActionLines(Q, NOW, actionRecords());
  assert.equal(lines.length, 1, 'a completed record unrelated to the question is not included');
  assert.match(lines[0].line, /Save to Apple Notes/); assert.match(lines[0].line, /LocAI recorded it as done\./);
  assert.ok(!lines.some(l => /calendar/i.test(l.line)));
  assert.equal(recordedActionLines(Q, NOW, actionRecords(), new Set(['act-notes-2'])).length, 0, 'one a verified memory already cites is not said twice');
});

resetActionRecordsForTests();
await provesAsync({ ...C, id: 'v6886.s2a.both_brains_get_the_same_line_even_with_no_memory_hits', evidence: 'production-callsite+production-behavior', sourceRef: 'withMemory.recallFor → packMemory full + compact (records section)' }, async () => {
  assert.equal(await recallFor(Q, undefined, noHits), null, 'OLD: no hits and no verified memory meant no pack at all');
  const t = Date.now();   // recallFor reads the clock; the record is two hours before it (relative, not a calendar date; v6.8.8.6 D7: an open record rides along only within 24 h, so one a day old would sit on that edge)
  begin('save-notes-3', 'Save to Apple Notes', 'title: Harbor notes', t - 2 * HOUR);
  simulateReloadForTests();
  const m = await recallFor(Q, undefined, noHits);
  assert.ok(m, 'a pack is returned with no memory hits when a record exists');
  const line = /Action record: Save to Apple Notes[^\n]*Uncertain: it started[^\n]*not known\./;
  assert.match(m!.full.text, line, "the deep seat's pack carries the line");
  assert.match(m!.compact.text, line, "Apple's on-device pack carries the same line");
  assert.equal(m!.full.text.match(line)![0], m!.compact.text.match(line)![0], 'the SAME line in both');
  assert.match(m!.full.text, /outcome is not known means it is uncertain/, 'the full header says an unknown outcome is uncertain');
  assert.match(m!.compact.text, /an unknown outcome means uncertain, never done/, 'the compact header says it too');
  // The packer on its own: same records, both renderings.
  const recs = recordedActionLines(Q, t, actionRecords());
  for (const r of ['full', 'compact'] as const) assert.match(packMemory([], r, 'keyword', recs).text, /Save to Apple Notes/);
});

finishEvidenceSuite('v6.8.8.6 session 2 Gate A6 — the action records feed what she remembers · fixtures · $0');
