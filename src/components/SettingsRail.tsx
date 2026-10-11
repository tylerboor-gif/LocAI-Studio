// ── Settings rail (v4.1) ─────────────────────────────────────────────────────
// The right rail stops being a history shelf and becomes the settings surface
// for whatever page is open. History moved to the Gallery, where it was always
// duplicated anyway.
//
// PERFORMANCE, because this cost us once already. The reveal is driven entirely
// by CSS :hover / :focus-within on the wrapper — NOT by React state. Hovering
// the edge must not re-render a panel full of live controls sixty times a
// second, which is exactly what made the mockup stutter. React state here is
// only the pin, which changes on an explicit click.
//
// The scrim carries no backdrop-filter. A flat translucent black reads the same
// and costs nothing; blurring it meant snapshotting and re-blurring the whole
// page behind a moving panel, on a machine that may also be holding twelve
// gigabytes of weights on the GPU.
//
// Pinned is the escape hatch and the accessibility answer both: it drops the
// overlay entirely and puts the rail in the grid as a plain column.

import { useEffect, useState } from 'react';

interface Props {
  title: string;
  /** Persisted across sessions by the caller. */
  pinned: boolean;
  onTogglePin: (next: boolean) => void;
  children: React.ReactNode;
}

export function SettingsRail({ title, pinned, onTogglePin, children }: Props) {
  // Someone who has asked the OS for less motion gets the rail pinned open
  // rather than sliding: the panel is not decorative, so hiding it behind a
  // gesture they have opted out of would cost them the settings entirely.
  const [forcePinned, setForcePinned] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const apply = () => setForcePinned(mq.matches);
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, []);

  const isPinned = pinned || forcePinned;

  /* ⚠️ v5.2.4 — THE PIN HAD TWO SOURCES OF TRUTH AGAIN.
     `forcePinned` comes from prefers-reduced-motion and lives ONLY here, so a
     user with Reduce Motion on saw a pinned rail with an Unpin button while
     App's `railPinned` stayed false. `data-rail` reads App's value, so the
     shell never reserved its third column and the page never shifted: the rail
     fell through to the `:not([data-rail="on"]) .pinned` rule and sat there as
     an overlay that merely stays open.
     This is the v4.3.9 bug wearing a different hat — that one was localStorage
     disagreeing with `data-rail`, this one is an OS media query doing it. The
     lesson holds: `data-rail` is the single source of truth, so anything that
     decides the rail is pinned must SAY SO UPWARD rather than deciding locally.
     Reported by Ty as "pinning no longer shifts the page (global)". */
  useEffect(() => {
    if (forcePinned && !pinned) onTogglePin(true);
  }, [forcePinned, pinned, onTogglePin]);

  useEffect(() => {
    document.querySelector('.app-shell')?.setAttribute('data-rail-open', isPinned ? 'on' : 'off');
  }, [isPinned]);

  /* v6.4 (L) — the rail starts under the REAL top bar. `--topbar-h` was a typed
     52px; whenever the bar rendered taller the rail's head slid under it. Measured
     once per resize, on the shared shell, so every space gets the same rail. */
  useEffect(() => {
    const shell = document.querySelector('.app-shell') as HTMLElement | null;
    const bar = shell?.querySelector('.topbar') as HTMLElement | null;
    if (!shell || !bar || typeof ResizeObserver === 'undefined') return;
    const apply = () => shell.style.setProperty('--topbar-h', `${Math.round(bar.getBoundingClientRect().height)}px`);
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(bar);
    return () => ro.disconnect();
  }, []);

  return (
    <div className={`srail-zone ${isPinned ? 'pinned' : ''} ${keyboardOpen ? 'keyboard-open' : ''}`}
      /* v6.0 — the rail's OPEN state becomes a fact on the shell (data-rail-open)
         so the preview pane can bump left in step with the slide-out. Hover and
         focus mirror the CSS reveal; pinned is always open. */
      onPointerEnter={() => document.querySelector('.app-shell')?.setAttribute('data-rail-open', 'on')}
      onPointerDownCapture={() => setKeyboardOpen(false)}
      onPointerLeave={() => { if (!isPinned && !keyboardOpen) document.querySelector('.app-shell')?.setAttribute('data-rail-open', 'off'); }}
      onFocusCapture={e => {
        if ((e.target as HTMLElement).matches(':focus-visible')) setKeyboardOpen(true);
        document.querySelector('.app-shell')?.setAttribute('data-rail-open', 'on');
      }}
      onBlurCapture={e => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setKeyboardOpen(false);
          if (!isPinned) document.querySelector('.app-shell')?.setAttribute('data-rail-open', 'off');
        }
      }}
    >
      {!isPinned && <div className="srail-scrim" aria-hidden />}
      {!isPinned && (
        /* The trigger strip stops ABOVE the composer band. It used to run the
           full viewport height, which put it directly under the Generate button
           in the bottom-right — so reaching for Generate crossed the trigger and
           the rail slid out over the thing being clicked. Nobody reaches for a
           settings rail down there, so ending the strip early costs nothing and
           removes the conflict entirely. */
        <div className="srail-edge" aria-hidden>
          <span className="srail-edge-grip" />
        </div>
      )}
      <aside
        className="srail"
        aria-label={`${title} settings`}
        // Hidden from the tab order while collapsed would strand keyboard users,
        // so it stays focusable: :focus-within opens it exactly like hover does.
      >
        <div className="srail-head">
          <span className="srail-title">{title}</span>
          <button
            className={`srail-pin ${isPinned ? 'on' : ''}`}
            aria-pressed={isPinned}
            disabled={forcePinned}
            onClick={() => onTogglePin(!pinned)}
            title={forcePinned
              ? 'Pinned because this system asks for reduced motion'
              : isPinned ? 'Unpin — the rail will hide until you reach for it' : 'Pin the rail open'}
          >
            {isPinned ? 'Unpin' : 'Pin'}
          </button>
        </div>
        <div className="srail-body scrollbar-thin">{children}</div>
      </aside>
    </div>
  );
}

/**
 * Wraps the existing rail panels without restructuring them. In Ty Mode it is
 * a pass-through, so the 4.0.3 rail renders exactly as it always has; in Studio
 * it supplies the hover chrome. A page with no panels renders no rail at all
 * rather than an empty one.
 */
export function RailHost({
  studio, title, pinned, onTogglePin, children,
}: { studio: boolean; title: string; pinned: boolean; onTogglePin: (n: boolean) => void; children: React.ReactNode }) {
  if (!studio) return <>{children}</>;
  if (children === null || children === false || children === undefined) return null;
  return (
    <SettingsRail title={title} pinned={pinned} onTogglePin={onTogglePin}>
      {children}
    </SettingsRail>
  );
}
