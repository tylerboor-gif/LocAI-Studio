// ── HubRailSpend.tsx (v6.8.8 Gate 0, issue 33) — the settings rail's spend chip in the Hub ──
//
// The rail's per-space spend table had no Hub entry, so the Hub fell through to `money(0)` and always read $0.00. In the
// Hub the chip now reads the open job's settled amount through the same function the job panel's Money row uses
// (`spendTruthLabel(jobSpendTruth(job))`), so the two always match. With no job open it says so instead of a number.

import { useSyncExternalStore } from 'react';
import { getJobs, subscribeJobs } from '../utils/hub';
import { jobSpendTruth, spendTruthLabel } from '../utils/hubSpendTruth';
import { getOpenHubJob, subscribeOpenHubJob } from '../utils/hubOpenJob';

export function HubRailSpend() {
  const id = useSyncExternalStore(subscribeOpenHubJob, getOpenHubJob, getOpenHubJob);
  const jobs = useSyncExternalStore(subscribeJobs, getJobs, getJobs);
  const job = id ? jobs.find(j => j.id === id) ?? null : null;
  const label = job ? spendTruthLabel(jobSpendTruth(job)) : null;
  return (
    <div className="srail-group" data-hub-rail-spend>
      <div className="srail-group-head">Spend</div>
      {job ? (
        <div className="srail-chips">
          <span className="srail-chip" title={`Settled on “${job.name}”: the same figure as Money in the job panel.`}>
            <span className="srail-chip-label">This job</span>
            <span className="srail-chip-value" data-hub-rail-spend-value>{label}</span>
          </span>
        </div>
      ) : <p className="srail-fine" data-hub-rail-spend-none>Open a job in Mission Control to see what it has spent.</p>}
    </div>
  );
}
