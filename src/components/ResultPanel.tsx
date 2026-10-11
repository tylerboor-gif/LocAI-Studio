import { useContext, type ReactNode } from 'react';
import { GenerationLoaderContext } from './SurfaceContext';

interface Props {
  /** True when results exist and should be shown at full prominence */
  hasResults: boolean;
  /** The rendered results (images, video, etc.) — shown when hasResults is true */
  children?: ReactNode;
  /** Empty state icon (defaults to ✦) */
  emptyIcon?: string;
  /** Empty state title */
  emptyTitle?: string;
  /** Empty state hint */
  emptyHint?: string;
  /** Header actions when results exist — e.g. Animate, Multi, Download buttons */
  actions?: ReactNode;
  /** Header label */
  label?: string;
  /** Minimum height of the panel when empty (source-less pages want this larger) */
  minHeight?: number;
  /** ⚠️ v6.4.7 (§3) — RETIRED AS A SCROLL CONTRACT.
   *  In v6.4.4 this made the pane its own scrollport, which is the regression
   *  §3 repairs. It now only sets `data-bounded` so the stylesheet and the
   *  deterministic contracts can address these panes. It grants no overflow,
   *  height or flex authority, and must not regain any. */
  bounded?: boolean;
  /**
   * v5.0.5 — height of the EMPTY state, when there is nothing to show yet.
   *
   * v5.0.4 content-shaped the source panes and left this one alone, so the
   * largest opaque object on an untouched generate tab was a ~320px box saying
   * "your composition will appear here". A pane that exists only to announce
   * its own emptiness should say so and get out of the way; `minHeight` still
   * governs the moment there is a result, so nothing about the filled state
   * changed. Defaults to `minHeight` so every existing caller is untouched.
   */
  emptyHeight?: number;
  /** While generating: previous results stay visible with a progress veil on top */
  loading?: boolean;
  loadingMsg?: string;
  loadingPct?: number;
}

/**
 * ResultPanel — the result canvas for Direction 3 / Variation B.
 *
 * Full width, shadow-only, no border. Empty state has personality.
 * When results exist, header shows action buttons and results fill the panel.
 */
export function ResultPanel({
  hasResults, children,
  emptyIcon = '✦', emptyTitle = 'Your creation will appear here',
  emptyHint = 'Type a prompt below to begin',
  actions, label = 'Result',
  minHeight = 320, emptyHeight, bounded = false,
  loading = false, loadingMsg, loadingPct = -1,
}: Props) {
  const shellOwnsLoader = useContext(GenerationLoaderContext);
  loading = loading && !shellOwnsLoader;
  return (
    <div className="pane-glass result-panel" data-bounded={bounded ? 'true' : undefined} style={{
      // v5.0 — GLASS. Background, edge and lift all come from `.pane-glass`
      // in styles/11-glass.css, which is also where the legibility floor that
      // replaced C11a.7's opacity ceiling is enforced. They used to be
      // duplicated into this style object because no stylesheet selector could
      // reach an inline-styled component; the class fixes that at the root, so
      // tuning the glass is now one token in one file rather than an edit here
      // and an identical edit in the other panel.
      borderRadius: 18,
      /* ⚠️ v6.4.7 (§3) — NO INLINE OVERFLOW AUTHORITY HERE. EVER.
         This carried `overflow: 'hidden'`, and the bounded body below carried
         `overflowY: 'auto'`. Between them the result card became a scrollport:
         a tall image scrolled INSIDE the card, so you could reach its bottom
         edge and never see its top, and the central canvas had nothing left to
         scroll. v6.4.6 wrote the correct rules into 23-v646.css — and inline
         styles beat stylesheets, so the CSS never governed. The v6.4.6 test
         proved the CSS text existed, not that this component had stopped
         creating an inner scrollport.

         Overflow is now decided in one place, 23-v646.css, where the
         central workspace is the single vertical scroll owner. Nothing in this
         file may reintroduce an overflow or height authority. */
      /* §3 — the bounded branch no longer imposes a flex/height contract. It
         survives only as a DOM marker (`data-bounded`) so the stylesheet and
         the deterministic contracts can still address these panes. */
    }}>
      {/* Header row */}
      <div style={{
        padding: '10px 14px',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        borderBottom: hasResults ? '0.5px solid var(--border)' : '0.5px solid var(--border)',
        gap: 10,
      }}>
        <span style={{
          fontSize: 10, color: 'var(--text-dimmer)',
          textTransform: 'uppercase', letterSpacing: '0.05em',
          fontWeight: 500,
        }}>{label}</span>
        {hasResults && actions && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            {actions}
          </div>
        )}
      </div>

      {/* Body */}
      {hasResults ? (
        /* TRUTH ZONE (C13). This is the surface you judge a generation on, so
           it gets an opaque neutral plate: a PNG with transparency composited
           straight onto a lit lattice would read as tinted, and the whole
           point of this app is that what you see is what the model made. */
        /* v6.4.7 (§3) — `position: relative` ONLY. The bounded branch used to
           add `flex`, `minHeight` and `overflowY: auto` here; all three are
           gone, so this element can no longer become a scrollport. */
        <div className="truth-zone result-panel-body" style={{ position: 'relative' }}>
          {children}
          {loading && (
            <div style={{
              position: 'absolute', inset: 0, zIndex: 5,
              background: 'color-mix(in srgb, var(--bg) 76%, transparent)',
              // v5.0 — blur removed. Same reasoning as GenerationShell: the
              // pane beneath is glass now and the field animates behind it, so
              // this sampled a moving backdrop every frame. Flat scrim instead.
              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
              gap: 8, borderRadius: 'inherit',
            }}>
              <div className="spinner" style={{ width: 26, height: 26 }} />
              <div style={{ fontSize: 12, color: 'var(--text-dim)', fontWeight: 500 }}>
                {loadingMsg || 'Generating…'}
              </div>
              {loadingPct >= 0 && (
                <div style={{ width: 160, height: 4, borderRadius: 999, background: 'var(--bg3)', overflow: 'hidden' }}>
                  <div style={{ width: `${Math.min(100, loadingPct)}%`, height: '100%', background: 'var(--accent)', transition: 'width 0.4s' }} />
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div style={{
          minHeight: emptyHeight ?? minHeight,
          display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center',
          gap: 4, color: 'var(--text-dimmer)', padding: 20,
          transition: 'min-height 200ms cubic-bezier(0.16,1,0.3,1)',
        }}>
          <div style={{
            width: 44, height: 44, borderRadius: 12,
            background: 'var(--bg3)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 22, marginBottom: 6,
          }}>{emptyIcon}</div>
          <div style={{ fontSize: 13, color: 'var(--text-dim)', fontWeight: 500 }}>{emptyTitle}</div>
          <div style={{ fontSize: 11, color: 'var(--text-dimmer)' }}>{emptyHint}</div>
        </div>
      )}
    </div>
  );
}
