// v6.8.8.12 session 1, Gate B: "New job, set up by hand". (1) What the top of the page says, from the draft itself (utils/hubNewJob.ts:
// the four figures, the one thing that still needs Ty, the sentence in the goal that names the attached files). (2) The files a draft
// holds (utils/hubJobFiles.ts, the real job store, job files and on-this-Mac store): pictures kept as bytes and never read as text,
// their limits, the job file they become at Go, a file removed from a job set up by hand, and a discarded draft taking them with it. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { goalFigure, crewFigure, sourcesFigure, estimateFigure, draftNeeds, goalWithAttached, goalWithoutAttached, type SeatLook } from '../../src/utils/hubNewJob';
import { ATTACH_LIMITS, attachedOf, attachProblem, attachToJob, briefAttached, jobFilesOf, kindOf, mergeWithinLimits, readAttachments, releaseHeldFiles, removeHeldFile } from '../../src/utils/hubJobFiles';
import { ensureJobsLoaded, setJobs, getJobs, newJob, clearDraft, hubThreadStore, type HubJob } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { listJobFiles } from '../../src/utils/jobFiles';
import { idbGet } from '../../src/utils/idb';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const pure = { claim: undefined as never, evidence: 'production-behavior' as const };
const LABELS: Record<string, string> = { anthropic: 'Claude', gpt: 'GPT', gemini: 'Gemini', grok: 'Grok' };
const label = (p: string) => LABELS[p] ?? p;
const seat = (provider: string, kind: 'lead' | 'worker' = 'worker', canWrite = true): SeatLook => ({ provider, kind, canWrite });
const usd = (v: number) => `$${v.toFixed(2)}`;

proves({ ...pure, id: 'v68812.b.figure.goal', sourceRef: 'utils/hubNewJob.goalFigure' }, () => {
  assert.deepEqual(goalFigure(' \n '), { value: 'Not written', hint: 'Say what done looks like', tone: 'warn' });
  assert.deepEqual(goalFigure('Ship'), { value: '1 word', hint: 'Ship' });
  assert.deepEqual(goalFigure('Write  the\nrelease note'), { value: '4 words', hint: 'Write the release note' });
  const long = goalFigure('word '.repeat(60));
  assert.equal(long.value, '60 words'); assert.ok(long.hint.length <= 90 && long.hint.endsWith('…'), long.hint);
});

proves({ ...pure, id: 'v68812.b.figure.crew_says_who_leads_builds_and_checks', sourceRef: 'utils/hubNewJob.crewFigure' }, () => {
  assert.deepEqual(crewFigure([], label), { value: 'No seats', hint: 'Add someone to do the work', tone: 'warn' });
  assert.deepEqual(crewFigure([seat('anthropic', 'lead', false), seat('gpt')], label), { value: '2 seats', hint: 'Claude leads, GPT builds' });
  assert.equal(crewFigure([seat('anthropic', 'lead')], label).value, '1 seat');
  assert.equal(crewFigure([seat('anthropic', 'lead'), seat('gpt'), seat('gemini'), seat('grok'), seat('gpt'), seat('gemini', 'worker', false)], label).hint,
    'Claude leads, GPT, Gemini and Grok build, Gemini checks', 'each provider once per part');
  assert.equal(crewFigure([seat('anthropic', 'lead'), seat('gpt', 'lead'), seat('gemini', 'worker', false), seat('grok', 'worker', false)], label).hint, 'Claude and GPT lead, Gemini and Grok check');
});

proves({ ...pure, id: 'v68812.b.figure.sources_counts_each_kind', sourceRef: 'utils/hubNewJob.sourcesFigure' }, () => {
  const none = { projectFiles: [], roundtable: [], attached: [] };
  assert.deepEqual(sourcesFigure(none), { value: 'None', hint: 'The crew works from the goal alone' });
  assert.deepEqual(sourcesFigure({ ...none, clip: { name: 'take.wav', seconds: 65, whole: true } }), { value: '1 track · 1:05', hint: 'take.wav' });
  assert.equal(sourcesFigure({ ...none, clip: { name: 'take.wav', seconds: 30, whole: false } }).value, '1 clip · 0:30');
  assert.deepEqual(sourcesFigure({ ...none, projectFiles: ['a.md'] }), { value: '1 file', hint: 'a.md' });
  assert.deepEqual(sourcesFigure({ projectFiles: ['a.md'], roundtable: ['plan.md'], attached: ['b.png'] }), { value: '3 files', hint: 'a.md, plan.md, b.png' });
  assert.deepEqual(sourcesFigure({ ...none, attached: ['b.png', 'c.txt'], clip: { name: 'take.wav', seconds: 30, whole: false } }), { value: '2 files + 1 clip · 0:30', hint: 'take.wav, b.png, c.txt' });
  // More than two kinds: one total, each file and each other thing once.
  assert.deepEqual(sourcesFigure({ ...none, attached: ['b.png', 'c.txt'], clip: { name: 'take.wav', seconds: 30, whole: false }, repository: 'LocAI' }), { value: '4 sources', hint: 'take.wav, LocAI, b.png, c.txt' });
  assert.deepEqual(sourcesFigure({ ...none, clip: { name: 'take.wav', seconds: 30, whole: false }, repository: 'LocAI', earlierJob: 'Old' }), { value: '3 sources', hint: 'take.wav, LocAI, carries on from Old' });
});

proves({ ...pure, id: 'v68812.b.figure.planning_estimate', sourceRef: 'utils/hubNewJob.estimateFigure' }, () => {
  const base = { known: true, low: 0.01, high: 0.04, targetUsd: 2, mode: 'advisory' as const };
  assert.deepEqual(estimateFigure(base, usd), { value: '$0.01–$0.04', hint: 'Target $2.00 · Advisory' });
  assert.equal(estimateFigure({ ...base, low: 0.04 }, usd).value, '$0.04', 'one figure when both round alike');
  assert.equal(estimateFigure({ ...base, low: 0, high: 0 }, usd).value, '—');
  assert.equal(estimateFigure({ ...base, mode: 'hard' }, usd).hint, 'Target $2.00 · Hard stop');
  assert.equal(estimateFigure({ ...base, targetUsd: 0 }, usd).hint, 'No target set');
  assert.deepEqual(estimateFigure({ ...base, known: false }, usd), { value: 'Unknown', hint: 'The Lead’s price is not known · Target $2.00 · Advisory' }, 'an unknown price is never drawn as money');
});

proves({ ...pure, id: 'v68812.b.needs.goal_then_seat_then_the_first_requirement', sourceRef: 'utils/hubNewJob.draftNeeds' }, () => {
  const requirements = ['Attach the external Build Plan.', 'Attach an audio clip.'];
  assert.equal(draftNeeds({ goal: '  ', seats: 0, requirements }), 'write the goal');
  assert.equal(draftNeeds({ goal: 'x', seats: 0, requirements }), 'add a seat');
  assert.equal(draftNeeds({ goal: 'x', seats: 1, requirements }), 'attach the external Build Plan');
  assert.equal(draftNeeds({ goal: 'x', seats: 1, requirements: [] }), null);
  assert.equal(draftNeeds({ goal: 'x', seats: 1, requirements: ['LocAI (This Repo) is unavailable or has not finished staging.'] }), 'LocAI (This Repo) is unavailable or has not finished staging', 'a name keeps its capital');
});

const attached = { count: 2, bytes: 3, files: [{ name: 'a.png', type: 'PNG', bytes: 1 }, { name: 'b.md', type: 'MD', bytes: 2 }] };
proves({ ...pure, id: 'v68812.b.goal.names_the_attached_files_once', sourceRef: 'utils/hubNewJob.goalWithAttached / goalWithoutAttached' }, () => {
  const with2 = goalWithAttached('Make a page.', attached);
  assert.match(with2, /^Make a page\.\n\nThe owner attached 2 files to this job: a\.png \(PNG, 1 B\), b\.md \(MD, 2 B\)\.$/);
  assert.equal(goalWithoutAttached(with2), 'Make a page.', 'round trip');
  assert.equal(goalWithAttached(with2, attached), with2, 'never twice');
  const one = goalWithAttached(with2, { count: 1, bytes: 1, files: [attached.files[0]!] });
  assert.equal(one.match(/The owner attached/g)!.length, 1); assert.match(one, /one file to this job: a\.png/);
  assert.equal(goalWithAttached(with2, undefined), 'Make a page.', 'no files, no sentence');
  assert.equal(goalWithoutAttached('The owner attached great value to this.'), 'The owner attached great value to this.', 'his own words stay');
});

/* ── files on a draft set up by hand ── */
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
const held = (id: string) => idbGet(`hub:job-held:${id}`) as Promise<string | undefined | null>;
const J = (id: string) => getJobs().find(j => j.id === id)!;
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const PNG64 = Buffer.from(PNG).toString('base64');
const picture = async (name = 'logo.png') => (await readAttachments([new File([PNG], name)])).files[0]!;
const note = async () => (await readAttachments([new File(['soup'], 'menu.txt')])).files[0]!;
const draft = (name: string, goal = '') => { const j = newJob(name, '', goal, { output: 'job' } as never); setJobs([...getJobs(), j]); return j.id; };

await provesAsync({ ...pure, id: 'v68812.b.pictures.kept_as_bytes_never_read_as_text', sourceRef: 'utils/hubJobFiles.readAttachments / jobFilesOf / attachProblem / mergeWithinLimits' }, async () => {
  for (const name of ['a.png', 'a.jpg', 'a.jpeg', 'a.webp', 'a.GIF']) assert.equal(kindOf(name), 'image', name);
  const read = await readAttachments([new File([PNG], 'logo.png'), new File([PNG], 'photo.jpg')]);
  assert.deepEqual(read.problems, [], 'zero bytes in a picture are not "a binary file"');
  assert.deepEqual(read.files.map(f => [f.name, f.kind, f.text, f.bytes, f.original?.mimeType]), [['logo.png', 'image', '', PNG.length, 'image/png'], ['photo.jpg', 'image', '', PNG.length, 'image/jpeg']]);
  assert.equal(read.files[0]!.original!.dataBase64, PNG64);
  assert.deepEqual(jobFilesOf(read.files[0]!), [{ name: 'logo.png', text: '', encoding: 'base64', dataBase64: PNG64, mimeType: 'image/png', role: 'input' }], 'one job file, the picture itself');
  assert.deepEqual(briefAttached(read.files)!.files.map(f => [f.type, f.readAs]), [['PNG', undefined], ['JPG', undefined]], 'the Lead is told of no text to read');
  assert.equal(attachProblem('a.png', ATTACH_LIMITS.documentBytes), null);
  assert.match(attachProblem('a.png', ATTACH_LIMITS.documentBytes + 1)!, /a\.png is 10\.0 MB; the limit for a picture is 10\.0 MB\./);
  assert.match((await readAttachments([new File(['x'], 'a.bmp')])).problems[0]!, /a\.bmp is not a file the crew can read\..*pictures \(png, jpg, webp, gif\)/);
  const big = (name: string) => ({ name, text: '', kind: 'image' as const, bytes: 9 * 1024 * 1024 });
  const merged = mergeWithinLimits([], [big('a.png'), big('b.png'), big('c.png')]);
  assert.deepEqual(merged.accepted.map(f => f.name), ['a.png', 'b.png']); assert.match(merged.problems[0]!, /c\.png was left out: the files would come to/);
});

await provesAsync({ ...pure, id: 'v68812.b.pictures.held_until_go_then_a_job_input_file', sourceRef: 'utils/hubJobFiles.attachToJob → releaseHeldFiles → jobFiles' }, async () => {
  const id = draft('Pictures');
  const r = await attachToJob(hubThreadStore, id, [await picture()], 'box');
  assert.equal(r.ok, true); assert.equal(r.held, true);
  assert.deepEqual(J(id).attachments!.map(a => [a.name, a.type, a.state, a.kind, a.readAs]), [['logo.png', 'PNG', 'held', 'image', undefined]]);
  assert.match(J(id).attachments![0]!.sha256, /^[0-9a-f]{64}$/);
  assert.deepEqual(await listJobFiles(id), [], 'the crew cannot read it before Go');
  assert.deepEqual(await releaseHeldFiles(hubThreadStore, id), ['logo.png']);
  const files = await listJobFiles(id);
  assert.deepEqual(files.map(f => [f.name, f.role]), [['logo.png', 'input']]);
  assert.equal((files[0] as { dataBase64?: string }).dataBase64, PNG64, 'the same bytes');
});

await provesAsync({ ...pure, id: 'v68812.b.remove.a_job_with_no_brief_updates_the_goals_sentence', sourceRef: 'utils/hubJobFiles.removeHeldFile' }, async () => {
  const id = draft('By hand');
  await attachToJob(hubThreadStore, id, [await picture(), await note()], 'box');
  const own = 'Make a page from these.';
  hubThreadStore.patch(id, j => ({ goal: goalWithAttached(own, attachedOf(j.attachments ?? [])) }));
  assert.match(J(id).goal, /2 files to this job: logo\.png .*menu\.txt/);
  assert.equal(await removeHeldFile(hubThreadStore, id, 'logo.png'), true);
  assert.equal(J(id).goal, goalWithAttached(own, attachedOf(J(id).attachments!)));
  assert.match(J(id).goal, /one file to this job: menu\.txt/); assert.ok(!J(id).goal.includes('logo.png'), 'its name is gone from the goal');
  assert.ok(!(await held(id))!.includes('logo.png'), 'and its bytes from this Mac');
  assert.equal(await removeHeldFile(hubThreadStore, id, 'menu.txt'), true);
  assert.equal(J(id).goal, own, 'no sentence when nothing is attached'); assert.deepEqual(J(id).attachments, []);
});

await provesAsync({ ...pure, id: 'v68812.b.remove.the_success_criteria_keep_describing_the_same_goal', sourceRef: 'utils/hubJobFiles.removeHeldFile; hub.ts acceptance:goal-drift' }, async () => {
  const id = draft('Planned by hand');
  await attachToJob(hubThreadStore, id, [await picture(), await note()], 'box');
  hubThreadStore.patch(id, j => { const goal = goalWithAttached('Make a page.', attachedOf(j.attachments ?? [])); return { goal, acceptanceContract: { goal, criteria: [] } as never }; });
  await removeHeldFile(hubThreadStore, id, 'logo.png');
  assert.equal(J(id).acceptanceContract!.goal, J(id).goal, 'removing a file never reads as a different goal');
});

await provesAsync({ ...pure, id: 'v68812.b.discard.a_drafts_held_bytes_go_with_it', sourceRef: 'utils/hub.clearDraft → hubJobFiles.dropHeldFiles' }, async () => {
  const gone = draft('Discard me'), kept = draft('Keep me');
  await attachToJob(hubThreadStore, gone, [await picture(), await note()], 'box');
  await attachToJob(hubThreadStore, kept, [await note()], 'box');
  assert.ok((await held(gone))!.includes('logo.png'));
  assert.deepEqual(await clearDraft(gone), { ok: true });
  assert.ok(!(await held(gone)), 'nothing of it is left on this Mac');
  assert.ok((await held(kept))!.includes('menu.txt'), 'another draft keeps its own');
});

finishEvidenceSuite('v6.8.8.12 s1 Gate B · the new-job page: its figures, the one thing it needs, and the files a draft holds · $0');
