// v6.8.7.5 Gate 2 — the conversation on screen, in the REAL HubWorkspace with the real scheduler behind it.
// The Job tab is first and default; the same thread component is the Peek (worker popover, Task Inspector), the Dock
// (beside the Board) and the Room (Crew tab); the three send buttons call hubCommands; a member's question shows
// "Waiting on you" everywhere it should and resumes on the answer; Esc closes the peek and focus returns. $0.
import { scriptedEngine, role, until, openTeam } from '../support/fixtures';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { HubThreadView } from '../../src/components/HubThreadView';
import { WorkerInspector } from '../../src/components/HubWorkerInspector';
import { ensureJobsLoaded, setJobs, getJobs, newJob, approvePlanRevision, isJobBusy, type HubJob, type HubTask } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { ASK_OWNER_TOOL } from '../../src/utils/hubThread';
import { getAttention } from '../../src/utils/attention';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);

type Node = TestRenderer.ReactTestInstance;
type Tool = (name: string, args: Record<string, unknown>) => Promise<string>;
const text = (v: unknown): string => typeof v === 'string' ? v : typeof v === 'number' ? String(v) : Array.isArray(v) ? v.map(text).join('') : v && typeof v === 'object' ? text((v as { children?: unknown }).children) : '';
const task = (id: string, roleId: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'Write a short note.', roleId, status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...over });
const J = (id: string) => getJobs().find(j => j.id === id)!;
const gate = () => { let open!: () => void; const wait = new Promise<void>(r => { open = r; }); return { wait, open }; };
function crewJob(name: string, tasks: HubTask[]): HubJob {
  const j = newJob(name, '', 'Two short notes.', { output: 'job', maxParallel: 1, jobCeilingUsd: 0, reviewPolicy: 'off', reviewGate: false, compactAtEnd: false, maxRepairs: 0 } as never);
  j.roles = [role('lead', 'kimi', 'kimi-k3', { kind: 'lead', name: 'Lead' }), role('writer', 'kimi', 'kimi-k2.6', { name: 'Writer' })];
  j.tasks = tasks;
  setJobs([j]);
  assert.equal(approvePlanRevision(j.id), true);
  return J(j.id);
}
async function mount(engine: unknown) {
  let root!: TestRenderer.ReactTestRenderer;
  await act(async () => { root = TestRenderer.create(<HubWorkspace engine={engine as never} catalogs={{} as never} connections={[]} active />, { createNodeMock: () => ({ focus() {}, scrollIntoView() {}, contains() { return false; }, isConnected: true }) }); });
  await act(async () => { await new Promise(r => setTimeout(r, 30)); });
  return root;
}
const settle = async (ms = 20) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const by = (root: TestRenderer.ReactTestRenderer, attr: string, value?: string) => root.root.findAll(n => typeof n.type === 'string' && n.props[attr] !== undefined && (value === undefined || n.props[attr] === value));
const threads = (root: TestRenderer.ReactTestRenderer, size: string) => by(root, 'data-hub-thread', size);
const within = (node: Node, attr: string, value?: string) => node.findAll(n => typeof n.type === 'string' && n.props[attr] !== undefined && (value === undefined || n.props[attr] === value));
const click = async (node: Node) => { await act(async () => { await node.props.onClick({ stopPropagation() {}, preventDefault() {} }); }); };
const type = async (thread: Node, value: string) => { await act(async () => { within(thread, 'data-thread-reply')[0].findByType('textarea').props.onChange({ target: { value } }); }); };
const sendButton = (thread: Node, mode: string) => within(thread, 'data-thread-send', mode)[0];
const tab = (root: TestRenderer.ReactTestRenderer, label: string) => root.root.findAll(n => n.type === 'button' && n.props.role === 'tab' && text(n.children).startsWith(label))[0];
const marks = (root: TestRenderer.ReactTestRenderer, cls: string) => root.root.findAll(n => n.type === 'span' && n.props['data-waiting-on-you'] !== undefined && String(n.props.className).includes(cls));

await provesAsync({ claim: 'v6875.hub.job_tab_first', id: 'v6875.gate2.job_tab_default', evidence: ['production-mount', 'production-behavior'], sourceRef: 'src/components/HubWorkspace.tsx tabs → HubThreadView size=job' }, async () => {
  const long = Array.from({ length: 9 }, (_, i) => `Line ${i + 1} of the reply.`).join('\n');
  const j = crewJob('Job tab', [task('First note', 'writer', { status: 'done', startedAt: Date.now() + 1000, finishedAt: Date.now() + 1005, prompt: 'the assembled prompt', result: long,
    toolLog: [{ at: Date.now() + 1001, name: 'write_file', detail: 'name: note.md', ok: true }, { at: Date.now() + 1002, name: 'read_file', detail: 'name: gone.md', ok: false }],
    checkResults: [{ kind: 'file-exists', passed: true, detail: 'note.md exists', target: 'note.md' }] as never })]);
  const root = await mount(scriptedEngine({}).deps);
  try {
    const tabs = root.root.findAll(n => n.type === 'button' && n.props.role === 'tab' && String(n.props.className).includes('hub-tab'));
    assert.deepEqual(tabs.map(t => text(t.children)), ['Job', 'Board', 'Crew', 'Ledger'], 'Job first; Team is a sheet now (Gate 4), no longer a tab');
    assert.equal(tab(root, 'Job').props['aria-selected'], true, 'Job is the default tab');
    const thread = threads(root, 'job')[0];
    assert.ok(thread, 'the Job tab is the whole conversation');
    assert.equal(thread.props['data-thread-scope'], 'everyone');
    assert.deepEqual(within(thread, 'data-thread-entry').map(e => e.props['data-thread-entry']), ['brief', 'plan', 'approval', 'turn', 'check']);
    // Compact entries: tool calls are chips, a long reply folds, a check is one line.
    const turn = within(thread, 'data-thread-entry', 'turn')[0];
    assert.deepEqual(within(turn, 'data-thread-chip').map(c => [c.props['data-thread-chip'], String(c.props.className).includes('bad')]), [['write_file', false], ['read_file', true]]);
    assert.ok(text(turn).includes('Line 3 of the reply.') && !text(turn).includes('Line 4 of the reply.'), 'a long reply folds to its first lines');
    await click(turn.findAll(n => n.type === 'button' && text(n.children) === 'Show all')[0]);
    assert.ok(text(within(threads(root, 'job')[0], 'data-thread-entry', 'turn')[0]).includes('Line 9 of the reply.'));
    const check = within(threads(root, 'job')[0], 'data-thread-entry', 'check')[0];
    assert.equal(check.props['data-entry-status'], 'pass');
    assert.equal(check.findAllByProps({ className: 'hub-thread-text' }).length, 0, 'one line per check');
    // One reply box, addressed to the Lead by default, with member chips to address someone else.
    const to = within(threads(root, 'job')[0], 'data-thread-to');
    assert.deepEqual(to.map(b => [b.props['data-thread-to'], b.props['aria-pressed']]), [['lead', true], ['writer', false]]);
    await click(to[1]);
    assert.equal(within(threads(root, 'job')[0], 'data-thread-reply')[0].findByType('textarea').props['aria-label'], 'Message to Writer');
    assert.equal(root.root.findAll(n => n.type === 'select' || (n.type === 'input' && n.props.type === 'checkbox')).length, 0, 'no dropdowns on the Job tab');
    // The Team editor stays reachable (v6.8.7.5 Gate 4: as a sheet, from More › Team).
    await openTeam(root);
    assert.equal(threads(root, 'job').length, 0);
    assert.ok(root.root.findAll(n => (n.type === 'input' || n.type === 'textarea') && n.props.value === 'Writer').length > 0, 'the crew editor is on screen');
    assert.equal(J(j.id).thread, undefined, 'looking changes nothing');
  } finally { await act(async () => root.unmount()); }
});

await provesAsync({ claim: 'v6875.hub.thread_send_modes', id: 'v6875.gate2.send_modes', evidence: ['production-mount', 'production-behavior'], sourceRef: 'src/components/HubThreadView.tsx send → hubCommands.say' }, async () => {
  const j = crewJob('Send modes', [task('First note', 'writer')]);
  const inTurn = gate(), release = gate(); const results: string[] = [];
  const eng = scriptedEngine({ tasks: { 'First note': async (tool: Tool) => { inTurn.open(); await release.wait; results.push(await tool('search_sources', { query: 'a' })); return 'I kept it short.'; } } });
  const root = await mount(eng.deps);
  try {
    const thread = () => threads(root, 'job')[0];
    assert.equal(sendButton(thread(), 'queue').props.disabled, true, 'nothing to send yet');
    assert.equal(sendButton(thread(), 'queue').props.title, 'Type a message first.');
    await click(within(thread(), 'data-thread-to', 'writer')[0]);
    await type(thread(), 'Sign it “W”.');
    assert.equal(sendButton(thread(), 'steer').props.disabled, true);
    assert.match(sendButton(thread(), 'steer').props.title, /Writer is not working right now/);
    assert.match(text(sendButton(thread(), 'ask').children), /^Ask now · est \$/, 'the estimate is shown before an Ask is sent');
    // Send after turn.
    await click(sendButton(thread(), 'queue'));
    assert.deepEqual(J(j.id).thread!.map(m => [m.kind, m.roleId, m.state, m.text]), [['note', 'writer', 'queued', 'Sign it “W”.']]);
    assert.equal(within(thread(), 'data-thread-reply')[0].findByType('textarea').props.value, '', 'the box clears');
    assert.match(text(within(thread(), 'data-thread-notice')[0].children), /Writer gets it at the start of its next turn/);
    assert.equal(within(thread(), 'data-thread-entry', 'note')[0].props['data-entry-status'], 'queued');
    // Steer now, inside a live turn. The run is started with the screen's own primary action path: hubCommands.go.
    const { hubCommands } = await import('../../src/utils/hubCommands');
    await act(async () => { assert.deepEqual(hubCommands(eng.deps).go(j.id), { ok: true }); });
    await act(async () => { await inTurn.wait; }); await settle();
    assert.equal(within(thread(), 'data-thread-entry', 'note')[0].props['data-entry-status'], 'delivered', 'the queued note opened the turn');
    await click(within(thread(), 'data-thread-to', 'writer')[0]);
    await type(thread(), 'British spelling.');
    assert.equal(sendButton(thread(), 'steer').props.disabled, false);
    assert.equal(sendButton(thread(), 'ask').props.disabled, true);
    assert.match(sendButton(thread(), 'ask').props.title, /mid-turn/);
    await click(sendButton(thread(), 'steer'));
    assert.equal(J(j.id).thread![1].state, 'steering');
    await act(async () => { release.open(); });
    await act(async () => { await until(() => J(j.id).tasks[0].status === 'done', 'the task to finish'); }); await settle();
    assert.ok(results[0].includes('It adds to your task and does not replace it unless it says so: British spelling.'));
    assert.equal(within(thread(), 'data-thread-entry', 'note')[1].props['data-entry-status'], 'delivered');
    // Ask now, after the work: a side reply lands in the thread.
    await click(within(thread(), 'data-thread-to', 'writer')[0]);
    await type(thread(), 'Why so short?');
    assert.equal(sendButton(thread(), 'ask').props.disabled, false);
    await click(sendButton(thread(), 'ask'));
    await act(async () => { await until(() => (J(j.id).thread ?? []).some(m => m.kind === 'side-reply'), 'the side reply to land'); }); await settle();
    const side = within(thread(), 'data-thread-entry', 'side');
    assert.deepEqual(side.map(e => text(e.findByProps({ className: 'hub-thread-title' }).children)), ['You asked Writer', 'Writer replied']);
    assert.deepEqual(J(j.id).thread!.slice(-2).map(m => m.kind), ['side-question', 'side-reply']);
    await act(async () => { await until(() => !isJobBusy(j.id), 'the run to unwind before the next fixture replaces the job'); });
  } finally { await act(async () => root.unmount()); }
});

await provesAsync({ claim: 'v6875.hub.waiting_on_you_shown', id: 'v6875.gate2.question_and_answer', evidence: ['production-mount', 'production-behavior'], sourceRef: 'src/components/HubThreadView.tsx Entry answer → hubCommands.answer; WaitingMark placements in HubWorkspace.tsx' }, async () => {
  const j = crewJob('Question', [task('First note', 'writer')]);
  let answered = '';
  const eng = scriptedEngine({ tasks: { 'First note': async (tool: Tool) => { answered = await tool(ASK_OWNER_TOOL, { question: 'Blue or green?' }); return 'Done in green.'; } } });
  const root = await mount(eng.deps);
  try {
    const { hubCommands } = await import('../../src/utils/hubCommands');
    assert.equal(root.root.findAll(n => n.props['data-waiting-on-you'] !== undefined).length, 0);
    await act(async () => { hubCommands(eng.deps).go(j.id); });
    await act(async () => { await until(() => (J(j.id).thread ?? []).some(m => m.status === 'open'), 'the question to arrive'); }); await settle();
    // The question is in the conversation, with its answer box.
    const question = within(threads(root, 'job')[0], 'data-thread-entry', 'question')[0];
    assert.equal(question.props['data-entry-status'], 'waiting');
    assert.ok(text(question).includes('Writer asks you') && text(question).includes('Blue or green?') && text(question).includes('Waiting on you'));
    // "Waiting on you": the job in the left list, the Crew tab, Hub attention…
    assert.equal(marks(root, 'in-list').length, 1, 'on the job in the left list');
    assert.equal(marks(root, 'in-tab').length, 1, 'on the Crew tab');
    assert.ok(getAttention().some(a => a.space === 'hub' && a.reason === 'question'), 'as Hub attention');
    // …the member and the task card on the Board…
    await click(tab(root, 'Board'));
    assert.equal(marks(root, 'in-lane').length, 1, 'on the member');
    assert.equal(marks(root, 'in-task').length, 1, 'on the task card');
    // …and the member's row in the Room.
    await click(tab(root, 'Crew'));
    const rows = by(root, 'data-room-thread');
    assert.deepEqual(rows.map(r => [r.props['data-room-thread'], r.findAll(n => n.props['data-waiting-on-you'] !== undefined).length > 0]), [['everyone', true], ['lead', false], ['writer', true]]);
    // Answer it from the Room.
    const room = threads(root, 'room')[0];
    const box = within(room, 'data-thread-answer')[0];
    await click(box.findByProps({ 'data-thread-answer-send': true }));
    assert.match(text(box), /Type an answer first/, 'an empty answer is refused, with the reason');
    await act(async () => { box.findByType('textarea').props.onChange({ target: { value: 'Green.' } }); });
    await click(within(threads(root, 'room')[0], 'data-thread-answer')[0].findByProps({ 'data-thread-answer-send': true }));
    await act(async () => { await until(() => J(j.id).tasks[0].status === 'done', 'the task to resume and finish'); }); await settle();
    assert.equal(answered, 'The owner answered: Green.');
    assert.equal(root.root.findAll(n => n.props['data-waiting-on-you'] !== undefined).length, 0, 'every mark clears with the answer');
    assert.equal(getAttention().some(a => a.reason === 'question'), false);
    assert.deepEqual(within(threads(root, 'room')[0], 'data-thread-entry').map(e => e.props['data-thread-entry']).filter(k => k === 'question' || k === 'answer'), ['question', 'answer']);
    await act(async () => { await until(() => !isJobBusy(j.id), 'the run to unwind before the next fixture replaces the job'); });
  } finally { await act(async () => root.unmount()); }
});

await provesAsync({ claim: 'v6875.hub.thread_three_sizes', id: 'v6875.gate2.peek_dock_room', evidence: ['production-mount', 'production-behavior'], sourceRef: 'src/components/HubWorkspace.tsx Board (peek, dock) + CrewRoom (room); HubWorkerInspector.tsx face swap' }, async () => {
  const j = crewJob('Three sizes', [task('First note', 'writer', { status: 'done', startedAt: Date.now(), result: 'Done.', prompt: 'p' })]);
  setJobs(prev => prev.map(x => x.id === j.id ? { ...x, thread: Array.from({ length: 6 }, (_, i) => ({ id: `m${i}`, at: Date.now() + 10 + i, kind: 'note' as const, roleId: 'writer', text: `Note ${i + 1}`, mode: 'queue' as const, state: 'delivered' as const })) } : x));
  const root = await mount(scriptedEngine({}).deps);
  let focused = 0;
  const opener = { isConnected: true, focus() { focused++; }, closest() { return null; } };
  const realActive = Object.getOwnPropertyDescriptor(document, 'activeElement');
  Object.defineProperty(document, 'activeElement', { configurable: true, get: () => opener });
  try {
    await click(tab(root, 'Board'));
    assert.equal(threads(root, 'peek').length + threads(root, 'dock').length, 0);
    // PEEK — the worker popover opens on the member's conversation: the last few entries and the reply box.
    const trigger = by(root, 'data-worker-card', 'writer')[0];
    await click(trigger);
    const inspector = () => root.root.findAllByType(WorkerInspector)[0];
    let peek = threads(root, 'peek')[0];
    assert.equal(peek.props['data-thread-scope'], 'member:writer');
    assert.equal(within(peek, 'data-thread-entry').length, 4, 'the last few entries');
    assert.ok(text(peek).includes('Note 6') && !text(peek).includes('Note 2'));
    assert.equal(within(peek, 'data-thread-send').length, 3, 'the reply box and its three buttons are on the face');
    assert.equal(within(peek, 'data-thread-to').length, 0, 'a member peek talks to that member');
    assert.ok(!text(inspector()).includes('Standing brief'), 'settings are not on the face');
    // Settings swaps the face, and swaps back.
    await click(inspector().findByProps({ 'data-face-toggle': true }));
    assert.ok(text(inspector()).includes('Standing brief') && text(inspector()).includes('Can ask you a question mid-task'));
    assert.equal(threads(root, 'peek').length, 0);
    await click(inspector().findByProps({ 'data-face-toggle': true }));
    assert.equal(threads(root, 'peek').length, 1);
    // Keyboard: Esc closes the peek and focus returns to what opened it.
    focused = 0;
    await act(async () => { window.dispatchEvent(Object.assign(new Event('keydown'), { key: 'Escape' })); });
    assert.equal(root.root.findAllByType(WorkerInspector).length, 0, 'Esc closes the peek');
    assert.equal(focused, 1, 'focus returns to the opener');
    // DOCK — the pin moves the thread into the right column beside the Board.
    await click(by(root, 'data-worker-card', 'writer')[0]);
    await click(within(threads(root, 'peek')[0], 'data-thread-pin')[0]);
    assert.equal(root.root.findAllByType(WorkerInspector).length, 0, 'the popover hands over to the dock');
    const dock = threads(root, 'dock')[0];
    assert.equal(dock.props['data-thread-scope'], 'member:writer');
    assert.equal(within(dock, 'data-thread-entry').length > 4, true, 'the full thread for that member');
    let host: Node | null = dock.parent; while (host && host.type !== 'aside') host = host.parent;
    assert.ok(String(host?.props.className).includes('hub-side'), 'in the Board\'s right column');
    assert.equal(by(root, 'data-worker-card').length, 2, 'the Board stays visible');
    await click(within(dock, 'data-thread-unpin')[0]);
    assert.equal(threads(root, 'dock').length, 0);
    // PEEK on the Task Inspector, with its settings behind the same button; Esc closes it.
    const card = root.root.findAll(n => typeof n.type === 'string' && String(n.props.className).startsWith('hub-task s-'))[0];
    await click(card);
    const panel = () => root.root.findAll(n => n.type === 'aside' && n.props.className === 'hub-task-inspector');
    peek = threads(root, 'peek')[0];
    assert.equal(peek.props['data-thread-scope'], 'task:First note');
    assert.equal(panel()[0].findAll(n => n.props['data-inspector-diagnostics'] !== undefined).length, 0);
    await click(panel()[0].findByProps({ 'data-face-toggle': true }));
    assert.equal(panel()[0].findAll(n => n.props['data-inspector-diagnostics'] !== undefined).length > 0, true, 'the existing settings are behind Settings');
    await act(async () => { window.dispatchEvent(Object.assign(new Event('keydown'), { key: 'Escape' })); });
    assert.equal(panel().length, 0, 'Esc closes the task peek');
    await click(root.root.findAll(n => typeof n.type === 'string' && String(n.props.className).startsWith('hub-task s-'))[0]);
    await click(within(threads(root, 'peek')[0], 'data-thread-pin')[0]);
    assert.deepEqual([panel().length, threads(root, 'dock')[0].props['data-thread-scope']], [0, 'task:First note']);
    // ROOM — the Crew tab: "Everyone" plus one row per member; the selected thread beside it.
    await click(tab(root, 'Crew'));
    assert.deepEqual(by(root, 'data-room-thread').map(r => [r.props['data-room-thread'], r.props['aria-pressed']]), [['everyone', true], ['lead', false], ['writer', false]]);
    assert.equal(threads(root, 'room')[0].props['data-thread-scope'], 'everyone');
    await click(by(root, 'data-room-thread', 'writer')[0]);
    assert.equal(threads(root, 'room')[0].props['data-thread-scope'], 'member:writer');
    assert.equal(root.root.findAllByType(HubThreadView).length, 1, 'one thread component, in the room');
    assert.equal(root.root.findAll(n => typeof n.type === 'string' && String(n.props.className).startsWith('hub-crew-col')).filter(n => n.type === 'section').length, 1, 'the member\'s own turns follow the selection');
  } finally {
    if (realActive) Object.defineProperty(document, 'activeElement', realActive); else delete (document as unknown as Record<string, unknown>).activeElement;
    await act(async () => root.unmount());
  }
});

finishEvidenceSuite('v6.8.7.5 Gate 2 conversation on screen');
