// v6.8.8.5 session 4, Gate 0.5: "Show me" in the Needs-you popover goes to the thing. Cause (Ty, 12-03, job_mx7mlc44_6mv6): for a stop it only set the view
// to the Board, which was already open, and the popover stayed over it, so the button opened nothing. In the REAL HubWorkspace (react-dom, a held engine): a job
// whose task is held at its turns shows the stop in the popover; "Show me" closes the popover and opens the board with THAT task's card (the Task Inspector),
// and a stopped job with two held tasks opens the first stop's. $0. It FAILS on the commit before this change: nothing opens (no Task Inspector).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { BannerSlot } from '../../src/components/TipsSlot';
import { ensureJobsLoaded, setJobs, newJob, type HubJob, type HubTask } from '../../src/utils/hub';
import { openContextChip } from '../../src/components/MissionHeader';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { newDefaultPosture } from '../../src/utils/spendPosture';
import { heldEngine, role, connections } from '../support/fixtures';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

/* This DOM has no layout engine. */(Object.getPrototypeOf(document.createElement('div')) as { scrollIntoView: () => void }).scrollIntoView = () => {};
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);

const REPORT = 'Neon\'s price is in. REMAINING: (1) Read `src/utils/pricingRegistry.ts` and make `datedPrices` take a missing cached-input price.';
const task = (id: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'Wire it in.', roleId: 'w', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...over });
function job(name: string, over: Partial<HubJob> = {}): HubJob {
  const j = newJob(name, '', 'Make a small change.', { output: 'job', maxParallel: 1, reviewPolicy: 'final-output', reviewGate: false, compactAtEnd: false, jobCeilingUsd: 2, spendPosture: newDefaultPosture(2), allowUnknownSpend: true, maxRepairs: 2 } as never);
  j.roles = [role('lead', 'anthropic', 'claude-sonnet-5-5', { kind: 'lead', name: 'Lead', canWrite: false }), role('w', 'gpt', 'gpt-6.1-sol', { name: 'Writer' })];
  return { ...j, ...over };
}
const settle = async (ms = 30) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const click = async (el: Element | null | undefined) => { assert.ok(el, 'reachable control'); await act(async () => (el as HTMLButtonElement).click()); await settle(60); };
const CATALOGS = { anthropic: [{ id: 'claude-sonnet-5-5' }], gpt: [{ id: 'gpt-6.1-sol' }] };
async function mount(jobs: HubJob[]) {
  setJobs(jobs);
  const host = document.createElement('div'); const rail = document.createElement('aside');
  document.body.append(host, rail);
  const root: Root = createRoot(host);
  await act(async () => root.render(<><BannerSlot /><HubWorkspace engine={heldEngine().deps as never} catalogs={CATALOGS as never} connections={connections as never} settingsRailEl={rail} active /></>));
  await settle();
  return { host, rail, async close() { openContextChip(null); await act(async () => root.unmount()); host.remove(); rail.remove(); } };
}
const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

try {
  await provesAsync({ claim: undefined as never, id: 'v6885.s4g0.show_me_on_a_turn_stop_opens_the_board_with_that_tasks_card', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubWorkspace.openNeed (stop → setRequestedTaskId) → Board → Task Inspector; hubShell.needsYou NeedItem.taskId' }, async () => {
    const stopped = job('Integrate gemini-4-neon', { status: 'stopped', consentAt: 1, startedAt: 1, tasks: [
      task('A', { title: 'Wire the lifecycle entry', status: 'done', result: 'Done.', finishedAt: 2 }),
      task('B', { title: 'Add exact Neon contract controls and pricing', result: REPORT, holdpoint: { kind: 'waiting-owner', reason: 'Turns per task reached: 7 turns (79 tool calls) and the task is not finished. Its notes are kept. Choose how it goes on.', at: 1 } as never,
        turnCarry: { turns: 7, why: 'remaining', notes: [REPORT], calls: ['workspace_read src/utils/pricingRegistry.ts (3,000 characters)'], results: '', edited: true, idle: 0 } as never }),
    ] });
    const m = await mount([stopped]);
    try {
      assert.ok(!document.querySelector('.hub-task-inspector'), 'no task card is open to begin with');
      const show = m.host.querySelector('[data-need-popover] button[data-need="stop"]');
      assert.equal(text(show), 'Show me', 'the stop\'s Needs-you popover has Show me');
      assert.match(text(m.host.querySelector('[data-need-popover] [data-need-sentence]')), /^"Add exact Neon contract controls and pricing" used its 7 turns/, 'and the sentence of the turn stop');
      await click(show);
      const card = document.querySelector('.hub-task-inspector');
      assert.ok(card, 'Show me opened a task card');
      assert.equal(card!.getAttribute('aria-label'), 'Task Inspector: Add exact Neon contract controls and pricing', 'it is the stopped task\'s card, not the first task\'s');
    } finally { await m.close(); }
  });
} finally { finishEvidenceSuite('v6885-s4-gate0-show-me'); }
