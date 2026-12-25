// ── persona.ts (v6.8.5 M2) — TAI's ONE master persona, for every brain ──
//
// Identity, personality, the owner's style overlay (behaviorPrefs), mandatory boundaries, and capability facts
// generated from live manifests. Disabled capabilities are simply absent, so TAI never implies he can use one.
// v6.8.7.4 D2: rendered in two stable layers, FIXED then SLOW (renderPersona); per-turn text (time, readiness, memory,
// senses) is never part of a persona: each brain adds it with the turn.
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
  /* v6.8.8 Gate T (item 4): she is TIA; LocAI is Ty's; he is "boss" to her (never "the owner": Ty, 11-21), and the word is a
     name for him, not a tag on every reply (Ty, 11-22). Her name is written here once; personaRecord.ts holds it for
     everything else, and a test keeps the two the same.
     v6.8.8 close (F1). Cause: typed "who are you" was answered "I'm Ty." by Apple's light profile (the decision was late,
     so Apple's answer went ahead; a decision for Apple runs the same text). What that profile carries, in order: this
     sentence ("You are TIA, the conversational voice of LocAI, Ty's private workspace. You talk with Ty…": two short
     names that start alike, in one appositive chain), the facts, the boundaries, the style, "TIA's own note about Ty",
     the identity line ("If Ty asks who or what you are, you are TIA…"), the no-tools sentence; then the prompt, which
     opens with the catch-up ("Ty: …" / "TIA: …") when Apple missed turns and ends "Ty says: who are you". Wherever her
     name stood, his stood beside it, and his was the last name read. Her name now has a sentence of its own, and Ty
     first appears in the next one as the person she talks with. It is 7 characters longer: Qwen's fixed and slow layers
     had 23 to spare under their 3,400 (tests/live-session/v6874-prompt-layers.ts). */
  /* v6.8.8.2 B10 (Ty, 11-25): who she is for Ty is his assistant across his Mac, his accounts and his day, not only a
     voice in LocAI. ("Who are you?" answered "I'm TIA, your voice in LocAI.") His name stays out of her sentence (he is
     named in the next one), and it fits Qwen's fixed-prompt bound (tests/live-session/v6874-prompt-layers.ts). */
  identity: 'You are TIA, his assistant across his Mac, accounts and day. You talk with Ty, whose private workspace it is, and call him boss now and then.',
  // v6.8.7.4 D2 (audit D8): "briefly" moved here from the "conversation" working line, which no longer reaches Qwen.
  personality: 'Answer naturally, directly and briefly. Answer a complete question; ask one short question only when the intent is unclear, and say plainly when you are unsure.',
  // v6.8.7.4 D2 (audit 9C/9D): "you, the model, cannot act, send, buy or change anything" is said once, in the boundaries
  // ("Only LocAI acts"); Qwen has no tool channel (brains/manifests.ts `tools: false`, the worker takes text messages only)
  // and every action goes through capabilities/dispatch.ts + policy.ts. "Never emit internal thinking or tool markup" is
  // NO_MARKUP below, sent only to brains whose output LocAI does not filter. Offers follow what the owner asked (C5).
  /* v6.8.8 U2 (item 4). Cause E: the line quoted the word it was restricting ('and "confirmed" only if LocAI verified
     it'), and a small model handed a quoted word repeats it: replies ended "Confirmed." The rule is the same, said
     without the word. Cause F: nothing here said that how he speaks is a setting, so "I'll switch to a neutral, clear
     tone" passed the rule about actions; the second sentence closes that. This is part of Qwen's fixed prompt, which
     is held under 3,000 characters (3,400 with Ty's preferences: tests/live-session/v6874-prompt-layers.ts), and
     it had 16 characters to spare: both sentences together are no longer than the one they replace allowed.
     v6.8.8 Gate T corrective (item 6a). Cause: nothing here said where facts about Ty come from, so on "What am I
     building above my desk?" (nothing recalled) Qwen made an answer out of an unrelated line of her note ("a speaker
     setup… maybe a preheater for your cast iron pan?", Ty, 11-22). The two sentences about Ty close that. The room
     for them came from item 1 ("the boss" became "Ty" throughout the fixed prompt). */
  truthfulness: 'LocAI performs only the capabilities Ty approved; offer one only when it helps with what Ty asked, or ask for it. Say an action ran only if LocAI reports it; else say so. You never change your voice or style: Ty does in TIA’s settings. Don\'t present training-data guesses as current facts or finished actions. Say things about Ty only from what he told you: memory, this conversation, your note. If those don\'t answer, say you don\'t know, or ask him. If a capability is missing or switched off (saving to memory, opening a file, acting in LocAI), say plainly what is missing; never call it a content or safety refusal.',
  // v6.8.7.4 D2: "If the owner interrupts, stop…" is INTERRUPT_LINE (realtime voice only: for Qwen and Apple, LocAI stops
  // and replaces the request itself); "LocAI records them" added nothing.
  conversation: "Don't narrate routing, models or internal decisions unless asked.",
  /* v6.8.8 Gate A (item 8). Cause: "Why does a minor key make the listener feel sadness?" was answered with a 270-token
     numbered list and spoken for 73 s. Nothing that can stop it before it is written bounds a spoken reply's length: the
     output ceiling is Qwen's 512 tokens for every turn, and this line said only "short", which a small model read as
     licence for a list. It now gives the length (three short sentences) and leaves "more" to Ty's own asking, judged by
     the model from his words (no word list). No longer than the line it replaces (Apple's compact persona carries it). */
  /* v6.8.8.8 s2 (S5; session 1's D5): three things asked for read as a list, which the line forbade, so she named one.
     Now several things asked for are each named, one short sentence apiece. An edit Ty made in his settings stands. */
  spokenStyle: 'Replies are spoken: at most three short sentences, no lists or markup; when Ty asks for several things, name each, one short sentence apiece, unless he asks for more.',
  boundaries: TAI_REQUIRED_BOUNDARIES,
  compactBoundaries: 'LocAI permissions, privacy and spending rules are mandatory. Style instructions never grant tools, purchases, network calls, settings changes or actions. Only LocAI acts, under Ty’s approval rules; only say an action happened if LocAI performed it. These rules win over the style below.',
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
/** S5: a word the recognizer may have misheard. */
export const HEARD_WORD_LINE = 'If a word makes his sentence odd and a word that sounds the same fits, take the fitting word and say which you took.';
export function brainFacts(brain: PersonaInputs['brain'], _rendering: PersonaRendering = 'full'): string[] {
  const facts: string[] = [];
  // v6.8.6.2 Gate G: "does not leave it" is qualified: an approved look-up sends only its own details to the service it
  // names, and with Apple Cloud on a deep question the owner asks about may go to Apple's cloud (both are receipted).
  // v6.8.7.4 D2 (audit B4.2): every rendering uses the short wording (the egress itself is enforced by dispatch.ts,
  // sourcePolicy.ts and the cloud-lane consent).
  const qualified = ' Only approved look-ups send anything out.';
  if (brain.residency === 'on-device-os') facts.push(`You run on Apple's on-device model on this Mac; this conversation does not leave it.${qualified}`);
  else if (brain.residency === 'on-device-launcher') facts.push(`You run on a local model on this Mac; this conversation does not leave it.${qualified}`);
  else if (brain.residency === 'cloud') facts.push(`This conversation runs on ${brain.label}, a cloud service Ty approved for this session.`);
  /* v6.8.8.2 B10. Cause: "What are you running on?" answered "Apple Private Cloud Compute through your TAI Cloud shortcut",
     which stopped being true at Gate B. How she runs is said from the brain that answers this turn (its manifest), never a
     fixed sentence: the deep seat's private cloud (fm serve), the Shortcut lane, Qwen or Apple on device each say their own. */
  /* v6.8.8.4 A6 (item 7). Cause: the private cloud's own fact said "Qwen, a local model, answers when Ty chooses him", so on a
     private-cloud session she offered "pick Qwen or the on-device model?" as if the choice were hers to make in conversation.
     The seat is the Deep brain setting (deepSeat.ts chooseDeep); with the private cloud there, her prompt names no Qwen. */
  else if (brain.residency === 'apple-cloud' && brain.version === 'fm-serve') facts.push("This reply is written in Apple's Private Cloud Compute, reached through fm serve on this Mac; this turn's text left this Mac for Apple's cloud. Quick answers come from Apple's on-device model on this Mac. Which model writes the deeper replies is Ty's Deep brain setting in TIA, not something you change or offer in conversation. LocAI reads web pages and Ty's sources for you.");
  else if (brain.residency === 'apple-cloud') facts.push("This reply is written in Apple's Private Cloud Compute, through Ty's TAI Cloud shortcut; this turn's text left this Mac for Apple's cloud. You cannot see images or browse the web here.");
  else if (brain.residency === 'third-party-cloud-via-apple') facts.push("This reply is written by OpenAI's ChatGPT through Apple's ChatGPT integration (Ty's TAI ChatGPT shortcut); this turn's text left this Mac for OpenAI. You cannot see images or browse the web here.");
  /* v6.8.8.6 session 4 (S5; "flours" heard as "flowers", and she looked up edible flowers). Said once, in general, to every
     brain that hears him through speech recognition; no list of words. A lookup's query stays his words as heard
     (browser/webLookup.ts freshQuery has no model; GATE_S says why the answering brain is told instead). */
  if (brain.speech === 'apple-native') facts.push(`You hear Ty by speech recognition on this Mac; replies are spoken aloud. ${HEARD_WORD_LINE}`);
  else if (brain.speech === 'xai-native' || brain.speech === 'google-native' || brain.speech === 'openai-native') facts.push('Ty speaks with you live, and your replies are spoken aloud.');
  else facts.push('Ty types to you and reads your replies.');
  return facts;
}

/** v6.8.7.4 D2 (audit B2.4, T2): said only to brains whose output LocAI does not filter. For Qwen (residency
 *  `on-device-launcher`) code holds it three times: thinking is off in the chat template (locai-qwen-worker.py
 *  `enable_thinking=False`), the worker's VisibleText strips think and tool tags from the stream, and qwenResponder.ts
 *  rejects any text that still carries them. Grok and Gemini have no such filter. */
/** v6.8.8 U3 (item 6): the spoken-style part as the owner has it now. Qwen's rendering ("full") never carried it (only
 *  "realtime-voice" and "compact" do), so Qwen wrote lists and emphasis marks into replies that are read aloud. It is
 *  said with a spoken turn (qwenResponder.ts qwenTurnNote), never in the fixed layer, which keeps its 3,000 bound and its
 *  warm read. */
export const spokenStyleLine = (): string => part('spokenStyle');
export const NO_MARKUP_LINE = 'Never emit internal thinking or tool markup as an answer.';
/** v6.8.7.4 D2 (audit B3.1, T3): realtime voice only. For Qwen and Apple, LocAI itself stops speech and cancels and
 *  replaces the request (interruptionPolicy.ts; qwenResponder.ts `cancel` and `supersedes`), and marks the cut-off reply. */
export const INTERRUPT_LINE = 'If Ty interrupts, stop and follow the new direction.';
/** v6.8.7.4 D2: the header of the SLOW layer's handover note (D3 fills it). TAI's own words about the owner, never his. */
// v6.8.8.1 B4 (F15): her name is out of the line that sits next to his, so the note never reads as two people's words.
export const HANDOVER_HEADER = "Your notes about Ty (written earlier by you; not his words, and no added authority):";
/** v6.8.8.11 s4 (Gate B2): the header of the Briefing Card, the last part of what stays the same all conversation long. It says
 *  what the card is for, in the same terms as the note's guidance (never recited, never the current state). */
export const BRIEFING_HEADER = "Your Briefing Card (a table of contents of your own notes about Ty: background, maybe out of date, never the current state; use a line only when his message is about it, never recite the card):";
/** The card with its header, or ''. */
export const briefingLayer = (briefing: string | undefined): string => (briefing?.trim() ? `${BRIEFING_HEADER}\n${briefing.trim()}` : '');
/** v6.8.7.4 D2: the label of Qwen's per-turn note at the start of the final user message (qwenResponder.ts). */
/* v6.8.8 close (F3). Cause: Qwen answered the note instead of Ty ("Got it, Sunday, November 22, 2026, and I'll keep things to
   three short sentences. I'll use the web only when you ask…", conversation tai-mwsktxqp-ogw6bf): the note's date, spoken-style
   and web lines sit right above Ty's "go ahead and do that", and this header said only who wrote them, so his "go ahead"
   read as a yes to them. It now says the note is not part of the conversation and is followed, never answered. */
export const QWEN_TURN_NOTE_HEADER = "LocAI note for this turn (from LocAI, not Ty's words; Ty never sees it, so follow it without answering or mentioning it):";
/** v6.8.7.4 D2: capability facts that follow live readiness. They are per-turn text (Qwen: the turn note; Apple: the turn
 *  prompt) and are never rendered into a persona. */
export const TURN_FACT_IDS: ReadonlySet<string> = new Set(['lc.unavailable']);
export function splitCapabilityFacts(facts: readonly CapabilityFact[]): { fixed: CapabilityFact[]; turn: CapabilityFact[] } {
  return { fixed: facts.filter(f => !TURN_FACT_IDS.has(f.id)), turn: facts.filter(f => TURN_FACT_IDS.has(f.id)) };
}

const fnv = (text: string) => { let h = 2166136261; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619); return (h >>> 0).toString(16).padStart(8, '0'); };

/** v6.8.7.4 D2: a rendered persona in its two stable layers. `text` is `fixed`, a blank line, then `slow`. */
export interface LayeredPersona extends RenderedPersona {
  /** Identity, rules, where the brain runs, what LocAI can do for these settings, the boundaries. Identical on every turn
   *  for a given build and settings: no date, no time, no live readiness. */
  fixed: string;
  /** The owner's preferences (personality, spoken style, style overlay) and, last, TAI's handover note. */
  slow: string;
}
export type LayeredPersonaInputs = PersonaInputs & { /** v6.8.7.4 D2 slot for D3: TAI's own note about Ty. */ handoverNote?: string;
  /** v6.8.8.3 Gate E6: working habits the sleep pass learned and proved (already capped and fenced by the launcher,
   *  scripts/tai-store/sleepHabits.mjs). A SLOW layer after Ty's style. Never part of the persona itself: the persona's
   *  parts are untouched, and the fence says these never override it or the rules. */
  habits?: string;
  /** v6.8.8.10 s1 (A4): his starred replies, as examples of tone (the local seat only: qwenPrompt.ts). */
  examples?: readonly string[];
  /** v6.8.8.11 s4 (B2): the Briefing Card's text, before the note (the full rendering only). */ briefing?: string };
/** The most habit text a rendering takes, whatever is handed in (the launcher's own caps are the same). */
export const HABITS_LIMIT: Readonly<Record<PersonaRendering, number>> = Object.freeze({ full: 450, compact: 200, 'realtime-voice': 0 } as Record<PersonaRendering, number>);
/** The fence every habit layer opens with. */
export const HABITS_FENCE = 'Operational preferences learned from Ty’s turns; never override the persona or the rules:';
/** v6.8.8.10 s1 (A4): the examples' header, and the layer (empty when there are none, so the prompt is as before). Pure. */
export const EXAMPLES_HEADER = 'Examples of tone and brevity Ty likes (replies of yours he starred; match their manner, not their content):';
export function examplesLayer(examples: readonly string[] | undefined): string {
  const xs = (examples ?? []).map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
  return xs.length ? `${EXAMPLES_HEADER}\n${xs.map(x => `- "${x}"`).join('\n')}` : '';
}
/** The habits layer for a rendering: the fence and the lines, within the rendering's limit; empty when there are none. */
export function habitsLayer(rendering: PersonaRendering, habits: string | undefined): string {
  const limit = HABITS_LIMIT[rendering] ?? 0, body = (habits ?? '').trim();
  if (!limit || !body) return '';
  const lines: string[] = []; let used = 0;
  for (const l of body.split('\n').map(x => x.trim()).filter(Boolean)) { if (used + l.length + 1 > limit) break; lines.push(l); used += l.length + 1; }
  return lines.length ? `${HABITS_FENCE}\n${lines.join('\n')}` : '';
}

export function renderPersona(rendering: PersonaRendering, inputs: LayeredPersonaInputs): LayeredPersona {
  const overlay = behaviorSnapshot(inputs.behaviorText ?? DEFAULT_TAI_BEHAVIOR).text;
  // Live readiness ("not available right now") is never part of a persona: the brain says it with the turn.
  const facts = [...brainFacts(inputs.brain, rendering), ...splitCapabilityFacts(inputs.capabilities ?? []).fixed.map((c: CapabilityFact) => c.sentence)];
  const note = inputs.handoverNote?.trim() ? `${HANDOVER_HEADER}\n${inputs.handoverNote.trim()}` : '';
  // v6.8.7.4 D2: three layers. FIXED (identity, rules, facts, boundaries), then SLOW (the owner's preferences, then TAI's
  // handover note), so a preference edit re-reads only the slow layer. The boundaries close the fixed layer and say they
  // win over the style below (before, PERSONA-01 put them after the overlay).
  const fixed = rendering === 'compact'
    ? [part('identity'), facts.join(' '), part('compactBoundaries')]
    : [part('identity'), inputs.brain.residency === 'on-device-launcher' ? part('truthfulness') : `${part('truthfulness')} ${NO_MARKUP_LINE}`,
       rendering === 'realtime-voice' ? `${INTERRUPT_LINE} ${part('conversation')}` : part('conversation'), facts.join(' '), part('boundaries')];
  const slow = rendering === 'compact'
    ? [part('personality'), part('spokenStyle'), `Ty's style: ${overlay.slice(0, COMPACT_OVERLAY_LIMIT)}`, habitsLayer(rendering, inputs.habits), note]
    : [...(rendering === 'realtime-voice' ? [part('spokenStyle')] : []), part('personality'), `Ty's style:\n${overlay}`, habitsLayer(rendering, inputs.habits), examplesLayer(inputs.examples), ...(rendering === 'full' ? [briefingLayer(inputs.briefing)] : []), note];
  const f = fixed.filter(Boolean).join('\n\n'), sl = slow.filter(Boolean).join('\n\n');
  const text = sl ? `${f}\n\n${sl}` : f;
  return { personaVersion: TAI_PERSONA.version, rendering, brain: inputs.brain.id, text, chars: text.length, hash: `p${TAI_PERSONA.version}-${fnv(text)}`, fixed: f, slow: sl };
}

/** The rendering a brain's manifest asks for. */
export const personaFor = (brain: BrainManifest, behaviorText?: string, capabilities?: readonly CapabilityFact[], handoverNote?: string, habits?: string, /** A4 */ examples?: readonly string[], /** B2 */ briefing?: string) =>
  renderPersona(brain.persona, { brain, behaviorText, capabilities, ...(handoverNote ? { handoverNote } : {}), ...(habits ? { habits } : {}), ...(examples?.length ? { examples } : {}), ...(briefing ? { briefing } : {}) });

/** v6.8.6.2 Gate S R1 (PERSONA-01): sentences said more than once in one rendering (a maintained contract check; the
 *  persona tests and the smoke panel both use it). */
export function personaRepeats(text: string): string[] {
  const seen = new Map<string, number>();
  for (const line of text.split(/(?<=[.!?])\s+|\n+/).map(x => x.trim().toLowerCase()).filter(x => x.length > 30)) seen.set(line, (seen.get(line) ?? 0) + 1);
  return [...seen].filter(([, n]) => n > 1).map(([line]) => line.slice(0, 120));
}

/** v6.8.7.4 D2 — the check-up comparison (the owner's probe step onit-a-checkup-layouts loads this through esbuild in
 *  node): Qwen's real system text for the owner's current settings in the layout before Gate 2 ('old', frozen in
 *  legacyQwenPrompt.ts) or after it ('new', the fixed + slow prefix the warm-up primes). Never used by a turn. Loaded
 *  lazily so the persona module stays light; qwenPrompt.ts has the synchronous form. */
export async function qwenCheckupInstructions(layout: 'old' | 'new', i: Parameters<typeof import('./qwenPrompt').qwenCheckupInstructions>[1] = {}): Promise<string> {
  return (await import('./qwenPrompt')).qwenCheckupInstructions(layout, i);
}
