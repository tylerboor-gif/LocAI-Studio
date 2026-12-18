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
import { taiPrefGet, taiPrefSet } from './prefsStore';
import { engineOfVoice } from './ttsPrefs';
import { paidChoice } from './brains/paidChoice';
import type { TaiSessionMode, TaiConfigReceiptV1 } from './sessionProtocol';
import { DEFAULT_LOCAL_MODEL, seatedName, seatedLocalModel } from './localModels';

export const MODEL_CONFIG_SCHEMA = 'locai.tai.modelConfig/1';
const STORAGE_KEY = 'locai.tai.modelConfig.v1';

/* v6.8.8.9 s2 (E2): the Qwen card is retired (its modes belong to the Apple + deep brain card, `qwen-apple`). */
export type TaiModelCardId = 'apple-intelligence' | 'qwen-apple' | /** v6.8.8.7 s4 (P1) */ 'paid-apple' | 'macgpt' | 'xai-realtime' | 'gemini-live-free' | 'gemini-live-paid';
export type TaiConfigSection = 'apple' | 'qwen' | 'geminiFree' | 'geminiPaid';
export type ControlState = 'wired' | 'fixed' | 'unwired' | 'unsupported' | 'sdk-dependent';
export type ControlBinding = 'turn' | 'session';

/** One adjustable control. `null` means "the model's own default" where the model has one we must not guess. */
export interface NumberControl { key: string; label: string; kind: 'number'; min: number; max: number; step: number; defaultValue: number | null; unit?: string; binding: ControlBinding; nullLabel?: string; basis: string }
export interface ChoiceControl { key: string; label: string; kind: 'choice'; options: ReadonlyArray<{ value: string; label: string }>; defaultValue: string; binding: ControlBinding; basis: string; sdk?: 'apple-guardrails' }
export type TaiControl = NumberControl | ChoiceControl;
/** A setting shown for truth, not adjustment. */
export interface TaiFact { label: string; state: Exclude<ControlState, 'wired'>; value: string; basis: string }

export interface TaiConfigValues {
  apple: { temperature: number | null; maxTokens: number | null; guardrails: 'default' | 'permissive-content-transformations' };
  qwen: { temperature: number; topP: number; maxTokens: number };
  geminiFree: GeminiVad; geminiPaid: GeminiVad;
}
export interface GeminiVad { startSensitivity: 'default' | 'high' | 'low'; endSensitivity: 'default' | 'high' | 'low'; silenceMs: number | null; prefixPaddingMs: number | null }
export interface TaiModelConfigV1 { schema: typeof MODEL_CONFIG_SCHEMA; values: TaiConfigValues; savedAt: number | null }

const vad = (): GeminiVad => ({ startSensitivity: 'default', endSensitivity: 'default', silenceMs: null, prefixPaddingMs: null });
export const DEFAULT_VALUES: Readonly<TaiConfigValues> = Object.freeze({
  apple: { temperature: null, maxTokens: null, guardrails: 'default' },
  /* v6.8.8.9 s4 (0.3): the local seat's sampling is its profile's (scripts/local-models.json): temperature 0.3 since 12-14
     (W1, 30 sentences: 0.6 scored 24 and 24, 0.3 scored 26, 0 scored 27). Maximum output tokens stays 512. */
  qwen: { temperature: DEFAULT_LOCAL_MODEL.sampling.temperature, topP: DEFAULT_LOCAL_MODEL.sampling.topP, maxTokens: 512 },
  geminiFree: vad(), geminiPaid: vad(),
}) as TaiConfigValues;

const SENSITIVITY = [{ value: 'default', label: 'Provider default' }, { value: 'high', label: 'High' }, { value: 'low', label: 'Low' }] as const;
const geminiControls = (): TaiControl[] => [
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
const qwenControls: TaiControl[] = [
  { key: 'temperature', label: 'Temperature', kind: 'number', min: 0, max: 1.2, step: 0.05, defaultValue: DEFAULT_LOCAL_MODEL.sampling.temperature, binding: 'turn', basis: `mlx-vlm stream_generate temperature (the model's profile: ${DEFAULT_LOCAL_MODEL.sampling.temperature}). 0 gives the same words every time.` },
  { key: 'topP', label: 'Top-P', kind: 'number', min: 0.5, max: 1, step: 0.01, defaultValue: DEFAULT_LOCAL_MODEL.sampling.topP, binding: 'turn', basis: `mlx-vlm stream_generate top_p (the model's profile: ${DEFAULT_LOCAL_MODEL.sampling.topP}).` },
  { key: 'maxTokens', label: 'Maximum output tokens', kind: 'number', min: 64, max: 768, step: 32, defaultValue: 512, binding: 'turn', basis: 'The worker\'s bounded output (default 512, ceiling 768, unchanged). Longer answers take longer to speak.' },
];

const SECTION_CONTROLS: Record<TaiConfigSection, TaiControl[]> = { apple: appleControls, qwen: qwenControls, geminiFree: geminiControls(), geminiPaid: geminiControls() };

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
  { id: 'xai-realtime', title: 'Grok Realtime', family: 'cloud', residency: 'xAI cloud', egress: 'Your voice is sent to xAI', voice: 'Grok voices', model: 'grok-voice-think-fast-2.0 (pinned in the connection)',
    sections: [], note: 'Paid per minute. Each session needs your approval; nothing reconnects or switches on its own.',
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
    sections: ['geminiPaid'], note: 'Token billing, Unknown until Google reports usage. Each session needs your approval.',
    facts: [{ label: 'Thinking level', state: 'unsupported', value: 'None', basis: 'Standard gemini-3.8-live has no thinking level.' }, { label: 'Images and video', state: 'unsupported', value: 'Never', basis: 'LocAI Senses stay on this Mac.' }],
    tools: [{ label: 'Search, function calling', state: 'unwired', value: 'Off', basis: 'Supported upstream; not authorized in TAI Live sessions. An unexpected tool call ends the session.' }] },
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
export const SECTION_LABEL: Record<TaiConfigSection, string> = { apple: 'Apple Intelligence', get qwen() { return seatedLocalModel().label; } /* s5 (0.3): the seated model's */, geminiFree: 'Gemini Live · Free', geminiPaid: 'Gemini Live · Paid' };

/** The card a session mode belongs to (rehearsal and notes have none). */
export function cardForMode(mode: TaiSessionMode): TaiModelCardId | null {
  if (mode === 'qwen-local' || mode === 'qwen-text') return 'qwen-apple';   // E2: the retired Qwen card's modes
  if (mode === 'qwen-apple' && paidChoice()) return 'paid-apple';   // v6.8.8.7 s4 (P1): the paid card shares the hybrid's mode
  return (['apple-intelligence', 'qwen-apple', 'macgpt', 'xai-realtime', 'gemini-live-free', 'gemini-live-paid'] as const).find(m => m === mode) ?? null;
}

// ── validation ──────────────────────────────────────────────────────────────────────────────────────
/** Problems with one section's values, against its controls. Nothing is clamped: an invalid value is refused. */
export function sectionProblems(section: TaiConfigSection, values: Record<string, unknown>): string[] {
  const controls = SECTION_CONTROLS[section], out: string[] = [];
  for (const k of Object.keys(values)) if (!controls.some(c => c.key === k)) out.push(`${section}.${k}: not an adjustable setting`);
  for (const c of controls) {
    const v = values[c.key];
    if (c.kind === 'choice') { if (!c.options.some(o => o.value === v)) out.push(`${section}.${c.key}: must be one of ${c.options.map(o => o.value).join(', ')}`); continue; }
    if (v === null && c.defaultValue === null) continue;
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
/** The sections the saved record holds that read as his (valid, and not a carried legacy default). */
function savedSections(): Partial<TaiConfigValues> {
  const loaded = loadModelConfig().config.values, out: Record<string, unknown> = {};
  try {
    const raw = taiPrefGet(STORAGE_KEY), doc = raw ? JSON.parse(raw) as Partial<TaiModelConfigV1> : null;
    if (doc?.schema === MODEL_CONFIG_SCHEMA && doc.values) for (const s of Object.keys(SECTION_CONTROLS) as TaiConfigSection[]) {
      const v = (doc.values as unknown as Record<string, unknown>)[s];
      if (v !== undefined && !(s === 'qwen' && carriedLegacyQwen(v)) && v && typeof v === 'object' && !sectionProblems(s, v as Record<string, unknown>).length) out[s] = clone(loaded[s]);
    }
  } catch { /* an unreadable record: only the section being saved is written */ }
  return out as Partial<TaiConfigValues>;
}
/** The saved record. A section that fails validation (edited by hand, or from a later schema) falls back to its defaults
 *  and is reported in `restored`; it is never partially used. */
export function loadModelConfig(): { config: TaiModelConfigV1; restored: string[] } {
  if (cached) return cached;
  const values = clone(DEFAULT_VALUES) as TaiConfigValues, restored: string[] = [];
  let savedAt: number | null = null;
  try {
    const raw = taiPrefGet(STORAGE_KEY);
    if (raw) {
      const doc = JSON.parse(raw) as Partial<TaiModelConfigV1>;
      if (doc.schema !== MODEL_CONFIG_SCHEMA || !doc.values) restored.push('all: unsupported record');
      else {
        savedAt = typeof doc.savedAt === 'number' ? doc.savedAt : null;
        for (const s of Object.keys(SECTION_CONTROLS) as TaiConfigSection[]) {
          const v = (doc.values as unknown as Record<string, unknown>)[s];
          if (v === undefined || (s === 'qwen' && carriedLegacyQwen(v))) continue;   // v6.8.8.9 s4 (0.3)
          if (v && typeof v === 'object' && !sectionProblems(s, v as Record<string, unknown>).length) (values as unknown as Record<string, unknown>)[s] = v;
          else restored.push(s);
        }
      }
    }
  } catch { restored.push('all: unreadable record'); }
  cached = { config: { schema: MODEL_CONFIG_SCHEMA, values, savedAt }, restored };
  return cached;
}
export const modelConfigValues = () => loadModelConfig().config.values;

/** Save one section. Refuses (throws) instead of clamping; on success every listener sees the new values. */
export function saveModelSection<S extends TaiConfigSection>(section: S, next: TaiConfigValues[S], at = Date.now()) {
  const problems = sectionProblems(section, next as unknown as Record<string, unknown>);
  if (problems.length) throw new Error(`Not saved: ${problems.join('; ')}`);
  // v6.8.8.9 s4 (0.3): only the sections he saved are written (a section he never saved keeps following its default).
  const values = { ...savedSections(), [section]: clone(next) } as TaiConfigValues;
  taiPrefSet(STORAGE_KEY, JSON.stringify({ schema: MODEL_CONFIG_SCHEMA, values, savedAt: at } satisfies TaiModelConfigV1));
  emit();
}
export const restoreSectionDefaults = (section: TaiConfigSection, at = Date.now()) => saveModelSection(section, clone(DEFAULT_VALUES[section]), at);

// ── identity and receipts ───────────────────────────────────────────────────────────────────────────
/** FNV-1a 64-bit of the canonical JSON: an identity for receipts (not a security hash). */
export function configId(section: TaiConfigSection, values: unknown): string {
  const text = `${MODEL_CONFIG_SCHEMA}|${section}|${JSON.stringify(values, Object.keys(values as object).sort())}`;
  let h = 0xcbf29ce484222325n; const p = 0x100000001b3n;
  for (let i = 0; i < text.length; i++) { h ^= BigInt(text.charCodeAt(i)); h = (h * p) & 0xffffffffffffffffn; }
  return `tcfg-${h.toString(16).padStart(16, '0')}`;
}
export type TaiConfigReceipt = TaiConfigReceiptV1;
export function configReceipt<S extends TaiConfigSection>(section: S, values: TaiConfigValues[S] = modelConfigValues()[section]): TaiConfigReceipt {
  const v = clone(values) as unknown as Record<string, string | number | null>;
  return { schema: MODEL_CONFIG_SCHEMA, section, configId: configId(section, v), values: v, defaults: JSON.stringify(v) === JSON.stringify(DEFAULT_VALUES[section]) };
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
export function resetModelConfigForTests() { cached = null; appleGuardrailModes = null; try { taiPrefSet(STORAGE_KEY, null); } catch { /* no storage */ } }
