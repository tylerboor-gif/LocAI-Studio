// ── scribeIntent.ts (v6.8.6.1 Gate B) — "TAI, take minutes": deterministic host phrases for scribe mode ─────────────
// Phrase data in the v6.8.6 pattern (micIntent.ts, navIntent.ts): a small pure matcher, consumed by the responder wrapper
// in scribeSession.ts. Starting is a host action, never a model's. While scribing, LocAI Voice itself recognizes the
// spoken stop, cancel and status phrases (Voice/Scribe.swift); the typed equivalents below cover a text session.
import { unquoted } from '../senses/look';
import { personaNamePattern } from '../personaRecord';

// TAI's name as Apple's recognizer actually writes it (owner Mac: "Thai take minutes", "All right, Todd, take minutes"),
// and the filler a spoken request starts with. Used only in front of a full command phrase, never on its own.
// v6.8.8 Gate T (item 8): the spellings come from the persona record (TIA's as well as TAI's); "ty" and "todd" are this
// matcher's own, kept so a command meant for her is not read as Ty's name.
const NAME = `(?:${personaNamePattern(['ty', 'todd'])})`;
const LEAD = new RegExp(`^\\s*(?:(?:all right|alright|okay|ok|so|um|uh|well|hey|right)\\b[\\s,.:!-]*)*(?:${NAME}\\b[\\s,.:!-]*)?(?:please\\s+)?(?:(?:can|could|would)\\s+you\\s+)?`, 'i');
const START = /^(?:take|start taking|start|begin|begin taking)\s+(?:the\s+)?(?:minutes|meeting minutes|meeting notes|notes for (?:this|the) meeting)(?:\s+(?:for|of|on)\s+(?:the\s+|this\s+|our\s+)?(.{2,80}?))?$/i;
const TAKE_NOTES = /^take\s+notes\s+(?:for|of|on)\s+(?:this|the|our)\s+meeting$/i;
const tidy = (t: string) => unquoted(t).replace(LEAD, '').replace(/[.!?\s]+$/, '').replace(/\s*,?\s*(?:please|thanks|thank you|now)$/i, '').trim();

/** A start request with an optional meeting title ("take minutes for the design review" → "Design review"), or null. */
export function scribeStartRequest(text: string): { title: string | null } | null {
  // One spoken turn can carry the request among other sentences ("Thai take minutes. All right,"): each sentence is tried.
  for (const sentence of unquoted(text).match(/[^.!?]+[.!?]*/g) ?? []) { const r = startIn(sentence); if (r) return r; }
  return null;
}
function startIn(sentence: string): { title: string | null } | null {
  if (/\?\s*$/.test(sentence) && !/(?:can|could|would) you\b/i.test(sentence)) return null;   // a question about minutes is not a request
  const t = tidy(sentence);
  if (TAKE_NOTES.test(t)) return { title: null };
  const m = START.exec(t);
  if (!m) return null;
  const raw = m[1]?.trim() ?? '';
  if (!raw || /^(?:this|the|our)?\s*meeting$/i.test(raw)) return { title: null };
  return { title: raw.charAt(0).toUpperCase() + raw.slice(1) };
}

/** Typed control phrases while scribing (a text session cannot be heard by LocAI Voice). Same vocabulary as Scribe.swift. */
export function scribeTypedControl(text: string): 'stop' | 'cancel' | 'status' | 'confirm' | null {
  const t = tidy(text).toLowerCase().replace(/[’']/g, '').replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (['stop taking minutes', 'thats a wrap', 'that is a wrap', 'end minutes', 'end the minutes'].includes(t)) return 'stop';
  if (['cancel minutes', 'cancel the minutes'].includes(t)) return 'cancel';
  if (['are you still taking minutes', 'still taking minutes', 'are you taking minutes'].includes(t)) return 'status';
  if (['yes discard', 'yes discard them', 'yes discard it'].includes(t)) return 'confirm';
  return null;
}

/** "Send the minutes to Notes" — an explicit owner request for the reserved Notes lane. */
export function notesSendRequest(text: string): boolean {
  return /^(?:send|save|copy|put|add)\s+(?:the\s+|these\s+|those\s+|my\s+)?(?:meeting\s+)?minutes\s+(?:to|in|into)\s+(?:apple\s+)?notes$/i.test(tidy(text));
}

/** The default meeting title: "Meeting · Tue Oct 28, 2:00 PM" (local time). */
export function defaultMeetingTitle(at: number): string {
  const d = new Date(at);
  const day = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).replace(/,(?=\s\w{3}\s\d)/, '');
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return `Meeting · ${day}, ${time}`;
}
