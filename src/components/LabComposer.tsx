/**
 * v6.8.3 Gate C — the Composer's view, rendered inside the TAI Companion through a slot. Lives in the Test Lab
 * layer (not components/tai) because it carries navigation authority via useLabComposer → onNavigate.
 * Ids, labels and ARIA wiring are unchanged from the v6.8.x Composer.
 */
import {useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode} from 'react';
import { createPortal } from 'react-dom';
import { composerOpening, taiComposerMenuRect } from './tai/TaiConversation';
import { requestTaiAttach, subscribeTaiAttach, taiAttachAvailable } from './tai/taiAttach';
import { useSurfaceVoid } from '../surface/useSurfaceVoid';
import { COMMANDS } from "../utils/testLab/commands";
import type { LabComposerModel } from "../utils/testLab/useLabComposer";
import { noteComposerMounted, requestTaiStart, requestTaiStop, subscribeTaiStartAction, taiStartAction } from "../utils/tai/sessionStartAction";

/** A plain microphone glyph (stroke only, currentColor) for the composer's empty-state Start. */
const MicIcon = () => <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0" /><path d="M12 18v3" /></svg>;
/** The conversation's Start needs an approval in the session rail: bring it into view and focus it (it is never ticked for the owner). */
function revealApproval() {
  const box = document.querySelector<HTMLElement>('[data-tai-disclosure]');
  box?.scrollIntoView?.({ block: 'nearest' });
  document.querySelector<HTMLInputElement>('[data-tai-consent], [data-google-live-consent]')?.focus({ preventScroll: true });
}

/** Home-screen quick destinations, derived from the production destination registry (never a hand-kept list).
 *  They only FILL the composer with a real command; Enter or the button acts. */
const QUICK = COMMANDS.filter((c) => c.resolver === "destination");

/**
 * v6.8.5.2 Gate E — `presentation` makes the universal composer the VOID: an opaque black opening in the Surface Field
 * (black in light and dark themes), with the honeycomb bent around it by the existing field shader. `full` sits under
 * TAI on the stage; `mini` is the summoned Whisper Dock beside the docked orb. Both are this one component on the same
 * LabComposerModel (one draft, one route parser, one send authority); only one is mounted at a time.
 */
export function LabComposer({ m, conversationHint, quick = false, presentation, autoFocus = false, controls, feedback }: { m: LabComposerModel; conversationHint: string; quick?: boolean; presentation?: 'full' | 'mini'; autoFocus?: boolean; controls?: ReactNode; feedback?: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const [destinationsOpen,setDestinationsOpen]=useState(false);
  const destinationButton=useRef<HTMLButtonElement>(null),destinationBox=useRef<HTMLDivElement>(null);
  const [menuRect,setMenuRect]=useState<ReturnType<typeof taiComposerMenuRect>>({left:8,top:8,width:220,maxHeight:260});
  useEffect(()=>{
    if(!destinationsOpen)return;
    const outside=(e:PointerEvent)=>{if(e.target instanceof Node&&!destinationBox.current?.contains(e.target)&&!destinationButton.current?.contains(e.target))setDestinationsOpen(false);};
    document.addEventListener('pointerdown',outside);return()=>document.removeEventListener('pointerdown',outside);
  },[destinationsOpen]);
  useLayoutEffect(()=>{
    if(!destinationsOpen)return;
    /* v6.8.5.3 Gate E reissue (C): anchored like the Voice picker — measured to its own content (not a fixed 260 px that
       left it floating above the opening), re-placed on resize, scroll, visual-viewport changes and content changes, and
       closed if its trigger leaves the visible viewport. */
    const place=()=>{const b=destinationButton.current;if(!b)return;const v=window.visualViewport,anchor=b.getBoundingClientRect();
      const viewport={left:v?.offsetLeft??0,top:v?.offsetTop??0,width:v?.width??window.innerWidth,height:v?.height??window.innerHeight};
      if(anchor.bottom<viewport.top||anchor.top>viewport.top+viewport.height){setDestinationsOpen(false);return;}
      const desired=Math.min(320,Math.max(48,destinationBox.current?.scrollHeight||200));
      const next=taiComposerMenuRect(anchor,viewport,desired,composerOpening(b));
      setMenuRect(prev=>(Object.keys(next) as Array<keyof typeof next>).every(k=>next[k]===prev[k])?prev:next);};
    place();destinationBox.current?.querySelector<HTMLElement>('select, button')?.focus();
    const ro=typeof ResizeObserver==='undefined'?null:new ResizeObserver(place);if(destinationBox.current)ro?.observe(destinationBox.current);if(destinationButton.current)ro?.observe(destinationButton.current);
    window.addEventListener('resize',place);window.addEventListener('scroll',place,true);window.visualViewport?.addEventListener('resize',place);window.visualViewport?.addEventListener('scroll',place);
    return()=>{ro?.disconnect();window.removeEventListener('resize',place);window.removeEventListener('scroll',place,true);window.visualViewport?.removeEventListener('resize',place);window.visualViewport?.removeEventListener('scroll',place);};
  },[destinationsOpen]);
  /* v6.8.5.3 Gate E reissue (C): the session Start the conversation publishes (this composer only displays and invokes it). */
  const sessionAction = useSyncExternalStore(subscribeTaiStartAction, taiStartAction, taiStartAction);
  const [startNote, setStartNote] = useState('');
  useEffect(() => { if (quick) return noteComposerMounted(); }, [quick]);
  useEffect(() => { setStartNote(''); }, [sessionAction.live, sessionAction.canStart, m.command]);
  const deform = useSurfaceVoid(root, !!presentation);
  /* v6.8.5.3 Gate P — "+" reaches TAI's one image hand-off (TaiImageDrop's picker → shared Radial Send-To). */
  const canAttach = useSyncExternalStore(subscribeTaiAttach, taiAttachAvailable, taiAttachAvailable);
  useEffect(() => { if (autoFocus) m.input.current?.focus({ preventScroll: true }); }, [autoFocus, m.input]);
  useLayoutEffect(()=>{
    const input=m.input.current;if(!quick||!input?.style||!Number.isFinite(input.scrollHeight)||input.scrollHeight===0)return;
    if(!m.command){input.style.height='36px';input.style.overflowY='hidden';return;}
    input.style.height='auto';const height=Math.min(148,Math.max(36,input.scrollHeight));input.style.height=`${height}px`;input.style.overflowY='auto';
  },[quick,m.command,m.input]);
  const quickCommands = quick ? QUICK : [];
  const { plan, parsed, suggestions, menu, index } = m;
  /* Shared pieces: identical ids, labels, ARIA and authority in both layouts. */
  const input = (
    <div className="tl-composer">
      <label htmlFor="tl-command" className={quick ? "tai-composer-label taui-sr-only" : "tai-composer-label"}>Talk to TAI, or type / for a destination</label>
      <textarea
        id="tl-command"
        ref={m.input}
        value={m.command}
        rows={quick ? 1 : 2}
        placeholder="Ask TAI something · or /generate-xAI a quiet forest"
        aria-description={conversationHint}
        role="combobox"
        aria-controls="tl-commands"
        aria-expanded={menu && suggestions.length > 0}
        aria-autocomplete="list"
        aria-activedescendant={menu && suggestions.length ? `tl-option-${Math.min(index, suggestions.length - 1)}` : undefined}
        onChange={(e) => m.update(e.target.value)}
        onFocus={() => { if (m.command.startsWith("/")) m.setMenu(true); }}
        onKeyDown={m.onKeyDown}
      />
      {menu && suggestions.length > 0 && (
        <div id="tl-commands" className="tl-menu" data-placement={m.placement} role="listbox" aria-label="Slash commands">
          {suggestions.map((s, i) => (
            <button key={`${s.text}-${i}`} id={`tl-option-${i}`} role="option" aria-selected={i === index} className={i === index ? "on" : ""}
              onMouseDown={(e) => e.preventDefault()} onClick={() => m.select(s.text)}>
              <code>{s.text}</code><span>{s.description}</span><small>{s.destination}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  );
  const status = m.conversational ? (quick ? null : (
    <p className="tai-composer-mode" data-composer-mode="conversation">{conversationHint}</p>
  )) : plan ? (
    <dl data-composer-mode="destination">
      <dt>Destination</dt><dd>{plan.entityName ?? plan.provider ?? plan.destination}{plan.page ? ` · ${plan.page}` : ""}</dd>
      <dt>Draft</dt><dd>{plan.prompt ? <pre>{plan.prompt}</pre> : "None — destination home"}</dd>
      <dt>Provider request</dt><dd>None. Use Send/Generate explicitly after arrival.</dd>
    </dl>
  ) : (
    m.command.trim() ? <p>{parsed.status === "ready" ? "Ready" : parsed.message}</p> : null
  );
  const choices = !m.chosen && "choices" in parsed && parsed.choices && (
    <div className="tl-choices" aria-label="Destination chooser">
      {parsed.choices.map((e) => <button className="btn btn-ghost" key={e.id} onClick={() => m.choose(e)}>{e.name}<small> · {e.id}</small></button>)}
    </div>
  );
  /* v6.8.5.3 Gate E reissue (C) — ONE context-aware primary action in the established slot:
       plain text → ↑ send · resolved destination → ↗ open (draft unsent) · unfinished "/" → nothing executable ·
       empty + startable session → microphone (the conversation's own Start) · live session → Stop · starting → busy. */
  const slash = m.command.trimStart().startsWith('/'), empty = !m.command.trim();
  const executable = m.executable;
  const startMic = () => { const r = requestTaiStart(); if (!r.started) { setStartNote(r.blocker); if (sessionAction.needsApproval) revealApproval(); } };
  const primary = m.conversational && m.canSay
    ? <button className="btn btn-primary" disabled={m.busy} data-composer-send data-composer-primary data-composer-action="send" title={conversationHint} aria-label="Send to TAI" onClick={() => void m.say()}>{presentation ? <span aria-hidden="true">↑</span> : 'Send to TAI'}</button>
    : !quick || slash || plan
      ? <button className="btn btn-primary" data-composer-primary data-composer-action="navigate" aria-label="Open destination" disabled={!executable || m.busy} onClick={() => void m.navigate()}>{presentation ? <span aria-hidden="true">↗</span> : 'Open destination'}{!quick&&plan?.prompt ? " with draft" : ""}</button>
      : null;
  const sessionSlot = !quick || !empty ? null
    : sessionAction.live ? <button type="button" className="btn btn-primary" data-composer-primary data-composer-action="stop" data-composer-session="stop" aria-label="Stop session" title="Stop the live session" onClick={() => requestTaiStop()}><span aria-hidden="true">■</span></button>
    : sessionAction.busy && sessionAction.startable ? <button type="button" className="btn btn-primary" data-composer-primary data-composer-action="busy" aria-busy="true" aria-label="Starting session" disabled><span aria-hidden="true" className="taui-busy">…</span></button>
    : sessionAction.startable ? <button type="button" className="btn btn-primary" data-composer-primary data-composer-action="start" data-composer-session="start" data-tai-session="start" aria-disabled={!sessionAction.canStart}
        aria-label={sessionAction.voice ? `Start ${sessionAction.label || 'voice session'}` : `Start ${sessionAction.label || 'session'} (text only)`} title={sessionAction.canStart ? `Start ${sessionAction.label}` : sessionAction.blocker}
        onClick={startMic}>{sessionAction.voice ? <MicIcon /> : <span aria-hidden="true">▸</span>}</button>
    : null;
  const refresh = <button className="btn btn-ghost" disabled={m.busy} onClick={() => void m.refresh()}>Refresh names</button>;
  const destinations = quickCommands.length > 0 && (
    <select className="locai-select taui-destinations" aria-label="Destinations (fills composer)" data-taui-destinations value="" disabled={m.busy || !m.namesReady} onChange={e => { if (e.target.value) {m.select(e.target.value);setDestinationsOpen(false);} }}>
      <option value="">Destinations</option>
      {quickCommands.map(c => <option key={c.command} value={c.command}>{c.description}</option>)}
    </select>
  );
  const messages = <>{m.error && <p role="alert" className="tl-error">{m.error}</p>}{m.notice && <p role="status">{m.notice}</p>}</>;

  if (quick) {
    /* v6.8.3.2 reissue — TAI's universal composer: one floating surface in the shared composer language. The input
       leads; a single row of compact pills carries destination choice, name refresh and the one primary action. */
    return (
      <div ref={root} className={`tai-composer taui-universal${presentation ? ` tai-void tai-void-${presentation}` : ''}`} data-tai-composer data-tai-avoid data-composer-layout="universal" data-composer-mode={m.conversational ? 'conversation' : undefined}
        {...(presentation ? { 'data-void-presentation': presentation, 'data-void-deform': deform } : {})}>
        {input}
        <div className="tai-composer-actions taui-composer-bar" role="group" aria-label="Composer actions">
          {/* Gate P review: the attachment "+" leads the row, left of Destinations. */}
          {presentation&&<button type="button" className="btn btn-ghost taui-attach" data-composer-attach aria-label="Attach image" title="Attach image" disabled={!canAttach||m.busy} onClick={()=>requestTaiAttach()}><span aria-hidden="true">+</span></button>}
          <button ref={destinationButton} type="button" className="btn btn-ghost" data-composer-destinations aria-haspopup="dialog" aria-expanded={destinationsOpen} onClick={()=>setDestinationsOpen(!destinationsOpen)} aria-label="Destinations"><span className="taui-label-roomy">Destinations</span><span className="taui-label-compact" aria-hidden="true">Routes</span></button>
          {destinationsOpen&&createPortal(<div ref={destinationBox} role="dialog" aria-label="Destinations and route details" className="taui-composer-popover" data-composer-destination-popup style={{position:'fixed',...menuRect}}
            onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();setDestinationsOpen(false);destinationButton.current?.focus();}}}>{destinations}{status}{choices}{messages}</div>,document.body)}
          {controls ?? refresh}
          <div className="taui-composer-status" role="status" aria-live="polite" aria-atomic="true">
            {m.error?<span role="alert" className="tl-error" title={m.error}>{m.error}</span>:m.notice?<span title={m.notice}>{m.notice}</span>:startNote?<span data-composer-start-note title={startNote}>{startNote}</span>:plan?<span title={`Draft ready · ${m.planLabel} · Not sent`}>Draft ready · Not sent</span>:slash&&parsed.status!=='ready'?<span data-composer-slash-note title={parsed.message}>{parsed.message}</span>:feedback??'No provider call'}
          </div>
          {(m.conversational&&m.canSay)||executable ? primary : sessionSlot}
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
        {destinations}
        {messages}
      </div>
    </div>
  );
}

/** Command reference for the Tools pill. Clicking a command fills the composer; nothing navigates. */
export function LabComposerHelp({ m }: { m: LabComposerModel }) {
  return (
    <section className="tl-command-help" aria-label="Composer commands">
      <h3>Commands &amp; examples</h3>
      <button className="btn btn-ghost" disabled={m.busy} onClick={() => void m.refresh()}>Refresh destination names</button>
      <p>Plain text talks to TAI. “/” opens a destination and prefills an unsent draft — it never sends. Enter acts, Shift+Enter adds a line, arrows choose, Tab completes.</p>
      <p>Provider aliases: GPT → OpenAI; Qwen → Alibaba. Provider Generate commands appear only for real creative destinations. Names use brackets; missing or duplicate matches require your choice.</p>
      <div>
        {COMMANDS.map((c) => (
          <button className="btn btn-ghost" key={c.command} onClick={() => m.select(c.command)}>
            <code>{c.command}</code><span>{c.description}{c.aliases.length ? ` · Alias: ${c.aliases.join(", ")}` : ""}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
