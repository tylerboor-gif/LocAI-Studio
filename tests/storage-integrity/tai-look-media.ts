// v6.8.5.2 Gate B3 (#59/#69) — the owner's optional local copy of a frame TAI was shown. Real IndexedDB path (strict KV
// store, fake-indexeddb), production lookMedia / transcriptStore / lookRetention modules. Proves: exact approved bytes are
// stored as a Blob keyed by conversation and SHA-256 (never base64 in a transcript), opt-in only, the 32 MiB / 128 MiB /
// 20 / 4 ceilings evict the oldest IMAGES only, age expiry follows the history preference (0 = no age expiry, ceilings
// still apply), history off and deleted conversations refuse, deleting a conversation deletes its images, explicit
// deletion, a storage failure reports "not retained" and the conversation is untouched. No network, camera or Mac claim.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
import { saveTaiTranscript, loadTaiTranscript, deleteTaiTranscripts, setTaiHistoryPreferences, taiHistoryIndex } from '../../src/utils/tai/transcriptStore';
import { LOOK_MEDIA_LIMITS, LOOK_MEDIA_INDEX, lookMediaKey, lookImageStatus, loadLookImage, lookMediaUsage, deleteLookImages, previewBytes } from '../../src/utils/tai/lookMedia';
import { saveTaiLookImage } from '../../src/utils/tai/transcriptStore';
import { createLookRetention } from '../../src/utils/tai/lookRetention';
import { idbGetStrict, idbPutStrict, idbAtomicUpdate } from '../../src/utils/idb';
import { newTaiSession, reduceTaiSession, type TaiSessionV1, type TaiSessionEvent } from '../../src/utils/tai/sessionProtocol';
import { showCapture, confirmLook, lookState, resetLookForTests, type LookCapture } from '../../src/utils/tai/senses/look';

let network = 0; globalThis.fetch = (async (url?: unknown) => { if (!String(url).startsWith('/launcher/tai/use/')) network++; throw Error('No network'); }) as typeof fetch; // v6.8.8.9 s2 (rule 19, F1): saving a conversation reads its paid spend, which reads the launcher's own rows once (/launcher/tai/use/paid/rows, loopback, numbers): that is not a network call
const jpeg = readFileSync('scripts/tai-native/fixture-look/camera.jpg');
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
const day = 86_400_000, t0 = Date.parse('2026-10-20T09:00:00Z');
const session = (id: string, at = t0): TaiSessionV1 => {
  let s = newTaiSession({ sessionId: id, mode: 'qwen-text', at, epoch: 1 });
  for (const e of [{ type: 'session.requested', mode: 'qwen-text', egress: 'none' }, { type: 'user.typed', turnId: `${id}-u`, text: 'What am I holding?' }, { type: 'response.started', responseId: `${id}-r`, source: 'qwen-local' },
    { type: 'response.generated', responseId: `${id}-r`, text: 'A red mug.', cumulative: true }, { type: 'response.completed', responseId: `${id}-r`, audible: false }])
    s = reduceTaiSession(s, { ...e, epoch: 1, at } as TaiSessionEvent);
  return s;
};
/** Distinct, valid "images" of a given size (the store checks the hash, not the format). */
const bytesOf = (n: number, seed: number) => { const b = new Uint8Array(n); for (let i = 0; i < n; i += 4096) b[i] = (seed + i) & 255; b[0] = seed & 255; b[1] = 0xd8; return b; };
const save = (sessionId: string, b: Uint8Array, at: number) => saveTaiLookImage({ sessionId, responseId: `${sessionId}-r`, sha256: sha(b), source: 'camera', type: 'image/jpeg', bytes: b }, at);
const reset = async () => { const keys = ['tai:transcripts:index:v1', LOOK_MEDIA_INDEX]; await idbAtomicUpdate(keys, () => Object.fromEntries(keys.map(k => [k, null]))); };

await provesAsync({ claim: ['v6852.look_media_retention'], id: 'v6852.b3.exact_bytes_by_conversation_and_hash_never_in_the_transcript', evidence: ['production-behavior'], sourceRef: 'lookRetention.observe(response.local-receipt retainRequested) → previewBytes → saveTaiLookImage (one IndexedDB transaction with the transcript index) → Blob at tai:media:<session>:<sha>' }, async () => {
  await reset(); resetLookForTests();
  const s = session('look-a'); await saveTaiTranscript(s, t0);
  const capture: LookCapture = { imageRef: 'img-0123456789abcdef01', expiresAt: Date.now() + 120_000, sha256: sha(jpeg), preview: `data:image/jpeg;base64,${jpeg.toString('base64')}`, source: 'camera', width: 320, height: 240, bytes: jpeg.length, captureMs: 10, meanLuminance: 1, luminanceSpread: 40, kept: false, fixture: true };
  showCapture(capture);
  await confirmLook({ retain: true }, async () => ({ ok: true, confirmed: true }));
  assert.equal(lookState().evidence?.retain, true, 'the owner turned on "Save image with conversation" for this frame');
  const retention = createLookRetention();
  const receiptEvent = (outcome: string, retainRequested = true) => ({ type: 'response.local-receipt', epoch: 1, at: t0, responseId: 'look-a-r', receipt: { requestId: 'q', modelId: 'm', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', configSha256: 'c'.repeat(64), contextTokens: 16384, image: { source: 'camera', consent: 'camera-look', outcome, discarded: true, sha256: sha(jpeg), retainRequested } } }) as unknown as TaiSessionEvent;
  retention.observe(receiptEvent('failed'), s);   // the in-progress receipt (outcome not final) never saves
  assert.equal((await lookImageStatus('look-a', sha(jpeg))).state, 'never-saved');
  retention.observe(receiptEvent('answered'), s);
  for (let i = 0; i < 50 && lookState().evidence?.retention?.state !== 'retained'; i++) await new Promise(r => setTimeout(r, 10));
  assert.equal(lookState().evidence?.retention?.state, 'retained', 'the pane can say the frame was actually retained');
  const blob = await loadLookImage('look-a', sha(jpeg));
  assert.ok(blob instanceof Blob); assert.equal(blob!.type, 'image/jpeg');
  const stored = new Uint8Array(await blob!.arrayBuffer());
  assert.equal(sha(stored), sha(jpeg), 'the exact approved bytes, not a re-encode'); assert.equal(stored.byteLength, jpeg.length);
  assert.ok((await idbGetStrict(lookMediaKey('look-a', sha(jpeg)))) instanceof Blob, 'stored as a Blob in the existing KV store');
  const record = JSON.stringify(await loadTaiTranscript('look-a'));
  assert.ok(!record.includes(jpeg.toString('base64').slice(0, 64)) && !record.includes('data:image'), 'no image bytes in the transcript record');
  assert.equal(previewBytes('data:image/gif;base64,AAAA'), null, 'only the formats a look produces');
  // Opt-in only: a receipt without the owner's choice saves nothing.
  const other = bytesOf(2048, 7);
  retention.observe({ ...receiptEvent('answered', false), responseId: 'look-a-r2' } as TaiSessionEvent, session('look-b'));
  assert.equal((await lookImageStatus('look-b', sha(other))).state, 'never-saved');
  assert.equal((await lookMediaUsage()).images, 1);
  // A hash that does not match the bytes is refused.
  const bad = await saveTaiLookImage({ sessionId: 'look-a', responseId: null, sha256: 'f'.repeat(64), source: 'camera', type: 'image/jpeg', bytes: bytesOf(100, 1) }, t0);
  assert.equal(bad.state, 'not-retained'); assert.match((bad as { reason: string }).reason, /did not match/);
  assert.equal(network, 0); resetLookForTests();
});

await provesAsync({ claim: ['v6852.look_media_retention', 'v6852.look_media_quota'], id: 'v6852.b3.ceilings_evict_oldest_images_only', evidence: ['production-behavior'], sourceRef: 'lookMedia.pruneLookMedia: per-conversation 4, 20 images, 128 MiB total, 32 MiB per image; tombstones; transcript untouched' }, async () => {
  await reset();
  for (let i = 0; i < 6; i++) await saveTaiTranscript(session(`c${i}`, t0 + i), t0 + i);
  // Per conversation: the fifth image evicts that conversation's oldest.
  const five = Array.from({ length: 5 }, (_, i) => bytesOf(1024, 10 + i));
  for (let i = 0; i < 5; i++) assert.equal((await save('c0', five[i], t0 + 100 + i)).state, 'retained');
  assert.equal((await lookImageStatus('c0', sha(five[0]))).state, 'evicted'); assert.match(((await lookImageStatus('c0', sha(five[0]))) as { reason: string }).reason, /more than 4 images in this conversation/);
  assert.equal((await lookImageStatus('c0', sha(five[4]))).state, 'retained');
  assert.ok(await loadTaiTranscript('c0'), 'eviction never touches transcript text or receipts');
  // Per image: over 32 MiB is refused honestly.
  const huge = new Uint8Array(LOOK_MEDIA_LIMITS.maxImageBytes + 1); huge[0] = 1;
  const big = await save('c1', huge, t0 + 200);
  assert.equal(big.state, 'not-retained'); assert.match((big as { reason: string }).reason, /exceeds the 32 MiB archival limit/);
  assert.equal((await lookImageStatus('c1', sha(huge))).state, 'not-retained');
  // Total bytes: five 30 MiB images exceed 128 MiB; the oldest goes first.
  const large = Array.from({ length: 5 }, (_, i) => { const b = new Uint8Array(30 * 1024 * 1024); b[0] = 50 + i; b[b.length - 1] = i; return b; });
  for (let i = 0; i < 5; i++) await save(`c${1 + (i % 5)}`, large[i], t0 + 300 + i);
  const u = await lookMediaUsage();
  assert.ok(u.bytes <= LOOK_MEDIA_LIMITS.maxTotalBytes, `within 128 MiB (${u.bytes})`);
  assert.equal((await lookImageStatus('c0', sha(five[1]))).state, 'evicted', 'the globally oldest images went first');
  assert.equal((await lookImageStatus('c5', sha(large[4]))).state, 'retained', 'the newest stays');
  assert.match(((await lookImageStatus('c0', sha(five[1]))) as { reason: string }).reason, /128 MiB image budget/);
  // Count: never more than 20.
  await reset(); await saveTaiTranscript(session('n0'), t0);
  for (let i = 0; i < 25; i++) { await saveTaiTranscript(session(`n${i}`, t0 + i), t0 + i); await save(`n${i}`, bytesOf(512, 100 + i), t0 + 1000 + i); }
  assert.equal((await lookMediaUsage()).images, 20); assert.equal((await lookImageStatus('n0', sha(bytesOf(512, 100)))).state, 'evicted');
  assert.equal((await taiHistoryIndex()).entries.length, 20, 'the transcript index keeps its own session limit (default 20)');
});

await provesAsync({ claim: ['v6852.look_media_retention'], id: 'v6852.b3.follows_history_preferences_and_conversation_deletion', evidence: ['production-behavior'], sourceRef: 'transcriptStore saveTaiTranscript / setTaiHistoryPreferences / deleteTaiTranscripts → pruneMedia in the same transaction; saveLookImage refuses when history is off or the conversation is deleted' }, async () => {
  await reset();
  await saveTaiTranscript(session('h1', t0), t0); await saveTaiTranscript(session('h2', t0), t0);
  const a = bytesOf(4096, 1), b = bytesOf(4096, 2);
  await save('h1', a, t0); await save('h2', b, t0);
  // Age: 7 days removes images older than 7 days (transcripts older than 7 days go too — their own existing rule).
  await setTaiHistoryPreferences({ maxAgeDays: 7 }, t0 + 8 * day);
  assert.equal((await lookImageStatus('h1', sha(a))).state, 'expired');
  assert.match(((await lookImageStatus('h1', sha(a))) as { reason: string }).reason, /older than 7 days/);
  // 0 = no age expiry; the ceilings above still apply.
  await reset(); await setTaiHistoryPreferences({ maxAgeDays: 0 }, t0);
  await saveTaiTranscript(session('h3', t0), t0); await save('h3', a, t0);
  await saveTaiTranscript(session('h3', t0), t0 + 400 * day);
  assert.equal((await lookImageStatus('h3', sha(a))).state, 'retained', 'no age expiry at 0');
  // Deleting the conversation deletes its images in the same transaction.
  await deleteTaiTranscripts(['h3']);
  assert.equal((await lookImageStatus('h3', sha(a))).state, 'deleted'); assert.equal(await loadLookImage('h3', sha(a)), null);
  assert.equal((await save('h3', a, t0 + 1)).state, 'not-retained', 'a deleted conversation cannot take a new image');
  // History off: nothing is saved, honestly reported.
  await setTaiHistoryPreferences({ enabled: false, maxAgeDays: 30 }, t0);
  await saveTaiTranscript(session('h4', t0), t0);
  const off = await save('h4', b, t0);
  assert.equal(off.state, 'not-retained'); assert.match((off as { reason: string }).reason, /history is turned off/);
  await setTaiHistoryPreferences({ enabled: true }, t0);
  // Session limit: a conversation pruned by the 10-session preference takes its image with it.
  await reset(); await setTaiHistoryPreferences({ maxSessions: 10 }, t0);
  for (let i = 0; i < 11; i++) { await saveTaiTranscript(session(`s${i}`, t0 + i), t0 + i); await save(`s${i}`, bytesOf(256, 200 + i), t0 + i); }
  await saveTaiTranscript(session('s10', t0 + 20 * 60_000), t0 + 20 * 60_000);   // a later checkpoint, past the orphan grace
  assert.equal((await lookImageStatus('s0', sha(bytesOf(256, 200)))).state, 'evicted', 'the image left with its pruned conversation');
  assert.equal((await lookImageStatus('s10', sha(bytesOf(256, 210)))).state, 'retained');
  await setTaiHistoryPreferences({ maxSessions: 20 }, t0);
});

await provesAsync({ claim: ['v6852.look_media_retention', 'v6852.look_media_quota'], id: 'v6852.b3.explicit_deletion_and_storage_failure_are_honest', evidence: ['production-behavior'], sourceRef: 'deleteLookImages(one | all); saveLookImage quota/abort → not-retained with reason; transcript untouched' }, async () => {
  await reset();
  await saveTaiTranscript(session('d1', t0), t0);
  const a = bytesOf(1000, 3), b = bytesOf(1000, 4);
  await save('d1', a, t0); await save('d1', b, t0 + 1);
  await deleteLookImages({ sessionId: 'd1', sha256: sha(a) });
  assert.equal((await lookImageStatus('d1', sha(a))).state, 'deleted'); assert.equal((await lookImageStatus('d1', sha(b))).state, 'retained');
  await deleteLookImages('all');
  assert.equal((await lookMediaUsage()).images, 0); assert.ok(await loadTaiTranscript('d1'), 'the conversation and its receipts stay');
  // Quota: the browser refuses the write. The result says so; nothing else changes.
  const proto = (globalThis as unknown as { IDBObjectStore: { prototype: { put: (...a: unknown[]) => unknown } } }).IDBObjectStore.prototype;
  const put = proto.put;
  proto.put = function (this: unknown, value: unknown, key: unknown) { if (value instanceof Blob) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError'); return put.call(this, value, key); };
  let r; try { r = await save('d1', a, t0 + 2); } finally { proto.put = put; }
  assert.equal(r.state, 'not-retained'); assert.match((r as { reason: string }).reason, /storage is full \(quota exceeded\)/);
  assert.equal((await lookImageStatus('d1', sha(a))).state, 'not-retained', 'a later inspection says "not retained" with the reason');
  assert.ok(await loadTaiTranscript('d1'));
  // An unreadable media index never blocks a transcript checkpoint.
  await idbPutStrict(LOOK_MEDIA_INDEX, '{not json');
  assert.equal(await saveTaiTranscript(session('d2', t0), t0), true);
  assert.equal(network, 0);
});

finishEvidenceSuite('v6.8.5.2 Gate B3 — local look image retention (real IndexedDB path; no network, camera or Mac claim)');
