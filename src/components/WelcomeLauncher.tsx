// ── Welcome launcher (v5.2.0) ────────────────────────────────────────────────
// A door, not a generator. Provider destination cards (cloud + Compare + the
// local backend that is actually live), a branding banner separate from the
// hero, and sixteen random stills from the archive. The prompt box, intent
// chips and Make-it button left with the idea that Welcome should generate.
// Generation lives in the space you open.
//
// Doors follow the provider spaces registered by the application.
// Forge and unComfy stay two spaces. Welcome collapses them to whichever is
// holding the GPU, defaulting to unComfy because that is how the app boots.

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { PROVIDER_SPACE } from '../utils/promptScope';
import { useArchiveThumb } from '../utils/archiveThumb';
import type { SpaceId } from '../spaces';
import { APP_VERSION } from '../types';
import { rippleAt, rippleFromEvent } from '../surface/useImpulse';
import { getTier } from '../surface/tier';
import { spaceConfig, SPACE_TINT } from '../spaces';
import type { CompareMode } from '../nav';
import type { GlobalDestinationId } from '../globalNavigation';
import { compareSplit, SPEAKER_TINTS } from './StudioTopBar';

/** v4.4 — cycled on the strip's 15s beat. Statements of fact about the product,
 *  not marketing: the launcher is the first thing a new user reads. */
const EYEBROW_LINES = [
  'Everything runs where you tell it to',
  'Your engines, one workspace',
  'Local first — nothing leaves unless you send it',
  'Your archive stays on this machine',
];

const COMPARE_SPEAKERS: Array<keyof typeof SPEAKER_TINTS> = [
  'xai', 'gpt', 'gemini', 'kimi', 'anthropic',
];

const DOOR_BLURB: Record<SpaceId, string> = {
  xai: 'Chat & imagine',
  gpt: 'OpenAI',
  gemini: 'Google',
  kimi: 'Moonshot',
  claude: 'Anthropic',
  deepseek: 'DeepSeek',
  zai: 'Z.ai · GLM',
  alibaba: 'Alibaba · Qwen',
  projects: 'Files, memory, any model',
  compare: 'All at once',
  roundtable: 'Collaborative tables',
  hub: 'A crew, one goal',
  forge: 'Local GPU',
  comfy: 'Local GPU',
};

interface Recent {
  id: string;
  thumbnailUrl?: string;
  outputUrl?: string;
  provider?: string;
  mode?: string;
  model?: string;
  timestamp?: number;
  prompt?: string;
}

/** v6.4.3 (§12) — a door is a global destination, or one of the local backends. */
export type WelcomeDoor =
  | { kind: 'destination'; id: GlobalDestinationId; label: string; blurb: string; tint: string }
  | { kind: 'space'; id: SpaceId };

/** The six destinations, in top-bar order. */
const GLOBAL_DOORS: WelcomeDoor[] = [
  { kind: 'destination', id: 'generate', label: 'Generate', blurb: 'Images, video, references', tint: SPACE_TINT.xai },
  { kind: 'destination', id: 'interact', label: 'Interact', blurb: 'Chat & code, any provider', tint: SPACE_TINT.gpt },
  { kind: 'destination', id: 'projects', label: 'Projects', blurb: 'Durable work with sources', tint: SPACE_TINT.projects },
  { kind: 'destination', id: 'compare', label: 'Compare', blurb: 'Ask several at once', tint: '#6366f1' },
  { kind: 'destination', id: 'hub', label: 'Hub', blurb: 'Run a crew on a job', tint: SPACE_TINT.hub },
  { kind: 'destination', id: 'accounts', label: 'Accounts', blurb: 'Keys, spend, connections', tint: '#8b8f98' },
];

interface Props {
  onOpenAbout?: () => void;
  onLaunch: (space: SpaceId, page: string, compareMode: CompareMode | undefined, prompt: string) => void;
  /** v6.4.3 (§12) — routes through the app's own destination switcher. */
  onOpenDestination: (id: GlobalDestinationId) => void;
  unavailable: Partial<Record<SpaceId, string>>;
  gpuHolder: 'forge' | 'comfy' | null;
  onExit: () => void;
  onOpenGallery: () => void;
  recents: Recent[];
  onOpenRecent: (id: string) => void;
  onRedoRecent?: (id: string) => void;
}

/** Stills only. Video, saved chats (`note`) and Reference Builder contact
 *  sheets are real archive entries and they do not belong on this strip. */
function isWelcomeStill(mode?: string): boolean {
  const m = String(mode ?? '');
  if (m.includes('video')) return false;
  if (m === 'note' || m === 'reference-sheet') return false;
  return true;
}

function spaceOfRecent(rec: Recent): SpaceId {
  return PROVIDER_SPACE[String(rec.provider ?? '')] ?? 'xai';
}

// ── Archive card ─────────────────────────────────────────────────────────────
// Hydrates through the shared tier chain, and expands into its metadata on
// hover — the same facts an open Gallery entry shows.
//
// Hover is INTENT-GATED (140ms): without it, dragging the cursor across a row
// of sixteen flares every card in turn. Focus opens it immediately, because a
// keyboard user has expressed intent by arriving. Opening pauses the strip's
// reshuffle so a card cannot vanish while it is being read.
function ArchiveCard(
  { rec, onOpenGallery, onRedo, onHoverChange, onTintChange }:
  {
    rec: Recent;
    onOpenGallery: () => void;
    onRedo: () => void;
    onHoverChange: (v: boolean) => void;
    onTintChange: (space: SpaceId | null) => void;
  },
) {
  const src = useArchiveThumb(rec.id, rec.mode, rec.thumbnailUrl || rec.outputUrl);
  const space = spaceOfRecent(rec);
  const cardTint = SPACE_TINT[space] ?? 'var(--accent)';
  const [open, setOpen] = useState(false);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const closeTimer = useRef<number | undefined>(undefined);

  const openNow = () => {
    window.clearTimeout(timer.current);
    window.clearTimeout(closeTimer.current);
    if (hostRef.current) setRect(hostRef.current.getBoundingClientRect());
    setOpen(true); onHoverChange(true); onTintChange(space);
  };
  const enter = () => {
    window.clearTimeout(closeTimer.current);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(openNow, 140);
  };
  const scheduleClose = () => {
    window.clearTimeout(timer.current);
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => {
      setOpen(false); setRect(null); onHoverChange(false); onTintChange(null);
    }, 200);
  };
  const leave = () => { scheduleClose(); };
  const panelEnter = () => {
    window.clearTimeout(closeTimer.current);
    window.clearTimeout(timer.current);
  };
  const panelLeave = () => { scheduleClose(); };

  const PANEL_W = 296;
  const GAP = 26;
  const side: 'right' | 'left' = rect && rect.right + GAP + PANEL_W < window.innerWidth - 12
    ? 'right' : 'left';
  const panelX = rect
    ? (side === 'right' ? rect.right + GAP : Math.max(12, rect.left - GAP - PANEL_W))
    : 0;
  const panelY = rect
    ? Math.max(12, Math.min(window.innerHeight - 12 - 250, rect.top + rect.height / 2 - 110))
    : 0;
  useEffect(() => () => {
    window.clearTimeout(timer.current);
    window.clearTimeout(closeTimer.current);
    onHoverChange(false);
    onTintChange(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const when = rec.timestamp
    ? new Date(rec.timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
    : '';

  return (
    <div
      ref={hostRef}
      className={`wl-card ${open ? 'open' : ''}`}
      onMouseEnter={enter}
      onMouseLeave={leave}
      onFocus={() => { openNow(); }}
      onBlur={leave}
    >
      <button
        type="button"
        className="wl-thumb"
        onClick={onOpenGallery}
        title={rec.prompt ? `${rec.prompt} — open in Gallery` : 'Open in Gallery'}
      >
        {src
          ? <img src={src} alt="" decoding="async" />
          : <span className="wl-thumb-empty" aria-hidden>◇</span>}
        {rec.provider && <span className="wl-thumb-tag">{rec.provider}</span>}
      </button>

      {open && rect && createPortal(
        <div
          className="wl-ex-layer"
          style={{ ['--wl-bloom' as string]: cardTint }}
          onMouseEnter={panelEnter}
          onMouseLeave={panelLeave}
        >
          <div className="wl-ex-scrim" aria-hidden />
          <svg
            className="wl-ex-wire"
            style={{
              left: Math.min(rect.right, panelX), top: rect.top,
              width: Math.max(24, Math.abs(panelX - rect.right)) + 2,
              height: rect.height,
            }}
          >
            <path
              d={side === 'right'
                ? `M2,${rect.height / 2} H${Math.max(22, panelX - rect.right)}`
                : `M${Math.max(22, rect.left - (panelX + PANEL_W))},${rect.height / 2} H2`}
              className="wl-ex-wire-path"
            />
            <circle cx={side === 'right' ? 2 : Math.max(22, rect.left - (panelX + PANEL_W))}
              cy={rect.height / 2} r="2.5" className="wl-ex-wire-node" />
          </svg>

          <div
            className={`wl-ex-panel ${side}`}
            style={{ left: panelX, top: panelY, width: PANEL_W }}
          >
            <div className="wl-ex-rows">
              <div className="wl-ex-row" style={{ ['--i' as string]: 0 }}>
                <span className="wl-ex-dt">Prompt</span>
                <span className="wl-ex-dd wl-ex-prompt">{rec.prompt || '(no prompt)'}</span>
              </div>
              {[
                rec.model ? ['Model', rec.model] as const : null,
                rec.mode ? ['Mode', String(rec.mode).replace(/-/g, ' ')] as const : null,
                rec.provider ? ['Space', rec.provider] as const : null,
                when ? ['Created', when] as const : null,
              ].filter(Boolean).map((pair, i) => (
                <div key={pair![0]} className="wl-ex-row" style={{ ['--i' as string]: i + 1 }}>
                  <span className="wl-ex-dt">{pair![0]}</span>
                  <span className="wl-ex-dd">{pair![1]}</span>
                </div>
              ))}
            </div>
            <div className="wl-ex-actions">
              <button
                type="button"
                className="wl-ex-cta ghost"
                onClick={(e) => { e.stopPropagation(); onOpenGallery(); }}
              >
                Open
              </button>
              <button
                type="button"
                className="wl-ex-cta"
                onClick={(e) => { e.stopPropagation(); onRedo(); }}
              >
                <span aria-hidden>↻</span> Redo
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

export function WelcomeLauncher({ onLaunch, onOpenDestination, unavailable, onExit, onOpenGallery, recents, onOpenRecent, onRedoRecent, onOpenAbout }: Props) {

  /* ── v6.4.3 (§12 / RC13) — THE LANDING MATCHES THE TOP BAR ─────────────────
     These doors were one per PROVIDER SPACE, which was the IA before Generate,
     Interact and Accounts consolidated the top bar. So the first screen offered
     ten provider doors while the app it opened into is organised by
     destination — and every new provider made the row longer without making the
     choice clearer.

     Doors are now the six global destinations, in top-bar order, with the local
     backend kept as a secondary door because it is a real place that has no
     destination chip. A card/content consolidation, not a landing redesign: the
     stripe, hover bloom, blurb and archive strip below are untouched. */
  const doors: WelcomeDoor[] = [
    ...GLOBAL_DOORS,
  ];

  const SHOWN = 16;
  const [paused, setPaused] = useState(false);
  const [hoverSpace, setHoverSpace] = useState<SpaceId | null>(null);
  const [hoverDoor, setHoverDoor] = useState<string | null>(null);
  const [lineIdx, setLineIdx] = useState(0);
  const [picks, setPicks] = useState<Recent[]>([]);

  const reshuffle = () => {
    const pool = recents.filter(r => isWelcomeStill(r.mode));
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    setPicks(pool.slice(0, SHOWN));
  };
  useEffect(() => { reshuffle(); /* eslint-disable-next-line */ }, [recents.length]);
  useEffect(() => {
    if (paused) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = window.setInterval(() => {
      if (recents.filter(r => isWelcomeStill(r.mode)).length > SHOWN) reshuffle();
      setLineIdx(i => (i + 1) % EYEBROW_LINES.length);
    }, 15000);
    return () => window.clearInterval(t);
    /* eslint-disable-next-line */
  }, [paused, recents.length]);

  const bloom = hoverSpace
    ? (hoverSpace === 'compare' ? '#6366f1' : SPACE_TINT[hoverSpace])
    : 'var(--accent)';

  useEffect(() => {
    document.body.classList.add('locai-welcome');
    return () => document.body.classList.remove('locai-welcome');
  }, []);

  // Field palette is read off `.app-shell` attributes, not CSS inheritance —
  // so hover has to name the space on the shell or the lattice will not
  // recolour. Cleared on unmount so a tint cannot follow you into Chat.
  useEffect(() => {
    const shell = document.querySelector('.app-shell');
    if (!shell) return;
    if (hoverSpace) shell.setAttribute('data-wl-hover', hoverSpace);
    else shell.removeAttribute('data-wl-hover');
    return () => shell.removeAttribute('data-wl-hover');
  }, [hoverSpace]);

  /**
   * v5.2.0 — Welcome's own breath, louder than 5.0.2.
   *
   * The field is still-by-default everywhere else. Welcome is the exception:
   * nothing here needs concentration, so the lattice can move before you
   * touch it. Ambient drift lives in the shader and is gated on
   * `--sf-ambient`, which is 1 only while `data-welcome=on`. These impulses
   * are the knock you can see — a slow bloom from a wandering origin.
   *
   * Interval was 7s at strength 0.5; that read as "nothing is happening".
   * 4s at 0.85 is still an exhale, not a strobe. Calm tier silences it.
   */
  useEffect(() => {
    if (getTier() === 'calm') return;
    let n = 0;
    const id = window.setInterval(() => {
      if (getTier() === 'calm') return;
      n += 1;
      const gx = (n * 0.6180339887) % 1;
      const gy = (n * 0.7548776662) % 1;
      rippleAt(
        gx * window.innerWidth,
        (0.18 + gy * 0.64) * window.innerHeight,
        'event',
        0.85,
      );
    }, 4000);
    return () => window.clearInterval(id);
  }, []);

  function openDoor(door: WelcomeDoor) {
    if (door.kind === 'space') {
      const cfg = spaceConfig(door.id);
      const compareMode: CompareMode | undefined = door.id === 'compare' ? 'chat' : undefined;
      onLaunch(door.id, cfg.landing, compareMode, '');
      return;
    }
    /* A destination resolves through the app's own switcher, so Welcome cannot
       disagree with the top bar about where Generate goes — including each
       destination's remembered provider and page (§10). */
    onOpenDestination(door.id);
  }

  return (
    <div className="welcome-launcher" style={{ ['--wl-bloom' as string]: bloom }}>
      {createPortal(
        <div className="wl-sky" aria-hidden style={{ ['--wl-bloom' as string]: bloom }}>
          <i className="wl-blob wl-b1" /><i className="wl-blob wl-b2" /><i className="wl-blob wl-b3" />
          <div className="wl-grain" />
        </div>,
        document.body,
      )}

      <header className="wl-banner">
        <div className="wl-banner-brand">
          <span className="wl-banner-mark">LocAI Studio</span>
          <button type="button" className="btn btn-ghost" onClick={onOpenAbout}>ⓘ How LocAI Works</button>
          <button type="button" className="wl-banner-ver btn btn-ghost" title="Release Notes" onClick={() => onLaunch('xai', 'releases', undefined, '')}>v{APP_VERSION}</button>
        </div>
        <button className="wl-exit" onClick={onExit} title="Skip the launcher and go straight to the workspace">
          Open workspace <span aria-hidden>→</span>
        </button>
      </header>

      <div className="wl-hero">
        <div className="wl-eyebrow">
          <i aria-hidden />
          <span key={lineIdx}>{EYEBROW_LINES[lineIdx]}</span>
        </div>
        <h1 className="wl-title">What are we making?</h1>
      </div>

      <div className="wl-doors" role="navigation" aria-label="Open a space">
        {doors.map(door => {
          const id = door.kind === 'space' ? door.id : null;
          const why = id ? unavailable[id] : undefined;
          const key = door.kind === 'space' ? door.id : door.id;
          const tint = door.kind === 'destination' ? door.tint : (door.id === 'compare' ? '#6366f1' : SPACE_TINT[door.id]);
          const stripe = door.kind === 'destination' && door.id === 'compare'
            ? compareSplit(COMPARE_SPEAKERS)
            : tint;
          const label = door.kind === 'destination' ? door.label : spaceConfig(door.id).label;
          const blurb = door.kind === 'destination' ? door.blurb : DOOR_BLURB[door.id];
          return (
            <button
              key={key}
              type="button"
              className={`wl-door${why ? ' dim' : ''}${hoverDoor === key ? ' on' : ''}`}
              style={{ ['--door-tint' as string]: tint }}
              title={why ?? blurb}
              onMouseEnter={e => {
                setHoverDoor(key);
                if (id) setHoverSpace(id);
                rippleFromEvent(e, 'nav', 0.75);
              }}
              onMouseLeave={() => { setHoverDoor(null); setHoverSpace(null); }}
              onFocus={() => { setHoverDoor(key); if (id) setHoverSpace(id); }}
              onBlur={() => { setHoverDoor(null); setHoverSpace(null); }}
              onClick={() => openDoor(door)}
            >
              <span className="wl-door-stripe" style={{ background: stripe }} />
              <span className="wl-door-name">{label}</span>
              <span className="wl-door-blurb">{blurb}</span>
              {why && <span className="wl-door-why">{why}</span>}
            </button>
          );
        })}
      </div>

      {picks.length > 0 && (
        <div className="wl-recent">
          <div className="wl-recent-head">
            <h2>From your archive <span className="wl-recent-hint">click to open · Redo to remake</span></h2>
            <button className="wl-gallery-btn" onClick={onOpenGallery}>
              Open the gallery <span aria-hidden>→</span>
            </button>
          </div>
          <div
            className="wl-recent-grid"
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
          >
            {picks.map((r, slot) => (
              <ArchiveCard
                key={`${slot}-${r.id}`}
                rec={r}
                onOpenGallery={() => onOpenRecent(r.id)}
                onRedo={() => (onRedoRecent ?? onOpenRecent)(r.id)}
                onHoverChange={setPaused}
                onTintChange={setHoverSpace}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
