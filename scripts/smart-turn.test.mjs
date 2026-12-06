// v6.8.8.6 session 3 (Gate C1): Smart Turn in the close, the launcher's half (scripts/smart-turn.mjs). No model, no
// onnxruntime: `load`, `exists` and `rss` are injected. The Swift half is compiled and run on the CI Mac.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SMART_TURN_COMPLETE, SMART_TURN_WAIT_MS, SMART_TURN_HOLD_MS, SMART_TURN_RATE, smartTurnSettingsPath, lastEightSeconds, pcmFromBase64, readSmartTurnSetting, writeSmartTurnSetting, UNAVAILABLE_WORDS, createSmartTurn } from './smart-turn.mjs';

const temp = () => mkdtempSync(join(tmpdir(), 'smart-turn-'));
const b64 = (ints) => { const b = Buffer.alloc(ints.length * 2); ints.forEach((v, i) => b.writeInt16LE(v, i * 2)); return b.toString('base64'); };
const ask = (ints = [0, 100, -100]) => ({ askId: 'a1', pcm: b64(ints), rate: SMART_TURN_RATE });
const fakeScorer = (p) => async () => async () => ({ complete: p, ms: 7 });

test('the numbers: complete at 0.5, wait 100 ms, hold 1,500 ms, 16 kHz', () => {
  assert.deepEqual([SMART_TURN_COMPLETE, SMART_TURN_WAIT_MS, SMART_TURN_HOLD_MS, SMART_TURN_RATE], [0.5, 100, 1500, 16000]);
});

test('lastEightSeconds keeps the last 8 s, and pads zeros in front when shorter', () => {
  const n = 8 * SMART_TURN_RATE;
  const long = Float32Array.from({ length: n + 5 }, (_, i) => i);
  const out = lastEightSeconds(long);
  assert.equal(out.length, n); assert.equal(out[0], 5); assert.equal(out[n - 1], n + 4);
  const short = lastEightSeconds(Float32Array.from([1, 2, 3]));
  assert.equal(short.length, n); assert.deepEqual([...short.slice(n - 3)], [1, 2, 3]); assert.equal(short[0], 0); assert.equal(short[n - 4], 0);
});

test('pcmFromBase64 round-trips 16-bit samples, and refuses what is not whole samples', () => {
  const ints = [0, 1, -1, 32767, -32768, 1234];
  const f = pcmFromBase64(b64(ints));
  assert.deepEqual([...f].map((v) => Math.round(v * 32768)), ints);
  assert.equal(pcmFromBase64(''), null); assert.equal(pcmFromBase64(null), null); assert.equal(pcmFromBase64(Buffer.from([1, 2, 3]).toString('base64')), null, 'an odd byte count');
});

test('the switch is on when the settings file is missing or unreadable', () => {
  const root = temp();
  try {
    assert.deepEqual(readSmartTurnSetting(root), { enabled: true });
    assert.equal(createSmartTurn({ root }).state().enabled, true);
    writeSmartTurnSetting(root, true);
    writeFileSync(smartTurnSettingsPath(root), '{ not json');
    assert.deepEqual(readSmartTurnSetting(root), { enabled: true }, 'garbage reads as on');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('setEnabled persists to the settings file and a new instance reads it', () => {
  const root = temp();
  try {
    const st = createSmartTurn({ root });
    assert.equal(st.setEnabled(false).enabled, false);
    assert.deepEqual(JSON.parse(readFileSync(smartTurnSettingsPath(root), 'utf8')), { enabled: false });
    assert.equal(createSmartTurn({ root }).state().enabled, false);
    assert.deepEqual(st.forVoice(), { enabled: false }, 'off: LocAI Voice is told only that it is off');
    st.setEnabled(true); assert.equal(createSmartTurn({ root }).state().enabled, true);
    writeSmartTurnSetting(root, false); assert.equal(st.reload().enabled, false, 'reload re-reads the file');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('model missing: unavailable with a reason, and LocAI Voice is told so; load is never called', async () => {
  const root = temp(); let loaded = 0;
  try {
    const st = createSmartTurn({ root, exists: () => false, load: async () => { loaded++; return async () => ({}); } });
    const s = await st.ensure();
    assert.equal(loaded, 0);
    assert.deepEqual([s.enabled, s.available, s.reason], [true, false, 'not-installed']);
    assert.equal(s.reasonWords, UNAVAILABLE_WORDS['not-installed']);
    assert.deepEqual(st.forVoice(), { enabled: true, available: false, reason: 'not-installed' });
    assert.deepEqual(await st.scoreAsk(ask()), { error: 'not-installed' }, 'an ask is answered with the error, not thrown');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a load that throws: load-failed, once, and never a throw', async () => {
  const root = temp(); let loads = 0;
  try {
    const st = createSmartTurn({ root, exists: () => true, load: async () => { loads++; throw new Error('no runtime'); } });
    const s = await st.ensure(); await st.ensure();
    assert.equal(loads, 1, 'a failed load is not retried');
    assert.deepEqual([s.available, s.reason, s.reasonWords], [false, 'load-failed', UNAVAILABLE_WORDS['load-failed']]);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('switch off: ensure loads nothing', async () => {
  const root = temp(); let loads = 0;
  try {
    writeSmartTurnSetting(root, false);
    const st = createSmartTurn({ root, exists: () => true, load: async () => { loads++; return async () => ({ complete: 1, ms: 1 }); } });
    const s = await st.ensure(); assert.equal(loads, 0); assert.equal(s.available, false); assert.equal(s.reason, null);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a loaded scorer: available, memory rise and warm-up recorded, scores answer complete by the 0.5 line', async () => {
  const root = temp(); let rssNow = 100 * 1048576; const logs = [];
  try {
    const mk = (p) => createSmartTurn({ root, exists: () => true, rss: () => rssNow, log: (l) => logs.push(l), load: async () => { rssNow += 40 * 1048576; return async () => ({ complete: p, ms: 9 }); } });
    const st = mk(0.73);
    const s = await st.ensure();
    assert.deepEqual([s.available, s.reason, s.loadRssMb, s.warmMs], [true, null, 40, 9]);
    assert.deepEqual(st.forVoice(), { enabled: true, available: true });
    assert.deepEqual(await st.scoreAsk(ask()), { complete: 0.73, ms: 9 });
    const cases = [[0.49, false], [0.5, true], [0.51, true], [0.1, false]];
    for (const [p, want] of cases) {
      const x = mk(p); await x.ensure(); const r = await x.scoreAsk(ask());
      assert.equal(r.complete >= SMART_TURN_COMPLETE, want, `score ${p}`);
    }
    assert.deepEqual(st.state().counts, { asked: 1, scored: 1, errors: 0 });
    assert.equal(logs.length > 0, true);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a throwing scorer, bad audio and a wrong rate give an error result, never a throw', async () => {
  const root = temp(); let boom = false;
  try {
    const st = createSmartTurn({ root, exists: () => true, load: async () => async () => { if (boom) throw new Error('runtime fault'); return { complete: 0.9, ms: 1 }; } });
    await st.ensure(); boom = true;
    assert.deepEqual(await st.scoreAsk(ask()), { error: 'score-failed' });
    boom = false;
    assert.deepEqual(await st.scoreAsk({ askId: 'x', pcm: '' }), { error: 'bad-audio' });
    assert.deepEqual(await st.scoreAsk({ askId: 'x', pcm: b64([1, 2]), rate: 44100 }), { error: 'bad-audio' });
    assert.deepEqual(await st.scoreAsk(undefined), { error: 'bad-audio' });
    assert.deepEqual(st.state().counts, { asked: 4, scored: 0, errors: 4 });
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the audio is never written: no file appears under the root but the settings file', async () => {
  const root = temp();
  try {
    const st = createSmartTurn({ root, exists: () => true, load: fakeScorer(0.9) });
    await st.ensure(); await st.scoreAsk(ask());
    assert.equal(existsSync(join(root, '.locai')), false, 'scoring writes nothing');
  } finally { rmSync(root, { recursive: true, force: true }); }
});
