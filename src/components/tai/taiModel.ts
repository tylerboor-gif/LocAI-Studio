/**
 * v6.8.1 §25 — TAI Companion: the PURE model behind the visualization.
 *
 * Everything here is deterministic and renderer-free so it can be proven
 * without WebGL: the seeded network graph, the cluster language, the energy
 * model, quality tiers and the mapping from Test Lab events to visual
 * reactions. `taiScene.ts` only draws what this file decides.
 *
 * ⚠️ HONESTY. This is a product visualization language for TAI, ported from the
 * owner-approved Opus v3 "volatile neural core" concept. Its nodes, clusters and
 * pulses are NOT literal neural activations, hidden model cognition, or a live
 * picture of any model's internals. Clusters are LocAI destinations; motion is
 * driven only by real Test Lab events and by the owner's direct interaction.
 */

export type TaiClusterId = 'interact' | 'generate' | 'projects' | 'collaborate' | 'hub';

export interface TaiCluster {
  id: TaiClusterId;
  label: string;
  /** Linear RGB 0..1, tuned for additive blending on the dark stage. */
  color: readonly [number, number, number];
  roles: readonly [string, string, string];
  /** Unit direction of the cluster's seed on the sphere. */
  seed: readonly [number, number, number];
}

/** The five TAI clusters. The Roundtable is the "collaborate" lobe. */
export const TAI_CLUSTERS: readonly TaiCluster[] = [
  { id: 'interact', label: 'Interact', color: [0.3, 0.95, 0.85], roles: ['chat', 'tools', 'search'], seed: [1, 0.3, 0] },
  { id: 'generate', label: 'Generate', color: [1, 0.4, 0.72], roles: ['image', 'video', 'edit'], seed: [-0.3, 0.8, 0.5] },
  { id: 'projects', label: 'Projects', color: [0.35, 0.62, 1], roles: ['sources', 'memory', 'files'], seed: [-0.8, -0.2, 0.6] },
  { id: 'collaborate', label: 'Roundtable', color: [0.68, 0.52, 1], roles: ['panelist', 'judge', 'reconciler'], seed: [0.1, -0.8, -0.6] },
  { id: 'hub', label: 'Hub', color: [1, 0.72, 0.12], roles: ['lead', 'implementer', 'reviewer'], seed: [0.5, 0.1, -0.9] },
];
export const TAI_BASE_COLOR: readonly [number, number, number] = [0.42, 0.62, 1];

export type HandsPresence = 'preparing' | 'observing' | 'planning' | 'acting' | 'verifying' | 'completed' | 'awaiting owner approval' | 'owner takeover' | 'paused/stopped' | 'uncertain' | 'failed' | 'unavailable';
/** s10 (H7): her hands' look over the stage (a caret while she types, a ring while she presses, "Yours" once he took over).
 *  v6.8.8.10 s5: kept here (a pure model module) so the previewer and the stage read one type without importing the stage. */
export interface HandsActionLook { act: 'type' | 'press'; app: string; state: 'acting' | 'yours'; control?: string }
export interface TaiRuntimeVisual {micOn:boolean;speaking:boolean;state:'rest'|'listening'|'transcribing'|'processing'|'deliberating'|'speaking'|'interrupted'|'error'|'scribing'|/** v6.8.8.10 s5 (Gate C): a document tool is running */'document-edit'|/** v6.8.8.14 s2 (Gate 0.4): she is on a turn from his iPhone (remote/remotePresence.ts): her web as signal bars */'remote-mobile'|/** v6.8.8.11 s2 (Gate A): her background work (backgroundLook.ts), never over anything live */'dreaming'|'checkup-running'|'handover-note';fixture:boolean;
 /** v6.8.6 — a cloud lane or owner shortcut is running for the active reply (real heartbeats), or just failed. */
 escalation?:{lane:'apple-cloud'|'macgpt'|'shortcut';shortcut:string;elapsedMs:number;failed?:string}}
/** One projection for Apple/Grok and full/mini. Neither permission nor model intent means audio is active.
 *  v6.8.6: `deliberating` while the active reply's cloud lane (or owner shortcut) is running, from its heartbeats; it
 *  outranks a short bridge line being spoken. A lane that failed shows `error` with its reason until the fallback
 *  answer starts playing (or, typed, until it completes). */
export function taiRuntimeVisual(s?:import('../../utils/tai/sessionProtocol').TaiSessionV1):TaiRuntimeVisual {
 const fixture=s?.mode==='fixture';const live=!!s&&!['idle','stopped','error'].includes(s.state);
 const micOn=live&&!fixture&&s?.mode!=='text'&&s?.captureActive===true;
 const playback=s?.turns.find(t=>t.role==='assistant'&&t.responseId===s.playbackResponseId);
 /* v6.8.6.4 Gate 4: a barge-in that is only *detected* marks the reply `interrupted` before the audio has stopped.
  *  The playback id is cleared only by playback.ended / response.cancelled, so while it is still set that audio is
  *  still audible and TIA is still speaking. Queued or generated text never counts (v6.8.6.3 rule kept). */
 const speaking=live&&!fixture&&!!s?.playbackResponseId&&playback?.role==='assistant'&&(playback.delivery==='playing'||(playback.delivery==='interrupted'&&playback.playbackStartedAt!=null));
 const reply=live&&s?.activeResponseId?s.turns.find((t):t is import('../../utils/tai/sessionProtocol').TaiAssistantTurnV1=>t.role==='assistant'&&t.responseId===s.activeResponseId):undefined;
 const cloud=reply?.route?.cloud;
 const deliberating=cloud?.state==='running';
 const cloudFailed=cloud?.state==='failed'&&!speaking&&reply?.delivery==='generated';
 const state=s?.state==='error'?'error':deliberating?'deliberating':speaking?'speaking':cloudFailed?'error':s?.state==='interrupted'?'interrupted':s?.state==='transcribing'?'transcribing':s&&['deciding','responding','connecting','recovering','requesting-permission'].includes(s.state)?'processing':micOn?'listening':'rest';
 const escalation=cloud&&(deliberating||cloudFailed)?{lane:cloud.lane,shortcut:cloud.shortcut,elapsedMs:cloud.elapsedMs??0,...(cloudFailed?{failed:cloud.reason??'The cloud request failed'}:{})}:undefined;
 return {micOn,speaking,state,fixture,...(escalation?{escalation}:{})};
}
/** v6.8.6.1 Gate D — TIA is taking minutes (scribe mode holds the microphone). Scribing replaces rest, listening,
 *  transcribing and processing; speaking a status line, deliberating and errors keep their own look. The microphone is
 *  live (LocAI Voice captures for the minutes), so the hot-mic marker shows. Presentation only. */
export function withScribing(r:TaiRuntimeVisual,scribing:boolean):TaiRuntimeVisual{
 if(!scribing||r.state==='error'||r.state==='deliberating'||r.state==='speaking'||r.state==='interrupted')return r;
 return {...r,state:'scribing',micOn:true};
}
/** v6.8.6 — the composer footer's words for a running lane: "Thinking harder (Apple's private cloud) · 14s" (v6.8.7.3 D1), "Asking MacGPT · 9s",
 *  "Running Morning Brief · 6s"; and for one that failed, its reason. Elapsed time comes from heartbeats. */
export function escalationLabel(e:NonNullable<TaiRuntimeVisual['escalation']>):string{
 if(e.failed)return e.failed;
 const secs=`${Math.max(0,Math.round(e.elapsedMs/1000))}s`;
 return e.lane==='apple-cloud'?`Thinking harder (Apple’s private cloud) · ${secs}`:e.lane==='macgpt'?`Asking MacGPT · ${secs}`:`Running ${e.shortcut} · ${secs}`;
}

/** Which cluster a LocAI destination lights. Gallery/Accounts are not routing lobes. */
export function clusterForDestination(destination: string | undefined): TaiClusterId | null {
  switch (destination) {
    case 'interact': return 'interact';
    case 'generate': return 'generate';
    case 'projects': return 'projects';
    case 'roundtable': return 'collaborate';
    case 'hub': return 'hub';
    default: return null;
  }
}
export const clusterIndex = (id: TaiClusterId) => TAI_CLUSTERS.findIndex(c => c.id === id);

// ── Seeded graph ────────────────────────────────────────────────────────────

/* ── v6.8.8.6 Gate V (V2): the second neuron, for changes ─────────────────────────────────────────────────────────────
 * Ty, 12-02: its place "should be randomized… just not right next to the existing neuron". The ideas neuron stays where it
 * is (upper right, towards the front). The changes neuron is a node with edges at least three hops from it: not it, not a
 * neighbour, not two hops away. Which one is chosen once per page load as a direction (taiScene.ts), and each build of the
 * network (a quality change makes a new one) takes the eligible node nearest that direction, so it keeps its place. */
export const CHANGES_MIN_HOPS = 3;
/** The nodes the changes neuron may be: with edges, and at least CHANGES_MIN_HOPS from the ideas neuron (or with no path
 *  to it). Pure. */
export function changesCandidates(g: Pick<TaiGraph, 'n' | 'adj'>, ideaIdx: number): number[] {
  const d = ideaIdx >= 0 ? hopDistances(g as TaiGraph, ideaIdx) : new Int16Array(g.n).fill(-1), out: number[] = [];
  for (let i = 0; i < g.n; i++) if (i !== ideaIdx && g.adj[i]!.length && (d[i] === -1 || d[i]! >= CHANGES_MIN_HOPS)) out.push(i);
  return out;
}
/** Of the candidates, the one whose direction from the centre is nearest `towards` (any length). -1 when none. Pure. */
export function pickChangesNode(g: Pick<TaiGraph, 'n' | 'pos' | 'adj'>, ideaIdx: number, towards: readonly [number, number, number]): number {
  let best = -1, bd = -Infinity;
  for (const i of changesCandidates(g, ideaIdx)) {
    const x = g.pos[i * 3]!, y = g.pos[i * 3 + 1]!, z = g.pos[i * 3 + 2]!, l = Math.hypot(x, y, z) || 1;
    const dot = (x * towards[0] + y * towards[1] + z * towards[2]) / l;
    if (dot > bd) { bd = dot; best = i; }
  }
  return best;
}

/* ── v6.8.8.11 s2 (Gate A): the background work's neurons ─────────────────────────────────────────────────────────────── */
/** The hops a background neuron keeps from every other marked neuron. */
export const BACKGROUND_MIN_HOPS = 2;
/** A real neuron in `cluster` for a kind of background work: with pathways, at least BACKGROUND_MIN_HOPS from every node in
 *  `taken`, and of those the one nearest the cluster's middle, so it keeps its region at every quality. When the cluster has
 *  none that far, the farthest untaken one. -1 when the cluster has no node to give. Pure. */
export function pickBackgroundNode(g: TaiGraph, cluster: number, taken: readonly number[]): number {
  const far = new Int16Array(g.n).fill(32767), C = g.centroid[cluster]!;
  for (const t of taken) if (t >= 0) { const d = hopDistances(g, t); for (let i = 0; i < g.n; i++) if (d[i]! >= 0) far[i] = Math.min(far[i]!, d[i]!); }
  let best = -1, bk = -Infinity;
  for (let i = 0; i < g.n; i++) {
    if (g.cluster[i] !== cluster || !g.adj[i]!.length || far[i] === 0) continue;
    const near = g.dir[i * 3]! * C[0] + g.dir[i * 3 + 1]! * C[1] + g.dir[i * 3 + 2]! * C[2], key = Math.min(far[i]!, BACKGROUND_MIN_HOPS) * 10 + near;
    if (key > bk) { bk = key; best = i; }
  }
  return best;
}

/** mulberry32 — small, fast, deterministic. Same seed → same network on every load. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface TaiGraph {
  n: number;
  /** Rest positions, xyz interleaved. */
  pos: Float32Array;
  /** Unit outward directions, xyz interleaved (wobble axis). */
  dir: Float32Array;
  /** Per-node wobble phase. */
  phase: Float32Array;
  cluster: Uint8Array;
  role: string[];
  adj: number[][];
  /** Undirected edges, pairs interleaved. */
  edges: Uint16Array;
  /** Unit centroid per cluster (used to face a cluster toward the viewer). */
  centroid: Array<[number, number, number]>;
}

/**
 * Fibonacci shell with seeded radial jitter, nearest-seed clustering and
 * 3-nearest-neighbour edges — the Opus v3 topology, made deterministic.
 */
export function buildTaiGraph(n: number, radius = 130, seed = 0x7a1): TaiGraph {
  const rand = seededRandom(seed);
  const pos = new Float32Array(n * 3), dir = new Float32Array(n * 3), phase = new Float32Array(n);
  const cluster = new Uint8Array(n), role: string[] = [], adj: number[][] = [];
  const seeds = TAI_CLUSTERS.map(c => { const l = Math.hypot(...c.seed); return c.seed.map(v => v / l) as [number, number, number]; });
  for (let i = 0; i < n; i++) {
    const y = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - y * y), th = i * 2.399963, jr = 1 + (rand() - 0.5) * 0.12;
    const x = Math.cos(th) * r * 1.1, yy = y * 0.94, z = Math.sin(th) * r * 1.1;
    const l = Math.hypot(x, yy, z);
    pos.set([x * radius * jr, yy * radius * jr, z * radius * jr], i * 3);
    dir.set([x / l, yy / l, z / l], i * 3);
    phase[i] = rand() * Math.PI * 2;
    let best = 0, bd = -2;
    for (let c = 0; c < seeds.length; c++) {
      const d = (x / l) * seeds[c][0] + (yy / l) * seeds[c][1] + (z / l) * seeds[c][2];
      if (d > bd) { bd = d; best = c; }
    }
    cluster[i] = best;
    role.push(TAI_CLUSTERS[best].roles[i % 3]);
    adj.push([]);
  }
  const seen = new Set<number>(), edgeList: number[] = [];
  for (let i = 0; i < n; i++) {
    const ds: Array<[number, number]> = [];
    for (let j = 0; j < n; j++) if (j !== i) {
      const dx = pos[i * 3] - pos[j * 3], dy = pos[i * 3 + 1] - pos[j * 3 + 1], dz = pos[i * 3 + 2] - pos[j * 3 + 2];
      ds.push([dx * dx + dy * dy + dz * dz, j]);
    }
    ds.sort((a, b) => a[0] - b[0]);
    for (let q = 0; q < 3; q++) {
      const j = ds[q][1], key = i < j ? i * n + j : j * n + i;
      if (!seen.has(key)) { seen.add(key); edgeList.push(i, j); adj[i].push(j); adj[j].push(i); }
    }
  }
  const centroid = TAI_CLUSTERS.map((_, c) => {
    let x = 0, yy = 0, z = 0;
    for (let i = 0; i < n; i++) if (cluster[i] === c) { x += pos[i * 3]; yy += pos[i * 3 + 1]; z += pos[i * 3 + 2]; }
    const l = Math.hypot(x, yy, z) || 1;
    return [x / l, yy / l, z / l] as [number, number, number];
  });
  return { n, pos, dir, phase, cluster, role, adj, edges: Uint16Array.from(edgeList), centroid };
}

/** Breadth-first hop distance from one node — drives ripple wavefronts. */
export function hopDistances(g: TaiGraph, source: number): Int16Array {
  const d = new Int16Array(g.n).fill(-1), q = [source];
  d[source] = 0;
  for (let h = 0; h < q.length; h++) {
    const u = q[h];
    for (const w of g.adj[u]) if (d[w] < 0) { d[w] = d[u] + 1; q.push(w); }
  }
  return d;
}

// ── Quality tiers ───────────────────────────────────────────────────────────

export type TaiQuality = 'high' | 'balanced' | 'low';
export interface TaiQualityConfig {
  nodes: number;
  dust: number;
  maxPulses: number;
  maxArcs: number;
  arcSegments: number;
  bloom: boolean;
  /** Bloom render-target scale (fraction of canvas resolution). */
  bloomScale: number;
  maxPixelRatio: number;
  rings: boolean;
}
export const TAI_QUALITY: Record<TaiQuality, TaiQualityConfig> = {
  high: { nodes: 240, dust: 900, maxPulses: 120, maxArcs: 36, arcSegments: 10, bloom: true, bloomScale: 1, maxPixelRatio: 2, rings: true },
  balanced: { nodes: 180, dust: 500, maxPulses: 80, maxArcs: 20, arcSegments: 8, bloom: true, bloomScale: 0.5, maxPixelRatio: 1.5, rings: true },
  low: { nodes: 130, dust: 0, maxPulses: 40, maxArcs: 8, arcSegments: 6, bloom: false, bloomScale: 0, maxPixelRatio: 1, rings: false },
};
export const nextLowerQuality = (q: TaiQuality): TaiQuality | null => q === 'high' ? 'balanced' : q === 'balanced' ? 'low' : null;

/**
 * Adaptive quality governor for the RENDERER (no relation to the Intelligence
 * Governor). Steps down one tier after a sustained run of slow frames; never
 * steps up automatically, so the owner never sees it oscillate.
 */
export class FrameBudget {
  private slow = 0;
  constructor(private readonly budgetMs = 22, private readonly sustainMs = 2000) {}
  /** Returns true when the tier should drop. */
  sample(frameMs: number): boolean {
    if (frameMs > this.budgetMs) this.slow += frameMs; else this.slow = Math.max(0, this.slow - frameMs * 0.5);
    if (this.slow >= this.sustainMs) { this.slow = 0; return true; }
    return false;
  }
}

// ── Events and energy ───────────────────────────────────────────────────────

/** Visual reactions. Each one is caused by a real Test Lab event or by direct owner interaction. */
export type TaiReaction =
  | { kind: 'focus'; cluster: TaiClusterId | null }
  | { kind: 'handoff'; cluster: TaiClusterId }
  | { kind: 'deliberate'; clusters: TaiClusterId[] }
  | { kind: 'settle'; cluster: TaiClusterId | null; ok: boolean }
  | { kind: 'pulse'; cluster: TaiClusterId | null; strength: number };

export interface TaiEnergyState {
  focused: boolean;
  deliberating: boolean;
  handoffCharge: number;
  compact: boolean;
}

/**
 * Where energy wants to settle. Energy is the one scalar that drives bloom,
 * arc rate, wobble and ring speed, so it must mean something: it rises only
 * with real activity and decays to a quiet drift at rest (Opus's own caution).
 */
export function energyTarget(s: TaiEnergyState): number {
  const base = 0.08 + (s.focused ? 0.15 : 0) + (s.deliberating ? 0.6 : 0) + s.handoffCharge * 1.4;
  return s.compact ? Math.min(base, 0.5) : base;
}
export const ENERGY_MAX = 2.2;

export function easeInOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}
