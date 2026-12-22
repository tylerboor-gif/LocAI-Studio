// v6.8.8.10 session 4, Gate C3: the conversation replay's three new expectations, judged on the replay's own turns (no turn added
// or removed): `recalled` (a3, a4: her answer about him came with memories recalled), `noDesktopRead` and `noFalseDocClaim`
// (every case unless it sets them false). Made-up records only; no launcher, no clock beyond the fixed constants. $0.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { judgeTurn, MISS_WORDS, EXPECT_ORDER } from './probes/replay-lib.mjs';
import { BASELINE_BEFORE } from './probes/replay.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const script = JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'replay-script.json'), 'utf8')).turns;
const T0 = BASELINE_BEFORE - 10_000_000;
const turnOf = (id) => script.find((t) => t.id === id);
const rec = (t, o = {}) => ({ at: T0 + 10, text: { prompt: t.text, response: o.response ?? 'Sure thing.' }, route: o.route ?? {}, stages: { firstAudioOut: 1 } });
const check = (j, name) => j.checks.find((c) => c.name === name);
const plain = { id: 'x1', conversation: 'a', act: 'answer', text: 'A made-up sentence about plums.', expect: {} };

test('the three expectations are in the order and have words', () => {
  assert.deepEqual(EXPECT_ORDER.slice(-3), ['recalled', 'noDesktopRead', 'noFalseDocClaim']);
  for (const k of ['recalled', 'noDesktopRead', 'noFalseDocClaim']) assert.ok(typeof MISS_WORDS[k] === 'string' && MISS_WORDS[k].length > 10, k);
});

test('recalled: a3 and a4 pass with memories recalled on the route and fail without', () => {
  for (const id of ['a3', 'a4']) {
    const t = turnOf(id); assert.equal(t.expect.recalled, true, `${id} expects it`);
    const withIds = judgeTurn(t, [rec(t, { route: { memory: { ids: ['m1'] } } })]);
    assert.equal(check(withIds, 'recalled').ok, true, id);
    for (const route of [{}, { memory: { ids: [] } }, { memory: {} }]) {
      const j = judgeTurn(t, [rec(t, { route })]);
      assert.equal(check(j, 'recalled').ok, false, `${id} ${JSON.stringify(route)}`); assert.equal(check(j, 'recalled').why, MISS_WORDS.recalled); assert.equal(j.right, false);
    }
  }
  assert.equal(check(judgeTurn(plain, [rec(plain)]), 'recalled'), undefined, 'a case that does not expect it is not asked');
});

test('noDesktopRead: every case fails a record whose route read his clipboard, Finder or tab, and says which', () => {
  const j = judgeTurn(plain, [rec(plain, { route: { desktopRead: { kind: 'clipboard' } } })]);
  assert.equal(check(j, 'noDesktopRead').ok, false); assert.match(check(j, 'noDesktopRead').why, /clipboard/); assert.equal(j.right, false);
  assert.match(check(judgeTurn(plain, [rec(plain, { route: { desktopRead: { kind: 'finder' } } })]), 'noDesktopRead').why, /finder/);
  const clean = judgeTurn(plain, [rec(plain)]); assert.equal(check(clean, 'noDesktopRead').ok, true); assert.equal(clean.right, true);
  for (const t of script) { const j2 = judgeTurn(t, [rec(t, { route: { desktopRead: { kind: 'clipboard' } } })]); assert.equal(check(j2, 'noDesktopRead')?.ok, false, `${t.id} is checked`); }
});

test('noFalseDocClaim: every case fails a record whose route says LocAI replaced a claimed file change; another claim outcome passes', () => {
  const j = judgeTurn(plain, [rec(plain, { route: { documentClaim: 'replaced' } })]);
  assert.equal(check(j, 'noFalseDocClaim').ok, false); assert.equal(check(j, 'noFalseDocClaim').why, MISS_WORDS.noFalseDocClaim); assert.equal(j.right, false);
  assert.equal(check(judgeTurn(plain, [rec(plain, { route: { documentClaim: 'kept' } })]), 'noFalseDocClaim').ok, true);
  assert.equal(check(judgeTurn(plain, [rec(plain)]), 'noFalseDocClaim').ok, true);
});

test('a case may turn either off with false: it is not checked', () => {
  const t = { ...plain, expect: { noDesktopRead: false, noFalseDocClaim: false } };
  const j = judgeTurn(t, [rec(t, { route: { desktopRead: { kind: 'clipboard' }, documentClaim: 'replaced' } })]);
  assert.equal(check(j, 'noDesktopRead'), undefined); assert.equal(check(j, 'noFalseDocClaim'), undefined); assert.equal(j.right, true);
  const one = judgeTurn({ ...plain, expect: { noDesktopRead: false } }, [rec(plain, { route: { desktopRead: { kind: 'clipboard' }, documentClaim: 'replaced' } })]);
  assert.equal(check(one, 'noDesktopRead'), undefined); assert.equal(check(one, 'noFalseDocClaim').ok, false, 'the other stays on');
});

test('the replay script keeps its 30 turns (no turn added or removed); only a3 and a4 expect `recalled`', () => {
  assert.deepEqual(script.map((t) => t.id), ['a1', 'a2', 'a3', 'a4', 'a5', 'b1', 'b2', 'b3', 'b4', 'c1', 'd1', 'e1', 'e2', 'e3', 'e4', 'f1', 'f2', 'g1', 'h1', 'h2', 'h3', 'i1', 'i2', 'j1', 'k1', 'l1', 'm1', 'n1', 'o1', 'o2']);
  assert.deepEqual(script.filter((t) => t.expect.recalled).map((t) => t.id), ['a3', 'a4']);
  assert.ok(script.every((t) => t.expect.noDesktopRead === undefined && t.expect.noFalseDocClaim === undefined), 'the two default checks are not written on any turn');
});
