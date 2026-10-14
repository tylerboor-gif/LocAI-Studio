import { recordLedger, ensureLedgerLoaded, type LedgerRow } from '../ledger';
import type { TaiSessionV1 } from './sessionProtocol';
import type { TaiPaidConsent } from './sessionController';

/** One stable economic identity per completed paid connection, never a meter-tick row. */
export function voiceReceipt(session: TaiSessionV1, connectedAt: number, consent: TaiPaidConsent | null): Omit<LedgerRow, 'id' | 'at'> | null {
  if (session.mode !== 'xai-realtime' || session.spend.kind !== 'xai-realtime-minute' || !consent) return null;
  const s = session.spend;
  return {
    economicRequestId: `tai-voice-${session.sessionId}`, runId: session.sessionId,
    space: 'test-lab', provider: 'xai', model: session.model?.resolved ?? session.model?.requested ?? 'grok-realtime',
    operation: 'voice-session', usd: s.estimateUsd ?? 0, spendClassification: 'derived', wallMs: s.elapsedMs,
    note: 'Derived base charge; not settled provider usage or invoice. Tools disabled; no audio or transcript retained.',
    providerUsage: {
      sessionId: session.sessionId, startedAt: session.startedAt, connectedAt, stoppedAt: session.endedAt ?? connectedAt + s.elapsedMs,
      elapsedMs: s.elapsedMs, ratePerMinuteUsd: s.ratePerMinuteUsd ?? 0, rateSource: s.source,
      durationCapMs: consent.capMs, consentedRatePerMinuteUsd: consent.acknowledgedRatePerMinuteUsd ?? 'Unknown',
      egress: session.privacy.egress, toolsEnabled: 'none', toolChargesUsd: s.toolChargesUsd ?? 'Unknown',
      billingStatus: 'derived-unsettled',
    },
  };
}

export async function recordVoiceReceipt(session: TaiSessionV1, connectedAt: number, consent: TaiPaidConsent | null) {
  const row = voiceReceipt(session, connectedAt, consent);
  if (row) { await ensureLedgerLoaded(); recordLedger(row); }
}
