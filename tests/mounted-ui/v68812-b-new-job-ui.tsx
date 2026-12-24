// v6.8.8.12 session 1, Gate B: "New job, set up by hand" in the REAL HubWorkspace, on the real job, project, preset and file stores
// (react-dom). The strip and the form share one name; the readiness chip says the one thing missing; Create makes the job with its
// goal, seats and settings; every choice under "How should it run?" reaches that job; Full Send is armed only after its confirm; files,
// an audio track, a ZIP, a folder and a build plan dropped on the page; a team already chosen is kept; a page with no draft yet still
// carries its files into the job. Stand-ins: the launcher's replies, the browser's file reader, audio metadata and layout boxes. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { BannerSlot } from '../../src/components/TipsSlot';
import { ensureJobsLoaded, setJobs, getJobs, newJob, type HubJob } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { newProject } from '../../src/utils/projectChat';
import { newDefaultPosture } from '../../src/utils/spendPosture';
import { idbGet } from '../../src/utils/idb';
import { role, connections, openMoreDom } from '../support/fixtures';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

/* This DOM has no layout engine, file reader or media element. */
const proto = Object.getPrototypeOf(document.createElement('div')) as Record<string, unknown>;
proto.scrollIntoView = () => {};
proto.getBoundingClientRect = () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 });
(globalThis as { FileReader?: unknown }).FileReader = class {
  result: string | null = null; error: unknown = null; onload?: () => void; onerror?: () => void;
  readAsDataURL(f: Blob) { void f.arrayBuffer().then(b => { this.result = `data:${f.type};base64,${Buffer.from(b).toString('base64')}`; this.onload?.(); }); }
  readAsText(f: Blob) { void f.text().then(t => { this.result = t; this.onload?.(); }); }
};
const createElement = document.createElement.bind(document);
document.createElement = ((tag: string, o?: ElementCreationOptions) => {
  const el = createElement(tag, o);
  if (tag.toLowerCase() === 'audio') Object.defineProperty(el, 'src', { configurable: true, get: () => 'blob:x', set() { queueMicrotask(() => { Object.defineProperty(el, 'duration', { configurable: true, value: 42 }); (el as HTMLAudioElement).onloadedmetadata?.(new Event('loadedmetadata')); }); } });
  return el;
}) as typeof document.createElement;
(globalThis as { confirm?: unknown }).confirm = () => true;
console.warn = () => {};
let outside = 0;
globalThis.fetch = (async (input: unknown) => {
  if (String(input).startsWith('/launcher/')) return new Response(JSON.stringify({ ok: true, roots: [] }), { headers: { 'content-type': 'application/json' } });
  outside++; throw new Error('a draft reaches no provider');
}) as typeof fetch;

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
const CONNECTIONS = [...(connections as unknown as Array<{ id: string }>), { id: 'openai', credentialPresent: true, configComplete: true, configValues: {} }];
const CATALOGS = { anthropic: [{ id: 'claude-sonnet-5-5' }, { id: 'claude-sonnet-5' }], gpt: [{ id: 'gpt-6.1-sol' }], gemini: [{ id: 'gemini-3.5-flash' }], kimi: [{ id: 'kimi-k3' }] };
let turns = 0;
const engine = { onSpend: () => {}, getConnections: () => CONNECTIONS, runTurn: async () => { turns++; } };

const tick = () => act(async () => { await new Promise(r => setTimeout(r, 0)); });
const waitFor = async (cond: () => unknown, label: string) => { for (let i = 0; i < 400 && !cond(); i++) await act(async () => { await new Promise(r => setTimeout(r, 2)); }); assert.ok(cond(), label); };
const props = (el: Element) => (el as unknown as Record<string, Record<string, (e: unknown) => void>>)[Object.keys(el).find(k => k.startsWith('__reactProps$'))!];
const $ = <T extends Element = HTMLElement>(sel: string, from: ParentNode = document) => from.querySelector(sel) as T | null;
const all = (sel: string, from: ParentNode = document) => [...from.querySelectorAll(sel)] as HTMLElement[];
const text = (sel: string) => $(sel)?.textContent ?? '';
const click = async (sel: string | Element) => {
  const el = (typeof sel === 'string' ? $(sel) : sel) as HTMLButtonElement | null;
  assert.ok(el, `reachable: ${String(sel)}`); assert.equal(!!el.disabled, false, `enabled: ${String(sel)}`);
  await act(async () => { props(el).onClick({ stopPropagation() {}, preventDefault() {} }); }); await tick();
};
const type = async (sel: string, value: string) => { const el = $(sel); assert.ok(el, `reachable field ${sel}`); await act(async () => { props(el).onChange({ target: { value } }); }); await tick(); };
const byText = (label: string, from: ParentNode = document) => all('button', from).find(b => b.textContent === label)!;
const segment = async (group: string, id: string) => click(`[role="radiogroup"][aria-label="${group}"] [data-segment="${id}"]`);
const chosen = (group: string) => $(`[role="radiogroup"][aria-label="${group}"] [aria-checked="true"]`)?.getAttribute('data-segment') ?? null;
const drop = async (where: string, files: File[], items?: unknown[]) => {
  const el = $(`[data-drop="${where}"]`); assert.ok(el, `a drop target: ${where}`);
  await act(async () => { props(el).onDrop({ dataTransfer: { files, types: ['Files'], ...(items ? { items } : {}) }, preventDefault() {} }); }); await tick();
};
const file = (name: string, body = 'x') => new File([body], name);
const listed = () => all('[data-attached-file]').map(e => e.getAttribute('data-attached-file'));
const seats = () => all('[data-seat]').map(e => e.getAttribute('data-seat'));
const chip = () => text('[data-draft-ready]');
const made = () => getJobs()[0]!;
const held = async (id: string) => String(await idbGet(`hub:job-held:${id}`) ?? '');

async function mount(jobs: HubJob[] = [], extra: Record<string, unknown> = {}) {
  setJobs(jobs);
  const host = createElement('div'); document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(<><BannerSlot /><HubWorkspace engine={engine as never} catalogs={CATALOGS as never} connections={CONNECTIONS as never} active {...extra} /></>));
  await tick(); await tick();
  return { host, async close() { await act(async () => root.unmount()); host.remove(); setJobs([]); } };
}
/** With no jobs the box is the first screen; the page is "Set it up by hand". */
async function byHand() {
  const m = await mount();
  await click('[data-brief-by-hand]');
  await waitFor(() => $('[data-new-job]') && $('[data-draft-ready]'), 'the new-job page and its strip');
  return m;
}
const create = async () => { await click('[data-draft-action="create"]'); await tick(); };

const claim = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };

await provesAsync({ ...claim, id: 'v68812.b.ui.strip_chip_seats_settings_and_create', sourceRef: 'HubNewJob (DraftStrip, Composer) → HubWorkspace.createFromComposer' }, async () => {
  const p = newProject('Bakery'); setProjects([p]);
  const m = await byHand();
  try {
    const draftId = made().id;
    assert.equal(made().projectId, '', 'a fresh draft is bound to no Project until one is chosen');
    await click('[data-project-binding] button');
    await click(`[data-select-portal] [data-value="${p.id}"]`);
    assert.equal(made().projectId, p.id); assert.equal(made().workspaceKind, 'project');
    await click('[data-project-binding] button');
    await click('[data-select-portal] [data-value=""]');
    assert.equal(made().projectId, '', 'the draft holds the choice'); assert.equal(made().workspaceKind, 'standalone');
    assert.match($('[data-project-binding]')!.parentElement!.textContent!, /Standalone · job files only/);

    /* One name, two places. */
    await type('[data-job-title-status] input', 'Menu page');
    assert.equal($<HTMLInputElement>('[data-job-name]')!.value, 'Menu page', 'the strip renames the job in the form');
    await type('[data-job-name]', 'Menu page 2');
    assert.equal($<HTMLInputElement>('[data-job-title-status] input')!.value, 'Menu page 2', 'and the form renames the strip');

    assert.equal(chip(), 'Needs you: write the goal');
    assert.equal($<HTMLButtonElement>('[data-draft-action="create"]')!.disabled, true);
    await type('[data-job-goal]', 'Make a menu page.');
    assert.equal(chip(), 'Ready to create');
    assert.match(text('[data-figure="goal"]'), /4 words/);

    assert.deepEqual(seats(), ['Lead', 'Implementer']);
    await click('[data-seat="Lead"] button'); await click('[data-seat="Implementer"] button');
    assert.equal(chip(), 'Needs you: add a seat'); assert.match(text('[data-figure="crew"]'), /No seats/);
    await click('[data-add-seat="V&V / QA"]');
    assert.equal(chip(), 'Ready to create');
    await click('[data-seat="V&V / QA"] button');
    assert.deepEqual(seats(), [], 'removed again');
    await click('[data-add-seat="V&V / QA"]');
    await click('[data-add-seat-more] button');
    await click('[data-select-portal] [data-value="Lead"]');
    assert.deepEqual(seats(), ['V&V / QA', 'Lead'], 'a seat from a button and one from More');
    await click(byText('Why this crew?'));
    assert.deepEqual(all('[data-recommended-role]').map(e => e.getAttribute('data-recommended-role')), ['V&V / QA', 'Lead']);
    await click('[role="dialog"] [aria-label="Close"]');

    await segment('Output', 'job'); await segment('Workers at once', '4'); await segment('You review', 'off');
    await type('[data-job-target]', '5');
    assert.equal($('[data-spend-line]')!.getAttribute('data-hub-posture'), 'advisory');
    await segment('Job spending posture', 'hard');
    assert.equal($('[data-spend-line]')!.getAttribute('data-hub-posture'), 'hard');
    assert.match(text('[data-figure="estimate"]'), /Target \$5\.00 · Hard stop/);

    /* "If a model stops": the children keep their choices while the master is off. */
    await segment('If a worker stops', 'resume-same');
    await click('[data-build-crew-child="durableCheckpoints"]');
    await click('[data-build-crew-master]');
    assert.equal($('[data-build-crew-children]')!.getAttribute('data-crew-active'), 'false');
    assert.match(text('[data-build-crew-children]'), /Kept, not running/);
    assert.equal(chosen('If a worker stops'), 'resume-same', 'kept');
    assert.equal($('[data-build-crew-child="resumeSameWorkspace"]')!.getAttribute('aria-checked'), 'true');

    await create();
    assert.equal(getJobs().length, 1, 'the draft became the job');
    const j = made();
    assert.equal(j.id, draftId); assert.equal(j.name, 'Menu page 2'); assert.equal(j.goal, 'Make a menu page.'); assert.equal(j.projectId, '');
    assert.deepEqual(j.roles.map(r => r.name), ['V&V / QA', 'Lead']);
    assert.equal(j.settings.output, 'job'); assert.equal(j.settings.maxParallel, 4); assert.equal(j.settings.reviewPolicy, 'off');
    assert.equal(j.settings.jobCeilingUsd, 5); assert.equal(j.settings.spendPosture!.mode, 'hard'); assert.equal((j.settings.spendPosture as { targetUsd: number }).targetUsd, 5);
    assert.deepEqual(j.settings.buildCrew, { enabled: false, durableCheckpoints: false, resumeSameWorkspace: true, autoFailover: false, recoveryPolicy: 'resume-same' });
    assert.equal(j.settings.fullSend, undefined); assert.equal(j.settings.execution, undefined);
  } finally { await m.close(); setProjects([]); }
});

await provesAsync({ ...claim, id: 'v68812.b.ui.full_send_is_armed_only_after_its_confirm', sourceRef: 'HubNewJob Full Send switch → SpendingPosture.FullSendConfirm → settings.fullSend' }, async () => {
  let m = await byHand();
  try {
    const state = () => $('[data-full-send]')!.getAttribute('data-full-send');
    const arm = () => $<HTMLButtonElement>('[data-full-send-arm]')!;
    assert.equal(state(), 'off');
    await click('[data-full-send]');
    assert.equal(state(), 'confirm'); assert.ok(arm(), 'the confirm is open');
    await click(byText('Cancel', $('.hnj-confirm')!));
    assert.equal(state(), 'off');
    await click('[data-full-send]');
    await click('[data-full-send-uncapped]');
    assert.ok($('[data-uncapped-disclosure]'));
    assert.equal(arm().disabled, true, 'uncapped needs "I understand"');
    await click('[data-full-send-understood]');
    assert.equal(arm().disabled, false);
    await type('[data-job-goal]', 'Do it.');
    await create();
    assert.equal(made().settings.fullSend, undefined, 'nothing is armed until Arm is pressed');
  } finally { await m.close(); }

  m = await byHand();
  try {
    await segment('Job spending posture', 'hard');
    await click('[data-full-send]');
    assert.equal($<HTMLButtonElement>('[data-full-send-uncapped]')!.disabled, true, 'a Hard stop keeps the hard stop');
    await click('[data-full-send-arm]');
    assert.equal($('[data-full-send]')!.getAttribute('data-full-send'), 'armed');
    await click('[data-full-send]');
    assert.equal($('[data-full-send]')!.getAttribute('data-full-send'), 'off', 'the switch disarms');
    await type('[data-job-goal]', 'Do it.');
    await create();
    assert.equal(made().settings.fullSend, undefined);
  } finally { await m.close(); }

  m = await byHand();
  try {
    await click('[data-full-send]'); await click('[data-full-send-uncapped]'); await click('[data-full-send-understood]'); await click('[data-full-send-arm]');
    assert.equal($('[data-full-send]')!.getAttribute('data-full-send'), 'armed');
    await type('[data-job-goal]', 'Do it.');
    await create();
    const f = made().settings.fullSend!;
    assert.equal(f.uncapped, true); assert.ok(f.uncappedConfirmedAt); assert.ok(f.armedAt); assert.equal(f.disarmedAt, undefined);
  } finally { await m.close(); }
});

await provesAsync({ ...claim, id: 'v68812.b.ui.providers_own_workspace_on_and_off', sourceRef: 'HubNewJob "Provider’s own workspace" switch and ExecutionControl detail → settings.execution' }, async () => {
  const draft = (execution?: unknown) => { const j = newJob('Held', '', 'Do it.', { output: 'job', jobCeilingUsd: 2, spendPosture: newDefaultPosture(2), ...(execution ? { execution } : {}) } as never); return j; };
  const toggle = () => $('[data-provider-workspace]')!;
  const kept = { environmentId: 'auto', allowance: { preset: 'roomy' }, allowUnknownCost: true };
  let m = await mount([draft(kept)]);
  try {
    await waitFor(() => $('[data-provider-workspace]'), 'the saved draft opens');
    assert.equal(toggle().getAttribute('aria-checked'), 'true');
    await create();
    assert.deepEqual(made().settings.execution, kept, 'left alone, what the draft held is what the job holds');
  } finally { await m.close(); }

  m = await mount([draft(kept)]);
  try {
    await waitFor(() => $('[data-provider-workspace]'), 'the saved draft opens');
    await click(toggle());
    assert.equal(toggle().getAttribute('aria-checked'), 'false'); assert.equal($('[data-provider-limits]'), null);
    await create();
    assert.equal(made().settings.execution, undefined);
  } finally { await m.close(); }

  m = await byHand();
  try {
    await click(toggle());
    await click('[data-provider-limits] button');
    const allowance = $('[role="dialog"] .execution-control [aria-haspopup="listbox"][aria-label^="Allowance:"]'); assert.ok(allowance, 'what it may use is one press away, with no fold');
    await click(allowance);
    await click('[role="listbox"][aria-label="Allowance"] [data-value="lean"]');
    await click('[role="dialog"] [aria-label="Close"]');
    await type('[data-job-goal]', 'Do it.');
    await create();
    assert.equal(made().settings.execution!.environmentId, 'auto'); assert.equal(made().settings.execution!.allowance!.preset, 'lean');
  } finally { await m.close(); }
});

await provesAsync({ ...claim, id: 'v68812.b.ui.dropped_files_are_held_here_listed_and_named_in_the_goal', sourceRef: 'HubNewJob.takeFiles → hubJobFiles.attachToJob (held) / removeHeldFile; goalWithAttached at Create' }, async () => {
  const m = await byHand();
  try {
    const id = made().id;
    await drop('sources', [file('menu.md', '# soup'), new File([new Uint8Array([137, 80, 78, 71, 0])], 'logo.png'), file('a.bmp')]);
    await waitFor(() => listed().length === 2 && !$('[data-files-reading]'), 'both listed');
    assert.deepEqual(listed(), ['menu.md', 'logo.png']);
    assert.match(text('[data-file-problems]'), /a\.bmp is not a file the crew can read/);
    assert.deepEqual(made().attachments!.map(a => [a.name, a.state]), [['menu.md', 'held'], ['logo.png', 'held']]);
    await waitFor(() => made().attachments!.length === 2, 'on the draft');
    assert.match(await held(id), /menu\.md[\s\S]*logo\.png/, 'the bytes are on this Mac');
    assert.equal(all('[data-tab="external"]')[0]!.textContent, 'Something else · 2');
    assert.match(text('[data-figure="sources"]'), /2 files/);
    await click('[data-attached-remove="logo.png"]');
    await waitFor(() => listed().length === 1, 'removed');
    assert.ok(!(await held(id)).includes('logo.png'));

    await drop('sources', [file('code.zip')]);
    await waitFor(() => /code\.zip/.test(text('[data-file-problems]')), 'a ZIP is answered');
    assert.match(text('[data-file-problems]'), /code\.zip: attach a ZIP of code here, under Repository/);
    assert.equal($('[data-source-body]')!.getAttribute('data-source-body'), 'repository');
    assert.deepEqual(listed(), ['menu.md'], 'the ZIP is not attached as a file');

    await type('[data-job-goal]', 'Make a page.');
    assert.equal($<HTMLTextAreaElement>('[data-job-goal]')!.value, 'Make a page.');
    await create();
    assert.match(made().goal, /^Make a page\.\n\nThe owner attached one file to this job: menu\.md \(MD, 6 B\)\.$/);
    assert.deepEqual(made().attachments!.map(a => [a.name, a.state]), [['menu.md', 'held']], 'held until Go');
    assert.equal(turns, 0, 'nothing was planned');
  } finally { await m.close(); }
});

await provesAsync({ ...claim, id: 'v68812.b.ui.one_audio_track_goes_to_the_trimmer', sourceRef: 'HubNewJob.takeFiles → attachAudio → AudioClipSource' }, async () => {
  const m = await byHand();
  try {
    await drop('sources', [file('take.wav', 'RIFF'), file('other.mp3', 'ID3')]);
    await waitFor(() => $('[data-audio-source]') && !$('[data-files-reading]'), 'the trimmer');
    assert.match(text('[data-audio-summary]'), /take\.wav/);
    assert.match(text('[data-file-problems]'), /A job takes one audio file: other\.mp3 left out\./);
    await drop('sources', [file('second.wav', 'RIFF')]);
    await waitFor(() => /second\.wav/.test(text('[data-file-problems]')), 'refused');
    assert.match(text('[data-file-problems]'), /This job already has take\.wav\. Remove it first to use second\.wav\./);
    assert.match(text('[data-figure="sources"]'), /1 track · 0:42/);
    assert.deepEqual(listed(), [], 'a track is not also a job file');
    await click('[data-audio-remove]');
    assert.ok($('[data-no-audio]'));
  } finally { await m.close(); }
});

await provesAsync({ ...claim, id: 'v68812.b.ui.a_dropped_folder_is_read', sourceRef: 'HubAttach.filesOfDrop (webkitGetAsEntry) → HubNewJob.takeFiles' }, async () => {
  const leaf = (name: string) => ({ isFile: true, isDirectory: false, name, file: (ok: (f: File) => void) => ok(file(name)) });
  const dir = (name: string, entries: unknown[]) => ({ isFile: false, isDirectory: true, name, createReader: () => { let left = [entries]; return { readEntries: (ok: (e: unknown[]) => void) => ok(left.shift() ?? []) }; } });
  const folder = dir('notes', [leaf('a.md'), leaf('.DS_Store'), dir('deeper', [leaf('b.txt')])]);
  const m = await byHand();
  try {
    await drop('sources', [file('notes', '')], [{ webkitGetAsEntry: () => folder }]);
    await waitFor(() => listed().length === 2 && !$('[data-files-reading]'), 'the files inside it');
    assert.deepEqual(listed(), ['a.md', 'b.txt']);
    assert.equal($('[data-file-problems]'), null, 'the folder and its hidden file are not reported as files');
  } finally { await m.close(); }
});

await provesAsync({ ...claim, id: 'v68812.b.ui.a_build_plan_is_attached_or_refused_with_its_reason', sourceRef: 'HubNewJob.attachBuildPlan → buildPlanIntake.freezeBuildPlanText / stageBuildPlan' }, async () => {
  const PLAN = ['# Plan', '', '```yaml', 'release: "1.0.0"', 'schema: "locai-build-claims-v1"', 'claims:', '  - id: page.exists', '    required: true', '    evidence: [production-behavior]', '```', ''].join('\n');
  const m = await byHand();
  try {
    await drop('plan', [file('plan.md', '# no appendix')]);
    await waitFor(() => $('[data-plan-problem]'), 'refused');
    assert.match(text('[data-plan-problem]'), /This plan was not accepted: .*no yaml-fenced claim appendix/);
    assert.equal($('[data-plan-attached]'), null);
    await drop('plan', [file('plan.md', PLAN)]);
    await waitFor(() => $('[data-plan-attached]'), 'attached');
    assert.match(text('[data-plan-attached]'), /plan\.mdrelease 1\.0\.0 · 1 claims, 1 required/);
    assert.equal($('[data-plan-problem]'), null);
    await type('[data-job-goal]', 'Build it.');
    await create();
    assert.equal(made().settings.buildPlan!.release, '1.0.0'); assert.equal(made().settings.buildPlan!.claims[0]!.id, 'page.exists');
  } finally { await m.close(); }
});

await provesAsync({ ...claim, id: 'v68812.b.ui.a_draft_with_a_team_keeps_it', sourceRef: 'HubNewJob [data-team-kept] → Edit on Team / Replace from presets' }, async () => {
  /* A planned job sent back with "Revise setup" is the draft that already has a team. */
  const planned = () => { const j = newJob('Team job', '', 'Do it.', { output: 'job' } as never); j.roles = [role('mine', 'gpt', 'gpt-6.1-sol', { kind: 'lead', name: 'My lead', canWrite: false })]; j.status = 'planned'; j.tasks = [{ id: 't', title: 't', detail: 'x', roleId: 'mine', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0 }]; return j; };
  const revised = async () => {
    const m = await mount([planned()]);
    await openMoreDom(m.host); await click('[data-return-to-draft]');
    await waitFor(() => $('[data-team-kept]'), 'the team is shown as kept');
    return m;
  };
  let m = await revised();
  try {
    assert.deepEqual(seats(), ['My lead']); assert.equal($('[data-seat] button'), null, 'no Remove on a kept seat'); assert.equal($('[data-add-seat]'), null);
    await create();
    assert.deepEqual(made().roles.map(r => r.name), ['My lead']); assert.equal(made().roles[0]!.model, 'gpt-6.1-sol');
  } finally { await m.close(); }

  m = await revised();
  try {
    await click(byText('Edit on Team'));
    await waitFor(() => !$('[data-new-job]'), 'the page gives way to Team');
    assert.ok($('[data-crew-role]'), 'the Team sheet');
    assert.deepEqual(made().roles.map(r => r.name), ['My lead']);
  } finally { await m.close(); }

  m = await revised();
  try {
    await click(byText('Replace from presets'));
    assert.equal($('[data-team-kept]'), null);
    await click('[data-add-seat="V&V / QA"]');
    const offered = seats();
    await create();
    assert.deepEqual(made().roles.map(r => r.name), offered); assert.ok(offered.includes('V&V / QA') && !offered.includes('My lead'));
  } finally { await m.close(); }
});

await provesAsync({ ...claim, id: 'v68812.b.ui.a_seeded_page_carries_its_files_into_the_job', sourceRef: 'HubNewJob pending files → createFromComposer → hubCommands.attach' }, async () => {
  const seed = { name: 'Handed over', goal: 'Tidy the notes.', standalone: true };
  const m = await mount([], { seed });
  try {
    await waitFor(() => $('[data-new-job]'), 'the seeded page');
    assert.equal(getJobs().length, 0, 'no draft yet');
    await drop('sources', [file('one.md', 'one'), file('two.md', 'two')]);
    await waitFor(() => listed().length === 2 && !$('[data-files-reading]'), 'listed');
    await click('[data-attached-remove="two.md"]');
    assert.deepEqual(listed(), ['one.md']);
    await create();
    await waitFor(() => getJobs()[0]?.attachments?.length === 1, 'the file is on the job');
    const j = made();
    assert.match(j.goal, /^Tidy the notes\.\n\nThe owner attached one file to this job: one\.md/);
    assert.deepEqual(j.attachments!.map(a => [a.name, a.state]), [['one.md', 'held']]);
    let bytes = ''; for (let i = 0; i < 400 && !bytes; i++) { await tick(); bytes = await held(j.id); }
    assert.ok(bytes.includes('one.md'), 'held on this Mac'); assert.ok(!bytes.includes('two.md'));
  } finally { await m.close(); }
});

assert.equal(outside, 0, 'nothing left this process');
finishEvidenceSuite('v6.8.8.12 s1 Gate B · the new-job page in the real Hub · $0');
