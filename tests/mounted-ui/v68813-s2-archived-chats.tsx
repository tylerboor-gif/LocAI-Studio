// v6.8.8.13 session 2, Gate C4 mounted: an archived Interact conversation is listed behind "Archived (N)", opens read-only (nothing
// can be sent into it, typed into it or handed to it), comes back with Restore, and goes for good with Delete after a confirmation.
// Real: conversationStore, useInteractConversation, ChatPage, ConversationNavSiblings, ConversationHeader, ArchivedConversation.
// Stand-ins: fake-indexeddb, the confirm box of tests/support/setup, and a sender that answers when released. No provider. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { ChatPage } from '../../src/pages/Chat';
import { ConversationNavSiblings } from '../../src/components/ConversationNavSiblings';
import { ConversationHeader } from '../../src/components/ConversationHeader';
import { ArchivedConversation } from '../../src/components/ArchivedConversation';
import * as S from '../../src/utils/conversationStore';
import { useInteractConversation, type InteractConversationSession } from '../../src/hooks/useInteractConversation';
import { idbGet, idbPut } from '../../src/utils/idb';

globalThis.fetch = (async () => { throw new Error('no provider/network'); }) as typeof fetch;
console.warn = () => {};
const say = console.error.bind(console);   // IndexedDB answers land between act() calls; the waits below are for what they change
console.error = (...a: unknown[]) => { if (!/not wrapped in act/.test(String(a[0]))) say(...a); };

const KEY = 'interact:conversations';
const config = { model: 'gpt-6.1-sol', systemPrompt: '', temperature: .7, maxTokens: 1000, memory: false } as any;
const tick = () => act(async () => { await new Promise(r => setTimeout(r, 0)); });
const until = async (what: string, ok: () => unknown) => { for (let i = 0; i < 2000; i++) { if (await ok()) return; await tick(); } assert.fail(`never happened: ${what}`); };

let chat!: InteractConversationSession, code!: InteractConversationSession;
let sends = 0, release: (() => void) | null = null, confirmAnswer = true, asked = 0;
(globalThis as any).window.confirm = () => { asked++; return confirmAnswer; };
const send = (async (_k: unknown, _h: unknown, _o: unknown, chunk: (s: string) => void, _s: unknown, done: (u: unknown) => void) => {
  sends++; chunk('first ');
  await new Promise<void>(r => { release = r; });
  chunk('second'); done({ inputTokens: 1, outputTokens: 1, cost: 0 });
}) as any;

function Host({ image, page = 'gpt-chat' }: { image?: string; page?: 'gpt-chat' | 'gpt-code' }) {
  const onChat = useInteractConversation('gpt-chat', 'openai', config), onCode = useInteractConversation('gpt-code', 'openai', config);
  chat = onChat; code = onCode;
  const s = page === 'gpt-code' ? onCode : onChat;
  return <>
    <ConversationNavSiblings surfaceKey="gpt-chat" onSelect={() => {}} />
    <ConversationHeader surfaceKey={page} fallback="Chat" />
    <ChatPage sessionKey={page} scopeKey={s.scopeKey} provider="gpt" apiKey="fixture" apiBase="/openai" config={config} messages={s.messages}
      setMessages={s.setMessages} input={s.input} setInput={s.setInput} onSpend={() => {}} costPer1M={[1, 1]} injectedImage={image} sendFn={send} />
  </>;
}

let root!: TestRenderer.ReactTestRenderer;
const mount = async () => {
  await act(async () => { root = TestRenderer.create(<Host />); });
  await until('the surface loaded', () => chat.ready);
};
const buttons = () => root.root.findAll(n => n.type === 'button');
const byLabel = (label: string) => buttons().filter(n => n.props['aria-label'] === label);
const toggle = () => buttons().filter(n => String(n.props.className).includes('nav-archived-toggle'));
const textOf = (n: any): string => typeof n === 'string' ? n : (n.children ?? []).map(textOf).join('');
/* Both buttons are native buttons the keyboard can reach; its name is what a screen reader says. */
const press = async (node: any, what: string) => {
  assert.ok(node, `no control: ${what}`);
  assert.equal(node.type, 'button', what);
  assert.notEqual(node.props.tabIndex, -1, `${what} is out of the tab order`);
  assert.ok(!node.props.disabled, `${what} is disabled`);
  assert.ok((node.props['aria-label'] ?? textOf(node)).trim(), `${what} has no accessible name`);
  await act(async () => { node.props.onClick({ preventDefault() {}, stopPropagation() {} }); });
  await tick();
};
const openList = async () => { if (!toggle()[0].props['aria-expanded']) await press(toggle()[0], 'Archived (N)'); };
const rows = () => root.root.findAll(n => typeof n.type === 'string' && !!n.props['data-archived-conversation']).map(n => n.props['data-archived-conversation'] as string);
const read = async (title: string) => { await openList(); await press(buttons().find(n => n.props.title === `Read ${title}`), `Read ${title}`); };
const reader = () => root.root.findAllByType(ArchivedConversation);
const textarea = () => root.root.findAllByType('textarea')[0];
const enter = async () => { await act(async () => { textarea().props.onKeyDown({ key: 'Enter', shiftKey: false, preventDefault() {} }); }); await tick(); };
const msg = (id: string, role: string, content: string) => ({ id, role, content, timestamp: 1 });
const said = (id: string) => S.conversationById(id)!.messages.map(m => m.content);
const pass = (s: string) => console.log('PASS', s);

await S.__clearConversationsForTests();
/* Two archives in one millisecond would tie, so the clock of the store is counted by hand. */
const realNow = Date.now;
let clock = 1_000_000;
Date.now = () => ++clock;
const older = S.createConversation('gpt-chat', 'openai', { title: 'Older', messages: [msg('o1', 'user', 'old question'), msg('o2', 'assistant', 'old answer')] as any });
const trip = S.createConversation('gpt-chat', 'openai', { title: 'Trip plan', messages: [msg('t1', 'user', 'plan a trip'), msg('t2', 'assistant', 'here is the plan')] as any });
const live = S.createConversation('gpt-chat', 'openai', { title: 'Live', messages: [msg('l1', 'user', 'still here'), msg('l2', 'assistant', 'yes')] as any });
await mount();

assert.equal(toggle().length, 0); pass('nothing archived shows no control');

await press(byLabel('Archive Live')[0], 'Archive Live');
assert.equal(S.conversationById(live.id)!.archived, true);
assert.equal(S.activeConversationId('gpt-chat'), trip.id, 'lands on the newest live sibling');
await read('Live');
await press(reader()[0].findAll(n => n.type === 'button' && textOf(n) === 'Restore')[0], 'Restore, where the composer was');
assert.equal(S.activeConversationId('gpt-chat'), live.id);
assert.equal(reader().length, 0);

await act(async () => { S.archiveConversation(older.id); S.archiveConversation(trip.id); });
assert.equal(textOf(toggle()[0]).includes('Archived (2)'), true);
assert.equal(root.root.findAll(n => n.props['data-conversation'] === trip.id).length, 0, 'hidden from the live list');
await openList();
assert.deepEqual(rows(), [trip.id, older.id]); pass('archived chats are hidden, counted and listed newest first');
await act(async () => { S.renameConversation(older.id, 'Older renamed'); });
assert.equal(chat.archived.find(c => c.id === older.id)!.title, 'Older renamed'); pass('a rename that keeps the count is seen by the hook');

await read('Trip plan');
assert.equal(reader().length, 1);
const shown = JSON.stringify(root.toJSON());
assert.ok(shown.includes('plan a trip') && shown.includes('here is the plan'));
assert.equal(reader()[0].findAllByType('textarea').length, 0);
assert.equal(S.activeConversationId('gpt-chat'), live.id, 'reading does not make it the chat that is written to');
assert.equal(byLabel('Restore Trip plan').length > 0, true);
await act(async () => { S.patchConversation(live.id, { input: 'typed in the live chat' }); });
await enter();
assert.equal(sends, 0);
S.setActiveConversation('gpt-chat', trip.id);
assert.equal(S.activeConversationId('gpt-chat'), live.id);
assert.deepEqual(said(trip.id), ['plan a trip', 'here is the plan']); pass('an archived chat is read, and Enter or selecting it sends nothing into it');

await act(async () => { chat.setInput('from elsewhere'); });
assert.equal(reader().length, 0);
assert.equal(S.conversationById(live.id)!.input, 'from elsewhere');
assert.equal(S.conversationById(trip.id)!.input, '');
await read('Trip plan');
await act(async () => { root.update(<Host image="data:image/png;base64,AA" />); });
await until('a handed-in picture shows the live chat', () => reader().length === 0);
await act(async () => { root.update(<Host />); });
await read('Trip plan');
let handed!: Awaited<ReturnType<typeof S.deliverHandoff>>;
await act(async () => { handed = await S.deliverHandoff({ surfaceKey: 'gpt-chat', provider: 'openai', destinationConversationId: trip.id, ticketIds: ['T1'], packet: 'p' }); });
assert.equal(handed.created, true);
assert.notEqual(handed.conversationId, trip.id);
assert.equal(S.conversationById(trip.id)!.handoff, undefined);
assert.equal(S.conversationById(trip.id)!.archived, true);
pass('a draft, a picture or a hand-off goes to a live chat, never the archived one');

await act(async () => { S.setActiveConversation('gpt-chat', live.id); S.patchConversation(live.id, { input: 'go on' }); });
await enter();
await until('the question was sent', () => sends === 1);
await press(byLabel('Archive Live')[0], 'Archive Live');
await act(async () => { release!(); });
await until('the answer finished', () => { const last = S.conversationById(live.id)!.messages.at(-1)!; return !last.isStreaming && last.content.includes('second'); });
assert.ok(said(live.id).at(-1)!.includes('first second'));
assert.ok(S.conversationsFor('gpt-chat').every(c => c.messages.every(m => !m.content.includes('second'))));
pass('an answer still arriving finishes in the chat that was archived');

await openList();
await press(byLabel('Restore Trip plan')[0], 'Restore Trip plan');
assert.equal(S.activeConversationId('gpt-chat'), trip.id);
assert.deepEqual(said(trip.id), ['plan a trip', 'here is the plan']);
assert.ok(root.root.findAll(n => n.props['data-conversation'] === trip.id).length);
assert.equal(rows().includes(trip.id), false);
assert.equal(reader().length, 0); pass('Restore returns it to the list with its messages, and selects it');

await act(async () => { root.update(<Host page="gpt-code" />); });
await act(async () => { code.setInput('typed on the code page'); });
assert.equal(S.conversationById(trip.id)!.input, 'typed on the code page');
await read('Older renamed');
assert.equal(reader().length, 1); pass('the folded Code page writes to and reads the same conversations');

confirmAnswer = false; asked = 0;
await openList();
await press(byLabel('Delete Older renamed')[0], 'Delete Older renamed');
assert.equal(asked, 1);
assert.ok(S.conversationById(older.id));
assert.equal(reader().length, 1);
confirmAnswer = true;
await press(byLabel('Delete Older renamed')[0], 'Delete Older renamed');
assert.equal(asked, 2);
/* Read at once: a reload right after must not bring it back, so the save cannot wait for the store's debounce. */
assert.equal(JSON.parse(await idbGet(KEY) as string).conversations.some((c: any) => c.id === older.id), false);
assert.equal(S.conversationById(older.id), null);
assert.equal(reader().length, 0);
assert.equal(S.activeConversationId('gpt-chat'), trip.id); pass('Delete asks first, then removes it and returns to the current chat');

await act(async () => { root.update(<Host />); });
await act(async () => { for (const c of S.conversationsFor('gpt-chat')) S.archiveConversation(c.id); });
await until('a fresh chat', () => S.activeConversationId('gpt-chat'));
const fresh = S.conversationById(S.activeConversationId('gpt-chat')!)!;
assert.deepEqual([fresh.archived, fresh.messages.length, S.conversationsFor('gpt-chat').length], [false, 0, 1]);
assert.equal(S.conversationsFor('gpt-code', { includeArchived: true }).length, 0);
pass('archiving every chat leaves one fresh one');

await read('Trip plan');
await act(async () => root.unmount());
await S.flushConversations();
const saved = JSON.parse(await idbGet(KEY) as string);
saved.active['gpt-chat'] = trip.id;   // an earlier build could leave an archived chat as the stored active one
await idbPut(KEY, JSON.stringify(saved));
S.__resetConversationsForTests();
await S.ensureConversationsLoaded();
assert.equal(S.activeConversationId('gpt-chat'), null);
assert.equal(S.archivedView('gpt-chat'), null);
await mount();
assert.equal(S.conversationById(older.id), null);
assert.notEqual(S.activeConversationId('gpt-chat'), trip.id);
assert.equal(reader().length, 0);
await openList();
assert.ok(rows().includes(trip.id) && !rows().includes(older.id));
assert.deepEqual(said(trip.id), ['plan a trip', 'here is the plan']);
pass('after a reload the deleted chat stays gone and an archived one is never the active one');

Date.now = realNow;
await act(async () => root.unmount());
console.log('v6.8.8.13 session 2 archived chats: all checks passed');
process.exit(0);
