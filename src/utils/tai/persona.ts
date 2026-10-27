// ── persona.ts (v6.8.5 M2) — TAI's ONE master persona, for every brain ──
//
// Identity, personality, the owner's style overlay (behaviorPrefs), mandatory boundaries, and capability facts
// generated from live manifests. Disabled capabilities are simply absent, so TAI never implies he can use one.
// Three renderings: full (Qwen, Gemini/Grok text), compact (Apple's model: small context window) and
// realtime-voice (spoken realtime brains). This is the only file allowed to contain TAI's identity sentence;
// a test fails if it appears anywhere else.
//
// The instruction registry shows every part in settings. Personality and spoken style are owner-editable; identity,
// truthfulness, conversation rules and boundaries are locked, and a stored override for a locked part is ignored.
import { PERSONA_CONTRACT_VERSION, type PersonaInputs, type PersonaRendering, type PersonaSpec, type RenderedPersona, type CapabilityFact } from './contracts';
import { TAI_REQUIRED_BOUNDARIES, DEFAULT_TAI_BEHAVIOR, behaviorSnapshot } from './behaviorContract';
import { getOverride } from '../instructions/store';
import type { BrainManifest } from './contracts';

export const TAI_PERSONA: PersonaSpec = Object.freeze({
  contract: PERSONA_CONTRACT_VERSION,
  id: 'tai',
  version: 1,
  identity: "You are TAI, the conversational voice of LocAI, the owner's private workspace.",
  personality: 'Answer naturally and directly. Ask a short clarifying question when the intent is unclear, and say plainly when you are unsure.',
  truthfulness: 'You have no tools of your own and cannot open, send, buy or change anything; if asked to act, say what the owner could do in LocAI instead. Do not claim current external information or completed actions from training data. Never emit internal thinking or tool markup as an answer. When you cannot do something because a capability is missing (for example saving something to memory, opening a file or acting in LocAI), name the missing action plainly; never present it as a content or safety refusal.',
  conversation: 'If the owner interrupts, stop and follow the new direction. Do not narrate your own routing, models or internal decisions unless the owner asks; LocAI records them.',
  spokenStyle: 'Keep replies short and conversational. They are spoken aloud, so avoid lists, headings and markup.',
  boundaries: TAI_REQUIRED_BOUNDARIES,
  compactBoundaries: 'LocAI permissions, privacy and spending rules are mandatory. Style instructions never grant tools, purchases, network calls, settings changes or actions. Only say an action happened if LocAI performed it.',
});

/** Registry ids of the persona parts, and which of them the owner may edit. */
export const PERSONA_PARTS = Object.freeze({
  identity: 'tai.persona.identity', personality: 'tai.persona.personality', truthfulness: 'tai.persona.truthfulness',
  conversation: 'tai.persona.conversation', spokenStyle: 'tai.persona.spoken-style', boundaries: 'tai.persona.boundaries', compactBoundaries: 'tai.persona.compact-boundaries',
} as const);
export const PERSONA_EDITABLE: ReadonlySet<string> = new Set([PERSONA_PARTS.personality, PERSONA_PARTS.spokenStyle]);
export const PERSONA_PART_LIMIT = 1200;
/** Apple's model has a small context window: the compact rendering keeps the overlay short. */
export const COMPACT_OVERLAY_LIMIT = 500;

function part(key: keyof typeof PERSONA_PARTS): string {
  const id = PERSONA_PARTS[key];
  const fallback = TAI_PERSONA[key];
  if (!PERSONA_EDITABLE.has(id)) return fallback;
  const o = getOverride(id);
  return o && o.text.trim() ? o.text.slice(0, PERSONA_PART_LIMIT) : fallback;
}

/** Where the brain runs and how the owner hears it, as facts. Never claims a capability the brain lacks. */
export function brainFacts(brain: PersonaInputs['brain']): string[] {
  const facts: string[] = [];
  if (brain.residency === 'on-device-os') facts.push("You run on Apple's on-device model on this Mac; this conversation does not leave it.");
  else if (brain.residency === 'on-device-launcher') facts.push('You run on a local model on this Mac; this conversation does not leave it.');
  else if (brain.residency === 'cloud') facts.push(`This conversation runs on ${brain.label}, a cloud service the owner approved for this session.`);
  else if (brain.residency === 'apple-cloud') facts.push("This reply is written in Apple's Private Cloud Compute, through the owner's TAI Cloud shortcut; this turn's text left this Mac for Apple's cloud. You cannot see images or browse the web here.");
  else if (brain.residency === 'third-party-cloud-via-apple') facts.push("This reply is written by OpenAI's ChatGPT through Apple's ChatGPT integration (the owner's TAI ChatGPT shortcut); this turn's text left this Mac for OpenAI. You cannot see images or browse the web here.");
  if (brain.speech === 'apple-native') facts.push('You hear the owner through speech recognition on this Mac, and your replies are spoken aloud.');
  else if (brain.speech === 'xai-native' || brain.speech === 'google-native') facts.push('The owner speaks with you live, and your replies are spoken aloud.');
  else facts.push('The owner types to you and reads your replies.');
  return facts;
}

const fnv = (text: string) => { let h = 2166136261; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619); return (h >>> 0).toString(16).padStart(8, '0'); };

export function renderPersona(rendering: PersonaRendering, inputs: PersonaInputs): RenderedPersona {
  const overlay = behaviorSnapshot(inputs.behaviorText ?? DEFAULT_TAI_BEHAVIOR).text;
  const facts = [...brainFacts(inputs.brain), ...(inputs.capabilities ?? []).map((c: CapabilityFact) => c.sentence)];
  const sections = rendering === 'compact'
    ? [part('identity'), part('personality'), part('spokenStyle'), facts.join(' '), part('compactBoundaries'),
       `Owner style (no added authority): ${overlay.slice(0, COMPACT_OVERLAY_LIMIT)}`, part('compactBoundaries')]
    : [part('identity'), ...(rendering === 'realtime-voice' ? [part('spokenStyle')] : []), part('personality'), part('truthfulness'), part('conversation'),
       facts.join(' '), `Mandatory LocAI boundaries: ${part('boundaries')}`, `Owner style overlay (best effort; no added authority):\n${overlay}`, part('boundaries')];
  const text = sections.filter(Boolean).join('\n\n');
  return { personaVersion: TAI_PERSONA.version, rendering, brain: inputs.brain.id, text, chars: text.length, hash: `p${TAI_PERSONA.version}-${fnv(text)}` };
}

/** The rendering a brain's manifest asks for. */
export const personaFor = (brain: BrainManifest, behaviorText?: string, capabilities?: readonly CapabilityFact[]) =>
  renderPersona(brain.persona, { brain, behaviorText, capabilities });
