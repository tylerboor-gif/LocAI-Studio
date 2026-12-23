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
export function usePendingFiles(existing: ReadonlyArray<{ name: string; bytes: number }> = [], initial: readonly AttachedFile[] = []) {
  const [files, setFilesState] = useState<AttachedFile[]>(() => [...initial]);   // v6.8.8.4 Gate D2: a prefilled box
  const [problems, setProblems] = useState<string[]>([]);
  const current = useRef<AttachedFile[]>([...initial]);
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

/** The files of a drop, a dropped folder's included (its files, and those of the folders in it). Hidden files are left out;
 *  a folder is read to FOLDER_FILES files, so a whole disk dropped by mistake ends. v6.8.8.12 s1 (Gate B): a folder used to
 *  arrive as one unreadable "file". */
export const FOLDER_FILES = 60;
export async function filesOfDrop(dt: DataTransfer): Promise<File[]> {
  type Entry = { isFile: boolean; isDirectory: boolean; name: string; file?: (ok: (f: File) => void, no: (e: unknown) => void) => void; createReader?: () => { readEntries: (ok: (e: Entry[]) => void, no: (e: unknown) => void) => void } };
  // The entries must be taken in the event itself; the list is empty after it.
  const entries = Array.from(dt.items ?? []).map(i => (i as unknown as { webkitGetAsEntry?: () => Entry | null }).webkitGetAsEntry?.() ?? null), plain = Array.from(dt.files ?? []);
  if (!entries.some(e => e?.isDirectory)) return plain;
  const out: File[] = [];
  const walk = async (e: Entry | null): Promise<void> => {
    if (!e || out.length >= FOLDER_FILES || e.name.startsWith('.')) return;
    if (e.isFile) { const f = await new Promise<File | null>(res => e.file!(res, () => res(null))); if (f) out.push(f); return; }
    const reader = e.createReader!();
    for (;;) { const some = await new Promise<Entry[]>(res => reader.readEntries(res, () => res([]))); if (!some.length) break; for (const x of some) await walk(x); }
  };
  for (const e of entries) await walk(e);
  return out;
}

/** Props that make any element a drop target for files. */
export function useFileDrop(onFiles: (files: ArrayLike<File>) => void) {
  const [dragging, setDragging] = useState(false);
  const has = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');
  return {
    dragging,
    dropProps: {
      onDragOver: (e: DragEvent) => { if (!has(e)) return; e.preventDefault(); setDragging(true); },
      onDragLeave: (e: DragEvent) => { if (e.currentTarget === e.target) setDragging(false); },
      onDrop: (e: DragEvent) => { if (!e.dataTransfer?.files?.length) return; e.preventDefault(); setDragging(false); void filesOfDrop(e.dataTransfer).then(f => { if (f.length) onFiles(f); }); },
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

/** Gate 9 (Ty, 2026-11-19) — files attached to this job that are still held on this Mac, each with Remove. A file the crew
 *  may already read is not listed: it cannot be taken back. */
export function HeldFiles({ job, onRemove }: { job: import('../utils/hub').HubJob; onRemove: (name: string) => Promise<string | undefined> }) {
  const [problem, setProblem] = useState<string>();
  const held = (job.attachments ?? []).filter(a => a.state === 'held' && !a.error);
  if (!held.length) return null;
  return (
    <div className="hub-attach" data-held-files>
      <p className="hub-attach-note">Held on this Mac until you press Go:</p>
      <ul className="hub-attach-list" aria-label="Held files">
        {held.map(a => (
          <li key={a.name} data-held-file={a.name}>
            <span className="hub-attach-name">{a.name}</span> <span className="hub-attach-size">{a.type} · {fmtBytes(a.bytes)}</span>
            <Button variant="quiet" size="sm" aria-label={`Remove ${a.name} from the job`} data-held-remove={a.name} title="Take it off the job. It was never sent anywhere." onClick={() => void onRemove(a.name).then(setProblem)}>Remove</Button>
          </li>
        ))}
      </ul>
      {problem && <p className="hub-attach-problem" role="status">{problem}</p>}
    </div>
  );
}
