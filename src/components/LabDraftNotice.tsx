export function LabDraftNotice({
  prompt,
  onAppend,
  onDismiss,
}: {
  prompt: string | null;
  onAppend: () => void;
  onDismiss: () => void;
}) {
  if (!prompt) return null;
  return (
    <div className="pane-glass tl-draft-notice" role="status">
      <strong>Test Lab draft held</strong>
      <span>Your existing draft was kept. Append this text when ready; nothing has been sent.</span>
      <pre>{prompt}</pre>
      <button className="btn btn-ghost" onClick={onAppend}>
        Append Test Lab draft
      </button>
      <button className="btn btn-ghost" onClick={onDismiss}>
        Dismiss Test Lab draft
      </button>
    </div>
  );
}
