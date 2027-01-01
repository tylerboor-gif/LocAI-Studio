// ── pocket/main.tsx (v6.8.8.14 session 1) — TIA in his pocket ──
//
// A page the Mac serves over his own tailnet (scripts/remote/pocket-assets.mjs), opened from the Home Screen. Three things it can be: a guide to get it
// there, a pairing, or her. She is always drawn, behind all of it.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import './pocket.css';
import { BACK, FROM, homeLine, PocketContext, SITS, type Pocket, type Screen } from './app';
import { loadDevice, wipeDevice, type PocketDevice } from './deviceKey';
import { createPocketLink, type PocketLink } from './link';
import { createTalk, type Talk } from './talk';
import { createSound } from './sound';
import { createTiaBody, type TiaBody } from './tiaBody';
import { loadPrefs, savePrefs, whereAmI, wipePrefs, type PocketPrefs } from './prefs';
import { InstallGuide, PairScreen } from './Pair';
import { Now, TalkScreen, Thread, Today, waitingFor, Yes } from './screens';
import { Abilities, Brains, Checks, ThisPhone } from './settings';
import { Gallery, Generate, Interact, Show } from './worlds';
import { Files } from './files';
import { cardKey, cardOfJob, Review, Reviews } from './review';
import { keepNotices } from './notices';
import { watchUpdates } from './update';
import { Icon } from './parts';
import { fitScreen } from './screenFit';
import { resetComposers } from './composer';
import { forgetWall } from './gallery';
import { bloops } from './goo';
import { lookOf } from './state';
import { notePlayed, playedToday, playFirstLight, SCORES, type Film, type FilmView } from './firstLight';
import { createFilmSound, type FilmSound } from './firstLightSound';
import { chooseWelcome, wipeClips, type Welcome } from './welcomeClips';

const VERSION = 'pocket-3';
const SCREENS: Record<Screen, () => React.JSX.Element> = { now: Now, talk: TalkScreen, thread: Thread, today: Today, brains: Brains, abilities: Abilities, phone: ThisPhone, checks: Checks, yes: Yes, generate: Generate, interact: Interact, gallery: Gallery, show: Show, files: Files, reviews: Reviews, review: Review };
/** Her canvas, one for as long as the app is open. */
function useBody(prefs: PocketPrefs, day: boolean) {
  const host = useRef<HTMLDivElement>(null), [body, setBody] = useState<TiaBody | null>(null);
  useEffect(() => { const b = createTiaBody(host.current!); b.start(); setBody(b); const r = new ResizeObserver(() => b.resize()); r.observe(host.current!); return () => { r.disconnect(); b.destroy(); }; }, []);
  useEffect(() => { body?.day(day); body?.calm(prefs.calm); }, [body, day, prefs.calm]);
  return { host, body };
}
function useDay(sky: PocketPrefs['sky']): boolean {
  const q = useMemo(() => globalThis.matchMedia?.('(prefers-color-scheme: light)'), []), [light, setLight] = useState(q?.matches === true);
  useEffect(() => { const on = () => setLight(q.matches); q?.addEventListener?.('change', on); return () => q?.removeEventListener?.('change', on); }, [q]);
  return sky === 'day' || (sky === 'auto' && light);
}

/** The line and the voice of one paired phone, for as long as it is paired. */
function createSession(device: PocketDevice, onChange: () => void) {
  let borrowed: Talk['voice'] | null = null;   // the microphone check, while it runs
  const link: PocketLink = createPocketLink({ device, version: VERSION, onVoice: e => (borrowed ?? talk.voice)(e), onEvent: e => {
    if (e.type === 'turn.failed') talk.failed(e.body.asked, e.body.reason);
    if (e.type === 'response.completed' || e.type === 'response.cancelled') { const s = talk.state(), v = link.view(), i = v.turns.findIndex(t => t.asked === s.asked); if (s.asked && i >= 0 && v.turns.slice(i + 1).some(t => t.responseId === e.body.responseId)) talk.replyDone(s.asked); }
    if (e.type === 'needs.cleared') tellWorker({ tia: 'settled', ids: e.body.ids }); if (e.type === 'approval.settled') tellWorker({ tia: 'settled', ids: [e.body.requestId] });
  } });
  const talk = createTalk({ link: link as never, sound: createSound, onChange });
  return { link, talk, lend: (f: Talk['voice'] | null) => { borrowed = f; } };
}
/* v6.9 s4 (Gate B2): First Light. By itself once a day, when the app is opened and she is all there is to see: not when a notice brought him to something, and not when he asked for less motion. */
interface Showing { asked: boolean; sound: FilmSound; welcome: Promise<Welcome> }
const newShowing = (asked: boolean): Showing => { const welcome = chooseWelcome(); return { asked, welcome, sound: createFilmSound({ scores: SCORES, welcome }) }; };
const isDue = (standalone: boolean, calm: boolean): boolean => standalone && !calm && !location.hash && document.visibilityState !== 'hidden' && !playedToday() && globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches !== true;
/** A paired phone, on the line. `opens`: First Light is due. */
function Home({ device, body, prefs, day, opens, setPrefs, onGone }: { device: PocketDevice; body: TiaBody | null; prefs: PocketPrefs; day: boolean; opens: boolean; setPrefs: Pocket['setPrefs']; onGone: (note: string) => void }) {
  const [screen, setScreen] = useState<Screen>('now'), [about, setAbout] = useState<string | null>(null), [toast, setToast] = useState<string | null>(null), [dictate, setDictate] = useState<string | null>(null), [away, setAway] = useState<readonly string[]>([]), putAway = useCallback((k: string) => setAway(x => [...x, k].slice(-30)), []), [, again] = useState(0);
  const [{ link, talk, lend }] = useState(() => createSession(device, () => again(n => n + 1)));
  const view = useSyncExternalStore(link.subscribe, link.view), talking = talk.state(), ready = view.line.state === 'ready';
  useEffect(() => { link.start(); return () => { void talk.end(); link.stop(); }; }, [link, talk]);
  useEffect(() => { const on = () => { if (document.visibilityState === 'hidden') talk.hidden(); }; document.addEventListener('visibilitychange', on); window.addEventListener('pagehide', on); return () => { document.removeEventListener('visibilitychange', on); window.removeEventListener('pagehide', on); }; }, [talk]);
  useEffect(() => { if (!ready) talk.broke(); }, [ready, talk]);
  const say = useCallback((line: string) => setToast(line), []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 5200); return () => clearTimeout(t); }, [toast]);
  const came = useRef<Partial<Record<Screen, Screen>>>({}), here = useRef(screen); here.current = screen;
  const film = useRef<Film | null>(null), heard = useRef<FilmSound | null>(null), stage = useRef<HTMLDivElement>(null), [playing, setPlaying] = useState<Showing | null>(() => (opens ? newShowing(false) : null)), [film1, setFilmView] = useState<FilmView | null>(() => (opens ? { stage: 'film', line: null } : null));
  /** The film is over at once, and not a note of it goes on: her own voice may be next. */
  const quiet = useCallback(() => { film.current?.stop(true); heard.current?.close(true); heard.current = null; }, []);
  const go = useCallback((s: Screen, what?: string) => { quiet(); if (FROM[s]?.[here.current]) came.current[s] = here.current; if (s !== 'talk' && talk.state().phase !== 'off') void talk.end(); /* the microphone never outlives the screen that shows it */ if (s === 'yes' || s === 'review') setAbout(what ?? null); if (s !== 'thread') setDictate(null); setScreen(s); }, [talk, quiet]);
  const replay = useCallback(() => { quiet(); const s = newShowing(true); s.sound.unlock(); go('now'); setFilmView({ stage: 'film', line: null }); setPlaying(s); }, [go, quiet]);
  useLayoutEffect(() => { const d = document.documentElement.dataset; if (film1) d.film = film1.stage; else delete d.film; }, [film1]); useLayoutEffect(() => () => { delete document.documentElement.dataset.film; }, []);
  useEffect(() => {
    if (!playing || !body || !stage.current) return; notePlayed(); heard.current = playing.sound;
    film.current = playFirstLight({ body, stage: stage.current, home: () => homeLine(link.view()), sound: playing.sound, welcome: playing.welcome, asked: playing.asked, onView: setFilmView, onEnd: () => { film.current = null; setFilmView(null); setPlaying(null); } });
    return () => film.current?.stop(true);
  }, [playing, body, link]);
  /** Never put down again as where he came from: back is back. */
  const from = came.current[screen], [backScreen, backTo] = from && FROM[screen]?.[from] ? [from, FROM[screen]![from]!] : BACK[screen], back = useCallback(() => { const was = { ...came.current }; go(backScreen); came.current = was; }, [go, backScreen]);
  /* Is this the picture as it stands now? The line says it is there before the picture, or what he missed, has come over it; and a phone that was put away can hold a line that is dead. So
     Home is asked something small: whatever it wrote before that answer is here by then. */
  const [current, setCurrent] = useState(false), round = useRef(0), prove = useCallback(async () => { const mine = ++round.current; setCurrent(false); const a = await link.send('spend', {}); if (mine === round.current && a.code !== 'failed' && a.code !== 'gone') setCurrent(true); }, [link]);
  useEffect(() => { if (ready) void prove(); else { round.current++; setCurrent(false); } const back = () => { if (document.visibilityState === 'hidden') { round.current++; setCurrent(false); } else if (link.view().line.state === 'ready') void prove(); }; document.addEventListener('visibilitychange', back); return () => document.removeEventListener('visibilitychange', back); }, [ready, link, prove]);
  /** A notice was tapped: to the thing itself, or, once it is certain, a word that it is settled. False: it cannot be said yet. */
  const open = useCallback((id: string, certain: boolean): boolean => { const v = link.view(); if (v.approvals.some(a => a.requestId === id)) go('yes', id); else if (id === 'phone-check') go('checks'); else if (id === 'mac-test') { go('phone'); say('That notice came from your Mac.'); }
    else { const n = v.needs.find(x => x.id === id), card = n?.kind.startsWith('hub-') ? cardOfJob(v.reviews, n.target.id) : null; if (card) go('review', cardKey(card)); else if (n) go('today'); else if (id === 'tia') go('today'); else if (!certain) return false; else { say('Already handled'); tellWorker({ tia: 'settled', ids: [id] }); } } return true; }, [go, link, say]);
  const asked = useRef(decodeURIComponent(/^#need=(.{1,300})$/.exec(location.hash)?.[1] ?? ''));
  const settleAsked = useCallback((certain: boolean) => { const id = asked.current; if (!id || !open(id, certain)) return; asked.current = ''; history.replaceState(null, '', location.pathname); }, [open]);
  useEffect(() => { if (ready && view.epoch) settleAsked(current); }, [ready, view.epoch, view.approvals, view.needs, view.reviews, current, settleAsked]);
  useEffect(() => { const w = navigator.serviceWorker; if (!w) return; const on = (e: MessageEvent) => { const m = e.data as { tia?: string; id?: string } | null; if (m?.tia === 'open' && m.id) { asked.current = m.id; settleAsked(false); if (link.view().line.state === 'ready') void prove(); } }; w.addEventListener('message', on); return () => w.removeEventListener('message', on); }, [settleAsked, prove, link]);
  /* v6.8.8.14 s3 (Gate B): the Mac is told whether TIA is in front of him here, so a notice comes only when she is not; and a notice about something that no longer waits goes away. */
  useEffect(() => { const tell = () => { link.tell('here', { visible: document.visibilityState !== 'hidden' }); }; if (ready) tell(); document.addEventListener('visibilitychange', tell); return () => document.removeEventListener('visibilitychange', tell); }, [link, ready]);
  /* v6.9 s5: he said yes to a booking from here, and the exact step comes up by itself, once. The next one is offered on the sheet that says how this one went. */
  const step = view.approvals.find(a => a.tier === 'booking' && a.device === device.id)?.requestId, shownStep = useRef<string | null>(null);
  useEffect(() => { if (!step || shownStep.current === step) return; shownStep.current = step; if (screen !== 'yes') go('yes', step); }, [step, screen, go]);
  /* She needs a yes from him: that comes first, so the film goes straight to Now, where it is shown. */
  const asksYes = view.approvals.length > 0; useEffect(() => { if (playing && asksYes) film.current?.skip(); }, [playing, asksYes]);
  // First Light's sounds are kept here for a day the Mac cannot be reached, once there is nothing better to do with the line.
  useEffect(() => { if (!current) return; const t = setTimeout(() => tellWorker({ tia: 'sounds' }), 5000); return () => clearTimeout(t); }, [current]);
  const standing = [...view.approvals.map(a => a.requestId), ...view.needs.map(n => n.id)].join('\n');
  useEffect(() => { if (current) tellWorker({ tia: 'standing', ids: standing ? standing.split('\n') : [] }); }, [current, standing]);
  useEffect(() => { if (ready && prefs.notices) void keepNotices(device).catch(() => undefined); }, [ready, prefs.notices, device]);
  /* v6.8.8.14 s3 (0.1): a new TIA is on the Mac. He is told on Now; when he comes back to Now with nothing going on, she is simply the new one. */
  const [newer, setNewer] = useState(false), idle = useRef(false); idle.current = newer && screen === 'now' && !playing && talking.phase === 'off' && !view.sending.length && !Object.values(view.works).some(w => !w.done);
  useEffect(() => watchUpdates(() => setNewer(true)), []);
  // Not at that instant: a tapped notice may be what brought him back, and it comes a moment later.
  useEffect(() => { let t: ReturnType<typeof setTimeout> | undefined; const on = () => { clearTimeout(t); if (document.visibilityState === 'visible') t = setTimeout(() => { if (idle.current && !asked.current) location.reload(); }, 1500); }; document.addEventListener('visibilitychange', on); return () => { clearTimeout(t); document.removeEventListener('visibilitychange', on); }; }, []);
  // Her place, her state and how loud she is.
  const waiting = waitingFor(view).count > 0, phase = talking.phase;
  useEffect(() => { body?.sit(SITS[screen]); }, [body, screen]);
  useEffect(() => { body?.look((screen === 'talk' && phase === 'speaking' ? 'speaking' : screen === 'talk' && phase === 'thinking' ? (view.working ? 'working' : 'processing') : screen === 'talk' && talking.open ? 'listening' : screen === 'yes' && waiting ? 'needs' : lookOf(view, ready ? 'ready' : 'none', waiting)) as never); body?.hot(talking.open); }, [body, screen, phase, talking.open, view, ready, waiting]);
  useEffect(() => { body?.level(screen === 'talk' ? Math.min(1, talking.level * (phase === 'speaking' ? 1 : 5)) : 0); }, [body, screen, phase, talking.level]);
  const unpair = useCallback(async () => {
    void talk.end();
    const told = link.view().line.state === 'ready' ? (await Promise.race([link.send('control.set', { control: `device:${device.id}`, value: false }), new Promise<{ ok: false }>(r => setTimeout(() => r({ ok: false }), 4000))])).ok : false;
    link.stop();
    let problem = ''; try { await wipeDevice(); } catch (e) { problem = String((e as Error)?.message ?? e); }
    resetComposers(); forgetWall(); wipePrefs(); await wipeClips(); try { const r = await navigator.serviceWorker?.getRegistration('/remote/'); await (await r?.pushManager?.getSubscription())?.unsubscribe(); } catch { /* there was none */ }
    onGone(problem ? `This phone’s key could not be deleted: ${problem}` : told ? 'This phone’s key is deleted, and your Mac has removed it.' : 'This phone’s key is deleted. Your Mac could not be told: remove this phone there too, in System & Remote.');
  }, [device.id, link, onGone, talk]);
  const pocket: Pocket = { view, link, talk, talking, device, screen, go, back, backTo, about, prefs, day, setPrefs, body, say, away, putAway, dictate, setDictate, makeSound: createSound, borrowVoice: lend, welcome: film1?.line ?? null, replay, unpair }, Here = SCREENS[screen];
  return <PocketContext.Provider value={pocket}><Here key={screen === 'review' ? `review ${about}` : screen} />{playing ? <div className="fl" ref={stage} /> : null}{newer && screen === 'now' && !playing ? <button type="button" className="pill newer" onClick={() => location.reload()}><Icon name="redo" />App updated. Tap to refresh</button> : null}{toast ? <p className="toast" role="status">{toast}</p> : null}</PocketContext.Provider>;
}

function tellWorker(m: unknown) { try { navigator.serviceWorker?.controller?.postMessage(m); } catch { /* there is none */ } }
type Phase = { at: 'opening' } | { at: 'install' } | { at: 'pair'; pending: PocketDevice | null; notice?: string } | { at: 'home'; device: PocketDevice } | { at: 'broken'; why: string };
/** Paired, half paired, or neither. */
async function whatIsHere(): Promise<Phase> {
  try { const d = await loadDevice(); return d?.state === 'paired' ? { at: 'home', device: d } : { at: 'pair', pending: d }; } catch (e) { return { at: 'broken', why: String((e as Error)?.message ?? e) }; }
}
export function PocketApp() {
  const where = useMemo(() => whereAmI(window), []), [phase, setPhase] = useState<Phase>(() => ({ at: where.standalone ? 'opening' : 'install' })), [prefs, keep] = useState<PocketPrefs>(loadPrefs), day = useDay(prefs.sky), { host, body } = useBody(prefs, day), [due, setDue] = useState(() => isDue(where.standalone, prefs.calm));
  const setPrefs = useCallback((p: Partial<PocketPrefs>) => keep(x => { const n = { ...x, ...p }; savePrefs(n); return n; }), []);
  // Safari keeps the Home Screen app's storage apart. In Safari itself nothing is even looked for: no key, no database.
  useEffect(() => { if (where.standalone) void whatIsHere().then(setPhase); }, [where.standalone]);
  useEffect(() => { document.documentElement.dataset.sky = day ? 'day' : 'night'; document.querySelector('meta[name="theme-color"]')?.setAttribute('content', day ? '#f8f9fb' : '#05070f'); }, [day]);
  useEffect(() => { document.documentElement.dataset.calm = prefs.calm ? 'yes' : 'no'; bloops.enable(prefs.bloops && !prefs.calm); }, [prefs.calm, prefs.bloops]);
  // The keyboard covers the page in a Home Screen app; what stands at the bottom is lifted by as much.
  useEffect(() => { const v = window.visualViewport; if (!v) return; const on = () => document.documentElement.style.setProperty('--kb', `${Math.max(0, Math.round(window.innerHeight - v.height - v.offsetTop))}px`); v.addEventListener('resize', on); v.addEventListener('scroll', on); on(); return () => { v.removeEventListener('resize', on); v.removeEventListener('scroll', on); }; }, []);
  const [pairing, setPairing] = useState<'code' | 'words'>('code');
  useEffect(() => { if (phase.at === 'home') return; body?.sit('pair'); body?.look(phase.at === 'pair' && pairing === 'words' ? 'needs' : 'alone'); }, [body, phase.at, pairing]);
  const paired = useCallback((device: PocketDevice) => { void navigator.storage?.persist?.().catch(() => undefined); body?.ripple(); setDue(false); setPhase({ at: 'home', device }); }, [body]), gone = useCallback((notice: string) => setPhase({ at: 'pair', pending: null, notice }), []);
  return <main id="tia"><div className={due && phase.at === 'opening' ? 'sky dark' : 'sky'} ref={host} />
    {phase.at === 'install' ? <InstallGuide ios={where.ios} onAnyway={() => { if (!where.ios) void whatIsHere().then(setPhase); }} /> : phase.at === 'pair' ? <PairScreen key={phase.notice ?? 'pair'} pending={phase.pending} notice={phase.notice ?? null} onPaired={paired} onStage={setPairing} />
      : phase.at === 'home' ? <Home key={phase.device.id} device={phase.device} body={body} prefs={prefs} day={day} opens={due} setPrefs={setPrefs} onGone={gone} /> : phase.at === 'broken' ? <section className="view pair" data-view="broken"><div className="body"><p className="hers">I can’t open my storage here.</p><p>{phase.why}</p><button type="button" className="act" onClick={() => location.reload()}>Try again</button></div></section> : null}
  </main>;
}

const root = document.getElementById('root');
if (root) {
  // An answer of the Ask TAI shortcut from before this app links to `/remote/#turn=…`: that page is the older one now.
  if (location.hash.startsWith('#turn=')) location.replace(`/remote/legacy${location.hash}`);
  // The sealed page of check 4 came out of its frame: that must never happen, and is said if it does.
  else if (location.hash === '#escaped') { root.textContent = 'FAIL: a sealed page took TIA’s place. Do not open results here, and tell Claude: “sealed preview escaped”.'; history.replaceState(null, '', location.pathname); }
  else {
    fitScreen(whereAmI(window)); createRoot(root).render(<PocketApp />);
    if (window.isSecureContext && 'serviceWorker' in navigator) void navigator.serviceWorker.register('/remote/sw.js', { scope: '/remote/' }).catch(() => undefined);   // without it TIA still works; only notices and opening offline do not
  }
}
