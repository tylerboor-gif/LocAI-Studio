// v6.8.8.7 session 1, Gate R: the memory store's `replay` scripted window. Inside it, a put by 'tai' of his explicit ask
// (source tai-learned) is stored and recorded on the window; closing the window removes what it let in. Made-up text, a fixed clock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMemoryStore, SCRIPTED_BY, REPLAY_KEEPS_MAX, SCRIPTED_LIMIT_MS } from './memory.mjs';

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

// ── v6.8.8.7 session 1 follow-up (F3): every scripted window closes itself, by the one end path ──
const MIN = 60_000, HOUR = 60 * MIN;
const raw = (s, id) => s.scriptedWindows().find((w) => w.id === id);

test('F3 SCRIPTED_LIMIT_MS: probe-kit 2 hours, speed-check 30 minutes, replay 30 minutes', () => {
  assert.deepEqual({ ...SCRIPTED_LIMIT_MS }, { 'probe-kit': 2 * HOUR, 'speed-check': 30 * MIN, replay: 30 * MIN });
});

test('F3 a speed-check window open 29 minutes is still open; at 30 minutes it is closed at startedAt + 30 min, endedBy time-limit, timedOut', () => {
  withStore((s, setNow) => {
    const w = s.openScripted('speed-check');
    setNow(T0 + 29 * MIN);
    assert.equal(raw(s, w.id).endedAt, null, 'at 29 minutes it is open');
    assert.equal(s.scriptedOpenNow(), true, 'and counts as open now');
    setNow(T0 + 30 * MIN);
    const c = raw(s, w.id);
    assert.equal(c.endedAt, T0 + 30 * MIN, 'closed at startedAt + 30 minutes, not at the read');
    assert.equal(c.endedBy, 'time-limit'); assert.equal(c.timedOut, true);
    assert.equal(s.scriptedOpenNow(), false, 'no longer open now');
  });
});

test('F3 a speed-check window read long after its limit is still closed at startedAt + 30 min, not at the read time', () => {
  withStore((s, setNow) => {
    const w = s.openScripted('speed-check');
    setNow(T0 + 5 * HOUR);
    assert.equal(raw(s, w.id).endedAt, T0 + 30 * MIN, 'the end time is the limit, whenever it is read');
  });
});

test('F3 a probe-kit window at 30 minutes is still open; at 2 hours it is closed at startedAt + 2 h with endedBy time-limit', () => {
  withStore((s, setNow) => {
    const w = s.openScripted('probe-kit');
    setNow(T0 + 30 * MIN);
    assert.equal(raw(s, w.id).endedAt, null, 'the probe kit\'s limit is longer than 30 minutes');
    setNow(T0 + 2 * HOUR - 1);
    assert.equal(raw(s, w.id).endedAt, null, 'one millisecond short of 2 hours it is open');
    setNow(T0 + 2 * HOUR);
    const c = raw(s, w.id);
    assert.equal(c.endedAt, T0 + 2 * HOUR); assert.equal(c.endedBy, 'time-limit'); assert.equal(c.timedOut, true);
  });
});

test('F3 a replay window open 29 minutes keeps its memories; past 30 minutes it removes what it let in', () => {
  withStore((s, setNow) => {
    const w = s.openScripted('replay');
    const a = s.put(learned('The made-up window latch is brass'), { by: 'tai', turnRef: 'f3-a' }).memory;
    const b = s.put(learned('The made-up cellar door sticks in rain'), { by: 'tai', turnRef: 'f3-b' }).memory;
    setNow(T0 + 29 * MIN);
    assert.equal(raw(s, w.id).endedAt, null, 'still open at 29 minutes');
    assert.equal(s.list().length, 2, 'its memories are still listed');
    setNow(T0 + 30 * MIN);
    const c = raw(s, w.id);
    assert.equal(c.endedBy, 'time-limit'); assert.equal(c.removed, 2, 'both removed at the limit');
    const ids = s.list().map((m) => m.id);
    assert.ok(!ids.includes(a.id) && !ids.includes(b.id), 'neither is listed any more');
  });
});

test('F3 a speed-check or probe-kit window that times out removes nothing (only replay removes)', () => {
  withStore((s, setNow) => {
    const own = s.put({ text: 'The made-up ferry leaves at noon', kind: 'note', source: 'owner' }, { by: 'owner' }).memory;
    const sc = s.openScripted('speed-check'), pk = s.openScripted('probe-kit');
    setNow(T0 + 3 * HOUR);
    assert.equal(raw(s, sc.id).endedBy, 'time-limit'); assert.equal(raw(s, pk.id).endedBy, 'time-limit');
    assert.equal('removed' in raw(s, sc.id), false, 'no removed count on a speed-check window');
    assert.equal('removed' in raw(s, pk.id), false, 'no removed count on a probe-kit window');
    assert.ok(s.list().some((m) => m.id === own.id), 'the memory stays');
  });
});

test('F3 a window closed by closeScripted reads endedBy closed, and is not timed out', () => {
  withStore((s, setNow) => {
    const w = s.openScripted('speed-check');
    setNow(T0 + 1000);
    const c = s.closeScripted(w.id);
    assert.equal(c.endedBy, 'closed'); assert.equal(c.endedAt, T0 + 1000, 'closed at the time of the close');
    assert.notEqual(c.timedOut, true, 'a closed window is not timed out');
    setNow(T0 + 5 * HOUR);
    assert.equal(raw(s, w.id).endedBy, 'closed', 'reading later does not change how it ended');
  });
});

test('F3 creating a second store on the same folder closes a window the first left open (launcher-start); a replay window\'s keeps are removed then', () => {
  const dir = mkdtempSync(join(tmpdir(), 'replay-win-'));
  let t = T0;
  const first = createMemoryStore({ dir, now: () => t });
  let second;
  try {
    const rw = first.openScripted('replay');
    const kept = first.put(learned('The made-up tea tin is on the left shelf'), { by: 'tai', turnRef: 'f3-ls' }).memory;
    assert.ok(kept, 'the replay window let a memory in');
    const sw = first.openScripted('speed-check');
    t = T0 + 5 * MIN;
    first.close();
    second = createMemoryStore({ dir, now: () => t });
    const r = second.scriptedWindows().find((w) => w.id === rw.id), sp = second.scriptedWindows().find((w) => w.id === sw.id);
    assert.equal(r.endedBy, 'launcher-start'); assert.equal(r.endedAt, T0 + 5 * MIN, 'closed now, at the launcher start');
    assert.equal(sp.endedBy, 'launcher-start');
    assert.equal(r.removed, 1, 'the replay window\'s keep was removed');
    assert.equal(second.list().some((m) => m.id === kept.id), false, 'it is gone from list()');
    assert.equal('removed' in sp, false, 'the speed-check window removed nothing');
    assert.equal(second.scriptedOpenNow(), false, 'nothing is open now');
    assert.equal(second.closeLeftOpen(), 0, 'closeLeftOpen on the store has nothing more to close');
  } finally { first.close(); second?.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('F3 closeLeftOpen on the store closes windows opened since, endedBy launcher-start, and returns how many', () => {
  withStore((s, setNow) => {
    const w = s.openScripted('replay');
    s.put(learned('The made-up broom hangs by the door'), { by: 'tai', turnRef: 'f3-cl' });
    setNow(T0 + MIN);
    assert.equal(s.closeLeftOpen(), 1, 'one window was open');
    const c = raw(s, w.id);
    assert.equal(c.endedBy, 'launcher-start'); assert.equal(c.removed, 1); assert.equal(s.list().length, 0);
  });
});

test('F3 after a close of any kind, a put by tai is no longer refused as scripted', () => {
  withStore((s, setNow) => {
    const text = (n) => `The made-up shelf number ${n} holds jars`;
    const closed = s.openScripted('speed-check');
    assert.equal(s.put({ text: text('one'), kind: 'note', source: 'owner' }, { by: 'tai', turnRef: 'f3-p1' }).skipped, 'scripted-run', 'refused while the window is open');
    s.closeScripted(closed.id);
    assert.ok(s.put({ text: text('one'), kind: 'note', source: 'owner' }, { by: 'tai', turnRef: 'f3-p2' }).memory, 'stored after closeScripted');
    s.openScripted('speed-check');
    setNow(T0 + 40 * MIN);
    assert.ok(s.put({ text: text('two'), kind: 'note', source: 'owner' }, { by: 'tai', turnRef: 'f3-p3' }).memory, 'stored after the time limit closed the window');
    s.openScripted('speed-check');
    assert.equal(s.closeLeftOpen(), 1);
    assert.ok(s.put({ text: text('three'), kind: 'note', source: 'owner' }, { by: 'tai', turnRef: 'f3-p4' }).memory, 'stored after the launcher-start close');
  });
});
