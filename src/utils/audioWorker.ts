// ── audioWorker.ts (v6.6.6 §Audio) — WHO CAN ACTUALLY LISTEN? ───────────────
//
// An Audio Clip Source is only useful if the worker that receives it can hear
// it. This resolves that BEFORE Run, from capability truth, and says so plainly
// when the answer is no.
//
// ⚠️ NO HIDDEN SUBSTITUTION. If the selected worker cannot take audio, LocAI
// does not quietly route the job to one that can. Swapping the model behind the
// owner's back changes who answered, what it cost and what the answer is worth.
// It reports, and the owner decides.
//
// SCOPE. `audioInput` is registered ONLY for the exact provider/model/transport
// proven by a production-path fixture: exact current Gemini catalog entries on
// `generateContent`, plus GPT-Audio-1.5 on the existing Chat Completions worker
// path. It is not a provider-family claim and it is not an Interactions,
// Responses, or Realtime modernization.

import { AUDIO_MIME } from './senders';

export interface WorkerRef {
  provider: string;
  model: string;
}

/**
 * ── v6.6.6.1 §17.4 — GPT-AUDIO-1.5 CAPABILITY TRUTH, IN ONE PLACE ──────────
 *
 * ⚠️ THE DEFECT THIS REPLACES. `gpt-audio-1.5` was grafted onto the Hub's model
 * list inside an `App.tsx` `useMemo` — a patch on one consumer. Squad read the
 * un-patched catalog and never saw it; Planner eligibility read a separate set
 * here. Three surfaces, three answers. The catalog/profile Squad and Hub consume
 * must be the SAME object, and it must state every capability §17.4 lists.
 */
import { registerProfile, profileFor } from './modelProfile';
import { GEMINI_CURATED_PROFILES } from '../data/geminiProfiles';

export interface HubOnlyModel {
  provider: 'gpt';
  id: string;
  label: string;
  /** Hub/Squad only. Never Interact, Projects or Roundtable (§17.1). */
  contexts: { hub: true; squad: true; interact: false; projects: false; roundtable: false };
  audioInput: true;
  /** This model rejects a request that has neither audio input nor audio output. */
  requiresAudioEachRequest: boolean;
  /** The EXISTING OpenAI Chat Completions sender. No Responses, no Realtime. */
  transport: 'chat-completions';
  /** Pricing authority lives in utils/openai.ts under this exact id. */
  pricingId: string;
}
export const HUB_ONLY_MODELS: readonly HubOnlyModel[] = [
  {
    provider: 'gpt', id: 'gpt-audio-1.5', label: 'GPT Audio 1.5 · Hub audio',
    contexts: { hub: true, squad: true, interact: false, projects: false, roundtable: false },
    audioInput: true, requiresAudioEachRequest: true,
    transport: 'chat-completions', pricingId: 'gpt-audio-1.5',
  },
];

/**
 * §4.1 (recovery) — THE EXACT PROFILE, REGISTERED.
 *
 * ⚠️ `unknownProfile()` reports every modality as `'unknown'`, and the Squad
 * recommendation engine excludes a model whose required modality is not
 * exactly `true`. So a Hub-only model that exists in the catalog but has no
 * PROFILE is visible in a dropdown and permanently ineligible for the one kind
 * of task it exists to do. Registering the exact profile is what makes audio
 * capability a fact the Planner and Squad can read, rather than something only
 * the execution preflight knows.
 */
export function registerHubOnlyProfiles(): void {
  for (const m of HUB_ONLY_MODELS) {
    registerProfile({
      id: m.id, provider: 'openai', label: m.label, lifecycle: 'ga', curated: true,
      /* The capability truth: this model HEARS. Text in, text out. */
      modalities: { text: true, image: false, video: false, audio: true, file: false },
      output: { text: true, image: false, video: false, audio: false, file: false },
      tools: { functionCalling: false, structuredOutput: 'unknown', streaming: true, contextCache: 'unknown', hostedWebSearch: false },
      limits: {},
      pricing: { basis: 'tokens', inputPerMTok: 2.5, outputPerMTok: 10, note: 'Hub audio worker; audio tokens bill as input.' },
      adapter: { surface: 'hub', transport: m.transport, notes: ['Hub and Squad only. Never Interact, Projects or Roundtable.'] },
      notes: ['Accepts input_audio on the OpenAI Chat Completions sender.', 'Not available outside Hub/Squad.'],
    } as never);
  }
}
/* Registered at module load: every consumer that imports the catalog gets the
   profile with it, so the two cannot be out of step. */
registerHubOnlyProfiles();

/** §17.4 — the one function both Hub and Squad call to see the same catalog. */
export function withHubOnlyModels<T extends Record<string, Array<{ id: string; label: string }>>>(catalogs: T): T {
  const gpt = catalogs.gpt ?? [];
  const extra = HUB_ONLY_MODELS.filter(m => !gpt.some(x => x.id === m.id)).map(m => ({ id: m.id, label: m.label }));
  return extra.length ? { ...catalogs, gpt: [...gpt, ...extra] } : catalogs;
}

/** Exact model + provider pairs proven on the Hub worker path. */
export const HUB_AUDIO_WORKERS = new Set([
  /* v6.7 — Gemini audio capability is read from the curated profile authority (providerProfiles), not typed here a
     second time, so Squad, Planner, preflight and the model census cannot disagree about it. */
  ...GEMINI_CURATED_PROFILES.filter(p => p.modalities.audio === true).map(p => `gemini:${p.id}`),
  /* §17.5 — GPT-Audio entries come from the catalog above, never typed here a
     second time, so Squad, Planner and preflight cannot disagree. */
  ...HUB_ONLY_MODELS.filter(m => m.audioInput).map(m => `${m.provider}:${m.id}`),
]);

export function workerAcceptsAudio(worker: WorkerRef): boolean {
  return HUB_AUDIO_WORKERS.has(`${worker.provider}:${(worker.model || '').toLowerCase()}`);
}

/**
 * Capability and request validity are different facts. Gemini may accept an
 * audio part and may also take a text-only turn. GPT-Audio-1.5 rejects a turn
 * whose actual payload has no audio, so it cannot be a text-only fallback.
 */
export function workerRequiresAudioEachRequest(worker: WorkerRef): boolean {
  const key = `${worker.provider}:${(worker.model || '').toLowerCase()}`;
  return HUB_ONLY_MODELS.some(m => `${m.provider}:${m.id}` === key && m.requiresAudioEachRequest);
}

/** The format list the proven transport actually carries. */
export function supportedAudioFormats(): string[] {
  return Object.keys(AUDIO_MIME).filter(f => f !== 'mp4' && f !== 'mpeg');
}

export function formatSupported(format: string): boolean {
  return !!AUDIO_MIME[(format || '').toLowerCase()];
}

export type AudioReadiness = 'ready' | 'worker-cannot-listen' | 'format-unsupported' | 'clip-not-materialized';

export interface AudioCompatibility {
  readiness: AudioReadiness;
  ok: boolean;
  /** Shown on the crew card: `Gemini 3.x · Audio ✓` or `… · Audio unavailable`. */
  badge: string;
  /** A sentence the owner can act on. Empty when ready. */
  reason: string;
}

/**
 * §5 — resolve compatibility before Run.
 *
 * `clipMaterialized` matters because the PAYLOAD must be the cut clip, never
 * the original file (§6). A selection that could not be cut is not ready, and
 * sending the whole recording instead would change the scope and the cost
 * without telling anyone.
 */
export function resolveAudioCompatibility(
  worker: WorkerRef,
  audio: { format: string; hasRange: boolean; clipMaterialized: boolean } | null,
): AudioCompatibility {
  const label = `${worker.provider === 'gemini' ? 'Gemini' : worker.provider === 'gpt' ? 'OpenAI' : worker.provider} ${worker.model}`.trim();
  if (!audio) return { readiness: 'ready', ok: true, badge: label, reason: '' };

  if (!workerAcceptsAudio(worker)) {
    return {
      readiness: 'worker-cannot-listen', ok: false,
      badge: `${label} · Audio unavailable`,
      reason: `${label} cannot receive audio in LocAI. Choose a proven Hub audio worker, or remove the audio source. `
        + 'LocAI will not substitute a different model for you.',
    };
  }
  if (!formatSupported(audio.format)) {
    return {
      readiness: 'format-unsupported', ok: false,
      badge: `${label} · Audio unavailable`,
      reason: `${audio.format || 'That'} is not an audio format this path carries (${supportedAudioFormats().join(', ')}).`,
    };
  }
  if (audio.hasRange && !audio.clipMaterialized) {
    return {
      readiness: 'clip-not-materialized', ok: false,
      badge: `${label} · Audio unavailable`,
      reason: 'The selected clip has not been cut yet, and the whole file will not be sent in its place. '
        + 'Approve Controlled Dependency Access for the audio tool, or clear the range to send the whole file deliberately.',
    };
  }
  return { readiness: 'ready', ok: true, badge: `${label} · Audio ✓`, reason: '' };
}

/**
 * §6 — the payload. Returns the MATERIALIZED clip when a range was selected,
 * and refuses rather than falling back to the original.
 */
export function audioPayloadFor(
  selection: { range?: unknown; materialized?: { path: string; bytes: number } },
  originalPath: string,
): { ok: boolean; path?: string; error?: string } {
  if (!selection.range) return { ok: true, path: originalPath };
  if (!selection.materialized) {
    return { ok: false, error: 'A range was selected but no clip was cut. The original file is not a substitute for it.' };
  }
  return { ok: true, path: selection.materialized.path };
}

/** Build the OpenAI-compatible content part the Gemini adapter translates. */
export function audioContentPart(base64: string, format: string): { type: 'input_audio'; input_audio: { data: string; format: string } } {
  return { type: 'input_audio', input_audio: { data: base64, format: format.toLowerCase() } };
}


// ── v6.6.6.1 §16 — THE EXACT AUDIO WORKER PREFLIGHT ─────────────────────────
//
// Runs BEFORE any fetch, for every audio-consuming task, and blocks on
// Unsupported/Unknown rather than substituting. One function, called by both
// the owner-facing preflight and the worker turn, so the two cannot disagree.

import { validateRange, DEFAULT_CLIP_POLICY, type ClipRangePolicy } from './audioClip';

export interface AudioPreflightInput {
  worker: WorkerRef;
  audio: {
    name: string; format: string; durationSeconds: number;
    startSeconds: number; endSeconds: number; materialized: boolean;
    containedPath?: string; clipSha256?: string; missingCapability?: string;
  };
  /** §14.4 — the tablature workflow enforces 30s–3m here, in production. */
  policy?: ClipRangePolicy | null;
  /** Whether the transport this worker would use is the proven Chat Completions one. */
  transport?: 'chat-completions' | 'responses' | 'realtime' | 'gemini' | string;
}

export interface AudioPreflightResult {
  ok: boolean;
  /** Every reason, as sentences. Empty when ok. */
  blocks: string[];
}

export function audioWorkerPreflight(input: AudioPreflightInput): AudioPreflightResult {
  const blocks: string[] = [];
  const { worker, audio } = input;
  const hasRange = audio.startSeconds > 0 || audio.endSeconds < audio.durationSeconds;

  /* derivative file exists (§16) — a range needs REAL bytes, hashed. */
  if (hasRange && (!audio.materialized || !audio.clipSha256)) {
    blocks.push(audio.missingCapability
      ? `The selected range could not be decoded locally (missing capability: ${audio.missingCapability}). Approve Controlled Dependency Access for media tooling, or use the whole file deliberately.`
      : 'The selected range has not been materialized. The whole file will not be sent in its place.');
  }
  /* exact range known */
  if (!(audio.endSeconds > audio.startSeconds)) blocks.push('The selected range is empty.');
  /* §14.4 — policy enforced, not merely displayed. */
  if (input.policy) {
    const v = validateRange({ startSeconds: audio.startSeconds, endSeconds: audio.endSeconds }, { id: audio.name, name: audio.name, durationSeconds: audio.durationSeconds, bytes: 0, mimeType: '', origin: 'upload' }, input.policy);
    if (!v.ok) blocks.push(`Tablature range policy: ${v.problem}`);
  }
  /* exact worker/model/transport has proven audio input capability */
  if (!workerAcceptsAudio(worker)) {
    blocks.push(`${worker.provider} ${worker.model} is not on the exact proven Hub audio catalog. LocAI will not substitute a different model.`);
  }
  /* §17.3 — the Responses guard. Any combination that would send GPT-Audio
     work through an unproven branch is blocked BEFORE fetch. No reroute. */
  if (worker.provider === 'gpt' && input.transport && input.transport !== 'chat-completions') {
    blocks.push(`GPT-Audio-1.5 is proven only on the OpenAI Chat Completions sender; a ${input.transport} route is unproven for audio and is blocked before any request is made.`);
  }
  /* source format supported by the exact route */
  const fmt = hasRange ? 'wav' : audio.format;
  if (!formatSupported(fmt)) blocks.push(`${fmt || 'That format'} is not carried by this route (${supportedAudioFormats().join(', ')}).`);
  return { ok: blocks.length === 0, blocks };
}

/** §14.4 — the policy the tablature workflow enforces; null for other goals. */
export function policyForGoal(goal: string): ClipRangePolicy | null {
  return /tablature|guitar tab/i.test(goal) ? DEFAULT_CLIP_POLICY : null;
}


// ── §4.2 (recovery) — PLANNER RECEIVES CAPABILITY TRUTH ────────────────────
//
// Execution preflight rejecting a bad assignment is not the same as the Planner
// being able to CHOOSE correctly. The roster the Lead reads must say which
// workers can hear, or the Lead assigns an audio task to a text model, the
// preflight blocks it, and the owner has paid for a plan that cannot run.

export type AudioCapability = 'audio-input' | 'text-only' | 'unknown';

/** The exact audio capability of one worker, from the catalog and profiles. */
export function audioCapabilityOf(worker: WorkerRef): AudioCapability {
  if (workerAcceptsAudio(worker)) return 'audio-input';
  /* A model with a registered profile that says audio is unverified is
     `unknown`, which is NOT the same as proven text-only — and the Lead is
     told the difference rather than being given a confident wrong answer. */
  const profile = profileFor(worker.provider === 'gpt' ? 'openai' : worker.provider as never, worker.model);
  if (!profile || profile.modalities.audio === 'unknown' || profile.modalities.audio === true) return 'unknown';
  return 'text-only'; // the exact profile proves false
}

/** One roster line's worth of capability, for the planning prompt. */
export function rosterCapabilityNote(worker: WorkerRef): string {
  switch (audioCapabilityOf(worker)) {
    case 'audio-input': return workerRequiresAudioEachRequest(worker)
      ? 'REQUIRES AUDIO ON EVERY REQUEST (proven audio worker; never assign text-only work)'
      : 'CAN RECEIVE AUDIO (proven audio worker; text-only turns are also valid)';
    case 'unknown': return 'audio input unverified — do not assign audio work';
    default: return 'text only — cannot receive audio';
  }
}

/** Workers on this crew that may legitimately take a `requiresAudio` task. */
export function eligibleAudioWorkers<T extends WorkerRef>(workers: T[]): T[] {
  return workers.filter(w => audioCapabilityOf(w) === 'audio-input');
}
