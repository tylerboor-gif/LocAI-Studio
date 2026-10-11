// v6.6.6 §22–§24 — BEHAVIOURAL Projects navigation fixture.
//
// The sibling suite asserts that Projects reuse Interact's class names. That
// proves the two surfaces share a vocabulary; it does NOT prove the navigation
// works. A component can carry every correct class and still fail to select a
// conversation, clobber a rename, or delete without asking.
//
// So this mounts the real component, clicks the real controls, and checks the
// state that actually comes back out.
import './v64-setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { ProjectNavSiblings } from '../src/components/ProjectNavSiblings';
import { newChat, newProject, type ChatProject, type ProjectChat } from '../src/utils/projectChat';
import {
  ensureProjectsLoaded, setProjects, getProjects, flushProjects, __resetProjectsForTests,
} from '../src/utils/projectStore';

let passed = 0, failed = 0;
const test = async (name: string, run: () => unknown | Promise<unknown>) => {
  try { await run(); passed++; console.log(`PASS ${name}`); }
  catch (e) { failed++; console.error(`FAIL ${name}: ${e instanceof Error ? (e.stack ?? e.message).slice(0, 1400) : e}`); }
};

const mkChat = (id: string, title: string, over: Partial<ProjectChat> = {}): ProjectChat =>
  ({ ...newChat(title), id, updatedAt: 1, ...over });
const mkProject = (chats: ProjectChat[]): ChatProject =>
  ({ id: 'p1', name: 'Project One', chats, files: [], createdAt: 1, updatedAt: 1 } as unknown as ChatProject);

type R = TestRenderer.ReactTestRenderer;
const textOf = (n: TestRenderer.ReactTestInstance): string =>
  n.children.map(c => (typeof c === 'string' ? c : textOf(c as TestRenderer.ReactTestInstance))).join('');

/** Mount with recording callbacks, so we can see what the component actually did. */
async function mount(project: ChatProject, activeChatId: string | null) {
  const calls = {
    selected: [] as string[],
    patched: [] as Array<{ id: string; patch: Partial<ProjectChat> }>,
    created: [] as ProjectChat[],
    deleted: [] as string[],
  };
  let r!: R;
  await act(async () => {
    r = TestRenderer.create(
      <ProjectNavSiblings
        project={project}
        activeChatId={activeChatId}
        onSelect={id => calls.selected.push(id)}
        onPatch={(id, patch) => calls.patched.push({ id, patch })}
        onCreate={c => calls.created.push(c)}
        onDelete={id => calls.deleted.push(id)}
      />,
    );
  });
  const rows = () => r.root.findAll(n => typeof n.props?.['data-conversation'] === 'string');
  const titleButton = (id: string) =>
    rows().find(row => row.props['data-conversation'] === id)!
      .findAll(n => n.type === 'button' && String(n.props.className ?? '').includes('nav-sibling-title'))[0];
  const actionButton = (id: string, label: string) =>
    rows().find(row => row.props['data-conversation'] === id)!
      .findAll(n => n.type === 'button' && String(n.props['aria-label'] ?? '').startsWith(label))[0];
  const newButton = () =>
    r.root.findAll(n => n.type === 'button' && String(n.props.className ?? '').includes('nav-sibling-new'))[0];
  return { r, calls, rows, titleButton, actionButton, newButton };
}

await test('§22: selecting a sibling reports that exact conversation', async () => {
  const p = mkProject([mkChat('a', 'Alpha'), mkChat('b', 'Beta', { updatedAt: 9 })]);
  const { calls, titleButton, rows } = await mount(p, 'a');
  assert.equal(rows().length, 2, 'both live conversations render');
  await act(async () => { titleButton('b').props.onClick(); });
  assert.deepEqual(calls.selected, ['b'], 'the id that was clicked is the id reported');
  await act(async () => { titleButton('a').props.onClick(); });
  assert.deepEqual(calls.selected, ['b', 'a']);
});

await test('§22: the active conversation is marked, and only that one', async () => {
  const p = mkProject([mkChat('a', 'Alpha'), mkChat('b', 'Beta')]);
  const { rows, titleButton } = await mount(p, 'b');
  const active = rows().filter(row => String(row.props.className ?? '').includes('active'));
  assert.equal(active.length, 1, 'exactly one conversation reads as current');
  assert.equal(active[0].props['data-conversation'], 'b');
  assert.equal(titleButton('b').props['aria-current'], 'true');
  assert.equal(titleButton('a').props['aria-current'], undefined);
});

await test('§22: + New chat creates a real conversation and starts it renaming', async () => {
  const p = mkProject([mkChat('a', 'Alpha')]);
  const { calls, newButton, r } = await mount(p, 'a');
  assert.ok(newButton(), 'the prospective sibling is in the DOM, not hidden behind hover');
  await act(async () => { newButton().props.onClick(); });
  assert.equal(calls.created.length, 1);
  assert.equal(calls.created[0].title, 'New chat');
  assert.ok(calls.created[0].id, 'it is a real chat record with an id');
  assert.deepEqual(calls.created[0].messages, [], 'and it is empty — nothing was sent');
  /* It opens in rename so the conversation can be named immediately — but only
     once the PARENT has added it, because the parent owns the project state.
     The first version of this test expected the input immediately and failed:
     the component had set editing state for a chat that did not exist yet.
     That is correct behaviour, and modelling a real parent is what proves it. */
  assert.equal(r.root.findAll(n => n.type === 'input').length, 0,
    'nothing renders for a chat the parent has not accepted yet');
  const withNew = mkProject([...p.chats, calls.created[0]]);
  await act(async () => {
    r.update(
      <ProjectNavSiblings
        project={withNew}
        activeChatId={calls.created[0].id}
        onSelect={id => calls.selected.push(id)}
        onPatch={(id, patch) => calls.patched.push({ id, patch })}
        onCreate={c => calls.created.push(c)}
        onDelete={id => calls.deleted.push(id)}
      />,
    );
  });
  const input = r.root.findAll(n => n.type === 'input');
  assert.equal(input.length, 1, 'once accepted, the new conversation opens ready to be named');
  await act(async () => { input[0].props.onChange({ target: { value: 'Audio work' } }); });
  await act(async () => { input[0].props.onKeyDown({ key: 'Enter' }); });
  assert.deepEqual(calls.patched, [{ id: calls.created[0].id, patch: { title: 'Audio work' } }],
    'and naming it writes through to the parent');
});

await test('§23: rename commits on Enter and is abandoned on Escape', async () => {
  const p = mkProject([mkChat('a', 'Alpha')]);
  const { calls, actionButton, r } = await mount(p, 'a');
  await act(async () => { actionButton('a', 'Rename').props.onClick(); });
  let input = r.root.findAll(n => n.type === 'input')[0];
  await act(async () => { input.props.onChange({ target: { value: 'Intake work' } }); });
  await act(async () => { input.props.onKeyDown({ key: 'Enter' }); });
  assert.deepEqual(calls.patched, [{ id: 'a', patch: { title: 'Intake work' } }]);

  await act(async () => { actionButton('a', 'Rename').props.onClick(); });
  input = r.root.findAll(n => n.type === 'input')[0];
  await act(async () => { input.props.onChange({ target: { value: 'discard me' } }); });
  await act(async () => { input.props.onKeyDown({ key: 'Escape' }); });
  assert.equal(calls.patched.length, 1, 'Escape must not write');

  /* An all-whitespace rename is not a rename. */
  await act(async () => { actionButton('a', 'Rename').props.onClick(); });
  input = r.root.findAll(n => n.type === 'input')[0];
  await act(async () => { input.props.onChange({ target: { value: '   ' } }); });
  await act(async () => { input.props.onKeyDown({ key: 'Enter' }); });
  assert.equal(calls.patched.length, 1, 'a blank title must not overwrite a real one');
});

await test('§23: archive flags without deleting; restore brings it back', async () => {
  const p = mkProject([mkChat('a', 'Alpha'), mkChat('b', 'Beta')]);
  const { calls, actionButton } = await mount(p, 'a');
  await act(async () => { actionButton('b', 'Archive').props.onClick(); });
  assert.deepEqual(calls.patched, [{ id: 'b', patch: { archived: true } }]);
  assert.deepEqual(calls.deleted, [], 'archiving must never delete');

  /* An archived conversation leaves the live list but stays reachable. */
  const withArchived = mkProject([mkChat('a', 'Alpha'), mkChat('b', 'Beta', { archived: true })]);
  const second = await mount(withArchived, 'a');
  assert.equal(second.rows().length, 1, 'only the live conversation is listed');
  const restore = second.r.root.findAll(n => n.type === 'button' && textOf(n) === 'Archived (1)')[0];
  assert.ok(restore, 'the archived count is shown, so nothing looks lost');
  await act(async () => { restore.props.onClick(); });
  const restoreBtn = second.r.root.findAll(n => n.type === 'button' && textOf(n) === 'Restore')[0];
  await act(async () => { restoreBtn.props.onClick(); });
  assert.deepEqual(second.calls.patched, [{ id: 'b', patch: { archived: false } }]);
});

await test('§23: delete asks first, and a refusal deletes nothing', async () => {
  const p = mkProject([mkChat('a', 'Alpha')]);
  const { calls, actionButton } = await mount(p, 'a');
  const w = globalThis as { confirm?: (m?: string) => boolean };
  const original = w.confirm;

  w.confirm = () => false;
  await act(async () => { actionButton('a', 'Delete').props.onClick(); });
  assert.deepEqual(calls.deleted, [], 'cancelling the dialog must not delete');

  let asked = '';
  w.confirm = (m?: string) => { asked = m ?? ''; return true; };
  await act(async () => { actionButton('a', 'Delete').props.onClick(); });
  assert.deepEqual(calls.deleted, ['a']);
  assert.match(asked, /permanently/i, 'the dialog says it is permanent');
  assert.match(asked, /Archive keeps it instead/, 'and names the soft path');
  w.confirm = original;
});

await test('§23: at the conversation ceiling, New chat is refused with a reason', async () => {
  const many = Array.from({ length: 50 }, (_, i) => mkChat(`c${i}`, `Chat ${i}`));
  const { calls, newButton } = await mount(mkProject(many), 'c0');
  assert.equal(newButton().props.disabled, true, 'the control is disabled, not silently inert');
  assert.match(String(newButton().props.title), /already has 50 conversations/);
  await act(async () => { newButton().props.onClick?.(); });
  assert.equal(calls.created.length, 0, 'and no conversation is created past the limit');
});

await test('§22: an empty project offers creation and nothing else', async () => {
  const { rows, newButton } = await mount(mkProject([]), null);
  assert.equal(rows().length, 0);
  assert.ok(newButton(), 'the way in is always present');
  assert.equal(newButton().props.disabled, false);
});

await test('§24: a project with no conversations renders without throwing', async () => {
  const { r } = await mount(mkProject([]), null);
  assert.ok(r.toJSON(), 'the navigation renders for a brand-new project');
});


// ── §23 — RELOAD DURABILITY AND CROSS-PROJECT ISOLATION ───────────────────
// A component test can show that a click reports the right id and still miss
// the state bugs that actually hurt: a selection that does not survive a
// reload, or one project's conversations leaking into another. These drive the
// real store.
const reloadProjects = async () => { __resetProjectsForTests(); await ensureProjectsLoaded(); };

await test('§23: create → rename → select survives a reload, with the same active chat', async () => {
  __resetProjectsForTests();
  await ensureProjectsLoaded();

  const p = newProject('Alpha');
  p.id = 'proj_alpha';
  const first = newChat('Chat 1'); first.id = 'ch_1';
  const second = newChat('New chat'); second.id = 'ch_2';
  p.chats = [first, second];
  p.lastActiveChatId = 'ch_1';
  setProjects([p]);

  /* Rename the second, then make it the active one. */
  setProjects(prev => prev.map(x => x.id === 'proj_alpha'
    ? { ...x, chats: x.chats.map(c => c.id === 'ch_2' ? { ...c, title: 'Intake work' } : c), lastActiveChatId: 'ch_2' }
    : x));
  await flushProjects();
  await reloadProjects();

  const back = getProjects().find(x => x.id === 'proj_alpha')!;
  assert.equal(back.chats.length, 2, 'both conversations survive');
  assert.equal(back.chats.find(c => c.id === 'ch_2')!.title, 'Intake work', 'the rename is durable');
  assert.equal(back.lastActiveChatId, 'ch_2', 'the conversation you were in is the one you return to');
  /* And the rendered navigation agrees with the rehydrated store. */
  const { rows, titleButton } = await mount(back, back.lastActiveChatId ?? null);
  assert.equal(rows().length, 2);
  assert.equal(titleButton('ch_2').props['aria-current'], 'true');
});

await test('§23: archived state is durable, and restoring it is too', async () => {
  __resetProjectsForTests();
  await ensureProjectsLoaded();
  const p = newProject('Beta'); p.id = 'proj_beta';
  const keep = newChat('Keep'); keep.id = 'k';
  const shelve = newChat('Shelve'); shelve.id = 's';
  shelve.messages = [{ role: 'user', content: 'do not lose me', ts: 1 } as never];
  p.chats = [keep, { ...shelve, archived: true }];
  setProjects([p]);
  await flushProjects();
  await reloadProjects();

  const back = getProjects().find(x => x.id === 'proj_beta')!;
  assert.equal(back.chats.find(c => c.id === 's')!.archived, true, 'archived survives a reload');
  assert.equal(back.chats.find(c => c.id === 's')!.messages.length, 1, 'with its history intact');
  const { rows } = await mount(back, 'k');
  assert.equal(rows().length, 1, 'and it stays out of the live list after rehydration');
});

await test('§23: Project A conversations never appear or mutate under Project B', async () => {
  __resetProjectsForTests();
  await ensureProjectsLoaded();

  const a = newProject('Alpha'); a.id = 'proj_a';
  const aChat = newChat('Alpha work'); aChat.id = 'a_1';
  aChat.messages = [{ role: 'user', content: 'alpha only', ts: 1 } as never];
  a.chats = [aChat]; a.lastActiveChatId = 'a_1';

  const b = newProject('Beta'); b.id = 'proj_b';
  const bChat = newChat('Beta work'); bChat.id = 'b_1';
  b.chats = [bChat]; b.lastActiveChatId = 'b_1';
  setProjects([a, b]);

  /* Rendering B must show only B. */
  const viewB = await mount(getProjects().find(x => x.id === 'proj_b')!, 'b_1');
  assert.deepEqual(viewB.rows().map(r => r.props['data-conversation']), ['b_1'],
    "Project B lists only Project B's conversations");

  /* Mutating through B's navigation must not touch A. */
  await act(async () => { viewB.actionButton('b_1', 'Rename').props.onClick(); });
  const input = viewB.r.root.findAll(n => n.type === 'input')[0];
  await act(async () => { input.props.onChange({ target: { value: 'Renamed in B' } }); });
  await act(async () => { input.props.onKeyDown({ key: 'Enter' }); });
  assert.deepEqual(viewB.calls.patched, [{ id: 'b_1', patch: { title: 'Renamed in B' } }],
    'the patch names a Project B chat and nothing else');

  /* Apply it the way the real parent does, scoped to B. */
  setProjects(prev => prev.map(x => x.id === 'proj_b'
    ? { ...x, chats: x.chats.map(c => c.id === 'b_1' ? { ...c, title: 'Renamed in B' } : c) }
    : x));
  await flushProjects();
  await reloadProjects();

  const backA = getProjects().find(x => x.id === 'proj_a')!;
  const backB = getProjects().find(x => x.id === 'proj_b')!;
  assert.equal(backA.chats.length, 1, 'A gained nothing');
  assert.equal(backA.chats[0].title, 'Alpha work', 'and lost nothing');
  assert.equal(backA.chats[0].messages[0].content, 'alpha only');
  assert.equal(backA.lastActiveChatId, 'a_1', "A's active conversation is untouched");
  assert.equal(backB.chats[0].title, 'Renamed in B');
  /* Ids are project-scoped: no chat id appears in two projects. */
  const allIds = getProjects().flatMap(x => x.chats.map(c => c.id));
  assert.equal(new Set(allIds).size, allIds.length, 'no conversation is shared between projects');
});

await test('§23: deleting a conversation in one project leaves the other whole', async () => {
  __resetProjectsForTests();
  await ensureProjectsLoaded();
  const a = newProject('Alpha'); a.id = 'proj_a';
  a.chats = [{ ...newChat('A1'), id: 'a1' }, { ...newChat('A2'), id: 'a2' }];
  const b = newProject('Beta'); b.id = 'proj_b';
  b.chats = [{ ...newChat('B1'), id: 'b1' }];
  setProjects([a, b]);

  setProjects(prev => prev.map(x => x.id === 'proj_a'
    ? { ...x, chats: x.chats.filter(c => c.id !== 'a2'), lastActiveChatId: 'a1' }
    : x));
  await flushProjects();
  await reloadProjects();

  assert.deepEqual(getProjects().find(x => x.id === 'proj_a')!.chats.map(c => c.id), ['a1']);
  assert.deepEqual(getProjects().find(x => x.id === 'proj_b')!.chats.map(c => c.id), ['b1'],
    'Project B is unaffected by a delete in Project A');
});

console.log(`v6.6.6 projects navigation (behavioural): ${passed} passed, ${failed} failed. $0 — no provider, no network.`);
process.exit(failed ? 1 : 0);
