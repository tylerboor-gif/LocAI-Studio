import { DetailPill, PillGroup, Popover, SettingRow, Toggle } from '../ui';
import {taiSessionPresentation} from './sessionPresentation';
import { createPortal } from 'react-dom';
/**
 * TAI's conversation surface (presentation only), v6.8.3.1.
 *
 * `useTaiConversationParts` yields independently placeable parts so the TAI stage can arrange them like the
 * future home screen: a live STATUS line above the orb, the TRANSCRIPT under it, and the SESSION panel
 * (transport, readiness, paid consent, voice) in the side rail. `TaiConversation` composes them stacked, as
 * before. Every consequential act is a host callback; nothing here navigates, sends, spends or opens a microphone.
 */
import { useEffect, useLayoutEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { localStartLineOf, localStartRevision, seatedLocalModel, subscribeLocalStart } from '../../utils/tai/localModels';
import { deepBrainChangedAt, subscribeDeepChange, deepChangeRevision } from '../../utils/tai/brains/deepChange';   // v6.8.8.9 s6 (0b.5): import-free
import { realtimeVoicesBlockedReason, realtimeConsentTools, subscribeRealtimePrefs, realtimePrefsRevision } from '../../utils/tai/realtimePrefs';   // v6.8.8.10 s3 (A3): import-light
import { subscribeCloudPrefs, cloudPrefsRevision } from '../../utils/tai/cloudPrefs';
import { ON_HIS_PHONE, postureFor, transcriptLines, READINESS_COPY, type TaiReadiness, type TaiSessionMode, type TaiSessionV1, type TaiTurnRoute } from '../../utils/tai/sessionProtocol';
import {taiRuntimeVisual} from './taiModel';
import { useStickToBottom } from './stageLayout';

import type { TaiVoiceDiscovery as VoiceDiscovery } from '../../utils/tai/sessionProtocol';

export interface TaiTransportOption {
  mode: TaiSessionMode;
  label: string;
  available: boolean | null;
  reason?: string;
  /** v6.8.3.1 — checked readiness of the real launcher/helper (absent = not checked yet). */
  readiness?: TaiReadiness;
  egress: import('../../utils/tai/voiceAdapter').TaiAdapterDisclosure['egress'];
  costClass?: import('../../utils/tai/voiceAdapter').TaiAdapterDisclosure['costClass'];
  profileId?: string;profileRevision?:number;tier?:'free'|'paid'|'unknown';
  tokenRatesLabel?:string;
  resumeExpiresAt?:number;
  billing: string;
  /** v6.8.8.11 Gate Z.0: what opens the cost line when it is not "No cost." (a paid deep brain is chosen) */ costWord?: string;
  privacy: string;
  ratePerMinuteUsd: number | null;
  rateSource: string | null;
  rateAsOf: string | null;
  bargeIn: 'natural' | 'keyword' | 'stop-control-only';
  /** v6.8.5.2 — identity of the model-card settings this option would start with; an approval is bound to it. */
  configId?: string;
  /** v6.8.8.10 s4 (0.2): what the session's model takes (voiceAdapter.ts TaiAdapterDisclosure.takes). */
  takes?: { tools: boolean; pictures: boolean };
}
/** v6.8.5.2 (#69) — one curated model card, as plain data from the host. A card may own several session modes
 *  (Qwen: Apple voice or text only); the hybrid is a route, and Free/Paid are separate credential profiles. */
export interface TaiModelCardView {
  id: string; title: string; family: 'local' | 'hybrid' | 'cloud';
  modes: Array<{ mode: TaiSessionMode; label: string }>;
  residency: string; egress: string; voice: string; model: string; note: string;
  /** Provider accent, used only inside the settings rail (never on TAI, the horizon, the backdrop or a composer). */
  accent: 'apple' | 'qwen' | 'hybrid' | 'xai' | 'gemini' | 'openai' | 'claude' | 'gemma';
  /** v6.8.8.7 s4 (P6): why this card cannot be selected now (Zero-egress for the paid card), shown on it. */
  blocked?: string | null;
  /** v6.8.8.10 s5 (Z0.2): a note on the card that does not block it (the paid card while Paid brain is off: chosen and set
   *  up as any card, it does not answer until he turns the switch on). */
  standing?: string | null;
}
export type TaiPaidConsentInput = import("../../utils/tai/sessionController").TaiPaidConsent;
export interface TaiConversationProps {
  session: TaiSessionV1;
  transports: TaiTransportOption[];
  voices: Partial<Record<TaiSessionMode, Array<{ id: string; label: string; locale?: string; quality?: string; engine?: 'apple' | 'qwen' | 'pocket'; note?: string; unavailable?: boolean }>>>;
  voiceIds: Partial<Record<TaiSessionMode, string>>;
  voiceDiscovery?: Partial<Record<TaiSessionMode, VoiceDiscovery>>;
  /** The owner chose Qwen3-TTS voices only (TAI settings › Voice engines). */
  qwenOnlyVoices?: boolean;
  preferredMode?: TaiSessionMode;
  /** `sessionOnly` (v6.8.8.7 s4, P1): the paid card is chosen for this run only; the saved next-session choice stays. */
  onSelectMode?: (mode: TaiSessionMode, o?: { sessionOnly?: boolean }) => void;
  /** v6.8.8.7 s4 (P1): "Apple + Paid Cloud" shares the hybrid's mode; selecting it (or any other card) is the paid choice. */
  paidSelected?: boolean;
  onSelectPaid?: (on: boolean) => void;
  onVoice: (mode: TaiSessionMode, id: string) => void;
  onLoadVoices: (mode: TaiSessionMode, refresh?: boolean) => void;
  /** Owner picked a transport: the host may check readiness (never opens a microphone or a paid connection). */
  onProbe?: (mode: TaiSessionMode) => void;
  /** Universal Composer owns these action controls; other hosts retain their existing session controls. */
  composerOwnsControls?: boolean;
  /** v6.8.5.3 Gate E reissue (C): the host relays this conversation's Start facts and its own start/stop to the Universal
   *  Composer's primary slot. `composerMounted` false → the rail keeps its own Start button. */
  onStartAction?: (state: TaiStartFacts, own: { start: () => void; stop: () => void; voice?: () => void }) => void;
  /** v6.8.7.1.3 (Ty): turn the microphone on in a session started by typing (same session, same brain). */
  onVoiceOn?: () => void;
  composerMounted?: boolean;
  /** v6.8.5.3 Gate E reissue (E): ambient listening's microphone, as TaiCompanion derives it (hot = really capturing). */
  ambientMic?: 'hot' | 'armed' | null;
  onStart: (mode: TaiSessionMode, consent?: TaiPaidConsentInput) => void;
  onStop: () => void;
  onInterrupt: () => void;
  busy?: boolean;
  composer: ReactNode;
  /** v6.8.5.2 Gate E — the same composer in either presentation (the stage's Void, or the summoned Mini Whisper Dock).
   *  The host renders it; only one presentation is mounted at a time. Absent → `composer` is used as is. */
  renderComposer?: (presentation: 'full' | 'mini', opts?: { autoFocus?: boolean }) => ReactNode;
  tools?: ReactNode;
  approvals?:ReactNode;
  /** v6.8.8.6 2B (B2b item 9): the host says a review card waits in `approvals` (Mini shows it beside her when docked). */
  approvalWaiting?: boolean;
  /** v6.8.8.6 session 6 (H9): the exact-terms card(s) the host chose; Mini shows them where he is talking (the stage shows
   *  them as a popover, TaiDelivery). Null when none. */
  termsCard?: ReactNode | null;
  /** v6.9 s7 (B1): a hidden booking card's pill, or null. */
  termsPill?: ReactNode | null;
  /** The same for every booking shown, hidden or not: for the stage while she is closed. */
  termsAsleep?: ReactNode | null;
  /** v6.8.5.1 (#59) — Vision Evidence: inspect, confirm and grade one TIA look. Beside the conversation, never over TAI. */
  vision?: ReactNode;
  /** v6.8.5.2 — the host's read-only evidence panel for one look turn (the conversation holds no evidence UI of its own). */
  renderVisionEvidence?: (session: TaiSessionV1, responseId: string, onClose: () => void) => ReactNode;
  /** v6.8.8.9 s3 (D4.2): what her document tool wrote, as a card (the host renders TaiDocumentCard: the conversation itself
   *  holds no launcher call). */
  renderDocumentCard?: (doc: NonNullable<TaiTurnRoute['document']>, responseId: string) => ReactNode;
  /** v6.8.6.2 Gate E — the host's verification chip for the owner turn this reply answers (inside the turn's own row). */
  renderTurnChip?: (userTurnId: string) => ReactNode;
  behaviorEditor?: ReactNode;
  /** v6.8.5.2 — curated model cards (replaces the session dropdown) and the host's settings panel for one mode. */
  cards?: TaiModelCardView[];
  modelSettings?: (mode: TaiSessionMode, live: boolean) => ReactNode;
  /** v6.8.8.6 Gate R: the selected model's own tools, shown first in the rail's one Tools section. */
  modelTools?: (mode: TaiSessionMode) => ReactNode;
  /** RESUME_AFTER_G2 G2b item 4 [T]: the rail's second section (TIA's local brain setting and Deep brain) and its wake
   *  phrases (after Tools), for the chosen (or live) mode; the host decides which modes have them. */
  brainSettings?: (mode: TaiSessionMode) => ReactNode;
  wakePhrases?: (mode: TaiSessionMode) => ReactNode;
  historyPanel?: ReactNode;
  /** v6.8.8.6 2B (H2 item 4): where the Diagnostics pill goes (the host's slot below the TIA Native status). Absent: it
   *  stays beside the history link (the stacked view). */
  diagnosticsSlot?: HTMLElement | null;
  usagePanel?:ReactNode;
  /** v6.8.6.1 Gate D — items after the turns in the live conversation (the minutes cards), and the host's
   *  "Voice engines" settings section. (v6.8.8 Gate C: "Listening & minutes" left the rail for What TIA can do.) */
  afterTurns?: ReactNode;
  voiceEnginesPanel?: ReactNode;
  /** v6.8.6 Gate D — say a short owner turn for them (the Ask-first Run / Not now chips go through the same turn path). */
  onSay?: (text: string) => void;
  /** v6.8.6 Gate D — the host's Shortcuts hooks (the transport stays outside components/tai): the shortcut waiting on an
   *  Ask-first answer for this session, and opening the Shortcuts app for a draft recipe. */
  shortcutAsk?: (sessionId: string) => string | null;
  onOpenShortcuts?: () => void;
}

const POSTURE_COPY = { rest: 'Resting', listening: 'Listening', thinking: 'Thinking', speaking: 'Speaking', interrupted: 'Interrupted', error: 'Needs attention' } as const;
const CAPS = [1, 2, 5] as const;
const fmtUsd = (n: number | null | undefined) => (n == null ? 'Unknown' : `$${n.toFixed(n > 0 && n < 0.01 ? 4 : 2)}`);
const fmtClock = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;
/** What the composer's microphone shows and whether this conversation's own Start would proceed now. */
export interface TaiStartFacts { startable: boolean; voice: boolean; canStart: boolean; blocker: string; needsApproval: boolean; live: boolean; liveMode: TaiSessionMode | null; busy: boolean; label: string; voiceOff?: boolean }
/** v6.8.7.1.3: the local options a typed turn starts with the microphone off, which can listen in the same session. */
export const TYPED_VOICE_MODES: readonly TaiSessionMode[] = ['qwen-apple', 'apple-intelligence', 'qwen-local', 'macgpt'];
const isLive = (s: TaiSessionV1) => !['idle', 'stopped', 'error'].includes(s.state) && s.mode !== 'text';

/** Bound a floating voice list to the actual visible viewport, independent of rail scroll clipping. */
export function taiVoiceMenuRect(anchor: {left:number;top:number;bottom:number;width:number}, viewport: {left:number;top:number;width:number;height:number}, desiredHeight=260) {
  const pad=8, availableWidth=Math.max(0,viewport.width-pad*2), width=Math.min(320,Math.max(220,anchor.width),availableWidth);
  const left=Math.max(viewport.left+pad,Math.min(anchor.left,viewport.left+viewport.width-pad-width));
  const below=Math.max(0,viewport.top+viewport.height-pad-anchor.bottom-4), above=Math.max(0,anchor.top-viewport.top-pad-4);
  const up=below<Math.min(desiredHeight,170)&&above>below, maxHeight=Math.max(0,Math.min(desiredHeight,up?above:below));
  const top=Math.max(viewport.top+pad,Math.min(up?anchor.top-4-maxHeight:anchor.bottom+4,viewport.top+viewport.height-pad-maxHeight));
  return {left,top,width,maxHeight};
}

/** v6.8.5.3 Gate P — a composer menu (Voice, Destinations) is anchored to its own pill: it opens ABOVE the composer
 *  opening, left-aligned with the trigger, clamped to the viewport, and scrolls internally when long. It never chooses a
 *  side of the stage, so it can no longer land on the settings rail. Below the composer only when there is more room. */
export function taiComposerMenuRect(anchor: {left:number;top:number;bottom:number;width:number}, viewport: {left:number;top:number;width:number;height:number}, desiredHeight=260, composer?: {top:number;bottom:number}) {
  const pad=8, gap=6, width=Math.min(320,Math.max(220,anchor.width),Math.max(0,viewport.width-pad*2));
  const left=Math.max(viewport.left+pad,Math.min(anchor.left,viewport.left+viewport.width-pad-width));
  const topEdge=composer?.top??anchor.top, bottomEdge=composer?.bottom??anchor.bottom;
  const above=Math.max(0,topEdge-gap-viewport.top-pad), below=Math.max(0,viewport.top+viewport.height-pad-bottomEdge-gap);
  const up=above>=Math.min(desiredHeight,160)||above>=below, maxHeight=Math.max(0,Math.min(desiredHeight,up?above:below));
  return {left,top:up?topEdge-gap-maxHeight:bottomEdge+gap,width,maxHeight};
}
/** The composer opening a menu trigger sits in (full stage or Mini). */
export function composerOpening(anchor: HTMLElement) {
  return anchor.closest('.tai-void, [data-tai-composer]')?.getBoundingClientRect();
}

/** v6.8.6 — the narrow composer's Voice pill: a speaker and a caret (the full label stays the accessible name and title). */
export const SpeakerGlyph = () => <svg aria-hidden="true" width="22" height="15" viewBox="0 0 34 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9h4l5-4v14l-5-4H3z" /><path d="M16 8.5a5 5 0 0 1 0 7" /><path d="M19.5 5.5a9 9 0 0 1 0 13" /><path d="M26 10.5l3 3 3-3" /></svg>;

/** Compact voice chooser: a pill that opens a short list; a single reported voice is stated, not offered as a menu. */
export function VoicePill({ label, mode, value, voices, discovery, onOpen, onRefresh, onPick, compact = false, sessionNote, qwenOnlyVoices = false, settling = false }: { settling?: boolean; qwenOnlyVoices?: boolean; label: string; mode: TaiSessionMode; value?: string; voices?: Array<{ id: string; label: string; locale?: string; quality?: string; engine?: 'apple' | 'qwen' | 'pocket'; note?: string; unavailable?: boolean }>; discovery?: VoiceDiscovery; onOpen: () => void; onRefresh: () => void; onPick: (id: string) => void; compact?: boolean; sessionNote?: string }) {
  const [open,setOpen]=useState(false),[placement,setPlacement]=useState<ReturnType<typeof taiVoiceMenuRect>>({left:8,top:8,width:220,maxHeight:260});
  const button=useRef<HTMLButtonElement>(null),box=useRef<HTMLDivElement>(null),list=useRef<HTMLDivElement>(null),listId=useId();
  const local=mode==='apple-local'||mode==='qwen-local'||mode==='apple-intelligence'||mode==='qwen-apple'||mode==='macgpt',google=mode.startsWith('gemini-live-');
  const qwenOnly=local&&qwenOnlyVoices;   // the owner's Voice engines choice, read by the host (local persistence stays there)
  const fallback=qwenOnly?'Choose a Qwen voice':local?'System default':google?'Provider default':mode==='openai-live'?'Marin (default)':'Eve (default)';
  const selected=voices?.find(v=>v.id===value);
  const current=compact ? discovery?.state==='error' ? 'Voice unavailable' : discovery?.state==='loading' ? 'Voice · Loading…' : voices===undefined ? value ? 'Saved voice · checking availability…' : 'Voice · Choose…' : value&&!selected ? settling ? 'Voice · Loading…' : 'Voice unavailable' : `Voice · ${selected?.label??fallback}`
    : selected?.label??(value?'Unavailable selection':fallback);
  const close=(focus=false)=>{setOpen(false);if(focus)button.current?.focus();};
  useEffect(()=>{
    if(!open)return;
    const selected=list.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')??list.current?.querySelector<HTMLButtonElement>('button');selected?.focus();
    const outside=(e:PointerEvent)=>{if(e.target instanceof Node&&!box.current?.contains(e.target)&&!list.current?.contains(e.target))close();};
    document.addEventListener('pointerdown',outside);return()=>document.removeEventListener('pointerdown',outside);
  },[open]);
  useLayoutEffect(()=>{
    if(!open)return;
    const position=()=>{
      const anchor=button.current?.getBoundingClientRect();if(!anchor)return;
      const v=window.visualViewport, viewport={left:v?.offsetLeft??0,top:v?.offsetTop??0,width:v?.width??window.innerWidth,height:v?.height??window.innerHeight};
      if(anchor.bottom<viewport.top||anchor.top>viewport.top+viewport.height){close();return;}
      const desired=Math.min(260,list.current?.scrollHeight||260);
      const next=compact&&button.current?taiComposerMenuRect(anchor,viewport,desired,composerOpening(button.current)):taiVoiceMenuRect(anchor,viewport,desired);
      setPlacement(previous=>Object.keys(next).every(key=>next[key as keyof typeof next]===previous[key as keyof typeof previous])?previous:next);
    };
    position();
    const ro=typeof ResizeObserver==='undefined'?null:new ResizeObserver(position);if(button.current)ro?.observe(button.current);if(list.current)ro?.observe(list.current);
    window.addEventListener('resize',position);window.addEventListener('scroll',position,true);
    window.visualViewport?.addEventListener('resize',position);window.visualViewport?.addEventListener('scroll',position);
    return()=>{ro?.disconnect();window.removeEventListener('resize',position);window.removeEventListener('scroll',position,true);window.visualViewport?.removeEventListener('resize',position);window.visualViewport?.removeEventListener('scroll',position);};
  },[open]);
  return <div className="taui-voice" data-taui-voice={mode} ref={box}>
    {!compact && <span className="taui-voice-label">{label}</span>}
    <button ref={button} type="button" className="btn btn-ghost taui-voice-pill" aria-haspopup="listbox" aria-expanded={open} aria-controls={listId} aria-label={`${label} voice: ${current}`} title={value ? `${selected?.label??'Selected voice'} · ${value}` : current}
      onKeyDown={e=>{if(e.key==='Escape')close(true);}}
      onClick={()=>{if(open){close(true);return;}onOpen();setOpen(true);}}>{compact ? <><span className="taui-label-roomy">{current} ▾</span><span className="taui-label-compact"><SpeakerGlyph /></span></> : <>{current} ▾</>}</button>
    {open&&createPortal(<div ref={list} className="taui-voice-list" data-tai-voice-popup style={placement}
      onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(true);}else if(e.key==='Tab')close(true);else if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){
        e.preventDefault();const options=Array.from(list.current?.querySelectorAll<HTMLButtonElement>('button[role="option"]')??[]),i=options.indexOf(document.activeElement as HTMLButtonElement);
        options[e.key==='Home'?0:e.key==='End'?options.length-1:(i+(e.key==='ArrowDown'?1:-1)+options.length)%options.length]?.focus();}}}>
      {sessionNote && <p className="tai-fine" role="status">{sessionNote}</p>}
      <div id={listId} role="listbox" aria-label={`${label} voices`}>
      {!qwenOnly&&<button type="button" role="option" aria-selected={!value} onClick={()=>{onPick('');close(true);}}>{fallback}</button>}
      {discovery?.state==='error'?<p className="tai-fine" role="alert">Voice discovery failed: {discovery.reason}. This is not an empty installed roster.</p>:discovery?.state==='loading'||voices===undefined?<p className="tai-fine" role="status">Asking the {local?'Mac':'provider list'} for voices…</p>:voices.length===0?<p className="tai-fine">{local?'This Mac reported no other installed voices. Add voices in System Settings › Accessibility › Spoken Content.':'No other voices listed.'}</p>:voices.map(v=><button key={v.id} type="button" role="option" aria-selected={v.id===value} aria-disabled={v.unavailable||undefined} data-voice-unavailable={v.unavailable||undefined} onClick={()=>{if(v.unavailable)return;onPick(v.id);close(true);}} title={v.note??v.label}>{v.label}{v.unavailable&&<span className="tai-chip">Unavailable</span>}{local&&<span className="tai-chip">{v.engine==='pocket'?'Pocket':v.engine==='qwen'?'Qwen':'Apple'}</span>}{v.id===value&&<span className="tai-chip">Active</span>}{v.locale?` · ${v.locale}`:''}{v.quality&&v.quality!=='default'?` · ${v.quality}`:''}</button>)}
      </div>
      <button type="button" className="btn btn-ghost" disabled={discovery?.state==='loading'} onClick={onRefresh}>{discovery?.state==='error'?'Retry voice discovery':'Refresh voices'}</button>
    </div>,document.body)}
  </div>;
}

/** v6.8.8.9 s9 (C1) [Ty, 12-13, 12-18]: "Check Readiness" has left the composer. Readiness is checked by itself when a
 *  conversation starts, and its one button is in Settings › System & Remote (TaiReadinessCheck). This renders nothing; the host's
 *  placement is removed with it (kept only so a host that still places it compiles). */
export function ComposerReadiness(_: { mode: TaiSessionMode; readiness?: TaiReadiness; reason?: string; onProbe: () => void }): null {
  return null;
}

export function useTaiConversationParts(p: TaiConversationProps) {
  const s = p.session;
  const live = isLive(s);
  const [localPicked, setPicked] = useState<TaiSessionMode>(() => {
    const saved = live ? s.mode : p.preferredMode ?? s.mode;
    return saved && p.transports.some(t => t.mode === saved) ? saved : 'text';
  });
  // Host selection stays authoritative across rail remounts; active sessions retain their actual mode.
  const picked = live ? s.mode : p.preferredMode ?? localPicked;
  /** The owner's choice for the next session (equals `picked` when nothing is live). */
  const nextPick = p.preferredMode ?? localPicked;
  const [capMin, setCapMin] = useState<(typeof CAPS)[number]>(2);
  const [diagnosticsOpen,setDiagnosticsOpen]=useState(false);
  const [budgetUsd,setBudgetUsd]=useState(0.25),[resume,setResume]=useState(false);
  const [inspect, setInspect] = useState<string | null>(null);
  const [,expiryTick]=useState(0);
  const consentHelp = useId();
  const transport = p.transports.find((t) => t.mode === picked);
  const google = transport?.egress === 'google-live';
  const googlePaid = google && transport?.tier === 'paid';
  const budgetOk = Number.isFinite(budgetUsd) && budgetUsd > 0;
  const compatibleResume=google && (transport?.resumeExpiresAt??0)>Date.now();
  useEffect(()=>{setResume(false);},[picked,transport?.profileId,transport?.profileRevision,p.voiceIds[picked]]);
  useEffect(()=>{if(!transport?.resumeExpiresAt)return;const timer=setTimeout(()=>{setResume(false);expiryTick(n=>n+1);},Math.max(0,transport.resumeExpiresAt-Date.now()));return()=>clearTimeout(timer);},[transport?.resumeExpiresAt]);
  const gpt = transport?.egress === 'openai-live', paid = transport?.egress === 'xai-realtime' || gpt;   // v6.8.8.13 s5 (B2): billed by the minute
  const showSessionFacts = live || s.mode === picked;
  /* v6.8.8.10 s3 (Gate A3) [Ty, 12-20: the per-session egress boxes moved to standing Controls]: a Gemini Live or Grok session
     needs no box ticked each time. With "Cloud voice sessions" on under Abilities › Overview (and Zero-egress off) Start
     connects; the consent the box used to build is built the same way at Start, bound to this profile, its revision and
     privacy terms, the voice, the limit chosen here and, for Paid, the alert target here (Advisory, never a ceiling). The
     controller and the minter still check it exactly (geminiLiveConsent.ts, sessionController.ts). */
  useSyncExternalStore(subscribeRealtimePrefs, realtimePrefsRevision, realtimePrefsRevision);
  useSyncExternalStore(subscribeCloudPrefs, cloudPrefsRevision, cloudPrefsRevision);
  const standingWhy = (google || paid) ? realtimeVoicesBlockedReason() : null;
  const approved = !standingWhy && !!transport && transport.available === true && (!googlePaid || budgetOk);
  /* v6.8.8.10 s4 (0.2): the tools this session would be offered, from what its model takes and his switches now (none on a
     model that takes no tools, whatever the switches), so the profile line says "tools on (N)" only when it is true. */
  const sessionTools = transport?.takes?.tools ? realtimeConsentTools({ vision: transport.takes.pictures }) : [];
  const googleConsent = (): TaiPaidConsentInput | null => (!google || !transport ? null : { capMs: capMin * 60_000, tools: sessionTools /* s3 (Gate B), s4 (0.5): her tools as his switches allow, only on a model that takes them */, profileId: transport.profileId, profileRevision: transport.profileRevision, voiceId: p.voiceIds[picked] ?? null, tier: transport.tier as 'free' | 'paid', audioEgressConsent: true, acknowledgedPrivacy: transport.privacy, pricingAsOf: transport.rateAsOf ?? undefined, resume: resume && compatibleResume,
    ...(googlePaid ? { allowUnknownExposure: true, budgetUsd, budgetMode: 'advisory' as const } : {}) });
  /* Without host card data (a host that predates v6.8.5.2), each model transport is its own plain card. */
  const cards: TaiModelCardView[] = p.cards ?? p.transports.filter(t => !['text', 'fixture', 'apple-local'].includes(t.mode)).map(t => ({
    id: t.mode, title: t.label, family: t.egress === 'none' ? 'local' : 'cloud', modes: [{ mode: t.mode, label: t.label }],
    residency: t.egress === 'none' ? 'On this Mac' : 'Cloud', egress: t.privacy, voice: '', model: '', note: '', accent: t.egress === 'xai-realtime' ? 'xai' : t.egress === 'openai-live' ? 'openai' : t.egress === 'google-live' ? 'gemini' : 'qwen' }));
  /** Each selectable mode carries its readiness, as the old option did (tests and diagnostics read it). */
  const optionAttrs = (mode: TaiSessionMode) => ({ 'data-tai-mode-option': mode, 'data-tai-transport': mode, 'data-tai-readiness': p.transports.find(t => t.mode === mode)?.readiness ?? 'unchecked' });
  const choose = (mode: TaiSessionMode, sessionOnly = false) => {
    if (!p.transports.some(t => t.mode === mode)) return;
    setPicked(mode); p.onSelectMode?.(mode, sessionOnly ? { sessionOnly } : undefined); setResume(false);
    if (!live) p.onProbe?.(mode);   // readiness is checked for the next session only when nothing is live
  };
  const posture = postureFor(s.state);
  const runtime=taiRuntimeVisual(s);
  const sessionPresentation=taiSessionPresentation(s,p.ambientMic);
  const micOn = sessionPresentation.micOn;
  const speaking = s.state === 'speaking' || !!s.activeResponseId;
  const capMs = capMin * 60_000;
  const ready = !!transport && transport.available === true;
  const canStart = ready && !p.busy && (google ? approved : !paid || (approved && transport!.ratePerMinuteUsd != null));
  const startBlocker = !transport ? '' : transport.readiness === 'checking' ? 'Checking readiness…' : transport.available !== true ? (transport.reason ?? 'Unavailable') : googlePaid && !budgetOk ? 'Enter a positive alert target for the Paid session; it is not a billing ceiling.' : (paid || google) && !approved ? (standingWhy ?? '') : p.busy ? 'Working…' : '';
  const start = () => {
    if (!transport || !canStart) return;
    p.onStart(picked, google ? googleConsent()! : paid ? { acknowledgedRatePerMinuteUsd: transport.ratePerMinuteUsd!, capMs, tools: sessionTools } : undefined);
  };
  /* v6.8.5.3 Gate E reissue (C) — Start lives in the Universal Composer's primary slot (a microphone). This publishes the
     facts and THIS start/stop; the composer only invokes them. The rail keeps its Start only while no composer is mounted. */
  const ownStart = useRef({ start, stop: p.onStop, voice: p.onVoiceOn });
  useLayoutEffect(() => { ownStart.current = { start, stop: p.onStop, voice: p.onVoiceOn }; });
  const [moreOpen, setMoreOpen] = useState(false);   // v6.8.8.11 s5 (Gate B)
  const [ownActions] = useState(() => ({ start: () => ownStart.current.start(), stop: () => ownStart.current.stop(), voice: () => ownStart.current.voice?.() }));
  const VOICE_MODES = ['apple-local', 'qwen-local', 'apple-intelligence', 'qwen-apple', 'macgpt', 'xai-realtime', 'gemini-live-free', 'gemini-live-paid', 'openai-live'];
  const startState: TaiStartFacts = { startable: !live && !!transport && transport.mode !== 'text', voice: VOICE_MODES.includes(picked), canStart, blocker: startBlocker,
    needsApproval: (paid || google) && !approved, live, liveMode: live ? s.mode : null, busy: !!p.busy, label: transport?.label ?? '',
    voiceOff: live && !!p.onVoiceOn && TYPED_VOICE_MODES.includes(s.mode) && !s.captureActive && !['error', 'stopped', 'idle', 'connecting', 'requesting-permission', 'recovering'].includes(s.state) };
  useEffect(() => { p.onStartAction?.(startState, ownActions); });
  const railStart = !p.composerOwnsControls || !p.composerMounted;
  const byMinute = s.spend.kind === 'xai-realtime-minute' || s.spend.kind === 'openai-live-minute';
  const capturePending = live && s.mode.startsWith('gemini-live-') && !s.captureActive && !['error','stopped'].includes(s.state);
  const statusWord = capturePending ? s.privacy.microphone==='requested' ? 'Awaiting microphone permission' : s.connectedAt!=null ? 'Initializing microphone capture' : 'Connecting' : live && s.mode==='qwen-text' && s.state==='listening' ? 'Ready for typed conversation' : live ? POSTURE_COPY[posture] : transport && transport.mode !== 'text' && transport.readiness && transport.readiness !== 'ready' ? READINESS_COPY[transport.readiness] : POSTURE_COPY[posture];

  const interrupt = speaking && <button type="button" className="btn btn-ghost" data-tai-session="interrupt" title={s.mode.startsWith('gemini-live-') ? 'Ends the Google Live connection. You can also just talk over TIA.' : undefined} onClick={p.onInterrupt}>Stop speaking</button>;
  const status = (
    <div className="tai-conv-head" data-tai-posture={posture} data-tai-session-state={s.state} data-tai-readiness={transport?.readiness ?? 'unchecked'}>
      <span className="tai-posture" role="status" data-posture={posture}>{statusWord}</span>
      <span className="tai-fine" data-tai-runtime-state={runtime.state}>{runtime.fixture ? 'Simulated session' : runtime.speaking ? 'Audio playback active' : runtime.state === 'processing' ? 'Processing · no playback yet' : runtime.state}</span>
      <span className={`tai-live${micOn ? ' on' : ''}`} data-tai-mic={micOn ? 'on' : 'off'}>
        {micOn?'● ':''}{sessionPresentation.privacy}
      </span>
      {live && railStart && <button type="button" className="btn btn-ghost danger" data-tai-session="stop" onClick={p.onStop}>Stop session</button>}
      {interrupt}
    </div>
  );

  /* v6.8.8.7 s4 (P1): "Apple + Private Cloud" and "Apple + Paid Cloud" own the same mode; which of the two is chosen is
     the paid choice. Choosing the paid card is for this run only (the saved choice stays); any other card clears it. */
  const pairOwns=(card:TaiModelCardView)=>card.id==='paid-apple'?!!p.paidSelected:card.id==='qwen-apple'?!p.paidSelected:true;
  const brainCard=(card:TaiModelCardView)=>{
          const owns=(m:TaiSessionMode)=>card.modes.some(x=>x.mode===m)&&pairOwns(card), active=live&&owns(s.mode), chosen=owns(live?nextPick:picked);
          const target=chosen?(live?nextPick:picked):card.modes[0].mode, t=p.transports.find(x=>x.mode===target);
          const pick=(m:TaiSessionMode)=>{ if(card.blocked)return; p.onSelectPaid?.(card.id==='paid-apple'); choose(m,card.id==='paid-apple'); };
          return <div key={card.id} className={`taui-model-card${chosen?' on':''}${active?' active':''}`} data-provider={card.accent} data-tai-model-card={card.id} data-blocked={card.blocked?'':undefined}>
            <button type="button" role="radio" aria-checked={chosen} aria-disabled={card.blocked?true:undefined} {...(card.modes.length===1&&card.id!=='paid-apple'?optionAttrs(card.modes[0].mode):{'data-tai-card-pick':card.id})} className="taui-model-pick" onClick={()=>pick(owns(live?nextPick:picked)?(live?nextPick:picked):card.modes[0].mode)}>
              <span className="taui-model-title">{card.title}{active&&<span className="taui-model-badge" data-tai-model-active>Active</span>}{live&&chosen&&!active&&<span className="taui-model-badge next" data-tai-model-next>Next session</span>}</span>
              <span className="taui-model-sub">{card.blocked ?? <>{card.residency} · {card.voice}{t?.readiness&&t.readiness!=='ready'?` · ${READINESS_COPY[t.readiness]}`:''}</>}</span>
              {chosen&&<span className="taui-model-sub taui-model-id">{card.model}</span>}
              {card.standing&&<span className="taui-model-sub taui-model-standing" role="note" data-tai-card-standing>{card.standing}</span>}
            </button>
            {/* G2b item 3 [T]: Qwen is the one card with two modes (Apple voice / Text only); its pills show only while it is the chosen card. */}
            {card.modes.length>1&&chosen&&<div className="locai-pill-group taui-model-modes" role="radiogroup" aria-label={`${card.title} speech`}>{card.modes.map(m=><button key={m.mode} type="button" role="radio" aria-checked={(live?nextPick:picked)===m.mode} {...optionAttrs(m.mode)} className={`locai-pill${(live?nextPick:picked)===m.mode?' on':''}`} onClick={()=>pick(m.mode)}>{m.label}</button>)}</div>}
          </div>;
  };
  // v6.8.8.3 Gate C (the rail, in Ty's order): Conversation style and the parameters are their own parts, so the rail can
  // put them first; the brain chooser and the session's own facts stay in sessionPanel.
  const pickedCard=cards.find(c=>c.modes.some(m=>m.mode===(live?s.mode:picked))&&pairOwns(c));
  const stylePanel=p.behaviorEditor?<section className="taui-open-section taui-style-tint" data-provider={pickedCard?.accent} data-tai-behavior-fold aria-labelledby={`${consentHelp}-style`}><h4 className="taui-open-head" id={`${consentHelp}-style`}>Conversation style</h4>{p.behaviorEditor}</section>:null;
  const parametersPanel=p.modelSettings?.(live ? s.mode : picked, live)??null;
  /* RESUME_AFTER_G2 G2b item 4 [T]: the session's raw diagnostics (response metrics, voice engines) open from one
     "Diagnostics" pill beside the history link, in a popover; nothing in the rail is a caret fold. */
  const diagnosticsBody = <>
        {showSessionFacts && (s.mode === 'qwen-local' || s.mode === 'qwen-text') && (() => {
        const last = [...s.turns].reverse().find(t => t.role === 'assistant' && t.generationReceipt);
        const r = last?.role === 'assistant' ? last.generationReceipt : undefined;
        return r ? <section className="tai-tools" data-tai-local-diagnostics><h4 className="taui-open-head">Local response metrics</h4><div className="tai-tools-body">
          <p className="tai-fine">{r.modelId} · {r.runtime} {r.runtimeVersion} · context budget {r.contextTokens.toLocaleString()} tokens</p>
          <p className="tai-fine">First generated token: {r.firstGeneratedTokenMs == null ? 'Unknown' : `${Math.round(r.firstGeneratedTokenMs)} ms`} · first text delivered to the UI: {r.firstUserVisibleTextMs == null ? 'Unknown' : `${Math.round(r.firstUserVisibleTextMs)} ms`}</p>
          <p className="tai-fine">Completion: {r.completionMs == null ? 'Unknown' : `${Math.round(r.completionMs)} ms`} · output: {r.outputTokens ?? 'Unknown'} tokens · {r.outputTokensPerSecond == null ? 'Unknown speed' : `${r.outputTokensPerSecond.toFixed(1)} tokens/s`}</p>
          <p className="tai-fine">MLX peak / active allocation: {r.mlxPeakMemoryGb == null ? 'Unknown' : `${r.mlxPeakMemoryGb.toFixed(2)} GB`} / {r.mlxActiveMemoryGb == null ? 'Unknown' : `${r.mlxActiveMemoryGb.toFixed(2)} GB`} · older messages omitted by wire/token budgets: {r.clientDroppedMessages ?? 'Unknown'} / {r.droppedMessages ?? 'Unknown'}{r.finishReason === 'length' ? ' · output reached its token limit' : ''}</p>
          {last?.role === 'assistant' && last.playbackStartedAt != null && <p className="tai-fine">Response start → native playback-start receipt: {last.playbackStartedAt - last.startedAt} ms</p>}
          <p className="tai-fine">Measured runtime facts; UI delivery is not first audible playback or screen-paint timing. These are not owner hardware acceptance or an invoice.</p>
        </div></section> : null;
      })()}
        {/* v6.8.7.2 D9: the same fold for Apple's on-device replies (route facts the brain recorded; token counts estimated unless counted). */}
      {showSessionFacts && (() => {
        const last = [...s.turns].reverse().find(t => t.role === 'assistant' && t.route?.apple);
        const a = last?.role === 'assistant' ? last.route?.apple : undefined;
        return a ? <section className="tai-tools" data-tai-apple-diagnostics><h4 className="taui-open-head">Apple response metrics</h4><div className="tai-tools-body">
          <p className="tai-fine">Apple's on-device model · macOS {a.osBuild || 'Unknown'}{a.prewarmed ? ' · warmed up first' : ''}{a.compacted ? ' · earlier conversation was summarized to fit' : ''}</p>
          <p className="tai-fine">First words: {a.ttftMs == null ? 'Unknown' : `${Math.round(a.ttftMs)} ms`} · whole reply: {Math.round(a.totalMs)} ms · {a.chars.toLocaleString()} characters · about {a.estTokens.toLocaleString()} tokens (estimate)</p>
          <p className="tai-fine">Ran out of room: {a.overflowEvents} time{a.overflowEvents === 1 ? '' : 's'} · result: {a.resultClass}</p>
          <p className="tai-fine">Measured on this Mac by LocAI; not screen-paint or first-audible timing.</p>
        </div></section> : null;
      })()}
        {p.voiceEnginesPanel&&<section data-tai-voice-engines-fold><h4 className="taui-open-head">Voice engines</h4>{p.voiceEnginesPanel}</section>}
  </>;
  const hasDiagnostics = !!p.voiceEnginesPanel || (showSessionFacts && s.turns.some(t => t.role === 'assistant' && (t.generationReceipt || t.route?.apple)));
  /* v6.8.8.6 Gate R (Ty, 12-05): the session's parts are three, so the rail can put them in his order: the brain cards
     (3); after the selected model's parameters (4), the cost line and the "macOS recognizes and speaks…" text with the
     rest of what starting a session needs (5); then "Conversations and history · Activity" (6). Each keeps its content. */
  const nowPicked=live?nextPick:picked, pickedInMore=['text','fixture','apple-local'].includes(nowPicked)||cards.some(c=>MORE_BRAINS.has(c.id)&&c.modes.some(m=>m.mode===nowPicked)), moreBrains=moreOpen||pickedInMore;
  const cardsPanel = (
    <div className="taui-session taui-session-brains" data-taui-session="cards">
      {live && (byMinute || s.spend.kind==='gemini-live-tokens') && <div className="tai-session-countdown" data-tai-countdown role="timer" aria-label={s.spend.kind==='gemini-live-tokens'?'Google session time':s.spend.kind==='openai-live-minute'?'GPT Live session time':'Grok session time'}>
        <strong>{s.spend.capMs?`${fmtClock(Math.max(0,s.spend.capMs-s.spend.elapsedMs))} remaining`:'Duration cap unknown'}</strong>
        <span>{fmtClock(s.spend.elapsedMs)} elapsed{s.spend.capMs?` · ${fmtClock(s.spend.capMs)} approved limit`:''}</span>
        <small>LocAI stops at the duration limit; this is not a provider invoice ceiling.</small>
      </div>}

      {/* v6.8.5.2 (#69) — curated model cards replace the dropdown. Choosing never starts, reconnects or switches a live session:
          while live the ACTIVE card stays marked and another choice is shown as the NEXT session. */}
      <div className="taui-models" role="radiogroup" aria-label="Intelligence & Voice" data-tai-mode-selector data-tai-picked={picked} data-tai-next={nextPick}>
        <p className="field-label taui-models-label">Who answers</p>
        {/* RESUME_AFTER_G2 G2b item 2 [T]: every card is shown, as before .3. Her local brains first, then the cloud voices
            (Grok Realtime, Gemini Live, GPT Live) as ordinary cards; no fold. */}
        {cards.filter(c=>c.family!=='cloud'&&!MORE_BRAINS.has(c.id)).map(brainCard)}
        {cards.filter(c=>c.family==='cloud'&&!MORE_BRAINS.has(c.id)).map(brainCard)}
        {/* v6.8.8.11 s5 (Gate B; Ty 12-22, locked), v6.8.8.13 s5 (C2): Apple on its own, MacGPT and Notes only are used now and then, so they wait behind one pill. The
            one he picked is never hidden: with it picked they stay out. */}
        <button type="button" className="locai-pill taui-more-brains" data-tai-more-brains aria-expanded={moreBrains} disabled={pickedInMore} title={pickedInMore?'The one you picked is here':undefined} onClick={()=>setMoreOpen(o=>!o)}>More brains</button>
        {moreBrains&&<>{cards.filter(c=>MORE_BRAINS.has(c.id)).map(brainCard)}
        <div className="locai-pill-group taui-model-other" role="radiogroup" aria-label="Without a model">{(['text','fixture','apple-local'] as const).filter(m=>p.transports.some(t=>t.mode===m)).map(m=><button key={m} type="button" role="radio" aria-checked={(live?nextPick:picked)===m} {...optionAttrs(m)} className={`locai-pill${(live?nextPick:picked)===m?' on':''}`} onClick={()=>{p.onSelectPaid?.(false);choose(m);}}>{m==='text'?'Notes only':m==='fixture'?'Fixture (diagnostics)':'Fixture · Apple voice (diagnostics)'}</button>)}</div></>}
      </div>
    </div>
  );
  const sessionStartPanel = (
    <div className="taui-session taui-session-start" data-taui-session="start">
      {!live&&google&&<div className="locai-pill-group taui-caps" role="radiogroup" aria-label="Google session duration" data-google-duration>{CAPS.map(c=><button key={c} type="button" role="radio" aria-checked={capMin===c} className={`btn ${capMin===c?'btn-primary':'btn-ghost'}`} style={{flex:1,padding:'4px 0',fontSize:9}} onClick={()=>{setCapMin(c);}}>{c} min</button>)}</div>}
      {!live && transport && transport.mode !== 'text' && (
        <div className={`tai-disclosure${paid ? ' paid' : ''}`} data-tai-disclosure={transport.mode}>
          {!google && <p><strong>{paid ? 'Paid session.' : transport.costWord ?? 'No cost.'}</strong> {transport.billing}</p>}
          {!google && <p className="tai-fine">{transport.privacy}{transport.bargeIn === 'natural' ? ' You can talk over TIA to interrupt; Stop always works.' : ' Use Stop to interrupt.'}</p>}
          {transport.readiness && transport.readiness !== 'ready' && <p role="status" className="tai-fine taui-readiness" data-readiness={transport.readiness}>{READINESS_COPY[transport.readiness]}{transport.reason ? ` — ${transport.reason}` : ''}</p>}
          {paid && (
            <fieldset className="tai-consent" aria-label="Paid session consent">
              <div className="locai-pill-group taui-caps" role="radiogroup" aria-label="Session limit">
                {CAPS.map((c) => <button key={c} type="button" role="radio" aria-checked={capMin === c} className={`btn ${capMin === c ? 'btn-primary' : 'btn-ghost'}`} style={{flex:1,padding:'4px 0',fontSize:9}} data-tai-cap={c} onClick={() => { setCapMin(c); }}>{c} min</button>)}
              </div>
              {/* v6.8.8.10 s3 (A3): his standing switch, not a box per session: what Start will do, or why it cannot. */}
              <p className={`tai-fine taui-standing${approved ? ' on' : ''}`} data-tai-consent={approved ? 'standing' : 'off'} id={consentHelp}>{approved
                ? <>Start connects one {gpt ? 'GPT Live' : 'Grok voice'} session · up to {capMin} min · {fmtUsd(transport.ratePerMinuteUsd)}/min · about {fmtUsd(transport.ratePerMinuteUsd == null ? null : transport.ratePerMinuteUsd * capMin)} base. Cloud voice sessions is on in Controls.</>
                : standingWhy ?? (transport.readiness === 'checking' ? READINESS_COPY.checking : 'Unavailable.')}</p>
              <p className="tai-fine">LocAI stops the session at the limit; {gpt ? 'OpenAI' : 'xAI'}'s invoice is not capped by LocAI.</p>
              {/* G2b: no caret folds in the rail; the rate's source is one quiet line under the consent. */}
              <p className="tai-fine taui-rate-source" data-tai-rate-source>Rate source: {transport.rateSource ?? 'Unknown'}{transport.rateAsOf ? ` · as of ${transport.rateAsOf}` : ''}.</p>
            </fieldset>
          )}
          {google && <fieldset className="tai-consent taui-tier" data-tier={transport.tier} aria-label="Google Live session consent">
            {/* v6.8.4.1 R3 — one card per tier. Free asks only what Free risks (your audio/content under Google's Free terms);
                only Paid carries financial authority. Every fact appears once. */}
            <p className="taui-tier-head"><strong>{googlePaid ? 'Paid profile' : 'Free profile'}</strong><span className="taui-chip">{googlePaid ? 'Token billing' : '$0 eligible rate'}</span></p>
            <p className="tai-fine">{transport.billing}</p>
            <p className="tai-fine">{transport.privacy} You can talk over TIA to interrupt; Stop always works.</p>
            {googlePaid && <p className="tai-fine">{transport.tokenRatesLabel ?? 'Published token rates Unknown.'}</p>}
            {googlePaid && <label className="taui-target">Alert target
              <span className="taui-target-input">$<input aria-label="Google advisory target" type="number" step="0.05" min="0.01" value={budgetUsd} onChange={e=>setBudgetUsd(Number(e.target.value))}/></span>
              <small className="tai-fine">Warns when crossed. Not a ceiling.</small>
            </label>}
            {/* v6.8.8 Gate C: a setting, so the shared Toggle (it was a raw checkbox); the consent below stays as it is. */}
            {compatibleResume && <SettingRow className="taui-resume" label="Resume the last conversation state for this profile" control={<Toggle data-google-live-resume label="Resume the last conversation state for this profile" checked={resume} onChange={setResume} />} />}
            {/* v6.8.8.10 s3 (A3): his standing switch, not a box per session: what Start will do, or why it cannot. */}
            <p className={`tai-fine taui-standing${approved ? ' on' : ''}`} data-google-live-consent={approved ? 'standing' : 'off'}>{approved
              ? (googlePaid
                ? <>Start connects one Paid session · {p.voiceIds[picked]||'provider default'} voice · {capMin} min{resume&&compatibleResume?' · resume':''}. Billing is <strong>Unknown until Google reports usage</strong>; metered on the top bar against your {fmtUsd(budgetUsd)} alert target, <strong>not a ceiling</strong>.</>
                : <>Start connects one Free session · {p.voiceIds[picked]||'provider default'} voice · {capMin} min{resume&&compatibleResume?' · resume':''}. Audio goes to Google under the Free terms above.</>)
              : googlePaid && !budgetOk ? 'Enter a positive alert target; it is not a billing ceiling.' : standingWhy ?? (transport.readiness === 'checking' ? READINESS_COPY.checking : 'Unavailable.')}</p>
            <p className="tai-fine taui-profile-id" data-tai-session-tools={sessionTools.length}>{transport.profileId} · rev {transport.profileRevision} · {sessionTools.length ? `tools on (${sessionTools.length})` : 'tools off'} · no automatic reconnect or {googlePaid ? 'fallback' : 'Paid fallback'}</p>
            {googlePaid && <p className="tai-fine taui-rate-source">Pricing source · {transport.rateAsOf}: {transport.rateSource} Google's Tier 1 rolling limit is not your session ceiling.</p>}
          </fieldset>}
          {railStart ? <button type="button" className="btn btn-primary" data-tai-session="start" disabled={!canStart} aria-describedby={startBlocker ? `${consentHelp}-why` : undefined} onClick={start}>
            {google ? resume&&compatibleResume ? 'Resume Google session' : googlePaid ? 'Start Paid session' : 'Start Free session' : paid ? 'Start paid session' : 'Start session'}
          </button> : <p className="tai-fine" data-tai-start-in-composer>Start with the microphone in the composer{(paid || google) ? ' after approving above' : ''}.</p>}
          {startBlocker && <p id={`${consentHelp}-why`} className="tai-fine taui-start-why" data-tai-start-why>{startBlocker}</p>}
        </div>
      )}
      {live&&<p className="tai-fine" data-tai-active-profile data-tai-voice-applies>Active: {cards.find(c=>c.modes.some(m=>m.mode===s.mode)&&pairOwns(c))?.title ?? s.mode}{s.billing ? ` · ${s.billing.tier}` : ''} · voice {s.voice.label??s.voice.id??'provider default'}.{nextPick!==s.mode?` Next session: ${cards.find(c=>c.modes.some(m=>m.mode===nextPick)&&pairOwns(c))?.title ?? nextPick} — stop this session to switch; nothing switches on its own.`:' Session settings apply to your next session.'}</p>}
      {!p.composerOwnsControls&&<div className="taui-voices">
        {p.transports.filter(t => t.mode===(live?s.mode:picked) && ['apple-local','qwen-local','apple-intelligence','qwen-apple','macgpt','xai-realtime','gemini-live-free','gemini-live-paid','openai-live'].includes(t.mode)).map(t => (
          <VoicePill key={t.mode} label={['qwen-local','qwen-apple','apple-intelligence','macgpt'].includes(t.mode)?'TIA’s voice':t.mode==='apple-local'?'Apple fixture speech':t.mode.startsWith('gemini-live-')?'Gemini native voice':t.mode==='openai-live'?'GPT voice':'Grok voice'} mode={t.mode} value={p.voiceIds[t.mode]} voices={p.voices[t.mode]} discovery={p.voiceDiscovery?.[t.mode]} qwenOnlyVoices={p.qwenOnlyVoices}
            onOpen={()=>p.onLoadVoices(t.mode)} onRefresh={()=>p.onLoadVoices(t.mode,true)} onPick={id=>p.onVoice(t.mode,id)}/>
        ))}
      </div>}
      {!p.composerOwnsControls&&!live&&transport&&!['text','fixture'].includes(picked)&&<button className="btn btn-ghost taui-probe" data-tai-probe title="Checks the launcher and credential. Never starts recording or a provider session." onClick={()=>p.onProbe?.(picked)}>Check readiness</button>}
      {live && byMinute && (
        <p className="tai-spend" data-tai-spend role="status">
          {fmtClock(s.spend.elapsedMs)}{s.spend.capMs ? ` of ${fmtClock(s.spend.capMs)}` : ''} · about {fmtUsd(s.spend.estimateUsd)} {s.spend.kind === 'openai-live-minute' ? 'so far (session time, 15 seconds at least, and its tool model’s tokens; an estimate, not an invoice)' : 'base (derived from elapsed time, not an invoice)'} · tools {s.spend.toolsEnabled.length ? s.spend.toolsEnabled.join(', ') : 'off'}
        </p>
      )}
      {showSessionFacts && s.spend.kind==='gemini-live-tokens' && <p className="tai-fine" data-google-usage>{s.billing?.tier==='free' ? 'Free session' : 'Token billing'} · {s.providerUsage?.length??0} usage reports from Google · session total Unknown until reconciled{s.recovery?.canResume ? ' · resumable with a new approval' : ''}.</p>}
      {/* v6.8.8 Gate A2 (A2-5): a start that could not start says why where Ty pressed, even when another transport is picked now. */}
      {/* v6.8.8.9 s6 (0b.5): an error from before he changed the Deep brain is cleared (its brain is no longer his choice). */}
      {s.error && (showSessionFacts || !live) && !(deepBrainChangedAt() > s.error.at) && <p role="alert" className="tai-error">{s.error.reason}{s.error.hint ? ` — ${s.error.hint}` : ''}</p>}
      {(live || s.error) && <LocalStartLine since={s.startedAt} />}
      {s.voiceLost && <p role="status" className="tai-fine" data-tai-voice-lost={s.voiceLost.restart} data-tai-voice-exit={s.voiceLost.exit?.cause ?? 'unknown'}>{s.voiceLost.line}</p>}
      {s.ended && !s.error && !live && <p role="status" className="tai-fine" data-tai-session-ended={s.ended.why}>{s.ended.line}</p>}
      {showSessionFacts && (s.mode === 'qwen-local' || s.mode === 'qwen-text') && <p className="tai-fine" data-tai-intelligence>Intelligence: {seatedLocalModel().label} on this Mac · speech: {s.mode==='qwen-text'?'off · no microphone':'Apple'} · read-only retrieval requires approval; recommendations never dispatch.</p>}
    </div>
  );
  const diagnosticsPill = hasDiagnostics ? <>
    <button type="button" className="locai-pill" data-tai-diagnostics aria-haspopup="dialog" onClick={() => setDiagnosticsOpen(true)}>Diagnostics</button>
    {diagnosticsOpen && <Popover title="Diagnostics" label="Session diagnostics" className="taui-diagnostics" onClose={() => setDiagnosticsOpen(false)}>{diagnosticsBody}</Popover>}
  </> : null;
  // v6.8.8.6 2B (H2 item 4): in the stage's rail the Diagnostics pill sits below the TIA Native status (the host's slot).
  const diagnosticsPanel = p.diagnosticsSlot && diagnosticsPill ? createPortal(<div className="locai-pill-group taui-session-links" data-tai-diagnostics-row>{diagnosticsPill}</div>, p.diagnosticsSlot) : null;
  const inlineDiagnostics = !p.diagnosticsSlot && hasDiagnostics;
  const historyPanel = (p.historyPanel || inlineDiagnostics) ? (
    <div className="taui-session taui-session-history" data-taui-session="history">
      <div className="locai-pill-group taui-session-links" data-tai-history-fold>{p.historyPanel}{inlineDiagnostics && diagnosticsPill}</div>
    </div>
  ) : null;
  /** The stacked view (no stage): the same three parts, in the same order. */
  const sessionPanel = <>{cardsPanel}{sessionStartPanel}{historyPanel}</>;
  /* The session's usage, when the app has no usage slot in its rail (the host otherwise places it there, last). */
  const usage = p.usagePanel ? <section className="taui-usage" data-tai-usage-context={showSessionFacts ? 'current-session' : 'previous-session'}><h4 className="taui-open-head">TIA session usage</h4>{p.usagePanel}</section> : null;
  const brainSettingsPanel = p.brainSettings?.(live ? s.mode : picked) ?? null;
  const wakePanel = p.wakePhrases?.(live ? s.mode : picked) ?? null;

  useSyncExternalStore(subscribeDeepChange, deepChangeRevision, deepChangeRevision);   // 0b.5: the error line follows his Deep brain choice
  const lines = transcriptLines(s);
  // v6.8.8.6 4B: the stage transcript follows the newest line while he is at its bottom (stageLayout.ts says why).
  const follow = useStickToBottom<HTMLOListElement>(`${lines.length}:${lines.at(-1)?.text.length ?? 0}:${lines.at(-1)?.note ?? ''}`);
  const lastReply = [...s.turns].reverse().find(t => t.role === 'assistant'), lastReplyId = lastReply?.role === 'assistant' ? lastReply.responseId : null;
  const pendingShortcut = live && p.shortcutAsk ? p.shortcutAsk(s.sessionId) : null;
  /* v6.8.5.2 — a look's evidence belongs to its own turn: "View vision evidence" opens the read-only panel for it. */
  const turnExtras = (id: string, onStage = false) => { const i = s.turns.findIndex(t => t.id === id), turn = s.turns[i]; if (turn?.role !== 'assistant') return null;
    const asked = [...s.turns.slice(0, i)].reverse().find(t => t.role === 'user'); return <>
    {/* v6.8.7.3 D5: a web answer's sources, as pills, as soon as LocAI knows them (before and while the reply streams). */}
    <SourcePills sources={turn.route?.webLookup?.sources} turnId={turn.responseId} />
    {/* v6.8.8.10 s1 (A3, Ty 12-19: her thinking visible in the transcript, never spoken): one quiet pill under the reply; her
        thinking opens on demand in the shared popover (no caret fold on TIA's pages). It is never part of the reply's text.
        v6.8.8.11 s5 (Gate A, Ty 12-22): on the stage her thinking has one home, its own neuron and pill (TaiDelivery); earlier
        replies' is with them in Activity › Conversations. This pill stays where there is no stage. */}
    {!onStage && turn.thoughtText?.trim() ? <DetailPill title="Thought" hint={`${turn.thoughtText.trim().split(/\s+/).length} words`} className="tai-thought" data-tai-thought={turn.responseId}>
      <p className="tai-fine tai-thought-text">{turn.thoughtText.trim()}</p></DetailPill> : null}
    {/* v6.8.8.9 s7 (N4): her sentence said what LocAI did; LocAI's exact receipt stays under it, shown, never spoken. */}
    {turn.route?.macCommand?.said === 'hers' && turn.route.macCommand.steps?.length ? <p className="tai-fine" data-tai-mac-receipt>{turn.route.macCommand.steps.map(x => x.line).join(' ')}</p> : null}
    {/* v6.8.8.9 s9 (0.7) [Ty, 12-19: the star does not belong on the stage]: a reply is starred in Activity › Conversations only (TaiTranscriptHistory.tsx). */}
    {asked && p.renderTurnChip?.(asked.id)}
    {/* v6.8.6.3 Gate A (§3.2b): TIA's chosen voice is still loading for this reply, or this reply stayed text-only. */}
    {turn.responseId === lastReplyId && s.voice.warming && <span className="tai-chip tai-voice-warming" data-state="checking" data-tai-voice-warming role="status">TIA’s voice is warming up</span>}
    {/* v6.8.8.14 s3 (0.2, Ty 12-25). Cause: a reply his iPhone gets is held from the Mac's speaker on purpose (D15), and every held reply was said to be one whose voice was not ready. */}
    {turn.speechPlayback?.held === ON_HIS_PHONE ? <span className="tai-chip" data-tai-on-phone={turn.responseId} title="You asked this from your iPhone, so she answered there. This Mac stays silent on purpose.">Answered on iPhone</span> : turn.speechPlayback?.held && <span className="tai-chip tai-voice-warming" data-state="unknown" data-tai-voice-held={turn.speechPlayback.held} title={`TIA’s voice was not ready in time (${turn.speechPlayback.held}); this reply is text only. An Apple voice stands in only if you turn that on in TIA Voice.`}>Text only · voice not ready</span>}
    {turn.generationReceipt?.image && p.renderVisionEvidence && <button type="button" className="locai-pill tai-vision-turn" data-tai-vision-turn={turn.responseId} aria-haspopup="dialog" onClick={() => setInspect(turn.responseId)}>◉ View vision evidence</button>}
    {/* v6.8.8.9 s3 (D4.2): what her document tool wrote, with Preview and Reveal in Finder. */}
    {turn.route?.document && p.renderDocumentCard?.(turn.route.document, turn.responseId)}
    {turn.route?.recipe && <div className="tai-recipe" data-tai-recipe={turn.responseId}><div className="tai-recipe-head"><strong>Draft recipe</strong>
      {p.onOpenShortcuts && <button type="button" className="locai-pill tai-pill-tertiary" onClick={p.onOpenShortcuts}>Open in Shortcuts</button>}</div>
      <p className="tai-fine">Action names may differ slightly in the Shortcuts app.</p></div>}
    {p.onSay && turn.responseId === lastReplyId && pendingShortcut && <div className="tai-turn-chips" data-tai-shortcut-ask={pendingShortcut}>
      <button type="button" className="locai-pill" onClick={() => p.onSay!(`Yes, run ${pendingShortcut}.`)}>Run {pendingShortcut}</button>
      <button type="button" className="locai-pill tai-pill-tertiary" onClick={() => p.onSay!('Not now.')}>Not now</button></div>}
    {turn.evidenceReceipts?.length ? <DetailPill title="Retrieval evidence">{turn.evidenceReceipts.map((r,i) => <p key={i}>{r}</p>)}{turn.governorRecommendation && <pre>{JSON.stringify(turn.governorRecommendation,null,2)}</pre>}</DetailPill> : null}
  </>; };
  /* v6.8.8.6 4B: a reply she began and dropped before any sound is folded into the reply that followed; its detail on demand. */
  const foldedPill = (l: { id: string; folded?: string[] }) => l.folded?.length ? <DetailPill title={`${l.folded.length} earlier start${l.folded.length === 1 ? '' : 's'} dropped`} data-tai-folded={l.folded.length}>{l.folded.map((n, i) => <p key={i} className="tai-fine">Began a reply and dropped it before any of it was heard: {n}</p>)}</DetailPill> : null;
  const inspector = inspect && p.renderVisionEvidence ? p.renderVisionEvidence(s, inspect, () => setInspect(null)) : null;
  /* v6.8.8.9 s6 (0.4): LocAI Voice's exit is said in the conversation, where he is looking, at its place among the turns. */
  const lostAt = s.voiceLost ? s.turns.filter(t => t.startedAt <= s.voiceLost!.at).length : -1;
  const lostLine = s.voiceLost ? <li key="voice-lost" data-who="LocAI" data-tai-voice-lost-line={s.voiceLost.restart}><strong>LocAI</strong> <span>{s.voiceLost.line}</span></li> : null;
  const withLost = (rows: ReactNode[]) => { if (!lostLine) return rows; const k = lines.findIndex(l => s.turns.findIndex(t => t.id === l.id) >= lostAt), i = k === -1 ? rows.length : k; return [...rows.slice(0, i), lostLine, ...rows.slice(i)]; };
  const streamer = <ol className="tai-streamer" aria-live="polite" aria-label="Live conversation" data-tai-streamer ref={follow.ref} onScroll={follow.onScroll}>{withLost(lines.map(l => <li key={l.id} data-who={l.who}{...(l.who !== 'TAI' && l.label !== l.who ? { 'data-from': l.label.slice(l.who.length + 3) } : {})}><strong>{l.label}</strong> <span>{l.text || '…'}</span> <small>{l.note}</small>{foldedPill(l)}{turnExtras(l.id, true)}</li>))}{p.afterTurns}</ol>;
  const transcript = (
    <ol className="tai-transcript" aria-live="polite" aria-label="Conversation transcript">
      {lines.length === 0 && !lostLine
        ? <li className="tai-empty">Type below or start a voice session. Plain text talks to TIA; “/” opens a destination.</li>
        : withLost(lines.map((l) => <li key={l.id} data-who={l.who}{...(l.who !== 'TAI' && l.label !== l.who ? { 'data-from': l.label.slice(l.who.length + 3) } : {})}><strong>{l.label}</strong> <span>{l.text || '…'}</span> <small>{l.note}</small>{foldedPill(l)}{turnExtras(l.id)}</li>))}
      {p.afterTurns}
    </ol>
  );

  /* G2b item 4 [T]: Tools is a section of the rail (after How TIA is set up), shown, not folded.
     v6.8.8.6 Gate R (Ty, 12-05: "Model tools" and "Tools" were "separate and redundant"): one section. The selected
     model's own tools come first, then the composer's commands. */
  const tools = (extra?: ReactNode) => (
    <section className="tai-tools" data-tai-tools aria-labelledby={`${consentHelp}-tools`}>
      <h4 className="taui-open-head" id={`${consentHelp}-tools`}>Tools</h4>
      <div className="tai-tools-body">{p.modelTools?.(live ? s.mode : picked)}{p.tools}{extra}</div>
    </section>
  );

  return { status, interrupt, sessionPanel, cardsPanel, sessionStartPanel, historyPanel, diagnosticsPanel, stylePanel, parametersPanel, brainSettingsPanel, wakePanel, usage, transcript, streamer, tools, live, posture, inspector };
}

/** v6.8.8.11 s5 (Gate B): the model cards kept under "More brains". v6.8.8.13 s5 (C2): Apple on its own too: every day's cards are the pairs and the cloud voices. */
const MORE_BRAINS: ReadonlySet<string> = new Set(['apple-intelligence', 'macgpt']);

/** Stacked composition (used when TAI is not hosted on its stage layout). */
export function TaiConversation(p: TaiConversationProps) {
  const parts = useTaiConversationParts(p);
  return (
    <section className="tai-conversation" aria-label="TIA conversation">
      {parts.status}
      {parts.stylePanel}{parts.cardsPanel}{parts.parametersPanel}{parts.sessionStartPanel}{parts.historyPanel}{parts.brainSettingsPanel}
      {parts.transcript}
      {p.composer}
      {p.approvals}
      {p.vision}
      {parts.inspector}
      {parts.tools()}{parts.wakePanel}{parts.usage}
    </section>
  );
}

// ── v6.8.7.3 D5: a web answer's sources, as pills under the reply ─────────────────────────────────────────────────────
// The site's name on each pill; opened: the page title, its address, when LocAI read it, the passage the answer was given,
// and Open. The sources arrive on the turn's route before the answer streams, so the pills show while TIA is still
// answering. Used by this conversation view (stage and stacked) and the saved-conversation view alike. Presentation only.
type TaiWebSourceView = NonNullable<TaiTurnRoute['webLookup']>['sources'][number];
const readAt = (t: number) => (Number.isFinite(t) && t > 0 ? new Date(t).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : 'Not recorded');
export function SourcePills({ sources, turnId }: { sources?: readonly TaiWebSourceView[] | null; turnId?: string }) {
  if (!sources?.length) return null;
  const n = sources.length;
  return <PillGroup className="tai-source-pills" data-tai-sources={turnId ?? ''} label={`Sources for this reply: ${n} site${n === 1 ? '' : 's'}`}
    items={sources.map((s, i) => ({ id: `s${i}`, label: s.site, hint: s.title, content: <SourceDetail source={s} /> }))} />;
}
function SourceDetail({ source: s }: { source: TaiWebSourceView }) {
  const href = /^https?:\/\//i.test(s.url) ? s.url : null;
  return <div className="tai-source-detail" data-tai-source={s.url}>
    <strong>{s.title}</strong>
    <p className="tai-source-address">{s.url}</p>
    <p>Read {readAt(s.fetchedAt)}</p>
    {s.passages.length ? s.passages.map((p, i) => <blockquote key={i}>{p}</blockquote>) : <p>TIA summarized the whole page.</p>}
    {href && <a className="ui-button ui-button--secondary ui-button--sm" href={href} target="_blank" rel="noopener noreferrer">Open</a>}
  </div>;
}

/** v6.8.8.9 s5 (0.1b): the conversation's first line when her start needed room (the numbers and what LocAI freed); a
 *  failed start is the session's own error line. Shown for this conversation only. */
function LocalStartLine({ since }: { since: number }) {
  useSyncExternalStore(subscribeLocalStart, localStartRevision, localStartRevision);
  const l = localStartLineOf(seatedLocalModel().key);
  if (!l || l.failed || l.at < since - 5000) return null;
  return <p role="status" className="tai-fine" data-tai-local-room data-failed="false">{l.line}</p>;
}
