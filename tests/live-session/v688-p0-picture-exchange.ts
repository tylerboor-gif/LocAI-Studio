// v6.8.8 Block P, P0 (item 2) — the real launcher (scripts/locai-tai-services.mjs) with the fixture LocAI Senses: a
// picture larger than one bridge request carries (256 KiB of arguments) reaches appleModel.respondImage through the
// 0700 exchange directory and is gone from it afterwards, whether the call was answered or refused; a small picture still
// goes inline; and the probe-only private-cloud module is not something the app or a fixture offers.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { setNativeTransportForTests, nativeInvoke, nativeExchangeImage, NativeCallError } from '../../src/utils/tai/nativeClient';
import { askApplePictureAnySize, INLINE_MAX_PICTURE_BYTES } from '../../src/utils/tai/bench/applePicture';
import { pngOf } from '../../scripts/probe/probes/onit-a-apple-picture-pictures.mjs';
import { provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

async function launcher() {
  const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => ({ LOCAI_TAI_NATIVE_FIXTURE: '1' } as Record<string, string>)[k], platform: 'linux' });
  const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(url, req, json, res))) json(404, {}); });
  server.keepAliveTimeout = 0;
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
  const port = (server.address() as { port: number }).port;
  setNativeTransportForTests(((input: string, init?: RequestInit) => fetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch);
  return { tai, close: async () => { setNativeTransportForTests(null); await tai.native.shutdown(); await new Promise<void>(r => server.close(() => r())); } };
}
/** A PNG with a real signature and IHDR, padded to `bytes` (the fixture twin reads only the header, as a size check). */
function bigPng(width: number, height: number, bytes: number): Buffer {
  const b = Buffer.alloc(bytes); Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]).copy(b);
  b.writeUInt32BE(width, 16); b.writeUInt32BE(height, 20); return b;
}
const settleFiles = () => new Promise(r => setTimeout(r, 80));
const C = { claim: 'v688.p0.picture_exchange', evidence: ['production-callsite', 'production-behavior'] as const };

const L = await launcher();
try {
  const dir = await L.tai.native.supervisor.exchangeDir();

  await provesAsync({ ...C, evidence: [...C.evidence], id: 'v688.p0.large_picture_reaches_apple_through_the_exchange_and_is_gone', sourceRef: 'askApplePictureAnySize → /tai/native/exchange → /tai/native/invoke appleModel.respondImage {image.path} → fixture readExchange (read once, deleted) + launcher close handler' }, async () => {
    const big = bigPng(1600, 900, 400 * 1024);
    assert.ok(big.length > INLINE_MAX_PICTURE_BYTES);
    // As it was, inline: the launcher reads at most 300 KB per request (http-400), and LocAI Senses' bridge takes at most
    // 256 KiB of arguments, so even a 195 KB picture (under the old 200 KB limit) is refused there.
    const inline = await nativeInvoke('senses', 'appleModel', 'respondImage', { prompt: 'What is this?', image: { base64: big.toString('base64'), mime: 'image/png' } }).then(() => null, e => e as NativeCallError);
    assert.equal(inline?.code, 'http-400');
    const under200 = await nativeInvoke('senses', 'appleModel', 'respondImage', { prompt: 'What is this?', image: { base64: bigPng(100, 100, 195 * 1024).toString('base64'), mime: 'image/png' } }).then(() => null, e => e as NativeCallError);
    assert.equal(under200?.code, 'args-too-large');
    const r = await askApplePictureAnySize('What is this?', { base64: big.toString('base64'), mime: 'image/png' });
    assert.ok(r.ok, r.ok ? '' : `${r.code}: ${r.message}`);
    assert.equal(r.ok && r.text, 'A picture of 1600 by 900 pixels.');
    await settleFiles();
    assert.deepEqual(readdirSync(dir), [], 'the exchanged copy was read once and deleted');
    // A small picture still goes inline, as before.
    const small = await askApplePictureAnySize('What shape and colour is this?', { base64: Buffer.from(pngOf('red-circle')).toString('base64'), mime: 'image/png' });
    assert.equal(small.ok && small.text, 'A red circle.');
  });

  await provesAsync({ ...C, evidence: [...C.evidence], id: 'v688.p0.refused_picture_call_still_leaves_nothing', sourceRef: 'services.mjs /tai/native/invoke respondImage res.on(close) → rmSync(exchange file)' }, async () => {
    const { path } = await nativeExchangeImage(`data:image/png;base64,${bigPng(3000, 100, 300 * 1024).toString('base64')}`);
    assert.deepEqual(readdirSync(dir).length, 1);
    const refused = await nativeInvoke('senses', 'appleModel', 'respondImage', { prompt: 'x', image: { path, mime: 'image/png' } }).then(() => null, e => e as NativeCallError);
    assert.equal(refused?.code, 'too-large', 'over 2,048 px is refused by the operation, as an inline picture is');
    await settleFiles();
    assert.deepEqual(readdirSync(dir), [], 'and the file is gone');
    // An invalid call (no prompt) is refused before the app reads anything: the launcher still deletes the file.
    const second = await nativeExchangeImage(`data:image/png;base64,${bigPng(100, 100, 300 * 1024).toString('base64')}`);
    const bad = await nativeInvoke('senses', 'appleModel', 'respondImage', { prompt: '', image: { path: second.path, mime: 'image/png' } }).then(() => null, e => e as NativeCallError);
    assert.equal(bad?.code, 'invalid');
    await settleFiles();
    assert.deepEqual(readdirSync(dir), []);
    // A file outside the exchange directory is never read or deleted.
    const outside = join(mkdtempSync(join(tmpdir(), 'p0-')), 'outside.png'); writeFileSync(outside, bigPng(10, 10, 64));
    const out = await nativeInvoke('senses', 'appleModel', 'respondImage', { prompt: 'x', image: { path: outside, mime: 'image/png' } }).then(() => null, e => e as NativeCallError);
    assert.equal(out?.code, 'invalid');
    assert.equal(readFileSync(outside).length, 64, 'left alone');
  });
} finally { await L.close(); }

provesStatic({ claim: 'v688.p0.picture_exchange', id: 'v688.p0.swift_reads_the_exchange_first_and_deletes_it', sourceRef: 'AppleModelModule.swift respondImage → appleImageTrialReadExchange (as DropSource.still)' }, () => {
  const src = readFileSync('scripts/tai-native/Senses/AppleModelModule.swift', 'utf8');
  const op = src.slice(src.indexOf('case "respondImage":'), src.indexOf('default:', src.indexOf('case "respondImage":')));
  assert.ok(op.indexOf('appleImageTrialReadExchange') < op.indexOf('guard let prompt'), 'read (and deleted) before any refusal');
  const fn = src.slice(src.indexOf('func appleImageTrialReadExchange'), src.indexOf('func appleImageTrialDecode(data'));
  assert.match(fn, /url\.deletingLastPathComponent\(\)\.path == URL\(fileURLWithPath: sensesExchangeDir\)\.standardizedFileURL\.path/);
  assert.match(fn, /defer \{ try\? FileManager\.default\.removeItem\(at: url\) \}/);
  assert.match(fn, /if size > AppleImageTrial\.maxBytes/);
  assert.doesNotMatch(src, /PrivateCloudCompute/, 'Apple\'s conversation module still holds no private-cloud code (the probe-only module is its own file)');
});

finishEvidenceSuite('v6.8.8 P0 · a picture of any size to Apple through the exchange directory, read once and deleted · real launcher, fixture LocAI Senses · $0');
