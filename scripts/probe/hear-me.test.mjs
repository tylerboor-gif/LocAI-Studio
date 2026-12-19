// v6.8.8.9 session 9 (0.9), $0, no Mac, no model, no microphone. The step `hear-me` (scripts/probe/probes/hear-me.mjs).
// The launcher here is the real one (locai-tai-services.mjs, its /tai/speech/* routes and /tai/speech/turn-clips) with
// LocAI Voice's stand-in (fixture-broker.mjs) under the real supervisor and ledger, so the clip is kept, handed over once
// and dropped by the same operations LocAI Voice has (native-operations.mjs, rule 22). Only the model on this Mac is a
// stand-in: its /tai/local/generate takes the turn's clip by reference through the launcher's clip source, as
// locai-qwen-service.mjs does, and "hears" what the test said for that turn. Ty's reading is the stand-in's `simulate`.
// Proves: the list entry (stage turn-1, darwin, named to run); the receipt's shape (numbers only, at most 64, names in the
// kit's form, the privacy check finds nothing, no sentence or word in it); the counts the stand-ins were built to give;
// the scoring on made-up words; no clip or transcript kept (a drop after every ask, the clip gone from the stand-in Voice,
// the turn-clips setting put back as found, the probe never handed a clip's bytes); the stand-in Voice answers turnClips,
// turnClip and turnClipDrop as LocAI Voice's Swift does; the NOT RUN paths.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTaiServices } from '../locai-tai-services.mjs';
import { NATIVE_OPERATIONS, nativeOperationProblem } from '../tai-native/native-operations.mjs';
import { runStage, KIT_ROOT } from './kit.mjs';
import { buildReceipt, receiptShapeProblems, renderComment, privacyFindings, sanitizeResult } from './receipt.mjs';
import { run, HEAR_SENTENCES, HEAR_ASK, HEAR_SYSTEM, hearWords, wordsHeard, scoreSentence, hearMetrics, turnClipMs, closeOnAudioClock, unsureThreshold } from './probes/hear-me.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const probeList = JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'probe-list.json'), 'utf8'));
const profiles = JSON.parse(readFileSync(join(root, 'scripts', 'local-models.json'), 'utf8'));   // the file the step reads (rule 22)
const GEMMA = 'gemma4-e4b';
const H = { 'x-locai-client': 'locai-app', 'content-type': 'application/json' };
const METRIC = /^[a-z][a-zA-Z0-9_]{0,47}$/;

/* What "Ty" says for each sentence (the transcriber's words), and what the stand-in model writes from the clip.
   Sentences 1-8 the transcriber gets whole; 9-12 it gets one word wrong. The model: whole on 1-7, a word wrong on 8 (where
   the transcriber was right), whole on 9 and 10 (where it was wrong), a word wrong on 11 and 12. */
const swap = (text, from, to) => { assert.ok(text.includes(from), `${from} in "${text}"`); return text.replace(from, to); };
const PLAN = HEAR_SENTENCES.map((s, i) => {
  const k = s.keys[1];
  const heard = i < 8 ? s.text : swap(s.text, k, 'something');
  const model = i < 7 ? s.text : i === 7 ? swap(s.text, s.keys[0], 'Olive') : i < 10 ? s.text : swap(s.text, k, 'nothing');
  return { heard, model };
});

/** The real launcher's speech services with the stand-in Voice, plus a stand-in model on this Mac. */
async function boot({ audio = true } = {}) {
  const env = { LOCAI_TAI_SPEECH_FIXTURE: '1', LOCAI_TAI_VOICE_PATH: 'broker' };
  let clipSource = null;
  const tai = createTaiServices({ selfRoot: root, envValue: (k) => env[k], qwen: { setClipSource: (f) => { clipSource = typeof f === 'function' ? f : null; } } });
  const said = new Map();   // turnId → what the stand-in model hears in that turn's clip (the test's own record)
  const log = { requests: [], generate: [], clipsHanded: 0, clipsEmpty: 0 };
  const local = async (path, body, res) => {
    const json = (c, b) => { res.statusCode = c; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(b)); };
    if (path === '/tai/local/status') return json(200, { state: 'ready', configured: { profileKnown: true, pythonExists: true, modelExists: true, profile: GEMMA, profiles: profiles.profiles.map((p) => ({ key: p.key, pythonExists: true, modelExists: true })) },
      health: { features: { tools: { enabled: true }, audio: { enabled: audio } } } });
    if (path === '/tai/local/launch' || path === '/tai/local/stop') return json(200, { ok: true });
    if (path !== '/tai/local/generate') return json(404, {});
    log.generate.push(JSON.parse(JSON.stringify(body)));
    // As locai-qwen-service.mjs: a clip named by reference is fetched from LocAI Voice through the launcher's clip source.
    let clipMs = null, heard = '';
    if (body.audio && typeof body.audio.turnId === 'string') {
      const c = clipSource ? await clipSource(body.audio.turnId, body.audio.ms).catch(() => null) : null;
      if (c && Buffer.from(c.data, 'base64').subarray(0, 4).toString() === 'RIFF') { clipMs = c.ms; log.clipsHanded++; heard = said.get(body.audio.turnId) ?? ''; } else { clipMs = 0; log.clipsEmpty++; }
    }
    res.writeHead(200, { 'content-type': 'application/x-ndjson', ...(clipMs != null ? { 'x-locai-clip-ms': String(clipMs) } : {}) });
    res.end([{ type: 'started' }, { type: 'text', text: heard || 'I could not hear anything.' }, { type: 'metrics', firstGeneratedTokenMs: 700 }, { type: 'completed', metrics: { completionMs: 90 } }].map((l) => JSON.stringify(l)).join('\n') + '\n');
  };
  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (url.pathname.startsWith('/tai/local/')) {
      let raw = ''; for await (const c of req) raw += c;
      return local(url.pathname, raw ? JSON.parse(raw) : null, res);
    }
    const json = (c, b) => { if (!res.headersSent) { res.statusCode = c; res.setHeader('content-type', 'application/json'); } res.end(JSON.stringify(b)); };
    if (!await tai.handle(url, req, json, res)) json(404, {});
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const fetchImpl = (u, init = {}) => {
    const path = String(u).replace('http://127.0.0.1:8890', '');
    log.requests.push({ path: path.split('?')[0], body: init.body ? JSON.parse(init.body) : null });
    return fetch(base + path, init);
  };
  const post = async (path, body) => { const r = await fetch(base + path, { method: 'POST', headers: H, body: JSON.stringify(body) }); return { status: r.status, body: await r.json().catch(() => null) }; };
  /** Ty reads the shown sentence: the stand-in Voice turns it into a turn (partials, a final, and the clip kept at its close). */
  let turn = 0;
  const speak = async (text, model) => { said.set(`apple-u${++turn}`, model); await post('/tai/speech/command', { cmd: 'simulate', text }); };
  const voice = (op, args = {}) => tai.native.supervisor.invoke('voice', 'voice', op, args, { deadlineMs: 2000, launch: false, record: false });
  const close = async () => { await tai.native.shutdown(); tai.shutdown?.(); await new Promise((r) => server.close(() => r())); };
  return { fetchImpl, log, post, speak, voice, close, base, said, turnNow: () => turn };
}

/** A terminal that reads the sentence shown aloud (the stand-in microphone), and keeps what was written to it. */
function terminal(L, plan = PLAN, { silentAt = null } = {}) {
  const lines = [];
  return { lines, write(t) {
    lines.push(String(t));
    const m = /\((\d+) of \d+\) Read aloud: "(.*)"/.exec(String(t));
    if (m) { const i = Number(m[1]) - 1; assert.equal(m[2], HEAR_SENTENCES[i].text, 'the sentence shown is the made-up one'); if (i !== silentAt) setTimeout(() => { void L.speak(plan[i].heard, plan[i].model); }, 30); }
  } };
}
const ctxOf = (L, out, extra = {}) => ({ platform: 'darwin', twin: true, root, fetchImpl: L.fetchImpl, out, ask: async () => 'y', localModel: GEMMA, pollMs: 5, settleMs: 30, quietMs: 250, sentenceWaitMs: 4000, ...extra });

const L = await boot();
after(async () => { await L.close(); });

test('the list entry: stage turn-1 (last), a darwin module that exists, run only when named (withCalls), its own step, the command in its title', () => {
  const d = probeList.probes['hear-me'];
  assert.ok(d, 'hear-me is in the list');
  assert.deepEqual([d.kind, d.platform, d.withCalls, d.module], ['module', 'darwin', true, 'scripts/probe/probes/hear-me.mjs']);
  assert.ok(!('partOf' in d), 'its own step: --only turn does not run it'); assert.ok(!('requires' in d));
  assert.ok(existsSync(join(root, d.module))); assert.ok(d.timeoutSec >= 600 && d.timeoutSec <= 3600);
  assert.match(d.title, /--only hear-me --model gemma4-e4b/); assert.match(d.title, /0 private-cloud calls/);
  assert.equal(probeList.stages['turn-1'].at(-1), 'hear-me'); assert.equal(probeList.stages['turn-1'].filter((x) => x === 'hear-me').length, 1);
  assert.ok(profiles.profiles.find((p) => p.key === GEMMA)?.audio === true, 'the model the command names takes a clip');
});

test('through runStage: not named, it does not run (ASKED_FOR_ONLY) and touches nothing; named on Linux, PLATFORM', async () => {
  const list = { trackingIssue: 101, probes: { 'hear-me': probeList.probes['hear-me'] }, stages: { mini: ['hear-me'] } };
  const logDir = mkdtempSync(join(tmpdir(), 'locai-hear-me-test-'));
  try {
    const before = L.log.requests.length;
    const base = { root: KIT_ROOT, stage: 'mini', list, identity: {}, platform: 'darwin', logDir, fetchImpl: L.fetchImpl, out: { write() {} }, exec: () => ({ status: 0 }) };
    const [a] = await runStage(base);
    assert.deepEqual([a.status, a.code], ['not-run', 'ASKED_FOR_ONLY']);
    const [b] = await runStage({ ...base, platform: 'linux', only: ['hear-me'] });
    assert.deepEqual([b.status, b.code], ['not-run', 'PLATFORM']);
    assert.equal(L.log.requests.filter((r, i) => i >= before && r.path.startsWith('/tai/speech')).length, 0, 'no speech route was asked');
  } finally { rmSync(logDir, { recursive: true, force: true }); }
});

let measured = null;
test('a run end to end: twelve sentences shown, heard, asked with their clips and scored; the counts the stand-ins were built to give', async () => {
  const from = L.log.requests.length, gen = L.log.generate.length, out = terminal(L);
  const r = await run(ctxOf(L, out));
  measured = { r, requests: L.log.requests.slice(from), generate: L.log.generate.slice(gen), lines: out.lines };
  assert.deepEqual([r.status, r.code], ['pass', 'MEASURED']);
  const m = r.metrics;
  assert.equal(m.sentencesShown, 12); assert.equal(m.sentencesHeard, 12); assert.equal(m.sentencesSplit, 0); assert.equal(m.sentencesScored, 12);
  assert.equal(m.gemmaAsked, 12); assert.equal(m.gemmaFailed, 0); assert.equal(m.clipsMissing, 0); assert.equal(m.clipsDropped, 12);
  assert.equal(m.transcriberSentencesRight, 8); assert.equal(m.transcriberWrong, 4); assert.equal(m.gemmaSentencesRight, 9);
  assert.equal(m.gemmaRightWhereTranscriberWrong, 2); assert.equal(m.gemmaWrongWhereTranscriberRight, 1);
  assert.equal(m.gemmaRightWhereWrongPercent, 50); assert.equal(m.gemmaWrongWhereRightPercent, 12.5);
  assert.equal(m.barMet, 0, 'wrong on one the transcriber got right: the bar is not met');
  const words = HEAR_SENTENCES.reduce((n, s) => n + hearWords(s.text).length, 0);
  assert.equal(m.wordsShown, words);
  assert.equal(m.transcriberWordsPercent, Math.round(((words - 4) / words) * 1000) / 10, 'one word missed in each of four');
  assert.equal(m.gemmaWordsPercent, Math.round(((words - 3) / words) * 1000) / 10, 'one word missed in each of three');
  assert.equal(m.wordsGemmaOnly, 2); assert.equal(m.wordsTranscriberOnly, 1);
  assert.equal(m.keysShown, 24); assert.equal(m.transcriberKeysRight, 20); assert.equal(m.gemmaKeysRight, 21);
  assert.equal(m.askMaxMs >= m.askMedianMs && m.askMedianMs >= 0, true); assert.equal(m.firstWordMedianMs, 700);
  assert.ok(m.clipMedianMs > 3000, 'a clip of his turn with time to spare');
  // Z7: the stand-in Voice's finals carry no word range, so no turn length is known: each is asked by the sentence's estimate and counted.
  assert.equal(m.turnsUnstamped, 12); assert.equal(m.turnMedianMs, -1); assert.equal(m.clipOverTurnMedianMs, -1);
  assert.equal(m.confidenceTurns, 0, 'the stand-in Voice says no confidence (as a build without the SDK spelling)');
  assert.equal(m.thresholdMilli, Math.round(unsureThreshold(root) * 1000));
  assert.equal(m.closesLogged, 0, 'the stand-in Voice keeps no voice log');
  assert.equal(m.modelProfile, profiles.profiles.findIndex((p) => p.key === GEMMA) + 1);
});

test('the receipt: numbers only, at most 64, names in the kit\'s form, the shape and privacy checks clean, and no sentence or word of his in it', () => {
  assert.ok(measured, 'the end-to-end run ran first');
  const { r } = measured, m = r.metrics;
  assert.ok(Object.keys(m).length <= 64, `${Object.keys(m).length} numbers`);
  for (const [k, v] of Object.entries(m)) { assert.match(k, METRIC); assert.ok(typeof v === 'number' && Number.isFinite(v), `${k} is a number`); }
  const row = sanitizeResult('hear-me', { ...r, durationMs: 1000 });
  assert.deepEqual(Object.keys(row.metrics).sort(), Object.keys(m).sort(), 'the kit keeps every number');
  const receipt = buildReceipt({ identity: { commit: 'a'.repeat(40), tree: 'b'.repeat(40), dirty: false, expectedCommit: 'a'.repeat(40) }, stage: 'turn-1', probeListSha256: 'c'.repeat(64),
    mac: { macos: '27.2', build: '26B123', chip: 'x', locaiVersion: '6.8.8.9', platform: 'darwin' }, results: [{ ...r, id: 'hear-me', durationMs: 1000 }], startedAt: '2026-12-19T10:00:00.000Z', finishedAt: '2026-12-19T10:05:00.000Z' });
  assert.deepEqual(receiptShapeProblems(receipt), []);
  const comment = renderComment(receipt);
  assert.deepEqual(privacyFindings(comment), []);
  const text = JSON.stringify(receipt) + comment;
  for (const s of HEAR_SENTENCES) for (const k of [...s.keys, 'something', 'nothing', 'Olive']) assert.ok(!text.includes(k), `"${k}" is not in the receipt`);
});

test('nothing kept: the probe asks by reference and never holds a clip; a drop after every ask; the stand-in Voice holds no clip after; the setting put back as found; the terminal shows only the made-up sentences and numbers', async () => {
  assert.ok(measured, 'the end-to-end run ran first');
  const { requests, generate, lines } = measured;
  assert.equal(generate.length, 12);
  for (const b of generate) {
    assert.deepEqual(Object.keys(b.audio).sort(), ['ms', 'turnId'], 'a reference, never the clip\'s bytes'); assert.match(b.audio.turnId, /^apple-u\d+$/);
    assert.ok(b.audio.ms > 0 && b.audio.ms <= 30000); assert.ok(!('data' in b.audio));
    assert.equal(b.messages.length, 2); assert.equal(b.messages[0].content, HEAR_SYSTEM); assert.equal(b.messages[1].content, HEAR_ASK);
    assert.equal(b.temperature, 0); assert.match(b.requestId, /^hear-me-s\d+-/); assert.ok(!('tools' in b), 'a measure of hearing, no tools');
  }
  const clips = requests.filter((x) => x.path === '/tai/speech/turn-clips');
  assert.deepEqual(clips[0].body, { drop: true }, 'it reads the setting as found first (a drop changes nothing else)');
  assert.deepEqual(clips[1].body, { enabled: true }, 'turn clips on for its own capture');
  assert.ok(clips.filter((x) => x.body.drop === true).length >= 1 + 12 + 1, 'a drop after each of the twelve asks, and one at the end');
  assert.deepEqual(clips.at(-1).body, { enabled: false }, 'put back as found (off)');
  const commands = requests.filter((x) => x.path === '/tai/speech/command').map((x) => x.body.cmd);
  assert.deepEqual(commands, ['hello', 'start', 'stop'], 'one capture session, stopped at the end');
  // The stand-in Voice: nothing kept for any turn of the run, and the ring off again.
  for (let n = 1; n <= L.turnNow(); n++) await assert.rejects(L.voice('turnClip', { turnId: `apple-u${n}`, ms: 2000 }), /No clip is kept/);
  assert.equal((await L.post('/tai/speech/turn-clips', { drop: true })).body.enabled, false);
  // The terminal: the made-up sentences to read, and numbers; never what the transcriber or the model wrote.
  const shown = lines.join('\n');
  for (const w of ['something', 'nothing', 'Olive wants', 'could not hear']) assert.ok(!shown.includes(w), `"${w}" was not shown`);
  assert.equal(lines.filter((l) => /Read aloud:/.test(l)).length, 12);
});

test('a sentence not heard is counted and not asked; the setting found on is put back on', async () => {
  await L.post('/tai/speech/turn-clips', { enabled: true });
  try {
    const gen = L.log.generate.length, out = terminal(L, PLAN, { silentAt: 2 });
    const r = await run(ctxOf(L, out, { sentenceWaitMs: 600 }));
    assert.deepEqual([r.status, r.code], ['pass', 'MEASURED']);
    assert.equal(r.metrics.sentencesHeard, 11); assert.equal(r.metrics.gemmaAsked, 11); assert.equal(L.log.generate.length - gen, 11);
    assert.equal((await L.post('/tai/speech/turn-clips', { drop: true })).body.enabled, true, 'his setting, found on, is on again');
  } finally { await L.post('/tai/speech/turn-clips', { enabled: false }); }
});

test('NOT RUN: skipped, nobody at the keyboard, a model that takes no clip, a LocAI voice session open (the setting put back), Linux', async () => {
  const out = { write() {} };
  assert.deepEqual(await run(ctxOf(L, out, { ask: async () => 's' })), { status: 'not-run', code: 'OWNER_SKIPPED' });
  assert.deepEqual(await run(ctxOf(L, out, { ask: null })), { status: 'not-run', code: 'OWNER_CHECK_NEEDED' });
  assert.deepEqual(await run({ ...ctxOf(L, out), platform: 'linux', twin: false }), { status: 'not-run', code: 'PLATFORM' });
  const deaf = await boot({ audio: false });
  try {
    const r = await run(ctxOf(deaf, out));
    assert.deepEqual([r.status, r.code], ['not-run', 'AUDIO_UNSUPPORTED']);
    assert.equal(deaf.log.requests.filter((x) => x.path === '/tai/speech/turn-clips').length, 0, 'nothing turned on');
  } finally { await deaf.close(); }
  // Another view already listens to LocAI Voice's events.
  const ac = new AbortController(), held = await fetch(`${L.base}/tai/speech/events`, { headers: H, signal: ac.signal });
  try {
    assert.equal(held.status, 200);
    const r = await run(ctxOf(L, out));
    assert.deepEqual([r.status, r.code], ['not-run', 'SPEECH_STREAM_BUSY']);
    assert.equal((await L.post('/tai/speech/turn-clips', { drop: true })).body.enabled, false, 'turn clips put back off');
  } finally { ac.abort(); await held.body?.cancel().catch(() => undefined); }
});

test('the stand-in Voice answers turnClips, turnClip and turnClipDrop as LocAI Voice does (VoiceModule.swift), and they are operations the ledger knows', async () => {
  for (const op of ['turnClips', 'turnClip', 'turnClipDrop', 'start', 'stop', 'hello']) { assert.ok(NATIVE_OPERATIONS.voice.includes(op), op); assert.equal(nativeOperationProblem('voice', op), null); }
  const swift = readFileSync(join(root, 'scripts', 'tai-native', 'Voice', 'VoiceModule.swift'), 'utf8');
  assert.match(swift, /t\.onClose = \{[^\n]*self\?\.keptClip = \(id, r\.snapshot\(\)\)/, 'Swift keeps a turn\'s clip at its close while the ring is on');
  assert.match(swift, /case "turnClip":[\s\S]{0,200}call\.fail\("invalid", "turnClip needs turnId"[\s\S]{0,200}call\.fail\("not-found", "No clip is kept for that turn\."/);
  assert.match(swift, /let ms = max\(500, min\(Listener\.clipSeconds \* 1000, \(\(cmd\["ms"\] as\? Int\) \?\? Listener\.clipSeconds \* 1000\) \+ 500\)\)/);
  await L.post('/tai/speech/command', { cmd: 'hello' });
  await L.post('/tai/speech/command', { cmd: 'start', maxSeconds: 60 });
  try {
    assert.deepEqual((await L.voice('turnClips', { enabled: false })).result, { enabled: false, seconds: 30, fixture: true });
    await L.speak('a made up turn with the ring off', '');
    await assert.rejects(L.voice('turnClip', { turnId: `apple-u${L.turnNow()}` }), /No clip is kept/, 'ring off: nothing kept at the close');
    assert.equal((await L.voice('turnClips', { enabled: true })).result.enabled, true);
    await L.speak('a made up turn with the ring on', '');
    const id = `apple-u${L.turnNow()}`;
    await assert.rejects(L.voice('turnClip', {}), (e) => /turnClip needs turnId/.test(e.message));
    await assert.rejects(L.voice('turnClip', { turnId: 'apple-u0' }), /No clip is kept/, 'another turn\'s clip is not handed');
    const clip = (await L.voice('turnClip', { turnId: id, ms: 2000 })).result;
    assert.equal(clip.format, 'wav'); assert.equal(clip.ms, 2500, 'his turn\'s length and half a second');
    const wav = Buffer.from(clip.data, 'base64'); assert.equal(wav.subarray(0, 4).toString(), 'RIFF'); assert.equal(wav.readUInt32LE(24), 16000); assert.equal(wav.readUInt16LE(22), 1);
    await assert.rejects(L.voice('turnClip', { turnId: id, ms: 2000 }), /No clip is kept/, 'handed once, then gone');
    await L.speak('another made up turn', '');
    assert.deepEqual((await L.voice('turnClipDrop')).result, { dropped: true });
    await assert.rejects(L.voice('turnClip', { turnId: `apple-u${L.turnNow()}` }), /No clip is kept/, 'dropped');
    await L.speak('one more made up turn', '');
    await L.voice('turnClips', { enabled: false });
    await assert.rejects(L.voice('turnClip', { turnId: `apple-u${L.turnNow()}` }), /No clip is kept/, 'the ring off drops what was kept');
  } finally { await L.post('/tai/speech/command', { cmd: 'stop' }); }
});

test('the scoring on made-up words: in order, case, accents and apostrophes; an added word; the keys; the twelve sentences', () => {
  assert.deepEqual(hearWords('Café, near GREENWICH — it\'s raining!'), ['cafe', 'near', 'greenwich', 'its', 'raining']);
  const s = { text: 'Ask Nora to pick up the cardamom.', keys: ['Nora', 'cardamom'] };
  assert.deepEqual(scoreSentence('ask nora to pick up the cardamom', s), { hit: [true, true, true, true, true, true, true], right: 7, of: 7, whole: true, keys: 2 });
  const swapped = scoreSentence('Ask Laura to pick up the cardamom.', s);
  assert.deepEqual([swapped.right, swapped.whole, swapped.keys], [6, false, 1]);
  const added = scoreSentence('Sure: ask Nora to pick up the cardamom.', s);
  assert.deepEqual([added.right, added.whole, added.keys], [7, false, 2], 'every word heard, but not the sentence only');
  assert.deepEqual(wordsHeard('the cardamom ask nora', s.text), [false, false, false, false, false, true, true], 'out of order is not right');
  assert.equal(scoreSentence('', s).right, 0);
  assert.equal(HEAR_SENTENCES.length, 12); assert.equal(new Set(HEAR_SENTENCES.map((x) => x.text)).size, 12);
  for (const x of HEAR_SENTENCES) {
    assert.equal(x.keys.length, 2); for (const k of x.keys) assert.ok(hearWords(x.text).includes(hearWords(k)[0]), `${k} is in "${x.text}"`);
    assert.ok(!/\d/.test(x.text), 'no numbers'); assert.ok(!/'/.test(x.text), 'no contractions');
  }
});

test('the numbers from rows: the bar, the confidence against right and wrong, the threshold read and never changed, a split, a failed ask', () => {
  const s = HEAR_SENTENCES[0], right = scoreSentence(s.text, s), wrong = scoreSentence(s.text.replace('cardamom', 'cinnamon'), s);
  const row = (t, g, confidence, extra = {}) => ({ heard: true, split: false, asked: true, ok: true, dropped: true, keysOf: 2, clipMs: 4000, turnMs: 3500, askMs: 900, firstMs: 600, confidence, t, g, ...extra });
  const rows = [row(wrong, right, 0.31), row(wrong, right, 0.62), row(wrong, wrong, 0.44), row(wrong, wrong, 0.4), row(right, right, 0.9), row(right, right, 0.55, { split: true }),
    { heard: false, split: false, asked: false, ok: false, dropped: false, keysOf: 2, t: null, g: null, confidence: null }, row(right, null, 0.8, { ok: false, askMs: undefined })];
  const m = hearMetrics(rows, 0.5);
  assert.equal(m.sentencesShown, 8); assert.equal(m.sentencesHeard, 7); assert.equal(m.sentencesSplit, 1); assert.equal(m.gemmaFailed, 1); assert.equal(m.sentencesScored, 6);
  assert.equal(m.transcriberWrong, 4); assert.equal(m.gemmaRightWhereTranscriberWrong, 2); assert.equal(m.gemmaWrongWhereTranscriberRight, 0);
  assert.equal(m.barMet, 1, 'right on half of those the transcriber got wrong, wrong on none it got right');
  assert.equal(m.confidenceTurns, 6); assert.equal(m.confidenceWrongMaxMilli, 620); assert.equal(m.confidenceRightMinMilli, 550);
  assert.equal(m.confidenceWrongMedianMilli, 420); assert.equal(m.confidenceRightMedianMilli, 725);
  assert.equal(m.thresholdMilli, 500); assert.equal(m.wrongUnderThreshold, 3); assert.equal(m.rightUnderThreshold, 0); assert.equal(m.sentUnderThresholdGemmaFixed, 1);
  assert.equal(m.askMedianMs, 900); assert.equal(m.firstWordMedianMs, 600); assert.equal(m.clipMedianMs, 4000);
  assert.equal(m.turnMedianMs, 3500); assert.equal(m.clipOverTurnMedianMs, 500, 'Voice\'s half second before his first word'); assert.equal(m.turnsUnstamped, 0);
  const unstamped = hearMetrics([row(right, right, 0.9, { turnMs: null }), row(right, right, 0.9, { turnMs: 2000, clipMs: 2400 })], null);
  assert.deepEqual([unstamped.turnMedianMs, unstamped.clipOverTurnMedianMs, unstamped.turnsUnstamped], [2000, 400, 1]);
  assert.ok(!('thresholdMilli' in hearMetrics(rows, null)));
  assert.equal(hearMetrics([], null).barMet, 0); assert.equal(hearMetrics([], null).gemmaRightWhereWrongPercent, -1);
  assert.equal(unsureThreshold(root), Number(/HEARD_UNSURE_BELOW = ([0-9.]+)/.exec(readFileSync(join(root, 'src', 'utils', 'tai', 'heard.ts'), 'utf8'))[1]), 'read from heard.ts as it is');
  assert.equal(unsureThreshold(join(root, 'no-such-folder')), null);
  // Z7: asked as the app asks: from his first word's start to the (last) turn's close, on LocAI Voice's audio clock.
  assert.deepEqual(turnClipMs([{ audioMs: [1000, 3500], closeMs: 5200 }], s), { ms: 4200, turnMs: 4200 }, 'his words end well before the close: the length runs to the close');
  assert.deepEqual(turnClipMs([{ audioMs: [1000, 2000], closeMs: 2900 }, { audioMs: [2500, 4000], closeMs: 5600 }], s), { ms: 4600, turnMs: 4600 }, 'a split turn: its first word to the last turn\'s close');
  assert.deepEqual(turnClipMs([{ audioMs: [1000, 3500] }], s), { ms: 2500, turnMs: null }, 'no close on the clock: his words\' span, as the app falls back');
  assert.deepEqual(turnClipMs([{ audioMs: [1000, 3500], closeMs: 400 }], s), { ms: 2500, turnMs: null }, 'a close before his first word (the clock restarted): the words\' span');
  assert.deepEqual(turnClipMs([{ closeMs: 5000 }, {}], s), { ms: hearWords(s.text).length * 600 + 1000 + 3000, turnMs: null }, 'no word range: the sentence\'s estimate, no turn length');
  assert.equal(closeOnAudioClock({ micAudioMs: 7000, at: 99_000 }, 90_000), 7000, 'Voice\'s own audio clock first');
  assert.equal(closeOnAudioClock({ at: 99_000 }, 90_000), 9000, 'else its event clock from micStarted');
  assert.equal(closeOnAudioClock({ at: 99_000 }, null), null, 'no anchor (input reopened, or stopped): unknown');
});
