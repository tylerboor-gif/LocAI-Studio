// ── analyst/deepAsk.ts (v6.8.8.12 session 2B, 0.3; free only since s3) — her free deep brain answers a typed question over pages ──
//
// Cause: a model's facts were read by Apple's on-device model, which took an announcement's sentence for a fact. They are read by
// her free deep brain now, as his settings stand at each question: the model on this Mac or Apple's private cloud, whichever holds
// the Deep brain seat.
//   · Zero-egress and unreadable cloud settings keep every question on this Mac.
//   · v6.8.8.12 s3 (A1): it never spends. Her paid card has no part here: who reads for money is his own choice on the New models
//     page (utils/factReader.ts), and that reader is given whole pages instead (wholeRead.ts).
//   · Private-cloud calls are checks in the launcher's account (purpose `facts`), so conversation's reserve holds.
//   · On the model on this Mac, his own turn comes first (brains/localTurns.ts).
//   · No deep brain ready, or an answer that is not the asked shape: it throws, and the caller asks Apple's on-device model.
// What is sent is public web text and a model's name; nothing of Ty's. The answer is checked in code by the caller (packet.ts).
import { cloudBlockedReason, subscribeCloudPrefs } from '../cloudPrefs';
import { seatedLocalModel } from '../localModels';
import { loadDeepBrain, subscribeDeepBrain } from '../brains/deepSeat';
import { loadDeepFallback } from '../brains/deepChoice';
import { localSeatReadyOf, readLocalSeatStatus } from '../brains/localSeat';
import { besideHisTurns } from '../brains/localTurns';
import { readPccAccount } from '../brains/pccAccount';
import { createQwenCompletion } from '../scribe/minutesBrains';
import { pccAskText } from '../browser/queryWriter';
import type { PacketReader, PacketReaderSource } from './runs';
import type { LocalAsk, TypedQuestion } from './verify';

export type DeepReader = PacketReader & { kind: 'pcc' | 'local' };
export const APPLE_READER = 'Apple on-device';
const local = (): DeepReader => ({ kind: 'local', label: seatedLocalModel().label });
/** Who would read now, by his settings alone (nothing is asked); null: no deep brain may, so Apple's on-device model does. */
export function deepReaderNow(): DeepReader | null {
  if (loadDeepBrain() === 'qwen') return local();
  return cloudBlockedReason() ? null : { kind: 'pcc', label: 'Apple’s private cloud' };
}
/** For the New models card (analyst/runs.ts): who would read, and when that may have changed. */
export const deepReaderSource: PacketReaderSource = { now: () => deepReaderNow(), subscribe: f => { const offs = [subscribeCloudPrefs(f), subscribeDeepBrain(f)]; return () => { for (const off of offs) off(); }; } };

export const DEEP_ASK_TOKENS = 1200;
export interface DeepAskDeps {
  pcc?: (system: string, prompt: string, signal: AbortSignal) => Promise<string>;
  local?: (system: string, prompt: string, signal: AbortSignal) => Promise<string>;
  /** Is the model on this Mac ready, or can it start? */ localReady?: () => Promise<boolean>;
  /** May Apple's private cloud take a call now? */ pccReady?: () => Promise<boolean>;
}
const live: Required<DeepAskDeps> = {
  pcc: (system, prompt, signal) => pccAskText(system, prompt, { purpose: 'facts', maxTokens: DEEP_ASK_TOKENS }, signal),
  local: (system, prompt, signal) => besideHisTurns(s => createQwenCompletion(undefined, undefined, seatedLocalModel().key)(system, prompt, { maxTokens: DEEP_ASK_TOKENS, signal: s }), signal),
  localReady: async () => localSeatReadyOf(await readLocalSeatStatus()),
  pccReady: async () => { const a = await readPccAccount(); return !!a && !a.down && !a.routes.pcc.limited; },
};
/** The brain to ask, ready to answer; null when none is. The private cloud hands on to this Mac's model only where he chose that. */
async function readyReader(d: Required<DeepAskDeps>): Promise<DeepReader | null> {
  const r = deepReaderNow();
  if (r?.kind === 'local') return await d.localReady() ? r : null;
  if (r && await d.pccReady()) return r;
  return loadDeepFallback() === 'cloud-pro-qwen' && await d.localReady() ? local() : null;
}

/** The question's shape in words, for a brain that takes no schema. Pure. */
export const jsonShape = (q: TypedQuestion): string => `Reply with one JSON object and nothing else. Its keys, all text:\n${q.schema.fields.map(f => `"${f.name}": ${f.description}${f.choices ? ` One of: ${f.choices.join(', ')}.` : ''}`).join('\n')}`;
/** The answer as the question's own fields: a choice that was not offered is left out. Null when there is no object. Pure. */
export function readJson(text: string, q: TypedQuestion): Record<string, unknown> | null {
  const s = String(text ?? ''), from = s.indexOf('{'), to = s.lastIndexOf('}');
  if (from < 0 || to <= from) return null;
  let o: Record<string, unknown>;
  try { o = JSON.parse(s.slice(from, to + 1)) as Record<string, unknown>; } catch { return null; }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  const out: Record<string, unknown> = {};
  for (const f of q.schema.fields) {
    const v = o[f.name];
    if (v === undefined || v === null) continue;
    if (f.choices) { const c = f.choices.find(x => x.toLowerCase() === String(v).trim().toLowerCase()); if (c) out[f.name] = c; } else out[f.name] = String(v).trim();
  }
  return Object.keys(out).length ? out : null;
}

/** One run's ask. It gives up on the deep brains after two failures in a row; `reader` names who answered last. */
export function createDeepAsk(deps: DeepAskDeps = {}): { ask: LocalAsk; reader: () => string } {
  const d = { ...live, ...deps };
  let failed = 0, last: string | null = null;
  const ask: LocalAsk = async (q, signal = new AbortController().signal) => {
    if (failed >= 2) throw new Error('the deep brain did not answer');
    const r = await readyReader(d).catch(() => null);
    if (!r) { last = APPLE_READER; throw new Error('no deep brain is ready'); }
    last = r.label;
    try {
      const v = readJson(await d[r.kind](`${q.instructions} ${jsonShape(q)}`, q.prompt, signal), q);
      if (!v) throw new Error('its answer was not in the asked shape');
      failed = 0; return v;
    } catch (e) { if (!signal.aborted) { failed++; last = APPLE_READER; } throw e; }
  };
  return { ask, reader: () => last ?? deepReaderNow()?.label ?? APPLE_READER };
}
