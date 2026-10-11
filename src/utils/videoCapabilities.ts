// ── Capability registry (v3.11) ──────────────────────────────────────────────
// Scoped DELIBERATELY to Compare's video modes as a trial. If it holds up here,
// the same shape can replace the hardcoded provider lists elsewhere; if it does
// not, it is one file to delete rather than a refactor to unpick.
//
// The immediate reason it exists: OpenAI shuts down the Sora 2 models and the
// Videos API on 24 September 2026. A third of this tab has a known expiry date,
// and removing a provider should be deleting one entry — not hunting hardcoded
// threes through hero tiles, gradients, panes, dispatch and copy, which is
// exactly the sweep that went wrong twice in the 3.10 line.

export type VideoProviderId = 'xai' | 'gpt' | 'gemini';

export interface VideoCapability {
  id: VideoProviderId;
  label: string;
  /** Pane header, e.g. "Sora 2" */
  engineName: string;
  glyph: string;
  tint: string;
  /** Text → video */
  t2v: boolean;
  /** Image → video, i.e. accepts a first frame */
  i2v: boolean;
  /** Durations the provider will actually honour. Empty = fixed, not chooseable. */
  durations: number[];
  /** Shown greyed when a control does not apply to this engine */
  fixedDurationNote?: string;
  aspects: string[];
  /** Current list-price $ per second for the fixed Compare configuration. null = genuinely unpriced. */
  pricePerSecond: number | null;
  /** Rough seconds a render takes, for the wait estimate only */
  typicalWaitSeconds: number;
  /** Set when the provider has an announced end date */
  sunset?: { date: string; note: string };
}

export const VIDEO_PROVIDERS: VideoCapability[] = [
  {
    id: 'xai',
    label: 'xAI',
    engineName: 'Imagine',
    glyph: '𝕏',
    tint: '#0a0a0a',
    t2v: true,
    i2v: true,
    durations: [6],
    fixedDurationNote: 'Fixed ~6s',
    aspects: ['16:9', '9:16', '1:1'],
    pricePerSecond: 0.14,
    typicalWaitSeconds: 60,
  },
  {
    id: 'gpt',
    label: 'GPT',
    engineName: 'Sora 2',
    glyph: 'G',
    tint: '#0e9384',
    t2v: true,
    i2v: true,
    durations: [4, 8, 12],
    aspects: ['16:9', '9:16'],
    pricePerSecond: 0.10,
    typicalWaitSeconds: 150,
    sunset: {
      date: '2026-09-24',
      note: 'OpenAI shuts down the Sora 2 models and Videos API on 24 Sep 2026.',
    },
  },
  {
    id: 'gemini',
    label: 'Gemini',
    engineName: 'Veo 3.1',
    glyph: '✦',
    tint: '#3b82f6',
    t2v: true,
    i2v: true,
    durations: [8],
    fixedDurationNote: 'Fixed 8s, with audio',
    aspects: ['16:9', '9:16'],
    pricePerSecond: 0.40,
    typicalWaitSeconds: 120,
  },
];

/** Providers that can serve a given mode AND have a key. */
export function videoProvidersFor(
  mode: 't2v' | 'i2v',
  hasKey: Record<VideoProviderId, boolean>,
): VideoCapability[] {
  return VIDEO_PROVIDERS.filter(p => hasKey[p.id] && (mode === 'i2v' ? p.i2v : p.t2v));
}

export function isSunset(p: VideoCapability, now = new Date()): boolean {
  return !!p.sunset && new Date(p.sunset.date) < now;
}

/**
 * Projected cost of one run. Unpriced providers are counted separately; their
 * absence from the numeric subtotal must never be interpreted as free.
 */
export function estimateRun(
  providers: VideoCapability[],
  seconds: Record<string, number>,
): { usd: number; unpriced: number } {
  let usd = 0, unpriced = 0;
  for (const p of providers) {
    if (p.pricePerSecond == null) { unpriced++; continue; }
    usd += p.pricePerSecond * (seconds[p.id] ?? p.durations[0] ?? 0);
  }
  return { usd, unpriced };
}
