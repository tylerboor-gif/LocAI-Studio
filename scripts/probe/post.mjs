// ── scripts/probe/post.mjs (v6.8.6.4 Gate 1b) — post a receipt through LocAI's GitHub integration ──
//
// Uses scripts/github/mutations.mjs: preview, owner presence (the native "Approve this exact GitHub issue write?"
// dialog on the Mac), then one upsert-comment keyed by commit and stage. Re-running the same SHA and stage edits
// the existing comment instead of adding a new one.
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { privacyFindings } from './receipt.mjs';

/**
 * @param mutations  a createGitHubMutations(...) instance
 * @param service    the matching createGitHubService(...) (for the issue version the preview binds to)
 * @param entry      an outbox entry from produceReceipt
 * @param confirm    async (preview) => boolean; the terminal "post this?" question, before the native dialog
 */
export async function postEntry({ mutations, service, entry, confirm }) {
  if (entry.state === 'blocked-privacy' || privacyFindings(entry.comment).length) return { posted: false, reason: 'PRIVACY_BLOCKED' };
  if (!Number.isSafeInteger(entry.issue) || entry.issue < 1) return { posted: false, reason: 'NO_TRACKING_ISSUE' };
  const detail = await service.detail(entry.issue, { fresh: true });
  const operationId = `probe-${entry.receipt.commit.slice(0, 12)}-${randomBytes(6).toString('hex')}`;
  const preview = await mutations.handle({ action: 'preview', operationId, expectedVersion: detail.version, operation: { kind: 'upsert-comment', number: entry.issue, key: entry.key, comment: entry.comment } });
  if (!(await confirm(preview))) { await mutations.handle({ action: 'cancel', previewId: preview.previewId }); return { posted: false, reason: 'OWNER_DECLINED' }; }
  const result = await mutations.handle({ action: 'approve', previewId: preview.previewId, ownerApproved: true });
  return { posted: true, updated: !!result.comment?.updated, commentId: result.comment?.id ?? null, url: result.comment?.id ? `${result.url}#issuecomment-${result.comment.id}` : result.url };
}

/** The real wiring on the owner's Mac: Keychain credential, native approval dialog, a journal of its own. */
export async function macMutations(root) {
  const { createKeychainStore } = await import('../github/credentials.mjs');
  const { createGitHubService } = await import('../github/service.mjs');
  const { createGitHubMutations } = await import('../github/mutations.mjs');
  const { fileJournal } = await import('../github/journal.mjs');
  const store = createKeychainStore();
  const service = createGitHubService({ credentialStore: store });
  // A separate journal file: the running launcher keeps its own journal in memory and would overwrite shared entries.
  const mutations = createGitHubMutations({ service, journal: fileJournal(join(root, '.locai', 'probe', 'github-journal.json')), ownerPresence: review => store.approve(review) });
  return { service, mutations };
}
