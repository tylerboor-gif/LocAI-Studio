// v6.8.8.11 session 3, Gate A2 (Ty 12-22): her start after a document or a look. Real: documents/inPlay.ts over a stand-in document service; the real
// qwenResponder as the local seat over a stand-in launcher that records /prime and /generate, with her tools built as host.ts builds them; for the switch,
// host.ts's own local seat (createTaiController, warmLocalSeat) and its own subscription. Made-up files; no model, no Mac, no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { createTaiController } from '../../src/utils/tai/host';
import { releaseKeptLocalWorker, setQwenTools } from '../../src/utils/tai/brains/localSeat';
import { saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
import { setCapabilitySwitch, resetShortcutPrefsForTests } from '../../src/utils/tai/shortcutPrefs';
// v6.9.1 s1 (rule 19): the one list; the document tool is `files` (doc_…), the two looks are `vision`.
import { spineTools } from '../../src/utils/tai/turn/tools';
import { offeredActions, offersOperation } from '../../src/utils/tai/turn/spine';
import { loadTaiBehavior } from '../../src/utils/tai/behaviorPrefs';
import { documentHeld, documentInPlayFor, documentsFollow, documentDrafted, attachDocument, attachedDocument, clearAttachedDocument, takeAttachedDocument,
  subscribeAttachedDocument, resetDocumentsInPlayForTests, setDocumentTransportForTests, type DocumentInPlay } from '../../src/utils/tai/documents/inPlay';
import { requestLook, setLookPhase, showCapture, confirmLook, takeArmedLook, resetLookForTests, type ArmedLook, type LookCapture } from '../../src/utils/tai/senses/look';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
type Body = Record<string, any>;
const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'Content-Type': 'application/json' } });
const docs = (async (input: RequestInfo | URL) => String(input).endsWith('/docs/attach') ? json({ ok: true, path: '/Users/made-up/.locai/tai/documents/abc/Plan.docx', name: 'Plan.docx' }) : json({ ok: true, already: true })) as typeof fetch;
const attach = () => attachDocument({ name: 'Plan.docx', arrayBuffer: async () => new TextEncoder().encode('made-up bytes').buffer });
const fresh = () => { resetDocumentsInPlayForTests(); setDocumentTransportForTests(docs); };
const none = { shelf: async () => [], draft: async () => null };

/* ───────── what is in play ───────── */
await provesAsync({ ...C, id: 'v68811.s3.a2.every_change_into_or_out_of_a_document_is_told_once_and_readers_never_see_a_step_of_it', sourceRef: 'documents/inPlay.ts change, attachDocument, documentInPlayFor, clearAttachedDocument' }, async () => {
  fresh();
  const seen: boolean[] = []; const off = subscribeAttachedDocument(() => seen.push(documentHeld()));
  const told = () => seen.splice(0);
  takeAttachedDocument(); clearAttachedDocument(); documentsFollow(null); documentDrafted(undefined); assert.deepEqual(told(), [], 'nothing changed: nothing told');
  await attach(); assert.deepEqual(told(), [true]);
  await documentInPlayFor({ text: 'Shorter.', sessionId: 'A' }, none); assert.deepEqual(told(), [true], 'from beside the box to held: one telling, still held');
  await documentInPlayFor({ text: 'Again.', sessionId: 'A' }, none); assert.deepEqual(told(), []);
  documentsFollow('A'); assert.deepEqual(told(), []);
  documentsFollow('B'); assert.deepEqual(told(), [false]); documentsFollow('B'); documentsFollow(null); assert.deepEqual(told(), []);
  await attach(); told(); clearAttachedDocument(); assert.deepEqual(told(), [false]); clearAttachedDocument(); assert.deepEqual(told(), []);
  off(); setDocumentTransportForTests(null); resetDocumentsInPlayForTests();
});
await provesAsync({ ...C, id: 'v68811.s3.a2.a_conversations_end_lets_go_what_it_held_and_keeps_a_file_attached_for_the_next_turn', sourceRef: 'documents/inPlay.ts documentsFollow' }, async () => {
  fresh();
  await attach(); await documentInPlayFor({ text: 'Shorter.', sessionId: 'A' }, none);
  documentsFollow(null); assert.equal(documentHeld(), false);
  await attach(); documentsFollow(null); assert.equal(documentHeld(), true); assert.ok(attachedDocument(), 'still beside the box');
  documentsFollow('B'); assert.ok(attachedDocument());
  assert.equal((await documentInPlayFor({ text: 'Read it.', sessionId: 'B' }, none))?.name, 'Plan.docx');
  setDocumentTransportForTests(null); resetDocumentsInPlayForTests();
});
await provesAsync({ ...C, id: 'v68811.s3.a2.a_draft_keeps_a_document_with_her_until_a_turn_finds_none', sourceRef: 'documents/inPlay.ts documentDrafted, documentInPlayFor (drafting)' }, async () => {
  fresh();
  const seen: boolean[] = []; const off = subscribeAttachedDocument(() => seen.push(documentHeld()));
  documentDrafted('A'); documentDrafted('A'); assert.deepEqual(seen.splice(0), [true]);
  const draft: DocumentInPlay = { path: '/x/Plan v2.docx', name: 'Plan v2.docx', source: 'draft', id: 'd1' };
  await documentInPlayFor({ text: 'Again.', sessionId: 'A' }, { shelf: none.shelf, draft: async () => draft }); assert.equal(documentHeld(), true); assert.deepEqual(seen.splice(0), []);
  await documentInPlayFor({ text: 'Thanks.', sessionId: 'A' }, none); assert.equal(documentHeld(), false); assert.deepEqual(seen.splice(0), [false]);
  documentDrafted('A'); documentsFollow('B'); assert.equal(documentHeld(), false, 'a draft ends with its conversation');
  off(); setDocumentTransportForTests(null); resetDocumentsInPlayForTests();
});

/* ───────── her start, at the launcher ───────── */
const PROFILE = (JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { profiles: Array<{ key: string; id: string; runtime: string; runtimeVersion: string; contextTokens: number }> }).profiles.find(p => p.key === 'qwen3.5-4b')!;
const IDENTITY = { id: PROFILE.id, runtime: PROFILE.runtime, runtimeVersion: PROFILE.runtimeVersion, configSha256: 'a'.repeat(64), contextTokens: PROFILE.contextTokens, fixture: false };
function launcher(o: { refusePins?: () => boolean; hold?: (n: number) => Promise<void> | undefined } = {}) {
  const primes: Body[] = [], gens: Body[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input), body: Body = init?.body ? JSON.parse(String(init.body)) : {};
    if (path.endsWith('/local/status')) return json({ state: 'ready', configured: { pythonExists: true, modelExists: true, profileKnown: true }, health: { identity: IDENTITY } });
    if (path.endsWith('/local/launch') || path.endsWith('/local/stop') || path.endsWith('/local/cancel')) return json({ ok: true });
    if (path.endsWith('/local/prime')) {
      primes.push(body); await o.hold?.(primes.length);
      if (body.pin && o.refusePins?.()) return json({ code: 'prime-unsupported', error: 'made up' }, 422);
      return json({ remembered: false, ms: 1 });
    }
    if (!path.endsWith('/local/generate')) return json({ ok: false }, 404);
    gens.push(body);
    const frames = [{ type: 'started', identity: IDENTITY }, { type: 'text', text: 'Done.' }, { type: 'metrics', outputTokens: 4 }, { type: 'completed', metrics: {} }];
    return new Response(frames.map(f => JSON.stringify({ ...f, requestId: body.requestId })).join('\n') + '\n', { headers: { 'Content-Type': 'application/x-ndjson' } });
  }) as typeof fetch;
  return { fetchImpl, primes, gens };
}
const settle = (ms = 30) => new Promise<void>(r => setTimeout(r, ms));
const until = async (f: () => boolean) => { for (let i = 0; i < 400 && !f(); i++) await settle(5); assert.ok(f(), 'bounded fixture condition'); };
const names = (tools: unknown) => (tools as Array<{ function: { name: string } }>).map(t => t.function.name);
const hasDoc = (b: Body) => offersOperation(b.tools, 'document');
const RULE = 'Use a tool only when it helps.';
let hidden = false;   // a change of her tools nobody is told of
const tools = () => spineTools({ screen: true, document: documentHeld() && !hidden }) as readonly unknown[];
async function seat(o: Parameters<typeof launcher>[0] = {}) {
  await releaseKeptLocalWorker(); localStorage.clear(); resetPaidChoiceForTests(); saveDeepBrain('pcc'); fresh(); hidden = false;
  const L = launcher(o);
  const q = createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1, seatTools: tools, seatRule: () => RULE, subscribeSeatTools: subscribeAttachedDocument } as never) as unknown as TaiResponder;
  await q.prepare!(new AbortController().signal); await until(() => L.primes.length >= 1); await settle();
  return { q, L };
}
const done = async (q: TaiResponder) => { await q.close!(); await releaseKeptLocalWorker(); setDocumentTransportForTests(null); resetDocumentsInPlayForTests(); };
const receipts: Body[] = [];
const ctx = (id: string, sessionId: string, history: TaiTurnV1[] = [], o: Body = {}) => ({ turnIndex: 1, origin: 'typed', currentTurnId: id, sessionId, history, signal: new AbortController().signal, behaviorText: loadTaiBehavior().text,
  turnTools: { tools: tools(), rule: RULE, onCall: () => {} }, onText: () => {}, onRoute: () => {}, onReceipt: (r: Body) => { receipts.push(r); }, ...o }) as unknown as TaiResponderContext;
const differs = () => receipts.at(-1)!.warmRead.differs as { kind: string; toolsSame: boolean };
const docCtx = () => ({ document: { inPlay: { path: '/x/Plan.docx', name: 'Plan.docx', source: 'attached' as const }, page: null } });

for (const how of ['the conversation ends', 'he takes the file off'] as const) {
  await provesAsync({ ...C, id: `v68811.s3.a2.when_${how.replace(/ /g, '_')}_her_start_is_pinned_again_without_the_document_tool`, sourceRef: 'qwenResponder.ts prime (pinnedKey); documents/inPlay.ts documentsFollow, clearAttachedDocument' }, async () => {
    const { q, L } = await seat();
    await attach(); await until(() => L.primes.length >= 2); await settle();
    assert.ok(hasDoc(L.primes[1]!) && L.primes[1]!.pin, 'pinned with the document tool');
    if (how === 'the conversation ends') {
      await documentInPlayFor({ text: 'Shorter.', sessionId: 'A' }, none);
      await q.respond('Shorter.', ctx('u1', 'A', [], docCtx())); await settle(80);
      documentsFollow(null);
    } else clearAttachedDocument();
    await until(() => L.primes.at(-1)!.pin === true && !hasDoc(L.primes.at(-1)!)); await settle(60);
    await q.respond('Hello there.', ctx('n1', 'B'));
    assert.equal(differs().toolsSame, true); assert.equal(differs().kind, 'none');
    await done(q);
  });
}
await provesAsync({ ...C, id: 'v68811.s3.a2.the_exact_mac_fault_a_new_conversation_after_a_document_one_reuses_its_start_on_the_first_turn', sourceRef: 'host.ts observe (documentsFollow) → qwenResponder.ts prepare, prime' }, async () => {
  const first = await seat();
  await attach(); await until(() => first.L.primes.length >= 2);
  await documentInPlayFor({ text: 'Shorter.', sessionId: 'A' }, none);
  await first.q.respond('Shorter.', ctx('u1', 'A', [], docCtx())); await settle(80);
  documentsFollow(null); await first.q.close!();   // as host.ts does when the conversation stops
  documentsFollow('B');
  const L = launcher(), q = createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1, seatTools: tools, seatRule: () => RULE, subscribeSeatTools: subscribeAttachedDocument } as never) as unknown as TaiResponder;
  await q.prepare!(new AbortController().signal); await until(() => L.primes.length >= 1); await settle();
  assert.equal(hasDoc(L.primes[0]!), false);
  await documentInPlayFor({ text: 'What time is it in Lisbon?', sessionId: 'B' }, none);
  await q.respond('What time is it in Lisbon?', ctx('n1', 'B'));
  assert.equal(differs().toolsSame, true); assert.equal(differs().kind, 'none');
  await done(q);
});
await provesAsync({ ...C, id: 'v68811.s3.a2.a_turn_sent_without_the_document_while_the_pin_holds_it_has_the_start_pinned_again', sourceRef: 'qwenResponder.ts pinStale' }, async () => {
  const { q, L } = await seat();
  await attach(); await until(() => L.primes.length >= 2); await settle();
  const before = L.primes.length; hidden = true;
  await q.respond('Never mind the file.', ctx('u1', 'A')); await until(() => L.primes.slice(before).some(p => p.pin)); await settle(80);
  const after = L.primes.slice(before);
  assert.equal(after.length, 2, 'the read of the conversation, then the kept start'); assert.equal(after[0]!.pin, undefined);
  assert.equal(after[1]!.pin, true); assert.equal(hasDoc(after[1]!), false);
  await done(q);
});
await provesAsync({ ...C, id: 'v68811.s3.a2.a_refused_pin_is_not_asked_over_and_over', sourceRef: 'qwenResponder.ts prime (pinStale only after a read)' }, async () => {
  let refuse = false;
  const { q, L } = await seat({ refusePins: () => refuse });
  await attach(); await until(() => L.primes.length >= 2); await settle();
  const before = L.primes.length; hidden = true; refuse = true;
  await q.respond('Never mind the file.', ctx('u1', 'A')); await until(() => L.primes.length >= before + 2); await settle(150);
  assert.equal(L.primes.length, before + 2, 'one read of the conversation and one refused pin');
  await done(q);
});

const still = readFileSync('scripts/tai-native/fixture-look/camera.jpg');
async function armed(): Promise<ArmedLook> {
  resetLookForTests();
  const sha256 = (await import('node:crypto')).createHash('sha256').update(still).digest('hex');
  const capture = { imageRef: 'img-000000000000000001', expiresAt: Date.now() + 120_000, sha256, preview: `data:image/jpeg;base64,${still.toString('base64')}`, source: 'camera', width: 320, height: 240, bytes: still.length, captureMs: 1, meanLuminance: 100, luminanceSpread: 40, kept: false, fixture: true } as LookCapture;
  const op = requestLook('camera', null); setLookPhase('capturing', { source: 'camera' }, op); showCapture(capture, { operationId: op });
  await confirmLook({}, async () => ({ ok: true, confirmed: true }) as never);
  return { ...takeArmedLook(op)!, brain: 'qwen' };
}
await provesAsync({ ...C, id: 'v68811.s3.a2.the_turn_after_a_look_answer_reuses_the_start_read_ahead', sourceRef: 'qwenResponder.ts nextSystem (a look answer carries no tools)' }, async () => {
  const { q, L } = await seat();
  const before = L.primes.length;
  await q.respond('Fit check.', ctx('u1', 'A', [], { afterTool: true, toolLook: await armed() }));
  assert.equal('tools' in L.gens[0]!, false, 'a look answer carries no tools');
  await until(() => L.primes.length > before); await settle(60);
  const turn = (id: string, role: string, text: string) => ({ id, role, text: role === 'user' ? text : undefined, generatedText: role === 'assistant' ? text : undefined, delivery: 'completed', source: 'typed', status: 'final', startedAt: 1, updatedAt: 1 }) as unknown as TaiTurnV1;
  await q.respond('And the shoes?', ctx('u2', 'A', [turn('u1', 'user', 'Fit check.'), turn('a1', 'assistant', 'Done.')]));
  assert.equal(differs().toolsSame, true); assert.equal(differs().kind, 'none');
  await done(q);
});

/* ───────── the switch, through the host's own seat and subscription ───────── */
await provesAsync({ ...C, id: 'v68811.s3.a2.switching_camera_and_screen_reads_the_hosts_local_start_again_once', sourceRef: 'host.ts subscribeSeatTools, localSeatTools, warmLocalSeat' }, async () => {
  await releaseKeptLocalWorker(); localStorage.clear(); resetPaidChoiceForTests(); resetShortcutPrefsForTests(); resetDocumentsInPlayForTests(); saveDeepBrain('qwen'); setQwenTools(true);
  let release!: () => void; const held = new Promise<void>(r => { release = r; });
  const L = launcher({ hold: n => (n === 1 ? held : undefined) });
  const real = globalThis.fetch; globalThis.fetch = L.fetchImpl;
  try {
    const warm = createTaiController({}).warmLocalSeat(new AbortController().signal);
    await until(() => L.primes.length === 1);
    const lookNames = ['look_camera', 'look_screen'];
    assert.deepEqual([...offeredActions(L.primes[0]!.tools, 'vision')], lookNames);
    setCapabilitySwitch('sense.look', false);
    release(); await warm; await settle(80);
    assert.equal(L.primes.length, 2, 'read again, once'); assert.equal(L.primes[1]!.pin, true);
    assert.ok(!names(L.primes[1]!.tools).includes('vision'), 'without vision'); for (const n of lookNames) assert.ok(!offersOperation(L.primes[1]!.tools, n), `without ${n}`);
  } finally { globalThis.fetch = real; await releaseKeptLocalWorker(); resetShortcutPrefsForTests(); localStorage.clear(); }
});

finishEvidenceSuite('v68811-s3-gate-a-prefix');
