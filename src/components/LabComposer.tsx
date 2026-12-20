import {composerLine,type TaiComposerStatus} from './tai/sessionPresentation';
import {subscribeTurnFloor,turnFloor} from '../utils/tai/floor/turnFloor';
/**
 * v6.8.3 Gate C — the Composer's view, rendered inside the TAI Companion through a slot. Lives in the Test Lab
 * layer (not components/tai) because it carries navigation authority via useLabComposer → onNavigate.
 * The host retains navigation/session authority; this view keeps one shared draft and action row.
 */
import {useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode} from 'react';
import { requestTaiAttach, subscribeTaiAttach, taiAttachAvailable } from './tai/taiAttach';
import { attachedDocument, clearAttachedDocument, subscribeAttachedDocument } from '../utils/tai/documents/inPlay';   // v6.8.8.9 s9 (C2)
import { createPortal } from 'react-dom';
import { COMMANDS } from '../utils/testLab/commands';
import { Button, ButtonRow, Popover } from './ui';
import { useSurfaceVoid } from '../surface/useSurfaceVoid';
import type { LabComposerModel } from "../utils/testLab/useLabComposer";
import { noteComposerMounted, requestTaiStart, requestTaiStop, requestTaiVoice, subscribeTaiStartAction, taiStartAction } from "../utils/tai/sessionStartAction";

/** The composer's empty line, and (s9 C2) what takes its place while a file is attached. */
export const COMPOSER_PLACEHOLDER = 'Ask TIA something · or /generate-xAI a quiet forest';
export const attachedWords = (name: string) => `${name} goes with your next message`;
/** A plain microphone glyph (stroke only, currentColor) for the composer's empty-state Start. */
const MicIcon = () => <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0" /><path d="M12 18v3" /></svg>;
/** The conversation's Start needs an approval in the session rail: bring it into view and focus it (it is never ticked for the owner). */
function revealApproval() {
  const box = document.querySelector<HTMLElement>('[data-tai-disclosure]');
  box?.scrollIntoView?.({ block: 'nearest' });
  document.querySelector<HTMLInputElement>('[data-tai-consent], [data-google-live-consent]')?.focus({ preventScroll: true });
}

/** Imperative DOM sizing; the view model and its ref remain read-only. */
function resizeComposerInput(input:HTMLTextAreaElement|null,quick:boolean,command:string) {
  if(!quick||!input?.style||!Number.isFinite(input.scrollHeight)||input.scrollHeight===0)return;
  if(!command){input.style.height='36px';input.style.overflowY='hidden';return;}
  input.style.height='auto';const height=Math.min(148,Math.max(36,input.scrollHeight));input.style.height=`${height}px`;input.style.overflowY='auto';
}

/**
 * v6.8.5.2 Gate E — `presentation` makes the universal composer the VOID: an opaque black opening in the Surface Field
 * (black in light and dark themes), with the honeycomb bent around it by the existing field shader. `full` sits under
 * TIA on the stage; `mini` is the summoned Whisper Dock beside the docked orb. Both are this one component on the same
 * LabComposerModel (one draft, one route parser, one send authority); only one is mounted at a time.
 */
export function LabComposer({ m, conversationHint, quick = false, presentation, autoFocus = false, controls, feedback, liveStatus, scribeStrip, replyActive = false, onStopReply }: { m: LabComposerModel; conversationHint: string; quick?: boolean; presentation?: 'full' | 'mini'; autoFocus?: boolean; controls?: ReactNode; feedback?: ReactNode; liveStatus?:TaiComposerStatus;
  /** v6.8.6.3 Stage 3 U.3: TIA is producing a reply (from the session's lifecycle): the session control becomes Stop reply. */ replyActive?: boolean; onStopReply?: () => void;
  /** v6.8.6.1 Gate D — while TIA takes minutes, the scribing strip owns this footer's status slot (one row, never stage text). */
  scribeStrip?: ReactNode }) {
  const {input: composerInput, ...model} = m;
  const root = useRef<HTMLDivElement>(null);
  /* v6.8.5.3 Gate E reissue (C): the session Start the conversation publishes (this composer only displays and invokes it). */
  const sessionAction = useSyncExternalStore(subscribeTaiStartAction, taiStartAction, taiStartAction);
  const noteScope=JSON.stringify([sessionAction.live,sessionAction.canStart,model.command]);
  const [note,setNote]=useState({scope:noteScope,text:''});
  if(note.scope!==noteScope)setNote({scope:noteScope,text:''});
  const startNote=note.scope===noteScope?note.text:'';
  const setStartNote=(text:string)=>setNote({scope:noteScope,text});
  useEffect(() => { if (quick) return noteComposerMounted(); }, [quick]);
  const deform = useSurfaceVoid(root, !!presentation);
  /* v6.8.5.3 Gate P — "+" reaches TAI's one image hand-off (TaiImageDrop's picker → shared Radial Send-To). */
  const canAttach = useSyncExternalStore(subscribeTaiAttach, taiAttachAvailable, taiAttachAvailable);
  /* v6.8.8.9 s9 (C2) [board "Composer, after"]: a file attached with "+" says so where "Ask TIA something" was ("… goes with
     your next message"), with Remove beside it. It was a line on the stage (TaiImageDrop). */
  const attached = useSyncExternalStore(subscribeAttachedDocument, attachedDocument, attachedDocument);
  const attachedLine = attached ? attachedWords(attached.name) : null;
  /* v6.8.7.4 D1.8: the line says what TIA is doing ("Looking at the desk", "Checking your calendar"). It re-reads the
     turn's floor when that changes; it never writes it. */
  const [,floorChanged]=useState(0);
  const showsLine=!!liveStatus;
  useEffect(()=>showsLine?subscribeTurnFloor(()=>floorChanged(n=>n+1)):undefined,[showsLine]);
  const liveLine=liveStatus?composerLine(liveStatus,turnFloor()):'';
  useEffect(() => { if (autoFocus) composerInput.current?.focus({ preventScroll: true }); }, [autoFocus, composerInput]);
  useLayoutEffect(()=>{resizeComposerInput(composerInput.current,quick,model.command);},[quick,model.command,composerInput]);
  const { plan, parsed, suggestions, menu, index, setMenu } = model;
  useEffect(() => {
    if (!menu) return;
    const outside = (e: PointerEvent) => { if (e.target && !root.current?.contains(e.target as Node)) setMenu(false); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [menu, setMenu]);
  useEffect(() => { if (menu) root.current?.querySelector(`#tl-option-${index}`)?.scrollIntoView?.({ block: 'nearest' }); }, [menu, index]);
  /* Shared pieces: identical ids, labels, ARIA and authority in both layouts. */
  const input = (
    <div className="tl-composer" data-composer-attached={attached ? attached.name : undefined}>
      <label htmlFor="tl-command" className={quick ? "tai-composer-label taui-sr-only" : "tai-composer-label"}>Talk to TIA, or type / for a destination</label>
      <textarea
        id="tl-command"
        ref={composerInput}
        value={model.command}
        rows={quick ? 1 : 2}
        placeholder={attachedLine ?? COMPOSER_PLACEHOLDER}
        aria-description={conversationHint}
        role="combobox"
        aria-controls="tl-commands"
        aria-expanded={menu && suggestions.length > 0}
        aria-autocomplete="list"
        aria-activedescendant={menu && suggestions.length ? `tl-option-${Math.min(index, suggestions.length - 1)}` : undefined}
        onChange={(e) => model.update(e.target.value)}
        /* v6.8.6.6 Gate 5a — the destination list opens only when "/" is typed as the first character (useLabComposer.update),
           never on focus or click; deleting the "/" or Esc closes it. */
        onBlur={() => model.setMenu(false)}
        onKeyDown={model.onKeyDown}
      />
      {attached && <button type="button" className="btn btn-ghost tl-composer-remove" data-composer-attached-remove aria-label={`Remove ${attached.name}`} title={attachedLine ?? undefined} onClick={() => clearAttachedDocument()}>Remove</button>}
      {menu && suggestions.length > 0 && (
        <div className="tl-menu" data-placement={model.placement}>
        <p id="tl-route-help" className="tl-route-help">Choose a destination · draft stays unsent. Arrows choose; Enter selects or opens a ready route; Esc closes.</p>
        <div id="tl-commands" className="tl-route-options" role="listbox" aria-label="Slash commands" aria-describedby="tl-route-help">
          {suggestions.map((s, i) => (
            <button key={`${s.text}-${i}`} id={`tl-option-${i}`} role="option" tabIndex={-1} aria-selected={i === index} className={i === index ? "on" : ""}
              onMouseDown={(e) => e.preventDefault()} onClick={() => model.selectSuggestion(i)}>
              <code>{s.text}</code><span>{s.description}</span><small>{s.destination}</small>
            </button>
          ))}
        </div>
        </div>
      )}
    </div>
  );
  const status = model.conversational ? (quick ? null : (
    <p className="tai-composer-mode" data-composer-mode="conversation">{conversationHint}</p>
  )) : plan ? (
    <dl data-composer-mode="destination">
      <dt>Destination</dt><dd>{plan.entityName ?? plan.provider ?? plan.destination}{plan.page ? ` · ${plan.page}` : ""}</dd>
      <dt>Draft</dt><dd>{plan.prompt ? <pre>{plan.prompt}</pre> : "None — destination home"}</dd>
      <dt>Provider request</dt><dd>None. Use Send/Generate explicitly after arrival.</dd>
    </dl>
  ) : (
    model.command.trim() ? <p>{parsed.status === "ready" ? "Ready" : parsed.message}</p> : null
  );
  const choices = !model.chosen && "choices" in parsed && parsed.choices && (
    <div className="tl-choices" aria-label="Destination chooser">
      {parsed.choices.map((e) => <button className="btn btn-ghost" key={e.id} onClick={() => model.choose(e)}>{e.name}<small> · {e.id}</small></button>)}
    </div>
  );
  /* v6.8.5.3 Gate E reissue (C) — ONE context-aware primary action in the established slot:
       plain text → ↑ send · resolved destination → ↗ open (draft unsent) · unfinished "/" → nothing executable ·
       empty + startable session → microphone (the conversation's own Start) · live session → separate always-reachable Stop · starting → busy. */
  const slash = model.command.trimStart().startsWith('/'), empty = !model.command.trim();
  const executable = model.executable;
  const startMic = () => { const r = requestTaiStart(); if (!r.started) { setStartNote(r.blocker); if (sessionAction.needsApproval) revealApproval(); } };
  const primary = model.conversational && model.canSay
    ? <button className="btn btn-primary" disabled={model.busy} data-composer-send data-composer-primary data-composer-action="send" title={conversationHint} aria-label="Send to TIA" onClick={() => void model.say()}>{presentation ? <span aria-hidden="true">↑</span> : 'Send to TIA'}</button>
    : !quick || slash || plan
      ? <button className="btn btn-primary" data-composer-primary data-composer-action="navigate" aria-label="Open destination" disabled={!executable || model.busy} onClick={() => void model.navigate()}>{presentation ? <span aria-hidden="true">↗</span> : 'Open destination'}{!quick&&plan?.prompt ? " with draft" : ""}</button>
      : null;
  /* v6.8.7.1.3 (Ty): a session started by typing can switch to voice. The slot is empty while a session is live and the
     draft is empty, so the same microphone takes it there ("Talk instead"): no new button in either layout. */
  const sessionSlot = !quick || !empty ? null
    : sessionAction.live ? (sessionAction.voiceOff
      ? <button type="button" className="btn btn-primary" data-composer-primary data-composer-action="voice" data-composer-session="voice" data-tai-session="voice"
          aria-label="Talk instead: turn the microphone on" title="Talk instead: turn the microphone on (same conversation)" onClick={() => { requestTaiVoice(); }}><MicIcon /></button>
      : null)
    : sessionAction.busy && sessionAction.startable ? <button type="button" className="btn btn-primary" data-composer-primary data-composer-action="busy" aria-busy="true" aria-label="Starting session" disabled><span aria-hidden="true" className="taui-busy">…</span></button>
    : sessionAction.startable ? <button type="button" className="btn btn-primary" data-composer-primary data-composer-action="start" data-composer-session="start" data-tai-session="start" aria-disabled={!sessionAction.canStart}
        aria-label={sessionAction.voice ? `Start ${sessionAction.label || 'voice session'}` : `Start ${sessionAction.label || 'session'} (text only)`} title={sessionAction.canStart ? `Start ${sessionAction.label}` : sessionAction.blocker}
        onClick={startMic}>{sessionAction.voice ? <MicIcon /> : <span aria-hidden="true">▸</span>}</button>
    : null;
  const refresh = <button className="btn btn-ghost" disabled={model.busy} onClick={() => void model.refresh()}>Refresh names</button>;
  const messages = <>{model.error && <p role="alert" className="tl-error">{model.error}</p>}{model.notice && <p role="status">{model.notice}</p>}</>;

  if (quick) {
    /* v6.8.3.2 reissue — TAI's universal composer: one floating surface in the shared composer language. The input
       leads; a single row of compact pills carries destination choice, name refresh and the one primary action. */
    return (
      <div ref={root} className={`tai-composer taui-universal${presentation ? ` tai-void tai-void-${presentation}` : ''}`} data-tai-composer data-tai-avoid data-composer-layout="universal" data-composer-mode={model.conversational ? 'conversation' : undefined}
        {...(presentation ? { 'data-void-presentation': presentation, 'data-void-deform': deform } : {})}>
        {input}
        <div className="tai-composer-actions taui-composer-bar" role="group" aria-label="Composer actions">
          {/* Gate P review: the attachment "+" leads the row. */}
          {presentation&&<button type="button" className="btn btn-ghost taui-attach" data-composer-attach aria-label="Attach image" title="Attach image" disabled={!canAttach||model.busy} onClick={()=>requestTaiAttach()}><span aria-hidden="true">+</span></button>}
          {controls ?? refresh}
          {scribeStrip ?? <div className="taui-composer-status" data-has-live-status={liveStatus?true:undefined} data-has-feedback={liveStatus&&(!!model.error||!!model.notice||!!startNote||!!plan||(slash&&parsed.status!=='ready'))?true:undefined} role="status" aria-live="polite" aria-atomic="true">
            {liveStatus ? <span className="taui-composer-live" data-composer-live-status data-tai-mic={liveStatus.micOn?'on':'off'} data-tai-model-loading={liveStatus.loading?'':undefined} title={liveStatus.labelTitle??liveStatus.description}>
              <span className="taui-composer-mic">{liveStatus.micOn?'Mic on':'Mic off'}</span>
              <span className="taui-composer-posture" data-composer-line>{' · '}{liveLine}{liveStatus.destination?` · ${liveStatus.destination}`:''}</span>
              <span className="taui-sr-only">{liveStatus.privacy}</span>
            </span>:null}
            <span className={liveStatus?'taui-composer-feedback':undefined} data-composer-feedback aria-label={liveStatus?'Composer readiness and feedback':undefined}>
              {model.error?<span role="alert" className="tl-error" title={model.error}>{model.error}</span>:model.notice?<span title={model.notice}>{model.notice}</span>:startNote?<span data-composer-start-note title={startNote}>{startNote}</span>:plan?<span title={`Draft ready · ${model.planLabel} · Not sent`}>Draft ready · Not sent</span>:slash&&parsed.status!=='ready'?<span data-composer-slash-note title={parsed.message}>{parsed.message}</span>:feedback??'No provider call'}
            </span>
          </div>}
          {/* v6.8.6.3 Stage 3 U.3: ONE control, two actions by lifecycle: while TIA replies, Stop reply (the session stays
              on; an approval still waiting is cancelled, never completed); between replies, End session. */}
          {sessionAction.live && (replyActive && onStopReply
            ? <button type="button" className="btn btn-ghost taui-stop" data-composer-session="stop-reply" data-tai-session="stop-reply" aria-label="Stop reply" title="Stop TIA's reply; the session stays on" onClick={() => onStopReply()}><span aria-hidden="true">■</span>{presentation !== 'mini' && <span>Stop reply</span>}</button>
            : <button type="button" className="btn btn-ghost taui-stop" data-composer-session="stop" data-tai-session="stop" aria-label="End session" aria-keyshortcuts="Control+Alt+." title="End the TIA session · Ctrl+Alt+." onClick={() => requestTaiStop()}><span aria-hidden="true">⏻</span>{presentation !== 'mini' && <span>End session</span>}</button>)}
          {(model.conversational&&model.canSay)||executable ? primary : sessionSlot}
        </div>
      </div>
    );
  }
  return (
    <div className="tai-composer" data-tai-composer>
      {input}
      <div className="tl-preview tai-composer-preview" aria-live="polite">
        {status}
        {choices}
        <div className="tai-composer-actions">{primary}{refresh}</div>
        {messages}
      </div>
    </div>
  );
}

/** v6.8.8.4 Gate B (6): the composer's commands, on demand. The rail used to repeat the whole "/" list in a block; it is one
 *  line and a "Commands" pill that opens the list in a popover (TIA's pages: a long collection opens in a popover, never a
 *  long list on the page). Picking a command fills the composer and closes the popover; nothing is sent or opened.
 *  The popover is placed on the app shell, out of the rail's glass (a backdrop filter would trap a fixed layer). */
export function LabComposerHelp({ m }: { m: LabComposerModel }) {
  const [open, setOpen] = useState(false), pill = useRef<HTMLButtonElement | null>(null);
  const close = () => { setOpen(false); pill.current?.focus(); };
  const layer = open ? (
    <Popover title="Commands" meta={`${COMMANDS.length} commands`} label="Composer commands" onClose={close} className="tl-command-popover" data-tl-command-popover>
      <p className="ui-note">Plain text talks to TIA. A command opens a destination with your words as an unsent draft. Enter acts, Shift+Enter adds a line, arrows choose, Tab completes. Names go in brackets.</p>
      <ButtonRow><Button size="sm" variant="quiet" disabled={m.busy} onClick={() => void m.refresh()} data-tl-command-refresh>Refresh destination names</Button></ButtonRow>
      <ul className="tl-command-list">
        {COMMANDS.map((c) => (
          <li key={c.command}>
            <button type="button" className="tl-command-pick" onClick={() => { m.select(c.command); close(); }} data-tl-command={c.command}>
              <code>{c.command}</code><span>{c.description}{c.aliases.length ? ` · also ${c.aliases.join(", ")}` : ""}</span>
            </button>
          </li>
        ))}
      </ul>
    </Popover>
  ) : null;
  const host = typeof document !== 'undefined' ? document.querySelector('.app-shell') ?? document.body : null;
  return (
    <div className="tl-command-help" data-tl-command-help>
      <p className="ui-note">Type “/” in the composer to open a destination; nothing is sent until you press Enter.</p>
      <Button ref={pill} size="sm" variant="secondary" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)} data-tl-commands-open>Commands</Button>
      {layer && (host ? createPortal(layer, host) : layer)}
    </div>
  );
}
