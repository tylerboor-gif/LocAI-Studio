// v6.8.8.4 A1 — stage turn-1, part `turn` (scripts/probe/probes/turn-lib.mjs) against scripted turn records and voice-log
// events: sentence matching, the metrics, each verdict code, the receipt rules, the stage list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TURN_SENTENCES, sentenceOf, turnMetrics, turnVerdict, turnStep } from './probes/turn-lib.mjs';
import { sanitizeResult } from './receipt.mjs';
import { loadProbeList, KIT_ROOT } from './kit.mjs';

const full = (i) => TURN_SENTENCES[i].parts.join(' ');
let at = 1_000_000;
const rec = (prompt, o = {}) => { at += 20_000; return { turnId: `u${at}`, at, sessionId: 's', text: { prompt },
  stages: { speechEnd: at, firstAudioOut: at + 1800, turnEnd: at + 4000 }, waits: [], outcome: o.outcome ?? { delivery: 'heard' }, route: o.route ?? { tier: 'apple-model', path: 'slow' } }; };
const clean = () => TURN_SENTENCES.map((_, i) => rec(`${full(i)}?`));

test('sentenceOf: whole sentences and pieces match, unrelated text does not', () => {
  TURN_SENTENCES.forEach((s, i) => { const h = sentenceOf(`${full(i)}?`); assert.equal(h.id, s.id); assert.ok(h.cover >= 0.8, s.id); });
  const half = sentenceOf(TURN_SENTENCES[4].parts[0]); assert.equal(half.id, 's5'); assert.ok(half.cover < 0.8);
  assert.equal(sentenceOf('please open the garage door and play some jazz'), null);
  assert.equal(sentenceOf(''), null); assert.equal(sentenceOf(null), null);
});

test('a clean run of six whole sentences passes', () => {
  const m = turnMetrics(clean());
  assert.deepEqual([m.sentences, m.sentencesSplit, m.hostLineOnFragment, m.repliesPerSentenceMilli, m.holds], [6, 0, 0, 1000, 0]);
  assert.deepEqual(turnVerdict(m), { status: 'pass', code: 'LETS_HIM_FINISH' });
});

test("Ty's failure shape: a fragment with a host line, then the rest as its own record", () => {
  const rs = clean();
  rs[2] = rec(TURN_SENTENCES[2].parts[0], { route: { tier: 'apple-model', path: 'slow', host: 'waiting' } });
  const rest = rec(TURN_SENTENCES[2].parts[1]); rest.at = rs[2].at + 1; rs.push(rest);
  const m = turnMetrics(rs);
  assert.deepEqual([m.sentencesSplit, m.hostLineOnFragment, m.fragmentReplies, m.replies, m.repliesPerSentenceMilli], [1, 1, 2, 7, Math.round(7 / 6 * 1000)]);
  assert.equal(turnVerdict(m).code, 'SENTENCES_SPLIT');
});

test('late revisions by outcome, and holds', () => {
  const o = (lateRevision) => ({ outcome: { delivery: 'heard', lateRevision } });
  const rs = [rec(`${full(0)}?`, o('joined')), rec(`${full(1)}?`, o('new-turn')), rec(`${full(2)}?`, o('absorbed')), rec(`${full(3)}?`, o('restarted')), rec(`${full(4)}?`, o('joined')),
    rec(`${full(5)}?`, { route: { request: 'hold' } })];
  const m = turnMetrics(rs);
  assert.deepEqual([m.lateJoined, m.lateNewTurn, m.lateAbsorbed, m.lateRestarted, m.holds], [2, 1, 1, 1, 1]);
});

test('voice-log events give the native counts and the longest result gap', () => {
  const ev = [
    { kind: 'result', at: 1000 }, { kind: 'result', at: 1300 }, { kind: 'result', at: 3300 },
    { kind: 'close', at: 3400, voiced: true, provisional: true }, { kind: 'close', at: 3500, voiced: false, fallback: 'quiet-input' },
    { kind: 'result', at: 9000 }, { kind: 'result', at: 9100 },
    { kind: 'late', at: 9200, outcome: 'reopened' }, { kind: 'late', at: 9300, outcome: 'newTurn' }, { kind: 'late', at: 9400, outcome: 'absorbed' },
    { kind: 'segmentStart', at: 9500, ack: true }, { kind: 'segmentStart', at: 9600 }, { kind: 'bargeIn', at: 9700 }, { kind: 'timerFired', at: 9800 }, { kind: 'suppressed', at: 9900 },
  ];
  const m = turnMetrics(clean(), ev);
  assert.deepEqual([m.voiceLogEvents, m.closes, m.provisionalCloses, m.closesWhileVoiced, m.closesOnQuietFallback], [15, 2, 1, 1, 1]);
  assert.deepEqual([m.nativeReopened, m.nativeNewTurn, m.nativeAbsorbed, m.ackSegments, m.bargeIns, m.closeTimerFires, m.suppressedTurns], [1, 1, 1, 1, 1, 1, 1]);
  assert.equal(m.longestResultGapMs, 2000, 'the gap across a close is not counted');
  assert.equal('closes' in turnMetrics(clean()), false, 'no log read: no native counts');
});

test('each fault has its own verdict code', () => {
  assert.deepEqual(turnVerdict(turnMetrics([])), { status: 'not-run', code: 'NO_SCRIPTED_TURNS_FOUND' });
  assert.equal(turnVerdict(turnMetrics(clean().slice(0, 5))).code, 'SOME_SENTENCES_NOT_FOUND');
  const split = clean(); split[3] = rec(TURN_SENTENCES[3].parts[0]); assert.equal(turnVerdict(turnMetrics(split)).code, 'SENTENCES_SPLIT');
  const host = [...clean(), rec(TURN_SENTENCES[3].parts[0], { route: { host: 'waiting' } })];
  assert.equal(turnVerdict(turnMetrics(host)).code, 'HOST_LINE_ON_FRAGMENT');
  assert.equal(turnVerdict(turnMetrics([...clean(), rec(`${full(1)}?`)])).code, 'MORE_THAN_ONE_REPLY_PER_SENTENCE');
});

function ctxFor(records, events, extra = {}) {
  const root = mkdtempSync(join(tmpdir(), 'turn1-'));
  const urls = [];
  const fetchImpl = async (url) => { const u = new URL(url); urls.push(u.pathname);
    if (u.pathname === '/tai/telemetry/turns') return Response.json({ turns: records });
    if (u.pathname === '/tai/speech/voice-log') return Response.json({ events });
    return Response.json({ days: 30 }); };
  return { root, urls, ctx: { root, fetchImpl, silent: true, out: { write() {} }, now: () => 1_000_000, ask: async () => 'y', ...extra } };
}

test('the step reads turns and the voice log; the receipt keeps every metric and no sentence text', async () => {
  const { root, urls, ctx } = ctxFor(clean().map((r) => ({ ...r, at: r.at + 10_000_000 })), [{ kind: 'close', at: 5, voiced: true }]);
  try {
    const out = await turnStep({ ...ctx, now: () => 1_000_000 });
    // The step only counts records after the moment it asked (now = 1,000,000): all of the above are later.
    assert.deepEqual([out.status, out.code], ['pass', 'LETS_HIM_FINISH']);
    assert.ok(urls.includes('/tai/speech/voice-log')); assert.equal(out.metrics.voiceLogRead, true); assert.equal(out.metrics.closesWhileVoiced, 1);
    const sane = sanitizeResult('turn', { ...out, durationMs: 1 });
    assert.deepEqual(Object.keys(sane.metrics), Object.keys(out.metrics), 'nothing dropped');
    const keys = Object.keys(out.metrics); assert.ok(keys.length <= 64, String(keys.length));
    for (const k of keys) { assert.match(k, /^[a-z][a-zA-Z0-9_]{0,47}$/); assert.ok(['number', 'boolean'].includes(typeof out.metrics[k]), k); }
    const text = JSON.stringify(sane).toLowerCase();
    for (const s of TURN_SENTENCES) for (const p of s.parts) assert.ok(!text.includes(p.toLowerCase()), p);
    assert.deepEqual(await turnStep({ ...ctx, ask: async () => 's' }), { status: 'not-run', code: 'OWNER_SKIPPED' });
    assert.deepEqual(await turnStep({ ...ctx, ask: null }), { status: 'not-run', code: 'OWNER_CHECK_NEEDED' });
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the stage list', () => {
  const { list } = loadProbeList(KIT_ROOT);
  assert.deepEqual(list.stages['turn-1'], ['kit-self-check', 'locai-launcher', 'native-apps-build', 'turn']);
  assert.equal(list.probes.turn.module, 'scripts/probe/probes/turn.mjs'); assert.equal(list.probes.turn.platform, 'darwin');
});
