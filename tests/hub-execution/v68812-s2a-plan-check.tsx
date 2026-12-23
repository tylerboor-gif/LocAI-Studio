// v6.8.8.12 session 2A (B2): the Decision check of a plan waiting for Go, in the real HubWorkspace. Protects that it is off until
// Ty turns it on and sends nothing while off; that it runs once per plan (not on a re-render or a remount, again after an edit, and
// on "Check again"); that what a seat can take in comes from LocAI's own record of its model; that a line of the brief or a claim of
// the Build Plan nobody took is flagged; that no file's contents are sent; that Go never waits for it, also when it fails; and
// that the switch on the New job page is the same preference. Stubbed network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { BannerSlot } from '../../src/components/TipsSlot';
import { ensureJobsLoaded, setJobs, getJobs, patchJob, newJob, type HubJob, type HubTask } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { newProject } from '../../src/utils/projectChat';
import { newDefaultPosture } from '../../src/utils/spendPosture';
import { planCheckItems, planCheckOn, planDecisionOf, setPlanCheckOn, checkPlan } from '../../src/utils/hubPlanDecision';
import { hubModelContract } from '../../src/utils/hubModelContract';
import { setGeminiKey } from '../../src/utils/gemini';
import { heldEngine, role, until, connections } from '../support/fixtures';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

(Object.getPrototypeOf(document.createElement('div')) as { scrollIntoView: () => void }).scrollIntoView = () => {};
const sent: Array<{ url: string; body: any }> = [];
let mode: 'ok' | 'fail' | 'hold' = 'ok';
let release: () => void = () => {};
globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
  const u = String(url);
  if (!u.includes('decisions')) return new Response('{}', { headers: { 'Content-Type': 'application/json' } });
  const body = JSON.parse(String(init!.body)); sent.push({ url: u, body });
  if (mode === 'hold') await new Promise<void>(r => { release = r; });
  if (mode === 'fail') return new Response(JSON.stringify({ error: { message: 'down for now' } }), { status: 500 });
  const answers = Object.fromEntries(Object.entries(body.questions as Record<string, any>).map(([id, q]) => {
    if (q.type === 'noul') { const p = id.startsWith('covers_') ? (/uncovered|claim-2/i.test(q.instructions) ? 0.04 : 0.96) : 0.04; return [id, { type: 'noul', noul: p, confidence: Math.max(p, 1 - p) }]; }
    const keys = Object.keys(q.criteria), choice = /Transcribe/.test(q.instructions) ? 'audio' : 'text_only';
    return [id, { type: 'choice', choice, probabilities: Object.fromEntries(keys.map(k => [k, k === choice ? 1 : 0])), confidence: 1 }];
  }));
  return new Response(JSON.stringify({ answers, usage: { total_input_tokens: 800, total_output_tokens: 0 } }));
}) as typeof fetch;

await ensureJobsLoaded(); await ensureProjectsLoaded(); setJobs([]);
const project = newProject('Bakery');
project.files = [{ id: 'f1', name: 'menu-notes.md', text: 'SECRET-FILE-CONTENTS never to leave', bytes: 34, type: 'text/markdown', addedAt: 1 } as never];
setProjects([project]);

const task = (id: string, title: string, roleId: string, over: Partial<HubTask> = {}): HubTask => ({ id, title, detail: 'Do it.', roleId, status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, estimateUsd: 0.05, checks: [{ kind: 'acceptance' }], ...over });
function planned(name: string, tasks: HubTask[], over: Partial<HubJob> = {}): HubJob {
  const j = newJob(name, project.id, 'Make the menu page.', { output: 'job', maxParallel: 1, reviewPolicy: 'final-output', reviewGate: false, compactAtEnd: false, jobCeilingUsd: 2, spendPosture: newDefaultPosture(2), allowUnknownSpend: true, sourcePolicy: 'all-project-sources' } as never);
  j.roles = [role('lead', 'anthropic', 'claude-sonnet-5-5', { kind: 'lead', name: 'Lead', canWrite: false }), role('claude', 'anthropic', 'claude-sonnet-5-5', { name: 'Claude writer' }), role('gem', 'gemini', 'gemini-3.5-flash', { name: 'Gemini ears' })];
  return { ...j, status: 'planned', tasks, estimate: { plan: 0, job: 0.1 }, acceptanceContract: { schema: 1, goal: j.goal, criteria: [{ id: 'c1', statement: 'Reads well.', evidenceKind: 'content', verification: 'Read it.', required: true, mechanism: 'reviewer' }], generatedBy: { provider: 'anthropic', model: 'claude-sonnet-5-5', at: 1, artifactSeen: false } }, ...over } as HubJob;
}
const brief = { ask: 'Make the menu page.', acceptance: ['The prices are listed', 'An uncovered line about allergens'], questions: [], at: 1, coverage: [1, 2, 3].map(line => ({ line, criteria: ['c1'] })) };
const small = () => planned('Menu job', [task('A', 'Transcribe the recording', 'claude'), task('B', 'Transcribe the second recording', 'gem', { order: 1 })], { brief } as never);

const settle = (ms = 30) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const click = async (el: Element | null | undefined) => { assert.ok(el, 'reachable control'); await act(async () => (el as HTMLButtonElement).click()); await settle(); };
const CONNECTIONS = [...(connections as unknown as Array<{ id: string }>), { id: 'openai', credentialPresent: true, configComplete: true, configValues: {} }, { id: 'google', credentialPresent: true, configComplete: true, configValues: {} }];
async function mount(jobs?: HubJob[]) {
  if (jobs) setJobs(jobs);
  const host = document.createElement('div'), rail = document.createElement('aside'); document.body.append(host, rail);
  const root: Root = createRoot(host), engine = heldEngine().deps;
  const draw = async () => { await act(async () => root.render(<><BannerSlot /><HubWorkspace engine={engine as never} catalogs={{ anthropic: [{ id: 'claude-sonnet-5-5' }], gemini: [{ id: 'gemini-3.5-flash' }] } as never} connections={CONNECTIONS as never} settingsRailEl={rail} active onCheckSpend={(u, p) => spent.push([u, p])} /></>)); await settle(); };
  await draw();
  return { host, draw, async close() { await act(async () => root.unmount()); host.remove(); rail.remove(); } };
}
const spent: Array<[number, string]> = [];
const select = async (m: { host: HTMLElement }, name: string) => { const row = [...m.host.querySelectorAll('.hub-job')].find(r => r.textContent!.includes(name)); assert.ok(row, `${name} is listed`); await click(row); };
const go = (m: { host: HTMLElement }) => m.host.querySelector<HTMLButtonElement>('[data-plan-go]')!;
const switchIn = (m: { host: HTMLElement }) => m.host.querySelector<HTMLButtonElement>('[data-plan-check-switch] [role="switch"]')!;
const answered = () => until(() => !!planDecisionOf(getJobs().find(j => j.name === 'Menu job')!), 'the check to answer');
/* The rows to look at are on the card; the ones that look right open on demand from their one line. */
const row = async (m: { host: HTMLElement }, id: string) => {
  const on = m.host.querySelector(`[data-plan-decision-check] [data-check-row="${id}"]`);
  if (on) return on;
  if (!document.querySelector('.ui-detail-popover')) await click(m.host.querySelector('[data-check-fine] .ui-detail-pill'));
  return document.querySelector(`.ui-detail-popover [data-check-row="${id}"]`);
};
const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };

setGeminiKey('gm-fixture');

proves({ ...C, id: 'v68812.s2a.plan.words_only_no_file_contents', sourceRef: 'hubPlanDecision.planCheckItems' }, () => {
  assert.equal(hubModelContract('anthropic', 'claude-sonnet-5-5').input.audio.value, 'unsupported');
  assert.equal(hubModelContract('gemini', 'gemini-3.5-flash').input.audio.value, 'supported');
  const { items, input } = planCheckItems(small());
  assert.ok(input.includes('menu-notes.md'), 'the file is named');
  assert.ok(!JSON.stringify([input, items.map(i => i.question)]).includes('SECRET-FILE-CONTENTS'), 'its contents are not');
  assert.deepEqual(items.map(i => i.question.id), ['needs_1', 'beyond_1', 'files_1', 'needs_2', 'beyond_2', 'files_2', 'covers_1', 'covers_2']);
  /* Build Plan claims stand in for the brief's lines: the required ones. */
  const bp = planCheckItems(planned('BP', [task('A', 'One', 'claude')], { brief, settings: { ...small().settings, buildPlan: { label: 'p.md', release: '1', sha256: 'a'.repeat(64), claimManifestSha256: 'b'.repeat(64), claims: [{ id: 'claim-1', required: true }, { id: 'claim-2', required: true, ownerText: 'The footer' }, { id: 'claim-3', required: false }] } } } as never));
  const covers = bp.items.filter(i => i.question.id.startsWith('covers_'));
  assert.deepEqual(covers.map(i => i.label), ['claim-1', 'claim-2: The footer']);
  assert.equal(covers[1]!.read({ questionId: 'covers_2', kind: 'boolean', value: false, confidence: 0.96, distribution: [{ value: true, probability: 0.04 }, { value: false, probability: 0.96 }] }).state, 'warn');
});

await provesAsync({ ...C, id: 'v68812.s2a.plan.off_by_default_then_once_per_plan', sourceRef: 'PlanDecisionCheck usePlanCheck / PlanDecisionCheck in HubSayIt PlanReply ← HubWorkspace' }, async () => {
  assert.equal(planCheckOn(), false, 'off until he turns it on');
  sent.length = 0; mode = 'ok';
  let m = await mount([small()]);
  await select(m, 'Menu job'); await settle(60);
  assert.equal(switchIn(m).getAttribute('aria-checked'), 'false');
  assert.equal(sent.length, 0, 'nothing is sent while off');
  assert.equal(go(m).disabled, false);
  await click(switchIn(m));
  assert.equal(planCheckOn(), true);
  await answered(); await settle(60);
  assert.equal(sent.length, 1);
  assert.equal(sent[0]!.url, '/gemini/v1beta/decisions');
  assert.ok(!JSON.stringify(sent[0]!.body).includes('SECRET-FILE-CONTENTS'));
  assert.equal((await row(m, 'needs_1'))!.getAttribute('data-check-state'), 'warn', 'audio on a Claude seat');
  assert.match((await row(m, 'needs_1'))!.textContent!, /audio, which Claude writer \(claude-sonnet-5-5\) cannot take in/);
  assert.equal((await row(m, 'needs_2'))!.getAttribute('data-check-state'), 'pass', 'audio on a Gemini seat');
  assert.match((await row(m, 'needs_2'))!.textContent!, /Gemini ears \(gemini-3\.5-flash\) takes it/);
  assert.equal((await row(m, 'covers_2'))!.getAttribute('data-check-state'), 'warn', 'a brief line nobody took');
  assert.equal((await row(m, 'covers_1'))!.getAttribute('data-check-state'), 'pass');
  assert.match(m.host.querySelector('[data-plan-decision-check] .dchk-head')!.textContent!, /2 of 8 to look at.*Gemini Decision 2/);
  assert.equal(go(m).disabled, false, 'Go never waits, also with warnings');
  assert.deepEqual(spent.map(s => s[1]), ['gemini']);
  /* a re-render, then a remount: the answer is on the job */
  await m.draw(); await m.draw(); await settle(60);
  await m.close(); m = await mount(); await select(m, 'Menu job'); await settle(60);
  assert.equal(sent.length, 1, 'not bought twice');
  assert.ok((await row(m, 'needs_1')), 'and still shown');
  /* his press asks again */
  await click(m.host.querySelector('[data-plan-check-again]'));
  await until(() => sent.length === 2, '"Check again"'); await answered(); await settle(60);
  /* an edited plan is looked at again, once */
  const id = getJobs()[0]!.id;
  await act(async () => patchJob(id, j => ({ tasks: j.tasks.map(t => (t.id === 'A' ? { ...t, title: 'Write the headline', detail: 'A headline.' } : t)) })));
  await until(() => sent.length === 3, 'the edited plan'); await answered(); await settle(60);
  assert.equal(sent.length, 3);
  assert.equal((await row(m, 'needs_1'))!.getAttribute('data-check-state'), 'pass');
  await m.close();
});

await provesAsync({ ...C, id: 'v68812.s2a.plan.go_never_waits', sourceRef: 'HubSayIt PlanReply [data-plan-go] beside PlanDecisionCheck' }, async () => {
  setPlanCheckOn(true); sent.length = 0; mode = 'hold';
  const m = await mount([small()]);
  await select(m, 'Menu job');
  await until(() => sent.length === 1, 'the request');
  assert.ok(m.host.querySelector('[data-plan-check-running]'), 'it says it is reading');
  assert.equal(go(m).disabled, false, 'Go is enabled while the check is out');
  mode = 'fail'; const held = release; held();
  await answered(); await settle(60);
  const section = m.host.querySelector('[data-plan-decision-check]')!;
  assert.equal(section.querySelector('[data-decision-check]')!.getAttribute('data-decision-check'), 'error');
  assert.match(section.textContent!, /down for now|HTTP 500/);
  assert.equal(go(m).disabled, false, 'and after it failed');
  await settle(120);
  assert.equal(sent.length, 1, 'a failed check is not retried on its own');
  await m.close(); mode = 'ok';
});

await provesAsync({ ...C, id: 'v68812.s2a.plan.stale_answer_not_kept', sourceRef: 'hubPlanDecision.checkPlan' }, async () => {
  setPlanCheckOn(false); sent.length = 0; mode = 'hold';
  setJobs([small()]); const id = getJobs()[0]!.id;
  const going = checkPlan(id);
  await checkPlan(id);
  await until(() => sent.length === 1, 'one request while one is out');
  patchJob(id, { goal: 'Something else entirely.' });
  mode = 'ok'; release(); await going;
  assert.equal(getJobs()[0]!.decisionCheck, undefined, 'the plan changed meanwhile');
  assert.equal(sent.length, 1);
});

await provesAsync({ ...C, id: 'v68812.s2a.plan.new_job_page_same_switch', sourceRef: 'HubNewJob "How should it run?" PlanCheckSwitch' }, async () => {
  setPlanCheckOn(false); sent.length = 0;
  const m = await mount([small()]);
  await click([...m.host.querySelectorAll('button')].find(b => b.textContent === '＋ New job'));
  await click(m.host.querySelector('[data-brief-by-hand]'));
  await until(() => !!m.host.querySelector('[data-new-job] [data-plan-check-switch]'), 'the switch on the New job page');
  assert.equal(switchIn(m).getAttribute('aria-checked'), 'false');
  await click(switchIn(m));
  assert.equal(planCheckOn(), true, 'the same preference');
  assert.equal(localStorage.getItem('locai:hub:decision-check:v1'), 'on');
  await click(switchIn(m));
  assert.equal(planCheckOn(), false);
  assert.equal(sent.length, 0, 'a draft has no plan to read');
  await m.close();
});

finishEvidenceSuite('v6.8.8.12 s2A B2 · the Decision check of a plan · $0');
process.exit(process.exitCode ?? 0);
