// ── HubAttach.tsx (v6.8.7.5 Gate 9, item 1) — ATTACH AND DROP FILES ON THE BOX AND THE THREAD ──
//
// One control, two places: "What do you want?" (files travel with the new job) and the thread's reply box (files join the
// job). Picking or dropping reads the files on this Mac and lists them; nothing is sent anywhere. The limits are stated
// under the button. Rules and words come from utils/hubJobFiles.ts; this file decides nothing.

import { useRef, useState, type DragEvent, type ReactNode } from 'react';
import { ATTACH_LIMITS_TEXT, mergeWithinLimits, readAttachments, type AttachedFile } from '../utils/hubJobFiles';
import { fmtBytes } from '../utils/hubJobExtras';
import { Button } from './ui';

/** Files chosen but not yet attached, with what was left out and why. */
export function usePendingFiles(existing: ReadonlyArray<{ name: string; bytes: number }> = []) {
  const [files, setFilesState] = useState<AttachedFile[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const current = useRef<AttachedFile[]>([]);
  const setFiles = (next: AttachedFile[]) => { current.current = next; setFilesState(next); };
  const add = async (list: ArrayLike<File>) => {
    const read = await readAttachments(list);
    const prev = current.current;
    const merged = mergeWithinLimits([...existing, ...prev.filter(p => !read.files.some(f => f.name === p.name))], read.files);
    setFiles([...prev.filter(p => !merged.accepted.some(f => f.name === p.name)), ...merged.accepted]);
    setProblems([...read.problems, ...merged.problems]);
  };
  return { files, problems, add, remove: (name: string) => setFiles(current.current.filter(f => f.name !== name)), clear: () => { setFiles([]); setProblems([]); } };
}

/** Props that make any element a drop target for files. */
export function useFileDrop(onFiles: (files: FileList) => void) {
  const [dragging, setDragging] = useState(false);
  const has = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');
  return {
    dragging,
    dropProps: {
      onDragOver: (e: DragEvent) => { if (!has(e)) return; e.preventDefault(); setDragging(true); },
      onDragLeave: (e: DragEvent) => { if (e.currentTarget === e.target) setDragging(false); },
      onDrop: (e: DragEvent) => { if (!e.dataTransfer?.files?.length) return; e.preventDefault(); setDragging(false); onFiles(e.dataTransfer.files); },
      'data-file-drop': dragging ? 'over' : 'ready',
    },
  };
}

export function AttachFiles({ where, files, problems, onAdd, onRemove, note, action }: {
  /** Which surface this is on, for tests and the hidden input's name. */
  where: 'box' | 'thread';
  files: readonly AttachedFile[]; problems: readonly string[];
  onAdd: (files: FileList) => void; onRemove: (name: string) => void;
  /** One line on what happens to these files (held until Go, or readable at once). */
  note?: string;
  /** The thread's "Attach to the job" button, when there is one. */
  action?: ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="hub-attach" data-attach={where}>
      <div className="hub-attach-row">
        <Button variant="quiet" size="sm" data-attach-pick title={`Choose files on this Mac. ${ATTACH_LIMITS_TEXT}`} onClick={() => input.current?.click()}>Attach files…</Button>
        <span className="hub-attach-limits" data-attach-limits>or drop them here · {ATTACH_LIMITS_TEXT}</span>
        <input ref={input} type="file" multiple hidden aria-hidden tabIndex={-1} data-attach-input={where} onChange={e => { if (e.target.files?.length) onAdd(e.target.files); e.target.value = ''; }} />
      </div>
      {!!files.length && (
        <ul className="hub-attach-list" aria-label="Files to attach">
          {files.map(f => (
            <li key={f.name} data-attach-file={f.name}>
              <span className="hub-attach-name">{f.name}</span> <span className="hub-attach-size">{fmtBytes(f.bytes)}</span>
              <Button variant="quiet" size="sm" aria-label={`Remove ${f.name}`} data-attach-remove={f.name} onClick={() => onRemove(f.name)}>Remove</Button>
            </li>
          ))}
        </ul>
      )}
      {!!files.length && note && <p className="hub-attach-note" data-attach-note>{note}</p>}
      {!!files.length && action}
      {problems.map(p => <p key={p} className="hub-attach-problem" role="status" data-attach-problem>{p}</p>)}
    </div>
  );
}
