import {spendingAuthority} from '../utils/fullSendAuthority';
import {jobSpendTruth,spendTruthLabel,unknownAuthorityLabel} from '../utils/hubSpendTruth';
import {ContextChip} from './MissionHeader';
import {jobCostComposition,type HubJob} from '../utils/hub';
import {budgetSnapshot} from '../utils/inferenceBroker';
import {fmtUsd} from '../utils/hubCost';
export function HubSpendStatus({job,part='both',open=false}:{job:HubJob;part?:'both'|'status'|'details';/** v6.8.7.5 Gate 3b — opened from the rail's Money row: the details start open. */open?:boolean}) {
 const authority=spendingAuthority(job);
 const hard=authority.knownCeilingMode==='hard';
 const cost=jobCostComposition(job);
 const truth=jobSpendTruth(job);
 const budget=budgetSnapshot({id:`hub:${job.id}:job`,ceilingUsd:job.settings.jobCeilingUsd,committedUsd:job.totalUsd});
 const status=<><span className="mc-spend-status" data-hub-spend-status title={`Reserved ${fmtUsd(budget.reservedUsd)} · ${job.settings.jobCeilingUsd>0?`${hard ? `${fmtUsd(budget.remainingUsd)} hard headroom` : 'Advisory target'} ${fmtUsd(job.settings.jobCeilingUsd)}`:'No job ceiling'} · Unknown execution remains Unknown`}><strong>{spendTruthLabel(truth)}</strong>{truth.unresolved?' · total unresolved':' spent'}{budget.reservedUsd>0?` · ${fmtUsd(budget.reservedUsd)} reserved`:''}{job.settings.jobCeilingUsd>0?` / ${fmtUsd(job.settings.jobCeilingUsd)}`:''}</span></>;
 const body=<div className="mc-pop-body"><strong>Job economics</strong><dl className="connection-resolved" data-economic-version={budget.version}><div><dt>Settled known</dt><dd>{fmtUsd(budget.settledKnownUsd)}</dd></div><div><dt>Active reservations</dt><dd>{fmtUsd(budget.activeReservationUsd)}</dd></div><div><dt>Unresolved exposure</dt><dd>{budget.unresolvedCount?`${budget.unresolvedCount} request(s) · ${budget.unresolvedExposureUsd==null?'Unknown':fmtUsd(budget.unresolvedExposureUsd)}`:'None recorded'}</dd></div><div><dt>Executable headroom</dt><dd>{hard&&job.settings.jobCeilingUsd>0?fmtUsd(budget.remainingUsd):'Advisory: target does not block dispatch'}</dd></div></dl><span>Expected model subtotal {fmtUsd(cost.modelUsd)} · execution {cost.executionUsd==null?'Unknown':fmtUsd(cost.executionUsd)} · tools {cost.toolUsd==null?'Unknown':fmtUsd(cost.toolUsd)}.</span><span>{spendTruthLabel(truth)} · known reserved {fmtUsd(budget.reservedUsd)} · {hard&&job.settings.jobCeilingUsd>0?`${fmtUsd(budget.remainingUsd)} known headroom`:'Advisory target; no job-total veto'}.</span><span>{truth.unresolved||cost.reservedUsd==null?unknownAuthorityLabel(!!job.settings.allowUnknownSpend,!!job.settings.execution,!!job.settings.execution?.allowUnknownCost):'Complete reported dimensions; provider billing remains the account authority'}. Unknown approval allows unresolved exposure to proceed without counting it as known spend. Total provider cost may exceed the known-cost ceiling. {hard ? 'Known charges and active holds remain enforced; receipts stay on.' : 'The job target warns and continues; approved role wallets and execution allowances remain binding. Receipts stay on.'}</span></div>;
 /* v6.8.7.5 Gate 3b — opened from the rail's Money row, the Spend details body is shown as is (no chip to click again). */
 const details=open?<div data-spend-details-open>{body}</div>:<ContextChip independent id={`spend-${job.id}`} tone="info" label="Spend details">{body}</ContextChip>;
 return part==='status'?status:part==='details'?details:<>{status}{details}</>;
}
