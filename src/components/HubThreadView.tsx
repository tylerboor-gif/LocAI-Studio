// ── HubThreadView.tsx (v6.8.7.5 Gate 2) — THE CONVERSATION ON SCREEN ─────────
//
// One component, four placements: the Job tab (the whole conversation), the
// Room (Crew tab), the Dock (beside the Board) and the Peek (on the face of the
// worker popover and the Task Inspector). It renders `jobThread(job)` filtered
// to everyone, one member or one task, with one reply box and three buttons:
// Send after turn · Steer now · Ask now.
//
// Every button calls hubCommands; whether a button is live, and why not, comes
// from the same place (hubJobActions via `commands.state`). This file decides
// nothing about what is allowed.

import { useEffect, useMemo, useState } from 'react';
import type { HubEngineDeps, HubJob, HubRole } from '../utils/hub';
import { executionRoleForTask } from '../utils/hub';
import { hubCommands } from '../utils/hubCommands';
import { jobThread, waitingOnOwner, type SayMode, type ThreadEntry, type ThreadEntryStatus, type ThreadFilter } from '../utils/hubThread';
import { Button, TextArea } from './ui';

export type ThreadSize = 'job' | 'room' | 'dock' | 'peek';
const PEEK_ENTRIES = 4;
const FOLD_LINES = 3;

const STATUS_WORD: Partial<Record<ThreadEntryStatus, string>> = {
  pass: 'Pass', fail: 'Fail', 'not-run': 'Not run', working: 'Working', done: 'Done', blocked: 'Blocked', stopped: 'Stopped',
  waiting: 'Waiting on you', steering: 'Steering…', queued: 'Queued for the next turn', delivered: 'Delivered', answered: 'Answered', closed: 'Closed',
};
const MODES: Array<{ mode: SayMode; label: string; help: string }> = [
  { mode: 'queue', label: 'Send after turn', help: 'Arrives at the start of this member\'s next turn.' },
  { mode: 'steer', label: 'Steer now', help: 'Reaches the member inside the turn it is working on, at its next tool call.' },
  { mode: 'ask', label: 'Ask now', help: 'A short side question. The member answers without tools and without changing any file.' },
];

/** "Waiting on you" — one mark, used on the member, the task, the Crew tab and the job list. */
export function WaitingMark({ count, className }: { count?: number; className?: string }) {
  return <span className={`hub-waiting ${className ?? ''}`} data-waiting-on-you title="A crew member asked you a question and is waiting for your answer.">Waiting on you{count && count > 1 ? ` · ${count}` : ''}</span>;
}

function who(job: HubJob, from: string): string {
  return from === 'owner' ? 'You' : from === 'locai' ? 'LocAI' : job.roles.find(r => r.id === from)?.name ?? from;
}

function FoldedText({ text, id }: { text: string; id: string }) {
  const [open, setOpen] = useState(false);
  const lines = text.split('\n');
  const long = lines.length > FOLD_LINES || text.length > 320;
  const shown = open || !long ? text : lines.slice(0, FOLD_LINES).join('\n').slice(0, 320);
  return (
    <div className="hub-thread-text" data-thread-text={id}>
      <span>{shown}{!open && long ? '…' : ''}</span>
      {long && <Button variant="quiet" size="sm" className="hub-thread-more" aria-expanded={open} onClick={() => setOpen(o => !o)}>{open ? 'Show less' : 'Show all'}</Button>}
    </div>
  );
}

function Entry({ job, entry, onAnswer, onOpenPrompt }: { job: HubJob; entry: ThreadEntry; onAnswer: (questionId: string, text: string) => string | undefined; onOpenPrompt?: (taskId: string) => void }) {
  const [answer, setAnswer] = useState('');
  const [problem, setProblem] = useState<string>();
  const oneLine = entry.kind === 'check' || entry.kind === 'acceptance';
  const send = () => { const reason = onAnswer(entry.id, answer); setProblem(reason); if (!reason) setAnswer(''); };
  return (
    <li className={`hub-thread-entry k-${entry.kind} ${entry.from === 'owner' ? 'from-owner' : ''} ${entry.status ? `st-${entry.status}` : ''}`} data-thread-entry={entry.kind} data-entry-status={entry.status}>
      <div className="hub-thread-line">
        <span className="hub-thread-who">{who(job, entry.from)}</span>
        <span className="hub-thread-title">{entry.title}</span>
        {entry.status && <span className={`hub-thread-status st-${entry.status}`} data-thread-status={entry.status}>{STATUS_WORD[entry.status]}</span>}
        {oneLine && entry.text && <span className="hub-thread-detail" title={entry.text}>{entry.text.split('\n')[0]}</span>}
        {entry.promptRef && onOpenPrompt && <Button variant="quiet" size="sm" data-thread-prompt={entry.promptRef.taskId} title="Exactly what LocAI told this member for this task." onClick={() => onOpenPrompt(entry.promptRef!.taskId)}>Prompt</Button>}
      </div>
      {!!entry.chips?.length && (
        <div className="hub-thread-chips" aria-label="Tool calls">
          {entry.chips.map((c, i) => <span key={i} className={`hub-thread-chip ${c.ok ? '' : 'bad'}`} data-thread-chip={c.label} title={`${c.detail || c.label}${c.ok ? '' : ' — did not succeed'}`}>{c.label}</span>)}
        </div>
      )}
      {!oneLine && entry.text && <FoldedText text={entry.text} id={entry.id} />}
      {entry.kind === 'question' && entry.status === 'waiting' && (
        <div className="hub-thread-answer" data-thread-answer={entry.id}>
          <TextArea width="full" rows={2} aria-label={`Your answer to ${who(job, entry.from)}`} placeholder="Your answer…" value={answer} onChange={e => setAnswer(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } }} />
          <Button variant="primary" size="sm" data-thread-answer-send onClick={send}>Answer</Button>
          {problem && <span className="hub-thread-problem" role="status">{problem}</span>}
        </div>
      )}
    </li>
  );
}

export function HubThreadView({ job, engine, size, scope = {}, title, onPin, onUnpin, onOpenPrompt }: {
  job: HubJob; engine: HubEngineDeps; size: ThreadSize;
  /** Everyone ({}), one member ({ roleId }) or one task ({ taskId }). */
  scope?: ThreadFilter; title?: string;
  /** Peek only: move this thread into the Board's right column. */
  onPin?: () => void;
  /** Dock only: put the right column back. */
  onUnpin?: () => void;
  onOpenPrompt?: (taskId: string) => void;
}) {
  const commands = useMemo(() => hubCommands(engine), [engine]);
  const all = jobThread(job, scope);
  const entries = size === 'peek' ? all.slice(-PEEK_ENTRIES) : all;
  const lead = job.roles.find(r => r.kind === 'lead') ?? (job.roles.length === 1 ? job.roles[0] : undefined);
  const scopedTask = scope.taskId ? job.tasks.find(t => t.id === scope.taskId) : undefined;
  /* Who the reply box talks to: the member this thread belongs to, else the Lead (the owner can pick someone else). */
  const fixed = scope.roleId ?? (scopedTask ? executionRoleForTask(job, scopedTask) : undefined);
  const [picked, setPicked] = useState<string>();
  useEffect(() => setPicked(undefined), [job.id, scope.roleId, scope.taskId]);
  const toId = fixed ?? (picked && job.roles.some(r => r.id === picked) ? picked : lead?.id);
  const to: HubRole | undefined = job.roles.find(r => r.id === toId);

  const [text, setText] = useState('');
  const [busy, setBusy] = useState<SayMode>();
  const [notice, setNotice] = useState<string>();
  const state = commands.state(job.id);
  const estimate = to && text.trim() ? commands.askEstimate(job.id, to.id, text) : undefined;
  const waiting = waitingOnOwner(job).questions.filter(q => (!scope.roleId || q.roleId === scope.roleId) && (!scope.taskId || q.taskId === scope.taskId));

  const send = async (mode: SayMode) => {
    if (!to || busy) return;
    setBusy(mode); setNotice(undefined);
    if (mode === 'ask') setText('');
    const r = await commands.say(job.id, to.id, text, mode, scope.taskId ? { taskId: scope.taskId } : {});
    setBusy(undefined);
    if (r.ok) { if (mode !== 'ask') setText(''); setNotice(mode === 'queue' ? `${to.name} gets it at the start of its next turn.` : mode === 'steer' ? `${to.name} gets it at its next tool call.` : undefined); }
    else { if (mode === 'ask') setText(t => t || text); setNotice(r.reason); }
  };
  const answer = (questionId: string, value: string) => commands.answer(job.id, questionId, value).reason;

  return (
    <section className={`hub-thread size-${size}`} data-hub-thread={size} data-thread-scope={scope.taskId ? `task:${scope.taskId}` : scope.roleId ? `member:${scope.roleId}` : 'everyone'} aria-label={title ?? 'Conversation'}>
      {(title || onPin || onUnpin) && (
        <header className="hub-thread-head">
          {title && <h3 className="hub-thread-heading">{title}</h3>}
          {!!waiting.length && <WaitingMark count={waiting.length} />}
          {onPin && <Button variant="quiet" size="sm" data-thread-pin title="Keep this conversation open beside the Board." onClick={onPin}>Pin beside the Board</Button>}
          {onUnpin && <Button variant="quiet" size="sm" data-thread-unpin title="Close this conversation and bring the Board's side column back." onClick={onUnpin}>Unpin</Button>}
        </header>
      )}
      {size === 'peek' && all.length > entries.length && <p className="hub-thread-earlier">{all.length - entries.length} earlier {all.length - entries.length === 1 ? 'entry' : 'entries'}. Pin this conversation to read all of it.</p>}
      <ol className="hub-thread-list" aria-live="polite">
        {entries.map(e => <Entry key={e.id} job={job} entry={e} onAnswer={answer} onOpenPrompt={onOpenPrompt} />)}
        {!entries.length && <li className="hub-thread-empty">Nothing said here yet.</li>}
      </ol>
      {to ? (
        <div className="hub-thread-reply" data-thread-reply>
          {!fixed && job.roles.length > 1 && (
            <div className="hub-thread-to" role="group" aria-label="Send to">
              <span className="hub-thread-to-label">To</span>
              {job.roles.map(r => <Button key={r.id} variant={r.id === to.id ? 'secondary' : 'quiet'} size="sm" aria-pressed={r.id === to.id} data-thread-to={r.id} onClick={() => setPicked(r.id)}>{r.icon} {r.name}</Button>)}
            </div>
          )}
          <TextArea width="full" rows={size === 'peek' ? 2 : 3} aria-label={`Message to ${to.name}`} placeholder={`Say something to ${to.name}…`} value={text} onChange={e => setText(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void send('queue'); } }} />
          <div className="hub-thread-send" role="group" aria-label={`How to send to ${to.name}`}>
            {MODES.map(m => {
              const action = state.say(to.id, m.mode);
              const empty = !text.trim();
              const why = !action.enabled ? action.reason : empty ? 'Type a message first.' : m.help;
              return (
                <Button key={m.mode} variant={m.mode === 'queue' ? 'primary' : 'secondary'} size="sm" data-thread-send={m.mode} disabled={!action.enabled || empty || !!busy} title={why} onClick={() => void send(m.mode)}>
                  {busy === m.mode && m.mode === 'ask' ? 'Asking…' : m.label}{m.mode === 'ask' && action.enabled && estimate?.label ? ` · ${estimate.label}` : ''}
                </Button>
              );
            })}
          </div>
          {notice && <p className="hub-thread-notice" role="status" data-thread-notice>{notice}</p>}
        </div>
      ) : <p className="hub-thread-earlier">Add a crew to talk to it.</p>}
    </section>
  );
}
