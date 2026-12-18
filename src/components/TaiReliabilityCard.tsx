/**
 * v6.8.6.3 Stage 1 — Diagnostics › Reliability & speed. One read-only card for what this build hardened, each fact
 * read when the card opens (and on Refresh), never polled in the background:
 *   - Zero-egress and whether TAI's cloud settings could be read (A04);
 *   - actions not yet in TAI Activity (A03);
 *   - Qwen: its probed features (prefill abort, prefix cache), self-restarts and the last cancellations with their causes
 *     (§3.1);
 *   - TIA's voice readiness (§3.2);
 *   - the last replies' timings: routing, prompt tokens (and how many came from the prefix cache), prompt processing,
 *     first audio and the longest gap between sentences (§3.5, §3.2b);
 *   - Gate S round 3 (VOICE-01): the voice engine's last 10 synthesis receipts, held, cancelled and failed ones included
 *     (queue wait, model load, first audio against the deadline, generation, playback acknowledgement, Qwen chat at the
 *     same time), with Copy. Timings and labels only: no words, audio or paths.
 */
import { Fragment, useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import type { TaiSessionV1, TaiSpeechPlayback } from '../utils/tai/sessionProtocol';
import { loadCloudPrefs, subscribeCloudPrefs, cloudPrefsRevision } from '../utils/tai/cloudPrefs';
import { pendingSummary, subscribePendingActivity, pendingActivityRevision } from '../utils/tai/capabilities/pendingActivity';
import { checkVoiceReadiness, voiceReadinessLabel, type VoiceReadiness } from '../utils/tai/voiceReadiness';
import { LOCAL_MODEL_PROFILES, failedStartOf, localFailureLine, localLabelOf, type LocalFailedStart } from '../utils/tai/localModels';   // v6.8.8.9 s5 (0.2, 0.4)
import { DetailPill } from './ui';   // v6.8.8.9 s6 (0.7): her worker's lines open on demand, not in a caret fold

type QwenStatus = { /** v6.8.8.9 s5 (0.4) */ profile?: string; failed?: LocalFailedStart[]; lines?: string[]; /** s6 (0.6) */ room?: RoomRead | null; state?: string; features?: Record<string, { enabled?: boolean; reason?: string; probeCachedTokens?: number }>; restarts?: Array<{ at: number; cause: string; outcome: string }>; cancels?: Array<{ at: number; cause: string; outcome: string; prefillWaitMs?: number }> };
/** v6.8.8.9 s6 (0.6): the launcher's room reading at her last launch and at ready (numbers and codes only). */
type RoomPoint = { availableMb?: number; pressure?: string; needGb?: number | null; freed?: string[] };
type RoomRead = { profile?: string; launch?: RoomPoint | null; ready?: RoomPoint | null };
const roomText = (r: RoomPoint | null | undefined) => !r ? 'not read' : `${Number.isFinite(r.availableMb) && (r.availableMb as number) >= 0 ? `${((r.availableMb as number) / 1024).toFixed(1)} GB free` : 'memory not read'} · pressure ${r.pressure ?? 'unknown'}${r.needGb != null ? ` · she needs about ${r.needGb} GB` : ''}${r.freed?.length ? ` · LocAI freed: ${r.freed.join(', ')}` : ''}`;
/** v6.8.8.9 s6 (0.2): each native app's main-thread lag, from the launcher's supervisor. */
type AppLag = { app: string; state?: string; mainLagMs?: number | null; maxMainLagMs?: number | null; lastExit?: { byStuck?: boolean; byHeartbeat?: boolean; mainLagMs?: number } | null;
  /** v6.8.8.9 s7 (V2): the launcher's own loop lateness, and the app's silences that ended without a kill */ maxLoopLagMs?: number | null; silences?: Array<{ ms: number; mainLagMs?: number | null; loopLagMs?: number; availableMb?: number; pressure?: string }> };
/** V2: the longest silence that ended without a kill, said with which side stalled. */
const silenceText = (a: AppLag) => {
  const list = Array.isArray(a.silences) ? a.silences : [];
  if (!list.length) return '';
  const top = list.reduce((x, y) => (y.ms > x.ms ? y : x));
  return ` · ${list.length} silence${list.length === 1 ? '' : 's'} without a kill, longest ${ms(top.ms)} (its main thread ${ms(top.mainLagMs)}, LocAI's own loop ${ms(top.loopLagMs ?? 0)} late${Number.isFinite(top.availableMb) && (top.availableMb as number) >= 0 ? `, ${((top.availableMb as number) / 1024).toFixed(1)} GB free` : ''}${top.pressure ? `, pressure ${top.pressure}` : ''})`;
};
const APP_NAMES: Record<string, string> = { voice: 'LocAI Voice', senses: 'LocAI Senses', browser: 'LocAI Browser' };
/** One voice-engine receipt (Kyutai Pocket TTS, scripts/locai-pocket-service.mjs synthesize + the speech path's facts). */
export interface SynthesisReceipt { id: string; enqueuedAt: number; purpose: string; voice: string; chars: number; outcome: string; jobsAhead?: number; queueWaitMs?: number; loadMs?: number | null; ttfaMs?: number | null; firstChunkMs?: number;
  genMs?: number | null; rtf?: number | null; audioSec?: number | null; peakMemoryGb?: number | null; freeMemoryMb?: number; qwenChatActive?: boolean | null; qwenChatActiveAtStart?: boolean; deadlineMs?: number; dueAtMs?: number | null;
  held?: string; heldAtMs?: number; heldDetail?: string; audioReadyMs?: number; playAckMs?: number; cancelReason?: string; cancelledAt?: number; code?: string; error?: string; doneMs?: number;
  /** Stage 2 checkpoint V: what spoke this sentence, an Apple stand-in's timing, and how the queue met the worker. */
  spokenBy?: string; fallbackReason?: string; fallbackAtMs?: number; yieldedTo?: string; busyAtDispatch?: boolean; busyWaitMs?: number | null; drainMs?: number; drainGaveUp?: boolean; workerCancelToStopMs?: number; cancelGranularity?: string; firstOfReply?: boolean }
const ms = (n?: number | null) => n == null ? '—' : n >= 1000 ? `${(n / 1000).toFixed(1)} s` : `${Math.round(n)} ms`;

/** Stage 3 U.1: what actually spoke a reply, in words. Never "none" when audio played. */
export function spokenWords(p: TaiSpeechPlayback | undefined): string {
  if (!p) return 'Not recorded';
  switch (p.spokenBy) {
    case 'qwen': return 'Heard: Qwen voice';
    case 'apple': return `Heard: ${p.spokenVoice ?? 'Apple voice'}`;
    case 'apple-fallback': return `Heard: Apple fallback${p.spokenVoice ? ` (${p.spokenVoice})` : ''} · ${p.appleFallback?.reason ?? 'reason not given'}${p.appleFallback?.atMs != null ? ` at ${ms(p.appleFallback.atMs)}` : ''}`;
    case 'apple-unannounced': return `Heard: ${p.spokenVoice ?? 'an Apple voice'} with no fallback reported (unattributed switch)`;
    case 'mixed': return 'Heard: Qwen and an Apple voice in one reply (should not happen)';
    case 'unknown': return 'Heard: unknown voice (not reported)';
    case 'none': return p.held ? 'Not heard · text only' : 'Not heard';
    default: return p.sentences ? 'Heard: unattributed (older record)' : 'Not heard';
  }
}
const spokenState = (s?: string) => s === 'qwen' || s === 'apple' ? 'ready' : s === 'apple-fallback' ? 'ask' : s === 'none' ? 'unknown' : 'failed';

export function TaiReliabilityCard({ session, voiceId, voiceLabel }: { session: TaiSessionV1; voiceId?: string | null; voiceLabel?: (id: string | null | undefined) => string | null }) {
  useSyncExternalStore(subscribeCloudPrefs, cloudPrefsRevision, cloudPrefsRevision);
  useSyncExternalStore(subscribePendingActivity, pendingActivityRevision, pendingActivityRevision);
  const cloud = loadCloudPrefs(), pending = pendingSummary();
  const [receipts, setReceipts] = useState<SynthesisReceipt[] | null>(null), [copied, setCopied] = useState('');
  const [qwen, setQwen] = useState<QwenStatus | null>(null), [voice, setVoice] = useState<VoiceReadiness | null>(null), [error, setError] = useState('');
  const [lags, setLags] = useState<AppLag[]>([]);
  const refresh = useCallback(async () => {
    setError('');
    try {
      const r = await fetch('/launcher/tai/local/status', { headers: { 'X-LocAI-Client': 'locai-app' } });
      const s = await r.json();
      setQwen({ profile: s.configured?.profile, state: s.state, features: s.health?.features ?? {}, restarts: s.restarts ?? [], cancels: s.cancels ?? [],
        failed: LOCAL_MODEL_PROFILES.map(p => failedStartOf(s, p.key)).filter((f): f is LocalFailedStart => !!f), lines: Array.isArray(s.workerLines) ? s.workerLines.slice(-20) : [], room: s.lastRoom && typeof s.lastRoom === 'object' ? s.lastRoom as RoomRead : null });
    } catch (e) { setError(`Local model status unavailable: ${String((e as Error).message ?? e).slice(0, 120)}`); }
    try {   // s6 (0.2): each app's largest main-thread lag since it started
      const n = await (await fetch('/launcher/tai/native/status', { headers: { 'X-LocAI-Client': 'locai-app' } })).json() as { apps?: Record<string, AppLag> };
      setLags(['voice', 'senses'].map(a => ({ ...(n.apps?.[a] ?? {}), app: a })));
    } catch { setLags([]); }
    try { const t = await (await fetch('/launcher/tai/pocket/status', { headers: { 'X-LocAI-Client': 'locai-app' } })).json(); setReceipts(Array.isArray(t.receipts) ? t.receipts.slice(0, 10) : []); }   // v6.8.6.6 Gate 5d: Pocket's receipts (Qwen3-TTS removed)
    catch { setReceipts(null); }
    setVoice(await checkVoiceReadiness(voiceId));
  }, [voiceId]);
  const copyReceipts = async () => {
    try { await navigator.clipboard.writeText(JSON.stringify({ kind: 'locai-tts-receipts', at: new Date().toISOString(), voiceReadiness: voice, receipts: receipts ?? [] }, null, 2)); setCopied('Copied'); }
    catch (e) { setCopied(`Copy failed: ${String((e as Error)?.message ?? e).slice(0, 80)}`); }
  };
  useEffect(() => { void refresh(); }, [refresh]);
  const replies = session.turns.filter(t => t.role === 'assistant').slice(-5).reverse();
  const live = !['idle', 'stopped', 'error'].includes(session.state) && session.mode !== 'text';
  const label = (id: string | null | undefined) => (id ? voiceLabel?.(id) ?? id : null);
  const sessionVoice = live ? session.voice.label ?? label(session.voice.id) : null, nextVoice = label(voiceId);
  const f = qwen?.features ?? {};
  return <section className="ttune-card ttune-diag-card tai-reliability tai-diag-wide" aria-labelledby="tai-reliability-h" data-tai-reliability>
    <header className="ttune-card-head"><h3 id="tai-reliability-h">Reliability &amp; speed</h3><p>What this build hardened, read now. Nothing here changes a setting.</p></header>
    <dl className="tai-reliability-facts">
      <dt>Zero-egress</dt><dd data-tai-diag-zero-egress={cloud.zeroEgress ? 'on' : 'off'}>{cloud.zeroEgress ? 'On · nothing leaves this Mac' : 'Off'}</dd>
      <dt>Cloud settings</dt><dd data-tai-diag-cloud={cloud.unreadable ? 'unreadable' : 'ok'}>{cloud.unreadable ? `Unreadable · cloud lanes off (${cloud.unreadable})` : 'Read correctly'}</dd>
      <dt>TIA Activity</dt><dd data-tai-diag-unrecorded={pending.unrecorded}>{pending.unrecorded ? `${pending.unrecorded} ${pending.unrecorded === 1 ? 'action' : 'actions'} not recorded yet (kept on this Mac, retrying)` : 'Every action recorded'}{pending.storageError ? ` · ${pending.storageError}` : ''}</dd>
      {/* v6.8.8.9 s5 (0.4): one row per local model; the one the launcher holds shows its state and features. 0.2: a model's
          last failed start, with the step and the reason, until she next starts. */}
      {LOCAL_MODEL_PROFILES.filter(p => p.key !== (qwen?.profile ?? LOCAL_MODEL_PROFILES[0].key)).map(p => { const fail = qwen?.failed?.find(x => x.profile === p.key); return <Fragment key={p.key}><dt>{p.label}</dt><dd data-tai-diag-local={p.key}>{fail ? localFailureLine(fail) : 'Not loaded'}</dd></Fragment>; })}
      <dt>{localLabelOf(qwen?.profile) ?? LOCAL_MODEL_PROFILES[0].label}</dt><dd data-tai-diag-qwen={qwen?.state ?? 'unknown'} data-tai-diag-local={qwen?.profile ?? ''}>{qwen?.state ?? 'Checking…'}{(() => { const fail = qwen?.failed?.find(x => x.profile === qwen?.profile); return fail ? ` · ${localFailureLine(fail)}` : ''; })()}{f.prefillAbort ? ` · prefill cancel ${f.prefillAbort.enabled ? 'on' : `off (${f.prefillAbort.reason ?? 'not probed'})`}` : ''}{f.prefixCache ? ` · prompt reuse ${f.prefixCache.enabled ? 'on' : `off (${f.prefixCache.reason ?? 'not probed'})`}` : ''}</dd>
      <dt>Local model restarts</dt><dd data-tai-diag-restarts={qwen?.restarts?.length ?? 0}>{qwen?.restarts?.length ? qwen.restarts.slice(-3).map(r => `${new Date(r.at).toLocaleTimeString()} ${r.cause} → ${r.outcome}`).join(' · ') : 'None'}</dd>
      <dt>Recent cancels</dt><dd>{qwen?.cancels?.length ? qwen.cancels.slice(-4).map(c => `${c.cause}: ${c.outcome}${c.prefillWaitMs != null ? ` (waited ${ms(c.prefillWaitMs)} for prefill)` : ''}`).join(' · ') : 'None'}</dd>
      {!!qwen?.lines?.length && <><dt>Its last lines</dt><dd><DetailPill title={`${qwen.lines.length} lines the local model's process wrote`} data-tai-diag-worker-lines={qwen.lines.length}><pre className="tai-fine">{qwen.lines.join('\n')}</pre></DetailPill></dd></>}
      {qwen?.room && <><dt>Memory at her start</dt><dd data-tai-diag-room={qwen.room.launch?.pressure ?? 'unknown'}>{localLabelOf(qwen.room.profile) ?? 'Local model'}: at launch {roomText(qwen.room.launch)}; at ready {qwen.room.ready ? roomText(qwen.room.ready) : 'not yet'}</dd></>}
      {lags.map(a => <Fragment key={a.app}><dt>{APP_NAMES[a.app] ?? a.app}</dt><dd data-tai-diag-main-lag={a.app} data-max-lag-ms={a.maxMainLagMs ?? ''}>{a.state ?? 'unknown'}{a.maxMainLagMs != null ? ` · longest its main thread was busy since it started: ${ms(a.maxMainLagMs)}` : ''}{a.lastExit?.byStuck ? ` · last ended as stuck (${ms(a.lastExit.mainLagMs)})` : a.lastExit?.byHeartbeat ? ' · last ended after it stopped answering' : ''}<span data-tai-diag-silences={a.app} data-silence-count={a.silences?.length ?? 0}>{silenceText(a)}</span></dd></Fragment>)}
      <dt>TIA’s voice</dt><dd data-tai-diag-voice={voice?.state ?? 'unknown'}>{voiceReadinessLabel(voice)}</dd>
    </dl>
    {/* Stage 3 U.6: cards in a responsive grid, not wide tables in a narrow column. What matters (what was asked for,
        what actually spoke, why, the outcome, first audio) is always visible; raw timings are one fold away. */}
    <p className="tai-fine" data-tai-diag-voice-binding>Voice: this session {sessionVoice ? `speaks in ${sessionVoice}` : 'is not running'}{nextVoice ? ` · TIA’s voice for the next session: ${nextVoice}` : ''}{sessionVoice && nextVoice && sessionVoice !== nextVoice ? ' (a change applies when the next session starts)' : ''}.</p>
    {replies.length > 0 && <div className="tai-diag-cards" role="region" aria-label="Recent replies" data-tai-diag-replies>
      <h4>Recent replies</h4>
      <ul className="tai-diag-grid">{replies.map(t => t.role === 'assistant' && <li key={t.responseId} className="tai-diag-item" data-tai-diag-reply={t.responseId}>
        <div className="tai-diag-item-head"><strong>{new Date(t.updatedAt).toLocaleTimeString()}</strong><span className="tai-chip" data-tai-diag-spoken-by={t.speechPlayback?.spokenBy ?? ''} data-state={spokenState(t.speechPlayback?.spokenBy)}>{spokenWords(t.speechPlayback)}</span></div>
        <dl className="tai-diag-kv">
          <dt>Asked for</dt><dd>{t.speechPlayback?.selectedEngine === 'qwen' ? 'Qwen voice' : t.speechPlayback?.selectedEngine === 'apple' ? 'Apple voice' : '—'}</dd>
          <dt>First audio</dt><dd>{ms(t.speechPlayback?.firstAudioMs)}{t.speechPlayback?.held ? ' · text only' : ''}</dd>
          <dt>Longest gap</dt><dd>{ms(t.speechPlayback?.maxGapMs)}</dd>
          <dt>Answered by</dt><dd>{t.route?.answeredBy ?? t.source}{t.route?.tier === 'rules' ? ' (rule)' : ''}</dd>
        </dl>
        <details className="tai-diag-raw"><summary>Details</summary><dl className="tai-diag-kv"><dt>Routing</dt><dd>{ms(t.route?.routeMs)}</dd><dt>Prompt tokens</dt><dd>{t.generationReceipt?.promptTokens ?? '—'}{t.generationReceipt?.cachedPromptTokens ? ` (${t.generationReceipt.cachedPromptTokens} reused)` : ''}</dd><dt>Prompt time</dt><dd>{ms(t.generationReceipt?.promptProcessingMs)}</dd><dt>Sentences</dt><dd>{t.speechPlayback?.sentences ?? '—'}{t.speechPlayback?.heldSentences ? ` (${t.speechPlayback.heldSentences} held)` : ''}</dd></dl></details>
      </li>)}</ul>
    </div>}
    <div className="tai-diag-cards" role="region" aria-label="Voice synthesis receipts" data-tai-diag-tts-receipts={receipts?.length ?? 0}>
      <h4>Voice synthesis (last 10)</h4>
      <p className="tai-fine">Held, cancelled and failed sentences included. “First audio” is the worker’s, after loading; “Ready” is from when the sentence was due.</p>
      {receipts === null ? <p className="tai-fine">The voice engine did not answer.</p> : !receipts.length ? <p className="tai-fine">No synthesis yet since LocAI started.</p> :
      <ul className="tai-diag-grid">{receipts.map(r => <li key={r.id} className="tai-diag-item" data-tai-diag-tts-receipt={r.outcome}>
        <div className="tai-diag-item-head"><strong>{new Date(r.enqueuedAt).toLocaleTimeString()} · {r.purpose}</strong><span className="tai-chip" data-state={r.outcome === 'done' || r.outcome === 'played' ? 'ready' : r.outcome === 'failed' ? 'failed' : 'unknown'}>{r.outcome}{r.held ? ` · held` : ''}</span></div>
        <dl className="tai-diag-kv">
          <dt>Voice</dt><dd>{r.voice || '—'}</dd>
          <dt>Spoken by</dt><dd>{r.spokenBy ?? '—'}{r.fallbackReason ? ` (${r.fallbackReason}${r.fallbackAtMs != null ? ` at ${ms(r.fallbackAtMs)}` : ''})` : ''}</dd>
          <dt>First audio / limit</dt><dd>{ms(r.ttfaMs)} / {ms(r.deadlineMs)}</dd>
          <dt>Ready</dt><dd>{ms(r.audioReadyMs)}{r.heldAtMs != null ? ` · held at ${ms(r.heldAtMs)}` : ''}</dd>
          <dt>Qwen chat</dt><dd>{(r.qwenChatActiveAtStart ?? r.qwenChatActive) == null ? '—' : (r.qwenChatActiveAtStart ?? r.qwenChatActive) ? 'generating at the same time' : 'idle'}</dd>
          {(r.cancelReason || r.held || r.code) && <><dt>Why</dt><dd>{[r.held ? `held: ${r.held}` : '', r.cancelReason ?? '', r.code && r.outcome === 'failed' ? r.code : ''].filter(Boolean).join(' · ')}</dd></>}
        </dl>
        <details className="tai-diag-raw"><summary>Details</summary><dl className="tai-diag-kv"><dt>Queue</dt><dd>{ms(r.queueWaitMs)}{r.jobsAhead ? ` (${r.jobsAhead} ahead)` : ''}</dd><dt>Load</dt><dd>{ms(r.loadMs)}</dd><dt>Played</dt><dd>{ms(r.playAckMs)}</dd><dt>Generation</dt><dd>{ms(r.genMs)}{r.rtf != null ? ` (RTF ${r.rtf.toFixed(2)})` : ''}</dd><dt>Memory free</dt><dd>{r.freeMemoryMb != null ? `${(r.freeMemoryMb / 1024).toFixed(1)} GB` : '—'}</dd><dt>Scheduling</dt><dd>{[r.yieldedTo ? `yielded to ${r.yieldedTo}` : '', r.busyAtDispatch ? `worker busy, waited ${ms(r.busyWaitMs)}` : '', r.drainMs != null ? `stop took ${ms(r.drainMs)}` : '', r.cancelGranularity ? `cancel: ${r.cancelGranularity}` : ''].filter(Boolean).join(' · ') || '—'}</dd></dl></details>
      </li>)}</ul>}
      <button type="button" className="locai-pill tai-pill-tertiary" data-tai-diag-tts-copy disabled={!receipts?.length} onClick={() => void copyReceipts()}>Copy voice receipts</button>{copied && <span className="tai-fine" role="status"> {copied}</span>}
    </div>
    {error && <p className="tai-fine" role="status">{error}</p>}
    <button type="button" className="locai-pill tai-pill-tertiary" onClick={() => void refresh()}>Refresh</button>
  </section>;
}
