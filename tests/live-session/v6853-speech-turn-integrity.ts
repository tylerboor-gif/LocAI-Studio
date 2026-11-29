// v6.8.5.3 Gate E reissue (Package B) — speech turn integrity and the Qwen request lifecycle, browser side.
// Owner-Mac session tai-tai-mvmf5gz7 (qwen-apple): one spoken request became two finalized turns, two screen captures, a
// cancelled first reply and a second Qwen request refused by the one-request-at-a-time worker. The native cause and fix
// are proven in the LocAI Voice turn engine simulation (tests/live-session/tai-voice-bargein.ts, scenarios S9). Here: the
// real Apple speech adapter + session controller + Qwen responder + direct look against a scripted LocAI Voice helper and
// a scripted launcher (real consent grants, look route, confirm, generate). No microphone, recognizer or Mac is claimed.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createAppleSpeechAdapter, HELPER_SILENT_GUARD_MS, CONTINUATION_MS, type HelperEvent, type SpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { createQwenResponder, qwenOwnerWords } from '../../src/utils/tai/qwenResponder';   // v6.8.7.4 D2: the owner's words follow LocAI's turn note
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { resetLookForTests } from '../../src/utils/tai/senses/look';
import { __resetDirectLookForTests } from '../../src/utils/tai/senses/lookDirect';
import type { TaiAssistantTurnV1, TaiUserTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const jpeg = readFileSync('scripts/tai-native/fixture-look/camera.jpg'), sha256 = createHash('sha256').update(jpeg).digest('hex');
const identity = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', contextTokens: 16384, fixture: false, configSha256: 'c'.repeat(64) };
// ── scripted launcher: consent ledger, look route, slot confirm, one-request-at-a-time generate ─────────────────────
const grants: string[] = [], looks: Array<{ consentRef: string }> = [], gens: Array<{ requestId: string; image: unknown; last: string; status: number }> = [];
let held: string | null = null, active = 0, maxActive = 0, busyFor = 0, genDelay = 5, n = 0;
const nd = (lines: object[]) => new Response(lines.map(l => JSON.stringify(l) + '\n').join(''), { headers: { 'Content-Type': 'application/x-ndjson' } });
const launcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const path = String(input).replace(/^\/launcher/, ''), body = init?.body ? JSON.parse(String(init.body)) : {};
  assert.ok(path.startsWith('/tai/'), `launcher-local only: ${path}`);
  if (path === '/tai/local/status') return Response.json({ state: 'ready', configured: { pythonExists: true, modelExists: true }, health: { identity }, vision: { check: { passed: true, cases: [], fixture: false, at: Date.now(), ms: 1 } } });
  if (path === '/tai/native/consent/grant') { const ref = `consent-${body.capability}-${String(++n).padStart(4, '0')}`; grants.push(ref); return Response.json({ ok: true, consentRef: ref, expiresAt: Date.now() + 60_000 }); }
  if (path === '/tai/native/invoke' && body.op === 'targets') return nd([{ t: 'result', result: { targets: [{ kind: 'display', id: 'display-1', label: 'Display 1' }], permission: 'granted' }, receipt: { callId: 'x', module: 'imageSource', op: 'targets', resultClass: 'ok', ms: 1 } }]);
  if (path === '/tai/native/look') {
    assert.ok(grants.includes(body.consentRef) && !looks.some(l => l.consentRef === body.consentRef), 'every capture uses its own unused grant');
    looks.push({ consentRef: body.consentRef }); held = `img-${String(looks.length).padStart(18, '0')}`;
    return Response.json({ imageRef: held, expiresAt: Date.now() + 60_000, sha256, preview: `data:image/jpeg;base64,${jpeg.toString('base64')}`, source: 'screen', width: 320, height: 240, bytes: jpeg.length, captureMs: 3, target: 'display-1', meanLuminance: 120, luminanceSpread: 40, kept: false, fixture: false });
  }
  if (path === '/tai/local/vision/confirm') return Response.json({ ok: body.sha256 === sha256, confirmed: true });
  if (path === '/tai/local/generate') {
    if (active > 0 || busyFor > 0) { if (busyFor > 0) busyFor--; gens.push({ requestId: body.requestId, image: body.image ?? null, last: qwenOwnerWords(body.messages.at(-1).content), status: 409 }); return Response.json({ error: 'One Qwen request at a time; no unbounded queue.', code: 'busy', draining: true }, { status: 409 }); }
    active++; maxActive = Math.max(maxActive, active);
    gens.push({ requestId: body.requestId, image: body.image ?? null, last: qwenOwnerWords(body.messages.at(-1).content), status: 200 });
    const id = body.requestId, text = body.image ? 'Hub, Projects and Compare.' : 'Okay.';
    const signal = init?.signal;
    return new Response(new ReadableStream({ start(c) {
      const send = (p: object) => c.enqueue(new TextEncoder().encode(JSON.stringify({ ...p, requestId: id }) + '\n'));
      let open = true; const finish = () => { if (open) { open = false; active--; } };
      signal?.addEventListener('abort', () => { finish(); try { c.error(new DOMException('aborted', 'AbortError')); } catch { /* closed */ } }, { once: true });
      send({ type: 'started', identity }); send({ type: 'context', promptTokens: 20, ...(body.image ? { modality: 'image', image: { tokens: 80 } } : {}) });
      setTimeout(() => { if (signal?.aborted) return; send({ type: 'text', text }); send({ type: 'metrics', outputTokens: 4, ...(body.image ? { imageDiscarded: true } : {}) }); send({ type: 'completed', metrics: {} }); finish(); c.close(); }, genDelay);
    } }), { headers: { 'Content-Type': 'application/x-ndjson' } });
  }
  return Response.json({ ok: true });
}) as typeof fetch;
globalThis.fetch = launcher; setNativeTransportForTests(launcher);

// ── scripted LocAI Voice helper: the events the corrected turn engine emits ─────────────────────────────────────────
let push: (e: HelperEvent) => void = () => {};
const spoken: string[] = [];
const bridge: SpeechBridge = {
  get: async () => ({ ok: true, status: 200, body: { running: true, ready: true } }),
  post: async (path, body) => {
    const b = (body ?? {}) as Record<string, unknown>;
    if (path === '/tai/speech/command' && b.cmd === 'hello') setTimeout(() => push({ type: 'ready', transcriberAvailable: true, fixture: true }), 1);
    if (path === '/tai/speech/command' && b.cmd === 'start') setTimeout(() => push({ type: 'micStarted' }), 1);
    if (path === '/tai/speech/command' && b.cmd === 'speak') {
      spoken.push(String(b.text));
      setTimeout(() => { push({ type: 'ttsStarted', utteranceId: b.utteranceId }); skew += CONTINUATION_MS + 100; }, playbackDelay);   // v6.8.8.4: her scripted reply has been audible past CONTINUATION_MS (the one rule is proved in v6884-turn-taking.ts)
      setTimeout(() => push({ type: 'ttsEnded', utteranceId: b.utteranceId, completed: true, heardText: b.text, heardMs: 5 }), playbackDelay + 2);
    }
    return { ok: true, status: 200, body: { ok: true, running: true } };
  },
  events: async (onEvent, signal) => { push = onEvent; await new Promise<void>(r => signal.addEventListener('abort', () => r(), { once: true })); },
};
let playbackDelay = 2, skew = 0;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const until = async (f: () => boolean, label: string, ms = 4000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await sleep(5); } };
const timing = (pending = false) => ({ closedOn: 'provisional', partialTurnDelayMs: 1600, finalTurnDelayMs: 900, appliedRevision: 2, pending });
async function session() {
  resetLookForTests(); __resetDirectLookForTests();
  skew = 0; grants.length = 0; looks.length = 0; gens.length = 0; spoken.length = 0; busyFor = 0; maxActive = 0; active = 0; genDelay = 5; playbackDelay = 2;
  const c = new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', allowFixtureSpeech: true, bridge, responder: createQwenResponder({ fetchImpl: launcher }), now: () => Date.now() + skew, speechTimeoutMs: 3000 }) } });
  await c.start('qwen-local'); await sleep(10);
  return c;
}
const users = (c: TaiSessionController) => c.getSnapshot().turns.filter(t => t.role === 'user') as TaiUserTurnV1[];
const replies = (c: TaiSessionController) => c.getSnapshot().turns.filter(t => t.role === 'assistant') as TaiAssistantTurnV1[];
const ok = () => gens.filter(g => g.status === 200);
const FULL = 'Can you look at my screen and tell me 3 navigational buttons?';

await provesAsync({ claim: undefined as never, id: 'v6853.eb.owner_session_one_utterance_one_turn_one_capture_one_generation', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'LocAI Voice final(provisional) → appleSpeechAdapter.onFinal waits → final(revision, same turnId) → one speakReply → qwenResponder directLook → one grant/capture/confirm → one /generate' }, async () => {
  const c = await session();
  // The owner's words close on provisional recognition at the pause ("…and tell"), then the same audio grows.
  push({ type: 'final', turnId: 'apple-u1', text: 'Can you look at my screen and tell', provisional: true, revision: 0, timing: timing() });
  await sleep(60);
  assert.equal(users(c).length, 1, 'the turn is shown'); assert.equal(replies(c).length, 0, 'no reply to provisional words');
  assert.equal(grants.length + looks.length + gens.length, 0, 'no grant, capture or inference while the turn can still grow');
  push({ type: 'final', turnId: 'apple-u1', text: FULL, provisional: false, revision: 1, timing: { ...timing(), closedOn: 'final' } });
  await until(() => replies(c).some(r => r.delivery === 'heard'), 'one spoken answer');
  await sleep(40);
  assert.equal(users(c).length, 1, 'one logical owner turn'); assert.equal(users(c)[0].text, FULL, 'the original long question is intact');
  assert.equal(users(c)[0].revisions, 1); assert.equal(users(c)[0].transcriptionReceipt?.voiceTiming?.revisions, 1);
  assert.equal(replies(c).length, 1, 'one reply, none cancelled'); assert.equal(replies(c)[0].generationReceipt?.image?.outcome, 'answered');
  assert.equal(grants.length, 1, 'one screen-look grant'); assert.equal(looks.length, 1, 'one capture'); assert.equal(gens.length, 1, 'one Qwen request, never refused');
  assert.equal(gens[0].last, FULL);
  await c.stop();
});

await provesAsync({ claim: undefined as never, id: 'v6853.eb.provisional_turns_settle_by_final_silence_or_helper_guard', evidence: ['production-behavior'], sourceRef: 'appleSpeechAdapter.onFinal settledBy + HELPER_SILENT_GUARD_MS (LocAI Voice settles by final, silence or window; the page guards a silent helper)' }, async () => {
  let c = await session();
  push({ type: 'final', turnId: 'apple-u1', text: 'what is twelve times twelve', provisional: true, timing: timing() });
  await sleep(30); assert.equal(gens.length, 0);
  push({ type: 'final', turnId: 'apple-u1', text: 'what is twelve times twelve', provisional: false, settledBy: 'final', timing: { ...timing(), closedOn: 'settled' } });
  await until(() => ok().length === 1, 'settled by the recognizer final → one reply');
  assert.equal(users(c).length, 1); assert.equal(users(c)[0].transcriptionReceipt?.voiceTiming?.settledBy, 'final');
  await c.stop();
  // A helper that never settles: LocAI Voice's own settle ('silence') is the rule; a helper that stops answering altogether gets the page's guard, once, with what it has.
  c = await session();
  const realSetTimeout = globalThis.setTimeout;
  (globalThis as { setTimeout: unknown }).setTimeout = ((fn: () => void, ms?: number) => realSetTimeout(fn, ms === HELPER_SILENT_GUARD_MS ? 20 : ms)) as typeof setTimeout;
  try {
    push({ type: 'final', turnId: 'apple-u7', text: 'tell me a joke', provisional: true, timing: timing() });
    await until(() => ok().length === 1, 'helper guard');
  } finally { globalThis.setTimeout = realSetTimeout; }
  assert.equal(users(c)[0].transcriptionReceipt?.voiceTiming?.settledBy, 'helper-silent'); assert.equal(ok()[0].last, 'tell me a joke');
  await c.stop();
});

await provesAsync({ claim: undefined as never, id: 'v6853.eb.genuine_repeat_is_two_turns_with_two_fresh_grants', evidence: ['production-behavior'], sourceRef: 'distinct LocAI Voice turnIds → two replies; captureLook per-use grant' }, async () => {
  const c = await session();
  push({ type: 'final', turnId: 'apple-u1', text: 'look at my screen', provisional: false, timing: { ...timing(), closedOn: 'final' } });
  await until(() => replies(c).some(r => r.delivery === 'heard'), 'first look answered');
  push({ type: 'final', turnId: 'apple-u2', text: 'look at my screen', provisional: false, timing: { ...timing(), closedOn: 'final' } });
  await until(() => replies(c).filter(r => r.delivery === 'heard').length === 2, 'the repeat is answered too');
  assert.equal(users(c).length, 2, 'a deliberate repeat stays its own turn');
  assert.equal(looks.length, 2); assert.equal(grants.length, 2); assert.notEqual(looks[0].consentRef, looks[1].consentRef, 'never a reused grant');
  await c.stop();
});

await provesAsync({ claim: undefined as never, id: 'v6853.eb.cancelled_request_drains_before_the_next_one', evidence: ['production-behavior'], sourceRef: 'speakReply awaits the interrupted reply; qwenResponder waits for its previous request and retries "busy" (bounded) with the same request' }, async () => {
  const c = await session();
  genDelay = 120;
  push({ type: 'final', turnId: 'apple-u1', text: 'write me a long story', provisional: false, timing: { ...timing(), closedOn: 'final' } });
  await until(() => ok().length === 1, 'first request running');
  busyFor = 2;   // the launcher still owns the cancelled request for a moment after the client lets go
  genDelay = 5;
  // v6.8.8.4 A3: his words while her reply to the first is still being worked out extend that turn: the first request is
  // cancelled and the whole sentence is asked once, as the same drained, retried request.
  const JOINED = 'write me a long story actually, just say hi';
  push({ type: 'final', turnId: 'apple-u2', text: 'actually, just say hi', provisional: false, timing: { ...timing(), closedOn: 'final' } });
  await until(() => replies(c).some(r => r.delivery === 'heard'), 'the joined sentence is answered');
  assert.equal(maxActive, 1, 'never two Qwen requests at once');
  assert.equal(gens.filter(g => g.status === 409).length, 2, 'two busy refusals while it drained'); assert.equal(ok().length, 2);
  assert.equal(new Set(gens.filter(g => g.last === JOINED).map(g => g.requestId)).size, 1, 'retried as the SAME request, not a new one');
  const first = replies(c)[0];
  assert.equal(first.delivery, 'cancelled', 'the cancelled reply is recorded cancelled, never answered'); assert.notEqual(first.generatedText, 'Okay.');
  await c.stop();
});

await provesAsync({ claim: undefined as never, id: 'v6853.eb.late_revision_after_reply_began', evidence: ['production-behavior'], sourceRef: 'appleSpeechAdapter.onFinal lateRevision: restarted | kept-reply-audible | kept-look-in-progress' }, async () => {
  // Nothing heard yet and no look ran → restart once with the full words.
  let c = await session(); genDelay = 80;
  push({ type: 'final', turnId: 'apple-u1', text: 'show me the three biggest files', provisional: false, timing: { ...timing(), closedOn: 'final' } });
  await until(() => ok().length === 1, 'reply began'); genDelay = 5;
  push({ type: 'final', turnId: 'apple-u1', text: 'show me the three biggest files in downloads', provisional: false, revision: 1, timing: { ...timing(), closedOn: 'final' } });
  await until(() => replies(c).some(r => r.delivery === 'heard'), 'restarted reply');
  assert.equal(users(c).length, 1); assert.equal(users(c)[0].transcriptionReceipt?.voiceTiming?.lateRevision, 'joined', 'v6.8.8.4: the one rule names it joined (it was `restarted`); the reply is stopped and the whole is answered once');
  assert.equal(ok().at(-1)!.last, 'show me the three biggest files in downloads'); assert.equal(maxActive, 1);
  await c.stop();
  // A look already captured for it → keep the reply (no second grant for one request).
  c = await session(); genDelay = 80;
  push({ type: 'final', turnId: 'apple-u1', text: 'look at my screen', provisional: false, timing: { ...timing(), closedOn: 'final' } });
  await until(() => looks.length === 1, 'look captured');
  push({ type: 'final', turnId: 'apple-u1', text: 'look at my screen and read the title', provisional: false, revision: 1, timing: { ...timing(), closedOn: 'final' } });
  await until(() => replies(c).some(r => r.delivery === 'heard'), 'the look reply completes');
  await sleep(30);
  assert.equal(looks.length, 1); assert.equal(grants.length, 1); assert.equal(users(c)[0].transcriptionReceipt?.voiceTiming?.lateRevision, 'kept-look-in-progress');
  assert.equal(users(c)[0].text, 'look at my screen and read the title', 'the transcript still shows what was said');
  await c.stop();
});

await provesAsync({ claim: undefined as never, id: 'v6853.eb.effective_versus_pending_calibration_recorded', evidence: ['production-behavior'], sourceRef: 'BargeIn.swift timingFacts → final.timing → user.final voiceTiming (transcriptionReceipt)' }, async () => {
  const c = await session();
  push({ type: 'final', turnId: 'apple-u1', text: 'hello there', provisional: false, timing: { closedOn: 'final', partialTurnDelayMs: 2200, finalTurnDelayMs: 1100, appliedRevision: 3, pending: true }, audioMs: [100, 1400] });
  await until(() => ok().length === 1, 'reply');
  assert.deepEqual(users(c)[0].transcriptionReceipt?.voiceTiming, { closedOn: 'final', partialTurnDelayMs: 2200, finalTurnDelayMs: 1100, appliedRevision: 3, pending: true, audioMs: [100, 1400] },
    'the delays that closed this turn, which tuning revision was in force, and that a newer one was still pending');
  await c.stop();
});

await provesAsync({claim:undefined as never,id:'v6854.iii.normal_questions_repeats_and_stale_capture',evidence:['production-behavior','production-callsite'],sourceRef:'Real appleSpeechAdapter + controller + Qwen responder: three native-identified turns, genuine repeats, same-audio revision and stopped/replaced-stream guard'},async()=>{
 for(const questions of [['What is twelve times twelve?','Which day comes after Monday?','How many sides does a triangle have?'],['What is twelve times twelve?','What is twelve times twelve?','What is twelve times twelve?']]){
  const c=await session();try{
   for(let i=0;i<questions.length;i++){push({type:'final',turnId:`apple-u${i+1}`,text:questions[i],provisional:false,revision:0,audioMs:[0,(i*4+1)*1000],timing:{...timing(),closedOn:'final'}});await until(()=>replies(c).filter(r=>r.delivery==='heard').length===i+1,'one audible-shaped reply per native turn');}
   assert.equal(users(c).length,3);assert.equal(new Set(users(c).map(t=>t.id)).size,3);assert.equal(gens.length,3);assert.equal(maxActive,1);assert.equal(grants.length+looks.length,0);
   push({type:'final',turnId:'apple-u3',text:questions[2]+' Corrected transcription.',provisional:false,revision:1,audioMs:[0,9000],timing:{...timing(),closedOn:'final'}});await sleep(30);assert.equal(gens.length,3,'same native audio ID revision cannot authorize another answer after playback');
   const stale=push;await c.stop();stale({type:'final',turnId:'stale-turn',text:'Look at my screen',provisional:false});await sleep(20);assert.equal(gens.length,3);assert.equal(grants.length+looks.length,0);
   const next=await session();try{stale({type:'final',turnId:'old-stream',text:'Look at my screen',provisional:false});await sleep(20);assert.equal(gens.length,0,'old disconnected event stream cannot authorize a request in the new capture');assert.equal(grants.length+looks.length,0);}finally{await next.stop();}
  }finally{await c.stop();}
 }
});

finishEvidenceSuite('v6.8.5.3 Gate E reissue B — speech turn integrity (one utterance → one turn → one capture → one generation), genuine repeats, drained cancellations, late revisions and calibration facts (scripted LocAI Voice + launcher; no microphone or Mac claim)');
