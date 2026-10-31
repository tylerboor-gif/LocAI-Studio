// ── capabilities/personaFacts.ts (v6.8.6.2 Gate G) — what TAI may truthfully say LocAI can do, from the snapshot ───────
//
// The persona's capability facts come from the resolver snapshot (the same one the dispatcher enforces), so TAI never
// claims an ability that is switched off, not ready or refused, and never implies spending. Two renderings:
//   full     (Qwen and the other full-persona brains) one plain sentence per usable capability group, with how it is
//            approved;
//   compact  (Apple's on-device model, small context) at most 6 short lines naming groups, not every shortcut.
// Internal plumbing (recall, read-backs used only by verification, language recognition) is not a fact TAI offers.
import type { CapabilityFact, TaiCapability } from '../contracts';
import type { CapabilitySnapshot } from './resolve';
import { appleToolList } from './appleTools';

const INTERNAL = new Set(['memory.recall', 'projects.file.read', 'notes.read', 'sense.language', 'minutes.project-save', 'shortcuts.refresh', 'hub.escalate', 'sense.calendar.delete-created', 'cloud.macgpt']);
export const COMPACT_FACT_LINES = 6;

const usable = (c: TaiCapability) => c.enabled && c.readiness === 'ready' && c.approval.policy !== 'refused' && c.effect !== 'spend' && !INTERNAL.has(c.id);
const how = (c: TaiCapability) => c.approval.policy === 'always-ask' ? 'only after the owner confirms it each time'
  : c.approval.policy === 'ask' ? 'after the owner says yes' : c.effect === 'read' ? 'when it helps' : 'when the owner asks';

const PHRASE: Record<string, string> = {
  'sense.calendar.read': 'read the owner’s calendar for any days up to 90 days ahead, on this Mac',
  'sense.calendar.create': 'add an event to the owner’s calendar from a preview the owner confirms',
  'sense.spotlight.search': 'find files by name in the folders the owner chose (never their contents)',
  'sense.look': 'look at one screen or camera capture the owner asks for and confirms',
  'projects.files.list': 'list the files saved in a LocAI Project',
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

/** One sentence per usable capability (owner shortcuts grouped). For full-persona brains. */
export function fullCapabilityFacts(snapshot: CapabilitySnapshot): CapabilityFact[] {
  const list = snapshot.entries.filter(usable);
  const facts: CapabilityFact[] = [{ id: 'lc.how', sentence: 'LocAI, not you, performs actions; it follows the owner’s approval rules and checks afterwards when it can. Report what LocAI says it did: “saved”, “added”; say “confirmed” only when LocAI verified it.' }];
  for (const c of list.filter(c => !c.id.startsWith('shortcut:'))) {
    const p = PHRASE[c.id];
    if (p) facts.push({ id: `lc.${c.id}`, sentence: `LocAI can ${p}, ${how(c)}.` });
  }
  const sc = list.filter(c => c.id.startsWith('shortcut:'));
  if (sc.length) facts.push({ id: 'lc.shortcuts', sentence: `LocAI can run the owner’s approved shortcuts (${sc.slice(0, 12).map(c => c.title).join(', ')}${sc.length > 12 ? ', …' : ''}), each as its approval says; one that sends or deletes asks every time.` });
  facts.push({ id: 'lc.no-spend', sentence: 'Nothing in this build can spend money.' });
  return facts;
}

/** At most 6 short lines for Apple's on-device model: groups, not every shortcut. */
export function compactCapabilityFacts(snapshot: CapabilitySnapshot): CapabilityFact[] {
  const list = snapshot.entries.filter(usable);
  // The same tools, in the same order, as Apple's session declares (appleTools.ts).
  const tools = [...appleToolList(snapshot).byName.values()].map(id => list.find(c => c.id === id)).filter((c): c is TaiCapability => !!c);
  const lines: CapabilityFact[] = [];
  const short: Record<string, string> = { 'sense.calendar.read': 'the calendar', 'sense.spotlight.search': 'files by name', 'projects.files.list': 'LocAI Projects' };
  if (tools.length) lines.push({ id: 'lc.tools', sentence: `Your tools look things up (${tools.map(c => short[c.id] ?? c.title).slice(0, 5).join(', ')}); they only read.` });
  const makes = list.filter(c => c.effect === 'create' && ['sense.calendar.create', 'minutes.notes-send', 'scribe.start'].includes(c.id));
  if (makes.length) lines.push({ id: 'lc.creates', sentence: `On request LocAI can ${makes.map(c => c.id === 'sense.calendar.create' ? 'add events' : c.id === 'minutes.notes-send' ? 'save to Notes' : 'take minutes').join(', ')}.` });
  if (list.some(c => c.id.startsWith('shortcut:'))) lines.push({ id: 'lc.shortcuts', sentence: 'It runs approved shortcuts.' });
  lines.push({ id: 'lc.truth', sentence: 'Say “confirmed” only when LocAI verified it. Nothing here can spend money.' });
  return lines.slice(0, COMPACT_FACT_LINES);
}
