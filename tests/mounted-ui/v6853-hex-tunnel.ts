// v6.8.5.3 Gate D1 — the Hex Tunnel in the existing horizon canvas: one run at a time, live-tunable from the settings,
// window grown to the viewport (Surface Field hole follows) while lens and line style keep the resting window; the mouth
// opens from the photon ring outward and the destination emerges from the ring outward (continuity), lit in Mini through the in-transit
// path at the Mini's real position, reduced motion never tunnels, at most +250 ms hold, one arrival reaction only after a
// real success, and it settles cleanly. Pure bus projection + shader/source contract; pixels are browser evidence.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { horizon, horizonFrame, __resetHorizonForTests, HORIZON_DEFAULTS, TAI_APPEARANCE_LIMITS, sanitizeTaiAppearance, TUNNEL_MAX_HOLD_MS } from '../../src/components/tai/horizon/horizonBus';
import { HZ_FRAG } from '../../src/components/tai/horizon/horizonShader';
import { proves, provesStatic, finishEvidenceSuite } from '../support/evidence';
const g = globalThis as { innerWidth: number; innerHeight: number }; g.innerWidth = 1920; g.innerHeight = 1080;

const run = (mode: 'full' | 'minimized', anchor = { x: 960, y: 420, radius: 180 }) => {
  __resetHorizonForTests();
  const detach = horizon.attach({ anchor: () => anchor, stage: () => ({ x: 300, y: 80, w: 1300, h: 960 }) });
  horizon.publish({ mode, settings: { ...HORIZON_DEFAULTS } });
  let t = 0; for (let i = 0; i < 90; i++) horizonFrame(t += 16.7);
  return { detach, tick: (ms = 16.7) => horizonFrame(t += ms), now: () => t };
};

proves({ claim: undefined as never, id: 'v6853.d1.full_tunnel_owns_the_viewport_and_settles', evidence: 'production-behavior', sourceRef: 'horizonBus.tunnel → horizonFrame u.tunnel / win / stage / bounds' }, () => {
  const r = run('full'); const rest = r.tick();
  assert.equal(rest.u.tunnel[0], 0); assert.ok(rest.u.stage[0] > -1e5, 'stage taper at rest');
  const id = horizon.tunnel('quick');
  const frames = Array.from({ length: Math.ceil(500 / 16.7) + 4 }, () => r.tick());
  const peak = frames.reduce((m, f) => Math.max(m, f.u.tunnel[0]), 0);
  assert.ok(peak > 0.9, `tunnel presence peaks (${peak.toFixed(2)})`);
  const mid = frames[Math.floor(frames.length / 2)];
  assert.deepEqual(mid.u.win0, rest.u.win, 'lens and line style keep the resting window (no pop when the window grows)');
  const mouths = frames.map(f => f.u.tunnelB[0]), exits = frames.map(f => f.u.tunnelB[1]);
  assert.ok(mouths[0] <= rest.u.rh * 1.05 && mouths.filter(m => m > 0).every((m, i, a) => i === 0 || m >= a[i - 1] - 1e-6), 'the mouth opens from the photon ring outward');
  assert.ok(exits[3] === 0 && Math.max(...exits) > 1100, 'the destination emerges from the ring outward until it covers the screen');
  assert.ok(mid.u.win[0] > 1100 && mid.bounds.w >= 1920, 'window and scissor cover the viewport');
  assert.ok(mid.u.c[0] === 960 && mid.u.c[1] === 420, 'TAI stays anchored: the vanishing point is his real centre');
  const flows = frames.map(f => f.u.tunnel[1]);
  const steps = flows.slice(1).map((f, i) => f - flows[i]);
  assert.ok(steps.every(s => s >= -1e-9), 'travel only forward');
  assert.ok(Math.max(...steps.slice(5, 14)) > steps[1] * 2, 'it accelerates');
  assert.ok(steps.at(-3)! < Math.max(...steps), 'and decelerates into the destination');
  assert.equal(horizon.tunnelActive, false, 'the run ended by itself (~500 ms)');
  const after = r.tick(); assert.equal(after.u.tunnel[0], 0); assert.ok(after.u.stage[0] > -1e5, 'normal bounds restored');
  horizon.tunnelArrive(id, true); assert.ok(r.tick().u.ring > rest.u.ring, 'one restrained arrival reaction after a real success');
  for (let i = 0; i < 120; i++) r.tick(); assert.equal(r.tick().settled, true, 'settles with no orphan state');
  r.detach();
});

proves({ claim: undefined as never, id: 'v6853.d1.mini_lit_in_transit_at_its_real_position', evidence: 'production-behavior', sourceRef: 'horizonFrame onT (minimized + tunnel)' }, () => {
  const r = run('minimized', { x: 300, y: 860, radius: 69 });
  assert.equal(r.tick().active, false, 'Mini lattice off at rest');
  horizon.tunnel('ask');
  let f = r.tick(); for (let i = 0; i < 12; i++) f = r.tick();
  assert.equal(f.active, true); assert.ok(f.u.tunnel[0] > 0.5); assert.deepEqual(f.u.c, [300, 860], 'vanishing point at the Mini orb');
  r.detach();
});

proves({ claim: undefined as never, id: 'v6853.d1.live_sliders_replace_not_stack_reduced_hold_arrival', evidence: 'production-behavior', sourceRef: 'horizonBus tunnel controller (settings read per frame)' }, () => {
  let r = run('full');
  horizon.tunnel('ask'); for (let i = 0; i < 10; i++) r.tick();
  // Changing a slider mid-run never restarts or throws: the same run stretches to the new duration.
  horizon.publish({ settings: { tunnelAskMs: 1400 } });
  let ms = 167; while (horizon.tunnelActive && ms < 3000) { r.tick(); ms += 16.7; }
  assert.ok(ms > 1300 && ms < 1500, `the running tunnel took the new duration (${Math.round(ms)} ms)`);
  // A new run replaces the previous one; only the latest can arrive.
  r = run('full');
  const a = horizon.tunnel('quick'); r.tick(); const b = horizon.tunnel('quick'); r.tick();
  horizon.tunnelArrive(a, true); assert.equal(r.tick().u.ring, r.tick().u.ring, 'a superseded run gets no arrival pulse');
  horizon.tunnelHold(b, 10_000); ms = 33; while (horizon.tunnelActive && ms < 3000) { r.tick(); ms += 16.7; }
  assert.ok(ms <= HORIZON_DEFAULTS.tunnelQuickMs + TUNNEL_MAX_HOLD_MS + 40, `hold capped at +${TUNNEL_MAX_HOLD_MS} ms (${Math.round(ms)})`);
  const c = horizon.tunnel('quick'); r.tick(); horizon.tunnelArrive(c, false); horizon.tunnelCancel(c);
  assert.equal(horizon.tunnelActive, false); const base = r.tick().u.ring; assert.equal(r.tick().u.ring, base, 'failed navigation: no arrival pulse');
  // Reduced motion: no tunnel at all (the host crossfades).
  r = run('full'); horizon.publish({ reduced: true }); horizon.tunnel('quick');
  assert.equal(horizon.tunnelActive, false); assert.equal(r.tick().u.tunnel[0], 0);
  r.detach();
});

proves({ claim: undefined as never, id: 'v6853.d1.slider_ranges_and_saved_looks', evidence: 'production-behavior', sourceRef: 'TAI_APPEARANCE_LIMITS / sanitizeTaiAppearance' }, () => {
  const L = TAI_APPEARANCE_LIMITS.horizon;
  assert.deepEqual([L.tunnelQuickMs, L.tunnelAskMs, L.tunnelDepth, L.tunnelAccel, L.tunnelShear, L.tunnelGlow], [[300, 900], [400, 1400], [0, 1.5], [0, 1.5], [0, 1.5], [0, 1.5]]);
  assert.deepEqual([HORIZON_DEFAULTS.tunnelQuickMs, HORIZON_DEFAULTS.tunnelAskMs, HORIZON_DEFAULTS.tunnelDepth, HORIZON_DEFAULTS.tunnelAccel, HORIZON_DEFAULTS.tunnelShear, HORIZON_DEFAULTS.tunnelGlow], [500, 700, 1, 1, 0.6, 0.8]);
  const base = { quality: 'auto' as const, volatility: 0.55, calm: false, horizon: { ...HORIZON_DEFAULTS } };
  const old = sanitizeTaiAppearance({ horizon: { intensity: 1.2 } }, base);   // a v6.8.5.2 save
  assert.equal(old.horizon.tunnelQuickMs, 500, 'an earlier saved look loads; missing keys keep defaults');
  assert.equal(sanitizeTaiAppearance({ horizon: { tunnelQuickMs: 50, tunnelGlow: 9 } }, base).horizon.tunnelQuickMs, 300, 'clamped');
});

provesStatic({ claim: undefined as never, id: 'v6853.d1.one_canvas_ported_corridor', sourceRef: 'horizonShader.ts u_tunnel; TaiCompanion slider placement' }, () => {
  assert.match(HZ_FRAG, /uniform vec4  u_tunnel;/); assert.match(HZ_FRAG, /float dpt = pow\(r0 \/ rr, pa\);/, 'perspective corridor around the horizon (screen radius ∝ 1 / depth)');
  assert.match(HZ_FRAG, /float inner = \(1\.0 - smoothstep\(0\.42, 0\.78, e0\)\)/, 'style follows the resting window');
  assert.match(HZ_FRAG, /vec3 hc = hexCell\(tuv\);/, 'the corridor is the same honeycomb (hexEdge geometry)');
  assert.match(HZ_FRAG, /acc = mix\(acc, tc \* W \* vFade, tunIn\);/, 'bounded by the mouth and the exit: it begins and ends on the flat lattice');
  const tc = readFileSync('src/components/tai/TaiCompanion.tsx', 'utf8');
  const i = (t: string) => tc.indexOf(t);
  assert.ok(i("'Speech light ripples'") < i('data-tai-tunnel-settings') && i('data-tai-tunnel-settings') < i("'Minimize warp'"), 'sliders sit after Speech light ripples, before Minimize warp');
  assert.match(tc, /data-tai-action="play-tunnel"/);
  assert.equal((readFileSync('src/components/tai/horizon/horizonCanvas.ts', 'utf8').match(/getContext\(/g) ?? []).length, 1, 'no second WebGL context');
});

finishEvidenceSuite('v6.8.5.3 Gate D1 — Hex Tunnel in the one horizon canvas (bus projection + shader contract; pixels are browser evidence)');
