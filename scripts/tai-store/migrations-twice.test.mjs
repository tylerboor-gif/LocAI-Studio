// v6.8.8.3 corrective G1: every memory-store migration can run twice on the same database (a test rolls user_version back
// to re-run one, and an interrupted run can leave a column behind). Real temp stores and in-memory databases. $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createMemoryStore, MIGRATIONS, migrateToTy } from './memory.mjs';

const dir = () => mkdtempSync(join(tmpdir(), 'mig-twice-'));
const version = (db) => Number(db.prepare('PRAGMA user_version').get().user_version);

test('migrateToTy sits in MIGRATIONS by reference', () => {
  assert.ok(MIGRATIONS.length > 1);
  assert.ok(MIGRATIONS.indexOf(migrateToTy) >= 0);
});

test('a store reopens without throwing at every rolled-back version, and ends at the newest', () => {
  const d = dir();
  const s = createMemoryStore({ dir: d });
  s.put({ text: 'Ty keeps the synth on the left shelf.', kind: 'fact', source: 'owner', sourceRefs: [] }, { by: 'owner' });
  const path = s.path; s.close();
  for (let i = 0; i < MIGRATIONS.length; i++) {
    const db = new DatabaseSync(path); db.exec(`PRAGMA user_version = ${i}`); db.close();
    const again = createMemoryStore({ dir: d });
    assert.equal(again.list ? again.list().length >= 1 : true, true, `reopened at ${i}`);
    again.close();
    const check = new DatabaseSync(path);
    assert.equal(version(check), MIGRATIONS.length, `user_version after re-running from ${i}`);
    check.close();
  }
});

test('each migration runs twice on a fresh database inside a transaction', () => {
  for (let i = 0; i < MIGRATIONS.length; i++) {
    const db = new DatabaseSync(':memory:');
    for (let j = 0; j < i; j++) MIGRATIONS[j](db);
    for (let run = 1; run <= 2; run++) {
      db.exec('BEGIN');
      try { MIGRATIONS[i](db); db.exec('COMMIT'); }
      catch (e) { db.exec('ROLLBACK'); assert.fail(`migration ${i}, run ${run}: ${e.message}`); }
    }
    // and the rest still apply on top
    for (let j = i + 1; j < MIGRATIONS.length; j++) MIGRATIONS[j](db);
    db.close();
  }
});

test('a second run of migration 1 does not lift a memory whose tier was set back to known', () => {
  const d = dir();
  const s = createMemoryStore({ dir: d });
  const id = s.put({ text: 'Ty prefers oak for the shelf.', kind: 'fact', source: 'owner', sourceRefs: [] }, { by: 'owner' }).memory.id;
  const path = s.path; s.close();
  let db = new DatabaseSync(path);
  assert.equal(db.prepare('SELECT tier FROM memories WHERE id = ?').get(id).tier, 'core');
  db.prepare("UPDATE memories SET tier = 'known' WHERE id = ?").run(id);
  db.exec('PRAGMA user_version = 1'); db.close();
  const again = createMemoryStore({ dir: d }); again.close();
  db = new DatabaseSync(path);
  assert.equal(db.prepare('SELECT tier FROM memories WHERE id = ?').get(id).tier, 'known', 'reopening at version 1 left the tier alone');
  MIGRATIONS[1](db);
  assert.equal(db.prepare('SELECT tier FROM memories WHERE id = ?').get(id).tier, 'known', 'a direct second run left it alone too');
  db.close();
});
