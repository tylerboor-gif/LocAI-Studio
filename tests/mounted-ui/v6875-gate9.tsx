// v6.8.7.5 Gate 9 — attach and drop files in the REAL HubWorkspace (react-dom, the real planner behind a scripted provider
// boundary): ＋ New job › "What do you want?" › Attach files… lists the file with its size and the limits; a dropped file
// and a dropped Word file join it; Start plans with the files held on this Mac (the Lead sees names, never content); the plan
// check in the reply lists them under what the crew may read; the thread's reply box attaches more (held until Go) and
// removes a held one; Go makes them job files. Also on screen: the optional second
// opinion with its estimate before it runs, and the saved-procedures line under the box. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { BannerSlot } from '../../src/components/TipsSlot';
import { ensureJobsLoaded, setJobs, getJobs, newJob, isJobBusy, type HubEngineDeps, type HubJob, type HubTask } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { newDefaultPosture } from '../../src/utils/spendPosture';
import { listJobFiles } from '../../src/utils/jobFiles';
import { role, until, connections } from '../support/fixtures';
import { docxBlob } from '../support/documents';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

/* This DOM has no layout engine. */(Object.getPrototypeOf(document.createElement('div')) as { scrollIntoView: () => void }).scrollIntoView = () => {};
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);

const task = (id: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'Write a short note.', roleId: 'w', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...over });
const J = (id: string) => getJobs().find(j => j.id === id)!;
function job(name: string, over: Partial<HubJob> = {}): HubJob {
  const j = newJob(name, '', 'Make a small page.', { output: 'job', maxParallel: 1, reviewPolicy: 'final-output', reviewGate: false, compactAtEnd: false, jobCeilingUsd: 2, spendPosture: newDefaultPosture(2), allowUnknownSpend: true, maxRepairs: 2 } as never);
  j.roles = [role('lead', 'anthropic', 'claude-sonnet-5-5', { kind: 'lead', name: 'Lead', canWrite: false }), role('w', 'gpt', 'gpt-6.1-sol', { name: 'Writer' })];
  return { ...j, ...over };
}
const settle = async (ms = 30) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const click = async (el: Element | null | undefined) => { assert.ok(el, 'reachable control'); assert.equal((el as HTMLButtonElement).disabled, false, `${el!.textContent} is enabled`); await act(async () => (el as HTMLButtonElement).click()); await settle(); };
const props = (el: Element) => (el as unknown as Record<string, Record<string, (e: unknown) => void>>)[Object.keys(el).find(k => k.startsWith('__reactProps$'))!];
/* This DOM does not drive React's change tracking, so the element's own handlers are called, as the earlier Hub tests do. */
const type = async (el: Element | null, value: string) => { assert.ok(el, 'reachable field'); await act(async () => { props(el).onChange({ target: { value } }); }); };
const pick = async (el: Element | null, files: File[]) => { assert.ok(el, 'the file picker exists'); await act(async () => { props(el).onChange({ target: { files, value: '' } }); }); await settle(40); };
const drop = async (el: Element | null, files: File[]) => { assert.ok(el, 'a drop target'); await act(async () => { props(el).onDrop({ dataTransfer: { files, types: ['Files'] }, preventDefault() {} }); }); await settle(40); };

const CONNECTIONS = [...(connections as unknown as Array<{ id: string }>), { id: 'openai', credentialPresent: true, configComplete: true, configValues: {} }];
const CATALOGS = { anthropic: [{ id: 'claude-sonnet-5' }, { id: 'claude-sonnet-5-5' }], gpt: [{ id: 'gpt-6.1-sol' }] };
async function mount(jobs: HubJob[], engine: unknown) {
  setJobs(jobs);
  const host = document.createElement('div'); const rail = document.createElement('aside');
  document.body.append(host, rail);
  const root: Root = createRoot(host);
  await act(async () => root.render(<><BannerSlot /><HubWorkspace engine={engine as never} catalogs={CATALOGS as never} connections={CONNECTIONS as never} settingsRailEl={rail} active /></>));
  await settle();
  return { host, async close() { await act(async () => root.unmount()); host.remove(); rail.remove(); } };
}

await provesAsync({ claim: 'v6875.gate9.files_on_a_job', id: 'v6875.gate9.attach_and_drop_in_the_box_and_the_thread', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubSayIt BriefBox + HubThreadView reply box → HubAttach (pick, drop) → hubCommands.start(files) / attach → PlanReply plan check "reads" line → hubCommands.go' }, async () => {
  const prompts: string[] = [];
  const engine = {
    onSpend: () => {}, getConnections: () => CONNECTIONS,
    runTurn: async (a: Parameters<HubEngineDeps['runTurn']>[0]) => {
      const first = (a as { messages?: Array<{ content: unknown }> }).messages?.[0]?.content; const user = typeof first === 'string' ? first : '';
      let reply = 'done';
      if (/Produce a plan as JSON ONLY/.test(user)) { prompts.push(user); reply = JSON.stringify({ tasks: [{ title: 'Write the note', detail: 'Use the attached menu.', role: /\[(r_[^\]]+)\] — GPT/.exec(user)?.[1] ?? 'writer', dependsOn: [] }], acceptanceCriteria: [{ id: 'c1', statement: 'The note names the dishes.', evidenceKind: 'content', verification: 'Read it.', required: true, mechanism: 'reviewer', covers: [1] }] }); }
      (a as { onCost?: (n: number) => void }).onCost?.(0.001); (a as { onChunk?: (s: string) => void }).onChunk?.(reply); (a as { onFinishReason?: (s: string) => void }).onFinishReason?.('stop');
    },
  };
  const m = await mount([job('Existing', { status: 'planned', tasks: [task('A')], estimate: { plan: 0, job: 0.05 } })], engine);
  try {
    await click([...m.host.querySelectorAll('button')].find(b => b.textContent === '＋ New job'));
    const box = m.host.querySelector('[data-brief-box]')!;
    assert.match(box.querySelector('[data-attach-limits]')!.textContent!, /Text files .* up to 256 KB each; PDF and Word \(\.docx\) files up to 10\.0 MB and 300 pages each; pictures \(png, jpg, webp, gif\) up to 10\.0 MB each\. 8 files and 20\.0 MB in all\./, 'the limits are stated');
    assert.match(box.querySelector('[data-procedures-line]')!.textContent!, /Saved procedures: none yet · Manage/);
    await pick(box.querySelector('[data-attach-input="box"]'), [new File(['dish,price\nsoup,12\n'], 'menu.csv'), new File(['x'], 'photo.bmp')]);
    assert.deepEqual([...box.querySelectorAll('[data-attach-file]')].map(e => e.getAttribute('data-attach-file')), ['menu.csv'], 'the picked text file is listed');
    assert.match(box.querySelector('[data-attach-problem]')!.textContent!, /photo\.bmp is not a file the crew can read/, 'a refused file is named with why');
    await drop(box, [new File(['# Notes'], 'notes.md')]);
    assert.deepEqual([...box.querySelectorAll('[data-attach-file]')].map(e => e.getAttribute('data-attach-file')), ['menu.csv', 'notes.md'], 'a dropped file joins them');
    assert.match(box.querySelector('[data-attach-note]')!.textContent!, /The Lead sees their names when it plans; their contents stay on this Mac until you press Go/);
    await click(box.querySelector('[data-attach-remove="notes.md"]'));
    await drop(box, [new File([docxBlob(['Jane Doe', 'Head baker'])], 'resume.docx')]);
    await until(() => !!box.querySelector('[data-attach-file="resume.docx"]'), 'a Word file is read on this Mac and listed');
    assert.equal(getJobs().length, 1, 'attaching creates nothing');
    await type(box.querySelector('[data-brief-ask]'), 'Write a note about tonight’s menu.');
    await click(box.querySelector('[data-brief-start]'));
    await until(() => getJobs().length === 2 && getJobs()[1].status === 'planned', 'the job was created and planned');
    await settle(60);
    const made = getJobs()[1];
    assert.deepEqual(made.attachments!.map(a => [a.name, a.state, a.from]), [['menu.csv', 'held', 'box'], ['resume.docx', 'held', 'box']]);
    assert.ok(prompts[0].includes('menu.csv') && prompts[0].includes('resume.docx (Word'), 'the Lead saw the names');
    assert.ok(!prompts[0].includes('soup') && !prompts[0].includes('Head baker'), 'and no content before Go');
    const reads = m.host.querySelector('[data-plan-reply] [data-plan-check-line="reads"]')!;
    assert.ok(reads, 'the plan check in the reply has the line');
    assert.match(reads.textContent!, /The crew may read 2 files you attached\. Their contents stay on this Mac until you press Go\.menu\.csv · CSV · 19 B · held on this Mac/);
    assert.match(reads.textContent!, /resume\.docx · Word · \d+ B · the crew reads its text as resume\.docx\.txt · held on this Mac/);
    assert.deepEqual((await listJobFiles(made.id)).filter(f => f.role === 'input'), []);

    /* The thread's reply box: pick a file, attach it (held until Go). */
    const reply = m.host.querySelector('[data-hub-thread="job"] [data-thread-reply]')!;
    await pick(reply.querySelector('[data-attach-input="thread"]'), [new File(['allergens: nuts'], 'allergens.txt'), new File(['not this'], 'extra.txt')]);
    assert.match(reply.querySelector('[data-attach-send]')!.textContent!, /Attach to the job · held until Go/);
    await click(reply.querySelector('[data-attach-send]'));
    await until(() => (J(made.id).attachments ?? []).length === 4, 'attached from the thread');
    await settle(40);
    /* A held file can be removed from the reply box (Ty, 2026-11-19). */
    assert.deepEqual([...m.host.querySelectorAll('[data-held-file]')].map(e => e.getAttribute('data-held-file')), ['menu.csv', 'resume.docx', 'allergens.txt', 'extra.txt']);
    await click(m.host.querySelector('[data-held-remove="extra.txt"]'));
    await until(() => !(J(made.id).attachments ?? []).some(a => a.name === 'extra.txt'), 'removed');
    await settle(40);
    assert.equal(m.host.querySelector('[data-held-file="extra.txt"]'), null);
    assert.match(m.host.querySelector('[data-thread-notice]')!.textContent!, /Held on this Mac until you press Go/);
    assert.ok([...m.host.querySelectorAll('[data-thread-entry="files"]')].some(e => /allergens\.txt/.test(e.textContent!)), 'the attachment is a line in the conversation');

    /* The optional second opinion, with its estimate before it runs. */
    const op = m.host.querySelector('[data-second-opinion-offer]')!;
    assert.ok(op, 'offered under a plan that waits for Go');
    assert.match(op.querySelector('[data-second-opinion-ask]')!.textContent!, /^Ask for a second opinion · est \$/);
    assert.ok(op.querySelectorAll('[data-second-opinion-choice]').length >= 1, 'chips, not a dropdown');

    await click(m.host.querySelector('[data-plan-reply] [data-plan-go]'));
    await until(() => (J(made.id).attachments ?? []).every(a => a.state === 'readable'), 'Go released them');
    await until(() => !isJobBusy(made.id) && J(made.id).tasks[0].status !== 'todo', 'the run finished'); await settle(60);
    assert.deepEqual((await listJobFiles(made.id)).filter(f => f.role === 'input').map(f => f.name).sort(), ['allergens.txt', 'menu.csv', 'resume.docx', 'resume.docx.txt']);
    assert.equal(m.host.querySelector('[data-held-files]'), null, 'nothing is held after Go');
    assert.equal(m.host.querySelector('[data-second-opinion-offer]'), null, 'no second opinion after Go');
  } finally { await m.close(); }
});

finishEvidenceSuite('v6.8.7.5 Gate 9 · attach and drop on the box and the thread, mounted · $0');
