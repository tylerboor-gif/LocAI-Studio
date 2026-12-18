// ── brains/qwenBrain.ts (v6.8.5 M3) — Qwen behind BrainContract, wrapping the existing responder unchanged ──
import type { Brain, BrainManifest } from '../contracts';
import type { TaiResponder } from '../responder';
import { BRAIN_MANIFESTS } from './manifests';

/** The existing Qwen responder (or the conductor around it), unchanged: every call and getter is delegated. */
export function asQwenBrain(responder: TaiResponder, manifest: BrainManifest = BRAIN_MANIFESTS.qwen): Brain {
  return {
    manifest,
    get source() { return responder.source; },
    get label() { return responder.label; },
    get streaming() { return responder.streaming; },
    get model() { return responder.model; },
    ...(responder.availability ? { availability: () => responder.availability!() } : {}),
    ...(responder.prepare ? { prepare: (signal: AbortSignal) => responder.prepare!(signal) } : {}),
    ...(responder.close ? { close: () => responder.close!() } : {}),
    respond: (text, context) => responder.respond(text, context),
    /* v6.8.8.9 s7 (N6): the deep seat's local phraser, handed on. */
    ...('localPhraser' in responder ? { localPhraser: (responder as { localPhraser: (t: string, c: unknown) => unknown }).localPhraser.bind(responder) } : {}),
  } as Brain;
}
