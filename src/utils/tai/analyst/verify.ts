// ── analyst/verify.ts (v6.8.8 Gate A, item 2) — one typed question to a local model, and the check of its answer in code ──
//
// The model never writes a Finding. It answers a small typed question over labelled passages and must cite a label.
// LocAI then checks the answer itself: the cited label was offered, and every number in the value occurs in the cited
// passage's text (webTables.everyNumberIn). An answer that is unsure, cites nothing, cites a label that was not offered,
// or carries a number the passage does not contain is dropped and counted, never written.
import { everyNumberIn } from '../browser/webTables';
import type { Passage } from './finding';

export interface SchemaField { name: string; kind: 'string' | 'boolean' | 'enum'; description: string; choices?: readonly string[] }
export interface TypedQuestion { instructions: string; prompt: string; schema: { name: string; fields: readonly SchemaField[] } }
/** Ask a LOCAL model (Apple's on-device model, or local Qwen) one typed question. Injected, so tests use a fake. */
export type LocalAsk = (q: TypedQuestion, signal?: AbortSignal) => Promise<Record<string, unknown>>;

export type DropCode = 'unsure' | 'not-addressed' | 'no-citation' | 'unknown-label' | 'number-not-in-passage' | 'wrong-row' | 'page-not-about-model'
  | 'empty' | 'ask-failed' | 'no-evidence' | 'evidence-missing' | 'stopped'
  /* v6.8.8 close: a value that does not fit its field's type (F6, F7); a price read off the provider's own pages (F8). */
  | 'not-its-type' | 'not-provider-page'
  /* v6.8.8.12 s3 (A1): the words a reader quoted are not on the page it named; a price of another kind (batch, fast, a cache write). */
  | 'quote-not-on-page' | 'other-price';
export interface ModelAnswer { value: string; cites: string[] }
export type Verified = { ok: true; cited: Passage[] } | { ok: false; code: DropCode };

/** The passages as data for a model's prompt: "[W1] title — url" then the text between <<< and >>>. */
export function passageBlock(passages: readonly Passage[]): string {
  return passages.map(p => `[${p.label}] ${(p.evidence.title || p.evidence.url || p.evidence.ref).slice(0, 160)}${p.evidence.url ? ` — ${p.evidence.url}` : ''}\n<<<\n${p.text.replace(/>>>/g, '> > >')}\n>>>`).join('\n');
}

/** Check one answer against the passages offered. Pure. */
export function verifyAnswer(a: ModelAnswer, offered: readonly Passage[]): Verified {
  const cites = [...new Set(a.cites.map(c => String(c).trim()).filter(Boolean))];
  if (!cites.length) return { ok: false, code: 'no-citation' };
  const byLabel = new Map(offered.map(p => [p.label, p]));
  const cited = cites.map(c => byLabel.get(c));
  if (cited.some(p => !p)) return { ok: false, code: 'unknown-label' };
  const text = (cited as Passage[]).map(p => p.text).join('\n');
  if (!everyNumberIn(a.value, text)) return { ok: false, code: 'number-not-in-passage' };
  return { ok: true, cited: cited as Passage[] };
}

/** Ask, never throwing: a failed or refused ask is `null` (counted as ask-failed by the caller). */
export async function askSafely(ask: LocalAsk, q: TypedQuestion, signal?: AbortSignal): Promise<Record<string, unknown> | null> {
  try { const v = await ask(q, signal); return v && typeof v === 'object' ? v : null; } catch { return null; }
}

export type Drops = Partial<Record<DropCode, number>>;
export const countDrop = (d: Drops, code: DropCode) => { d[code] = (d[code] ?? 0) + 1; };
