// v6.8.8.12 session 2A, Gate 0, mounted (react-dom, the REAL HubWorkspace, stores and components):
//   0.1 every Discard draft (strip, rail, More) leaves the hand set-up: the next job that is not a hand draft, else the box, and it stays so
//       after the Hub is left and opened again;
//   0.2 no wall of "Needs you" pills: one pill in the bar with the number of jobs, its list once per job, the open job left out;
//   0.3 the state pill's panel records nothing when the result moved after it was drawn, says why, and answers the shown revision;
//   0.3 ExecutionControl's four choices are LocAI's Select (no native select), each reaching onChange in the same shape, and usable
//       from the popovers they open in.
// Stand-ins: a held engine, made-up jobs, no layout engine. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { parseHTML } from 'linkedom';
import { HubWorkspace, OwnerDecisionPanel } from '../../src/components/HubWorkspace';
import { ExecutionControl } from '../../src/components/ExecutionControl';
import { ContextChip } from '../../src/components/MissionHeader';
import { Select } from '../../src/components/ui';
import { BannerSlot } from '../../src/components/TipsSlot';
import { ensureJobsLoaded, setJobs, getJobs, newJob, type HubJob, type HubTask } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { selectionAfterDiscard } from '../../src/utils/hubMissionControl';
import { defaultManifest, encodeManifestNote, interactiveRef, mergeArtifactNote } from '../../src/utils/interactiveArtifact';
import { newDefaultPosture } from '../../src/utils/spendPosture';
import { heldEngine, role, connections, openMoreDom } from '../support/fixtures';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

/* This DOM has no layout engine. */
const proto = Object.getPrototypeOf(document.createElement('div')) as Record<string, unknown>;
proto.scrollIntoView = () => {};
proto.getBoundingClientRect = () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 });
(globalThis as { confirm?: unknown }).confirm = () => true;
console.warn = () => {};
globalThis.fetch = (async () => new Response(JSON.stringify({ ok: true, roots: [] }), { headers: { 'content-type': 'application/json' } })) as typeof fetch;
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);

const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const tick = () => act(async () => { await new Promise(r => setTimeout(r, 0)); });
const waitFor = async (cond: () => unknown, label: string) => { for (let i = 0; i < 400 && !cond(); i++) await act(async () => { await new Promise(r => setTimeout(r, 2)); }); assert.ok(cond(), label); };
const $ = (sel: string) => document.querySelector(sel) as HTMLElement | null;
const all = (sel: string) => [...document.querySelectorAll(sel)] as HTMLElement[];
const click = async (el: Element | null | undefined, what: string) => { assert.ok(el, what); await act(async () => { (el as HTMLElement).click(); }); await tick(); };
const task = (id: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'Write a short note.', roleId: 'w', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...over });
function job(name: string, over: Partial<HubJob> = {}): HubJob {
  const j = newJob(name, '', 'Make a small page.', { output: 'job', maxParallel: 1, reviewPolicy: 'final-output', reviewGate: false, compactAtEnd: false, jobCeilingUsd: 2, spendPosture: newDefaultPosture(2), allowUnknownSpend: true } as never);
  j.roles = [role('w', 'anthropic', 'claude-sonnet-5-5', { name: 'Writer' })];
  return { ...j, ...over };
}
/* A draft being set up by hand: no brief, no tasks, no team yet (HubWorkspace shouldResumeHubDraft). */
const hand = (name: string) => job(name, { roles: [] });
const planned = (name: string, over: Partial<HubJob> = {}) => job(name, { status: 'planned', tasks: [task('A')], ...over });
const finished = (name: string) => job(name, { status: 'done', consentAt: 1, startedAt: 1, finishedAt: 2, tasks: [task('A', { status: 'done', attempts: 1, startedAt: 1, finishedAt: 2 })] });
const byName = (name: string) => getJobs().find(j => j.name === name)!;

async function hub() {
  const host = document.createElement('div'), rail = document.createElement('aside'); document.body.append(host, rail);
  const root: Root = createRoot(host), engine = heldEngine();
  const render = async (active: boolean) => { await act(async () => root.render(<><BannerSlot /><HubWorkspace engine={engine.deps as never} catalogs={{ anthropic: [{ id: 'claude-sonnet-5-5' }] } as never} connections={connections as never} settingsRailEl={rail} active={active} /></>)); await tick(); };
  await render(true);
  return { render, close: async () => { await act(async () => root.unmount()); host.remove(); rail.remove(); all('.ui-popover-layer, [data-select-portal]').forEach(e => e.remove()); setJobs([]); } };
}
const row = (name: string) => all('.hub-jobs .hub-job').find(r => r.querySelector('.hub-job-name')?.textContent === name);
const open = async (name: string) => { await click(row(name), `the rail row ${name}`); };
const openName = () => $('[data-job-sticky-header]') ? $('.hub-jobs .hub-job.active .hub-job-name')?.textContent ?? '' : '';

/* The page moves on as the draft leaves the list, not when its files are gone (the CI Mac deletes them more slowly than here:
   run 51380400566), so each check below follows the deletion directly. */
/* ── 0.1 ─────────────────────────────────────────────────────────────────────────────────────────────────────────── */
const DISCARDS: Array<[string, () => Promise<void>]> = [
  ['strip', async () => { await open('Hand'); await waitFor(() => $('[data-discard-draft]'), 'the strip offers it'); await click($('[data-discard-draft]'), 'strip'); }],
  ['rail', async () => { await open('Hand'); await waitFor(() => $('[data-draft-compose]'), 'the hand set-up is open'); await click(row('Hand')?.parentElement?.querySelector('[data-discard-draft-rail]') ?? row('Hand')?.querySelector('[data-discard-draft-rail]'), 'rail ✕'); }],
];
const left = async (h: Awaited<ReturnType<typeof hub>>, check: () => void, label: string) => {
  check(); await h.render(false); await h.render(true); await tick(); check();
  assert.ok(!$('[data-draft-compose]'), `${label}: no hand set-up after coming back`);
};

for (const [name, discard] of DISCARDS) {
  await provesAsync({ ...C, id: `v68812.s2a.discard.from_the_${name}_opens_the_next_job_not_an_empty_set_up`, sourceRef: 'HubWorkspace afterDiscard ← hubMissionControl.selectionAfterDiscard' }, async () => {
    setJobs([finished('Ran before'), planned('Waiting plan'), hand('Other hand draft'), hand('Hand')]);
    const h = await hub();
    try {
      await discard(); await waitFor(() => !getJobs().some(j => j.name === 'Hand'), 'deleted'); await tick();
      await left(h, () => { assert.ok(!$('[data-draft-compose]'), 'not the hand set-up'); assert.ok(!$('[data-brief-box]'), 'not the box'); assert.match(openName(), /Waiting plan/, 'the active job comes before the recent one'); }, name);
    } finally { await h.close(); }
  });
  await provesAsync({ ...C, id: `v68812.s2a.discard.from_the_${name}_with_only_hand_drafts_left_shows_the_box`, sourceRef: 'HubWorkspace afterDiscard → setBriefing' }, async () => {
    setJobs([hand('Other hand draft'), hand('Hand')]);
    const h = await hub();
    try {
      await discard(); await waitFor(() => !getJobs().some(j => j.name === 'Hand'), 'deleted'); await tick();
      await left(h, () => { assert.ok($('[data-brief-box]'), '"What do you want?"'); assert.ok(!$('[data-draft-compose]')); }, name);
    } finally { await h.close(); }
  });
}

await provesAsync({ ...C, id: 'v68812.s2a.discard.from_more_leaves_for_the_next_job_or_the_box', sourceRef: 'HubWorkspace More discard-draft → afterDiscard' }, async () => {
  for (const other of [true, false]) {
    setJobs([...(other ? [finished('Ran before')] : []), hand('Hand draft'), planned('Never run')]);
    const h = await hub();
    try {
      await open('Never run'); await openMoreDom();
      await click($('[data-more-action="discard-draft"]'), 'More › Discard draft');
      await waitFor(() => !getJobs().some(j => j.name === 'Never run'), 'deleted'); await tick();
      await left(h, () => { if (other) assert.match(openName(), /Ran before/); else assert.ok($('[data-brief-box]')); }, 'More');
    } finally { await h.close(); }
  }
});

proves({ claim: undefined as never, id: 'v68812.s2a.discard.the_pick_skips_hand_drafts_and_the_discarded_one', evidence: 'production-behavior', sourceRef: 'hubMissionControl.selectionAfterDiscard' }, () => {
  const draft = hand('Hand'), ran = finished('Ran'), wait = planned('Wait');
  const isHand = (j: HubJob) => j.name.startsWith('Hand');
  assert.equal(selectionAfterDiscard([ran, draft, wait], null, isHand)!.activeId, wait.id, 'active first');
  assert.equal(selectionAfterDiscard([ran, draft, wait], wait.id, isHand)!.activeId, ran.id, 'never the discarded one');
  assert.equal(selectionAfterDiscard([draft], null, isHand), null);
  const next = selectionAfterDiscard([ran], null, isHand)!;
  assert.deepEqual([next.composing, next.newJobMode, next.draftId ?? null], [false, false, null]);
});

/* ── 0.2 ─────────────────────────────────────────────────────────────────────────────────────────────────────────── */
const asking = () => planned('Asking job', { thread: [{ id: 'q1', at: 1, kind: 'question', roleId: 'w', text: 'Which colour?', status: 'open' }] as never });
const pill = () => $('[data-needs-you-pill]');
const rows = () => all('[data-needs-you-list] .hub-needs-row');

await provesAsync({ ...C, id: 'v68812.s2a.needs.one_pill_on_a_draft_lists_each_job_once_and_opens_it', sourceRef: 'HubShell NeedsYouPill in HubNewJob DraftStrip and .mc-status-cluster' }, async () => {
  setJobs([asking(), planned('Plan job'), hand('Hand')]);
  const h = await hub();
  try {
    await open('Hand'); await waitFor(() => $('[data-draft-compose]'), 'the draft is being set up');
    assert.equal($('[data-needs-you]'), null, 'no strip of pills on the page');
    assert.equal(all('[data-needs-you-pill]').length, 1, 'one pill');
    assert.equal(pill()!.getAttribute('data-needs-you-pill'), '2', 'the number of JOBS, not of reasons');
    assert.match(pill()!.textContent!, /Needs you \(2\)/);
    assert.ok($('[data-draft-compose] [data-needs-you-pill]'), 'it sits in the draft bar');
    assert.equal($('[data-needs-you-list]'), null, 'the list is on demand');
    await click(pill(), 'the pill');
    assert.deepEqual(rows().map(r => r.querySelector('strong')!.textContent).sort(), ['Asking job', 'Plan job']);
    const said = rows().find(r => /Asking job/.test(r.textContent!))!.querySelector('span')!.textContent!;
    assert.match(said, /^1 question waiting and .*plan/i, `both reasons, said together (${said})`);
    await click(rows().find(r => /Plan job/.test(r.textContent!)), 'its row');
    await waitFor(() => /Plan job/.test(openName()), 'that job opens');
    assert.equal($('[data-needs-you-list]'), null, 'and the list closes');
    /* With a job open: it is left out of the bar's pill. s2B: all Plan job waits for is what Go does, so its row says nothing more. */
    assert.equal(pill()!.getAttribute('data-needs-you-pill'), '1');
    assert.equal($('[data-job-sticky-header] [data-needs-you]'), null, 'no strip that only repeats Go');
    await click(pill(), 'the pill on an open job');
    assert.deepEqual(rows().map(r => r.querySelector('strong')!.textContent), ['Asking job']);
    /* A job with a question has more to say than its button: its own pill stays on its sticky row. */
    await click(rows()[0], 'its row');
    await waitFor(() => /Asking job/.test(openName()), 'that job opens');
    assert.ok($('[data-job-sticky-header] [data-needs-you] [data-need-mine]'), 'its own pill on its row');
  } finally { await h.close(); }
});

await provesAsync({ ...C, id: 'v68812.s2a.needs.no_pill_when_only_the_open_job_waits', sourceRef: 'HubShell NeedsYouPill except' }, async () => {
  setJobs([planned('Plan job'), finished('Ran before')]);
  const h = await hub();
  try { await open('Plan job'); assert.equal(pill(), null); await open('Ran before'); assert.equal(pill()!.getAttribute('data-needs-you-pill'), '1'); }
  finally { await h.close(); }
});

/* ── 0.3 the panel ───────────────────────────────────────────────────────────────────────────────────────────────── */
function artifact(jobId: string, id: string, revision: number) {
  const manifest = { ...defaultManifest(id === 'a1' ? 'Tiny page' : 'Second page', ['index.html'], 'index.html', revision), contentHash: `hash-${revision}` };
  return { id, title: 'Tiny page', ref: interactiveRef('', id), createdAt: 1, lineage: { jobId, taskId: 't1', roleId: 'w' }, note: mergeArtifactNote(encodeManifestNote('', manifest), { verification: 'pass' }, 'Tiny page') };
}
function web(): HubJob {
  const j = job('Web job', { status: 'stopped', consentAt: 1, tasks: [task('t1', { status: 'done', attempts: 1, producedArtifactIds: ['a1'], artifactExpectation: 'interactive-web', verification: 'passed' } as never)] });
  j.artifacts = [artifact(j.id, 'a1', 1)] as never; j.finalReview = { artifactIds: ['a1'], at: 1 } as never;
  return j;
}

await provesAsync({ ...C, id: 'v68812.s2a.panel.a_result_that_moved_records_nothing_says_why_and_the_second_press_answers_it', sourceRef: 'HubWorkspace OwnerDecisionPanel → hubCommands.decide(seen)' }, async () => {
  for (const [label, moved, why] of [
    ['revision', (id: string) => [artifact(id, 'a1', 2)], /This was about revision 1; the result is now revision 2/],
    ['new result', (id: string) => [artifact(id, 'a1', 1), artifact(id, 'a2', 1)], /Second page is a new result you have not seen/],
  ] as const) {
    const j = web(); setJobs([j]);
    const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
    const now = () => getJobs().find(x => x.id === j.id)!;
    try {
      await act(async () => root.render(<OwnerDecisionPanel job={j} engine={heldEngine().deps as never} onOpenArtifact={() => {}} />));
      assert.equal($('[data-owner-seen]')!.textContent, 'Tiny page r1');
      setJobs(prev => prev.map(x => ({ ...x, artifacts: moved(x.id) as never })));
      await click($('[data-owner-action="accept-menu"]'), 'Accept menu'); await click($('[data-owner-action="accept"]'), 'Accept');
      assert.match($('[data-owner-decision-problem]')!.textContent!, why, label);
      assert.deepEqual([now().ownerFeedback ?? [], now().status, now().objectiveDisposition], [[], 'stopped', undefined], `${label}: nothing recorded`);
      assert.doesNotMatch(String((now().artifacts![0] as { note: string }).note), /"acceptance":"accepted"/);
      assert.match($('[data-owner-seen]')!.textContent!, label === 'revision' ? /^Tiny page r2$/ : /Second page r1/, `${label}: the panel now shows what is there`);
      await click($('[data-owner-action="accept"]'), 'Accept again');
      assert.equal(now().objectiveDisposition, 'accepted', `${label}: the second press answers the shown result`);
      assert.equal($('[data-owner-decision-problem]'), null);
    } finally { await act(async () => root.unmount()); host.remove(); setJobs([]); }
  }
});

/* ── 0.3 the choices ─────────────────────────────────────────────────────────────────────────────────────────────── */
const button = (label: string) => all('.execution-control [aria-haspopup="listbox"]').find(b => b.getAttribute('aria-label')!.startsWith(`${label}:`));
const choose = async (label: string, value: string) => {
  await click(button(label), `${label} is offered`);
  const list = $(`[role="listbox"][aria-label="${label}"]`); assert.ok(list, `${label}: a listbox`);
  assert.ok(list!.hasAttribute('data-select-portal') && list!.parentElement!.classList.contains('app-shell'), `${label}: placed on the app shell`);
  await click(list!.querySelector(`[role="option"][data-value="${value}"]`), `${label}: ${value}`);
};

await provesAsync({ ...C, id: 'v68812.s2a.choices.four_locai_menus_reach_on_change_with_the_same_values', sourceRef: 'ExecutionControl Choice (ui Select)' }, async () => {
  let value: any = { environmentId: 'openai-shell', allowUnknownCost: true, allowance: { preset: 'custom', containerGb: 1, network: 'allowlist', allowedDomains: ['example.com'] } };
  function Control() { const [v, set] = useState(value); return <ExecutionControl value={v} onChange={n => { value = n; set(n as never); }} provider="openai" model="gpt-6.1-sol" surface="projects" />; }
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  try {
    await act(async () => root.render(<Control />));
    assert.equal(all('select').length, 0, 'no native select');
    await choose('Container memory', '16'); assert.strictEqual(value.allowance.containerGb, 16, 'a number, as before');
    await choose('Execution network authority', 'none'); assert.deepEqual([value.allowance.network, value.allowance.allowedDomains], ['none', []]);
    await choose('Execution network authority', 'allowlist'); assert.equal(value.allowance.network, 'allowlist');
    await choose('Allowance', 'lean'); assert.deepEqual([value.allowance.preset, value.allowance.network], ['lean', 'allowlist'], 'the preset keeps the network choice');
    await choose('Allowance', 'custom'); assert.equal(value.allowance.preset, 'custom');
    await choose('Environment', ''); assert.equal(value, undefined, 'Off turns execution off');
  } finally { await act(async () => root.unmount()); host.remove(); all('[data-select-portal]').forEach(e => e.remove()); }
});

/* The "What it may use" popover is a .ui-popover-layer on the app shell, and so is the portaled list: the list must stand above it.
   This DOM has no layout engine, so the order is read from the stylesheet. */
proves({ claim: undefined as never, id: 'v68812.s2a.choices.the_list_stands_above_the_popover_it_opens_from', evidence: 'source-static', sourceRef: 'styles/78-ui-blocks.css .ui-select-menu.is-portaled and .ui-popover-layer (HubNewJob "What it may use")' }, () => {
  const css = readFileSync('src/index.css', 'utf8').match(/styles\/[\w.-]+\.css/g)!.map(f => readFileSync(`src/${f}`, 'utf8')).join('\n');
  const z = (selector: RegExp) => Math.max(...[...css.matchAll(selector)].map(m => Number(m[1])));
  const list = z(/\.ui-select-menu\.is-portaled[^{}]*\{[^}]*?z-index:\s*(\d+)/g), layer = z(/\.ui-popover-layer[^{}]*\{[^}]*?z-index:\s*(\d+)/g);
  assert.ok(list > layer, `the list (z-index ${list}) is under the popover (z-index ${layer}): its options cannot be clicked`);
});

await provesAsync({ ...C, id: 'v68812.s2a.choices.picking_in_the_state_pill_keeps_the_pill_open', sourceRef: 'MissionHeader ContextChip dismiss (pointerdown) with a portaled Select (OwnerDecisionPanel Primary cause)' }, async () => {
  const DomEvent = (parseHTML('<!doctype html><html></html>') as unknown as { Event: typeof Event }).Event;
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  try {
    await act(async () => root.render(<ContextChip id="job-state" tone="review" label="Needs your review"><Select label="Primary cause" portal value="model" options={[{ value: 'model', label: 'The model' }, { value: 'planning', label: 'Planning' }]} onChange={() => {}} /></ContextChip>));
    const chip = () => $('[data-context-chip="job-state"]') as HTMLDetailsElement;
    await click(chip().querySelector('summary'), 'open the pill');
    assert.ok(chip().hasAttribute('open'));
    await click(chip().querySelector('[aria-haspopup="listbox"]'), 'open the list');
    const option = $('[data-select-portal] [data-value="planning"]')!; assert.ok(option);
    await act(async () => { option.dispatchEvent(new DomEvent('pointerdown', { bubbles: true })); }); await tick();
    assert.ok(chip().hasAttribute('open'), 'pressing a choice does not close the pill it was opened from');
  } finally { await act(async () => root.unmount()); host.remove(); all('[data-select-portal]').forEach(e => e.remove()); }
});

finishEvidenceSuite('v6.8.8.12 s2A mission: discard, one Needs-you pill, the seen answer, LocAI menus');
