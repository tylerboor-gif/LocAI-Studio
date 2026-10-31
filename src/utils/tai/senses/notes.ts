// ── senses/notes.ts (v6.8.6.2 Gate E) — Apple Notes through the owner's two reserved shortcuts ───────────────────────
//   `minutes.notes-send`  "TAI Save to Notes" — copies text (minutes, or a note the owner dictates) into Apple Notes.
//   `notes.read`          "TAI Read Note" — returns the body of the newest note whose title contains its input. It is
//                         the independent channel that verifies a save; it is never offered as a tool or approval.
// Both run only through the governed dispatcher; the shortcut layer refuses any other name for these auth kinds.
import { registerCapabilityExecutor } from '../capabilities/dispatch';
import { runShortcut, NOTES_SHORTCUT, READ_NOTE_SHORTCUT } from './shortcuts';

registerCapabilityExecutor('minutes.notes-send', async (args, { signal }) => {
  const body = String(args.body ?? '').slice(0, 24000);
  if (!body.trim()) throw new Error('There is nothing to save.');
  const r = await runShortcut(NOTES_SHORTCUT, body, { auth: { kind: 'notes' }, signal });
  return { value: r, evidence: { outcome: r.outcome } };
});
registerCapabilityExecutor('notes.read', async (args, { signal }) => {
  const title = String(args.title ?? '').trim().slice(0, 200);
  if (!title) throw new Error('A note is found by words in its title.');
  const r = await runShortcut(READ_NOTE_SHORTCUT, title, { auth: { kind: 'read-note' }, signal, deadlineMs: 60000 });
  return { value: r.text ?? '', evidence: { text: (r.text ?? '').slice(0, 24000) } };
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
