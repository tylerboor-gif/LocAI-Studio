// v6.8.7.5 Gate 6a — the ledger row for a call a finished artifact made while the owner used it (owner play).
//
// Before: the viewer wrote telemetry only, filed under "artifact:<id>", so a completed Grok move never reached the ledger and
// was absent from its job's spend list. Now it is a ledger row (the ledger also records the telemetry) under the job that
// produced the artifact. An unpriced call stays "unknown", never $0.
import type { RuntimeDeps } from './artifactRuntimeHost';

type Spend = Parameters<RuntimeDeps['recordSpend']>[0];

export function ownerPlayLedgerRow(r: Spend) {
  return {
    space: 'artifact-runtime', provider: r.provider, model: r.model,
    usd: r.usd ?? 0, spendClassification: r.usd == null ? 'unknown' as const : 'measured' as const,
    jobId: r.jobId ?? `artifact:${r.artifactId}`, taskId: `r${r.revision}`,
    operation: 'owner-play', note: 'Owner play: a call the finished artifact made',
  };
}
