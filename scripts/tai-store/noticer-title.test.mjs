// v6.8.8.3 Gate C: the call that summarises a finished conversation also names it, and the title is kept as the episode's
// subject (TIA > Activity > Conversations shows it). $0; no model: `decide` is a stub, the store is a recorder.
import test from 'node:test';
import assert from 'node:assert/strict';
import { saveEpisode, EPISODE_SCHEMA, EPISODE_TITLE_CHARS } from './noticer.mjs';

const session = (extra = {}) => ({ sessionId: 'sess-title-1', mode: 'qwen-apple', startedAt: 1_700_000_000_000, turns: [
  { role: 'user', text: 'Can you help me plan the studio move for next week? The drummer needs the room by Friday.' },
  { role: 'assistant', text: 'Yes. Start with the drum kit on Thursday, then the cables, and leave the desk until Friday morning.' }], ...extra });
const recorder = () => { const puts = []; return { puts, store: { put(m, o) { puts.push([m, o]); return { memory: { id: 'mem-1' }, duplicate: false }; } } }; };
const decideWith = (values) => async (...args) => { decideWith.calls.push(args); return { values }; };
decideWith.calls = [];

test('the episode call asks for a title and topics as well as the summary', () => {
  assert.deepEqual(EPISODE_SCHEMA.fields.map(f => f.name), ['summary', 'title', 'labels']);   // rule 19, v6.8.8.11 s4: and its topics
  assert.ok(EPISODE_SCHEMA.fields.every(f => f.kind === 'string'));
});

test('the title is stored as the episode\'s subject, beside the summary', async () => {
  const { puts, store } = recorder(); decideWith.calls.length = 0;
  const r = await saveEpisode(session(), { decide: decideWith({ summary: 'Ty and TIA planned the studio move: drums Thursday, cables, desk on Friday morning.', title: 'Studio move plan' }), store });
  assert.equal(r.saved, true);
  assert.equal(decideWith.calls.length, 1, 'one model call for both');
  assert.equal(decideWith.calls[0][2], EPISODE_SCHEMA);
  const [m, opts] = puts[0];
  assert.equal(m.kind, 'episode'); assert.equal(m.source, 'tai-noticed'); assert.deepEqual(opts, { by: 'noticer' });
  assert.equal(m.subject, 'Studio move plan'); assert.match(m.text, /studio move/);
  assert.deepEqual(m.sourceRefs, ['transcript:sess-title-1', 'restricted:none'], 'still linked to its transcript');
});

test('a title is bounded, and no title means no subject (the conversation keeps its first words)', async () => {
  let r = recorder();
  await saveEpisode(session(), { decide: decideWith({ summary: 'A summary that is long enough to be kept as an episode.', title: 'T'.repeat(300) }), store: r.store });
  assert.equal(r.puts[0][0].subject.length, EPISODE_TITLE_CHARS);
  r = recorder();
  await saveEpisode(session(), { decide: decideWith({ summary: 'A summary that is long enough to be kept as an episode.' }), store: r.store });
  assert.equal('subject' in r.puts[0][0], false, 'no title: no subject');
  r = recorder();
  await saveEpisode(session(), { decide: decideWith({ summary: 'A summary that is long enough to be kept as an episode.', title: '   ' }), store: r.store });
  assert.equal('subject' in r.puts[0][0], false, 'a blank title is no title');
});

test('a session that already has a summary makes no model call and carries no title; a refused call saves nothing', async () => {
  let r = recorder(); decideWith.calls.length = 0;
  const done = await saveEpisode(session({ summary: 'Already summarised by the session: the studio move was planned for Friday.' }), { decide: decideWith({ summary: 'x', title: 'should not be asked' }), store: r.store });
  assert.equal(done.saved, true); assert.equal(decideWith.calls.length, 0); assert.equal('subject' in r.puts[0][0], false);
  r = recorder();
  const refused = await saveEpisode(session(), { decide: async () => { throw new Error('model unavailable'); }, store: r.store });
  assert.deepEqual(refused, { saved: false, reason: 'model-unavailable' }); assert.equal(r.puts.length, 0);
});
