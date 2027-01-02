// ── pocket/worlds.tsx (v6.8.8.14 session 2, Gate A) — Generate, Interact, the Gallery and the camera, as screens ──
//
// The composer and the wall draw themselves (composer.ts, gallery.ts); here is what stands round them: the way back, what the line and the Mac say, and what is asked before either opens.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { lineWords, usePocket, type Pocket } from './app';
import { cameraWords, GALLERY_LONGEST, letGo, openCamera, readyFile, readyPicture, type Ready } from './camera';
import { createComposer, landRedo, type Composer } from './composer';
import { createGallery, type Wall, type WallState } from './gallery';
import { Hers, Icon } from './parts';
import type { World } from './offer';
import { onSwipe } from './swipe';

/** What stands between him and this screen now: the line, or LocAI's own window on the Mac, which makes, asks and keeps the Gallery. Null: nothing. */
export function shut(p: Pick<Pocket, 'view'>, said?: string | null, /** this one is done by LocAI's window */ tab = true): { title: string; line: string; tone: 'wait' | 'shut' } | null {
  const v = p.view, l = lineWords(v); if (v.line.state !== 'ready') return { title: l.pill, line: l.why ?? 'One moment. I’m finding home.', tone: l.tone === 'shut' ? 'shut' : 'wait' };
  return tab && (!v.chrome.awake || said) ? { title: 'LocAI tab isn’t awake on your Mac', line: `Open LocAI in Chrome there, and this goes on.${said ? ' Nothing was sent.' : ''}`, tone: 'shut' } : null;
}
export function Head({ name, under, back, backTo = 'TIA', end, said, tab }: { name: string; tab?: boolean; under?: string; back: () => void; backTo?: string; end?: ReactNode; said?: string | null }) {
  const p = usePocket(), h = useRef<HTMLHeadingElement>(null), s = shut(p, said, tab); useEffect(() => { h.current?.focus({ preventScroll: true }); }, []);
  return <div className="wtop" data-top=""><div className="bar"><button type="button" className="pill" onClick={back}><Icon name={backTo === 'TIA' ? 'down' : 'back'} />{backTo}</button><div className="mid"><h1 ref={h} tabIndex={-1}>{name}</h1><span role="status">{under ?? ''}</span></div><span className="barend">{end}</span></div>
    {s ? <div className={`banner ${s.tone}`} role="status"><Icon name={s.tone === 'shut' ? 'mac' : 'wait'} /><div><b>{s.title}</b><span>{s.line}</span></div></div> : null}</div>;
}
const pointed = { gallery: null as string | null };

function Composing({ world }: { world: World }) {
  const p = usePocket(), now = useRef(p), host = useRef<HTMLDivElement>(null), at = useRef<Composer | null>(null), [under, setUnder] = useState(''), [asleep, setAsleep] = useState<string | null>(null); now.current = p;
  useEffect(() => {
    const c = createComposer({ world, host: host.current!, link: now.current.link, view: () => now.current.link.view(), body: () => now.current.body, say: l => now.current.say(l), calm: () => now.current.prefs.calm, day: () => now.current.day, hardStop: () => now.current.prefs.hardStop, setHardStop: hardStop => { now.current.prefs = { ...now.current.prefs, hardStop }; now.current.setPrefs({ hardStop }); }, gallery: id => { pointed.gallery = id; now.current.go('gallery'); }, caption: setUnder, asleep: setAsleep });
    at.current = c; return () => { at.current = null; c.destroy(); };
  }, [world]);
  // v6.8.8.14 s3 (0.1): the way he came, the other way round. On Now a swipe to the right opens Generate, and one to the left Interact.
  const whole = useRef<HTMLElement>(null); useEffect(() => onSwipe(whole.current!, world === 'generate' ? 'left' : 'right', () => now.current.go('now')), [world]);
  const awake = p.view.chrome.awake, blocked = !!shut(p, asleep); useEffect(() => { if (awake) setAsleep(null); }, [awake]);
  useEffect(() => { at.current?.update(); }, [p.view]); useEffect(() => { at.current?.look(); }, [p.prefs.calm, p.day, p.prefs.hardStop, blocked]);
  return <section className="view world" data-view={world} ref={whole}><Head name={world === 'generate' ? 'Generate' : 'Interact'} under={under} back={p.back} said={asleep} end={world === 'generate' ? <button type="button" className="pill" onClick={() => p.go('gallery')}><Icon name="photo" />Gallery</button> : <button type="button" className="pill" onClick={() => { at.current?.anew(); }} aria-label="Start a new conversation"><Icon name="pen" />New</button>} />
    <div className="stagehost" ref={host} /></section>;
}
export const Generate = () => <Composing world="generate" />;
export const Interact = () => <Composing world="interact" />;

/* ── the Gallery ── */
/** v6.9 S2 (Gate A3): one of his own pictures, into LocAI's Gallery on the Mac, with what he wants to say about it. "In your Gallery" is said when the Mac has said so. */
function AddPicture({ close, added, shutOut }: { close: () => void; added: () => void; /** the Gallery was locked, or the tab went to sleep: the screen behind says so */ shutOut: () => void }) {
  const p = usePocket(), [pic, setPic] = useState<Ready | null>(null), [note, setNote] = useState(''), [at, setAt] = useState<'idle' | 'reading' | 'sending' | 'filing' | 'done'>('idle'), [why, setWhy] = useState<string | null>(null);
  const held = useRef<Ready | null>(null), slot = useRef<string | null>(null), alive = useRef(true), library = useRef<HTMLInputElement>(null), camera = useRef<HTMLInputElement>(null), title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { alive.current = true; title.current?.focus({ preventScroll: true }); return () => { alive.current = false; letGo(held.current); held.current = null; }; }, []);
  const hold = (r: Ready | null) => { letGo(held.current); held.current = r; slot.current = null; setPic(r); }, busy = at === 'reading' || at === 'sending' || at === 'filing', ready = p.view.line.state === 'ready' && p.view.chrome.awake;
  const chosen = async (f: File | undefined) => { if (!f || busy) return; setWhy(null); setAt('reading'); try { const r = await readyFile(f, GALLERY_LONGEST); if (!alive.current) return letGo(r); hold(r); } catch (e) { if (alive.current) setWhy(String((e as Error)?.message ?? e)); } if (alive.current) setAt('idle'); };
  const stopped = (code: string | undefined, reason: string) => { setAt('idle'); setWhy(reason); if (code === 'locked' || code === 'tab-not-awake') shutOut(); };
  const add = async () => {
    const r = held.current; if (!r || busy || !ready) return; setWhy(null);
    // What was sent waits at the Mac for two minutes. If those are over, it is sent once more.
    for (let tries = 0; ; tries++) {
      if (!slot.current) { setAt('sending'); const g = await p.link.give(r, 'gallery'); if (!alive.current) return; if (!g.ok) return stopped(g.code, g.reason); slot.current = g.picture ?? null; }
      setAt('filing'); const a = await p.link.send('gallery.add', { picture: slot.current!, ...(note.trim() ? { prompt: note.trim() } : {}) }); if (!alive.current) { if (a.ok) added(); return; }
      if (a.ok) { slot.current = null; setAt('done'); added(); return; }
      if (a.code !== 'locked') slot.current = null; if (a.code === 'gone' && !tries) continue;
      return stopped(a.code, a.reason ?? 'Your Mac did not take it.');
    }
  };
  const again = () => { hold(null); setNote(''); setWhy(null); setAt('idle'); title.current?.focus({ preventScroll: true }); }, take = (r: React.RefObject<HTMLInputElement | null>) => { r.current!.value = ''; r.current!.click(); };
  const veil = useRef<HTMLButtonElement>(null); useEffect(() => { const behind = [...(veil.current?.parentElement?.children ?? [])].filter((e): e is HTMLElement => e instanceof HTMLElement && e !== veil.current && !e.matches('.addsheet') && !e.inert); for (const e of behind) e.inert = true; return () => { for (const e of behind) e.inert = false; }; }, []);
  return <><button ref={veil} type="button" className="veil" aria-label="Close" tabIndex={-1} onClick={() => { if (!busy) close(); }} /><div className="sheet addsheet" role="dialog" aria-modal="true" aria-labelledby="add-title" data-at={at} onKeyDown={e => { if (e.key === 'Escape' && !busy) close(); }}>
    <div className="addhead"><h2 id="add-title" ref={title} tabIndex={-1}>{at === 'done' ? 'In your Gallery on your Mac' : 'Add to your Gallery'}</h2><button type="button" className="quiet" disabled={busy} onClick={close}>{at === 'done' ? 'Done' : 'Cancel'}</button></div>
    {pic ? <img className="addpic" src={pic.url} alt={at === 'done' ? 'The picture you added' : 'The picture you chose'} /> : null}
    {at === 'done' ? <button type="button" className="act alt" onClick={again}><Icon name="add" />Add another</button> : <>
      <div className="addfrom"><button type="button" className={`act ${pic ? 'alt small' : 'alt'}`} disabled={busy} onClick={() => take(library)}><Icon name="photo" />{pic ? 'Library' : 'Photo library'}</button><button type="button" className={`act ${pic ? 'alt small' : 'alt'}`} disabled={busy} onClick={() => take(camera)}><Icon name="cam" />{pic ? 'Camera' : 'Take a picture'}</button></div>
      {pic ? <><label className="field">What is it? You can leave this empty.<textarea rows={2} maxLength={4000} value={note} disabled={busy} placeholder="A prompt or a note" onChange={e => setNote(e.target.value)} /></label>
        <button type="button" className="act" disabled={busy || !ready} onClick={() => void add()}>{at === 'sending' ? 'Sending it to your Mac…' : at === 'filing' ? 'Your Mac is filing it…' : 'Add to Gallery'}</button></> : null}
      {at === 'reading' ? <p className="fine" role="status">Getting it ready…</p> : null}{why ? <p className="error" role="alert"><Icon name="warn" /><span>{why}</span></p> : null}
      <p className="fine">Where it was taken is left out before it leaves this phone.</p></>}
    <input ref={library} type="file" accept="image/*" className="sr" tabIndex={-1} aria-hidden="true" onChange={e => void chosen(e.target.files?.[0])} /><input ref={camera} type="file" accept="image/*" capture="environment" className="sr" tabIndex={-1} aria-hidden="true" onChange={e => void chosen(e.target.files?.[0])} /></div></>;
}
export function Gallery() {
  const p = usePocket(), now = useRef(p), host = useRef<HTMLDivElement>(null), at = useRef<Wall | null>(null), [s, setS] = useState<WallState | null>(null), [pin, setPin] = useState(''), [busy, setBusy] = useState(false), [asking, setAsking] = useState(false), [adding, setAdding] = useState(false), [query, setQuery] = useState(''), [hers, setHers] = useState<string | null>(null), field = useRef<HTMLInputElement>(null); now.current = p;
  useEffect(() => { const g = createGallery({ host: host.current!, link: now.current.link, calm: () => now.current.prefs.calm, day: () => now.current.day, say: l => now.current.say(l), ripple: () => now.current.body?.ripple(), redo: r => { landRedo(r); now.current.go('generate'); }, onState: setS }); at.current = g; return () => { at.current = null; g.destroy(); }; }, []);
  const ready = p.view.line.state === 'ready', awake = p.view.chrome.awake, made = Object.values(p.view.works).filter(w => w.done && w.pictures?.length).length;
  // Asked again whenever it could have changed: the line or the window came back, or something of his was just made.
  useEffect(() => { if (ready && awake) void at.current?.load().then(() => { const id = pointed.gallery; pointed.gallery = null; if (id) at.current?.show(id); }); }, [ready, awake, made]);
  useEffect(() => { at.current?.look(); }, [p.prefs.calm, p.day]); useEffect(() => { if (asking) field.current?.focus(); }, [asking]); useEffect(() => { if (s?.found === null && s.view) setHers(null); }, [s?.found, s?.view]);
  const locked = s?.at === 'locked', find = async () => { const q = query.trim(); if (!q || busy) return; field.current?.blur(); setBusy(true); setHers('One moment, boss.'); const r = await at.current?.find(q); setBusy(false); if (!r) return; setHers(r.line); if (r.ok && r.n) { setAsking(false); setQuery(''); } };
  const mayAdd = ready && awake && s?.at === 'ok'; useEffect(() => { if (locked) setAdding(false); }, [locked]);
  return <section className={`view world gallery ${s?.open ? 'opened' : ''} ${locked ? 'locked' : ''}`} data-view="gallery"><Head name="Gallery" under={s?.when} back={() => (s?.open ? at.current?.close() : p.back())} backTo={s?.open ? 'Gallery' : 'Generate'} end={s?.open ? null : <button type="button" className="pill" data-add="" disabled={!mayAdd} aria-label={mayAdd ? 'Add a picture of yours' : locked ? 'Add a picture. Your Gallery is locked' : ready && awake ? 'Add a picture. Your wall is not here yet' : 'Add a picture. LocAI on your Mac is not awake'} onClick={() => { setAsking(false); setAdding(true); }}><Icon name="add" />Add</button>} />
    <div className="stagehost" ref={host} />
    {locked ? <form className="wallword" onSubmit={e => { e.preventDefault(); if (busy || !pin) return; setBusy(true); void at.current?.unlock(pin).then(() => { setPin(''); setBusy(false); }); }}><Icon name="lock" /><Hers>Your Gallery is locked, boss.</Hers><p role="alert">{s.line}</p>{s.pin ? <><label className="field">The PIN from your Mac<input type="password" inputMode="numeric" autoComplete="off" maxLength={8} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ''))} /></label><button type="submit" className="act" disabled={busy || pin.length < 4 || !ready}>{busy ? 'Asking your Mac…' : 'Open it here'}</button><span className="fine">It stays locked on your Mac.</span></> : null}</form>
      : s?.at === 'failed' ? <div className="wallword"><p role="alert">{s.line}</p><button type="button" className="act alt" onClick={() => void at.current?.load()}>Try again</button></div>
        : s?.at === 'ok' && !s.count ? <div className="wallword"><Hers>Nothing made yet, boss.</Hers><button type="button" className="act alt" onClick={() => p.go('generate')}>Make something</button></div>
          : s?.at === 'loading' && ready && awake ? <div className="wallword"><p role="status">Getting your wall from your Mac…</p></div> : null}
    {hers && !s?.open ? <p className={`hers found ${s?.found === null ? 'low' : ''}`} role="status">{hers}</p> : null}
    {s?.at === 'ok' && s.count && !s.open ? asking ? <form className="askher compose" onSubmit={e => { e.preventDefault(); void find(); }}><input ref={field} aria-label="Which one, in your own words" placeholder="Which one, boss?" enterKeyHint="search" maxLength={300} value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setAsking(false); }} /><button type="button" className="quiet" onClick={() => { setAsking(false); setHers(null); }}>Cancel</button><button type="submit" className="send" disabled={!query.trim() || busy || !ready} aria-label="Ask her"><Icon name="up" /></button></form> : <button type="button" className="tellher" onClick={() => setAsking(true)}>Ask her for one</button> : null}
    {adding ? <AddPicture close={() => setAdding(false)} added={() => void at.current?.load()} shutOut={() => void at.current?.load()} /> : null}
    {s?.more ? <span className="sr">{s.more} older ones are on your Mac.</span> : null}</section>;
}

/* ── showing her something (B2, D11) ── */
export function Show() {
  const p = usePocket(), { view: v } = p, video = useRef<HTMLVideoElement>(null), file = useRef<HTMLInputElement>(null), stop = useRef<(() => void) | null>(null), shot = useRef<Ready | null>(null), alive = useRef(true), opening = useRef(0), taking = useRef(false), [cam, setCam] = useState<'opening' | 'live' | 'none'>('opening'), [why, setWhy] = useState<string | null>(null), [seen, setSeen] = useState<Ready | null>(null), [text, setText] = useState(''), [sending, setSending] = useState(false), [asked, setAsked] = useState<string | null>(null);
  const l = lineWords(v), ready = v.line.state === 'ready', sees = v.brains?.sees, may = ready && sees?.ready === true;
  const quit = useCallback(() => { opening.current++; stop.current?.(); stop.current = null; }, []);
  const open = useCallback(async () => { quit(); const mine = opening.current, still = () => alive.current && mine === opening.current; setCam('opening'); setWhy(null); try { const end = await openCamera(video.current!); if (!still()) return end(); stop.current = end; setCam('live'); } catch (e) { if (still()) { setCam('none'); setWhy(cameraWords(e)); } } }, [quit]);
  // The camera is open only while this screen shows it, and not behind another app.
  useEffect(() => { alive.current = true; void open(); const on = () => { if (document.visibilityState === 'hidden') { quit(); setCam('opening'); } else if (!shot.current) void open(); }; document.addEventListener('visibilitychange', on); return () => { alive.current = false; document.removeEventListener('visibilitychange', on); quit(); letGo(shot.current); shot.current = null; }; }, [open, quit]);
  const give = async (r: Ready) => { shot.current = r; setSeen(r); setSending(true); setWhy(null); quit(); p.body?.ripple(); const a = await p.link.give(r, 'her', text.trim()); if (!alive.current) return; setSending(false); if (!a.ok) { setWhy(a.reason); return; } setAsked(a.turn ?? null); setText(''); };
  /** One press, one picture: a second tap while the first is still being drawn does nothing. */
  const once = async (make: () => Promise<Ready>) => { if (taking.current) return; taking.current = true; try { const r = await make(); if (alive.current) await give(r); else letGo(r); } catch (x) { if (alive.current) setWhy(String((x as Error)?.message ?? x)); } finally { taking.current = false; } };
  const press = () => { const e = video.current; if (e && may && !sending && cam === 'live') void once(() => readyPicture(e, e.videoWidth, e.videoHeight)); }, chosen = (f: File | undefined) => { if (f && may) void once(() => readyFile(f)); };
  const again = () => { letGo(shot.current); shot.current = null; setSeen(null); setAsked(null); void open(); };
  const i = asked ? v.turns.findIndex(t => t.asked === asked) : -1, reply = i >= 0 ? v.turns.slice(i + 1).find(t => t.role === 'assistant') : undefined;
  const goes = !ready ? l.why ?? 'Your Mac is not on the line, so she can’t see anything from here.' : !sees ? 'Your Mac has not said who would see it.' : sees.ready ? `Goes to ${sees.to}` : sees.why ?? 'Whoever answers now cannot see pictures.';
  return <section className="view show" data-view="show"><Head name="Show her" tab={false} under={seen ? (sending ? 'on its way' : asked ? '' : 'not sent') : ''} back={p.back} />
    <div className={`eye ${cam}`}><video ref={video} muted playsInline aria-label="What the camera sees" hidden={!!seen || cam !== 'live'} />{seen ? <img src={seen.url} alt="What you showed her" /> : cam === 'none' ? <Icon name="cam" /> : null}</div>
    <div className="showing">{reply ? <>{(reply.text ? reply.text.split(/\n{2,}/) : ['…']).map((x, k) => <Hers key={k}>{x}</Hers>)}<span className="src">{reply.done ? reply.label : reply.text ? 'Still writing' : 'Looking'}</span></> : asked ? <Hers>Let me look.</Hers> : null}{why ? <p className="error" role="alert"><span>{why}</span></p> : null}</div>
    <div className="shutters">
      {!seen ? <><p className={`goes ${may ? '' : 'no'}`} role="status"><Icon name={may ? 'share' : 'warn'} />{goes}</p>
        <label className="compose askabout"><span className="sr">What about it? You can leave this empty.</span><input value={text} maxLength={500} placeholder="Ask about it, or leave it empty" enterKeyHint="done" onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></label>
        <div className="press">{cam === 'none' ? <button type="button" className="act" disabled={!may} onClick={() => { file.current!.value = ''; file.current!.click(); }}><Icon name="cam" />Take it with iOS’s camera</button> : <button type="button" className="shutter" disabled={!may || cam !== 'live' || sending} onClick={press} aria-label="Show her this" />}</div><span className="fine">Pressing it sends this one picture. It is looked at once, and not kept.</span></>
        : <div className="press"><button type="button" className="act alt" disabled={sending} onClick={again}><Icon name="cam" />{asked ? 'Show another' : 'Back to the camera'}</button>{!asked && !sending ? <button type="button" className="act" disabled={!may} onClick={() => void once(async () => shot.current!)}>Send it again</button> : asked ? <button type="button" className="act alt" onClick={() => p.go('thread')}><Icon name="keys" />Go on</button> : null}</div>}
    </div><input ref={file} type="file" accept="image/*" capture="environment" className="sr" tabIndex={-1} aria-hidden="true" onChange={e => chosen(e.target.files?.[0])} /></section>;
}
