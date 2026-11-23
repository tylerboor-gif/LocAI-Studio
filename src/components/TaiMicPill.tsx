/**
 * v6.8.6 Gate E — TIA's microphone and the echo-cancellation test. Lives beside the host (not in components/tai) because it
 * asks LocAI Voice for the input list; it reuses the voice picker's anchored-popover placement from TaiConversation.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { loadMicPrefs, subscribeMicPrefs, micPrefsRevision, listMicInputs, chooseMic, setEchoCancellation, micNotMacInput } from '../utils/tai/micPrefs';
import { taiVoiceMenuRect, taiComposerMenuRect, composerOpening } from './tai/TaiConversation';
import { Toggle } from './ui';

/** v6.8.6 Gate E — TIA's microphone and the echo-cancellation test, in the same anchored-popover family as the voice
 *  picker (same placement rules, so it opens above its own pill and never lands on the settings rail). Choices apply the
 *  next time the microphone starts; the macOS system input setting is never changed. */
export function MicPill({ live }: { live: boolean }) {
  useSyncExternalStore(subscribeMicPrefs, micPrefsRevision);
  const p = loadMicPrefs();
  const [open, setOpen] = useState(false), [state, setState] = useState<{ loading: boolean; error?: string }>({ loading: false });
  const [placement, setPlacement] = useState<ReturnType<typeof taiVoiceMenuRect>>({ left: 8, top: 8, width: 240, maxHeight: 320 });
  const button = useRef<HTMLButtonElement>(null), list = useRef<HTMLDivElement>(null), box = useRef<HTMLDivElement>(null), listId = useId();
  // v6.8.6 round 5: the preference is kept through a fallback, so "fallback" is shown only while it is still true — the
  // latest fallback came after the latest capture that used the preferred microphone (cleared once TIA hears it again).
  const lastFallback = p.fallbacks.at(-1);
  const usedPreferred = !!p.lastCapture && p.lastCapture.reason === 'selected' && p.lastCapture.requested === p.inputUID && (!lastFallback || p.lastCapture.at > lastFallback.at);
  const recentFallback = lastFallback && p.inputUID === lastFallback.from && !usedPreferred && Date.now() - lastFallback.at < 10 * 60000 ? lastFallback : null;
  const fellFrom = recentFallback ? p.known.find(i => i.uid === recentFallback.from)?.name ?? 'Your chosen microphone' : null;
  const current = `Mic · ${p.inputUID ? p.inputName ?? 'Chosen input' : 'System default'}`;
  const notMacInput = micNotMacInput(p);
  const load = async () => { setState({ loading: true }); try { await listMicInputs(); setState({ loading: false }); } catch (e) { setState({ loading: false, error: String((e as Error).message ?? e).slice(0, 160) }); } };
  const close = (focus = false) => { setOpen(false); if (focus) button.current?.focus(); };
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (e.target instanceof Node && !box.current?.contains(e.target) && !list.current?.contains(e.target)) close(); };
    document.addEventListener('pointerdown', outside); return () => document.removeEventListener('pointerdown', outside);
  }, [open]);
  useLayoutEffect(() => {
    if (!open) return;
    const position = () => {
      const anchor = button.current?.getBoundingClientRect(); if (!anchor) return;
      const v = window.visualViewport, viewport = { left: v?.offsetLeft ?? 0, top: v?.offsetTop ?? 0, width: v?.width ?? window.innerWidth, height: v?.height ?? window.innerHeight };
      const desired = Math.min(320, list.current?.scrollHeight || 320);
      const next = button.current ? taiComposerMenuRect(anchor, viewport, desired, composerOpening(button.current)) : taiVoiceMenuRect(anchor, viewport, desired);
      setPlacement(prev => Object.keys(next).every(k => next[k as keyof typeof next] === prev[k as keyof typeof prev]) ? prev : next);
    };
    position(); window.addEventListener('resize', position); window.addEventListener('scroll', position, true);
    return () => { window.removeEventListener('resize', position); window.removeEventListener('scroll', position, true); };
  }, [open, p.known.length]);
  const pick = (uid: string | null, name: string | null) => { chooseMic(uid, name); close(true); };
  return <div className="taui-voice" data-tai-mic-picker ref={box}>
    <button ref={button} type="button" className="btn btn-ghost taui-voice-pill" aria-haspopup="listbox" aria-expanded={open} aria-controls={listId} aria-label={`TIA microphone: ${current}${fellFrom ? ' (fallback)' : ''}`} title={fellFrom ? `${fellFrom} isn’t available; using the system default for now.` : current}
      onKeyDown={e => { if (e.key === 'Escape') close(true); }} onClick={() => { if (open) { close(true); return; } setOpen(true); void load(); }}><span className="taui-label-roomy">{current}{fellFrom ? ' · fallback' : ''} ▾</span><span className="taui-label-compact"><MicPickGlyph /></span></button>
    {open && createPortal(<div ref={list} className="taui-voice-list tai-mic-list" data-tai-mic-popup style={placement} onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); close(true); } }}>
      {fellFrom && <p className="tai-fine" role="status" data-tai-mic-fallback>{fellFrom} isn’t available, so TIA is using the system default for now. TIA tries {fellFrom} again next time you start.</p>}
      {live && <p className="tai-fine" role="status">Changes apply the next time the mic starts.</p>}
      <div id={listId} role="listbox" aria-label="TIA microphone">
        <button type="button" role="option" aria-selected={!p.inputUID} onClick={() => pick(null, null)}>System default</button>
        {state.error ? <p className="tai-fine" role="alert">LocAI Voice could not list microphones: {state.error}</p>
          : state.loading && !p.known.length ? <p className="tai-fine" role="status">Asking this Mac for microphones…</p>
          : p.known.map(i => <button key={i.uid} type="button" role="option" aria-selected={p.inputUID === i.uid} title={i.name} onClick={() => pick(i.uid, i.name)}>{i.name}{i.kind === 'iphone' ? ' · iPhone' : ''}{i.isDefault ? ' · system default' : ''}</button>)}
      </div>
      <div className="tai-mic-echo" data-tai-echo-test={p.echoCancellation ? 'on' : 'off'}>
        {/* v6.8.8 Gate C: the shared Toggle in place of a raw checkbox; the same stored setting. v6.8.8 A2-5: never
            disabled and always the stored setting. With a mic that is not the Mac's input, one line says how to use it
            (echo cancellation listens through the Mac's input; LocAI never changes that setting). */}
        <div className="tai-mic-echo-row"><span>Echo cancellation · Test</span><Toggle label="Echo cancellation" checked={p.echoCancellation} onChange={setEchoCancellation} /></div>
        <p className="tai-fine" data-tai-echo-help={notMacInput ? 'not-mac-input' : 'default'}>{notMacInput
          ? `Echo cancellation listens through your Mac’s input. To use it with ${notMacInput}, choose ${notMacInput} in System Settings › Sound › Input.`
          : `Can reduce TIA hearing herself. It may lower other audio while it’s on.${live ? ' Applies next time the mic starts.' : ''}`}</p>
      </div>
    </div>, document.body)}
  </div>;
}

/** The narrow composer's Mic pill: the composer's microphone glyph and a caret ("choose"), unlike the round record button. */
const MicPickGlyph = () => <svg aria-hidden="true" width="22" height="15" viewBox="0 0 34 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="7" y="3" width="6" height="11" rx="3" /><path d="M3 11a7 7 0 0 0 14 0" /><path d="M10 18v3" /><path d="M26 10.5l3 3 3-3" /></svg>;
