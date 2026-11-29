// v6.8.8.3 Gate A: the Activity store records the `interact` effect (LocAI Browser typing or pressing, capability
// `browser.act`). The page journaled it, the store refused it with a 422, and phase 2's recovery retried it every minute.
// node --test, a temp folder, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createActivityStore, ACTIVITY_EFFECTS } from './activity.mjs';

const entry = (over = {}) => ({ id: 'act-interact-0001', capabilityId: 'browser.act', title: 'Type on a web page', method: 'native-sense', effect: 'interact', status: 'ran', reason: '', inputs: 'type', ...over });

test('an `interact` entry (browser.act) is appended and listed; an unknown effect is still refused', () => {
  const dir = mkdtempSync(join(tmpdir(), 'locai-act-interact-'));
  try {
    const store = createActivityStore({ dir, now: () => 5000 });
    assert.ok(ACTIVITY_EFFECTS.includes('interact'));
    const saved = store.append(entry());
    assert.deepEqual([saved.id, saved.effect, saved.capabilityId, saved.status], ['act-interact-0001', 'interact', 'browser.act', 'ran']);
    assert.equal(store.get('act-interact-0001').effect, 'interact');
    assert.deepEqual(store.list({}).map(e => e.id), ['act-interact-0001']);
    assert.equal(store.list({ effect: 'interact' }).length, 1, 'it can be listed by its effect');
    assert.throws(() => store.append(entry({ id: 'act-interact-0002', effect: 'teleport' })), /effect must be one of/);
    assert.throws(() => store.append(entry()), /already exists/, 'a second append of the same id is still refused');
    store.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
