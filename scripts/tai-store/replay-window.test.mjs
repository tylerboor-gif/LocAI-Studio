// v6.8.8.7 session 1, Gate R: the memory store's `replay` scripted window. Inside it, a put by 'tai' of his explicit ask
// (source tai-learned) is stored and recorded on the window; closing the window removes what it let in. Made-up text, a fixed clock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMemoryStore, SCRIPTED_BY, REPLAY_KEEPS_MAX } from './memory.mjs';

const T0 = 5_000_000;
function withStore(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'replay-win-'));
  let t = T0;
  const s = createMemoryStore({ dir, now: () => t });
  try { return fn(s, (n) => { t = n; }); } finally { s.close(); rmSync(dir, { recursive: true, force: true }); }
}
const learned = (text) => ({ text, kind: 'note', source: 'tai-learned' });
const windowOf = (s, id) => s.scriptedWindows().find((w) => w.id === id);

test('replay is a scripted window kind', () => {
  assert.ok(SCRIPTED_BY.includes('replay'), 'SCRIPTED_BY lists replay');
  assert.ok(Number.isFinite(REPLAY_KEEPS_MAX) && REPLAY_KEEPS_MAX > 0, 'REPLAY_KEEPS_MAX is a positive number');
});

test('inside an open replay window a tai-learned put by tai is stored and recorded on the window', () => {
  withStore((s) => {
    const w = s.openScripted('replay');
    const r = s.put(learned('The made-up gate code is plum seven'), { by: 'tai', turnRef: 'turn-1' });
    assert.ok(r.memory, 'the memory was stored');
    assert.notEqual(r.skipped, 'scripted-run', 'it was not refused as a scripted run');
    assert.deepEqual(windowOf(s, w.id).kept, [r.memory.id], 'the window recorded the memory id');
    assert.ok(s.list().some((m) => m.id === r.memory.id), 'the memory is listed');
  });
});

test('another kind of put by tai in a replay window is still refused', () => {
  withStore((s) => {
    const w = s.openScripted('replay');
    const r = s.put({ text: 'A made-up evening summary of nothing', kind: 'episode', source: 'tai-learned' }, { by: 'tai', turnRef: 'turn-2' });
    assert.equal(r.skipped, 'scripted-run', 'an episode is refused');
    assert.equal(r.memory, null);
    assert.equal(windowOf(s, w.id).kept ?? undefined, undefined, 'nothing was recorded');
  });
});

test('closing a replay window removes what it let in and counts it', () => {
  withStore((s, setNow) => {
    const w = s.openScripted('replay');
    const a = s.put(learned('The made-up garden gate opens left'), { by: 'tai', turnRef: 'turn-3' }).memory;
    const b = s.put(learned('The made-up blue ladder lives in the shed'), { by: 'tai', turnRef: 'turn-4' }).memory;
    setNow(T0 + 1000);
    const closed = s.closeScripted(w.id);
    assert.equal(closed.removed, 2, 'both memories were removed');
    assert.notEqual(closed.endedAt, null, 'the window is closed');
    const ids = s.list().map((m) => m.id);
    assert.ok(!ids.includes(a.id) && !ids.includes(b.id), 'neither memory is in list() any more');
    assert.ok(s.get(a.id).deletedAt, 'the memory is marked deleted');
  });
});

test('closing twice removes nothing more', () => {
  withStore((s) => {
    const w = s.openScripted('replay');
    s.put(learned('The made-up kettle is the red one'), { by: 'tai', turnRef: 'turn-5' });
    assert.equal(s.closeScripted(w.id).removed, 1);
    const again = s.closeScripted(w.id);
    assert.equal(again.removed, 1, 'the count stays as it was; nothing new is removed');
    assert.equal(s.list().length, 0, 'still nothing listed');
  });
});

test('a memory that already existed is a duplicate, is not recorded, and stays after close', () => {
  withStore((s) => {
    const text = 'The made-up spare key is under the third pot';
    const before = s.put({ text, kind: 'note', source: 'owner' }, { by: 'owner' }).memory;
    const w = s.openScripted('replay');
    const r = s.put(learned(text), { by: 'tai', turnRef: 'turn-6' });
    assert.equal(r.duplicate, true, 'it was a duplicate');
    assert.equal(windowOf(s, w.id).kept ?? undefined, undefined, 'a duplicate is not recorded on the window');
    assert.equal(s.closeScripted(w.id).removed, 0, 'nothing removed');
    assert.ok(s.list().some((m) => m.id === before.id), 'the earlier memory stays');
  });
});

test('a speed-check window still refuses a tai-learned put', () => {
  withStore((s) => {
    s.openScripted('speed-check');
    const r = s.put(learned('The made-up bus stop is by the bakery'), { by: 'tai', turnRef: 'turn-7' });
    assert.equal(r.skipped, 'scripted-run');
    assert.equal(r.memory, null);
    assert.equal(s.list().length, 0);
  });
});

test('with a replay and a speed-check window both open the put is refused', () => {
  withStore((s) => {
    const rw = s.openScripted('replay');
    s.openScripted('speed-check');
    const r = s.put(learned('The made-up piano is tuned on Fridays'), { by: 'tai', turnRef: 'turn-8' });
    assert.equal(r.skipped, 'scripted-run', 'refused');
    assert.equal(windowOf(s, rw.id).kept ?? undefined, undefined, 'nothing recorded');
  });
});

test('a replay window holds at most REPLAY_KEEPS_MAX memories', () => {
  withStore((s) => {
    const w = s.openScripted('replay');
    for (let i = 0; i < REPLAY_KEEPS_MAX; i++) assert.ok(s.put(learned(`The made-up lamp number ${['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'][i]} is brass`), { by: 'tai', turnRef: `k${i}` }).memory, `keep ${i} was stored`);
    const over = s.put(learned('The made-up lamp number ten is brass'), { by: 'tai', turnRef: 'k-over' });
    assert.equal(over.skipped, 'scripted-run', 'the one past the cap is refused');
    assert.equal(windowOf(s, w.id).kept.length, REPLAY_KEEPS_MAX);
  });
});
