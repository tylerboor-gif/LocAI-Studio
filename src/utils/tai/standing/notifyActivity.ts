// ── standing/notifyActivity.ts (v6.8.8.6 session 3, Gate N) — every notification is a row in TIA Activity ──────────────
// Before: a notification TIA showed or scheduled left a count (notificationsShown) and nothing Ty could read back. Now each
// one is an Activity row: what it said, when it shows, and why she spoke (the reason speakUp.ts gave, or the ten-minute
// mark). A backup that is withdrawn later (the page handled the mark, the event moved or was deleted) gets a note on its
// row. These rows are TIA Activity only: nothing here is a consent, an approval or a grant, and nothing is written to the
// consent ledger (capabilities/dispatch.ts); the notification itself is not a capability Ty can grant or revoke.
// The row id is fixed by the notification id and the time it shows, so a page reload that schedules the same backup again
// finds its row already there (the store refuses a second entry under an id) and Ty sees one row, not two.
import { activityAppend, activityEvent, type ActivityEntryInput } from '../activity/client';

export const NOTIFY_CAPABILITY = 'tia.notify', NOTIFY_METHOD = 'locai-notify';
export type NotifyPath = 'native' | 'browser';

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
/** The Activity row id for one notification shown (or to be shown) at one time. Pure. */
export function notifyEntryId(notificationId: string, at: number): string {
  const tail = `-${Math.round(at)}`;
  return `act-notify-${slug(notificationId).slice(0, 80 - 'notify-'.length - tail.length) || 'tia'}${tail}`;
}
const clock = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export interface NotifyFact {
  /** the notification id (before NotifyModule's prefix) */
  id: string;
  body: string;
  /** why she spoke, in words (speakUp's reason, or the ten-minute mark) */
  why: string;
  /** when it was asked */
  at: number;
  /** a scheduled backup: when macOS shows it */
  showAt?: number | null;
  path: NotifyPath;
  /** macOS (or the browser) accepted it */
  ok: boolean;
}

/** The Activity row for one notification. Pure. */
export function notifyEntry(f: NotifyFact): ActivityEntryInput {
  const scheduled = f.showAt != null && f.showAt > f.at;
  const when = scheduled ? f.showAt! : f.at;
  return {
    id: notifyEntryId(f.id, when), createdAt: f.at, capabilityId: NOTIFY_CAPABILITY, method: NOTIFY_METHOD, effect: 'send',
    title: scheduled ? `A notification for ${clock(when)}` : 'A notification',
    status: f.ok ? 'ran' : 'failed',
    reason: f.ok ? (scheduled ? `Scheduled for ${clock(when)}.` : 'Shown.') : (f.path === 'native' ? 'macOS did not take it.' : 'The browser did not show it.'),
    why: { turnId: null, sessionId: null, paraphrase: f.why, requestedBy: 'tia', origin: 'local' },
    where: { app: f.path === 'native' ? 'LocAI Senses' : 'browser', shortcut: null, module: f.path === 'native' ? 'notify' : null },
    approval: null,
    inputs: f.body.slice(0, 200),
    verification: { spec: null, channel: null }, duplicateKey: null, undo: null, money: null, globalLedgerRefs: [],
    evidence: { notificationId: f.id, path: f.path, showAt: scheduled ? when : null },
  };
}

type Append = (e: ActivityEntryInput) => Promise<unknown>;
type Note = (entryId: string, text: string) => Promise<unknown>;
type Verify = (entryId: string, reason: string) => Promise<unknown>;
const verifyDefault: Verify = (id, reason) => activityEvent(id, 'verification', { outcome: 'verified', reason, basis: 'deterministic' });
let verifyImpl: Verify = verifyDefault;
let appendImpl: Append = e => activityAppend(e, AbortSignal.timeout(3000));
let noteImpl: Note = (id, text) => activityEvent(id, 'note', { text });
/** Tests only. */
export function setNotifyActivityForTests(o: { append?: Append; note?: Note; verify?: Verify } | null): void {
  verifyImpl = o?.verify ?? (o ? async () => undefined : verifyDefault);
  appendImpl = o?.append ?? (e => activityAppend(e, AbortSignal.timeout(3000)));
  noteImpl = o?.note ?? ((id, text) => activityEvent(id, 'note', { text }));
}

/** Record one notification. Never throws. A row already there (the same backup scheduled again after a reload) is kept. */
export async function recordNotify(f: NotifyFact): Promise<string> {
  const e = notifyEntry(f);
  try {
    await appendImpl(e);
    // What can be checked is checked: macOS (or the browser) took it. Whether Ty saw it cannot be read back. Without this
    // event a row that ran reads "checking" for ever (activity.mjs fold).
    if (f.ok) await verifyImpl(e.id, f.path === 'native' ? 'macOS accepted it.' : 'The browser showed it.');
  } catch { /* already recorded, or the store is not running: the notification still stands */ }
  return e.id;
}
/** Note on a scheduled backup's row that it was withdrawn, and why. Never throws. */
export async function recordWithdrawn(notificationId: string, showAt: number, why: string): Promise<void> {
  try { await noteImpl(notifyEntryId(notificationId, showAt), `Withdrawn: ${why}`); } catch { /* no row (scheduled before this build) */ }
}
