// ── interactCoding.ts (v6.6.5 §19/§20) — CODING MODE'S WORKSPACE BINDING ─────
//
// Coding mode reuses the substrate that already exists and is already proven:
// Prepared Repository staging, the contained workspace, verification profiles
// and read-before-write permissions, all behind `utils/healClient.ts`. There is
// no second coding engine here, and this file contains no workspace logic — it
// binds a conversation to a workspace and records what that binding is.
//
// WHY IT IS NOT IN conversationStore.ts. The store is provider-neutral and
// transport-free by contract (asserted by tests/v665-interact.ts): it must not
// import a sender, an API or the heal client. The binding needs the heal
// client, so it lives here and writes its results back through the store.
//
// THE WORKSPACE ID IS THE CONVERSATION ID. The heal substrate keys every
// workspace by an opaque id — Mission Control passes a job id. An Interact
// conversation passes its own id, so two conversations under the same provider
// get two genuinely separate contained workspaces, and a conversation's
// workspace dies with it.
//
// PERMISSIONS ARE NOT DEFAULTED ON. `canWrite` starts false and only the owner
// changes it. Mission Control's DAG, worker board and job lifecycle do not come
// with any of this (§2.1) — Interact Coding is a conversation with workspace
// context, not a job.

import { healStageRoot, healStatus, healApproveProfile, healTool, healDiff, healDiscard, healVerify } from './healClient';
import { conversationById, patchConversation, setConversationMode, registerWorkspaceDestroyer } from './conversationStore';

export interface CodingBindResult {
  ok: boolean;
  error?: string;
  baseFingerprint?: string;
  files?: number;
}

/**
 * §20 — attach a Prepared Repository root to this conversation and stage its
 * contained copy. Switching the conversation to Coding mode is part of the same
 * action: a workspace attached to a Chat conversation would be chrome nobody
 * asked for.
 */
export async function attachRepository(
  conversationId: string,
  root: { rootId: string; label?: string },
): Promise<CodingBindResult> {
  const conversation = conversationById(conversationId);
  if (!conversation) return { ok: false, error: 'That conversation no longer exists.' };
  let staged: Record<string, unknown>;
  try {
    staged = await healStageRoot(conversationId, root.rootId);
  } catch (e) {
    return { ok: false, error: `The repository could not be staged (${e instanceof Error ? e.message : String(e)}).` };
  }
  if (staged.ok !== true) {
    return { ok: false, error: String(staged.error ?? 'The repository could not be staged.') };
  }
  patchConversation(conversationId, {
    mode: 'coding',
    coding: {
      rootId: root.rootId,
      rootLabel: root.label ?? root.rootId,
      staged: {
        at: Date.now(),
        baseFingerprint: staged.baseFingerprint ? String(staged.baseFingerprint) : undefined,
        files: typeof staged.files === 'number' ? staged.files : undefined,
      },
      /* Read-only until the owner decides otherwise. */
      canWrite: conversation.coding?.canWrite ?? false,
      filesInContext: conversation.coding?.filesInContext ?? [],
    },
  });
  setConversationMode(conversationId, 'coding');
  return {
    ok: true,
    baseFingerprint: staged.baseFingerprint ? String(staged.baseFingerprint) : undefined,
    files: typeof staged.files === 'number' ? staged.files : undefined,
  };
}

/**
 * §20 — the verification profile for this conversation's workspace, approved
 * through the same contract Mission Control uses. A profile the substrate
 * rejects is not recorded, so the panel cannot claim a profile that will not run.
 */
export async function approveVerification(
  conversationId: string,
  required: string[],
  advisory: string[] = [],
): Promise<{ ok: boolean; error?: string; problems?: string[] }> {
  const conversation = conversationById(conversationId);
  if (!conversation?.coding?.rootId) {
    return { ok: false, error: 'Attach a repository to this conversation first.' };
  }
  const result = await healApproveProfile(conversationId, required, advisory);
  if (!result.ok) return { ok: false, error: 'That verification profile was refused.', problems: result.problems };
  /* Approving a profile is NOT a passing run. Any previous verification result
     is cleared here, because a result that outlived the profile it ran under
     would be the panel telling the owner something that is no longer true. */
  patchConversation(conversationId, c => ({
    coding: { ...c.coding!, profile: { required, advisory }, verification: undefined },
  }));
  return { ok: true };
}

/** §20 — write authority is the owner's to grant, per conversation, explicitly. */
export function setWritePermission(conversationId: string, canWrite: boolean): void {
  const conversation = conversationById(conversationId);
  if (!conversation?.coding) return;
  patchConversation(conversationId, c => ({ coding: { ...c.coding!, canWrite } }));
}

/** §20 — the files this conversation is working from, named not guessed. */
export function setFilesInContext(conversationId: string, files: string[]): void {
  const conversation = conversationById(conversationId);
  if (!conversation?.coding) return;
  patchConversation(conversationId, c => ({ coding: { ...c.coding!, filesInContext: [...new Set(files)] } }));
}

/**
 * Read a file from THIS conversation's contained workspace. Read-before-write
 * is the substrate's rule and is not re-implemented here; this is the read.
 */
export async function readWorkspaceFile(conversationId: string, path: string): Promise<{ ok: boolean; text?: string; error?: string }> {
  const conversation = conversationById(conversationId);
  if (!conversation?.coding?.rootId) return { ok: false, error: 'No workspace is attached to this conversation.' };
  const r = await healTool(conversationId, 'workspace_read', { path }, { canWrite: false });
  return { ok: r.ok !== false, text: typeof r.text === 'string' ? r.text : undefined, error: r.error ? String(r.error) : undefined };
}

/**
 * Write to THIS conversation's contained workspace. Refused unless the owner
 * granted write authority on THIS conversation — a sibling's permission is not
 * this conversation's permission.
 */
export async function editWorkspaceFile(
  conversationId: string,
  args: { path: string; old_text: string; new_text: string },
): Promise<{ ok: boolean; error?: string }> {
  const conversation = conversationById(conversationId);
  if (!conversation?.coding?.rootId) return { ok: false, error: 'No workspace is attached to this conversation.' };
  if (!conversation.coding.canWrite) {
    return { ok: false, error: 'This conversation is read-only. Grant write authority in the Coding panel first.' };
  }
  const r = await healTool(conversationId, 'workspace_edit', args, { canWrite: true });
  /* The tree changed, so any verification result now describes a tree that no
     longer exists. Mark it stale rather than leaving a green tick on screen. */
  if (r.ok !== false) invalidateVerification(conversationId);
  return { ok: r.ok !== false, error: r.error ? String(r.error) : undefined };
}

/** What has changed in this conversation's contained copy, for the panel. */
export async function workspaceSummary(conversationId: string): Promise<{ attached: boolean; changed: number; rootLabel?: string }> {
  const conversation = conversationById(conversationId);
  if (!conversation?.coding?.rootId) return { attached: false, changed: 0 };
  try {
    const d = await healDiff(conversationId);
    return { attached: true, changed: (d.changes ?? []).length, rootLabel: conversation.coding.rootLabel };
  } catch {
    return { attached: true, changed: 0, rootLabel: conversation.coding.rootLabel };
  }
}

/** Is the substrate reachable at all? Used to explain an empty repository list. */
export async function codingSubstrateStatus(conversationId: string): Promise<{ ok: boolean; detail?: string }> {
  try {
    const s = await healStatus(conversationId);
    return { ok: true, detail: s?.staged ? 'workspace staged' : 'no workspace staged yet' };
  } catch (e) {
    return { ok: false, detail: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * §16 — destroy this conversation's contained workspace. Registered with the
 * store below so a hard delete actually removes the staged tree rather than
 * orphaning it on disk with the owner's edits still in it.
 */
export async function destroyWorkspace(conversationId: string): Promise<{ ok: boolean; removed?: boolean; error?: string }> {
  try {
    const r = await healDiscard(conversationId);
    return { ok: r.ok !== false, removed: r.removed, error: r.error };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/* The store is transport-free by contract, so it cannot call the heal client
   itself. It calls this instead, injected once at module load. */
registerWorkspaceDestroyer(destroyWorkspace);

/**
 * §20 — RUN the approved verification profile against this conversation's
 * contained workspace.
 *
 * Approval and execution are deliberately separate: approving says which checks
 * are allowed to run, running says what happened. The panel must never show a
 * pass merely because a profile was chosen, so the result recorded here is the
 * only thing that may be rendered as "passed".
 */
export async function runVerification(
  conversationId: string,
): Promise<{ ok: boolean; passed?: boolean; blocked?: boolean; error?: string; results?: Array<{ script?: string; ok: boolean; output?: string }> }> {
  const conversation = conversationById(conversationId);
  if (!conversation?.coding?.rootId) return { ok: false, error: 'No workspace is attached to this conversation.' };
  const required = conversation.coding.profile?.required ?? [];
  if (!required.length) return { ok: false, error: 'Approve a verification profile for this conversation first.' };

  patchConversation(conversationId, c => ({
    coding: { ...c.coding!, verification: { state: 'running', at: Date.now(), profile: required } },
  }));
  try {
    const r = await healVerify(conversationId, required);
    const results = (r.results ?? []).map(x => ({ script: x.script, ok: x.ok, output: x.output }));
    patchConversation(conversationId, c => ({
      coding: {
        ...c.coding!,
        verification: {
          state: r.blocked ? 'blocked' : r.passed ? 'passed' : 'failed',
          at: Date.now(),
          profile: required,
          reason: r.reason,
          results,
        },
      },
    }));
    return { ok: true, passed: r.passed, blocked: r.blocked, results };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    patchConversation(conversationId, c => ({
      coding: { ...c.coding!, verification: { state: 'errored', at: Date.now(), profile: required, reason: error } },
    }));
    return { ok: false, error };
  }
}

/**
 * A change to the workspace invalidates a verification result: it described the
 * tree as it was. Called after every successful model edit.
 */
export function invalidateVerification(conversationId: string): void {
  const c = conversationById(conversationId);
  if (!c?.coding?.verification) return;
  patchConversation(conversationId, prev => ({
    coding: { ...prev.coding!, verification: { ...prev.coding!.verification!, state: 'stale' } },
  }));
}
