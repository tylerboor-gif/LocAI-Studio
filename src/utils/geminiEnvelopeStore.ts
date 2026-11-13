// ── geminiEnvelopeStore.ts (v6.7) — WHERE CONTINUATION ENVELOPES LIVE ──────────
//
// With `store:false` Google keeps nothing, so each assistant turn's exact provider
// steps (thought signatures, tool calls/results…) — its ProviderContinuationEnvelope
// — are kept locally and replayed. They are PROTOCOL STATE, not transcript: never
// rendered, never in a prompt, never in an export or a summary, and never a field on
// a canonical ChatMessage (four surfaces own four message models).
//
// IDENTITY. A record is filed under the stable LOCAL identity of the turn that
// produced it — (conversation key, assistant message id) — so it is durably tied to
// that exact turn. Surfaces with no ids (Hub workers, Compare, QuickAsk: single-shot)
// fall back to a content address.
//
// VALIDITY (the part that matters). A signed step is only meaningful in the context
// that produced it. Each record therefore stores
//     revision — hash of the turn's exact visible text (user + assistant), and
//     basis    — a CHAIN DIGEST of every earlier turn's identity, revision and
//                whether that turn was itself replayed from an envelope.
// At replay time the chain is re-walked from the top of the prompt and a record is
// used only if BOTH still match. So, with no per-case bookkeeping:
//   · a SEMANTIC EDIT of a turn changes its revision → that envelope and every later
//     one (their basis includes it) stop matching → visible text only;
//   · PURE UI WINDOWING never changes what is sent → nothing changes;
//   · real PROMPT-CONTEXT TRIMMING changes what precedes a turn → the chain resets,
//     the affected turns fall back to visible text, and the next turn starts a FRESH
//     chain anchored to what was actually sent. The reset is reported so it can be
//     written on the request trace (never a silent stale replay).
// Reload-safe (IndexedDB), bounded (LRU).

import { idbDelete, idbGet, idbKeys, idbPut } from './idb';
import type { ProviderContinuationEnvelope } from './geminiInteractionsEngine';

const PREFIX = 'gemini-envelope:';
export const ENVELOPE_LIMIT = 400;
const ROOT = 'root';

export interface EnvelopeRecord {
  v: 2;
  conversationKey?: string;
  turnId?: string;
  revision: string;
  basis: string;
  env: ProviderContinuationEnvelope;
}

/** One completed exchange as the request presents it: the user text, the assistant's visible text, and its local id. */
export interface EnvelopeTurn { id?: string; user: string; assistant: string }

export interface ReplayPlan {
  /** Aligned with the input turns; `undefined` = send that turn's visible text only. */
  envelopes: Array<ProviderContinuationEnvelope | undefined>;
  /** The chain digest the NEXT turn (the one being generated) is anchored to. */
  basis: string;
  /** Human-readable reasons a stored envelope was withheld — written on the request trace. */
  notes: string[];
}

const memory = new Map<string, EnvelopeRecord>();   // insertion order = recency

/** 53-bit string hash, hex. Not cryptographic — a local content/chain address. */
export function hash53(input: string): string {
  let h1 = 0xdeadbeef ^ input.length, h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0');
}

export const turnRevision = (user: string, assistant: string) => hash53(`${user}\u0000${assistant}`);

/** Storage key: durable local identity when the surface has one, else a content address. */
export function recordKey(conversationKey: string | undefined, turnId: string | undefined, revision: string): string {
  return conversationKey && turnId ? `t:${hash53(conversationKey)}:${turnId}` : `c:${revision}`;
}

/** The text of a LocAI message content (string, or the text parts of a parts array). */
export function textOfContent(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content.map(p => (p && typeof p === 'object' && (p as { type?: string }).type === 'text' ? String((p as { text?: string }).text ?? '') : '')).join('');
}

async function load(key: string): Promise<EnvelopeRecord | undefined> {
  const hit = memory.get(key);
  if (hit) { memory.delete(key); memory.set(key, hit); return hit; }
  try {
    const raw = await idbGet(PREFIX + key);
    if (typeof raw === 'string' && raw) {
      const rec = JSON.parse(raw) as EnvelopeRecord;
      if (rec?.v === 2 && Array.isArray(rec.env?.steps)) { memory.set(key, rec); return rec; }
    }
  } catch { /* a corrupt record is a miss, never a failure */ }
  return undefined;
}

/** Walk the prompt's turns in order and decide, per turn, whether its stored envelope may be replayed. */
/** v6.8.7.2 D11: `model` is the model this request goes to. An envelope another model produced (its thought signatures
 *  belong to that model and that prefix) is withheld, so switching among Argon, Carbon and Hydrogen never replays them. */
export async function planReplay(conversationKey: string | undefined, turns: readonly EnvelopeTurn[], model?: string): Promise<ReplayPlan> {
  const envelopes: ReplayPlan['envelopes'] = [];
  const notes: string[] = [];
  let digest = ROOT;
  for (let i = 0; i < turns.length; i++) {
    const t = turns[i];
    const revision = turnRevision(t.user, t.assistant);
    const rec = await load(recordKey(conversationKey, t.id, revision));
    const same = !!rec && rec.revision === revision;
    // A served snapshot of the same model ("gemini-4-argon-001") is the same model.
    const otherModel = !!model && !!rec?.env?.model && rec.env.model !== model && !rec.env.model.startsWith(`${model}-`);
    const valid = same && rec!.basis === digest && !otherModel;
    if (valid) envelopes.push(rec!.env);
    else {
      envelopes.push(undefined);
      if (rec && !same) notes.push(`turn ${i + 1}: edited since it was generated — continuation withheld`);
      else if (rec && otherModel) notes.push(`turn ${i + 1}: answered by ${rec.env.model}, not ${model} — its continuation is not replayed`);
      else if (rec) notes.push(`turn ${i + 1}: ${digest === ROOT ? 'earlier history is no longer in the prompt' : 'earlier context changed'} — fresh continuation chain started`);
    }
    digest = hash53(`${digest}|${t.id ?? ''}|${revision}|${valid ? 1 : 0}`);
  }
  return { envelopes, basis: digest, notes };
}

/** File the envelope of a turn that was just generated, anchored to the chain it was generated in. */
export async function rememberTurn(
  conversationKey: string | undefined, turnId: string | undefined, user: string, assistant: string,
  basis: string, env: ProviderContinuationEnvelope,
): Promise<void> {
  if (!env.steps.length) return;
  const revision = turnRevision(user, assistant);
  const key = recordKey(conversationKey, turnId, revision);
  const rec: EnvelopeRecord = { v: 2, ...(conversationKey ? { conversationKey } : {}), ...(turnId ? { turnId } : {}), revision, basis, env };
  memory.delete(key); memory.set(key, rec);
  try { await idbPut(PREFIX + key, JSON.stringify(rec)); } catch { /* the in-memory copy still serves this session */ }
  while (memory.size > ENVELOPE_LIMIT) {
    const oldest = memory.keys().next().value as string;
    memory.delete(oldest);
    void idbDelete(PREFIX + oldest).catch(() => {});
  }
}

/** Test/maintenance hooks. */
export function clearEnvelopeMemory(): void { memory.clear(); }
export async function envelopeCount(): Promise<number> { return (await idbKeys(PREFIX)).length; }
export function peekRecord(conversationKey: string | undefined, turnId: string | undefined, user: string, assistant: string): EnvelopeRecord | undefined {
  return memory.get(recordKey(conversationKey, turnId, turnRevision(user, assistant)));
}
