// ── capabilities/capabilityCard.ts (v6.9.1 session 1, Gate B) — what she can do now, and where each thing stops ──
// Cause: what she can do was said in four places (persona.ts "LocAI can, under Ty's approval rules: …", 1,900 characters; the
// tools' rule and its seven extra lines, 2,700; the tools themselves; and "not available now"), and none of them said where a
// thing stops. This is the one place: a short card, one line per domain, `- domain: what | limit: where it stops`, built from
// the declared capabilities (declared.ts, through the resolver's snapshot, which carries his Abilities switches) and from the
// tools this brain is truly offered (turn/tools.ts spineTools). Something switched off is left out of its line; a line with
// nothing left says OFF, so she says so plainly instead of guessing.
// It holds nothing that changes from turn to turn (readiness is the turn note's `lc.unavailable`), so it is part of the start
// the model on this Mac reads once and keeps (qwenResponder.ts stableStart): a switch he turns changes it, and is read once.
import type { CapabilitySnapshot } from './resolve';
import { possible } from './capabilityList';
import { offersOperation } from '../turn/spine';

/** The declared capabilities an operation of hers needs (any one of them). One with none here has no switch of its own. */
export const OPERATION_CAPABILITIES: Readonly<Record<string, readonly string[]>> = Object.freeze({
  look_up: ['web.search'], read_calendar: ['sense.calendar.read'], add_event: ['sense.calendar.create'], add_reminder: ['sense.reminders.create'],
  set_timer: ['timer.set'], time_left: ['timer.set'], cancel_timer: ['timer.cancel'], open_app: ['mac.app.open'], control_media: ['mac.media.control', 'mac.media.play'], open_in_browser: ['mac.browser.open'],
  remember: ['memory.remember'], look_camera: ['sense.look'], look_screen: ['sense.look'],
});
/** Whether the snapshot knows these and every one is switched off. One it does not hold is not off. Pure. */
const allOff = (snapshot: CapabilitySnapshot, ids: readonly string[]): boolean => {
  const known = snapshot.entries.filter(c => ids.includes(c.id));
  return known.length > 0 && known.every(c => !c.enabled);
};
/** The operations his Abilities switches turn off: not offered at all (turn/tools.ts SpineInputs.off). Pure. */
export const operationsOff = (snapshot: CapabilitySnapshot): ReadonlySet<string> =>
  new Set(Object.entries(OPERATION_CAPABILITIES).filter(([, ids]) => allOff(snapshot, ids)).map(([op]) => op));

/** One thing a line says: shown when its tool is offered (`op`) and one of its capabilities (`ids`) is on in his settings. */
interface Item { says: string; op?: string; ids?: readonly string[] }
interface Line { domain: string; items: readonly Item[]; limit: string; /** left out, not OFF, when nothing is shown: it is there only for a while */ passing?: boolean }
export const CARD_HEADER = '## Capabilities (live)';
const LINES: readonly Line[] = Object.freeze([
  { domain: 'web', items: [{ says: 'search current facts', op: 'look_up' }, { says: 'exact math', op: 'calculate' }], limit: 'answer general knowledge directly' },
  { domain: 'calendar', items: [{ says: 'read, 90 days ahead', op: 'read_calendar' }, { says: 'draft an event he reviews', op: 'add_event' }], limit: 'never invent a date' },
  { domain: 'reminders_timers', items: [{ says: 'timers, 5 seconds to 24 hours', op: 'set_timer' }, { says: 'one reminder he reviews', op: 'add_reminder' }], limit: 'nothing repeating yet' },
  { domain: 'mail', items: [{ says: 'LocAI reads him recent, unread or searched mail', ids: ['sense.mail.read', 'sense.mail.message'] }], limit: 'no sending, no deleting' },
  { domain: 'mac_hands', items: [{ says: 'apps', op: 'open_app' }, { says: 'music', op: 'control_media' }, { says: 'browser', op: 'open_in_browser' }, { says: 'read a window', op: 'read_window' }, { says: 'have a window read', op: 'private_cloud_reads_window' },
    { says: 'type', op: 'type_in_app' }, { says: 'press', op: 'press_in_app' }, { says: 'shortcuts', op: 'run_shortcut' }, { says: 'selection, tab, clipboard', op: 'desktop_context' }], limit: 'no passwords, cards or paying; sending or deleting asks him first' },
  { domain: 'memory', items: [{ says: 'keep what he asks', op: 'remember' }, { says: 'look up past talks', op: 'recall_past' }], limit: 'never kept unasked' },
  { domain: 'errand', items: [{ says: 'bookings and tasks on a site', op: 'start_errand' }], limit: 'stops for his yes and before paying' },
  { domain: 'vision', items: [{ says: 'one camera picture', op: 'look_camera' }, { says: 'one screen picture', op: 'look_screen' }], limit: 'only on his ask; nothing kept' },
  { domain: 'files', items: [{ says: 'his open document', op: 'document' }, { says: 'LocAI’s own code', op: 'locai_code' }], limit: 'changes go to a new copy', passing: true },
  { domain: 'LocAI, on his word', items: [{ says: 'minutes', ids: ['scribe.start'] }, { says: 'files by name', ids: ['sense.spotlight.search'] }, { says: 'Projects', ids: ['projects.files.list'] }, { says: 'reminders', ids: ['sense.reminders.read'] }, { says: 'contacts', ids: ['sense.contacts.read'] },
    { says: 'Notes', ids: ['minutes.notes-send'] }, { says: 'LocAI’s pages', ids: ['nav.open'] }, { says: 'web pages', ids: ['browser.open'] }, { says: 'desk', ids: ['sense.desk.look'] }, { says: 'microphone', ids: ['mic.choose'] }], limit: 'never say you did it', passing: true },
]);

/** What the card is built for: the tools this brain is offered this turn (its sight and his switches are already in them). */
export interface CapabilityCardOptions { tools: readonly unknown[]; /** A paid brain: whether it may see a source (brains/paidSight.ts paidMaySee). Absent: a brain of his own. */ maySee?: (source: 'mail') => boolean }
/** The Capability Card. The same snapshot and tools give the same text; no time, no readiness, nothing of his. Pure. */
export function buildCapabilityCard(snapshot: CapabilitySnapshot, o: CapabilityCardOptions): string {
  const on = (ids: readonly string[]) => snapshot.entries.some(c => ids.includes(c.id) && possible(c));
  const shown = (i: Item) => (!i.op || offersOperation(o.tools, i.op)) && (!i.ids || on(i.ids));
  const out = [CARD_HEADER];
  for (const l of LINES) {
    const says = l.domain === 'mail' && o.maySee && !o.maySee('mail') ? [] : l.items.filter(shown).map(i => i.says);
    if (says.length) out.push(`- ${l.domain}: ${says.join(', ')} | limit: ${l.limit}`);
    else if (!l.passing) out.push(`- ${l.domain}: OFF`);
  }
  return out.join('\n');
}
/** The fact the card stands in for: with the card in the prompt, the persona's own list of what LocAI can do is not said again. */
export const CARD_REPLACES_FACT = 'lc.can';
