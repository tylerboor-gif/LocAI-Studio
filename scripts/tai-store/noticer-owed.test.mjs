// v6.8.8.6 session 2B (Gate A2 item 5): only something owed is an open loop. Ty's Today listed "Ty is in a long-term
// commitment." as his to do, because a fact filed under the commitment category became a loop. The noticer now answers, as a
// typed field, whether an action is owed; the memory store keeps it. $0; scripted decisions; real temp store; fixed clock.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { judgeProposal, noticeSession, NOTICE_SCHEMA } from './noticer.mjs';
import { createMemoryStore, MIGRATIONS } from './memory.mjs';

const SAID = 'I promised I would send the invoice by Friday, and I am in a long term commitment to this work.';
const turn = { id: 'u1', text: SAID };
const base = { keep: true, category: 'commitment', kind: 'fact', subject: 'invoice' };
const NOW = Date.UTC(2026, 10, 5, 12, 0, 0);

test('v6886.s2b.a2.noticer_schema_has_a_typed_boolean_owed_field (OLD: no field, so the category alone decided)', () => {
  const f = NOTICE_SCHEMA.fields.find(x => x.name === 'owed');
  assert.ok(f, 'the schema asks the model whether an action is owed');
  assert.equal(f.kind, 'boolean', 'typed boolean, not a phrase list');
  assert.match(f.description, /owe/i);
});

test('v6886.s2b.a2.judgeProposal_keeps_owed_true_and_false_and_a_missing_answer_is_false', () => {
  const owed = judgeProposal(turn, { ...base, text: 'Ty will send the invoice by Friday.', owed: true });
  assert.ok(owed.keep, JSON.stringify(owed)); assert.equal(owed.keep.owed, true, 'an owed action is kept as owed');
  const fact = judgeProposal(turn, { ...base, text: 'Ty is in a long term commitment to this work.', owed: false });
  assert.ok(fact.keep, JSON.stringify(fact)); assert.equal(fact.keep.owed, false, 'a fact about him is not owed');
  const missing = judgeProposal(turn, { ...base, text: 'Ty will send the invoice by Friday.' });
  assert.equal(missing.keep.owed, false, 'no answer is never read as owed');
  for (const odd of ['true', 1, 'yes', null]) assert.equal(judgeProposal(turn, { ...base, text: 'Ty will send the invoice by Friday.', owed: odd }).keep.owed, false, `a non-boolean ${JSON.stringify(odd)} is not owed`);
});

test('v6886.s2b.a2.noticer_stores_owed_on_the_memory (real store)', async () => {
  const store = createMemoryStore({ dir: mkdtempSync(join(tmpdir(), 'owed-notice-')), now: () => NOW });
  const turns = [{ id: 'u1', role: 'user', text: SAID }, { id: 'a1', role: 'assistant', text: 'Okay.' }];
  const decide = async () => ({ values: { ...base, text: 'Ty will send the invoice by Friday.', owed: true } });
  const report = await noticeSession({ sessionId: 's1', mode: 'qwen-apple', startedAt: 1, turns }, { decide, store, now: () => NOW });
  assert.equal(report.refused.length, 0, JSON.stringify(report));
  const m = store.list({ limit: 10 }).find(x => x.category === 'commitment');
  assert.ok(m, 'the commitment memory was stored');
  assert.equal(m.owed, true, 'the noticer stored owed true (OLD: no owed, so it read as a loop by category alone)');
  const store2 = createMemoryStore({ dir: mkdtempSync(join(tmpdir(), 'owed-notice-')), now: () => NOW });
  const decide2 = async () => ({ values: { ...base, text: 'Ty is in a long term commitment to this work.', owed: false } });
  await noticeSession({ sessionId: 's2', mode: 'qwen-apple', startedAt: 1, turns }, { decide: decide2, store: store2, now: () => NOW });
  assert.equal(store2.list({ limit: 10 }).find(x => x.category === 'commitment').owed, false, 'a fact is stored as not owed');
  store.close(); store2.close();
});

test('v6886.s2b.a2.memory_put_get_round_trips_owed_true_false_null', () => {
  const store = createMemoryStore({ dir: mkdtempSync(join(tmpdir(), 'owed-rt-')), now: () => NOW });
  const mk = (text, owed) => store.put({ text, kind: 'fact', source: 'owner', sourceRefs: [], category: 'commitment', ...(owed === undefined ? {} : { owed }) }, { by: 'owner' }).memory;
  const t = mk('Ty will send the invoice by Friday.', true), f = mk('Ty is in a long term commitment to this work.', false), n = mk('Ty keeps the synth on the left shelf.');
  assert.equal(store.get(t.id).owed, true); assert.equal(store.get(f.id).owed, false); assert.equal(store.get(n.id).owed, null, 'not judged reads null');
  const bad = mk('Ty keeps the spare cables in the cobalt drawer.', 'true');
  assert.equal(store.get(bad.id).owed, null, 'a non-boolean owed is not stored as owed');
  store.close();
});

test('v6886.s2b.a2.migration_adds_owed_to_an_existing_database_and_older_rows_read_null', () => {
  const dir = mkdtempSync(join(tmpdir(), 'owed-mig-'));
  const s = createMemoryStore({ dir, now: () => NOW });
  const old = s.put({ text: 'Ty is in a long term commitment to this work.', kind: 'fact', source: 'owner', sourceRefs: [], category: 'commitment', owed: true }, { by: 'owner' }).memory;
  const path = s.path; s.close();
  // Put the database back as an older build left it: no owed column, at the version before the migration that adds it (rule 19,
  // v6.8.8.11 s4: it was the last migration; labels and links came after it).
  const OWED_AT = MIGRATIONS.findIndex(m => /'owed', 'INTEGER'/.test(String(m)));
  assert.ok(OWED_AT > 0);
  const db = new DatabaseSync(path); db.exec('ALTER TABLE memories DROP COLUMN owed'); db.exec(`PRAGMA user_version = ${OWED_AT}`);
  assert.ok(!db.prepare('PRAGMA table_info(memories)').all().some(c => c.name === 'owed'), 'the older database has no owed column');
  db.close();
  const again = createMemoryStore({ dir, now: () => NOW });
  assert.equal(again.get(old.id).owed, null, 'a memory from before this build reads null (not judged), so it is never an open loop');
  const fresh = again.put({ text: 'Ty will send the invoice by Friday.', kind: 'fact', source: 'owner', sourceRefs: [], category: 'commitment', owed: true }, { by: 'owner' }).memory;
  assert.equal(again.get(fresh.id).owed, true, 'and a new one can carry owed');
  again.close();
  const check = new DatabaseSync(path);
  assert.ok(check.prepare('PRAGMA table_info(memories)').all().some(c => c.name === 'owed'), 'the migration added the column');
  assert.equal(Number(check.prepare('PRAGMA user_version').get().user_version), MIGRATIONS.length);
  check.close();
});

test('v6886.s2b.a2.sleep_snapshot_carries_owed', () => {
  const store = createMemoryStore({ dir: mkdtempSync(join(tmpdir(), 'owed-snap-')), now: () => NOW });
  const m = store.put({ text: 'Ty will send the invoice by Friday.', kind: 'fact', source: 'owner', sourceRefs: [], category: 'commitment', owed: true }, { by: 'owner' }).memory;
  const r = store.sleepRetire(m.id, { by: 'sleep', reason: 'test', changedAt: NOW });
  const snap = r?.snapshot ?? r;
  assert.ok(snap, `sleepRetire returns a snapshot: ${JSON.stringify(r)?.slice(0, 200)}`);
  assert.ok(Object.hasOwn(snap, 'owed'), 'owed is one of the snapshot columns'); assert.equal(snap.owed, 1, 'the snapshot holds the column, so an Undo restores it');
  store.close();
});
