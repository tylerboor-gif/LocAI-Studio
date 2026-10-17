// ── senses/language.ts (v6.8.5 M6) — NaturalLanguage on this Mac: sentence embeddings, language, names ──
// Feeds TAI's memory (M7 "apple-nl" embedding backend) and router features. Standing consent ("on until you turn it
// off"), because it only reads text TAI already has.
import { nativeInvoke } from '../nativeClient';

export async function embedSentences(sentences: string[], opts: { language?: string; signal?: AbortSignal } = {}): Promise<{ vectors: number[][]; dimension: number; model: string; ms: number }> {
  const { result, receipt } = await nativeInvoke<{ vectors: number[][]; dimension: number; model: string }>('senses', 'language', 'embed', { sentences, language: opts.language ?? 'en' }, { signal: opts.signal, deadlineMs: 20000, trace: false });
  return { ...result, ms: receipt.ms };
}
export async function identifyLanguage(text: string, opts: { signal?: AbortSignal } = {}): Promise<{ language: string; hypotheses: Array<{ language: string; probability: number }> }> {
  return (await nativeInvoke<{ language: string; hypotheses: Array<{ language: string; probability: number }> }>('senses', 'language', 'identify', { text }, { signal: opts.signal, deadlineMs: 10000, trace: false })).result;
}
export async function tagEntities(text: string, opts: { signal?: AbortSignal } = {}): Promise<Array<{ text: string; kind: 'person' | 'place' | 'organization' }>> {
  return (await nativeInvoke<{ entities: Array<{ text: string; kind: 'person' | 'place' | 'organization' }> }>('senses', 'language', 'entities', { text }, { signal: opts.signal, deadlineMs: 10000, trace: false })).result.entities;
}
export function cosine(a: readonly number[], b: readonly number[]): number {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}
