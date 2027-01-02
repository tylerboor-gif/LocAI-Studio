import type { HandsPresence, HandsActionLook } from './taiModel';
import { replyInProgress } from './sessionPresentation';
import { hybridModeName } from '../../utils/tai/sessionProtocol';
import { CapabilitySwitch } from '../CapabilitySwitch';
import { Card, DetailPill, IconButton, Segmented, Select, SettingRow, Surface } from '../ui';
import { StageReadoutDrawer } from './StageReadoutDrawer';   // v6.8.8.10 s5 (Gate A)
import { VISUAL_PREVIEW_STATES, previewLook, chooseVisualPreview, playVisualPreview, stopVisualPreview, previewYieldsTo, visualPreviewPlaying, visualPreviewChosen, subscribeVisualPreview, visualPreviewRevision, type VisualPreviewId } from './visualPreview';   // v6.8.8.10 s5 (A4)
import { ResearchPill } from './ResearchPill';   // v6.8.8.12 s2B (0.3)
import { BACKGROUND_LABEL, isBackgroundLook, type BackgroundLook } from './backgroundLook';   // v6.8.8.11 s2 (Gate A)
import { deskPresence, deskPresenceStage } from '../../utils/tai/senses/deskPresence';
/**
 * v6.8.1 §25 — TEST LAB EXPERIMENT #3: TAI COMPANION.
 *
 * One persistent canvas host, three places to live:
 *   full       → inside the experiment panel (the default experiment view)
 *   minimized  → a floating orb docked in the corner, still live
 *   closed     → renderer disposed; the panel offers "Wake TAI"
 *
 * The host element is created once and MOVED between those containers (a FLIP
 * transition animates the move), so rotation, energy and quality carry over and
 * WebGL is never re-initialised between modes — the Opus "single canvas, layout
 * states" principle.
 *
 * v6.8.5.3 Gate A: the one instance is mounted by the app-shell TAI host
 * (TaiAppHost), so it persists across every route. The full stage renders into
 * Test Lab (`stageHost`) only while Test Lab is visible; everywhere else TAI is
 * the Mini. It can only change its own presentation; it has no navigation,
 * send, spend or selection authority.
 */
import { createPortal } from 'react-dom';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import type * as THREE from 'three';
import { subscribeTestLabEvents, recentTestLabEvents, type StampedTestLabEvent, type TestLabEvent } from '../../utils/testLab/events';
import { TAI_CLUSTERS, buildTaiGraph, clusterForDestination, taiRuntimeVisual, withScribing, type TaiQuality, type TaiReaction } from './taiModel';
import type { TaiScene, TaiStats, TaiHover } from './taiScene';
import { TaiImageDrop, type TaiImageDropProps } from './TaiImageDrop';
import { MiniBrief, MiniConversation, MiniPreview, useFreshPreview, useMiniConversation } from './TaiMiniConversation';
import { OPEN_MINI_COMPOSER, setMiniConversationOpen } from './deliveryBus';
import { useTaiConversationParts, type TaiConversationProps } from './TaiConversation';
import { dockStands, miniStackPlace, paneEdges, useComposerClearance, useStagePlan, type MiniStackPlace } from './stageLayout';
import { horizon, HORIZON_DEFAULTS, lookMorph, sameAppearance, sanitizeTaiAppearance, type HorizonSettings, type HorizonVisionKind, type HorizonVisionStage, type TaiAppearance, type TaiQualityChoice } from './horizon/horizonBus';
import { useTaiHorizon } from './horizon/useTaiHorizon';
import { firstLight, noteCalmMotion, subscribeFirstLight } from '../../utils/firstLight';
import { useTaiDock, type TaiDockMover } from './useTaiDock';
import { remotePresence, subscribeRemotePresence } from '../../utils/tai/remote/remotePresence';   // v6.8.8.14 s2 (Gate 0.4)

/** v6.8.8.3 Gate B: the "expanded" overlay is retired; Mini's expand opens TIA › Companion instead. */
export type TaiMode = 'full' | 'minimized' | 'closed';
export type { TaiQualityChoice, TaiAppearance } from './horizon/horizonBus';

/** Session-scoped presentation memory so leaving and re-entering Test Lab keeps the owner's mode. */
const session: { mode: TaiMode; quality: TaiQualityChoice; volatility: number; calm: boolean; horizon: HorizonSettings } = { mode: 'full', quality: 'auto', volatility: 0.55, calm: false, horizon: { ...HORIZON_DEFAULTS } };
/** v6.8.5.1 #57 — the saved look already applied in this page load (keyed by its save time), so a remount keeps the
 *  owner's unsaved live adjustments instead of snapping back to the file. */
let restoredFrom: string | null = null;
/* v6.8.5.1 #57 — the look (quality choice, volatility, Calm motion, horizon) is one small external store over `session`:
   the owner's controls and a restored save both write it, and the one companion (mini or full) reads one snapshot. */
const lookListeners = new Set<() => void>();
/** The look a fresh start has before anything is saved. */
const DEFAULT_LOOK: TaiAppearance = { quality: 'auto', volatility: 0.55, calm: false, horizon: { ...HORIZON_DEFAULTS } };
/** v6.8.8.11 s2 (Gate A): what a saved look comes back as after a restart: a setting the file does not hold (one added since it
 *  was saved, as the Dreaming sliders) is its default. Before, it took the value on screen, so an unsaved change to it read "Saved". */
const savedLookOf = (raw: unknown): TaiAppearance => sanitizeTaiAppearance(raw, DEFAULT_LOOK);
let lookSnapshot: TaiAppearance = { quality: session.quality, volatility: session.volatility, calm: session.calm, horizon: session.horizon };
function setSessionLook(p: Partial<TaiAppearance>): void {
  Object.assign(session, p);
  lookSnapshot = { quality: session.quality, volatility: session.volatility, calm: session.calm, horizon: session.horizon };
  noteCalmMotion(session.calm);   // v6.9 s4: First Light does not play by itself while Calm motion is on
  for (const f of lookListeners) f();
}
const subscribeLook = (f: () => void) => { lookListeners.add(f); return () => { lookListeners.delete(f); }; };
const getLook = () => lookSnapshot;
/** Tests only. */
export function __resetTaiSessionForTests(): void { session.mode = 'full'; setSessionLook({ quality: 'auto', volatility: 0.55, calm: false, horizon: { ...HORIZON_DEFAULTS } }); restoredFrom = null; }


interface ReactionLogEntry { id: number; at: number; cause: string; effect: string; source: 'event' | 'rehearsal' | 'missed' }

/** Map one Test Lab fact to one visual reaction, with a human-readable cause. */
export function reactionForEvent(e: TestLabEvent): { reaction: TaiReaction; cause: string; effect: string } | null {
  switch (e.type) {
    case 'composer.route-resolved': {
      const c = clusterForDestination(e.destination);
      return { reaction: { kind: 'focus', cluster: c }, cause: `Universal Composer resolved ${e.label}`, effect: c ? `${TAI_CLUSTERS.find(x => x.id === c)!.label} cluster lit` : 'No routing cluster; net returned to rest' };
    }
    case 'composer.route-cleared': return { reaction: { kind: 'focus', cluster: null }, cause: 'Universal Composer cleared', effect: 'Net returned to rest' };
    case 'composer.route-opened': {
      const c = clusterForDestination(e.destination);
      return c ? { reaction: { kind: 'handoff', cluster: c }, cause: `Universal Composer opened ${e.label}`, effect: 'Handoff toward the destination' } : { reaction: { kind: 'pulse', cluster: null, strength: 1 }, cause: `Universal Composer opened ${e.label}`, effect: 'Pulse' };
    }
    case 'experiment.changed': return { reaction: { kind: 'pulse', cluster: null, strength: 0.6 }, cause: `Experiment changed to ${e.name}`, effect: 'Brief pulse' };
    case 'radial.provider-highlighted': return { reaction: { kind: 'pulse', cluster: 'generate', strength: 0.8 }, cause: `Radial Send To highlighted ${e.provider}`, effect: 'Generate cluster pulse' };
    case 'radial.source-selected': return { reaction: { kind: 'pulse', cluster: 'generate', strength: 0.5 }, cause: `Radial rehearsal: source image selected (${e.origin === 'gallery' ? 'Gallery copy' : 'local file'})`, effect: 'Generate cluster brightened' };
    case 'radial.route-considered': return { reaction: { kind: 'focus', cluster: 'generate' }, cause: `Radial rehearsal: considering ${e.route} (${e.provider})${e.available ? '' : ' — unavailable'}`, effect: 'Generate cluster in focus' };
    case 'radial.slot-chosen': return { reaction: { kind: 'pulse', cluster: 'generate', strength: 0.6 }, cause: `Radial rehearsal: placement ${e.slot} chosen for ${e.route}`, effect: 'Brief pulse' };
    case 'radial.selection-blocked': return { reaction: { kind: 'settle', cluster: null, ok: false }, cause: `Radial rehearsal: ${e.route} blocked — ${e.reason}`, effect: 'Net settled (blocked)' };
    case 'radial.simulated-transfer': return { reaction: { kind: 'pulse', cluster: 'generate', strength: 1 }, cause: `Radial rehearsal: simulated transfer to ${e.route}${e.slot ? ` · ${e.slot}` : ''} (nothing sent)`, effect: 'Handoff pulse (rehearsal)' };
    case 'radial.cleared': return { reaction: { kind: 'focus', cluster: null }, cause: 'Radial rehearsal cleared', effect: 'Net returned to rest' };
    case 'radial.error': return { reaction: { kind: 'settle', cluster: null, ok: false }, cause: `Radial rehearsal error: ${e.reason}`, effect: 'Net settled (error)' };
    case 'governor.audition-started': return { reaction: { kind: 'deliberate', clusters: TAI_CLUSTERS.map(c => c.id) }, cause: `Decision Lab audition started (${e.cases} case${e.cases === 1 ? '' : 's'})`, effect: 'Clusters flicker while the audition runs' };
    case 'governor.audition-completed': return { reaction: { kind: 'settle', cluster: null, ok: e.ok }, cause: `Decision Lab audition ${e.ok ? 'completed' : 'ended with an error'}`, effect: e.ok ? 'Settling shockwave' : 'Muted settle' };
    /* v6.8.3 — Live Session facts. Fixture facts are labelled rehearsal; per-word partials and spend
       ticks change state elsewhere but are not logged as reactions (they would drown the log). */
    case 'voice.session-state': {
      const who = `${voiceLabel(e)} session`;
      if (e.state === 'listening') return { reaction: { kind: 'pulse', cluster: 'interact', strength: 0.4 }, cause: `${who}: listening`, effect: 'Interact cluster attentive' };
      if (e.state === 'deciding' || e.state === 'responding' || e.state === 'recovering') return { reaction: { kind: 'deliberate', clusters: ['interact'] }, cause: `${who}: ${e.state}`, effect: 'Interact cluster deliberating' };
      if (e.state === 'speaking') return { reaction: { kind: 'focus', cluster: 'interact' }, cause: `${who}: speaking`, effect: 'Interact cluster lit while TIA speaks' };
      if (e.state === 'error') return { reaction: { kind: 'settle', cluster: null, ok: false }, cause: `${who}: error`, effect: 'Muted settle' };
      if (e.state === 'stopped' || e.state === 'idle') return { reaction: { kind: 'focus', cluster: null }, cause: `${who}: ${e.state}`, effect: 'Net returned to rest' };
      return null;
    }
    case 'voice.mic-started': return { reaction: { kind: 'pulse', cluster: 'interact', strength: 0.5 }, cause: `${voiceLabel(e)}: microphone on`, effect: 'Brief pulse' };
    case 'voice.mic-stopped': return { reaction: { kind: 'focus', cluster: null }, cause: `${voiceLabel(e)}: microphone off (${e.reason})`, effect: 'Net returned to rest' };
    case 'voice.partial': return null;
    case 'voice.final': return { reaction: { kind: 'focus', cluster: 'interact' }, cause: `${voiceLabel(e)}: ${e.recognizedOn === 'none' ? 'typed' : e.recognizedOn === 'on-device' ? 'heard on this Mac' : `transcribed by ${e.via === 'openai-live' ? 'OpenAI' : e.via.startsWith('gemini-live-') ? 'Google' : 'xAI'}`} “${e.text}”`, effect: 'Interact cluster in focus' };
    case 'voice.playback-started': return { reaction: { kind: 'pulse', cluster: 'interact', strength: 0.9 }, cause: `${voiceLabel(e)}: TIA started speaking`, effect: 'Speaking pulse' };
    case 'voice.playback-stopped': return { reaction: { kind: 'settle', cluster: 'interact', ok: true }, cause: `${voiceLabel(e)}: speech ${e.completed ? 'finished' : 'stopped early'}`, effect: 'Settle' };
    case 'voice.interruption-detected': return { reaction: { kind: 'settle', cluster: null, ok: true }, cause: `${voiceLabel(e)}: interrupted (${e.cause})`, effect: 'Speech stopped' };
    case 'voice.response-cancelled': return { reaction: { kind: 'focus', cluster: null }, cause: `${voiceLabel(e)}: reply cancelled ${e.remote ? 'at the provider' : 'locally'}`, effect: 'Net returned to rest' };
    case 'voice.session-error': return { reaction: { kind: 'settle', cluster: null, ok: false }, cause: `${voiceLabel(e)}: ${e.reason}`, effect: 'Muted settle' };
    case 'voice.spend-updated': return null;
  }
}

function voiceLabel(e: { via: string; rehearsal: boolean }): string {
  const name = e.via === 'apple-local' ? 'Local Apple voice' : e.via === 'apple-intelligence' ? 'Apple Intelligence' : e.via === 'qwen-apple' ? hybridModeName() : e.via === 'macgpt' ? 'MacGPT' : e.via === 'xai-realtime' ? 'Grok voice' : e.via === 'openai-live' ? 'GPT Live' : e.via.startsWith('gemini-live-') ? 'Gemini Live' : e.via === 'fixture' ? 'Fixture' : 'Typed';
  return e.rehearsal ? `Rehearsal (${name.toLowerCase()})` : name;
}

function usePrefersReducedMotion(): boolean {
  const query = typeof window !== 'undefined' ? window.matchMedia?.('(prefers-reduced-motion: reduce)') : undefined;
  const [reduced, setReduced] = useState(!!query?.matches);
  useEffect(() => {
    if (!query) return;
    const on = () => setReduced(query.matches);
    query.addEventListener?.('change', on);
    return () => query.removeEventListener?.('change', on);
  }, [query]);
  return reduced;
}

function webglAvailable(): boolean {
  if (typeof window === 'undefined' || typeof WebGLRenderingContext === 'undefined') return false;
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}

function autoQuality(): TaiQuality {
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency ?? 4 : 4;
  return cores >= 8 ? 'high' : 'balanced';
}

/** Static, deterministic rendering of the same network — the no-WebGL fallback. */
function StaticNet({ size = 260 }: { size?: number }) {
  const shape = useMemo(() => {
    const g = buildTaiGraph(130);
    const rx = 0.35, ry = -0.6, cx = Math.cos(rx), sxr = Math.sin(rx), cy = Math.cos(ry), syr = Math.sin(ry);
    const pts: Array<{ x: number; y: number; z: number; c: number }> = [];
    for (let i = 0; i < g.n; i++) {
      const x = g.pos[i * 3], y = g.pos[i * 3 + 1], z = g.pos[i * 3 + 2];
      const x1 = x * cy + z * syr, z1 = -x * syr + z * cy, y1 = y * cx - z1 * sxr, z2 = y * sxr + z1 * cx;
      pts.push({ x: x1, y: y1, z: z2, c: g.cluster[i] });
    }
    return { g, pts };
  }, []);
  const s = size / 320, o = size / 2;
  const col = (c: readonly number[], a: number) => `rgba(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},${a})`;
  return (
    <svg className="tai-static" viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Static TIA network: five coloured clusters for Interact, Generate, Projects, Roundtable and Hub">
      {Array.from({ length: shape.g.edges.length / 2 }, (_, k) => {
        const a = shape.pts[shape.g.edges[k * 2]], b = shape.pts[shape.g.edges[k * 2 + 1]];
        return <line key={k} x1={o + a.x * s} y1={o - a.y * s} x2={o + b.x * s} y2={o - b.y * s} stroke={col(TAI_CLUSTERS[a.c].color, 0.12 + 0.18 * ((a.z + 140) / 280))} strokeWidth={0.7} />;
      })}
      {shape.pts.map((p, i) => <circle key={i} cx={o + p.x * s} cy={o - p.y * s} r={1.2 + 1.6 * ((p.z + 140) / 280)} fill={col(TAI_CLUSTERS[p.c].color, 0.35 + 0.55 * ((p.z + 140) / 280))} />)}
    </svg>
  );
}

/** v6.8.8 U1: a Hands simulation that is running (or waiting on Ty's approval mid-run). Finished, paused, taken over or
 *  uncertain ones are in Activity history, not in TAI's status spot. */
export const HANDS_LIVE: readonly HandsPresence[] = ['preparing', 'observing', 'planning', 'acting', 'verifying', 'awaiting owner approval'];

export interface TaiCompanionProps {
  /** v6.8.7.4 D4: a small badge shown with Mini TAI's controls (the host passes the count of finished jobs to look at). */
  dockBadge?: ReactNode;
  /** TAI is present (the app-shell host is mounted and TAI is not archived). When false the companion renders nothing
   *  and its loop is paused. */
  active: boolean;
  hands?: { id: string; state: HandsPresence; detail: string; onStop: () => void };
  /** v6.8.8 U1: one line for what TIA is doing now (host-built from her job board: a Hub job, a job of her own, a lookup).
   *  Shown in the status spot whenever no Hands simulation is running. */
  doing?: ReactNode;
  /** v6.8.8.4 A5: the browser task's step line ("Reading · step 3"), built by the host, for Mini's glass pill. */
  browserStep?: string | null;
  /** v6.8.7.1 D4: the live view of TIA's work in LocAI Browser, built by the host (no native imports here). */
  liveView?: ReactNode;
  /** v6.8.5.3 Gate A — the page that presents the full stage (Test Lab) is visible. Default true. */
  stageVisible?: boolean;
  /** v6.8.5.3 Gate A — where the full stage renders. Undefined: inline (standalone); null: nowhere yet. */
  stageHost?: HTMLElement | null;
  /** v6.9 s7 (B4): where the stage's readout sits in the page's header row; null keeps it on the stage. */
  readoutSeat?: HTMLElement | null;
  /** The TAI experiment is the selected Test Lab experiment (its panel is on screen). */
  selected: boolean;
  /** v6.8.8.3 Gate B: Mini's expand, away from the Companion page: open that page (the route is the app's). */
  onOpenCompanion?: () => void;
  /** Test seam: inject a renderer (jsdom has no WebGL). */
  createRenderer?: (canvas: HTMLCanvasElement) => THREE.WebGLRenderer;
  /** Test seam: force the WebGL capability answer. */
  webgl?: boolean;
  /** Lifecycle/notes UI supplied by Test Lab, rendered at the end of the panel. */
  lifecycle?: ReactNode;
  /** v6.8.3 — the conversation surface (session state + host callbacks). Absent → visualization-only companion. */
  conversation?: TaiConversationProps;
  /** v6.8.3.1 — experiment context for the left rail of the stage layout (title, status, authority). */
  context?: ReactNode;
  /** v6.8.5 M9 — ambient listening is armed (TIA's distinct ambient expression; presentation only). */
  ambient?: { armed: boolean; engaged?: boolean; wakePhrase: string };
  renderSettings?: (content:ReactNode)=>ReactNode;
  /** v6.8.7 — the working-mode control, built and persisted by the host; this view only places it. */
  workingMode?: ReactNode;
  /** v6.9 s4 — First Light's controls (Replay, its soundtrack), built by the host for the Visuals drawer; Replay goes to another page, which this view never does. */
  openingFilm?: ReactNode;
  /** Existing Tuning Diagnostics owns reaction previews; no session or graphics authority is duplicated. */
  diagnosticsHost?: HTMLElement | null;
  imageDraft?: Pick<TaiImageDropProps, 'context' | 'onOpenDraft' | 'onReadText' | 'onAskTai' | 'onAskImage' | 'documents'>;
  /** v6.8.5.1 (#59) — the current look as the host reports it; drives TAI's aperture/scan only. */
  vision?: { kind: HorizonVisionKind; stage: HorizonVisionStage; note: string | null };
  /** v6.8.5.1 (#57) — the owner's saved look (host-read) and how to save one. The host owns storage; this view only
   *  restores a newly seen save once per page load and asks the host to save. */
  appearance?: {
    saved: { appearance: Record<string, unknown>; savedAt: number | null } | null;
    onSave: (look: TaiAppearance) => Promise<{ ok: boolean; message: string }>;
    /** v6.8.6.3 Gate C — the saved-appearance file view (host-built), shown in the graphics fold, mounted only when opened. */
    panel?: ReactNode;
  };
  /** v6.8.6.1 Gate D — TIA is taking minutes (presentation only: the scribing state, low power). */
  scribing?: boolean;
  /** Changes each time LocAI Voice hears words while scribing (presentation only; never the words). */
  scribeBeat?: number;
  /** v6.8.6.6 Gate 5b — the workspace on screen (route identity). A change re-places the Mini composer beside the orb at
   *  the new page, or closes it cleanly (the draft lives in the host and is kept) when the orb is not on screen there. */
  routeKey?: string;
  /** v6.8.8 A2-5 — the host's own message when a start it made could not start, or the microphone could not be turned on
   *  in a typed session (cleared at the next start). Shown as Mini TIA's one line by the mic control. */
  micStartError?: string;
  /** v6.8.8.6 session 5B (R8): the host's line while LocAI's Mac apps build at start (null: none). */
  nativeBuilding?: string | null;
  /** v6.8.8.6 Gate V (V1) — a long job she is doing outside a turn (hands/events.ts currentWork: gathering a model's facts,
   *  writing minutes, a Hub job she started, the sleep pass, a read, "save this", a web lookup). While it runs and she is
   *  otherwise at rest, the stage and Mini TIA show the look of a turn's "doing" (processing). Presentation only. */
  working?: { id: string; caption: string } | null;
  /** v6.8.8.8 s10 (H7): her hands acting in his app (typing or pressing; "yours" the moment his mouse or keyboard took over),
   *  from the execution state (hands/events.ts publishExecution). Null: no hands act. */
  handsAction?: HandsActionLook | null;
  /** v6.8.8.10 s5 (Gate C2): a document tool is running (documents/docWorkSignal.ts): her Document work look. */
  documentWork?: boolean;
  /** v6.8.8.11 s2 (Gate A; Ty 12-22, locked): the background work whose look she shows while nothing live is going on (the host
   *  reads it: jobs/background.ts). Its node and popover are TaiDelivery's. Presentation only. */
  background?: BackgroundLook | null;
  /** v6.8.8.11 s5 (Gate A, Ty 12-22): her thinking for the newest reply as the host reads it (turn/thoughtNow.ts); null when the
   *  model sent none. Its neuron, pill and inspector are TaiDelivery's; here only her status word says it. Presentation only. */
  thought?: { active: boolean; model?: string; text: string; turnId: string } | null;
  /** v6.8.8.10 s5 (0.7): the running session's dollars as the top bar's chip reads them (the host computes it: brains/realtimeSpend.ts
   *  sessionSpendUsd), so Mini TIA's dock and the chip agree; null when no price is known. A plain number: no spend module here. */
  dockSpendUsd?: number | null;
  /** v6.8.8.10 s5 (Z0.6): what the stage's status corner shows of her work: foreground only (the host's TaiDoingLine foreground). */
  doingOnStage?: ReactNode;
}

/** v6.8.8 A2-5 — Mini TIA's line by the mic control: the host's start error, else why the last voice session ended with an
 *  error (the controller's own message). One line, bounded; never a word Ty said. Null when all is well. */
export const MIC_START_LINE_MAX = 160;
export function micStartLine(s: TaiConversationProps['session'] | undefined, hostError = ''): string | null {
  const text = hostError.trim() ? hostError : s && s.mode !== 'text' && s.error && ['idle', 'stopped', 'error'].includes(s.state) ? s.error.reason
    : s && s.mode !== 'text' && s.ended && s.state === 'stopped' ? s.ended.line : '';   // v6.8.8.6 session 5B R1: ended after a quiet stretch
  const one = text.replace(/\s+/g, ' ').trim();
  return !one ? null : one.length > MIC_START_LINE_MAX ? `${one.slice(0, MIC_START_LINE_MAX - 1).trimEnd()}…` : one;
}

/** v6.8.8.11 s2 (Gate A): a look that is going on. A finished one keeps its last stage (`done`, `refused`…) until the next, and
 *  draws nothing; counted as live it would hold back her background looks, and the previewer's Play, from then on. */
const lookGoingOn = (v: TaiCompanionProps['vision']): boolean => !!v && !['none', 'done', 'refused', 'cancelled', 'failed'].includes(v.stage);
/** s10 (H7): what the stage's action look shows. */
export type { HandsActionLook } from './taiModel';
/** s10 (H7): the action look over the stage: her own tint, distinct from the read's scan; a bold blinking caret while she
 *  types, a ring closing on its point while she presses, and "Yours" (still, no firing) once he took over. */
export function HandsActionOverlay({ look }: { look: HandsActionLook }) {
  const yours = look.state === 'yours';
  return <div className="tai-hands-act" data-tai-hands-act={yours ? 'yours' : look.act} role="status" aria-live="polite">
    {!yours && (look.act === 'type' ? <span className="tai-hands-caret" aria-hidden /> : <span className="tai-hands-ring" aria-hidden><span className="tai-hands-ring-point" /></span>)}
    <span className="tai-hands-act-label">{yours ? 'Yours' : look.act === 'type' ? `Typing in ${look.app}` : `Pressing${look.control ? ` ${look.control}` : ''} in ${look.app}`}</span>
  </div>;
}
export function TaiCompanion({ thought = null, dockBadge, hands, doing, browserStep = null, liveView, active, stageVisible = true, stageHost, readoutSeat = null, selected, onOpenCompanion, createRenderer, webgl, lifecycle, conversation, imageDraft, renderSettings, openingFilm, workingMode, diagnosticsHost, ambient, vision, appearance, scribing, scribeBeat, routeKey, micStartError, nativeBuilding = null, working: work = null, handsAction: handsActionLive = null, documentWork = false, background = null, dockSpendUsd = null, doingOnStage = null }: TaiCompanionProps) {
  const prefersReduced = usePrefersReducedMotion();
  /* v6.8.8.10 s5 (Gate A4): the Visual-State Previewer. While a state plays, the scene, the horizon, a look's aperture and her
     hands' look are drawn from it (visualPreview.ts previewLook) instead of the session; a session that draws anything but
     rest (a voice session listening, a reply, minutes, a look, her hands) takes over and the preview stops. Presentation
     only: nothing here reaches the session, the microphone or the network. */
  useSyncExternalStore(subscribeVisualPreview, visualPreviewRevision, visualPreviewRevision);
  /* v6.8.8.14 s2 (Gate 0.4, Ty 12-25): a turn from his iPhone is with her, or waits for her (remotePresence.ts, set by the relay from real turns). */
  const phonePresence = useSyncExternalStore(subscribeRemotePresence, remotePresence, remotePresence), fromPhone = phonePresence.phase !== 'idle';
  const sessionDraws = taiRuntimeVisual(conversation?.session).state !== 'rest' || documentWork || fromPhone || !!scribing || !!handsActionLive || lookGoingOn(vision) || !!(hands && HANDS_LIVE.includes(hands.state));
  const liveNow = sessionDraws;
  useEffect(() => { previewYieldsTo(sessionDraws); }, [sessionDraws]);
  const previewPlaying = visualPreviewPlaying(), previewChosen = visualPreviewChosen();
  const vpLook = previewPlaying && !sessionDraws ? previewLook(previewPlaying) : null;
  const handsAction = vpLook ? vpLook.hands : handsActionLive;
  const [mode, setModeState] = useState<TaiMode>(session.mode);
  const look = useSyncExternalStore(subscribeLook, getLook, getLook);
  const { quality, volatility, calm, horizon: hz } = look;
  const [stats, setStats] = useState<TaiStats | null>(null);
  const [tunnelPreviewKind, setTunnelPreviewKind] = useState<'quick' | 'ask'>('quick');
  const [hover, setHover] = useState<(TaiHover & { boxW?: number; boxH?: number }) | null>(null);
  const [log, setLog] = useState<ReactionLogEntry[]>([]);
  const [failed, setFailed] = useState<string | null>(null);
  const reduced = prefersReduced || calm;
  const canWebgl = useMemo(() => webgl ?? webglAvailable(), [webgl]);
  const [host] = useState(() => { const d = document.createElement('div'); d.className = 'tai-host'; d.setAttribute('tabindex', '0'); d.setAttribute('role', 'application'); return d; });
  const sceneRef = useRef<TaiScene | null>(null);
  const [firstFrame, setFirstFrame] = useState(false);
  const [retry, setRetry] = useState(0);
  const slotRef = useRef<HTMLDivElement | null>(null);
  const dockRef = useRef<HTMLDivElement | null>(null);
  /* The Mini's orb element as rendered now. The dock is a NEW element whenever it remounts: rendered into (or back out of)
     the Desk Lab's 2× dialog, or wrapped differently once a conversation or an image drop appears. Everything placed into
     it (the scene host, the dock placement, the event-horizon ring) re-attaches when this changes; a ref alone does not
     re-run their effects (owner Mac: the Mini lost her event horizon after the 2× view until her mode changed). */
  const [dockEl, setDockEl] = useState<HTMLDivElement | null>(null);
  const dockAt = useCallback((el: HTMLDivElement | null) => { dockRef.current = el; setDockEl(el); }, []);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const lastSeen = useRef(0);
  const prevRect = useRef<DOMRect | null>(null);
  const flipRef = useRef<Animation | null>(null);
  const filmCovers = useSyncExternalStore(subscribeFirstLight, () => firstLight().covers && firstLight().phase !== 'gate', () => false);   // v6.9 s4: the film is drawn in her place; she rests under it
  const [pageVisible, setPageVisible] = useState(() => typeof document === 'undefined' || !document.hidden);
  const moverRef = useRef<TaiDockMover | null>(null);
  /* v6.8.7.3 D10 — while a Desk Lab run is on, this same Mini sits on its preview (deskPresence.ts). In the 2× view the
     preview is inside a modal dialog, so the dock is rendered into that dialog to stay visible and clickable. */
  const desk = useSyncExternalStore(deskPresence.subscribe, deskPresence.state, deskPresence.state);
  const [deskHost, setDeskHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const look = () => { const d = desk.on ? deskPresenceStage()?.closest?.('dialog') ?? null : null; setDeskHost(old => old === d ? old : d as HTMLElement | null); };
    look();
    if (!desk.on) return;
    const timer = setInterval(look, 200);
    return () => clearInterval(timer);
  }, [desk.on]);
  useTaiDock(active && mode === 'minimized', reduced, dockRef, moverRef, dockEl);
  /* v6.8.5.3 Gate P sign-off — Move: a light preview sphere follows the pointer (or arrow keys); placing it warps the Mini
     there with the same minimize/restore warp. It never lands on a composer, rail or dialog, and it changes nothing else. */
  const [moving, setMoving] = useState<{ x: number; y: number; ok: boolean } | null>(null);
  const moveButton = useRef<HTMLButtonElement | null>(null), moveLayer = useRef<HTMLDivElement | null>(null);
  const startMove = useCallback(() => {
    const r = dockRef.current?.getBoundingClientRect(); if (!r) return;
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    setMoving({ x, y, ok: moverRef.current?.canPlace(x, y) ?? false });
  }, []);
  const aimMove = useCallback((x: number, y: number) => setMoving({ x, y, ok: moverRef.current?.canPlace(x, y) ?? false }), []);
  const endMove = useCallback((place: boolean, at?: { x: number; y: number }) => {
    const p = at ?? moving;
    if (place && (!p || !moverRef.current?.canPlace(p.x, p.y))) { if (at) aimMove(at.x, at.y); return; }   // stay until a valid spot
    if (place && p) moverRef.current?.placeAt(p.x, p.y);
    setMoving(null);
    requestAnimationFrame(() => moveButton.current?.focus({ preventScroll: true }));
  }, [moving, aimMove]);
  useEffect(() => { if (moving) moveLayer.current?.focus({ preventScroll: true }); }, [!!moving]);
  useEffect(() => { if (mode !== 'minimized' || !active) setMoving(null); }, [mode, active]);
  /* v6.8.5.2 Gate E3 — the summoned Mini composer (Whisper Dock). The docked TAI rests as the orb alone; a click on the orb,
     Enter/Space on it, or Ctrl+Shift+Space opens the same composer beside it as a smaller void, and Escape or the orb
     closes it and returns focus. Never opened by hover; opening sends, spends and starts nothing. While it is open the
     stage keeps its composer space (no geometry change) and the composer is mounted only here. Until the first placement
     the dock is transparent rather than visibility:hidden, so the composer's autofocus lands in it. */
  const [whisper, setWhisper] = useState(false), [heldHeight, setHeldHeight] = useState(0);
  const [whisperPos, setWhisperPos] = useState<MiniStackPlace | null>(null);
  const summonPointer = useRef<{ x: number; y: number; moved: number; cancelled: boolean } | null>(null);
  const summonRef = useRef<HTMLButtonElement | null>(null), whisperRef = useRef<HTMLDivElement | null>(null);
  const placedRoute = useRef<string | undefined>(routeKey);
  const canWhisper = active && mode === 'minimized' && !!conversation;
  const whisperOpen = whisper && canWhisper;
  const openWhisper = useCallback(() => {
    const box = host.ownerDocument?.querySelector<HTMLElement>('.tai-panel[data-taui] .taui-composer');
    setHeldHeight(box?.offsetHeight ?? 0); setWhisper(true);
  }, [host]);
  const closeWhisper = useCallback(() => { setWhisper(false); setMiniConversationOpen(false); requestAnimationFrame(() => summonRef.current?.focus({ preventScroll: true })); }, []);
  /* v6.8.8.2 U4: the preview asks for the composer; the conversation grows out of it (MiniConversation, inside it). */
  const convoOpen = useMiniConversation();
  // v6.8.8.4 Gate B (5): the transcript preview is the top of the composer's own stack, placed with it (never from the orb).
  /* v6.8.8.4 A5 (Ty, Checkpoint 1: "The glass transcript pill has been removed from mini-TIA (not fixed), please add back
     and apply original fix requested to stay with the composer."). Cause: Gate B moved the preview into the composer's
     slot as bare text (no glass of its own) and hid it while the composer was open. The pill is back as it looked and
     behaved (the glass, 260 px, Ty's line, hers and her action line with the browser task's step; shown until 8 s after the
     last change and all the while she speaks; hidden once the conversation is open; pressing it opens the conversation in
     the composer), and it is the top of the composer's own stack: one element placed beside the orb, the pill above the
     composer when both show, so the two move together and never overlap. Nothing is placed from the orb each frame. */
  const previewAction: ReactNode = (hands && ['preparing', 'observing', 'planning', 'acting', 'verifying'].includes(hands.state) ? `Simulation · ${hands.state}` : null)
    ?? (typeof doing === 'string' && doing ? doing : null) ?? browserStep ?? (typeof doing === 'string' ? null : doing ?? null);
  const preview = useFreshPreview(conversation?.session, previewAction);
  const previewOpen = canWhisper && !convoOpen && !!preview;
  /* v6.8.8.6 session 2B (Gate B2b item 9): a review card (a reminder, a calendar event) waits in TIA's approvals, which sit
     under the stage's composer. With TIA docked as Mini the stage is hidden, so a request made by voice in Mini or typed in
     Mini's composer waited for an answer Ty could not see ("Remind me to stretch in one minute" made nothing). While one
     waits, Mini's own stack opens and shows it beside her, where he is talking; on the stage it stays under the composer. */
  // The host says whether one waits (conversation.approvalWaiting): TIA's components import no approval store (plan.35.18).
  const approvalWaiting = canWhisper && !selected && !!conversation?.approvals && conversation.approvalWaiting === true;   // on the Companion page the stage shows it
  // v6.8.8.6 session 6 (H9): the exact-terms card, in Mini, where he is talking (as the review card); the stage's is a popover.
  // v6.9 s7 (B1): on the Companion page too while she is docked there: the stage's popover stands beside her big ring, and there is none then, so the card showed nowhere.
  const termsWaiting = canWhisper && !!conversation?.termsCard;
  const stackOpen = whisperOpen || previewOpen || approvalWaiting || termsWaiting;
  useEffect(() => {
    if (!canWhisper) return;
    const open = () => openWhisper();
    window.addEventListener(OPEN_MINI_COMPOSER, open);
    return () => window.removeEventListener(OPEN_MINI_COMPOSER, open);
  }, [canWhisper, openWhisper]);
  useEffect(() => {
    if (!canWhisper) return;
    const onKey = (e: KeyboardEvent) => { if (e.code === 'Space' && e.ctrlKey && e.shiftKey && !e.altKey && !e.metaKey) { e.preventDefault(); if (whisper) closeWhisper(); else openWhisper(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canWhisper, whisper, openWhisper, closeWhisper]);
  useLayoutEffect(() => {
    if (!stackOpen) return;
    const place = () => {
      const dock = dockRef.current?.closest<HTMLElement>('.tai-dock'), pop = whisperRef.current;
      if (!dock || !pop) return;
      // Beside the orb when there is room, else above it, else below: inside the viewport and never on her (stageLayout.ts). Its whole height counts what a waiting card scrolls.
      const whole = [...pop.querySelectorAll<HTMLElement>(':scope > .tai-mini-approvals')].reduce((n, el) => n + Math.max(0, el.scrollHeight - el.clientHeight), pop.offsetHeight || 120);
      const next = miniStackPlace({ dock: dockStands(dock), vw: window.innerWidth, vh: window.innerHeight, h: whole, ...paneEdges(window.innerWidth), roof: document.querySelector('.app-shell > .topbar')?.getBoundingClientRect().bottom });
      setWhisperPos(p => p && p.left === next.left && p.top === next.top && p.width === next.width && p.side === next.side && p.maxH === next.maxH ? p : next);
    };
    place();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    if (whisperRef.current) ro?.observe(whisperRef.current);
    const dock = dockRef.current?.closest<HTMLElement>('.tai-dock'); if (dock) ro?.observe(dock);
    // v6.9 s7 (B1). Cause (Ty's Activity page, his card over her own buttons): she moves to a clear spot by herself after a page opens, and only a new size was followed, so the stack stayed
    // where she had been, over where she went. Her dock's place is its style (useTaiDock): the stack goes where it goes.
    const mo = !dock || typeof MutationObserver === 'undefined' ? null : new MutationObserver(place); if (dock) mo?.observe(dock, { attributes: true, attributeFilter: ['style'] });
    window.addEventListener('resize', place);
    // v6.8.6.6 Gate 5b — a page change moves the orb without resizing it: re-place on the next frames, once the new page
    // has laid out. If the orb is not on screen at the new page, close the Mini rather than leave it stranded.
    let frames = 0, raf = 0;
    const settle = () => {
      const dk = dockRef.current?.closest<HTMLElement>('.tai-dock');
      const r = dk?.isConnected ? dk.getBoundingClientRect() : null;
      if (!r || (r.width === 0 && r.height === 0)) { setWhisper(false); return; }
      place();
      if (++frames < 3 && typeof requestAnimationFrame === 'function') raf = requestAnimationFrame(settle);
    };
    if (routeKey !== placedRoute.current) { placedRoute.current = routeKey; if (typeof requestAnimationFrame === 'function') raf = requestAnimationFrame(settle); else settle(); }
    return () => { ro?.disconnect(); mo?.disconnect(); window.removeEventListener('resize', place); if (raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf); };
  }, [stackOpen, routeKey, dockEl]);

  // Placing the Mini moves the composer without resizing it, which ResizeObserver cannot see: tell the Surface Field's void
  // (surface/useSurfaceVoid SURFACE_LAYOUT_EVENT) so the deformation follows the opening, not where it was first mounted.
  useEffect(() => { if (whisperPos) window.dispatchEvent(new Event('locai:surface-layout')); }, [whisperPos]);

  const setMode = useCallback((m: TaiMode) => { prevRect.current = host.isConnected ? host.getBoundingClientRect() : null; session.mode = m; setModeState(m); }, [host]);
  // D10: a run minimises a full or expanded TAI and Stop restores that mode (unless Ty changed it meanwhile). Closed stays closed.
  const deskPrior = useRef<TaiMode | null>(null);
  useEffect(() => {
    if (desk.on && deskPrior.current === null) { deskPrior.current = mode; if (mode === 'full') setMode('minimized'); }
    else if (!desk.on && deskPrior.current !== null) { const prior = deskPrior.current; deskPrior.current = null; if (prior === 'full' && mode === 'minimized') setMode(prior); }
  }, [desk.on, mode, setMode]);
  /* v6.8.2.1 §tai.quality_log_copy — a manual change is logged as manual; only adaptive step-downs are "slow frames". */
  const setQuality = (q: TaiQualityChoice) => { setSessionLook({ quality: q }); appendLog({ at: Date.now(), cause: 'Quality set manually', effect: `Quality ${q === 'auto' ? 'returned to Auto' : `set to ${q}`}`, source: 'event' }); };
  const setVolatility = (v: number) => setSessionLook({ volatility: v });
  const setCalm = (c: boolean) => setSessionLook({ calm: c });
  const setHz = (p: Partial<HorizonSettings>) => setSessionLook({ horizon: { ...session.horizon, ...p } });
  /* v6.8.5.1 #57 — restore a save not yet applied in this page load (launch, or the host restored a previous save). */
  const savedLook = appearance?.saved ?? null;
  const savedKey = savedLook ? String(savedLook.savedAt ?? 'saved') : null;
  useEffect(() => {
    if (!savedLook || savedKey === restoredFrom) return;
    restoredFrom = savedKey;
    setSessionLook(savedLookOf(savedLook.appearance));
  }, [savedLook, savedKey]);
  const [saveState, setSaveState] = useState<{ kind: 'idle' | 'saving' | 'error'; text?: string }>({ kind: 'idle' });
  const currentLook: TaiAppearance = look;
  const savedNormalized = savedLook ? savedLookOf(savedLook.appearance) : null;
  const saveLook = async () => {
    if (!appearance) return;
    setSaveState({ kind: 'saving' });
    try { const r = await appearance.onSave(currentLook); setSaveState(r.ok ? { kind: 'idle' } : { kind: 'error', text: r.message }); }
    catch (e) { setSaveState({ kind: 'error', text: e instanceof Error ? e.message : String(e) }); }
  };

  // v6.8.3 — closing TAI ends any live conversation: a closed companion never keeps a microphone or a paid session.
  const liveSession = !!conversation && conversation.session.mode !== 'text' && !['idle', 'stopped', 'error'].includes(conversation.session.state);
  const stopSession = conversation?.onStop;
  useEffect(() => { if (mode === 'closed' && liveSession) stopSession?.(); }, [mode, liveSession, stopSession]);
  /* v6.8.8 A2-5 — a mic start that cannot start says why, where Ty pressed. Mini TIA showed only a muted settle (11-22:
     the mic showed a start and went back to resting every time). The controller's error (its own message) or a start the
     host could not make (`micStartError`) is one short line by the mic control. A pure read of the session: the Activity
     row is written by the host's controller observer (utils/tai/voiceStartFailure.ts), never from this view. */
  const startLine = conversation ? micStartLine(conversation.session, micStartError) : null;

  // Leaving the experiment while it is full-size docks the companion rather than dropping it. v6.8.5 (TAI Tuning):
  // coming back restores it to full size if it was docked only because the owner switched views (same canvas, moved).
  const autoDocked = useRef(false);
  useEffect(() => {
    if (!selected && mode === 'full') { autoDocked.current = true; setMode('minimized'); }
    else if (selected && autoDocked.current) { autoDocked.current = false; if (mode === 'minimized') setMode('full'); }
  }, [selected, mode, setMode]);

  // Background throttling: pause when the tab is hidden.
  useEffect(() => {
    const on = () => setPageVisible(!document.hidden);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);

  host.setAttribute('aria-label', 'TIA visualization. Drag or use arrow keys to rotate. A product visualization, not model internals.');

  const appendLog = useCallback((entry: Omit<ReactionLogEntry, 'id'>) => {
    setLog(l => [{ ...entry, id: Date.now() + Math.random() }, ...l].slice(0, 6));
  }, []);

  // v6.8.5.1 (#59) — TIA's own vision response follows the real look lifecycle, which the host reports (Test Lab reads
  // senses/look.ts; this component stays free of transports): the aperture or scan appears when the owner starts a look,
  // the shutter only once a capture has come back, "examining" only once the local model has decoded the approved
  // frame, and it closes on the answer, a refusal or a discard.
  const visionKind = vpLook ? vpLook.vision?.kind ?? null : vision?.kind ?? null, visionStage = vpLook ? vpLook.vision?.stage ?? 'none' : vision?.stage ?? 'none', visionNote = vpLook ? null : vision?.note ?? null;   // s5 (A4): a previewed look draws its aperture
  // v6.8.8.1 re-check (Ty): in a screen look (a scan is one) Mini TIA herself takes the box: her ring morphs (horizonBus
  // lookMorph, dockRing) and her core is held inside it (93-v6881-scan.css `data-tai-look-shape`).
  const lookShape = lookMorph(visionKind, visionStage) > 0 ? 'screen' : undefined;
  useEffect(() => { horizon.publish({ visionKind, visionStage }); }, [visionKind, visionStage]);
  useEffect(() => {
    if (visionNote) appendLog({ at: Date.now(), cause: `Look · ${visionKind === 'camera' ? 'camera' : visionKind === 'desk' ? 'desk' : 'screen'}`, effect: visionNote, source: 'event' });
  }, [visionNote, visionKind, appendLog]);

  // Lazily create the scene the first time it is needed; dispose on close/unmount.
  const wantScene = mode !== 'closed' && canWebgl && !failed;
  useEffect(() => {
    if (!wantScene || sceneRef.current) return;
    setFirstFrame(false);
    let cancelled = false;
    void import('./taiScene').then(({ TaiScene }) => {
      if (cancelled) return;
      try {
        sceneRef.current = new TaiScene(host, {
          quality: session.quality === 'auto' ? autoQuality() : session.quality,
          adaptive: session.quality === 'auto',
          reducedMotion: reduced, volatility: session.volatility, compact: session.mode === 'minimized',
          onHover: h => setHover(h && { ...h, boxW: host.clientWidth, boxH: host.clientHeight }),
          onFirstFrame: () => { if (!cancelled) setFirstFrame(true); },
          onFailure: message => { if (!cancelled) setFailed(message); },
          onQualityChange: (q,cause) => { if (cause !== 'adaptive') return; appendLog({ at: Date.now(), cause: 'Sustained slow frames (adaptive)', effect: `Quality stepped down to ${q}`, source: 'event' }); },
        }, createRenderer);
        setStats(sceneRef.current.stats());
      } catch (e) {
        setFailed(e instanceof Error ? e.message : String(e));
      }
    }).catch(e => { if (!cancelled) setFailed(String(e)); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantScene, retry]);
  useEffect(() => () => { sceneRef.current?.dispose(); sceneRef.current = null; }, []);
  useEffect(() => { if (mode === 'closed') { sceneRef.current?.dispose(); sceneRef.current = null; setStats(null); } }, [mode]);

  // Failure ends the loop and releases the context, including failures after initialization.
  useEffect(() => { if (failed) { sceneRef.current?.dispose(); sceneRef.current = null; setStats(null); } }, [failed]);
  // Deadline counts visible active time only; hidden tabs are deliberately paused.
  useEffect(() => {
    if (!active || !pageVisible || !wantScene || firstFrame) return;
    const timer = window.setTimeout(() => setFailed('No first frame within 4 seconds. Retry the renderer or use the still network.'), 4000);
    return () => window.clearTimeout(timer);
  }, [active, pageVisible, wantScene, firstFrame, retry]);
  const retryRenderer = () => { sceneRef.current?.dispose(); sceneRef.current = null; setFailed(null); setStats(null); setFirstFrame(false); setRetry(n => n + 1); };

  // Move the single host into the container for the current mode, with a FLIP transition.
  useLayoutEffect(() => {
    // Refs are attached by commit time, so the target container is resolved here, not during render.
    const container = mode === 'full' ? slotRef.current : mode === 'minimized' ? dockRef.current : null;
    if (!container || !active) return;
    const first = prevRect.current;
    flipRef.current?.cancel(); flipRef.current = null;
    if (host.parentElement !== container) container.prepend(host);
    // Mini's native button contains the one scene host instead of covering it. Only the button owns keyboard focus.
    host.tabIndex = mode === 'minimized' && conversation ? -1 : 0;
    host.setAttribute('role', mode === 'minimized' && conversation ? 'presentation' : 'application');
    prevRect.current = null;
    sceneRef.current?.setCompact(mode === 'minimized');
    sceneRef.current?.resize();
    const last = host.getBoundingClientRect();
    if (first && last.width && last.height && first.width && !reduced && typeof host.animate === 'function') {
      const dx = first.left - last.left, dy = first.top - last.top, sx = first.width / last.width, sy = first.height / last.height;
      const flip = host.animate([
        { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, transformOrigin: 'top left', opacity: 0.85 },
        { transform: 'none', transformOrigin: 'top left', opacity: 1 },
      ], { duration: 560, easing: 'cubic-bezier(.2,.8,.2,1)' });
      // v6.8.3.5 — the event horizon warps along with this FLIP, and only while it runs.
      horizon.trackTransition(flip);
      flipRef.current = flip;
    }
    return () => { flipRef.current?.cancel(); flipRef.current = null; };
  }, [active, mode, host, reduced, !!conversation, dockEl]);

  // Keep the canvas sized to its container.
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => sceneRef.current?.resize());
    ro.observe(host);
    return () => ro.disconnect();
  }, [host]);

  // Loop runs only when Test Lab is active, the tab is visible and TAI is open.
  const running = active && pageVisible && mode !== 'closed' && !filmCovers;
  /* v6.8.6.1 Gate D — taking minutes is its own calm, low-power state (Full and Mini; never hidden). The host says
     when; this component imports no session authority. */
  const scribingNow = !!scribing;
  const sessionRuntime=withScribing(taiRuntimeVisual(conversation?.session),scribingNow);
  const working = hands && ['preparing', 'observing', 'planning', 'acting', 'verifying'].includes(hands.state);
  const attention = hands && ['awaiting owner approval', 'owner takeover', 'paused/stopped', 'uncertain', 'failed', 'unavailable'].includes(hands.state);
  const handsRuntime = hands && !sessionRuntime.speaking && !scribingNow ? { ...sessionRuntime, state: working ? 'processing' as const : attention ? 'interrupted' as const : sessionRuntime.state } : sessionRuntime;
  /* v6.8.8.6 V1: a job she is doing shows as a turn's "doing" while she is otherwise at rest. Listening, speaking, a turn of
     her own, scribing and a simulation keep their own look; it ends when the job does (done or stopped). */
  /* s10 (H7): while her hands act in his app the network fires (its processing state), unless she is speaking; the instant he
     takes over ("Yours") the firing stops with the look. */
  const acting = handsAction?.state === 'acting' && !handsRuntime.speaking;
  const runtimeLive = acting ? { ...handsRuntime, state: 'processing' as const } : handsAction?.state === 'yours' && handsRuntime.state === 'processing' && !work ? { ...handsRuntime, state: 'rest' as const }
    : work && handsRuntime.state === 'rest' && !handsRuntime.micOn ? { ...handsRuntime, state: 'processing' as const } : handsRuntime;
  /* v6.8.8.10 s5 (Gate C2): while a document tool runs she is in Document work, over processing, deliberating and rest;
     speaking, an interruption and an error keep their own look. */
  const runtimeDoc = documentWork && !runtimeLive.speaking && runtimeLive.state !== 'interrupted' && runtimeLive.state !== 'error' ? { ...runtimeLive, state: 'document-edit' as const } : runtimeLive;
  /* v6.8.8.11 s2 (Gate A; Ty 12-22, locked): work she does by herself has its own look (Dreaming, Check-up running, Handover
     note), only while nothing live draws her: a session that is doing anything, a document, minutes, her hands ("Yours" too), a
     look, or a microphone listening to him all come first, at once. It stands over the general "working" look, so a
     sleeping TIA never reads "processing". Ambient listening is not a conversation: her core dreams while the ring keeps its
     red microphone. */
  const waitingForWake = !!ambient?.armed && !ambient?.engaged && ['listening', 'rest'].includes(sessionRuntime.state);
  /* v6.8.8.14 s2 (Gate 0.4): while she is on a turn from his iPhone her web is the signal bars, over thinking, a document and rest. What is for him at this
     Mac comes first: a microphone that hears him now, her voice here, an interruption, an error, minutes. */
  const hearsHimHere = runtimeLive.micOn && !waitingForWake && ['listening', 'transcribing'].includes(runtimeLive.state);
  const runtimeHere = fromPhone && !scribingNow && !hearsHimHere && !runtimeLive.speaking && !['interrupted', 'error'].includes(runtimeLive.state) ? { ...runtimeLive, state: 'remote-mobile' as const } : runtimeDoc;
  const elseQuiet = !documentWork && !fromPhone && !scribingNow && !handsActionLive && !lookGoingOn(vision) && !(hands && HANDS_LIVE.includes(hands.state));
  const bgNow = background && elseQuiet && ((sessionRuntime.state === 'rest' && !sessionRuntime.micOn) || waitingForWake) ? background : null;
  const runtime = vpLook ? vpLook.runtime : bgNow && !(waitingForWake && runtimeHere.micOn) ? { ...runtimeHere, state: bgNow } : runtimeHere;   // s5 (A4)
  /** What her status says: the state's own word, or the background work's ("Dreaming", never "processing"). */
  const thinking = !!thought?.active && !bgNow && !vpLook && (runtime.state === 'processing' || runtime.state === 'deliberating');   // v6.8.8.11 s5 (Gate A)
  const stateWord = thinking ? 'Thinking' : runtime.state === 'remote-mobile' ? 'Answering iPhone' : bgNow && !vpLook ? BACKGROUND_LABEL[bgNow] : isBackgroundLook(runtime.state) ? BACKGROUND_LABEL[runtime.state] : null;
  /* v6.8.8 U1 (item 1) — the status spot says what TIA is really doing. It showed the Hands simulation's line whenever the
     host had one, and the host keeps a finished one (pilot.ts handsPresence: any started task; nativeExecution keeps its
     last view), so Mini TAI said "Simulation · completed" with "Stop simulation" while she was doing real work. Now the
     simulation line and its Stop show only while a simulation is running (or waiting on Ty's approval mid-run);
     otherwise the spot carries the host's one line from TIA's job board. */
  const handsLive = !!hands && HANDS_LIVE.includes(hands.state);
  const handsStatus = handsLive ? <span className="ui-note tai-doing" role="status" data-tai-doing="simulation" data-tai-hands-state={hands!.state} data-tai-hands-task={hands!.id}>Simulation · {hands!.state}</span> : doing;
  const handsStop = handsLive && <button type="button" className="locai-pill" onClick={hands!.onStop}>Stop simulation</button>;
  /* v6.8.5.3 Gate E reissue (E) — ambient listening whose microphone is really capturing is "hot": the photon ring shows
     it (restrained red + a 12 o'clock dot; horizon/dock ring), while her core stays calm — the strong red live-listening
     core is NOT reproduced. Armed with the microphone off is not hot. Text says the same thing (stage and Mini). */
  const ambientMic: 'hot' | 'armed' | null = vpLook ? (vpLook.ambient ? 'hot' : null) : ambient?.armed && !ambient?.engaged ? (runtime.micOn && ['listening', 'rest', 'transcribing'].includes(runtime.state) ? 'hot' : 'armed') : null;
  const stageConversation = useMemo(() => conversation && { ...conversation, ambientMic }, [conversation, ambientMic]);
  useEffect(()=>{
    sceneRef.current?.setRuntime(ambientMic==='hot'?{...runtime,micOn:false,state:!vpLook&&bgNow?bgNow:work?'processing':'rest'}:runtime);
    host.dataset.taiRuntime=runtime.state;if(thought)host.dataset.taiThoughtState=thought.active?'thinking':'thought';else delete host.dataset.taiThoughtState;host.dataset.taiMic=runtime.micOn?'on':'off';
    host.dataset.taiAmbient=ambientMic==='hot'?'hot':ambient?.armed?'on':'off';
  },[conversation?.session,stats,host,ambient?.armed,ambientMic,scribingNow,hands,work,previewPlaying,sessionDraws,documentWork,fromPhone,runtime.state,bgNow,thought?.active,thought?.turnId]);   // s5 (A4): the preview's state too
  useEffect(() => { sceneRef.current?.setActive(running); }, [running, stats]);
  // v6.8.3.5 — event horizon V4: publishes TAI's existing facts; owns no authority.
  const horizonFault = useTaiHorizon({ active, selected, running, visualReady: canWebgl && !failed && firstFrame, host, mode, runtime, reduced, settings: hz, sceneRef, frameRef, dockRef, dockEl, session: conversation?.session, ambient: vpLook ? vpLook.ambient : !!ambient?.armed && !ambient?.engaged });
  // v6.8.6.1: scribing draws like every other state (owner Mac: a reduced-motion core read as frozen, a 12 fps cap as
  // chunky). Each line LocAI Voice hears (≤ 2/s) is one soft pulse, so TIA visibly listens.
  useEffect(() => { sceneRef.current?.setReducedMotion(reduced); sceneRef.current?.setFrameCap(null); }, [reduced, stats]);
  useEffect(() => { if (!scribingNow || !scribeBeat) return; sceneRef.current?.react({ kind: 'pulse', cluster: 'interact', strength: 0.35 }); horizon.mark(0.3); }, [scribeBeat, scribingNow]);
  useEffect(() => { sceneRef.current?.setVolatility(volatility); }, [volatility]);
  useEffect(() => { sceneRef.current?.setDream({ shape: hz.dreamShape, chroma: hz.dreamChroma, fade: hz.dreamFade }); }, [hz.dreamShape, hz.dreamChroma, hz.dreamFade, stats]);   // v6.8.8.11 s2: `stats`, so a new renderer has them
  useEffect(() => {
    const s = sceneRef.current; if (!s) return;
    s.setAdaptive(quality === 'auto');
    s.setQuality(quality === 'auto' ? autoQuality() : quality);
  }, [quality]);

  // Live HUD readout while visible.
  useEffect(() => {
    if (!running || mode === 'minimized') return;
    const id = window.setInterval(() => { if (sceneRef.current) setStats(sceneRef.current.stats()); }, 500);
    return () => window.clearInterval(id);
  }, [running, mode]);

  // React to Test Lab events. While paused, missed events are summarized once on return.
  useEffect(() => {
    if (!active) return;
    const missed = recentTestLabEvents(lastSeen.current);
    if (missed.length && lastSeen.current) {
      const latest = missed[missed.length - 1];
      const r = reactionForEvent(latest.event);
      if (r) { sceneRef.current?.react(r.reaction); appendLog({ at: latest.at, cause: r.cause, effect: `${r.effect} (shown on return)`, source: 'missed' }); }
    }
    if (missed.length) lastSeen.current = missed[missed.length - 1].id;
    return subscribeTestLabEvents((e: StampedTestLabEvent) => {
      lastSeen.current = e.id;
      const r = reactionForEvent(e.event);
      if (!r) return;
      sceneRef.current?.react(r.reaction);
      appendLog({ at: e.at, cause: r.cause, effect: r.effect, source: 'event' });
    });
  }, [active, appendLog]);

  // Arrow keys rotate when the visualization has focus.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const m = ({ ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] } as Record<string, [number, number]>)[e.key];
      if (m) { e.preventDefault(); sceneRef.current?.rotateBy(m[0], m[1]); }
    };
    // Mini has one native keyboard target; keep its existing visual rotation on that target, without replaying keys.
    const keyboardTarget: HTMLElement = mode === 'minimized' && conversation ? summonRef.current ?? host : host;
    keyboardTarget.addEventListener('keydown', onKey);
    return () => keyboardTarget.removeEventListener('keydown', onKey);
  }, [host, mode, !!conversation]);

  const rehearse = (label: string, reaction: TaiReaction) => {
    sceneRef.current?.react(reaction);
    appendLog({ at: Date.now(), cause: `Rehearsal: ${label}`, effect: 'Owner-triggered preview of a reaction', source: 'rehearsal' });
  };
  // Mini's expand: back to her stage. Away from the Companion page it opens that page (the host navigates; she returns
  // to the stage when it shows, through the auto-dock rule above).
  const restore = () => { if (selected) { setMode('full'); return; } autoDocked.current = true; onOpenCompanion?.(); };
  // D10: on the preview she leans toward the selected object (a CSS variable read by 78-ui-blocks.css).
  const deskLook = (() => {
    if (!desk.on) return {};
    const dx = desk.facing && desk.place ? desk.facing.x - desk.place.x : 0, dy = desk.facing && desk.place ? desk.facing.y - desk.place.y : 0, d = Math.hypot(dx, dy) || 1;
    // B: a copy is being carried — she holds still and shows she is ready to take it (open the hand over her).
    return { 'data-tai-desk': 'on', 'data-tai-desk-receiving': desk.receiving ? 'on' : undefined, ...(desk.receiving ? { 'aria-label': 'TIA docked · ready to take the copy' } : {}),
      'data-tai-desk-facing': !desk.facing ? 'ahead' : dx < -0.02 ? 'left' : dx > 0.02 ? 'right' : 'ahead',
      style: { '--tai-desk-lean': `${desk.facing ? Math.max(-14, Math.min(14, dx * 40)).toFixed(1) : 0}deg`, '--tai-desk-dx': `${desk.facing ? (dx / d * 6).toFixed(1) : 0}px`, '--tai-desk-dy': `${desk.facing ? (dy / d * 6).toFixed(1) : 0}px` } as CSSProperties };
  })();
  const fallback = !canWebgl || failed;
  const summon = <button ref={summonRef} type="button" className="tai-dock-summon" data-tai-summon aria-haspopup="dialog" aria-expanded={whisperOpen}
            aria-label={whisperOpen ? 'Close the TIA composer' : 'Talk to TIA (Ctrl+Shift+Space)'} title={whisperOpen ? 'Close (Esc)' : 'Talk to TIA · Ctrl+Shift+Space'}
            onPointerDownCapture={e => { summonPointer.current = { x: e.clientX, y: e.clientY, moved: 0, cancelled: false }; }}
            onPointerMoveCapture={e => { const p = summonPointer.current; if (p) { p.moved += Math.abs(e.clientX-p.x)+Math.abs(e.clientY-p.y); p.x=e.clientX; p.y=e.clientY; } }}
            onPointerCancelCapture={() => { if (summonPointer.current) summonPointer.current.cancelled = true; }}
            onClick={e => {
              // taiScene receives the original pointer sequence first and owns its visual response. Match its drag
              // threshold; keyboard/native button activation (detail 0) stays intentional and needs no pointer forwarding.
              const p = summonPointer.current; summonPointer.current = null;
              if (e.detail && p && (p.cancelled || p.moved >= 5)) return;
              if (whisperOpen) closeWhisper(); else openWhisper();
            }}><div className="tai-dock-orb" ref={dockAt} data-tai-look-shape={lookShape}>{fallback && <StaticNet size={132} />}</div></button>;
  const spend = conversation?.session.spend;
  const metered = !!spend && spend.kind !== 'none' && spend.kind !== 'local-zero';

  if (!active) return null;


  type PctKey = 'opacity' | 'depth' | 'speechRipples' | 'warp' | 'hexBreath' | 'bend' | 'size' | 'drag' | 'ring' | 'tunnelDepth' | 'tunnelAccel' | 'tunnelShear' | 'tunnelGlow';
  const pctRange = (k: PctKey, label: string, min: number, max: number) => (
    <label className="tai-range" key={k}>
      <span>{label}</span>
      <input type="range" min={min} max={max} step={1} value={Math.round(hz[k] * 100)} disabled={!hz.enabled} onChange={e => setHz({ [k]: Number(e.target.value) / 100 })} aria-valuetext={`${Math.round(hz[k] * 100)} percent`} />
      <output>{Math.round(hz[k] * 100)}%</output>
    </label>
  );
  /* v6.8.8.12 (0.2): each figure is named (`data-hud`) and has room for its widest value (97-v68810-stage-drawer.css): the
     pill is anchored on the right, so a longer focus or a new number used to push every figure before it. */
  const hud = stats && (
    <dl className="tai-hud" aria-label="Renderer readout">
      <div data-hud="quality"><dt>Quality</dt><dd>{stats.quality}{quality === 'auto' ? ' · auto' : ''}</dd></div>
      <div data-hud="fps"><dt>Frame rate</dt><dd>{stats.fps || '—'} fps</dd></div>
      <div data-hud="energy"><dt>Energy</dt><dd>{stats.energy.toFixed(2)}</dd></div>
      <div data-hud="focus"><dt>Focus</dt><dd title={stats.focus ?? 'Rest'}>{stats.focus ?? 'Rest'}</dd></div>
      <div data-hud="bloom"><dt>Bloom</dt><dd>{stats.bloom ? 'on' : 'off'}</dd></div>
    </dl>
  );

  /* v6.8.3.3 #32 — the card opens toward the inside of the stage, so a node near the right or bottom edge does not
     push it past the frame's clip. The host's size is captured with the hover event (see onHover); only the offset
     direction flips, never the scene's coordinates. */
  const flipX = !!hover?.boxW && hover.x > hover.boxW * 0.62;
  const flipY = !!hover?.boxH && hover.y > hover.boxH * 0.72;
  const tooltip = hover && (
    <div className="tai-tip" data-tai-tip-flip={`${flipX ? 'x' : ''}${flipY ? 'y' : ''}` || undefined}
      style={{ left: hover.x + (flipX ? -14 : 14), top: hover.y + (flipY ? -14 : 14), transform: flipX || flipY ? `translate(${flipX ? '-100%' : '0'}, ${flipY ? '-100%' : '0'})` : undefined }} role="status">
      <strong>{hover.cluster}</strong> · {hover.role}
      <small>Visual grouping, not a model activation</small>
    </div>
  );

  /* v6.8.8.10 s5 (Gate A3, Ty 12-21 locked): the drawer's contents. No Minimize or Close here; one Motion card (the four render
     qualities as one segmented choice, with Calm motion and the system's reduced-motion setting said beside it); the three
     top sliders together on one card; the horizon, saving and the secondary folds below. */
  const rangeRow = (label: string, value: number, min: number, max: number, onChange: (v: number) => void, disabled = false) => (
    <label className="tai-range" key={label}>
      <span>{label}</span>
      <input type="range" min={min} max={max} step={1} value={Math.round(value * 100)} disabled={disabled} onChange={e => onChange(Number(e.target.value) / 100)} aria-valuetext={`${Math.round(value * 100)} percent`} />
      <output>{Math.round(value * 100)}%</output>
    </label>
  );
  const previewRow = (
    <div className="taui-preview-row" data-taui-visual-preview={previewPlaying ?? 'stopped'}>
      <Select label="Visual state preview" width="full" portal value={previewChosen} options={VISUAL_PREVIEW_STATES.map(x => ({ value: x.id, label: x.label }))} onChange={v => chooseVisualPreview(v as VisualPreviewId)} />
      {previewPlaying
        ? <button type="button" className="btn btn-ghost" data-taui-preview-action="stop" onClick={() => stopVisualPreview()}>Stop</button>
        : <button type="button" className="btn btn-primary" data-taui-preview-action="play" disabled={mode === 'closed' || liveNow} title={liveNow ? 'A live session is drawing her now.' : 'Presentation only: no microphone, nothing sent, no session.'} onClick={() => playVisualPreview(previewChosen)}>Play</button>}
    </div>
  );
  const controlsNode = (
          <div className="tai-controls" data-taui-drawer-controls>
              <Card title="Visual state preview" className="taui-drawer-section" data-taui-preview description="Shows TIA in one state, on the stage and in Mini, until you press Stop or a live session starts. Nothing listens, sends or starts.">{previewRow}</Card>
              <Card title="Motion" className="taui-drawer-section" data-taui-motion status={<span className="tai-chip is-passive" data-taui-motion-state={prefersReduced ? 'system' : calm ? 'calm' : 'full'}>{prefersReduced ? 'Reduced by your system' : calm ? 'Calm' : 'Full motion'}</span>}>
                <Segmented label="Render quality" fill columns={4} value={quality} tabs={[{ id: 'auto', label: 'Auto' }, { id: 'high', label: 'High' }, { id: 'balanced', label: 'Balanced' }, { id: 'low', label: 'Low' }]} onChange={q => setQuality(q as TaiQualityChoice)} />
                <CapabilitySwitch glyph="◌" label="Calm motion" blurb={prefersReduced ? 'Reduced motion follows your system setting.' : 'Reduce visual motion.'} hint="Does not change conversation or microphone state." on={calm || prefersReduced} disabled={prefersReduced} onToggle={setCalm}/>
              </Card>
              {openingFilm && <Card title="First Light" className="taui-drawer-section" data-taui-first-light>{openingFilm}</Card>}
              <Card title="Look" className="taui-drawer-section" data-taui-sliders>
                {rangeRow('Volatility', volatility, 0, 100, setVolatility)}
                {rangeRow('Horizon intensity', hz.intensity, 0, 150, v => setHz({ intensity: v }), !hz.enabled)}
                {rangeRow('Black point', hz.blackPoint, 0, 100, v => setHz({ blackPoint: v }), !hz.enabled)}
              </Card>
              {/* v6.8.8.11 s2 (Gate A; Ty 12-22, locked): the Dreaming look's three sliders. They draw her network, not the horizon. */}
              <Card title="Dreaming" className="taui-drawer-section" data-taui-dreaming description="How she looks while her sleep pass runs. Choose Dreaming in the preview above to watch it change.">
                {rangeRow('Shapeshift depth', hz.dreamShape, 0, 100, v => setHz({ dreamShape: v }))}
                {rangeRow('Chromatophore richness', hz.dreamChroma, 0, 100, v => setHz({ dreamChroma: v }))}
                {rangeRow('Camouflage fade', hz.dreamFade, 0, 100, v => setHz({ dreamFade: v }))}
              </Card>
              <fieldset className="tai-horizon-settings">
                <legend>Event horizon</legend>
                <CapabilitySwitch glyph="◉" label="Show horizon" blurb="Event Horizon visualization" hint="Presentation only; session authority stays with LocAI." on={hz.enabled} onToggle={enabled=>setHz({enabled})}/>
                <DetailPill title="Advanced horizon tuning" className="tai-horizon-advanced">
                  <SettingRow className="tai-cadence" label="Resting cadence" control={<Segmented label="Resting horizon cadence" value={hz.restFps === 30 ? '30' : '60'} tabs={[{ id: '60', label: '60 FPS · smooth' }, { id: '30', label: '30 FPS · comparison' }]} onChange={v => setHz({ restFps: v === '30' ? 30 : 60 })} />} />
                  <p className="tai-fine">Same geometry and animation clock; adaptive performance and Calm/reduced-motion rules still apply. Compare on this Mac; cloud rendering is not GPU acceptance.</p>
                  {horizonFault && <p role="status" data-horizon-fallback>{horizonFault}</p>}
                  {([['opacity', 'Opacity', 0, 100], ['depth', 'Depth', 0, 100], ['speechRipples', 'Speech light ripples', 0, 100]] as const).map(([k, label, min, max]) => pctRange(k, label, min, max))}
                  {/* v6.8.5.3 Gate D — the Hex Tunnel, tuned live: the running tunnel reads these every frame. */}
                  <div className="tai-tunnel-settings" data-tai-tunnel-settings role="group" aria-label="Hex Tunnel">
                    {([['tunnelQuickMs', 'Tunnel duration (menu)', 300, 900], ['tunnelAskMs', 'Tunnel duration (TIA asks)', 400, 1400]] as const).map(([k, label, min, max]) => (
                      <label className="tai-range" key={k}>
                        <span>{label}</span>
                        <input type="range" min={min} max={max} step={10} value={Math.round(hz[k])} disabled={!hz.enabled} onChange={e => setHz({ [k]: Number(e.target.value) })} aria-valuetext={`${Math.round(hz[k])} milliseconds`} />
                        <output>{Math.round(hz[k])} ms</output>
                      </label>
                    ))}
                    {([['tunnelDepth', 'Tunnel depth', 0, 150], ['tunnelAccel', 'Tunnel acceleration', 0, 150], ['tunnelShear', 'Tunnel rotation', 0, 150], ['tunnelGlow', 'Tunnel brightness', 0, 150]] as const).map(([k, label, min, max]) => pctRange(k, label, min, max))}
                    <div className="tai-tunnel-preview">
                      <button type="button" className="btn btn-ghost" data-tai-action="play-tunnel" disabled={!hz.enabled || reduced} onClick={() => horizon.tunnel(tunnelPreviewKind, { preview: true })}
                        title={reduced ? 'Reduced motion: navigation uses a short crossfade, no tunnel.' : 'Preview only: no navigation, nothing sent, spent or captured.'}>Play tunnel</button>
                      <Segmented label="Preview as" value={tunnelPreviewKind} tabs={[{ id: 'quick', label: 'as menu navigation' }, { id: 'ask', label: 'as TIA-requested' }]} onChange={setTunnelPreviewKind} />
                    </div>
                  </div>
                  {([['warp', 'Minimize warp', 0, 100], ['hexBreath', 'External hex breath', 0, 100], ['bend', 'Bend', 0, 160], ['size', 'Horizon size', 85, 130], ['drag', 'Frame drag', 0, 120], ['ring', 'Photon ring', 0, 150]] as const).map(([k, label, min, max]) => pctRange(k, label, min, max))}
                  <button type="button" className="btn btn-ghost" onClick={() => setHz({ ...HORIZON_DEFAULTS, dreamShape: hz.dreamShape, dreamChroma: hz.dreamChroma, dreamFade: hz.dreamFade })}>Reset horizon</button>
                </DetailPill>
              </fieldset>
              {appearance && <div className="tai-appearance-save" data-tai-appearance-save>
                <button type="button" className="btn btn-primary" disabled={saveState.kind === 'saving'} onClick={() => void saveLook()}>{saveState.kind === 'saving' ? 'Saving…' : 'Save appearance'}</button>
                {saveState.kind === 'error'
                  ? <p className="tai-fine" role="alert" data-appearance-state="error">Not saved: {saveState.text}</p>
                  : <p className="tai-fine" role="status" data-appearance-state={!savedNormalized ? 'none' : sameAppearance(savedNormalized, currentLook) ? 'saved' : 'unsaved'}>
                    {!savedNormalized ? 'Not saved yet: after a restart TIA starts with the default look.' : sameAppearance(savedNormalized, currentLook) ? 'Saved. TIA comes back looking like this, mini and full.' : 'Unsaved changes. Save to keep them after a restart.'}
                  </p>}
                <p className="tai-fine">Saves render quality, volatility, Calm motion, Dreaming and the Event Horizon. Automatic slow-frame step-downs and your system's reduced-motion setting are never saved.</p>
                {appearance.panel && <SavedAppearanceFold>{appearance.panel}</SavedAppearanceFold>}
              </div>}
            </div>
  );
  const reactionsNode = (
              <div className="tai-reactions" aria-live="polite">
                <h3>What TIA reacted to</h3>
                {log.length === 0
                  ? <p className="tai-empty">Nothing yet. Type a / command or talk to TIA — it reacts only to real events.</p>
                  : <ol>{log.map(r => (
                    <li key={r.id} data-reaction-source={r.source}>
                      <span className="tai-cause">{r.cause}</span>
                      <span className="tai-effect">{r.effect}</span>
                      <time dateTime={new Date(r.at).toISOString()}>{new Date(r.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })}</time>
                    </li>
                  ))}</ol>}
              </div>
  );
  const rehearseNode = (
              <div className="tai-rehearse">
                <h3>Rehearse a reaction</h3>
                <p>Preview how TIA responds without a real event. Rehearsals are labelled in the log.</p>
                <div className="tai-rehearse-grid">
                  <button type="button" className="btn btn-ghost" onClick={() => rehearse('route to Generate', { kind: 'focus', cluster: 'generate' })}>Route → Generate</button>
                  <button type="button" className="btn btn-ghost" onClick={() => rehearse('handoff to Hub', { kind: 'handoff', cluster: 'hub' })}>Handoff → Hub</button>
                  <button type="button" className="btn btn-ghost" onClick={() => rehearse('audition deliberating', { kind: 'deliberate', clusters: ['interact', 'projects', 'collaborate'] })}>Deliberate</button>
                  <button type="button" className="btn btn-ghost" onClick={() => rehearse('audition settled', { kind: 'settle', cluster: 'interact', ok: true })}>Settle</button>
                  <button type="button" className="btn btn-ghost" onClick={() => rehearse('provider highlighted', { kind: 'pulse', cluster: 'generate', strength: 1 })}>Provider highlight</button>
                  <button type="button" className="btn btn-ghost" onClick={() => rehearse('return to rest', { kind: 'focus', cluster: null })}>Rest</button>
                </div>
              </div>
  );
  const renderer = <>{controlsNode}<div className="tai-columns">{reactionsNode}{rehearseNode}</div></>;

  // v6.8.7.1.3 (Ty): on the full stage the summary display is a popover above the running transcript (TaiStage), so the
  // stage rail keeps only the status lines; the stage-less panel keeps it here as before.
  /* v6.8.8.10 s5 (Gate A): what she is doing (a simulation and its Stop, a native build) stays on the stage itself, at its
     upper left; the renderer's own status line goes into the Visuals drawer with the graphics. */
  const stageStatus = <>{handsLive ? handsStatus : doingOnStage}{handsStop}{nativeBuilding && <p className="tai-liveness" role="status" data-tai-native-building>{nativeBuilding}</p>}</>;   // Z0.6: no queued or background line on the bare stage
  const rendererStatus = (
          <p className="tai-liveness" role="status" data-tai-liveness={fallback ? 'fallback' : firstFrame ? 'ready' : mode === 'closed' ? 'closed' : 'starting'}>
            {fallback ? 'Still network · 3D unavailable' : mode === 'closed' ? 'Renderer closed' : firstFrame ? 'First frame rendered · local visualization' : 'Starting visualization…'}
          </p>
  );
  const livenessLines = <>{stageStatus}{rendererStatus}</>;
  const liveness = <>{livenessLines}{liveView}</>;
  const stageFrame = (
    <>
          <div className="tai-stage-frame" ref={frameRef}>
            {mode === 'closed' ? (
              <div className="tai-asleep">
                <p>TIA is closed. The renderer is released and nothing is running.</p>
                <button type="button" className="btn btn-primary" data-tai-action="wake" onClick={() => setMode('full')}>Wake TIA</button>
              </div>
            ) : fallback ? (
              <div className="tai-fallback" data-tai-fallback>
                <StaticNet />
                <p>{failed ? `The 3D visualization stopped (${failed}).` : 'This browser has no WebGL, so TIA is shown as a still network.'} Reactions are still recorded below.</p>
                {failed && <button className="locai-pill" onClick={retryRenderer}>Retry visualization</button>}
              </div>
            ) : mode === 'full' ? (
              <div className="tai-slot" ref={slotRef}>{tooltip}{handsAction && <HandsActionOverlay look={handsAction} />}</div>
            ) : (
              <div className="tai-away">
                <p>TIA is docked in the corner and still live.</p>
                <button type="button" className="btn btn-ghost" data-tai-action="restore" onClick={() => setMode('full')}>Bring TIA back here</button>
              </div>
            )}

          </div>

    </>
  );
  const honesty = (
          <p className="tai-honesty">
            A product visualization language for TIA. Nodes, clusters and pulses are not model internals or neural activations;
            clusters stand for LocAI destinations and motion follows real LocAI events and your own interaction.
            TIA cannot open, send, spend or choose anything. The composer is LocAI's: it opens and prefills only when you act, and voice never acts.
          </p>
  );

  return (
    <>
      {conversation && diagnosticsHost && portalTo(diagnosticsHost, <DetailPill title="Graphics reaction previews" className="taui-fold" data-tai-rehearsal>{rehearseNode}</DetailPill>)}
      {/* v6.8.5 (TAI Tuning): the stage stays mounted, hidden, while another Test Lab view is open, so the live session
          controls in the rail, an unsaved behavior prompt and the chosen transport survive the switch (#54, #60). */}
      {conversation && stageVisible && stageHost !== null && portalTo(stageHost,
        <TaiStage hidden={!selected} onWake={() => setMode('full')} readoutSeat={readoutSeat} conversation={stageConversation!} composerHeld={whisperOpen ? heldHeight : null} mode={mode} stageFrame={imageDraft ? <TaiImageDrop {...imageDraft} enabled={active && selected && mode === 'full'}>{stageFrame}</TaiImageDrop> : stageFrame} liveness={stageStatus} rendererStatus={rendererStatus} liveView={liveView} controls={controlsNode} reactions={reactionsNode}
          hud={mode === 'full' && !fallback ? hud : null} honesty={honesty} lifecycle={lifecycle} renderSettings={renderSettings} workingMode={workingMode} />)}
      {selected && stageVisible && !conversation && (
        <section className="tai-panel" aria-label="TIA Companion experiment" data-tai-mode={mode}>
          {stageFrame}
          {liveness}
          {renderer}
          {honesty}
          {lifecycle}
        </section>
      )}

      {mode === 'minimized' && portalTo(deskHost ?? undefined, (
        <div className="tai-dock" aria-label="TIA docked" data-tai-dock data-tai-whisper-open={whisperOpen || undefined} {...deskLook}>
          {/* v6.8.5.3 Gate P — the Mini is a drop target too, and its composer's "+" reaches this same picker. */}
          {conversation ? (imageDraft ? <TaiImageDrop {...imageDraft} enabled={active && mode === 'minimized'}>{summon}</TaiImageDrop> : summon)
            : <div className="tai-dock-orb" ref={dockAt} data-tai-look-shape={lookShape}>{fallback && <StaticNet size={132} />}</div>}
          {stackOpen && conversation && (
            <div ref={whisperRef} className={`tai-whisper${whisperOpen ? '' : ' is-preview'}`} data-tai-whisper data-tai-mini-stack={whisperOpen ? 'composer' : 'preview'} data-side={whisperPos?.side}
              {...(whisperOpen ? { role: 'dialog', 'aria-label': 'Talk to TIA' } : {})}
              style={whisperPos ? { left: whisperPos.left, top: whisperPos.top, width: whisperPos.width, ['--tai-stack-max' as string]: `${whisperPos.maxH}px` } : { opacity: 0, pointerEvents: 'none' }}
              onKeyDownCapture={e => {
                if (!whisperOpen) return;
                // React portals keep their logical parent. Let the deliberate menu consume its own Escape first.
                const target=e.target as HTMLElement;
                if(typeof target?.closest==='function'&&target.closest('[data-tai-voice-popup], [data-composer-destination-popup]'))return;
                if (e.key === 'Escape' && !e.currentTarget.querySelector('#tl-commands')) { e.preventDefault(); e.stopPropagation(); closeWhisper(); }
              }}>
              {/* v6.8.8.7 s4 (D2): the start brief in quiet hours */}
              <MiniBrief />
              {approvalWaiting && <div className="tai-mini-approvals" data-tai-mini-approvals data-anchored-inline>{conversation.approvals}</div>}
              {termsWaiting && <div className="tai-mini-approvals" data-tai-mini-terms>{conversation.termsCard}</div>}
              {previewOpen && preview && <MiniPreview lines={preview} onOpen={() => { setMiniConversationOpen(true); openWhisper(); }} />}
              {whisperOpen && convoOpen && <MiniConversation session={conversation.session} action={working ? `Simulation · ${hands!.state}` : doing ?? null} liveView={liveView} />}
              {whisperOpen && (conversation.renderComposer ? conversation.renderComposer('mini', { autoFocus: true }) : conversation.composer)}
            </div>
          )}
          {/* v6.8.8.4 Gate B (5): her action line (a simulation, a job, a lookup) is in the composer stack's preview, placed
              with the composer, not floating text of its own under the orb. */}
          {fallback && <span className="tai-dock-status" role="status">Still network · 3D unavailable</span>}
          {conversation && !['idle', 'stopped', 'error'].includes(conversation.session.state) && conversation.session.mode !== 'text' && (
            <span className="tai-dock-live" role="status" data-tai-dock-live>
              {ambientMic === 'hot' ? `● Ambient microphone on · listening for "${ambient!.wakePhrase}"` : ambientMic === 'armed' && !runtime.micOn ? `◌ Ambient armed · microphone off` : runtime.micOn ? `● Mic on${conversation.session.privacy.egress === 'google-live' ? ' · Google' : conversation.session.privacy.egress === 'xai-realtime' ? ' · xAI' : conversation.session.privacy.egress === 'openai-live' ? ' · OpenAI' : ''}` : runtime.fixture ? 'Rehearsal · no audio' : 'Mic off'} · {ambient?.armed && !ambient?.engaged && (runtime.state === 'listening' || runtime.state === 'rest') ? stateWord ?? 'ambient' : runtime.state === 'listening' && !runtime.micOn ? 'waiting' : stateWord ?? runtime.state}
              {/* v6.8.5.3 Gate A — a session that continues across routes keeps its spend state visible too. */}
              {/* v6.8.8.10 s5 (0.7): the same figure as the top bar's chip, handed in by the host (dockSpendUsd: a Gemini Live
                 session's usage, which its meter's estimateUsd never holds), so Mini-TIA and the chip never disagree. */}
              {metered ? <span data-tai-dock-spend> · {dockSpendUsd != null ? `~$${dockSpendUsd.toFixed(2)} est.` : 'spend unknown'}</span> : null}
            </span>
          )}
          {/* v6.8.8.11 s2 (Gate A; Ty 12-22, locked): with no spoken conversation open she still says what she is doing by herself. */}
          {stateWord && !vpLook && !(conversation && !['idle', 'stopped', 'error'].includes(conversation.session.state) && conversation.session.mode !== 'text') && (
            <span className="tai-dock-live" role="status" data-tai-dock-live data-tai-dock-background={bgNow ?? undefined}>{stateWord}</span>
          )}
          {conversation?.termsPill}
          <ResearchPill />
          {startLine && <span className="tai-dock-status" role="alert" data-tai-dock-start-error title={startLine}>{startLine}</span>}
          {nativeBuilding && !startLine && <span className="tai-dock-status" role="status" data-tai-native-building>{nativeBuilding}</span>}
          {handsStop}
          {/* v6.8.8.2 E2: the browser task's live view is in the drawer the bubble opens, its state line in the bubble. */}
          <div className="tai-dock-actions" role="group" aria-label="Mini TIA controls">
            {dockBadge}
            {!whisperOpen && conversation && !['idle', 'stopped', 'error'].includes(conversation.session.state) && (replyInProgress(conversation.session)
              ? <button type="button" className="btn btn-ghost" data-tai-action="stop-reply" onClick={conversation.onInterrupt} aria-label="Stop reply" title="Stop reply; keep the session"><span aria-hidden="true">■</span></button>
              : <button type="button" className="btn btn-ghost" data-tai-action="end-session" onClick={conversation.onStop} aria-label="End session" title="End session"><span aria-hidden="true">⏻</span></button>)}
            {/* v6.8.7.1 D6: icon buttons from the shared block; aria-labels unchanged, tooltips added. */}
            <IconButton icon="restore" data-tai-action="restore" onClick={restore} label={selected ? 'Restore TIA to her stage' : 'Open TIA Companion'} title={selected ? 'Restore' : 'Open Companion'} />
            <IconButton ref={moveButton} icon="move" data-tai-action="move" onClick={startMove} label="Move TIA: choose where she rests" title="Move" aria-haspopup="dialog" aria-expanded={!!moving} />
            <IconButton icon="close" data-tai-action="close" onClick={() => setMode('closed')} label="Close TIA" title="Close" />
          </div>
          {desk.on && desk.bubble && <Surface level={2} as="div" className="tai-desk-bubble" role="status" data-tai-desk-bubble data-side={desk.place && desk.place.x > 0.5 ? 'left' : 'right'}><p className="ui-note">{desk.bubble.text}</p></Surface>}
        </div>
      ))}
      {moving && (
        <div ref={moveLayer} className="tai-move-layer" role="dialog" aria-modal="true" aria-label="Choose where TIA rests" tabIndex={-1} data-tai-move
          onPointerMove={e => aimMove(e.clientX, e.clientY)}
          onClick={e => endMove(true, { x: e.clientX, y: e.clientY })}
          onContextMenu={e => { e.preventDefault(); endMove(false); }}
          onKeyDown={e => {
            const step = e.shiftKey ? 96 : 24, d = ({ ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] } as Record<string, [number, number]>)[e.key];
            if (d) { e.preventDefault(); aimMove(moving.x + d[0], moving.y + d[1]); }
            else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); endMove(true); }
            else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); endMove(false); }
          }}>
          <div className="tai-move-ghost" data-valid={moving.ok ? 'true' : 'false'} aria-hidden
            style={{ left: moving.x, top: moving.y, width: moverRef.current?.orbSize() ?? 180, height: moverRef.current?.orbSize() ?? 180 }} />
          <p className="tai-move-hint" role="status">{moving.ok ? 'Click to place TIA here' : 'TIA can’t rest over a composer, rail or dialog'} · Arrow keys + Enter · Esc cancels</p>
        </div>
      )}
    </>
  );
}

const portalTo = (el: HTMLElement | undefined, node: ReactNode) => el ? createPortal(node, el) : node;

/* ── v6.8.3.1 G-01 — TAI STAGE: the Test Lab prototype of LocAI's future home screen ─────────────────────────────
   TAI is the unboxed centre. Around it, panes sit where a home screen would put them: what this experiment is
   (left), how TIA listens and speaks (right), and one floating composer under the orb. Presentation only: the
   session, composer and lifecycle are all owned by the host and arrive as nodes and callbacks. */
/** v6.8.6.3 Gate C — saved appearances, moved here from the retired TAI Tuning → Appearance area. The file view mounts
 *  only while this fold is open, so it reads the saved file exactly when the owner looks, as it did before. */
function SavedAppearanceFold({ children }: { children: ReactNode }) {
  return <DetailPill lazy title="Saved appearance" className="taui-fold" data-tai-saved-appearance>{children}</DetailPill>;
}

function TaiStage({ hidden = false, onWake, readoutSeat = null, conversation, composerHeld = null, mode, stageFrame, liveness, rendererStatus, liveView, controls, reactions, hud, honesty, lifecycle, renderSettings, workingMode }: {
  hidden?: boolean; onWake?: () => void; /** the header row's seat for her readout (TestLabShell) */ readoutSeat?: HTMLElement | null; conversation: TaiConversationProps; composerHeld?: number | null; mode: string; stageFrame: ReactNode; liveness: ReactNode; rendererStatus?: ReactNode; liveView?: ReactNode; controls: ReactNode; reactions: ReactNode;
  hud?: ReactNode; honesty: ReactNode; lifecycle?: ReactNode; context?: ReactNode; renderSettings?: (content:ReactNode)=>ReactNode; workingMode?: ReactNode;
}) {
  const parts = useTaiConversationParts(conversation);
  // v6.8.8.6 4B: the transcript stays clear of the composer, however tall the composer is (stageLayout.ts says why).
  const stageBox = useRef<HTMLDivElement | null>(null), conversationBox = useRef<HTMLDivElement | null>(null);
  useComposerClearance(stageBox, conversationBox);
  useStagePlan(stageBox, conversationBox);   // v6.9 s7 (B3): she and her words never share a pixel
  const settings=<section className="tai-contextual-settings" aria-label="TIA contextual settings" data-tai-contextual-settings>
    {/* v6.8.8.6 Gate R, Ty's order (12-05; it replaces G2b's): 1 Working mode, 2 Conversation style, 3 the brain cards,
        4 the selected model's parameters, 5 the cost line and the "macOS recognizes and speaks…" text (what starting a
        session needs). v6.8.8.11 s5 (Gate B; Ty 12-22, locked): the rail is what matters right now. The Deep brain choice sits
        above the parameters it decides; "How TIA is set up" is gone (it read back what stands above it); Tools, Wake phrases,
        Shortcuts and Readiness open from quiet pills; links to her pages close it (TaiAppHost, the rail's usage slot). */}
    <h3>TIA · intelligence &amp; session</h3>{workingMode}{parts.stylePanel}{parts.interrupt}{parts.cardsPanel}{parts.brainSettingsPanel}{parts.parametersPanel}
    {parts.sessionStartPanel}
    <div className="tai-rail-folds" data-tai-rail-folds="session">
      <DetailPill title="Tools" data-tai-rail-fold="tools">{parts.tools()}</DetailPill>
      {parts.wakePanel}
    </div>
    {parts.historyPanel}
    {parts.diagnosticsPanel}
    {parts.usage}
  </section>;
  return (
    <section className="tai-panel" aria-label="TIA Companion experiment" data-tai-mode={mode} data-taui hidden={hidden} style={hidden ? { display: 'none' } : undefined} data-taui-settings={renderSettings?'contextual':'inline'} data-taui-live={parts.live ? 'live' : 'idle'}>
      {/* v6.8.8.10 s5 (Gate A, Ty 12-21 locked): no left pane. TIA and the composer are centred on the stage between the side
          list and the settings rail; the graphics live in the Visuals drawer that slides out of the upper-right readout. */}
      <div className="taui-center">
        {/* v6.9 s7 (B4; Ty): her readout sits in the page's header row, beside Focus stage, and the stage's upper right is free. */}
        <StageReadoutDrawer hud={hud} seat={hidden ? null : readoutSeat}>
            <section className="taui-readout ui-detail-section" data-taui-readout data-taui-visual-controls>{controls}</section>
            {rendererStatus}
            <div className="taui-drawer-folds">
              <DetailPill title="What TIA reacted to" className="taui-fold" data-taui-reactions>{reactions}</DetailPill>
              <DetailPill title="About this visualization" className="taui-fold taui-about" data-taui-about>{honesty}</DetailPill>
              {lifecycle && <DetailPill title="Owner evaluation" className="taui-fold taui-owner-eval" data-owner-eval>{lifecycle}</DetailPill>}
            </div>
        </StageReadoutDrawer>
        {liveness && <div className="taui-status-slot" data-taui-status>{liveness}</div>}
        {mode === 'full' && conversation.termsPill && <div className="taui-terms-corner" data-taui-terms-corner>{conversation.termsPill}</div>}
        {/* asleep she has no ring for the card to stand beside: what waits is here, and a press on it wakes her with the card open */}
        {mode === 'closed' && conversation.termsAsleep && <div className="taui-terms-corner" data-taui-terms-corner="asleep" onClick={onWake}>{conversation.termsAsleep}</div>}
        {/* v6.8.7.1.3 (Ty): TAI's summary display, with the same controls as MiniTAI, floats just above the transcript. */}
        <div className="taui-stage" ref={stageBox}>{stageFrame}{liveView != null && <div className="taui-live-pop" data-taui-live-pop>{liveView}</div>}{parts.streamer}</div>
        <div className="taui-conversation" aria-label="TIA conversation" ref={conversationBox}>
          {/* v6.8.5.2: while the Mini composer holds the one composer, this space keeps its height (the stage never moves). */}
          <div className="taui-composer" data-taui-composer-held={composerHeld != null ? '' : undefined} style={composerHeld != null ? { minHeight: composerHeld } : undefined}>
            {composerHeld != null ? <p className="tai-fine taui-composer-away">The composer is open beside the docked TIA.</p> : conversation.renderComposer ? conversation.renderComposer('full') : conversation.composer}
          </div>{conversation.approvals}{conversation.vision}{parts.inspector}
        </div>
      </div>
      {renderSettings ? renderSettings(settings) : <aside className="taui-rail taui-rail-session" aria-label="Voice and session">{settings}</aside>}
    </section>
  );
}
