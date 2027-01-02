// ── FirstLightOverlay.tsx (v6.9 session 4, Gate A2) — First Light over LocAI: the black page, the film, the landing ─────
// The film's page of its own (a lazy file: normal starts never read it). It covers LocAI, plays Rev 8, and dissolves onto
// TIA's live stage, which is already there under it. utils/firstLight.ts says when; firstLight/player.ts keeps the time.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { endFirstLight, enterFirstLight, firstLight, firstLightVoice, landFirstLight, loadSoundtrack, pauseFirstLight, saveSoundtrack, subscribeFirstLight, uncoverFirstLight } from '../utils/firstLight';
import type { Soundtrack } from '../utils/firstLightScore';
import { createFirstLightFilm, type FilmLanding } from './firstLight/film';
import { createFirstLightPlayer, type FirstLightPlayer } from './firstLight/player';
import { GEOMETRY, horizonSizeNow } from './tai/horizon/horizonBus';

const SOUNDTRACKS: ReadonlyArray<{ id: Soundtrack; label: string; title: string }> = [{ id: 'flutter', label: 'Flutter', title: 'Solo piano' }, { id: 'organ', label: 'Organ', title: 'Pipe organ and piano' }];
/** How long the controls stay after the pointer stops. */
const CONTROLS_MS = 2400;

/** Her horizon and her composer on the live stage, as they lie now; null when she is not on a full stage. */
export function liveLanding(doc: Document = document): FilmLanding | null {
  const host = doc.querySelector<HTMLElement>('.tai-stage-frame .tai-host')?.getBoundingClientRect();
  if (!host || host.width < 80 || host.height < 80) return null;
  const net = 0.38 * Math.min(host.width, host.height), box = doc.querySelector<HTMLElement>('.taui-composer .tai-void'), c = box?.getBoundingClientRect();
  return { x: host.left + host.width / 2, y: host.top + host.height / 2, net, r: net * GEOMETRY.horizonToShell * horizonSizeNow(),
    composer: box && c && c.width > 80 && c.height > 20 ? { x: c.left + c.width / 2, y: c.top + c.height / 2, w: c.width, h: c.height, radius: parseFloat(getComputedStyle(box).borderTopLeftRadius) || 24 } : null };
}

export default function FirstLightOverlay() {
  const state = useSyncExternalStore(subscribeFirstLight, firstLight, firstLight);
  return state.phase === 'off' ? null : <FirstLight key={state.run} manual={state.manual} phase={state.phase} />;
}

function FirstLight({ manual, phase }: { manual: boolean; phase: 'gate' | 'film' | 'landed' }) {
  const root = useRef<HTMLDivElement | null>(null), words = useRef<HTMLDivElement | null>(null), player = useRef<FirstLightPlayer | null>(null);
  const [score, setScore] = useState<Soundtrack>(loadSoundtrack), [tuning, setTuning] = useState(0), [waiting, setWaiting] = useState(manual), [sound, setSound] = useState(false), [paused, setPaused] = useState(false);
  const [caption, setCaption] = useState<string | null>(null), [active, setActive] = useState(true), [under, setUnder] = useState<FilmLanding | null>(null);

  const start = useCallback((withSound: boolean) => { const p = player.current; setWaiting(true); void p?.begin(withSound).finally(() => { if (player.current === p) setWaiting(false); }); }, []);   // a player StrictMode has replaced says nothing

  useLayoutEffect(() => {
    let p: FirstLightPlayer | null = null;
    /* A canvas of its own for each mount: letting the film go gives its graphics context back for good, and React's StrictMode mounts
       twice (npm run dev). */
    const cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true'); root.current!.prepend(cv);
    try {
      const film = createFirstLightFilm(cv, words.current!);
      p = player.current = createFirstLightPlayer(film, {
        tuning: setTuning, sound: setSound, paused: p => { setPaused(p); pauseFirstLight(p); }, caption: line => { setUnder(liveLanding()); setCaption(line); },
        uncover: uncoverFirstLight, land: landFirstLight, end: () => endFirstLight(), landing: () => liveLanding(), voice: firstLightVoice,
      });
    } catch (e) { console.warn(`First Light cannot play here: ${String((e as Error)?.message ?? e).slice(0, 200)}`); endFirstLight(); return () => cv.remove(); }   // no graphics: straight to her stage
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)'), dark = () => p!.setDark(mq ? mq.matches : true);
    dark(); mq?.addEventListener?.('change', dark);
    const onResize = () => p!.resize(); window.addEventListener('resize', onResize);
    const onLost = (e: Event) => { e.preventDefault(); if (firstLight().phase !== 'landed') p!.skip(); }; cv.addEventListener('webglcontextlost', onLost);
    let hid = false; const onVis = () => { if (document.hidden) { hid = !p!.paused(); if (hid) p!.pause(true); } else if (hid) { hid = false; p!.pause(false); } }; document.addEventListener('visibilitychange', onVis);
    void p.tune(loadSoundtrack());
    // his click on Replay lets the sound start; while he talks with her the film stays silent, or her microphone would hear it
    if (manual) start(!firstLightVoice()?.live());
    if (!root.current?.contains(document.activeElement)) root.current?.focus({ preventScroll: true });   // at the black page Enter LocAI has it: Return enters
    return () => { mq?.removeEventListener?.('change', dark); window.removeEventListener('resize', onResize); cv.removeEventListener('webglcontextlost', onLost); document.removeEventListener('visibilitychange', onVis); p!.destroy(); cv.remove(); player.current = null; };
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps

  const enter = (withSound: boolean) => { enterFirstLight(); start(withSound); root.current?.focus({ preventScroll: true }); };
  const choose = (s: Soundtrack) => { if (s === score) return; setScore(s); saveSoundtrack(s); setTuning(0); void player.current?.tune(s); };
  const skip = useCallback(() => { if (firstLight().phase === 'gate') endFirstLight(); else player.current?.skip(); }, []);

  /* The controls show while the pointer moves, or one of them has the keyboard. */
  const quietTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wake = useCallback(() => { setActive(true); if (quietTimer.current) clearTimeout(quietTimer.current); quietTimer.current = setTimeout(() => setActive(false), CONTROLS_MS); }, []);
  useEffect(() => { if (phase === 'film' && !waiting) wake(); return () => { if (quietTimer.current) clearTimeout(quietTimer.current); }; }, [phase, waiting, wake]);

  /* Keys are First Light's alone while it covers LocAI, from the moment it is there: in the layout step, as the film is. v6.9 s7. Cause (the CI Mac,
     a start on which the film's file came after all else): heard only once the page had been drawn, so an early Escape was lost and the page stayed. */
  useLayoutEffect(() => {
    if (phase === 'landed') return;
    const onKey = (e: KeyboardEvent) => {
      const button = (e.target as HTMLElement | null)?.closest?.('.first-light button');
      if (e.key === 'Escape' || (e.key.toLowerCase() === 's' && phase === 'film' && !e.metaKey && !e.ctrlKey && !e.altKey)) { e.preventDefault(); e.stopImmediatePropagation(); skip(); }
      else if (e.code === 'Space' && phase === 'film' && !button) { e.preventDefault(); e.stopImmediatePropagation(); if (waiting) return; const p = player.current; p?.pause(!p.paused()); wake(); }
      else if (e.key === 'Tab') {   // the keyboard stays on what can be seen
        const all = [...(root.current?.querySelectorAll<HTMLElement>('button:not([disabled])') ?? [])]; if (!all.length) return;
        const i = all.indexOf(document.activeElement as HTMLElement); e.preventDefault(); e.stopImmediatePropagation(); all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length]!.focus(); wake();
      } else if (e.metaKey || e.ctrlKey) e.stopImmediatePropagation();   // the browser's own shortcuts work; LocAI's do not
      else if (!button) { e.stopImmediatePropagation(); e.preventDefault(); }   // nothing behind it answers, whatever had the keyboard
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [phase, skip, wake, waiting]);

  const pick = (className: string) => <div className={className} role="radiogroup" aria-label="Soundtrack">{SOUNDTRACKS.map(s =>
    <button key={s.id} type="button" role="radio" aria-checked={score === s.id} title={s.title} onClick={() => choose(s.id)} data-first-light-score={s.id}>{s.label}</button>)}</div>;
  const preparing = waiting && tuning < 1;

  return createPortal(
    <div ref={root} className="first-light" data-first-light={phase} data-waiting={waiting || undefined} data-controls={active || paused ? 'on' : undefined} tabIndex={-1}
      {...(phase === 'landed' ? {} : { role: 'dialog', 'aria-modal': true, 'aria-label': 'First Light' })} onPointerMove={wake}>
      <div ref={words} className="fl-words" aria-hidden="true" />
      {phase === 'gate' && !waiting && <div className="fl-gate" data-first-light-gate>
        <p className="fl-meta">LocAI</p>
        <h1>First Light</h1>
        <button type="button" className="fl-enter" autoFocus onClick={() => enter(true)} data-first-light-enter="sound">Enter LocAI</button>
        <button type="button" className="fl-quiet" onClick={() => enter(false)} data-first-light-enter="silent">Enter without sound</button>
        {pick('fl-scores')}
      </div>}
      {preparing && <p className="fl-tuning" role="status">Tuning the score · {Math.round(tuning * 100)}%</p>}
      {phase === 'film' && <div className="fl-controls" data-first-light-controls>
        {!waiting && <button type="button" onClick={() => player.current?.pause(!paused)} aria-keyshortcuts="Space" data-first-light-action="pause">{paused ? 'Play' : 'Pause'}</button>}
        <button type="button" onClick={skip} aria-keyshortcuts="Escape S" data-first-light-action="skip">Skip</button>
        <button type="button" aria-pressed={sound} onClick={() => void player.current?.setSound(!sound)} data-first-light-action="sound">{sound ? 'Sound on' : 'Sound off'}</button>
        {pick('fl-scores is-small')}
      </div>}
      {caption && <div className="fl-caption" role="status" data-first-light-caption style={under ? { left: under.x, top: under.y + under.r + 18 } : undefined}><p>{caption}</p>
        <button type="button" onClick={() => void player.current?.setSound(false)} data-first-light-action="hush" aria-label="Stop TIA’s welcome">Stop</button></div>}
    </div>, document.body);
}
