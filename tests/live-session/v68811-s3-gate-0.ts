// v6.8.8.11 session 3, Gate 0 (Ty 12-22). (0.3) Grok Realtime on grok-voice-3.0 with xAI's 28 built-in voices, one roster for the picker, the adapter and the
// preview; (0.1) the Check-up running band, and the two work looks lighting their own nodes; (0.1) her size under reduced motion when a first frame is early;
// (0.4) a question that names no event or reminder is one only when its own words draft it whole. Real: the rules file, the adapter, backgroundLook,
// commandRead, TaiScene. Stand-ins: a scripted socket, fake audio, a WebGL renderer that draws nothing, a fixed stage size and a fixed day. No network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import type * as THREE from 'three';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { createXaiRealtimeAdapter, XAI_REALTIME_VOICES, type MinimalSocket, type RealtimeAudioIO } from '../../src/utils/tai/xaiRealtimeAdapter';
import { XAI_VOICE_MODEL, XAI_REALTIME_URL } from '../../src/utils/tai/xaiRealtimeProtocol';
import { TaiSessionController, type TaiTimers } from '../../src/utils/tai/sessionController';
import { realtimeVoiceRoster } from '../../src/utils/tai/realtimeVoices';
import { previewRoster } from '../../src/utils/tai/voicePreviews';
import { BACKGROUND_CLUSTER, BAND_PASS_S, bandAt, bandLit } from '../../src/components/tai/backgroundLook';
import { TaiScene } from '../../src/components/tai/taiScene';
import { clusterIndex } from '../../src/components/tai/taiModel';
import { commandOutcome, questionsOf, type CommandReading } from '../../src/utils/tai/router/commandRead';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
let network = 0;
globalThis.fetch = (async () => { network++; throw new Error('no network in this proof'); }) as typeof fetch;

/* ── 0.3 the voices ── */
class FakeSocket implements MinimalSocket {
  readyState = 0; sent: any[] = [];
  onopen: MinimalSocket['onopen'] = null; onmessage: MinimalSocket['onmessage'] = null; onclose: MinimalSocket['onclose'] = null; onerror: MinimalSocket['onerror'] = null;
  constructor(public url: string) {}
  server(ev: Record<string, unknown>) { this.onmessage?.({ data: JSON.stringify(ev) }); }
  send(d: string) { this.sent.push(JSON.parse(d)); }
  close() { this.readyState = 3; }
}
const audio = (): RealtimeAudioIO => ({ async startCapture() {}, stopCapture() {}, enqueue() {}, clear() {}, onPlayback() {}, playedMs: () => 0, queuedMs: () => 0, async close() {} }) as unknown as RealtimeAudioIO;

await provesAsync({ ...C, id: 'v68811.s3.g0.the_28_grok_voices_are_one_roster_for_the_picker_the_adapter_and_the_preview', sourceRef: 'tai-voice-preview-rules XAI_VOICE_ROSTER; realtimeVoices; xaiRealtimeAdapter voices(); voicePreviews previewRoster' }, async () => {
  const picker = realtimeVoiceRoster('xai-realtime'), ids = picker.map(v => v.id);
  assert.equal(ids.length, 28); assert.equal(new Set(ids).size, 28, 'ids are unique');
  for (const v of picker) {
    assert.match(v.id, /^[a-z]+$/, v.id);
    assert.ok(v.label.startsWith(`${v.id[0]!.toUpperCase()}${v.id.slice(1)} · `) && v.label.split(' · ')[1]!.length > 0, v.label);
  }
  const adapter = createXaiRealtimeAdapter({ mintSecret: async () => assert.fail('listing mints nothing'), socket: () => assert.fail('listing opens nothing'), audio: audio() });
  assert.deepEqual(await adapter.voices(), picker);
  assert.deepEqual(previewRoster('xai'), picker);
  assert.deepEqual([...XAI_REALTIME_VOICES], ids);
});

await provesAsync({ ...C, evidence: 'provider-request-shape', id: 'v68811.s3.g0.the_adapter_connects_with_a_new_voice_on_grok_voice_3_and_refuses_an_unknown_one', sourceRef: 'xaiRealtimeAdapter connect; xaiRealtimeProtocol XAI_VOICE_MODEL' }, async () => {
  assert.equal(XAI_VOICE_MODEL, 'grok-voice-3.0');
  const sockets: FakeSocket[] = []; let mints = 0;
  const make = () => createXaiRealtimeAdapter({ mintSecret: async () => { mints++; return { value: 'ephemeral', expiresAt: 999 }; }, audio: audio(), socket: (u) => {
    const s = new FakeSocket(u); sockets.push(s);
    queueMicrotask(() => { s.readyState = 1; s.onopen?.({}); s.server({ type: 'session.updated', session: { model: XAI_VOICE_MODEL } }); });
    return s;
  } });
  await assert.rejects(() => make().connect({ voiceId: 'nova', signal: new AbortController().signal } as never), /Unqualified/);
  assert.equal(mints, 0); assert.equal(sockets.length, 0);
  const timers: TaiTimers = { setInterval: () => 0, clearInterval: () => {} };
  const c = new TaiSessionController({ adapters: { 'xai-realtime': make }, now: () => 5_000_000, timers });
  await c.start('xai-realtime', { voiceId: 'naksh', consent: { acknowledgedRatePerMinuteUsd: 0.08, capMs: 120_000, tools: [] } });
  try {
    assert.equal(sockets[0]!.url, `${XAI_REALTIME_URL}?model=grok-voice-3.0`);
    assert.equal(sockets[0]!.sent.find(e => e.type === 'session.update').session.voice, 'naksh');
  } finally { await c.stop(); }
  assert.equal(network, 0);
});

/* ── 0.1 the Check-up band ── */
proves({ ...C, id: 'v68811.s3.g0.the_band_passes_steadily_from_above_her_to_below_with_a_crisp_front_and_a_wake_only_above', sourceRef: 'backgroundLook.ts bandAt, bandLit' }, () => {
  assert.ok(bandAt(0) > 1, 'enters above'); assert.ok(bandAt(BAND_PASS_S * 0.999) < -1, 'leaves below');
  const step = BAND_PASS_S / 16, drops = Array.from({ length: 15 }, (_, i) => bandAt(i * step) - bandAt((i + 1) * step));
  for (const d of drops) { assert.ok(d > 0, 'always downward'); assert.ok(Math.abs(d - drops[0]!) < 1e-9, 'one steady speed'); }
  assert.ok(Math.abs(bandAt(BAND_PASS_S + 0.5) - bandAt(0.5)) < 1e-9, 'it comes round again');
  assert.equal(bandLit(0.3, 0.3).front, 1);
  for (const h of [-0.9, 0.9]) assert.ok(bandLit(h, 0).front < 1e-6, `dark at ${h}`);
  assert.ok(bandLit(0.3, 0).wake > 0, 'a wake above'); assert.equal(bandLit(-0.3, 0).wake, 0, 'none below'); assert.equal(bandLit(0.8, 0).wake, 0, 'it is short');
});

/* ── the scene ── */
const elementProto = Object.getPrototypeOf(document.createElement('div'));
Object.defineProperties(elementProto, { clientWidth: { configurable: true, get: () => 640 }, clientHeight: { configurable: true, get: () => 400 } });
elementProto.getBoundingClientRect = () => ({ left: 0, top: 0, right: 640, bottom: 400, width: 640, height: 400 });
const win = window as unknown as { innerWidth?: number; innerHeight?: number };
if (!Number.isFinite(win.innerWidth)) win.innerWidth = 1280; if (!Number.isFinite(win.innerHeight)) win.innerHeight = 800;
const renderer = (canvas: HTMLCanvasElement) => ({ domElement: canvas, setClearColor() {}, setPixelRatio() {}, setSize() {}, render() {}, dispose() {}, forceContextLoss() {} }) as unknown as THREE.WebGLRenderer;
type Inner = { scale: number; restScale(): number; last: number; frame(t: number): void; g: { n: number; cluster: ArrayLike<number> }; nodes: { a: Float32Array }; high: Float32Array };
const rt = (state: string) => ({ state, micOn: false, speaking: false, fixture: false }) as never;
function withScene(reducedMotion: boolean, run: (scene: TaiScene, b: Inner) => void): void {
  const realRaf = globalThis.requestAnimationFrame, realCancel = globalThis.cancelAnimationFrame;
  globalThis.requestAnimationFrame = (() => 0) as typeof requestAnimationFrame;   // the frames below are the only ones
  globalThis.cancelAnimationFrame = () => {};
  const host = document.createElement('div'); document.body.append(host);
  const scene = new TaiScene(host, { quality: 'low', reducedMotion, volatility: 0, compact: false }, renderer);
  try { scene.setActive(true); run(scene, scene as unknown as Inner); }
  finally { scene.dispose(); host.remove(); globalThis.requestAnimationFrame = realRaf; globalThis.cancelAnimationFrame = realCancel; }
}

proves({ ...C, id: 'v68811.s3.g0.a_first_frame_earlier_than_set_active_leaves_her_at_her_resting_size', sourceRef: 'taiScene.ts drawFrame: dt never negative; under reduced motion no easing' }, () => {
  for (const reduce of [true, false]) withScene(reduce, (scene, b) => {
    const rest = b.restScale();
    b.frame(b.last - 2000);
    assert.ok(scene.stats().frames === 1, 'it drew');
    assert.ok(Math.abs(b.scale - (reduce ? rest : 1)) < 1e-9, `reducedMotion ${reduce}: ${b.scale} (rest ${rest})`);
  });
});

proves({ ...C, id: 'v68811.s3.g0.handover_note_and_checkup_running_light_their_own_nodes_and_quiet_the_others', sourceRef: 'taiScene.ts drawFrame: nodes.a (glow, quiet)' }, () => {
  withScene(true, (scene, b) => {
    const draw = (state: string) => { scene.setRuntime(rt(state)); b.frame(b.last + 1000 / 60); return Float32Array.from(b.nodes.a); };
    const rest = draw('rest');
    const gain = (a: Float32Array, pick: (i: number) => boolean) => { let s = 0, n = 0; for (let i = 0; i < b.g.n; i++) if (pick(i)) { s += a[i]! / rest[i]!; n++; } assert.ok(n > 0); return s / n; };
    const mine = clusterIndex(BACKGROUND_CLUSTER['handover-note']), note = draw('handover-note');
    const lit = gain(note, i => b.g.cluster[i] === mine), others = gain(note, i => b.g.cluster[i] !== mine);
    assert.ok(lit > 1.2 && others < 1, `handover-note: her Projects lobe ${lit.toFixed(2)}, the rest ${others.toFixed(2)}`);
    const sweep = draw('checkup-running');   // nothing moves: the band holds across her middle
    const on = gain(sweep, i => Math.abs(b.high[i]!) < 0.06), off = gain(sweep, i => Math.abs(b.high[i]!) > 0.5);
    assert.ok(on > off + 0.3, `checkup-running: on the band ${on.toFixed(2)}, away from it ${off.toFixed(2)}`);
  });
});

/* ── 0.4 a question beside a day ── */
const today = new Date(2026, 11, 22, 9, 0, 0);
const kinds = ['calendar_event', 'reminder'] as const;
const reading = (kind: typeof kinds[number], fields?: Record<string, string>) => ({ kind, ...(fields ? { fields } : {}) }) as CommandReading;
const quietly = (kind: typeof kinds[number], said: string, fields?: Record<string, string>) => {
  const got = commandOutcome(reading(kind, fields), said, today);
  assert.equal(got.command, null, `${kind}${fields ? ' with fields' : ''}: ${said}`); assert.equal((got as { quiet?: boolean }).quiet, true, `quiet: ${said}`);
};

proves({ ...C, id: 'v68811.s3.g0.questions_of_are_the_sentences_that_end_on_a_question_mark', sourceRef: 'router/commandRead.ts questionsOf' }, () => {
  assert.deepEqual(questionsOf('I want to bake bread. What flour should I buy?'), ['What flour should I buy?']);
  assert.deepEqual(questionsOf('What flour should I buy? I am baking on Saturday.'), ['What flour should I buy?']);
  assert.deepEqual(questionsOf('Can you put dentist on Friday at 3 p.m. for me?'), ['Can you put dentist on Friday at 3 p.m. for me?'], '"3 p.m." ends no sentence');
  assert.deepEqual(questionsOf('Add lunch tomorrow.'), []);
});

proves({ ...C, id: 'v68811.s3.g0.a_question_beside_a_day_is_no_add_and_stays_quiet', sourceRef: 'router/commandRead.ts commandOutcome (questionsOf, the question\'s own draft)' }, () => {
  const fields = { title: 'Bake bread', day: 'Saturday', time: '10:00 AM' };
  for (const kind of kinds) {
    quietly(kind, 'I want to bake bread this weekend. What flour should I buy?');
    quietly(kind, 'I want to bake bread this weekend. What flour should I buy?', { title: 'Bake bread', day: 'this weekend', time: '10:00 AM' });
    quietly(kind, 'I want to bake bread on Saturday at 10 AM. What flour should I buy?', fields);
    quietly(kind, 'What flour should I buy? I am baking on Saturday.');
    quietly(kind, 'What flour should I buy? I am baking on Saturday.', fields);
  }
});

proves({ ...C, id: 'v68811.s3.g0.a_question_that_asks_for_the_add_in_its_own_words_is_still_a_command', sourceRef: 'router/commandRead.ts commandOutcome' }, () => {
  for (const said of ['Could you book lunch with Sam on Friday at noon?', 'Can you put dentist on Friday at 3 PM?']) assert.equal(commandOutcome(reading('calendar_event'), said, today).command?.kind, 'add_event', said);
  assert.equal(commandOutcome(reading('reminder'), 'Can you remind me about the recycling tomorrow morning?', today).command?.kind, 'add_reminder');
});

finishEvidenceSuite('v68811-s3-gate-0');
