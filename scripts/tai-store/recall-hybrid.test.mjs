// v6.8.8.11 session 4 (Gate B1) — recall by words in any form, by topic and by meaning, without letting noise in.
// Real temp stores; a stand-in embedder whose cosines are set by the test; a stand-in tagger. $0, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMemoryStore } from './memory.mjs';

const DIM = 512;
const axis = (i) => { const v = new Array(DIM).fill(0); v[i] = 1; return v; };
const NOT_CONTENT = new Set('how long should i a my the is are what this it thanks to for of and do we about on at be can you he she they me with that'.split(' '));
const contentWords = async (texts) => ({ words: texts.map(t => (t.toLowerCase().match(/[a-z']+/g) ?? []).filter(w => !NOT_CONTENT.has(w))), tagger: 'stand-in' });

/** `cos(text, c)`: how alike a memory with this text is to any question (whose vector is axis 0). `exact(text, v)` sets a vector. */
function rig({ tagger = true, embed = true, ...opts } = {}) {
  const table = new Map(); let n = 1;
  const embedder = { embed: async (s) => ({ vectors: s.map(t => table.get(t) ?? axis(0)), model: 'apple-nl/test' }), ...(tagger ? { contentWords } : {}) };
  const store = createMemoryStore({ dir: mkdtempSync(join(tmpdir(), 'recall-hybrid-')), queryWaitMs: 10_000, ...(embed ? { embedder } : {}), ...opts });
  const cos = (text, c) => { const v = new Array(DIM).fill(0); v[0] = c; v[1 + (n++ % (DIM - 1))] = Math.sqrt(1 - c * c); table.set(text, v); return text; };
  const exact = (text, ...head) => { const v = new Array(DIM).fill(0); head.forEach((x, i) => { v[i] = x; }); table.set(text, v); return text; };
  const put = (text, { sim = 0, labels, ...m } = {}, o = { by: 'owner' }) => { cos(text, sim); return store.put({ text, kind: 'fact', source: 'owner', labels, ...m }, o).memory; };
  const episode = (text, { sim = 0, labels, restricted = false } = {}) => { cos(text, sim); return store.put({ text, kind: 'episode', source: 'tai-noticed', labels, sourceRefs: [`transcript:${text.length}-${n}`, restricted ? 'restricted:session' : 'restricted:none'] }, { by: 'noticer' }).memory; };
  const find = async (text, o = {}) => { await store.idle(); return store.search({ text, about: text, limit: 8, ...o }); };
  return { store, put, episode, find, cos, exact };
}
const ids = (r) => r.hits.map(h => h.memory.id);
const MONITORS = 'My monitors are Mackie Thump Pro XLs';
const SHELVES = 'Ty wants three shelves above the desk for small synths.';
const NOISE = 'How long should I preheat a cast iron pan?';

for (const tagger of [true, false]) {
  const name = tagger ? 'with the tagger' : 'on the word rule (no tagger)';

  test(`anti-noise ${name}: an unrelated question recalls nothing at the similarity unrelated sentences reach`, async () => {
    const r = rig({ tagger });
    r.put(MONITORS, { sim: 0.53, labels: ['studio', 'audio'] });
    r.put(SHELVES, { sim: 0.53, labels: ['desk'] });
    assert.deepEqual(ids(await r.find(NOISE)), []);
  });

  test(`anti-noise ${name}: a sentence with no content word recalls nothing, however alike the embedding says it is`, async () => {
    const r = rig({ tagger });
    r.put(MONITORS, { sim: 0.9, labels: ['studio', 'audio'] });
    for (const q of tagger ? ['thanks', 'what is this?'] : ['what is this?']) assert.deepEqual(ids(await r.find(q)), [], q);
  });

  test(`a topic he names finds a memory that shares no word of its text, ${name}`, async () => {
    const r = rig({ tagger });
    const m = r.put(MONITORS, { sim: 0.3, labels: ['studio', 'audio'] });
    r.put(SHELVES, { sim: 0.3, labels: ['desk'] });
    const got = await r.find('my studio audio setup');
    assert.deepEqual(ids(got), [m.id]);
    assert.equal(got.basis, 'hybrid');
    assert.equal(got.labelsMatched, 2);
    assert.equal(got.expanded, 0);
    assert.equal(typeof got.ms, 'number');
  });
}

test('other forms of his words are found with no embedder at all, and the result says fts5', async () => {
  const r = rig({ embed: false });
  const m = r.put('He records a vocal take every evening.', { labels: ['evenings'] });
  r.put(SHELVES, { labels: ['desk'] });
  const got = await r.find('recording vocals');
  assert.deepEqual(ids(got), [m.id]);
  assert.equal(got.basis, 'fts5');
});

test('meaning alone: 0.60 is found and 0.57 is not, at most three such memories', async () => {
  const r = rig();
  const near = r.put('Mackie speakers.', { sim: 0.6, labels: ['gear'] });
  r.put('Oak plank offcuts.', { sim: 0.57, labels: ['timber'] });
  const one = await r.find('glorious sonic rig');
  assert.deepEqual(ids(one), [near.id]);
  assert.equal(one.basis, 'embedding');
  for (const [t, s] of [['Zebra enclosure.', 0.7], ['Harbour ferry.', 0.71], ['Copper kettle.', 0.72]]) r.put(t, { sim: s, labels: [t.split(' ')[0]] });
  assert.equal((await r.find('glorious sonic rig')).hits.length, 3);
});

test('meaning alone is judged on his own sentence, never on the topic line that rides with the query', async () => {
  const r = rig();
  r.cos('unused', 0);
  const text = 'studio monitors topic\nglorious sonic rig', about = 'glorious sonic rig';
  r.exact(about, 0, 0.5, Math.sqrt(0.75));   // 0.3 to the memory below
  r.store.put({ text: 'Mackie speakers.', kind: 'fact', source: 'owner', labels: ['gear'] });
  r.exact('Mackie speakers.', 0.8, 0.6);     // 0.8 to the query with its topic line
  await r.store.idle();
  assert.deepEqual(ids(await r.store.search({ text, about })), []);
  r.exact('a fine rig indeed', 0.8, 0.6);
  assert.equal((await r.store.search({ text, about: 'a fine rig indeed' })).hits.length, 1, 'the same memory when his own sentence is close');
});

test('one hop: at most two linked neighbours, three quarters of the parent, never a dismissed, deleted or private one', async () => {
  const r = rig();
  const parent = r.put(MONITORS, { sim: 0.5, labels: ['studio'] });
  const add = (m) => r.store.setLink('add', parent.id, m.id);
  const a = r.put('Acoustic foam arrived.', { labels: ['foam'] }), b = r.put('Walnut riser stands.', { labels: ['riser'] }), c = r.put('Balanced cable order.', { labels: ['cable'] });
  const dismissed = r.put('Old turntable.', { labels: ['turntable'] }), gone = r.put('Broken preamp.', { labels: ['preamp'] });
  const secret = r.episode('A private mail conversation recap.', { labels: ['recap'], restricted: true });
  for (const m of [dismissed, gone, secret, a, b]) add(m);
  r.store.setLink('remove', parent.id, dismissed.id);
  r.store.remove(gone.id);
  add(c);
  const got = await r.find('Mackie monitors', { includeEpisodes: true });
  const links = got.hits.filter(h => h.basis === 'link');
  assert.equal(got.hits[0].memory.id, parent.id);
  assert.equal(links.length, 2);
  assert.equal(got.expanded, 2);
  for (const h of links) {
    assert.ok([a.id, b.id, c.id].includes(h.memory.id), h.memory.text);
    assert.equal(h.via, parent.id);
    assert.ok(Math.abs(h.score - 0.75 * got.hits[0].score) < 1e-9);
  }
  assert.ok(!ids(got).some(id => [dismissed.id, gone.id, secret.id].includes(id)));
});

test('past conversations ride along only when plainly about it: two at most, after the facts, only when asked', async () => {
  const r = rig();
  const fact = r.put(MONITORS, { sim: 0.5, labels: ['studio', 'audio'] });
  const eps = ['We planned the studio audio setup.', 'Talked through studio wiring.', 'Compared studio headphones for tracking.'].map(t => r.episode(t, { sim: 0.5, labels: ['studio'] }));
  const weak = r.episode('Briefly mentioned an audio book.', { sim: 0.5, labels: ['reading'] });
  const secret = r.episode('Private studio audio setup recap.', { sim: 0.9, labels: ['studio'], restricted: true });
  const q = 'my studio audio setup';
  const got = await r.find(q, { includeEpisodes: true });
  const rode = got.hits.filter(h => h.memory.kind === 'episode').map(h => h.memory.id);
  assert.equal(rode.length, 2);
  assert.ok(rode.every(id => eps.some(e => e.id === id)));
  assert.equal(got.hits[0].memory.id, fact.id);
  assert.ok(!ids(got).includes(weak.id) && !ids(got).includes(secret.id));
  assert.deepEqual(ids(await r.find(q)).filter(id => id !== fact.id), [], 'none without the flag');
  const only = await r.find(q, { kinds: ['episode'] });
  assert.ok(only.hits.length && only.hits.every(h => h.memory.kind === 'episode'), 'kinds: episode still works');
});

test('a label filter keeps only that topic', async () => {
  const r = rig();
  const m = r.put(MONITORS, { sim: 0.5, labels: ['studio'] });
  r.put(SHELVES, { sim: 0.5, labels: ['desk'] });
  assert.deepEqual(ids(await r.find('setup', { label: '#studio' })), [m.id]);
  assert.deepEqual(ids(await r.find('', { label: 'studio' })), [m.id]);
});

test('replay recall returns only what the open replay window kept', async () => {
  const r = rig();
  r.put(MONITORS, { sim: 0.5, labels: ['studio'] });
  r.store.openScripted('replay');
  const kept = r.put('Ty said the studio door is teal.', { sim: 0.5, source: 'tai-learned', labels: ['door'] }, { by: 'tai', turnRef: 'u1' });
  assert.deepEqual(ids(await r.find('studio', { replay: true })), [kept.id]);
});

test('200 memories with 512-number vectors are searched in under 20 ms (median of 40, after one warm-up)', async () => {
  const r = rig();
  const topics = ['studio', 'garden', 'kitchen', 'travel', 'guitar', 'running', 'reading', 'camera', 'bicycle', 'coffee'];
  for (let i = 0; i < 200; i++) r.put(`Item${i} belongs to ${topics[i % 10]} shelf${i} crate${i * 7}.`, { sim: 0.3 + (i % 40) / 100, source: 'imported', labels: [topics[i % 10], `group${i % 23}`] });
  await r.store.idle(); await r.store.indexWords();
  const q = 'what is on my studio shelf';
  await r.find(q);
  const ms = [];
  for (let i = 0; i < 40; i++) { const got = await r.store.search({ text: q, about: q, limit: 8 }); assert.ok(got.hits.length); ms.push(got.ms); }
  ms.sort((a, b) => a - b);
  assert.ok(ms[20] < 20, `median ${ms[20]} ms`);
});
