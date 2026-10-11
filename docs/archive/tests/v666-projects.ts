// v6.6.6 §22–§24 — Projects use the Interact conversation grammar.
//
// Presentation and migration only: `ChatProject.chats` already held up to fifty
// conversations with `lastActiveChatId`, rename and delete. These contracts pin
// that the grammar is genuinely SHARED and that nothing was re-stored.
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import {
  liveChats, archivedChats, autoChatTitle, isArchived,
} from '../src/components/ProjectNavSiblings';
import { newChat, MAX_CHATS_PER_PROJECT, type ChatProject, type ProjectChat } from '../src/utils/projectChat';

let passed = 0, failed = 0;
const test = (name: string, run: () => unknown) => {
  try { run(); passed++; console.log(`PASS ${name}`); }
  catch (e) { failed++; console.error(`FAIL ${name}: ${e instanceof Error ? (e.stack ?? e.message).slice(0, 1200) : e}`); }
};
const src = (p: string) => readFileSync(p, 'utf8');
const chat = (id: string, title: string, over: Partial<ProjectChat> = {}): ProjectChat =>
  ({ ...newChat(title), id, updatedAt: 1, ...over });
const project = (chats: ProjectChat[]): ChatProject =>
  ({ id: 'p1', name: 'P', chats, files: [], createdAt: 1, updatedAt: 1 } as unknown as ChatProject);

test('§22: the grammar is SHARED with Interact, not merely similar', () => {
  const projectsNav = src('src/components/ProjectNavSiblings.tsx');
  const interactNav = src('src/components/ConversationNavSiblings.tsx');
  /* Shared class names are what make it one grammar. A lookalike built from
     its own classes drifts from Interact within a release. */
  for (const cls of ['nav-siblings', 'nav-sibling-title', 'nav-sibling-new', 'nav-sibling-actions']) {
    assert.ok(projectsNav.includes(cls), `Projects must reuse .${cls}`);
    assert.ok(interactNav.includes(cls), `Interact defines .${cls}`);
  }
  /* The prospective sibling behaves the same way in both. */
  assert.match(projectsNav, /nav-sibling-new/);
  assert.doesNotMatch(projectsNav, /display: ?'none'/);
  assert.match(projectsNav, /New chat/);
});

test('§22: Projects storage was NOT rewritten', () => {
  const nav = src('src/components/ProjectNavSiblings.tsx');
  /* The audit finding was that Projects were navigated differently, not stored
     differently. A second conversation store here would be the rewrite the
     plan explicitly forbids. */
  assert.doesNotMatch(nav, /conversationStore/, 'Projects must not adopt the Interact store');
  assert.doesNotMatch(nav, /createConversation|deliverHandoff/);
  assert.match(nav, /from '\.\.\/utils\/projectChat'/, 'it uses the existing project model');
  /* And the ceiling is the existing one, not a new constant. */
  assert.match(nav, /MAX_CHATS_PER_PROJECT/);
  assert.equal(MAX_CHATS_PER_PROJECT, 50);
});

test('§23: archive keeps history and leaves the live list', () => {
  const a = chat('a', 'Alpha');
  const b = chat('b', 'Beta', { archived: true, messages: [{ role: 'user', content: 'keep me', ts: 1 }] as never });
  const p = project([a, b]);
  assert.deepEqual(liveChats(p).map(c => c.id), ['a']);
  assert.deepEqual(archivedChats(p).map(c => c.id), ['b']);
  assert.equal(isArchived(b), true);
  assert.equal(isArchived(a), false, 'absent means live — no data migration needed');
  assert.equal(archivedChats(p)[0].messages.length, 1, 'archiving never discards history');
});

test('§24: existing chats migrate idempotently — by needing no migration', () => {
  /* The `archived` flag is optional and absent on every pre-v6.6.6 chat, which
     reads as live. That is the whole migration: additive, so re-running it is
     meaningless rather than dangerous. */
  const legacy = { id: 'old', title: 'Legacy', messages: [], createdAt: 1, updatedAt: 1 } as ProjectChat;
  assert.equal(isArchived(legacy), false);
  assert.deepEqual(liveChats(project([legacy])).map(c => c.id), ['old']);
  const twice = project([legacy, { ...legacy, id: 'old2' }]);
  assert.equal(liveChats(twice).length, 2, 'no migration pass can duplicate or drop a chat');
});

test('§23: live chats are ordered by recency, so the current one is findable', () => {
  const p = project([chat('old', 'Old', { updatedAt: 10 }), chat('new', 'New', { updatedAt: 99 })]);
  assert.deepEqual(liveChats(p).map(c => c.id), ['new', 'old']);
});

test('§24: a conversation earns a title from its first user turn', () => {
  const untitled = chat('x', '', { messages: [{ role: 'user', content: '  refactor the\nintake path ', ts: 1 }] as never });
  assert.equal(autoChatTitle(untitled), 'refactor the intake path');
  const longOne = chat('y', '', { messages: [{ role: 'user', content: 'z'.repeat(200), ts: 1 }] as never });
  assert.ok(autoChatTitle(longOne).length <= 44);
  assert.match(autoChatTitle(longOne), /…$/);
  const assistantOnly = chat('z', '', { messages: [{ role: 'assistant', content: 'hello', ts: 1 }] as never });
  assert.equal(autoChatTitle(assistantOnly), 'New chat', 'an assistant turn does not name the conversation');
});

test('§23: the project list hides archived conversations without losing them', () => {
  const panels = src('src/components/ProjectPanels.tsx');
  assert.match(panels, /filter\(c => !c\.archived\)/, 'archived chats leave the live list');
  assert.match(panels, /archived — kept, out of the way/, 'and are still accounted for');
});

test('§23: delete asks, archive does not', () => {
  const nav = src('src/components/ProjectNavSiblings.tsx');
  assert.match(nav, /window\.confirm/, 'delete is destructive and asks once');
  assert.match(nav, /Archive keeps it instead/);
  const archiveBtn = nav.slice(nav.indexOf('Archive — keeps'), nav.indexOf('Delete permanently'));
  assert.doesNotMatch(archiveBtn, /confirm/, 'archiving is reversible and must not nag');
});

console.log(`v6.6.6 projects: ${passed} passed, ${failed} failed. $0 — no provider, no network.`);
process.exit(failed ? 1 : 0);
