import { fileBytes, type ExecutionFile } from '../utils/executionFiles';
/* ── FileCard (v5.5.1) — the handback contract ────────────────────────────────
   Every writer (apply_patch, write_file, edit_file, the Roundtable builder) puts
   one of these on its reply. Clicking opens the preview at that file; the pane
   shows the previous versions the write kept. `resolve` is supplied by the
   surface that holds the file, because the card itself carries only the name. */
import type { ProducedFile } from '../types';
import { openPreview, type PreviewRevision } from '../utils/preview';

export function FileCard({ file, resolve }: {
  file: ProducedFile;
  /** Returns the file's current text and history, or null if it is gone. */
  resolve: (name: string) => Omit<ExecutionFile, 'name'> & { revisions?: PreviewRevision[] } | null;
}) {
  const open = () => {
    const cur = resolve(file.name);
    if (!cur) {
      openPreview({ kind: 'file', title: file.name, name: file.name, text: '(this file is no longer in the project)', source: file.by });
      return;
    }
    openPreview({ kind: 'file', title: file.name, name: file.name, text: cur.text, fileId: cur.id, mime: cur.mimeType, revisions: cur.revisions, source: file.by });
  };
  /* v6.1 — outputs must be retrievable: a download beside every card. */
  const download = () => {
    const cur = resolve(file.name); if (!cur) return;
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([fileBytes({ ...cur, name: file.name }) as Uint8Array<ArrayBuffer>], { type: cur.mimeType ?? 'text/plain' })); a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  return (
    <span className="filecard-wrap">
    <button type="button" className="filecard" onClick={open} title="Open in the preview pane">
      <span className="filecard-glyph">{file.created ? '✚' : '✎'}</span>
      <span style={{ minWidth: 0 }}>
        <div className="filecard-name">{file.name}</div>
        <div className="filecard-meta">
          {file.created ? 'created' : `revision ${file.version}`} · {file.bytes.toLocaleString()} bytes · {file.by}
        </div>
      </span>
    </button>
    <button type="button" className="filecard-dl" onClick={download} title="Download this file">⤓</button>

    </span>
  );
}
