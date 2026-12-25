// ── brains/brainList.ts (v6.8.8.9 session 9, the contract (a)) — one list of brains for every screen ──
// [Ty, 12-18: every brain he uses shown the way Qwen, Apple on this Mac and the private cloud are, "sensibly"]. Today, Activity,
// the Check-up's tabs, the use pane and its chart each wrote their own list of three. This is the one list they all read:
// built from the local profiles (scripts/local-models.json), the paid models' records (brains/paidChoice.ts) and the turn
// records of a period, so a new model appears without a new screen. A brain with nothing in the period has `hasNumbers`
// false: a screen shows its name with no numbers, never an empty chart. Pure: callers pass what they read.
import { LOCAL_MODEL_PROFILES, nameOf, localKeyOfRecord, type LocalModelProfile } from '../localModels';
import { paidModelOf } from './paidChoice';

export type BrainKind = 'on-device' | 'private-cloud' | 'local' | 'paid' | 'realtime';
/** The tint a brain wears: its `data-provider` value (styles/70-v6852-tai-models.css), each from its own token. */
export type BrainTint = 'apple' | 'qwen' | 'gemma' | 'gemini' | 'claude' | 'xai' | 'openai';
export interface BrainEntry {
  /** stable id: 'apple', 'pcc', 'cloud-pro', `local:<profile key>`, `paid:<model id>`, 'grok-realtime', 'gemini-live', 'openai-live' */
  id: string; name: string; tint: BrainTint; kind: BrainKind;
  /** a local profile's key, or a paid model's id */ key?: string;
  /** whether the period holds any of its numbers (turns, calls or dollars) */ hasNumbers: boolean;
  /** what the period holds for it, when known (turns answered) */ turns: number;
}
export const APPLE_ID = 'apple', PCC_ID = 'pcc', CLOUD_PRO_ID = 'cloud-pro', GROK_ID = 'grok-realtime', GEMINI_LIVE_ID = 'gemini-live', OPENAI_LIVE_ID = 'openai-live';
export const localBrainId = (key: string) => `local:${key}`;
export const paidBrainId = (model: string) => `paid:${model}`;
const LOCAL_TINT = (p: LocalModelProfile): BrainTint => (p.tint === 'gemma' ? 'gemma' : 'qwen');

/** What answered one turn record, as a brain id (Gate B3: labels follow who answered; never "Qwen" on a Gemma or private-cloud
 *  row). Null when no brain answered (LocAI's own line). Pure. */
export function brainOfRecord(r: { mode?: unknown; answeredBy?: unknown; localModel?: unknown; qwen?: unknown; route?: { deepBrain?: unknown; paidModel?: unknown; paidSpend?: { model?: unknown } | null } | null }): string | null {
  const mode = String(r.mode ?? '');
  if (mode === 'xai-realtime') return GROK_ID;
  if (mode === 'gemini-live-free' || mode === 'gemini-live-paid') return GEMINI_LIVE_ID;
  if (mode === 'openai-live') return OPENAI_LIVE_ID;
  const by = r.answeredBy, deep = r.route?.deepBrain;
  if (by === 'none' || by == null) return null;
  if (by === 'apple') return APPLE_ID;
  if (deep === 'paid') { const m = r.route?.paidModel ?? r.route?.paidSpend?.model; return typeof m === 'string' && m ? paidBrainId(m) : 'paid'; }
  if (deep === 'pcc') return PCC_ID;
  if (deep === 'cloud-pro') return CLOUD_PRO_ID;
  const local = localKeyOfRecord(r as Parameters<typeof localKeyOfRecord>[0]);
  if (local) return localBrainId(local);
  return by === 'pcc' ? PCC_ID : null;
}

export interface BrainListInputs {
  /** turns per brain id in the period (from the records: brainOfRecord) */ counts?: Readonly<Record<string, number>>;
  /** local profile keys installed on this Mac (absent: every profile) */ installed?: readonly string[] | null;
  /** the paid model he has chosen now, if any */ paidChosen?: string | null;
  /** whether the realtime voices are listed when they have no numbers (they are when he has a key for them) */ realtime?: { grok?: boolean; geminiLive?: boolean; gptLive?: boolean };
  /** whether Cloud Pro is listed with no numbers (his shortcut is installed) */ cloudPro?: boolean;
}
/** The one list, in the order he chooses brains: Apple on this Mac, the private cloud, Cloud Pro, each local model, the paid
 *  brains, the realtime voices. A paid model is listed when chosen or when the period holds its numbers. Pure. */
export function brainList(i: BrainListInputs = {}): BrainEntry[] {
  const counts = i.counts ?? {}, n = (id: string) => Math.max(0, Math.round(counts[id] ?? 0));
  const entry = (id: string, name: string, tint: BrainTint, kind: BrainKind, key?: string): BrainEntry => ({ id, name, tint, kind, ...(key ? { key } : {}), turns: n(id), hasNumbers: n(id) > 0 });
  const out: BrainEntry[] = [entry(APPLE_ID, 'Apple on this Mac', 'apple', 'on-device'), entry(PCC_ID, 'Private cloud', 'apple', 'private-cloud')];
  if (i.cloudPro || n(CLOUD_PRO_ID) > 0) out.push(entry(CLOUD_PRO_ID, 'Cloud Pro', 'apple', 'private-cloud'));
  for (const p of LOCAL_MODEL_PROFILES) if (!i.installed || i.installed.includes(p.key) || n(localBrainId(p.key)) > 0) out.push(entry(localBrainId(p.key), nameOf(p), LOCAL_TINT(p), 'local', p.key));
  const paid = new Set<string>([...(i.paidChosen ? [i.paidChosen] : []), ...Object.keys(counts).filter(k => k.startsWith('paid:') && n(k) > 0).map(k => k.slice(5))]);
  for (const m of paid) { const pm = paidModelOf(m); out.push(entry(paidBrainId(m), pm?.label ?? m, pm?.provider === 'anthropic' ? 'claude' : 'gemini', 'paid', m)); }
  if (i.realtime?.grok || n(GROK_ID) > 0) out.push(entry(GROK_ID, 'Grok Realtime', 'xai', 'realtime'));
  if (i.realtime?.geminiLive || n(GEMINI_LIVE_ID) > 0) out.push(entry(GEMINI_LIVE_ID, 'Gemini Live', 'gemini', 'realtime'));
  if (i.realtime?.gptLive || n(OPENAI_LIVE_ID) > 0) out.push(entry(OPENAI_LIVE_ID, 'GPT Live', 'openai', 'realtime'));
  return out;
}
/** Turns per brain id from a period's records (each record's brainOfRecord). Pure. */
export function countByBrain(records: ReadonlyArray<Parameters<typeof brainOfRecord>[0]>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of records) { const id = brainOfRecord(r); if (id) out[id] = (out[id] ?? 0) + 1; }
  return out;
}
/** A brain's name by id (a screen's label for a row), from the same list. Pure. */
export function brainName(id: string | null | undefined): string | null {
  if (!id) return null;
  if (id.startsWith('paid:')) return paidModelOf(id.slice(5))?.label ?? id.slice(5);
  if (id.startsWith('local:')) { const p = LOCAL_MODEL_PROFILES.find(x => x.key === id.slice(6)); return p ? nameOf(p) : id.slice(6); }
  return ({ [APPLE_ID]: 'Apple on this Mac', [PCC_ID]: 'Private cloud', [CLOUD_PRO_ID]: 'Cloud Pro', [GROK_ID]: 'Grok Realtime', [GEMINI_LIVE_ID]: 'Gemini Live', [OPENAI_LIVE_ID]: 'GPT Live' } as Record<string, string>)[id] ?? null;
}
