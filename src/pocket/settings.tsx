// ── pocket/settings.tsx (v6.8.8.14 session 1, Gates B1 and C) — who answers, what she may, this phone, and its five checks ──
import { useEffect, useMemo, useRef, useState } from 'react';
import { usePocket, lineWords } from './app';
import { Choice, clock, Hers, HoldToConfirm, Icon, money, Row, Sure, Switch, Top } from './parts';
import { whereAmI } from './prefs';
import { beginPasskey, makePasskey, noPasskeys, passkeyOff, passkeyState, type PasskeyState } from './passkey';
import { NoticeProblem, noNotices, noticesOff, noticesOn, readNotices, testNotice, type NoticeView } from './notices';
import { APP_BUILD, reloadApp } from './update';
import { addClip, BUILT_IN, builtIn, ClipProblem, listClips, MAX_CAPTION, readClip, removeClip, RENDER_COMMAND, type WelcomeClip } from './welcomeClips';
import { PIANO_CREDIT } from '../../scripts/remote/first-light-files.mjs';
import { CHECK_NAMES, checkLine, lineNowWords, type LineNow, checkMicrophone, checkNotices, checkPasskey, judgeSealed, reportText, type CheckResult, type SealedReport } from './checks';

/* ── who answers ── */
export function Brains() {
  const p = usePocket(), { view: v } = p, b = v.brains, l = lineWords(v), ready = v.line.state === 'ready', [busy, setBusy] = useState<string | null>(null), [why, setWhy] = useState<string | null>(null), s = v.spend;
  const pick = async (id: string) => { setBusy(id); setWhy(null); const a = await p.link.send('brain.pick', { brain: id }); setBusy(null); if (!a.ok) setWhy(a.reason ?? 'Your Mac did not change it.'); else void p.link.lookSpend(); };
  const lower = s ? [20, 10, 5, 3, 2, 1].filter(n => !s.capUsd || n < s.capUsd).slice(0, 3) : [];
  const free = b?.list.filter(x => !x.paid) ?? [], paid = b?.list.filter(x => x.paid) ?? [];
  const row = (x: { id: string; name: string; paid?: boolean }) => { const on = b!.chosen.id === x.id; return <button key={x.id} type="button" role="radio" aria-checked={on} className="row pickrow" disabled={!ready || busy !== null} onClick={() => { if (!on) void pick(x.id); }}><i className={`tint ${x.paid ? 'paid' : ''}`} aria-hidden="true" /><span className="row-main"><b>{x.name}</b><small>{busy === x.id ? 'Asking your Mac…' : on ? (b!.chosen.yours ? 'Answers this iPhone' : 'Answers now, here and on your Mac') : x.paid ? 'For this iPhone’s messages only' : 'For your Mac and this iPhone'}</small></span><span className="end"><i className="pick" aria-hidden="true" /></span></button>; };
  return <section className="view list" data-view="brains"><Top title="Who answers" back={p.back} /><div className="scroll">
    <div className={`path ${ready ? '' : 'cut'}`}><div><Icon name="phone" />This iPhone</div><div className="wire" aria-hidden="true" /><div><Icon name="mac" />Home</div></div>
    <p className={ready ? 'none' : 'why'} role="status">{ready ? `Her mind, memory and keys are on your Mac${v.home ? `, LocAI ${v.home}` : ''}.${v.chrome.awake ? '' : ' LocAI’s window is closed there; she answers without it.'}` : l.why ?? 'Finding your Mac…'}</p>
    {b ? <><div role="radiogroup" aria-label="Who answers">
      {b.chosen.yours && b.mac ? <Row icon="mac" title={`At your Mac: ${b.mac.name}`} sub="This iPhone has a brain of its own for now" end={<button type="button" className="undo" disabled={!ready || busy !== null} onClick={() => void pick(b.mac!.id)}>Use that</button>} /> : null}
      {b.fixed ? <p className="none">{b.chosen.name} answers on your Mac now, and that one has no other brain behind it. Choose another card there first.</p> : null}
      {free.length ? <><h2>Free</h2>{free.map(row)}</> : null}
      {paid.length ? <><h2>Paid</h2>{paid.map(row)}</> : <><h2>Paid</h2><p className="none">Paid brains are off. Turn them on at your Mac.</p></>}
    </div>
      {why ? <p className="error" role="alert"><span>{why}</span></p> : null}
      {s ? <><h2>What this iPhone spends</h2><div className="spend"><b>{money(s.spentUsd)}</b><span>{s.capUsd ? `of ${money(s.capUsd)} today` : 'today, with no limit'}{s.heldUsd ? `, and ${money(s.heldUsd)} held for what is being answered` : ''}</span>{s.capUsd ? <i style={{ '--p': Math.min(1, (s.spentUsd + s.heldUsd) / s.capUsd) } as React.CSSProperties} aria-hidden="true" /> : null}</div>
        {lower.length ? <div className="pills" role="group" aria-label="Lower the daily limit"><span>Lower it to</span>{lower.map(n => <button key={n} type="button" className="pill" disabled={!ready} onClick={async () => { const a = await p.link.send('control.set', { control: 'phone-spend-cap', value: n }); if (a.ok) { void p.link.lookSpend(); p.say(`At most ${money(n)} a day from this phone. Raise it on your Mac.`); } else p.say(a.reason ?? 'That was not changed.'); }}>{money(n)}</button>)}</div> : null}</> : null}
    </> : <p className="none">{ready ? 'Your Mac has not said yet.' : 'The list comes from your Mac.'}</p>}
    <h2>More</h2><Row icon="note" title="Files" sub="What is on your Mac’s Shelf" end={<Icon name="go" />} onClick={() => p.go('files')} /><Row icon="check" title="Results" sub="What the Hub made, to look at and judge" end={<Icon name="go" />} onClick={() => p.go('reviews')} /><Row icon="shield" title="Abilities" sub="What she may do. Tighten it from here" end={<Icon name="go" />} onClick={() => p.go('abilities')} /><Row icon="phone" title="This iPhone" sub="Notices, how she looks here, checks, unpair" end={<Icon name="go" />} onClick={() => p.go('phone')} />
  </div></section>;
}

/* ── what she may ── */
export function Abilities() {
  const p = usePocket(), { view: v } = p, c = v.controls, ready = v.line.state === 'ready', [asking, setAsking] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const set = async (control: string, value: boolean, done: string) => { setAsking(null); setBusy(true); const a = await p.link.send('control.set', { control, value }); setBusy(false); p.say(a.ok ? done : a.reason ?? 'That was not changed.'); };
  const groups = useMemo(() => { const m = new Map<string, NonNullable<typeof c>['switches']>(); for (const s of c?.switches ?? []) { const g = s.group ?? 'Other'; m.set(g, [...(m.get(g) ?? []), s]); } return [...m]; }, [c]);
  const mac = () => p.say('Change on your Mac. From this phone she can only be allowed less.');
  return <section className="view list" data-view="abilities"><Top title="Abilities" back={p.back} backTo="Brains" /><div className="scroll">
    <p className="none">These are your Mac’s own switches. Turn one off here at any time; turning one on is done at your Mac.</p>
    <h2>At once</h2>
    {asking === 'zero' ? <Sure ask="Turn Zero-egress on? Nothing leaves your Mac then, this phone’s line included. Only your Mac can turn it off again." yes="Turn it on" no="Leave it" onYes={() => void set('zero-egress', true, 'Zero-egress is on.')} onNo={() => setAsking(null)} /> : <Switch label="Zero-egress" sub="Nothing leaves your Mac" on={c?.zeroEgress === true} disabled={!ready || busy} onPress={() => (c?.zeroEgress ? mac() : setAsking('zero'))} />}
    {asking === 'remote' ? <Sure ask="Turn Remote access off for every phone? You turn it on again at your Mac." yes="Turn it off" no="Leave it" onYes={() => void set('remote-access', false, 'Remote access is off.')} onNo={() => setAsking(null)} /> : <Switch label="Remote access" sub="Phones may reach her" on disabled={!ready || busy} onPress={() => setAsking('remote')} />}
    {groups.map(([g, list]) => <div key={g}><h2>{g}</h2>{list.map(s => asking === s.id ? <Sure key={s.id} ask={`Turn “${s.label}” off? You can only turn it on again at your Mac.`} yes="Turn it off" no="Leave it" onYes={() => void set(s.id, false, `${s.label} is off.`)} onNo={() => setAsking(null)} /> : <Switch key={s.id} label={s.label} on={s.on} disabled={!ready || busy} onPress={() => (s.on ? setAsking(s.id) : mac())} />)}</div>)}
    {!c ? <p className="none">{ready ? 'Your Mac has not said yet.' : 'They come from your Mac.'}</p> : null}
  </div></section>;
}

/* ── notices (v6.8.8.14 s3, Gate B) ── */
function Notices() {
  const p = usePocket(), { device } = p, ready = p.view.line.state === 'ready', [v, setV] = useState<NoticeView | null>(null), [why, setWhy] = useState<string | null>(null), [busy, setBusy] = useState(false), [wait, setWait] = useState<number | null>(null), cannot = noNotices(), on = p.prefs.notices === true && v?.on !== false;
  const words = (e: unknown) => String((e as Error)?.message ?? e), look = () => readNotices(device).then(x => { setV(x); setWhy(null); }, e => { if (!(e instanceof NoticeProblem && e.code === 'unreachable')) setWhy(words(e)); });
  useEffect(() => { if (ready) void look(); const back = () => { if (document.visibilityState === 'visible') { setWait(null); void look(); } }; document.addEventListener('visibilitychange', back); return () => document.removeEventListener('visibilitychange', back); }, [ready, device]);   // eslint-disable-line react-hooks/exhaustive-deps
  const turn = async () => { setBusy(true); setWhy(null); try { if (on) { p.setPrefs({ notices: false }); setV(await noticesOff(device)); } else { setV(await noticesOn(device)); p.setPrefs({ notices: true }); } } catch (e) { setWhy(words(e)); } setBusy(false); };
  const test = async () => { setBusy(true); setWhy(null); try { const { inMs } = await testNotice(device); setWait(Date.now() + inMs); setTimeout(() => { setWait(null); void look(); }, inMs + 2500); } catch (e) { setWhy(words(e)); } setBusy(false); };
  return <><h2>Notices</h2><Switch label="Notices on this iPhone" sub={cannot ?? (busy ? 'One moment…' : on ? 'Your Mac tells you here when something needs you and TIA is closed' : 'Only that something waits. What it is never leaves your Mac and this phone')} on={on} disabled={busy || !ready || (!!cannot && !on)} onPress={() => void turn()} />
    {on && v?.on ? <><button type="button" className="act alt" disabled={busy || !ready || wait !== null} onClick={() => void test()}>{wait !== null ? 'On its way. Lock this iPhone now' : 'Send test notice from Mac'}</button>
      <p className="fine left" role="status">{wait !== null ? 'Your Mac sends it in a few seconds.' : v.last ? (v.last.ok ? `Your Mac last sent one at ${clock(v.last.at)}, and Apple took it.` : `The last one did not go out: ${v.last.reason ?? 'no reason was given'}`) : 'Press it, then lock the phone or close TIA.'}</p></> : null}
    {why ? <p className="error" role="alert"><span>{why}</span></p> : null}</>;
}

/* ── Face ID for bookings (v6.9 s5) ── */
/** One passkey, for one thing. It is made in the second tap, with everything it needs already here, and counts after his yes at the Mac. */
function FaceBookings() {
  const p = usePocket(), { link } = p, ready = p.view.line.state === 'ready', cannot = noPasskeys(), [s, setS] = useState<PasskeyState | null>(null), [why, setWhy] = useState<string | null>(null), [busy, setBusy] = useState(false), [open, setOpen] = useState(false), [make, setMake] = useState<CredentialCreationOptions | null>(null), state = s?.state;
  const run = async (f: () => Promise<PasskeyState>) => { setBusy(true); setWhy(null); try { setS(await f()); return true; } catch (e) { setWhy((e as Error).message); return false; } finally { setBusy(false); } };
  useEffect(() => { if (!ready || cannot) return; let on = true; const look = () => void passkeyState(link).then(x => { if (on) setS(x); }, () => undefined); look(); if (state !== 'waiting') return () => { on = false; }; const t = setInterval(look, 2000); return () => { on = false; clearInterval(t); }; }, [ready, cannot, link, state]);
  const begin = async () => { setOpen(true); setMake(null); setWhy(null); try { setMake(await beginPasskey(link)); } catch (e) { setOpen(false); setWhy((e as Error).message); } };
  const press = () => { if (state === 'off') void begin(); else void run(() => passkeyOff(link)).then(ok => { if (ok) p.say('Off. Bookings are answered at your Mac.'); }); };
  return <><h2>Bookings</h2><Switch label="Approve bookings with Face ID" on={state === 'on'} disabled={busy || !ready || !!cannot || !s} onPress={press}
      sub={cannot ?? (state === 'on' ? 'She presses a booking’s button on your yes here. Payments stay at your Mac' : state === 'waiting' ? 'Waiting for your yes at your Mac: TIA › Settings › System & Remote' : 'Off: a booking’s button is pressed only on a yes at your Mac')} />
    {open && state === 'off' ? <div className="sure" role="group" aria-label="Face ID for bookings"><p>This iPhone makes a passkey for your Mac’s address. iOS asks with Face ID, or with your passcode if Face ID does not work, so whoever knows your passcode could confirm too. It works for bookings only, and only after you say yes at your Mac.</p>
      <div><button type="button" className="act small" disabled={!make || busy} onClick={() => { const m = make!; setMake(null); void run(() => makePasskey(link, m)).then(() => setOpen(false)); }}>{make ? 'Set it up' : 'One moment…'}</button><button type="button" className="quiet" onClick={() => setOpen(false)}>Not now</button></div></div> : null}
    {state === 'waiting' ? <p className="fine left" role="status">Say yes at your Mac within five minutes. Until then nothing has changed.</p> : s?.refused && state === 'off' ? <p className="fine left" role="status">You said no at your Mac, so nothing was turned on.</p> : null}
    {why ? <p className="error" role="alert"><span>{why}</span></p> : null}</>;
}

/* ── First Light and the ways she welcomes him (v6.9 s4, Gate B3) ── */
type Picked = Awaited<ReturnType<typeof readClip>>;
/** Plays one clip at a time, from the tap itself, with the ring switch on silent too. */
function usePreview() {
  const [playing, setPlaying] = useState<string | null>(null), now = useRef<{ a: HTMLAudioElement; url: string } | null>(null), session = (type: string, only?: string) => { const s = (navigator as { audioSession?: { type: string } }).audioSession; if (s && (!only || s.type === only)) try { s.type = type; } catch { /* an older iOS */ } };
  const stop = () => { const n = now.current; now.current = null; if (n) { n.a.onended = n.a.onerror = null; n.a.pause(); URL.revokeObjectURL(n.url); session('auto', 'playback'); } setPlaying(null); };
  useEffect(() => { const off = () => { if (document.visibilityState === 'hidden') stop(); }; document.addEventListener('visibilitychange', off); return () => { document.removeEventListener('visibilitychange', off); stop(); }; }, []);
  return { playing, stop, play(id: string, bytes: ArrayBuffer, type: string) { stop(); session('playback'); const url = URL.createObjectURL(new Blob([bytes], { type })), a = new Audio(url); now.current = { a, url }; a.onended = a.onerror = stop; setPlaying(id); void a.play().catch(stop); } };
}
function FirstLight() {
  const p = usePocket(), [clips, setClips] = useState<WelcomeClip[]>([]), [hers, setHers] = useState<ArrayBuffer | null>(null), [picked, setPicked] = useState<Picked | null>(null), [caption, setCaption] = useState(''), [asking, setAsking] = useState<string | null>(null), [why, setWhy] = useState<string | null>(null), [busy, setBusy] = useState(false), file = useRef<HTMLInputElement>(null), pre = usePreview();
  const words = (e: unknown) => (e instanceof ClipProblem ? e.message : `That did not work: ${String((e as Error)?.message ?? e).slice(0, 120)}`), look = () => listClips().then(setClips, e => setWhy(words(e)));
  useEffect(() => { void look(); void builtIn.bytes().then(setHers, () => undefined); }, []);
  const choose = async (f: File | undefined) => { if (file.current) file.current.value = ''; if (!f) return; setWhy(null); setBusy(true); pre.stop(); try { setPicked(await readClip(f)); setCaption(''); } catch (e) { setPicked(null); setWhy(words(e)); } setBusy(false); };
  const keep = async () => { if (!picked) return; setBusy(true); try { await addClip(picked, caption); setPicked(null); setCaption(''); await look(); p.say('Added. She takes them in turn.'); } catch (e) { setWhy(words(e)); } setBusy(false); };
  const drop = async (c: WelcomeClip) => { setAsking(null); if (pre.playing === c.id) pre.stop(); try { await removeClip(c.id); } catch (e) { setWhy(words(e)); } await look(); };
  const hear = (id: string, name: string, bytes: ArrayBuffer | null, type: string) => <button type="button" className="undo" disabled={!bytes} aria-label={pre.playing === id ? `Stop ${name}` : `Play ${name}`} onClick={() => (pre.playing === id ? pre.stop() : pre.play(id, bytes!, type))}><Icon name={pre.playing === id ? 'stop' : 'play'} /></button>;
  const long = (s: number) => `${s.toFixed(1)} seconds`;
  return <><h2>First Light</h2>
    <Row icon="play" title="Replay First Light" sub="The opening, with its sound. By itself it plays once a day" end={<Icon name="go" />} onClick={p.replay} />
    <h2>Welcome voice clips</h2><p className="none">What she says at the end of First Light, one after the other and never the same twice running. Clips stay on this iPhone.</p>
    <div className="clips" role="group" aria-label="Welcome voice clips">
      <div className="row"><span className="row-main"><b>{BUILT_IN.line}</b><small>Built in · {long(BUILT_IN.seconds)}</small></span><span className="end">{hear(BUILT_IN.id, 'the built-in line', hers, 'audio/mpeg')}</span></div>
      {clips.map(c => { const name = c.caption || c.name; return asking === c.id ? <Sure key={c.id} ask={`Delete “${name}” from this iPhone?`} yes="Delete it" onYes={() => void drop(c)} onNo={() => setAsking(null)} /> : <div className="row" key={c.id}><span className="row-main"><b>{name}</b><small>{c.caption ? `${long(c.seconds)} · ${c.name}` : `${long(c.seconds)} · no caption`}</small></span><span className="end">{hear(c.id, `“${name}”`, c.bytes, c.type)}<button type="button" className="undo" aria-label={`Delete “${name}”`} onClick={() => setAsking(c.id)}><Icon name="x" /></button></span></div>; })}
    </div>
    <input ref={file} type="file" accept="audio/mpeg,audio/mp3,audio/wav,audio/x-wav,audio/mp4,audio/x-m4a,audio/aac,.mp3,.wav,.m4a" className="sr" tabIndex={-1} aria-hidden="true" onChange={e => void choose(e.target.files?.[0])} />
    {picked ? <div className="sure" role="group" aria-label="The new clip"><p><b>{picked.name}</b> · {long(picked.seconds)}</p><label className="field">Her words, shown as she says them. You can leave this empty.<textarea rows={2} maxLength={MAX_CAPTION} value={caption} placeholder="Ready when you are, boss." onChange={e => setCaption(e.target.value)} /></label>
      <div><button type="button" className="act small" disabled={busy} onClick={() => void keep()}>Add it</button>{hear('picked', 'the new clip', picked.bytes, picked.type)}<button type="button" className="quiet" onClick={() => { pre.stop(); setPicked(null); }}>Leave it</button></div></div>
      : <button type="button" className="act alt" disabled={busy} onClick={() => file.current?.click()}>{busy ? 'One moment…' : 'Add a clip from Files'}</button>}
    {why ? <p className="error" role="alert"><span>{why}</span></p> : null}
    <p className="fine left">An MP3, WAV or M4A of at most 2 MB and 12 seconds. Have her say one on your Mac, in Terminal, then put the file in iCloud Drive:</p>
    <code className="command" tabIndex={0} aria-label="The command for your Mac">{RENDER_COMMAND}</code>
    <button type="button" className="act alt" onClick={async () => { try { await navigator.clipboard.writeText(RENDER_COMMAND); p.say('Copied. Paste it into Terminal on your Mac.'); } catch { p.say('Not copied by itself: select the command above.'); } }}>Copy the command</button>
    <p className="fine left">{PIANO_CREDIT}</p></>;
}

/* ── this phone ── */
export function ThisPhone() {
  const p = usePocket(), { view: v } = p, l = lineWords(v), at = whereAmI(window), stop = p.prefs.hardStop ?? (p.prefs.hardStop === null ? null : v.composer?.limits.hardStopUsd?.start), [asking, setAsking] = useState(false), [busy, setBusy] = useState(false), making = Object.values(v.works).some(w => !w.done);
  return <section className="view list" data-view="phone"><Top title="This iPhone" back={p.back} backTo="Brains" /><div className="scroll">
    <Row icon="phone" title={p.device.name} sub={`${l.pill}${v.line.state === 'ready' && v.line.resumed ? ` · ${v.line.resumed === 'delta' ? 'caught up where it left off' : 'has the whole picture'}` : ''}`} />
    <Row icon="key" title="Its own key" sub="Made here, and it cannot leave. Your Mac keeps the public half." />
    {!at.standalone ? <Row icon="warn" tone="warn" title="This is a browser page" sub="The Home Screen app has a key and storage of its own." /> : null}
    <Notices />
    <FaceBookings />
    <h2>Microphone</h2><p className="none">So that iOS stops asking each time: in Safari, on this Mac’s <b>ts.net</b> address, open Website Settings and set Microphone to Allow, once.</p>
    <h2>The app</h2><Row icon="redo" title="Reload app" sub={making ? 'What is being made goes on at your Mac; look for it in the Gallery' : `Takes the newest one from your Mac${APP_BUILD ? ` · now ${APP_BUILD.slice(0, 6)}` : ''}`} end={<Icon name="go" />} onClick={() => { p.say('Getting the newest one…'); void reloadApp(); }} />
    <h2>How she looks here</h2>
    <Choice label="Light" value={p.prefs.sky} options={[['auto', 'As iOS'], ['night', 'Night'], ['day', 'Day']]} onPick={sky => p.setPrefs({ sky })} />
    <Switch label="Calm" sub="No bounce, no shimmer. Reduce Motion in iOS goes further" on={p.prefs.calm} onPress={() => p.setPrefs({ calm: !p.prefs.calm })} />
    <Switch label="Bloops" sub={p.prefs.calm ? 'Calm keeps them quiet' : 'The composer’s drops of water. Your music goes on'} on={p.prefs.bloops && !p.prefs.calm} disabled={p.prefs.calm} onPress={() => p.setPrefs({ bloops: !p.prefs.bloops })} />
    <FirstLight />
    <h2>What one send may cost</h2>
    <Switch label="Hard Stop" sub={stop === null ? 'Off. Only this iPhone’s daily limit holds' : stop === undefined ? 'On, at the amount LocAI starts with' : `Nothing over ${money(stop)} leaves this phone. Set the amount in the composer, by the price`} on={stop !== null} onPress={() => p.setPrefs({ hardStop: stop === null ? v.composer?.limits.hardStopUsd?.start ?? 1 : null })} />
    <h2>Checks</h2><Row icon="gauge" title="Phone checks (5 hardware tests)" sub="What this iPhone really lets a Home Screen app do" end={<Icon name="go" />} onClick={() => p.go('checks')} />
    <h2>Your Ask TAI Shortcut</h2><Row icon="note" title="The older page" sub="The Shortcut is paired and read there, in Safari: add /remote/legacy to your Mac’s address." />
    <h2>Leave</h2>
    {asking ? <><p className="none">This deletes this phone’s key and removes it from your Mac. To come back you pair again.</p><HoldToConfirm confirm="Unpair and wipe" busy={busy} onConfirm={() => { setBusy(true); void p.unpair(); }}>{busy ? 'Wiping…' : 'Hold to unpair and wipe'}</HoldToConfirm><button type="button" className="quiet" onClick={() => setAsking(false)}>Keep it</button></> : <button type="button" className="act alt" onClick={() => setAsking(true)}>Unpair and wipe</button>}
  </div></section>;
}

/* ── the five checks ── */
const ABOUT = ['Three seconds of sound to your Mac and back. Say something. Nothing you say becomes a message.', 'Makes a passkey for this address with Face ID, and uses it once. It opens nothing.', 'Watches the line while you turn Wi-Fi off and on. Up to two minutes.', 'Opens a harmless page the way a finished result will be, and tries every way out of it.', 'Asks to show notices, and shows one from this phone.'];
export function Checks() {
  const p = usePocket(), { view: v } = p, [results, setResults] = useState<Array<CheckResult | null>>([null, null, null, null, null]), [running, setRunning] = useState<number | null>(null), [step, setStep] = useState(''), [now, setNow] = useState<LineNow | null>(null), [level, setLevel] = useState(0), [frame, setFrame] = useState<string | null>(null), [text, setText] = useState<string | null>(null), stop = useRef<AbortController | null>(null), page = useRef<HTMLIFrameElement>(null), sealed = useRef<((r: SealedReport, over: boolean) => void) | null>(null);
  useEffect(() => { const on = (e: MessageEvent) => { const m = e.data as { tia?: string; results?: SealedReport; done?: boolean } | null; if (m?.tia === 'sealed-preview' && e.source === page.current?.contentWindow && m.results) sealed.current?.(m.results, m.done === true); }; window.addEventListener('message', on); return () => { window.removeEventListener('message', on); stop.current?.abort(); }; }, []);
  async function sealedCheck(): Promise<CheckResult> {
    const a = await p.link.send('file.open', { check: 'sealed-preview' }), url = a.result?.url;
    if (!a.ok || typeof url !== 'string') return { verdict: 'fail', line: a.reason ?? 'Your Mac gave no page.', facts: [] };
    let got: SealedReport = {};
    return new Promise(done => { const over = (r: SealedReport, whole: boolean) => { clearTimeout(t); sealed.current = null; setFrame(null); done(judgeSealed(r, whole)); }, t = setTimeout(() => over(got, false), 15_000); sealed.current = (r, whole) => { got = r; if (whole) over(r, true); }; setFrame(url); });
  }
  async function run(i: number, take = false) {
    setRunning(i); setStep(''); setNow(null); setLevel(0); const ac = stop.current = new AbortController(); let r: CheckResult;
    try {
      r = i === 0 ? await checkMicrophone({ link: p.link as never, floor: () => p.link.view().floor.holder, sound: p.makeSound, take, signal: ac.signal, onLevel: setLevel, bind: p.borrowVoice }) : i === 1 ? await checkPasskey() : i === 2 ? await checkLine({ link: p.link, view: () => p.link.view(), signal: ac.signal, onStep: setStep, onNow: setNow }) : i === 3 ? await sealedCheck() : await checkNotices();
    } catch (e) { r = { verdict: 'fail', line: `The check itself failed: ${String((e as Error)?.message ?? e).slice(0, 200)}`, facts: [] }; }
    setRunning(null); setResults(x => x.map((y, k) => (k === i ? r : y)));
  }
  const at = whereAmI(window), done = results.filter(Boolean).length;
  const report = () => reportText(results, [['Opened from', at.standalone ? 'the Home Screen' : 'a browser'], ['Browser', navigator.userAgent], ['Screen', `${window.innerWidth} by ${window.innerHeight} of ${screen.width} by ${screen.height}, drawn ${document.getElementById('tia')?.clientHeight ?? 0} high`], ['LocAI on the Mac', v.home ?? 'not connected']]);
  return <section className="view list" data-view="checks"><Top title="Phone checks" back={p.back} backTo="This iPhone" /><div className="scroll">
    <p className="none">Five things only this iPhone can answer. Run each once, then copy the results.</p>
    {CHECK_NAMES.map((n, i) => { const r = results[i]; return <div key={n} className={`check ${r?.verdict ?? ''}`} role="group" aria-label={`Check ${i + 1}: ${n}`}>
      <div className="check-head"><span className="num" aria-hidden="true">{i + 1}</span><b>{n}</b>{r ? <span className={`verdict ${r.verdict}`}>{{ pass: 'Pass', fail: 'Fail', unknown: 'Not sure' }[r.verdict]}</span> : null}</div>
      <p className={running === i && step ? 'do' : ''} role={running === i && step ? 'status' : undefined}>{running === i && step ? step : r ? r.line : ABOUT[i]}</p>
      {running === 2 && i === 2 && now ? <p className={`live ${now.up ? '' : 'down'}`} data-line-now><i className="dot" aria-hidden="true" />{lineNowWords(now)}</p> : null}
      {running === 0 && i === 0 ? <i className="meter" style={{ '--p': Math.min(1, level * 6) } as React.CSSProperties} aria-hidden="true" /> : null}
      {i === 3 && frame ? <iframe ref={page} title="Sealed preview check" sandbox="allow-scripts allow-forms" src={frame} /> : null}
      {r?.facts.length ? <dl className="facts">{r.facts.map(([k, x]) => <div key={k}><dt>{k}</dt><dd>{x}</dd></div>)}</dl> : null}
      <button type="button" className="pill" disabled={running !== null && !(running === 2 && i === 2)} onClick={() => (running === 2 && i === 2 ? stop.current?.abort() : void run(i, r?.next === 'take'))}>{running === i ? (i === 2 ? 'Stop watching' : 'Running…') : r?.next === 'take' ? 'Run it here instead' : r ? 'Run once more' : 'Run'}</button>
    </div>; })}
    <button type="button" className="act" disabled={!done} onClick={async () => { const t = report(); setText(t); try { await navigator.clipboard.writeText(t); p.say('Copied. Paste it to Claude.'); } catch { p.say('Not copied by itself: select the text below.'); } }}>Copy the results ({done} of 5)</button>
    {text ? <textarea className="report" readOnly value={text} rows={10} aria-label="The results as text" onFocus={e => e.currentTarget.select()} /> : null}
  </div></section>;
}
export { Hers };
