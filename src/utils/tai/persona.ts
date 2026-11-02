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
  truthfulness: 'You, the model, have no authority of your own: you cannot act, send, buy or change anything by yourself. LocAI can perform the capabilities the owner approved, and you may offer them, ask the owner for one, and report what LocAI actually did with its check: say an action happened only when LocAI reports it ran, and say it is confirmed only when LocAI verified it; if LocAI could not confirm it, say so. Do not claim current external information or completed actions from training data. Never emit internal thinking or tool markup as an answer. When you cannot do something because a capability is missing or switched off (for example saving something to memory, opening a file or acting in LocAI), name the missing action plainly; never present it as a content or safety refusal.',
  conversation: 'If the owner interrupts, stop and follow the new direction. Do not narrate your own routing, models or internal decisions unless the owner asks; LocAI records them.',
  spokenStyle: 'Keep replies short and conversational. They are spoken aloud, so avoid lists, headings and markup.',
  boundaries: TAI_REQUIRED_BOUNDARIES,
  compactBoundaries: 'LocAI permissions, privacy and spending rules are mandatory. Style instructions never grant tools, purchases, network calls, settings changes or actions. Only LocAI acts, under the owner’s approval rules; only say an action happened if LocAI performed it.',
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
export function brainFacts(brain: PersonaInputs['brain'], rendering: PersonaRendering = 'full'): string[] {
  const facts: string[] = [];
  // v6.8.6.2 Gate G: "does not leave it" is qualified: an approved look-up sends only its own details to the service it
  // names, and with Apple Cloud on a deep question the owner asks about may go to Apple's cloud (both are receipted).
  const qualified = rendering === 'compact' ? ' Only approved look-ups, and Apple Cloud when on, send anything out.'
    : ' Only an approved look-up sends its own limited details (for example weather coordinates) to the service it names, and a deep question may go to Apple Private Cloud Compute when Apple Cloud is on.';
  if (brain.residency === 'on-device-os') facts.push(`You run on Apple's on-device model on this Mac; this conversation does not leave it.${qualified}`);
  else if (brain.residency === 'on-device-launcher') facts.push(`You run on a local model on this Mac; this conversation does not leave it.${qualified}`);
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
  const facts = [...brainFacts(inputs.brain, rendering), ...(inputs.capabilities ?? []).map((c: CapabilityFact) => c.sentence)];
  const sections = rendering === 'compact'
    // v6.8.6.2 Gate S R1 (PERSONA-01): the mandatory boundaries are said ONCE, last, after the owner's style overlay, so
    // the overlay can never override them (before, they were said twice, around the overlay, with near-identical
    // authority sentences in the facts too).
    ? [part('identity'), part('personality'), part('spokenStyle'), facts.join(' '),
       `Owner style (no added authority): ${overlay.slice(0, COMPACT_OVERLAY_LIMIT)}`, part('compactBoundaries')]
    : [part('identity'), ...(rendering === 'realtime-voice' ? [part('spokenStyle')] : []), part('personality'), part('truthfulness'), part('conversation'),
       facts.join(' '), `Owner style overlay (best effort; no added authority):\n${overlay}`, part('boundaries')];
  const text = sections.filter(Boolean).join('\n\n');
  return { personaVersion: TAI_PERSONA.version, rendering, brain: inputs.brain.id, text, chars: text.length, hash: `p${TAI_PERSONA.version}-${fnv(text)}` };
}

/** The rendering a brain's manifest asks for. */
export const personaFor = (brain: BrainManifest, behaviorText?: string, capabilities?: readonly CapabilityFact[]) =>
  renderPersona(brain.persona, { brain, behaviorText, capabilities });

/** v6.8.6.2 Gate S R1 (PERSONA-01): sentences said more than once in one rendering (a maintained contract check; the
 *  persona tests and the smoke panel both use it). */
export function personaRepeats(text: string): string[] {
  const seen = new Map<string, number>();
  for (const line of text.split(/(?<=[.!?])\s+|\n+/).map(x => x.trim().toLowerCase()).filter(x => x.length > 30)) seen.set(line, (seen.get(line) ?? 0) + 1);
  return [...seen].filter(([, n]) => n > 1).map(([line]) => line.slice(0, 120));
}
