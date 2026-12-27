// ── link/composerMath.ts (v6.8.8.14 session 2, Gates A and B) — what a composer's record means, the same on both sides ──
//
// The composer contract (composerContract.ts) says what each model takes and what it costs. This reads it: which values hold together, what they cost, what
// LocAI calls the result. The phone's composer uses it as he touches it (src/pocket/), and LocAI uses it again on what the phone sent before anything is spent
// (worldsMake.ts, worldsAsk.ts), so the two can never differ. Pure, and it imports nothing: the phone's bundle carries it.

export type Value = string | number;
export interface Option { value: Value; label?: string }
interface Base { id: string; label: string; /** only with, or only without, a picture of his in the composer */ only?: 'with-source' | 'without-source'; /** one line under the control */ note?: string;
  /** what is left of the options while another control stands where it says */ holds?: Array<{ when: Record<string, readonly Value[]>; options: readonly Value[] }> }
export type MakerControl = Base & (
  | { kind: 'shape'; options: Option[]; start: Value } | { kind: 'pick'; options: Option[]; start: Value; unit?: string }
  | { kind: 'range'; min: number; max: number; step: number; start: number; unit?: string } | { kind: 'switch'; start: boolean } | { kind: 'text'; start: string; max: number; hold?: string });
/** What one make costs: a rate for the values it depends on, times what it is billed by. */
export interface MakerQuote { per: 'image' | 'second' | 'video'; by: string[]; rates: Record<string, number>; /** instead of `rates` once there is a picture of his in it */ withSource?: Record<string, number>; /** for each picture of his, once a request, however many come out of it */ perSource?: number }
export interface MakerFacts { controls: MakerControl[]; /** pictures of his it can take */ sources: { max: number; needs?: boolean }; quote: MakerQuote | null }
export type Values = Record<string, Value | boolean | string[] | null>;

const keyOf = (by: readonly string[], v: Values) => by.map(k => String(v[k] ?? '')).join('|');
const step = (n: number, c: { min: number; max: number; step: number }) => { const k = Math.round((Math.min(c.max, Math.max(c.min, n)) - c.min) / c.step) * c.step + c.min; return Math.round(Math.min(c.max, k) * 1000) / 1000; };
/** The controls that hold with this many pictures of his in the composer. */
export const controlsWith = (f: Pick<MakerFacts, 'controls'>, sources: number): MakerControl[] => f.controls.filter(c => !c.only || (c.only === 'with-source') === sources > 0);
/** The options of one control as the others stand. */
export function optionsNow(c: MakerControl, v: Values): Option[] {
  if (c.kind !== 'shape' && c.kind !== 'pick') return [];
  const h = c.holds?.find(x => Object.entries(x.when).every(([k, list]) => list.includes(v[k] as Value)));
  return h ? c.options.filter(o => h.options.includes(o.value)) : c.options;
}
/** The values this model takes, made whole: one it does not know goes, one it cannot take falls back to its start. Never throws. */
export function fitValues(f: Pick<MakerFacts, 'controls'>, raw: unknown, sources = 0): Values {
  const given = raw && typeof raw === 'object' ? raw as Values : {}, out: Values = {}, list = controlsWith(f, sources);
  for (const c of list) {
    const v = given[c.id];
    if (c.kind === 'switch') out[c.id] = typeof v === 'boolean' ? v : c.start;
    else if (c.kind === 'text') out[c.id] = typeof v === 'string' ? v.slice(0, c.max) : c.start;
    else if (c.kind === 'range') out[c.id] = typeof v === 'number' && Number.isFinite(v) ? step(v, c) : c.start;
    else out[c.id] = c.options.some(o => o.value === v) ? v as Value : c.start;
  }
  for (const c of list) if ((c.kind === 'shape' || c.kind === 'pick') && c.holds) { const o = optionsNow(c, out); if (o.length && !o.some(x => x.value === out[c.id])) out[c.id] = (o.some(x => x.value === c.start) ? c.start : o[0]!.value); }
  return out;
}
/** Dollars for this make, or null: LocAI has no price for it, and says so. */
export function quoteMake(f: Pick<MakerFacts, 'quote'>, v: Values, sources = 0): number | null {
  const q = f.quote; if (!q) return null;
  const rate = (sources > 0 && q.withSource ? q.withSource : q.rates)[keyOf(q.by, v)]; if (rate === undefined || !Number.isFinite(rate)) return null;
  const n = q.per === 'image' ? Math.max(1, Number(v.count) || 1) : q.per === 'second' ? Number(v.duration) : 1; if (!(n > 0)) return null;
  return Math.round((rate * n + (q.perSource ?? 0) * sources) * 1e6) / 1e6;
}
export const quoteKey = keyOf;

/** LocAI's own name for what the composer would do now (D39: there is no list of modes; it is whatever is in the composer). */
export type MakeMode = 'text-to-image' | 'image-to-image' | 'multi-image-edit' | 'text-to-video' | 'image-to-video';
export const makeMode = (kinds: readonly string[], sources: number): MakeMode => (kinds.includes('video') ? (sources ? 'image-to-video' : 'text-to-video') : sources > 1 ? 'multi-image-edit' : sources ? 'image-to-image' : 'text-to-image');
export const MODE_NAME: Readonly<Record<MakeMode, string>> = { 'text-to-image': 'Text → Image', 'image-to-image': 'Image → Image', 'multi-image-edit': 'Multi-Image Edit', 'text-to-video': 'Text → Video', 'image-to-video': 'Image → Video' };
/** Width over height of a shape as any of the makers writes it (`16:9`, `1024x1536`, `1664*928`); null: it decides. */
export function ratioOf(v: unknown): number | null { const m = /^(\d+(?:\.\d+)?)[:x*](\d+(?:\.\d+)?)$/i.exec(String(v ?? '')); return m && Number(m[2]) > 0 ? Number(m[1]) / Number(m[2]) : null; }

/* ── asking ── */
export interface AskModel { price: { input: number; output: number } | null; fast?: { multiplier: number } | null; output?: { max?: number }; effort: { levels: string[]; start: string }; thinking: { style: string; canDisable: boolean }; temperature: { free: boolean }; tools: Array<{ id: string }> }
/** What an ordinary answer is guessed at: what LocAI sends beside his words, and how long a reply is. A guess for the pill, never a bill. */
export const ASK_GUESS = { context: 900, answer: 500 } as const;
/** `chars`: his words and those before them that go along. */
export function quoteAsk(m: Pick<AskModel, 'price' | 'fast'>, v: Values, chars: number): number | null {
  if (!m.price) return null;
  const times = v.fast === true && m.fast ? m.fast.multiplier : 1;
  return ((chars / 4 + ASK_GUESS.context) * m.price.input + ASK_GUESS.answer * m.price.output) * times / 1e6;
}
/** What a whole table would cost: each in turn, each having read those before it (`HEARD` characters for each answer). `unpriced`: whom LocAI has no price for; they are not in `usd`. The
 *  phone's receipt and the Mac's check are this one sum. */
export const HEARD = 2000;
export function quoteTable<K extends string>(seats: ReadonlyArray<{ id: K; model: Pick<AskModel, 'price' | 'fast'> | null; values: Values }>, rounds: number, chars: number): { usd: number; per: Partial<Record<K, number>>; unpriced: K[] } {
  const per: Partial<Record<K, number>> = {}, unpriced: K[] = []; let heard = 0;
  for (let r = 0; r < rounds; r++) for (const s of seats) { const n = s.model ? quoteAsk(s.model, s.values, chars + heard) : null; if (n === null) { if (!unpriced.includes(s.id)) unpriced.push(s.id); } else per[s.id] = (per[s.id] ?? 0) + n; heard += HEARD; }
  return { usd: Object.values<number | undefined>(per).reduce<number>((a, b) => a + (b ?? 0), 0), per, unpriced };
}
/** The settings an exact chat model takes, made whole. A tool it does not have goes. */
export function fitAsk(m: AskModel, raw: unknown): Values {
  const g = raw && typeof raw === 'object' ? raw as Values : {}, out: Values = {};
  if (m.effort.levels.length) out.effort = m.effort.levels.includes(String(g.effort)) ? String(g.effort) : m.effort.start;
  if (m.thinking.canDisable) out.thinking = g.thinking !== false;
  if (m.temperature.free) out.temperature = typeof g.temperature === 'number' && Number.isFinite(g.temperature) ? Math.min(2, Math.max(0, Math.round(g.temperature * 20) / 20)) : null;
  if (m.fast) out.fast = g.fast === true;
  out.tools = Array.isArray(g.tools) ? m.tools.map(t => t.id).filter(id => (g.tools as string[]).includes(id)) : [];
  return out;
}

/* ── the two limits, before anything is sent ── */
export interface Limits { /** his ceiling for one send, or null: he turned it off */ hardStopUsd: number | null; /** he said a thing without a price may go under it */ unknownOk?: boolean; /** this phone's day (capUsd 0: none); null: the Mac has not said */ day: { capUsd: number; spentUsd: number; heldUsd: number } | null }
export type LimitAnswer = { ok: true } | { ok: false; by: 'hard-stop' | 'no-price' | 'day'; reason: string };
const usd = (n: number) => `$${n >= 0.995 || n === 0 ? n.toFixed(2) : n.toFixed(n >= 0.1 ? 2 : 3).replace(/(\.\d\d)0$/, '$1')}`;
/** May this be sent? Asked on the phone before it leaves, and again by the Mac before it is paid for. Pure. */
export function withinLimits(estimate: number | null, l: Limits): LimitAnswer {
  if (l.hardStopUsd !== null && estimate === null && !l.unknownOk) return { ok: false, by: 'no-price', reason: `LocAI has no price for this before it is made, so your Hard Stop of ${usd(l.hardStopUsd)} could not hold it. Allow it without a price, or pick another.` };
  if (l.hardStopUsd !== null && estimate !== null && estimate > l.hardStopUsd) return { ok: false, by: 'hard-stop', reason: `This is about ${usd(estimate)}, over your Hard Stop of ${usd(l.hardStopUsd)}. Nothing was sent.` };
  if (l.day && l.day.capUsd > 0 && l.day.spentUsd + l.day.heldUsd + (estimate ?? 0) > l.day.capUsd) return { ok: false, by: 'day', reason: `This iPhone has ${usd(Math.max(0, l.day.capUsd - l.day.spentUsd - l.day.heldUsd))} left of its ${usd(l.day.capUsd)} for today. Raise the limit on your Mac, in TIA › Settings › System & Remote.` };
  return { ok: true };
}
