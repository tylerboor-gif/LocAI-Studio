// ── pocket/screens.tsx (v6.8.8.14 session 1, Gate B1) — Now, Thread, Talk, Today and one yes ──
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { usePocket, lineWords, part, type Pocket } from './app';
import { answerTo, detailKey, fromWords, liveReply, workWords, type PocketTurn } from './state';
import { DetailCard, WaitingDetail } from './detail';
import { clock, Hers, HoldToConfirm, Icon, Row, Sure, Top, when, type IconName } from './parts';
import type { LinkApproval } from '../utils/tai/link/protocol';
import { askFace, noPasskeys, passkeyState, type FaceReady, type PasskeyState } from './passkey';
import { cardKey, cardOfJob, waitsForHim } from './review';
import { BUCKET_HEAD, decisionsOf, type Decision } from '../utils/tai/standing/todayTruth';

/** What waits for his decision: the cards he may answer here, and what only points at a place on the Mac. v6.9 S1 (Gate B): counted by the file Today on his Mac
 *  counts with (standing/todayTruth.ts), from the same list, so the two numbers are one. `finished`: Hub jobs that ended with nothing to judge; they are not in it. */
export const waitingFor = (v: Pocket['view']) => { const asked = new Set(v.approvals.filter(a => a.tier === 'booking').map(a => a.needId));   // v6.9 s5: a booking whose step can be answered here is one thing, not two
  const { decisions, finished } = decisionsOf(v.needs.filter(n => !asked.has(n.id)), v.approvals.map(a => ({ id: a.requestId, at: a.at }))), elsewhere = decisions.filter(d => !d.cardId); return { cards: v.approvals, elsewhere, finished, count: decisions.length }; };
/** A thing of the Hub's that can be looked at here: the result it points at. */
const resultOf = (v: Pocket['view'], d: Decision | undefined) => (d?.needs.some(n => n.kind === 'hub-finished') ? cardOfJob(v.reviews, d.target.id) : null);
const titleOf = (a: LinkApproval) => a.shown.split('\n')[0] || 'Something of hers';
const TIER: Record<string, IconName> = { spend: 'cash', send: 'share', delete: 'warn' };

/** v6.9 s7 (0.2): the booking this decision is about waits for a detail he can give here. */
const detailOf = (v: Pocket['view'], d: Decision | undefined) => d?.needs.map(n => v.details.find(x => n.id === `booking:${x.bookingId}`)).find(Boolean) ?? null;
/** v6.9 s7 (B2): what she is doing, where he would look for it. */
function Work({ className = '' }: { className?: string }) { const { view } = usePocket(), w = view.line.state === 'ready' ? workWords(view) : null; return w ? <p className={`work ${className}`} role="status"><i aria-hidden="true" /><b>{w.head}</b>{w.line ? <span>{w.line}</span> : null}</p> : null; }

const COUNT = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];

/* ── Now ── */
export function Now() {
  const p = usePocket(), { view: v, go } = p, l = lineWords(v), w = waitingFor(v), ready = v.line.state === 'ready', hello = part(), first = w.cards[0], other = w.elsewhere[0], made = resultOf(v, other), asksDetail = detailOf(v, other), drag = useRef<{ x: number; y: number } | null>(null), main = useRef<HTMLDivElement>(null), [tall, setTall] = useState(false);
  // With large text the words can be more than the room above her: then they scroll, and a swipe there is a scroll.
  useLayoutEffect(() => { const e = main.current; if (!e) return; const look = () => setTall(e.scrollHeight > e.clientHeight + 1); look(); if (typeof ResizeObserver === 'undefined') return; const r = new ResizeObserver(look); r.observe(e); for (const c of e.children) r.observe(c); return () => r.disconnect(); });
  const next = v.today.find(x => x.kind !== 'idea' && x.kind !== 'suggestion'), busyMac = ready && v.floor.holder === 'mac' && ['listening', 'transcribing'].includes(v.visual);
  const line = !ready ? (l.tone === 'shut' ? 'I can’t reach home from here, boss.' : v.home ? 'One moment. I’m finding home again.' : 'One moment. I’m finding home.') : w.count === 1 ? `${hello}, boss. One thing needs your decision.` : w.count > 1 ? `${hello}, boss. ${COUNT[w.count] ?? w.count} things need your decision.` : liveReply(v) ? 'I’m in the middle of an answer.' : `${hello}, boss.`;
  return <section className="view now" data-view="now" onPointerDown={e => { drag.current = { x: e.clientX, y: e.clientY }; }} onPointerUp={e => { const d = drag.current; drag.current = null; if (!d) return; const dy = e.clientY - d.y, dx = e.clientX - d.x; if (Math.abs(dy) > 70 && Math.abs(dx) < 60) go(dy > 0 ? 'today' : 'thread'); else if (Math.abs(dx) > 80 && Math.abs(dy) < 60) go(dx > 0 ? 'generate' : 'interact'); }}>
    <div className="bar"><button type="button" className="pill" onClick={() => go('today')}>Today{w.count ? <span className="n" aria-label={`${w.count} ${w.count === 1 ? 'needs' : 'need'} your decision`}>{w.count}</span> : null}</button>
      <button type="button" className={`pill line ${l.tone}`} onClick={() => go('brains')} aria-label={`${l.pill}. Brains and settings`}><i className="dot" aria-hidden="true" /><span>{l.pill}</span></button></div>
    <h1 className="sr">TIA</h1><div className={`now-main ${tall ? 'tall' : ''}`} ref={main}><Hers className="hello">{p.welcome ? p.welcome.words.map((x, i) => <span key={i} className={i < p.welcome!.said ? 'in' : ''}>{x}</span>) : line}</Hers>
    {ready && !p.welcome ? <Work /> : null}
    {l.why ? <p className="why" role="status">{l.why}{l.removed ? <button type="button" className="pill" onClick={() => go('phone')}>This iPhone</button> : null}</p> : null}
    {ready && first ? <button type="button" className="need" onClick={() => go('yes', first.requestId)}><b>{titleOf(first)}</b><span>{first.macOnly ? 'Look at it here, answer it on your Mac' : 'Look, then say yes or no'}</span><Icon name="go" /></button>
      : ready && other ? <button type="button" className="need" onClick={() => { if (made) go('review', cardKey(made)); else go('today'); }}><b>{other.line}</b><span>{made ? 'Look at it here' : asksDetail ? 'Give it to her here' : 'Open it on your Mac'}</span><Icon name="go" /></button> : null}
    {ready ? <p className="after">{next ? `${next.kind === 'yours' ? 'On your list' : next.kind === 'hers' ? 'On mine' : 'Noted'}: ${next.line}` : busyMac ? 'Your Mac is listening to you now.' : v.errands.length ? `I’m on: ${v.errands[0]!.line}` : ''}</p> : null}</div>
    <button type="button" className="side l" onClick={() => go('generate')}><i aria-hidden="true" />Generate</button><button type="button" className="side r" onClick={() => go('interact')}>Interact<i aria-hidden="true" /></button>
    <div className="limb">
      <div className="duo"><button type="button" className="round" onClick={() => go('thread')} aria-label="Type to TIA"><Icon name="keys" /></button></div>
      <button type="button" className="talkto" disabled={!ready} onClick={() => { go('talk'); void p.talk.start(); }}><b>{ready ? 'Tap to talk' : 'Not connected'}</b><small>{ready ? 'your Mac hears you through this phone' : l.tone === 'shut' ? 'the line is shut' : 'the line comes back by itself'}</small></button>
      <div className="duo"><button type="button" className="round" onClick={() => go('show')} aria-label="Show TIA something with the camera"><Icon name="cam" /></button><button type="button" className="round" onClick={() => go('brains')} aria-label="Brains, abilities and this iPhone"><Icon name="brain" /></button></div>
    </div>
  </section>;
}

/* ── Thread ── */
const GAP = 30 * 60_000;
function Mine({ t, me }: { t: PocketTurn; me: string | null }) { const f = fromWords(t, me); return <div className="turn mine"><p className="me">{t.text}</p><span className="src"><Icon name={f.place} />{f.words}</span></div>; }
function Reply({ t }: { t: PocketTurn }) {
  const [open, setOpen] = useState(false);
  return <div className="turn"><div className="her">{t.text ? t.text.split(/\n{2,}/).map((x, i) => <p key={i}>{x}</p>) : t.done ? null : <p className="soft">…</p>}</div>
    {t.thought ? <button type="button" className="thought" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide what she thought' : 'What she thought'}</button> : null}{open && t.thought ? <p className="thinking">{t.thought}</p> : null}
    <span className="src">{t.cancelled ? 'Stopped' : !t.done ? (t.text ? 'Still writing' : 'Thinking') : null}{(t.cancelled || !t.done) && t.label ? ' · ' : null}{t.label ?? null}{typeof t.spentUsd === 'number' && t.spentUsd > 0 ? ` · $${t.spentUsd.toFixed(t.spentUsd < 0.01 ? 4 : 2)}` : null}</span></div>;
}
export function Thread() {
  const p = usePocket(), { view: v } = p, [text, setText] = useState(''), box = useRef<HTMLTextAreaElement>(null), list = useRef<HTMLDivElement>(null), stuck = useRef(true), live = liveReply(v), l = lineWords(v), ready = v.line.state === 'ready';
  const rows = useMemo(() => v.turns.map((t, i) => ({ t, gap: !i || t.at - v.turns[i - 1]!.at > GAP })), [v.turns]), last = v.turns.at(-1);
  useLayoutEffect(() => { const e = list.current; if (e && stuck.current) e.scrollTop = e.scrollHeight; }, [rows.length, last?.text, last?.thought, v.sending]);
  useLayoutEffect(() => { const e = box.current; if (!e) return; e.style.height = 'auto'; e.style.height = `${Math.min(e.scrollHeight, 160)}px`; }, [text]);
  useEffect(() => { box.current?.focus({ preventScroll: true }); }, [p.dictate]);
  const send = () => { const t = text.trim(); if (!t || !ready) return; setText(''); p.setDictate(null); stuck.current = true; p.body?.ripple(); void p.link.say(t); };
  const stopIt = async () => { const waiting = v.sending.find(m => m.state === 'sent'), a = live?.responseId ? await p.link.stopReply(live.responseId) : waiting ? await (waiting.asked ? p.link.stopAsked(waiting.asked) : p.link.send('stop', { say: waiting.id })) : null; if (a && !a.ok) p.say(a.reason ?? 'That could not be stopped.'); };
  const stopping = !!live || v.sending.some(m => m.state === 'sent');
  return <section className="view thread" data-view="thread"><Top title="Your conversation with TIA" big={false} back={p.back} end={<span className={`pill quiet-pill line ${l.tone}`}><i className="dot" aria-hidden="true" /><span>{l.pill}</span></span>} />
    <div className="msgs" ref={list} role="log" aria-label="Conversation" aria-live="off" onScroll={e => { const x = e.currentTarget; stuck.current = x.scrollHeight - x.scrollTop - x.clientHeight < 60; }}>
      {!rows.length && !v.sending.length ? <Hers className="empty">{ready ? 'Nothing said yet today. What’s on your mind?' : 'Your conversation is on your Mac. It’s here again when the line is.'}</Hers> : null}
      {rows.map(({ t, gap }) => <div key={t.id}>{gap ? <span className="when">{when(t.at)}</span> : null}{t.role === 'user' ? <Mine t={t} me={v.device} /> : <Reply t={t} />}</div>)}
      {v.sending.map(m => <div key={m.id} className="turn mine"><p className={`me ${m.state}`}>{m.text}</p><span className="src">{m.state === 'failed' ? <><Icon name="warn" />{m.why ?? 'It did not arrive.'}</> : m.state === 'sent' ? <><Icon name="phone" />With your Mac</> : <><Icon name="wait" />{ready ? 'Sending' : 'Waits for the line'}</>}</span>
        {m.state === 'failed' ? <span className="again"><button type="button" className="pill" onClick={() => { p.link.drop(m.id); void p.link.say(m.text); }} disabled={!ready}>Send again</button><button type="button" className="pill" onClick={() => p.link.drop(m.id)}>Leave it</button></span> : null}</div>)}
    </div>
    <p className="sr" role="status">{live ? '' : last?.role === 'assistant' && last.done ? `TIA: ${last.text}` : ''}</p>
    {p.dictate ? <p className="dictate" role="alert"><Icon name="mic" /><span>{p.dictate} You can dictate instead: tap the microphone on the keyboard.</span></p> : null}
    {!ready && l.why ? <p className="dictate"><Icon name="warn" /><span>{l.why}</span></p> : null}
    <WaitingDetail /><Work className="by" />
    <form className="compose" onSubmit={e => { e.preventDefault(); send(); }}>
      <textarea ref={box} rows={1} value={text} maxLength={4000} placeholder={ready ? 'Message TIA' : 'Not connected'} aria-label="Message TIA" enterKeyHint="send" onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
      {stopping && !text.trim() ? <button type="button" className="send stop" onClick={() => void stopIt()} aria-label="Stop this reply"><Icon name="stop" /></button> : <button type="submit" className="send" disabled={!text.trim() || !ready} aria-label="Send"><Icon name="up" /></button>}
    </form>
  </section>;
}

/* ── Talk ── */
export function TalkScreen() {
  const p = usePocket(), { talking: t, view: v } = p, i = v.turns.findIndex(x => x.asked && x.asked === t.asked), reply = answerTo(v.turns, i), cap = useRef<HTMLDivElement>(null);
  const asked = t.asked ? (v.turns[i]?.text ?? v.sending.find(m => m.asked === t.asked)?.text ?? '') : '', lastReply = !t.asked ? [...v.turns].reverse().find(x => x.role === 'assistant' && x.done && v.turns[v.turns.indexOf(x) - 1]?.asked) : undefined;
  // Her words and his are followed to their end; a detail that waits stands over them, and comes into view as it is asked and again when she has said it. Never while he types in it.
  const card = v.details.find(x => !p.away.includes(detailKey(x))), asks = card ? detailKey(card) : null, said = !!reply?.done;
  useLayoutEffect(() => { const e = cap.current; if (e && !e.contains(document.activeElement)) e.scrollTop = e.scrollHeight; }, [reply?.text, t.hearing]);
  useLayoutEffect(() => { const e = cap.current; if (e && asks && !e.contains(document.activeElement)) e.scrollTop = 0; }, [asks, said]);
  const work = workWords(v), [state, sub] = t.muted && !(work && t.phase === 'thinking') ? ['Muted', 'the microphone is shut'] : { off: ['Not listening', 'tap to talk'], asking: ['Asking your Mac', 'the microphone is still shut'], busy: ['Your Mac is listening', 'the microphone here is shut'], listening: ['Listening', `${v.device ?? 'this iPhone'} is her ears`], thinking: work?.line ? [work.head, work.line] : ['Thinking', reply?.label ?? 'on your Mac'], speaking: ['Speaking', 'her own voice, from your Mac'], ending: ['Ending', ''], blocked: ['Not listening', 'the microphone is shut'], lost: ['Not listening', 'the microphone is shut'] }[t.phase];
  const idle = ['off', 'blocked', 'lost', 'busy'].includes(t.phase);
  const end = () => { void p.talk.end(); p.go('now'); };
  return <section className="view talk" data-view="talk" data-phase={t.phase}>
    <div className="bar"><button type="button" className="pill" onClick={end} aria-label="Back, and stop listening"><Icon name="down" />TIA</button><div className={`mid ${work && t.phase === 'thinking' ? 'busy' : ''}`} role="status"><b>{state}</b><span>{sub}</span></div><button type="button" className="pill" onClick={() => { void p.talk.end(); p.go('thread'); }} aria-label="Type instead"><Icon name="keys" /></button></div>
    <h1 className="sr">Talk to TIA</h1>
    {t.phase === 'speaking' || t.phase === 'thinking' ? <button type="button" className="herself" onClick={() => p.talk.cut()} aria-label="Stop her and speak"><span>{t.phase === 'speaking' ? 'Tap her to cut in' : ''}</span></button> : null}
    <div className="cap" ref={cap}>
      {t.phase === 'busy' && t.busy ? <div className="ask"><Hers>{{ mac: `Your Mac is listening through ${t.busy.input}.`, ambient: `Your Mac is listening through ${t.busy.input}.`, minutes: 'I’m taking minutes at your Mac.', phone: `${t.busy.owner} is talking to me.` }[t.busy.kind]}</Hers><p>{{ mac: `${t.busy.why} Talk here instead? Its microphone rests while you do, and it has it back when you are done.`, ambient: `${t.busy.why} Talk here instead? Its microphone rests while you do, and it has it back when you are done.`, minutes: 'I can’t listen here until they are done.', phone: 'Only one phone at a time can be my ears.' }[t.busy.kind]}</p>{t.busy.kind === 'mac' || t.busy.kind === 'ambient' ? <button type="button" className="act" onClick={() => void p.talk.start({ take: true })}><Icon name="mic" />Talk here instead</button> : null}</div> : null}
      {t.why ? <div className="ask"><p role="alert">{t.why}</p><button type="button" className="act" onClick={() => void p.talk.start()}><Icon name="mic" />Try again</button>{t.mic ? <button type="button" className="quiet" onClick={() => { p.setDictate(t.why); p.go('thread'); }}>Dictate with the keyboard</button> : null}</div> : null}
      <WaitingDetail />
      {asked ? <p className="you">{asked}</p> : null}{t.hearing ? <p className="you now-hearing">{t.hearing}</p> : null}
      {reply?.text ? <Hers>{reply.text}</Hers> : !asked && !t.hearing && t.phase === 'listening' ? <p className="you">{lastReply ? 'Go on.' : 'I’m listening.'}</p> : null}
      {t.silent ? <p className="fine left">{t.silent}</p> : null}
      {t.phase === 'listening' && work?.line ? <Work /> : null /* she works on something from before, and hears him meanwhile */}
    </div>
    <div className="ctl">
      {idle ? null : <div className="lab"><button type="button" className={`round ${t.muted ? 'sel' : ''}`} aria-pressed={t.muted} aria-label={t.muted ? 'Unmute: open the microphone' : 'Mute: shut the microphone'} onClick={() => void p.talk.mute(!t.muted)}><Icon name={t.muted ? 'micOff' : 'mic'} /></button><span aria-hidden="true">{t.muted ? 'Unmute' : 'Mute'}</span></div>}
      <div className="lab"><button type="button" className="round hang" onClick={end} aria-label="End the conversation"><Icon name="x" /></button><span aria-hidden="true">End</span></div>
    </div>
  </section>;
}

/* ── Today and what she keeps ── */
const NEED_ICON: Record<string, IconName> = { hub: 'brain', trigger: 'wait', booking: 'cash', errand: 'mac', approval: 'shield' };
/** The parts of his list that are his or hers to think about, under the names the Mac uses. More of them than are listed is said. */
const PARTS = [['yours', 'yours', 'person'], ['suggestion', 'suggestions', 'note'], ['idea', 'ideas', 'brain']] as const;
export function Today() {
  const p = usePocket(), { view: v } = p, w = waitingFor(v), ready = v.line.state === 'ready', [closing, setClosing] = useState<string | null>(null), [busy, setBusy] = useState<string | null>(null), [undone, setUndone] = useState<Record<string, string>>({});
  const act = async (id: string, f: () => Promise<{ ok: boolean; reason?: string }>, done?: string) => { setBusy(id); const a = await f(); setBusy(null); if (!a.ok) p.say(a.reason ?? 'Your Mac did not do that.'); else if (done) setUndone(x => ({ ...x, [id]: done })); };
  // An errand that waits for him stands with his decisions, whole; the rest is what she is doing. Each once.
  const errand = (e: Pocket['view']['errands'][number]) => closing === e.id ? <Sure key={e.id} ask={`Stop this: “${e.line}”?`} yes="Stop it" onYes={() => { setClosing(null); void act(e.id, () => p.link.send('errand.close', { errandId: e.id })); }} onNo={() => setClosing(null)} /> : <Row key={e.id} icon="mac" title={e.line} sub={e.state ? e.state.charAt(0).toUpperCase() + e.state.slice(1).replace(/-/g, ' ') : undefined} end={<button type="button" className="undo" disabled={busy === e.id || !ready} onClick={() => setClosing(e.id)}>Stop</button>} />, asks = new Set(w.elsewhere.map(d => d.id)), hers = v.errands.filter(e => !asks.has(`errand:${e.id}`));
  const mine = v.today.filter(x => x.kind === 'hers'), noted = v.today.filter(x => !['yours', 'hers', 'suggestion', 'idea'].includes(x.kind));
  const waits = v.reviews.filter(waitsForHim).length, s = v.sleep, notices = [...v.notices].reverse().slice(0, 6);
  return <section className="view list" data-view="today"><Top title="Today" back={p.back} /><div className="scroll">
    {!ready ? <p className="why">{v.home ? 'This is how it stood when the line broke.' : 'Your day is on your Mac. It’s here when the line is.'}</p> : null}
    {w.count || v.details.length ? <><h2>{BUCKET_HEAD.decisions}</h2>{v.details.map(d => <DetailCard key={`${d.bookingId}|${d.at}`} d={d} />)}{w.cards.map(a => <Row key={a.requestId} icon={TIER[a.tier] ?? 'shield'} tone="warn" title={titleOf(a)} sub={a.macOnly ? 'Answered on your Mac' : 'You can say yes here'} end={<Icon name="go" />} onClick={() => p.go('yes', a.requestId)} />)}{w.elsewhere.filter(n => !ready || !detailOf(v, n)).map(n => { const c = resultOf(v, n), e = v.errands.find(x => `errand:${x.id}` === n.id); return e ? errand(e) : <Row key={n.id} icon={c ? 'check' : NEED_ICON[n.kind] ?? 'note'} tone="warn" title={n.line} sub={`${c ? 'Look at it here' : 'Open it on your Mac'} · since ${when(n.at)}`} end={c ? <Icon name="go" /> : null} onClick={c ? () => p.go('review', cardKey(c)) : undefined} />; })}</> : null}
    <h2>On your Mac</h2><Row icon="note" title="Files" sub="What is on your Shelf, to read here" end={<Icon name="go" />} onClick={() => p.go('files')} /><Row icon="check" title="Results" sub={waits ? `${waits} for you to judge` : 'What the Hub made'} end={<Icon name="go" />} onClick={() => p.go('reviews')} />
    <h2>What I’m doing</h2>{hers.length ? hers.map(errand) : <p className="none">Nothing on the go.</p>}
    {PARTS.map(([kind, bucket, icon]) => { const of = v.today.filter(x => x.kind === kind), all = Math.max(of.length, v.counts?.[bucket] ?? 0); return kind === 'suggestion' && !all ? null : <Fragment key={kind}><h2>{BUCKET_HEAD[bucket]}{all ? ` · ${all}` : ''}</h2>{of.map(x => <Row key={x.id} icon={icon} title={x.line} sub={x.at ? `Since ${when(x.at)}` : undefined} />)}{all > of.length ? <p className="none">{`And ${all - of.length} more on your Mac.`}</p> : !all ? <p className="none">Nothing open.</p> : null}</Fragment>; })}
    {mine.length ? <><h2>On my list</h2>{mine.map(x => <Row key={x.id} icon="check" title={x.line} sub={x.at ? `Since ${when(x.at)}` : undefined} />)}</> : null}
    {noted.length ? <><h2>What I noted</h2>{noted.map(x => <Row key={x.id} icon="note" title={x.line} sub={x.at ? when(x.at) : undefined} />)}</> : null}
    {notices.length ? <><h2>From TIA</h2>{notices.map(n => <Row key={n.id} icon="note" title={n.text} sub={when(n.at)} />)}</> : null}
    <h2>{BUCKET_HEAD.away}</h2>{w.finished.map(d => { const c = resultOf(v, d); return <Row key={d.id} icon="check" title={d.line} sub={`${c ? 'Look at it here' : 'Open it on your Mac'} · ${when(d.at)}`} end={c ? <Icon name="go" /> : null} onClick={c ? () => p.go('review', cardKey(c)) : undefined} />; })}
    {s?.at ? <><Hers>{`I last slept ${when(s.at)}${s.looked ? ` and went over ${s.looked.turns} ${s.looked.turns === 1 ? 'thing you said' : 'things you said'}` : ''}.`}</Hers>
      {s.changes.length ? s.changes.map(c => { const gone = c.undoneAt || undone[c.id]; return <Row key={c.id} icon="moon" tone={gone ? 'off' : undefined} title={c.text || c.reason} sub={gone ? 'Undone. She leaves it as it was.' : c.text ? c.reason : when(c.at)} end={gone ? null : <button type="button" className="undo" disabled={busy === c.id || !ready} onClick={() => void act(c.id, () => p.link.send('sleep.undo', { changeId: c.id }), 'undone')}>Undo</button>} />; }) : <p className="none">I changed nothing.</p>}</> : <p className="none">{s ? 'I have not slept yet.' : 'Your Mac has not said.'}</p>}
    {v.memory ? <p className="none">I keep {v.memory.count} memories, all on your Mac.</p> : null}
  </div></section>;
}

/* ── one yes ── */
/** v6.9 s5: his yes to a booking's step: a hold, then Face ID as the finger lifts. What Face ID needs is made ready while he holds; where Safari does not
 *  show it for that touch, or it was cancelled, the button under it asks again with a plain tap. */
function FaceYes({ it, busy, setBusy, done }: { it: LinkApproval; busy: boolean; setBusy: (b: boolean) => void; done: () => void }) {
  const p = usePocket(), [mine, setMine] = useState<PasskeyState | null>(null), [why, setWhy] = useState<string | null>(null), [tap, setTap] = useState(false), [can, setCan] = useState(false), face = useRef<FaceReady | null>(null), making = useRef(false);
  useEffect(() => { let on = true; void passkeyState(p.link).then(x => { if (on) setMine(x); }, e => { if (on) setWhy((e as Error).message); }); return () => { on = false; }; }, [p.link]);
  const start = () => { if (making.current || (face.current && face.current.until - Date.now() > 20_000)) return; making.current = true; face.current = null; setCan(false); void p.link.prepareFace(it).then(r => { making.current = false; if (r.ok) { face.current = r.face; setCan(true); } else setWhy(r.ack.reason ?? 'Your Mac did not make that ready.'); }); };
  const confirm = () => {
    const f = face.current; if (!f) { setTap(true); start(); return; }   // his Mac was slower than the hold
    setBusy(true); setWhy(null);
    void askFace(f).then(async a => { face.current = null; setCan(false); const r = await p.link.approveWithFace(f, a); setBusy(false); if (r.ok) { done(); return; } setTap(true); if (r.code !== 'already-settled' && r.code !== 'gone') { setWhy(r.reason ?? 'Your Mac did not take that. Nothing was pressed.'); start(); } }, e => { setBusy(false); setTap(true); setWhy((e as Error).message); start(); });
  };
  const cannot = noPasskeys();
  if (cannot) return <p className="onmac"><Icon name="mac" /><span><b>Answer it on your Mac.</b> {cannot}</span></p>;
  if (mine && mine.state !== 'on') return <><p className="onmac"><Icon name="mac" /><span><b>Answer it on your Mac,</b> or {mine.state === 'waiting' ? 'say yes there to Face ID on this iPhone first.' : 'turn on Face ID for bookings here first.'}</span></p><button type="button" className="act alt" onClick={() => p.go('phone')}>Open This iPhone</button></>;
  return <>{why ? <p className="error" role="alert"><span>{why}</span></p> : null}
    <HoldToConfirm lift confirm="Confirm with Face ID" busy={busy || !mine} onStart={start} onHold={n => p.body?.level(n * 0.8)} onConfirm={confirm}>{busy ? 'Asking…' : 'Hold, then Face ID'}</HoldToConfirm>
    {tap ? <button type="button" className="act alt" data-face-tap disabled={busy || !can} onClick={confirm}>Confirm with Face ID</button> : null}
    <small className="fine">iOS asks with Face ID, or with your passcode if Face ID does not work. Until it says yes, nothing is pressed.</small></>;
}
/** Each thing asked has a sheet of its own: what was said to one is never shown for the next. */
export function Yes() { return <OneYes key={usePocket().about ?? ''} />; }
function OneYes() {
  const p = usePocket(), { view: v } = p, a = v.approvals.find(x => x.requestId === p.about) ?? null, [it, keep] = useState<LinkApproval | null>(a), [busy, setBusy] = useState(false), [why, setWhy] = useState<string | null>(null), [said, setSaid] = useState<'yes' | 'no' | null>(null);
  if (a && a !== it) keep(a);   // what he was reading stays on the screen when it ends
  const end = it ? v.settled[it.requestId] : null, ready = v.line.state === 'ready';
  // v6.9 s5: a booking's step: how it went, and the next one when it waits for him too.
  if (it?.tier === 'booking' && !a && !busy && (said === 'yes' || end?.line)) { const next = v.approvals.find(x => x.tier === 'booking' && x.needId === it.needId); return <section className="view yes" data-view="yes"><Top title={end?.line ? 'Your booking' : 'One moment'} big={false} back={p.back} backTo={p.backTo} /><div className="sheet" role="status"><Hers>{end?.line ?? 'Your Mac has your yes. I’m doing it now.'}</Hers>{next ? <button type="button" className="act" onClick={() => p.go('yes', next.requestId)}>Look at it</button> : <button type="button" className="act" onClick={p.back}>{end?.line ? 'Good' : 'Go back; it goes on'}</button>}</div></section>; }
  if (!it || (!a && !busy)) return <section className="view yes" data-view="yes"><Top title="Already handled" big={false} back={p.back} backTo={p.backTo} /><div className="sheet"><Hers>{said === 'yes' && end?.outcome === 'approved' ? 'Done. Thank you, boss.' : said === 'no' ? 'All right, I won’t.' : 'That’s already handled.'}</Hers><p>{end ? { approved: `It was approved${end.by ? ` by ${end.by}` : ''}.`, declined: `It was declined${end.by ? ` by ${end.by}` : ''}.`, expired: 'It waited too long, so it was not done.', gone: 'It is no longer waiting.' }[end.outcome] ?? '' : 'It is no longer waiting for you.'}</p><button type="button" className="act" onClick={p.back}>Good</button></div></section>;
  const [head, ...rest] = it.shown.split('\n'), kind = { send: 'sends something', delete: 'deletes something', spend: 'spends money' }[it.tier as string] ?? 'is not on this phone’s list';
  const answer = async (yes: boolean) => { setBusy(true); setWhy(null); const r = yes ? await p.link.approve(it) : await p.link.decline(it.requestId); setBusy(false); if (r.ok) { setSaid(yes ? 'yes' : 'no'); p.body?.ripple(); } else if (r.code !== 'already-settled' && r.code !== 'gone') setWhy(r.reason ?? 'Your Mac did not take that.'); };
  return <section className="view yes" data-view="yes"><Top title="TIA needs your yes" big={false} back={p.back} backTo={p.backTo} /><div className="sheet">
    <Hers>{it.macOnly ? 'This one is for your Mac.' : 'Here’s exactly what I’d do.'}</Hers>
    <h2>{head}</h2>
    {rest.length ? <dl className="terms">{rest.map((l, i) => { const at = l.indexOf(': '), deep = /^\s/.test(l); return at > 0 ? <div key={i} className={deep ? 'deep' : ''}><dt>{l.slice(0, at).trim()}</dt><dd>{l.slice(at + 2)}</dd></div> : <div key={i}><dt>{l.trim()}</dt><dd /></div>; })}</dl> : null}
    {why ? <p className="error" role="alert"><span>{why}</span></p> : null}
    {it.tier === 'booking' ? <FaceYes key={it.requestId} it={it} busy={busy || !ready} setBusy={setBusy} done={() => { setSaid('yes'); p.body?.ripple(); }} /> : it.macOnly ? <p className="onmac"><Icon name="mac" /><span><b>Approve on your Mac.</b> It {kind}, and that is answered there.</span></p>
      : <HoldToConfirm confirm={`Yes: ${head}`} busy={busy || !ready} onHold={n => p.body?.level(n * 0.8)} onConfirm={() => void answer(true)}>{busy ? 'Asking your Mac…' : 'Hold to say yes'}</HoldToConfirm>}
    <button type="button" className="quiet" disabled={busy || !ready} onClick={() => void answer(false)}>{it.macOnly ? 'Say no from here' : 'No'}</button>
    <small className="fine">Asked {clock(it.at)}{it.from ? ` from ${it.from}` : ''}. It waits until {clock(it.expiresAt)}.</small>
  </div></section>;
}
