// v6.8.6.1 Gate B — TAI's own storage (taiLibrary) and transcript retention. Real IndexedDB path (fake-indexeddb), the
// production taiLibrary / minutesDelivery / projectStore modules. Proves: transcripts are stored in chunks on the same KV
// backend as look media and read back in order; the 30-day default; expiry with a clock override leaves a tombstone
// ("…after 30 days"); 7/90/Forever; a cancelled meeting is discarded; minutes keep their record, their project file and a
// truthful transcript link after the transcript expires; and retention touches NO other key — Projects, Hub, Gallery,
// look media, minutes all byte-identical. No network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
import { idbPutStrict, idbGetAll } from '../../src/utils/idb';
import { TAI_LIBRARY_INDEX, TAI_LIBRARY_LIMITS, DEFAULT_TRANSCRIPT_RETENTION_DAYS, createTranscript, appendSegments, finishTranscript, loadTranscript, runTaiLibraryRetention, transcriptStatus, readTaiLibraryIndex, deleteTranscript, type ScribeSegment } from '../../src/utils/tai/library/taiLibrary';
import { loadMinutesPrefs, saveMinutesPrefs, resetMinutesPrefsForTests } from '../../src/utils/tai/scribe/scribePrefs';
import { deliverMinutes, loadMinutes, minutesRecords, transcriptLinkText, minutesTranscriptStatus, resetMinutesDeliveryForTests, MINUTES_INDEX } from '../../src/utils/tai/scribe/minutesDelivery';
import { ensureProjectsLoaded, getProjects, __resetProjectsForTests } from '../../src/utils/projectStore';
import { assembleMinutes } from '../../src/utils/tai/scribe/minutes';

let network = 0; globalThis.fetch = (async () => { network++; throw Error('No network'); }) as typeof fetch;
const day = 86_400_000, t0 = Date.parse('2026-10-01T14:00:00Z');
const speech = (seq: number, text: string, at: number): ScribeSegment => ({ seq, kind: 'speech', text, audioStartSec: seq * 3, audioEndSec: seq * 3 + 2, wallStart: at + seq * 3000, wallEnd: at + seq * 3000 + 2000 });

await provesAsync({ claim: ['v6861.tai_library'], id: 'v6861.b.chunked_transcript_roundtrip', evidence: ['production-behavior'], sourceRef: 'taiLibrary createTranscript/appendSegments/loadTranscript on the idb KV store' }, async () => {
  await createTranscript({ id: 'mtg-a', title: 'Design review', startedAt: t0, mic: 'Blue Yeti' });
  const all = Array.from({ length: 450 }, (_, i) => speech(i + 1, `line ${i + 1} about the budget`, t0));
  all[100] = { ...all[100], kind: 'gap', text: undefined, note: 'inaudible or unrecognized' };
  all[200] = { ...all[200], kind: 'interruption', text: undefined, reason: 'device-lost' };
  for (let i = 0; i < all.length; i += 37) await appendSegments('mtg-a', all.slice(i, i + 37));   // uneven batches cross chunk edges
  await finishTranscript('mtg-a', { endedAt: t0 + 3600_000, reason: 'phrase' });
  const t = await loadTranscript('mtg-a');
  assert.ok(t);
  assert.deepEqual(t.segments.map(s => s.seq), all.map(s => s.seq), 'every segment, in order');
  assert.equal(t.entry.chunks, Math.ceil(450 / TAI_LIBRARY_LIMITS.segmentsPerChunk));
  assert.equal(t.entry.gaps, 1); assert.equal(t.entry.interruptions, 1); assert.equal(t.entry.state, 'complete'); assert.equal(t.entry.mic, 'Blue Yeti');
  assert.equal(t.entry.words, 448 * 5);
  const keys = (await idbGetAll('tai:library:')).map(x => x.key).sort();
  assert.deepEqual(keys, [TAI_LIBRARY_INDEX, 'tai:library:transcript:mtg-a:0', 'tai:library:transcript:mtg-a:1', 'tai:library:transcript:mtg-a:2'].sort(), 'one index key plus chunk keys; no new database');
});

await provesAsync({ claim: ['v6861.transcript_retention'], id: 'v6861.b.retention_default_and_choices', evidence: ['production-behavior'], sourceRef: 'scribePrefs transcriptRetentionDays (7 · 30 default · 90 · Forever)' }, async () => {
  resetMinutesPrefsForTests();
  assert.equal(loadMinutesPrefs().transcriptRetentionDays, 30); assert.equal(DEFAULT_TRANSCRIPT_RETENTION_DAYS, 30);
  for (const d of [7, 90, 0] as const) { saveMinutesPrefs({ transcriptRetentionDays: d }); assert.equal(loadMinutesPrefs().transcriptRetentionDays, d); }
  saveMinutesPrefs({ transcriptRetentionDays: 45 as never });
  assert.equal(loadMinutesPrefs().transcriptRetentionDays, 30, 'an unknown value falls back to the 30-day default');
  resetMinutesPrefsForTests();
});

await provesAsync({ claim: ['v6861.transcript_retention'], id: 'v6861.b.expiry_tombstone_clock_override', evidence: ['production-behavior'], sourceRef: 'taiLibrary pruneTaiLibrary/transcriptStatus with a clock override' }, async () => {
  for (const id of ['mtg-c', 'mtg-d']) { await createTranscript({ id, title: id, startedAt: t0, mic: null }); await appendSegments(id, [speech(1, 'x', t0)]); }
  await finishTranscript('mtg-c', { endedAt: t0, reason: 'phrase' });
  await finishTranscript('mtg-d', { endedAt: t0 + 10 * day, reason: 'phrase' });
  assert.equal(await runTaiLibraryRetention(0, t0 + 400 * day), 0, 'Forever keeps everything');
  assert.equal(await runTaiLibraryRetention(30, t0 + 29 * day), 0, 'nothing is 30 days old yet');
  const n = await runTaiLibraryRetention(30, t0 + 31 * day);
  assert.ok(n >= 1);
  const c = await transcriptStatus('mtg-c');
  assert.equal(c.state, 'expired'); assert.equal((c as { reason: string }).reason, 'Transcript removed under retention policy after 30 days.');
  assert.equal((await transcriptStatus('mtg-d')).state, 'retained', 'ended 10 days later: kept');
  assert.equal((await idbGetAll('tai:library:transcript:mtg-c')).length, 0, 'its chunks are deleted');
  assert.equal(await runTaiLibraryRetention(7, t0 + 18 * day), 1, '7 days: mtg-d (ended day 10) expires on day 18');
  assert.equal((await transcriptStatus('mtg-d') as { retentionDays?: number }).retentionDays, 7);
});

await provesAsync({ claim: ['v6861.transcript_retention'], id: 'v6861.b.cancel_discards_and_owner_delete', evidence: ['production-behavior'], sourceRef: 'taiLibrary finishTranscript(discard) / deleteTranscript' }, async () => {
  await createTranscript({ id: 'mtg-e', title: 'Oops', startedAt: t0, mic: null });
  await appendSegments('mtg-e', [speech(1, 'private words', t0)]);
  await finishTranscript('mtg-e', { endedAt: t0 + 1000, reason: 'cancel', discard: true });
  assert.equal((await transcriptStatus('mtg-e')).state, 'discarded');
  assert.equal(await loadTranscript('mtg-e'), null);
  assert.equal((await idbGetAll('tai:library:transcript:mtg-e')).length, 0);
  await createTranscript({ id: 'mtg-f', title: 'Kept', startedAt: t0, mic: null });
  await deleteTranscript('mtg-f');
  assert.equal((await transcriptStatus('mtg-f')).state, 'deleted');
});

await provesAsync({ claim: ['v6861.transcript_retention', 'v6861.minutes_delivery'], id: 'v6861.b.minutes_survive_and_nothing_else_touched', evidence: ['production-behavior'], sourceRef: 'deliverMinutes → projectStore + minutes index; runTaiLibraryRetention touches only tai:library:*' }, async () => {
  resetMinutesDeliveryForTests(); __resetProjectsForTests(); resetMinutesPrefsForTests();
  saveMinutesPrefs({ project: 'Meetings' });
  // Other artifact homes, populated before any retention runs.
  await idbPutStrict('out:gallery-1', 'data:image/png;base64,AAAA');
  await idbPutStrict('in:gallery-2', 'source image');
  await idbPutStrict('hub:jobs:v1', JSON.stringify([{ id: 'job-1', artifacts: ['a.md'] }]));
  await idbPutStrict('tai:media:index:v1', JSON.stringify({ version: 1, entries: [], tombstones: [] }));
  await idbPutStrict('chatproj:all', JSON.stringify([{ id: 'p-old', name: 'Old project', systemPrompt: '', notes: '', files: [{ id: 'f1', name: 'a.txt', bytes: 1, source: 'upload', text: 'a', addedAt: 1 }], chats: [], createdAt: 1, updatedAt: 1 }]));
  await createTranscript({ id: 'mtg-g', title: 'Budget review', startedAt: t0, mic: 'Blue Yeti' });
  const segs = [speech(1, 'Dana will send the draft by Friday.', t0), speech(2, 'We agreed to ship on Monday.', t0)];
  await appendSegments('mtg-g', segs);
  await finishTranscript('mtg-g', { endedAt: t0 + 900_000, reason: 'phrase' });
  const minutes = assembleMinutes({ draft: { summary: 'The team reviewed the budget. Dana owns the draft. Shipping is Monday.', decisions: ['Ship on Monday'], openQuestions: [], actionItems: [{ what: 'Send the draft', who: 'Dana', when: 'by Friday', at: 1 }] },
    segments: segs, meetingId: 'mtg-g', title: 'Budget review', startedAt: t0, endedAt: t0 + 900_000, mic: 'Blue Yeti',
    provenance: { rolling: { brain: 'apple', notes: 1, failures: 0 }, final: 'qwen', brains: ['Apple on-device (rolling notes)', 'Qwen (final minutes)'], cloudPolish: 'off', notes: [], transcriptId: 'mtg-g', transcriptRetentionDays: 30, generatedAt: t0 } });
  const rec = await deliverMinutes(minutes, { sessionId: 'tai-session-1' });
  assert.equal(rec.projectName, 'Meetings', 'saved to the minutes project, created because it was missing');
  await ensureProjectsLoaded();
  const meetings = getProjects().find(p => p.name === 'Meetings')!;
  assert.equal(meetings.files.length, 1); assert.match(meetings.files[0].name, /^Minutes – Budget review – 2026-10-01\.md$/); assert.match(meetings.files[0].text, /## Action items\n\n- Send the draft — Dana · by Friday/);
  const isLibrary = (k: string) => k.startsWith('tai:library:');
  const snapshot = async () => Object.fromEntries((await idbGetAll('')).filter(x => !isLibrary(x.key)).map(x => [x.key, typeof x.value === 'string' ? x.value : `blob:${(x.value as Blob).size}`]));
  const before = await snapshot();
  assert.ok(Object.keys(before).includes(MINUTES_INDEX) && Object.keys(before).includes('tai:minutes:minutes-mtg-g'));
  assert.equal(await runTaiLibraryRetention(30, t0 + 45 * day), 1);
  const after = await snapshot();
  assert.deepEqual(after, before, 'Projects, Hub, Gallery, look media and minutes are byte-identical after retention');
  const kept = await loadMinutes('minutes-mtg-g');
  assert.deepEqual(kept, minutes, 'the minutes never expire');
  assert.equal(transcriptLinkText(await minutesTranscriptStatus(kept!)), 'Transcript removed after 30 days.');
  __resetProjectsForTests(); await ensureProjectsLoaded();
  assert.equal(getProjects().find(p => p.name === 'Meetings')!.files.length, 1, 'the project file survives a reload and the retention run');
  assert.equal(getProjects().find(p => p.name === 'Old project')!.files.length, 1);
  assert.equal(minutesRecords().length, 1);
  const idx = await readTaiLibraryIndex();
  assert.ok(idx.entries.every(e => e.kind === 'transcript'), 'the library holds transcripts only in this build');
});

if (network) throw new Error('network was used');
finishEvidenceSuite('v6861-tai-library');
