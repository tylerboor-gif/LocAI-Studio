/* ── useTaiHorizon (V4) ──────────────────────────────────────────────────────
 * The only touch point in TaiCompanion. Publishes facts TAI already has, mounts
 * the dedicated horizon canvas while TAI is present (app-wide since v6.8.5.3), places the mini
 * ring in the dock, and turns real playback receipts into ring marks. Owns no
 * authority: nothing here starts, stops, routes, speaks or spends.
 */
import { useEffect, useRef, useState, type RefObject } from 'react';
import { ENERGY_MAX, type TaiRuntimeVisual } from '../taiModel';
import type { TaiScene } from '../taiScene';
import type { TaiSessionV1 } from '../../../utils/tai/sessionProtocol';
import { horizon, GEOMETRY, type HorizonMode, type HorizonSettings, type HorizonState } from './horizonBus';
import { mountHorizonCanvas, type HorizonCanvas } from './horizonCanvas';
import { DockRing } from './dockRing';

/** TaiScene.restScale(): shell = 0.38 of the host's shorter side (0.42 compact). */
const SHELL = { full: 0.38, compact: 0.42 } as const;

/** Read by Diagnostics / the harness; null when not mounted. */
export const horizonCanvasRef: { current: HorizonCanvas | null } = { current: null };

export interface UseTaiHorizonOptions {
  active: boolean; selected: boolean; running: boolean; visualReady: boolean; host: HTMLElement; mode: HorizonMode;
  runtime: TaiRuntimeVisual; reduced: boolean; settings: HorizonSettings;
  /** v6.8.5 M9 — ambient listening is armed: listening and rest show the ambient expression. */
  ambient?: boolean;
  sceneRef: RefObject<TaiScene | null>; frameRef: RefObject<HTMLDivElement | null>; dockRef: RefObject<HTMLDivElement | null>;
  session?: TaiSessionV1;
}

/** The state the horizon shows: ambient replaces listening and rest while ambient listening is armed. */
export const horizonStateFor = (state: TaiRuntimeVisual['state'], ambient = false): HorizonState => (ambient && (state === 'listening' || state === 'rest' || state === 'transcribing') ? 'ambient' : state as HorizonState);

export function useTaiHorizon(o: UseTaiHorizonOptions): string | null {
  const [fault, setFault] = useState<string | null>(null);
  const present = o.active && o.visualReady && o.settings.enabled && o.mode !== 'closed';
  const modeRef = useRef(o.mode); modeRef.current = o.mode;
  const runningRef = useRef(o.running); runningRef.current = o.running;

  useEffect(() => {
    if (!present) return;
    horizon.publish({ mode: o.mode, state: horizonStateFor(o.runtime.state, o.ambient), micOn: o.runtime.micOn, reduced: o.reduced, settings: o.settings });
    const detach = horizon.attach({
      iris: (open, presence) => {
        if (modeRef.current !== 'full' || presence < .003) { o.host.style.clipPath = ''; return; }
        // The reference's iris reveals the existing neural core through its opening. Clip the host, not TaiScene:
        // the blades remain on the existing background horizon canvas, with no foreground renderer or extra RAF.
        const strength = Math.min(1, presence * 2);
        // TaiScene and the horizon use the shorter host side. Percentage radii on both axes would turn the
        // opening into an ellipse on a rectangular stage; express the same pixel radius in each axis instead.
        const w = o.host.clientWidth, h = o.host.clientHeight; if (w < 2 || h < 2) return;
        const aperture = .38 * Math.min(w, h) * GEOMETRY.horizonToShell * horizon.state.settings.size * open * .90;
        const cover = Math.hypot(w, h);
        const radius = cover + (aperture - cover) * strength;
        const rotation = -.35 + (1 - open) * 1.1;
        const points = Array.from({ length: 7 }, (_, i) => {
          const a = rotation + i * Math.PI * 2 / 7;
          return `${(50 + Math.cos(a) * radius / w * 100).toFixed(2)}% ${(50 + Math.sin(a) * radius / h * 100).toFixed(2)}%`;
        }).join(',');
        const clip = `polygon(${points})`; if (o.host.style.clipPath !== clip) o.host.style.clipPath = clip;
      },
      anchor: () => {
        if (!o.host.isConnected) return null;
        const r = o.host.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return null;
        const f = modeRef.current === 'minimized' ? SHELL.compact : SHELL.full;
        return { x: r.left + r.width / 2, y: r.top + r.height / 2, radius: f * Math.min(r.width, r.height) };
      },
      // Gate S: continuous energy, read by the horizon's own frame (replaces a 250 ms rounded publish = 4 Hz staircase).
      energy: () => { const sc = runningRef.current ? o.sceneRef.current : null; return sc ? Math.min(1, sc.energyLevel() / ENERGY_MAX) : 0; },
      stage: () => {
        const el = o.frameRef.current;
        if (!el?.isConnected) return null;
        const r = el.getBoundingClientRect();
        return r.width > 2 ? { x: r.left, y: r.top, w: r.width, h: r.height } : null;
      },
    });
    let canvas: HorizonCanvas | null = null;
    // v6.8.5.3 Gate A: one canvas for TAI's whole lifetime (full and Mini, every route); it idles while nothing shows.
    try { canvas = mountHorizonCanvas(setFault); } catch { setFault('Horizon unavailable; original backdrop preserved.'); }
    horizonCanvasRef.current = canvas;
    const inv = () => horizon.invalidate();
    window.addEventListener('resize', inv);
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(inv);
    ro?.observe(o.host);
    if (o.frameRef.current) ro?.observe(o.frameRef.current);
    return () => { window.removeEventListener('resize', inv); ro?.disconnect(); canvas?.dispose(); horizonCanvasRef.current = null; o.host.style.clipPath = ''; detach(); };
  }, [present, o.host, o.frameRef]);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const set = () => horizon.publish({ dark: !!mq?.matches });
    set(); mq?.addEventListener('change', set);
    return () => mq?.removeEventListener('change', set);
  }, []);

  useEffect(() => {
    horizon.publish({ mode: o.active ? o.mode : 'closed', state: horizonStateFor(o.runtime.state, o.ambient), micOn: o.runtime.micOn, reduced: o.reduced, settings: o.settings });
  }, [present, o.selected, o.active, o.mode, o.runtime.state, o.runtime.micOn, o.reduced, o.settings, o.ambient]);

  useEffect(() => {
    const el = o.dockRef.current;
    if (!present || o.mode !== 'minimized' || !el) return;
    try { const ring = new DockRing(el); return () => ring.dispose(); } catch { setFault('Mini horizon unavailable; neural TAI remains usable.'); }
  }, [present, o.mode, o.dockRef]);

  // Real playback receipts → marks. Fixture dialogue is not speech and emits none.
  const heard = useRef<{ id: string | null; words: number }>({ id: null, words: 0 });
  useEffect(() => {
    const s = o.session;
    if (!s || !o.runtime.speaking || o.runtime.fixture) { heard.current = { id: null, words: 0 }; return; }
    const turn = s.turns.find(t => t.role === 'assistant' && t.responseId === s.playbackResponseId);
    if (!turn || turn.role !== 'assistant') return;
    const words = turn.heardText.trim() ? turn.heardText.trim().split(/\s+/).length : 0;
    if (heard.current.id !== turn.responseId) heard.current = { id: turn.responseId, words: 0 };
    const added = words - heard.current.words;
    if (added > 0) { horizon.mark(Math.min(1, 0.45 + 0.15 * added)); heard.current.words = words; }
  }, [o.session, o.runtime.speaking, o.runtime.fixture]);
  return fault;
}
