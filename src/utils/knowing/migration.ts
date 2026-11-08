// ── knowing/migration.ts (v6.8.6.5 Gate 2) — resumable store migrations that keep a recoverable prior copy ──────────────
//
// Any change to the shape of stored data goes through here (house rule from the build plan: "backups before migrations").
//   · Resumable: progress is recorded per key after each committed write; an interrupted run continues where it stopped.
//   · Repeatable: a completed migration is a no-op the second time.
//   · Recoverable: before a key is first changed, its old value is copied under `knowing-backup:<id>:<key>`; rollback
//     restores every copied value. Backups are removed only by an explicit `discardBackups` call (never automatically).
//   · Honest: a key whose source is unavailable is recorded as such and left untouched; nothing is invented for it.
//   · Never a whole-library reindex: a migration rewrites records, it does not schedule embedding or extraction work.
// Writes must be failure-reporting (idbPutStrict or equivalent): a write that did not land stops the run with an error.

export interface MigrationStore {
  get(key: string): Promise<string | undefined>;
  /** Must reject when the value did not land. */
  put(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

export type KeyOutcome = 'migrated' | 'unchanged' | 'unavailable';
export interface KeyChange { outcome: KeyOutcome; /** New value for this key (omitted = leave as is). */ value?: string; reason?: string }
export interface MigrationProgress { id: string; state: 'running' | 'complete'; done: Record<string, KeyOutcome>; reasons: Record<string, string>; /** Keys that held nothing before and were created by this migration. */ created?: string[]; startedAt: number; finishedAt: number | null }
export interface MigrationReport { id: string; alreadyComplete: boolean; resumed: boolean; counts: Record<KeyOutcome, number>; unavailable: string[] }

export const progressKey = (id: string) => `knowing-migration:${id}`;
export const backupKey = (id: string, key: string) => `knowing-backup:${id}:${key}`;

async function readProgress(store: MigrationStore, id: string): Promise<MigrationProgress | null> {
  const raw = await store.get(progressKey(id));
  if (!raw) return null;
  try { return JSON.parse(raw) as MigrationProgress; } catch { throw new Error(`Migration ${id}: its progress record is unreadable; nothing was changed.`); }
}

const count = (p: MigrationProgress): Record<KeyOutcome, number> => {
  const c: Record<KeyOutcome, number> = { migrated: 0, unchanged: 0, unavailable: 0 };
  for (const o of Object.values(p.done)) c[o]++;
  return c;
};

export async function runMigration(o: {
  store: MigrationStore; id: string; keys: readonly string[];
  /** Decide what one key becomes. `old` is undefined when the key holds nothing (an unavailable source). */
  transform: (key: string, old: string | undefined) => Promise<KeyChange>;
  now?: () => number;
}): Promise<MigrationReport> {
  const now = o.now ?? (() => Date.now());
  const prior = await readProgress(o.store, o.id);
  if (prior?.state === 'complete') return { id: o.id, alreadyComplete: true, resumed: false, counts: count(prior), unavailable: Object.keys(prior.done).filter(k => prior.done[k] === 'unavailable') };
  const p: MigrationProgress = prior ?? { id: o.id, state: 'running', done: {}, reasons: {}, startedAt: now(), finishedAt: null };
  if (!prior) await o.store.put(progressKey(o.id), JSON.stringify(p));
  for (const key of o.keys) {
    if (p.done[key]) continue;   // resumed: already recorded
    const old = await o.store.get(key);
    const change = await o.transform(key, old);
    if (change.outcome === 'migrated' && change.value !== undefined && change.value !== old) {
      if (old !== undefined && (await o.store.get(backupKey(o.id, key))) === undefined) await o.store.put(backupKey(o.id, key), old);
      if (old === undefined) { p.created = [...new Set([...(p.created ?? []), key])]; await o.store.put(progressKey(o.id), JSON.stringify(p)); }
      await o.store.put(key, change.value);
    }
    p.done[key] = change.outcome;
    if (change.reason) p.reasons[key] = change.reason;
    await o.store.put(progressKey(o.id), JSON.stringify(p));
  }
  p.state = 'complete'; p.finishedAt = now();
  await o.store.put(progressKey(o.id), JSON.stringify(p));
  return { id: o.id, alreadyComplete: false, resumed: !!prior, counts: count(p), unavailable: Object.keys(p.done).filter(k => p.done[k] === 'unavailable') };
}

/** Put every backed-up value back and forget the migration's progress, so the prior store is exactly restored. */
export async function rollbackMigration(store: MigrationStore, id: string): Promise<{ restored: number }> {
  const p = await readProgress(store, id);
  if (!p) return { restored: 0 };
  let restored = 0;
  for (const key of Object.keys(p.done)) {
    const old = await store.get(backupKey(id, key));
    if (old === undefined) continue;
    await store.put(key, old);
    restored++;
  }
  for (const key of p.created ?? []) await store.delete(key);
  await store.delete(progressKey(id));
  return { restored };
}

/** Owner-initiated only: remove the prior copies of a completed migration. */
export async function discardBackups(store: MigrationStore, id: string): Promise<number> {
  const p = await readProgress(store, id);
  if (!p || p.state !== 'complete') throw new Error(`Migration ${id} is not complete; its backups are kept.`);
  let n = 0;
  for (const key of Object.keys(p.done)) { if ((await store.get(backupKey(id, key))) !== undefined) { await store.delete(backupKey(id, key)); n++; } }
  return n;
}
