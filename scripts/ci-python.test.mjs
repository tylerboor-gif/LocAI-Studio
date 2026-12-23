// v6.8.8.11 session 1: the kept Python environment (scripts/ci-python.mjs). A fake `run` and a temp home: no network, no pip.
//   node --test scripts/ci-python.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { checkSource, ensurePython, envKey, pinsOf, REQUIREMENTS } from './ci-python.mjs';

/** A temp home and requirements file, and a fake `run`: each Python in `pythons` says which of its steps fail. */
function rig(t, pythons, text = 'Pillow==11.3.0\n') {
  const root = mkdtempSync(join(tmpdir(), 'locai-py-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, 'home'), requirements = join(root, 'requirements.txt'), calls = [];
  writeFileSync(requirements, text);
  const state = { pythons, builtBy: null, keptBroken: false };
  const run = (file, args) => {
    calls.push([file, ...args]);
    const answer = ok => ({ ok, out: ok ? '3.13.1' : '', err: ok ? '' : 'nope' });
    if (args[0] === '--version') return answer(!!state.pythons[file]);
    if (args[1] === 'venv') { const ok = state.pythons[file].venv !== false; if (ok) { state.builtBy = file; state.keptBroken = false; } mkdirSync(args[2], { recursive: true }); return answer(ok); }
    if (args[1] === 'pip') return answer(state.pythons[state.builtBy].install !== false);
    return answer(!state.keptBroken && state.pythons[state.builtBy]?.proof !== false);
  };
  const ensure = () => ensurePython({ home, requirements, candidates: ['py-a', 'py-b'], run, log: () => {} });
  const venvs = () => calls.filter(c => c[2] === 'venv').map(c => c[0]);
  return { home, requirements, calls, state, ensure, venvs };
}
const ALL_GOOD = { 'py-a': {}, 'py-b': {} };

test('built once, then reused without building or installing', t => {
  const r = rig(t, ALL_GOOD);
  const first = r.ensure();
  assert.equal(first.reused, false); assert.equal(first.version, '3.13.1');
  assert.ok(existsSync(join(first.bin, '..')));
  r.calls.length = 0;
  const second = r.ensure();
  assert.deepEqual(second, { bin: first.bin, version: '3.13.1', reused: true });
  assert.equal(r.calls.length, 1, 'only the proof runs');
});

test('a kept environment that fails its proof is built again from nothing', t => {
  const r = rig(t, ALL_GOOD);
  const { bin } = r.ensure();
  const stale = join(bin, '..', 'stale');
  writeFileSync(stale, '');
  r.state.keptBroken = true; r.calls.length = 0;
  assert.equal(r.ensure().reused, false);
  assert.deepEqual(r.venvs(), ['py-a']);
  assert.ok(!existsSync(stale));
});

for (const [step, broken] of [['the venv', { venv: false }], ['the install', { install: false }], ['the proof', { proof: false }]]) {
  test(`when ${step} fails, the next Python is used`, t => {
    const r = rig(t, { 'py-a': broken, 'py-b': {} });
    assert.equal(r.ensure().reused, false);
    assert.deepEqual(r.venvs(), ['py-a', 'py-b']);
    assert.equal(r.state.builtBy, 'py-b');
  });
}

test('a Python that is not installed is passed over', t => {
  const r = rig(t, { 'py-b': {} });
  assert.ok(r.ensure());
  assert.deepEqual(r.venvs(), ['py-b']);
});

test('null when no Python works, and no half-built folder stays', t => {
  const r = rig(t, { 'py-a': { install: false }, 'py-b': { proof: false } });
  assert.equal(r.ensure(), null);
  assert.deepEqual(readdirSync(r.home), []);
});

test('a changed pin builds under a new key and removes the old folder; a changed comment does not', t => {
  const r = rig(t, ALL_GOOD);
  const old = basename(join(r.ensure().bin, '..'));
  writeFileSync(r.requirements, '# a comment\nPillow==11.3.0   # and another\n');
  assert.equal(r.ensure().reused, true);
  writeFileSync(r.requirements, 'Pillow==11.4.0\n');
  const next = r.ensure();
  assert.equal(next.reused, false);
  assert.notEqual(basename(join(next.bin, '..')), old);
  assert.deepEqual(readdirSync(r.home), [basename(join(next.bin, '..'))]);
});

test('a pin that is not exact, or a package with no import name, is refused', () => {
  for (const bad of ['Pillow>=11.3.0', 'Pillow', 'Pillow==11.*']) assert.throws(() => pinsOf(bad), /not an exact pin/, bad);
  assert.throws(() => pinsOf('requests==2.32.0'), /no import name/);
});

test('the real requirements file parses, and its proof imports and version-checks every pin', () => {
  const pins = pinsOf(readFileSync(REQUIREMENTS, 'utf8'));
  assert.ok(pins.length > 0);
  assert.equal(envKey(pins), envKey([...pins].reverse()), 'the order of lines does not rebuild');
  const source = checkSource(pins);
  for (const p of pins) assert.ok(source.includes(JSON.stringify(p.name)) && source.includes(JSON.stringify(p.version)), p.name);
  assert.ok(source.includes('"PIL._imaging"'), 'Pillow is proven by its compiled part');
});
