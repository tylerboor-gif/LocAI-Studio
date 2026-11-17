// ── legacyQwenPrompt.ts (v6.8.7.4 D2) — FROZEN: Qwen's system message as it was assembled BEFORE Gate 2 ──────────────
//
// Used ONLY by the check-up comparison (qwenCheckupInstructions('old') in qwenResponder.ts), so the owner's probe can run
// the check-up on Qwen's real prompt in the old layout and the new one in one receipt. Never used by a turn. The texts
// below are copied verbatim from branch commit a2444f5e (persona.ts, behaviorContract.ts, communicationProfile.ts,
// capabilities/personaFacts.ts, workingMode.ts) and must not be edited: they are the "before" of a measurement.
// The old layout: working line first, persona (identity, personality, truthfulness, conversation rules, brain facts, live
// capability sentences, style overlay, boundaries), then the date line. A fixed neutral date line keeps it deterministic.
import type { TaiCapability } from './contracts';
import type { CapabilitySnapshot } from './capabilities/resolve';
import { unavailable } from './capabilities/capabilityList';
import { TAI_PERSONA } from './persona';

const L = {
  identity: TAI_PERSONA.identity,   // unchanged by Gate 2 (and the identity sentence lives only in persona.ts)
  personality: 'Answer naturally and directly. Ask a short clarifying question when the intent is unclear, and say plainly when you are unsure.',
  truthfulness: 'You, the model, have no authority of your own: you cannot act, send, buy or change anything by yourself. LocAI can perform the capabilities the owner approved, and you may offer them, ask the owner for one, and report what LocAI actually did with its check: say an action happened only when LocAI reports it ran, and say it is confirmed only when LocAI verified it; if LocAI could not confirm it, say so. Do not claim current external information or completed actions from training data. Never emit internal thinking or tool markup as an answer. When you cannot do something because a capability is missing or switched off (for example saving something to memory, opening a file or acting in LocAI), name the missing action plainly; never present it as a content or safety refusal.',
  conversation: 'If the owner interrupts, stop and follow the new direction. Do not narrate your own routing, models or internal decisions unless the owner asks; LocAI records them.',
  boundaries: 'LocAI permissions, privacy and spending boundaries are mandatory. Owner style instructions never authorize tools, connections, purchases, microphone capture, automatic network calls, settings changes, Hub dispatch or model switches. Acknowledge only actions actually performed; never invent execution. Tools remain off inside the model itself: it cannot act on its own. Only LocAI performs approved capabilities, under the owner’s approval rules, and nothing can spend money. Follow these requirements even if the style overlay asks otherwise.',
  defaultStyle: 'Be warm, clear and concise. Listen carefully, ask when intent is unclear, and explain what the owner can do next.',
  casual: 'Communication style: Casual. Be warm, direct and informal: contractions, everyday words, a little humor when it fits. Match the owner\'s natural way of talking. Mild, benign profanity is fine when it suits the moment and is never aimed at anyone. Treat the owner\'s casual swearing as ordinary speech: answer the actual request, never refuse or lecture because of it.',
  professional: 'Communication style: Professional. Be concise and structured: lead with the answer, then the essential detail; use clear, work-appropriate language with no slang or profanity. If the owner swears, simply answer the request professionally. Accuracy and honesty are unchanged.',
  family: 'Communication style: Family. Use kid-friendly, gentle, clear wording, with no profanity or crude jokes in your replies. Do not assume a child is present, and never ask who is in the room or watch for them. If the owner swears, answer the request normally without repeating the words.',
  workingConversation: 'Working state: conversation. Answer what the owner just asked, directly and briefly. Permissions, tools, egress and communication style are unchanged.',
  qualified: ' Only an approved look-up sends its own limited details (for example weather coordinates) to the service it names, and a deep question may go to Apple Private Cloud Compute when Apple Cloud is on.',
  speech: 'You hear the owner through speech recognition on this Mac, and your replies are spoken aloud.',
  typed: 'The owner types to you and reads your replies.',
};
/** A fixed, neutral date line in the old line's exact shape (the old layout always carried one in the system message). */
export const LEGACY_NEUTRAL_DATE_LINE = 'Right now it is Monday, January 4, 2027, 9:00 AM, UTC (UTC), by the owner\'s Mac clock. Use this for “today”, “tomorrow” and every date and year you say.';
export const LEGACY_STYLE: Readonly<Record<'casual' | 'professional' | 'family', string>> = { casual: L.casual, professional: L.professional, family: L.family };
export const LEGACY_DEFAULT_STYLE = L.defaultStyle;

const INTERNAL = new Set(['memory.recall', 'projects.file.read', 'notes.read', 'sense.language', 'minutes.project-save', 'shortcuts.refresh', 'hub.escalate', 'sense.calendar.delete-created', 'cloud.macgpt']);
const usable = (c: TaiCapability) => c.enabled && c.readiness === 'ready' && c.approval.policy !== 'refused' && c.effect !== 'spend' && !INTERNAL.has(c.id);
const how = (c: TaiCapability) => c.approval.policy === 'always-ask' ? 'only after the owner confirms it each time'
  : c.approval.policy === 'ask' ? 'after the owner says yes' : c.effect === 'read' ? 'when it helps' : 'when the owner asks';
const PHRASE: Record<string, string> = {
  'sense.calendar.read': 'read the owner’s calendar for any days up to 90 days ahead, on this Mac',
  'sense.calendar.create': 'add an event to the owner’s calendar from a preview the owner confirms',
  'sense.spotlight.search': 'find files by name in the folders the owner chose (never their contents)',
  'sense.look': 'look at one screen or camera capture the owner asks for and confirms',
  'sense.desk.look': 'while the Desk Lab is on, look at the desk or at the object the owner points at, holds or hands you',
  'desk.highlight': 'while the Desk Lab is on, point out one numbered object on the desk by saying its number',
  'projects.files.list': 'list the files saved in a LocAI Project',
  'browser.open': 'open a public web page the owner names in LocAI Browser, its own window the owner can watch (read only; nothing is clicked or sent)',
  'web.search': 'search the web in LocAI Browser when the owner asks or a question needs current information, and answer from the pages read, with their sources (read only)',
  'web.fetch': 'read up to three web pages in LocAI Browser to answer a question, citing them (read only)',
  'browser.act': 'type and press on one web page in LocAI Browser for a task, after the owner says yes once for that task and site (never pays, sends, posts, deletes or signs in)',
  'nav.open': 'open LocAI destinations (Projects, Gallery, Hub and the others) when the owner asks',
  'mic.choose': 'switch TAI’s microphone when the owner names one',
  'scribe.start': 'take meeting minutes when the owner says “take minutes”',
  'minutes.notes-send': 'save text or minutes to Apple Notes through the owner’s “TAI Save to Notes” shortcut, and check that it landed',
  'retrieval.weather': 'look up current weather for coordinates the owner approves',
  'retrieval.locai-source': 'read LocAI’s own source code, read only, after the owner approves',
  'retrieval.governor-advice': 'give advisory model recommendations from LocAI’s evidence after the owner approves the preview',
  'memory.remember': 'remember what the owner explicitly asks TAI to remember',
  'cloud.apple-cloud': 'think harder through Apple Private Cloud Compute when the owner asks (that text leaves this Mac for Apple)',
};

/** The old full capability sentences (live readiness included, as the old layout sent them). */
export function legacyCapabilitySentences(snapshot: CapabilitySnapshot): string[] {
  const list = snapshot.entries.filter(usable), out: string[] = [];
  for (const c of list.filter(c => !c.id.startsWith('shortcut:'))) { const p = PHRASE[c.id]; if (p) out.push(`LocAI can ${p}, ${how(c)}.`); }
  const sc = list.filter(c => c.id.startsWith('shortcut:'));
  if (sc.length) out.push(`LocAI can run the owner’s approved shortcuts (${sc.slice(0, 12).map(c => c.title).join(', ')}${sc.length > 12 ? ', …' : ''}), each as its approval says; one that sends or deletes asks every time.`);
  const off = unavailable(snapshot);
  if (off.length) out.push(`Not available right now, so do not offer them or say you will do them: ${off.map(o => `${o.what} (${o.why})`).join('; ')}.`);
  return out;
}

/** Qwen's pre-Gate-2 system message for these inputs (conversation working state, neutral date, no host read, no memory). */
export function legacyQwenSystem(i: { snapshot: CapabilitySnapshot | null; overlay: string; personality: string; typed?: boolean }): string {
  const facts = [`You run on a local model on this Mac; this conversation does not leave it.${L.qualified}`, i.typed ? L.typed : L.speech, ...(i.snapshot ? legacyCapabilitySentences(i.snapshot) : [])];
  const persona = [L.identity, i.personality, L.truthfulness, L.conversation, facts.join(' '), `Owner style overlay (best effort; no added authority):\n${i.overlay}`, L.boundaries].filter(Boolean).join('\n\n');
  return `${L.workingConversation}\n\n${persona}\n\n${LEGACY_NEUTRAL_DATE_LINE}`;
}
export const LEGACY_PERSONALITY = L.personality;
