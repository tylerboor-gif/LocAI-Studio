import { recordLedger, ensureLedgerLoaded, type LedgerRow } from '../ledger';
import type { TaiSessionV1 } from './sessionProtocol';
import type { TaiPaidConsent } from './sessionController';
import { liveSpendNow, liveSpendReceipt, closeRealtimeSession, recoverRealtimeReceipt, isRealtimeMode, addRealtimeToday } from './brains/realtimeSpend';   // v6.8.8.9 s9 (0.8)

/** One stable economic identity per completed paid connection, never a meter-tick row. */
export function voiceReceipt(session: TaiSessionV1, connectedAt: number, consent: TaiPaidConsent | null): Omit<LedgerRow, 'id' | 'at'> | null {
  const s = session.spend, gpt = s.kind === 'openai-live-minute';   // v6.8.8.13 s5 (B2): GPT Live is billed by the minute too
  if (!consent || (gpt ? session.mode !== 'openai-live' : session.mode !== 'xai-realtime' || s.kind !== 'xai-realtime-minute')) return null;
  return {
    economicRequestId: `tai-voice-${session.sessionId}`, runId: session.sessionId,
    space: 'test-lab', provider: gpt ? 'gpt' : 'xai', model: session.model?.resolved ?? session.model?.requested ?? (gpt ? 'gpt-live-1.2' : 'grok-realtime'),
    operation: 'voice-session', usd: s.estimateUsd ?? 0, spendClassification: 'derived', wallMs: s.elapsedMs,
    // v6.8.8.10 s5 (0.6): the row says which tools the session had (his switches since s3), not "Tools disabled" always.
    note: `${gpt ? 'Derived charge: session time, 15 seconds at least, and its tool model\'s tokens' : 'Derived base charge'}; not settled provider usage or invoice. ${consent.tools?.length ? `Tools on: ${consent.tools.join(', ')}` : 'Tools disabled'}; no audio or transcript retained.`,
    providerUsage: {
      sessionId: session.sessionId, startedAt: session.startedAt, connectedAt, stoppedAt: session.endedAt ?? connectedAt + s.elapsedMs,
      elapsedMs: s.elapsedMs, ratePerMinuteUsd: s.ratePerMinuteUsd ?? 0, rateSource: s.source,
      durationCapMs: consent.capMs, consentedRatePerMinuteUsd: consent.acknowledgedRatePerMinuteUsd ?? 'Unknown',
      egress: session.privacy.egress, toolsEnabled: consent.tools?.length ? consent.tools.join(', ') : 'none', toolChargesUsd: s.toolChargesUsd ?? 'Unknown',
      billingStatus: 'derived-unsettled',
    },
  };
}

export async function recordVoiceReceipt(session: TaiSessionV1, connectedAt: number, consent: TaiPaidConsent | null) {
  const row = voiceReceipt(session, connectedAt, consent);
  if (row) { await ensureLedgerLoaded(); recordLedger(row); addRealtimeToday(session.mode, row.usd); }   // s5 (0.6): the chip's total today
  /* v6.8.8.9 s9 (0.8): a Gemini Live conversation's receipt too, from its usage estimates (Grok's and GPT Live's are the row above); then
     nothing is left open for the next start to write. */
  else if (session.mode === 'gemini-live-free' || session.mode === 'gemini-live-paid') {
    const snap = liveSpendNow(), usage = (session.providerUsage ?? []).map(u => u.estimatedUsd).filter((x): x is number => typeof x === 'number' && Number.isFinite(x));
    if (snap && snap.sessionId === session.sessionId) { const usd = usage.length ? usage.reduce((a, b) => a + b, 0) : snap.usd;
      await ensureLedgerLoaded(); recordLedger(liveSpendReceipt({ ...snap, usd, elapsedMs: Math.max(snap.elapsedMs, (session.endedAt ?? Date.now()) - connectedAt) }, 'ended')); addRealtimeToday(session.mode, usd); }
  }
  if (isRealtimeMode(session.mode)) closeRealtimeSession();
}
/** v6.8.8.9 s9 (0.8): at start, the receipt of a realtime conversation LocAI stopped before it ended, from its last snapshot. */
export async function recoverVoiceReceipt(): Promise<void> {
  const rows: Array<Parameters<typeof recordLedger>[0]> = [];
  recoverRealtimeReceipt(r => { rows.push(r as Parameters<typeof recordLedger>[0]); });
  if (!rows.length) return;
  await ensureLedgerLoaded();
  for (const r of rows) recordLedger(r);
}
