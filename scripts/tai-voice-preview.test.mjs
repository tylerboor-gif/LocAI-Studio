// v6.8.8.11 session 2, Gate B (Ty 12-22): the launcher's cloud voice previews (scripts/tai-voice-preview.mjs), hear a voice once
// paid for once. The real service over temp folders, behind a real loopback server with the launcher's own guard and body reader
// (scripts/locai-local-services.mjs); the providers are a stub fetch that throws on any other address. No network beyond
// loopback, a made-up clock. $0.
// Proves: a miss asks the right address with the right headers and body, once, and a saved clip costs nothing and is asked for
//   never again (also after a restart); what makes two clips the same clip; Gemini's WAV is kept as sent and raw PCM is given its
//   header; an answer that is not audio is refused and nothing is saved; Zero-egress (from the page or the launcher's record,
//   or a record that cannot be read) blocks a miss and never a hit; the key is asked for, never kept, logged or answered; two
//   asks at once make one call and one spend row; spend rows stay until acknowledged; the cache is bounded, drops the longest
//   unused and survives damage; clear removes clips only; the route refuses what it should; createTaiServices mounts it.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createVoicePreviews, wavOf, zeroEgressWhy, XAI_TTS_URL, GEMINI_TTS_URL, MAX_CLIPS, MAX_BYTES, MAX_AUDIO_BYTES } from './tai-voice-preview.mjs';
import { previewText, previewVoice, previewUsd, previewIdentity, GEMINI_TTS_PRICE_CHANGE_AT, XAI_TTS_USD_PER_CHAR, XAI_REALTIME_VOICES, PREVIEW_TEXT_MAX } from './tai-voice-preview-rules.mjs';
import { guardRequest, readBoundedJson } from './locai-local-services.mjs';
import { createVaultService } from './locai-vault-service.mjs';
import { vaultMark } from './tai-native/vault-mark.mjs';
import { GEMINI_LIVE_VOICES } from './gemini-live-wire.mjs';

const NOW = Date.UTC(2026, 5, 1, 12);   // a made-up fixed time, before Google's price change
const made = [];
const tmp = () => { const d = mkdtempSync(join(tmpdir(), 'locai-voice-preview-test-')); made.push(d); return d; };
after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }); });

const MP3 = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(61, 7)]);
const pcm = (seconds) => Buffer.alloc(Math.round(seconds * 24000) * 2, 1);
const WAV = wavOf(pcm(0.5), 24000);
const mp3Answer = (bytes = MP3) => new Response(bytes, { status: 200, headers: { 'Content-Type': 'audio/mpeg' } });
const geminiAnswer = (audio = WAV, mimeType = 'audio/wav', usageMetadata) => Response.json({ candidates: [{ content: { parts: [{ inlineData: { mimeType, data: audio.toString('base64') } }] } }], ...(usageMetadata ? { usageMetadata } : {}) });

/** Stub providers: the two addresses only. */
function providers({ xai = () => mp3Answer(), gemini = () => geminiAnswer() } = {}) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url: String(url), init, body: init?.body ? JSON.parse(init.body) : undefined });
    if (String(url) === XAI_TTS_URL) return xai(init);
    if (String(url) === GEMINI_TTS_URL) return gemini(init);
    throw new Error(`no network in this test: ${url}`);
  };
  return { calls, fetchImpl };
}
function service(o = {}) {
  const dir = o.dir ?? tmp(), p = o.p ?? providers(o.answers), logs = [], clock = o.clock ?? { t: NOW };
  const env = o.env ?? {};
  const s = createVoicePreviews({ dir, now: () => clock.t, fetchImpl: p.fetchImpl, envValue: (k) => env[k], guardRequest, readBoundedJson, log: (m) => logs.push(String(m)), ...(o.zeroEgress ? { zeroEgress: o.zeroEgress } : {}), ...(o.limits ? { limits: o.limits } : {}) });
  return { ...s, dir, calls: p.calls, logs, clock };
}
const ask = (s, extra = {}) => s.preview({ provider: 'xai', voiceId: 'eve', text: 'Hello there.', apiKey: 'xai-SECRET-KEY', ...extra });
const gem = (s, extra = {}) => s.preview({ provider: 'gemini', voiceId: 'Despina', text: 'Hello there.', apiKey: 'goog-SECRET-KEY', ...extra });
const refusal = async (promise, code, status) => { const e = await promise.then(() => assert.fail(`expected ${code}`), (x) => x); assert.equal(e.code, code, e.message); if (status) assert.equal(e.status, status); return e; };
const filesIn = (dir) => readdirSync(dir).filter((f) => f !== 'index.json').sort();
const keyOf = (provider, voiceId, text) => createHash('sha256').update(previewIdentity(provider, voiceId, text)).digest('hex');

test('xai: a miss posts text, voice and language with a bearer key; asked again it is from the disk, $0, also after a restart', async () => {
  const s = service();
  const first = await ask(s);
  assert.equal(s.calls.length, 1); assert.equal(s.calls[0].url, 'https://api.x.ai/v1/tts');
  assert.equal(s.calls[0].init.method, 'POST'); assert.equal(s.calls[0].init.redirect, 'error'); assert.ok(s.calls[0].init.signal instanceof AbortSignal);
  assert.deepEqual(s.calls[0].init.headers, { Authorization: 'Bearer xai-SECRET-KEY', 'Content-Type': 'application/json' });
  assert.deepEqual(s.calls[0].body, { text: 'Hello there.', voice_id: 'eve', language: 'en' });
  assert.deepEqual([first.cached, first.mime, first.estimatedUsd, first.model], [false, 'audio/mpeg', 'Hello there.'.length * 0.000015, 'xai-tts']);
  assert.equal(first.audioBase64, MP3.toString('base64'));
  assert.equal(first.key, keyOf('xai', 'eve', 'Hello there.'));
  assert.deepEqual(filesIn(s.dir), [`${first.key}.mp3`]);
  const again = await ask(s);
  assert.deepEqual([again.cached, again.estimatedUsd, again.audioBase64, again.spend], [true, 0, first.audioBase64, undefined]); assert.equal(s.calls.length, 1, 'no second call');
  const restarted = service({ dir: s.dir });
  const later = await ask(restarted, { apiKey: undefined });
  assert.equal(later.cached, true, 'no key needed for a saved clip'); assert.equal(restarted.calls.length, 0);
});

test('gemini: a miss posts the exact body with the roster\'s spelling of the voice and nothing else in generationConfig', async () => {
  const s = service();
  const out = await gem(s, { voiceId: '  dESPINA ' });
  assert.equal(s.calls.length, 1); assert.equal(s.calls[0].url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-lite-tts:generateContent');
  assert.deepEqual(s.calls[0].init.headers, { 'x-goog-api-key': 'goog-SECRET-KEY', 'Content-Type': 'application/json' });
  assert.deepEqual(s.calls[0].body, { contents: [{ parts: [{ text: 'Hello there.' }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Despina' } } } } });
  assert.equal(out.mime, 'audio/wav'); assert.equal(out.audioBase64, WAV.toString('base64'), 'a WAV is kept as sent');
  assert.ok(readFileSync(join(s.dir, `${out.key}.wav`)).equals(WAV));
});

test('the same clip: spacing, line breaks and voice case do not matter; other text, voice or provider do', async () => {
  const s = service();
  const a = await gem(s, { text: 'Hello there.' });
  const b = await gem(s, { text: '  Hello\n\t there.  ', voiceId: 'DESPINA' });
  assert.equal(b.cached, true); assert.equal(b.key, a.key); assert.equal(s.calls.length, 1);
  const others = [await gem(s, { text: 'Hello there' }), await gem(s, { voiceId: GEMINI_LIVE_VOICES.find((v) => v.id !== 'Despina').id }), await ask(s), await ask(s, { voiceId: 'rex' })];
  assert.equal(new Set([a.key, ...others.map((o) => o.key)]).size, 5); assert.equal(s.calls.length, 5); assert.ok(others.every((o) => !o.cached));
});

test('rules: text bounds, both rosters and the price of a clip', () => {
  assert.equal(previewText(' a \n b '), 'a b'); assert.equal(previewText('é'), 'é'.normalize('NFC'));
  assert.equal(previewText(''), null); assert.equal(previewText('   '), null); assert.equal(previewText(5), null);
  assert.equal(previewText('x'.repeat(PREVIEW_TEXT_MAX)).length, 240); assert.equal(previewText('x'.repeat(PREVIEW_TEXT_MAX + 1)), null);
  assert.equal(GEMINI_LIVE_VOICES.length, 30);
  assert.equal(XAI_REALTIME_VOICES.length, 28); assert.deepEqual(XAI_REALTIME_VOICES.slice(0, 5), ['ara', 'eve', 'leo', 'rex', 'sal']);   // v6.8.8.11 s3 (rule 19): all 28 of xAI's built-in voices
  assert.equal(previewVoice('xai', 'Naksh'), 'naksh'); assert.equal(previewVoice('xai', 'nova'), null);
  assert.equal(previewVoice('xai', 'EVE'), 'eve'); assert.equal(previewVoice('gemini', 'eve'), null); assert.equal(previewVoice('xai', 'Despina'), null); assert.equal(previewVoice('openai', 'eve'), null);
  const text = 'x'.repeat(100), usage = { promptTokenCount: 10, candidatesTokenCount: 50 };
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-12, `${a} != ${b}`);
  assert.equal(previewUsd({ provider: 'xai', text, at: NOW }), 100 * XAI_TTS_USD_PER_CHAR);
  near(previewUsd({ provider: 'gemini', text, at: NOW, usage, seconds: 9 }), 10 * 0.5e-6 + 50 * 6e-6);
  near(previewUsd({ provider: 'gemini', text, at: NOW, seconds: 2 }), 25 * 0.5e-6 + 2 * 25 * 6e-6);
  near(previewUsd({ provider: 'gemini', text, at: NOW }), 25 * 0.5e-6 + (100 / 14) * 25 * 6e-6);
  near(previewUsd({ provider: 'gemini', text, at: GEMINI_TTS_PRICE_CHANGE_AT - 1, usage }), 10 * 0.5e-6 + 50 * 6e-6);
  near(previewUsd({ provider: 'gemini', text, at: GEMINI_TTS_PRICE_CHANGE_AT, usage }), 10 * 1e-6 + 50 * 12e-6);
  assert.equal(previewUsd({ provider: 'gemini', tier: 'free', text, at: NOW, usage }), 0);
});

test('gemini raw PCM is given a 44-byte WAV header at the rate it names', async () => {
  const raw = pcm(0.25), s = service({ answers: { gemini: () => geminiAnswer(raw, 'audio/L16;codec=pcm;rate=16000') } });
  const out = await gem(s), wav = Buffer.from(out.audioBase64, 'base64');
  assert.equal(wav.length, raw.length + 44); assert.equal(wav.toString('ascii', 0, 4), 'RIFF'); assert.equal(wav.toString('ascii', 8, 12), 'WAVE');
  assert.deepEqual([wav.readUInt32LE(4), wav.readUInt16LE(20), wav.readUInt16LE(22), wav.readUInt32LE(24), wav.readUInt32LE(28), wav.readUInt16LE(34), wav.readUInt32LE(40)], [36 + raw.length, 1, 1, 16000, 32000, 16, raw.length]);
  assert.ok(wav.subarray(44).equals(raw)); assert.equal(out.mime, 'audio/wav');
});

test('an answer that is not audio is refused, nothing is saved, and what it may have cost is kept as a row', async () => {
  const bad = [
    ['gemini', () => geminiAnswer(Buffer.from('not audio at all, just words here and more words here'), 'audio/wav')],
    ['gemini', () => geminiAnswer(Buffer.alloc(0), 'audio/wav')],
    ['gemini', () => Response.json({ candidates: [{ content: { parts: [{ text: 'no' }] } }] })],
    ['gemini', () => Response.json({ candidates: [], usageMetadata: { promptTokenCount: 4, candidatesTokenCount: 30 } }), 'no-clip'],
    ['xai', () => mp3Answer(Buffer.from('{"error":"nope"}'))],
    ['xai', () => mp3Answer(Buffer.alloc(0))],
  ];
  for (const [provider, answer, unsure = 'unknown'] of bad) {
    const s = service({ answers: { [provider]: answer } });
    await refusal(provider === 'xai' ? ask(s) : gem(s), 'NO_AUDIO', 502);
    assert.deepEqual(filesIn(s.dir), []); assert.equal(s.list().total, 0);
    const rows = s.list().spend; assert.equal(rows.length, 1); assert.equal(rows[0].unsure, unsure); assert.ok(rows[0].usd > 0);
    if (unsure === 'no-clip') assert.ok(Math.abs(rows[0].usd - (4 * 0.5e-6 + 30 * 6e-6)) < 1e-12, 'the provider\'s own counts');
    assert.equal(service({ dir: s.dir }).list().spend.length, 1, 'still there after a restart');
  }
  const free = service({ answers: { gemini: () => geminiAnswer(Buffer.alloc(0)) } });
  await refusal(gem(free, { tier: 'free' }), 'NO_AUDIO'); assert.deepEqual(free.list().spend, [], 'the free tier costs nothing');
});

test('zero-egress: the page flag, the launcher record and an unreadable record block a miss with no call, never a hit', async () => {
  assert.equal(zeroEgressWhy(undefined), null); assert.equal(zeroEgressWhy(null), null);
  assert.equal(zeroEgressWhy('{"appleCloud":true}'), null); assert.equal(zeroEgressWhy('{"zeroEgress":false}'), null);
  assert.match(zeroEgressWhy('{"zeroEgress":true}'), /Zero-egress is on/);
  for (const raw of ['{', 'null', '[]', '"x"', '{"zeroEgress":"yes"}']) assert.match(zeroEgressWhy(raw), /could not be read/, raw);
  let record = null;
  const s = service({ zeroEgress: () => zeroEgressWhy(record) });
  await ask(s);   // an absent record does not block
  assert.equal(s.calls.length, 1);
  for (const [r, flag] of [[null, true], ['{"zeroEgress":true}', false], ['damaged', false]]) {
    record = r;
    const e = await refusal(ask(s, { text: 'A new line.', zeroEgress: flag }), 'ZERO_EGRESS', 403);
    assert.match(e.message, /still play/);
    const hit = await ask(s, { zeroEgress: flag });
    assert.equal(hit.cached, true, 'a saved clip still plays');
  }
  assert.equal(s.calls.length, 1, 'nothing left the Mac');
});

test('keys: none means 412 and no call; xAI prefers the .env key; a key is never kept or logged', async () => {
  const s = service();
  for (const p of [ask(s, { apiKey: undefined }), ask(s, { apiKey: '   ' }), gem(s, { apiKey: undefined })]) await refusal(p, 'NO_API_KEY', 412);
  await refusal(ask(s, { apiKey: 'a\nb' }), 'INVALID', 422);
  assert.equal(s.calls.length, 0);
  const withEnv = service({ env: { XAI_API_KEY: 'xai-FROM-ENV' } });
  const a = await ask(withEnv); await ask(withEnv, { text: 'Two.', apiKey: undefined });
  assert.deepEqual(withEnv.calls.map((c) => c.init.headers.Authorization), ['Bearer xai-FROM-ENV', 'Bearer xai-FROM-ENV']);
  await refusal(gem(withEnv, { apiKey: undefined }), 'NO_API_KEY');   // the .env xAI key is never sent to Google
  const g = await gem(withEnv);
  const everything = JSON.stringify([a, g, withEnv.list()]) + withEnv.logs.join('\n') + readdirSync(withEnv.dir).map((f) => readFileSync(join(withEnv.dir, f), 'latin1')).join('');
  assert.doesNotMatch(everything, /SECRET-KEY|FROM-ENV/);
});

test('two asks at once: one call, one spend row, the second costs 0; a failure lets the next ask try again', async () => {
  let release; const gate = new Promise((r) => { release = r; });
  const s = service({ answers: { xai: async () => { await gate; return mp3Answer(); } } });
  const one = ask(s), two = ask(s);
  release();
  const [a, b] = await Promise.all([one, two]);
  assert.equal(s.calls.length, 1); assert.equal(a.audioBase64, b.audioBase64);
  assert.ok(a.estimatedUsd > 0); assert.ok(a.spend);
  assert.deepEqual([b.estimatedUsd, b.joined, b.spend], [0, true, undefined]);
  assert.equal(s.list().spend.length, 1);
  let fail = true;
  const t = service({ answers: { xai: () => (fail ? Response.json({ error: 'busy' }, { status: 500 }) : mp3Answer()) } });
  const x = ask(t), y = ask(t);
  await Promise.all([refusal(x, 'REFUSED', 502), refusal(y, 'REFUSED', 502)]); assert.equal(t.calls.length, 1);
  fail = false;
  assert.equal((await ask(t)).cached, false); assert.equal(t.calls.length, 2);
});

test('spend: a row per paid clip, none on the free tier; it survives clear and restart until acknowledged', async () => {
  const s = service({ answers: { gemini: () => geminiAnswer(WAV, 'audio/wav', { promptTokenCount: 8, candidatesTokenCount: 40 }) } });
  const paid = await gem(s);
  assert.ok(Math.abs(paid.estimatedUsd - (8 * 0.5e-6 + 40 * 6e-6)) < 1e-12);
  assert.deepEqual(paid.spend, { id: `tai-voice-preview-${paid.key.slice(0, 16)}-${NOW}`, at: NOW, provider: 'gemini', voiceId: 'Despina', model: 'gemini-3.8-flash-lite-tts', usd: paid.estimatedUsd, chars: 12 });
  const free = await gem(s, { text: 'On the free key.', tier: 'free' });
  assert.deepEqual([free.cached, free.estimatedUsd, free.spend], [false, 0, undefined]);
  const xaiFree = await ask(s, { tier: 'free' });   // xAI has no free tier
  assert.ok(xaiFree.spend);
  assert.deepEqual(s.list().spend.map((r) => r.id), [paid.spend.id, xaiFree.spend.id]);
  s.clear();
  const restarted = service({ dir: s.dir });
  assert.deepEqual(restarted.list().spend.map((r) => r.id), [paid.spend.id, xaiFree.spend.id]); assert.equal(restarted.list().total, 0);
  const { base, close } = await serve(restarted);
  try {
    const r = await post(base, 'previews/spend-recorded', { ids: [paid.spend.id, 'nobody'] });
    assert.deepEqual(await r.json(), { ok: true, recorded: 1 });
  } finally { await close(); }
  assert.deepEqual(service({ dir: s.dir }).list().spend.map((r) => r.id), [xaiFree.spend.id]);
});

test('price without token counts comes from the clip\'s length, and doubles from 2027', async () => {
  const before = service({ answers: { gemini: () => geminiAnswer(wavOf(pcm(2))) } });
  assert.ok(Math.abs((await gem(before)).estimatedUsd - (3 * 0.5e-6 + 50 * 6e-6)) < 1e-12);
  const afterIt = service({ clock: { t: GEMINI_TTS_PRICE_CHANGE_AT + 1 }, answers: { gemini: () => geminiAnswer(wavOf(pcm(2))) } });
  assert.ok(Math.abs((await gem(afterIt)).estimatedUsd - (3 * 1e-6 + 50 * 12e-6)) < 1e-12);
});

test('bounds: the longest unused clip goes first, by count and by bytes, never the clip just made', async () => {
  assert.equal(MAX_CLIPS, 200); assert.equal(MAX_BYTES, 50 * 1024 * 1024);
  const s = service({ limits: { clips: 2 } }), step = async (text) => { s.clock.t += 1000; return ask(s, { text }); };
  const a = await step('a'), b = await step('b');
  await step('a');   // used again: b is now the longest unused
  const c = await step('c');
  assert.deepEqual(s.list().clips.map((x) => x.key).sort(), [a.key, c.key].sort());
  assert.deepEqual(filesIn(s.dir), [`${a.key}.mp3`, `${c.key}.mp3`].sort()); assert.ok(!existsSync(join(s.dir, `${b.key}.mp3`)));
  const by = service({ limits: { bytes: MP3.length * 2 } });
  for (const text of ['a', 'b', 'c']) { by.clock.t += 1000; await ask(by, { text }); }
  assert.deepEqual(by.list().clips.map((x) => x.text), ['b', 'c']); assert.equal(by.list().bytes, MP3.length * 2);
  const tiny = service({ limits: { bytes: 1 } });
  await ask(tiny, { text: 'a' }); tiny.clock.t += 1000; const big = await ask(tiny, { text: 'b' });
  assert.deepEqual(tiny.list().clips.map((x) => x.key), [big.key]);
});

test('a missing or wrong-size file is a miss; a damaged index starts again', async () => {
  const s = service(), a = await ask(s), b = await ask(s, { text: 'b' });
  rmSync(join(s.dir, `${a.key}.mp3`));
  assert.equal((await ask(s)).cached, false, 'gone while running'); assert.equal(s.calls.length, 3);
  writeFileSync(join(s.dir, `${b.key}.mp3`), 'short');
  const restarted = service({ dir: s.dir });
  assert.deepEqual(restarted.list().clips.map((x) => x.key), [a.key]);
  assert.equal((await ask(restarted, { text: 'b' })).cached, false);
  writeFileSync(join(s.dir, 'index.json'), '{ not json');
  const again = service({ dir: s.dir });
  assert.deepEqual([again.list().total, again.list().spend], [0, []]);
  assert.equal((await ask(again)).cached, false); assert.equal((await ask(again)).cached, true);
});

test('a clip that cannot be kept is still answered and still has its spend row', async () => {
  const s = service(), key = keyOf('xai', 'eve', 'Hello there.');
  mkdirSync(join(s.dir, `${key}.mp3.tmp`));   // the clip's write fails
  const out = await ask(s);
  assert.deepEqual([out.ok, out.cached, out.saved, out.audioBase64], [true, false, false, MP3.toString('base64')]);
  assert.ok(out.spend); assert.equal(s.list().total, 0);
  assert.equal(s.logs.length, 1); assert.match(s.logs[0], /could not be kept/);
  assert.deepEqual(service({ dir: s.dir }).list().spend.map((r) => r.id), [out.spend.id]);
});

test('clear removes clips and orphan clip files, and nothing else in or above the folder', async () => {
  const parent = tmp(), dir = join(parent, 'previews'), s = service({ dir });
  await ask(s); await ask(s, { text: 'b' });
  const orphan = `${'ab'.repeat(32)}.wav`, half = `${'cd'.repeat(32)}.mp3.tmp`;
  for (const f of [orphan, half, 'notes.txt', 'other.mp3']) writeFileSync(join(dir, f), 'x');
  writeFileSync(join(parent, `${'ef'.repeat(32)}.mp3`), 'keep');
  assert.deepEqual(s.clear(), { ok: true, removed: 2 });
  assert.deepEqual(filesIn(dir), ['notes.txt', 'other.mp3']);
  assert.deepEqual(readdirSync(parent).sort(), [`${'ef'.repeat(32)}.mp3`, 'previews'].sort());
  assert.equal(s.list().total, 0);
});

test('what a provider says: refusals keep their status, a timeout and a network failure have their own words', async () => {
  for (const [status, out] of [[401, 401], [403, 403], [429, 429], [400, 502], [500, 502]]) {
    const s = service({ answers: { gemini: () => Response.json({ error: { message: 'why it\n failed' } }, { status }) } });
    const e = await refusal(gem(s), 'REFUSED', out);
    assert.equal(e.message, `Google refused the preview (HTTP ${status}): why it failed.`);
    assert.deepEqual(s.list().spend, [], 'a refusal costs nothing');
  }
  const late = service({ limits: { timeoutMs: 45_000 }, answers: { xai: () => { throw Object.assign(new Error('late'), { name: 'TimeoutError' }); } } });
  assert.match((await refusal(ask(late), 'TIMEOUT', 504)).message, /xAI did not answer in 45 seconds.*may still have charged/);
  const failing = (code) => service({ answers: { xai: () => { throw new TypeError('fetch failed', { cause: { code } }); } } });
  for (const code of ['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'EHOSTUNREACH', 'ENETUNREACH', 'UND_ERR_CONNECT_TIMEOUT']) {
    const down = failing(code);
    assert.match((await refusal(ask(down), 'UNREACHABLE', 502)).message, /could not reach xAI\. Nothing was charged/, code);
    assert.deepEqual(down.list().spend, []);
  }
  for (const code of ['ECONNRESET', 'UND_ERR_SOCKET', undefined]) {
    const broke = failing(code);
    assert.match((await refusal(ask(broke), 'UNREACHABLE', 502)).message, /broke off\. It may still have charged/);
    assert.deepEqual(broke.list().spend.map((r) => r.unsure), ['unknown']);
  }
  assert.deepEqual(late.list().spend.map((r) => r.unsure), ['unknown']);
  const freeLate = service({ answers: { gemini: () => { throw Object.assign(new Error('late'), { name: 'TimeoutError' }); } } });
  await refusal(gem(freeLate, { tier: 'free' }), 'TIMEOUT'); assert.deepEqual(freeLate.list().spend, []);
});

test('a provider error that quotes the key is shown without it', async () => {
  for (const [send, key] of [[ask, 'xai-SECRET-KEY'], [gem, 'goog-SECRET-KEY']]) {
    const said = `${'x'.repeat(140)} bad key ${key}, sent as Bearer ${key}`;   // the key lies across the 160-character cut
    const answer = () => Response.json({ error: { message: said } }, { status: 401 });
    const s = service({ answers: { xai: answer, gemini: answer } });
    const e = await refusal(send(s), 'REFUSED', 401);
    assert.doesNotMatch(e.message, /SECRET|-KEY/); assert.match(e.message, /bad key \(your key\)/);
  }
});

test('an answer cut off while its body is read says it may have charged; a timeout there is a TIMEOUT', async () => {
  const broken = (error) => () => new Response(new ReadableStream({ start: (c) => c.error(error) }), { status: 200 });
  for (const [provider, send] of [['xai', ask], ['gemini', gem]]) {
    const cut = service({ answers: { [provider]: broken(new TypeError('terminated')) } });
    assert.match((await refusal(send(cut), 'UNREACHABLE', 502)).message, /cut off\. It may still have charged/);
    const late = service({ answers: { [provider]: broken(Object.assign(new Error('late'), { name: 'TimeoutError' })) } });
    assert.match((await refusal(send(late), 'TIMEOUT', 504)).message, /may still have charged/);
    for (const s of [cut, late]) { assert.deepEqual(filesIn(s.dir), []); assert.deepEqual(s.list().spend.map((r) => r.unsure), ['unknown']); }
  }
});

test('an answer over the size limit is refused and not saved', async () => {
  const big = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(MAX_AUDIO_BYTES)]);
  const s = service({ answers: { xai: () => mp3Answer(big), gemini: () => geminiAnswer(wavOf(Buffer.alloc(MAX_AUDIO_BYTES))) } });
  await refusal(ask(s), 'NO_AUDIO', 502); await refusal(gem(s), 'NO_AUDIO', 502);
  assert.deepEqual(filesIn(s.dir), []); assert.equal(s.list().total, 0);
});

test('asked for as saved (cachedOnly): a saved clip plays, a missing one is refused with no call and no spend, .env key or not', async () => {
  const s = service({ env: { XAI_API_KEY: 'xai-FROM-ENV' } });
  await refusal(ask(s, { cachedOnly: true }), 'NOT_SAVED', 409); assert.equal(s.calls.length, 0); assert.deepEqual(s.list().spend, []);
  await ask(s);
  assert.equal((await ask(s, { cachedOnly: true, apiKey: undefined })).cached, true); assert.equal(s.calls.length, 1);
});

/* ── the route ── */
const H = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
async function serve(s, handler) {
  const server = createServer(async (req, res) => {
    const json = (c, b) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
    if (!(await (handler ?? s).handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res))) json(404, {});
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { base: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => { server.closeAllConnections(); server.close(r); }) };
}
const post = (base, path, body, headers = H) => fetch(`${base}/tai/voices/${path}`, { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) });

test('the route: list without audio, preview, clear; foreign origins, a missing header, wrong methods and bad input are refused', async () => {
  const s = service(), { base, close } = await serve(s);
  const good = { provider: 'xai', voiceId: 'eve', text: 'Hi.', apiKey: 'xai-SECRET-KEY' };
  try {
    const made1 = await post(base, 'preview', good); assert.equal(made1.status, 200); assert.equal((await made1.json()).cached, false);
    const listed = await (await fetch(`${base}/tai/voices/previews`, { headers: H })).json();
    assert.equal(listed.total, 1); assert.equal(listed.bytes, MP3.length); assert.equal(listed.spend.length, 1);
    assert.deepEqual(Object.keys(listed.clips[0]).sort(), ['bytes', 'createdAt', 'estimatedUsd', 'key', 'model', 'provider', 'text', 'voiceId']);
    assert.doesNotMatch(JSON.stringify(listed), /SECRET-KEY|audioBase64/);
    for (const [headers, why] of [[{ ...H, Origin: 'https://evil.example' }, 'foreign origin'], [{ 'Content-Type': 'application/json' }, 'no LocAI header']]) {
      assert.equal((await post(base, 'preview', { ...good, text: 'x' }, headers)).status, 403, why);
      assert.equal((await fetch(`${base}/tai/voices/previews`, { method: 'DELETE', headers })).status, 403, why);
      assert.equal((await fetch(`${base}/tai/voices/previews`, { headers })).status, 403, why);
    }
    for (const [method, path] of [['GET', 'preview'], ['DELETE', 'preview'], ['POST', 'previews'], ['PUT', 'previews'], ['GET', 'previews/spend-recorded']]) assert.equal((await fetch(`${base}/tai/voices/${path}`, { method, headers: H })).status, 405, `${method} ${path}`);
    assert.equal((await fetch(`${base}/tai/voices/other`, { headers: H })).status, 404);
    for (const bad of [{ ...good, provider: 'openai' }, { ...good, voiceId: 'Despina' }, { ...good, text: '' }, { ...good, text: 'x'.repeat(241) }, { ...good, text: 7 }, {}]) {
      const r = await post(base, 'preview', bad); assert.equal(r.status, 422, JSON.stringify(bad)); assert.equal((await r.json()).code, 'INVALID');
    }
    assert.equal((await post(base, 'preview', '{')).status, 400);
    assert.equal((await post(base, 'preview', { ...good, text: 'x'.repeat(20_000) })).status, 400, 'oversized body');
    const noKey = await post(base, 'preview', { provider: 'gemini', voiceId: 'Despina', text: 'Hi.' });
    assert.equal(noKey.status, 412); assert.deepEqual(Object.keys(await noKey.json()).sort(), ['code', 'error', 'ok']);
    assert.equal(s.calls.length, 1, 'only the one good ask reached a provider');
    const cleared = await fetch(`${base}/tai/voices/previews`, { method: 'DELETE', headers: H });
    assert.deepEqual(await cleared.json(), { ok: true, removed: 1 });
  } finally { await close(); }
});

test('the launcher wires it: /tai/voices/* goes to it, its own saved settings block a miss, and fixture mode writes nothing into the tree', async () => {
  const { createTaiServices } = await import('./locai-tai-services.mjs');
  const root = tmp(), store = tmp(), clips = tmp(), p = providers();
  writeFileSync(join(store, 'prefs.json'), JSON.stringify({ 'locai:tai:cloud-lanes:v1': JSON.stringify({ zeroEgress: true }) }));
  for (const [env, code] of [[{ LOCAI_TAI_STORE_DIR: store, LOCAI_TAI_VOICE_PREVIEWS_DIR: clips }, 403], [{}, 200]]) {
    const vars = { LOCAI_TAI_NATIVE_FIXTURE: '1', ...env };
    const tai = createTaiServices({ selfRoot: root, envValue: (k) => vars[k], platform: 'linux', now: () => NOW, fetchImpl: p.fetchImpl });
    const { base, close } = await serve(null, tai);
    try {
      const r = await post(base, 'preview', { provider: 'xai', voiceId: 'eve', text: 'Hi.', apiKey: 'k' });
      assert.equal(r.status, code);
      if (code === 403) assert.equal((await r.json()).code, 'ZERO_EGRESS');
      assert.equal((await fetch(`${base}/tai/voices/previews`, { headers: H })).status, 200);
      assert.equal((await fetch(`${base}/tai/voices/previews`)).status, 403);
    } finally { await tai.native.shutdown(); await close(); }
  }
  assert.equal(p.calls.length, 1);
  assert.equal(existsSync(join(root, '.locai', 'tai', 'voices')), false, 'fixture mode keeps clips in a temp folder');
});

/* v6.8.8.13 session 3: a key in LocAI Vault. The real service's `wrap` over the stand-in LocAI Vault, with no provider server behind it. */
test('through LocAI Vault: a call that never left books no spend and says so; one that may have left keeps its row', async () => {
  const root = join(import.meta.dirname, '..');
  for (const [name, egress, words] of [['no key saved', async () => null, /No key is saved for this provider\. Nothing was charged\./], ['Zero-egress', async () => 'Zero-egress is on.', /Zero-egress.*Nothing was charged\./s]]) {
    const vault = createVaultService({ selfRoot: root, envValue: (k) => (k === 'LOCAI_VAULT_FIXTURE' ? '1' : undefined), platform: 'linux', egress, guardRequest, readBoundedJson });
    try {
      for (const [provider, way] of [['xai', ask], ['gemini', gem]]) {
        const s = service({ p: { calls: [], fetchImpl: vault.wrap(async () => assert.fail('a marked request is never sent as it is')) } });
        const e = await refusal(way(s, { apiKey: vaultMark(provider) }), 'UNREACHABLE', 502);
        assert.match(e.message, words, `${name} ${provider}`);
        assert.deepEqual(s.list().spend, [], `${name} ${provider}`);
      }
    } finally { vault.shutdown(); }
  }
  const vault = createVaultService({ selfRoot: root, envValue: () => undefined, platform: 'linux', guardRequest, readBoundedJson, client: { proxy: async () => { throw Object.assign(new Error('x'), { code: 'broker-exited' }); }, stop: async () => {} } });
  const s = service({ p: { calls: [], fetchImpl: vault.wrap(async () => assert.fail('sent as it is')) } });
  assert.match((await refusal(ask(s, { apiKey: vaultMark('xai') }), 'UNREACHABLE', 502)).message, /may still have charged/);
  assert.deepEqual(s.list().spend.map((r) => r.unsure), ['unknown']);
});
