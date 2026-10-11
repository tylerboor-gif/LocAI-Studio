import { useEffect, useRef, type ReactNode } from 'react';
import { useSurface, GenerationLoaderContext } from './SurfaceContext';
import { usePublishTips } from './TipsSlot';

interface Props {
  /** Tab label + icon at top-left, e.g. { icon: '✦', label: 'Text → Image' } */
  header?: { icon: string; label: string };
  /** Source panels (0-3), rendered above result — full-width, prominent */
  sources?: ReactNode;
  /** v6.4.4 (§5) — 'inline' flows multi-source wells; default stacks. */
  sourcesLayout?: 'inline' | 'stacked';
  /** Result panel — full-width canvas, shows empty state by default */
  result: ReactNode;
  /** Floating command bar at the bottom — prompt input + control chips + generate */
  commandBar: ReactNode;
  /** Optional tips content shown collapsibly above the command bar */
  tips?: ReactNode;
  /** Stable semantic revision refreshes selected-model Tips without re-rendering the app. */
  tipsRevision?: string;
  /** Optional loading/progress widget, rendered below the result pane while generating */
  loading?: ReactNode;
}

/**
 * GenerationShell — Direction 3 / Variation B canvas layout.
 *
 * A single borderless canvas that fills the tab. Structure:
 *   [header row]
 *   [source panels — stacked, prominent]
 *   [result panel — placeholder or generated output]
 *   [tips — optional, small]
 *   [floating command bar — bottom, sticky]
 *
 * Every generation page uses this shell so aesthetic and behavior stay consistent.
 */
export function GenerationShell({ sourcesLayout = 'stacked', sources, result, commandBar, tips, tipsRevision, loading }: Props) {
  const surface = useSurface();
  const shellRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!surface.active || !composerRef.current) return;
    const measure = () => shellRef.current?.style.setProperty('--composer-clearance', `${Math.ceil(composerRef.current!.getBoundingClientRect().height) + 40}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(composerRef.current);
    return () => observer.disconnect();
  }, [surface.active]);
  usePublishTips(surface.key, tips, surface.active && !!tips, tipsRevision);
  return (
    <div ref={shellRef} className="generation-shell" style={{
      display: 'flex',
      flexDirection: 'column',
      gap: 14,
      paddingBottom: 'var(--composer-clearance, 200px)',
    }}>
      {/* Source panels — full width, stacked */}
      {/* v6.4.4 (§5) — progressive wells flow INLINE when a page opts in,
          wrapping at capacity. A column pushed the composer off a short
          viewport as soon as a second source appeared, which is the opposite of
          what progressive reveal is for. Default stays a column so every
          existing single-source page is untouched. */}
      {sources && (
        <div className="gen-sources" data-sources={sourcesLayout}>
          {sources}
        </div>
      )}

      {/* Result panel — canvas */}
      {/* Result pane owns its own progress veil — the animation belongs ON the
          pane it's filling, whether that pane is empty or showing the last run. */}
      <div className="generation-result-slot" style={{ position: 'relative' }}>
        <GenerationLoaderContext.Provider value={!!loading}>{result}</GenerationLoaderContext.Provider>
        {loading && (
          <div className="generation-loader-float" style={{
            position: 'fixed',
            left: 'calc(var(--sidebar-w, 224px) + 12px)',
            right: 'calc(var(--rail-w, 272px) + 12px)',
            top: 'var(--chrome-h, 72px)',
            bottom: 'var(--composer-clearance, 200px)',
            zIndex: 40,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            pointerEvents: 'none',
            background: 'color-mix(in srgb, var(--bg) 28%, transparent)',
            // v4.7 — SettingsRail explains at length why its scrim carries NO
            // backdrop-filter: snapshotting and re-blurring the page is
            // expensive on a machine holding twelve gigabytes of weights. This
            // veil makes the opposite call, and the two need to agree on the
            // record. They do, for a reason: the rail's scrim covers the whole
            // viewport and animates on every open; this veil covers one result
            // pane and is composited once, then held static while the GPU
            // works. Cost is paid at mount, not per frame. Kept deliberately —
            // if a generation ever stutters at the moment the veil appears,
            // this is the line to delete first. Raised by Kimi.
            // v5.0 — blur removed, and the v4.7 comment above predicted the
            // exact condition: "if a generation ever stutters at the moment
            // the veil appears, this is the line to delete first."
            //
            // That condition is now structural rather than hypothetical. This
            // veil used to cover an OPAQUE pane over a STATIC page, so it was
            // composited once and held. The pane is glass now and the Surface
            // field animates behind it, so the backdrop this filter samples
            // changes on every frame the field draws — the cost moved from
            // once-at-mount to per-frame, during a generation, on a machine
            // whose GPU is already busy generating. The scrim below is simply
            // made more opaque, which is the call `SettingsRail` made for its
            // own scrim and explains at length.
            borderRadius: 18,
          }}>
            <div className="generation-loader-card" style={{ pointerEvents: 'auto' }}>{loading}</div>
          </div>
        )}
      </div>

      {/* Floating command bar — pinned to bottom via position:fixed relative to viewport
          Wrapped to right of sidebar, left of history panel, so it aligns with content.
          The `floating-command-bar` class lets CSS hide it while the welcome overlay is up
          (it's position:fixed so it would otherwise punch through the overlay). */}
      <div ref={composerRef} className="floating-command-bar" style={{
        position: 'fixed',
        // v3.9.2: read from .app-shell rather than hardcoded. The old literals
        // (224 + 20 / 272 + 20) left a 292px gap on the right in any space whose
        // rail is collapsed — invisible only because Kimi has no generate tab.
        left: 'calc(var(--sidebar-w, 224px) + 20px)',
        right: 'calc(var(--rail-w, 272px) + 20px)',
        bottom: 20,
        zIndex: 50,
      }}>
        {commandBar}
      </div>
    </div>
  );
}
