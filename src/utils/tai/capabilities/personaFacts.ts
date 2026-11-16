// ── capabilities/personaFacts.ts (v6.8.6.2 Gate G) — what TAI may truthfully say LocAI can do, from the snapshot ───────
//
// The persona's capability facts come from the resolver snapshot (the same one the dispatcher enforces), so TAI never
// claims an ability that is switched off, not ready or refused, and never implies spending. Two renderings:
//   full     (Qwen and the other full-persona brains) one list of what LocAI can do with the owner's settings (fixed
//            layer), plus "not available right now" (per turn, v6.8.7.4 D2);
//   compact  (Apple's on-device model, small context) at most 6 short lines naming groups, not every shortcut.
// Internal plumbing (recall, read-backs used only by verification, language recognition) is not a fact TAI offers.
import type { CapabilityFact, TaiCapability } from '../contracts';
import type { CapabilitySnapshot } from './resolve';
import { appleToolList } from './appleTools';

const INTERNAL = new Set(['memory.recall', 'projects.file.read', 'notes.read', 'sense.language', 'minutes.project-save', 'shortcuts.refresh', 'hub.escalate', 'sense.calendar.delete-created', 'cloud.macgpt']);
export const COMPACT_FACT_LINES = 6;

const usable = (c: TaiCapability) => c.enabled && c.readiness === 'ready' && c.approval.policy !== 'refused' && c.effect !== 'spend' && !INTERNAL.has(c.id);
/** v6.8.7.4 D2: what LocAI can do IN PRINCIPLE with the owner's settings (his switches), whatever its readiness, consent or
 *  approval state this minute. This is the fixed list (identical on every turn for given settings, so Qwen's prefix cache
 *  keeps it); what is not available right now is said per turn (persona.ts `TURN_FACT_IDS`), never in the fixed text. */
const possible = (c: TaiCapability) => c.enabled && c.effect !== 'spend' && !INTERNAL.has(c.id);

const PHRASE: Record<string, string> = {
  'sense.calendar.read': 'read the owner’s calendar for any days up to 90 days ahead, on this Mac',
  'sense.calendar.create': 'add an event to the owner’s calendar from a preview the owner confirms',
  'sense.spotlight.search': 'find files by name in the folders the owner chose (never their contents)',
  'sense.look': 'look at one screen or camera capture the owner asks for and confirms',
  'sense.desk.look': 'look at the desk, or at the object the owner points at, holds or hands you, while the Desk Lab is on',
  'desk.highlight': 'point out one numbered object on the desk by saying its number, while the Desk Lab is on',
  'projects.files.list': 'list the files saved in a LocAI Project',
  // v6.8.7.4 D2 (audit T10): "read only; nothing is clicked or sent" and "never pays, sends, posts, deletes or signs in" are
  // enforced by code (web capabilities are effect `read`; browser/commitRules.ts classifyStep refuses every commit step).
  'browser.open': 'open a public web page the owner names in LocAI Browser, its own window the owner can watch',
  'web.search': 'search the web in LocAI Browser when the owner asks or a question needs current information, and answer from the pages read, with their sources',
  'web.fetch': 'read up to three web pages in LocAI Browser to answer a question, citing them',
  'browser.act': 'type and press on one web page in LocAI Browser for a task, after the owner says yes once for that task and site',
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

/** What LocAI can do for these settings, as one list (fixed layer), then what is not available right now (per turn). For
 *  full-persona brains. v6.8.7.4 D2 (audit T8, T9, T11): the approval each capability needs is enforced by the dispatcher
 *  (capabilities/dispatch.ts with policy.ts), so it is no longer repeated per capability; only "each time" (send, delete,
 *  always-ask) is said, because that tells the owner what to expect. */
export function fullCapabilityFacts(snapshot: CapabilitySnapshot): CapabilityFact[] {
  const list = snapshot.entries.filter(possible);
  // Gate S R1 (PERSONA-01): authority and "confirmed only when verified" are said once, in the locked truthfulness part
  // and the boundaries; the facts only say what LocAI can do, and (per turn) what it cannot right now.
  const items: string[] = [];
  for (const c of list.filter(c => !c.id.startsWith('shortcut:'))) {
    const p = PHRASE[c.id];
    if (p) items.push(c.approval.policy === 'always-ask' ? `${p} (the owner confirms it each time)` : p);
  }
  const sc = list.filter(c => c.id.startsWith('shortcut:'));
  if (sc.length) items.push(`run the owner’s approved shortcuts (${sc.slice(0, 12).map(c => c.title).join(', ')}${sc.length > 12 ? ', …' : ''}), each as its approval says; one that sends or deletes asks every time`);
  const facts: CapabilityFact[] = items.length ? [{ id: 'lc.can', sentence: `LocAI can, under the owner’s approval rules: ${items.join('; ')}.` }] : [];
  const off = [...unavailable(snapshot).map(o => `${o.what} (${o.why})`),
    ...sc.filter(c => !usable(c)).map(c => `the ${c.title} shortcut (${c.readiness === 'not-set-up' ? 'not set up' : 'not ready'})`)];
  if (off.length) facts.push({ id: 'lc.unavailable', sentence: `Not available right now, so do not offer them or say you will do them: ${off.join('; ')}.` });
  return facts;
}

/** SWITCH-01: offerable capabilities the owner switched off, or that are not set up / not on right now. */
export function unavailable(snapshot: CapabilitySnapshot): Array<{ id: string; what: string; why: string }> {
  return snapshot.entries.filter(c => PHRASE[c.id] && !INTERNAL.has(c.id) && !usable(c) && c.effect !== 'spend').map(c => ({ id: c.id, what: SHORT_WHAT[c.id] ?? c.title.toLowerCase(),
    why: !c.enabled ? 'switched off' : c.access && c.access.localConsent !== 'on' ? 'not turned on today' : c.readiness === 'not-set-up' ? 'not set up' : 'not ready' }));
}
const SHORT_WHAT: Record<string, string> = { 'sense.calendar.read': 'reading the calendar', 'sense.calendar.create': 'adding calendar events', 'sense.spotlight.search': 'finding files', 'sense.look': 'looking at the screen or camera',
  'minutes.notes-send': 'saving to Apple Notes', 'cloud.apple-cloud': 'Apple Cloud', 'retrieval.weather': 'weather', 'scribe.start': 'taking minutes', 'memory.remember': 'remembering things', 'projects.files.list': 'looking in Projects' };

/** At most 6 short lines for Apple's on-device model: groups, not every shortcut. v6.8.7.4 D2: `lc.unavailable` follows live
 *  readiness and belongs to the turn prompt (persona.ts splitCapabilityFacts), not the session instructions; "what LocAI can make" is
 *  what the owner's settings allow, whatever its readiness this minute. */
export function compactCapabilityFacts(snapshot: CapabilitySnapshot): CapabilityFact[] {
  const list = snapshot.entries.filter(usable), allowed = snapshot.entries.filter(possible);
  // The same tools, in the same order, as Apple's session declares (appleTools.ts).
  const tools = [...appleToolList(snapshot).byName.values()].map(id => list.find(c => c.id === id)).filter((c): c is TaiCapability => !!c);
  const lines: CapabilityFact[] = [];
  const short: Record<string, string> = { 'sense.calendar.read': 'the calendar', 'sense.spotlight.search': 'files by name', 'projects.files.list': 'LocAI Projects' };
  // PERSONA-01: a tool call is a request; LocAI decides and runs it (the model never executes anything itself).
  if (tools.length) lines.push({ id: 'lc.tools', sentence: `You may ask LocAI to look things up (${tools.map(c => short[c.id] ?? c.title).slice(0, 5).join(', ')}); LocAI runs those reads and gives you the result.` });
  const makes = allowed.filter(c => c.effect === 'create' && ['sense.calendar.create', 'minutes.notes-send', 'scribe.start'].includes(c.id));
  if (makes.length) lines.push({ id: 'lc.creates', sentence: `On request LocAI can ${makes.map(c => c.id === 'sense.calendar.create' ? 'add events' : c.id === 'minutes.notes-send' ? 'save to Notes' : 'take minutes').join(', ')}.` });
  if (allowed.some(c => c.id.startsWith('shortcut:'))) lines.push({ id: 'lc.shortcuts', sentence: 'It runs approved shortcuts.' });
  const off = unavailable(snapshot).filter(o => ['sense.calendar.read', 'minutes.notes-send', 'sense.spotlight.search', 'cloud.apple-cloud'].includes(o.id));
  if (off.length) lines.push({ id: 'lc.unavailable', sentence: `Not available now, do not offer: ${off.map(o => o.what).join(', ')}.` });
  // v6.8.7.4 D2 (audit D4): "Nothing here can spend money" left: the compact boundaries already make spending rules
  // mandatory, and capabilities/policy.ts refuses every spend.
  lines.push({ id: 'lc.truth', sentence: 'Say “confirmed” only when LocAI verified it.' });
  return lines.slice(0, COMPACT_FACT_LINES);
}
