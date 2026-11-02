// ── senses/notes.ts (v6.8.6.2 Gate E) — Apple Notes through the owner's two reserved shortcuts ───────────────────────
//   `minutes.notes-send`  "TAI Save to Notes" — copies text (minutes, or a note the owner dictates) into Apple Notes.
//   `notes.read`          "TAI Read Note" — returns the body of the newest note whose title contains its input. It is
//                         the independent channel that verifies a save; it is never offered as a tool or approval.
// Both run only through the governed dispatcher; the shortcut layer refuses any other name for these auth kinds.
import { registerCapabilityExecutor } from '../capabilities/dispatch';
import { runShortcut, ShortcutRunError, NOTES_SHORTCUT, READ_NOTE_SHORTCUT } from './shortcuts';

registerCapabilityExecutor('minutes.notes-send', async (args, { signal }) => {
  const body = String(args.body ?? '').slice(0, 24000);
  if (!body.trim()) throw new Error('There is nothing to save.');
  const r = await runShortcut(NOTES_SHORTCUT, body, { auth: { kind: 'notes' }, signal });
  return { value: r, evidence: { outcome: r.outcome } };
});
/** Gate S R2: what one read-back saw, by kind (no note text): the verifier and the smoke panel tell these apart. */
export type ReadBackKind = 'found' | 'empty' | 'permission' | 'shortcut-failed' | 'timed-out' | 'not-text' | 'unavailable';
export function readBackKind(outcome: string, stderr = ''): ReadBackKind {
  if (outcome === 'ok') return 'found';
  if (outcome === 'empty') return 'empty';
  if (outcome === 'non-text' || outcome === 'non-utf8') return 'not-text';
  if (outcome === 'timed-out' || outcome === 'runner-lost') return 'timed-out';
  if (outcome === 'nonzero-exit' && /not (?:been )?(?:allowed|permitted)|permission|privacy|access to (?:your )?notes|denied/i.test(stderr)) return 'permission';
  if (outcome === 'nonzero-exit') return 'shortcut-failed';
  return 'unavailable';
}
export const READ_BACK_REASON: Record<Exclude<ReadBackKind, 'found'>, string> = {
  empty: '“TAI Read Note” ran but returned nothing for that title (no matching note found, or the shortcut outputs a note object instead of its text).',
  permission: '“TAI Read Note” was not allowed to read Notes. Run it once in the Shortcuts app and allow access.',
  'shortcut-failed': '“TAI Read Note” failed.',
  'timed-out': '“TAI Read Note” took too long and was stopped.',
  'not-text': '“TAI Read Note” returned something that is not text; it must output the note’s body as text.',
  unavailable: '“TAI Read Note” could not run.',
};
registerCapabilityExecutor('notes.read', async (args, { signal }) => {
  const title = String(args.title ?? '').trim().slice(0, 200);
  if (!title) throw new Error('A note is found by words in its title.');
  // Gate S R2: an empty answer is a result ("nothing found"), so the verifier retries it as not-found; a permission or
  // shortcut failure is an error with its own reason. Receipts carry kinds, times and sizes, never the note's text.
  try {
    const r = await runShortcut(READ_NOTE_SHORTCUT, title, { auth: { kind: 'read-note' }, signal, deadlineMs: 60000 });
    const text = r.outcome === 'ok' ? (r.text ?? '') : '';
    const kind = r.outcome === 'ok' ? (text.trim() ? 'found' : 'empty') : readBackKind(r.outcome, r.stderr);
    return { value: text, evidence: { text: text.slice(0, 24000), readBack: { kind, ms: r.ms, outputBytes: r.outputBytes, titleChars: title.length } } };
  } catch (e) {
    if (e instanceof ShortcutRunError && e.outcome === 'empty') return { value: '', evidence: { text: '', readBack: { kind: 'empty', ms: e.result.ms, outputBytes: 0, titleChars: title.length } } };
    if (e instanceof ShortcutRunError) { const kind = readBackKind(e.outcome, e.result.stderr); throw new Error(`${READ_BACK_REASON[kind === 'found' ? 'unavailable' : kind]} ${kind === 'shortcut-failed' || kind === 'unavailable' ? e.message : ''}`.trim()); }
    throw e;
  }
});

/** "TAI, save this to Notes: …" / "save a note: …" — the text after the colon becomes the note (its first line is the
 *  note's title in Apple Notes). Questions and talk about notes are not requests. */
export function notesSaveRequest(text: string): { body: string; title: string } | null {
  const t = text.trim().replace(/^(?:(?:hey|ok(?:ay)?)\s+)?(?:tai|thai|ty|tie)[\s,.:!-]+/i, '').replace(/^(?:please\s+)?(?:can you\s+|could you\s+)?/i, '');
  const m = /^(?:save|put|add|write)\s+(?:this|that|it|a\s+note)?\s*(?:to|in|into|on)?\s*(?:my\s+)?(?:apple\s+)?notes?\s*[:—–-]\s*([\s\S]{2,20000})$/i.exec(t)
    ?? /^(?:make|take|save|write)\s+a\s+note\s*[:—–-]\s*([\s\S]{2,20000})$/i.exec(t);
  if (!m) return null;
  const body = m[1].trim();
  const title = body.split('\n')[0].trim().slice(0, 120);
  return body && title ? { body, title } : null;
}
