// ── scripts/tai-native/consent.mjs (v6.8.5 M6) — LocAI's consent ledger for native senses ──
//
// A macOS permission is not consent. This ledger decides whether a granted capability may run NOW. Two kinds:
//   standing  armed explicitly by the owner for a while (default: until the end of today), disarmed automatically
//             at expiry, by the owner, or when LocAI closes (grants live in memory only);
//   per-use   one grant for one call, created by an explicit owner action (a drop, a capture click, a confirmed
//             preview), bound to what was approved, expiring after two minutes.
// Every arm, disarm, grant, use, refusal and expiry is appended to `.locai/tai/consent/ledger.jsonl` with counts and
// hashes only (no event titles, paths, image or screen content).
//
// v6.8.6.3 Gate B (owner decision OWNER-PREF-01 / D-26) — STANDING READ CONSENTS. A read sense (`calendar-read`,
// `spotlight`) may be switched on until the owner turns it off: it survives restarts and new days, and ends only when
// the owner revokes it. It is kept on this Mac only (`.locai/tai/consent/standing.json`: which sense, since when, the
// chosen folders, when it was last used; nothing read). A temporary arm stays temporary (end of day, LocAI closing)
// until the owner taps "Keep this on"; nothing converts automatically. Create, send and delete keep their per-use grants.
//
// Honest limit: the boundary is LocAI's own UI on loopback. Any process running as the owner can reach the launcher,
// exactly as it can reach the broker socket.
import { appendFileSync, mkdirSync, existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { HANDS_TYPE_STEP_MAX_CHARS } from './hands-acts.mjs';
import { nativeOperationProblem } from './native-operations.mjs';
import { DESKTOP_CONSENT_OF } from './desktop-bridge.mjs';   // v6.8.8.10 s2 (Gate A)

export const PER_USE_TTL_MS = 2 * 60 * 1000;
/** v6.8.7.1 Gate 5: the longest a per-task approval (browser-interact) can last when its task does not end first. */
export const TASK_TTL_MS = 30 * 60 * 1000;
const MAX_STANDING_MINUTES = 24 * 60;
/** v6.8.6.3 Gate B: the read senses that may stay on until the owner turns them off. Never create/send/delete. */
export const STANDING_READS = Object.freeze(['calendar-read', 'spotlight', 'reminders-read', 'mail-read', 'contacts-read', 'browser-read', /** v6.8.8.10 s2 (Gate A): the Desktop Bridge */ 'desktop-finder', 'desktop-browser', 'desktop-clipboard']);
/** v6.8.6.4 Gate 7: the Mail account kinds the reader can be switched on for. iCloud first; Gmail can be switched on once
 *  Ty has added it to the Mail app (no LocAI update needed). Any other account is never read in this build. */
export const MAIL_KINDS = Object.freeze(['icloud', 'gmail']);
/** v6.8.6.6 Gate 2b (R64-07): a Mail grant names individual accounts by their own id (`acct:<Mail account id>`); the legacy
 *  kinds stay valid (read only while exactly one account of that kind exists; LocAI Senses enforces that). */
export const MAIL_ACCOUNT_ID = /^acct:[A-Za-z0-9._-]{1,80}$/;
const cleanKinds = (v) => Array.isArray(v) ? [...new Set(v.filter(k => typeof k === 'string' && (MAIL_KINDS.includes(k) || MAIL_ACCOUNT_ID.test(k))))].slice(0, 20) : [];
const cleanLists = (v) => Array.isArray(v) ? [...new Set(v.filter(x => typeof x === 'string' && x.length >= 1 && x.length <= 200))].slice(0, 100) : [];

/** The capabilities the ledger governs. Labels are what the owner sees. */
export const CONSENT_CAPABILITIES = Object.freeze({
  'hands-native-action': { kind: 'per-use', label: 'Run one exact step in the local native rehearsal', how: 'Bound to the approved task, lease, observation, control and value', purposes: ['native-rehearsal'] },
  'hands-app-type': { kind: 'per-use', label: 'Type exactly this text in the app you named', how: 'Bound to the app, the lease, the step and the exact text; after your yes, or under "On her own"', purposes: ['app-typing'] },
  // v6.8.8.8 s10 (H2, H4): one press of a button or a menu item by name; a send or a delete only after its own card, in this build.
  'hands-app-press': { kind: 'per-use', label: 'Press exactly this button or menu item in the app you named', how: 'Bound to the app, the lease, the step and the control’s name (and, for a send or a delete, its own card); after your yes, or under "On her own"', purposes: ['app-press'] },
  'hands-inspect': { kind: 'per-use', label: 'Inspect the one window you chose', how: 'One local AX/OCR observation, bound to the selected window and task' },
  'vision-text':     { kind: 'per-use',  label: 'Read text in an image you give TIA', how: 'Each image you drop or choose' },
  'screen-capture':  { kind: 'per-use',  label: 'Capture one window or display and read its text', how: 'Asked every time' },
  'camera-smoke':    { kind: 'per-use',  label: 'Camera smoke (owner only)', how: 'Only the Acceptance camera smoke; TIA cannot use the camera', purposes: ['owner-smoke'] },
  // v6.8.5.1 (#59): the owner shows TAI one image from Test Lab → Look. TAI still cannot use the camera on his own.
  'camera-look':     { kind: 'per-use',  label: 'Show TIA one camera still you asked for', how: 'Only when you click Look in Test Lab: one still, the camera stops, and the still is discarded after TIA answers', purposes: ['owner-look'] },
  'screen-look':     { kind: 'per-use',  label: 'Show TIA one window or display you chose', how: 'Asked every time: one capture, discarded after TIA answers' },
  // v6.8.8.2 R2: a picture Ty handed her (a drop or "+", then "Ask TIA"). Nothing is captured; his click is the go-ahead.
  'given-image':     { kind: 'per-use',  label: 'Show TIA one picture you gave her', how: 'Only when you click Ask TIA on a picture you dropped or chose: that picture, once, discarded after TIA answers' },
  // v6.8.6.6 Gate 6: the Desk Lab (Test Lab). One tracking run per Start click. Per use, never standing: it ends on Stop,
  // leaving the page, a hidden tab or a locked screen. v6.8.7.3 D7: each lift, standby and look takes its own grant; a
  // lifted cut-out reaches the local model only when the owner enlarges it.
  'desk-lab':        { kind: 'per-use',  label: 'Desk Lab: track your hands and lift an object you hold up', how: 'Only while the Desk Lab is running; it stops on Stop, when you leave, or when the screen locks. Frames stay on this Mac and aren’t saved. TIA sees a still only when you enlarge an object you lifted', purposes: ['desk-lab'] },
  'language':        { kind: 'standing', label: 'Recognise language and names in text TIA already has', how: 'On until you turn it off', defaultArmed: true },
  'calendar-read':   { kind: 'standing', label: 'Read upcoming calendar events', how: 'All calendars unless you leave some out; read only', excludes: true },   // v6.8.8.7 s4 (H4)
  'calendar-create': { kind: 'per-use',  label: 'Create one calendar event you confirmed', how: 'Only after you confirm a preview card' },
  // v6.8.6.2 Gate E: the undo of an event TAI created (never any other event), asked every time.
  'calendar-delete': { kind: 'per-use',  label: 'Delete one event TIA created, after you confirm', how: 'Asked every time; only events TIA created' },
  'spotlight':       { kind: 'standing', label: 'Search file names and details in folders you chose', how: 'You choose the folders; contents are never read', needsScopes: true },
  // v6.8.8.2 E3 (house rules 2 and 6): TIA's one write to the Mac, approved once for the folder Ty chose. Markdown files only,
  // never over an existing file, only in that folder. Turning it off ends it.
  'save-folder':     { kind: 'standing', label: 'Save Markdown files TIA writes into the folder you chose', how: 'Only .md files, only in that folder, never over an existing file', needsScopes: true },
  // v6.8.8.9 s3 (D1.5): TIA's edited copies and new documents (Word, PowerPoint, Excel, Markdown, text), only inside the
  // folders Ty chose; a new copy beside the original ("Name v2.docx"), never over a file (scripts/locai-doc-service.mjs).
  'documents-write': { kind: 'standing', label: 'Read and make copies of documents in the folders you chose', how: 'Word, PowerPoint, Excel, Markdown and text; a new copy beside the original, never over a file; only in those folders', needsScopes: true },
  // v6.8.6.4 Gate 7: the first readers. Read only: nothing is ever created, changed, moved, marked or deleted.
  'reminders-read':  { kind: 'standing', label: 'Read your reminders', how: 'All lists unless you leave some out; read only', excludes: true },
  // v6.8.8.6 session 2 (Gate B3): one reminder Ty confirmed on a review card, bound to its exact title, list and due time.
  'reminders-create': { kind: 'per-use', label: 'Make one reminder you confirmed', how: 'Only after you confirm its review card' },
  // v6.8.6.6 Gate 4a: contacts, read only, by stable identifier.
  'contacts-read':   { kind: 'standing', label: 'Read your contacts when you ask about someone', how: 'Names, numbers, emails and birthdays; read only, never changed' },
  'mail-read':       { kind: 'standing', label: 'Read your Mail', how: 'Only the accounts you switch on (iCloud first); read only, through the Mail app on this Mac', needsAccounts: true },
  // v6.8.7.1 D1: LocAI Browser, Read tier. Off until the owner arms it. Pages load from the internet and search words
  // leave this Mac; nothing is clicked, typed or sent. Interact (per task and site) and Commit (refused) are separate.
  'browser-read':    { kind: 'standing', label: 'Let TIA open, search and read public web pages in LocAI Browser', how: 'Pages load from the internet and your search words leave this Mac. TIA only reads: nothing is clicked, typed, sent or bought' },
  // v6.8.7.1 D1 (Gate 5): Interact tier. One approval per task and site origin: it covers that task's type/press/select
  // steps on that origin only, ends with the task (or after 30 minutes), and is never remembered across tasks. Commit
  // steps (money, sending, posting, deleting, signing in, accounts, uploads, downloads) are refused before this.
  'browser-interact': { kind: 'per-use', label: 'Let TIA type and press on one site for one task', how: 'Asked once per task and site; ends with the task. Paying, sending, posting, deleting and signing in are never done by TIA', perTask: true },
  // v6.8.8.7 s4 (D3): his one yes to "Hey TIA" while LocAI is open, kept as a standing consent (a record of his choice; it
  // reads nothing). While it stands, LocAI arms ambient listening at start and again when it ends.
  // v6.8.8.10 s2 (Gate A): the Desktop Bridge, read only, each off until he turns it on (LocAI Senses desktopBridge;
  // scripts/tai-native/desktop-bridge.mjs). Nothing is read at start or in the background: only when a turn asks.
  'desktop-finder':    { kind: 'standing', label: 'See your Finder selection', how: 'Only when you ask: the names and places of the files you selected, never their contents' },
  'desktop-browser':   { kind: 'standing', label: 'See your active browser tab address', how: 'Only when you ask: the address and title of the tab in front in Chrome or Safari, never the page and never a private window' },
  'desktop-clipboard': { kind: 'standing', label: 'Read your clipboard when you ask', how: 'Only when you ask, never in the background; a card number, a code or a password is never read' },
  'hey-tia': { kind: 'standing', label: 'Listen for "Hey TIA" while LocAI is open', how: 'Until you turn it off; ambient listening is armed again whenever it ends while LocAI is open' },
  'ambient-listening': { kind: 'standing', label: 'Ambient listening: TIA hears "Hey TIA" while armed', how: 'You arm it each time; it turns off after 30 minutes (or your choice), when Test Lab is hidden, when LocAI closes and at the end of the day', defaultMinutes: 30 },
});

/** The consents besides the reading senses that may stay on until he turns them off (written to the standing file). */
const KEEPABLE = Object.freeze(['save-folder', 'hey-tia', 'documents-write']);   // v6.8.8.9 s3 (D1.5): documents-write
const hash = (v) => createHash('sha256').update(typeof v === 'string' ? v : JSON.stringify(v)).digest('hex').slice(0, 16);
/** The exact fields a calendar-create grant is bound to. */
export const calendarBinding = (a) => hash({ title: String(a?.title ?? ''), start: String(a?.start ?? ''), end: String(a?.end ?? ''), notes: String(a?.notes ?? '') });
/** The exact fields a reminders-create grant is bound to (v6.8.8.6 B3). */
export const reminderBinding = (a) => hash({ title: String(a?.title ?? ''), listId: String(a?.listId ?? ''), due: String(a?.due ?? ''), allDay: a?.allDay === true });
/** v6.8.7.1 Gate 5: an Interact approval binds one browser task to one https origin (loopback http only for fixtures). */
export function browserInteractBinding(b) {
  const taskId = String(b?.taskId ?? ''), origin = String(b?.origin ?? '');
  if (!taskId || taskId.length > 100 || !/^(https:\/\/[^/\s]+|http:\/\/(127\.0\.0\.1|localhost)(:\d+)?)$/.test(origin)) return null;
  return hash({ taskId, origin });
}
/** Bind a read approval to one operation, window and task revision; pixels are a separate explicit choice. */
export function handsInspectionBinding(a) {
  if (!['inspect', 'interpret', 'verify'].includes(a?.operation) || !/^window-[0-9]{1,10}$/.test(a?.target ?? '') ||
      typeof a?.taskId !== 'string' || !a.taskId.length || a.taskId.length > 100 ||
      !Number.isSafeInteger(a?.taskRevision) || a.taskRevision < 0 || typeof a?.includeOCR !== 'boolean' ||
      (a.operation === 'verify' && (typeof a.observationId !== 'string' || !a.observationId.length || a.observationId.length > 100))) return null;
  if (['document','applicationBundleId','expectedWindowTitle'].some(k=>a[k]!==undefined&&(typeof a[k]!=='string'||a[k].length>2000))) return null;
  if (a.operation === 'interpret' && (a.includeOCR !== true || typeof a.question !== 'string' || !a.question.length || a.question.length > 500)) return null;
  return hash({ operation: a.operation, target: a.target, taskId: a.taskId, taskRevision: a.taskRevision,
    includeOCR: a.includeOCR, document:a.document??null,applicationBundleId:a.applicationBundleId??null,expectedWindowTitle:a.expectedWindowTitle??null,question: a.operation === 'interpret' ? a.question : null, observationId: a.operation === 'verify' ? a.observationId : null });
}
/** v6.8.8.8 s9 (H2): typing in a real app's window. The lease is bound to the app he means (by name or bundle) and the task;
 *  each insert step to its lease, its once-only action id and its exact text (at most HANDS_TYPE_STEP_MAX_CHARS). The page
 *  asks for a grant after his yes on the card (his pill "Ask first"), or under "On her own". */
export function handsTypingBinding(a) {
  if (a?.purpose !== 'app-typing' || !/^(app-[0-9]{1,10})?$/.test(a?.target ?? '') || typeof a?.taskId !== 'string' || !a.taskId.length || a.taskId.length > 100 ||
      !Number.isSafeInteger(a?.taskRevision) || a.taskRevision < 0) return null;
  if (a.operation === 'acquire') {
    if ((a.app !== undefined && (typeof a.app !== 'string' || a.app.length > 80)) || (a.bundleId !== undefined && (typeof a.bundleId !== 'string' || a.bundleId.length > 200))) return null;
    // v6.8.8.8 s9A (B6): the app the page bound the typing to before he answered (hands.target's pid) is part of the yes.
    if (a.pid !== undefined && (!Number.isSafeInteger(a.pid) || a.pid <= 0)) return null;
    return hash({ operation: 'acquire', purpose: a.purpose, taskId: a.taskId, taskRevision: a.taskRevision, app: a.app ?? null, bundleId: a.bundleId ?? null, ...(a.pid !== undefined ? { pid: a.pid } : {}) });
  }
  if (a.operation !== 'insert' || !/^app-[0-9]{1,10}$/.test(a.target) || !['leaseId', 'actionId'].every(k => typeof a[k] === 'string' && a[k].length > 0 && a[k].length <= 160) ||
      a.intentRef !== a.actionId || typeof a.value !== 'string' || !a.value.length || a.value.length > HANDS_TYPE_STEP_MAX_CHARS) return null;
  return hash({ operation: 'insert', purpose: a.purpose, target: a.target, taskId: a.taskId, taskRevision: a.taskRevision, leaseId: a.leaseId, actionId: a.actionId, value: a.value });
}
/** v6.8.8.8 s10 (H2): pressing in a real app's window. The lease is bound to the app he means (by name, bundle or the pid the
 *  page bound before the card) and the task; each press to its lease, its once-only action id, the control's exact name
 *  (at most 200 characters), whether its own card was approved (`card`, a send or a delete in this build) and whether
 *  typing follows (`then`). */
export function handsPressBinding(a) {
  if (a?.purpose !== 'app-press' || !/^(app-[0-9]{1,10})?$/.test(a?.target ?? '') || typeof a?.taskId !== 'string' || !a.taskId.length || a.taskId.length > 100 ||
      !Number.isSafeInteger(a?.taskRevision) || a.taskRevision < 0) return null;
  if (a.operation === 'acquire') {
    if ((a.app !== undefined && (typeof a.app !== 'string' || a.app.length > 80)) || (a.bundleId !== undefined && (typeof a.bundleId !== 'string' || a.bundleId.length > 200))) return null;
    if (a.pid !== undefined && (!Number.isSafeInteger(a.pid) || a.pid <= 0)) return null;
    return hash({ operation: 'acquire', purpose: a.purpose, taskId: a.taskId, taskRevision: a.taskRevision, app: a.app ?? null, bundleId: a.bundleId ?? null, ...(a.pid !== undefined ? { pid: a.pid } : {}) });
  }
  if (a.operation !== 'press' || !/^app-[0-9]{1,10}$/.test(a.target) || !['leaseId', 'actionId'].every(k => typeof a[k] === 'string' && a[k].length > 0 && a[k].length <= 160) ||
      a.intentRef !== a.actionId || typeof a.control !== 'string' || !a.control.trim() || a.control.length > 200 || (a.card !== undefined && typeof a.card !== 'boolean') || (a.then !== undefined && a.then !== 'type')) return null;
  return hash({ operation: 'press', purpose: a.purpose, target: a.target, taskId: a.taskId, taskRevision: a.taskRevision, leaseId: a.leaseId, actionId: a.actionId, control: a.control, card: a.card === true, then: a.then ?? null });
}
/** One native adapter, one local fixture. Acquisition and each effect have independent exact bindings. */
export function handsExecutionBinding(a) {
  if (!/^window-[0-9]{1,10}$/.test(a?.target ?? '') || typeof a?.taskId !== 'string' || !a.taskId.length || a.taskId.length > 100 ||
      !Number.isSafeInteger(a?.taskRevision) || a.taskRevision < 0) return null;
  const common = { operation: a.operation, target: a.target, taskId: a.taskId, taskRevision: a.taskRevision };
  if (a.operation === 'acquire') {
    try { const u = new URL(a.document);
      if (u.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(u.hostname) || !u.port || +u.port < 1024 || +u.port > 65535 ||
          u.username || u.password || u.search || u.hash || u.pathname !== '/hands-native-simulation.html') return null;
    } catch { return null; }
    return hash({ ...common, document: a.document });
  }
  if (!['press', 'type', 'select', 'scroll'].includes(a.operation) ||
      !['leaseId', 'observationId', 'controlId', 'actionId'].every(k => typeof a[k] === 'string' && a[k].length > 0 && a[k].length <= 160) ||
      a.intentRef !== a.actionId || (a.operation === 'type' && (typeof a.value !== 'string' || a.value.length > 64))) return null;
  return hash({ ...common, leaseId: a.leaseId, observationId: a.observationId, controlId: a.controlId, actionId: a.actionId, intentRef: a.intentRef,
    value: a.operation === 'type' ? a.value : null });
}
export const endOfToday = (t) => { const d = new Date(t); d.setHours(23, 59, 59, 999); return d.getTime(); };

/**
 * Which capability a native call needs. `null` means none (metadata, the Apple model, voice). An unknown operation on
 * a governed module is refused rather than guessed.
 * v6.8.8.8 s4 (W2): an operation the module does not have is refused from the one list of what each module has
 * (native-operations.mjs, held equal to the Swift manifests by test); nothing below holds its own list of a module's
 * operations except to say which capability one needs.
 */
export function capabilityFor(module, op, args = {}, { smokeDir = null } = {}) {
  const missing = nativeOperationProblem(module, op);
  if (missing) return { refuse: missing };
  switch (module) {
    case 'handsExecutor': return op === 'availability' || op === 'release' ? null
      : args?.purpose === 'app-typing' ? (handsTypingBinding({ ...args, operation: op }) ? 'hands-app-type' : { refuse: 'Typing in an app needs its exact lease and text.' })   // v6.8.8.8 s9 (H2)
      : args?.purpose === 'app-press' ? (handsPressBinding({ ...args, operation: op }) ? 'hands-app-press' : { refuse: 'Pressing in an app needs its exact lease and control.' })   // v6.8.8.8 s10 (H2)
      : handsExecutionBinding({ ...args, operation: op }) ? 'hands-native-action' : { refuse: 'Only exact supervised local rehearsal actions are supported.' };
    // v6.8.7: 'supervision' reports input-monitor delivery counts only (no content, no capture, no action).
    // v6.8.8.8 s9 (H1): readFront reads the window in front when he asks (reading is done when asked, hands-acts.mjs); LocAI
    // Senses refuses an app on his never-touch list and leaves a sensitive field out; TIA's own turn governs it.
    // v6.8.8.8 s9A (B6): target finds the app she would type in (reads only; the typing itself is the bound grant above).
    case 'hands': return op === 'availability' || op === 'invalidate' || op === 'supervision' || op === 'readFront' || op === 'target' ? null :
      ['inspect', 'interpret', 'verify'].includes(op) && handsInspectionBinding({ ...args, operation: op }) ? 'hands-inspect' : { refuse: 'Hands permits only a bound selected-window inspection; no actions are enabled.' };
    case 'vision': {
      if (op !== 'recognizeText' && op !== 'recognizeTable') return { refuse: `vision has no governed operation ${op}.` };   // 5A F3: tables, the same grants
      const source = String(args?.source ?? '');
      if (source === 'fixture') return null;
      if (source === 'drop') return 'vision-text';
      if (source === 'screen') return 'screen-capture';
      if (source === 'camera') return 'camera-smoke';
      return { refuse: `Unknown image source ${source.slice(0, 20)}.` };
    }
    case 'imageSource': {
      if (op === 'give') return 'given-image';   // v6.8.8.2 R2: a picture Ty gave her (no capture)
      if (op !== 'look') return null;   // list, targets and cameras describe sources; they capture nothing
      const source = String(args?.source ?? '');
      return source === 'camera' ? 'camera-look' : source === 'screen' ? 'screen-look' : { refuse: `TIA can look only through the camera or a screen capture, not ${source.slice(0, 20)}.` };
    }
    // v6.8.7.1 D1/D2: LocAI Browser. Read tier needs the standing `browser-read`; status and close need nothing.
    // `act` (Interact tier, Gate 5) needs the task's `browser-interact` approval, bound to the task and the site's origin;
    // a scroll is a read.
    // v6.8.8.8 s4 (W2): fetchPages (the top three read at once in hidden readers) is a read like extract; the launcher's web
    // route already asked browser-read for it, and through /tai/native/invoke it now asks the same (it was refused there).
    case 'browser': return op === 'status' || op === 'close' || op === 'stale' || op === 'show' ? null
      : ['open', 'navigate', 'back', 'observe', 'extract', 'results', 'highlight', 'snapshot', 'fetchPages'].includes(op) ? 'browser-read'
      : op === 'act' ? (String(args?.kind ?? '') === 'scroll' ? 'browser-read' : 'browser-interact')
      : { refuse: `LocAI Browser has no ${String(op).slice(0, 20)} step in the Read tier.` };
    case 'handPose': return op === 'track' || op === 'desk' || op === 'replay' ? 'desk-lab' :{ refuse: `handPose has no governed operation ${op}.` };
    // v6.8.7.3 D7: the replicator's lift and the close-up camera's standby belong to the Desk Lab run (its per-use grant);
    // release only ever turns a camera off.
    // `look` is the launcher's own step (services.mjs /tai/native/lift-look): the lifted cut-out the owner enlarged goes to
    // the local model's single-use slot. It never reaches LocAI Senses.
    case 'objectLift': return op === 'release' ? null : op === 'lift' || op === 'standby' || op === 'look' || op === 'scanInputs' ? 'desk-lab' : { refuse: `objectLift has no governed operation ${op}.` };
    case 'language': return 'language';
    // Gate S R1: createdStatus reads only events LocAI Senses itself created (existence and times), for the undo and the
    // cleanup check; no consent beyond macOS's permission, and no other event is read.
    // v6.8.6.4 Gate 7: lists/accounts describe what exists (names of lists, kinds of accounts), never items or messages.
    case 'reminders': return op === 'requestAccess' || op === 'lists' || op === 'createdStatus' ? null : op === 'read' ? 'reminders-read' : op === 'create' ? 'reminders-create' : { refuse: `reminders has no governed operation ${op}.` };
    case 'contacts': return op === 'requestAccess' ? null : op === 'search' || op === 'contact' ? 'contacts-read' : { refuse: `contacts has no governed operation ${op}.` };
    case 'mail': return op === 'accounts' ? null : op === 'list' || op === 'message' ? 'mail-read' : { refuse: `mail has no governed operation ${op}.` };
    case 'calendar': return op === 'requestAccess' || op === 'calendars' ? null : op === 'upcoming' ? 'calendar-read' : op === 'create' ? 'calendar-create' : op === 'deleteCreated' ? 'calendar-delete' : op === 'createdStatus' ? null : { refuse: `calendar has no governed operation ${op}.` };
    case 'voice': return op === 'start' && args?.ambient ? 'ambient-listening' : null;   // M9: only ambient capture is governed here
    // v6.8.8.7 s4 (H1, H2): opening an app and the media controls are governed by TIA's dispatcher (his "Asks first" / "On
    // her own" pill); the ledger only refuses an operation those modules do not have.
    // v6.8.8.8 s4 (W1): so every operation they have (open, find, openURL, browsers; control, play) needs nothing here;
    // what they do not have was refused above.
    case 'apps': case 'media': return null;
    case 'desktopBridge': return DESKTOP_CONSENT_OF[op] ?? { refuse: `desktopBridge has no governed operation ${String(op).slice(0, 20)}.` };   // v6.8.8.10 s2 (Gate A)
    case 'vault': return { refuse: 'LocAI Vault answers the launcher only, never a page.' };   // v6.8.8.13 s1 (A1): vault-client.mjs
    case 'files': return op === 'saveMarkdown' ? 'save-folder' : { refuse: `files has no governed operation ${op}.` };   // v6.8.8.2 E3
    case 'documents': return op === 'write' ? 'documents-write' : { refuse: `documents has no governed operation ${op}.` };   // v6.8.8.9 s3 (D1.5)
    case 'spotlight': {
      if (op !== 'search') return { refuse: `spotlight has no governed operation ${op}.` };
      // LocAI's own smoke folder holds no owner content: searching only there needs no consent (the Spotlight smoke).
      const scopes = Array.isArray(args?.scopes) ? args.scopes.map(p => resolve(String(p))) : [];   // normalised: no ../ escapes
      if (smokeDir && scopes.length && scopes.every(p => p === smokeDir || p.startsWith(`${smokeDir}/`))) return null;
      return 'spotlight';
    }
    default: return null;
  }
}

/** LocAI's own Spotlight smoke folder. v6.8.5 Gate C: a visible folder, because Spotlight does not index folders whose
 *  names begin with a dot (the plan's `.locai/native/smoke/` could never be found). Git-ignored; holds no owner content. */
export const smokeDirFor = (selfRoot) => join(selfRoot, 'locai-spotlight-smoke');

export function createConsentLedger({ selfRoot, now = () => Date.now(), write = true, persist = write } = {}) {
  const dir = join(selfRoot, '.locai', 'tai', 'consent');
  const standingFile = join(dir, 'standing.json');
  const smokeDir = smokeDirFor(selfRoot);
  const standing = new Map();   // capability → { armedAt, expiresAt, scopes? }
  const grants = new Map();     // consentRef → { capability, purpose, binding, expiresAt }
  const recent = [];
  const listeners = new Set();
  const changed = (e) => { for (const fn of listeners) { try { fn(e); } catch { /* a listener never breaks the ledger */ } } };
  for (const [id, c] of Object.entries(CONSENT_CAPABILITIES)) if (c.defaultArmed) standing.set(id, { armedAt: now(), expiresAt: null, byDefault: true });
  /* v6.8.6.3 Gate B: standing read consents from earlier runs (local only). A damaged file turns nothing on. */
  const lastUsed = new Map();
  let standingError = null;
  if (persist) {
    try {
      if (existsSync(standingFile)) {
        const doc = JSON.parse(readFileSync(standingFile, 'utf8'));
        for (const [cap, v] of Object.entries(doc?.consents ?? {})) {
          if ((!STANDING_READS.includes(cap) && !KEEPABLE.includes(cap)) || !v || typeof v !== 'object' || !Number.isFinite(v.armedAt)) continue;
          const scopes = Array.isArray(v.scopes) ? v.scopes.filter(x => typeof x === 'string' && x.startsWith('/')).map(x => resolve(x)).slice(0, 20) : null;
          if (CONSENT_CAPABILITIES[cap].needsScopes && !scopes?.length) continue;
          const accounts = CONSENT_CAPABILITIES[cap].needsAccounts ? cleanKinds(v.accounts) : null;
          if (accounts && !accounts.length) continue;
          const exclude = CONSENT_CAPABILITIES[cap].excludes ? cleanLists(v.exclude) : null;
          standing.set(cap, { armedAt: v.armedAt, expiresAt: null, standing: true, ...(scopes ? { scopes } : {}), ...(accounts ? { accounts } : {}), ...(exclude ? { exclude } : {}) });
          if (Number.isFinite(v.lastUsedAt)) lastUsed.set(cap, v.lastUsedAt);
        }
      }
    } catch (e) { standingError = `LocAI could not read its saved consents (${String(e?.message ?? e).slice(0, 80)}); nothing was turned on.`; }
  }
  function saveStanding() {
    if (!persist) return;
    const consents = {};
    for (const [cap, s] of standing) if (s.standing) consents[cap] = { armedAt: s.armedAt, ...(s.scopes ? { scopes: s.scopes } : {}), ...(s.accounts ? { accounts: s.accounts } : {}), ...(s.exclude ? { exclude: s.exclude } : {}), ...(lastUsed.has(cap) ? { lastUsedAt: lastUsed.get(cap) } : {}) };
    try { mkdirSync(dir, { recursive: true }); const tmp = `${standingFile}.tmp`; writeFileSync(tmp, JSON.stringify({ version: 1, consents }, null, 2)); renameSync(tmp, standingFile); standingError = null; }
    catch (e) { standingError = `LocAI could not save your standing consent (${String(e?.message ?? e).slice(0, 80)}); it lasts until LocAI closes.`; }
  }
  let usedTimer = null;
  const noteUse = (cap) => {
    lastUsed.set(cap, now());
    if (standing.get(cap)?.standing && !usedTimer) { usedTimer = setTimeout(() => { usedTimer = null; saveStanding(); }, 2000); usedTimer.unref?.(); }
  };

  function log(entry) {
    const row = { at: now(), ...entry };
    recent.push(row); if (recent.length > 200) recent.shift();
    if (!write) return;
    try { mkdirSync(dir, { recursive: true }); appendFileSync(join(dir, 'ledger.jsonl'), JSON.stringify(row) + '\n'); } catch { /* the in-memory log still holds it */ }
  }
  const known = (cap) => Object.prototype.hasOwnProperty.call(CONSENT_CAPABILITIES, cap);

  function expireStanding(cap) {
    const s = standing.get(cap);
    if (s?.expiresAt != null && now() >= s.expiresAt) { standing.delete(cap); log({ action: 'expire', capability: cap }); changed({ action: 'expire', capability: cap, reason: 'timeout' }); return null; }
    return s ?? null;
  }

  return {
    /** Arm a standing capability. Spotlight needs the owner's folders. v6.8.6.3: `standing: true` (read senses only)
     *  keeps it on until the owner turns it off. */
    arm(cap, { minutes, scopes, accounts, exclude, standing: keep = false } = {}) {
      if (!known(cap) || CONSENT_CAPABILITIES[cap].kind !== 'standing') return { error: `${cap} is not something you arm; it is asked each time.` };
      if (keep && !STANDING_READS.includes(cap) && !KEEPABLE.includes(cap)) return { error: `${CONSENT_CAPABILITIES[cap].label} cannot stay on: only reading senses can.` };
      let folders;
      if (CONSENT_CAPABILITIES[cap].needsScopes) {
        folders = Array.isArray(scopes) ? scopes.filter(s => typeof s === 'string' && s.startsWith('/') && s.length <= 1024).map(s => resolve(s)).slice(0, 20) : [];
        if (!folders.length) return { error: cap === 'save-folder' ? 'Choose the folder TIA may save into.' : cap === 'documents-write' ? 'Choose at least one folder for your documents.' : 'Choose at least one folder to search.' };
        if (cap === 'save-folder') folders = folders.slice(0, 1);   // one folder
      }
      // v6.8.6.4 Gate 7: Mail needs at least one switched-on account kind; Reminders keeps the lists left out.
      const kinds = CONSENT_CAPABILITIES[cap].needsAccounts ? cleanKinds(accounts) : null;
      if (kinds && !kinds.length) return { error: 'Switch on at least one Mail account (iCloud or Gmail).' };
      const left = CONSENT_CAPABILITIES[cap].excludes ? cleanLists(exclude) : null;
      const extra = { ...(kinds ? { accounts: kinds } : {}), ...(left ? { exclude: left } : {}) };
      const t = now(), def = CONSENT_CAPABILITIES[cap];
      if (keep) {
        standing.set(cap, { armedAt: t, expiresAt: null, standing: true, ...(folders ? { scopes: folders } : {}), ...extra });
        saveStanding();
        log({ action: 'arm', capability: cap, expiresAt: null, standing: true, ...(folders ? { scopes: folders.length, scopesHash: hash(folders) } : {}), ...(kinds ? { accounts: kinds } : {}), ...(left ? { excluded: left.length } : {}) });
        changed({ action: 'arm', capability: cap, expiresAt: null, standing: true });
        return { ok: true, expiresAt: null, standing: true, ...(standingError ? { warning: standingError } : {}) };
      }
      const wanted = Number.isFinite(minutes) && minutes > 0 ? minutes : def.defaultMinutes;
      // Never past the end of today: "end of day" disarms every temporary consent.
      const expiresAt = wanted ? Math.min(t + Math.min(wanted, MAX_STANDING_MINUTES) * 60000, endOfToday(t)) : endOfToday(t);
      const wasStanding = standing.get(cap)?.standing;
      standing.set(cap, { armedAt: t, expiresAt, ...(folders ? { scopes: folders } : {}), ...extra });
      if (wasStanding) saveStanding();
      log({ action: 'arm', capability: cap, expiresAt, ...(folders ? { scopes: folders.length, scopesHash: hash(folders) } : {}) });
      changed({ action: 'arm', capability: cap, expiresAt });
      return { ok: true, expiresAt };
    },
    /** v6.8.6.3 Gate B: the owner's "Keep this on" for a read sense that is on temporarily. Keeps its folders and its
     *  since-when; never runs on its own. */
    keepOn(cap) {
      if (!known(cap) || !STANDING_READS.includes(cap)) return { error: 'Only reading senses can stay on.' };
      const s = expireStanding(cap);
      if (!s) return { error: `${CONSENT_CAPABILITIES[cap].label} is off. Turn it on first.` };
      if (s.standing) return { ok: true, already: true, standing: true };
      standing.set(cap, { armedAt: s.armedAt, expiresAt: null, standing: true, ...(s.scopes ? { scopes: s.scopes } : {}), ...(s.accounts ? { accounts: s.accounts } : {}), ...(s.exclude ? { exclude: s.exclude } : {}) });
      saveStanding();
      log({ action: 'keep-on', capability: cap });
      changed({ action: 'arm', capability: cap, expiresAt: null, standing: true });
      return { ok: true, standing: true, ...(standingError ? { warning: standingError } : {}) };
    },
    disarm(cap, reason = 'owner') {
      if (!known(cap)) return { error: 'Unknown capability.' };
      const wasStanding = standing.get(cap)?.standing;
      const had = standing.delete(cap);
      if (wasStanding) saveStanding();
      for (const [ref, g] of grants) if (g.capability === cap) grants.delete(ref);
      log({ action: 'disarm', capability: cap, reason });
      changed({ action: 'disarm', capability: cap, reason });
      return { ok: true, wasArmed: had };
    },
    /** One grant for one call, created by an explicit owner action. */
    grant(cap, { purpose = null, bind = null } = {}) {
      if (!known(cap) || CONSENT_CAPABILITIES[cap].kind !== 'per-use') return { error: `${cap} is not granted per use.` };
      const purposes = CONSENT_CAPABILITIES[cap].purposes;
      if (purposes && !purposes.includes(purpose)) return { error: `${CONSENT_CAPABILITIES[cap].label}: purpose must be ${purposes.join(' or ')}.` };
      if (cap === 'calendar-create' && !bind) return { error: 'A calendar event is created only from a confirmed preview.' };
      if (cap === 'reminders-create' && (!bind || typeof bind.title !== 'string')) return { error: 'A reminder is made only from a confirmed review card.' };
      if (cap === 'calendar-delete' && typeof bind?.eventId !== 'string') return { error: 'An event is deleted only when you confirm that one event.' };
      if (cap === 'hands-native-action' && !handsExecutionBinding(bind)) return { error: 'A native action needs an exact task, lease, observation and control binding.' };
      if (cap === 'hands-app-type' && !handsTypingBinding({ ...bind, purpose: 'app-typing' })) return { error: 'Typing needs an exact app, lease, step and text.' };
      if (cap === 'hands-app-press' && !handsPressBinding({ ...bind, purpose: 'app-press' })) return { error: 'Pressing needs an exact app, lease, step and control.' };
      if (cap === 'hands-inspect' && !handsInspectionBinding(bind)) return { error: 'Choose one window and task revision before approving its inspection.' };
      if (cap === 'browser-interact' && !browserInteractBinding(bind)) return { error: 'An Interact approval is for one task and one https site.' };
      const ref = `consent-${cap}-${randomBytes(9).toString('hex')}`;
      const expiresAt = now() + (CONSENT_CAPABILITIES[cap].perTask ? TASK_TTL_MS : PER_USE_TTL_MS);
      grants.set(ref, { capability: cap, purpose, ...(cap === 'browser-interact' ? { taskId: String(bind.taskId) } : {}), binding: cap === 'browser-interact' ? browserInteractBinding(bind) : cap === 'hands-native-action' ? handsExecutionBinding(bind) : cap === 'hands-app-type' ? handsTypingBinding({ ...bind, purpose: 'app-typing' }) : cap === 'hands-app-press' ? handsPressBinding({ ...bind, purpose: 'app-press' }) : cap === 'hands-inspect' ? handsInspectionBinding(bind) : cap === 'calendar-create' ? calendarBinding(bind) : cap === 'reminders-create' ? reminderBinding(bind) : cap === 'calendar-delete' ? hash({ eventId: String(bind.eventId) }) : null, expiresAt });
      log({ action: 'grant', capability: cap, consentRef: ref, ...(purpose ? { purpose } : {}) });
      return { ok: true, consentRef: ref, expiresAt };
    },
    /**
     * Decide one call. Returns { ok, args, capability, consume } or { ok:false, error, code }. A per-use grant is
     * consumed only when the call is actually sent (consume()), so a refused call never burns it.
     */
    authorize(module, op, args, consentRef, { taiCameraUse } = {}) {   // no default: an unknown camera policy keeps the camera off
      const need = capabilityFor(module, op, args, { smokeDir });
      if (need === null) return { ok: true, args, capability: null, consume: () => {} };
      if (typeof need === 'object') { log({ action: 'refuse', module, op, reason: 'unknown-operation' }); return { ok: false, code: 'policy', error: need.refuse }; }
      const def = CONSENT_CAPABILITIES[need];
      if ((need === 'camera-smoke' || need === 'camera-look') && taiCameraUse !== false && taiCameraUse !== true) { log({ action: 'refuse', capability: need, reason: 'camera-policy-unknown' }); return { ok: false, code: 'policy', error: 'LocAI Senses has not reported its camera policy; the camera stays off.' }; }
      if (def.kind === 'standing') {
        const s = expireStanding(need);
        if (!s) { log({ action: 'refuse', capability: need, reason: 'not-armed' }); return { ok: false, code: 'consent', error: `${def.label} is off. Turn it on in Decision Lab → Native capabilities.` }; }
        let out = args;
        if (def.needsScopes) {
          const asked = Array.isArray(args?.scopes) && args.scopes.length ? args.scopes.map(p => resolve(String(p))) : s.scopes;   // normalised: no ../ escapes
          const inside = asked.every(a => s.scopes.some(f => a === f || String(a).startsWith(f.endsWith('/') ? f : `${f}/`)));
          if (!inside) { log({ action: 'refuse', capability: need, reason: 'outside-scopes' }); return { ok: false, code: 'consent', error: 'That folder is not one you chose for TIA to search.' }; }
          out = { ...args, scopes: asked };
        }
        // v6.8.6.4 Gate 7: the reader sees exactly what the owner switched on, whatever the caller asked for. Mail: only the
        // armed account kinds (a request for another kind is refused). Reminders: the owner's left-out lists always apply.
        if (def.needsAccounts) {
          const asked = Array.isArray(args?.accounts) && args.accounts.length ? cleanKinds(args.accounts) : s.accounts;
          if (!asked.length || !asked.every(k => s.accounts.includes(k))) { log({ action: 'refuse', capability: need, reason: 'account-not-on' }); return { ok: false, code: 'consent', error: 'That Mail account is not one you switched on for TIA.' }; }
          out = { ...out, accounts: asked };
        }
        if (def.excludes) out = { ...out, excludeLists: [...new Set([...cleanLists(args?.excludeLists), ...(s.exclude ?? [])])] };
        return { ok: true, args: out, capability: need, consume: () => { noteUse(need); log({ action: 'use', capability: need, op }); } };
      }
      const g = typeof consentRef === 'string' ? grants.get(consentRef) : null;
      if (!g || g.capability !== need) { log({ action: 'refuse', capability: need, reason: 'no-grant' }); return { ok: false, code: 'consent', error: need === 'camera-smoke' ? 'TIA cannot use the camera in this version. Only the owner\'s camera smoke can take one still.' : need === 'camera-look' ? 'TIA cannot use the camera on her own. Only your Look click in Test Lab can take one still.' : `${def.label} needs your go-ahead each time.` }; }
      if (now() > g.expiresAt) { grants.delete(consentRef); log({ action: 'expire', capability: need, consentRef }); return { ok: false, code: 'consent', error: 'That approval expired. Try again.' }; }
      if (need === 'hands-app-type' && g.binding !== handsTypingBinding({ ...args, operation: op })) { log({ action: 'refuse', capability: need, reason: 'not-what-was-confirmed' }); return { ok: false, code: 'consent', error: 'The app, the step or the text differs from what you approved.' }; }
      if (need === 'hands-app-press' && g.binding !== handsPressBinding({ ...args, operation: op })) { log({ action: 'refuse', capability: need, reason: 'not-what-was-confirmed' }); return { ok: false, code: 'consent', error: 'The app, the step or the control differs from what you approved.' }; }
      if (need === 'hands-native-action' && g.binding !== handsExecutionBinding({ ...args, operation: op })) { log({ action: 'refuse', capability: need, reason: 'not-what-was-confirmed' }); return { ok: false, code: 'consent', error: 'The native action differs from the exact approved step.' }; }
      if (need === 'hands-inspect' && g.binding !== handsInspectionBinding({ ...args, operation: op })) { log({ action: 'refuse', capability: need, reason: 'not-what-was-confirmed' }); return { ok: false, code: 'consent', error: 'The selected window, task or pixel scope changed. Approve a new inspection.' }; }
      if (need === 'browser-interact' && g.binding !== browserInteractBinding({ taskId: args?.taskId, origin: args?.expectedOrigin })) { log({ action: 'refuse', capability: need, reason: 'not-what-was-confirmed' }); return { ok: false, code: 'consent', error: 'That step is on another task or site than the one you approved. Nothing was done.' }; }
      if (need === 'browser-interact') return { ok: true, args, capability: need, consume: () => { log({ action: 'use', capability: need, op, consentRef }); } };   // one approval covers the task
      if (need === 'calendar-delete' && g.binding !== hash({ eventId: String(args?.eventId ?? '') })) { log({ action: 'refuse', capability: need, reason: 'not-what-was-confirmed' }); return { ok: false, code: 'consent', error: 'That is not the event you confirmed; nothing was deleted.' }; }
      if (need === 'reminders-create' && g.binding !== reminderBinding(args)) { log({ action: 'refuse', capability: need, reason: 'not-what-was-confirmed' }); return { ok: false, code: 'consent', error: 'The reminder differs from the card you confirmed; nothing was made.' }; }
      if (need === 'calendar-create' && g.binding !== calendarBinding(args)) { log({ action: 'refuse', capability: need, reason: 'not-what-was-confirmed' }); return { ok: false, code: 'consent', error: 'The event differs from the preview you confirmed; nothing was created.' }; }
      // The purpose comes from the grant, never from the caller: a call cannot claim to be the owner's smoke.
      const out = need === 'camera-smoke' || need === 'camera-look' || need === 'desk-lab' || need === 'hands-native-action' ? { ...args, purpose: g.purpose } : args;
      return { ok: true, args: out, capability: need, consume: () => { grants.delete(consentRef); log({ action: 'use', capability: need, op, consentRef }); } };
    },
    /* v6.8.8.9 s8 (0.5). Cause (Ty's consent record of 12-18 held `refuse save-folder not-armed`, written by a look: the
       document service asked `authorize` only to read which folders he approved): a read of a standing consent's folders
       writes nothing. The folders the standing consent for this call holds, or null when it is off; no row is logged. */
    standingScopes(module, op) {
      const need = capabilityFor(module, op, {}, { smokeDir });
      if (typeof need !== 'string' || CONSENT_CAPABILITIES[need]?.kind !== 'standing') return null;
      const s = expireStanding(need);
      return s ? [...(s.scopes ?? [])] : null;
    },
    state() {
      const t = now();
      return Object.entries(CONSENT_CAPABILITIES).map(([id, c]) => {
        const s = c.kind === 'standing' ? expireStanding(id) : null;
        const last = [...recent].reverse().find(r => r.capability === id && (r.action === 'use' || r.action === 'refuse'));
        return { id, label: c.label, kind: c.kind, how: c.how, armed: c.kind === 'standing' ? !!s : null, expiresAt: s?.expiresAt ?? null,
          byDefault: !!s?.byDefault, scopes: s?.scopes ?? null, accounts: s?.accounts ?? null, exclude: s?.exclude ?? null, pendingGrants: [...grants.values()].filter(g => g.capability === id && g.expiresAt > t).length,
          lastUse: last ? { at: last.at, action: last.action, reason: last.reason ?? null } : null,
          // v6.8.6.3 Gate B: on until the owner turns it off, since when, when it was last used (kept across restarts).
          standing: !!s?.standing, canStand: STANDING_READS.includes(id) || id === 'hey-tia',   // v6.8.8.7 s4 (D3): his Hey TIA yes stays
          armedAt: s?.armedAt ?? null, lastUsedAt: lastUsed.get(id) ?? null };
      });
    },
    /** v6.8.7.1 Gate 5: a browser task ended (done, stopped or replaced): its Interact approval ends with it. */
    endTask(taskId) { let n = 0; for (const [ref, g] of [...grants.entries()]) if (g.taskId && g.taskId === String(taskId)) { grants.delete(ref); n++; log({ action: 'expire', capability: g.capability, consentRef: ref, reason: 'task-ended' }); } return n; },
    log: () => recent.slice(-50),
    standingError: () => standingError,
    /** LocAI closing: everything armed temporarily is disarmed. v6.8.6.3: a standing read consent is kept (it is saved
     *  and comes back when LocAI starts; only the owner turns it off). */
    disarmAll(reason = 'launcher-closed') {
      if (usedTimer) { clearTimeout(usedTimer); usedTimer = null; saveStanding(); }
      for (const [cap, s] of [...standing.entries()]) { if (s.standing) continue; standing.delete(cap); log({ action: 'disarm', capability: cap, reason }); changed({ action: 'disarm', capability: cap, reason }); }
      grants.clear();
    },
    /** When a standing consent ends: expiry is noticed here at its time by whoever scheduled it (see expireDue). */
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    /** Expire anything past its time now (the launcher calls this from a timer set at the expiry). */
    expireDue() { for (const cap of [...standing.keys()]) expireStanding(cap); },
    /** v6.8.6.6 Gate 5c — expiry-consistent: a consent past its time is expired here (and reported) before it is read,
     *  so the raw expiry, status and authorization always agree. */
    expiresAt: (cap) => expireStanding(cap)?.expiresAt ?? null,
  };
}
