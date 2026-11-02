/**
 * v6.8.6.3 Stage 1 — Diagnostics › Reliability & speed. One read-only card for what this build hardened, each fact
 * read when the card opens (and on Refresh), never polled in the background:
 *   - Zero-egress and whether TAI's cloud settings could be read (A04);
 *   - actions not yet in TAI Activity (A03);
 *   - Qwen: its probed features (prefill abort, prefix cache), self-restarts and the last cancellations with their causes
 *     (§3.1);
 *   - TAI's voice readiness (§3.2);
 *   - the last replies' timings: routing, prompt tokens (and how many came from the prefix cache), prompt processing,
 *     first audio and the longest gap between sentences (§3.5, §3.2b).
 */
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import type { TaiSessionV1 } from '../utils/tai/sessionProtocol';
import { loadCloudPrefs, subscribeCloudPrefs, cloudPrefsRevision } from '../utils/tai/cloudPrefs';
import { pendingSummary, subscribePendingActivity, pendingActivityRevision } from '../utils/tai/capabilities/pendingActivity';
import { checkVoiceReadiness, voiceReadinessLabel, type VoiceReadiness } from '../utils/tai/voiceReadiness';

type QwenStatus = { state?: string; features?: Record<string, { enabled?: boolean; reason?: string; probeCachedTokens?: number }>; restarts?: Array<{ at: number; cause: string; outcome: string }>; cancels?: Array<{ at: number; cause: string; outcome: string; prefillWaitMs?: number }> };
const ms = (n?: number | null) => n == null ? '—' : n >= 1000 ? `${(n / 1000).toFixed(1)} s` : `${Math.round(n)} ms`;

export function TaiReliabilityCard({ session, voiceId }: { session: TaiSessionV1; voiceId?: string | null }) {
  useSyncExternalStore(subscribeCloudPrefs, cloudPrefsRevision, cloudPrefsRevision);
  useSyncExternalStore(subscribePendingActivity, pendingActivityRevision, pendingActivityRevision);
  const cloud = loadCloudPrefs(), pending = pendingSummary();
  const [qwen, setQwen] = useState<QwenStatus | null>(null), [voice, setVoice] = useState<VoiceReadiness | null>(null), [error, setError] = useState('');
  const refresh = useCallback(async () => {
    setError('');
    try {
      const r = await fetch('/launcher/tai/local/status', { headers: { 'X-LocAI-Client': 'locai-app' } });
      const s = await r.json();
      setQwen({ state: s.state, features: s.health?.features ?? {}, restarts: s.restarts ?? [], cancels: s.cancels ?? [] });
    } catch (e) { setError(`Qwen status unavailable: ${String((e as Error).message ?? e).slice(0, 120)}`); }
    setVoice(await checkVoiceReadiness(voiceId));
  }, [voiceId]);
  useEffect(() => { void refresh(); }, [refresh]);
  const replies = session.turns.filter(t => t.role === 'assistant').slice(-5).reverse();
  const f = qwen?.features ?? {};
  return <section className="ttune-card ttune-diag-card tai-reliability" aria-labelledby="tai-reliability-h" data-tai-reliability>
    <header className="ttune-card-head"><h3 id="tai-reliability-h">Reliability &amp; speed</h3><p>What this build hardened, read now. Nothing here changes a setting.</p></header>
    <dl className="tai-reliability-facts">
      <dt>Zero-egress</dt><dd data-tai-diag-zero-egress={cloud.zeroEgress ? 'on' : 'off'}>{cloud.zeroEgress ? 'On · nothing leaves this Mac' : 'Off'}</dd>
      <dt>Cloud settings</dt><dd data-tai-diag-cloud={cloud.unreadable ? 'unreadable' : 'ok'}>{cloud.unreadable ? `Unreadable · cloud lanes off (${cloud.unreadable})` : 'Read correctly'}</dd>
      <dt>TAI Activity</dt><dd data-tai-diag-unrecorded={pending.unrecorded}>{pending.unrecorded ? `${pending.unrecorded} ${pending.unrecorded === 1 ? 'action' : 'actions'} not recorded yet (kept on this Mac, retrying)` : 'Every action recorded'}{pending.storageError ? ` · ${pending.storageError}` : ''}</dd>
      <dt>Qwen</dt><dd data-tai-diag-qwen={qwen?.state ?? 'unknown'}>{qwen?.state ?? 'Checking…'}{f.prefillAbort ? ` · prefill cancel ${f.prefillAbort.enabled ? 'on' : `off (${f.prefillAbort.reason ?? 'not probed'})`}` : ''}{f.prefixCache ? ` · prompt reuse ${f.prefixCache.enabled ? 'on' : `off (${f.prefixCache.reason ?? 'not probed'})`}` : ''}</dd>
      <dt>Qwen restarts</dt><dd data-tai-diag-restarts={qwen?.restarts?.length ?? 0}>{qwen?.restarts?.length ? qwen.restarts.slice(-3).map(r => `${new Date(r.at).toLocaleTimeString()} ${r.cause} → ${r.outcome}`).join(' · ') : 'None'}</dd>
      <dt>Recent cancels</dt><dd>{qwen?.cancels?.length ? qwen.cancels.slice(-4).map(c => `${c.cause}: ${c.outcome}${c.prefillWaitMs != null ? ` (waited ${ms(c.prefillWaitMs)} for prefill)` : ''}`).join(' · ') : 'None'}</dd>
      <dt>TAI’s voice</dt><dd data-tai-diag-voice={voice?.state ?? 'unknown'}>{voiceReadinessLabel(voice)}</dd>
    </dl>
    {replies.length > 0 && <div className="tai-reliability-table" role="region" aria-label="Recent reply timings" tabIndex={0}>
      <table><thead><tr><th>Reply</th><th>Answered by</th><th>Routing</th><th>Prompt tokens (reused)</th><th>Prompt time</th><th>First audio</th><th>Longest gap</th></tr></thead>
        <tbody>{replies.map(t => t.role === 'assistant' && <tr key={t.responseId} data-tai-diag-reply={t.responseId}>
          <td>{new Date(t.updatedAt).toLocaleTimeString()}</td><td>{t.route?.answeredBy ?? t.source}{t.route?.tier === 'rules' ? ' (rule)' : ''}</td><td>{ms(t.route?.routeMs)}</td>
          <td>{t.generationReceipt?.promptTokens ?? '—'}{t.generationReceipt?.cachedPromptTokens ? ` (${t.generationReceipt.cachedPromptTokens})` : ''}</td><td>{ms(t.generationReceipt?.promptProcessingMs)}</td>
          <td>{ms(t.speechPlayback?.firstAudioMs)}{t.speechPlayback?.held ? ' · text only' : ''}</td><td>{ms(t.speechPlayback?.maxGapMs)}</td></tr>)}</tbody></table>
    </div>}
    {error && <p className="tai-fine" role="status">{error}</p>}
    <button type="button" className="locai-pill tai-pill-tertiary" onClick={() => void refresh()}>Refresh</button>
  </section>;
}
