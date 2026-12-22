// v6.8.8.11 session 4 (Gate A) — labels, links, the word index and the Briefing Card: nothing is lost on upgrade, a
// delete is a delete, and what Ty chose stays his. Real temp stores, a stand-in embedder and tagger. $0, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { DatabaseSync } from 'node:sqlite';
import { createMemoryStore, MIGRATIONS, NOTICED_TTL_MS } from './memory.mjs';
import { normalizeLabels, extractFallbackLabels } from './memoryTags.mjs';
import { noticeSession, saveEpisode } from './noticer.mjs';
import { planConsolidation } from './sleep.mjs';
// Named once: v6862-verification holds that only capabilities/verifiedMemory.ts writes this source out in a put.
const VERIFIED = 'tai-verified';

const dir = () => mkdtempSync(join(tmpdir(), 'mem-tags-'));
let clock = 1_800_000_000_000;
const make = (d = dir(), opts = {}) => createMemoryStore({ dir: d, now: () => clock, isVerifiedActivity: () => true, ...opts });
const embedder = {
  embed: async (s) => ({ vectors: s.map(() => [1, 0, 0]), model: 'apple-nl/test' }),
  contentWords: async (s) => ({ words: s.map(t => (t.toLowerCase().match(/[a-z]+/g) ?? []).filter(w => w.length > 3)), tagger: 'stand-in' }),
};
const own = (s, text, m = {}) => s.put({ text, kind: 'fact', source: 'owner', ...m }, { by: 'owner' }).memory;
const tai = (s, text, m = {}) => s.put({ text, kind: 'fact', source: 'tai-learned', ...m }, { by: 'tai', turnRef: 'u1' }).memory;
const noticed = (s, text, m = {}) => s.put({ text, kind: 'fact', source: 'tai-noticed', category: 'about-you', ...m }, { by: 'noticer' }).memory;
const sql = (path, f) => { const db = new DatabaseSync(path); try { return f(db); } finally { db.close(); } };
const match = (path, word) => sql(path, db => db.prepare('SELECT memory_id FROM memories_fts WHERE memories_fts MATCH ?').all(`"${word}"`).map(r => r.memory_id));
const inBlocks = (path, word) => sql(path, db => db.prepare('SELECT block FROM memories_fts_data').all().some(r => Buffer.from(r.block ?? []).includes(word)));
const linkRows = (path) => sql(path, db => db.prepare('SELECT * FROM memory_links ORDER BY from_id, to_id').all().map(r => ({ ...r })));
const related = (s, id) => s.get(id).relatedIds;
const zero = { labelled: 0, merged: 0, links: 0 };

test('labels are written one way: no #, lower case, hyphens, no grammar or names, once each, at most five', () => {
  assert.deepEqual(normalizeLabels(['#Studio', 'studio', 'Park RDU', 'the', 'Ty', 'TIA', 'owner', 'boss', 'x', 'a'.repeat(40)]), ['studio', 'park-rdu', 'a'.repeat(32)]);
  assert.deepEqual(normalizeLabels('Studio, #audio; gear'), ['studio', 'audio', 'gear']);
  assert.equal(normalizeLabels(['one1', 'two2', 'three', 'four', 'five', 'six']).length, 5);
});

test('a memory nobody labelled gets two to four topic words, a name of several words kept whole', () => {
  const got = extractFallbackLabels({ text: 'Ty said on Tuesday that he mixes drum tracks in Logic Pro.' });
  assert.ok(got.length >= 2 && got.length <= 4, got.join());
  assert.ok(got.includes('logic-pro'), got.join());
  for (const bad of ['ty', 'said', 'tuesday']) assert.ok(!got.includes(bad), got.join());
});

test('upgrading a store from the build before loses nothing and indexes and labels every live memory, once', () => {
  const d = dir(), s = make(d);
  own(s, 'My monitors are Mackie speakers in the studio.');
  tai(s, 'Ty said: the drum kit lives in the garage.');
  s.put({ text: 'Imported recipe for sourdough bread.', kind: 'note', source: 'imported' }, { by: 'import' });
  noticed(s, 'Ty is planning a cycling trip to Vermont.');
  s.put({ text: 'Saved the invoice template to Apple Notes.', kind: 'event', source: VERIFIED, sourceRefs: ['activity:a1'] }, { by: 'verifier' });
  s.put({ text: 'We compared two microphone preamps.', kind: 'episode', source: 'tai-noticed', sourceRefs: ['transcript:t1'] }, { by: 'noticer' });
  s.handoverPut({ by: 'owner-edit', writtenAt: clock, sections: { about: [{ text: 'Keeps the studio tidy.', pinned: true }], inProgress: [], lately: [] } });
  const path = s.path; s.close();
  sql(path, db => {
    db.exec('DROP TABLE memories_fts; DROP TABLE memory_links;');
    for (const c of ['labels', 'labels_locked', 'pinned_to_briefing']) db.exec(`ALTER TABLE memories DROP COLUMN ${c}`);
    db.exec(`PRAGMA user_version = ${MIGRATIONS.length - 1}`);
  });
  const snap = () => sql(path, db => ({ memories: db.prepare('SELECT * FROM memories ORDER BY id').all().map(r => ({ ...r })), learned: db.prepare('SELECT * FROM learned ORDER BY id').all().map(r => ({ ...r })) }));
  const before = snap();
  const again = make(d), note = again.handoverGet(); again.close();
  const after = snap();
  assert.deepEqual(after.learned, before.learned);
  assert.equal(after.memories.length, before.memories.length);
  before.memories.forEach((old, i) => { for (const k of Object.keys(old)) assert.deepEqual(after.memories[i][k], old[k], `${old.source} ${k}`); });
  assert.equal(note.sections.about[0].text, 'Keeps the studio tidy.');
  const indexed = sql(path, db => db.prepare('SELECT memory_id FROM memories_fts ORDER BY memory_id').all().map(r => r.memory_id));
  const live = after.memories.filter(m => m.kind !== 'handover');
  assert.deepEqual(indexed, live.map(m => m.id));
  for (const m of live) assert.ok(JSON.parse(m.labels).length, m.text);
  const all = () => ({ ...snap(), fts: sql(path, db => db.prepare('SELECT * FROM memories_fts ORDER BY memory_id').all().map(r => ({ ...r }))), links: linkRows(path) });
  const first = all(); make(d).close();
  assert.deepEqual(all(), first, 'a second opening changes nothing');
});

test('rows an older LocAI wrote, blanked or added meanwhile are matched by the word index at the next opening', () => {
  const d = dir(), s = make(d);
  const a = own(s, 'The kettle is copper.'), b = own(s, 'The zorvex lives in the hall.');
  const path = s.path; s.close();
  sql(path, db => {
    db.prepare('UPDATE memories SET text = ? WHERE id = ?').run('The kettle is enamel.', a.id);
    db.prepare("UPDATE memories SET text = '', deleted_at = ? WHERE id = ?").run(clock, b.id);
    db.prepare("INSERT INTO memories (id, text, kind, source, created_at, updated_at) VALUES ('mem-older1', 'A walnut bench.', 'fact', 'owner', ?, ?)").run(clock, clock);
  });
  make(d).close();
  assert.deepEqual(match(path, 'enamel'), [a.id]);
  assert.deepEqual(match(path, 'copper'), [], 'and labels made from the old words went with them');
  assert.deepEqual(match(path, 'walnut'), ['mem-older1']);
  assert.deepEqual(match(path, 'zorvex'), []);
});

test('the word index follows put, update, sleep rewrite, sleep restore and his own labels', () => {
  const s = make();
  const m = own(s, 'The kettle is copper.');
  assert.deepEqual(match(s.path, 'copper'), [m.id]);
  s.update(m.id, { text: 'The kettle is enamel.' });
  assert.deepEqual([match(s.path, 'enamel'), match(s.path, 'copper')], [[m.id], []]);
  const snapshot = s.sleepRewrite(m.id, 'The kettle is porcelain.', { reason: 'merged' });
  assert.deepEqual([match(s.path, 'porcelain'), match(s.path, 'enamel')], [[m.id], []]);
  s.sleepRestore(snapshot);
  assert.deepEqual([match(s.path, 'enamel'), match(s.path, 'porcelain')], [[m.id], []]);
  s.setLabels(m.id, ['breakfast']);
  assert.deepEqual(match(s.path, 'breakfast'), [m.id]);
  s.close();
});

// ── Delete means delete ────────────────────────────────────────────────────────────────────────────────────────────
const WAYS = {
  remove: { put: own, go: (s, m) => s.remove(m.id) },
  supersede: { put: own, go: (s) => own(s, 'The gadget moved up to the loft.', { subject: 'gizmo name' }) },
  correct: { put: noticed, go: (s, m) => s.correct(m.id, { replacement: 'it is a plain gadget' }) },
  sleepRetire: { put: own, go: (s, m) => s.sleepRetire(m.id, { reason: 'outdated' }) },
  expire: { put: noticed, go: (s) => { clock += NOTICED_TTL_MS + 1; s.expire(); } },
  forgetNoticed: { put: noticed, go: (s) => s.forgetNoticed() },
};
for (const [way, { put, go }] of Object.entries(WAYS)) {
  test(`delete means delete: after ${way} the old words are in no index, tag, label, link or recall`, async () => {
    const s = make(dir(), { embedder });
    const m = put(s, 'Ty has a gizmo called Zorvex.', { subject: 'gizmo name' });
    const other = own(s, 'Spare batteries sit beside the printer.');
    s.setLabels(other.id, ['gizmo', 'zorvex']);
    s.setLink('add', m.id, other.id);
    await s.idle(); await s.indexWords();
    assert.ok(match(s.path, 'zorvex').includes(m.id) && inBlocks(s.path, 'zorvex'), 'the word was there to begin with');
    assert.ok(sql(s.path, db => db.prepare('SELECT own FROM words WHERE memory_id = ?').get(m.id))?.own.includes('zorvex'));
    s.setLabels(other.id, ['batteries']);   // the only other holder of the word lets go of it
    go(s, m); await s.idle();
    assert.equal(s.get(m.id).deletedAt > 0, true);
    assert.deepEqual(match(s.path, 'zorvex'), []);
    assert.equal(inBlocks(s.path, 'zorvex'), false, 'no block of the word index holds it');
    assert.ok(!sql(s.path, db => JSON.stringify(db.prepare('SELECT own, frame FROM words').all())).includes('zorvex'));
    assert.deepEqual(s.get(m.id).labels, []);
    assert.ok(!linkRows(s.path).some(l => l.from_id === m.id || l.to_id === m.id));
    assert.deepEqual((await s.search({ text: 'zorvex', includeEpisodes: true })).hits.filter(h => /zorvex/i.test(JSON.stringify(h.memory))), []);
    for (const x of s.list()) assert.ok(!x.relatedIds.includes(m.id));
    s.close();
  });
}

test('removing also takes the words out of the learned log, the journal, the note and the card', () => {
  const s = make();
  const text = 'Ty has a gizmo called Zorvex.';
  const m = tai(s, text);
  s.setPinned(m.id, true);
  s.briefingPut({ sections: { core: [{ key: `memory:${m.id}`, text, pinned: true }] } });
  s.handoverPut({ by: 'template', writtenAt: clock, sections: { about: [{ text }, { text: 'His own pinned line.', pinned: true }], inProgress: [], lately: [] } });
  s.remove(m.id);
  assert.ok(!/zorvex/i.test(JSON.stringify(s.learnedLog(100))));
  assert.ok(existsSync(s.jsonlPath));
  assert.ok(!/zorvex/i.test(readFileSync(s.jsonlPath, 'utf8')));
  assert.deepEqual(s.handoverGet().sections.about.map(l => l.text), ['His own pinned line.']);
  assert.ok(!/zorvex/i.test(JSON.stringify(s.briefingGet())));
  s.close();
});

// ── His labels, and tidying ────────────────────────────────────────────────────────────────────────────────────────
test('sleep merges plural and singular labels onto the spelling he chose, never changes his, and settles', () => {
  const s = make();
  const a = tai(s, 'The screen is calibrated.', { labels: ['monitor'] });
  const b = tai(s, 'A second display arrived.', { labels: ['monitor'] });
  const c = tai(s, 'Glare is a nuisance at noon.', { labels: ['monitors'] });
  const his = own(s, 'Oak for the counter top.');
  s.setLabels(his.id, ['desks']);
  const d = tai(s, 'Sanding happens outdoors.', { labels: ['desk'] });
  const e = tai(s, 'Varnish dries overnight.', { labels: ['desk'] });
  assert.ok(s.sleepTidy().merged > 0);
  for (const x of [a, b, c]) assert.deepEqual(s.get(x.id).labels, ['monitor']);
  for (const x of [d, e, his]) assert.deepEqual(s.get(x.id).labels, ['desks']);
  assert.equal(s.get(his.id).labelsLocked, true);
  assert.equal(s.get(a.id).labelsLocked, false);
  assert.deepEqual(s.sleepTidy(), zero);
  s.close();
});

// ── Links ──────────────────────────────────────────────────────────────────────────────────────────────────────────
const PAIR = ['alpha', 'beta'];
const SENTENCES = ['Copper kettle whistles.', 'Walnut bench wobbles.', 'Harbour ferry departs.', 'Violin strings snapped.', 'Garden hose leaks.', 'Telescope mirror fogged.', 'Bakery opens early.', 'Canoe paddle splintered.'];

test('a new memory is linked to those sharing two topics, at most three of LocAI’s own', () => {
  const s = make();
  const all = SENTENCES.slice(0, 5).map(t => tai(s, t, { labels: PAIR }));
  assert.equal(related(s, all[4].id).length, 3);
  assert.equal(related(s, all[1].id).includes(all[0].id), true);
  s.close();
});

test('adding or confirming locks a link; a pair he takes apart is never joined again', () => {
  const s = make();
  const a = tai(s, SENTENCES[0], { labels: PAIR }), b = tai(s, SENTENCES[1], { labels: PAIR });
  const c = tai(s, SENTENCES[2], { labels: ['gamma'] });
  const row = (x, y) => linkRows(s.path).find(l => [l.from_id, l.to_id].sort().join() === [x.id, y.id].sort().join());
  assert.equal(row(a, b).locked, 0);
  s.setLink('confirm', a.id, b.id);
  assert.equal(row(a, b).locked, 1);
  s.setLink('add', a.id, c.id);
  assert.equal(row(a, c).locked, 1);
  s.setLink('remove', a.id, b.id);
  assert.equal(row(a, b).kind, 'dismissed');
  s.setLabels(a.id, PAIR); s.setLabels(b.id, PAIR); tai(s, SENTENCES[3], { labels: PAIR }); s.sleepTidy();
  assert.equal(row(a, b).kind, 'dismissed');
  assert.ok(!related(s, a.id).includes(b.id) && !related(s, b.id).includes(a.id));
  s.close();
});

test('get and list name the links he made or confirmed, both ways round, and never a pair he took apart', () => {
  const s = make();
  const a = tai(s, SENTENCES[0], { labels: PAIR }), b = tai(s, SENTENCES[1], { labels: PAIR }), c = tai(s, SENTENCES[2], { labels: ['gamma'] });
  const listed = (id) => s.list().find(m => m.id === id).confirmedIds ?? [];
  const both = (x, want) => { assert.deepEqual(s.get(x.id).confirmedIds ?? [], want); assert.deepEqual(listed(x.id), want); };
  assert.ok(related(s, a.id).includes(b.id), 'LocAI linked them');
  both(a, []); both(b, []);
  s.setLink('confirm', a.id, b.id);
  both(a, [b.id]); both(b, [a.id]);
  s.setLink('add', c.id, a.id);
  both(a, [b.id, c.id].sort()); both(c, [a.id]);
  s.setLink('remove', a.id, b.id);
  both(a, [c.id]); both(b, []);
  s.close();
});

test('at six links his own replaces one of LocAI’s, and is refused when all six are his', () => {
  const s = make();
  const hub = tai(s, SENTENCES[0], { labels: PAIR }), auto = tai(s, SENTENCES[1], { labels: PAIR });
  const others = SENTENCES.slice(2).concat('Lighthouse lamp flickers.').map((t, i) => tai(s, t, { labels: [`solo${i}`] }));
  for (const o of others.slice(0, 5)) s.setLink('add', hub.id, o.id);
  assert.equal(related(s, hub.id).length, 6);
  s.setLink('add', hub.id, others[5].id);
  assert.equal(related(s, hub.id).length, 6);
  assert.ok(!related(s, hub.id).includes(auto.id) && related(s, hub.id).includes(others[5].id));
  assert.throws(() => s.setLink('add', hub.id, others[6].id), /at most 6/);
  s.close();
});

test('LocAI’s own verified records are never auto-linked', () => {
  const s = make();
  tai(s, SENTENCES[0], { labels: PAIR });
  const v = s.put({ text: SENTENCES[1], kind: 'event', source: VERIFIED, sourceRefs: ['activity:a1'], labels: PAIR }, { by: 'verifier' }).memory;
  s.sleepTidy();
  assert.deepEqual(related(s, v.id), []);
  s.close();
});

// ── Curation survives ──────────────────────────────────────────────────────────────────────────────────────────────
const curated = (s) => {
  const z = own(s, SENTENCES[1]);
  const a = own(s, 'The gizmo is kept in the hall.', { subject: 'gizmo place' });
  s.setLabels(a.id, ['hallway']); s.setPinned(a.id, true); s.setLink('add', a.id, z.id);
  return { a, z };
};

test('a memory that takes another’s place carries his labels, pin and locked links', () => {
  const s = make(), { a, z } = curated(s);
  const b = own(s, 'Now it rests up in the loft.', { subject: 'gizmo place' });
  assert.ok(s.get(a.id).deletedAt);
  const got = s.get(b.id);
  assert.deepEqual([got.labels, got.labelsLocked, got.pinnedToBriefing], [['hallway'], true, true]);
  assert.ok(got.relatedIds.includes(z.id));
  s.close();
});

test('a sleep retirement undone brings labels, pin and links back, and an older snapshot still restores', () => {
  const s = make(), { a, z } = curated(s);
  s.sleepRestore(s.sleepRetire(a.id, { reason: 'outdated' }));
  let got = s.get(a.id);
  assert.deepEqual([got.labels, got.labelsLocked, got.pinnedToBriefing], [['hallway'], true, true]);
  assert.ok(got.relatedIds.includes(z.id));
  const old = s.sleepRetire(a.id, { reason: 'outdated' });
  for (const k of ['labels', 'labels_locked', 'pinned_to_briefing', 'links']) delete old[k];
  assert.equal(s.sleepRestore(old).restored, true);
  got = s.get(a.id);
  assert.equal(got.text, 'The gizmo is kept in the hall.');
  assert.ok(got.labels.length && !got.deletedAt);
  s.close();
});

test('a pinned noticed memory does not fade', () => {
  const s = make();
  const kept = noticed(s, SENTENCES[0]), gone = noticed(s, SENTENCES[1]);
  s.setPinned(kept.id, true);
  clock += NOTICED_TTL_MS + 1; s.expire();
  assert.ok(!s.get(kept.id).deletedAt);
  assert.ok(s.get(gone.id).deletedAt);
  s.close();
});

test('sleep plans no step that would change a pinned memory', () => {
  const m = (id, extra) => ({ id, text: 'Ty keeps the synth on the left shelf.', kind: 'fact', source: 'tai-noticed', tier: 'known', category: 'about-you', subject: 'synth shelf', createdAt: clock, sourceRefs: [], ...extra });
  const memories = [m('pinned', { pinnedToBriefing: true }), m('copy', { createdAt: clock + 1 })];
  assert.ok(planConsolidation({ memories: memories.map(x => ({ ...x, pinnedToBriefing: false })), scriptedWindows: [] }).length);
  const steps = planConsolidation({ memories, scriptedWindows: [{ startedAt: clock - 1, endedAt: clock }] });
  assert.ok(steps.every(x => x.memoryId !== 'pinned' && x.otherId !== 'pinned'), JSON.stringify(steps));
});

// ── The Briefing Card ──────────────────────────────────────────────────────────────────────────────────────────────
test('the card puts a pinned memory first and holds nothing private, explicit-only or LocAI’s own record', () => {
  const s = make();
  own(s, 'He likes working early.');
  const pinned = own(s, 'The studio door is painted teal.');
  own(s, 'He edits video on Sundays.');
  s.setPinned(pinned.id, true);
  own(s, 'He takes medication for asthma, marker qqhealth.');
  own(s, 'His salary is $90000, marker qqmoney.');
  own(s, 'My brother said the roof leaks, marker qqperson.');
  own(s, 'Garage code note qqmail.', { sourceRefs: ['mail:42'] });
  s.put({ text: 'Recap of the private thread qqrestricted.', kind: 'episode', source: 'tai-noticed', sourceRefs: ['transcript:r', 'restricted:session'] }, { by: 'noticer' });
  s.put({ text: 'Saved the file qqverified to Notes.', kind: 'event', source: VERIFIED, sourceRefs: ['activity:a1'] }, { by: 'verifier' });
  const card = s.briefingGet();
  assert.equal(card.sections.core[0].text, 'The studio door is painted teal.');
  assert.ok(!/qq/.test(JSON.stringify(card)), JSON.stringify(card));
  assert.deepEqual(s.briefingGet(), card, 'nothing changed, the card is identical');
  s.close();
});

test('a card line he pinned or edited stays word for word through new memories and sleep, until its memory is deleted', () => {
  const s = make();
  const m = own(s, 'The studio door is painted teal.');
  s.briefingPut({ sections: { core: [{ key: `memory:${m.id}`, text: 'Teal door, my words.', edited: true }, { text: 'Always call before noon.', pinned: true }] } });
  for (const t of SENTENCES) own(s, t);
  s.sleepTidy();
  s.sleepRewrite(m.id, 'The studio door is painted navy.', { reason: 'merged' });
  let texts = s.briefingGet().sections.core.map(l => l.text);
  assert.ok(texts.includes('Teal door, my words.') && texts.includes('Always call before noon.'), texts.join(' | '));
  s.remove(m.id);
  texts = s.briefingGet().sections.core.map(l => l.text);
  assert.ok(!texts.includes('Teal door, my words.') && texts.includes('Always call before noon.'), texts.join(' | '));
  s.close();
});

// ── The noticer ────────────────────────────────────────────────────────────────────────────────────────────────────
test('the model’s labels reach the store from a noticed fact and an episode; an explicit-only one is dropped', async () => {
  const puts = [];
  const store = { put: (m) => { puts.push(m); return { memory: { id: `m${puts.length}` }, duplicate: false }; } };
  const said = 'I prefer recording vocals in the studio with the blue lamp on.';
  const session = { sessionId: 's1', mode: 'qwen-apple', startedAt: 1, turns: [{ id: 'u1', role: 'user', text: said }, { id: 'a1', role: 'assistant', text: 'Noted, the blue lamp goes on for vocals.' }] };
  await noticeSession(session, { store, decide: async () => ({ values: { keep: true, text: 'Ty prefers recording vocals in the studio with the blue lamp on.', kind: 'preference', category: 'preference', subject: 'vocals', labels: 'studio, vocals, therapy' } }) });
  await saveEpisode(session, { store, decide: async () => ({ values: { summary: 'Ty talked about recording vocals in the studio.', title: 'Vocals', labels: '#Studio, therapy, recording' } }) });
  assert.deepEqual(puts.map(p => p.labels), [['studio', 'vocals'], ['studio', 'recording']]);
});

// ── Routes ─────────────────────────────────────────────────────────────────────────────────────────────────────────
async function call(s, route, body) {
  const req = Object.assign(Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []), { method: body ? 'POST' : 'GET', headers: { host: '127.0.0.1', 'x-locai-client': 'locai-app' } });
  let out; await s.handle(new URL(`http://127.0.0.1/tai/memory/${route}`), req, (status, json) => { out = { status, json }; });
  return out;
}

test('the labels, links, pin and briefing routes work, and list and export carry what they set', async () => {
  const s = make();
  const a = own(s, SENTENCES[0]), b = own(s, SENTENCES[1]);
  assert.deepEqual((await call(s, 'labels', { id: a.id, labels: ['#Tea Time'] })).json.memory.labels, ['tea-time']);
  assert.equal((await call(s, 'links', { action: 'add', fromId: a.id, toId: b.id })).json.linked, true);
  assert.equal((await call(s, 'links', { action: 'confirm', fromId: a.id, toId: b.id })).status, 200);
  assert.equal((await call(s, 'links', { action: 'break', fromId: a.id, toId: b.id })).status, 422);
  assert.equal((await call(s, 'pin', { id: a.id, pinned: true })).json.memory.pinnedToBriefing, true);
  const card = (await call(s, 'briefing', { briefing: { sections: { core: [{ text: 'Always call before noon.', pinned: true }] } } })).json.briefing;
  assert.equal(card.sections.core[0].text, 'Always call before noon.');
  assert.deepEqual((await call(s, 'briefing')).json.briefing, card);
  const row = (await call(s, 'list')).json.memories.find(m => m.id === a.id);
  assert.deepEqual([row.labels, row.labelsLocked, row.pinnedToBriefing, row.relatedIds], [['tea-time'], true, true, [b.id]]);
  const out = (await call(s, 'export')).json;
  assert.equal(out.links.length, 1);
  assert.equal(out.links[0].locked, true);
  assert.equal(out.briefing.schema, 'locai-tai-briefing/1');
  assert.deepEqual(out.memories.find(m => m.id === a.id).relatedIds, [b.id]);
  assert.equal((await call(s, 'links', { action: 'remove', fromId: a.id, toId: b.id })).json.linked, false);
  s.close();
});
