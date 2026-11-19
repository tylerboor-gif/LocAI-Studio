// v6.8.8 Gate S — the Hub's job saves. Production code throughout: the job store (hub.ts), its IndexedDB layer (idb.ts,
// fake IndexedDB) and the save numbers (hubSaveStats.ts). $0, no network.
//   · part 1: the debounced save is a NAMED callback (a freeze receipt names it), and every save is measured as numbers:
//     jobs stored, characters written, time to serialise, to hand over and to write, how many saves ran.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { ensureJobsLoaded, setJobs, getJobs, newJob, flushJobs, type HubJob } from '../../src/utils/hub';
import { hubSaveRow, resetHubSaveStatsForTests } from '../../src/utils/hubSaveStats';
import { idbGet } from '../../src/utils/idb';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

globalThis.fetch = async () => { throw new Error('No provider/network'); };
await ensureJobsLoaded(); setJobs([]); await flushJobs();
const job = (i: number): HubJob => { const j = newJob(`Save fixture ${i}`, '', `Goal ${i}`); j.id = `save-fixture-${i}`; return j; };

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

await provesAsync({ claim: 'v688.gateS.save_measured', id: 'v688.gateS.every_save_is_measured_as_numbers', evidence: 'production-behavior', sourceRef: 'hub.ts hubWriteJobsBlock → hubSaveStats.noteHubSave → hubSaveRow' }, async () => {
  resetHubSaveStatsForTests({ rows: false });
  setJobs([job(1), job(2), job(3)]);
  await flushJobs();
  const stored = await idbGet('hub:jobs');
  const row = hubSaveRow();
  assert.equal(row.format, 1, 'one block holding every job');
  assert.equal(row.jobsStored, 3);
  assert.equal(row.storedChars, String(stored).length, 'the size of the saved block in characters');
  assert.equal(row.savedCharsLast, String(stored).length);
  assert.equal(row.saves, 1); assert.equal(row.savesFailed, 0); assert.equal(row.recordsLast, 1);
  for (const k of ['serializeLastMs', 'queueLastMs', 'writeLastMs', 'serializeTotalMs', 'writeTotalMs'] as const) assert.ok(row[k] >= 0, k);
  /* The debounced save is measured the same way. */
  setJobs(prev => [...prev, job(4)]);
  await new Promise(r => setTimeout(r, 400));
  const after = hubSaveRow();
  assert.equal(after.saves, 2, 'how many saves ran'); assert.equal(after.jobsStored, 4);
  assert.ok(Object.values(after).every(v => typeof v === 'number' || typeof v === 'boolean'), 'numbers and flags only: never a job, a name or content');
  assert.equal(getJobs().length, 4);
  setJobs([]); await flushJobs();
});

finishEvidenceSuite('v6.8.8 Gate S · the Hub job store saves · provider-free');
