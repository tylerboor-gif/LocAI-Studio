// ── conversationActions.ts — WHAT THE OWNER DOES TO ONE CONVERSATION ─────────
// The page header, the navigation list and the archived reader offer the same
// three gestures, so the wording of the question and the save live here once.
// Each is saved at once rather than on the store's debounce: a reload right
// after deleting a conversation must not bring it back.
import {
  archiveConversation, unarchiveConversation, deleteConversation, flushConversations,
  type InteractConversation,
} from './conversationStore';

export function archiveNow(c: InteractConversation): void {
  archiveConversation(c.id);
  void flushConversations();
}
/** Back to the live list, and selected. */
export function restoreNow(c: InteractConversation): void {
  unarchiveConversation(c.id);
  void flushConversations();
}
/** Permanent, so it asks first. Returns whether it was deleted. */
export function deleteAfterConfirm(c: InteractConversation): boolean {
  const { ok } = deleteConversation(c.id, window.confirm(
    `Delete “${c.title}” permanently? ${c.archived ? 'There is no way back.' : 'Archive keeps it instead.'}`,
  ));
  if (ok) void flushConversations();
  return ok;
}
