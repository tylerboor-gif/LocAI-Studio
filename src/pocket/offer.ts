// ── pocket/offer.ts (v6.8.8.14 session 2, Gate A1) — what the composer can offer now, read from the Mac's own contract ──
//
// The phone holds no list of models, controls or prices (D37). This turns the record the Mac sent (tai/link/composerContract.ts) into what the composer draws: who, which models, which
// controls each really has, what it would cost. A model added to LocAI is here the same minute. Pure but for the quick seats, which are his and stay on this phone.
import type { ComposerContract, ComposerMaker, ComposerModel } from '../utils/tai/link/composerContract';
import { controlsWith, fitAsk, fitValues, optionsNow, quoteAsk, quoteMake, quoteTable, type MakeMode, type Option, type Value, type Values } from '../utils/tai/link/composerMath';
import type { RGB } from './goo';

export type World = 'generate' | 'interact';
/** What is made. */
export type Kind = 'image' | 'video';
/** A provider's colour on black, day and night: the one thing about a provider that is the phone's own drawing. One not named here takes LocAI's blue. */
const HUES: Readonly<Record<string, RGB>> = { xai: [.72, .75, 1], openai: [.18, .83, .73], gemini: [.36, .62, 1], anthropic: [.95, .55, .36], deepseek: [.42, .52, 1], kimi: [.75, .55, 1], zai: [.5, .56, 1], alibaba: [1, .5, .12] };
const SHORT: Readonly<Record<string, string>> = { alibaba: 'Qwen', zai: 'GLM', openai: 'GPT', anthropic: 'Claude', xai: 'Grok' };
export const hueOf = (provider: string): RGB => HUES[provider] ?? [.6, .72, 1];
export const PINK: RGB = [1, .4, .72], TEAL: RGB = [.3, .95, .85], PURPLE: RGB = [.68, .52, 1], AMBER: RGB = [1, .72, .12];

export interface Ctl { id: string; label: string; kind: 'shape' | 'pick' | 'range' | 'switch' | 'many' | 'text'; options: Option[]; blurbs?: Record<string, string>; start: Value | boolean | string[] | null; min?: number; max?: number; step?: number; unit?: string; ends?: string[]; /** the word for "it decides", when it may be left */ none?: string; note?: string; hold?: string }
/** A model with its provider, whichever world. */
export interface Seat { provider: string; model: string }
export interface Offer { provider: string; name: string; /** the one LocAI begins with */ start?: string; models: Array<{ id: string; label: string; line: string; video?: boolean }> }
const group = <T extends { provider: string; providerName: string; model: string; label: string }>(list: readonly T[], line: (m: T) => string, video?: (m: T) => boolean): Offer[] => {
  const out = new Map<string, Offer>(); for (const m of list) { const o = out.get(m.provider) ?? { provider: m.provider, name: SHORT[m.provider] ?? m.providerName, models: [] }; o.models.push({ id: m.model, label: m.label, line: line(m), ...(video?.(m) ? { video: true } : {}) }); out.set(m.provider, o); } return [...out.values()];
};
const usd = (n: number) => (n >= 1 ? `$${n.toFixed(2)}` : `$${n.toFixed(n < .1 ? 3 : 2).replace(/0$/, '')}`);
export const isVideo = (m: Pick<ComposerMaker, 'kinds'>) => m.kinds.includes('video');
/** Who can make something from here: only what the contract gives controls for. `kind`: pictures or video only; `takes`: only who can start from a picture of his. */
export const makers = (c: ComposerContract | null, only: { kind?: Kind | null; takes?: boolean } = {}): Offer[] => group((c?.generate.models ?? []).filter(m => m.controls && (!only.kind || isVideo(m) === (only.kind === 'video')) && (!only.takes || (m.sources?.max ?? 0) > 0)), m => { const f = { controls: m.controls!, quote: m.quote ?? null }, v = fitValues(f, {}, m.sources?.needs ? 1 : 0), n = quoteMake(f, v, m.sources?.needs ? 1 : 0); return n === null ? 'Its price is known after' : isVideo(m) ? `≈ ${usd(n)}${v.duration ? ` for ${v.duration} s` : ' a clip'}` : `≈ ${usd(n)} an image`; }, isVideo);
export const askable = (c: ComposerContract | null): Offer[] => group(c?.interact.models ?? [], m => (m.price ? `$${m.price.input}/M in · $${m.price.output}/M out` : 'Price not listed')).map(o => ({ ...o, start: c?.interact.starts?.[o.provider] }));
/** Who can sit at a Roundtable: its seats, with the models each may use there. */
export const tableSeats = (c: ComposerContract | null): Offer[] => (c?.roundtable.seats ?? []).filter(s => s.models.length).map(s => group(s.models, m => (m.price ? `$${m.price.input}/M in · $${m.price.output}/M out` : 'Price not listed'))[0]!).filter(Boolean);
export const maker = (c: ComposerContract | null, s: Seat): ComposerMaker | null => c?.generate.models.find(m => m.provider === s.provider && m.model === s.model && m.controls) ?? null;
export const chatModel = (c: ComposerContract | null, s: Seat): ComposerModel | null => c?.interact.models.find(m => m.provider === s.provider && m.model === s.model) ?? c?.roundtable.seats.flatMap(x => x.models).find(m => m.provider === s.provider && m.model === s.model) ?? null;

/** v6.9 S2 (A1): the five things Generate does, by LocAI's own names for them, and what each asks of a model. */
export const MODES: ReadonlyArray<{ mode: MakeMode; kind: Kind; pictures: number; line: string }> = [
  { mode: 'text-to-image', kind: 'image', pictures: 0, line: 'From your words' }, { mode: 'image-to-image', kind: 'image', pictures: 1, line: 'Change a picture of yours' }, { mode: 'multi-image-edit', kind: 'image', pictures: 2, line: 'Put several pictures into one' },
  { mode: 'text-to-video', kind: 'video', pictures: 0, line: 'A clip from your words' }, { mode: 'image-to-video', kind: 'video', pictures: 1, line: 'Make a picture move' }];
export const does = (m: ComposerMaker, x: { kind: Kind; pictures: number }): boolean => isVideo(m) === (x.kind === 'video') && (x.pictures ? (m.sources?.max ?? 0) >= x.pictures : !m.sources?.needs);
/** Who does it at this maker's: the model he is on if it can, else the maker's first that can. Null: nobody there. */
export const doer = (c: ComposerContract | null, s: Seat, x: { kind: Kind; pictures: number }): ComposerMaker | null => { const mine = (c?.generate.models ?? []).filter(m => m.provider === s.provider && m.controls && does(m, x)); return mine.find(m => m.model === s.model) ?? mine[0] ?? null; };

const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);
export function makerControls(m: ComposerMaker, values: Values, sources: number): Ctl[] {
  return controlsWith({ controls: m.controls ?? [] }, sources).map(c => c.kind === 'range' ? { id: c.id, label: c.label, kind: 'range', options: [], start: c.start, min: c.min, max: c.max, step: c.step, unit: c.unit, note: c.note } : c.kind === 'switch' ? { id: c.id, label: c.label, kind: 'switch', options: [], start: c.start, note: c.note } : c.kind === 'text' ? { id: c.id, label: c.label, kind: 'text', options: [], start: c.start, max: c.max, hold: c.hold, note: c.note } : { id: c.id, label: c.label, kind: c.kind, options: optionsNow(c, values), start: c.start, unit: c.kind === 'pick' ? c.unit : undefined, note: c.note });
}
export function chatControls(m: ComposerModel, words?: Record<string, { label?: string; blurb?: string } | string>): Ctl[] {
  const out: Ctl[] = [], w = (l: string) => { const x = words?.[l]; return typeof x === 'object' ? x : undefined; };
  if (m.effort.levels.length) out.push({ id: 'effort', label: m.provider === 'anthropic' ? 'Thinking effort' : m.provider === 'gemini' ? 'Thinking' : 'Reasoning effort', kind: 'pick', options: m.effort.levels.map(l => ({ value: l, label: w(l)?.label ?? cap(l) })), start: m.effort.start, note: 'Thinking is billed as output.' });
  if (m.thinking.canDisable) out.push({ id: 'thinking', label: 'Extended thinking', kind: 'switch', options: [], start: true });
  if (m.temperature.free) out.push({ id: 'temperature', label: 'Temperature', kind: 'range', options: [], start: null, min: 0, max: 2, step: .05, ends: ['Precise', 'Balanced', 'Creative'], none: 'Its own' });
  if (m.fast) out.push({ id: 'fast', label: m.fast.name, kind: 'switch', options: [], start: false, note: `Answers sooner at ${m.fast.multiplier} times the price${m.fast.preview ? '. A preview' : ''}.` });
  if (m.tools.length) out.push({ id: 'tools', label: 'Tools', kind: 'many', options: m.tools.map(t => ({ value: t.id, label: t.label })), blurbs: Object.fromEntries(m.tools.map(t => [t.id, t.blurb])), start: [], note: 'Run by the provider. Each use is billed.' });
  return out;
}
/** What stands away from the model's own start, by control. */
export const changed = (controls: readonly Ctl[], v: Values): string[] => controls.filter(c => JSON.stringify(v[c.id] ?? c.start) !== JSON.stringify(c.start)).map(c => c.id);
/** A value in few words, for its bud and the receipt. */
export function valueWords(c: Ctl, v: Values): string {
  const x = v[c.id] ?? c.start;
  if (c.kind === 'switch') return x ? 'On' : 'Off'; if (c.kind === 'text') return x ? 'Set' : ''; if (c.kind === 'many') return Array.isArray(x) && x.length ? String(x.length) : '';
  if (x === null) return c.none ?? ''; if (c.kind === 'range') return `${(c.step ?? 1) < 1 ? Number(x).toFixed(2).replace(/0$/, '') : x}${c.unit ? ` ${c.unit}` : ''}`;
  const o = c.options.find(o => o.value === x); if (c.kind === 'shape') return x === 'auto' || x === 'adaptive' ? 'Auto' : String(x); return o?.label ?? `${x}${c.unit === 's' ? ' s' : c.unit ?? ''}`;
}
/** A chat model's name without its maker's, for a small place. */
export const bare = (label: string) => label.replace(/^(?:Claude|Gemini|Grok|Kimi|DeepSeek|GPT|GLM|Qwen)[ -]?/, '') || label;
/** One or two letters that still say which model a small bead is: its line's initial and its number (Opus 5.6: O5, Sonnet: S5, GPT-6.2 Sol: G6). */
export function monogram(label: string): string { const b = bare(label), letter = (/[A-Za-z]/.exec(/^[A-Za-z]/.test(b) ? b : label)?.[0] ?? '?').toUpperCase(), n = /\d/.exec(label)?.[0] ?? ''; return `${letter}${n}`; }

/* ── a table (D57 to D60) ── */
export interface Table { seats: string[]; model: Record<string, string>; values: Record<string, Values>; room: { preset: string; rounds: number; target: number; hard: boolean } }
export const newTable = (c: ComposerContract | null, seats: string[] = []): Table => ({ seats, model: {}, values: {}, room: { preset: c?.roundtable.startPreset ?? '', rounds: c?.roundtable.room.rounds.min ?? 1, target: c?.roundtable.room.spendCeilingUsd ?? 1, hard: true } });
export const seatModel = (c: ComposerContract | null, t: Table, p: string): ComposerModel | null => { const list = c?.roundtable.seats.find(s => s.provider === p)?.models ?? []; return list.find(m => m.model === t.model[p]) ?? list.find(m => m.model === c?.interact.starts?.[p]) ?? list[0] ?? null; };
/** What the whole table would cost (composerMath.ts `quoteTable`, which the Mac checks by). `chars`: his words and those before them that go along. */
export const tableCost = (c: ComposerContract | null, t: Table, chars: number): { usd: number; per: Record<string, number>; unpriced: string[] } => { const q = quoteTable(t.seats.map(p => ({ id: p, model: seatModel(c, t, p), values: t.values[p] ?? {} })), t.room.rounds, chars); return { ...q, per: q.per as Record<string, number> }; };
/** The ways to behave that a table from the phone can have: one that needs a Producer or files is run at the Mac. */
export const waysFor = (c: ComposerContract | null): NonNullable<ComposerContract>['roundtable']['presets'] => (c?.roundtable.presets ?? []).filter(p => !p.needs.producer && !p.needs.files);
/** Who else could take the setting that stands on one seat, and as what; who cannot, and why. */
export function reach(c: ComposerContract | null, t: Table, from: string, id: string): { can: Array<{ provider: string; value: Values[string]; same: boolean }>; cannot: string[]; others: number } {
  const mine = seatModel(c, t, from), ctl = mine ? chatControls(mine).find(x => x.id === id) : undefined, v = ctl ? t.values[from]?.[id] ?? ctl.start : undefined, can: Array<{ provider: string; value: Values[string]; same: boolean }> = [], cannot: string[] = [];
  if (ctl) for (const p of t.seats) {
    if (p === from) continue; const m = seatModel(c, t, p), other = m ? chatControls(m).find(x => x.id === id) : undefined; if (!other) { cannot.push(p); continue; }
    let to = v as Values[string]; if (other.kind === 'many') { to = (v as string[]).filter(x => other.options.some(o => o.value === x)); if ((v as string[]).length && !to.length) { cannot.push(p); continue; } } else if (other.kind === 'pick' && !other.options.some(o => o.value === v)) { cannot.push(p); continue; }
    can.push({ provider: p, value: to, same: JSON.stringify(t.values[p]?.[id] ?? other.start) === JSON.stringify(to) });
  }
  return { can, cannot, others: Math.max(0, t.seats.length - 1) };
}

/* ── quick seats (D47): the last ones he used, and one he pinned, on this phone only ── */
export interface Quick { provider?: string; model?: string; values?: Values; table?: Table }
export interface Seats { log: Quick[]; pin: Quick | null }
const KEY = 'tia-pocket:seats:v1';
export const sameSeat = (a: Quick | null | undefined, b: Quick | null | undefined): boolean => !!a && !!b && (a.table || b.table ? JSON.stringify(a.table?.seats) === JSON.stringify(b.table?.seats) && a.table?.room.preset === b.table?.room.preset : a.provider === b.provider && a.model === b.model);
export function loadSeats(w: World): Seats { try { const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, Seats>; const s = v[w]; return { log: Array.isArray(s?.log) ? s.log.slice(0, 3) : [], pin: s?.pin ?? null }; } catch { return { log: [], pin: null }; } }
export function saveSeats(w: World, s: Seats): void { try { const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, Seats>; localStorage.setItem(KEY, JSON.stringify({ ...v, [w]: s })); } catch { /* for this visit only */ } }
/** A seat as today's contract allows it, or null: its model is gone. A setting a model lost goes back to its start, so nothing retired is ever sent. */
export function fitQuick(c: ComposerContract | null, w: World, q: Quick | null): Quick | null {
  if (!c || !q) return null;
  if (q.table) { const seats = q.table.seats.filter(p => seatModel(c, q.table!, p)); if (seats.length < 2) return null; const t = { ...newTable(c, seats), room: { ...newTable(c).room, ...q.table.room } }; if (!waysFor(c).some(p => p.id === t.room.preset)) t.room.preset = c.roundtable.startPreset; for (const p of seats) { const m = seatModel(c, q.table, p)!; t.model[p] = m.model; t.values[p] = fitAsk(m as never, q.table.values[p]); } return { table: t }; }
  const s = { provider: q.provider ?? '', model: q.model ?? '' };
  if (w === 'generate') { const m = maker(c, s); return m ? { ...s, values: fitValues({ controls: m.controls! }, q.values, m.sources?.needs ? 1 : 0) } : null; }
  const m = c.interact.models.find(x => x.provider === s.provider && x.model === s.model); return m ? { ...s, values: fitAsk(m as never, q.values) } : null;
}
/** At most two for the pool: the last one and the pinned one, each once, each still allowed. */
export function quickSeats(c: ComposerContract | null, w: World, s: Seats): Array<{ title: string; seat: Quick }> {
  const out: Array<{ title: string; seat: Quick }> = [], add = (title: string, q: Quick | null | undefined) => { const f = fitQuick(c, w, q ?? null); if (f && !out.some(o => sameSeat(o.seat, f))) out.push({ title, seat: f }); };
  add('Last time', s.log[0]); add('Pinned', s.pin); if (out.length < 2) add('Before that', s.log[1]); return out.slice(0, 2);
}
/** The settings that matter of a seat, in a few words. */
export function seatWords(c: ComposerContract | null, w: World, q: Quick): { name: string; line: string } {
  if (q.table) return { name: `Table of ${q.table.seats.length}`, line: q.table.seats.map(p => SHORT[p] ?? c?.roundtable.seats.find(s => s.provider === p)?.label ?? p).join(', ') };
  const s = { provider: q.provider!, model: q.model! }, m = w === 'generate' ? maker(c, s) : chatModel(c, s); if (!m) return { name: q.model ?? '', line: '' };
  const list = w === 'generate' ? makerControls(m as ComposerMaker, q.values ?? {}, 0) : chatControls(m as ComposerModel), off = changed(list, q.values ?? {});
  return { name: m.label, line: list.filter(x => off.includes(x.id)).map(x => (x.id === 'count' ? `${valueWords(x, q.values!)} images` : x.id === 'effort' ? `${valueWords(x, q.values!)} effort` : x.kind === 'switch' ? x.label : x.kind === 'many' ? `${valueWords(x, q.values!)} tools` : valueWords(x, q.values!))).filter(Boolean).slice(0, 2).join(', ') || 'Its usual settings' };
}
export { fitAsk, fitValues, quoteAsk, quoteMake };
