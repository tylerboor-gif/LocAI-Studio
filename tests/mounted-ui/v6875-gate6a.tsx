// v6.8.7.5 Gate 6a — Checkpoint 2 fixes on screen, in the REAL HubWorkspace and ArtifactViewer (react-dom; this DOM has no
// layout engine, so item 8's measurement was taken in Chromium and recorded in GATE_6A.md; here the sheet's contents are
// checked). 6: a plan can be answered in words before Go, with the cost shown before sending, through hubCommands.revise.
// 8: the full-window sheet holds only the header, the host line and the frame. 9: ＋ New job shows nothing from the
// previously selected job. 10: with no jobs the box is the first screen. 11: neutral examples in the box. 13: the box
// states what the job will use, and "change" opens the job settings as a sheet. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { BannerSlot } from '../../src/components/TipsSlot';
import { ArtifactViewer } from '../../src/components/ArtifactViewer';
import { ensureJobsLoaded, setJobs, getJobs, newJob, runJob, approvePlanRevision, isJobBusy, jobArtifactRecords, type HubEngineDeps, type HubJob, type HubTask } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { newDefaultPosture } from '../../src/utils/spendPosture';
import { RUNTIME_FIXTURE_FILES } from '../../src/data/artifactRuntimeFixture';
import { heldEngine, scriptedEngine, role, until, connections, type ToolCall } from '../support/fixtures';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

(Object.getPrototypeOf(document.createElement('div')) as { scrollIntoView: () => void }).scrollIntoView = () => {};
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);

const task = (id: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'Write a short note.', roleId: 'w', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...over });
const J = (id: string) => getJobs().find(j => j.id === id)!;
const contract = (goal: string) => ({ schema: 1 as const, goal, criteria: [{ id: 'c1', statement: 'The note reads well.', evidenceKind: 'content' as const, verification: 'Read it.', required: true, mechanism: 'reviewer' as const }], generatedBy: { provider: 'anthropic', model: 'claude-sonnet-5-5', at: 1, artifactSeen: false } });
function job(name: string, over: Partial<HubJob> = {}): HubJob {
  const j = newJob(name, '', 'Make a small page.', { output: 'job', maxParallel: 1, reviewPolicy: 'final-output', reviewGate: false, compactAtEnd: false, jobCeilingUsd: 2, spendPosture: newDefaultPosture(2), allowUnknownSpend: true, maxRepairs: 2 } as never);
  j.roles = [role('lead', 'anthropic', 'claude-sonnet-5-5', { kind: 'lead', name: 'Lead', canWrite: false }), role('w', 'gpt', 'gpt-6.1-sol', { name: 'Writer' })];
  return { ...j, ...over };
}
const plannedJob = (name: string, over: Partial<HubJob> = {}) => job(name, { status: 'planned', tasks: [task('A', { estimateUsd: 0.05, checks: [{ kind: 'acceptance' }] })], estimate: { plan: 0, job: 0.05 }, acceptanceContract: contract('Make a small page.'), ...over });
const settle = async (ms = 30) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const click = async (el: Element | null | undefined) => { assert.ok(el, 'reachable control'); assert.equal((el as HTMLButtonElement).disabled, false, `${el!.textContent} is enabled`); await act(async () => (el as HTMLButtonElement).click()); await settle(); };
const type = async (el: Element | null, value: string) => {
  assert.ok(el, 'reachable field');
  const key = Object.keys(el).find(k => k.startsWith('__reactProps$'))!;
  await act(async () => { (el as unknown as Record<string, { onChange: (e: { target: { value: string } }) => void }>)[key].onChange({ target: { value } }); });
};
const CONNECTIONS = [...(connections as unknown as Array<{ id: string }>), { id: 'openai', credentialPresent: true, configComplete: true, configValues: {} }];
const CATALOGS = { anthropic: [{ id: 'claude-sonnet-5' }, { id: 'claude-sonnet-5-5' }], gpt: [{ id: 'gpt-6.1-sol' }] };
async function mount(jobs: HubJob[], engine: unknown = heldEngine().deps) {
  setJobs(jobs);
  const host = document.createElement('div'); const rail = document.createElement('aside');
  document.body.append(host, rail);
  const root: Root = createRoot(host);
  await act(async () => root.render(<><BannerSlot /><HubWorkspace engine={engine as never} catalogs={CATALOGS as never} connections={CONNECTIONS as never} settingsRailEl={rail} active /></>));
  await settle();
  return { host, rail, async close() { await act(async () => root.unmount()); host.remove(); rail.remove(); } };
}
const newJobButton = (m: { host: HTMLElement }) => [...m.host.querySelectorAll('button')].find(b => b.textContent === '＋ New job');

// ── 9 and 11 ─────────────────────────────────────────────────────────────────
await provesAsync({ claim: 'v6875.gate6a.new_job_shows_nothing_from_another_job', id: 'v6875.gate6a.new_job_box_has_no_other_jobs_header_and_neutral_examples', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubWorkspace boxOpen → usePublishBanner(null), NeedsYouStrip / HubJobPanel hidden; HubSayIt BriefBox placeholders' }, async () => {
  const chess = plannedJob('Chess vs Grok');
  const m = await mount([chess]);
  try {
    assert.ok(document.querySelector('[data-mission-compose]')?.textContent?.includes('Chess vs Grok') || (document.querySelector('.mc-job-title') as HTMLInputElement | null)?.value === 'Chess vs Grok', 'the selected job\'s header shows first');
    await click(newJobButton(m));
    const box = m.host.querySelector('[data-brief-box]');
    assert.ok(box, 'the box is open');
    assert.equal(document.querySelector('[data-mission-compose]'), null, 'no job name, state pill or spend strip above the box');
    assert.equal(document.querySelector('.mc-job-title'), null);
    assert.equal(document.querySelector('[data-job-progress]'), null);
    assert.equal(m.host.querySelector('[data-job-sticky-header]'), null);
    assert.equal(document.querySelector('[data-job-panel]') ?? document.querySelector('.hub-job-panel'), null, 'nor the job panel');
    assert.doesNotMatch(m.host.querySelector('.hub-main')!.textContent!, /Chess vs Grok/, 'nothing in the main area names the other job');
    /* 11 — neutral examples. */
    const ask = box!.querySelector('[data-brief-ask]')!.getAttribute('placeholder')!;
    const lines = box!.querySelector('[data-brief-acceptance]')!.getAttribute('placeholder')!;
    assert.doesNotMatch(`${ask} ${lines}`, /chess|grok/i, 'the examples are not the chess job');
    assert.ok(ask.length > 20 && lines.split('\n').length === 2, 'they are still examples: a sentence and two lines');
  } finally { await m.close(); }
});

// ── 10 and 13 ────────────────────────────────────────────────────────────────
await provesAsync({ claim: 'v6875.gate6a.box_first_and_states_defaults', id: 'v6875.gate6a.no_jobs_box_is_first_and_states_what_the_job_will_use', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubWorkspace boxOpen (no jobs) · hubBoxDefaults.boxDefaultsLine · JobSettingsSheet on the box draft → hubCommands.start({ draftId })' }, async () => {
  const prompts: string[] = [];
  const engine = {
    onSpend: () => {}, getConnections: () => CONNECTIONS,
    runTurn: async (a: Parameters<HubEngineDeps['runTurn']>[0]) => {
      const first = (a as { messages?: Array<{ content: unknown }> }).messages?.[0]?.content; const user = typeof first === 'string' ? first : '';
      let reply = 'done';
      if (/Produce a plan as JSON ONLY/.test(user)) { prompts.push(user); reply = JSON.stringify({ tasks: [{ title: 'Write the note', detail: 'A short note.', role: /\[(r_[^\]]+)\] — GPT/.exec(user)?.[1] ?? 'writer', dependsOn: [] }], acceptanceCriteria: [{ id: 'c1', statement: 'The note is short.', evidenceKind: 'content', verification: 'Read it.', required: true, mechanism: 'reviewer', covers: [1] }] }); }
      (a as { onCost?: (n: number) => void }).onCost?.(0.001); (a as { onChunk?: (s: string) => void }).onChunk?.(reply); (a as { onFinishReason?: (s: string) => void }).onFinishReason?.('stop');
    },
  };
  const m = await mount([], engine);
  try {
    const box = m.host.querySelector('[data-brief-box]');
    assert.ok(box, '10: with no jobs at all, the box is the first screen');
    assert.equal(document.querySelector('[data-draft-compose]'), null, 'not the hand set-up');
    assert.equal(box!.querySelector('[data-brief-cancel]'), null, 'nothing to cancel back to');
    assert.ok(box!.querySelector('[data-brief-by-hand]'), 'the hand set-up stays one click away');
    /* 13 — the defaults, stated under the crew line. */
    const crewLine = box!.querySelector('[data-brief-crew]')!;
    const defaults = box!.querySelector('[data-brief-defaults]')!;
    /* v6.8.8.4 Gate D3 (rule 19): the crew is shown seat by seat under its line, so the defaults sit directly under the seats. */
    const seats = box!.querySelector('[data-brief-seats]')!;
    assert.ok(crewLine.nextElementSibling === seats && seats.nextElementSibling === defaults, 'the defaults are directly under the crew (its line, then its seats)');
    assert.match(defaults.textContent!, /^Standalone · 1 task at a time · Advisory spending, target \$2\.00 · change$/);
    await click(defaults.querySelector('[data-brief-defaults-change]'));
    assert.ok(m.host.querySelector('[data-brief-box]'), 'the box stays open');
    const sheet = document.querySelector('.hub-sheet');
    assert.ok(sheet, '"change" opens the job settings as a sheet');
    const draft = getJobs().find(j => j.status === 'draft')!;
    act(() => { setJobs(prev => prev.map(j => j.id === draft.id ? { ...j, settings: { ...j.settings, maxParallel: 3 } } : j)); });
    await settle();
    assert.match(m.host.querySelector('[data-brief-defaults]')!.textContent!, /3 tasks at a time/, 'the line follows the settings');
    await type(m.host.querySelector('[data-brief-ask]'), 'Write me a short note.');
    await click(m.host.querySelector('[data-brief-start]'));
    await until(() => getJobs().length === 1 && getJobs()[0].status === 'planned', 'the job was planned');
    assert.equal(getJobs()[0].id, draft.id, 'the settings you changed became the job (no second job)');
    assert.equal(getJobs()[0].settings.maxParallel, 3);
    assert.equal(getJobs()[0].brief!.ask, 'Write me a short note.');
    assert.equal(prompts.length, 1);
    await settle(60);
  } finally { await m.close(); }
});

// ── 6 ────────────────────────────────────────────────────────────────────────
await provesAsync({ claim: 'v6875.gate6a.plan_answered_in_words', id: 'v6875.gate6a.plan_reply_takes_a_typed_answer_with_its_cost_before_sending', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubSayIt PlanReply [data-plan-answer] → hubCommands.reviseEstimate / revise → revisePlanWithIntent' }, async () => {
  const prompts: string[] = [];
  const engine = {
    onSpend: () => {}, getConnections: () => CONNECTIONS,
    runTurn: async (a: Parameters<HubEngineDeps['runTurn']>[0]) => {
      const first = (a as { messages?: Array<{ content: unknown }> }).messages?.[0]?.content; const user = typeof first === 'string' ? first : '';
      let reply = 'done';
      if (/Produce a plan as JSON ONLY|OWNER REVISION REQUEST/.test(user)) { prompts.push(user); reply = JSON.stringify({ goal: 'Make a small page: a two-line note.', tasks: [{ title: 'Write the shorter note', detail: 'Two lines.', role: 'w', dependsOn: [] }], acceptanceCriteria: [{ id: 'c1', statement: 'The note is two lines.', evidenceKind: 'content', verification: 'Read it.', required: true, mechanism: 'reviewer' }] }); }
      (a as { onCost?: (n: number) => void }).onCost?.(0.001); (a as { onChunk?: (s: string) => void }).onChunk?.(reply); (a as { onFinishReason?: (s: string) => void }).onFinishReason?.('stop');
    },
  };
  const planned = plannedJob('Welcome note');
  const m = await mount([planned], engine);
  try {
    const answer = m.host.querySelector('[data-plan-reply] [data-plan-answer]');
    assert.ok(answer, 'before Go the plan can be answered in words');
    const send = answer!.querySelector('[data-plan-answer-send]') as HTMLButtonElement;
    assert.match(send.textContent!, /^Send to the Lead · est \$\d/, 'the cost is shown before sending');
    assert.equal(send.disabled, true, 'nothing to send yet');
    await type(answer!.querySelector('[data-plan-answer-text]'), 'Make it two lines, not a paragraph.');
    await click(m.host.querySelector('[data-plan-answer-send]'));
    await until(() => prompts.some(p => p.includes('Make it two lines, not a paragraph.')), 'the reply reached the Lead through revise');
    await until(() => J(planned.id).tasks.some(t => t.title === 'Write the shorter note'), 'the Lead returned a revised plan');
    assert.equal(J(planned.id).consentAt, undefined, 'nothing ran: Go is still yours');
    await settle(60);
  } finally { await m.close(); }
});

// ── 8 ────────────────────────────────────────────────────────────────────────
await provesAsync({ claim: 'v6875.gate6a.expand_fills', id: 'v6875.gate6a.expanded_sheet_holds_only_header_host_line_and_frame', evidence: ['production-mount', 'production-behavior'], sourceRef: 'ArtifactViewer (expanded: no summary, Runtime II panel or file list beside the frame)' }, async () => {
  const writeSite = async (tool: ToolCall) => { for (const f of RUNTIME_FIXTURE_FILES) await tool('write_file', { name: f.name, content: f.text, why: 'site' }); return 'site written'; };
  const build = { id: 'site', title: 'Build site', detail: 'Build the site.', roleId: 'impl', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, artifactExpectation: 'interactive-web', checks: [{ kind: 'interactive-web', entry: 'index.html' }] } as HubTask;
  const j = newJob('Stage', '', 'Build the tiny stateful website.', { output: 'job', maxParallel: 1, jobCeilingUsd: 0, reviewPolicy: 'off', reviewGate: false, compactAtEnd: false, maxRepairs: 0 } as never);
  j.roles = [role('impl', 'kimi', 'kimi-k3')]; j.tasks = [build];
  setJobs([j]); approvePlanRevision(j.id);
  await runJob(scriptedEngine({ tasks: { 'Build site': writeSite } }).deps, j.id);
  await until(() => !isJobBusy(j.id) && J(j.id).status !== 'running', 'the site is built');
  const artifactId = jobArtifactRecords(J(j.id))[0].id;
  const host = document.createElement('div'); document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<ArtifactViewer job={J(j.id)} artifactId={artifactId} headerSummary={<div data-summary-probe>Result card</div>} onClose={() => {}} />));
    await settle(120);
    const viewer = host.querySelector('.artifact-viewer')!;
    assert.ok(viewer.querySelector('[data-summary-probe]'), 'on the stage: the revision summary');
    assert.ok(viewer.querySelector('.artifact-viewer-files'), 'and the file list');
    const hadPanel = !!viewer.querySelector('[data-runtime-panel]');   // only when the page asks the host for something
    await click(host.querySelector('[data-artifact-expand]'));
    assert.equal(viewer.getAttribute('data-artifact-expanded'), 'true');
    assert.equal(viewer.querySelector('[data-summary-probe]'), null, 'the sheet does not give the summary a share of the height');
    assert.equal(viewer.querySelector('.artifact-viewer-files'), null);
    assert.equal(viewer.querySelector('[data-runtime-panel]'), null);
    const frame = viewer.querySelector('iframe[data-artifact-frame]') as HTMLIFrameElement;
    assert.ok(frame, 'the frame is there');
    assert.equal(frame.style.height, '', 'no fixed height: it takes the rest of the sheet');
    assert.ok(viewer.querySelector('.artifact-viewer-head [data-artifact-expand]'), 'Collapse stays in the header');
    await click(host.querySelector('[data-artifact-expand]'));
    assert.ok(viewer.querySelector('[data-summary-probe]') && viewer.querySelector('.artifact-viewer-files') && (!hadPanel || viewer.querySelector('[data-runtime-panel]')), 'Collapse brings them back');
  } finally { await act(async () => root.unmount()); host.remove(); }
});

finishEvidenceSuite('v6.8.7.5 Gate 6a · on screen: plan answered in words, Expand fills, a clean New job box, box first with no jobs, neutral examples, the box states its defaults · $0');
