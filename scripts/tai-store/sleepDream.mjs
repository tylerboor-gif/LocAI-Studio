/** v6.8.8.2 Gate S (S3) — two dreaming brains that complement each other (Ty [T]: the private cloud contributes, as PLAN.md
 *  D2 said, and Apple on device keeps its full ability to sleep and dream, so a network outage or a spent quota never stops
 *  sleep).
 *
 *  Apple on device (AFM, always): screens memory pairs, labels friction, runs every replay, and drafts lessons and merges
 *  when the private cloud is unavailable. The replay is AFM's because AFM makes the routing decision: a change is proven on
 *  the brain that will use it.
 *  Apple's private cloud (PCC, when fm serve is ready and Apple's quota state is "below the limit", at most
 *  PCC_CALLS_PER_NIGHT calls in any 24 hours): writes. It merges near-duplicate memories into one better memory, rewrites
 *  the handover note from the cleaned set, drafts lesson candidates (the correct typed fields) from the source turns, and
 *  gives a second opinion on pairs AFM was not sure of.
 *  Together: PCC proposes and AFM decides. A merged memory must also pass the noticer's grounding and invented-specifics
 *  checks against BOTH originals; a note line against the memories it came from; a drafted lesson AFM's replay (sleep.mjs).
 *  When the two disagree nothing changes and the pass journals it. Every change records who proposed it and who judged it.
 *  The private cloud is Apple's (house rule 1: inside Apple's boundary; Ty's ruling that it may read his private sources).
 *  Pure helpers here; the calls are made by sleep.mjs through the launcher's own fm serve client (purpose `sleep`). */
import { grounding, GROUNDING, inventedSpecifics } from './noticer.mjs';

export const PCC_CALLS_PER_NIGHT = 15;                                      // [default] D2
export const PCC_NIGHT_MS = 24 * 3_600_000;
export const MERGED_MAX_CHARS = 300;
export const NOTE_ABOUT_MAX_LINES = 12;
export const NOTE_MEMORIES_MAX = 60;

/** May the private cloud write in this pass? From fm serve's state, Apple's quota state and the calls already spent in the
 *  last PCC_NIGHT_MS (the journal's `pcc` rows). Pure. */
export function privateCloudFor({ ready, appleState, used }) {
  const left = Math.max(0, PCC_CALLS_PER_NIGHT - (used ?? 0));
  if (!ready) return { available: false, why: 'fm-serve-not-ready', left };
  if (appleState !== 'below-limit') return { available: false, why: appleState === 'approaching-limit' ? 'quota-approaching' : appleState === 'limit-reached' ? 'quota-reached' : 'quota-unknown', left };
  if (!left) return { available: false, why: 'nightly-cap', left };
  return { available: true, why: 'below-limit', left };
}
/** The journal line for which brains dreamt. */
export const brainsWords = (pccUsed) => (pccUsed ? 'on-device + private cloud' : 'on-device only');

/** The first JSON object in a model's reply (fenced or bare), or null. */
export function jsonIn(text) {
  const t = String(text ?? '');
  const at = t.indexOf('{'), end = t.lastIndexOf('}');
  if (at < 0 || end <= at) return null;
  try { return JSON.parse(t.slice(at, end + 1)); } catch { return null; }
}
const SYSTEM = 'You help an assistant called Tia keep her notes about her owner, Ty, tidy while she sleeps. Use only what you are given. Never add a name, number, date, place or detail that is not in the text you are given. Reply with JSON only.';

/** Merge: two memories that say the same thing become one better sentence. */
export function mergeMessages(a, b) {
  return [{ role: 'system', content: SYSTEM }, { role: 'user', content: `Two things Tia remembers about Ty say the same fact. Write them as ONE short sentence that keeps every detail both give and adds nothing.\nFirst: ${a}\nSecond: ${b}\nReply as {"merged": "<one sentence>"}.` }];
}
/** The merged sentence when it is one sentence, grounded in both originals and inventing nothing; else why not. Pure. */
export function checkMerged(reply, a, b) {
  const merged = String(jsonIn(reply)?.merged ?? '').replace(/\s+/g, ' ').trim();
  if (!merged || merged.length > MERGED_MAX_CHARS) return { ok: false, why: 'no-sentence' };
  const both = `${a} ${b}`;
  const invented = inventedSpecifics(merged, both);
  if (invented.length) return { ok: false, why: 'invented-specifics', invented: invented.length };
  if (grounding(merged, both) < GROUNDING) return { ok: false, why: 'not-grounded' };
  // Both originals must still be said by it: each one's own content mostly present.
  if (grounding(a, merged) < GROUNDING || grounding(b, merged) < GROUNDING) return { ok: false, why: 'drops-a-detail' };
  return { ok: true, merged };
}

/** The handover note's "about Ty" lines, rewritten from the cleaned memories. */
export function noteMessages(memories) {
  const list = memories.slice(0, NOTE_MEMORIES_MAX).map((m, i) => `${i + 1}. ${m.text}`).join('\n');
  return [{ role: 'system', content: SYSTEM }, { role: 'user', content: `These are the things Tia remembers about Ty, after tidying.\n${list}\nWrite at most ${NOTE_ABOUT_MAX_LINES} short lines for her handover note about Ty: what matters most for her next conversation, each line from these memories only. Reply as {"about": ["<line>", …]}.` }];
}
/** The lines that are grounded in the memories and invent nothing; the rest are dropped (counted). Pure. */
export function checkNoteLines(reply, memories) {
  const lines = (Array.isArray(jsonIn(reply)?.about) ? jsonIn(reply).about : []).map((l) => String(l ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, NOTE_ABOUT_MAX_LINES);
  const source = memories.map((m) => m.text).join(' ');
  const kept = [], dropped = [];
  for (const l of lines) (l.length <= 300 && !inventedSpecifics(l, source).length && grounding(l, source) >= GROUNDING ? kept : dropped).push(l);
  return { kept, dropped: dropped.length, asked: lines.length };
}

/** A lesson draft: the decision's correct typed fields for a turn that went wrong, from its record. */
export function lessonMessages({ text, decided, signals, exchange, fields }) {
  const schema = fields.map((f) => `${f.name} (${f.kind === 'enum' ? (f.choices ?? []).join(' | ') : f.kind}): ${f.description}`).join('\n');
  return [{ role: 'system', content: SYSTEM }, { role: 'user', content: `Tia's routing decision classifies each message Ty says. This one went wrong (${signals.join(', ')}).\n${exchange ? `Before it: Ty said: ${exchange.said}\nTia replied: ${exchange.reply}\n` : ''}The message: ${text}\nThe decision said: ${JSON.stringify(decided)}\nThe decision's fields:\n${schema}\nWhich ONE field should have been different, and what should it have been? Reply as {"field": "<name>", "value": <value>} or {"field": null} if none.` }];
}
/** The draft as lesson fields, only when it names one field of the schema with a valid value that differs from the
 *  decision's. Pure. */
export function checkLessonDraft(reply, { fields, decided }) {
  const j = jsonIn(reply);
  const f = fields.find((x) => x.name === j?.field);
  if (!f) return { ok: false, why: 'no-field' };
  const v = j.value;
  const valid = f.kind === 'boolean' ? typeof v === 'boolean' : f.kind === 'enum' ? (f.choices ?? []).includes(v) : false;
  if (!valid) return { ok: false, why: 'invalid-value' };
  if (decided?.[f.name] === v) return { ok: false, why: 'same-as-decided' };
  return { ok: true, fields: { [f.name]: v } };
}

/** A second opinion on a memory pair. */
export function pairMessages(a, b) {
  return [{ role: 'system', content: SYSTEM }, { role: 'user', content: `Two things Tia remembers about Ty.\nFirst: ${a}\nSecond: ${b}\nDo they state the same fact? Does one contradict the other (they cannot both be true now)? Reply as {"same_fact": true|false, "contradicts": true|false}.` }];
}
export function pairVerdict(values) {
  if (!values || typeof values.same_fact !== 'boolean' || typeof values.contradicts !== 'boolean') return null;
  return values.same_fact && !values.contradicts ? 'same' : values.contradicts && !values.same_fact ? 'contradicts' : values.same_fact || values.contradicts ? 'unsure' : 'neither';
}
/** AFM's screening verdict is uncertain when it says both, or neither for a pair this alike. Pure. */
export const UNSURE_SIMILARITY = 0.6;
export function afmUnsure(verdict, similarity) { return verdict === 'unsure' || (verdict === 'neither' && similarity >= UNSURE_SIMILARITY); }

/** The decision's exchange as the routing decision is asked with it (src/utils/tai/router/intents.ts decisionPrompt, same
 *  layout): for replaying a continues_topic lesson. */
export function exchangePrompt(message, exchange, names = { him: 'Ty', her: 'Tia' }) {
  if (!exchange) return message;
  return `The message continues this exchange (context only):\n${exchange.said ? `${names.him} said: ${exchange.said}\n` : ''}${names.her} replied: ${exchange.reply}\n\nThe message: ${message}`;
}
