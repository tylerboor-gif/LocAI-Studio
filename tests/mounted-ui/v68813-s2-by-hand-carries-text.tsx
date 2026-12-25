// v6.8.8.13 session 2, Gate C5, mounted (react-dom, the REAL HubWorkspace, stores and components): what is in the "What do you
// want?" box goes with "Set it up by hand" (its words and acceptance lines into the goal, its files and Project onto the draft),
// comes back with "Quick box", and a goal written by hand is never lost. Before, the button threw the box away and opened an empty
// page. Stand-ins: a held engine, made-up keys, no layout engine. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { BannerSlot } from '../../src/components/TipsSlot';
import { ensureJobsLoaded, setJobs, getJobs } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { newProject } from '../../src/utils/projectChat';
import { heldFiles } from '../../src/utils/hubJobFiles';
import { boxOfGoal, goalFromBox, goalOfBox } from '../../src/utils/hubNewJob';
import { askOfGoal } from '../../src/utils/hubBrief';
import { heldEngine, connections } from '../support/fixtures';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

/* This DOM has no layout engine. */
const proto = Object.getPrototypeOf(document.createElement('div')) as Record<string, unknown>;
proto.scrollIntoView = () => {};
proto.getBoundingClientRect = () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 });
console.warn = () => {};
let outside = 0;
globalThis.fetch = (async (input: unknown) => {
  if (String(input).startsWith('/launcher/')) return new Response(JSON.stringify({ ok: true, roots: [] }), { headers: { 'content-type': 'application/json' } });
  outside++; throw new Error('nothing here reaches a provider');
}) as typeof fetch;
await ensureJobsLoaded(); await ensureProjectsLoaded();
const project = newProject('Corner bakery');
setProjects([project]); setJobs([]);

const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const tick = () => act(async () => { await new Promise(r => setTimeout(r, 0)); });
const waitFor = async (cond: () => unknown, label: string) => { for (let i = 0; i < 400 && !cond(); i++) await act(async () => { await new Promise(r => setTimeout(r, 2)); }); assert.ok(cond(), label); };
const $ = <T extends Element = HTMLElement>(sel: string) => document.querySelector(sel) as T | null;
const all = (sel: string) => [...document.querySelectorAll(sel)] as HTMLElement[];
/* This DOM does not drive React's change tracking, so the element's own handlers are called, as the earlier Hub tests do. */
const props = (el: Element) => (el as unknown as Record<string, Record<string, (e: unknown) => void> & { value?: string }>)[Object.keys(el).find(k => k.startsWith('__reactProps$'))!];
const click = async (sel: string | Element | undefined) => {
  const el = typeof sel === 'string' ? $(sel) : sel; assert.ok(el, `control ${String(sel)}`);
  await act(async () => { props(el!).onClick({ stopPropagation() {}, preventDefault() {} }); }); await tick();
};
const type = async (sel: string, value: string) => { const el = $(sel); assert.ok(el, `field ${sel}`); await act(async () => { props(el!).onChange({ target: { value } }); }); await tick(); };
const value = (sel: string) => { const el = $(sel); assert.ok(el, `field ${sel}`); return props(el!).value; };
const pick = async (...files: File[]) => { await act(async () => { props($('[data-attach-input="box"]')!).onChange({ target: { files, value: '' } }); }); };
const boxFiles = () => all('[data-attach-file]').map(e => e.getAttribute('data-attach-file'));
const onDraft = () => (getJobs()[0]?.attachments ?? []).map(a => a.name);

async function hub() {
  setJobs([]);
  const host = document.createElement('div'), rail = document.createElement('aside'); document.body.append(host, rail);
  const root: Root = createRoot(host), engine = heldEngine();
  await act(async () => root.render(<><BannerSlot /><HubWorkspace engine={engine.deps as never} catalogs={{ anthropic: [{ id: 'claude-sonnet-5-5' }] } as never} connections={connections as never} settingsRailEl={rail} active /></>));
  await tick(); await tick();
  await waitFor(() => $('[data-brief-box]'), 'the box');
  return { async close() { await act(async () => root.unmount()); host.remove(); rail.remove(); all('[data-select-portal], .ui-popover-layer').forEach(e => e.remove()); setJobs([]); } };
}
const byHand = async () => { await click('[data-brief-by-hand]'); await waitFor(() => $('[data-new-job] [data-job-goal]'), 'the set-up page'); };
const quickBox = async () => { await click('[data-quick-box]'); await waitFor(() => $('[data-brief-box]'), 'the box again'); };

const ASK = 'Make a one-page menu for the bakery.';
const GOAL = `${ASK}\n\nIt is done when:\n- prices are shown\n- allergens are listed`;

await provesAsync({ ...C, id: 'v68813.s2.by_hand.the_box_goes_with_it_and_comes_back', sourceRef: 'HubSayIt onByHand → HubWorkspace setUpByHand / openQuickBox' }, async () => {
  const m = await hub();
  try {
    await type('[data-brief-ask]', ASK);
    await type('[data-brief-acceptance]', 'prices are shown\n- allergens are listed');
    await pick(new File(['soup,12\n'], 'menu.csv'));
    await waitFor(() => boxFiles().includes('menu.csv'), 'the file is in the box');
    await byHand();
    assert.equal(value('[data-job-goal]'), GOAL, 'the goal box holds what was written');
    await waitFor(() => onDraft().includes('menu.csv'), 'the file is on the draft');
    assert.equal(getJobs().length, 1, 'one job');
    assert.equal(getJobs()[0]!.status, 'draft'); assert.equal(getJobs()[0]!.goal, GOAL);
    assert.deepEqual((await heldFiles(getJobs()[0]!)).map(f => f.name), ['menu.csv'], 'held on this Mac until Go');

    // Back: the same words and file, and going by hand again changes nothing.
    const id = getJobs()[0]!.id;
    await quickBox();
    assert.equal(value('[data-brief-ask]'), ASK);
    assert.equal(value('[data-brief-acceptance]'), 'prices are shown\nallergens are listed');
    assert.deepEqual(boxFiles(), ['menu.csv']);
    await byHand();
    assert.equal(value('[data-job-goal]'), GOAL); assert.deepEqual(getJobs().map(j => [j.id, j.goal]), [[id, GOAL]]);

    // The goal was still the box's own words, so new words in the box take their place; a file removed there leaves the draft.
    await quickBox();
    await type('[data-brief-ask]', 'Make a one-page menu with a map.');
    await click('[data-attach-remove="menu.csv"]');
    await byHand();
    assert.equal(value('[data-job-goal]'), 'Make a one-page menu with a map.\n\nIt is done when:\n- prices are shown\n- allergens are listed');
    await waitFor(() => !onDraft().includes('menu.csv'), 'removed from the draft too');
    assert.equal(outside, 0, 'nothing was sent');
  } finally { await m.close(); }
});

await provesAsync({ ...C, id: 'v68813.s2.by_hand.a_goal_written_by_hand_is_never_lost', sourceRef: 'hubNewJob goalFromBox from HubWorkspace setUpByHand' }, async () => {
  const m = await hub();
  try {
    await byHand();
    assert.equal(value('[data-job-goal]'), '', 'an empty box carries nothing');
    await type('[data-job-goal]', 'Keep the old logo.');
    await quickBox();
    assert.equal(value('[data-brief-ask]'), 'Keep the old logo.', 'the box opens with his goal');
    await byHand();
    assert.equal(value('[data-job-goal]'), 'Keep the old logo.', 'unchanged');
    await quickBox();
    await type('[data-brief-ask]', '');
    await byHand();
    assert.equal(value('[data-job-goal]'), 'Keep the old logo.', 'emptying the box removes nothing');
    await quickBox();
    await type('[data-brief-ask]', 'Add a contact form.');
    await byHand();
    assert.equal(value('[data-job-goal]'), 'Keep the old logo.\n\nAdd a contact form.', 'both, his first');
    assert.equal(getJobs().length, 1);

    // A request for a new job after Quick box starts empty, and leaves this draft as it is.
    await quickBox();
    await click(all('.hub-jobs button').find(b => b.textContent === '＋ New job'));
    assert.equal(value('[data-brief-ask]'), '', 'the new box is empty');
    assert.equal(getJobs()[0]!.goal, 'Keep the old logo.\n\nAdd a contact form.');
    assert.equal(outside, 0);
  } finally { await m.close(); }
});

await provesAsync({ ...C, id: 'v68813.s2.by_hand.the_project_and_settings_chosen_in_the_box_go_with_it', sourceRef: 'HubWorkspace openBoxSettings draft → setUpByHand (boxChoices)' }, async () => {
  const chooseInBox = async (patch: (j: ReturnType<typeof getJobs>[number]) => ReturnType<typeof getJobs>[number]) => {
    const before = new Set(getJobs().map(j => j.id));
    await click('[data-brief-defaults-change]');
    const settings = getJobs().find(j => !before.has(j.id))!;
    await act(async () => { setJobs(prev => prev.map(j => j.id === settings.id ? patch(j) : j)); });   // what the sheet writes
    return settings.id;
  };
  const m = await hub();
  try {
    await type('[data-brief-ask]', ASK);
    const id = await chooseInBox(j => ({ ...j, projectId: project.id, workspaceKind: 'project' as const }));
    await byHand();
    assert.deepEqual(getJobs().map(j => [j.id, j.projectId, j.goal]), [[id, project.id, ASK]], 'the box’s settings draft becomes the hand draft');

    assert.equal(outside, 0);
  } finally { await m.close(); }
  // Back on a hand draft with its own target: what the box's settings change is added, the target stays.
  const again = await hub();
  try {
    await byHand();
    const id = getJobs()[0]!.id;
    await type('[data-job-target]', '5');
    await quickBox();
    await type('[data-brief-ask]', ASK);
    await chooseInBox(j => ({ ...j, projectId: project.id, workspaceKind: 'project' as const, settings: { ...j.settings, maxParallel: 3 } }));
    await byHand();
    assert.equal(getJobs().length, 1, 'the settings draft is not left behind');
    const kept = getJobs()[0]!;
    assert.equal(kept.id, id); assert.equal(kept.projectId, project.id); assert.equal(kept.settings.maxParallel, 3); assert.equal(kept.settings.jobCeilingUsd, 5);
    assert.equal(outside, 0);
  } finally { await again.close(); }
});

proves({ claim: undefined as never, evidence: 'production-behavior', id: 'v68813.s2.by_hand.box_words_and_goal_read_each_other', sourceRef: 'hubNewJob goalOfBox / boxOfGoal / goalFromBox, hubBrief askOfGoal' }, () => {
  const box = { ask: ASK, acceptance: Array.from({ length: 15 }, (_, i) => `line ${i + 1}`).join('\n') };
  assert.deepEqual(boxOfGoal(goalOfBox(box)), box, 'every acceptance line is kept, past the plan’s limit');
  const after = `${GOAL}\nAnd send it to me.`;
  assert.deepEqual(askOfGoal(after), { ask: after, acceptance: '' }, 'words after the list are never split off');
  assert.equal(goalFromBox(GOAL, { ask: ASK, acceptance: 'prices are shown\nallergens are listed' }), GOAL);
  assert.equal(goalFromBox('Keep it short.', { ask: 'Keep it short. Add a map.', acceptance: '' }), 'Keep it short. Add a map.', 'a longer version of his words replaces them');
  assert.equal(goalFromBox('Keep it short. Add a map.', { ask: 'Add a map.', acceptance: '' }), 'Keep it short. Add a map.', 'already said');
});
finishEvidenceSuite('v6.8.8.13 s2 Gate C5 · "Set it up by hand" carries the box · $0');
