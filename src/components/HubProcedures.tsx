// ── HubProcedures.tsx (v6.8.7.5 Gate 9, item 4) — "SAVE HOW THIS WAS DONE", AND THE SAVED PROCEDURES ──
//
// SaveProcedureCard — on an accepted job's conversation: "Save how this was done" drafts a SKILL.md (free, from the job's
//                     own record), shown in an editable box; "Keep this procedure" saves it, "Discard" throws it away.
// ProceduresLine    — under "What do you want?": how many procedures are saved, and "Manage" opens the list, where each
//                     one can be read and deleted. They are kept on this Mac only.
// Every action calls hubCommands or utils/hubProcedures.ts; this file decides nothing.

import { useEffect, useState } from 'react';
import type { HubJob } from '../utils/hub';
import type { HubCommands } from '../utils/hubCommands';
import { deleteProcedure, ensureProceduresLoaded, jobAccepted, listProcedures, subscribeProcedures, type SavedProcedure } from '../utils/hubProcedures';
import { HubSheet } from './HubMissionControlUI';
import { Button, ButtonRow, Disclosure, TextArea } from './ui';

export const PROCEDURES_WHERE = 'Saved procedures are kept on this Mac only. A Lead sees their names and descriptions when it plans a job you start from the box; the crew gets the full steps of the one it chooses, after you press Go.';

function useProcedures(): SavedProcedure[] {
  const [list, setList] = useState<SavedProcedure[]>(listProcedures());
  useEffect(() => { const off = subscribeProcedures(() => setList(listProcedures())); void ensureProceduresLoaded().then(() => setList(listProcedures())); return off; }, []);
  return list;
}

export function ProceduresSheet({ onClose }: { onClose: () => void }) {
  const list = useProcedures();
  const [confirm, setConfirm] = useState<string>();
  return (
    <HubSheet title="Saved procedures" subtitle={PROCEDURES_WHERE} onClose={onClose}>
      {!list.length && <p className="hub-fine" data-procedures-empty>None saved yet. After you accept a job (or a ticket job has its draft pull request), open its conversation and press “Save how this was done”.</p>}
      <ul className="hub-procedures" aria-label="Saved procedures">
        {list.map(p => (
          <li key={p.name} data-procedure={p.name}>
            <div><strong>{p.name}</strong><div className="hub-fine">{p.description}</div>{p.fromJobName && <div className="hub-fine">From “{p.fromJobName}”, {new Date(p.savedAt).toLocaleDateString()}</div>}</div>
            <Disclosure title="Read it" hint="The whole SKILL.md"><pre className="hub-procedure-text">{p.text}</pre></Disclosure>
            {confirm === p.name ? (
              <ButtonRow>
                <Button variant="danger" size="sm" data-procedure-delete-confirm={p.name} onClick={() => void deleteProcedure(p.name).then(() => setConfirm(undefined))}>Delete “{p.name}”</Button>
                <Button variant="quiet" size="sm" onClick={() => setConfirm(undefined)}>Keep it</Button>
              </ButtonRow>
            ) : <Button variant="quiet" size="sm" data-procedure-delete={p.name} title="Remove it from this Mac. Jobs that already used it keep their copy." onClick={() => setConfirm(p.name)}>Delete</Button>}
          </li>
        ))}
      </ul>
    </HubSheet>
  );
}

/** "Saved procedures: 2 · Manage" under the box. */
export function ProceduresLine() {
  const list = useProcedures();
  const [open, setOpen] = useState(false);
  return (
    <p className="hub-brief-crew" data-procedures-line>
      Saved procedures: {list.length ? `${list.length} · a Lead sees their names and picks one that matches` : 'none yet'} · <Button variant="quiet" size="sm" data-procedures-manage onClick={() => setOpen(true)}>Manage</Button>
      {open && <ProceduresSheet onClose={() => setOpen(false)} />}
    </p>
  );
}

/** On an accepted job: draft, edit, keep or discard. */
export function SaveProcedureCard({ job, commands }: { job: HubJob; commands: HubCommands }) {
  const draft = job.procedure?.draft;
  const [text, setText] = useState(draft?.text ?? '');
  const [problem, setProblem] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [manage, setManage] = useState(false);
  useEffect(() => { setText(draft?.text ?? ''); }, [draft?.at]); // eslint-disable-line react-hooks/exhaustive-deps -- a new draft replaces the box
  if (!jobAccepted(job)) return null;
  const saved = job.procedure?.savedName;
  return (
    <li className="hub-thread-entry k-procedure" data-thread-entry="procedure" data-save-procedure={draft ? 'draft' : saved ? 'saved' : 'offer'}>
      <div className="hub-thread-line"><span className="hub-thread-who">LocAI</span><span className="hub-thread-title">{saved ? `Saved as “${saved}”` : 'Save how this was done'}</span></div>
      {!draft && (
        <div className="hub-thread-answer">
          <ButtonRow>
            <Button variant="secondary" size="sm" data-procedure-draft title="Write a SKILL.md from this job: its steps, how it was proven and the pitfalls its repairs revealed. Free; nothing is kept until you approve it." onClick={() => { const r = commands.draftProcedure(job.id); setProblem(r.ok ? undefined : r.reason); }}>{saved ? 'Save it again' : 'Save how this was done'}</Button>
            <Button variant="quiet" size="sm" data-procedures-manage onClick={() => setManage(true)}>Saved procedures</Button>
          </ButtonRow>
        </div>
      )}
      {draft && (
        <div className="hub-thread-answer">
          <p className="hub-fine">A SKILL.md in the open Agent Skills format: a name, a description, then the steps and the pitfalls. Edit it if you like. {PROCEDURES_WHERE}</p>
          <TextArea width="full" rows={14} aria-label="The procedure" data-procedure-text value={text} onChange={e => setText(e.target.value)} />
          <ButtonRow>
            <Button variant="primary" size="sm" data-procedure-keep disabled={saving || !text.trim()} onClick={() => { setSaving(true); void commands.keepProcedure(job.id, text).then(r => { setSaving(false); setProblem(r.ok ? undefined : r.reason); }); }}>{saving ? 'Saving…' : 'Keep this procedure'}</Button>
            <Button variant="quiet" size="sm" data-procedure-discard onClick={() => { commands.discardProcedure(job.id); setProblem(undefined); }}>Discard</Button>
          </ButtonRow>
        </div>
      )}
      {problem && <p className="hub-thread-problem" role="status" data-procedure-problem>{problem}</p>}
      {manage && <ProceduresSheet onClose={() => setManage(false)} />}
    </li>
  );
}
