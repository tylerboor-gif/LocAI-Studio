// ── providerTints.ts (v5.3.1) ────────────────────────────────────────────────
//
// ONE PLACE THAT KNOWS WHAT COLOUR EACH PROVIDER IS.
//
// Before this file, `#ff6f61` was written out by hand in sixteen places —
// spaces.ts three times, the top bar, the roundtable speaker table, four spend
// readouts in App.tsx, two stylesheet rules, and a `KIMI_CORAL` local in
// Compare. Changing a tint meant finding all sixteen, and missing one left a
// coral pane sitting in a pink space.
//
// The literals stay literal here on purpose: this is the registry, so this is
// the one file where a hex value is the fact rather than a copy of it. The
// stylesheet reads the same values through `--tint-*` custom properties
// declared in 01-base.css, which is the only other place they may appear.

/** Provider tints, used for tabs, chips, marks and spend readouts.
 *  v6.4.2 adds DeepSeek, Z.ai and Alibaba. Chosen to stay separable from the
 *  five incumbents at 16px: blue-violet against Gemini's blue, violet against
 *  Kimi's pink, and amber against Claude's clay. */
export const PROVIDER_TINT = {
  xai: '#6b7280',
  gpt: '#0e9384',
  gemini: '#3b82f6',
  /**
   * ⚠️ v5.3.1 — KIMI IS PINK NOW, AND CLAUDE IS WHY.
   *
   * Kimi's old `#ff6f61` coral was assigned arbitrarily. Claude's `#a8482a` clay
   * is not — it is Anthropic's own colour — and at chip size the two were hard
   * to tell apart. v5.1.1 tried to solve that by darkening CLAUDE, which is the
   * wrong end of the problem: the arbitrary one should move, not the true one.
   *
   * This is deliberately hot and pushed toward red rather than toward magenta:
   * it has to stay unmistakable against clay at 16px, hold up beside Gemini's
   * blue and GPT's teal, and still read as white-on-tint inside the pulse mark.
   */
  kimi: '#ff1f6b',
  anthropic: '#a8482a',
  deepseek: '#4f7cff',
  zai: '#7c6cff',
  alibaba: '#ff6a00',
} as const;

/** v6.8.8.7 s4 (P3): each provider's mark in the shared top bar's row of spend chips (they were written inline in App.tsx).
 *  The one glyph set: the top bar's chips and the chip on TIA's tab both read it. `apple` is Apple's own mark (it draws on
 *  a Mac), for the private cloud's count. */
export const PROVIDER_GLYPH = {
  xai: '𝕏', gpt: 'G', gemini: '✦', kimi: 'K', anthropic: 'C', deepseek: 'D', zai: 'Z', alibaba: 'Q', apple: '\uF8FF',
} as const;

/** Lighter companion tints — model suffixes, sublabels, secondary marks. */
export const PROVIDER_TINT_SOFT = {
  xai: '#9ca3af',
  gpt: '#5eead4',
  gemini: '#93c5fd',
  /** Derived from the base above rather than picked independently, which is how
   *  the old `#ff9d94` ended up unrelated to anything once the base moved. */
  kimi: '#ff7fa8',
  anthropic: '#d99a7a',
  deepseek: '#9db4ff',
  zai: '#b3a8ff',
  alibaba: '#ffb37a',
} as const;

/** `rgba(...)` at a given alpha, for hover washes and tinted backgrounds. */
export function tintAlpha(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}
