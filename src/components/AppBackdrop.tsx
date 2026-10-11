// ── App backdrop (v4.10.2) ───────────────────────────────────────────────────
//
// One fixed layer behind the entire app: the substrate every space shares.
// Before this, the Gallery painted its own cursor sheen inside
// `.gallery-entries` — a content-height box — so the light ended in a visible
// rectangle at the pane boundary and stopped dead at the topbar, the sidebar
// and the rail. Three surfaces, three different ideas about lighting.
//
// Three stacked layers, all `pointer-events: none`:
//
//   base    the app's background colour, plus a per-space chromatic wash.
//           This layer IS the background now — `.main-content` and `.sidebar`
//           used to paint opaque `var(--bg)` over the whole shell, which is
//           why anything placed behind them was invisible.
//   aurora  two counter-drifting gradients on co-prime durations, so the
//           pattern never visibly repeats. Transform only — never a blur,
//           never a filter (the performance budget spends backdrop-filter on
//           the two composers and nothing else).
//   cursor  a large radial gradient that follows the pointer.
//
// The cursor layer is `position: fixed` and reads `--wl-mx` / `--wl-my`, the
// viewport-coordinate pointer variables App.tsx already writes on `:root` for
// the honeycomb. That is the whole trick: a fixed layer does not scroll, so
// there is no scroll offset to compensate for and no container to clip
// against. It also means there is ONE pointer listener in this app, not two —
// the Gallery's own `--wx`/`--wy` tracker is retired in this build.
//
// Everything else in `.app-shell` sits at `z-index: 1` above this; see the
// `.app-backdrop` block in index.css.

export function AppBackdrop() {
  return (
    <div className="app-backdrop" aria-hidden="true">
      <div className="app-backdrop-base" />
      <div className="app-backdrop-aurora">
        <i />
        <i />
      </div>
      <div className="app-backdrop-cursor" />
    </div>
  );
}

/* v5.0 — `AppBackdropLight` was here and is deliberately gone.
 *
 * It was a full-viewport `mix-blend-mode: soft-light` layer, added in v4.10.3
 * to get ambient colour onto opaque panes. It did that, and it also blended
 * over every generated image, Gallery thumbnail and lightbox in the app, in
 * the active space's tint, following the cursor — so the same output read
 * bluer in xAI than in GPT. This app exists to judge model output; the chrome
 * was editing it in flight.
 *
 * v5 gets the light onto panes the other way round: the panes are translucent
 * and the Surface field is behind them, so colour is seen THROUGH a pane
 * rather than painted ON it, and a pane's children are never touched. See
 * `styles/11-glass.css`, and `styles/09-backdrop.css` for why
 * `isolation: isolate` on the media itself could not have saved it.
 *
 * Do not reintroduce a blend layer over content. If ambient colour needs to
 * reach a new surface, make that surface translucent.
 */
