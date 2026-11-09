// v6.8.6.5 Gate 2 — one identity for every source, and migrations that keep a recoverable prior copy. Synthetic fixtures
// only ($0, no network): a repeated migration, an interrupted migration, duplicate content under different permissions,
// an unavailable old source and a policy change, each with an explicit outcome.
import '../support/setup';
import { strict as assert } from 'node:assert';
import {
  canonicalText, contentDigest, derivedRevision, inheritPermission, legacyRevision, originalRevision, retrievable, revisionRef,
  revoke, sourceKey, vectorSpaceKey, vectorUsable, withPolicy, OPEN_PERMISSION, type SourcePermission, type VectorSpace,
} from '../../src/utils/knowing/sourceIdentity';
import { backupKey, discardBackups, progressKey, rollbackMigration, runMigration, type MigrationStore } from '../../src/utils/knowing/migration';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const MAIL_LOCAL: SourcePermission = { offDevice: 'blocked', restrictions: ['local-only', 'untrusted-text'], policyRevision: 'mail-read@1', reason: 'Mail stays on this Mac.' };

/** A fake key-value store whose writes can be made to fail after N successes (an interrupted run). */
function fakeStore(seed: Record<string, string> = {}) {
  const data = new Map(Object.entries(seed));
  let failAfter = Infinity, writes = 0;
  const store: MigrationStore = {
    get: async k => data.get(k),
    put: async (k, v) => { if (writes >= failAfter) throw new Error('disk went away'); writes++; data.set(k, v); },
    delete: async k => { data.delete(k); },
  };
  return { store, data, failAfter: (n: number) => { failAfter = writes + n; }, heal: () => { failAfter = Infinity; } };
}

await provesAsync({ claim: 'v6865.source_identity', id: 'v6865.g2.canonical_digest_is_untrimmed_and_shared', evidence: 'production-behavior', sourceRef: 'knowing/sourceIdentity canonicalText + contentDigest' }, async () => {
  assert.equal(canonicalText('a\r\nb\rc'), 'a\nb\nc');
  assert.equal(await contentDigest('A\r\nB'), await contentDigest('A\nB'), 'line endings do not change identity');
  assert.equal(await contentDigest('é'), await contentDigest('é'), 'Unicode NFC');
  assert.notEqual(await contentDigest('\nTARGET\n'), await contentDigest('TARGET'), 'surrounding whitespace is content (DOC06): never trimmed');
});

await provesAsync({ claim: 'v6865.source_identity', id: 'v6865.g2.same_bytes_different_permission_stay_separate', evidence: 'production-behavior', sourceRef: 'sourceIdentity.sourceKey / originalRevision' }, async () => {
  const text = 'Dinner with Sam on Friday at 7.';
  const fromNotes = await originalRevision({ sourceId: 'note-1', kind: 'app-memory', text, locationRef: 'mem:/memories/a.md', permission: OPEN_PERMISSION });
  const fromMail = await originalRevision({ sourceId: 'mail-1', kind: 'mail', text, locationRef: 'mail:msg-1', permission: MAIL_LOCAL });
  assert.equal(fromNotes.digest, fromMail.digest, 'identical content');
  assert.notEqual(sourceKey(fromNotes.kind, fromNotes.locationRef, fromNotes.permission), sourceKey(fromMail.kind, fromMail.locationRef, fromMail.permission), 'two governed sources, never merged');
  // Even the same location under two policies is two sources.
  assert.notEqual(sourceKey('mail', 'mail:msg-1', MAIL_LOCAL), sourceKey('mail', 'mail:msg-1', { ...MAIL_LOCAL, policyRevision: 'mail-read@2' }));
  // A summary of both inherits the stricter permission: paraphrase never upgrades it.
  const summary = await derivedRevision({ sourceId: 'sum-1', kind: 'summary', text: 'Sam, Friday 7pm.', locationRef: 'summary:1', parents: [fromNotes, fromMail] });
  assert.equal(summary.permission.offDevice, 'blocked');
  assert.ok(summary.permission.restrictions.includes('local-only'));
  assert.deepEqual(summary.parents, [revisionRef(fromNotes), revisionRef(fromMail)]);
  assert.equal(inheritPermission([OPEN_PERMISSION, OPEN_PERMISSION]).offDevice, 'allowed');
});

await provesAsync({ claim: 'v6865.source_identity', id: 'v6865.g2.legacy_is_unverified_and_unavailable_is_honest', evidence: 'production-behavior', sourceRef: 'sourceIdentity.legacyRevision' }, async () => {
  const legacy = await legacyRevision({ sourceId: 'old-1', kind: 'app-memory', locationRef: 'mem:/memories/old.md', text: 'An old note.' });
  assert.equal(legacy.lifecycle, 'legacy-unverified'); assert.equal(legacy.verified, false);
  assert.deepEqual(legacy.parents, [], 'no invented provenance'); assert.equal(legacy.extractorVersion, null); assert.equal(legacy.permission.policyRevision, '');
  assert.ok(legacy.digest, 'the bytes we hold are hashed');
  const gone = await legacyRevision({ sourceId: 'old-2', kind: 'project-file', locationRef: 'project-source:x', text: null });
  assert.equal(gone.lifecycle, 'unavailable'); assert.equal(gone.digest, '', 'no digest guessed for bytes we do not have');
  assert.equal(retrievable(gone), false); assert.equal(retrievable(legacy), true);
  // A summary of a legacy source is itself unverified.
  assert.equal((await derivedRevision({ sourceId: 's', kind: 'summary', text: 'x', locationRef: 's', parents: [legacy] })).verified, false);
});

await provesAsync({ claim: 'v6865.source_identity', id: 'v6865.g2.policy_change_and_revoke', evidence: 'production-behavior', sourceRef: 'sourceIdentity.withPolicy / revoke / sourceKey' }, async () => {
  const r = await originalRevision({ sourceId: 'rem-1', kind: 'reminders', text: 'Buy milk', locationRef: 'reminders:1', permission: OPEN_PERMISSION });
  const stricter = withPolicy(r, { offDevice: 'blocked', restrictions: ['local-only', 'untrusted-text'], policyRevision: 'reminders-read@2', reason: 'Owner turned off cloud for Reminders.' });
  assert.equal(stricter.digest, r.digest, 'content identity unchanged');
  assert.notEqual(sourceKey(stricter.kind, stricter.locationRef, stricter.permission), sourceKey(r.kind, r.locationRef, r.permission), 'caches keyed by the old governance are not reused');
  assert.equal(stricter.permission.offDevice, 'blocked');
  const revoked = revoke(stricter);
  assert.equal(retrievable(revoked), false, 'revoke removes it from retrieval at once');
});

await provesAsync({ claim: 'v6865.source_identity', id: 'v6865.g2.vectors_name_revision_range_and_space', evidence: 'production-behavior', sourceRef: 'sourceIdentity.vectorUsable / vectorSpaceKey' }, async () => {
  const local: VectorSpace = { backend: 'local', model: 'all-MiniLM-L6-v2', dims: 384, extractorVersion: 'text@1', chunkerVersion: 'lines@2' };
  const cloud: VectorSpace = { backend: 'openai', model: 'text-embedding-3-small', dims: 512, extractorVersion: 'text@1', chunkerVersion: 'lines@2' };
  const chunk = { sourceId: 'doc', digest: 'd1', range: { unit: 'lines' as const, start: 3, end: 9 }, chunkerVersion: 'lines@2' };
  assert.equal(vectorUsable({ chunk, space: local }, { sourceId: 'doc', digest: 'd1' }, local), true);
  assert.equal(vectorUsable({ chunk, space: local }, { sourceId: 'doc', digest: 'd2' }, local), false, 'stale revision');
  assert.equal(vectorUsable({ chunk, space: local }, { sourceId: 'doc', digest: 'd1' }, cloud), false, 'another backend/model/dims');
  assert.equal(vectorUsable({ chunk, space: local }, { sourceId: 'doc', digest: 'd1' }, { ...local, chunkerVersion: 'lines@3' }), false, 'another chunker');
  assert.notEqual(vectorSpaceKey(local), vectorSpaceKey(cloud));
});

await provesAsync({ claim: 'v6865.migration_integrity', id: 'v6865.g2.repeated_migration_is_a_no_op', evidence: 'production-behavior', sourceRef: 'knowing/migration runMigration (complete → alreadyComplete)' }, async () => {
  const f = fakeStore({ 'k:1': 'v1', 'k:2': 'v2' });
  let calls = 0;
  const transform = async (_k: string, old: string | undefined) => { calls++; return { outcome: 'migrated' as const, value: `${old}+` }; };
  const first = await runMigration({ store: f.store, id: 'm1', keys: ['k:1', 'k:2'], transform });
  assert.deepEqual(first.counts, { migrated: 2, unchanged: 0, unavailable: 0 });
  assert.equal(f.data.get('k:1'), 'v1+'); assert.equal(f.data.get(backupKey('m1', 'k:1')), 'v1', 'prior copy kept');
  const second = await runMigration({ store: f.store, id: 'm1', keys: ['k:1', 'k:2'], transform });
  assert.equal(second.alreadyComplete, true); assert.equal(calls, 2, 'nothing transformed twice'); assert.equal(f.data.get('k:1'), 'v1+', 'not migrated twice');
});

await provesAsync({ claim: 'v6865.migration_integrity', id: 'v6865.g2.interrupted_migration_resumes_and_rolls_back', evidence: 'production-behavior', sourceRef: 'knowing/migration runMigration resume + rollbackMigration' }, async () => {
  const f = fakeStore({ 'k:1': 'a', 'k:2': 'b', 'k:3': 'c' });
  const transform = async (_k: string, old: string | undefined) => ({ outcome: 'migrated' as const, value: (old ?? '').toUpperCase() });
  f.failAfter(4);   // progress, backup k:1, k:1, progress — then the disk goes away
  await assert.rejects(runMigration({ store: f.store, id: 'm2', keys: ['k:1', 'k:2', 'k:3'], transform }), /disk went away/);
  assert.equal(JSON.parse(f.data.get(progressKey('m2'))!).state, 'running');
  f.heal();
  const resumed = await runMigration({ store: f.store, id: 'm2', keys: ['k:1', 'k:2', 'k:3'], transform });
  assert.equal(resumed.resumed, true);
  assert.deepEqual(['k:1', 'k:2', 'k:3'].map(k => f.data.get(k)), ['A', 'B', 'C']);
  assert.deepEqual(['k:1', 'k:2', 'k:3'].map(k => f.data.get(backupKey('m2', k))), ['a', 'b', 'c'], 'every prior value recoverable');
  const back = await rollbackMigration(f.store, 'm2');
  assert.equal(back.restored, 3);
  assert.deepEqual(['k:1', 'k:2', 'k:3'].map(k => f.data.get(k)), ['a', 'b', 'c'], 'the old store, exactly');
  assert.equal(f.data.get(progressKey('m2')), undefined);
});

await provesAsync({ claim: 'v6865.migration_integrity', id: 'v6865.g2.unavailable_source_is_recorded_not_invented', evidence: 'production-behavior', sourceRef: 'knowing/migration KeyOutcome unavailable' }, async () => {
  const f = fakeStore({ 'k:1': 'present' });
  const r = await runMigration({ store: f.store, id: 'm3', keys: ['k:1', 'k:gone'], transform: async (_k, old) => old === undefined ? { outcome: 'unavailable', reason: 'source bytes missing' } : { outcome: 'unchanged' } });
  assert.deepEqual(r.unavailable, ['k:gone']);
  assert.equal(f.data.has('k:gone'), false, 'nothing created for a missing source');
  assert.equal(f.data.get('k:1'), 'present');
  await assert.rejects(discardBackups(f.store, 'm4'), /not complete/);
  assert.equal(await discardBackups(f.store, 'm3'), 0);
});

await provesAsync({ claim: 'v6865.migration_integrity', id: 'v6865.g2.policy_change_migration_keeps_sources_apart', evidence: 'production-behavior', sourceRef: 'migration + sourceIdentity.withPolicy: a policy change rewrites permission, never merges' }, async () => {
  const r = await originalRevision({ sourceId: 'mail-9', kind: 'mail', text: 'Sentinel: blue heron', locationRef: 'mail:9', permission: OPEN_PERMISSION });
  const f = fakeStore({ 'src:mail-9': JSON.stringify(r) });
  const out = await runMigration({ store: f.store, id: 'policy-mail-2', keys: ['src:mail-9'], transform: async (_k, old) => ({ outcome: 'migrated', value: JSON.stringify(withPolicy(JSON.parse(old!), MAIL_LOCAL)) }) });
  assert.equal(out.counts.migrated, 1);
  const after = JSON.parse(f.data.get('src:mail-9')!);
  assert.equal(after.permission.offDevice, 'blocked'); assert.equal(after.digest, r.digest);
  assert.equal(JSON.parse(f.data.get(backupKey('policy-mail-2', 'src:mail-9'))!).permission.offDevice, 'allowed', 'the earlier decision is recoverable, not overwritten');
});

finishEvidenceSuite('v6.8.6.5 Gate 2 — source identity and migrations (synthetic fixtures)');
