// ── HubSayIt.tsx (v6.8.7.5 Gate 4) — SAY IT: THE BRIEF BOX AND THE PLAN AS ONE REPLY ──
//
// BriefBox   — a job starts from one box, "What do you want?", with optional plain acceptance lines. The crew that
//              picked itself is named under it. "Set it up by hand" opens the older composer.
// PlanReply  — for a small or medium job the plan, its cost, the crew line ("Claude leads, GPT builds, Gemini checks ·
//              change"), the plan check's plain lines and one Go arrive as one reply in the conversation.
//
// Every button that acts on a job calls hubCommands. Words and decisions come from utils/hubBrief.ts, hubSize.ts,
// hubPlanCheck.ts and hubProof.ts; this file decides nothing.

import { useState, type ReactNode } from 'react';
import { useEscape } from '../utils/hubUiHelpers';
import type { HubJob } from '../utils/hub';
import type { HubCommands } from '../utils/hubCommands';
import { crewLine, type PickedCrew } from '../utils/hubBrief';
import type { PlanCheck } from '../utils/hubPlanCheck';
import type { JobSize } from '../utils/hubSize';
import { liveProofOffer, type LiveProofOffer } from '../utils/hubProof';
import { buildConsentNeeded } from '../utils/hubBuild';
import { showBuildSheet } from './HubBuildSheet';
import { Button, ButtonRow, Disclosure, Surface, SurfaceHead, TextArea } from './ui';
import { AttachFiles, useFileDrop, usePendingFiles } from './HubAttach';
import { ProceduresLine } from './HubProcedures';
import type { AttachedFile } from '../utils/hubJobFiles';

export function BriefBox({ crew, onStart, onByHand, onCancel, defaults, onChangeDefaults, estimate }: {
  /** Gate 7 corrective 2 — Start begins a paid planning turn, so the button carries its estimate for what is typed. */
  estimate?: (ask: string, acceptance: string) => string;
  crew: PickedCrew;
  /** Gate 6a — what the job will use (Standalone, tasks at a time, spending), stated in one line; "change" opens the job settings. */
  defaults?: string;
  onChangeDefaults?: () => void;
  /** Starts the job; returns a reason when it could not. Gate 9 — with the files attached in the box (held until Go).
   *  v6.8.8.4 Gate C (C6): `locai` when the "LocAI's code" pill is on: a repository job on LocAI itself. */
  onStart: (ask: string, acceptance: string, files: AttachedFile[], target?: 'job' | 'locai') => string | undefined;
  onByHand: () => void;
  onCancel?: () => void;
}) {
  const [ask, setAsk] = useState('');
  const [acceptance, setAcceptance] = useState('');
  const [problem, setProblem] = useState<string>();
  /* Gate 9 — attach or drop files; they travel with the job and stay on this Mac until Go. */
  const attached = usePendingFiles();
  const drop = useFileDrop(list => void attached.add(list));
  const [locai, setLocai] = useState(false);
  const start = () => setProblem(onStart(ask, acceptance, attached.files, locai ? 'locai' : 'job'));
  const line = crewLine({ roles: crew.roles });
  return (
    <Surface className={`hub-brief${drop.dragging ? ' is-drop-over' : ''}`} data-brief-box aria-labelledby="hub-brief-title" {...drop.dropProps}>
      <SurfaceHead id="hub-brief-title" title="What do you want?" help="Say it in a sentence. The Lead may ask up to two questions, then replies with a plan, its cost and one Go. Nothing is spent on work until you press Go." />
      <TextArea width="full" rows={3} autoFocus aria-labelledby="hub-brief-title" data-brief-ask placeholder="Make a one-page site for my bakery with our opening hours and a contact form." value={ask} onChange={e => setAsk(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && ask.trim()) { e.preventDefault(); start(); } }} />
      <label className="hub-brief-label" htmlFor="hub-brief-acceptance">How will you know it is right? <span className="hub-brief-optional">Optional · one per line</span></label>
      <TextArea id="hub-brief-acceptance" width="full" rows={2} data-brief-acceptance placeholder={'The opening hours are easy to find\nThe form says when a message was sent'} value={acceptance} onChange={e => setAcceptance(e.target.value)} />
      <AttachFiles where="box" files={attached.files} problems={attached.problems} onAdd={list => void attached.add(list)} onRemove={attached.remove}
        note="They travel with the job as job files. The Lead sees their names when it plans; their contents stay on this Mac until you press Go." />
      {/* v6.8.8.4 Gate C (C6): the target pill. On, the ask is a change to LocAI's own code: its copy is the folder's commit,
          it is checked on your CI Mac, and it ends in a draft pull request you review. */}
      <div className="ui-pill-row" role="group" aria-label="What the job works on">
        <button type="button" className={`ui-pill${locai ? ' is-open' : ''}`} aria-pressed={locai} data-brief-target="locai" onClick={() => setLocai(v => !v)}
          title="A change to LocAI's own code: made from its last commit, checked on your CI Mac, ending in a draft pull request.">
          <span className="ui-pill-label">LocAI's code</span>
        </button>
      </div>
      {locai && <p className="hub-brief-crew" data-brief-target-line>A change to LocAI's own code, made from its last commit and checked on your CI Mac. You read the sheet before anything is sent or pushed.</p>}
      <p className="hub-brief-crew" data-brief-crew>{crew.problem ?? `${line}. You can change the crew when the plan arrives.`}</p>
      {defaults && <p className="hub-brief-crew" data-brief-defaults>{defaults}{onChangeDefaults && <> · <Button variant="quiet" size="sm" data-brief-defaults-change title="Open the job settings: where the files live, how many tasks run at once, and spending." onClick={onChangeDefaults}>change</Button></>}</p>}
      <ButtonRow>
        <Button variant="primary" data-brief-start disabled={!ask.trim() || !crew.roles.length} title={!crew.roles.length ? crew.problem : !ask.trim() ? 'Say what you want first.' : 'Create the job and ask the Lead for a plan. Planning is a small paid turn; no work runs until you press Go.'} onClick={start}>{estimate && ask.trim() && crew.roles.length ? `Start · plan ${estimate(ask, acceptance)}` : 'Start'}</Button>
        <Button variant="quiet" data-brief-by-hand title="Choose the Project, files, crew and settings yourself before planning." onClick={onByHand}>Set it up by hand</Button>
        {onCancel && <Button variant="quiet" data-brief-cancel onClick={onCancel}>Cancel</Button>}
      </ButtonRow>
      <ProceduresLine />
      {problem && <p className="hub-brief-problem" role="alert">{problem}</p>}
    </Surface>
  );
}

function CheckLines({ check }: { check: PlanCheck }) {
  return (
    <ul className="hub-plan-check" aria-label="Plan check" data-plan-check={check.ok ? 'pass' : 'fail'}>
      {check.lines.map(l => (
        <li key={l.id} className={l.ok ? 'is-ok' : 'is-bad'} data-plan-check-line={l.id} data-plan-check-ok={l.ok ? 'yes' : 'no'}>
          <span className="hub-plan-check-mark" aria-hidden>{l.ok ? '✓' : '✕'}</span>
          <span>{l.text}.{l.details.map((d, i) => <span key={i} className="hub-plan-check-detail">{d}</span>)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Gate 5 — "Proving this live will call grok-4.7, at most $0.25." Shown before Go starts anything; either answer is recorded. */
function LiveProofAsk({ offer, onAnswer, onBack }: { offer: LiveProofOffer; onAnswer: (approve: boolean) => void; onBack: () => void }) {
  return (
    <div className="hub-live-ask" role="group" aria-label="Live proof" data-live-proof-ask>
      <p className="hub-live-sentence" data-live-proof-sentence>{offer.sentence}</p>
      {offer.unavailable.map(m => <p key={m} className="hub-plan-check-detail" data-live-unavailable={m}>{m} isn’t available on your accounts, so what depends on it will read “not proven”.</p>)}
      <ButtonRow>
        <Button variant="primary" size="sm" data-live-proof="approve" disabled={!offer.callable.length} title={offer.callable.length ? 'Run the job, and let the checks call the named model within this limit.' : 'None of the named models can be called on your accounts.'} onClick={() => onAnswer(true)}>Approve and Go</Button>
        <Button variant="secondary" size="sm" data-live-proof="decline" title="Run the job without calling it. What depends on that model will read “not proven”, never passed." onClick={() => onAnswer(false)}>Go without live proof</Button>
        <Button variant="quiet" size="sm" data-live-proof="back" onClick={onBack}>Back</Button>
      </ButtonRow>
    </div>
  );
}

export function PlanReply({ job, size, check, commands, canGo, goEnabled, goReason, estimate, onChangeCrew, onOpenBoard }: {
  job: HubJob; size: JobSize; check: PlanCheck | null; commands: HubCommands;
  /** The plan is waiting for Go (not yet approved). */
  canGo: boolean; goEnabled: boolean; goReason?: string;
  estimate: string;
  onChangeCrew: () => void; onOpenBoard: () => void;
}) {
  const [problem, setProblem] = useState<string>();
  const [fixing, setFixing] = useState(false);
  const [asking, setAsking] = useState(false);
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  const tasks = job.tasks.filter(t => !t.repairOfTaskId);
  /* Gate 6a — answer the plan in words before Go: a paid Lead turn through revise, its cost shown before sending. */
  const replyCost = canGo ? commands.reviseEstimate(job.id) : null;
  const send = async () => { setSending(true); const r = await commands.revise(job.id, reply); setSending(false); setProblem(r.ok ? undefined : r.reason); if (r.ok) setReply(''); };
  const roleName = (id: string) => job.roles.find(r => r.id === id)?.name ?? id;
  const list = <ol className="hub-plan-tasks" data-plan-tasks>{tasks.map(t => <li key={t.id}><strong>{t.title}</strong> <span className="hub-plan-who">{roleName(t.roleId)}</span></li>)}</ol>;
  const offer = canGo ? liveProofOffer(job) : null;
  const go = (liveProof?: boolean) => {
    const r = commands.go(job.id, liveProof === undefined ? {} : { liveProof });
    /* Gate 7 — a ticket job: Go opens the one consent sheet; nothing is approved or sent by this press. */
    if (r.needsBuildConsent) { setProblem(undefined); setAsking(false); showBuildSheet(job.id); return; }
    setProblem(r.ok ? undefined : r.reason); if (r.ok) setAsking(false);
  };
  const fix = async () => { setFixing(true); const r = await commands.fixPlan(job.id); setFixing(false); setProblem(r.ok ? undefined : r.reason); };
  return (
    <Surface level={2} as="div" className="hub-plan-reply" data-plan-reply={size}>
      {size === 'small' ? list : <Disclosure title={`${tasks.length} task${tasks.length === 1 ? '' : 's'}`} hint="Show the plan" data-plan-expand>{list}</Disclosure>}
      <p className="hub-plan-facts"><span data-plan-cost>Cost: {estimate}</span></p>
      <p className="hub-plan-crew" data-crew-line>{crewLine(job)} · <Button variant="quiet" size="sm" data-crew-change title="Open the Team editor: who does what, on which model, with what ceiling and tools." onClick={onChangeCrew}>change</Button></p>
      {check && <CheckLines check={check} />}
      {canGo && asking && offer ? <LiveProofAsk offer={offer} onAnswer={go} onBack={() => setAsking(false)} /> : (
        <ButtonRow>
          {canGo && <Button variant="primary" size="sm" data-plan-go disabled={!goEnabled || (!!check && !check.ok)} title={check && !check.ok ? 'The plan check found a problem. Ask the Lead to fix it first.' : goReason ?? 'Approve this plan and run it.'}
            onClick={() => (offer && !buildConsentNeeded(job) ? setAsking(true) : go())}>Go · {estimate}</Button>}
          {canGo && check && !check.ok && <Button variant="secondary" size="sm" data-plan-fix disabled={fixing} title="A paid Lead turn: the failed lines are sent to the Lead, which returns a corrected plan." onClick={() => void fix()}>{fixing ? 'Asking the Lead…' : 'Ask the Lead to fix it'}</Button>}
          {size === 'medium' && <Button variant="quiet" size="sm" data-plan-board onClick={onOpenBoard}>Open the Board</Button>}
        </ButtonRow>
      )}
      {canGo && !goEnabled && goReason && (!check || check.ok) && <p className="hub-thread-why" data-plan-go-why>{goReason}</p>}
      {canGo && !asking && (
        <div className="hub-plan-answer" data-plan-answer>
          <TextArea width="full" rows={2} aria-label="Reply to the plan" data-plan-answer-text placeholder="Say what should change in this plan." value={reply} onChange={e => setReply(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && reply.trim() && !sending) { e.preventDefault(); void send(); } }} />
          <ButtonRow>
            <Button variant="secondary" size="sm" data-plan-answer-send disabled={!reply.trim() || sending} title="A paid Lead turn: the Lead reads your reply and returns a revised plan. Nothing runs until you press Go." onClick={() => void send()}>{sending ? 'Asking the Lead…' : `Send to the Lead · ${replyCost?.label ?? 'estimate pending'}`}</Button>
          </ButtonRow>
        </div>
      )}
      {problem && <p className="hub-thread-problem" role="status" data-plan-problem>{problem}</p>}
    </Surface>
  );
}

/**
 * The Team editor as a sheet. It opens in place under the sticky row (the job's tabs and next step stay where they are),
 * from the crew line's "change" and from More › Team. Esc or ✕ closes it.
 */
export function TeamSheet({ jobName, onClose, children }: { jobName: string; onClose: () => void; children: ReactNode }) {
  useEscape(onClose);
  return (
    <section className="hub-sheet hub-team-sheet is-anchored" role="dialog" aria-label="Team" data-team-sheet>
      <header className="hub-sheet-head">
        <div><strong>Team</strong><div className="hub-fine">{jobName} · who does what, on which model, with what ceiling and tools</div></div>
        <button type="button" className="btn btn-ghost hub-sheet-x" onClick={onClose} aria-label="Close">✕</button>
      </header>
      <div className="hub-sheet-body">{children}</div>
    </section>
  );
}
