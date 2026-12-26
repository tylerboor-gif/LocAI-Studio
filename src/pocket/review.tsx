// ── pocket/review.tsx (v6.8.8.14 session 3, Gate A2) — what the Hub made, for him to look at and judge ──
//
// The cards are Mission Control's own (hubReviewCard.ts), told by LocAI's open window. An answer names the revision and the content he was shown; if the job has gone on meanwhile, the Mac
// refuses it and he is shown the new one first. A finished page opens sealed: no network, no storage, nothing of this app within its reach (sealed-lockdown.mjs, check 4). Accepting code and rejecting
// anything stay at the Mac, and the screen says so where a button would stand.
import { useCallback, useEffect, useState } from 'react';
import { usePocket, type Pocket } from './app';
import { Hers, Icon, money, Row, Top, type IconName } from './parts';
import { Reader } from './reader';
import { Markdown } from './words';
import { shut } from './worlds';
import type { ReviewCard, ReviewKind, ReviewSettled } from '../utils/hubReviewCard';

export const cardKey = (c: Pick<ReviewCard, 'jobId' | 'artifactId'>): string => `${c.jobId}|${c.artifactId}`;
/** It waits for his word now. */
export const waitsForHim = (c: ReviewCard): boolean => c.actions.includes('accept');
/** The card of a Hub job that a need points at: the one that waits, else its first. */
export const cardOfJob = (cards: readonly ReviewCard[], jobId: string): ReviewCard | null => { const mine = cards.filter(c => c.jobId === jobId); return mine.find(waitsForHim) ?? mine[0] ?? null; };
const ICON: Record<ReviewKind, IconName> = { 'interactive-web': 'play', document: 'note', code: 'keys', answer: 'pen' }, KIND: Record<ReviewKind, string> = { 'interactive-web': 'Something to use', document: 'Files', code: 'Code', answer: 'An answer' };
/** How it ended, for one that is over. */
const ENDED: Record<ReviewSettled, string> = { accepted: 'Accepted', rejected: 'Rejected', finished: 'Finished', archived: 'Archived' };
export const checksLine = (c: Pick<ReviewCard, 'checks'>): string => (c.checks.of ? `${c.checks.passed} of ${c.checks.of} checks passed` : 'Not checked');
const Asleep = ({ p, said }: { p: Pick<Pocket, 'view'>; said?: boolean }) => { const s = shut(p); return s ? <div className={`banner ${s.tone}`} role="status"><Icon name={s.tone === 'shut' ? 'mac' : 'wait'} /><div><b>{s.title}</b><span>{said ? `${s.line} Nothing was changed.` : s.line}</span></div></div> : null; };

export function Reviews() {
  const p = usePocket(), cards = p.view.reviews, wait = cards.filter(waitsForHim), over = cards.filter(c => c.settled), rest = cards.filter(c => !waitsForHim(c) && !c.settled), ready = p.view.line.state === 'ready' && p.view.chrome.awake;
  const row = (c: ReviewCard) => <Row key={cardKey(c)} icon={ICON[c.kind]} tone={waitsForHim(c) ? 'warn' : undefined} title={c.title} sub={`${KIND[c.kind]} · ${checksLine(c)}`} end={<>{c.settled ? <span className={`ended ${c.settled}`}>{ENDED[c.settled]}</span> : null}<Icon name="go" /></>} onClick={() => p.go('review', cardKey(c))} />;
  return <section className="view list" data-view="reviews"><Top title="Results" back={p.back} backTo={p.backTo} /><div className="scroll"><Asleep p={p} />
    {wait.length ? <><h2>For you to judge</h2>{wait.map(row)}</> : p.view.reviewsTold || !ready ? <Hers>Nothing waits for your word, boss.</Hers> : <p className="none" role="status">Getting them from your Mac…</p>}
    {rest.length ? <><h2>Others</h2>{rest.map(row)}</> : null}
    {over.length ? <><h2>Finished on your Mac</h2>{over.map(row)}</> : null}
    {!cards.length && (p.view.reviewsTold || !ready) ? <p className="none">What the Hub finishes on your Mac is listed here.</p> : null}
  </div></section>;
}

/** A finished page, over the whole screen, in a frame that can do nothing but run itself. */
function Page({ card, onClose }: { card: ReviewCard; onClose: () => void }) {
  const p = usePocket(), [at, setAt] = useState<{ url?: string; why?: string } | null>(null), { link } = p;
  const load = useCallback(async () => { setAt(null); const a = await link.send('file.open', { run: { jobId: card.jobId, artifactId: card.artifactId, revision: card.revision, contentHash: card.contentHash } }); setAt(a.ok && typeof a.result?.url === 'string' ? { url: a.result.url } : { why: a.reason ?? 'Your Mac did not give it.' }); }, [link, card.jobId, card.artifactId, card.revision, card.contentHash]);
  useEffect(() => { void load(); }, [load]);
  return <section className="view fullpage" data-view="page"><div className="bar"><button type="button" className="pill" onClick={onClose}><Icon name="x" />Close</button><h1 className="mid"><b>{card.title}</b><span>Sealed: it reaches nothing</span></h1><button type="button" className="pill" onClick={() => void load()} aria-label="Start it again"><Icon name="redo" /></button></div>
    {at?.url ? <iframe key={at.url} title={card.title} sandbox="allow-scripts allow-forms" referrerPolicy="no-referrer" src={at.url} /> : <div className="body">{at?.why ? <p className="why" role="alert">{at.why}</p> : <p className="none" role="status">Getting it from your Mac…</p>}</div>}</section>;
}
function Body({ card, onRead, onOpen, off }: { card: ReviewCard; onRead: (name: string) => void; onOpen: () => void; off: boolean }) {
  const b = card.body;
  if (b.kind === 'interactive-web') return <button type="button" className="act alt" disabled={off} onClick={onOpen}><Icon name="play" />Try it here</button>;
  if (b.kind === 'document') return <>{b.files.map(f => <Row key={f.name} icon="note" title={f.name} sub="Look at it here" end={<Icon name="go" />} onClick={off ? undefined : () => onRead(f.name)} />)}</>;
  if (b.kind === 'answer') return <><div className="read"><Markdown text={b.text} /></div>{b.cut ? <p className="none">The rest of it is on your Mac.</p> : null}</>;
  return <><p className="none">{b.files.length} {b.files.length === 1 ? 'file' : 'files'} changed{b.added !== undefined || b.removed !== undefined ? <>: <span className="plus">+{b.added ?? 0}</span> <span className="minus">−{b.removed ?? 0}</span></> : null}{b.pullRequest ? `, pull request ${b.pullRequest}` : ''}. The lines themselves are read at your Mac.</p><ul className="names">{b.files.slice(0, 60).map(f => <li key={f}>{f}</li>)}{b.files.length > 60 ? <li>and {b.files.length - 60} more</li> : null}</ul></>;
}
export function Review() {
  const p = usePocket(), now = p.view.reviews.find(c => cardKey(c) === p.about) ?? null, [card, keep] = useState<ReviewCard | null>(now), [open, setOpen] = useState<{ page: true } | { file: string } | null>(null), [writing, setWriting] = useState(false), [note, setNote] = useState(''), [busy, setBusy] = useState<'accept' | 'revise' | null>(null), [why, setWhy] = useState<string | null>(null), [untouched, setUntouched] = useState(false), [done, setDone] = useState<'accept' | 'revise' | null>(null);
  if (!card) { if (now) keep(now); return <section className="view list" data-view="review"><Top title="Result" back={p.back} backTo={p.backTo} /><div className="scroll"><Hers>That result isn’t here any more, boss.</Hers><p className="none">It was judged, or its job went away. Look in the Hub on your Mac.</p></div></section>; }
  /** The job went on while he was reading: what he sees is not what he would judge. */
  const moved = !done && (!now || now.revision !== card.revision || now.contentHash !== card.contentHash), off = !!shut(p) || busy !== null, cut = card.body.kind === 'answer' && !!card.body.cut, may = (a: 'accept' | 'revise') => !done && !moved && (now ?? card).actions.includes(a), here = may('accept') && card.kind !== 'code' && !cut, ended = (now ?? card).settled;
  const answer = async (action: 'accept' | 'revise') => {
    setBusy(action); setWhy(null); const a = await p.link.send('verdict', { jobId: card.jobId, artifactId: card.artifactId, revision: card.revision, contentHash: card.contentHash, action, ...(action === 'revise' ? { note: note.trim() } : {}) }); setBusy(null);
    if (a.ok) { setDone(action); setWriting(false); p.body?.ripple(); } else { setUntouched(a.code === 'tab-not-awake'); setWhy(`${a.reason ?? 'Your Mac did not take that.'}${a.code === 'failed' || a.code === 'interrupted' ? ' Look on your Mac whether it was taken.' : ''}`); }
  };
  if (open) return 'page' in open ? <Page card={card} onClose={() => setOpen(null)} /> : <Reader name={open.file.split('/').pop()!} about={card.title} backTo="Result" onClose={() => setOpen(null)} open={() => p.link.send('file.open', { run: { jobId: card.jobId, artifactId: card.artifactId, revision: card.revision, contentHash: card.contentHash, file: open.file } })} />;
  const spent = `${money(card.spentUsd)}${card.spendOpen ? ', and a part whose price is not settled' : ''}`;
  return <section className="view list review" data-view="review" data-kind={card.kind}><Top title={card.title} back={p.back} backTo={p.backTo} /><div className="scroll"><Asleep p={p} said={!!why && untouched} />
    {done ? <Hers>{done === 'accept' ? 'Accepted. Thank you, boss.' : 'It goes back with your words, boss.'}</Hers> : null}
    {moved ? <div className="banner shut" role="alert"><Icon name="warn" /><div><b>{now ? `This is revision ${card.revision}. The job has gone on to ${now.revision === card.revision ? 'other content' : `revision ${now.revision}`}.` : 'This result is not waiting any more.'}</b><span>{now ? 'Look at the new one before you judge it.' : 'It was judged, or its job went away.'}</span>{now ? <button type="button" className="undo" onClick={() => { keep(now); setWhy(null); setWriting(false); }}>Show me the new one</button> : null}</div></div> : null}
    {!done && ended ? <Row icon={ended === 'rejected' ? 'x' : 'check'} title={ENDED[ended]} sub="Nothing is asked of you. It is here to look at." /> : null}
    <Row icon={card.checks.of && card.checks.passed === card.checks.of ? 'check' : 'gauge'} tone={card.checks.of && card.checks.passed === card.checks.of ? undefined : 'warn'} title={checksLine(card)} sub={card.checks.notes.length ? card.checks.notes.slice(0, 4).join(' · ') : `Revision ${card.revision}`} />
    <Body card={card} off={off || moved} onOpen={() => setOpen({ page: true })} onRead={file => setOpen({ file })} />
    <h2>Who worked on it</h2>{card.workers.length ? card.workers.map((w, i) => <Row key={i} icon="person" title={w.role} sub={w.model} />) : <p className="none">Nobody is named.</p>}
    <Row icon="cash" title={spent} sub="What it cost" />
    {why ? <p className="error" role="alert"><span>{why}</span></p> : null}
    {!done && card.kind === 'code' && card.actions.includes('accept') ? <p className="onmac"><Icon name="mac" /><span><b>Accept code on your Mac.</b> It can go on to a pull request from there.</span></p> : null}
    {!done && cut && card.actions.includes('accept') ? <p className="onmac"><Icon name="mac" /><span><b>Accept it on your Mac.</b> It is longer than what is shown here.</span></p> : null}
    {writing && may('revise') ? <form className="revise" onSubmit={e => { e.preventDefault(); if (note.trim() && !off) void answer('revise'); }}><label className="field">What should change?<textarea value={note} rows={4} maxLength={4000} autoFocus onFocus={e => { const box = e.currentTarget; setTimeout(() => box.scrollIntoView({ block: 'center' }), 350); /* once iOS's keyboard is up */ }} onChange={e => setNote(e.target.value)} /></label><button type="submit" className="act" disabled={!note.trim() || off}>{busy === 'revise' ? 'Sending it back…' : 'Send it back'}</button><button type="button" className="quiet" onClick={() => setWriting(false)}>Not yet</button><small className="fine">The Hub goes on with it at once, and its workers may cost money, as on your Mac.</small></form>
      : here || may('revise') ? <div className="verdicts">{here ? <button type="button" className="act" disabled={off} onClick={() => void answer('accept')}><Icon name="check" />{busy === 'accept' ? 'Asking your Mac…' : 'Accept'}</button> : null}{may('revise') ? <button type="button" className="act alt" disabled={off} onClick={() => setWriting(true)}><Icon name="redo" />Revise</button> : null}</div> : null}
    {!done && !moved && card.actions.includes('reject') ? <p className="fine left"><b>Reject on your Mac.</b> It asks there what went wrong.</p> : null}
  </div></section>;
}
