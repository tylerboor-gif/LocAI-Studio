// v6.8.8 Gate S — the Hub's job saves. Production code throughout: the job store (hub.ts), its storage (hubJobStore.ts,
// idb.ts on fake IndexedDB) and the save numbers (hubSaveStats.ts). $0, no network.
//   · part 1: the debounced save is a NAMED callback (a freeze receipt names it), and every save is measured as numbers.
//   · part 2: one record per job. A save writes the jobs that changed, not all of them; the old single block is moved
//     once, verified before it is deleted, and a crash at any step leaves every job readable; flushJobs still writes
//     everything changed before a risky step; a reload reads back exactly what was saved; deleting a job deletes its record.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { ensureJobsLoaded, setJobs, getJobs, newJob, patchJob, flushJobs, __reloadJobsForTests, type HubJob } from '../../src/utils/hub';
import { hubSaveRow, resetHubSaveStatsForTests } from '../../src/utils/hubSaveStats';
import { INDEX_KEY, LEGACY_KEY, recordKey, readStoredJobsForTests, resetJobStoreForTests, jobStoreStateForTests } from '../../src/utils/hubJobStore';
import { idbGet, idbKeys, idbDelete, idbPutStrict } from '../../src/utils/idb';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

globalThis.fetch = async () => { throw new Error('No provider/network'); };
await ensureJobsLoaded(); setJobs([]); await flushJobs();

/** A job with a realistic weight: a log of `lines` entries (about 200 characters each). */
const job = (i: number, lines = 0): HubJob => {
  const j = newJob(`Save fixture ${i}`, '', `Goal ${i}`); j.id = `save-fixture-${i}`;
  j.log = Array.from({ length: lines }, (_, n) => ({ at: 1_700_000_000_000 + n, kind: 'info' as const, text: `Fixture ${i} line ${n}: ${'x'.repeat(170)}` }));
  return j;
};
/** Empty the job store on disk (old block, index, records) and in memory, as a fresh install. */
async function emptyStore(): Promise<void> {
  setJobs([]); await flushJobs();
  await idbDelete(await idbKeys('hub:job'));
  resetJobStoreForTests({ stopMoveAfter: null });
}
const text = async (key: string) => { const v = await idbGet(key); return typeof v === 'string' ? v : ''; };
const recordKeys = async () => (await idbKeys('hub:job:')).sort();
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

await provesAsync({ claim: 'v688.gateS.save_callback_named', id: 'v688.gateS.the_debounced_save_is_a_named_callback', evidence: 'production-behavior', sourceRef: 'hub.ts persist → setTimeout(hubSaveJobsAfterChange, 250)' }, async () => {
  const realSet = window.setTimeout;
  const seen: Array<{ fn: unknown; ms: unknown }> = [];
  (window as unknown as { setTimeout: unknown }).setTimeout = ((fn: unknown, ms?: unknown, ...rest: unknown[]) => { seen.push({ fn, ms }); return (realSet as (...a: unknown[]) => number)(fn, ms, ...rest); });
  try { setJobs([job(1)]); } finally { (window as unknown as { setTimeout: unknown }).setTimeout = realSet; }
  const save = seen.find(s => s.ms === 250)?.fn as { name?: string } | undefined;
  assert.ok(save, 'a change schedules the 250 ms save');
  assert.equal(save!.name, 'hubSaveJobsAfterChange', 'Chrome reports this name as sourceFunctionName, so the receipt names the save');
  await flushJobs();
});

await provesAsync({ claim: 'v688.gateS.save_measured', id: 'v688.gateS.every_save_is_measured_as_numbers', evidence: 'production-behavior', sourceRef: 'hubJobStore.saveJobs → hubSaveStats.noteHubSave → hubSaveRow' }, async () => {
  await emptyStore(); resetHubSaveStatsForTests({ rows: false });
  setJobs([job(1), job(2), job(3)]);
  await flushJobs();
  const row = hubSaveRow();
  const sizes = await Promise.all([1, 2, 3].map(i => text(recordKey(`save-fixture-${i}`)).then(t => t.length)));
  assert.equal(row.format, 2, 'one record per job');
  assert.equal(row.jobsStored, 3);
  assert.equal(row.storedChars, sizes.reduce((a, b) => a + b, 0), 'the stored jobs\' size in characters');
  assert.equal(row.recordsLast, 4, 'three new jobs and the index, in one write');
  assert.equal(row.savedCharsLast, row.storedChars + (await text(INDEX_KEY)).length);
  assert.equal(row.saves, 1); assert.equal(row.savesFailed, 0);
  for (const k of ['serializeLastMs', 'queueLastMs', 'writeLastMs', 'serializeTotalMs', 'writeTotalMs'] as const) assert.ok(row[k] >= 0, k);
  /* The debounced save is measured the same way. */
  setJobs(prev => [...prev, job(4)]);
  await wait(400);
  const after = hubSaveRow();
  assert.equal(after.saves, 2, 'how many saves ran'); assert.equal(after.jobsStored, 4);
  assert.equal(after.recordsLast, 2, 'the new job and the index');
  assert.ok(Object.values(after).every(v => typeof v === 'number' || typeof v === 'boolean'), 'numbers and flags only: never a job, a name or content');
  /* A change that changes no job writes nothing. */
  setJobs(prev => prev.map(j => j));
  await flushJobs();
  assert.equal(hubSaveRow().saves, 2); assert.equal(hubSaveRow().savesNothingToWrite, 1);
});

await provesAsync({ claim: 'v688.gateS.one_job_one_record', id: 'v688.gateS.a_save_of_one_job_among_200_writes_that_job_only', evidence: 'production-behavior', sourceRef: 'hubJobStore.saveNow: jobs whose object changed since the last write, one transaction' }, async () => {
  await emptyStore();
  const all = Array.from({ length: 200 }, (_, i) => job(i, 200));   // about 40,000 characters each: 8 MB in all
  setJobs(all); await flushJobs();
  const t0 = performance.now(); const whole = JSON.stringify(getJobs()); const wholeMs = performance.now() - t0;
  resetHubSaveStatsForTests({ rows: false });
  patchJob('save-fixture-77', { name: 'Renamed fixture 77' });
  const changed = getJobs().find(j => j.id === 'save-fixture-77')!;
  await flushJobs();
  const row = hubSaveRow();
  assert.equal(row.saves, 1);
  assert.equal(row.recordsLast, 1, 'one record written: the job that changed (the index is unchanged)');
  assert.equal(row.savedCharsLast, JSON.stringify(changed).length, 'the characters written are that one job\'s');
  assert.ok(row.savedCharsLast * 100 < whole.length, `one job is a small part of the store (${row.savedCharsLast} of ${whole.length} characters)`);
  /* THE BOUND: with 200 stored jobs, a one-job save spends under 50 ms on the page's thread (serialising plus handing
     over), whatever the store's size. The whole-block save serialised all 8 MB every time. */
  assert.ok(row.saveWorstMs < 50, `one-job save on the page's thread: ${row.saveWorstMs} ms (bound 50 ms); serialising every job: ${wholeMs.toFixed(1)} ms`);
  assert.equal((await readStoredJobsForTests()).find(j => j.id === 'save-fixture-77')?.name, 'Renamed fixture 77');
  console.log('gateS one-job save', JSON.stringify({ jobs: 200, storeChars: whole.length, wholeSerializeMs: Math.round(wholeMs), savedChars: row.savedCharsLast, serializeMs: row.serializeLastMs, queueMs: row.queueLastMs, writeMs: row.writeLastMs }));

  /* Loading reads every record in one transaction: compared here with reading and parsing the same jobs as one block. */
  await idbPutStrict('gateS:block-for-comparison', whole);
  const b0 = performance.now(); JSON.parse(String(await idbGet('gateS:block-for-comparison'))); const blockMs = performance.now() - b0;
  await idbDelete('gateS:block-for-comparison');
  resetHubSaveStatsForTests({ rows: false });
  await __reloadJobsForTests();
  const load = hubSaveRow();
  assert.equal(load.loadFormat, 2); assert.equal(load.loadJobs, 200);
  const recordsMs = load.loadReadMs + load.loadDecodeMs;
  console.log('gateS load', JSON.stringify({ jobs: 200, oneBlockReadParseMs: Math.round(blockMs), recordsReadParseNormaliseMs: recordsMs }));
  assert.ok(recordsMs < blockMs * 3 + 200, `reading 200 records (${recordsMs} ms) is in line with reading one block (${Math.round(blockMs)} ms)`);
  assert.equal(getJobs().length, 200);
});

await provesAsync({ claim: 'v688.gateS.reload_exact', id: 'v688.gateS.a_reload_reads_back_exactly_what_was_saved', evidence: 'production-behavior', sourceRef: 'hubJobStore.loadStoredJobs (index order) ← saveNow' }, async () => {
  await emptyStore();
  setJobs([job(3, 5), job(1, 2), job(2, 0)]);
  patchJob('save-fixture-1', { name: 'Changed before the reload' });
  await flushJobs();
  /* As stored: JSON (a key whose value is undefined is not stored, as with the single block before). */
  const before = JSON.parse(JSON.stringify(getJobs())) as HubJob[];
  await __reloadJobsForTests();
  assert.deepEqual(JSON.parse(JSON.stringify(getJobs())), before, 'the same jobs, in the same order, with the same content');
  assert.equal(JSON.stringify(getJobs()), JSON.stringify(before), 'byte for byte, key order included');
  assert.deepEqual(await readStoredJobsForTests(), before);
});

await provesAsync({ claim: 'v688.gateS.flush_before_risky_step', id: 'v688.gateS.flushJobs_writes_now_before_a_risky_step', evidence: 'production-behavior', sourceRef: 'hub.ts flushJobs → hubJobStore.saveJobs (behind any save in flight)' }, async () => {
  await emptyStore();
  setJobs([job(1), job(2)]); await flushJobs();
  resetHubSaveStatsForTests({ rows: false });
  patchJob('save-fixture-2', { name: 'Paid work finished' });     // the debounced save is pending, not run
  setJobs(prev => [...prev, job(3)]);
  await flushJobs();                                               // the risky step's own call
  const stored = await readStoredJobsForTests();
  assert.equal(stored.find(j => j.id === 'save-fixture-2')?.name, 'Paid work finished', 'the finished work is on disk when flushJobs resolves');
  assert.ok(stored.some(j => j.id === 'save-fixture-3'), 'a job added just before is on disk too');
  const saves = hubSaveRow().saves;
  await wait(400);
  assert.equal(hubSaveRow().saves, saves, 'flushJobs took over the pending save: nothing is written twice');
  /* A save already in flight: flushJobs runs behind it, and still writes the newest change. */
  setJobs(prev => prev.map(j => j.id === 'save-fixture-1' ? { ...j, name: 'First change' } : j));
  await wait(300);                                                 // the debounced save starts
  patchJob('save-fixture-1', { name: 'Second change' });
  await flushJobs();
  assert.equal((await readStoredJobsForTests()).find(j => j.id === 'save-fixture-1')?.name, 'Second change');
  /* A crash right after: memory is gone, the store has it. */
  resetJobStoreForTests(); await __reloadJobsForTests();
  assert.equal(getJobs().find(j => j.id === 'save-fixture-2')?.name, 'Paid work finished');
});

await provesAsync({ claim: 'v688.gateS.delete_removes_record', id: 'v688.gateS.deleting_a_job_removes_its_record', evidence: 'production-behavior', sourceRef: 'hubJobStore.saveNow: deletes in the same transaction as the index' }, async () => {
  await emptyStore();
  setJobs([job(1), job(2), job(3)]); await flushJobs();
  assert.ok(await text(recordKey('save-fixture-2')));
  setJobs(prev => prev.filter(j => j.id !== 'save-fixture-2'));
  await flushJobs();
  assert.equal(await text(recordKey('save-fixture-2')), '', 'its record is gone');
  assert.deepEqual(JSON.parse(await text(INDEX_KEY)).ids, ['save-fixture-1', 'save-fixture-3'], 'and the index no longer lists it');
  assert.equal(hubSaveRow().recordsDeleted >= 1, true);
  await __reloadJobsForTests();
  assert.deepEqual(getJobs().map(j => j.id), ['save-fixture-1', 'save-fixture-3'], 'it does not come back after a reload');
});

/* ── the move from the old single block ── */
const legacyJobs = () => [job(1, 3), job(2, 0), { ...job(3, 1), status: 'done' as const }, job(4, 0), job(5, 2)];
async function writeOldBlock(list: unknown[]): Promise<string> { const block = JSON.stringify(list); await idbPutStrict(LEGACY_KEY, block); return block; }

await provesAsync({ claim: 'v688.gateS.move_from_block', id: 'v688.gateS.the_old_block_is_moved_once_and_verified_before_it_is_deleted', evidence: 'production-behavior', sourceRef: 'hubJobStore.loadStoredJobs: records → read back → index + delete old block in one transaction' }, async () => {
  await emptyStore();
  const block = await writeOldBlock(legacyJobs());
  resetHubSaveStatsForTests({ rows: false });
  await __reloadJobsForTests();
  assert.deepEqual(getJobs().map(j => j.id), legacyJobs().map(j => j.id), 'every job, in order');
  assert.equal(await text(LEGACY_KEY), '', 'the old block is deleted once the records are verified');
  const index = JSON.parse(await text(INDEX_KEY));
  assert.deepEqual(index.ids, legacyJobs().map(j => j.id));
  const records = await Promise.all(index.ids.map((id: string) => text(recordKey(id))));
  assert.equal(`[${records.join(',')}]`, block, 'nothing stored changed in content, only in how it is split up');
  const row = hubSaveRow();
  assert.deepEqual([row.moved, row.movedJobs, row.movedChars, row.loadFormat], [true, 5, block.length, 2], 'the move\'s numbers: the old block\'s size and what serialising it cost');
  /* Later runs still report the move (it is kept in the index), and do not move again. */
  await __reloadJobsForTests();
  assert.deepEqual([hubSaveRow().moved, hubSaveRow().movedJobs], [true, 5]);
  assert.equal((await recordKeys()).length, 5);
});

await provesAsync({ claim: 'v688.gateS.move_survives_crash', id: 'v688.gateS.a_crash_halfway_through_the_move_leaves_every_job_readable', evidence: 'production-behavior', sourceRef: 'hubJobStore.loadStoredJobs stopMoveAfter records|verify; legacy mode saves the old block' }, async () => {
  for (const step of ['records', 'verify'] as const) {
    await emptyStore();
    const block = await writeOldBlock(legacyJobs());
    resetJobStoreForTests({ stopMoveAfter: step });
    await __reloadJobsForTests();
    assert.deepEqual(getJobs().map(j => j.id), legacyJobs().map(j => j.id), `stopped after ${step}: the jobs are all there`);
    assert.equal(await text(LEGACY_KEY), block, `stopped after ${step}: the old block is untouched`);
    assert.equal(await text(INDEX_KEY), '', `stopped after ${step}: no index yet, so the next start moves again`);
    assert.equal(jobStoreStateForTests().legacyMode, true, 'this run keeps saving the old way');
    /* Work done in this run is kept in the old block. */
    patchJob('save-fixture-4', { name: `Changed after a stop at ${step}` });
    await flushJobs();
    assert.equal((JSON.parse(await text(LEGACY_KEY)) as HubJob[]).find(j => j.id === 'save-fixture-4')?.name, `Changed after a stop at ${step}`);
    /* The next start (no crash) moves it, with that change. */
    resetJobStoreForTests({ stopMoveAfter: null });
    await __reloadJobsForTests();
    assert.equal(getJobs().find(j => j.id === 'save-fixture-4')?.name, `Changed after a stop at ${step}`);
    assert.equal(await text(LEGACY_KEY), '', 'moved on the next start');
    assert.equal(jobStoreStateForTests().legacyMode, false);
    assert.deepEqual(getJobs().map(j => j.id), legacyJobs().map(j => j.id));
  }
  /* An old block written by an older build after the move (a downgrade): its jobs win for their ids, the rest are kept. */
  await emptyStore();
  setJobs([job(1), job(2), job(3)]); await flushJobs();
  await writeOldBlock([{ ...job(2), name: 'Edited in an older build' }, job(9)]);
  resetJobStoreForTests(); await __reloadJobsForTests();
  assert.deepEqual(getJobs().map(j => j.id), ['save-fixture-1', 'save-fixture-2', 'save-fixture-3', 'save-fixture-9']);
  assert.equal(getJobs().find(j => j.id === 'save-fixture-2')?.name, 'Edited in an older build');
  assert.equal(await text(LEGACY_KEY), '');
  assert.equal(hubSaveRow().moveMerged, true);
  /* An unreadable old block is never deleted, and the records still load. */
  await writeOldBlock([]); await idbPutStrict(LEGACY_KEY, '{not json');
  resetJobStoreForTests(); await __reloadJobsForTests();
  assert.equal(getJobs().length, 4); assert.equal(await text(LEGACY_KEY), '{not json');
  await idbDelete(LEGACY_KEY);
});

await provesAsync({ claim: 'v688.gateS.load_normalisation_written', id: 'v688.gateS.a_job_load_normalises_is_written_at_the_next_save_and_only_it', evidence: 'production-behavior', sourceRef: 'hub.ts sameAfterLoad → hubJobStore.rememberLoaded' }, async () => {
  await emptyStore();
  setJobs([job(1), job(2)]); await flushJobs();
  // A job that was running when LocAI closed: stored as running, loaded as stopped.
  await idbPutStrict(recordKey('save-fixture-2'), JSON.stringify({ ...getJobs()[1], status: 'running' }));
  resetJobStoreForTests(); await __reloadJobsForTests();
  assert.equal(getJobs()[1].status, 'stopped');
  resetHubSaveStatsForTests({ rows: false });
  setJobs(prev => [...prev]); await flushJobs();
  assert.equal(hubSaveRow().recordsLast, 1, 'only the normalised job is written');
  assert.equal((JSON.parse(await text(recordKey('save-fixture-2'))) as HubJob).status, 'stopped');
  setJobs([]); await flushJobs();
});

finishEvidenceSuite('v6.8.8 Gate S · the Hub job store saves · provider-free');
