// ── capabilities/declared.ts (v6.8.6.2 Gate A) — TAI's code-declared capabilities ─────────────────────────────────────
//
// One record per thing TAI can do that LocAI's own code provides. These records describe ACTIONS only. They hold no
// model facts and no prices: a cloud lane's facts are a reference into brains/manifests.ts, a native sense's readiness
// comes live from its broker manifest, and its consent from the launcher's ledger. The resolver (resolve.ts) turns each
// record into a TaiCapability with readiness, approval and switch state filled in. Owner shortcuts are added there
// from the shortcut approvals (and, from Gate C, their tool cards).
import type { DuplicateKeySpec, TaiCapability, VerificationSpec } from '../contracts';

export type ReadinessSource =
  | { kind: 'always' }
  | { kind: 'native'; app: 'senses' | 'voice' | 'browser'; module: string; permissionKey?: string }
  | { kind: 'reserved-shortcut'; name: string }
  | { kind: 'lane'; lane: 'apple-cloud' | 'macgpt' }
  | { kind: 'host'; check: 'navigator' | 'hub' }
  | { kind: 'not-in-this-build'; reason: string };

export type ConsentSource =
  | { kind: 'none-needed' }
  | { kind: 'ledger'; id: string; needsScopes?: boolean; card?: string }
  | { kind: 'card'; card: string }
  | { kind: 'cloud-pref'; key: 'appleCloud' }
  | { kind: 'owner-phrase' };

export interface DeclaredCapability extends Omit<TaiCapability, 'readiness' | 'readinessReason' | 'approval' | 'enabled' | 'sources'> {
  readinessFrom: ReadinessSource;
  consentFrom: ConsentSource;
  /** create: the default when the owner has not chosen (the v6.8.6.1 behavior, so migration keeps parity). */
  defaultChoice?: 'free' | 'ask';
  /** Where the owner's on/off switch lives (§4.2.1). */
  switchFrom: 'capability' | 'cloud-pref' | 'not-switchable';
  /** v6.8.7.5 Gate 8: a switchable capability that is off until the owner turns it on (the Hub). */
  defaultOff?: boolean;
}

/** v6.8.7.5 Gate 8: the one capability that may spend, and only inside the owner's limits. */
export const HUB_CAPABILITY_ID = 'hub.escalate';

const DAY = 86400000;
const code = { declaredBy: 'code' as const, version: '6.8.6.2' };

export const CALENDAR_RANGE_MAX_DAYS = 90;

const calendarCreateVerify: VerificationSpec = {
  postcheck: { capabilityId: 'sense.calendar.read', expect: { kind: 'all', of: [
    { kind: 'text-match', field: 'events[].title', expectedArg: 'title', mode: 'normalized' },
    { kind: 'time-window', field: 'events[].start', startArg: 'start', toleranceMs: 60000 },
  ] }, retry: { afterMs: 3000, times: 2 } },
  channel: 'independent',
};
const notesVerify: VerificationSpec = {
  postcheck: { capabilityId: 'notes.read', expect: { kind: 'text-match', field: 'text', expectedArg: 'body', mode: 'contains' }, retry: { afterMs: 4000, times: 2 } },
  channel: 'independent',
};
const projectSaveVerify: VerificationSpec = {
  postcheck: { capabilityId: 'projects.file.read', expect: { kind: 'text-match', field: 'text', expectedArg: 'text', mode: 'exact' } },
  channel: 'independent',
};
const titleStart: DuplicateKeySpec = { fields: ['title', 'start'], windowMs: DAY, normalize: 'casefold-trim' };
// v6.8.8.6 B3: a made reminder is read back by its own id (LocAI Senses reads only reminders it made).
const reminderCreateVerify: VerificationSpec = {
  postcheck: { capabilityId: 'sense.reminders.created-status', expect: { kind: 'all', of: [
    { kind: 'text-match', field: 'items[].reminderId', expectedArg: 'reminderId', mode: 'exact' },
    { kind: 'text-match', field: 'items[].title', expectedArg: 'title', mode: 'normalized' },
  ] }, retry: { afterMs: 2000, times: 1 } },
  channel: 'independent',
};
const titleDue: DuplicateKeySpec = { fields: ['title', 'due'], windowMs: DAY, normalize: 'casefold-trim' };

export const DECLARED_CAPABILITIES: readonly DeclaredCapability[] = Object.freeze([
  // ── host rules (deterministic, the model never runs them) ──
  { id: 'nav.open', title: 'Open a LocAI destination', description: 'Opens Projects, Gallery, Hub or another LocAI destination when Ty asks.', method: 'host-rule',
    binding: { handler: 'nav.open' }, inputs: { type: 'object', fields: [{ name: 'destination', kind: 'string', required: true, description: 'Destination id.' }] }, outputs: { type: 'text', maxChars: 200 },
    effect: 'read', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: false, verification: null, provenance: code,
    readinessFrom: { kind: 'host', check: 'navigator' }, consentFrom: { kind: 'owner-phrase' }, switchFrom: 'capability' },
  { id: 'mic.choose', title: 'Choose TIA’s microphone', description: 'Uses the microphone Ty names from the next time the mic starts. The Mac’s own input setting is not changed.', method: 'host-rule',
    binding: { handler: 'mic.choose' }, inputs: { type: 'object', fields: [{ name: 'uid', kind: 'string', required: false, description: 'Input uid, or empty for the system default.' }] }, outputs: { type: 'text', maxChars: 300 },
    effect: 'configure', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: false, verification: null, undo: { kind: 'manual', instructions: 'Say “use the default mic”.' }, provenance: code,
    readinessFrom: { kind: 'always' }, consentFrom: { kind: 'owner-phrase' }, switchFrom: 'capability' },
  { id: 'shortcuts.refresh', title: 'Check for new shortcuts', description: 'Lists the shortcuts in your TAI folder. New ones start unapproved.', method: 'host-rule',
    binding: { app: 'senses', module: 'shortcuts', op: 'list', handler: 'shortcuts.refresh' }, inputs: { type: 'none' }, outputs: { type: 'text', maxChars: 600 },
    effect: 'read', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: false, verification: null, provenance: code,
    readinessFrom: { kind: 'native', app: 'senses', module: 'shortcuts' }, consentFrom: { kind: 'owner-phrase' }, switchFrom: 'not-switchable' },
  // ── scribe and minutes (v6.8.6.1) ──
  { id: 'scribe.start', title: 'Take minutes', description: 'Starts scribe mode: TIA listens without talking until Ty says “that’s a wrap”.', method: 'host-rule',
    binding: { handler: 'scribe.start' }, inputs: { type: 'object', fields: [{ name: 'title', kind: 'string', required: false, description: 'Meeting title.', maxChars: 120 }] }, outputs: { type: 'text', maxChars: 300 },
    effect: 'create', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: false, verification: null, undo: { kind: 'manual', instructions: 'Say “cancel minutes”, then “yes, discard”.' }, provenance: code,
    readinessFrom: { kind: 'always' }, consentFrom: { kind: 'owner-phrase' }, defaultChoice: 'free', switchFrom: 'capability' },
  { id: 'minutes.project-save', title: 'Save minutes to a Project', description: 'Saves the meeting’s minutes as a Markdown file in a LocAI Project.', method: 'host-rule',
    binding: { handler: 'minutes.project-save' }, inputs: { type: 'object', fields: [{ name: 'project', kind: 'string', required: true, description: 'Project name.' }] }, outputs: { type: 'object', fields: [{ name: 'fileId', kind: 'string', required: true, description: 'Project file id.' }] },
    effect: 'create', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: false, verification: projectSaveVerify, undo: { kind: 'manual', instructions: 'Remove the file from the Project.' }, provenance: code,
    readinessFrom: { kind: 'always' }, consentFrom: { kind: 'owner-phrase' }, defaultChoice: 'free', switchFrom: 'not-switchable' },
  /* v6.8.8.2 E3: TIA saves a Markdown file into the one folder Ty approved (standing consent `save-folder`, scoped to it).
     Only .md, never over an existing file (the launcher picks a free name). */
  { id: 'files.save-folder', title: 'Save to your folder', description: 'Saves a Markdown file TIA wrote (a conversation, notes, a plan) into the folder you chose, never over an existing file.', method: 'host-rule',
    binding: { handler: 'files.save-folder' }, inputs: { type: 'object', fields: [{ name: 'name', kind: 'string', required: true, description: 'File name.' }] }, outputs: { type: 'object', fields: [{ name: 'path', kind: 'string', required: true, description: 'Where it was saved.' }] },
    effect: 'create', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: false, verification: null, undo: { kind: 'manual', instructions: 'Delete the file from the folder.' }, provenance: code,
    readinessFrom: { kind: 'always' }, consentFrom: { kind: 'ledger', id: 'save-folder', needsScopes: true }, defaultChoice: 'free', switchFrom: 'not-switchable' },
  /* v6.8.8.9 s3 (D1.5): her document tool reads and makes copies of his documents only in the folders he chose here (standing
     consent `documents-write`, scoped to them; scripts/locai-doc-service.mjs): a new copy beside the original, never over a file. */
  { id: 'files.documents', title: 'Your documents', description: 'Reads and makes copies of Word, PowerPoint, Excel, Markdown and text files in the folders you choose: a new copy beside the original ("Name v2"), never over a file.', method: 'host-rule',
    binding: { handler: 'files.documents' }, inputs: { type: 'object', fields: [{ name: 'path', kind: 'string', required: true, description: 'The document.' }] }, outputs: { type: 'object', fields: [{ name: 'path', kind: 'string', required: true, description: 'Where the copy was saved.' }] },
    effect: 'create', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: false, verification: null, undo: { kind: 'manual', instructions: 'Delete the copy; the original was never changed.' }, provenance: code,
    readinessFrom: { kind: 'always' }, consentFrom: { kind: 'ledger', id: 'documents-write', needsScopes: true }, defaultChoice: 'free', switchFrom: 'not-switchable' },
  { id: 'minutes.notes-send', title: 'Save to Apple Notes', description: 'Copies text into Apple Notes through your “TAI Save to Notes” shortcut.', method: 'shortcut',
    binding: { app: 'senses', module: 'shortcuts', op: 'run', shortcutName: 'TAI Save to Notes', handler: 'minutes.notes-send' }, inputs: { type: 'text', maxChars: 24000 }, outputs: { type: 'unknown', note: 'The shortcut decides.' },
    effect: 'create', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: false, verification: notesVerify,
    duplicateKey: { fields: ['body'], windowMs: 10 * 60000, normalize: 'casefold-trim' }, undo: { kind: 'manual', instructions: 'Delete the note in Notes.' }, provenance: code,
    readinessFrom: { kind: 'reserved-shortcut', name: 'TAI Save to Notes' }, consentFrom: { kind: 'owner-phrase' }, defaultChoice: 'free', switchFrom: 'capability' },
  { id: 'notes.read', title: 'Read a note', description: 'Reads the newest Apple Note whose title matches, through your “TAI Read Note” shortcut.', method: 'shortcut',
    binding: { app: 'senses', module: 'shortcuts', op: 'run', shortcutName: 'TAI Read Note', handler: 'notes.read' }, inputs: { type: 'object', fields: [{ name: 'title', kind: 'string', required: true, description: 'Words in the note’s title.', maxChars: 200 }] }, outputs: { type: 'text', maxChars: 24000 },
    effect: 'read', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: false, verification: null, provenance: code,
    readinessFrom: { kind: 'reserved-shortcut', name: 'TAI Read Note' }, consentFrom: { kind: 'none-needed' }, switchFrom: 'not-switchable' },
  { id: 'projects.file.read', title: 'Read a Project file', description: 'Reads one file back from a LocAI Project.', method: 'host-rule',
    binding: { handler: 'projects.file.read' }, inputs: { type: 'object', fields: [{ name: 'fileId', kind: 'string', required: true, description: 'Project file id.' }] }, outputs: { type: 'text', maxChars: 200000 },
    effect: 'read', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: false, verification: null, provenance: code,
    readinessFrom: { kind: 'always' }, consentFrom: { kind: 'none-needed' }, switchFrom: 'not-switchable' },
  { id: 'projects.files.list', title: 'Look in a Project', description: 'Lists the files saved in one of your LocAI Projects, newest first (names and dates).', method: 'host-rule',
    binding: { handler: 'projects.files.list' }, inputs: { type: 'object', fields: [{ name: 'project', kind: 'string', required: true, description: 'The project name, for example Meetings.', maxChars: 120 }] }, outputs: { type: 'text', maxChars: 1500 },
    effect: 'read', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: true, verification: null, provenance: code,
    readinessFrom: { kind: 'always' }, consentFrom: { kind: 'none-needed' }, switchFrom: 'capability' },
  // ── native senses (LocAI Senses.app) ──
  { id: 'sense.calendar.read', title: 'Read your calendar', description: 'Reads your calendar events between two dates (up to 90 days), on this Mac.', method: 'native-sense',
    binding: { app: 'senses', module: 'calendar', op: 'upcoming', handler: 'sense.calendar.read' },
    inputs: { type: 'object', fields: [{ name: 'start', kind: 'date', required: false, description: 'First day, YYYY-MM-DD. Default today.' }, { name: 'end', kind: 'date', required: false, description: 'Last day, YYYY-MM-DD. Default 7 days after the start.' }] },
    outputs: { type: 'text', maxChars: 1500 }, effect: 'read', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: true, verification: null, provenance: code,
    readinessFrom: { kind: 'native', app: 'senses', module: 'calendar', permissionKey: 'calendar' }, consentFrom: { kind: 'ledger', id: 'calendar-read' }, switchFrom: 'capability' },
  { id: 'sense.calendar.create', title: 'Add a calendar event', description: 'Adds one event after you confirm its preview card, or, set to On her own, with no card: its title, day and time still come from your words and she reads it back.', method: 'native-sense',
    binding: { app: 'senses', module: 'calendar', op: 'create', handler: 'sense.calendar.create' },
    inputs: { type: 'object', fields: [{ name: 'title', kind: 'string', required: true, description: 'Event title.', maxChars: 200 }, { name: 'start', kind: 'date', required: true, description: 'Start, ISO 8601.' }, { name: 'end', kind: 'date', required: true, description: 'End, ISO 8601.' }] },
    outputs: { type: 'object', fields: [{ name: 'eventId', kind: 'string', required: false, description: 'The created event.' }] }, effect: 'create', residency: 'this-mac', egress: null, cost: { basis: 'free' },
    modelCallable: false, verification: calendarCreateVerify, duplicateKey: titleStart, undo: { kind: 'capability', capabilityId: 'sense.calendar.delete-created' }, provenance: code,
    readinessFrom: { kind: 'native', app: 'senses', module: 'calendar', permissionKey: 'calendar' }, consentFrom: { kind: 'card', card: 'the calendar preview card (per-use grant bound to the previewed fields)' }, defaultChoice: 'ask', switchFrom: 'capability' },
  { id: 'sense.calendar.delete-created', title: 'Delete an event TIA added', description: 'Deletes one event that TIA created, after you confirm.', method: 'native-sense',
    binding: { app: 'senses', module: 'calendar', op: 'deleteCreated', handler: 'sense.calendar.delete-created' }, inputs: { type: 'object', fields: [{ name: 'eventId', kind: 'string', required: true, description: 'An event TIA created.' }] }, outputs: { type: 'none' },
    effect: 'delete', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: false, verification: null, provenance: code,
    readinessFrom: { kind: 'native', app: 'senses', module: 'calendar', permissionKey: 'calendar' }, consentFrom: { kind: 'card', card: 'a per-use grant bound to that event' }, switchFrom: 'not-switchable' },
  { id: 'sense.spotlight.search', title: 'Find files', description: 'Finds files by name in the folders you chose (names and details only; contents are never read).', method: 'native-sense',
    binding: { app: 'senses', module: 'spotlight', op: 'search', handler: 'sense.spotlight.search' }, inputs: { type: 'object', fields: [{ name: 'query', kind: 'string', required: true, description: 'Words in the file name.', maxChars: 100 }] }, outputs: { type: 'text', maxChars: 1500 },
    effect: 'read', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: true, verification: null, provenance: code,
    readinessFrom: { kind: 'native', app: 'senses', module: 'spotlight' }, consentFrom: { kind: 'ledger', id: 'spotlight', needsScopes: true }, switchFrom: 'capability' },
  // v6.8.6.4 Gate 7: the first readers, read only (nothing is created, completed, sent, moved, marked or deleted).
  { id: 'sense.reminders.read', title: 'Read your reminders', description: 'Reads your open reminders on this Mac: everything, what is overdue, or what is due today. All lists unless Ty left some out.', method: 'native-sense',
    binding: { app: 'senses', module: 'reminders', op: 'read', handler: 'sense.reminders.read' },
    inputs: { type: 'object', fields: [{ name: 'scope', kind: 'enum', required: false, description: 'all, overdue or today. Default all.', choices: ['all', 'overdue', 'today'] }] },
    outputs: { type: 'text', maxChars: 1500 }, effect: 'read', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: true, verification: null, provenance: code,
    readinessFrom: { kind: 'native', app: 'senses', module: 'reminders', permissionKey: 'reminders' }, consentFrom: { kind: 'ledger', id: 'reminders-read' }, switchFrom: 'capability' },
  // v6.8.8.6 session 2 (Gate B3): one reminder Ty confirmed on a review card, read back by its id. Nothing else is written.
  { id: 'sense.reminders.create', title: 'Make a reminder', description: 'Makes one reminder in Reminders after you confirm its review card (title, list, due time), or, set to On her own, with no card: its words still come from yours and she reads it back.', method: 'native-sense',
    binding: { app: 'senses', module: 'reminders', op: 'create', handler: 'sense.reminders.create' },
    inputs: { type: 'object', fields: [{ name: 'title', kind: 'string', required: true, description: 'What the reminder says.', maxChars: 200 }, { name: 'listId', kind: 'string', required: false, description: 'The list; empty means the default list.', maxChars: 200 },
      { name: 'due', kind: 'string', required: false, description: 'Due time, ISO 8601; empty for none.', maxChars: 40 }, { name: 'allDay', kind: 'boolean', required: false, description: 'A due day without a time.' }] },
    outputs: { type: 'object', fields: [{ name: 'reminderId', kind: 'string', required: false, description: 'The made reminder.' }] }, effect: 'create', residency: 'this-mac', egress: null, cost: { basis: 'free' },
    modelCallable: false, verification: reminderCreateVerify, duplicateKey: titleDue, provenance: code,
    readinessFrom: { kind: 'native', app: 'senses', module: 'reminders', permissionKey: 'reminders' }, consentFrom: { kind: 'card', card: 'the reminder review card (per-use grant bound to the reviewed fields)' }, defaultChoice: 'ask', switchFrom: 'capability' },
  { id: 'sense.reminders.created-status', title: 'Check a reminder TIA made', description: 'Reads back, by id, a reminder TIA made (no other reminder).', method: 'native-sense',
    binding: { app: 'senses', module: 'reminders', op: 'createdStatus', handler: 'sense.reminders.created-status' },
    inputs: { type: 'object', fields: [{ name: 'reminderIds', kind: 'string', required: true, description: 'Ids of reminders TIA made (a list).' }] }, outputs: { type: 'object', fields: [{ name: 'items', kind: 'string', required: true, description: 'Those that exist (a list).' }] },
    effect: 'read', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: false, verification: null, provenance: code,
    readinessFrom: { kind: 'native', app: 'senses', module: 'reminders', permissionKey: 'reminders' }, consentFrom: { kind: 'none-needed' }, switchFrom: 'not-switchable' },
  // v6.8.6.6 Gate 4a: contacts, read only, by stable identifier; the host reads them (not a model tool).
  { id: 'sense.contacts.read', title: 'Read your contacts', description: 'Finds the person you asked about in Contacts on this Mac: phone numbers, emails and birthday. Read only; two people with the same name are never merged.', method: 'native-sense',
    binding: { app: 'senses', module: 'contacts', op: 'search', handler: 'sense.contacts.read' },
    inputs: { type: 'object', fields: [{ name: 'query', kind: 'string', required: true, description: 'The name asked about.', maxChars: 80 }] },
    outputs: { type: 'text', maxChars: 1500 }, effect: 'read', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: false, verification: null, provenance: code,
    readinessFrom: { kind: 'native', app: 'senses', module: 'contacts', permissionKey: 'contacts' }, consentFrom: { kind: 'ledger', id: 'contacts-read' }, switchFrom: 'capability' },
  // v6.8.8.10 s2 (Gate A): the Desktop Bridge, read only, each off until he turns it on; read only when a turn asks
  // (senses/desktopBridge.ts, the `desktop_context` tool), never in the background.
  { id: 'sense.desktop.finder', title: 'See your Finder selection', description: 'When you ask about "these files", the names and places of what you selected in Finder. Never their contents.', method: 'native-sense',
    binding: { app: 'senses', module: 'desktopBridge', op: 'finderSelection', handler: 'sense.desktop.finder' },
    inputs: { type: 'object', fields: [] }, outputs: { type: 'text', maxChars: 4000 }, effect: 'read', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: false, verification: null, provenance: code,
    readinessFrom: { kind: 'native', app: 'senses', module: 'desktopBridge' }, consentFrom: { kind: 'ledger', id: 'desktop-finder' }, switchFrom: 'capability', /** off until he turns it on, whatever the ledger says */ defaultOff: true },
  { id: 'sense.desktop.browser', title: 'See your active browser tab address', description: 'When you ask about "this page", the address and title of the tab in front in Chrome or Safari. Never the page itself, never a private window, never an app you said she never touches.', method: 'native-sense',
    binding: { app: 'senses', module: 'desktopBridge', op: 'browserTab', handler: 'sense.desktop.browser' },
    inputs: { type: 'object', fields: [] }, outputs: { type: 'text', maxChars: 2400 }, effect: 'read', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: false, verification: null, provenance: code,
    readinessFrom: { kind: 'native', app: 'senses', module: 'desktopBridge' }, consentFrom: { kind: 'ledger', id: 'desktop-browser' }, switchFrom: 'capability', /** off until he turns it on, whatever the ledger says */ defaultOff: true },
  { id: 'sense.desktop.clipboard', title: 'Read your clipboard when you ask', description: 'When you ask about "what I just copied", the text on the clipboard, once. Never read in the background; a card number, a code or a password is never read.', method: 'native-sense',
    binding: { app: 'senses', module: 'desktopBridge', op: 'clipboard', handler: 'sense.desktop.clipboard' },
    inputs: { type: 'object', fields: [] }, outputs: { type: 'text', maxChars: 4000 }, effect: 'read', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: false, verification: null, provenance: code,
    readinessFrom: { kind: 'native', app: 'senses', module: 'desktopBridge' }, consentFrom: { kind: 'ledger', id: 'desktop-clipboard' }, switchFrom: 'capability', /** off until he turns it on, whatever the ledger says */ defaultOff: true },
  { id: 'sense.mail.read', title: 'Read your Mail', description: 'Recent or unread messages, or a search by sender or subject, in the Mail accounts Ty switched on (sender, subject and date only).', method: 'native-sense',
    binding: { app: 'senses', module: 'mail', op: 'list', handler: 'sense.mail.read' },
    inputs: { type: 'object', fields: [{ name: 'mode', kind: 'enum', required: false, description: 'recent, unread or search.', choices: ['recent', 'unread', 'search'] }, { name: 'sender', kind: 'string', required: false, description: 'Words in the sender.', maxChars: 80 }, { name: 'subject', kind: 'string', required: false, description: 'Words in the subject.', maxChars: 80 }, { name: 'kind', kind: 'enum', required: false, description: 'Read only this account kind (icloud or gmail), when Ty asked about one.', choices: ['icloud', 'gmail'] }, { name: 'since', kind: 'string', required: false, description: 'Only messages received at or after this ISO time (a date-scoped read such as today).', maxChars: 40 }, { name: 'until', kind: 'string', required: false, description: 'Only messages received at or before this ISO time.', maxChars: 40 }, { name: 'sinceByAccount', kind: 'string', required: false, description: 'The heartbeat\'s own marker per account (acct:<id>@<ISO time>, comma separated): each account is counted since its own marker.', maxChars: 1800 }] },
    // Mail is never a model tool in this build: message text is untrusted data (Gate 7), so only the host reads it.
    outputs: { type: 'text', maxChars: 1500 }, effect: 'read', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: false, verification: null, provenance: code,
    readinessFrom: { kind: 'native', app: 'senses', module: 'mail' }, consentFrom: { kind: 'ledger', id: 'mail-read' }, switchFrom: 'capability' },
  { id: 'sense.mail.message', title: 'Preview one email', description: 'Reads one message you asked about and quotes its opening as data; it never acts on what the message says.', method: 'native-sense',
    binding: { app: 'senses', module: 'mail', op: 'message', handler: 'sense.mail.message' },
    inputs: { type: 'object', fields: [{ name: 'ref', kind: 'string', required: true, description: 'A message from a mail read.', maxChars: 80 }] },
    outputs: { type: 'text', maxChars: 600 }, effect: 'read', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: false, verification: null, provenance: code,
    readinessFrom: { kind: 'native', app: 'senses', module: 'mail' }, consentFrom: { kind: 'ledger', id: 'mail-read' }, switchFrom: 'not-switchable' },
  /* v6.8.8.7 s4 (Gate H1, H2): her hands on the Mac. Each runs through this dispatcher (mac/commands.ts), whether the
     on-device command read or the deep brain's tool asked; "Asks first" or "On her own" is Ty's pill. v6.8.8.8 s3 (C4):
     On her own by default for opening an app, media control, playing something named and a page or a search. */
  { id: 'mac.app.open', title: 'Open an app', description: 'Opens an app on this Mac by its name when you ask. She never quits, hides or closes one.', method: 'native-sense',
    binding: { app: 'senses', module: 'apps', op: 'open', handler: 'mac.app.open' },
    inputs: { type: 'object', fields: [{ name: 'name', kind: 'string', required: true, description: 'The app’s name, as it shows in Applications.', maxChars: 80 }] },
    outputs: { type: 'text', maxChars: 200 }, effect: 'create', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: false, verification: null, provenance: code,
    readinessFrom: { kind: 'native', app: 'senses', module: 'apps' }, consentFrom: { kind: 'none-needed' }, defaultChoice: 'free', switchFrom: 'capability' },
  { id: 'mac.media.control', title: 'Play and pause music or video', description: 'Play, pause, next and previous in Music, TV or Spotify when you ask; nothing else in those apps. macOS asks you once per app.', method: 'native-sense',
    binding: { app: 'senses', module: 'media', op: 'control', handler: 'mac.media.control' },
    inputs: { type: 'object', fields: [{ name: 'app', kind: 'enum', required: true, description: 'Which app.', choices: ['music', 'tv', 'spotify'] }, { name: 'action', kind: 'enum', required: true, description: 'What to press.', choices: ['play', 'pause', 'next', 'previous'] }] },
    outputs: { type: 'text', maxChars: 200 }, effect: 'create', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: false, verification: null, provenance: code,
    readinessFrom: { kind: 'native', app: 'senses', module: 'media' }, consentFrom: { kind: 'none-needed' }, defaultChoice: 'free', switchFrom: 'capability' },
  /* v6.8.8.8 s3 (Gate C2): play something he names, in Music from his library (Music's own scripting), else Music's search
     for it; Spotify: its search. She never says it is playing unless it is. (C3): a page or a search in his browser, http
     or https only. (C4, Ty 12-09: "I don't know if I need that for turning on a song or googling something"): opening an
     app, media control, playing something named and a page or a search run On her own by default; a pill he set stands.
     v6.8.8.13 s1 (Gate 0.3): a page or a search in his browser sends his words out from there (`egress`), so with Zero-egress on it
     does not run (dispatch.ts); it was declared as sending nothing. A play runs from his Music library and looks nothing up then
     (mac/commands.ts). */
  { id: 'mac.media.play', title: 'Play something you name', description: 'Plays a song, album, artist or playlist you name from your Music library; if it is not there, or in Spotify, she opens the app\u2019s search for it and says so. With Zero-egress on, your library only.', method: 'native-sense',
    binding: { app: 'senses', module: 'media', op: 'play', handler: 'mac.media.play' },
    inputs: { type: 'object', fields: [{ name: 'app', kind: 'enum', required: true, description: 'Which app.', choices: ['music', 'spotify'] }, { name: 'what', kind: 'string', required: true, description: 'What you named, as you said it.', maxChars: 120 }, { name: 'kind', kind: 'enum', required: true, description: 'What it is.', choices: ['artist', 'album', 'song', 'playlist', 'unsure'] }] },
    outputs: { type: 'text', maxChars: 200 }, effect: 'create', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: false, verification: null, provenance: code,
    readinessFrom: { kind: 'native', app: 'senses', module: 'media' }, consentFrom: { kind: 'none-needed' }, defaultChoice: 'free', switchFrom: 'capability' },
  { id: 'mac.browser.open', title: 'Open a page or a search', description: 'Opens a web page or a search in your default browser, or the one you name, when you ask. Web addresses only; she does not read the page back.', method: 'native-sense',
    binding: { app: 'senses', module: 'apps', op: 'openURL', handler: 'mac.browser.open' },
    inputs: { type: 'object', fields: [{ name: 'url', kind: 'string', required: true, description: 'The http or https address to open.', maxChars: 2000 }, { name: 'browser', kind: 'string', required: false, description: 'The browser you named.', maxChars: 80 }] },
    outputs: { type: 'text', maxChars: 200 }, effect: 'create', residency: 'this-mac', egress: 'The address, or your search words, go to that site in your browser.', cost: { basis: 'free' }, modelCallable: false, verification: null, provenance: code,
    readinessFrom: { kind: 'native', app: 'senses', module: 'apps' }, consentFrom: { kind: 'none-needed' }, defaultChoice: 'free', switchFrom: 'capability' },
  /* v6.8.8.7 s4 (Gate C1): his timers, held by the launcher; LocAI's own (configure: free, no Activity row). */
  { id: 'timer.set', title: 'Set a timer', description: 'Sets a timer when you ask (up to five at once); at zero she rings and says so, and a notification shows if LocAI is closed.', method: 'host-rule',
    binding: { handler: 'timer.set' }, inputs: { type: 'object', fields: [{ name: 'seconds', kind: 'number', required: true, description: 'How long, in seconds (5 to 86,400); v6.8.8.8 s3 (C1): said back in the unit you used.' }, { name: 'label', kind: 'string', required: false, description: 'What it is for.', maxChars: 40 }] },
    outputs: { type: 'text', maxChars: 200 }, effect: 'configure', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: false, verification: null, provenance: code,
    readinessFrom: { kind: 'always' }, consentFrom: { kind: 'none-needed' }, switchFrom: 'capability' },
  { id: 'timer.cancel', title: 'Cancel a timer', description: 'Cancels a running timer when you ask.', method: 'host-rule',
    binding: { handler: 'timer.cancel' }, inputs: { type: 'object', fields: [{ name: 'label', kind: 'string', required: false, description: 'Which one, by what it is for.', maxChars: 40 }] },
    outputs: { type: 'text', maxChars: 200 }, effect: 'configure', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: false, verification: null, provenance: code,
    readinessFrom: { kind: 'always' }, consentFrom: { kind: 'none-needed' }, switchFrom: 'not-switchable' },
  { id: 'sense.look', title: 'Look at your screen or camera', description: 'One capture you asked for and confirmed, read on this Mac and discarded after TIA answers.', method: 'native-sense',
    binding: { app: 'senses', module: 'imageSource', op: 'look', handler: 'sense.look' }, inputs: { type: 'object', fields: [{ name: 'source', kind: 'enum', required: true, description: 'screen or camera', choices: ['screen', 'camera'] }] }, outputs: { type: 'file', mime: 'image/jpeg' },
    effect: 'read', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: false, verification: null, provenance: code,
    readinessFrom: { kind: 'native', app: 'senses', module: 'imageSource' }, consentFrom: { kind: 'card', card: 'the look confirmation (asked every time)' }, switchFrom: 'capability' },
  // v6.8.7.3 Desk Lab rework (D11): while the Desk Lab runs and the owner's switch is on. Taken by LocAI for the owner's
  // turn (senses/deskLook.ts), never by a model's own call; the picture reaches only the on-device model that sees.
  { id: 'sense.desk.look', title: 'Look at your desk', description: 'While the Desk Lab is on: one picture of the desk, or of one object on it, when you ask about it or hand it to TIA. Read on this Mac and discarded after TIA answers.', method: 'native-sense',
    binding: { app: 'senses', module: 'handPose', op: 'desk', handler: 'sense.desk.look' }, inputs: { type: 'object', fields: [{ name: 'kind', kind: 'enum', required: true, description: 'one object or the whole desk', choices: ['object', 'desk'] }] }, outputs: { type: 'file', mime: 'image/png' },
    effect: 'read', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: false, verification: null, provenance: code,
    readinessFrom: { kind: 'native', app: 'senses', module: 'handPose' }, consentFrom: { kind: 'card', card: 'the Desk Lab’s switch “Let TIA see the desk while the Desk Lab is on”' }, switchFrom: 'not-switchable' },
  { id: 'desk.highlight', title: 'Point out an object on your desk', description: 'While the Desk Lab is on: TIA outlines one numbered object on the camera picture. Nothing on your Mac changes.', method: 'host-rule',
    binding: { handler: 'desk.highlight' }, inputs: { type: 'object', fields: [{ name: 'number', kind: 'string', required: true, description: 'The object’s number tag.', maxChars: 2 }] }, outputs: { type: 'text', maxChars: 80 },
    effect: 'read', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: false, verification: null, provenance: code,
    readinessFrom: { kind: 'always' }, consentFrom: { kind: 'none-needed' }, switchFrom: 'not-switchable' },
  { id: 'sense.language', title: 'Recognise language and names', description: 'Recognises language and names in text TIA already has (memory and routing).', method: 'native-sense',
    binding: { app: 'senses', module: 'language', op: 'entities', handler: 'sense.language' }, inputs: { type: 'text', maxChars: 4000 }, outputs: { type: 'unknown', note: 'Used inside memory and routing.' },
    effect: 'read', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: false, verification: null, provenance: code,
    readinessFrom: { kind: 'native', app: 'senses', module: 'language' }, consentFrom: { kind: 'ledger', id: 'language' }, switchFrom: 'not-switchable' },
  // ── the Qwen conductor's app-directed retrieval (each keeps its approval card) ──
  { id: 'retrieval.weather', title: 'Current weather', description: 'Current conditions for coordinates you approve, from a free non-commercial weather service.', method: 'conductor-retrieval',
    binding: { handler: 'retrieval.weather' }, inputs: { type: 'object', fields: [{ name: 'latitude', kind: 'number', required: true, description: 'Latitude.' }, { name: 'longitude', kind: 'number', required: true, description: 'Longitude.' }] }, outputs: { type: 'text', maxChars: 1500 },
    effect: 'read', residency: 'network-service', egress: 'The coordinates you approve go to the weather service; nothing else from this conversation.', cost: { basis: 'free', ref: 'freeWeather.ts WEATHER_DISCLOSURE' }, modelCallable: false, verification: null, provenance: code,
    readinessFrom: { kind: 'always' }, consentFrom: { kind: 'card', card: 'the weather approval card' }, switchFrom: 'capability' },
  /* v6.8.8.13 s5 (Gate A): her `locai_code` tool (senses/locaiCode.ts). Off until he turns it on. Not the read below it, which LocAI makes itself when his
     words name LocAI's source and which asks on a card every time. */
  { id: 'locai.code.read', title: "Read LocAI's source code", description: 'When you ask how LocAI works inside, she searches and reads its own source files on this Mac. Read only; never a secret, a hidden file or a package.', method: 'host-rule',
    binding: { handler: 'locai.code.read' }, inputs: { type: 'object', fields: [{ name: 'action', kind: 'enum', required: true, description: 'search, outline or read_range', choices: ['search', 'outline', 'read_range'] }, { name: 'query', kind: 'string', required: false, description: 'A symbol or keywords.', maxChars: 160 }, { name: 'path', kind: 'string', required: false, description: 'A source file.', maxChars: 240 }, { name: 'from', kind: 'number', required: false, description: 'First line.' }, { name: 'to', kind: 'number', required: false, description: 'Last line.' }] }, outputs: { type: 'text', maxChars: 6000 },
    effect: 'read', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: false, verification: null, provenance: code,
    readinessFrom: { kind: 'always' }, consentFrom: { kind: 'none-needed' }, switchFrom: 'capability', /** off until he turns it on */ defaultOff: true },
  { id: 'retrieval.locai-source', title: 'Read LocAI’s own source', description: 'Searches, lists or reads LocAI’s source code on this Mac, read only.', method: 'conductor-retrieval',
    binding: { handler: 'retrieval.locai-source' }, inputs: { type: 'object', fields: [{ name: 'tool', kind: 'enum', required: true, description: 'search, list or read', choices: ['locai_source_search', 'locai_source_list', 'locai_source_read'] }] }, outputs: { type: 'text', maxChars: 20000 },
    effect: 'read', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: false, verification: null, provenance: code,
    readinessFrom: { kind: 'always' }, consentFrom: { kind: 'card', card: 'the source-inspection approval card' }, switchFrom: 'capability' },
  // v6.8.8.9 s7 (Q2): 'retrieval.governor-advice' left the conversation (it started on a word match); Decision Lab keeps the Governor.
  // v6.8.8.9 s9 (S9, Ty 12-18): it returns as a tool the deep brain may call (capabilities/governorAdvice.ts), never a word match,
  // behind its switch under Brains & Hub, off until he turns it on, with its evidence card as before.
  { id: 'retrieval.governor-advice', title: 'Model advice from the Governor', description: 'When you ask her which model would suit a task, she may ask LocAI’s Governor. You approve its evidence first; the answer is advice only and starts nothing.', method: 'conductor-retrieval',
    binding: { handler: 'retrieval.governor-advice' }, inputs: { type: 'unknown', note: 'A frozen evidence preview.' }, outputs: { type: 'text', maxChars: 4000 },
    effect: 'read', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: false, verification: null, provenance: code,
    readinessFrom: { kind: 'always' }, consentFrom: { kind: 'card', card: 'the Governor evidence preview card' }, switchFrom: 'capability', defaultOff: true },
  // ── LocAI Browser (v6.8.7.1, Read tier): TAI's own WebKit browser. Pages load from the internet once the owner arms
  // `browser-read`; nothing is clicked, typed, sent or bought by the Read tier. The host runs it, never a model tool.
  { id: 'browser.open', title: 'Open a web page', description: 'Opens a public web page you name in LocAI Browser, TIA’s own browser window, so you can watch it load. Read only.', method: 'native-sense',
    binding: { app: 'browser', module: 'browser', op: 'open', handler: 'browser.open' }, inputs: { type: 'object', fields: [{ name: 'url', kind: 'string', required: true, description: 'An https address.', maxChars: 2000 }, { name: 'taskId', kind: 'string', required: true, description: 'The browser task.', maxChars: 100 }] }, outputs: { type: 'text', maxChars: 300 },
    effect: 'read', residency: 'network-service', egress: 'The address you ask for is loaded from the internet in LocAI Browser (no cookies kept between tasks).', cost: { basis: 'free' }, modelCallable: false, verification: null, provenance: { declaredBy: 'code', version: '6.8.7.1' },
    readinessFrom: { kind: 'always' }, consentFrom: { kind: 'ledger', id: 'browser-read' }, switchFrom: 'capability' },
  // v6.8.7.1 Gate 3 (D3): search and fetch the way a person does, in LocAI Browser. The host runs them, never a model.
  { id: 'web.search', title: 'Search the web', description: 'Searches the web in LocAI Browser (DuckDuckGo, then Brave, Bing and Google if one is blocked) and reads the results off the page. A bot check is never attempted.', method: 'native-sense',
    binding: { app: 'browser', module: 'browser', op: 'results', handler: 'web.search' }, inputs: { type: 'object', fields: [{ name: 'query', kind: 'string', required: true, description: 'Ty’s own words.', maxChars: 300 }, { name: 'taskId', kind: 'string', required: true, description: 'The browser task.', maxChars: 100 }] }, outputs: { type: 'text', maxChars: 4000 },
    effect: 'read', residency: 'network-service', egress: 'Your search words go to the search engine, in LocAI Browser (no cookies kept between tasks).', cost: { basis: 'free' }, modelCallable: false, verification: null, provenance: { declaredBy: 'code', version: '6.8.7.1' },
    readinessFrom: { kind: 'always' }, consentFrom: { kind: 'ledger', id: 'browser-read' }, switchFrom: 'capability' },
  { id: 'web.fetch', title: 'Read web pages', description: 'Reads up to three result pages in LocAI Browser (60,000 characters each). The text stays in memory for 30 minutes; Activity keeps address, title, text hash and time.', method: 'native-sense',
    binding: { app: 'browser', module: 'browser', op: 'extract', handler: 'web.fetch' }, inputs: { type: 'object', fields: [{ name: 'urls', kind: 'string', required: true, description: 'Up to three https addresses.', maxChars: 6000 }, { name: 'taskId', kind: 'string', required: true, description: 'The browser task.', maxChars: 100 }] }, outputs: { type: 'text', maxChars: 180000 },
    effect: 'read', residency: 'network-service', egress: 'The pages are loaded from the internet in LocAI Browser (no cookies kept between tasks).', cost: { basis: 'free' }, modelCallable: false, verification: null, provenance: { declaredBy: 'code', version: '6.8.7.1' },
    readinessFrom: { kind: 'always' }, consentFrom: { kind: 'ledger', id: 'browser-read' }, switchFrom: 'capability' },
  // v6.8.7.1 Gate 5 (D1): Interact tier. Types, presses or selects on a page that commits nothing, after one approval per
  // task and site. Commit steps are refused before this runs (commitRules.ts). The host runs it, never a model.
  { id: 'browser.act', title: 'Type and press on a web page', description: 'Types, presses or selects on one site in LocAI Browser for one task, after you say yes once for that task and site. Never pays, sends, posts, deletes or signs in.', method: 'native-sense',
    binding: { app: 'browser', module: 'browser', op: 'act', handler: 'browser.act' }, inputs: { type: 'object', fields: [{ name: 'kind', kind: 'enum', required: true, description: 'press, type, select or scroll', choices: ['press', 'type', 'select', 'scroll'] }, { name: 'value', kind: 'string', required: false, description: 'What to type or choose.', maxChars: 500 }] }, outputs: { type: 'text', maxChars: 300 },
    effect: 'interact', residency: 'network-service', egress: 'What TIA types goes to that site, in LocAI Browser (no cookies kept between tasks).', cost: { basis: 'free' }, modelCallable: false, verification: null, provenance: { declaredBy: 'code', version: '6.8.7.1' },
    readinessFrom: { kind: 'always' }, consentFrom: { kind: 'card', card: 'the task approval (once per task and site)' }, switchFrom: 'capability' },
  // v6.8.8 Gate A (Block A): TIA prepares a new model's packet with her free web lookup. Read only and free; a model may
  // ask for it (Ty said "prepare the packet for Astra"). It starts the look-up and returns at once; the result goes on
  // the model's card in Hub › Squad › New models. Web pages must be on (browser-read), as for any lookup.
  { id: 'prepare.model-packet', title: 'Look up a new model’s facts', description: 'Looks up a new model the Hub detected, in LocAI Browser, and fills in its facts, each with its source page. Free. Prices wait for Ty to confirm.', method: 'host-rule',
    binding: { handler: 'prepare.model-packet' }, inputs: { type: 'object', fields: [{ name: 'model', kind: 'string', required: true, description: 'The new model’s name as Ty said it, for example GPT-6.2 Astra.', maxChars: 120 }] }, outputs: { type: 'text', maxChars: 400 },
    effect: 'read', residency: 'network-service', egress: 'The model’s name and the facts being looked up go to the search engine, in LocAI Browser (no cookies kept between tasks).', cost: { basis: 'free' }, modelCallable: true, verification: null, provenance: { declaredBy: 'code', version: '6.8.8' },
    readinessFrom: { kind: 'always' }, consentFrom: { kind: 'ledger', id: 'browser-read' }, switchFrom: 'capability' },
  // ── memory ──
  { id: 'memory.recall', title: 'Recall from memory', description: 'Recalls what TIA knows about you for this turn, from TIA’s one memory on this Mac.', method: 'memory',
    binding: { handler: 'memory.recall' }, inputs: { type: 'text', maxChars: 4000 }, outputs: { type: 'unknown', note: 'Packed into the brain’s prompt.' },
    effect: 'read', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: false, verification: null, provenance: code,
    readinessFrom: { kind: 'always' }, consentFrom: { kind: 'none-needed' }, switchFrom: 'not-switchable' },
  { id: 'memory.remember', title: 'Remember something', description: 'Saves what you ask TIA to remember to her one memory on this Mac.', method: 'memory',
    binding: { handler: 'memory.remember' }, inputs: { type: 'text', maxChars: 2000 }, outputs: { type: 'none' },
    effect: 'create', residency: 'this-mac', egress: null, cost: { basis: 'free' }, modelCallable: false, verification: null, undo: { kind: 'manual', instructions: 'Delete it in TIA memory.' }, provenance: code,
    readinessFrom: { kind: 'always' }, consentFrom: { kind: 'owner-phrase' }, defaultChoice: 'free', switchFrom: 'not-switchable' },
  // ── cloud lanes (brains, not tools: never offered to a model, never in tool cards) ──
  { id: 'cloud.apple-cloud', title: 'Apple’s private cloud (deep brain)', description: 'Deep questions go to Apple Private Cloud Compute through fm serve on this Mac while Deep brain is Private cloud (v6.8.8.2; the “TAI Cloud” shortcut no longer answers turns).', method: 'cloud-lane',
    binding: { app: 'senses', module: 'shortcuts', op: 'run', shortcutName: 'TAI Cloud', lane: 'apple-cloud', handler: 'cloud.lane' }, inputs: { type: 'text', maxChars: 24000 }, outputs: { type: 'text', maxChars: 24000 },
    effect: 'read', residency: 'apple-cloud', egress: 'This turn’s text (and memory, per the lane’s data policy) goes to Apple Private Cloud Compute.', cost: { basis: 'quota-metered', ref: 'brain:apple-cloud' }, modelCallable: false, verification: null, provenance: code,
    readinessFrom: { kind: 'lane', lane: 'apple-cloud' }, consentFrom: { kind: 'cloud-pref', key: 'appleCloud' }, switchFrom: 'cloud-pref' },
  { id: 'cloud.macgpt', title: 'Ask ChatGPT (MacGPT)', description: 'Sends one turn to ChatGPT through Apple’s ChatGPT integration (your “TAI ChatGPT” shortcut).', method: 'cloud-lane',
    binding: { app: 'senses', module: 'shortcuts', op: 'run', shortcutName: 'TAI ChatGPT', lane: 'macgpt', handler: 'cloud.lane' }, inputs: { type: 'text', maxChars: 24000 }, outputs: { type: 'text', maxChars: 24000 },
    effect: 'read', residency: 'third-party-cloud-via-apple', egress: 'This turn’s text goes to OpenAI through Apple’s ChatGPT integration (memory and what TIA has seen only if you allow it).', cost: { basis: 'quota-metered', ref: 'brain:macgpt' }, modelCallable: false, verification: null, provenance: code,
    readinessFrom: { kind: 'lane', lane: 'macgpt' }, consentFrom: { kind: 'owner-phrase' }, switchFrom: 'not-switchable' },
  // ── the Hub (v6.8.7.5 Gate 8). Off until the owner switches it on; spends only inside the two limits the owner set in
  //    "What TAI may do without asking" (controls/limits.ts). TAI acts through the Hub's own commands (controls/taiHub.ts). ──
  { id: HUB_CAPABILITY_ID, title: 'The Hub', description: 'Starts a Hub job from what you say, reports on it, relays a crew question and your answer, and stops it. Off until you switch it on; spends only inside your two limits. Approvals stay yours.', method: 'hub-escalation',
    binding: { handler: HUB_CAPABILITY_ID }, inputs: { type: 'object', fields: [{ name: 'op', kind: 'string', required: true, description: 'start or go.' }] }, outputs: { type: 'text', maxChars: 400 }, effect: 'spend', residency: 'provider-cloud', egress: 'What you asked for goes to the crew’s model providers, as for any Hub job.', cost: { basis: 'billed', ref: 'Global Ledger' },
    modelCallable: false, verification: null, provenance: { declaredBy: 'code' as const, version: '6.8.7.5' },
    readinessFrom: { kind: 'host', check: 'hub' }, consentFrom: { kind: 'none-needed' }, switchFrom: 'capability', defaultOff: true },
]);

export const declaredCapability = (id: string) => DECLARED_CAPABILITIES.find(c => c.id === id);
