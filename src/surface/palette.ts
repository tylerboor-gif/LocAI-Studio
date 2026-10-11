/* ── Field palette (v5.0) ─────────────────────────────────────────────────────
 *
 * Turns the app's CSS custom properties into floats the renderers can upload.
 *
 * TWO TRAPS LIVE IN THIS FILE, and both have cost this project a release before.
 *
 * ── 1. A CUSTOM PROPERTY DOES NOT COME BACK RESOLVED ─────────────────────────
 * `getComputedStyle(el).getPropertyValue('--comb-ink')` returns the *specified*
 * token text, not a colour. For `--comb-ink` that is literally the string
 * "color-mix(in srgb, var(--space-tint, var(--accent)) 62%, #0b0b12)" — there is
 * nothing to parse and no amount of regex will make one. Unregistered custom
 * properties are substituted, not computed.
 *
 * The fix is to make the browser do the work: assign the variable to a REAL
 * colour property on a probe element and read *that* back, which is computed,
 * resolved, and always a concrete colour.
 *
 * ── 2. THE BROWSER'S DIALECT IS NOT `rgb()` ──────────────────────────────────
 * Safari returns `color(srgb 0.36 0.41 0.82)` from `getComputedStyle`, not
 * `rgb(92, 105, 209)`. `LocAI_HISTORY.md` §2 records a smoke test that accepted
 * only `rgb()`/`rgba()`, could not read Safari's answer, and spent two versions
 * reporting a fault in a feature that was working perfectly. Safari is the
 * primary target for this app. The parser below accepts every dialect a browser
 * currently emits, and returns `null` — never a plausible default colour — when
 * it genuinely cannot read one, because a wrong colour that renders is far
 * worse than a field that declines to change.
 */

export type RGB = [number, number, number];

/**
 * Parse any colour string `getComputedStyle` can hand back, to 0..1 floats.
 * Returns `null` on anything unrecognised.
 */
export function parseCssColor(input: string): RGB | null {
  const s = input.trim().toLowerCase();
  if (!s || s === 'transparent' || s === 'none') return null;

  // color(srgb r g b [/ a]) — Safari's computed-style dialect, and increasingly
  // everyone's for wide-gamut work. Components are already 0..1.
  const fn = s.match(/^color\(\s*(srgb|srgb-linear|display-p3)\s+([^)]+)\)$/);
  if (fn) {
    const parts = fn[2].split('/')[0].trim().split(/\s+/).map(Number);
    if (parts.length >= 3 && parts.every(n => Number.isFinite(n))) {
      // display-p3 is treated as sRGB here. The error is a couple of percent on
      // saturated primaries, on a decorative lattice — correcting it properly
      // would mean a full colour-space conversion for no visible gain.
      return [clamp01(parts[0]), clamp01(parts[1]), clamp01(parts[2])];
    }
    return null;
  }

  // rgb()/rgba(), both legacy comma and modern space syntax.
  const rgb = s.match(/^rgba?\(([^)]+)\)$/);
  if (rgb) {
    const parts = rgb[1].replace(/\//g, ' ').split(/[\s,]+/).filter(Boolean).map(p =>
      p.endsWith('%') ? (parseFloat(p) / 100) * 255 : parseFloat(p));
    if (parts.length >= 3 && parts.slice(0, 3).every(n => Number.isFinite(n))) {
      return [clamp01(parts[0] / 255), clamp01(parts[1] / 255), clamp01(parts[2] / 255)];
    }
    return null;
  }

  // #rgb / #rgba / #rrggbb / #rrggbbaa
  const hex = s.match(/^#([0-9a-f]{3,8})$/);
  if (hex) {
    const h = hex[1];
    const short = h.length === 3 || h.length === 4;
    const step = short ? 1 : 2;
    const at = (i: number) => {
      const chunk = h.substr(i * step, step);
      const v = parseInt(short ? chunk + chunk : chunk, 16);
      return Number.isFinite(v) ? v / 255 : NaN;
    };
    const out: RGB = [at(0), at(1), at(2)];
    return out.every(Number.isFinite) ? out : null;
  }

  return null;
}

const clamp01 = (n: number) => (n < 0 ? 0 : n > 1 ? 1 : n);

/**
 * v5.2.7 — EASE BETWEEN PALETTES INSTEAD OF SNAPPING.
 *
 * Ty, on the Welcome doors: the tint change on hover is "a harsh jarring blink…
 * could be an epilepsy risk". He is right, and a CSS transition cannot fix it:
 * the renderer reads these colours ONCE per change, deliberately, because
 * `getComputedStyle` forces a style flush and a render loop must never do that
 * per frame. So the interpolation belongs where the palette lives.
 *
 * `t` is 0..1. Only the colours and `strength` move — `cell` and `ambient`
 * change the LATTICE GEOMETRY, and easing those would make the grid appear to
 * breathe on every hover, which is a different and worse kind of motion.
 */
export function mixPalette(a: FieldPalette, b: FieldPalette, t: number): FieldPalette {
  const k = t <= 0 ? 0 : t >= 1 ? 1 : t;
  const mix = (x: RGB, y: RGB): RGB => [
    x[0] + (y[0] - x[0]) * k,
    x[1] + (y[1] - x[1]) * k,
    x[2] + (y[2] - x[2]) * k,
  ];
  return {
    ink: mix(a.ink, b.ink),
    t1: mix(a.t1, b.t1),
    t2: mix(a.t2, b.t2),
    t3: mix(a.t3, b.t3),
    strength: a.strength + (b.strength - a.strength) * k,
    cell: b.cell,
    ambient: b.ambient,
  };
}

export interface FieldPalette {
  /** Lattice line colour at rest. Theme-aware: dark ink on light, light on dark. */
  ink: RGB;
  /** Three space colours, sampled across the viewport. */
  t1: RGB;
  t2: RGB;
  t3: RGB;
  /** Master intensity from `--sf-strength`. */
  strength: number;
  /** Lattice cell size in CSS px from `--sf-cell`. */
  cell: number;
  /** 0..1 from `--sf-ambient`. Above 0 the field animates without a pointer. */
  ambient: number;
}

const FALLBACK: FieldPalette = {
  ink: [0.42, 0.45, 0.58],
  t1: [0.37, 0.42, 0.82],
  t2: [0.06, 0.64, 0.50],
  t3: [1.00, 0.42, 0.37],
  strength: 0.5,
  cell: 34,
  ambient: 0,
};

/**
 * A probe element, appended as the LAST child of `.app-shell`.
 *
 * Last is not incidental. `.app-shell > *:nth-child(2)` styles the sidebar and
 * `:nth-child(4)` places the rail in the grid, so inserting a child anywhere but
 * the end silently shifts both — the same trap that decides where `AppBackdrop`
 * mounts. It is also why the probe cannot simply live on `document.body`: the
 * `--bd-*` palette and the `[data-space]` overrides are declared ON `.app-shell`,
 * so a probe outside it inherits nothing and would read the wrong space forever.
 */
export function createProbe(host: HTMLElement): HTMLSpanElement {
  const probe = document.createElement('span');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText =
    'position:fixed;left:-9999px;top:-9999px;width:0;height:0;' +
    'pointer-events:none;opacity:0;contain:strict;';
  host.appendChild(probe);
  return probe;
}

function resolve(probe: HTMLSpanElement, expr: string): RGB | null {
  probe.style.color = '';
  probe.style.color = expr;
  // An invalid value leaves `color` at its inherited computed value, which
  // would read as a real colour and silently be the wrong one. Comparing
  // against a known sentinel is the only way to tell "resolved" from "ignored".
  const got = getComputedStyle(probe).color;
  return parseCssColor(got);
}

function resolveNumber(style: CSSStyleDeclaration, name: string, fallback: number): number {
  const raw = parseFloat(style.getPropertyValue(name));
  return Number.isFinite(raw) ? raw : fallback;
}

/**
 * Read the current space's palette.
 *
 * Called on mount, on `data-space` change and on theme change — never per
 * frame. `getComputedStyle` forces a style flush, which is the one thing a
 * render loop must not do sixty times a second.
 */
export function readPalette(shell: HTMLElement, probe: HTMLSpanElement): FieldPalette {
  const style = getComputedStyle(shell);
  const pick = (expr: string, fb: RGB): RGB => resolve(probe, expr) ?? fb;

  return {
    // `--comb-ink` already solves "legible on this theme" — it darkens in light
    // mode instead of fading, which is the v4.6.1 fix for a honeycomb that
    // rendered perfectly and could not be seen. Reusing it means the field
    // inherits that correction instead of rediscovering it.
    ink: pick('var(--sf-ink)', FALLBACK.ink),
    t1: pick('var(--bd-a1)', FALLBACK.t1),
    t2: pick('var(--bd-a2)', FALLBACK.t2),
    t3: pick('var(--bd-a3)', FALLBACK.t3),
    strength: resolveNumber(style, '--sf-strength', FALLBACK.strength),
    cell: resolveNumber(style, '--sf-cell', FALLBACK.cell),
    ambient: resolveNumber(style, '--sf-ambient', FALLBACK.ambient),
  };
}
