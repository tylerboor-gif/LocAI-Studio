// ── HubBuildSheet.tsx (v6.8.7.5 Gate 7) — THE ONE CONSENT SHEET AT GO ────────────────────────────────────────────────
//
// For a job started from a GitHub ticket, Go opens this sheet instead of the separate steps it replaces (make a code job,
// stage, pick checks, enable the lane, authorize publishing). It shows which provider runs it, the pack as the existing
// tick-list with its count against the cap and its size, what that provider keeps, the checks, the paths a checkpoint may
// change, and the spend limit. Switching the approval on records exactly what is shown; changing the provider, the pack
// or anything else switches it off again (house rule 2). Approve calls hubCommands.approveBuild and nothing else.
//
// The native macOS dialogs (the publishing grant now, the draft pull request later) are raised by the launcher, unchanged.
// Words and decisions come from utils/hubBuild.ts; this file decides nothing.

import { useEffect, useState, useSyncExternalStore } from 'react';
import type { HubJob } from '../utils/hub';
import type { HubCommands } from '../utils/hubCommands';
import { agreeSheet, changeSheet, chooseLane, isCiMac, disagreeSheet, isAgreed, loadSheetFacts, openSheet, sheetApproveBlock, sheetLines, sheetPack, type LaneInputs, type SheetFacts, type SheetState } from '../utils/hubBuild';
import { useEscape } from '../utils/hubUiHelpers';
import { HubPackList } from './HubPackList';
import { HubLimits } from './HubLimits';
import { Button, ButtonRow, Segmented, Toggle } from './ui';

/* Which job's sheet is open. The two Go buttons (the plan reply and the sticky row) open it; the Hub page renders it. */
let openFor: string | null = null;
const listeners = new Set<() => void>();
const emit = () => { for (const fn of [...listeners]) fn(); };
export function showBuildSheet(jobId: string | null): void { openFor = jobId; emit(); }
export function useBuildSheetJob(): string | null {
  return useSyncExternalStore(fn => { listeners.add(fn); return () => { listeners.delete(fn); }; }, () => openFor, () => openFor);
}

const AMOUNTS = [2, 5, 10, 20];

export function HubBuildSheet({ job, commands, inputs, onClose }: { job: HubJob; commands: HubCommands; inputs: LaneInputs; onClose: () => void }) {
  const [facts, setFacts] = useState<SheetFacts | null>(null);
  const [state, setState] = useState<SheetState | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  useEscape(() => { if (!busy) onClose(); });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- read once per job; the pack list reports its own changes
  useEffect(() => { let live = true; void loadSheetFacts(job.id, inputs).then(f => { if (!live) return; setFacts(f); setState(f.sheet ? openSheet(f.sheet) : null); }); return () => { live = false; }; }, [job.id]);

  const head = (
    <header className="hub-sheet-head">
      <div><strong>Before this job leaves your Mac</strong><div className="hub-fine">{job.name}{job.build?.ticket.number ? ` · issue #${job.build.ticket.number}` : ' · LocAI\'s code, no ticket'}</div></div>
      <button type="button" className="btn btn-ghost hub-sheet-x" onClick={onClose} disabled={busy} aria-label="Close">✕</button>
    </header>
  );
  if (!facts) return <section className="hub-sheet hub-build-sheet is-anchored" role="dialog" aria-label="Consent" data-build-sheet>{head}<div className="hub-sheet-body"><p className="hub-fine" role="status">Reading what would be sent…</p></div></section>;
  if (!facts.ok || !state) return <section className="hub-sheet hub-build-sheet is-anchored" role="dialog" aria-label="Consent" data-build-sheet>{head}<div className="hub-sheet-body"><p role="alert" data-build-sheet-problem>{facts.reason ?? 'The sheet could not be read.'}</p></div></section>;

  const sheet = state.sheet, lines = sheetLines(sheet, facts.pack, !!job.settings.allowUnknownSpend), agreed = isAgreed(state, job), fixed = facts.confirmOnly;
  const baseOk = facts.base?.ok !== false && !!sheet.target, ci = isCiMac(sheet.environmentId);
  /* v6.8.8.4 Gate E (E1): one rule for the button and approveBuild; the CI lane needs no scripts and has no transfer cap. */
  const blocked = sheetApproveBlock(sheet, { agreed, baseOk, baseLine: facts.base?.line, overCap: facts.pack?.overCap });
  const packList = (purpose: 'send' | 'change') => (
    <HubPackList jobId={job.id} purpose={purpose} disabled={busy || fixed} onChange={view => {
      if (!view.ok || !view.pack) return;
      /* The count line always shows the pack as it is now; a pack that differs from the one approved clears the approval. */
      setFacts(f => (f ? { ...f, pack: view.pack, view } : f));
      setState(s => (s && JSON.stringify(sheetPack(s, view).sheet.pack) !== JSON.stringify(s.sheet.pack) ? sheetPack(s, view) : s));
    }} />
  );
  const amounts = [...new Set([...AMOUNTS, sheet.spendLimitUsd])].sort((a, b) => a - b);
  const set = (next: SheetState) => { setState(next); setProblem(undefined); };
  const approve = async () => {
    setBusy(true); setProblem(undefined);
    const r = await commands.approveBuild(job.id, state);
    setBusy(false);
    if (r.ok) { onClose(); return; }
    /* Whatever was refused, the approval does not carry over: the sheet is read again. */
    setState(disagreeSheet(state)); setProblem(r.reason);
  };
  return (
    <section className="hub-sheet hub-build-sheet is-anchored wide" role="dialog" aria-label="Consent" data-build-sheet>
      {head}
      <div className="hub-sheet-body">
        {fixed && <p className="hub-fine" role="status" data-build-sheet-fixed>The plan changed since you approved. The publishing grant is fixed as you approved it; this only approves the plan now shown under the same grant.</p>}
        <div className="hub-build-row" data-build-base>
          <span className="hub-build-label">Where the pull request goes</span>
          {/* Gate 7 corrective — the real target branch; while GitHub's tip of it is not the staged copy's commit, Approve stays off and this says what to do. */}
          <p className={baseOk ? 'hub-fine' : 'hub-attention'} role={baseOk ? undefined : 'alert'} data-build-base-line data-build-base-ok={baseOk ? 'yes' : 'no'}>{facts.base?.line ?? lines.target}</p>
        </div>
        <div className="hub-build-row" data-build-provider>
          <span className="hub-build-label">Who runs it</span>
          <Segmented label="Provider" tabs={facts.lanes.map(l => ({ id: l.id, label: l.label, title: l.enabled ? undefined : `${l.label} is not available: ${l.reason}` }))} value={sheet.environmentId}
            onChange={id => { const lane = facts.lanes.find(l => l.id === id); if (lane && !busy && !fixed) set(chooseLane(state, lane, facts.proposedChecks)); }} />
          <p className="hub-fine" data-build-provider-line>{lines.provider}</p>
          {/* v6.8.8.4 Gate H (H2): a lane that cannot be chosen says so under its own name, not as if it were the chosen lane's. */}
          {/* v6.8.8.5 Gate L (L6): only when the chosen lane cannot run is another lane's absence worth a line; otherwise its
              reason is on its own tab's hover, not under the choice that works. */}
          {!facts.lanes.some(l => l.enabled && l.id === sheet.environmentId) && facts.lanes.filter(l => !l.enabled).map(l => <p key={l.id} className="hub-fine" data-build-lane-off={l.id}>{l.label} is not available: {l.reason}</p>)}
        </div>
        <div className="hub-build-row" data-build-pack>
          <span className="hub-build-label">What is sent</span>
          {ci ? <p className="hub-fine" data-build-push-line>{lines.pack}</p> : packList('send')}
        </div>
        <div className="hub-build-row">
          <span className="hub-build-label">What the provider keeps</span>
          <p className="hub-fine hub-retention" data-retention>{lines.retention}</p>
        </div>
        <div className="hub-build-row" data-build-checks>
          <span className="hub-build-label">Checks</span>
          <p className="hub-fine" data-build-checks-line>{lines.checks}</p>
          <ul className="hub-pack-folders">
            {!isCiMac(sheet.environmentId) && facts.scripts.map(name => (
              <li key={name} className="hub-pack-folder">
                <Toggle checked={sheet.checks.includes(name)} disabled={busy || fixed} label={`Run ${name} in each remote check`}
                  onChange={on => set(changeSheet(state, { checks: on ? [...sheet.checks, name] : sheet.checks.filter(c => c !== name) }))} />
                <span>{name}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="hub-build-row" data-build-paths>
          <span className="hub-build-label">What may change</span>
          <p className="hub-fine" data-build-paths-line>{lines.paths}</p>
          {ci && packList('change')}
          <div className="hub-consent-row hub-fine">
            <Toggle checked={sheet.dependencyChanges} disabled={busy || fixed} label="Allow dependency and build file changes" onChange={on => set(changeSheet(state, { dependencyChanges: on }))} />{' '}
            Allow dependency and build file changes. These run on your Mac when you install or build, so review them before pulling.
          </div>
        </div>
        <div className="hub-build-row" data-build-spend>
          {/* v6.8.8.5 session 3 (Gate U): the label left, the selector right-justified on the same line. */}
          <div className="hub-build-head" data-build-spend-head>
            <span className="hub-build-label">Spend limit</span>
            <Segmented label="Spend limit" tabs={amounts.map(a => ({ id: String(a), label: `$${a}` }))} value={String(sheet.spendLimitUsd)} onChange={id => { if (!busy && !fixed) set(changeSheet(state, { spendLimitUsd: Number(id) })); }} />
          </div>
          <p className="hub-fine" data-build-spend-line>{lines.spend}</p>
        </div>
        <div className="hub-build-row" data-build-limits>
          <span className="hub-build-label">Limits</span>
          <p className="hub-fine">What this job can reach, and what happens then. The ones that can stop it are yours to set.</p>
          <HubLimits job={job} locked={busy} omit={['jobCeilingUsd']} seatFollows={job.consentAt ? undefined : sheet.spendLimitUsd} />
        </div>
        <div className="hub-consent-row hub-fine" data-build-agree>
          <Toggle checked={agreed} disabled={busy || !baseOk} label="I approve exactly what this sheet shows" onChange={on => set(on ? agreeSheet(state, job) : disagreeSheet(state))} />{' '}
          {lines.send}
        </div>
        {!fixed && <p className="hub-fine" data-build-dialogs>{lines.dialogs}</p>}
        {problem && <p role="alert" className="hub-thread-problem" data-build-sheet-problem>{problem}</p>}
      </div>
      <footer className="hub-sheet-foot">
        <Button variant="quiet" disabled={busy} onClick={onClose}>Not now</Button>
        <ButtonRow>
          <Button variant="primary" data-build-approve disabled={busy || !!blocked} title={blocked ?? 'Record this approval, ask macOS for the publishing grant, then run the plan.'} onClick={() => void approve()}>{busy ? 'Waiting for the macOS dialog…' : 'Approve and Go'}</Button>
        </ButtonRow>
      </footer>
    </section>
  );
}
