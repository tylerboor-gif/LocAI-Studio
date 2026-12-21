// v6.8.8.10 session 3, Gate C1 (rewritten in s4 Gate 0.4): look_camera through the Gemini Live 1 adapter over a stand-in socket. Real: geminiLiveAdapter.ts
// under sessionController.ts and the real runRealtimeTool (so the look path is the real one); stand-in: the socket, audio and `look` (it hands back a
// made-up frame and counts discards). Made-up bytes. No network, no camera. $0.
// Proves: a consented, declared look_camera calls `look` once and sends ONE toolResponse that carries the frame inside it (parts[0].inlineData,
// displayName camera_snapshot, response.image {$ref:'camera_snapshot'}), never a realtimeInput.video frame; the discard runs once after the send; a
// response.route carries liveLook {ok:true, bytes} and no image data appears in any event; a failed look answers with the said line, a toolResponse with no
// parts, and liveLook.ok false; a look that finishes after stop() is discarded and nothing is sent.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { personaFor } from '../../src/utils/tai/persona';
import { BRAIN_MANIFESTS } from '../../src/utils/tai/brains/manifests';
import { geminiLiveSetup } from '../../src/utils/tai/geminiLiveProtocol';
import { readGeminiLiveProfiles, saveGeminiLiveFreeCredential } from '../../src/utils/tai/geminiLiveProfiles';
import { GEMINI_KEY_STORAGE } from '../../src/utils/gemini';
import { createGeminiLiveAdapter } from '../../src/utils/tai/geminiLiveAdapter';
import type { MinimalSocket, RealtimeAudioIO } from '../../src/utils/tai/xaiRealtimeAdapter';
import { TaiSessionController, type TaiPaidConsent } from '../../src/utils/tai/sessionController';
import type { RealtimeToolDeclaration } from '../../scripts/tai-native/realtime-tools.mjs';
import { runRealtimeTool } from '../../src/utils/tai/brains/realtimeTools';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

void proves;
const C = { claim: undefined as never, evidence: 'production-behavior' as const };
globalThis.fetch = (async () => { throw new Error('Unmocked provider request forbidden'); }) as typeof fetch;
localStorage.setItem(GEMINI_KEY_STORAGE, 'existing-paid-fixture-key'); saveGeminiLiveFreeCredential('dedicated-free-fixture-key', 'Dedicated Free');
const profile = readGeminiLiveProfiles().find(p => p.tier === 'free')!;
const L1 = 'gemini-live-1', L38 = 'gemini-3.8-live';
const decl = (name: string): RealtimeToolDeclaration => ({ name, description: `Stand-in ${name}.`, parameters: { type: 'object', properties: {} } });
const LOOK = decl('look_up'), REMEMBER = decl('remember');

class Socket implements MinimalSocket {
  readyState = 0; sent: any[] = []; closed = false;
  onopen: MinimalSocket['onopen'] = null; onmessage: MinimalSocket['onmessage'] = null; onclose: MinimalSocket['onclose'] = null; onerror: MinimalSocket['onerror'] = null;
  constructor(readonly url: string, readonly protocols?: string[]) {}
  send(text: string) { const m = JSON.parse(text); this.sent.push(m); if (m.setup) queueMicrotask(() => this.server({ setupComplete: {} })); }
  close() { this.closed = true; this.readyState = 3; }
  open() { this.readyState = 1; this.onopen?.({}); }
  server(data: unknown) { this.onmessage?.({ data: JSON.stringify(data) }); }
}
function audioFixture() {
  const io: RealtimeAudioIO = { async startCapture() { return 'granted'; }, stopCapture() {}, enqueue() {}, markComplete() {}, clear() { return 0; }, onPlayback() {}, dispose() {} };
  return io;
}
const until = async (f: () => boolean) => { for (let i = 0; i < 200 && !f(); i++) await new Promise(r => setTimeout(r, 5)); assert.ok(f(), 'bounded fixture condition'); };
const settle = () => new Promise(r => setTimeout(r, 40));
const controllers: TaiSessionController[] = [];


const FRAME = 'QUJDREVGR0g=', LOOKCAM = decl('look_camera');
type LookResult = { ok: true; picture: { mimeType: string; data: string; bytes: number }; discard: () => Promise<unknown> } | { ok: false; said: string; code: string };
async function gemini(o: { look: (a: { what: string; signal: AbortSignal; sessionId?: string }) => Promise<LookResult>; tools?: string[] }) {
  const sockets: Socket[] = [];
  const factory = () => createGeminiLiveAdapter({ profile, hasCredential: () => true, readiness: async () => ({ available: true, state: 'ready' }) as never, audio: audioFixture(), model: L1, thinkingLevel: 'low',
    toolList: () => [LOOKCAM], look: o.look as never, runTool: runRealtimeTool as never,
    mint: async (ctx, handle, tools) => ({ value: 'auth-tokens/short-only', expiresAt: Date.now() + 240000, newSessionExpiresAt: Date.now() + 60000,
      setup: geminiLiveSetup({ persona: personaFor(BRAIN_MANIFESTS['gemini-live'], ctx.behavior?.text).text, resumeHandle: handle, model: L1, thinkingLevel: 'low', tools: [...(tools ?? [])] as never }) }),
    socket: url => { const s = new Socket(url); sockets.push(s); queueMicrotask(() => s.open()); return s; } });
  const d = factory().disclosure as any;
  const c = new TaiSessionController({ adapters: { 'gemini-live-free': factory }, timers: { setInterval: () => 0, clearInterval: () => {} } }); controllers.push(c);
  const consent: TaiPaidConsent = { profileId: profile.id, profileRevision: profile.revision, tier: 'free', audioEgressConsent: true, acknowledgedPrivacy: d.privacy, pricingAsOf: d.rateAsOf, capMs: 120000, tools: o.tools ?? ['look_camera'], allowUnknownExposure: true, budgetUsd: .25, budgetMode: 'advisory' };
  await c.start('gemini-live-free', { consent });
  return { c, ws: sockets[0]! };
}
const speak = (ws: Socket) => { ws.server({ serverContent: { inputTranscription: { text: 'what am I holding', finished: true } } }); ws.server({ serverContent: { outputTranscription: { text: 'Let me see.' } } }); };
const isVideo = (m: any) => !!m.realtimeInput?.video;

await provesAsync({ ...C, id: 'v68810.s3.c.look_camera_takes_one_look_and_the_frame_rides_inside_the_toolResponse_then_is_discarded', sourceRef: 'geminiLiveAdapter.ts runCall look (C1, s4 0.4), runRealtimeTool look_camera' }, async () => {
  const asked: string[] = []; let discards = 0; const order: string[] = [];
  const g = await gemini({ look: async a => { asked.push(a.what); assert.ok(!a.signal.aborted); return { ok: true, picture: { mimeType: 'image/jpeg', data: FRAME, bytes: 8 }, discard: async () => { order.push(`discard-after-${g.ws.sent.filter(m => m.toolResponse).length}-sends`); discards++; } }; } });
  assert.deepEqual(g.ws.sent[0].setup.tools[0].functionDeclarations.map((d: any) => d.name), ['look_camera'], 'declared = consented');
  speak(g.ws);
  g.ws.server({ toolCall: { functionCalls: [{ id: 'cam-1', name: 'look_camera', args: { what: 'the mug in his hand' } }] } });
  await until(() => g.ws.sent.some(m => m.toolResponse));
  assert.deepEqual(asked, ['the mug in his hand'], 'one look, with what he asked');
  assert.equal(g.ws.sent.filter(isVideo).length, 0, 'ZERO realtimeInput.video frames are sent');
  assert.equal(g.ws.sent.filter(m => m.toolResponse).length, 1, 'one toolResponse');
  const fr = g.ws.sent.find(m => m.toolResponse).toolResponse.functionResponses; assert.equal(fr.length, 1);
  assert.equal(fr[0].id, 'cam-1'); assert.equal(fr[0].name, 'look_camera');
  assert.deepEqual(fr[0].response.image, { $ref: 'camera_snapshot' }); assert.equal(typeof fr[0].response.output, 'string');
  assert.deepEqual(fr[0].parts, [{ inlineData: { mimeType: 'image/jpeg', data: FRAME, displayName: 'camera_snapshot' } }], 'the frame is the call\'s own part');
  assert.ok(!JSON.stringify(fr[0].response).includes(FRAME), 'the response object holds no data, only the reference');
  await until(() => discards === 1); await settle(); assert.equal(discards, 1, 'discarded once'); assert.deepEqual(order, ['discard-after-1-sends'], 'the discard runs after the send');
  await until(() => g.c.getSnapshot().turns.some(t => t.role === 'assistant' && (t as any).route?.liveLook));
  const a = g.c.getSnapshot().turns.find(t => t.role === 'assistant') as any;
  assert.deepEqual(a.route.liveLook, { ok: true, bytes: 8 }); assert.deepEqual(a.route.realtimeTools.map((t: any) => [t.name, t.ok, t.outcome]), [['look_camera', true, 'sent']]);
  assert.ok(!JSON.stringify(g.c.getSnapshot()).includes(FRAME), 'no image data anywhere in what the session holds');
  await g.c.stop();
});

await provesAsync({ ...C, id: 'v68810.s3.c.a_look_that_fails_sends_a_toolResponse_with_no_parts_and_answers_with_the_said_line', sourceRef: 'geminiLiveAdapter.ts runCall look (C1, not ok)' }, async () => {
  const SAID = 'The camera is covered; nothing was captured.';
  const g = await gemini({ look: async () => ({ ok: false, said: SAID, code: 'no-camera-grant' }) });
  speak(g.ws);
  g.ws.server({ toolCall: { functionCalls: [{ id: 'cam-2', name: 'look_camera', args: {} }] } });
  await until(() => g.ws.sent.some(m => m.toolResponse));
  assert.equal(g.ws.sent.filter(isVideo).length, 0, 'no frame is sent');
  const fr = g.ws.sent.find(m => m.toolResponse).toolResponse.functionResponses[0];
  assert.equal(fr.response.output, SAID); assert.ok(!('parts' in fr), 'no parts'); assert.ok(!('image' in fr.response), 'no image reference');
  await until(() => g.c.getSnapshot().turns.some(t => t.role === 'assistant' && (t as any).route?.liveLook));
  const a = g.c.getSnapshot().turns.find(t => t.role === 'assistant') as any;
  assert.equal(a.route.liveLook.ok, false); assert.equal(a.route.liveLook.code, 'no-camera-grant');
  assert.deepEqual(a.route.realtimeTools.map((t: any) => [t.name, t.ok]), [['look_camera', false]]);
  assert.notEqual(g.c.getSnapshot().state, 'stopped'); await g.c.stop();
});

await provesAsync({ ...C, id: 'v68810.s3.c.a_look_that_finishes_after_stop_is_discarded_and_nothing_is_sent', sourceRef: 'geminiLiveAdapter.ts runCall look (closing || aborted)' }, async () => {
  let release!: () => void; const gate = new Promise<void>(r => { release = r; }); let discards = 0, started = false;
  const g = await gemini({ look: async () => { started = true; await gate; return { ok: true, picture: { mimeType: 'image/jpeg', data: FRAME, bytes: 8 }, discard: async () => { discards++; } }; } });
  speak(g.ws); g.ws.server({ toolCall: { functionCalls: [{ id: 'cam-3', name: 'look_camera', args: {} }] } });
  await until(() => started); await g.c.stop(); release(); await until(() => discards === 1); await settle();
  assert.equal(g.ws.sent.filter(isVideo).length, 0); assert.deepEqual(g.ws.sent.filter(m => m.toolResponse), []); assert.equal(discards, 1, 'discarded exactly once');
});

for (const c of controllers) await c.stop().catch(() => {});
finishEvidenceSuite('v6.8.8.10 s3 Gate C1: look_camera through the Gemini Live 1 adapter');
