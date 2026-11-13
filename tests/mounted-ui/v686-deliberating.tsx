// v6.8.6 Gate C — the hot-mic precedence fix, TAI's deliberating state and the spoken bridge.
// (1) With live listening's microphone hot, processing / deliberating / speaking / transcribing / interrupted keep their
// own tint and motion and a dot-only mic marker shows the mic is live; pure listening and ambient are unchanged.
// (2) Deliberating is entered from the active reply's real lane heartbeats (route.cloud), outranks a bridge line being
// spoken, moves to error with the reason on failure, and labels the composer footer with heartbeat-driven elapsed time.
// (3) The bridge: voice only, skipped when the answer arrives first, chosen by lane, never model-generated.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { horizon, horizonFrame, __resetHorizonForTests, __setHorizonTimeForTests, HORIZON_DEFAULTS, ambientHot, liveMicMarker, ringTint, STATE_PROFILES, type HorizonState } from '../../src/components/tai/horizon/horizonBus';
import { horizonStateFor } from '../../src/components/tai/horizon/useTaiHorizon';
import { HZ_FRAG } from '../../src/components/tai/horizon/horizonShader';
import { taiRuntimeVisual, escalationLabel } from '../../src/components/tai/taiModel';
import { taiSessionPresentation } from '../../src/components/tai/sessionPresentation';
import { LabComposer } from '../../src/components/LabComposer';
import { useLabComposer } from '../../src/utils/testLab/useLabComposer';
import { newTaiSession, type TaiSessionV1, type TaiCloudRoute, type TaiAssistantTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { runCloudLane, BRIDGE_DELAY_MS } from '../../src/utils/tai/brains/cloudLane';
import { BRIDGE_LINES } from '../../src/utils/tai/brains/cloudPrompt';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import type { ShortcutRunResult } from '../../src/utils/tai/senses/shortcuts';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const g = globalThis as unknown as { innerWidth: number; innerHeight: number }; g.innerWidth = 1440; g.innerHeight = 1000;
const base = newTaiSession({ sessionId: 'deliberating', mode: 'qwen-apple', at: 1 });
const cloud = (c: Partial<TaiCloudRoute> = {}): TaiCloudRoute => ({ lane: 'apple-cloud', shortcut: 'TAI Cloud', state: 'running', startedAt: 1, elapsedMs: 14200, lastHeartbeatAt: 2, ...c });
const reply = (c?: TaiCloudRoute, extra: Partial<TaiAssistantTurnV1> = {}): TaiAssistantTurnV1 => ({ id: 'a-r1', role: 'assistant', responseId: 'r1', source: 'qwen-apple', generatedText: '', heardText: '', heardMs: 0, delivery: 'generated', startedAt: 1, updatedAt: 2, ...(c ? { route: { answeredBy: 'cloud', cloud: c } } : {}), ...extra });
const live = (s: Partial<TaiSessionV1>, c?: TaiCloudRoute, extra?: Partial<TaiAssistantTurnV1>): TaiSessionV1 => ({ ...base, state: 'responding', captureActive: true, activeResponseId: 'r1', turns: [reply(c, extra)], ...s });

// v6.8.6.4 rewrite: since v6.8.6.3 (52b4415) "speaking" needs the reply's delivery to be 'playing' (audio actually playing), so the
// speaking cases set it; deliberating precedence is unchanged.
proves({ claim: ['v686.deliberating_state'], id: 'v686.c.runtime_state_mapping', evidence: 'production-behavior', sourceRef: 'taiModel.taiRuntimeVisual over TaiSessionV1 (route.cloud from the lane heartbeats)' }, () => {
  assert.equal(taiRuntimeVisual({ ...base, state: 'listening', captureActive: true }).state, 'listening');
  assert.equal(taiRuntimeVisual(live({})).state, 'processing', 'hot mic + processing shows processing');
  const d = taiRuntimeVisual(live({}, cloud()));
  assert.equal(d.state, 'deliberating'); assert.equal(d.micOn, true); assert.deepEqual(d.escalation, { lane: 'apple-cloud', shortcut: 'TAI Cloud', elapsedMs: 14200 });
  assert.equal(taiRuntimeVisual(live({ playbackResponseId: 'r1' }, cloud())).state, 'deliberating', 'a bridge line playing does not end deliberating');
  assert.equal(taiRuntimeVisual(live({ playbackResponseId: 'r1' }, cloud({ state: 'answered', ms: 15000 }), { delivery: 'playing' })).state, 'speaking', 'the answer speaking');
  const f = taiRuntimeVisual(live({}, cloud({ state: 'failed', reason: 'Apple Cloud unavailable (may be the daily limit)' })));
  assert.equal(f.state, 'error', 'broken never looks like slow'); assert.equal(f.escalation?.failed, 'Apple Cloud unavailable (may be the daily limit)');
  assert.equal(taiRuntimeVisual(live({ playbackResponseId: 'r1' }, cloud({ state: 'failed' }), { delivery: 'playing' })).state, 'speaking', 'then the fallback answer speaks');
  assert.equal(taiRuntimeVisual(live({}, cloud({ state: 'failed' }), { delivery: 'text-only' })).state, 'processing', 'a completed fallback is no longer an error');
  assert.equal(taiRuntimeVisual(live({ state: 'transcribing' })).state, 'transcribing');
  assert.equal(taiRuntimeVisual(live({ state: 'interrupted', activeResponseId: null })).state, 'interrupted');
  assert.equal(taiRuntimeVisual(live({ activeResponseId: 'other' }, cloud())).state, 'processing', 'only the ACTIVE reply’s lane counts');
  assert.equal(horizonStateFor('deliberating', true), 'deliberating', 'ambient never masks deliberating');
});

proves({ claim: ['v686.hot_mic_precedence'], id: 'v686.c.ring_tint_precedence', evidence: 'production-behavior', sourceRef: 'horizonBus.ringTint / liveMicMarker / ambientHot' }, () => {
  const red = ringTint('listening', true);
  for (const st of ['processing', 'deliberating', 'speaking', 'transcribing', 'interrupted', 'error'] as HorizonState[]) {
    assert.notDeepEqual(ringTint(st, true), red, `${st} is not masked by the live microphone`);
    assert.deepEqual(ringTint(st, true), ringTint(st, false), `${st}: same tint with the mic hot or not`);
    assert.equal(liveMicMarker(st, true), true, `${st}: the marker shows the mic is live`); assert.equal(liveMicMarker(st, false), false);
  }
  assert.equal(liveMicMarker('listening', true), false, 'pure listening keeps its own look'); assert.notDeepEqual(ringTint('listening', true), ringTint('listening', false));
  // Ambient: exactly the v6.8.5.4 behaviour.
  const teal = [0.85 + 0.25 * 0.15, 0.85 + 0.95 * 0.15, 0.85 + 0.72 * 0.15];
  ringTint('ambient', true).forEach((v, i) => assert.ok(Math.abs(v - teal[i]) < 1e-9)); assert.deepEqual(ringTint('ambient', false), ringTint('ambient', true));
  assert.equal(ambientHot('ambient', true), true); assert.equal(liveMicMarker('ambient', true), false, 'ambient keeps its own ring and dot');
  assert.notDeepEqual(ringTint('deliberating', false), ringTint('processing', false), 'deliberating is a different, cooler tint');
  const [r, , b] = ringTint('deliberating', false); assert.ok(b > r, 'cooler');
});

proves({ claim: ['v686.deliberating_state'], id: 'v686.c.deliberating_profile_is_distinct', evidence: 'production-behavior', sourceRef: 'horizonBus.STATE_PROFILES' }, () => {
  const d = STATE_PROFILES.deliberating, p = STATE_PROFILES.processing;
  assert.ok(d.breathMs > p.breathMs * 2, 'slower, deeper breathing'); assert.ok(d.drag > p.drag, 'tighter gravitational drift'); assert.ok(d.osc < p.osc); assert.ok(d.beam < p.beam, 'a slow orbit');
  assert.ok(d.ringWidth > p.ringWidth);
});

function run(steps: Array<{ at: number; state?: HorizonState; micOn?: boolean; reduced?: boolean }>, until: number) {
  __resetHorizonForTests(); __setHorizonTimeForTests(0);
  const detach = horizon.attach({ anchor: () => ({ x: 700, y: 500, radius: 150 }), stage: () => ({ x: 300, y: 80, w: 800, h: 840 }) });
  horizon.publish({ mode: 'full', settings: { ...HORIZON_DEFAULTS } });
  const out: Array<{ ms: number; hot: number; mic: number; tint: number[]; breath: number }> = [];
  for (let ms = 0; ms <= until; ms += 1000 / 60) {
    for (const s of steps) if (Math.abs(s.at - ms) < 1000 / 120) horizon.publish({ ...(s.state ? { state: s.state } : {}), ...(s.micOn !== undefined ? { micOn: s.micOn } : {}), ...(s.reduced !== undefined ? { reduced: s.reduced } : {}) });
    const u = horizonFrame(ms).u; out.push({ ms, hot: u.hot, mic: u.mic, tint: [...u.ringTint], breath: u.breathV });
  }
  detach(); __resetHorizonForTests();
  return out;
}
const at = (r: ReturnType<typeof run>, ms: number) => r.reduce((b, x) => Math.abs(x.ms - ms) < Math.abs(b.ms - ms) ? x : b);

proves({ claim: ['v686.hot_mic_precedence'], id: 'v686.c.marker_follows_states_and_ambient_untouched', evidence: 'production-behavior', sourceRef: 'horizonBus frame: sim.mic → u.mic (shader u_mic dot), sim.hot unchanged' }, () => {
  const r = run([{ at: 50, state: 'listening', micOn: true }, { at: 1000, state: 'processing' }, { at: 2000, state: 'deliberating' }, { at: 3000, state: 'speaking' }, { at: 4000, state: 'ambient' }], 5000);
  assert.equal(at(r, 900).mic, 0, 'listening-hot: its own red look, no extra marker'); assert.deepEqual(at(r, 900).tint, ringTint('listening', true));
  for (const [ms, st] of [[1900, 'processing'], [2900, 'deliberating'], [3900, 'speaking']] as const) {
    assert.ok(at(r, ms).mic > 0.9, `${st}-hot: marker visible`); assert.equal(at(r, ms).hot, 0, `${st}: not ambient's red ring`); assert.deepEqual(at(r, ms).tint, ringTint(st, true));
  }
  assert.ok(at(r, 4900).mic < 0.05, 'ambient: no live marker'); assert.ok(at(r, 4900).hot > 0.9, 'ambient keeps its hot ring and dot');
  const rm = run([{ at: 50, reduced: true, state: 'deliberating', micOn: true }, { at: 600, micOn: false }], 800);
  assert.equal(at(rm, 120).mic, 1, 'reduced motion: immediate, static'); assert.equal(at(rm, 650).mic, 0);
  assert.match(HZ_FRAG, /uniform float u_mic;/); assert.match(HZ_FRAG, /float dotOn = max\(u_hot, u_mic\);/); assert.match(HZ_FRAG, /rc = mix\(rc, hotCol, 0\.82 \* u_hot\);/, 'only ambient turns the ring red');
});

await provesAsync({ claim: ['v686.deliberating_state'], id: 'v686.c.footer_label_from_heartbeats', evidence: ['production-behavior', 'production-mount'], sourceRef: 'taiSessionPresentation → LabComposer liveStatus (the existing composer footer status line)' }, async () => {
  assert.equal(escalationLabel({ lane: 'apple-cloud', shortcut: 'TAI Cloud', elapsedMs: 14200 }), 'Thinking harder (Apple’s private cloud) · 14s');
  assert.equal(escalationLabel({ lane: 'macgpt', shortcut: 'TAI ChatGPT', elapsedMs: 9000 }), 'Asking MacGPT · 9s');
  assert.equal(escalationLabel({ lane: 'shortcut', shortcut: 'Morning Brief', elapsedMs: 6400 }), 'Running Morning Brief · 6s');
  assert.equal(taiSessionPresentation(live({}, cloud({ elapsedMs: 15100 }))).label, 'Thinking harder (Apple’s private cloud) · 15s', 'elapsed time ticks with each heartbeat');
  assert.equal(taiSessionPresentation(live({}, cloud({ state: 'failed', reason: 'Apple Cloud unavailable (may be the daily limit)' }))).label, 'Apple Cloud unavailable (may be the daily limit)');
  function Composer({ s }: { s: TaiSessionV1 }) { const m = useLabComposer({ active: true, onNavigate: async () => 'committed', onSay: async () => {} }); return React.createElement(LabComposer, { m, quick: true, conversationHint: 'Fixture', liveStatus: taiSessionPresentation(s) }); }
  let mounted!: TestRenderer.ReactTestRenderer;
  try {
    await act(async () => { mounted = TestRenderer.create(React.createElement(Composer, { s: live({}, cloud({ lane: 'macgpt', shortcut: 'TAI ChatGPT', elapsedMs: 9000 })) })); });
    const text = JSON.stringify(mounted.toJSON());
    assert.match(text, /Asking MacGPT · 9s/, 'shown in the composer footer status');
    const status = mounted.root.find(n => typeof n.type === 'string' && n.props['data-composer-live-status'] !== undefined);
    assert.equal(status.props['data-tai-mic'], 'on', 'and the microphone is still shown live');
  } finally { if (mounted) await act(async () => mounted.unmount()); }
});

/* ── the spoken bridge ── */
const result = (name: string, text: string): ShortcutRunResult => ({ name, outcome: 'ok', text, exitCode: 0, ms: 5, outputBytes: text.length, outputKind: 'text', stderr: '', heartbeats: 0, killed: false, receipt: null });
const after = (ms: number) => (async (name: string) => { await new Promise(r => setTimeout(r, ms)); return result(name, 'The answer. With two sentences.'); }) as never;
async function bridged(lane: 'apple-cloud' | 'macgpt', voice: boolean, runMs: number, delay: number) {
  const deltas: string[] = [];
  const out = await runCloudLane(lane, 'why?', { turnIndex: 1, onText: d => deltas.push(d) }, { trigger: 'explicit', deps: { voice, bridgeDelayMs: delay, run: after(runMs), prefs: () => ({ ...CLOUD_PREF_DEFAULTS }) } });
  return { out, deltas };
}
await provesAsync({ claim: ['v686.spoken_bridge'], id: 'v686.c.bridge_rules', evidence: 'production-behavior', sourceRef: 'cloudLane.runCloudLane bridge timer (BRIDGE_LINES, BRIDGE_DELAY_MS)' }, async () => {
  assert.equal(BRIDGE_DELAY_MS, 1500);
  let r = await bridged('apple-cloud', true, 80, 20);
  assert.equal(r.deltas.length, 2); assert.ok(BRIDGE_LINES['apple-cloud'].includes(r.deltas[0].trim()), `a fixed Apple Cloud line: ${r.deltas[0]}`); assert.equal(r.deltas[1], 'The answer. With two sentences.');
  assert.equal(r.out, `${r.deltas[0]}The answer. With two sentences.`);
  r = await bridged('macgpt', true, 80, 20); assert.ok(BRIDGE_LINES.macgpt.includes(r.deltas[0].trim()), 'chosen by lane'); assert.match(BRIDGE_LINES.macgpt.join(' '), /Checking with MacGPT\./);
  r = await bridged('apple-cloud', true, 5, 60); assert.deepEqual(r.deltas, ['The answer. With two sentences.'], 'skipped when the answer arrives first');
  r = await bridged('apple-cloud', false, 80, 20); assert.deepEqual(r.deltas, ['The answer. With two sentences.'], 'never in text sessions');
  for (const l of Object.values(BRIDGE_LINES).flat()) assert.ok(l.length < 40 && /[.]$/.test(l), 'short, deterministic sentences');
});

finishEvidenceSuite('v6.8.6 Gate C deliberating state, hot-mic precedence and bridge — renderer state and fixtures; owner-Mac look is Gate S');
