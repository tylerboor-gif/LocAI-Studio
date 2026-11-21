// ── bench/pictureCompare.ts (v6.8.8 P0, item 3) — Apple against Qwen on the recent desk pictures, marked by Ty ──
// The Workbench's side-by-side ("Try Apple on a picture"): each kept desk look (senses/lastLook.ts, at most eight, page
// memory only) is put to Apple with the same picture and question Qwen had; Ty marks each answer Right or Wrong. Apple's
// answers and Ty's marks live here, in this page's memory only, and go with the looks (Forget, reload, or a look dropping
// out of the eight). Which pictures Qwen may be shown is unchanged: this never sends anything to Qwen.
// The probe (stage afm-2, step afm2-picture-compare) reads ONE numbers-only row, suite `picture-compare`: how many were
// asked, answered, marked and right, and the median and worst time, per model. No picture, question or answer text.
import type { LastLook } from '../senses/lastLook';
import type { ApplePictureOutcome } from './applePicture';
import { probeRowWriter } from '../../hubProbeRows';

export type Mark = 'right' | 'wrong';
export interface AppleTry { outcome: ApplePictureOutcome; scaled: boolean }
interface Entry { apple?: AppleTry; appleMark?: Mark; qwenMark?: Mark }

let entries = new Map<number, Entry>(), version = 0;
const listeners = new Set<() => void>();
const changed = () => { version++; for (const f of [...listeners]) { try { f(); } catch { /* a reader never breaks the table */ } } };
export const subscribeCompare = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const compareVersion = () => version;
export const compareEntry = (at: number): Readonly<Entry> => entries.get(at) ?? {};
const put = (at: number, patch: Partial<Entry>) => { entries.set(at, { ...(entries.get(at) ?? {}), ...patch }); changed(); };
export const noteAppleTry = (at: number, t: AppleTry) => put(at, { apple: t, appleMark: undefined });
/** Press a mark; pressing the same mark again clears it. */
export function markAnswer(at: number, model: 'apple' | 'qwen', mark: Mark): void {
  const key = model === 'apple' ? 'appleMark' : 'qwenMark';
  put(at, { [key]: entries.get(at)?.[key] === mark ? undefined : mark });
}
/** Forget everything kept here (with the looks). */
export function forgetCompare(): void { if (entries.size) { entries = new Map(); changed(); } }
/** Keep only the entries of looks still kept. */
export function keepOnly(looks: readonly LastLook[]): void {
  const keep = new Set(looks.map(l => l.at));
  if ([...entries.keys()].some(at => !keep.has(at))) { entries = new Map([...entries].filter(([at]) => keep.has(at))); changed(); }
}

export interface ModelTotals { asked: number; answered: number; marked: number; right: number; medianMs: number | null; worstMs: number | null }
const median = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m]! : Math.round((s[m - 1]! + s[m]!) / 2); };
const totals = (asked: number, ms: number[], marks: Array<Mark | undefined>): ModelTotals =>
  ({ asked, answered: ms.length, marked: marks.filter(Boolean).length, right: marks.filter(m => m === 'right').length, medianMs: median(ms), worstMs: ms.length ? Math.max(...ms) : null });

/** Per model: Qwen was asked every kept look (his time is known once he finished); Apple, the looks put to him here. Pure. */
export function compareTotals(looks: readonly LastLook[], entryOf: (at: number) => Readonly<Entry> = compareEntry): { qwen: ModelTotals; apple: ModelTotals } {
  const qwenMs = looks.filter(l => l.qwenMs != null).map(l => l.qwenMs!);
  const tried = looks.filter(l => entryOf(l.at).apple);
  const appleMs = tried.map(l => entryOf(l.at).apple!.outcome).filter(o => o.ok).map(o => (o as { ms: number }).ms);
  return {
    qwen: totals(looks.length, qwenMs, looks.map(l => (l.qwenMs != null ? entryOf(l.at).qwenMark : undefined))),
    apple: totals(tried.length, appleMs, tried.map(l => (entryOf(l.at).apple!.outcome.ok ? entryOf(l.at).appleMark : undefined))),
  };
}

/** The probe's row: numbers only. v6.8.8 K2 (item 4): `appleFailed` counts Apple's tries that ended in an error, and
 *  one `appleError<Code>` count per error code (the code in the key's name, e.g. `appleErrorGuardrailRefusal`), so the
 *  receipt can say why Apple did not answer without the row carrying any text. */
export interface PictureCompareRow {
  looks: number; appleScaled: number;
  qwenAsked: number; qwenAnswered: number; qwenMarked: number; qwenRight: number; qwenMedianMs: number; qwenWorstMs: number;
  appleAsked: number; appleAnswered: number; appleMarked: number; appleRight: number; appleMedianMs: number; appleWorstMs: number;
  appleFailed: number;
  [appleErrorCode: `appleError${string}`]: number;
}
/** An error code as the tail of a metric name: `guardrail-refusal` → `GuardrailRefusal`; anything else → `Other`. Pure. */
export function errorKeyOf(code: string): string {
  const parts = String(code ?? '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const k = parts.map(x => x.charAt(0).toUpperCase() + x.slice(1)).join('');
  return /^[A-Z][A-Za-z0-9]{0,29}$/.test(k) ? k : 'Other';
}
export function pictureCompareRow(looks: readonly LastLook[], entryOf: (at: number) => Readonly<Entry> = compareEntry): PictureCompareRow {
  const t = compareTotals(looks, entryOf), n = (v: number | null) => v ?? -1;
  const failed = looks.map(l => entryOf(l.at).apple?.outcome).filter((o): o is Extract<ApplePictureOutcome, { ok: false }> => !!o && !o.ok);
  const errors: Record<`appleError${string}`, number> = {};
  for (const o of failed) { const k = `appleError${errorKeyOf(o.code)}` as const; errors[k] = (errors[k] ?? 0) + 1; }
  return {
    looks: looks.length, appleScaled: looks.filter(l => entryOf(l.at).apple?.scaled).length,
    qwenAsked: t.qwen.asked, qwenAnswered: t.qwen.answered, qwenMarked: t.qwen.marked, qwenRight: t.qwen.right, qwenMedianMs: n(t.qwen.medianMs), qwenWorstMs: n(t.qwen.worstMs),
    appleAsked: t.apple.asked, appleAnswered: t.apple.answered, appleMarked: t.apple.marked, appleRight: t.apple.right, appleMedianMs: n(t.apple.medianMs), appleWorstMs: n(t.apple.worstMs),
    appleFailed: failed.length, ...errors,
  };
}
/** Stores the row in LocAI's local telemetry store (loopback) when it changed; only once Apple was asked at least once. */
export const writePictureCompareRow = probeRowWriter<PictureCompareRow>('picture-compare');
