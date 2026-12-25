/**
 * v6.8.1 §25 — TAI Companion WebGL scene.
 *
 * A production port of the owner-approved Opus v3 "volatile neural core"
 * concept: bloom-lit Fibonacci network, counter-rotating wireframe core, HUD
 * rings, travelling pulses, lightning arcs, ripples, shockwaves and the
 * charge → shockwave → dive handoff. What changed for production:
 *
 *   · Motion is caused by REAL inputs only — owner interaction and Test Lab
 *     events delivered through `react()`. The mockup's typing-driven fake
 *     energy is gone (Opus's own caution: make energy mean something).
 *   · Three quality tiers, an adaptive frame budget that steps down under
 *     sustained load, a calmer 30 fps `compact` mode for the docked orb, and a
 *     paused loop whenever the companion is hidden or the tab is backgrounded.
 *   · `prefers-reduced-motion`: no wobble, arcs, shake, autorotation or dive;
 *     focus is shown by colour alone and frames render only when something changed.
 *   · Everything allocated here is disposed in `dispose()`.
 *
 * The scene draws a product visualization language. It never claims to show
 * model internals and it never initiates an action: clicks ripple light, nothing more.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  TAI_CLUSTERS, TAI_BASE_COLOR, TAI_QUALITY, buildTaiGraph, hopDistances, clusterIndex, energyTarget,
  easeInOutCubic, nextLowerQuality, FrameBudget, ENERGY_MAX, changesCandidates, pickChangesNode, pickBackgroundNode,
  type TaiGraph, type TaiQuality, type TaiReaction, type TaiClusterId, type TaiRuntimeVisual,
} from './taiModel';
import { openNodeState, publishOpenNode, clearOpenNode, NODE_KINDS, WORK_NODE_KINDS, type NodeKind, type OpenNodeKind } from './deliveryBus';
import { BACKGROUND_CLUSTER, BACKGROUND_COLOR, NOTE_TRACE_EVERY_S, SCENE_COLOR, WORK_BLOOM_LESS, bandAt, bandLit, isBackgroundLook, notePulse, sweepAt, type BackgroundLook } from './backgroundLook';   // v6.8.8.11 s2 (Gate A)
import { DREAM_BLOOM_LESS, DREAM_CAMO, DREAM_DEFAULTS, DREAM_FADE, DREAM_FADE_MINI, DREAM_SETTLED, DREAM_SHAPE_UNITS, DREAM_STILL_FRAME_MS, DREAM_STILL_WAVE, dreamAt, dreamHue, dreamShape, dreamWave, type DreamSettings } from './dreaming';
/* v6.8.8.6 Gate V (V2): where the changes neuron sits, chosen once per page load (a direction from the centre; each build
   takes the eligible node nearest it, taiModel.ts pickChangesNode). Module state, so a quality rebuild keeps it. */
let changesTowards: [number, number, number] | null = null;
/** Tests only: choose again on the next build. */
export function __resetChangesPlaceForTests(towards: [number, number, number] | null = null): void { changesTowards = towards; }
/** The two neurons' colours: ideas warm (as since v6.8.8.2), changes bright pink #ff4fa3 (Ty, session 2B: cyan is her
 *  resting colour; it was #7fe3ff). Nearest of her own colours: the Generate cluster #ff66b8 and scribing's rose #f094d1. */
export const OPEN_COLOR: Readonly<Record<OpenNodeKind, readonly [number, number, number]>> = { ideas: [1, 0.78, 0.42], changes: [1, 0x4f / 255, 0xa3 / 255] };
/** v6.8.8.11 s2 (Gate A): every marked neuron's colour, the background work's included. */
const NODE_COLOR: Readonly<Record<NodeKind, readonly [number, number, number]>> = { ...OPEN_COLOR, ...BACKGROUND_COLOR, thought: [0.72, 0.52, 1],
  /* v6.8.8.13 Gate Z.0.1: what was said while LocAI was closed: lime, the one part of the wheel no other neuron, look or lobe has. */ away: [0.52, 0.9, 0.08] };
/* v6.8.8.11 s5 (Gate A, Ty 12-22): her thinking. Its neuron is violet; while thinking arrives, light runs home to it along a few
   real pathways of the network, cyan far out and violet at the neuron. Reduced motion: the pathways are lit and nothing runs. */
const THOUGHT_NEAR: readonly [number, number, number] = [0.5, 0.08, 1], THOUGHT_FAR: readonly [number, number, number] = [0.02, 0.62, 1];
/** Where she turns the Thought neuron as thinking begins (towards him, up and to the side, clear of her core), and for how long. */
const THOUGHT_FACE: readonly [number, number, number] = [0.66, 0.34, 0.67], THOUGHT_FACE_S = 1.8;
const THOUGHT_CLUSTER: TaiClusterId = 'interact', THOUGHT_REACH = 5, THOUGHT_PATHS = 4, THOUGHT_PULSE_EVERY_S = 0.3;
/** v6.8.8.13 Gate Z.0.1: the lobe on her left that faces him at rest (the Roundtable's, tried first, sits behind her). */
const AWAY_CLUSTER: TaiClusterId = 'projects';

export interface TaiHover { cluster: string; role: string; x: number; y: number }
export interface TaiStats { frames: number; firstFrame: boolean; focus: string | null; volatility: number; reducedMotion: boolean; fps: number; quality: TaiQuality; energy: number; arcs: number; pulses: number; bloom: boolean; nodes: number }
export interface TaiSceneOptions {
  quality: TaiQuality;
  reducedMotion: boolean;
  /** 0..1 — owner-controlled intensity of wobble, arcs and shake. */
  volatility: number;
  compact: boolean;
  /** Auto tier only: step down under sustained frame-budget misses. A pinned tier never changes. */
  adaptive?: boolean;
  onFirstFrame?: () => void;
  onFailure?: (message: string) => void;
  onHover?: (h: TaiHover | null) => void;
  onQualityChange?: (q: TaiQuality, cause: 'manual'|'adaptive') => void;
}

const VS = 'attribute float aSize;attribute vec3 aColor;attribute float aAlpha;varying vec3 vC;varying float vA;uniform float uDist;uniform float uR;uniform float uPx;void main(){vec4 mv=modelViewMatrix*vec4(position,1.0);float d=max(-mv.z,20.0);float rel=clamp((d-uDist)/uR*0.5+0.5,0.0,1.0);float f=1.0-rel*0.75;vC=aColor;vA=aAlpha*f;gl_PointSize=min(aSize*uPx*(420.0/d)*(0.55+0.45*f),150.0*uPx);gl_Position=projectionMatrix*mv;}';
const FS = 'varying vec3 vC;varying float vA;void main(){vec2 p=gl_PointCoord-0.5;float r=length(p)*2.0;if(r>1.0)discard;float g=(1.0-smoothstep(0.0,0.3,r))+(1.0-smoothstep(0.0,1.0,r))*0.3;gl_FragColor=vec4(vC,g*vA);}';
import { docPhaseAt, docWordFor, wordDots, dotOfNode, DOC_CASCADE_FRONTS, DOC_CASCADE_STAGGER_S } from './docWork';   // v6.8.8.10 s5 (Gate C)
import { barColor, barLight, barPlaces, nextFigure, STILL_FRAME_MS } from './mobileWork';   // v6.8.8.14 s2 (Gate 0.4)
const RADIUS = 130, RW = 143, CAM_Z = 420;
/** v6.8.8.10 s5 (Gate C): Document work's warm parchment gold (the horizon's DOCUMENT_TINT). */
const DOC_RGB: readonly [number, number, number] = [1, 0.82, 0.52];
/** v6.8.8.11 s5 (Gate 0.1): how much of her flicker a neuron with a pill keeps, so it stays inside the pill's ring. */
const MARKED_SWAY = 0.25;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

interface PointsBuf { p: Float32Array; c: Float32Array; s: Float32Array; a: Float32Array; g: THREE.BufferGeometry; m: THREE.Points }
interface Pulse { a: number; b: number; t: number; sp: number; hops: number; /** v6.8.8.11 s2: runs home: each hop nearer by these distances, and ends there */ home?: Int16Array; /** its own colour */ c?: readonly [number, number, number]; /** v6.8.8.11 s3: its own size */ s?: number }
interface Arc { a: number; b: number; t: number; life: number }
interface Shock { m: THREE.Mesh; t: number; r0: number; r1: number; dur: number }

export class TaiScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(45, 1, 1, 3000);
  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private compactComposite: ShaderPass | null = null;
  private net = new THREE.Group();
  private disposables: Array<{ dispose(): void }> = [];
  private g!: TaiGraph;
  private uniforms = { uDist: { value: CAM_Z }, uR: { value: RW }, uPx: { value: 1 } };
  // Per-frame buffers
  private dpos!: Float32Array; private hl!: Float32Array; private fl!: Float32Array;
  private depth!: Float32Array; private sx!: Float32Array; private sy!: Float32Array;
  private nodes!: PointsBuf; private pulse!: PointsBuf; private glow!: PointsBuf; private dust: PointsBuf | null = null;
  private dustG = new THREE.Group(); private core = new THREE.Group();
  private ePos!: Float32Array; private eCol!: Float32Array; private eGeo!: THREE.BufferGeometry; private web!: THREE.LineSegments;
  private aPos!: Float32Array; private aCol!: Float32Array; private aGeo!: THREE.BufferGeometry;
  private icoA!: THREE.LineSegments; private icoB!: THREE.LineSegments;
  private rings: Array<{ m: THREE.LineSegments; spin: number }> = [];
  private shockGeo = new THREE.RingGeometry(0.94, 1, 96);
  private shocks: Shock[] = [];
  private pulses: Pulse[] = []; private arcs: Arc[] = []; private ripples: Array<{ d: Int16Array; t: number }> = [];
  // State
  private quality: TaiQuality;
  private cfg = TAI_QUALITY.high;
  private width = 1; private height = 1; private drawable = false;
  private focus = -1; private deliberate: number[] = [];
  private energy = 0.1; private charge = 0;
  private runtime:TaiRuntimeVisual={micOn:false,speaking:false,state:'rest',fixture:false};
  /* v6.8.8.10 s5 (Gate C): Document work. docT: seconds since it began; docMix: how far her nodes are into the word (a spring,
     so entering and leaving never snap); docWord: each node's place in the word (local x, y, z) and its scan place u. */
  private docT = 0; private docMix = 0; private docVel = 0; private docCycle = -1; private docFired = 0; private docSeed = Math.floor(Math.random() * 8);
  private docWord: Float32Array | null = null; private docU: Float32Array | null = null; private qInv = new THREE.Quaternion(); private docV = new THREE.Vector3();
  /* v6.8.8.14 s2 (Gate 0.4): answering his iPhone. The bars use the word's spring and places: `figure` is what those places make now. barOf, barUp: each
     node's bar and how far up it; barT: seconds since the bars began. */
  private figure: 'word' | 'bars' | null = null; private made: 'word' | 'bars' = 'word'; private barOf: Int8Array | null = null; private barUp: Float32Array | null = null; private barT = 0;
  /* v6.8.8.11 s2 (Gate A, Ty 12-22 locked): her background work. bgMix: how far each look is in (it eases in, and gives way at
     once to anything live); dreamT / waveT: the loop's clock and its waves' own; bgT, bgVisit, traceAcc: the sweep's and the
     note's clocks. `dream`: his three sliders. */
  private bgMix: Record<BackgroundLook, number> = { dreaming: 0, 'checkup-running': 0, 'handover-note': 0 };
  private dreamT = 0; private waveT = 0; private bgT = 0; private bgVisit = -1; private traceAcc = 0; private dream: DreamSettings = { ...DREAM_DEFAULTS };
  private noteHome: Int16Array | null = null;
  /** v6.8.8.11 s3 (Gate 0.1): each node's height in view (-1..1), and how much its pathways are lifted (or quieted) by the look. */
  private high!: Float32Array; private lift!: Float32Array;
  /* v6.8.8.11 s5 (Gate 0.1). Ty's 12-22 recording: the "Handover note" pill shook as pulses came home to its neuron. Cause: the
     pill was put on the neuron's drawn place, which her volatility moves every frame (the wobble, and a kick outwards for each
     pulse that lands), through a camera that shakes. `calm` is where a marked neuron rests: it goes with what carries all of
     her (her turn, her size, a dream's slow shape, the word she makes of a document) and with nothing that flickers. The page's
     pill sits there; the neuron itself still glows, grows and moves, close to it (MARKED_SWAY). */
  /** v6.8.8.11 s5 (Gate A): the pathways to the Thought neuron (edge → how many hops out), where each begins, and how lit they are. */
  private thoughtHome: Int16Array | null = null; private thoughtPath = new Map<number, number>(); private thoughtFrom: number[] = []; private thinkMix = 0; private thinkAcc = 0; private thinkFace = 0; private thinkRev = -1;
  private calm!: Float32Array; private marked!: Uint8Array;
  private handoff: { t: number; dest: number; boom: boolean } | null = null;
  private facing = 0; private faceDest = 0;
  private scale = 1; private zoom = 0; private flash = 0;
  private dragging = false; private moved = 0; private lx = 0; private ly = 0; private lt = 0; private vx = 0; private vy = 0;
  private idle = 0; private mx = -999; private my = -999; private hovered = -1; private lastHover = -2; private pointerIntent = false;
  /** v6.8.8.2 U3: the real neuron that stands for her ideas (upper right); v6.8.8.6 V2: and the one for changes (placed at
   *  random, never near it). Each with the change it last signalled. */
  private openIdx: Record<NodeKind, number> = { ideas: -1, changes: -1, dreaming: -1, 'checkup-running': -1, 'handover-note': -1, away: -1, thought: -1 }; private openRev: Record<NodeKind, number> = { ideas: 0, changes: 0, dreaming: 0, 'checkup-running': 0, 'handover-note': 0, away: 0, thought: 0 };
  private acc = 0; private arcAcc = 0; private misAcc = 0; private time = 0;
  private frames = 0; private broken = false; private disposed = false;
  private raf = 0; private last = 0; /** when a frame was last drawn (under reduced motion most are not) */ private lastDrawn = 0; private active = false; private dirty = true;
  private sizeKey = ''; private compactTick = 0; private frameCap: number | null = null;
  private frameBudget = new FrameBudget();
  private fpsFrames = 0; private fpsT = 0; private fps = 0;
  private flashEl: HTMLDivElement;
  private tmp = new THREE.Vector3(); private qd = new THREE.Quaternion(); private qT = new THREE.Quaternion(); private axv = new THREE.Vector3();
  private readonly ZV = new THREE.Vector3(0, 0, 1); private readonly YV = new THREE.Vector3(0, 1, 0);
  private opts: TaiSceneOptions;
  private host: HTMLElement;
  private canvas: HTMLCanvasElement;
  private listeners: Array<[EventTarget, string, EventListener]> = [];

  constructor(host: HTMLElement, opts: TaiSceneOptions, createRenderer?: (canvas: HTMLCanvasElement) => THREE.WebGLRenderer) {
    this.host = host; this.opts = { ...opts }; this.quality = opts.quality;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'tai-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.renderer = createRenderer ? createRenderer(this.canvas) : new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    try {
    this.renderer.setClearColor(this.opts.compact ? 0x000000 : 0x05070d, this.opts.compact ? 0 : 1);
    this.flashEl = document.createElement('div');
    this.flashEl.className = 'tai-flash';
    host.append(this.canvas, this.flashEl);
    this.camera.position.z = CAM_Z;
    this.scene.add(this.net);
    this.net.quaternion.setFromEuler(new THREE.Euler(0.35, -0.6, 0));
    this.build(this.quality);
    this.bindPointer();
    this.resize();
    this.on(this.canvas, 'webglcontextlost', ev => { ev.preventDefault(); this.fail(new Error('Graphics context lost. Retry to restore the visualization.')); });
    // Shader failures may be reported without throwing from render().
    if (this.renderer.debug) this.renderer.debug.onShaderError = () => this.fail(new Error('The graphics driver could not compile the TIA shader.'));
    } catch (error) { this.dispose(); throw error; }
  }

  // ── Construction ──────────────────────────────────────────────────────────
  private track<T extends { dispose(): void }>(x: T): T { this.disposables.push(x); return x; }
  private pointsBuf(n: number): PointsBuf {
    const g = this.track(new THREE.BufferGeometry());
    const o = { p: new Float32Array(n * 3), c: new Float32Array(n * 3), s: new Float32Array(n), a: new Float32Array(n), g } as PointsBuf;
    g.setAttribute('position', new THREE.BufferAttribute(o.p, 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(o.c, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(o.s, 1));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(o.a, 1));
    const mat = this.track(new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    o.m = new THREE.Points(g, mat); o.m.frustumCulled = false;
    return o;
  }
  private dirtyBuf(o: PointsBuf) { for (const k in o.g.attributes) (o.g.attributes[k] as THREE.BufferAttribute).needsUpdate = true; }
  private additiveLines(): THREE.LineBasicMaterial { return this.track(new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); }

  private build(quality: TaiQuality): void {
    this.clearBuilt();
    const cfg = this.cfg = TAI_QUALITY[quality];
    const g = this.g = buildTaiGraph(cfg.nodes, RADIUS);
    const N = g.n;
    this.docWord = this.docU = null; if (this.figure === 'bars') this.setBars();   // v6.8.8.14 s2: a figure is laid out for these nodes, not for the ones before a change of quality
    // U3: the ideas neuron is a real node of this network, upper right and towards the front at rest, with its own edges.
    let best = -Infinity, ideaIdx = -1;
    for (let i = 0; i < N; i++) { const s = g.pos[i * 3] + g.pos[i * 3 + 1] + 0.5 * g.pos[i * 3 + 2]; if (g.adj[i].length && s > best) { best = s; ideaIdx = i; } }
    // V2: the changes neuron, at least three hops from the ideas neuron, where this page load chose.
    if (!changesTowards) {
      const c = changesCandidates(g, ideaIdx), pick = c.length ? c[Math.floor(Math.random() * c.length)]! : -1;
      changesTowards = pick >= 0 ? [g.pos[pick * 3]!, g.pos[pick * 3 + 1]!, g.pos[pick * 3 + 2]!] : [-1, -0.4, 0.2];
    }
    this.openIdx = { ...this.openIdx, ideas: ideaIdx, changes: ideaIdx >= 0 ? pickChangesNode(g, ideaIdx, changesTowards) : -1 };
    // v6.8.8.11 s2 (Gate A): a neuron for each kind of background work, in its own cluster, away from every other marked one.
    const taken = [this.openIdx.ideas, this.openIdx.changes];
    for (const k of WORK_NODE_KINDS) taken.push(this.openIdx[k] = pickBackgroundNode(g, clusterIndex(BACKGROUND_CLUSTER[k]), taken));
    this.openIdx.thought = pickBackgroundNode(g, clusterIndex(THOUGHT_CLUSTER), taken); this.layThoughtPaths(g);
    this.openIdx.away = pickBackgroundNode(g, clusterIndex(AWAY_CLUSTER), [...taken, this.openIdx.thought]);   // Gate Z.0.1: last, so it moves none of the others
    this.noteHome = this.openIdx['handover-note'] >= 0 ? hopDistances(g, this.openIdx['handover-note']) : null;
    this.dpos = new Float32Array(g.pos); this.calm = new Float32Array(g.pos); this.marked = new Uint8Array(N); this.hl = new Float32Array(N); this.fl = new Float32Array(N);
    this.high = new Float32Array(N); this.lift = new Float32Array(N); this.depth = new Float32Array(N); this.sx = new Float32Array(N); this.sy = new Float32Array(N);
    if (cfg.dust) {
      const dust = this.dust = this.pointsBuf(cfg.dust);
      for (let i = 0; i < cfg.dust; i++) {
        const u = Math.random() * 2 - 1, t = Math.random() * 6.283, rr = 180 + Math.random() * 170, sq = Math.sqrt(1 - u * u);
        dust.p.set([Math.cos(t) * sq * rr, u * rr * 0.8, Math.sin(t) * sq * rr], i * 3);
        dust.c.set([TAI_BASE_COLOR[0] * 0.7, TAI_BASE_COLOR[1] * 0.7, TAI_BASE_COLOR[2] * 0.8], i * 3);
        dust.s[i] = 1 + Math.random() * 1.8; dust.a[i] = 0.12 + Math.random() * 0.2;
      }
      this.dirtyBuf(dust); this.dustG.add(dust.m); this.net.add(this.dustG);
    }
    const E = g.edges.length / 2;
    this.ePos = new Float32Array(E * 6); this.eCol = new Float32Array(E * 6);
    this.eGeo = this.track(new THREE.BufferGeometry());
    this.eGeo.setAttribute('position', new THREE.BufferAttribute(this.ePos, 3));
    this.eGeo.setAttribute('color', new THREE.BufferAttribute(this.eCol, 3));
    const lines = this.web = new THREE.LineSegments(this.eGeo, this.additiveLines()); lines.frustumCulled = false; this.net.add(lines);
    this.nodes = this.pointsBuf(N); this.net.add(this.nodes.m);
    this.pulse = this.pointsBuf(cfg.maxPulses); this.net.add(this.pulse.m);
    const segs = cfg.maxArcs * cfg.arcSegments;
    this.aPos = new Float32Array(segs * 6); this.aCol = new Float32Array(segs * 6);
    this.aGeo = this.track(new THREE.BufferGeometry());
    this.aGeo.setAttribute('position', new THREE.BufferAttribute(this.aPos, 3));
    this.aGeo.setAttribute('color', new THREE.BufferAttribute(this.aCol, 3));
    const arcMesh = new THREE.LineSegments(this.aGeo, this.additiveLines()); arcMesh.frustumCulled = false; this.net.add(arcMesh);
    // Core: two counter-rotating wireframe icosahedra and a glow point.
    const wire = (geo: THREE.BufferGeometry) => {
      const w = this.track(new THREE.WireframeGeometry(geo)); geo.dispose();
      return new THREE.LineSegments(w, this.track(new THREE.LineBasicMaterial({ color: 0x6aa0ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })));
    };
    this.icoA = wire(new THREE.IcosahedronGeometry(40, 1)); this.icoB = wire(new THREE.IcosahedronGeometry(22, 0));
    this.core.add(this.icoA, this.icoB);
    this.glow = this.pointsBuf(1); this.core.add(this.glow.m);
    this.net.add(this.core);
    // HUD rings.
    if (cfg.rings) {
      const ringDefs = [
        { r: 176, seg: 240, dash: null as null | [number, number], ticks: 4, tilt: [1.25, 0, 0], spin: 0.22 },
        { r: 194, seg: 120, dash: [20, 13] as [number, number], ticks: 0, tilt: [0.55, 0.75, 0], spin: -0.38 },
        { r: 160, seg: 180, dash: [6, 4] as [number, number], ticks: 0, tilt: [-0.85, 0.3, 0.4], spin: 0.6 },
      ];
      for (const d of ringDefs) {
        const a: number[] = [];
        for (let k = 0; k < d.seg; k++) {
          const t0 = k / d.seg * Math.PI * 2, t1 = (k + 1) / d.seg * Math.PI * 2;
          if (!d.dash || (k % d.dash[0]) < d.dash[1]) a.push(Math.cos(t0) * d.r, Math.sin(t0) * d.r, 0, Math.cos(t1) * d.r, Math.sin(t1) * d.r, 0);
          if (d.ticks && k % d.ticks === 0) { const r2 = d.r + (k % (d.ticks * 4) === 0 ? 11 : 5); a.push(Math.cos(t0) * d.r, Math.sin(t0) * d.r, 0, Math.cos(t0) * r2, Math.sin(t0) * r2, 0); }
        }
        const geo = this.track(new THREE.BufferGeometry()); geo.setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
        const grp = new THREE.Group(); grp.rotation.set(d.tilt[0], d.tilt[1], d.tilt[2]);
        const m = new THREE.LineSegments(geo, this.track(new THREE.LineBasicMaterial({ color: 0x4a7cd8, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })));
        grp.add(m); this.net.add(grp); this.rings.push({ m, spin: d.spin });
      }
    }
    // Post-processing (bloom) where the tier allows it.
    if (cfg.bloom) {
      try {
        this.composer = new EffectComposer(this.renderer);
        this.composer.addPass(new RenderPass(this.scene, this.camera));
        this.bloom = new UnrealBloomPass(new THREE.Vector2(this.width * cfg.bloomScale, this.height * cfg.bloomScale), 1.0, 0.6, 0.0);
        this.composer.addPass(this.bloom);
        this.composer.addPass(new OutputPass());
        // Bloom's blur alpha includes empty field; derive coverage from emitted light instead.
        // Only mini mode converts that output. v6.8.5.3 (Gate P sign-off): its energy is bounded by the event horizon —
        // a RADIAL fade inside the photon ring (dock ring radius ≈ the host's half side) — never by the square framebuffer.
        this.compactComposite = new ShaderPass({
          uniforms: { tDiffuse: { value: null } },
          vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
          fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
            void main(){vec4 c=texture2D(tDiffuse,vUv);
              float r=length(vUv-0.5)*2.0;
              vec3 color=clamp(c.rgb,0.0,1.0);
              float light=max(color.r,max(color.g,color.b));
              float a=smoothstep(0.08,0.65,pow(light,2.2))*(1.0-smoothstep(0.80,0.96,r));
              gl_FragColor=vec4(color*(a/max(light,0.0001)),a);}`,
        });
        this.compactComposite.enabled = this.opts.compact;
        this.composer.addPass(this.compactComposite);
      } catch { this.composer = null; this.bloom = null; }
    }
    this.pulses = []; this.arcs = []; this.ripples = [];
    this.dirty = true;
  }

  private clearBuilt(): void {
    this.sizeKey = '';
    for (const s of this.shocks) { this.scene.remove(s.m); (s.m.material as THREE.Material).dispose(); }
    this.shocks = [];
    this.net.clear(); this.core.clear(); this.dustG.clear(); this.rings = []; this.dust = null;
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
    this.compactComposite?.dispose(); this.compactComposite = null;
    this.composer?.dispose(); this.bloom?.dispose(); this.composer = null; this.bloom = null;
  }

  // ── Public API ────────────────────────────────────────────────────────────
  setActive(active: boolean): void {
    if (this.disposed || this.broken || active === this.active) return;
    this.active = active;
    if (active) { this.last = this.lastDrawn = this.compactTick = performance.now(); this.dirty = true; this.frameBudget = new FrameBudget(); this.raf = requestAnimationFrame(this.frame); }
    else cancelAnimationFrame(this.raf);
  }
  setCompact(compact: boolean): void { if (this.opts.compact === compact) return; this.opts.compact = compact; this.compactTick = performance.now(); if(this.compactComposite)this.compactComposite.enabled=compact; this.renderer.setClearColor(compact ? 0x000000 : 0x05070d, compact ? 0 : 1); this.dirty = true; }
  setVolatility(v: number): void { this.opts.volatility = Math.max(0, Math.min(1, v)); this.dirty = true; }
  setRuntime(v:TaiRuntimeVisual):void { this.runtime=v; this.dirty=true; }
  /** v6.8.8.11 s2 (Gate A): his Dreaming sliders (shapeshift depth, chromatophore richness, camouflage fade). */
  setDream(d: DreamSettings): void { this.dream = { ...d }; this.dirty = true; }
  /** v6.8.6.1 Gate D — a frame cap (e.g. 12 fps while scribing); null restores the normal budget. */
  setFrameCap(fps:number|null):void { this.frameCap=fps&&fps>0?fps:null; this.compactTick=performance.now(); this.dirty=true; }
  setReducedMotion(r: boolean): void { this.opts.reducedMotion = r; this.dirty = true; if (r) { this.vx = this.vy = 0; this.handoff = null; this.charge = 0; this.pulses = []; this.arcs = []; this.fl.fill(0); } }
  setAdaptive(adaptive: boolean): void { this.opts.adaptive = adaptive; }
  setQuality(q: TaiQuality, cause: 'manual'|'adaptive' = 'manual'): void { if (q === this.quality) return; this.quality = q; this.guard(() => { this.build(q); this.resize(); this.opts.onQualityChange?.(q,cause); }); }
  /** v6.8.5.3 Gate S — raw energy for the horizon's per-frame read; allocation-free, unlike stats(). */
  energyLevel(): number { return this.energy; }
  stats(): TaiStats { return { frames: this.frames, firstFrame: this.frames > 0, focus: this.focus < 0 ? null : TAI_CLUSTERS[this.focus].id, volatility: this.opts.volatility, reducedMotion: this.opts.reducedMotion, fps: Math.round(this.fps), quality: this.quality, energy: +this.energy.toFixed(2), arcs: this.arcs.length, pulses: this.pulses.length, bloom: !!this.composer, nodes: this.g.n }; }

  resize(): void { this.guard(() => this.resizeUnsafe()); }
  private resizeUnsafe(): void {
    // Layout size is stable throughout FLIP; the transformed viewport rect is not.
    const width = this.host.clientWidth, height = this.host.clientHeight;
    this.drawable = width > 1 && height > 1;
    const w = Math.max(1, Math.round(width)), h = Math.max(1, Math.round(height));
    this.width = w; this.height = h;
    const pr = Math.min(window.devicePixelRatio || 1, this.opts.compact ? 1.5 : this.cfg.maxPixelRatio);
    const key = `${w}|${h}|${pr}`;
    if (key === this.sizeKey) return; // setSize clears the canvas, even for identical dimensions.
    this.sizeKey = key;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.composer?.setPixelRatio(pr);
    this.composer?.setSize(w, h);
    this.bloom?.resolution.set(w * this.cfg.bloomScale, h * this.cfg.bloomScale);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.uniforms.uPx.value = pr;
    this.dirty = true;
  }

  /** Rotate by a pixel delta — used by drag and by keyboard arrows. */
  rotateBy(dx: number, dy: number): void {
    const ang = Math.hypot(dx, dy) * 0.0065 * (this.opts.compact ? 1.4 : 1);
    if (!ang) return;
    this.axv.set(dy, dx, 0).normalize(); this.qd.setFromAxisAngle(this.axv, ang); this.net.quaternion.premultiply(this.qd);
    this.idle = 0; this.dirty = true;
  }

  /** Apply one visual reaction. Reactions are presentation only. */
  react(r: TaiReaction): void { this.guard(() => this.reactUnsafe(r)); }
  private reactUnsafe(r: TaiReaction): void {
    const idx = (id: TaiClusterId | null) => (id ? clusterIndex(id) : -1);
    this.dirty = true;
    switch (r.kind) {
      case 'focus': this.focus = idx(r.cluster); this.deliberate = []; if (this.focus >= 0) { this.faceDest = this.focus; this.facing = 0.9; this.spawn(6, true); } break;
      case 'deliberate': this.deliberate = r.clusters.map(c => clusterIndex(c)); this.focus = -1; this.kick(0.3); break;
      case 'settle': {
        this.deliberate = []; this.focus = idx(r.cluster);
        this.kick(r.ok ? 0.45 : 0.2);
        const src = this.randIn(this.focus); this.ripple(src);
        this.shock(this.net.position.x, this.net.position.y, 0, RW * this.scale * 0.4, RW * this.scale * (r.ok ? 2.2 : 1.4), this.focus >= 0 ? TAI_CLUSTERS[this.focus].color : TAI_BASE_COLOR, 0.8);
        break;
      }
      case 'pulse': { const c = idx(r.cluster); if (this.opts.reducedMotion) this.focus = c; this.kick(0.15 * r.strength); this.ripple(this.randIn(c)); this.spawn(Math.round(4 * r.strength), true); break; }
      case 'handoff': {
        const d = clusterIndex(r.cluster);
        this.focus = d; this.deliberate = [];
        if (this.opts.reducedMotion || this.opts.compact) {
          // No dive: a contained pulse toward the destination instead.
          this.faceDest = d; this.facing = this.opts.reducedMotion ? 0 : 1.1; this.kick(0.6); this.ripple(this.randIn(d)); this.spawn(10, true);
          this.flash = this.opts.reducedMotion ? 0 : 0.6; this.flashEl.style.background = this.css(TAI_CLUSTERS[d].color, 1);
        } else { this.handoff = { t: 0, dest: d, boom: false }; this.flashEl.style.background = this.css(TAI_CLUSTERS[d].color, 1); }
        break;
      }
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.setActive(false); this.disposed = true; cancelAnimationFrame(this.raf);
    for (const [t, ev, fn] of this.listeners) t.removeEventListener(ev, fn);
    this.listeners = [];
    this.clearBuilt();
    this.shockGeo.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss?.();
    this.canvas.remove(); this.flashEl?.remove();
  }

  // ── Interaction ───────────────────────────────────────────────────────────
  private on(t: EventTarget, ev: string, fn: EventListener) { t.addEventListener(ev, fn); this.listeners.push([t, ev, fn]); }
  private bindPointer(): void {
    const el = this.host;
    const local = (e: PointerEvent) => { const r = el.getBoundingClientRect(); this.mx = e.clientX - r.left; this.my = e.clientY - r.top; };
    this.on(el, 'pointerdown', (ev) => {
      const e = ev as PointerEvent; if (this.handoff) return;
      this.dragging = true; this.moved = 0; this.lx = e.clientX; this.ly = e.clientY; this.lt = performance.now(); this.vx = this.vy = 0; this.facing = 0;
      try { el.setPointerCapture(e.pointerId); } catch { /* jsdom */ }
      local(e);
    });
    this.on(el, 'pointermove', (ev) => {
      const e = ev as PointerEvent; local(e); this.pointerIntent = true; this.dirty = true;
      if (!this.dragging) return;
      const dx = e.clientX - this.lx, dy = e.clientY - this.ly, now = performance.now(), dt = Math.max(1, now - this.lt);
      this.moved += Math.abs(dx) + Math.abs(dy); this.rotateBy(dx, dy);
      this.vx = this.vx * 0.5 + (dx / dt * 1000) * 0.5; this.vy = this.vy * 0.5 + (dy / dt * 1000) * 0.5;
      this.lx = e.clientX; this.ly = e.clientY; this.lt = now;
      this.kick(Math.min(0.04, (Math.abs(dx) + Math.abs(dy)) * 0.002));
    });
    const up = (ev: Event) => {
      const e = ev as PointerEvent; if (!this.dragging) return;
      this.dragging = false; try { el.releasePointerCapture(e.pointerId); } catch { /* jsdom */ }
      if (this.opts.reducedMotion) this.vx = this.vy = 0;
      if (this.moved < 5) this.onClick();
    };
    this.on(el, 'pointerup', up); this.on(el, 'pointercancel', up);
    this.on(el, 'pointerleave', () => { if (!this.dragging) { this.mx = this.my = -999; this.pointerIntent = true; this.dirty = true; } });
  }
  private onClick(): void {
    let i = this.hovered;
    if (i < 0) {
      let bd = 1e9;
      for (let k = 0; k < this.g.n; k++) { if (this.depth[k] < 0.4) continue; const dx = this.sx[k] - this.mx, dy = this.sy[k] - this.my, d = dx * dx + dy * dy; if (d < bd) { bd = d; i = k; } }
      if (i < 0) return;
      this.ripple(i); this.spawn(4, true); this.kick(0.25); this.addArc(-1, i, 0.4); return;
    }
    // A click lights the net. It does not route, open, send or select anything.
    this.ripple(i); this.spawn(8, true); this.fl[i] = 1; this.kick(0.6);
    for (let k = 0; k < 4; k++) this.addArc(-1, this.walk(i, k), 0.35);
    this.shock(this.net.position.x, this.net.position.y, 0, RW * this.scale * 0.3, RW * this.scale * 1.7, TAI_CLUSTERS[this.g.cluster[i]].color, 0.7);
  }

  // ── Effects ───────────────────────────────────────────────────────────────
  private css(c: readonly number[], a: number) { return `rgba(${Math.round(Math.min(1, c[0]) * 255)},${Math.round(Math.min(1, c[1]) * 255)},${Math.round(Math.min(1, c[2]) * 255)},${a})`; }
  private kick(n: number) { if (!this.opts.reducedMotion) this.energy = Math.min(ENERGY_MAX, this.energy + n); }
  private randIn(c: number): number { const l: number[] = []; for (let i = 0; i < this.g.n; i++) if (c < 0 || this.g.cluster[i] === c) l.push(i); return l[Math.floor(Math.random() * l.length)] ?? 0; }
  private walk(a: number, n: number) { for (let k = 0; k < n; k++) { const nb = this.g.adj[a]; a = nb[Math.floor(Math.random() * nb.length)]; } return a; }
  /** s5 (Gate C): the word's spring (slightly under critical damping: it settles without a snap or a wobble). */
  private docSpring(target: number, dt: number) {
    const k = 34, c = 2 * Math.sqrt(k) * 0.92;
    this.docVel += (k * (target - this.docMix) - c * this.docVel) * dt; this.docMix = Math.max(0, Math.min(1, this.docMix + this.docVel * dt));
    if (target === 0 && this.docMix < 0.002) { this.docMix = 0; this.docVel = 0; }
  }
  /** s5 (Gate C): each node's place in a word, with a little depth so the glyph stays alive. */
  private setDocWord(word: string) {
    const N = this.g.n, dots = wordDots(word), pos = this.docWord ?? new Float32Array(N * 3), u = this.docU ?? new Float32Array(N);
    for (let i = 0; i < N; i++) { const d = dots[dotOfNode(i, dots.length)]; const extra = dots.length && i >= dots.length ? 1 : 0;
      pos[i * 3] = d ? d.x : 0; pos[i * 3 + 1] = d ? d.y : 0; pos[i * 3 + 2] = (this.g.phase[i] % 1) * 10 - 5 - extra * 14; u[i] = d ? d.u : 0.5; }
    this.docWord = pos; this.docU = u;
  }
  /** v6.8.8.14 s2 (Gate 0.4): each node's place in the signal bars. */
  private setBars() {
    const N = this.g.n, at = barPlaces(N), pos = this.docWord ?? new Float32Array(N * 3); this.barOf = new Int8Array(N); this.barUp = new Float32Array(N);
    for (let i = 0; i < N; i++) { const b = at[i]!; pos[i * 3] = b.x; pos[i * 3 + 1] = b.y; pos[i * 3 + 2] = (this.g.phase[i]! % 1) * 8 - 4; this.barOf[i] = b.bar; this.barUp[i] = b.up; }
    this.docWord = pos;
  }
  /** s5 (Gate C): one wave-front of the cascade: a ripple from a node of one region, its pathways lit, a pulse along each. */
  private docFront(k: number) {
    const C = TAI_CLUSTERS.length, seed = this.randIn((this.docCycle * 3 + k * 2) % C);
    this.ripple(seed); this.fl[seed] = 1; this.kick(0.22);
    for (const nb of this.g.adj[seed]) if (this.pulses.length < this.cfg.maxPulses) this.pulses.push({ a: seed, b: nb, t: 0, sp: 1.8 + Math.random() * 0.6, hops: 8 });
    this.addArc(-1, seed, 0.35); if (Math.random() < 0.7) this.addArc(seed, this.walk(seed, 4), 0.3);
  }
  /** v6.8.8.11 s2 (Gate A): the neighbour of `a` nearest home by these hop distances; -1 when it is home (or cut off). */
  private homeward(a: number, home: Int16Array): number { let best = -1, bd = home[a]!; for (const nb of this.g.adj[a]!) if (home[nb]! >= 0 && home[nb]! < bd) { bd = home[nb]!; best = nb; } return best; }
  /** v6.8.8.11 s5 (Gate A): a few pathways that end at the Thought neuron, from well apart, each a shortest walk home. */
  private layThoughtPaths(g: TaiGraph): void {
    const k = this.openIdx.thought, home = this.thoughtHome = k >= 0 ? hopDistances(g, k) : null;
    this.thoughtPath = new Map(); this.thoughtFrom = [];
    if (!home) return;
    const dot = (a: number, b: number) => g.dir[a * 3]! * g.dir[b * 3]! + g.dir[a * 3 + 1]! * g.dir[b * 3 + 1]! + g.dir[a * 3 + 2]! * g.dir[b * 3 + 2]!;
    const reach = Math.min(THOUGHT_REACH, home.reduce((m, d) => Math.max(m, d), 0)), far = [...home.keys()].filter(i => home[i] === reach && reach > 0);
    while (this.thoughtFrom.length < THOUGHT_PATHS && far.length) {
      const near = (i: number) => this.thoughtFrom.reduce((m, f) => Math.max(m, dot(i, f)), -2);
      const next = far.reduce((b, i) => (near(i) < near(b) ? i : b)); this.thoughtFrom.push(next); far.splice(far.indexOf(next), 1);
    }
    const edge = new Map<string, number>(); for (let e = 0; e < g.edges.length / 2; e++) { const a = g.edges[e * 2]!, b = g.edges[e * 2 + 1]!; edge.set(a < b ? `${a},${b}` : `${b},${a}`, e); }
    for (const from of this.thoughtFrom) for (let a = from, b = this.homeward(a, home); b >= 0; a = b, b = this.homeward(a, home)) { const e = edge.get(a < b ? `${a},${b}` : `${b},${a}`); if (e !== undefined) this.thoughtPath.set(e, home[a]!); }
  }
  private ripple(src: number) { this.ripples.push({ d: hopDistances(this.g, src), t: 0 }); if (this.ripples.length > 4) this.ripples.shift(); }
  private addArc(a: number, b: number, life?: number) { if (this.opts.reducedMotion || !this.cfg.maxArcs) return; if (this.arcs.length >= this.cfg.maxArcs) this.arcs.shift(); this.arcs.push({ a, b, t: 0, life: life ?? 0.1 + Math.random() * 0.25 }); }
  private spawn(n: number, burst: boolean) {
    if (this.opts.reducedMotion) return;
    const hi = this.highlight();
    for (let q = 0; q < n && this.pulses.length < this.cfg.maxPulses; q++) {
      const a = this.randIn(hi), nb = this.g.adj[a];
      this.pulses.push({ a, b: nb[Math.floor(Math.random() * nb.length)], t: 0, sp: (burst ? 1.9 : 1) + Math.random() * 0.9, hops: burst ? 10 : 6 });
    }
  }
  private shock(x: number, y: number, z: number, r0: number, r1: number, col: readonly number[], dur: number) {
    if (this.opts.reducedMotion) return;
    const m = new THREE.Mesh(this.shockGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(col[0], col[1], col[2]), transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.position.set(x, y, z); this.scene.add(m); this.shocks.push({ m, t: 0, r0, r1, dur });
  }
  private highlight(): number { return this.handoff ? this.handoff.dest : this.focus; }
  private faceDir(dt: number, d: number, rate: number) {
    const c = this.g.centroid[d]; this.tmp.set(c[0], c[1], c[2]);
    this.qT.setFromUnitVectors(this.tmp, this.ZV); this.net.quaternion.slerp(this.qT, 1 - Math.exp(-dt * rate));
  }
  /** Resting scale so the shell fills ~38% of the shorter side (42% when compact). */
  private restScale(): number {
    const k = 2 * CAM_Z * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) / this.height;
    return (this.opts.compact ? 0.42 : 0.38) * Math.min(this.width, this.height) * k / RW;
  }

  /** v6.8.8.11 s5 (Gate 0.1): where a marked neuron rests on the stage (px) and how far in front, seen without the shake. */
  private calmAt(k: number): { x: number; y: number; front: number } {
    this.tmp.set(this.calm[k * 3], this.calm[k * 3 + 1], this.calm[k * 3 + 2]).applyMatrix4(this.net.matrixWorld);
    const front = Math.max(0, Math.min(1, 0.5 + (this.tmp.z - this.zoom) / (2 * RW * this.scale)));
    this.tmp.x += this.camera.position.x; this.tmp.y += this.camera.position.y; this.tmp.project(this.camera);
    return { x: (this.tmp.x + 1) * this.width / 2, y: (1 - this.tmp.y) * this.height / 2, front };
  }

  // ── Frame ─────────────────────────────────────────────────────────────────
  private fail(error: unknown): void {
    if (this.broken || this.disposed) return;
    this.broken = true; this.active = false; cancelAnimationFrame(this.raf);
    this.opts.onFailure?.(error instanceof Error ? error.message : String(error));
  }
  private guard(fn: () => void): void {
    if (this.broken || this.disposed) return;
    try { fn(); } catch (error) { this.fail(error); }
  }
  private frame = (now: number): void => { this.guard(() => this.drawFrame(now)); };
  private drawFrame(now: number): void {
    if (!this.active) return;
    this.raf = requestAnimationFrame(this.frame);
    if (!this.drawable) return;
    const elapsed = now - this.last;
    // Compact orb: a calmer 30 fps budget (v6.8.6.1: or the scribing cap, whichever is lower).
    const cap = this.frameCap != null ? Math.min(this.frameCap, this.opts.compact ? 30 : 60) : this.opts.compact ? 30 : null;
    if (cap != null) {
      const interval = 1000 / cap, budgetElapsed = now - this.compactTick;
      if (budgetElapsed + 0.01 < interval) return;
      // Keep the frame-budget phase; simulation dt still uses actual draw time.
      this.compactTick = now - (budgetElapsed % interval);
    }
    /* v6.8.8.11 s3 (Gate 0.1). Cause (found drawing the still looks): the first frame's time can be earlier than the clock
       setActive read (the page was busy), so dt was negative and her size ran away; with motion on she came back within a
       second, under reduced motion (which draws a frame or two) she stayed so. Time never runs back. */
    const dt = Math.max(0, Math.min(0.05, elapsed / 1000)); this.last = now;
    const reduce = this.opts.reducedMotion, VOL = this.opts.volatility;
    // Reduced motion renders only when something actually changed.
    // v6.8.8.11 s2 (Gate A): while she dreams the slow colours still turn (nothing moves), a few frames a second.
    const bg = isBackgroundLook(this.runtime.state) ? this.runtime.state : null, dreamy = bg === 'dreaming' || this.bgMix.dreaming > 0, sinceDrawn = now - this.lastDrawn;
    const barsBreathe = this.runtime.state === 'remote-mobile' && sinceDrawn >= STILL_FRAME_MS;   // v6.8.8.14 s2: the still bars breathe, a few frames a second
    if (reduce && !this.dirty && !(dreamy && sinceDrawn >= DREAM_STILL_FRAME_MS) && !barsBreathe && !this.hl.some((v, i) => Math.abs((this.targetHl(i)) - v) > 0.01)) return;
    this.dirty = false; this.lastDrawn = now;
    const t0 = performance.now();
    this.time += dt; this.idle += dt;
    const hi = this.highlight(), hc = hi >= 0 ? TAI_CLUSTERS[hi].color : TAI_BASE_COLOR;
    const eT = energyTarget({ focused: hi >= 0, deliberating: this.deliberate.length > 0, handoffCharge: this.handoff ? this.charge : 0, compact: !!this.opts.compact });
    this.energy += (eT - this.energy) * Math.min(1, dt * (this.energy > eT ? 1.1 : 3));
    /* v6.8.8.11 s2 (Gate A): each background look eases in over about a second and gives way in a fifth of one. Dreaming quiets
       everything that flickers (arcs, misfires, ambient pulses); its waves run slower under reduced motion. */
    for (const k of WORK_NODE_KINDS) { const t = bg === k ? 1 : 0; this.bgMix[k] = reduce ? t : Math.abs(this.bgMix[k] - t) < 0.004 ? t : this.bgMix[k] + (t - this.bgMix[k]) * (1 - Math.exp(-dt * (t ? 1.6 : 12))); }
    const dreamMix = this.bgMix.dreaming, sweepMix = this.bgMix['checkup-running'], noteMix = this.bgMix['handover-note'], hush = 1 - dreamMix;
    if (bg === 'dreaming') { const step = reduce ? Math.min(0.5, Math.max(0, sinceDrawn) / 1000) : dt; this.dreamT += step; this.waveT += step * (reduce ? DREAM_STILL_WAVE : 1); } else if (dreamMix === 0) { this.dreamT = 0; this.waveT = 0; }
    const dream = dreamAt(this.dreamT);
    if (bg && bg !== 'dreaming') this.bgT += dt; else if (sweepMix === 0 && noteMix === 0) { this.bgT = 0; this.bgVisit = -1; this.traceAcc = 0; }
    const e = reduce ? 0.1 : this.energy * (1 - 0.7 * dreamMix);
    const breath = reduce ? 1 : 1 + 0.028 * dreamMix * Math.sin(this.dreamT * (2 * Math.PI / 11.2));
    const rest = this.restScale() * breath;
    let ovl = 0;
    // Handoff: charge → double shockwave → dive → return.
    if (this.handoff) {
      const H = this.handoff; H.t += dt; const t = H.t;
      this.faceDir(dt, H.dest, t < 1.7 ? 6 : 0);
      if (t < 1.0) { this.charge = t; this.scale = rest; this.zoom = 0; ovl = this.charge * this.charge * 0.12 * Math.random(); this.spawn(3, true); if (Math.random() < dt * 28) this.addArc(-1, this.randIn(H.dest), 0.25); }
      else if (t < 1.55) {
        if (!H.boom) { H.boom = true; const c = TAI_CLUSTERS[H.dest].color; this.shock(0, 0, 0, RW * rest * 0.3, RW * rest * 3.4, c, 0.9); this.shock(0, 0, 0, RW * rest * 0.2, RW * rest * 2.2, [1, 1, 1], 0.6); for (let k = 0; k < 14; k++) this.addArc(-1, this.randIn(H.dest), 0.5); }
        this.charge = 1; const k = easeInOutCubic((t - 1.0) / 0.55); this.scale = lerp(rest, rest * 3.2, k); this.zoom = lerp(0, 115, k); ovl = 0.85 * k;
      } else if (t < 2.75) { const k = easeInOutCubic((t - 1.55) / 1.2); this.charge = 1 - k; this.scale = lerp(rest * 3.2, rest, k); this.zoom = lerp(115, 0, k); ovl = 0.85 * (1 - Math.min(1, k * 2.2)); }
      else { this.handoff = null; this.charge = 0; this.zoom = 0; this.shock(0, 0, 0, RW * rest * 0.6, RW * rest * 2, hc, 0.7); this.kick(0.4); }
    } else {
      const f = reduce ? 1 : 1 - Math.exp(-dt * 6);   // nothing eases under reduced motion: she is her size at once
       this.scale += (rest - this.scale) * f; this.zoom += (0 - this.zoom) * f;
      this.flash = Math.max(0, this.flash - dt * 2.2); ovl = this.flash * 0.22;
      if (this.dragging) { this.vx *= Math.exp(-dt * 10); this.vy *= Math.exp(-dt * 10); }
      else { if (!reduce && Math.abs(this.vx) + Math.abs(this.vy) > 4) this.rotateBy(this.vx * dt, this.vy * dt); this.vx *= Math.exp(-dt * 2.2); this.vy *= Math.exp(-dt * 2.2); }
      /* v6.8.8.11 s5 (Gate A): as thinking begins she turns its neuron towards him, and turns slowly while it lasts, so it is not
         lost behind her core. His own drag comes first; reduced motion turns nothing. */
      const th = openNodeState('thought'); if (th.count > 0 && th.busy) { if (th.rev !== this.thinkRev) { this.thinkRev = th.rev; this.thinkFace = THOUGHT_FACE_S; } } else this.thinkFace = 0;
      if (this.dragging) this.thinkFace = 0;
      else if (this.thinkFace > 0 && !reduce && !this.opts.compact && this.openIdx.thought >= 0) {
        this.thinkFace -= dt; const k = this.openIdx.thought * 3;
        this.tmp.set(this.g.dir[k]!, this.g.dir[k + 1]!, this.g.dir[k + 2]!).normalize().applyQuaternion(this.net.quaternion);
        this.qT.setFromUnitVectors(this.tmp, this.axv.set(THOUGHT_FACE[0], THOUGHT_FACE[1], THOUGHT_FACE[2]).normalize());
        this.net.quaternion.premultiply(this.qd.identity().slerp(this.qT, 1 - Math.exp(-dt * 3.2)));
      }
      if (!this.dragging && this.facing > 0) { this.facing -= dt; this.faceDir(dt, this.faceDest, 5); }
      else if (!this.dragging && !reduce && this.idle > 2.5 && Math.abs(this.vx) + Math.abs(this.vy) < 8) { this.qd.setFromAxisAngle(this.YV, dt * (0.12 + e * 0.1) * (1 - 0.88 * this.thinkMix)); this.net.quaternion.premultiply(this.qd); }
    }
    this.flashEl.style.opacity = ovl.toFixed(3);
    // Camera shake only at handoff peak, never when docked or reduced.
    const sh = reduce || this.opts.compact ? 0 : Math.min(1.6, e) * VOL * 1.6 * (this.handoff ? 1 : 0.25);
    this.camera.position.x = (Math.random() - 0.5) * sh; this.camera.position.y = (Math.random() - 0.5) * sh; this.camera.updateMatrixWorld(true);
    this.net.scale.setScalar(this.scale); this.net.position.set(0, 0, this.zoom); this.net.updateMatrixWorld(true);
    this.uniforms.uDist.value = CAM_Z - this.zoom; this.uniforms.uR.value = RW * this.scale;
    const N = this.g.n, g = this.g;
    // Volatility: misfires and ambient arcs scale with energy and the owner's volatility setting.
    if (!reduce) {
      this.misAcc += dt * (0.4 + e * 9) * VOL * (this.opts.compact ? 0.3 : 1) * hush;
      while (this.misAcc > 1) { this.misAcc -= 1; const mf = Math.floor(Math.random() * N); this.fl[mf] = Math.max(this.fl[mf], 0.6 + Math.random() * 0.4); if (Math.random() < 0.5) this.addArc(mf, this.walk(mf, 3)); }
      this.arcAcc += dt * (0.4 + e * 7) * (0.25 + VOL) * (this.opts.compact ? 0.25 : 1) * (1 - 0.9 * this.docMix) * hush;   // s5 (Gate C): no stray arcs across the word; v6.8.8.11 s2: nor through a dream
      while (this.arcAcc > 1) { this.arcAcc -= 1; if (hi >= 0 && Math.random() < 0.6) this.addArc(-1, this.randIn(hi)); else { const a0 = Math.floor(Math.random() * N); this.addArc(Math.random() < 0.3 ? -1 : a0, this.walk(a0, 3 + Math.floor(Math.random() * 3))); } }
    }
    /* Check-up running: as the sweep enters a cluster, a packet leaves it. Handover note: traces run home to the note's node. */
    if (!reduce && bg === 'checkup-running') {
      const s = sweepAt(this.bgT, TAI_CLUSTERS.length);
      if (s.visit !== this.bgVisit) { this.bgVisit = s.visit; const from = this.randIn(s.cluster); this.fl[from] = Math.max(this.fl[from]!, 1); for (const nb of g.adj[from]!) if (this.pulses.length < this.cfg.maxPulses) this.pulses.push({ a: from, b: nb, t: 0, sp: 1.9, hops: 8, c: SCENE_COLOR['checkup-running'], s: 8.5 }); }
      // s3 (Gate 0.1): and as the band passes, check packets leave the nodes it is on.
      this.traceAcc += dt; const at = bandAt(this.bgT);
      while (this.traceAcc > 0.16) { this.traceAcc -= 0.16; for (let tries = 0; tries < 12; tries++) { const a = Math.floor(Math.random() * N); if (Math.abs(this.high[a]! - at) > 0.12) continue; const nb = g.adj[a]!; if (nb.length && this.pulses.length < this.cfg.maxPulses) this.pulses.push({ a, b: nb[Math.floor(Math.random() * nb.length)]!, t: 0, sp: 2.1, hops: 4, c: SCENE_COLOR['checkup-running'], s: 7.5 }); break; } }
    }
    if (!reduce && bg === 'handover-note' && this.noteHome) {
      this.traceAcc += dt;
      while (this.traceAcc > NOTE_TRACE_EVERY_S) { this.traceAcc -= NOTE_TRACE_EVERY_S; const a = this.randIn(Math.random() < 0.65 ? clusterIndex(BACKGROUND_CLUSTER['handover-note']) : -1), b = this.homeward(a, this.noteHome); if (b >= 0 && this.pulses.length < this.cfg.maxPulses) this.pulses.push({ a, b, t: 0, sp: 1.8, hops: 12, home: this.noteHome, c: SCENE_COLOR['handover-note'], s: 8.5 }); }   // s3 (Gate 0.1): streams, from her Projects lobe and beyond it
    }
    /* v6.8.8.11 s5 (Gate A): while her thinking arrives, light runs home to its neuron. */
    const thinkingNow = openNodeState('thought'), thinkTo = thinkingNow.count > 0 && thinkingNow.busy ? 1 : 0;
    this.thinkMix = reduce ? thinkTo : Math.abs(this.thinkMix - thinkTo) < 0.004 ? thinkTo : this.thinkMix + (thinkTo - this.thinkMix) * (1 - Math.exp(-dt * (thinkTo ? 5 : 2.2)));
    if (!reduce && thinkTo && this.thoughtHome && this.thoughtFrom.length) {
      this.thinkAcc += dt;
      while (this.thinkAcc > THOUGHT_PULSE_EVERY_S) { this.thinkAcc -= THOUGHT_PULSE_EVERY_S; const a = this.thoughtFrom[Math.floor(Math.random() * this.thoughtFrom.length)]!, b = this.homeward(a, this.thoughtHome); if (b >= 0 && this.pulses.length < this.cfg.maxPulses) this.pulses.push({ a, b, t: 0, sp: 2.4, hops: THOUGHT_REACH + 1, home: this.thoughtHome, c: Math.random() < 0.5 ? THOUGHT_FAR : THOUGHT_NEAR, s: 6.5 }); }
    } else this.thinkAcc = 0;
    const amp = reduce ? 0 : (1 + (2 + 14 * Math.min(1.6, e)) * VOL) * (1 - 0.6 * dreamMix);
    // Dreaming: her shape shifts along her own normals and each cluster's lobe, most while the colours surge.
    const shift = reduce ? 0 : DREAM_SHAPE_UNITS * this.dream.shape * dreamMix * (0.22 + 0.78 * dream.surge);
    this.marked.fill(0); for (const kind of NODE_KINDS) { const k = this.openIdx[kind]; if (k >= 0 && (openNodeState(kind).count > 0 || bg === kind)) this.marked[k] = 1; }
    for (let i = 0; i < N; i++) {
      const w = Math.sin(this.time * 2.3 + g.phase[i]) * 0.6 + Math.sin(this.time * 5.7 + g.phase[i] * 1.9) * 0.4;
      const slow = shift ? shift * dreamShape([g.dir[i * 3]!, g.dir[i * 3 + 1]!, g.dir[i * 3 + 2]!], g.centroid, this.dreamT) : 0;
      const off = (w * amp + this.fl[i] * 9 * VOL) * (this.marked[i] ? MARKED_SWAY : 1) + slow;
      for (let a = 0; a < 3; a++) { this.calm[i * 3 + a] = g.pos[i * 3 + a] + g.dir[i * 3 + a] * slow; this.dpos[i * 3 + a] = g.pos[i * 3 + a] + g.dir[i * 3 + a] * off; }
      for (let a = 0; a < 3; a++) this.nodes.p[i * 3 + a] = this.dpos[i * 3 + a];
    }
    /* v6.8.8.10 s5 (Gate C, Ty 12-21 locked): Document work. The word phase springs her nodes into the cycle's word, facing
       the camera whatever her turn, with a scan running left to right; the cascade phase springs them back into the sphere
       and fires wave-fronts through several regions. Leaving the state springs back to her sphere. Reduced motion: no
       flight; her core holds a warm, steady glow. */
    /* v6.8.8.14 s2 (Gate 0.4): and the signal bars, by the same spring: one figure is left for her sphere before the other begins. Reduced motion: the bars
       are simply there, still, and breathe. */
    const want = this.runtime.state === 'remote-mobile' ? 'bars' as const : this.runtime.state === 'document-edit' && !reduce ? 'word' as const : null;
    const fig = nextFigure(this.figure, want, reduce ? 0 : this.docMix);
    if (fig.figure !== this.figure) { this.figure = fig.figure; this.docCycle = -1; if (fig.figure) this.made = fig.figure; if (fig.figure === 'bars') { this.barT = 0; this.setBars(); } }
    const docOn = this.figure === 'word' && want === 'word', barsOn = this.figure === 'bars' && want === 'bars';
    let docScan = -1;
    if (barsOn) this.barT += reduce ? Math.min(0.5, Math.max(0, sinceDrawn) / 1000) : dt;
    if (docOn) {
      this.docT += dt;
      const ph = docPhaseAt(this.docT);
      if (ph.cycle !== this.docCycle || !this.docWord) { this.docCycle = ph.cycle; this.docFired = 0; this.setDocWord(docWordFor(ph.cycle, this.docSeed)); }
      if (ph.phase === 'word') docScan = ph.scan;
      else while (this.docFired < DOC_CASCADE_FRONTS && ph.inPhase >= this.docFired * DOC_CASCADE_STAGGER_S) this.docFront(this.docFired++);
      this.docSpring(ph.phase === 'word' ? 1 : 0, dt);
    } else { this.docT = 0; this.docCycle = -1; if (reduce) { this.docMix = barsOn ? 1 : 0; this.docVel = 0; } else this.docSpring(fig.target, dt); }
    const bars = this.made === 'bars' ? this.docMix : 0;   // how far she is in the bars
    const dm = this.docMix;
    if (dm > 0.002 && this.docWord) {
      this.qInv.copy(this.net.quaternion).invert();
      for (let i = 0; i < N; i++) {
        this.docV.set(this.docWord[i * 3]!, this.docWord[i * 3 + 1]!, this.docWord[i * 3 + 2]!).applyQuaternion(this.qInv);
        this.dpos[i * 3] += (this.docV.x - this.dpos[i * 3]) * dm; this.dpos[i * 3 + 1] += (this.docV.y - this.dpos[i * 3 + 1]) * dm; this.dpos[i * 3 + 2] += (this.docV.z - this.dpos[i * 3 + 2]) * dm;
        if (this.marked[i]) { this.calm[i * 3] += (this.docV.x - this.calm[i * 3]) * dm; this.calm[i * 3 + 1] += (this.docV.y - this.calm[i * 3 + 1]) * dm; this.calm[i * 3 + 2] += (this.docV.z - this.calm[i * 3 + 2]) * dm; }
        for (let a = 0; a < 3; a++) this.nodes.p[i * 3 + a] = this.dpos[i * 3 + a];
        if (docScan >= 0 && this.docU && Math.abs(this.docU[i]! - docScan) < 0.07) this.fl[i] = Math.max(this.fl[i], 0.55 * dm);
      }
    }
    const hw = this.width / 2, hh = this.height / 2;
    for (let i = 0; i < N; i++) {
      this.tmp.set(this.dpos[i * 3], this.dpos[i * 3 + 1], this.dpos[i * 3 + 2]).applyMatrix4(this.net.matrixWorld);
      this.high[i] = this.tmp.y / (RW * this.scale);
      this.depth[i] = Math.max(0, Math.min(1, 0.5 + (this.tmp.z - this.zoom) / (2 * RW * this.scale)));
      this.tmp.project(this.camera); this.sx[i] = this.tmp.x * hw + hw; this.sy[i] = -this.tmp.y * hh + hh;
    }
    // Hover hit-test in screen space.
    const retainCompactHover = this.opts.compact && !this.pointerIntent && !this.dragging && !this.handoff;
    if (!retainCompactHover) this.hovered = -1;
    if (!retainCompactHover && this.mx > -500 && !this.dragging && !this.handoff) {
      let best = 1e9; const rad = this.opts.compact ? 9 : 14;
      for (let i = 0; i < N; i++) { if (this.depth[i] < 0.4) continue; const dx = this.sx[i] - this.mx, dy = this.sy[i] - this.my, d2 = dx * dx + dy * dy; if (d2 < best && d2 < rad * rad) { best = d2; this.hovered = i; } }
    }
    this.host.style.cursor = this.dragging ? 'grabbing' : this.hovered >= 0 ? 'pointer' : 'grab';
    if (this.hovered !== this.lastHover) {
      this.lastHover = this.hovered;
      if (this.hovered >= 0) { this.opts.onHover?.({ cluster: TAI_CLUSTERS[g.cluster[this.hovered]].label, role: g.role[this.hovered], x: this.sx[this.hovered], y: this.sy[this.hovered] }); if (!this.opts.compact || this.pointerIntent) { this.spawn(3, true); this.kick(0.12); this.addArc(-1, this.hovered, 0.3); } }
      else this.opts.onHover?.(null);
    }
    this.pointerIntent = false;
    for (let r = this.ripples.length - 1; r >= 0; r--) { this.ripples[r].t += dt; if (this.ripples[r].t > 1.8) this.ripples.splice(r, 1); }
    /* v6.8.8.11 s2 (Gate A): what camouflage takes from her light now, for the nodes, the pathways, the core and the rings. */
    const dim = 1 - (this.opts.compact ? DREAM_FADE_MINI : DREAM_FADE) * this.dream.fade * dream.camo * dreamMix;
    const sweep = sweepMix > 0 ? sweepAt(this.bgT, TAI_CLUSTERS.length) : null, noteCluster = clusterIndex(BACKGROUND_CLUSTER['handover-note']), noteLit = reduce ? 0.7 : 0.45 + 0.55 * notePulse(this.bgT);
    /* v6.8.8.11 s3 (Gate 0.1): the check-up's band holds still across her middle when nothing may move. */
    const band = reduce ? 0 : bandAt(this.bgT), noteBeat = noteMix * (reduce ? 0.5 : notePulse(this.bgT)), bandCore = sweepMix * bandLit(0, band).front;
    // Node colour/size/alpha.
    for (let i = 0; i < N; i++) {
      this.hl[i] += (this.targetHl(i) - this.hl[i]) * Math.min(1, dt * 9);
      let rf = 0;
      for (const rp of this.ripples) { const dd = rp.d[i], front = rp.t * 11; if (dd >= 0) { const df = Math.abs(dd - front); if (df < 1.4) rf = Math.max(rf, 1 - df / 1.4); } }
      this.fl[i] = Math.max(this.fl[i] * Math.exp(-dt * 3.2), reduce ? 0 : rf);
      const c3 = g.cluster[i], h = this.hl[i], f2 = this.fl[i], dp = this.depth[i], cc = TAI_CLUSTERS[c3].color, boost = hi >= 0 && c3 === hi ? 1 + this.charge * 0.9 : 1;
      const rr = TAI_BASE_COLOR[0] * (1 - h) + cc[0] * h, gg = TAI_BASE_COLOR[1] * (1 - h) + cc[1] * h, bb = TAI_BASE_COLOR[2] * (1 - h) + cc[2] * h;
      // s5 (Gate C): the word's glyphs are warm and luminous; a cascade's wave-front reads warm too while she works
      const dmx = bars ? 0 : this.runtime.state === 'document-edit' ? Math.max(this.docMix, 0.25) : this.docMix, R0 = rr + (DOC_RGB[0] - rr) * dmx * 0.85, G0 = gg + (DOC_RGB[1] - gg) * dmx * 0.85, B0 = bb + (DOC_RGB[2] - bb) * dmx * 0.85;
      let R = R0 + (1 - R0) * f2 * 0.6, G = G0 + (1 - G0) * f2 * 0.6, B = B0 + (1 - B0) * f2 * 0.6, glow = 0, quiet = 0, up = 0;
      if (sweep && sweepMix > 0) { const on = reduce ? 0.3 : sweep.lit(c3), b = bandLit(this.high[i]!, band), wake = reduce ? 0 : b.wake, hot = Math.max(b.front, 0.6 * wake, 0.75 * on), k = sweepMix * (0.38 + 0.6 * hot), C = SCENE_COLOR['checkup-running'];
        R += (C[0] - R) * k; G += (C[1] - G) * k; B += (C[2] - B) * k;
        const crest = sweepMix * b.front * 0.16; R += (1 - R) * crest; G += (1 - G) * crest; B += (1 - B) * crest;
        glow += sweepMix * (on * 0.8 + b.front * 1.5 + wake * 0.45); quiet += sweepMix * (1 - hot) * 0.4; up += sweepMix * (b.front * 4 + wake * 1.2 + on * 1.4 - (1 - hot) * 0.35); }
      if (noteMix > 0) {
        // s3 (Gate 0.1): her Projects lobe burns amber and breathes; the rest of her warms a little and steps back, so it stands out.
        const mine = c3 === noteCluster, k = noteMix * (mine ? 0.5 + 0.48 * noteLit : 0.2), C = SCENE_COLOR['handover-note']; R += (C[0] - R) * k; G += (C[1] - G) * k; B += (C[2] - B) * k;
        if (mine) { glow += noteMix * noteLit * 1.15; up += noteMix * noteLit * 3.2; } else { quiet += noteMix * 0.38; up -= noteMix * 0.35; }
      }
      if (dreamMix > 0) {
        // from the quiet camouflage, through the bands' colours while they surge, to the settled indigo as they draw back
        const wv = dreamWave([g.dir[i * 3]!, g.dir[i * 3 + 1]!, g.dir[i * 3 + 2]!], g.phase[i]!, this.waveT), hue = dreamHue(wv.hue), on = dream.surge * wv.lit, col = on * this.dream.chroma;
        const settled = dream.phase === 'camouflage' ? 0 : dream.phase === 'consolidation' ? 0.75 * (1 - Math.max(0, (dream.inPhase - 5) / 3)) : 0.75 * dream.surge;
        for (let a = 0; a < 3; a++) {
          const quiet = DREAM_CAMO[a]! + (DREAM_SETTLED[a]! - DREAM_CAMO[a]!) * settled, to = quiet + (hue[a]! - quiet) * Math.min(1, col * 1.15);
          if (a === 0) R += (to - R) * dreamMix; else if (a === 1) G += (to - G) * dreamMix; else B += (to - B) * dreamMix;
        }
        glow += dreamMix * on * 0.5;
      }
      let shine = 1;
      if (bars > 0 && this.barOf && this.barUp) {   // v6.8.8.14 s2: the beam climbs each bar as it crosses; what it has not reached stays lit, softer
        const li = barLight(this.barT, this.barOf[i]!, this.barUp[i]!, reduce), C = barColor(this.barOf[i]!), k = bars * 0.94, white = 0.42 * Math.max(0, li - 0.62), at = 0.5 + 0.8 * li;
        R += ((C[0] + (1 - C[0]) * white) * at - R) * k; G += ((C[1] + (1 - C[1]) * white) * at - G) * k; B += ((C[2] + (1 - C[2]) * white) * at - B) * k; shine = 1 - bars * (0.55 * (1 - li));
      }
      this.nodes.c[i * 3] = R; this.nodes.c[i * 3 + 1] = G; this.nodes.c[i * 3 + 2] = B;
      this.nodes.s[i] = (2 + 2.6 * dp + h * 2.4 + f2 * 6 + (i === this.hovered ? 5 : 0)) * boost * (this.opts.compact ? 0.8 : 1) * (1 + 1.3 * this.docMix + 4 * bars) * (1 + 0.7 * glow);
      this.lift[i] = up;
      this.nodes.a[i] = Math.min(1, (0.3 + 0.45 * dp + h * 0.4 + f2 + 0.6 * this.docMix + glow) * dim * (1 - quiet) * shine);   // s5 (Gate C): the word's glyphs at full light
    }
    /* v6.8.8.2 U3 (Ty, 11-25): what is waiting is part of the network, not a sticker on it. While something is open its
       neuron glows and grows, its pathways to its neighbours light up, and when its items change, signal travels out along
       them. v6.8.8.6 V2: two neurons (ideas, changes), each with its own colour, glow, pulse and count, on the big stage and
       in Mini TIA's orb (Ty chose A). Reduced motion: the glows hold steady and nothing pulses. Each publishes its place. */
    /* v6.8.8.11 s2 (Gate A, Ty 12-22): and one for each kind of background work while it runs, in its look's colour, growing with
       how far the work is. A previewed look lights its own neuron too, with no label (nothing is running). */
    const lit: Partial<Record<NodeKind, readonly [number, number, number]>> = {};
    const r = this.host.getBoundingClientRect();
    for (const kind of NODE_KINDS) {
      const k = this.openIdx[kind], st = k >= 0 ? openNodeState(kind) : null, C = NODE_COLOR[kind], shown = k >= 0 && bg === kind;
      if (!st || (st.count <= 0 && !shown)) { if (this.openRev[kind] !== -1) { clearOpenNode(kind); this.openRev[kind] = -1; } continue; }
      lit[kind] = C;
      if (st.count > 0 && st.rev !== this.openRev[kind]) {
        this.openRev[kind] = st.rev;
        if (!reduce) { this.fl[k] = 1; this.ripple(k); for (const nb of g.adj[k]) if (this.pulses.length < this.cfg.maxPulses) this.pulses.push({ a: k, b: nb, t: 0, sp: 1.5, hops: 5 }); this.kick(0.08); }
      }
      const glowOn = kind === 'thought' ? (st.busy && !reduce ? 0.8 + 0.2 * Math.sin(this.time * 4.2) : 0.85) : 0.85 + (reduce ? 0 : 0.15 * Math.sin(this.time * 2.6 + NODE_KINDS.indexOf(kind) * 1.7));   // s5: her thinking pulses while it arrives, then holds steady
      this.nodes.c.set([C[0] * glowOn, C[1] * glowOn, C[2] * glowOn], k * 3);
      // v6.8.8.6 2B (H2 item 2): in Mini's small orb the open neuron was drawn faint (0.55–1 opacity by depth, 0.7 size);
      // it is drawn at full strength now, to match her solid node.
      this.nodes.s[k] = (9 + 3 * this.depth[k] + this.fl[k] * 6 + 5 * (st.level ?? 0)) * (this.opts.compact ? 0.85 : 1); this.nodes.a[k] = 1;
      if (st.count > 0) { const at = this.calmAt(k); publishOpenNode(kind, r.left + at.x, r.top + at.y, at.front); }
    }
    this.web.visible = !(this.docMix > 0.97);   // v6.8.8.14 s2: unlit threads across a word or the bars still darkened what is behind Mini TIA
    const E = g.edges.length / 2;
    for (let k = 0; k < E; k++) {
      const ea = g.edges[k * 2], eb = g.edges[k * 2 + 1];
      for (let a = 0; a < 3; a++) { this.ePos[k * 6 + a] = this.dpos[ea * 3 + a]; this.ePos[k * 6 + 3 + a] = this.dpos[eb * 3 + a]; }
      const de = (this.depth[ea] + this.depth[eb]) / 2, he = (this.hl[ea] + this.hl[eb]) / 2, fe = this.fl[ea] + this.fl[eb], inten = Math.min(1.2, (0.05 + 0.15 * de) * (1 + he * 2.6 + fe * 2)) * (1 - this.docMix) * (1 - this.docMix) * dim * (1 + 1.6 * dreamMix * dream.surge + (this.opts.compact ? 2.4 * dreamMix * dream.camo : 0)) * Math.max(0.3, 1 + (this.lift[ea]! + this.lift[eb]!) / 2) * (1 - 0.5 * this.thinkMix);   // s5 (Gate A): the rest of her steps back while she thinks   // v6.8.8.11 s2: Mini's own mask drops faint light, so her sleeping web is drawn a little stronger there   /* s5 (Gate C): the word reads crisp: its pathways (drawn additively, so a thousand faint lines in one band add up) fade out while it holds */
      for (let a = 0; a < 3; a++) { this.eCol[k * 6 + a] = this.nodes.c[ea * 3 + a] * inten; this.eCol[k * 6 + 3 + a] = this.nodes.c[eb * 3 + a] * inten; }
      const hop = this.thinkMix > 0 ? this.thoughtPath.get(k) : undefined;
      if (hop !== undefined) {   // s5 (Gate A): the pathways to her thinking, brightest where a wave of light passes on its way home
        const f = Math.min(1, (hop - 1) / (THOUGHT_REACH - 1)), wave = reduce ? 0.5 : 0.5 + 0.5 * Math.cos(this.time * 5 + hop * 1.25), li = this.thinkMix * (0.55 + 1.0 * wave) * (0.45 + 0.55 * de);
        for (let a = 0; a < 3; a++) { const c = THOUGHT_NEAR[a]! + (THOUGHT_FAR[a]! - THOUGHT_NEAR[a]!) * f, keep = 1 - 0.8 * this.thinkMix; this.eCol[k * 6 + a] = this.eCol[k * 6 + a]! * keep + c * li; this.eCol[k * 6 + 3 + a] = this.eCol[k * 6 + 3 + a]! * keep + c * li; }
      }
      for (const kind of NODE_KINDS) { const C = lit[kind]; if (C && (ea === this.openIdx[kind] || eb === this.openIdx[kind])) { const pi = Math.max(0.45, inten * 2.4); for (let a = 0; a < 3; a++) { this.eCol[k * 6 + a] = C[a]! * pi; this.eCol[k * 6 + 3 + a] = C[a]! * pi * 0.6; } } }   // U3: its pathways
    }
    // Ambient pulses (rate rises with focus/handoff), hopping along edges.
    if (!reduce) {
      this.acc += dt; const rate = (this.handoff ? 0.04 : hi >= 0 ? 0.08 : 0.22) * (this.opts.compact ? 2.5 : 1) / Math.max(0.06, hush);
      while (this.acc > rate) { this.acc -= rate; this.spawn(1, false); }
    }
    for (let p = this.pulses.length - 1; p >= 0; p--) {
      const u = this.pulses[p]; u.t += dt * u.sp;
      if (u.t >= 1 && u.home) { u.a = u.b; const to = this.homeward(u.a, u.home); u.t = 0; u.hops--; if (to < 0) { this.fl[u.a] = Math.max(this.fl[u.a]!, 1); u.hops = 0; } else u.b = to; }
      else if (u.t >= 1) { u.a = u.b; const nb = g.adj[u.a]; let opts = hi >= 0 ? nb.filter(m => g.cluster[m] === hi) : nb; if (!opts.length) opts = nb; u.b = opts[Math.floor(Math.random() * opts.length)]; u.t = 0; u.hops--; }
      if (u.hops <= 0) this.pulses.splice(p, 1);
    }
    const pc = [hc[0] * 0.55 + 0.45, hc[1] * 0.55 + 0.45, hc[2] * 0.55 + 0.45];
    for (let p = 0; p < this.cfg.maxPulses; p++) {
      if (p < this.pulses.length) { const u = this.pulses[p]; for (let a = 0; a < 3; a++) this.pulse.p[p * 3 + a] = lerp(this.dpos[u.a * 3 + a], this.dpos[u.b * 3 + a], u.t); this.pulse.c.set(u.c ?? pc, p * 3); this.pulse.s[p] = u.s ?? 5.5; this.pulse.a[p] = (u.c ? 1 : 1 - 0.8 * dreamMix) * (1 - 0.9 * bars); }
      else this.pulse.a[p] = 0;
    }
    // Lightning arcs: jagged, re-rolled every frame so they crackle rather than slide.
    for (let a = this.arcs.length - 1; a >= 0; a--) { this.arcs[a].t += dt; if (this.arcs[a].t > this.arcs[a].life) this.arcs.splice(a, 1); }
    const SEG = this.cfg.arcSegments, ac = [hc[0] * 0.5 + 0.5, hc[1] * 0.5 + 0.5, hc[2] * 0.5 + 0.5], jam = (5 + 20 * VOL) * (1 + Math.min(1, e) * 0.6);
    for (let a = 0; a < this.cfg.maxArcs; a++) {
      const base = a * SEG * 6;
      if (a < this.arcs.length) {
        const ar = this.arcs[a];
        const S = ar.a < 0 ? [0, 0, 0] : [this.dpos[ar.a * 3], this.dpos[ar.a * 3 + 1], this.dpos[ar.a * 3 + 2]];
        const T = [this.dpos[ar.b * 3], this.dpos[ar.b * 3 + 1], this.dpos[ar.b * 3 + 2]];
        const inten = (1 - ar.t / ar.life) * (0.6 + 0.6 * Math.random()) * 1.4;
        let px = S[0], py = S[1], pz = S[2];
        for (let s = 1; s <= SEG; s++) {
          const ft = s / SEG, env = Math.sin(Math.PI * ft);
          const nx = lerp(S[0], T[0], ft) + (Math.random() - 0.5) * jam * env, ny = lerp(S[1], T[1], ft) + (Math.random() - 0.5) * jam * env, nz = lerp(S[2], T[2], ft) + (Math.random() - 0.5) * jam * env;
          const o = base + (s - 1) * 6;
          this.aPos[o] = px; this.aPos[o + 1] = py; this.aPos[o + 2] = pz; this.aPos[o + 3] = nx; this.aPos[o + 4] = ny; this.aPos[o + 5] = nz;
          for (let k = 0; k < 2; k++) { this.aCol[o + k * 3] = ac[0] * inten; this.aCol[o + k * 3 + 1] = ac[1] * inten; this.aCol[o + k * 3 + 2] = ac[2] * inten; }
          px = nx; py = ny; pz = nz;
        }
      } else this.aCol.fill(0, base, base + SEG * 6);
    }
    // Core, rings, dust.
    // v6.8.6 Gate C: the live microphone's red core belongs to listening only; deliberating, speaking, processing,
    // transcribing and interrupted show their own colour while the horizon's 12 o'clock marker says the mic is live.
    const st = this.runtime.state, listeningHot = this.runtime.micOn && (st === 'listening' || st === 'rest');
    const dreamCore = dreamMix > 0 ? dreamHue(this.waveT * -0.045 + 0.1) : null, coreLit = dream.surge * this.dream.chroma * 0.7;
    const rc = dreamCore && st === 'dreaming' ? DREAM_SETTLED.map((v, a) => v + (dreamCore[a]! - v) * coreLit) : st==='checkup-running'||st==='handover-note' ? SCENE_COLOR[st] : st==='document-edit' ? DOC_RGB : st==='remote-mobile' ? [0.34,0.68,1] : st==='scribing' ? [0.94,0.58,0.82] : st==='deliberating' ? [0.28,0.66,1] : listeningHot ? [1,0.04,0.09] : this.runtime.speaking ? [1,0.72,0.2] : this.runtime.state==='processing' ? [0.75,0.4,1] : this.runtime.state==='transcribing' ? [0.2,1,0.85] : this.runtime.state==='interrupted' ? [1,0.48,0.15] : this.runtime.state==='error' ? [0.4,0.42,0.48] : hc;
    // Deliberating: a slow orbit and a slow, deep swell instead of speech's quick pulse (a bridge line may be playing).
    const deliberating = st === 'deliberating';
    const speechPulse=reduce ? 0 : deliberating ? 0.07*Math.sin(this.time*1.3) : this.runtime.speaking ? 0.12*Math.sin(this.time*8) : 0;
    this.core.scale.setScalar((1 + speechPulse + 0.06 * Math.sin(this.time * 4) * (reduce ? 0 : 1) + Math.min(1.6, e) * 0.22 + this.charge * 0.3 + 0.16 * noteBeat + 0.1 * bandCore) * (1 - 0.9 * this.docMix) * (1 - 0.95 * bars));   // s5 (Gate C): the core steps back behind the word
    const spin = reduce ? 0 : deliberating ? 0.4 : 1 - 0.7 * dreamMix;   // v6.8.8.11 s2: she turns slowly while she dreams
    this.icoA.rotation.x += dt * (0.3 + e * 2.2) * spin; this.icoA.rotation.y += dt * (0.2 + e * 1.5) * spin;
    this.icoB.rotation.x -= dt * (0.5 + e * 3) * spin; this.icoB.rotation.z += dt * (0.4 + e * 2) * spin;
    (this.icoA.material as THREE.LineBasicMaterial).color.setRGB(rc[0] * 0.7, rc[1] * 0.7, rc[2] * 0.7);
    (this.icoB.material as THREE.LineBasicMaterial).color.setRGB(rc[0], rc[1], rc[2]);
    (this.icoA.material as THREE.LineBasicMaterial).opacity = (0.35 + Math.min(0.5, e * 0.3)) * dim; (this.icoB.material as THREE.LineBasicMaterial).opacity = 0.55 * dim * (1 - 0.9 * bars);
    this.glow.c.set(listeningHot ? rc : [rc[0] * 0.7 + 0.3, rc[1] * 0.7 + 0.3, rc[2] * 0.7 + 0.3], 0);
    this.glow.s[0] = (40 + Math.min(1.6, e) * 45 + Math.sin(this.time * 6) * 4 * spin) * (1 - 0.6 * this.docMix) * (1 + 0.6 * noteBeat + 0.35 * bandCore); this.glow.a[0] = Math.min(1, (0.55 + Math.min(0.45, e * 0.3) + 0.3 * noteBeat + 0.3 * bandCore) * dim) * (1 - 0.92 * bars);
    // v6.8.8.11 s3 (Gate 0.1): the rings carry the look's own colour while a note is written or a check-up runs.
    const ringTo = noteMix >= sweepMix ? SCENE_COLOR['handover-note'] : SCENE_COLOR['checkup-running'], ringMix = 0.8 * Math.max(noteMix, sweepMix), rgc = ringMix > 0 ? hc.map((v, a) => v + (ringTo[a]! - v) * ringMix) : hc;
    for (const rg of this.rings) {
      rg.m.rotation.z += dt * rg.spin * (1 + e * 3 + this.charge * 6) * spin;
      const br = (0.35 + Math.min(0.6, e * 0.35) + (!reduce && Math.random() < e * VOL * 0.08 * hush ? 0.4 : 0)) * dim * (1 + 0.6 * noteBeat + 0.5 * bandCore);
      (rg.m.material as THREE.LineBasicMaterial).color.setRGB(rgc[0]! * br, rgc[1]! * br, rgc[2]! * br);
    }
    if (this.dust) { this.dustG.rotation.y += dt * (0.02 + e * 0.05) * spin; this.dustG.rotation.x += dt * 0.008 * spin; }
    for (let s = this.shocks.length - 1; s >= 0; s--) {
      const sk = this.shocks[s]; sk.t += dt; const k = sk.t / sk.dur;
      if (k >= 1) { this.scene.remove(sk.m); (sk.m.material as THREE.Material).dispose(); this.shocks.splice(s, 1); continue; }
      sk.m.scale.setScalar(lerp(sk.r0, sk.r1, 1 - Math.pow(1 - k, 3))); (sk.m.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.85;
    }
    this.dirtyBuf(this.nodes); this.dirtyBuf(this.pulse); this.dirtyBuf(this.glow);
    for (const geo of [this.eGeo, this.aGeo]) for (const k in geo.attributes) (geo.attributes[k] as THREE.BufferAttribute).needsUpdate = true;
    if (this.bloom) this.bloom.strength = (0.8 + Math.min(1.6, e) * 0.75 * (0.4 + VOL) + this.charge * 0.6) * (this.opts.compact ? 0.7 : 1)
      * (1 - dreamMix * (DREAM_BLOOM_LESS + (1 - DREAM_BLOOM_LESS) * 0.9 * this.dream.fade * dream.camo))
      * (1 - WORK_BLOOM_LESS * Math.max(noteMix, sweepMix, 0.8 * this.thinkMix));   // v6.8.8.11 s2: the bloom lifts the whole stage to a pale field; she dreams in the dark
    if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera);
    if (this.broken) return;
    this.frames++; if (this.frames === 1) this.opts.onFirstFrame?.();
    // Stats + adaptive quality.
    this.fpsFrames++; this.fpsT += dt; if (this.fpsT >= 0.5) { this.fps = this.fpsFrames / this.fpsT; this.fpsFrames = 0; this.fpsT = 0; }
    /* Load signal = the interval between CONSECUTIVE frames (it includes GPU time), clamped.
       A gap longer than 250 ms is a pause, resume, tab switch or one-off stall — not load —
       so it is never sampled; otherwise returning to TAI would permanently drop its tier. */
    const interval = Math.max(elapsed, performance.now() - t0);
    if (this.opts.adaptive !== false && !reduce && !this.opts.compact && interval <= 250 && this.frameBudget.sample(Math.min(interval, 100))) {
      const lower = nextLowerQuality(this.quality); if (lower) this.setQuality(lower,'adaptive');
    }
  };

  private targetHl(i: number): number {
    const c3 = this.g.cluster[i], hi = this.highlight();
    let tgt = 0;
    if (this.deliberate.length && this.deliberate.includes(c3)) tgt = this.opts.reducedMotion ? 0.6 : Math.max(0, Math.sin(this.time * 11 + c3 * 2.1)) * 0.9;
    else if (hi >= 0 && c3 === hi) tgt = 1;
    if (this.hovered >= 0 && (i === this.hovered || this.g.adj[this.hovered].includes(i))) tgt = Math.max(tgt, i === this.hovered ? 1 : 0.75);
    return tgt;
  }
}
