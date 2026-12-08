// ── capabilities/capabilityList.ts (v6.8.7.4 D2) — what LocAI can do, in words, for full-persona brains ─────────────────
// Split from personaFacts.ts (which re-exports it) so the prompt text can be built in node without the Apple tool module
// (the owner's check-up probe bundles qwenPrompt.ts with plain esbuild). No browser-only import.
import type { CapabilityFact, TaiCapability } from '../contracts';
import type { CapabilitySnapshot } from './resolve';

export const INTERNAL = new Set(['memory.recall', 'projects.file.read', 'notes.read', 'sense.language', 'minutes.project-save', 'shortcuts.refresh', 'hub.escalate', 'sense.calendar.delete-created', 'cloud.macgpt']);

export const usable = (c: TaiCapability) => c.enabled && c.readiness === 'ready' && c.approval.policy !== 'refused' && c.effect !== 'spend' && !INTERNAL.has(c.id);
/** v6.8.7.4 D2: what LocAI can do IN PRINCIPLE with the owner's settings (his switches), whatever its readiness, consent or
 *  approval state this minute. This is the fixed list (identical on every turn for given settings, so Qwen's prefix cache
 *  keeps it); what is not available right now is said per turn (persona.ts `TURN_FACT_IDS`), never in the fixed text. */
export const possible = (c: TaiCapability) => c.enabled && c.effect !== 'spend' && !INTERNAL.has(c.id);

export const PHRASE: Record<string, string> = {
  'sense.calendar.read': 'read Ty’s calendar up to 90 days ahead, on this Mac',
  'sense.calendar.create': 'add an event to Ty’s calendar from a preview Ty confirms',
  // v6.8.8.6 session 3 (Gate N): reminders were missing, so she did not know she could read or make them.
  'sense.reminders.read': 'read Ty’s open reminders on this Mac: all, overdue, or due today',
  'sense.reminders.create': 'make one reminder in Reminders from a review card Ty confirms',
  'sense.spotlight.search': 'find files by name in the folders Ty chose (never their contents)',
  'sense.look': 'look at one screen or camera capture Ty asks for and confirms',
  'sense.desk.look': 'look at the desk, or at the object Ty points at, holds or hands you, while the Desk Lab is on',
  'desk.highlight': 'point out one numbered object on the desk by saying its number, while the Desk Lab is on',
  'projects.files.list': 'list the files saved in a LocAI Project',
  // v6.8.7.4 D2 (audit T10): "read only; nothing is clicked or sent" and "never pays, sends, posts, deletes or signs in" are
  // enforced by code (web capabilities are effect `read`; browser/commitRules.ts classifyStep refuses every commit step).
  'browser.open': 'open a public web page Ty names in LocAI Browser, a window Ty can watch',
  'web.search': 'search the web in LocAI Browser when asked or when a question needs current information, answering from the pages read, with their sources',
  'web.fetch': 'read up to three web pages in LocAI Browser to answer a question, citing them',
  'browser.act': 'type and press on one web page in LocAI Browser for a task, after Ty says yes once for that task and site',
  'nav.open': 'open LocAI destinations (Projects, Gallery, Hub and others) when asked',
  'mic.choose': 'switch TIA’s microphone when Ty names one',
  'scribe.start': 'take meeting minutes when Ty says “take minutes”',
  'minutes.notes-send': 'save text or minutes to Apple Notes through Ty’s “TAI Save to Notes” shortcut and check it landed',
  'retrieval.weather': 'look up current weather for coordinates Ty approves',
  'retrieval.locai-source': 'read LocAI’s own source code, read only, after Ty approves',
  'retrieval.governor-advice': 'give advisory model recommendations from LocAI’s evidence after Ty approves the preview',
  'memory.remember': 'remember what Ty explicitly asks TIA to remember',
  'cloud.apple-cloud': 'think harder through Apple Private Cloud Compute when Ty asks (that text leaves this Mac for Apple)',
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
    if (p) items.push(c.approval.policy === 'always-ask' ? `${p} (Ty confirms it each time)` : p);
  }
  const sc = list.filter(c => c.id.startsWith('shortcut:'));
  if (sc.length) items.push(`run Ty’s approved shortcuts (${sc.slice(0, 12).map(c => c.title).join(', ')}${sc.length > 12 ? ', …' : ''}), each as its approval says; one that sends or deletes asks every time`);
  const facts: CapabilityFact[] = items.length ? [{ id: 'lc.can', sentence: `LocAI can, under Ty’s approval rules: ${items.join('; ')}.` }] : [];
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
const SHORT_WHAT: Record<string, string> = { 'sense.calendar.read': 'reading the calendar', 'sense.calendar.create': 'adding calendar events', 'sense.reminders.read': 'reading reminders', 'sense.reminders.create': 'making reminders', 'sense.spotlight.search': 'finding files', 'sense.look': 'looking at the screen or camera',
  'minutes.notes-send': 'saving to Apple Notes', 'cloud.apple-cloud': 'Apple Cloud', 'retrieval.weather': 'weather', 'scribe.start': 'taking minutes', 'memory.remember': 'remembering things', 'projects.files.list': 'looking in Projects' };

