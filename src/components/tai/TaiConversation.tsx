/**
 * TAI's conversation surface (presentation only), v6.8.3.1.
 *
 * `useTaiConversationParts` yields independently placeable parts so the TAI stage can arrange them like the
 * future home screen: a live STATUS line above the orb, the TRANSCRIPT under it, and the SESSION panel
 * (transport, readiness, paid consent, voice) in the side rail. `TaiConversation` composes them stacked, as
 * before. Every consequential act is a host callback; nothing here navigates, sends, spends or opens a microphone.
 */
import { useEffect, useId, useState, type ReactNode } from 'react';
import { postureFor, transcriptLines, READINESS_COPY, type TaiReadiness, type TaiSessionMode, type TaiSessionV1 } from '../../utils/tai/sessionProtocol';
import {taiRuntimeVisual} from './taiModel';

export interface TaiTransportOption {
  mode: TaiSessionMode;
  label: string;
  available: boolean | null;
  reason?: string;
  /** v6.8.3.1 — checked readiness of the real launcher/helper (absent = not checked yet). */
  readiness?: TaiReadiness;
  egress: 'none' | 'xai-realtime' | 'google-live';
  costClass?: import('../../utils/tai/voiceAdapter').TaiAdapterDisclosure['costClass'];
  profileId?: string;profileRevision?:number;tier?:'free'|'paid'|'unknown';
  tokenRatesLabel?:string;
  resumeExpiresAt?:number;
  billing: string;
  privacy: string;
  ratePerMinuteUsd: number | null;
  rateSource: string | null;
  rateAsOf: string | null;
  bargeIn: 'natural' | 'keyword' | 'stop-control-only';
}
export type TaiPaidConsentInput = import("../../utils/tai/sessionController").TaiPaidConsent;
export interface TaiConversationProps {
  session: TaiSessionV1;
  transports: TaiTransportOption[];
  voices: Partial<Record<TaiSessionMode, Array<{ id: string; label: string; locale?: string; quality?: string }>>>;
  voiceIds: Partial<Record<TaiSessionMode, string>>;
  onVoice: (mode: TaiSessionMode, id: string) => void;
  onLoadVoices: (mode: TaiSessionMode) => void;
  /** Owner picked a transport: the host may check readiness (never opens a microphone or a paid connection). */
  onProbe?: (mode: TaiSessionMode) => void;
  onStart: (mode: TaiSessionMode, consent?: TaiPaidConsentInput) => void;
  onStop: () => void;
  onInterrupt: () => void;
  busy?: boolean;
  composer: ReactNode;
  tools?: ReactNode;
  approvals?:ReactNode;
  behaviorEditor?: ReactNode;
  historyPanel?: ReactNode;
}

const POSTURE_COPY = { rest: 'Resting', listening: 'Listening', thinking: 'Thinking', speaking: 'Speaking', interrupted: 'Interrupted', error: 'Needs attention' } as const;
const CAPS = [1, 2, 5] as const;
const fmtUsd = (n: number | null | undefined) => (n == null ? 'Unknown' : `$${n.toFixed(n > 0 && n < 0.01 ? 4 : 2)}`);
const fmtClock = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;
const isLive = (s: TaiSessionV1) => !['idle', 'stopped', 'error'].includes(s.state) && s.mode !== 'text';

/** Compact voice chooser: a pill that opens a short list; a single reported voice is stated, not offered as a menu. */
function VoicePill({ label, mode, value, voices, onOpen, onPick }: { label: string; mode: TaiSessionMode; value?: string; voices?: Array<{ id: string; label: string; locale?: string; quality?: string }>; onOpen: () => void; onPick: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const local = mode === 'apple-local' || mode === 'qwen-local';
  const fallback = local ? 'System default' : 'Eve (default)';
  const current = voices?.find((v) => v.id === value)?.label ?? (value?'Unavailable selection':fallback);
  return (
    <div className="taui-voice" data-taui-voice={mode}>
      <span className="taui-voice-label">{label}</span>
      <button type="button" className="tai-pill taui-voice-pill" aria-haspopup="listbox" aria-expanded={open} aria-controls={listId} aria-label={`${label} voice: ${current}`}
        onClick={() => { if (!open) onOpen(); setOpen(!open); }}>{current} ▾</button>
      {open && (
        <div id={listId} role="listbox" aria-label={`${label} voices`} className="taui-voice-list" onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}>
          <button type="button" role="option" aria-selected={!value} onClick={() => { onPick(''); setOpen(false); }}>{fallback}</button>
          {voices === undefined
            ? <p className="tai-fine" role="status">Asking the {local ? 'Mac' : 'provider list'} for voices…</p>
            : voices.length === 0
              ? <p className="tai-fine">{local ? 'This Mac reported no other installed voices. Add voices in System Settings › Accessibility › Spoken Content.' : 'No other voices listed.'}</p>
              : voices.map((v) => <button key={v.id} type="button" role="option" aria-selected={v.id === value} onClick={() => { onPick(v.id); setOpen(false); }}>{v.label}{v.locale ? ` · ${v.locale}` : ''}{v.quality && v.quality !== 'default' ? ` · ${v.quality}` : ''}</button>)}
        </div>
      )}
    </div>
  );
}

export function useTaiConversationParts(p: TaiConversationProps) {
  const s = p.session;
  const live = isLive(s);
  const [picked, setPicked] = useState<TaiSessionMode>(live ? s.mode : 'text');
  const [capMin, setCapMin] = useState<(typeof CAPS)[number]>(2);
  const [approved, setApproved] = useState(false);
  const [budgetUsd,setBudgetUsd]=useState(0.25),[budgetMode,setBudgetMode]=useState<"hard"|"advisory">("hard"),[resume,setResume]=useState(false);
  const [,expiryTick]=useState(0);
  const consentHelp = useId();
  const transport = p.transports.find((t) => t.mode === picked);
  const google = transport?.egress === 'google-live';
  const compatibleResume=google && (transport?.resumeExpiresAt??0)>Date.now();
  useEffect(()=>{setResume(false);setApproved(false);},[picked,transport?.profileId,transport?.profileRevision]);
  useEffect(()=>{if(!transport?.resumeExpiresAt)return;const timer=setTimeout(()=>{setResume(false);setApproved(false);expiryTick(n=>n+1);},Math.max(0,transport.resumeExpiresAt-Date.now()));return()=>clearTimeout(timer);},[transport?.resumeExpiresAt]);
  const paid = transport?.egress === 'xai-realtime' || (transport?.ratePerMinuteUsd ?? 0) > 0;
  useEffect(() => { setApproved(false); }, [transport?.ratePerMinuteUsd, transport?.rateAsOf, transport?.egress, transport?.available,transport?.privacy,transport?.profileId,transport?.profileRevision,transport?.tokenRatesLabel,picked,capMin,p.voiceIds[picked],budgetMode,budgetUsd,resume]);
  const posture = postureFor(s.state);
  const runtime=taiRuntimeVisual(s);
  const micOn = runtime.micOn;
  const speaking = s.state === 'speaking' || !!s.activeResponseId;
  const capMs = capMin * 60_000;
  const ready = !!transport && transport.available === true;
  const canStart = ready && !p.busy && (google ? approved && budgetMode==='advisory' && Number.isFinite(budgetUsd) && budgetUsd>0 : !paid || (approved && transport!.ratePerMinuteUsd != null));
  const startBlocker = !transport ? '' : transport.readiness === 'checking' ? 'Checking readiness…' : transport.available !== true ? (transport.reason ?? 'Unavailable') : google && budgetMode==='hard' ? 'Hard Stop cannot bound a Live token bill. Select Advisory explicitly or use local Qwen.' : (paid || google) && !approved ? 'Tick the approval above to enable Start.' : p.busy ? 'Working…' : '';
  const start = () => {
    if (!transport || !canStart) return;
    p.onStart(picked, google ? { capMs,tools:[],profileId:transport.profileId,profileRevision:transport.profileRevision,voiceId:p.voiceIds[picked]??null,tier:transport.tier as 'free'|'paid',audioEgressConsent:true,acknowledgedPrivacy:transport.privacy,pricingAsOf:transport.rateAsOf??undefined,allowUnknownExposure:true,budgetUsd,budgetMode,resume:resume&&compatibleResume } : paid ? { acknowledgedRatePerMinuteUsd: transport.ratePerMinuteUsd!, capMs, tools: [] } : undefined);
    setApproved(false);
  };
  const statusWord = live && s.mode==='qwen-text' && s.state==='listening' ? 'Ready for typed conversation' : live ? POSTURE_COPY[posture] : transport && transport.mode !== 'text' && transport.readiness && transport.readiness !== 'ready' ? READINESS_COPY[transport.readiness] : POSTURE_COPY[posture];

  const status = (
    <div className="tai-conv-head" data-tai-posture={posture} data-tai-session-state={s.state} data-tai-readiness={transport?.readiness ?? 'unchecked'}>
      <span className="tai-posture" role="status" data-posture={posture}>{statusWord}</span>
      <span className="tai-fine" data-tai-runtime-state={runtime.state}>{runtime.fixture ? 'Simulated session' : runtime.speaking ? 'Audio playback active' : runtime.state === 'processing' ? 'Processing · no playback yet' : runtime.state}</span>
      <span className={`tai-live${micOn ? ' on' : ''}`} data-tai-mic={micOn ? 'on' : 'off'}>
        {micOn ? `● Microphone on · ${s.privacy.egress === 'none' ? 'audio stays on this Mac' : s.privacy.egress==='google-live' ? 'audio is sent to Google' : 'audio is sent to xAI'}` : s.mode === 'fixture' ? 'Rehearsal · simulated events · no audio' : live ? 'Connected · microphone off' : s.mode === 'text' ? 'Typing only' : 'No live session'}
      </span>
      {live && <button type="button" className="tai-pill tai-pill-danger" data-tai-session="stop" onClick={p.onStop}>Stop session</button>}
      {speaking && <button type="button" className="tai-pill" data-tai-session="interrupt" onClick={p.onInterrupt}>Stop speaking</button>}
    </div>
  );

  const sessionPanel = (
    <div className="taui-session" data-taui-session>
      {p.behaviorEditor}
      {live && (s.spend.kind==='xai-realtime-minute' || s.spend.kind==='gemini-live-tokens') && <div className="tai-session-countdown" data-tai-countdown role="timer" aria-label={s.spend.kind==='gemini-live-tokens'?'Google session time':'Grok session time'}>
        <strong>{s.spend.capMs?`${fmtClock(Math.max(0,s.spend.capMs-s.spend.elapsedMs))} remaining`:'Duration cap unknown'}</strong>
        <span>{fmtClock(s.spend.elapsedMs)} elapsed{s.spend.capMs?` · ${fmtClock(s.spend.capMs)} approved limit`:''}</span>
        <small>LocAI stops at the duration limit; this is not a provider invoice ceiling.</small>
      </div>}

      {!live && (
        <div className="tai-transport" role="radiogroup" aria-label="How TAI listens and speaks">
          <p className="tai-fine">Intelligence &amp; voice are explicit. Qwen supports text only or Apple microphone/speech; Grok and Google use their native conversation/voice. Choosing a mode never starts capture.</p>
          {p.transports.map((t) => (
            <button key={t.mode} type="button" role="radio" aria-checked={picked === t.mode} className={`tai-seg${picked === t.mode ? ' on' : ''}`} data-tai-transport={t.mode}
              data-tai-readiness={t.readiness ?? 'unchecked'} title={t.available === false ? t.reason : t.privacy} onClick={() => { setPicked(t.mode); setApproved(false); p.onProbe?.(t.mode); }}>
              {t.label}{t.readiness && t.readiness !== 'ready' && t.mode !== 'text' && t.mode !== 'fixture' ? <small> · {READINESS_COPY[t.readiness]}</small> : null}
            </button>
          ))}
        </div>
      )}
      {!live && transport && transport.mode !== 'text' && (
        <div className={`tai-disclosure${paid ? ' paid' : ''}`} data-tai-disclosure={transport.mode}>
          <p><strong>{google ? transport.costClass==='conditional-free' ? 'Eligible Free project rates; billing entitlement unverified.' : 'Paid token session.' : paid ? 'Paid session.' : 'No cost.'}</strong> {transport.billing}</p>
          <p className="tai-fine">{transport.privacy}{transport.bargeIn === 'natural' ? ' You can talk over TAI to interrupt; Stop always works.' : ' Use Stop to interrupt.'}</p>
          {transport.readiness && transport.readiness !== 'ready' && <p role="status" className="tai-fine taui-readiness" data-readiness={transport.readiness}>{READINESS_COPY[transport.readiness]}{transport.reason ? ` — ${transport.reason}` : ''}</p>}
          {paid && (
            <fieldset className="tai-consent" aria-label="Paid session consent">
              <div className="taui-caps" role="radiogroup" aria-label="Session limit">
                {CAPS.map((c) => <button key={c} type="button" role="radio" aria-checked={capMin === c} className={`tai-seg${capMin === c ? ' on' : ''}`} data-tai-cap={c} onClick={() => { setCapMin(c); setApproved(false); }}>{c} min</button>)}
              </div>
              <label className={`taui-consent-row${approved ? ' on' : ''}`}>
                <input type="checkbox" checked={approved} onChange={(e) => setApproved(e.target.checked)} data-tai-consent aria-describedby={consentHelp} />
                <span>Approve one Grok voice session · up to {capMin} min · {fmtUsd(transport.ratePerMinuteUsd)}/min · about {fmtUsd(transport.ratePerMinuteUsd == null ? null : transport.ratePerMinuteUsd * capMin)} base · tools off</span>
              </label>
              <p id={consentHelp} className="tai-fine">Changing the limit clears approval. LocAI stops the session at the limit; xAI's invoice is not capped by LocAI.</p>
              {/* v6.8.3.3 #29 — the long citation is a disclosure in the narrow rail; the rate itself stays in the consent row. */}
              <details className="taui-rate-source" data-tai-rate-source><summary>Rate source{transport.rateAsOf ? ` · as of ${transport.rateAsOf}` : ''}</summary><p className="tai-fine">{transport.rateSource ?? 'Unknown'}{transport.rateAsOf ? ` · as of ${transport.rateAsOf}` : ''}.</p></details>
            </fieldset>
          )}
          {google && <fieldset className="tai-consent" aria-label="Google Live session consent">
            <p className="tai-fine">Selected profile: {transport.profileId}. No automatic reconnect or Free-to-Paid fallback. Tools/search off. Submitted audio/content leave this Mac. Actual bill and current entitlement are unverified.</p>
            <div className="taui-caps" role="radiogroup" aria-label="Google session duration">{CAPS.map(c=><button key={c} type="button" role="radio" aria-checked={capMin===c} className={`tai-seg${capMin===c?' on':''}`} onClick={()=>{setCapMin(c);setApproved(false);}}>{c} min</button>)}</div>
            <label>Financial posture<select aria-label="Google financial posture" value={budgetMode} onChange={e=>setBudgetMode(e.target.value as 'hard'|'advisory')}><option value="hard">Hard Stop — unbounded Live unavailable</option><option value="advisory">Advisory — explicit unbounded billing approval</option></select></label>
            <label>Advisory USD target<input aria-label="Google advisory target" type="number" step="0.05" min="0.01" value={budgetUsd} onChange={e=>setBudgetUsd(Number(e.target.value))}/></label>
            {compatibleResume && <label><input type="checkbox" checked={resume} onChange={e=>setResume(e.target.checked)}/>Resume the last provider-approved state for this profile (new duration/billing approval required).</label>}
            <label className="taui-consent-row"><input type="checkbox" data-google-live-consent checked={approved} disabled={budgetMode==='hard'} onChange={e=>setApproved(e.target.checked)}/><span>Approve this exact profile, Google audio/content egress and the disclosed tier privacy terms; allow Unknown/unbounded billing exposure for one {capMin}-minute session. Target {fmtUsd(budgetUsd)} is not a guaranteed ceiling.</span></label>
            <p className="tai-fine">{transport.tokenRatesLabel??'Published token rates Unknown; do not infer free billing.'} Google's Tier 1 $10 rolling-ten-minute limit is not your session ceiling.</p>
            <details className="taui-rate-source"><summary>Published pricing · {transport.rateAsOf}</summary><p>{transport.rateSource}</p></details>
          </fieldset>}
          <button type="button" className="tai-pill tai-pill-primary" data-tai-session="start" disabled={!canStart} aria-describedby={startBlocker ? `${consentHelp}-why` : undefined} onClick={start}>
            {google ? resume&&compatibleResume ? 'Resume approved Google session' : 'Start approved Google session' : paid ? 'Start paid session' : 'Start session'}
          </button>
          {startBlocker && <p id={`${consentHelp}-why`} className="tai-fine taui-start-why" data-tai-start-why>{startBlocker}</p>}
        </div>
      )}
      {live && s.spend.kind === 'xai-realtime-minute' && (
        <p className="tai-spend" data-tai-spend role="status">
          {fmtClock(s.spend.elapsedMs)}{s.spend.capMs ? ` of ${fmtClock(s.spend.capMs)}` : ''} · about {fmtUsd(s.spend.estimateUsd)} base (derived from elapsed time, not an invoice) · tools {s.spend.toolsEnabled.length ? s.spend.toolsEnabled.join(', ') : 'off'}
        </p>
      )}
      {s.spend.kind==='gemini-live-tokens' && <p className="tai-fine" data-google-usage>Google token billing · session total Unknown · {s.providerUsage?.length??0} provider usage observations. Per-observation estimates are not a session invoice. {s.recovery?.reason}<br/>Stop speaking ends the Live connection; natural provider interruption remains available.</p>}
      {s.error && <p role="alert" className="tai-error">{s.error.reason}{s.error.hint ? ` — ${s.error.hint}` : ''}</p>}
      {(s.mode === 'qwen-local' || s.mode === 'qwen-text') && <p className="tai-fine" data-tai-intelligence>Intelligence: Qwen3.5-4B on this Mac · speech: {s.mode==='qwen-text'?'off · no microphone':'Apple'} · read-only retrieval requires approval; recommendations never dispatch.</p>}
      {(s.mode === 'qwen-local' || s.mode === 'qwen-text') && (() => {
        const last = [...s.turns].reverse().find(t => t.role === 'assistant' && t.generationReceipt);
        const r = last?.role === 'assistant' ? last.generationReceipt : undefined;
        return r ? <details className="tai-tools" data-tai-local-diagnostics><summary>Local response metrics</summary><div className="tai-tools-body">
          <p className="tai-fine">{r.modelId} · {r.runtime} {r.runtimeVersion} · context budget {r.contextTokens.toLocaleString()} tokens</p>
          <p className="tai-fine">First generated token: {r.firstGeneratedTokenMs == null ? 'Unknown' : `${Math.round(r.firstGeneratedTokenMs)} ms`} · first text delivered to the UI: {r.firstUserVisibleTextMs == null ? 'Unknown' : `${Math.round(r.firstUserVisibleTextMs)} ms`}</p>
          <p className="tai-fine">Completion: {r.completionMs == null ? 'Unknown' : `${Math.round(r.completionMs)} ms`} · output: {r.outputTokens ?? 'Unknown'} tokens · {r.outputTokensPerSecond == null ? 'Unknown speed' : `${r.outputTokensPerSecond.toFixed(1)} tokens/s`}</p>
          <p className="tai-fine">MLX peak / active allocation: {r.mlxPeakMemoryGb == null ? 'Unknown' : `${r.mlxPeakMemoryGb.toFixed(2)} GB`} / {r.mlxActiveMemoryGb == null ? 'Unknown' : `${r.mlxActiveMemoryGb.toFixed(2)} GB`} · older messages omitted by wire/token budgets: {r.clientDroppedMessages ?? 'Unknown'} / {r.droppedMessages ?? 'Unknown'}{r.finishReason === 'length' ? ' · output reached its token limit' : ''}</p>
          {last?.role === 'assistant' && last.playbackStartedAt != null && <p className="tai-fine">Response start → native playback-start receipt: {last.playbackStartedAt - last.startedAt} ms</p>}
          <p className="tai-fine">Measured runtime facts; UI delivery is not first audible playback or screen-paint timing. These are not owner hardware acceptance or an invoice.</p>
        </div></details> : null;
      })()}
      {p.historyPanel&&<details className="taui-fold" data-tai-history-fold><summary>Conversation history &amp; export</summary>{p.historyPanel}</details>}
      {google&&<p className="tai-fine">Google native speech · provider default voice. No unverified voice list is offered.</p>}
      {live&&<p className="tai-fine" data-tai-voice-applies>Active session voice: {s.voice.label??s.voice.id??'System/provider default'}. Voice changes apply to the next session. Stop, then Start to use your new selection.</p>}
      <div className="taui-voices">
        {p.transports.filter((t) => t.mode===(live?s.mode:picked) && (t.mode === 'apple-local' || t.mode === 'qwen-local' || t.mode === 'xai-realtime')).map((t) => (
          <VoicePill key={t.mode} label={t.mode === 'qwen-local' ? 'Qwen speech · Apple' : t.mode === 'apple-local' ? 'Apple fixture speech' : 'Grok voice'} mode={t.mode} value={p.voiceIds[t.mode]} voices={p.voices[t.mode]}
            onOpen={() => p.onLoadVoices(t.mode)} onPick={(id) => p.onVoice(t.mode, id)} />
        ))}
      </div>
    </div>
  );

  const lines = transcriptLines(s);
  const streamer = <ol className="tai-streamer" aria-live="polite" aria-label="Live conversation" data-tai-streamer>{lines.slice(-8).map(l => <li key={l.id} data-who={l.who}><strong>{l.who}</strong> <span>{l.text || '…'}</span> <small>{l.note}</small>{(() => { const turn = s.turns.find(t => t.id === l.id); return turn?.role === 'assistant' && turn.evidenceReceipts?.length ? <details><summary>Retrieval evidence</summary>{turn.evidenceReceipts.map((r,i) => <p key={i}>{r}</p>)}{turn.governorRecommendation && <pre>{JSON.stringify(turn.governorRecommendation,null,2)}</pre>}</details> : null; })()}</li>)}</ol>;
  const transcript = (
    <ol className="tai-transcript" aria-live="polite" aria-label="Conversation transcript">
      {lines.length === 0
        ? <li className="tai-empty">Type below or start a voice session. Plain text talks to TAI; “/” opens a destination.</li>
        : lines.map((l) => <li key={l.id} data-who={l.who}><strong>{l.who}</strong> <span>{l.text || '…'}</span> <small>{l.note}</small>{(() => { const turn = s.turns.find(t => t.id === l.id); return turn?.role === 'assistant' && turn.evidenceReceipts?.length ? <details><summary>Retrieval evidence</summary>{turn.evidenceReceipts.map((r,i) => <p key={i}>{r}</p>)}{turn.governorRecommendation && <pre>{JSON.stringify(turn.governorRecommendation,null,2)}</pre>}</details> : null; })()}</li>)}
    </ol>
  );

  const tools = (extra?: ReactNode) => (
    <details className="tai-tools" data-tai-tools>
      <summary>Tools</summary>
      <div className="tai-tools-body">{p.tools}{extra}</div>
    </details>
  );

  return { status, sessionPanel, transcript, streamer, tools, live, posture };
}

/** Stacked composition (used when TAI is not hosted on its stage layout). */
export function TaiConversation(p: TaiConversationProps) {
  const parts = useTaiConversationParts(p);
  return (
    <section className="tai-conversation" aria-label="TAI conversation">
      {parts.status}
      {parts.sessionPanel}
      {parts.transcript}
      {p.composer}
      {p.approvals}
      {parts.tools()}
    </section>
  );
}
