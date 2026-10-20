// ── brains/appleBrain.ts (v6.8.5 M3) — Apple Intelligence as a TAI brain, through LocAI Senses.app ──
// One conversational Apple model session per TAI session, opened with TAI's compact persona and prewarmed when TAI
// becomes active (and again when the owner starts speaking). Replies stream token by token. Fails closed with the
// exact readiness state: no silent fallback to another brain (the hybrid decides fallbacks, and logs them).
import { nativeInvoke as defaultInvoke, NativeCallError } from '../nativeClient';
import { personaFor } from '../persona';
import { loadTaiBehavior } from '../behaviorPrefs';
import { BRAIN_MANIFESTS, APPLE_COMPACTION_INSTRUCTIONS } from './manifests';
import type { Brain, BrainManifest } from '../contracts';
import type { TaiResponderContext } from '../responder';
import { lookRequest, lookUnsupportedReason } from '../senses/look';

export interface AppleReplyMetrics {
  ttftMs: number | null; totalMs: number; chars: number; estTokens: number; prewarmed: boolean; turn: number;
  compacted: boolean; overflowEvents: number; resultClass: string; osBuild: string; personaHash: string;
}
export type AppleReadiness = 'available' | 'device-not-eligible' | 'apple-intelligence-off' | 'model-not-ready' | 'unknown' | 'broker-unavailable';

export class AppleGuardrailRefusal extends Error { readonly code = 'guardrail-refusal'; constructor() { super("Apple's guardrails declined this request."); this.name = 'AppleGuardrailRefusal'; } }
export class AppleUnavailable extends Error { readonly code = 'apple-unavailable'; constructor(public state: AppleReadiness, detail: string) { super(detail); this.name = 'AppleUnavailable'; } }

export interface AppleBrain extends Brain {
  readonly lastMetrics: AppleReplyMetrics | null;
  readonly readiness: AppleReadiness | null;
  prewarm(): Promise<void>;
  /** Stateless summary for the hybrid's compaction assist. */
  summarize(text: string, signal?: AbortSignal): Promise<{ summary: string; ms: number }>;
  onMetrics?: (m: AppleReplyMetrics) => void;
}

type Invoke = typeof defaultInvoke;
/** Spoken when Apple's guardrails decline in the standalone mode (the hybrid escalates to Qwen instead). */
export const APPLE_REFUSAL_REPLY = 'Apple Intelligence declined to answer that. You can ask it another way, or switch to Qwen.';

export function createAppleBrain(opts: { invoke?: Invoke; manifest?: BrainManifest; sessionPrefix?: string; refusalAsReply?: boolean } = {}): AppleBrain {
  const refusalAsReply = opts.refusalAsReply ?? true;
  const invoke = opts.invoke ?? defaultInvoke;
  const manifest = opts.manifest ?? BRAIN_MANIFESTS['apple-intelligence'];
  let sessionId: string | null = null, openedHash = '', readiness: AppleReadiness | null = null, osBuild = 'Unknown', lastMetrics: AppleReplyMetrics | null = null;
  const brain: AppleBrain = {
    manifest, source: 'apple-intelligence', label: "Apple Intelligence · Apple's on-device model", streaming: true,
    get model() { return { requested: 'apple-on-device', resolved: osBuild === 'Unknown' ? null : `apple-on-device · macOS ${osBuild}` }; },
    get lastMetrics() { return lastMetrics; },
    get readiness() { return readiness; },
    async availability() {
      try {
        const { result } = await invoke<{ state: AppleReadiness; detail: string; osBuild: string }>('senses', 'appleModel', 'availability', {}, { deadlineMs: 15000, trace: false });
        readiness = result.state; osBuild = result.osBuild ?? osBuild;
        return result.state === 'available' ? { available: true, state: 'ready' as const } : { available: false, state: 'unavailable' as const, reason: result.detail };
      } catch (e) {
        readiness = 'broker-unavailable';
        return { available: false, state: 'unavailable' as const, reason: `LocAI Senses is not answering: ${(e as Error).message}` };
      }
    },
    async prepare(signal: AbortSignal) {
      const a = await brain.availability!();
      if (!a.available) throw new AppleUnavailable(readiness ?? 'unknown', a.reason ?? 'Apple Intelligence is unavailable.');
      await open(loadTaiBehavior().text, signal);
      await brain.prewarm();
    },
    async prewarm() {
      if (!sessionId) return;
      try { await invoke('senses', 'appleModel', 'prewarm', { sessionId }, { deadlineMs: 5000, trace: false }); } catch { /* prewarm is an optimisation; never fatal */ }
    },
    async summarize(text: string, signal?: AbortSignal) {
      const { result } = await invoke<{ values: { summary?: unknown }; ms: number }>('senses', 'appleModel', 'decide', {
        prompt: `Summarize this earlier part of a conversation in under 120 words. Keep facts the owner stated, open questions and decisions.\n\n${text.slice(0, 20000)}`,
        instructions: APPLE_COMPACTION_INSTRUCTIONS, schema: { name: 'Compaction', fields: [{ name: 'summary', kind: 'string', description: 'The summary.' }] }, temperature: 0 },
        { signal, deadlineMs: 15000, trace: false });
      return { summary: String(result.values.summary ?? ''), ms: result.ms };
    },
    async close() {
      const id = sessionId; sessionId = null; openedHash = '';
      if (id) await invoke('senses', 'appleModel', 'close', { sessionId: id }, { deadlineMs: 5000, trace: false }).catch(() => undefined);
    },
    async respond(userText: string, context: TaiResponderContext) {
      const signal = context.signal ?? new AbortController().signal;
      // v6.8.5.2: standing alone, Apple Intelligence cannot see pixels; a look request gets the truthful host sentence
      // (nothing captured) instead of a model guess. In Qwen + Apple the hybrid sends looks to Qwen before this.
      if (refusalAsReply && lookRequest(userText)) {
        const reply = lookUnsupportedReason('apple-intelligence')!;
        context.onRoute?.({ answeredBy: 'none', tier: 'rules', reason: 'Look requested in Apple Intelligence: no local model here can see images. Nothing captured.' });
        context.onText?.(reply); return reply;
      }
      await open(context.behaviorText ?? loadTaiBehavior().text, signal);
      try {
        const { result, receipt } = await invoke<{ text: string; ttftMs: number | null; totalMs: number; chars: number; estTokens: number; prewarmed: boolean; turn: number; compacted: boolean; overflowEvents: number }>(
          'senses', 'appleModel', 'respond', { sessionId, prompt: context.memory?.compact.text ? `${context.memory.compact.text}\n\nThe owner says: ${userText}` : userText, stream: !!context.onText },
          { signal, deadlineMs: 60000, onChunk: (c) => { const d = (c as { delta?: string }).delta; if (d) context.onText?.(d); } });
        lastMetrics = { ttftMs: result.ttftMs, totalMs: result.totalMs, chars: result.chars, estTokens: result.estTokens, prewarmed: result.prewarmed, turn: result.turn, compacted: result.compacted, overflowEvents: result.overflowEvents, resultClass: receipt.resultClass, osBuild: receipt.osBuild, personaHash: openedHash };
        brain.onMetrics?.(lastMetrics);
        context.onRoute?.({ answeredBy: 'apple', apple: routeApple(lastMetrics) });
        return result.text;
      } catch (e) {
        if (e instanceof NativeCallError && e.code === 'guardrail-refusal') {
          lastMetrics = { ttftMs: null, totalMs: e.receipt?.ms ?? 0, chars: 0, estTokens: 0, prewarmed: false, turn: 0, compacted: false, overflowEvents: 0, resultClass: 'guardrail-refusal', osBuild: e.receipt?.osBuild ?? osBuild, personaHash: openedHash };
          brain.onMetrics?.(lastMetrics);
          context.onRoute?.({ answeredBy: refusalAsReply ? 'apple' : 'none', refusal: true, apple: routeApple(lastMetrics) });
          if (refusalAsReply) { context.onText?.(APPLE_REFUSAL_REPLY); return APPLE_REFUSAL_REPLY; }
          throw new AppleGuardrailRefusal();
        }
        if (e instanceof NativeCallError && e.code === 'unavailable') throw new AppleUnavailable('unknown', e.message);
        throw e;
      }
    },
  };
  const routeApple = (m: AppleReplyMetrics) => ({ ttftMs: m.ttftMs, totalMs: m.totalMs, chars: m.chars, estTokens: m.estTokens, prewarmed: m.prewarmed, compacted: m.compacted, overflowEvents: m.overflowEvents, resultClass: m.resultClass, osBuild: m.osBuild });
  async function open(behaviorText: string, signal: AbortSignal) {
    const persona = personaFor(manifest, behaviorText);
    if (sessionId && openedHash === persona.hash) return;
    if (sessionId) await brain.close!();
    const id = `${opts.sessionPrefix ?? 'tai'}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    await invoke('senses', 'appleModel', 'open', { sessionId: id, instructions: persona.text }, { signal, deadlineMs: 15000, trace: false });
    sessionId = id; openedHash = persona.hash;
  }
  return brain;
}
