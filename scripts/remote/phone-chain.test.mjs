// One spoken question through everything a phone's question goes through (v6.8.8.14 session 1): node --test scripts/remote/phone-chain.test.mjs
// The real launcher (dev-local.mjs) in a process of its own with every folder a temporary one, its real door for phones, the real TIA Home as
// its child, and a phone with a real key on a real socket. Stand-ins, each the launcher's own: LocAI Voice (tai-native/fixture-broker.mjs), the
// Pocket voice model and the rehearsal brain. What it holds is the wiring between them, which no smaller test sees: this session began
// with every part there and nothing taking his words from one to the next.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { OWNER, makeDevice, pairDevice, phoneHeaders, phoneLine } from '../../tests/support/linkClient.mjs';

const freePort = () => new Promise((r) => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });
const H = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };

test('he asks out loud on his phone; TIA Home answers; her voice comes back to the phone; the Mac has its ears again', { timeout: 90_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'locai-phone-chain-')), sub = (n) => join(dir, n), port = await freePort(), door = await freePort();
  mkdirSync(sub('store')); writeFileSync(join(sub('store'), 'import.json'), JSON.stringify({ verified: true, sets: { minutes: { verified: true }, analyst: { verified: true }, choices: { verified: true } } }));
  const env = { ...process.env, LOCAI_LAUNCHER_TEST_PORT: String(port), LOCAI_REMOTE_TEST_PORT: String(door), LOCAI_LAUNCHER_ONLY: '1', LOCAI_TAI_SPEECH_FIXTURE: '1', LOCAI_TAI_VOICE_PATH: 'broker', LOCAI_POCKET_FIXTURE: '1', LOCAI_WORKER_FAKE: '1', LOCAI_VAULT_FIXTURE: '1', LOCAI_VAULT_UPSTREAM: 'http://127.0.0.1:9',
    LOCAI_TAI_HOME: 'on', LOCAI_HOME_STANDIN: '1', LOCAI_TAI_STORE_DIR: sub('store'), LOCAI_TAI_HOME_DIR: sub('home'), LOCAI_TAI_ACTIVITY_DIR: sub('act'), LOCAI_TAI_MEMORY_DIR: sub('mem'), LOCAI_TAI_TELEMETRY_DIR: sub('tel'), LOCAI_TAI_USE_DIR: sub('use'), LOCAI_TAI_TRIGGERS_DIR_FOR_TESTS: sub('trig'),
    LOCAI_TAI_SLEEP_DIR: sub('sleep'), LOCAI_TAI_SHELF_DIR_FOR_TESTS: sub('shelf'), LOCAI_TAI_REMOTE_DIR_FOR_TESTS: sub('remote'), LOCAI_TAI_VOICE_PREVIEWS_DIR: sub('voices') };
  delete env.NODE_TEST_CONTEXT;
  const c = spawn(process.execPath, ['scripts/dev-local.mjs'], { cwd: join(import.meta.dirname, '../..'), env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '', line = null;
  try {
    await new Promise((ok, no) => { const read = (x) => { log += x; if (/listening on/.test(log)) ok(); }; c.stdout.on('data', read); c.stderr.on('data', read); c.once('exit', (code) => no(new Error(`the launcher stopped (${code}): ${log.slice(-600)}`))); });
    const mac = async (path, body) => { const r = await fetch(`http://127.0.0.1:${port}${path}`, body === undefined ? { headers: H } : { method: 'POST', headers: H, body: JSON.stringify(body) }); return r.json(); };
    const post = (path, body) => new Promise((ok, no) => { const q = request({ host: '127.0.0.1', port: door, path, method: 'POST', headers: phoneHeaders({ 'Content-Type': 'application/json' }) }, (r) => { let b = ''; r.on('data', (x) => { b += x; }); r.on('end', () => ok(JSON.parse(b))); }); q.on('error', no); q.end(JSON.stringify(body)); });
    assert.equal((await mac('/tai/remote/settings', { ownerLogin: OWNER, enabled: true })).listening, true);
    // She is awake: just after LocAI starts, a phone's message waits for a window that may still have her.
    assert.equal((await mac('/tai/home/turn', { text: 'hello' })).accepted, true, log.slice(-600));
    const phone = makeDevice(), paired = await pairDevice(post, phone, (await mac('/tai/remote/pair/start', {})).code);
    await mac('/tai/remote/pair/confirm', { id: paired.id, match: true });
    line = await phoneLine(door, phone);

    assert.equal((await line.ask('voice.start', { sampleRate: 16000, channels: 1, aloud: true })).ok, true);
    line.send('voice.sound', { seq: 1, pcm: Buffer.alloc(3200, 7).toString('base64') }); await line.until((m) => m.type === 'voice.ack' && m.body.seq === 1, 'the sound taken');
    await mac('/tai/speech/command', { cmd: 'simulate', text: 'what can you hear on my phone' });
    const heard = (await line.until((m) => m.type === 'voice.heard' && m.body.final, 'his words')).body;
    assert.equal(heard.text, 'what can you hear on my phone'); assert.match(heard.turn, /^rt-/);
    const turn = (await line.until((m) => m.type === 'turn.user' && m.body.asked === heard.turn, 'his message, by the name it was given', 30_000)).body;
    assert.equal(turn.text, heard.text); assert.equal(turn.where, 'home');
    const begun = (await line.until((m) => m.type === 'response.started' && m.body.turnId === turn.turnId, 'her reply')).body;
    await line.until((m) => m.type === 'voice.said' && m.body.over, 'the end of what she says', 30_000);
    const said = line.of('voice.said').map((m) => m.body);
    assert.ok(said.every((x) => x.responseId === begun.responseId)); assert.ok(said.filter((x) => x.pcm?.length > 100 && x.sampleRate === 24_000).length > 3, 'sound of hers'); assert.equal(said.at(-1).why, undefined);
    const end = await line.ask('voice.end'); assert.equal(end.ok, true); assert.equal(end.result.macWas, 'idle');
    const levels = await mac('/tai/speech/levels'); assert.equal(levels.remoteEars.held, false); assert.equal(levels.capturing, false, 'the phone’s own capture ended with it');
    assert.equal((await line.ask('spend')).result.spentUsd, 0);
  } finally {
    line?.cut?.();
    if (c.exitCode === null) { const over = new Promise((r) => c.once('exit', r)); c.kill('SIGTERM'); await over; }
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});
