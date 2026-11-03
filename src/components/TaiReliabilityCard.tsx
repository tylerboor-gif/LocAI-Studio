/**
 * v6.8.6.3 Stage 1 — Diagnostics › Reliability & speed. One read-only card for what this build hardened, each fact
 * read when the card opens (and on Refresh), never polled in the background:
 *   - Zero-egress and whether TAI's cloud settings could be read (A04);
 *   - actions not yet in TAI Activity (A03);
 *   - Qwen: its probed features (prefill abort, prefix cache), self-restarts and the last cancellations with their causes
 *     (§3.1);
 *   - TAI's voice readiness (§3.2);
 *   - the last replies' timings: routing, prompt tokens (and how many came from the prefix cache), prompt processing,
 *     first audio and the longest gap between sentences (§3.5, §3.2b);
 *   - Gate S round 3 (VOICE-01): the voice engine's last 10 synthesis receipts, held, cancelled and failed ones included
 *     (queue wait, model load, first audio against the deadline, generation, playback acknowledgement, Qwen chat at the
 *     same time), with Copy. Timings and labels only: no words, audio or paths.
 */
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import type { TaiSessionV1 } from '../utils/tai/sessionProtocol';
import { loadCloudPrefs, subscribeCloudPrefs, cloudPrefsRevision } from '../utils/tai/cloudPrefs';
import { pendingSummary, subscribePendingActivity, pendingActivityRevision } from '../utils/tai/capabilities/pendingActivity';
import { checkVoiceReadiness, voiceReadinessLabel, type VoiceReadiness } from '../utils/tai/voiceReadiness';

type QwenStatus = { state?: string; features?: Record<string, { enabled?: boolean; reason?: string; probeCachedTokens?: number }>; restarts?: Array<{ at: number; cause: string; outcome: string }>; cancels?: Array<{ at: number; cause: string; outcome: string; prefillWaitMs?: number }> };
/** One voice-engine receipt (scripts/locai-tts-service.mjs synthesize + the speech path's facts). */
export interface SynthesisReceipt { id: string; enqueuedAt: number; purpose: string; voice: string; chars: number; outcome: string; jobsAhead?: number; queueWaitMs?: number; loadMs?: number | null; ttfaMs?: number | null; firstChunkMs?: number;
  genMs?: number | null; rtf?: number | null; audioSec?: number | null; peakMemoryGb?: number | null; freeMemoryMb?: number; qwenChatActive?: boolean | null; qwenChatActiveAtStart?: boolean; deadlineMs?: number; dueAtMs?: number | null;
  held?: string; heldAtMs?: number; heldDetail?: string; audioReadyMs?: number; playAckMs?: number; cancelReason?: string; cancelledAt?: number; code?: string; error?: string; doneMs?: number;
  /** Stage 2 checkpoint V: what spoke this sentence, an Apple stand-in's timing, and how the queue met the worker. */
  spokenBy?: string; fallbackReason?: string; fallbackAtMs?: number; yieldedTo?: string; busyAtDispatch?: boolean; busyWaitMs?: number | null; drainMs?: number; drainGaveUp?: boolean; workerCancelToStopMs?: number; cancelGranularity?: string; firstOfReply?: boolean }
const ms = (n?: number | null) => n == null ? '—' : n >= 1000 ? `${(n / 1000).toFixed(1)} s` : `${Math.round(n)} ms`;

export function TaiReliabilityCard({ session, voiceId }: { session: TaiSessionV1; voiceId?: string | null }) {
  useSyncExternalStore(subscribeCloudPrefs, cloudPrefsRevision, cloudPrefsRevision);
  useSyncExternalStore(subscribePendingActivity, pendingActivityRevision, pendingActivityRevision);
  const cloud = loadCloudPrefs(), pending = pendingSummary();
  const [receipts, setReceipts] = useState<SynthesisReceipt[] | null>(null), [copied, setCopied] = useState('');
  const [qwen, setQwen] = useState<QwenStatus | null>(null), [voice, setVoice] = useState<VoiceReadiness | null>(null), [error, setError] = useState('');
  const refresh = useCallback(async () => {
    setError('');
    try {
      const r = await fetch('/launcher/tai/local/status', { headers: { 'X-LocAI-Client': 'locai-app' } });
      const s = await r.json();
      setQwen({ state: s.state, features: s.health?.features ?? {}, restarts: s.restarts ?? [], cancels: s.cancels ?? [] });
    } catch (e) { setError(`Qwen status unavailable: ${String((e as Error).message ?? e).slice(0, 120)}`); }
    try { const t = await (await fetch('/launcher/tai/tts/status', { headers: { 'X-LocAI-Client': 'locai-app' } })).json(); setReceipts(Array.isArray(t.receipts) ? t.receipts.slice(0, 10) : []); }
    catch { setReceipts(null); }
    setVoice(await checkVoiceReadiness(voiceId));
  }, [voiceId]);
  const copyReceipts = async () => {
    try { await navigator.clipboard.writeText(JSON.stringify({ kind: 'locai-tts-receipts', at: new Date().toISOString(), voiceReadiness: voice, receipts: receipts ?? [] }, null, 2)); setCopied('Copied'); }
    catch (e) { setCopied(`Copy failed: ${String((e as Error)?.message ?? e).slice(0, 80)}`); }
  };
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
      <table><thead><tr><th>Reply</th><th>Answered by</th><th>Routing</th><th>Prompt tokens (reused)</th><th>Prompt time</th><th>First audio</th><th>Longest gap</th><th>Spoken by</th></tr></thead>
        <tbody>{replies.map(t => t.role === 'assistant' && <tr key={t.responseId} data-tai-diag-reply={t.responseId}>
          <td>{new Date(t.updatedAt).toLocaleTimeString()}</td><td>{t.route?.answeredBy ?? t.source}{t.route?.tier === 'rules' ? ' (rule)' : ''}</td><td>{ms(t.route?.routeMs)}</td>
          <td>{t.generationReceipt?.promptTokens ?? '—'}{t.generationReceipt?.cachedPromptTokens ? ` (${t.generationReceipt.cachedPromptTokens})` : ''}</td><td>{ms(t.generationReceipt?.promptProcessingMs)}</td>
          <td>{ms(t.speechPlayback?.firstAudioMs)}{t.speechPlayback?.held ? ' · text only' : ''}</td><td>{ms(t.speechPlayback?.maxGapMs)}</td>
          <td data-tai-diag-spoken-by={t.speechPlayback?.spokenBy ?? ''}>{t.speechPlayback?.spokenBy === 'apple-fallback' ? `Apple fallback (${t.speechPlayback.appleFallback?.reason ?? '?'}${t.speechPlayback.appleFallback?.atMs != null ? ` at ${ms(t.speechPlayback.appleFallback.atMs)}` : ''})` : t.speechPlayback?.spokenBy ?? '—'}{t.speechPlayback?.selectedEngine ? ` · set: ${t.speechPlayback.selectedEngine}` : ''}</td></tr>)}</tbody></table>
    </div>}
    <div className="tai-reliability-table" role="region" aria-label="Voice synthesis receipts" tabIndex={0} data-tai-diag-tts-receipts={receipts?.length ?? 0}>
      <p className="tai-fine"><strong>Voice synthesis (last 10)</strong> · held, cancelled and failed sentences included. “First audio” is the worker’s, after loading; “Ready at” is from when the sentence was due.</p>
      {receipts === null ? <p className="tai-fine">The voice engine did not answer.</p> : !receipts.length ? <p className="tai-fine">No synthesis yet since LocAI started.</p> :
      <table><thead><tr><th>When</th><th>For</th><th>Outcome</th><th>Queue</th><th>Load</th><th>First audio</th><th>Limit</th><th>Ready at</th><th>Played</th><th>Generation (RTF)</th><th>Qwen chat</th></tr></thead>
        <tbody>{receipts.map(r => <tr key={r.id} data-tai-diag-tts-receipt={r.outcome}>
          <td>{new Date(r.enqueuedAt).toLocaleTimeString()}</td><td>{r.purpose}{r.voice ? ` · ${r.voice}` : ''}</td>
          <td>{r.outcome}{r.held ? ` · held (${r.held})` : ''}{r.cancelReason ? ` · ${r.cancelReason}` : ''}{r.code && r.outcome === 'failed' ? ` · ${r.code}` : ''}{r.spokenBy ? ` · spoken by ${r.spokenBy}` : ''}{r.fallbackAtMs != null ? ` at ${ms(r.fallbackAtMs)}` : ''}{r.yieldedTo ? ` · yielded to ${r.yieldedTo}` : ''}{r.busyAtDispatch ? ` · worker busy, waited ${ms(r.busyWaitMs)}` : ''}{r.drainMs != null ? ` · stop took ${ms(r.drainMs)}` : ''}</td>
          <td>{ms(r.queueWaitMs)}{r.jobsAhead ? ` (${r.jobsAhead} ahead)` : ''}</td><td>{ms(r.loadMs)}</td><td>{ms(r.ttfaMs)}</td><td>{ms(r.deadlineMs)}</td>
          <td>{ms(r.audioReadyMs)}{r.heldAtMs != null ? ` · held at ${ms(r.heldAtMs)}` : ''}</td><td>{ms(r.playAckMs)}</td>
          <td>{ms(r.genMs)}{r.rtf != null ? ` (${r.rtf.toFixed(2)})` : ''}</td><td>{(r.qwenChatActiveAtStart ?? r.qwenChatActive) == null ? '—' : (r.qwenChatActiveAtStart ?? r.qwenChatActive) ? 'generating' : 'idle'}{r.freeMemoryMb != null ? ` · ${(r.freeMemoryMb / 1024).toFixed(1)} GB free` : ''}</td></tr>)}</tbody></table>}
      <button type="button" className="locai-pill tai-pill-tertiary" data-tai-diag-tts-copy disabled={!receipts?.length} onClick={() => void copyReceipts()}>Copy voice receipts</button>{copied && <span className="tai-fine" role="status"> {copied}</span>}
    </div>
    {error && <p className="tai-fine" role="status">{error}</p>}
    <button type="button" className="locai-pill tai-pill-tertiary" onClick={() => void refresh()}>Refresh</button>
  </section>;
}
