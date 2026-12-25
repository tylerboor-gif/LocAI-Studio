/**
 * v6.8.5.2 Gate C (#60/#69) — TAI model cards and their genuine, model-specific settings.
 *
 * One versioned, validated record (`locai.tai.modelConfig/1`, this browser's preferences, like the voice choice). Every
 * control here corresponds to a parameter the exact model, runtime and transport in use actually accept
 * (docs/build-contract/v6.8.5.2/GATE_A_MATRIX.md). Anything else is listed with its true state — FIXED, UNWIRED (documented
 * upstream but not wired or authorized here), UNSUPPORTED or SDK-DEPENDENT — and never as a switch.
 *
 * These are GENERATION settings. They are not TIA's personality (one identity, edited in Conversation style), and they
 * carry no LocAI authority: permissions, tools, data egress and spending are decided elsewhere and are unchanged here.
 * Turn-bound settings take effect at the next owner turn; session-bound ones apply only when a new session starts.
 */
import { realtimeToolsAllowed, realtimeLookAllowed } from './realtimePrefs';   // v6.8.8.10 s3 (Gates B, C), s4 (0.5)
import { OPENAI_LIVE_MODEL, OPENAI_LIVE_HELPER_MODEL, type OpenaiLiveEagerness } from '../../../scripts/openai-live-wire.mjs';   // v6.8.8.13 s5 (Gate B2)
import { GEMINI_LIVE_MODEL, GEMINI_LIVE_MODELS, GEMINI_LIVE_LABELS, GEMINI_LIVE_THINKING, type GeminiLiveModelId, type GeminiLiveThinking } from '../../../scripts/gemini-live-wire.mjs';   // v6.8.8.10 s3 (Gate A3)
import { taiPrefGet, taiPrefSet } from './prefsStore';
import { XAI_VOICE_MODEL } from './xaiRealtimeProtocol';
import { engineOfVoice } from './ttsPrefs';
import { paidChoice } from './brains/paidChoice';
import type { TaiSessionMode, TaiConfigReceiptV1 } from './sessionProtocol';
import { seatedName, seatedLocalModel, localModelOf, LEGACY_LOCAL_KEY, type LocalModelProfile } from './localModels';

export const MODEL_CONFIG_SCHEMA = 'locai.tai.modelConfig/1';
const STORAGE_KEY = 'locai.tai.modelConfig.v1';

/* v6.8.8.9 s2 (E2): the Qwen card is retired (its modes belong to the Apple + deep brain card, `qwen-apple`). */
export type TaiModelCardId = 'apple-intelligence' | 'qwen-apple' | /** v6.8.8.7 s4 (P1) */ 'paid-apple' | 'macgpt' | 'xai-realtime' | 'gemini-live-free' | 'gemini-live-paid' | /** v6.8.8.13 s5 (B2) */ 'openai-live';
export type TaiConfigSection = 'apple' | 'qwen' | 'geminiFree' | 'geminiPaid' | 'openaiLive';
export type ControlState = 'wired' | 'fixed' | 'unwired' | 'unsupported' | 'sdk-dependent';
export type ControlBinding = 'turn' | 'session';

/** One adjustable control. `null` means "the model's own default" where the model has one we must not guess. */
export interface NumberControl { key: string; label: string; kind: 'number'; min: number; max: number; step: number; defaultValue: number | null; unit?: string; binding: ControlBinding; nullLabel?: string; basis: string;
  /** v6.8.8.9 s7 (G5): one control, no switch: the slider's first stop (one step below `min`) is `nullLabel` (null). */ offAtStart?: boolean;
  /** v6.8.8.9 s7 (G5): one plain line under the control saying what it does. */ hint?: string }
export interface ChoiceControl { key: string; label: string; kind: 'choice'; options: ReadonlyArray<{ value: string; label: string }>; defaultValue: string; binding: ControlBinding; basis: string; sdk?: 'apple-guardrails';
  /** v6.8.8.10 s3 (Gate A3): the control applies only while another control of its section holds this value (Live 1's
   *  thinking level); otherwise it is shown and cannot be chosen, and what is sent ignores it. */
  onlyWhen?: { key: string; value: string; why: string } }
export type TaiControl = NumberControl | ChoiceControl;
/** A setting shown for truth, not adjustment. */
export interface TaiFact { label: string; state: Exclude<ControlState, 'wired'>; value: string; basis: string }

export interface TaiConfigValues {
  apple: { temperature: number | null; maxTokens: number | null; guardrails: 'default' | 'permissive-content-transformations' };
  /** v6.8.8.9 s6 (0b.1): the seated local model's own values (each local profile has its own saved section, keyed by its
   *  profile key; this is the one in or for the seat). `topK` null: none is sent (0b.2). */
  qwen: { temperature: number; topP: number; topK: number | null; maxTokens: number };
  geminiFree: GeminiVad; geminiPaid: GeminiVad;
  /** v6.8.8.13 s5 (B2): GPT Live's one setting: how soon she speaks in a pause. */
  openaiLive: { speechEagerness: OpenaiLiveEagerness };
}
/** A Gemini Live profile's session settings: v6.8.8.10 s3 (Gate A3) the model (3.8 Live or Live 1) and Live 1's thinking
 *  level, then activity detection. */
export interface GeminiVad { model: GeminiLiveModelId; thinkingLevel: GeminiLiveThinking; startSensitivity: 'default' | 'high' | 'low'; endSensitivity: 'default' | 'high' | 'low'; silenceMs: number | null; prefixPaddingMs: number | null }
export interface TaiModelConfigV1 { schema: typeof MODEL_CONFIG_SCHEMA; values: TaiConfigValues; savedAt: number | null }

const vad = (): GeminiVad => ({ model: GEMINI_LIVE_MODEL, thinkingLevel: 'minimal', startSensitivity: 'default', endSensitivity: 'default', silenceMs: null, prefixPaddingMs: null });
/* v6.8.8.10 s3 (Gate A3): a Gemini section saved before the model and thinking level existed reads as 3.8 Live at minimal,
   so his saved activity settings stay his (a section missing a control would otherwise be refused and reset). Pure. */
const GEMINI_SECTIONS: readonly TaiConfigSection[] = ['geminiFree', 'geminiPaid'];
const withSectionDefaults = (s: TaiConfigSection, v: unknown): unknown => (GEMINI_SECTIONS.includes(s) && v && typeof v === 'object' && !Array.isArray(v) ? { model: GEMINI_LIVE_MODEL, thinkingLevel: 'minimal', ...(v as Record<string, unknown>) } : v);
/* v6.8.8.9 s6 (0b.1). Cause (12-18: Gemma's parameters were Qwen's): one section, `qwen`, served whichever local model was
   seated, and its defaults read DEFAULT_LOCAL_MODEL. Each local profile now has its own saved section (the record's `local`,
   keyed by profile key; his saved `qwen` section becomes Qwen's), and the defaults, the ranges' basis text and the heading
   come from the seated profile (scripts/local-models.json). Changing one model's sliders never changes the other's. */
export type LocalSamplingValues = TaiConfigValues['qwen'];
/** A local profile's defaults: its profile's sampling, and 512 output tokens. Pure. */
export const localDefaults = (p: LocalModelProfile): LocalSamplingValues => ({ temperature: p.sampling.temperature, topP: p.sampling.topP, topK: p.sampling.topK ?? null, maxTokens: 512 });
export const DEFAULT_VALUES: Readonly<TaiConfigValues> = Object.freeze({
  apple: { temperature: null, maxTokens: null, guardrails: 'default' },
  /* v6.8.8.9 s4 (0.3), s6 (0b.1): the seated profile's sampling (Qwen: temperature 0.3 since 12-14, W1: 0.6 scored 24 and 24,
     0.3 scored 26, 0 scored 27). Maximum output tokens stays 512. */
  get qwen() { return localDefaults(seatedLocalModel()); },
  geminiFree: vad(), geminiPaid: vad(), openaiLive: { speechEagerness: 'medium' },
}) as TaiConfigValues;

const SENSITIVITY = [{ value: 'default', label: 'Provider default' }, { value: 'high', label: 'High' }, { value: 'low', label: 'Low' }] as const;
const LIVE_MODEL_OPTIONS = GEMINI_LIVE_MODELS.map(m => ({ value: m, label: GEMINI_LIVE_LABELS[m] }));
const THINKING_OPTIONS = (GEMINI_LIVE_THINKING['gemini-live-1'] ?? []).map(l => ({ value: l, label: l[0]!.toUpperCase() + l.slice(1) }));
const geminiControls = (): TaiControl[] => [
  /* v6.8.8.10 s3 (Gate A3): which Live model a session uses, and Live 1's thinking level (Minimal, the default, is the
     fastest voice and is not sent). Both are chosen when a session starts and recorded with it. */
  { key: 'model', label: 'Model', kind: 'choice', options: LIVE_MODEL_OPTIONS, defaultValue: GEMINI_LIVE_MODEL, binding: 'session', basis: 'The Live model the session is set up with (setup.model): Gemini 3.8 Live, or Gemini Live 1 (thinking levels; functions and camera snapshots on your switches).' },
  { key: 'thinkingLevel', label: 'Thinking level', kind: 'choice', options: THINKING_OPTIONS, defaultValue: 'minimal', binding: 'session', onlyWhen: { key: 'model', value: 'gemini-live-1', why: 'Live 1 only: 3.8 Live has no thinking level.' },
    basis: 'generationConfig.thinkingConfig.thinkingLevel on Live 1. Minimal is the fastest voice and is not sent; Low, Medium and High think longer before speaking, and her tools then run without blocking her voice.' },
  { key: 'startSensitivity', label: 'Start-of-speech sensitivity', kind: 'choice', options: SENSITIVITY, defaultValue: 'default', binding: 'session', basis: 'realtimeInputConfig.automaticActivityDetection.startOfSpeechSensitivity (Live API reference). High notices you sooner; Low ignores more background sound.' },
  { key: 'endSensitivity', label: 'End-of-speech sensitivity', kind: 'choice', options: SENSITIVITY, defaultValue: 'default', binding: 'session', basis: '…endOfSpeechSensitivity. High ends your turn sooner; Low waits through pauses.' },
  { key: 'silenceMs', label: 'Silence before your turn ends', kind: 'number', min: 100, max: 2000, step: 50, defaultValue: null, unit: 'ms', binding: 'session', nullLabel: 'Provider default', basis: '…silenceDurationMs.' },
  { key: 'prefixPaddingMs', label: 'Speech start padding', kind: 'number', min: 0, max: 1000, step: 20, defaultValue: null, unit: 'ms', binding: 'session', nullLabel: 'Provider default', basis: '…prefixPaddingMs. Lower is quicker but more prone to false starts.' },
];
const appleControls: TaiControl[] = [
  { key: 'temperature', label: 'Temperature', kind: 'number', min: 0, max: 1, step: 0.05, defaultValue: null, binding: 'turn', nullLabel: 'Apple default', basis: 'GenerationOptions.temperature. Lower is steadier; higher varies more. Not a personality setting.' },
  { key: 'maxTokens', label: 'Maximum response tokens', kind: 'number', min: 64, max: 1024, step: 32, defaultValue: null, binding: 'turn', nullLabel: 'Apple default', basis: 'GenerationOptions.maximumResponseTokens. A ceiling, not a target; the on-device context window is small.' },
  { key: 'guardrails', label: 'Content guardrails', kind: 'choice', sdk: 'apple-guardrails', binding: 'session',
    options: [{ value: 'default', label: 'Default' }, { value: 'permissive-content-transformations', label: 'Permissive content transformations' }], defaultValue: 'default',
    basis: "SystemLanguageModel(guardrails:). Permissive relaxes Apple's filter for ordinary text conversation (for example harmless profanity). The routing decision runs under the same setting; the model can still decline; LocAI's own permissions are unchanged. Chosen when a session starts." },
];
/** 0b.1, 0b.2: a local profile's controls, its own defaults and basis (pure). Top-K: "Off" when the profile sets none. */
export const localControls = (p: LocalModelProfile): TaiControl[] => [
  { key: 'temperature', label: 'Temperature', kind: 'number', min: 0, max: 1.2, step: 0.05, defaultValue: p.sampling.temperature, binding: 'turn', hint: 'How adventurous her wording is.', basis: `mlx-vlm stream_generate temperature (${p.label}'s profile: ${p.sampling.temperature}). 0 gives the same words every time.` },
  { key: 'topP', label: 'Top-P', kind: 'number', min: 0.5, max: 1, step: 0.01, defaultValue: p.sampling.topP, binding: 'turn', hint: 'Only the likeliest words that together make up this share are considered.', basis: `mlx-vlm stream_generate top_p (${p.label}'s profile: ${p.sampling.topP}).` },
  { key: 'topK', label: 'Top-K', kind: 'number', min: 1, max: 200, step: 1, defaultValue: p.sampling.topK ?? null, binding: 'turn', nullLabel: 'Off', offAtStart: true, hint: 'Only this many of the likeliest words are considered.', basis: `mlx-vlm top_k: only the K likeliest words are considered (${p.label}'s profile: ${p.sampling.topK ?? 'off'}). Off sends none.` },
  { key: 'maxTokens', label: 'Maximum output tokens', kind: 'number', min: 64, max: 768, step: 32, defaultValue: 512, binding: 'turn', basis: 'The worker\'s bounded output (default 512, ceiling 768, unchanged). Longer answers take longer to speak.' },
];

/** v6.8.8.13 s5 (B2): `session.speech_eagerness`, set once as the session is made. */
const openaiLiveControls: TaiControl[] = [{ key: 'speechEagerness', label: 'How soon she speaks', kind: 'choice', defaultValue: 'medium', binding: 'session', options: [{ value: 'low', label: 'Low' }, { value: 'medium', label: 'Medium' }, { value: 'high', label: 'High' }],
  basis: 'GPT Live speech_eagerness. Low gives you more time in a pause; High answers sooner and may start while you are still thinking.' }];
const SECTION_CONTROLS: Record<TaiConfigSection, TaiControl[]> = { apple: appleControls, get qwen() { return localControls(seatedLocalModel()); }, geminiFree: geminiControls(), geminiPaid: geminiControls(), openaiLive: openaiLiveControls };

export interface TaiModelCard {
  id: TaiModelCardId; title: string; family: 'local' | 'hybrid' | 'cloud'; residency: string; egress: string; voice: string; model: string;
  /** The settings section(s) the card edits; the hybrid route uses both local sections. */
  sections: TaiConfigSection[]; facts: TaiFact[]; tools: TaiFact[]; note: string;
}
/** v6.8.8.2 U5 (Ty, 11-25): the hybrid card says who sits in its deep seat. Private cloud: "Apple + Private Cloud", and
 *  it never says "On this Mac" while deep turns leave it. Qwen: "Qwen + Apple", on this Mac. Every other card unchanged. */
export function modelCardFor(card: TaiModelCard, deep: 'pcc' | 'qwen'): TaiModelCard {
  if (card.id !== 'qwen-apple') return card;
  return deep === 'pcc'
    ? { ...card, title: 'Apple + Private Cloud', residency: "This Mac and Apple's private cloud", egress: "Deep turns go to Apple's Private Cloud Compute (with your Apple sources and pictures)",
        model: "Apple on this Mac answers quick turns; Apple's private cloud answers the rest",
        note: 'Each turn records which one answered. If the private cloud is unavailable, Apple on this Mac answers; the model on this Mac only when you choose it.',
        facts: [{ label: 'Routing', state: 'fixed', value: 'LocAI typed router', basis: 'Deep turns, looks and pictures go to the private cloud (Apple on this Mac if it cannot take them).' }] }
    // v6.8.8.9 s5 (0.3): the local model in the seat by its own name (12-17: Gemma's card read "Qwen + Apple").
    : { ...card, title: `${seatedName()} + Apple`, residency: 'On this Mac', egress: 'Nothing leaves this Mac', model: `Apple on this Mac answers quick turns; ${seatedName()} answers the rest`,
        note: 'A route between the two local models, not a third model. Each turn records which one answered.',
        facts: [{ label: 'Routing', state: 'fixed', value: 'LocAI typed router', basis: `Deep turns, looks and pictures go to ${seatedName()}.` }] };
}
export const MODEL_CARDS: readonly TaiModelCard[] = [
  { id: 'apple-intelligence', title: 'Apple Intelligence', family: 'local', residency: 'On this Mac', egress: 'Nothing leaves this Mac', voice: 'Her voice', model: "Apple's on-device model (macOS build)",
    sections: ['apple'], note: "Text conversation on this Mac. Selected-window image inspection is in Native capabilities.",
    facts: [{ label: 'Sampling mode', state: 'unwired', value: 'Not offered', basis: 'GenerationOptions(sampling:) exists in the SDK but is not tested on the owner Mac.' }],
    tools: [{ label: 'Model tools', state: 'fixed', value: 'Eligible read tools only', basis: 'LocAI resolves the read tools for each session and validates every call. A tool or working mode never authorizes native execution or a purchase.' }] },
  { id: 'qwen-apple', title: 'Qwen + Apple', family: 'hybrid', residency: 'On this Mac', egress: 'Stays on this Mac unless Apple Cloud answers (text only)', voice: 'Her voice', model: 'Route: Apple answers quick turns, Qwen the rest; deep ones may go to Apple Cloud',
    sections: ['apple', 'qwen'], note: 'A route between the two local models, not a third model. Each turn records which one answered.',
    facts: [{ label: 'Routing', state: 'fixed', value: 'LocAI typed router', basis: 'Looks and file search always go to Qwen.' }], tools: [] },
  /* v6.8.8.7 s4 (P1, Ty 12-08): "Apple + Paid Cloud", directly under "Apple + Private Cloud". Selecting it is the choice: the
     paid model he picks answers deep turns (brains/paidChoice.ts). Its settings show under the list only while it is
     selected (TaiPaidCloudSettings). It owns the same session mode as the hybrid; the choice is for this run of LocAI only. */
  { id: 'paid-apple', title: 'Apple + Paid Cloud', family: 'hybrid', residency: "This Mac and the paid model's cloud", egress: 'Deep turns go to the paid model you pick, on your own key; what it may see is in Abilities', voice: 'Her voice',
    model: 'Apple on this Mac answers quick turns; the paid model you pick answers the rest',
    sections: ['apple'], note: 'For this run of LocAI only: after a restart the card you had before is selected. Each turn records which one answered and what it cost.', facts: [], tools: [] },
  /* v6.8.6 Gate B — MacGPT: the owner's "TAI ChatGPT" shortcut (Use Model → ChatGPT extension). Selectable, never automatic. */
  { id: 'macgpt', title: 'MacGPT', family: 'cloud', residency: 'ChatGPT via Apple Intelligence', egress: 'Each turn’s text goes to OpenAI via Apple’s ChatGPT integration', voice: 'Her voice', model: 'Your “TAI ChatGPT” shortcut · ChatGPT via Apple Intelligence',
    sections: [], note: '$0 to LocAI · daily limit applies. Never chosen automatically; if it fails, TIA answers on this Mac and says so.',
    facts: [{ label: 'Shortcut', state: 'fixed', value: 'TAI ChatGPT', basis: 'A shortcut with exactly this name in your Shortcuts folder named TAI: Receive Text → Use Model (ChatGPT) → Stop and Output.' },
      { label: 'Images', state: 'unsupported', value: 'Never', basis: 'No pixels leave this Mac. A look is answered by TIA’s local brain.' },
      { label: 'Context size', state: 'unsupported', value: 'Unknown', basis: 'Shortcuts reports none; TIA sends at most 24,000 characters.' },
      { label: 'Daily limit', state: 'unsupported', value: 'Unknown', basis: 'No quota meter is exposed; a failure that may be the limit says so.' }],
    tools: [{ label: 'Model tools', state: 'unsupported', value: 'None', basis: 'Shortcuts run only on your request, through LocAI approvals.' }] },
  { id: 'xai-realtime', title: 'Grok Realtime', family: 'cloud', residency: 'xAI cloud', egress: 'Your voice is sent to xAI', voice: 'Grok voices', model: `${XAI_VOICE_MODEL} (pinned in the connection)`,   // v6.8.8.11 s2: the connection's own constant, so the card cannot say another
   
    sections: [], note: 'Paid per minute. Starts only with Cloud voice sessions on in Controls; nothing reconnects or switches on its own.',
    facts: [{ label: 'Turn detection', state: 'fixed', value: 'Server VAD', basis: 'Manual turn detection needs client commits this connection does not send.' },
      { label: 'Reasoning effort (high / none)', state: 'unwired', value: 'Provider default', basis: 'Documented for the Voice API, but its wire placement for the pinned model needs a separately approved paid check. Not offered.' },
      { label: 'Speech-detection tuning', state: 'unwired', value: 'Provider default', basis: 'Not confirmed in the official reference reachable for this endpoint.' },
      { label: 'Images and video', state: 'unsupported', value: 'Never', basis: "LocAI Senses stay on this Mac." }],
    tools: [{ label: 'Web/X search, collections, MCP, functions', state: 'unwired', value: 'Off', basis: 'Supported upstream; not authorized in TAI Live sessions.' }] },
  { id: 'gemini-live-free', title: 'Gemini Live · Free profile', family: 'cloud', residency: 'Google cloud', egress: 'Your voice is sent to Google under the Free terms', voice: 'Gemini voices', model: 'gemini-3.8-live',
    sections: ['geminiFree'], note: 'Free is a credential profile, not a guaranteed entitlement or a $0 receipt.',
    facts: [{ label: 'Thinking level', state: 'unsupported', value: 'None', basis: 'Standard gemini-3.8-live has no thinking level.' }, { label: 'Images and video', state: 'unsupported', value: 'Never', basis: 'LocAI Senses stay on this Mac.' }],
    tools: [{ label: 'Search, function calling', state: 'unwired', value: 'Off', basis: 'Supported upstream; not authorized in TAI Live sessions. An unexpected tool call ends the session.' }] },
  { id: 'gemini-live-paid', title: 'Gemini Live · Paid profile', family: 'cloud', residency: 'Google cloud', egress: 'Your voice is sent to Google under the Paid terms', voice: 'Gemini voices', model: 'gemini-3.8-live',
    sections: ['geminiPaid'], note: 'Token billing, Unknown until Google reports usage. Starts only with Cloud voice sessions on in Controls, metered against your alert target.',
    facts: [{ label: 'Thinking level', state: 'unsupported', value: 'None', basis: 'Standard gemini-3.8-live has no thinking level.' }, { label: 'Images and video', state: 'unsupported', value: 'Never', basis: 'LocAI Senses stay on this Mac.' }],
    tools: [{ label: 'Search, function calling', state: 'unwired', value: 'Off', basis: 'Supported upstream; not authorized in TAI Live sessions. An unexpected tool call ends the session.' }] },
  /* v6.8.8.13 s5 (Gate B2): GPT Live, by the minute, on his OpenAI key (scripts/openai-live-wire.mjs, openaiLiveAdapter.ts). */
  { id: 'openai-live', title: 'GPT Live', family: 'cloud', residency: 'OpenAI cloud', egress: 'Your voice is sent to OpenAI', voice: 'GPT voices', model: OPENAI_LIVE_MODEL,
    sections: ['openaiLive'], note: 'Paid by the minute, 15 seconds at least. Starts only with Cloud voice sessions on in Controls; nothing reconnects or switches on its own.',
    facts: [{ label: 'Turn-taking', state: 'fixed', value: 'It listens while it talks', basis: 'One continuous conversation: talk over her and she stops by herself. LocAI makes the turns you see from what each of you said.' },
      { label: 'Images and video', state: 'fixed', value: 'Off until What they may see › pictures and looks is on', basis: 'The picture rule every cloud brain follows. One confirmed frame from LocAI Senses in a tool\'s result, never kept. No live video, so its higher rate never applies.' },
      { label: 'Tool model', state: 'fixed', value: OPENAI_LIVE_HELPER_MODEL, basis: 'GPT Live hands tool work to a second model. Its tokens are billed on their own and counted in the session\'s total.' }],
    tools: [{ label: 'Her tools (look up, calendar, remember, what you have open, your Mac)', state: 'fixed', value: 'Off until you turn on Tools in cloud voice sessions', basis: 'Under Controls › Spending money.' }] },
];
/* v6.8.8.6 Gate R (Ty, 12-05): the cards said "Apple voice". Her voice is her saved Pocket voice; an Apple voice speaks
   only as the stand-in while Pocket warms, when that is turned on in TIA Voice, or when the voice chosen is an Apple voice
   (or "System default"). Each card that speaks with her voice says the voice that will speak. Grok and Gemini speak with
   their own voices. Pure: the host passes the voice that effectiveVoice.ts resolves for the card's mode. */
export const HER_VOICE_CARDS: readonly TaiModelCardId[] = ['apple-intelligence', 'qwen-apple', 'paid-apple', 'macgpt'];
/** The voice's name: the one given, else the id's last part (`pocket:alba` → Alba; `com.apple.voice.compact.en-US.Samantha` → Samantha). */
const voiceNameOf = (id: string, name?: string | null) => name?.trim() || (id.split(/[:.]/).pop() || id).replace(/^\w/, c => c.toUpperCase());
/** v6.8.8.9 s5 (0.1e): no Apple voice stands in for hers, so the line no longer says one does. */
export function cardVoiceLine(cardId: string, o: { voiceId: string | null; voiceName?: string | null }): string {
  const card = MODEL_CARDS.find(c => c.id === cardId);
  if (!(HER_VOICE_CARDS as readonly string[]).includes(cardId)) return card?.voice ?? '';
  const engine = o.voiceId ? engineOfVoice(o.voiceId) : 'apple';
  const line = !o.voiceId ? 'System voice (Apple)'
    : engine === 'pocket' ? `${voiceNameOf(o.voiceId, o.voiceName)} (Pocket)`
    : `${voiceNameOf(o.voiceId, o.voiceName)} (Apple)`;
  return line;
}
export const controlsFor = (section: TaiConfigSection): readonly TaiControl[] => SECTION_CONTROLS[section];
/** v6.8.8.10 s3 (Gate A3): a control that does not apply to the values its section holds now (Live 1's thinking level while
 *  3.8 Live is chosen): the reason, else null. Pure. */
export const controlOffWhy = (c: TaiControl, values: Record<string, unknown>): string | null => (c.kind === 'choice' && c.onlyWhen && values[c.onlyWhen.key] !== c.onlyWhen.value ? c.onlyWhen.why : null);
/** v6.8.8.10 s3 (Gate A3): what a Gemini Live session is set up with, from its profile's values: the model, and the thinking
 *  level only where the model takes one ('' sends none). Pure. */
export function geminiLiveSessionOf(v: Pick<GeminiVad, 'model' | 'thinkingLevel'>): { model: GeminiLiveModelId; thinkingLevel: GeminiLiveThinking | '' } {
  const model = (GEMINI_LIVE_MODELS as readonly string[]).includes(v.model) ? v.model : GEMINI_LIVE_MODEL;
  const levels = GEMINI_LIVE_THINKING[model] ?? [];
  return { model, thinkingLevel: levels.includes(v.thinkingLevel) ? v.thinkingLevel : '' };
}
/** v6.8.8.10 s3 (Gate A3): a Gemini Live card as its profile's chosen model reads (3.8 Live: the card as it is, the same
 *  object). Live 1: its model line, its limits, its thinking level as a control (not a fact), its camera look and its tools
 *  as his switches say (s4 0.5: the switches every cloud brain reads, named on the card where he turns them on). Pure. */
export function liveCardFor(card: TaiModelCard, values: Pick<TaiConfigValues, 'geminiFree' | 'geminiPaid'>, on: { tools: boolean; look: boolean } = { tools: realtimeToolsAllowed(), look: realtimeLookAllowed() }): TaiModelCard {
  // Gate B: Grok's card says whether her tools are offered (his Tools in cloud voice sessions switch), as Live 1's does
  if (card.id === 'xai-realtime') return { ...card, tools: [{ label: 'Her tools (look up, calendar, remember, what you have open, your Mac)', state: 'fixed', value: on.tools ? 'On: Tools in cloud voice sessions' : 'Off until you turn on Tools in cloud voice sessions', basis: 'Under Controls › Spending money. Client functions LocAI runs, with the same switches, approvals and Activity records as any turn. xAI\'s own web, X, collections and MCP tools are never sent.' }] };
  // v6.8.8.13 s5 (B2): GPT Live takes tools and one photo at a time, by the same switches; the model that works them is named
  if (card.id === 'openai-live') return { ...card, facts: card.facts.map(f => (f.label === 'Images and video' ? { ...f, value: on.look ? 'One camera snapshot when you ask' : 'Off until What they may see › pictures and looks is on' } : f)),
    tools: [{ label: 'Her tools (look up, calendar, remember, what you have open, your Mac)', state: 'fixed', value: on.tools ? 'On: Tools in cloud voice sessions' : 'Off until you turn on Tools in cloud voice sessions', basis: 'Under Controls › Spending money. OpenAI has a second model work them: LocAI runs each call with the same switches, approvals and Activity records as any turn. OpenAI\'s own web, file and code tools are never sent.' }] };
  if (card.id !== 'gemini-live-free' && card.id !== 'gemini-live-paid') return card;
  const v = values[card.id === 'gemini-live-free' ? 'geminiFree' : 'geminiPaid'];
  if (geminiLiveSessionOf(v).model !== 'gemini-live-1') return card;
  return { ...card, model: 'gemini-live-1',
    facts: [{ label: 'Context and longest reply', state: 'fixed', value: '131,072 / 65,536 tokens', basis: 'Gemini Live 1 Paid tier limits (Google AI Studio, verified 2026-12-16).' },
      { label: 'Images and video', state: 'fixed', value: on.look ? 'One camera snapshot when you ask' : 'Off until What they may see › pictures and looks is on', basis: 'The picture rule every cloud brain follows: What they may see › pictures and looks, Camera and screen › Your screen and cameras, and Tools in cloud voice sessions, all under Controls. One confirmed frame from LocAI Senses, attached to the call\'s result, never kept. No continuous video.' }],
    tools: [{ label: 'Her tools (look up, calendar, remember, what you have open, your Mac)', state: 'fixed', value: on.tools ? 'On: Tools in cloud voice sessions' : 'Off until you turn on Tools in cloud voice sessions', basis: 'Under Controls › Spending money. Each call runs through LocAI with the same switches, approvals and Activity records as any turn; search and code execution are never sent.' }] };
}
export const SECTION_LABEL: Record<TaiConfigSection, string> = { apple: 'Apple Intelligence', get qwen() { return seatedLocalModel().label; } /* s5 (0.3), s6 (0b.1): the seated model's */, geminiFree: 'Gemini Live · Free', geminiPaid: 'Gemini Live · Paid', openaiLive: 'GPT Live' };

/** The card a session mode belongs to (rehearsal and notes have none). */
export function cardForMode(mode: TaiSessionMode): TaiModelCardId | null {
  if (mode === 'qwen-local' || mode === 'qwen-text') return 'qwen-apple';   // E2: the retired Qwen card's modes
  if (mode === 'qwen-apple' && paidChoice()) return 'paid-apple';   // v6.8.8.7 s4 (P1): the paid card shares the hybrid's mode
  return (['apple-intelligence', 'qwen-apple', 'macgpt', 'xai-realtime', 'gemini-live-free', 'gemini-live-paid', 'openai-live'] as const).find(m => m === mode) ?? null;
}

// ── validation ──────────────────────────────────────────────────────────────────────────────────────
/** Problems with one section's values, against its controls. Nothing is clamped: an invalid value is refused. */
export function sectionProblems(section: TaiConfigSection, values: Record<string, unknown>, profile?: LocalModelProfile): string[] {
  const controls = section === 'qwen' && profile ? localControls(profile) : SECTION_CONTROLS[section], out: string[] = [];
  for (const k of Object.keys(values)) if (!controls.some(c => c.key === k)) out.push(`${section}.${k}: not an adjustable setting`);
  for (const c of controls) {
    const v = values[c.key];
    if (c.kind === 'choice') { if (!c.options.some(o => o.value === v)) out.push(`${section}.${c.key}: must be one of ${c.options.map(o => o.value).join(', ')}`); continue; }
    if (v === null && (c.defaultValue === null || ('nullLabel' in c && !!c.nullLabel))) continue;   // s6 (0b.2): "Off" stays a choice when a profile's default is a number
    if (typeof v !== 'number' || !Number.isFinite(v)) { out.push(`${section}.${c.key}: must be a number${c.defaultValue === null ? ' or the model default' : ''}`); continue; }
    if (v < c.min || v > c.max) out.push(`${section}.${c.key}: must be between ${c.min} and ${c.max}`);
    else if (Math.abs(Math.round((v - c.min) / c.step) * c.step + c.min - v) > 1e-9) out.push(`${section}.${c.key}: must be in steps of ${c.step}`);
  }
  return out;
}
export function configProblems(values: TaiConfigValues): string[] {
  return (Object.keys(SECTION_CONTROLS) as TaiConfigSection[]).flatMap(s => values?.[s] && typeof values[s] === 'object' ? sectionProblems(s, values[s] as unknown as Record<string, unknown>) : [`${s}: missing`]);
}

// ── storage ─────────────────────────────────────────────────────────────────────────────────────────
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
let cached: { config: TaiModelConfigV1; restored: string[] } | null = null;
const listeners = new Set<() => void>(); let version = 0;
export const subscribeModelConfig = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const modelConfigVersion = () => version;
const emit = () => { version++; cached = null; for (const f of listeners) f(); };

/* v6.8.8.9 s4 (0.3). Until this session a save of any section wrote every section, so a record saved for Apple also held
   Qwen's old defaults (0.6, 0.95, 512) that he never chose. Those exact values read as not his, and the profile's default
   applies; any other value he saved is his and is left alone. */
const LEGACY_QWEN_DEFAULT = JSON.stringify({ temperature: 0.6, topP: 0.95, maxTokens: 512 });
const carriedLegacyQwen = (v: unknown): boolean => { try { const o = v as Record<string, unknown>; return JSON.stringify({ temperature: o.temperature, topP: o.topP, maxTokens: o.maxTokens }) === LEGACY_QWEN_DEFAULT && Object.keys(o).length === 3; } catch { return false; } };
type StoredDoc = Partial<TaiModelConfigV1> & { values?: Partial<Record<TaiConfigSection, unknown>> & { local?: Record<string, unknown> } };
const readDoc = (): StoredDoc | null => { try { const raw = taiPrefGet(STORAGE_KEY); return raw ? JSON.parse(raw) as StoredDoc : null; } catch { return null; } };
/** 0b.1: a saved local section, as its profile reads it (a record from before top-k has none: the profile's top-k). */
const asLocal = (p: LocalModelProfile, v: unknown): LocalSamplingValues | null => {
  if (!v || typeof v !== 'object') return null;
  const o = { ...(v as Record<string, unknown>) };
  if (!('topK' in o)) o.topK = p.sampling.topK ?? null;
  return sectionProblems('qwen', o, p).length ? null : o as unknown as LocalSamplingValues;
};
/** 0b.1: every local profile's saved section that reads as his, by key. The old `qwen` section is Qwen's (its legacy key). */
function savedLocal(doc: StoredDoc | null): Record<string, LocalSamplingValues> {
  const out: Record<string, LocalSamplingValues> = {};
  if (doc?.schema !== MODEL_CONFIG_SCHEMA || !doc.values) return out;
  const legacy = doc.values.qwen, qwenProfile = localModelOf(LEGACY_LOCAL_KEY);
  if (legacy !== undefined && qwenProfile && !carriedLegacyQwen(legacy)) { const v = asLocal(qwenProfile, legacy); if (v) out[qwenProfile.key] = v; }
  for (const [k, v] of Object.entries(doc.values.local ?? {})) { const p = localModelOf(k), x = p ? asLocal(p, v) : null; if (x) out[k] = x; }
  return out;
}
/** The other sections the saved record holds that read as his (valid). */
function savedSections(doc: StoredDoc | null): Partial<Record<Exclude<TaiConfigSection, 'qwen'>, unknown>> {
  const out: Record<string, unknown> = {};
  if (doc?.schema === MODEL_CONFIG_SCHEMA && doc.values) for (const s of Object.keys(SECTION_CONTROLS) as TaiConfigSection[]) {
    if (s === 'qwen') continue;
    const v = withSectionDefaults(s, doc.values[s]);   // s3 (Gate A3)
    if (v && typeof v === 'object' && !sectionProblems(s, v as Record<string, unknown>).length) out[s] = clone(v);
  }
  return out;
}
/** The saved record. A section that fails validation (edited by hand, or from a later schema) falls back to its defaults
 *  and is reported in `restored`; it is never partially used. `qwen` is the seated local model's own section (0b.1). */
export function loadModelConfig(): { config: TaiModelConfigV1; restored: string[] } {
  const seat = seatedLocalModel();
  if (cached && cachedSeat === seat.key) return cached;
  const values = { ...clone({ ...DEFAULT_VALUES, qwen: localDefaults(seat) }) } as TaiConfigValues, restored: string[] = [];
  let savedAt: number | null = null;
  const doc = readDoc();
  try {
    const raw = taiPrefGet(STORAGE_KEY);
    if (raw && !doc) restored.push('all: unreadable record');
    else if (doc) {
      if (doc.schema !== MODEL_CONFIG_SCHEMA || !doc.values) restored.push('all: unsupported record');
      else {
        savedAt = typeof doc.savedAt === 'number' ? doc.savedAt : null;
        for (const s of Object.keys(SECTION_CONTROLS) as TaiConfigSection[]) {
          if (s === 'qwen') continue;
          const v = withSectionDefaults(s, doc.values[s]);   // s3 (Gate A3)
          if (v === undefined) continue;
          if (v && typeof v === 'object' && !sectionProblems(s, v as Record<string, unknown>).length) (values as unknown as Record<string, unknown>)[s] = v;
          else restored.push(s);
        }
        const mine = savedLocal(doc)[seat.key];
        const stored = seat.key === LEGACY_LOCAL_KEY && doc.values.local?.[seat.key] === undefined ? doc.values.qwen : doc.values.local?.[seat.key];
        if (mine) values.qwen = mine; else if (stored !== undefined && !(seat.key === LEGACY_LOCAL_KEY && carriedLegacyQwen(stored))) restored.push('qwen');
      }
    }
  } catch { restored.push('all: unreadable record'); }
  cached = { config: { schema: MODEL_CONFIG_SCHEMA, values, savedAt }, restored }; cachedSeat = seat.key;
  return cached;
}
let cachedSeat: string | null = null;
export const modelConfigValues = () => loadModelConfig().config.values;
/** 0b.1: one local profile's values (saved, else its own defaults), whether or not it is seated. */
export function localValuesFor(key: string): LocalSamplingValues | null {
  const p = localModelOf(key); if (!p) return null;
  return savedLocal(readDoc())[key] ?? localDefaults(p);
}

/** Save one section. Refuses (throws) instead of clamping; on success every listener sees the new values. `qwen` is saved
 *  as the seated local model's own section (0b.1). */
export function saveModelSection<S extends TaiConfigSection>(section: S, next: TaiConfigValues[S], at = Date.now()) {
  const seat = seatedLocalModel();
  const problems = sectionProblems(section, next as unknown as Record<string, unknown>, section === 'qwen' ? seat : undefined);
  if (problems.length) throw new Error(`Not saved: ${problems.join('; ')}`);
  // v6.8.8.9 s4 (0.3): only the sections he saved are written (a section he never saved keeps following its default).
  const doc = readDoc(), local = savedLocal(doc);
  if (section === 'qwen') local[seat.key] = clone(next) as unknown as LocalSamplingValues;
  const values = { ...savedSections(doc), ...(section === 'qwen' ? {} : { [section]: clone(next) }), ...(Object.keys(local).length ? { local } : {}) };
  taiPrefSet(STORAGE_KEY, JSON.stringify({ schema: MODEL_CONFIG_SCHEMA, values, savedAt: at }));
  emit();
}
export const restoreSectionDefaults = (section: TaiConfigSection, at = Date.now()) => saveModelSection(section, clone(DEFAULT_VALUES[section]), at);

// ── identity and receipts ───────────────────────────────────────────────────────────────────────────
/** FNV-1a 64-bit of the canonical JSON: an identity for receipts (not a security hash). */
export function configId(section: TaiConfigSection | `qwen:${string}`, values: unknown): string {
  const text = `${MODEL_CONFIG_SCHEMA}|${section}|${JSON.stringify(values, Object.keys(values as object).sort())}`;
  let h = 0xcbf29ce484222325n; const p = 0x100000001b3n;
  for (let i = 0; i < text.length; i++) { h ^= BigInt(text.charCodeAt(i)); h = (h * p) & 0xffffffffffffffffn; }
  return `tcfg-${h.toString(16).padStart(16, '0')}`;
}
export type TaiConfigReceipt = TaiConfigReceiptV1;
export function configReceipt<S extends TaiConfigSection>(section: S, values: TaiConfigValues[S] = modelConfigValues()[section]): TaiConfigReceipt {
  const v = clone(values) as unknown as Record<string, string | number | null>;
  // 0b.1: the local section's fingerprint names the profile, so Qwen's and Gemma's settings never share one
  const named = section === 'qwen' ? `qwen:${seatedLocalModel().key}` as const : section;
  return { schema: MODEL_CONFIG_SCHEMA, section, configId: configId(named, v), values: v, defaults: JSON.stringify(v) === JSON.stringify(DEFAULT_VALUES[section]), ...(section === 'qwen' ? { profile: seatedLocalModel().key } : {}) };
}

// ── what the installed native build reports (Apple guardrails are SDK-dependent) ────────────────────────
let appleGuardrailModes: string[] | null = null;
const capListeners = new Set<() => void>(); let capVersion = 0;
/** Recorded from LocAI Senses' availability answer; `null` = not yet reported by this build. */
export function noteAppleGuardrailModes(modes: unknown) {
  const next = Array.isArray(modes) ? modes.filter((m): m is string => typeof m === 'string') : null;
  if (JSON.stringify(next) === JSON.stringify(appleGuardrailModes)) return;
  appleGuardrailModes = next; capVersion++; for (const f of capListeners) f();
}
export const appleGuardrailSupport = () => appleGuardrailModes;
export const subscribeModelCapabilities = (f: () => void) => { capListeners.add(f); return () => { capListeners.delete(f); }; };
export const modelCapabilitiesVersion = () => capVersion;

/** Gemini's activity-detection block for the Live setup, from one profile's values (empty = provider defaults). */
export function geminiActivityDetection(v: GeminiVad): Record<string, string | number> {
  return {
    ...(v.startSensitivity !== 'default' ? { startOfSpeechSensitivity: v.startSensitivity === 'high' ? 'START_SENSITIVITY_HIGH' : 'START_SENSITIVITY_LOW' } : {}),
    ...(v.endSensitivity !== 'default' ? { endOfSpeechSensitivity: v.endSensitivity === 'high' ? 'END_SENSITIVITY_HIGH' : 'END_SENSITIVITY_LOW' } : {}),
    ...(v.prefixPaddingMs != null ? { prefixPaddingMs: v.prefixPaddingMs } : {}),
    ...(v.silenceMs != null ? { silenceDurationMs: v.silenceMs } : {}),
  };
}

/** Tests only. */
export function resetModelConfigForTests() { cached = null; cachedSeat = null; appleGuardrailModes = null; try { taiPrefSet(STORAGE_KEY, null); } catch { /* no storage */ } }
