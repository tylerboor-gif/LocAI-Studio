// ── controls/probeRow.ts (v6.8.7.5 Gate 8) — the row probe stage `hub-tai` reads ──
// Written to LocAI's local telemetry store whenever it changes, for this exact commit: the newest Hub job TIA started, as
// counts and flags (hubProbeRows.ts taiRow). Never Ty's words, a question, an answer or a name (house rule 1).
import type { HubJob } from '../../hub';
import { HUB_TAI_SUITE, probeRowWriter, taiRow, type TaiRow } from '../../hubProbeRows';
import { launcherWaitWorst, openWorst } from '../../launcherPool';
import { hubJobStats, hubSettingsNow, refusedWhileOff } from './bridge';
import { taiSpendToday } from './limits';
import { planCost, taiHubHost, taiHubView } from './taiHub';
import { hubSpeedRow } from './speed';
import { freezesBetween, longTasksBetween } from '../../perf/longTasks';

let write: ReturnType<typeof probeRowWriter<TaiRow>> | null = null;
export function writeTaiHubRow(job: HubJob | null): void {
  const now = Date.now(), s = hubSettingsNow(), from = job?.tai?.startedAt ?? now;
  const row = taiRow(job, { ...s, todayUsd: taiSpendToday(taiHubHost()?.jobs() ?? [], now), refusedWhileOff: refusedWhileOff(), phase: job ? taiHubView(job).phase : '', estimateUsd: job ? planCost(job) : null,
    stats: hubJobStats(job?.id ?? ''), speed: hubSpeedRow() }, job ? openWorst(from, now) as never : null, job ? launcherWaitWorst(from, now) : null, job ? longTasksBetween(from, now) : null);
  (write ??= probeRowWriter<TaiRow>(HUB_TAI_SUITE))(row, job ? { freezes: freezesBetween(from, now) } : {});
}
