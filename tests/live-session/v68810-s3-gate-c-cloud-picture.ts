// v6.8.8.10 session 3, Gate C: one confirmed frame for a cloud brain. Real: senses/cloudPicture.ts (cloudPictureOf, the handover, pictureFacts),
// services.mjs LOOK_BRAINS / lookBrainOf / lookReadyFor, look.ts lookUnsupportedReason, paidBrain.ts paidGenerate and withClaudePicture with
// stand-in engines (Gemini's and Claude's capture what they are handed), paidSight's "pictures and looks" switch. Made-up bytes and hashes (a
// stand-in hash function), made-up keys. No network, no provider, no camera. $0.
// Proves: cloudPictureOf returns the frame only when the preview's hash is the slot's (preview-mismatch, preview-missing, too-large otherwise);
// the handover is single use and holds at most four; pictureFacts holds no bytes; 'cloud' is a look brain, ready; with the switch on and the hash
// the request names, Gemini gets an inlineData part on the LAST user content only and Claude the image first on the last user turn, the discard runs
// once and the receipt keeps counts and the hash; with the switch off or a hash that differs nothing is sent and the slot is discarded; with no
// picture handed nothing changes; lookUnsupportedReason names the Gemini camera snapshot and still says Grok never receives images.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { cloudPictureOf, CloudPictureError, CLOUD_PICTURE_MAX_BYTES, handPicture, takePicture, pictureFacts, resetCloudPicturesForTests, type CloudPicture } from '../../src/utils/tai/senses/cloudPicture';
import { LOOK_BRAINS, lookBrainOf, lookReadyFor } from '../../scripts/tai-native/services.mjs';
import { lookUnsupportedReason } from '../../src/utils/tai/senses/look';
import { paidGenerate, paidModelOf, setPaidChoice as choosePaidModel, setPaidKeysForTests, resetPaidBrainForTests, withClaudePicture, type PaidReceipt } from '../../src/utils/tai/brains/paidBrain';
import { setPaidMaySee, paidMaySee } from '../../src/utils/tai/brains/paidSight';
import { createHash } from 'node:crypto';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { paidIdentity, PAID_DEFAULT_MODEL } from '../../src/utils/tai/brains/paidBrain';
import { showCapture, confirmLook, resetLookForTests, setLookPhase, requestLook, type LookCapture } from '../../src/utils/tai/senses/look';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
// v6.8.8.10 s5 (Z0.2, rule 19): the paid brain answers only while his Paid brain permission is on, so every choice here is made with it on.
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
const setPaidChoice: typeof choosePaidModel = c => { setPaidBrainAllowed(true); choosePaidModel(c); };

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const B64 = 'QUJDREVGR0g=';   // made-up bytes ("ABCDEFGH"): 8 bytes
const URI = `data:image/jpeg;base64,${B64}`, HASH = 'hash-of-the-shown-frame';
const capture = (o: Partial<{ preview: string; sha256: string }> = {}) => ({ preview: URI, sha256: HASH, imageRef: 'ref-1', width: 640, height: 480, ...o });
const sha = async (u: string) => (u === URI ? HASH : 'some-other-hash');
const pic = (sha256 = HASH): CloudPicture => ({ mimeType: 'image/jpeg', data: B64, bytes: 8, sha256, imageRef: 'ref-1', width: 640, height: 480 });

await provesAsync({ ...C, id: 'v68810.s3.c.cloud_picture_of_returns_the_frame_only_when_its_hash_is_the_slots', sourceRef: 'senses/cloudPicture.ts cloudPictureOf' }, async () => {
  const p = await cloudPictureOf(capture(), sha);
  assert.deepEqual(p, { mimeType: 'image/jpeg', data: B64, bytes: 8, sha256: HASH, imageRef: 'ref-1', width: 640, height: 480 });
  const png = await cloudPictureOf(capture({ preview: 'data:image/png;base64,QUJD' }), async () => HASH); assert.equal(png.mimeType, 'image/png'); assert.equal(png.bytes, 3);
  const code = async (c: ReturnType<typeof capture>, f = sha) => { try { await cloudPictureOf(c, f); return null; } catch (e) { assert.ok(e instanceof CloudPictureError); return e.code; } };
  assert.equal(await code(capture({ sha256: 'not-the-slots-hash' })), 'preview-mismatch');
  assert.equal(await code(capture({ preview: 'not a data uri' })), 'preview-missing');
  assert.equal(await code(capture({ preview: 'data:text/plain;base64,QUJD' })), 'preview-missing');
  assert.equal(await code(capture({ preview: `data:image/jpeg;base64,${'A'.repeat(Math.ceil((CLOUD_PICTURE_MAX_BYTES + 8) / 3) * 4)}` }), async () => HASH), 'too-large');
});

proves({ ...C, id: 'v68810.s3.c.a_handed_picture_is_taken_once_at_most_four_are_held_and_its_facts_carry_no_bytes', sourceRef: 'senses/cloudPicture.ts handPicture, takePicture, pictureFacts' }, () => {
  resetCloudPicturesForTests();
  let d = 0; const discard = async () => { d++; };
  handPicture('r1', pic(), discard); const t = takePicture('r1'); assert.equal(t!.picture.sha256, HASH); assert.equal(takePicture('r1'), null, 'a second take is empty');
  for (let i = 0; i < 6; i++) handPicture(`q${i}`, pic(), discard);
  assert.equal(d, 2, 'the two oldest were discarded'); assert.equal(takePicture('q0'), null); assert.equal(takePicture('q1'), null);
  for (let i = 2; i < 6; i++) assert.ok(takePicture(`q${i}`), `q${i} is held`);
  const f = pictureFacts(pic()); assert.deepEqual(f, { mimeType: 'image/jpeg', bytes: 8, width: 640, height: 480, sha256: HASH }); assert.ok(!('data' in f) && !JSON.stringify(f).includes(B64));
  resetCloudPicturesForTests();
});

await provesAsync({ ...C, id: 'v68810.s3.c.cloud_is_a_look_brain_and_ready_and_the_others_are_unchanged', sourceRef: 'scripts/tai-native/services.mjs LOOK_BRAINS, lookBrainOf, lookReadyFor' }, async () => {
  assert.ok(LOOK_BRAINS.includes('cloud')); assert.equal(lookBrainOf('cloud'), 'cloud'); assert.equal(lookBrainOf('nonsense'), 'qwen'); assert.equal(lookBrainOf('qwen'), 'qwen');
  assert.deepEqual(await lookReadyFor('cloud'), { ready: true, brain: 'cloud' });
  assert.deepEqual(await lookReadyFor('apple'), { ready: true, brain: 'apple' });
  const q = await lookReadyFor('qwen', { qwenReady: async () => ({ ready: false, reason: 'no model' }) } as never);
  assert.equal(q.brain, 'qwen'); assert.notEqual((q as { ready: boolean }).ready, undefined);
});

proves({ ...C, id: 'v68810.s3.c.the_look_reason_names_the_gemini_camera_snapshot_and_grok_never_receives_images', sourceRef: 'senses/look.ts lookUnsupportedReason' }, () => {
  for (const m of ['gemini-live-free', 'gemini-live-paid'] as const) { const r = lookUnsupportedReason(m)!; assert.match(r, /Gemini Live 1/); assert.match(r, /Camera snapshots/); assert.match(r, /one photo/); }
  assert.match(lookUnsupportedReason('xai-realtime')!, /Grok never receives images/);
  assert.equal(lookUnsupportedReason('qwen-local'), null);
});

/* ── the paid brain ── */
const KEYS = { gemini: 'made-up-gemini-key', anthropic: 'made-up-claude-key' };
setPaidKeysForTests(p => KEYS[p]);
const geminiEngine = () => { const calls: Array<{ contents: Array<{ role: string; parts: Array<Record<string, unknown>> }> }> = [];
  return { calls, engine: (async (a: never) => { calls.push(a); (a as { onChunk?: (t: string) => void }).onChunk?.('A mug.'); return { text: 'A mug.', streamed: true, usage: { inputTokens: 100, outputTokens: 10 }, costUsd: 0.01 }; }) as never }; };
const claudeEngine = () => { const calls: Array<{ messages: Array<{ role: string; content: unknown }> }> = [];
  return { calls, engine: (async (_k: string, messages: never, _o: unknown, onChunk: (t: string) => void, _t: unknown, onUsage: (u: unknown) => void) => { calls.push({ messages }); onChunk('A mug.'); onUsage({ inputTokens: 100, outputTokens: 10, cost: 0.02 }); }) as never }; };
const req = (image?: { sha256: string }) => ({ requestId: 'req-pic', messages: [{ role: 'system', content: 'You are TIA.' }, { role: 'user', content: 'Hi.' }, { role: 'assistant', content: 'Hello.' }, { role: 'user', content: 'What am I holding?' }], ...(image ? { image } : {}) });
const readAll = async (res: Response) => (await res.text()).split('\n').filter(Boolean).map(l => JSON.parse(l) as { type: string });
const choose = (id: string) => { const m = paidModelOf(id)!; setPaidChoice({ model: m.id, level: m.defaultLevel, maxOutput: 2048 }); };
const hand = () => { let d = 0; handPicture('req-pic', pic(), async () => { d++; }); return () => d; };

await provesAsync({ ...C, id: 'v68810.s3.c.gemini_gets_the_frame_on_the_last_user_content_only_and_the_slot_is_discarded_once', sourceRef: 'brains/paidBrain.ts paidGenerate (gemini, picture)' }, async () => {
  resetPaidBrainForTests(); setPaidKeysForTests(p => KEYS[p]); resetCloudPicturesForTests(); localStorage.clear(); setPaidMaySee('look', true); assert.ok(paidMaySee('look'));
  choose('gemini-4-hydrogen'); const g = geminiEngine(), receipts: PaidReceipt[] = []; const discarded = hand();
  const lines = await readAll(await paidGenerate(req({ sha256: HASH }), undefined, { gemini: g.engine }, r => receipts.push(r)));
  assert.equal(lines.at(-1)!.type, 'completed');
  const c = g.calls[0]!.contents; assert.equal(c.length, 3);
  assert.deepEqual(c[2]!.parts, [{ inlineData: { mimeType: 'image/jpeg', data: B64 } }, { text: 'What am I holding?' }]);
  assert.deepEqual(c[0]!.parts, [{ text: 'Hi.' }]); assert.deepEqual(c[1]!.parts, [{ text: 'Hello.' }]);
  assert.equal(c.filter(x => x.parts.some(p => 'inlineData' in p)).length, 1, 'only one content carries the frame');
  assert.equal(discarded(), 1, 'the slot is discarded once'); assert.equal(takePicture('req-pic'), null);
  assert.deepEqual(receipts[0]!.image, { mimeType: 'image/jpeg', bytes: 8, width: 640, height: 480, sha256: HASH });
  assert.ok(!JSON.stringify(receipts).includes(B64), 'the receipt holds no data');
  resetPaidBrainForTests();
});

await provesAsync({ ...C, id: 'v68810.s3.c.claude_gets_the_last_user_turn_as_blocks_with_the_image_first', sourceRef: 'brains/paidBrain.ts paidGenerate (claude, picture), withClaudePicture' }, async () => {
  resetPaidBrainForTests(); setPaidKeysForTests(p => KEYS[p]); resetCloudPicturesForTests(); localStorage.clear(); setPaidMaySee('look', true);
  choose('claude-sonnet-5-5'); const g = claudeEngine(), receipts: PaidReceipt[] = []; const discarded = hand();
  await readAll(await paidGenerate(req({ sha256: HASH }), undefined, { claude: g.engine }, r => receipts.push(r)));
  const m = g.calls[0]!.messages; const last = m[m.length - 1]!;
  assert.equal(last.role, 'user'); assert.deepEqual(last.content, [{ type: 'image_url', image_url: { url: URI } }, { type: 'text', text: 'What am I holding?' }]);
  assert.ok(m.slice(0, -1).every(x => typeof x.content === 'string'), 'earlier turns are untouched');
  assert.equal(discarded(), 1); assert.deepEqual(receipts[0]!.image, pictureFacts(pic())); assert.ok(!JSON.stringify(receipts).includes(B64));
  // withClaudePicture, pure
  const turns = [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }, { role: 'user', content: 'c' }];
  assert.equal(withClaudePicture(turns, null), turns); assert.deepEqual(withClaudePicture(turns, pic())[2]!.content, [{ type: 'image_url', image_url: { url: URI } }, { type: 'text', text: 'c' }]);
  assert.equal(turns[2]!.content, 'c', 'the input is not changed'); assert.equal(withClaudePicture([{ role: 'assistant', content: 'b' }], pic()).length, 1);
  assert.deepEqual(withClaudePicture([{ role: 'user', content: [{ type: 'text', text: 'z' }] }], pic())[0]!.content, [{ type: 'image_url', image_url: { url: URI } }, { type: 'text', text: 'z' }]);
  resetPaidBrainForTests();
});

await provesAsync({ ...C, id: 'v68810.s3.c.with_the_switch_off_or_another_hash_no_image_is_sent_and_the_slot_is_discarded_and_with_none_handed_nothing_changes', sourceRef: 'brains/paidBrain.ts paidGenerate (picture gate)' }, async () => {
  const run = async (o: { on: boolean; named?: string | null; handed: boolean }) => {
    resetPaidBrainForTests(); setPaidKeysForTests(p => KEYS[p]); resetCloudPicturesForTests(); localStorage.clear(); setPaidMaySee('look', o.on); choose('gemini-4-hydrogen');
    const g = geminiEngine(), receipts: PaidReceipt[] = []; const discarded = o.handed ? hand() : () => 0;
    await readAll(await paidGenerate(req(o.named === null ? undefined : { sha256: o.named ?? HASH }), undefined, { gemini: g.engine }, r => receipts.push(r)));
    return { g, receipts, discarded: discarded(), left: takePicture('req-pic') };
  };
  const off = await run({ on: false, handed: true });
  assert.ok(!JSON.stringify(off.g.calls[0]!.contents).includes('inlineData')); assert.equal(off.discarded, 1); assert.equal(off.left, null); assert.ok(!('image' in off.receipts[0]!));
  const bad = await run({ on: true, named: 'a-different-hash', handed: true });
  assert.ok(!JSON.stringify(bad.g.calls[0]!.contents).includes('inlineData')); assert.equal(bad.discarded, 1); assert.ok(!('image' in bad.receipts[0]!));
  const unnamed = await run({ on: true, named: null, handed: true });
  assert.ok(!JSON.stringify(unnamed.g.calls[0]!.contents).includes('inlineData')); assert.equal(unnamed.discarded, 1);
  const none = await run({ on: true, handed: false });
  assert.deepEqual(none.g.calls[0]!.contents.map(c => c.parts), [[{ text: 'Hi.' }], [{ text: 'Hello.' }], [{ text: 'What am I holding?' }]]); assert.ok(!('image' in none.receipts[0]!));
  resetPaidBrainForTests();
});

/* v6.8.8.10 s4 (0.1): a look the paid brain handles keeps its own name on the route: the private-cloud route no longer overwrites it. */
await provesAsync({ ...C, id: 'v68810.s4.0.a_paid_brains_look_records_pictureBy_paid_and_deepBrain_paid', sourceRef: 'qwenResponder.ts paid look route (0.1: else if pcc)' }, async () => {
  resetPaidBrainForTests(); setPaidKeysForTests(p => KEYS[p]); resetCloudPicturesForTests(); resetLookForTests(); localStorage.clear(); setPaidMaySee('look', true);
  const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const bytes = Buffer.from(PNG, 'base64'), sha = createHash('sha256').update(bytes).digest('hex');
  const capture: LookCapture = { imageRef: 'img-paid', expiresAt: Date.now() + 120_000, sha256: sha, preview: `data:image/png;base64,${PNG}`, source: 'camera', width: 1, height: 1, bytes: bytes.length, captureMs: null, meanLuminance: null, luminanceSpread: null, kept: false, fixture: true };
  const op = requestLook('camera', null); setLookPhase('capturing', { source: 'camera' }, op); showCapture(capture, { operationId: op });
  await confirmLook({}, async () => ({ ok: true, confirmed: true }) as never);
  const model = paidModelOf(PAID_DEFAULT_MODEL)!;
  const generate = async (body: { requestId: string }) => new Response([{ type: 'started', identity: paidIdentity(model) }, { type: 'text', text: 'A white square.' }, { type: 'metrics' }, { type: 'completed' }].map(p => JSON.stringify({ requestId: body.requestId, ...p })).join('\n') + '\n', { status: 200 });
  const r = createQwenResponder({ fetchImpl: (async () => new Response('{}', { status: 404 })) as typeof fetch, transport: 'paid', pollMs: 1, paid: { generate: generate as never, readiness: () => ({ ready: true, model }) } });
  await r.prepare!(new AbortController().signal);
  const routes: Array<Record<string, any>> = [];
  await r.respond('What is this?', { turnIndex: 1, currentTurnId: 'u1', sessionId: 's', origin: 'active-speech', onRoute: (x: any) => routes.push(x), onText: () => {} } as never);
  const route = Object.assign({}, ...routes);
  assert.equal(route.pictureBy, 'paid'); assert.equal(route.deepBrain, 'paid'); assert.ok(!routes.some(x => x.pictureBy === 'pcc' || x.deepBrain === 'pcc'), 'no private-cloud route overwrites it');
  resetLookForTests(); resetPaidBrainForTests();
});

finishEvidenceSuite('v6.8.8.10 s3 Gate C: the cloud picture, look brains, the look reason, and the paid brain with a frame');
