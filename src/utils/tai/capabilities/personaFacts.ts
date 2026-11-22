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
import { usable, possible, unavailable } from './capabilityList';
export { fullCapabilityFacts, unavailable } from './capabilityList';

export const COMPACT_FACT_LINES = 6;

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
  // v6.8.8 Gate T (item 5). Cause (Ty's tai-mwqvf338-iqttmd: "thanks" → "Checked: preheating a cast iron pan."): the line
  // named the word it restricted ("Say something was checked only when LocAI checked it"), and Apple's small model opened
  // replies with it: U2's Cause E again. The rule is the same, said without that word; persona.ts truthfulness too.
  // v6.8.8 U2 (item 4): the same rule without quoting a word for a small model to repeat ("Confirmed." ended replies),
  // and how he speaks is the owner's setting, not something he changes.
  // v6.8.8 Gate T corrective (item 6a): where facts about Ty come from (persona.ts truthfulness says the same to Qwen).
  lines.push({ id: 'lc.truth', sentence: 'Only say LocAI looked at or did something when it did. Say things about Ty only from what he told you; if that does not answer, say you don’t know or ask him. Your voice and conversation style are Ty’s settings in TAI’s settings; never say you changed them.' });
  return lines.slice(0, COMPACT_FACT_LINES);
}
