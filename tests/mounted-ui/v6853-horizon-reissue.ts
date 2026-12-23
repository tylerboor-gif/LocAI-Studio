// v6.8.5.3 Gate E reissue — (D) the camera look as a bold, recognizable optic IN the photon ring, never over TAI's core;
// (E) ambient listening's microphone: a restrained red ring and a 12 o'clock dot only while the ambient microphone is
// really capturing, distinct from armed-but-off and from live listening, gone promptly when capture stops; (Mini) TAI is
// bound only by his photon ring — no square around the Mini. Production horizon bus (frame simulation), shader source,
// dock ring source and CSS. Pixels are browser evidence (docs/build-contract/v6.8.5.3/gate-e-reissue/d*, e*); no Mac GPU claim.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { horizon, horizonFrame, __resetHorizonForTests, __setHorizonTimeForTests, HORIZON_DEFAULTS, ambientHot, ringTint, type HorizonState } from '../../src/components/tai/horizon/horizonBus';
import { HZ_FRAG } from '../../src/components/tai/horizon/horizonShader';
import React,{act} from 'react';
import TestRenderer from 'react-test-renderer';
import {LabComposer} from '../../src/components/LabComposer';
import {useLabComposer} from '../../src/utils/testLab/useLabComposer';
import {taiSessionPresentation} from '../../src/components/tai/sessionPresentation';
import {newTaiSession} from '../../src/utils/tai/sessionProtocol';
import { proves,provesAsync, finishEvidenceSuite } from '../support/evidence';

const g = globalThis as unknown as { innerWidth: number; innerHeight: number }; g.innerWidth = 1440; g.innerHeight = 1000;
function run(steps: Array<{ at: number; state?: HorizonState; micOn?: boolean; reduced?: boolean; mode?: 'full' | 'minimized' }>, until: number) {
  __resetHorizonForTests(); __setHorizonTimeForTests(0);
  const detach = horizon.attach({ anchor: () => ({ x: 700, y: 500, radius: 150 }), stage: () => ({ x: 300, y: 80, w: 800, h: 840 }) });
  horizon.publish({ mode: 'full', settings: { ...HORIZON_DEFAULTS } });
  const out: Array<{ ms: number; hot: number; tint: number[] }> = [];
  for (let ms = 0; ms <= until; ms += 1000 / 60) {
    for (const s of steps) if (Math.abs(s.at - ms) < 1000 / 120) horizon.publish({ ...(s.state ? { state: s.state } : {}), ...(s.micOn !== undefined ? { micOn: s.micOn } : {}), ...(s.reduced !== undefined ? { reduced: s.reduced } : {}), ...(s.mode ? { mode: s.mode } : {}) });
    const u = horizonFrame(ms).u; out.push({ ms, hot: u.hot, tint: u.ringTint });
  }
  detach(); __resetHorizonForTests();
  return out;
}
const at = (r: ReturnType<typeof run>, ms: number) => r.reduce((b, x) => Math.abs(x.ms - ms) < Math.abs(b.ms - ms) ? x : b);

proves({ claim: undefined as never, id: 'v6853.ee.ambient_hot_only_while_the_ambient_microphone_captures', evidence: 'production-behavior', sourceRef: 'horizonBus ambientHot → sim.hot → u.hot (shader u_hot)' }, () => {
  assert.equal(ambientHot('ambient', true), true); assert.equal(ambientHot('ambient', false), false, 'armed, microphone off: not hot');
  assert.equal(ambientHot('listening', true), false, 'live conversational listening is not ambient'); assert.equal(ambientHot('rest', false), false);
  const r = run([{ at: 100, state: 'ambient', micOn: false }, { at: 1000, micOn: true }, { at: 2500, micOn: false }, { at: 3500, state: 'listening', micOn: true }], 4500);
  assert.equal(at(r, 900).hot, 0, 'armed but not capturing: no red');
  assert.ok(at(r, 1400).hot > 0.9, 'hot within ~0.4 s of the microphone starting');
  assert.ok(at(r, 2750).hot < 0.05, 'gone promptly (≤250 ms) when capture stops');
  assert.equal(at(r, 4400).hot, 0, 'active listening keeps its own (core) expression, not the ambient ring');
  // Reduced motion: immediate, no easing.
  const rm = run([{ at: 50, reduced: true, state: 'ambient', micOn: true }, { at: 600, micOn: false }], 800);
  assert.equal(at(rm, 120).hot, 1); assert.equal(at(rm, 650).hot, 0);
  // Armed with the microphone off keeps its calm teal tint (unchanged).
  assert.deepEqual(ringTint('ambient', false), ringTint('ambient', true), 'the tint is not how hot is shown; u_hot is');
});

await provesAsync({ claim: undefined as never, id: 'v6853.ee.hot_ring_and_dot_in_the_shader_core_calm', evidence: ['source-static','production-mount'], sourceRef: 'horizonShader u_hot; dockRing hot; TaiCompanion ambientMic → calm scene runtime + real composer privacy disclosure' }, async () => {
  assert.match(HZ_FRAG, /uniform float u_hot;/);
  assert.match(HZ_FRAG, /rc = mix\(rc, hotCol, 0\.82 \* u_hot\);/, 'restrained red ring');
  assert.match(HZ_FRAG, /length\(v \/ u_rh - vec2\(0\.0, -1\.0\)\)/, 'the dot sits ON the ring at 12 o\'clock');
  const dock = readFileSync('src/components/tai/horizon/dockRing.ts', 'utf8');
  assert.match(dock, /hot = ambientHot\(st\.state, st\.micOn\)/); assert.match(dock, /ctx\.arc\(c, c - rh,/, 'Mini: the same dot on its ring');
  const comp = readFileSync('src/components/tai/TaiCompanion.tsx', 'utf8');
  assert.match(comp, /setRuntime\(ambientMic==='hot'\?\{\.\.\.runtime,micOn:false,state:!vpLook&&bgNow\?bgNow:work\?'processing':'rest'\}:runtime\)/, 'the core stays calm: live listening\'s red core is not reproduced');
  assert.match(comp, /● Ambient microphone on · listening for/); assert.match(comp, /◌ Ambient armed · microphone off/);
  const base=newTaiSession({sessionId:'ambient-disclosure',mode:'apple-local',at:1});
  function Composer({capture,armed=false}:{capture:boolean;armed?:boolean}){const m=useLabComposer({active:true,onNavigate:async()=> 'committed',onSay:async()=>{}});return React.createElement(LabComposer,{m,quick:true,conversationHint:'Fixture',liveStatus:taiSessionPresentation({...base,state:'listening',captureActive:capture},armed?'armed':'hot')});}
  let mounted!:TestRenderer.ReactTestRenderer;
  try {
    await act(async()=>{mounted=TestRenderer.create(React.createElement(Composer,{capture:true}));});
    const status=()=>mounted.root.find(n=>typeof n.type==='string'&&n.props['data-composer-live-status']!==undefined);
    assert.equal(status().props['data-tai-mic'],'on');assert.match(status().props.title,/Ambient microphone on · waiting for your wake phrase/);
    assert.ok(status().findAll(n=>n.props.className==='taui-sr-only').some(n=>n.children.join('').includes('Ambient microphone on')),'accessible privacy disclosure is rendered');
    assert.equal(mounted.root.findByProps({className:'taui-composer-status'}).props.role,'status');
    await act(async()=>mounted.update(React.createElement(Composer,{capture:false,armed:true})));
    assert.equal(status().props['data-tai-mic'],'off');assert.doesNotMatch(status().props.title,/Ambient microphone on|Mic on/);
  } finally {if(mounted)await act(async()=>mounted.unmount());}
});

proves({ claim: undefined as never, id: 'v6853.ed.camera_optic_lives_in_the_ring_not_over_the_core', evidence: 'source-static', sourceRef: 'horizonShader camera block; dockRing camera branch' }, () => {
  const block = HZ_FRAG.slice(HZ_FRAG.indexOf('if (u_aperture.x > 0.001) {'), HZ_FRAG.indexOf('if (u_scan.x > .001) {'));
  assert.match(block, /tk = \(ang - rack\) \/ TAU_A \* 60\.0/, 'a 60-tick focus scale');
  assert.match(block, /mod\(floor\(tk \+ 0\.5\), 5\.0\)/, 'every 5th tick major');
  assert.match(block, /float rack = u_sight\.x \* 0\.11;/, 'racked by the REAL focus error (registers when the still is taken)');
  assert.match(block, /float rA = mix\(0\.80, 0\.745, u_sight\.y\);/, 'iris edges close only with the real shutter pulse');
  // Nothing drawn inside the rim band: every mark is gated to qr ≥ ~0.745 (iris) / 0.835 (index) / 0.865 (ticks).
  assert.match(block, /smoothstep\(tIn - 0\.006, tIn, qr\)/); assert.match(block, /step\(0\.835, iy\)/); assert.match(block, /smoothstep\(rA, rA \+ 0\.02, qr\)/);
  const code = block.replace(/\/\/[^\n]*/g, '');
  assert.doesNotMatch(code, /barrel|glass/i, 'no barrel or glass object'); assert.doesNotMatch(code, /1\.0 - smoothstep\([^)]*\)\s*\*\s*step\(0\.0, along\)\s*;\s*\n\s*\}\s*\n\s*blades \*= 1/, 'blade EDGES (lines), never filled');
  const dock = readFileSync('src/components/tai/horizon/dockRing.ts', 'utf8');
  assert.match(dock, /for \(let i = 0; i < 60; i\+\+\)/); assert.match(dock, /rA = R \* 0\.80, rOut = R \* 0\.85/);
});

proves({ claim: undefined as never, id: 'v6853.em.mini_bound_only_by_its_ring', evidence: 'source-static', sourceRef: '71-v6852-void.css .tai-dock-orb .tai-host mask; .tai-flash round; taiScene flashEl' }, () => {
  const css = readFileSync('src/styles/71-v6852-void.css', 'utf8');
  // The whole Mini host (canvas AND the scene's handoff flash AND the ambient halo) is masked to his ring.
  assert.match(css, /\.tai-dock-orb \.tai-host,\s*\n\.tai-dock-orb \.tai-host canvas \{ -webkit-mask-image: radial-gradient\(circle closest-side/);
  assert.match(css, /\.tai-host > \.tai-flash \{ border-radius: 50%; \}/);
  // The square that showed: the scene's flash div sits beside the canvas in the same host, inset 0.
  const scene = readFileSync('src/components/tai/taiScene.ts', 'utf8');
  assert.match(scene, /this\.flashEl\.className = 'tai-flash';\s*\n\s*host\.append\(this\.canvas, this\.flashEl\);/);
  assert.match(readFileSync('src/styles/51-v681-tai.css', 'utf8'), /\.tai-flash \{ position: absolute; inset: 0;/);
});

finishEvidenceSuite('v6.8.5.3 Gate E reissue D/E — camera optic in the photon ring, ambient hot-microphone ring, Mini bound only by its ring (production bus + source; pixels are browser evidence)');
