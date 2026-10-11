import React, { useCallback, useState } from 'react';

// ── Rail settings ⇄ composer readout (v4.8.4) ────────────────────────────────
//
// The pattern Ty specified, extracted so it is no longer Compare's private
// trick:
//
//   1. A generation surface's options live in the StudioRail, not on the
//      composer.
//   2. Until the user touches the rail, the composer shows ONE line of helper
//      text pointing at it. No pre-loaded chips sitting in the helper slot —
//      chips before a choice is made are noise that looks like state.
//   3. The moment anything in the rail changes, the helper is REPLACED by
//      readout chips showing what was chosen, one group per provider,
//      justified across the pill.
//
// v4.8.3.3 shipped this inline in Compare.tsx with a fixed three-column grid,
// which is why the fourth provider (Kimi) had to share the right-hand cell and
// the row read as lopsided. `ComposerReadout` distributes N groups with
// space-between instead, so three providers and four providers are both
// justified edge to edge.
//
// Everything here is provider-agnostic and takes tints as arguments, so a
// single-provider tab (xAI Text → Image, say) can adopt the same contract by
// passing one group.

/** Has the user touched the rail yet? Drives helper-vs-chips on the composer. */
export function useRailTouched(): { touched: boolean; touch: () => void } {
  const [touched, setTouched] = useState(false);
  const touch = useCallback(() => setTouched(true), []);
  return { touched, touch };
}

/** A single readout chip. `strong` renders the provider/model chip in its tint. */
export interface ReadoutChip {
  text: string;
  strong?: boolean;
}

export interface ReadoutGroup {
  /** Stable key — usually the provider id. */
  key: string;
  tint: string;
  chips: ReadoutChip[];
}

/**
 * Tint at low alpha for a chip background. The tints are hex literals in the
 * page files, so this parses them rather than relying on colour-mix support in
 * every target (Safari 15 shipped without it and the app still runs there).
 */
function tintWash(tint: string, alpha: number): string {
  const hex = tint.trim();
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex);
  if (!m) return 'var(--bg3)';
  let body = m[1];
  if (body.length === 3) body = body.split('').map(c => c + c).join('');
  const r = parseInt(body.slice(0, 2), 16);
  const g = parseInt(body.slice(2, 4), 16);
  const b = parseInt(body.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Helper line until `touched`, then justified per-provider readout chips.
 * Never both — that was the redundancy on the 4.8.3.3 pill.
 */
export function ComposerReadout({ touched, helper, groups, style }: {
  touched: boolean;
  helper: string;
  groups: ReadoutGroup[];
  style?: React.CSSProperties;
}) {
  if (!touched || !groups.length) {
    return (
      <div style={{
        fontSize: 10.5, color: 'var(--text-dimmer)', lineHeight: 1.45,
        padding: '6px 2px', ...style,
      }}>
        {helper}
      </div>
    );
  }
  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      gap: 12, rowGap: 6, flexWrap: 'wrap', padding: '2px 2px', ...style,
    }}>
      {groups.map(g => (
        <div key={g.key} style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          {g.chips.map((c, i) => (
            <span
              key={`${g.key}-${i}`}
              style={c.strong ? {
                fontSize: 10, fontWeight: 700, color: g.tint, background: tintWash(g.tint, 0.12),
                borderRadius: 999, padding: '3px 9px', whiteSpace: 'nowrap',
              } : {
                fontSize: 10, color: 'var(--text-dimmer)', border: '1px solid var(--border)',
                borderRadius: 999, padding: '2px 8px', whiteSpace: 'nowrap',
              }}
            >
              {c.text}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * One provider's block in a settings rail: tinted left border, tinted title,
 * arbitrary controls beneath. Used for models AND for tools, so four providers
 * never stack four bare "Tools" headings (C4).
 */
export function ProviderCard({ tint, label, children, style }: {
  tint: string;
  label: React.ReactNode;
  children: React.ReactNode;
  style?: React.CSSProperties;
}) {
  return (
    <div style={{
      padding: '10px 10px', borderRadius: 10, background: 'var(--bg3)',
      border: '1px solid var(--border)', borderLeft: `3px solid ${tint}`, ...style,
    }}>
      <div style={{ fontSize: 10, fontWeight: 700, color: tint, marginBottom: 6 }}>{label}</div>
      {children}
    </div>
  );
}

/** The pill-shaped select used throughout the rails, tinted to its provider. */
export function railSelectStyle(tint: string): React.CSSProperties {
  return {
    fontSize: 12, padding: '6px 10px', borderRadius: 999,
    border: `1px solid ${tint}33`, background: 'var(--bg3)', color: 'var(--text-dim)',
  };
}

/** The one-line preamble every rail that feeds a composer readout should carry. */
export function RailIntro({ children }: { children?: React.ReactNode }) {
  return (
    <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', lineHeight: 1.45 }}>
      {children ?? 'Changes here show as chips on the composer.'}
    </div>
  );
}
