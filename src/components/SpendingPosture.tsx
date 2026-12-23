import { useState } from 'react';
import type { FullSendAuthorization } from '../utils/fullSendAuthority';
import { FULL_SEND_UNCAPPED_DISCLOSURE, type FullSendState } from '../utils/fullSendAuthority';
import { Toggle } from './ui';
import { isSpendPosture, postureCopy, selectedPosture, type SpendPosture } from '../utils/spendPosture';

/* ── v6.8.2.1 Lane C — ONE SPENDING POSTURE (replaces the two owner-facing Unknown switches) ──────────────────────
   Standard: the job's known ceiling is a HARD stop; if a price is Unknown, LocAI asks once for that blocker.
   🤘 Full Send: one explicit, job-scoped authorization, armed here and bound when you approve the plan. Optionally the
   UNCAPPED variant turns the ceiling into an ALERT (never "a cap"). It never grants file, network, credential or tool
   authority. The typed dimensions under it (general Unknown, execution Unknown, ceiling mode) stay separate in storage. */
/** What arming Full Send says and asks, before it is armed. Shared with the new-job page (HubNewJob.tsx). */
export function FullSendConfirm({ ceilingUsd, explicitHard, advisory, onArm, onCancel }: { ceilingUsd: number; explicitHard: boolean; advisory: boolean; onArm: (o: { uncapped: boolean; uncappedConfirmed: boolean }) => void; onCancel: () => void }) {
  const [uncapped, setUncapped] = useState(false), [uncappedOk, setUncappedOk] = useState(false);
  const ceiling = ceilingUsd > 0 ? `$${ceilingUsd.toFixed(2)}` : null;
  return (
    <div className="sp-confirm" role="group" aria-label="Arm Full Send">
      <p><b>Full Send lets this job continue when model, tool or runtime prices are Unknown, without asking again.</b> Unknown charges are recorded as unresolved — never as $0 and never as capped. It covers spending only: files, network, credentials, tools, scope and Stop Job are unchanged.</p>
      <div className="sp-check"><Toggle checked={uncapped} disabled={explicitHard} label="Also remove the hard spending stop" data-full-send-uncapped onChange={v => { setUncapped(v); setUncappedOk(false); }} /> <span>{explicitHard ? 'Hard Stop selected; switch the job posture to Advisory to remove it.' : 'Also remove the hard spending stop'}{!explicitHard && ceiling ? ` (${ceiling} becomes an alert target)` : ''}</span></div>
      {uncapped ? (
        <div className="sp-disclosure" data-uncapped-disclosure>
          <p>{FULL_SEND_UNCAPPED_DISCLOSURE}</p>
          <div className="sp-check"><Toggle checked={uncappedOk} label="I understand Full Send removes the hard spending stop" data-full-send-understood onChange={setUncappedOk} /> <span>I understand.</span></div>
        </div>
      ) : <p className="sp-fine">{ceiling ? `${advisory ? 'Your target stays Advisory; metering and all other authority remain on.' : `Your ${ceiling} Hard Stop is kept for future requests.`}` : 'Without a ceiling, only Unknown-price approval changes.'}</p>}
      <div className="locai-pill-group">
        <button type="button" className="locai-pill sp-arm on" data-full-send-arm disabled={uncapped && !uncappedOk} onClick={() => onArm({ uncapped, uncappedConfirmed: uncapped && uncappedOk })}>Arm Full Send for this job</button>
        <button type="button" className="locai-pill" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

export function SpendingPosture({ fullSend, state, ceilingUsd, legacyUnknownApproved, onArm, onDisarm, onRevokeLegacy, locked, posture, onPosture }: {
  fullSend?: FullSendAuthorization; state: FullSendState; ceilingUsd: number; legacyUnknownApproved?: boolean;
  onArm: (opts: { uncapped: boolean; uncappedConfirmed: boolean }) => void; onDisarm: () => void; onRevokeLegacy?: () => void;
  /** An approved job cannot be upgraded in place. */ locked?: boolean;
  /** v6.8.2.2 Lane A3 — the job-total posture (absent = pre-6.8.2.2 job: hard, inherited). */ posture?: SpendPosture; onPosture?: (next: SpendPosture) => void;
}) {
  const [step, setStep] = useState<'idle' | 'confirm'>('idle');
  const armed = state === 'armed' || state === 'active';
  const explicitHard = isSpendPosture(posture) && posture.mode === 'hard';
  const advisory = (isSpendPosture(posture) && posture.mode === 'advisory') || (!!fullSend?.uncapped && !explicitHard);
  const ceiling = ceilingUsd > 0 ? `$${ceilingUsd.toFixed(2)}` : null;
  return (
    <section className={`spending-posture${armed ? ' is-full-send' : ''}`} data-spending-posture={armed ? 'full-send' : 'standard'} aria-label="Spending posture">
      <header><strong>Spending posture</strong>
        <span className="sp-status" data-full-send-state={state} role="status">
          {state === 'ended' ? 'Full Send ended with this job' : state === 'active' ? '🤘 Full Send · running under this approved plan' : state === 'armed' ? '🤘 Full Send armed · takes effect when you approve the plan' : state === 'disarmed' ? 'Full Send disarmed · Standard for future calls' : 'Standard'}
        </span>
      </header>
      {!armed ? (
        <>
          {(() => {
            /* v6.8.2.2 Lane A3 — ONE target + ONE explicit mode for the job total, chosen in Draft, bound at approval.
               Advisory needs no Full Send; Full Send keeps its separate Unknown-price/runtime consent. */
            const p: SpendPosture = posture && isSpendPosture(posture) ? posture : { schema: 1, mode: 'hard', targetUsd: ceilingUsd, origin: 'legacy-hard' };
            const copy = postureCopy({ ...p, targetUsd: ceilingUsd });
            return <>
              {ceiling ? <div className="locai-pill-group" role="radiogroup" aria-label="Job spending posture" data-hub-posture={p.mode} data-hub-posture-origin={p.origin}>
                {(['advisory', 'hard'] as const).map(m => <button key={m} type="button" role="radio" aria-checked={p.mode === m} className={`locai-pill${p.mode === m ? ' on' : ''}`} data-hub-posture-option={m}
                  disabled={locked || !onPosture} onClick={() => { if (m !== p.mode) onPosture?.(selectedPosture(m, ceilingUsd)); }}>{m === 'advisory' ? 'Advisory' : p.mode === 'hard' ? copy.label : 'Hard Stop'}</button>)}
              </div> : null}
              <p className="sp-line">{ceiling ? (p.mode === 'advisory' ? <><b>Target {ceiling} · Advisory</b> — {copy.summary} Approved role wallets and execution allowances still stop their seats.</> : <><b>Hard Stop {ceiling}</b> — {copy.summary}</>) : <>No job ceiling set — known spend is not stopped by a job total.</>} If a model, tool or runtime price is Unknown, LocAI asks once for that item.</p>
              {ceiling && copy.inherited ? <p className="sp-fine" data-hub-posture-inherited>{copy.inherited}</p> : null}
            </>;
          })()}
          {legacyUnknownApproved && <p className="sp-line">Unknown spend was already approved for this job. <button type="button" className="locai-pill" onClick={onRevokeLegacy}>Revoke</button></p>}
          {!locked && step === 'idle' && <button type="button" className="locai-pill sp-arm" data-full-send-start onClick={() => setStep('confirm')}>🤘 Full Send…</button>}
          {locked && <p className="sp-fine">Full Send is armed before a plan is approved; revise the plan to arm it for a new approval.</p>}
          {!locked && step === 'confirm' && <FullSendConfirm ceilingUsd={ceilingUsd} explicitHard={explicitHard} advisory={advisory} onArm={o => { onArm(o); setStep('idle'); }} onCancel={() => setStep('idle')} />}
        </>
      ) : (
        <>
          <p className="sp-line">{advisory ? <><b>Advisory target.</b> This applies to the job total only. Approved role wallets still stop their seats. {ceiling ? `${ceiling} is an alert target only.` : ''} Known spend may exceed it; Unknown charges may add more. Provider invoices are not capped by LocAI.</> : <>{ceiling ? <><b>Hard Stop {ceiling} kept.</b> </> : null}Unknown-price approval applies to this plan; role wallets and execution allowances still stop at their limits. Charges remain unresolved.</>}</p>
          <p className="sp-fine">Approved role ceilings remain hard stops, including in uncapped Full Send. Job-scoped and plan-bound: a new or revised plan, another job, or a preset never inherits it. Spending only — never files, network, credentials or tools.</p>
          <button type="button" className="locai-pill danger" data-full-send-disarm onClick={onDisarm}>Disarm Full Send{state === 'active' ? ' for future calls' : ''}</button>
          {state === 'active' && <p className="sp-fine">Disarming cannot undo requests already sent to a provider.</p>}
        </>
      )}
    </section>
  );
}
