/**
 * ConversationRail (v6.6.5 §16/§17) — sibling conversations for ONE Interact
 * surface. Compact on purpose: this is everyday Chat, not Mission Control, so
 * there is no board, no lane, no lifecycle strip (§2.1). It also stays inside
 * Interact — global navigation is untouched and no moving nav marker returns.
 */
import { useState, useSyncExternalStore } from 'react';
import { Toggle } from './ui';
import { attachRepository, setWritePermission, approveVerification, runVerification } from '../utils/interactCoding';
import {
  subscribeConversations, getConversations, activeConversationId,
  setConversationMode, conversationById, archivedView,
} from '../utils/conversationStore';

/**
 * Reads the store directly rather than taking a session object, so any surface
 * can mount it with two props. `useInteractConversation` and this component are
 * two views of the same store, not two copies of the same state.
 */
export function ConversationRail({ surfaceKey, showMode = true }: {
  surfaceKey: string;
  /** §19 — the Chat/Coding toggle. Off for surfaces that are inherently Code. */
  showMode?: boolean;
}) {
  useSyncExternalStore(subscribeConversations, getConversations, getConversations);
  const activeId = activeConversationId(surfaceKey);
  const active = activeId ? conversationById(activeId) : null;
  const [notice] = useState('');

  /* The mode belongs to the live chat, which is not on screen while an archived one is being read. */
  if (!active || !showMode || archivedView(surfaceKey)) return null;
  return (
    <div className="conversation-mode-context" data-surface="interact-conversations">
      {/* v6.6.5.1 §3 — the sibling LIST moved to the navigation rail
          (components/ConversationNavSiblings.tsx), because
          provider → siblings → selected conversation is a navigation
          hierarchy and reading it as a second row of page-body pills is what
          made the durable model look like decoration. What stays here is what
          belongs to the conversation you are already in: its mode, and its
          Coding context. */}
      {showMode && active && (
        /* §19 — Coding is a MODE on this conversation, not another page. The
           transcript is untouched by the switch; only the context panel below
           and the tools the conversation may reach change. §2.1: no board, no
           worker lanes, no job lifecycle strip is coming with it. */
        <div className="conv-mode-row" role="radiogroup" aria-label="Conversation mode">
          {(['chat', 'coding'] as const).map(m => (
            <button key={m} type="button" role="radio" aria-checked={active.mode === m}
              className={`conv-mode-btn ${active.mode === m ? 'on' : ''}`}
              onClick={() => setConversationMode(active.id, m)}
              title={m === 'chat'
                ? 'Everyday conversation: questions, research, files, images.'
                : 'Same conversation, with workspace context: repository, files in context, verification profile and tool permissions.'}>
              {m === 'chat' ? '◇ Chat' : '⌗ Coding'}
            </button>
          ))}
        </div>
      )}
      {showMode && active?.mode === 'coding' && <CodingContextPanel conversationId={active.id} />}
      {notice && <span className="hub-fine" role="status">{notice}</span>}
    </div>
  );
}

/**
 * §20 — Coding mode's compact context panel. Deliberately a summary, not a
 * console: Interact Coding is "a conversation with stronger workspace context",
 * and Mission Control's DAG, worker board and lifecycle strip stay where they
 * are (§2.1). It reads the REAL binding — the repository that is staged, the
 * approved verification profile, the files in context and the write authority —
 * so it can never claim a workspace that is not there.
 */
function CodingContextPanel({ conversationId }: { conversationId: string }) {
  useSyncExternalStore(subscribeConversations, getConversations, getConversations);
  const conversation = conversationById(conversationId);
  const coding = conversation?.coding;
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  if (!coding?.rootId) {
    return (
      <div className="conv-coding" data-panel="coding-context">
        <span className="hub-fine">
          No repository or contained workspace is attached yet. Nothing here can read or write until one is.
        </span>
        <button type="button" className="hub-linkbtn" disabled={busy}
          title="Stage a contained copy of THIS LocAI repository for this conversation. The original is never written. v6.6.5 works with this one repository; choosing among several is not built."
          onClick={async () => {
            setBusy(true);
            const r = await attachRepository(conversationId, { rootId: 'self', label: 'this LocAI repository' });
            setBusy(false);
            setNotice(r.ok ? `Staged ${r.files ?? 0} file(s) into this conversation's own workspace.` : r.error ?? 'Could not stage.');
          }}>{busy ? 'Staging…' : 'Attach this LocAI repository'}</button>
        <span className="hub-fine">
          v6.6.5 works with this LocAI repository only. Choosing among several repositories is not built yet.
        </span>
        {notice && <span className="hub-fine" role="status">{notice}</span>}
      </div>
    );
  }
  return (
    <div className="conv-coding" data-panel="coding-context">
      <span className="hub-fine">
        Workspace: <strong>{coding.rootLabel ?? coding.rootId}</strong>
        {coding.staged?.files ? ` · ${coding.staged.files} file(s) staged` : ''}
        {' · contained copy; the original repository is never written'}
      </span>
      <span className="hub-fine">
        Files in context: {coding.filesInContext.length ? coding.filesInContext.join(', ') : 'none named'}
      </span>
      {/* §20 — APPROVED IS NOT PASSED. The profile line says which checks are
          allowed to run; the result line says what actually happened, and only
          a real run may read "passed". A workspace edit marks a past result
          stale, because it described a tree that no longer exists. */}
      <span className="hub-fine" data-verification={coding.verification?.state ?? (coding.profile ? 'approved' : 'none')}>
        Verification profile: {coding.profile?.required.length
          ? `${coding.profile.required.join(' → ')} — approved, not yet run`
          : 'none approved yet'}
      </span>
      {coding.profile?.required.length && (
        <span className="hub-fine">
          Last run: {!coding.verification ? 'never run'
            : coding.verification.state === 'running' ? 'running…'
            : coding.verification.state === 'passed' ? `passed (${new Date(coding.verification.at).toLocaleTimeString()})`
            : coding.verification.state === 'failed' ? 'failed'
            : coding.verification.state === 'blocked' ? `blocked — ${coding.verification.reason ?? 'the profile could not run'}`
            : coding.verification.state === 'stale' ? 'the workspace changed since the last run — run it again'
            : `could not run — ${coding.verification.reason ?? 'unknown error'}`}
          {'  '}
          <button type="button" className="hub-linkbtn" disabled={busy || coding.verification?.state === 'running'}
            title="Run the approved checks against this conversation's contained copy. Local and free."
            onClick={async () => {
              setBusy(true);
              const r = await runVerification(conversationId);
              setBusy(false);
              setNotice(r.ok ? (r.passed ? 'Verification passed.' : r.blocked ? 'Verification was blocked.' : 'Verification failed.') : r.error ?? 'Could not run verification.');
            }}>Run verification</button>
        </span>
      )}
      {!coding.profile?.required.length && (
        <button type="button" className="hub-linkbtn" disabled={busy}
          title="Approve which checks may run for this conversation. Approving does not run them."
          onClick={async () => {
            setBusy(true);
            const r = await approveVerification(conversationId, ['test'], []);
            setBusy(false);
            setNotice(r.ok ? 'Profile approved. It has not been run yet.' : r.error ?? 'Could not approve that profile.');
          }}>Approve verification profile</button>
      )}
      <Toggle checked={coding.canWrite} onChange={next => setWritePermission(conversationId, next)} label="May write to this workspace" showLabel
        title="Write authority is per conversation. A sibling's permission is not this conversation's permission." />
      {notice && <span className="hub-fine" role="status">{notice}</span>}
    </div>
  );
}
