/**
 * v6.8.8.6 session 5B (G2) — the exact-terms card, to the locked mock-up (docs/reference/tia-design/terms-card.dc.html).
 * One booking's exact terms, each with where it came from, one primary pill, and its five moments: she asks; a term
 * changed since his yes (the changed term marked; nothing pressed); the page did not answer (pressed once, not again;
 * the booking's one id shown); reserved (the confirmation read from the page); a payment step (his to press). The yes
 * pill sends the digest of the terms on this card: his yes is bound to these exact terms, that control and that page.
 * Shown where TIA's approvals show and under the errand on Today. Built from the shared blocks (house rule 9).
 * v6.8.8.6 session 6C (K3e, K3g): no internal id on the card (the booking is "the same booking", never its id), and each
 * value's source sits beside the value, in one voice ("from the page", "from Calendar, confirmed by you", "from you").
 * v6.9 session 7 (B1; Ty): a card that opened by itself can be hidden. Hidden, the booking goes on waiting as a small pill
 * in the stage's corner or beside Mini TIA ("Booking waiting · practice site"); the pill opens the card again, and so does
 * anything new about the booking (`termsNow`): a hidden card never hides news. The card under an errand on Today has no Hide.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Badge, Button, ButtonRow, Field, IconButton, Surface, Toggle } from './ui';
import { bookingCheck, bookingGoOn, bookingPaid, bookingProvide, bookingShow, bookingStop, bookingYes, bookingsList, standingPrefsGet, standingPrefsSave, subscribeErrands, TERM_KEYS, type Booking, type BookingNeed, type Errand, type TermKey } from '../utils/tai/standing/client';
import { momentOf, NEED_WORD, PURPOSE_WORDS, termSource, whyWords, WAITING_MOMENTS, type CardMoment } from '../utils/tai/errands/booking';

const TERM_TITLE: Readonly<Record<TermKey, string>> = { lot: 'Lot', in: 'In', out: 'Out', vehicle: 'Vehicle', price: 'Price', fees: 'Fees', total: 'Total', cancelling: 'Cancelling' };
const PILL: Readonly<Record<CardMoment, { word: string; tone: 'warn' | 'good' | 'neutral' }>> = {
  ask: { word: 'Waiting on you', tone: 'warn' }, changed: { word: 'Waiting on you', tone: 'warn' }, unsure: { word: 'Not sure yet', tone: 'neutral' },
  done: { word: 'Reserved', tone: 'good' }, pay: { word: 'Yours to do', tone: 'warn' },
  // v6.8.8.6 session 6: an ask-first step (H1, H4), a value she needs, his sign-in (H5), a stop.
  step: { word: 'Waiting on you', tone: 'warn' }, needs: { word: 'Waiting on you', tone: 'warn' }, 'sign-in': { word: 'Yours to do', tone: 'warn' }, stopped: { word: 'Stopped', tone: 'neutral' },
};
/** The site, under the pill. */
export const siteLabel = (b: Booking) => (b.site === 'parkrdu' ? 'ParkRDU · parkrdu.com' : 'practice site on this Mac');
const hostOf = (url: string) => { try { return new URL(url).host; } catch { return ''; } };
/** The headline and the line under it, per moment. Pure (exported for tests). */
export function cardWords(b: Booking): { headline: string; sub: string } {
  const t = b.terms, m = momentOf(b);
  if (m === 'changed') {
    const up = b.was?.total && b.was.total !== t.total;
    return { headline: up ? `The total is ${t.total} now. Still reserve it?` : 'A term changed. Still reserve it?', sub: `It was ${b.was?.total ?? t.total} when you said yes. She stopped before pressing anything.` };
  }
  if (m === 'unsure') return { headline: 'She can’t tell yet whether it went through.', sub: 'One press, no answer from the page.' };
  if (m === 'done') return { headline: `Reserved for ${t.total}.`, sub: 'The page shows the same terms you approved.' };
  if (m === 'pay') return b.code === 'no-confirmation-yet' ? { headline: 'No confirmation on the page yet.', sub: 'Tell her when the page shows one; she reads it from the page.' } : { headline: t.total && t.total !== 'not shown' ? `Ready for you to pay ${t.total}.` : 'Ready for you to pay.', sub: 'Everything up to payment is done and matches the terms here.' };
  if (m === 'step') return { headline: b.control ? `Press ${b.control.name}?` : 'Type these details?', sub: `${b.control ? `She would press it ${PURPOSE_WORDS[b.purpose ?? 'continue'] ?? PURPOSE_WORDS.continue}.` : 'Then she goes on.'} Nothing has been pressed.` };
  if (m === 'needs') return { headline: 'She needs a detail to go on.', sub: 'She types only what you give her here, after you see it on this card.' };
  if (m === 'sign-in') return { headline: 'This site wants you signed in.', sub: 'Sign in yourself in her window. She never sees or types your password.' };
  if (m === 'stopped') return { headline: b.state === 'stopped' ? 'She stopped here.' : b.state === 'not-reserved' ? 'The page holds no booking for this.' : 'She stopped on this page.', sub: b.code ? `Why: ${whyWords(b.code)}. Nothing more was pressed.` : 'Nothing more was pressed.' };   // s4 (A1): plain words, never the host's code
  return { headline: `Reserve this for ${t.total}?`, sub: 'These are the page’s terms right now. Nothing has been pressed.' };
}

/** Bookings for the page: read on mount, on a beat, and when one is changed here. */
export function useBookings(beat: unknown): { bookings: Booking[]; reload: () => Promise<void> } {
  const [bookings, setBookings] = useState<Booking[]>([]);
  // A missing, failed or malformed bookings read shows no card: it never takes down the host that mounts it.
  const reload = useCallback(async () => { try { const r = await bookingsList(); setBookings(Array.isArray(r?.bookings) ? r.bookings.filter(b => b && typeof b === "object" && b.terms && typeof b.state === "string") : []); } catch { setBookings([]); } }, []);
  useEffect(() => { void reload(); }, [reload, beat]);
  useEffect(() => subscribeErrands(() => void reload()), [reload]);
  return { bookings, reload };
}

export function TermsCard({ b, errand, onChanged, onHide }: { b: Booking; errand?: Errand | null; onChanged?: () => void; /** a card that floats can be hidden (B1); one on a page cannot */ onHide?: () => void }) {
  const [busy, setBusy] = useState(false), [note, setNote] = useState('');
  const m = momentOf(b);
  if (!m) return null;
  const pill = PILL[m], words = cardWords(b);
  const confirmedDays = !!errand?.fields.leaves?.confirmed && !!errand?.fields.returns?.confirmed;
  const daysFrom = errand?.fields.leaves?.from ?? 'calendar';
  const act = async (f: () => Promise<unknown>, failed: string) => {
    setBusy(true); setNote('');
    try { await f(); onChanged?.(); } catch (err) { setNote(`${failed}: ${whyWords((err as { code?: string })?.code)}.`); } finally { setBusy(false); }   // s4 (A1): plain words
  };
  return (
    <Surface level={2} as="section" className="ui-terms-card" aria-label="Exact terms" data-tai-terms-card={b.id} data-tai-terms-moment={m}>
      <div className="ui-list-title ui-terms-head"><Badge tone={pill.tone} data-tai-terms-pill>{pill.word}</Badge> <span className="ui-list-meta">Parking for your trip · {siteLabel(b)}</span>
        {onHide && <IconButton icon="minimize" className="ui-terms-hide" data-tai-terms-hide onClick={onHide} label="Hide this card" title={WAITING_MOMENTS.includes(m) ? 'Hide this card; the booking goes on waiting for you' : 'Hide this card'} />}</div>
      <h3 className="ui-terms-headline" data-tai-terms-headline>{words.headline}</h3>
      <p className="ui-list-meta">{words.sub}</p>
      {m === 'step' && <StepRows b={b} />}
      {m === 'needs' && <NeedsForm b={b} busy={busy} act={act} />}
      {m === 'sign-in' && <SignIn b={b} busy={busy} act={act} />}
      {TERMS_MOMENTS.includes(m) && <ul className="ui-list" data-tai-terms>
        {TERM_KEYS.map(k => {
          const changed = m === 'changed' && (b.changed ?? []).includes(k);
          return <li key={k} className="ui-list-row ui-list-row--stacked" data-tai-term={k} {...(changed ? { 'data-tai-term-changed': true } : {})}>
            <div className="ui-list-meta">{TERM_TITLE[k]}</div>
            <ValueSource value={b.terms[k]} total={k === 'total'} source={changed ? <Badge tone="warn">was {b.was?.[k]}</Badge> : termSource(k, confirmedDays, daysFrom, b)} />
          </li>;
        })}
      </ul>}
      {m === 'step' && <>
        <p className="ui-list-meta">Yes lets her type what is shown here, then press one button, once{b.control ? <>: <strong>{b.control.name}</strong></> : ''} on this page. If anything changes first, she stops and asks again.</p>
        <ButtonRow>
          <Button variant="primary" disabled={busy} data-tai-step-yes onClick={() => void act(() => bookingYes(b.id, b.digest), 'She did not do it')}>{b.control ? `Yes, press ${b.control.name}` : 'Yes, type these'}</Button>
          <Button variant="quiet" disabled={busy} data-tai-terms-show onClick={() => void act(() => bookingShow(b.id), 'Her browser could not be shown')}>Show me the page</Button>
          <Button variant="quiet" disabled={busy} data-tai-terms-stop onClick={() => void act(() => bookingStop(b.id), 'She could not stop')}>Stop here</Button>
        </ButtonRow>
      </>}
      {m === 'stopped' && b.state === 'failed' && <ButtonRow>
        <Button variant="secondary" disabled={busy} data-tai-terms-show onClick={() => void act(() => bookingShow(b.id), 'Her browser could not be shown')}>Show me the page</Button>
        <Button variant="quiet" disabled={busy} data-tai-terms-goon onClick={() => void act(() => bookingGoOn(b.id), 'She could not go on')}>Look again and go on</Button>
      </ButtonRow>}
      {(m === 'ask' || m === 'changed') && <>
        <p className="ui-list-meta">Yes lets her press one button, once: <strong>{b.control?.name}</strong> on this page. If anything above changes first, she stops and asks again. She never types a card, a password or a code.</p>
        <ButtonRow>
          <Button variant="primary" disabled={busy} data-tai-terms-yes onClick={() => void act(() => bookingYes(b.id, b.digest), 'She did not press it')}>{m === 'changed' ? `Yes, reserve at ${b.terms.total}` : `Yes, press ${b.control?.name ?? 'it'}`}</Button>
          <Button variant="quiet" disabled={busy} data-tai-terms-change onClick={() => void act(async () => { await bookingStop(b.id); setNote('Stopped. Tell TIA what to change.'); }, 'She could not stop')}>Change something</Button>
          <Button variant="quiet" disabled={busy} data-tai-terms-stop onClick={() => void act(() => bookingStop(b.id), 'She could not stop')}>Stop here</Button>
        </ButtonRow>
      </>}
      {m === 'pay' && <>
        <p className="ui-list-meta">The next button takes payment. That one is yours: she has filled nothing in and will not press it. Her browser is open on the page for you.</p>
        <ButtonRow>
          <Button variant="primary" disabled={busy} data-tai-terms-show onClick={() => void act(() => bookingShow(b.id), 'Her browser could not be shown')}>Show me the page</Button>
          <Button variant="secondary" disabled={busy} data-tai-terms-paid onClick={() => void act(() => bookingPaid(b.id), 'She could not read the page')}>I've paid</Button>
          <Button variant="quiet" disabled={busy} data-tai-terms-stop onClick={() => void act(() => bookingStop(b.id), 'She could not stop')}>Stop here</Button>
        </ButtonRow>
      </>}
      {m === 'unsure' && <>
        <p className="ui-list-meta" data-tai-terms-once>She pressed {b.control?.name ?? 'it'} once{b.pressedAt ? ` at ${new Date(b.pressedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ''} and the page did not answer in time. She has not pressed again and will not. It is the same booking however many times she checks.</p>
        <ButtonRow>
          <Button variant="primary" disabled={busy} data-tai-terms-check onClick={() => void act(() => bookingCheck(b.id), 'The page could not be read')}>Check the page again</Button>
        </ButtonRow>
      </>}
      {m === 'done' && <p className="ui-list-meta" data-tai-terms-confirmation>Confirmation <strong>{b.confirmation}</strong>, read from the page{b.confirmedBy === 'later-read' ? ' when she checked it again' : ''}. {b.paidAt ? 'You paid.' : 'Pressed once.'}</p>}
      {m === 'done' && b.email && <p className="ui-list-meta" data-tai-terms-email>The confirmation email: “{b.email.subject}” from {b.email.from}{b.email.date ? `, ${b.email.date}` : ''}.</p>}
      {note && <p className="ui-list-meta" role="status">{note}</p>}
    </Surface>
  );
}

/** K3g: a value with its source beside it, on one line (wrapping under it only when the card is narrow). */
function ValueSource({ value, source, total = false }: { value: ReactNode; source: ReactNode; total?: boolean }) {
  return <div className="ui-value-source"><span className={total ? 'ui-terms-total' : 'ui-list-title'}>{value}</span><span className="ui-list-meta" data-tai-value-source>{source}</span></div>;
}
/** The moments that show the exact terms (the locked mock-up's rows). */
const TERMS_MOMENTS: readonly CardMoment[] = ['ask', 'changed', 'unsure', 'done', 'pay'];
type Act = (f: () => Promise<unknown>, failed: string) => Promise<void>;
/** H1, H4: the step she asks about: that page, that one control, and every value of his she will type first. */
function StepRows({ b }: { b: Booking }) {
  return <ul className="ui-list" data-tai-step>
    <li className="ui-list-row ui-list-row--stacked"><div className="ui-list-meta">Page</div><ValueSource value={hostOf(b.page)} source="in her browser" /></li>
    {(b.fills ?? []).map(f => <li key={`${f.label}|${f.key}`} className="ui-list-row ui-list-row--stacked" data-tai-step-fill={f.key}><div className="ui-list-meta">{f.label}</div><ValueSource value={f.value} source="from you" /></li>)}
    {b.control && <li className="ui-list-row ui-list-row--stacked" data-tai-step-control><div className="ui-list-meta">Then she presses</div><ValueSource value={`${b.control.name}${b.control.context ? ` · ${b.control.context}` : ''}`} source="once" /></li>}
  </ul>;
}
/** H4: the values she needs; he types them here (or says them). Each is checked by the launcher before it is kept. */
function NeedsForm({ b, busy, act }: { b: Booking; busy: boolean; act: Act }) {
  const [vals, setVals] = useState<Partial<Record<BookingNeed, string>>>({});
  const needs = b.needs ?? [];
  return <form data-tai-needs onSubmit={e => { e.preventDefault(); void act(() => bookingProvide(b.id, vals), 'She could not take that'); }}>
    <ul className="ui-list">{needs.map(k => <li key={k} className="ui-list-row" data-tai-need={k}><label><span className="ui-list-meta">{NEED_WORD[k] ?? k}</span>
      <Field width="md" value={vals[k] ?? ''} onChange={e => setVals(v => ({ ...v, [k]: e.target.value }))} placeholder={k.endsWith('Time') ? '6:00 am' : ''} autoComplete="off" /></label></li>)}</ul>
    <ButtonRow>
      <Button type="submit" variant="primary" disabled={busy || !needs.some(k => (vals[k] ?? '').trim())} data-tai-needs-give>Give these to TIA</Button>
      <Button variant="quiet" disabled={busy} data-tai-terms-stop onClick={() => void act(() => bookingStop(b.id), 'She could not stop')}>Stop here</Button>
    </ButtonRow>
  </form>;
}
/** H5: he signs in himself in her window; "keep me signed in" for this site is his to turn on (off by default). */
function SignIn({ b, busy, act }: { b: Booking; busy: boolean; act: Act }) {
  const [kept, setKept] = useState<boolean | null>(null);
  const origin = b.origin ?? '';
  useEffect(() => { let on = true; standingPrefsGet().then(p => { if (on) setKept((p.keepSignedIn ?? []).includes(origin)); }, () => { if (on) setKept(false); }); return () => { on = false; }; }, [origin]);
  // v6.8.8.10 s4 (A1): the choice is saved, then her window comes forward holding the store it asks for (booking.mjs show
  // opens it again on the same page when the choice changed), so the sign-in he makes next is the one kept, or forgotten.
  const flip = (next: boolean) => void act(async () => { const p = await standingPrefsGet(); const list = (p.keepSignedIn ?? []).filter(o => o !== origin); await standingPrefsSave({ keepSignedIn: next ? [...list, origin] : list }); setKept(next); await bookingShow(b.id); }, 'Not changed');
  return <>
    <div className="ui-list-row" data-tai-keep-signed-in><Toggle checked={kept === true} disabled={busy || kept === null || !origin.startsWith('https:')} onChange={flip} label={`Keep me signed in on ${hostOf(origin) || 'this site'}`} showLabel />
      <span className="ui-list-meta">In her browser only. Off: she starts signed out each time.</span></div>
    <ButtonRow>
      <Button variant="primary" disabled={busy} data-tai-terms-show onClick={() => void act(() => bookingShow(b.id), 'Her browser could not be shown')}>Show me the page</Button>
      <Button variant="secondary" disabled={busy} data-tai-signed-in onClick={() => void act(() => bookingGoOn(b.id), 'She could not go on')}>I've signed in</Button>
      <Button variant="quiet" disabled={busy} data-tai-terms-stop onClick={() => void act(() => bookingStop(b.id), 'She could not stop')}>Stop here</Button>
    </ButtonRow>
  </>;
}
export { WAITING_MOMENTS };

/** v6.8.8.6 session 6 (H9): which bookings TIA's conversation shows, as a popover beside the stage (or, in Mini, where he
 *  is talking). One waiting on him opens it by itself and stays until he answers. One that ends while it is shown
 *  (reserved, stopped, failed, not reserved) stays until her reply about it ends, then closes; the errand stays on Today.
 *  A booking that had already ended when the page loaded never opens it. Pure (exported for tests). */
export const LINGER_NO_REPLY_MS = 10_000;
export function termsShown(bookings: readonly Booking[], lingering: ReadonlyMap<string, { sawReply: boolean; since: number }>, now: number): Booking[] {
  return (Array.isArray(bookings) ? bookings : []).filter(b => {
    const m = momentOf(b);
    if (m && (WAITING_MOMENTS.includes(m) || m === 'unsure')) return true;
    const l = lingering.get(b.id);
    return !!l && (l.sawReply || now - l.since < LINGER_NO_REPLY_MS);
  });
}
/** The hook behind it: watches the bookings and her reply (`replyActive`). */
export function useTermsShown(bookings: readonly Booking[], replyActive: boolean): Booking[] {
  const [lingering, setLingering] = useState<Map<string, { sawReply: boolean; since: number }>>(() => new Map());
  const [waitingIds, setWaitingIds] = useState<Set<string>>(() => new Set());
  const [, setTick] = useState(0);
  // A booking that was waiting (or unsure) and now has ended lingers until her reply about it ends.
  useEffect(() => {
    const live = new Set<string>(), ended: string[] = [];
    for (const b of bookings ?? []) { const m = momentOf(b); if (m && (WAITING_MOMENTS.includes(m) || m === 'unsure')) live.add(b.id); else if (waitingIds.has(b.id)) ended.push(b.id); }
    if (ended.length) setLingering(prev => { const next = new Map(prev); for (const id of ended) next.set(id, { sawReply: replyActive, since: Date.now() }); return next; });
    if ([...live].some(id => !waitingIds.has(id)) || [...waitingIds].some(id => !live.has(id))) setWaitingIds(live);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookings]);
  useEffect(() => {
    if (!lingering.size) return;
    if (replyActive) { if ([...lingering.values()].some(l => !l.sawReply)) setLingering(prev => new Map([...prev].map(([id, l]) => [id, { ...l, sawReply: true }]))); return; }
    // Her reply ended (or never started): a lingering card that saw her reply closes now; one that did not, after a short wait.
    const done = [...lingering].filter(([, l]) => l.sawReply).map(([id]) => id);
    if (done.length) { setLingering(prev => { const next = new Map(prev); for (const id of done) next.delete(id); return next; }); return; }
    const t = setTimeout(() => { setLingering(prev => new Map([...prev].filter(([, l]) => Date.now() - l.since < LINGER_NO_REPLY_MS))); setTick(n => n + 1); }, LINGER_NO_REPLY_MS);
    return () => clearTimeout(t);
  }, [replyActive, lingering]);
  return termsShown(bookings, lingering, Date.now());
}

/** The cards themselves, for the bookings `useTermsShown` chose (the host reads the bookings once and passes them down,
 *  so a card in Mini or on the stage makes no launcher call of its own). */
export function TaiTermsCards({ bookings, onChanged, onHide }: { bookings: readonly Booking[]; onChanged?: () => void; onHide?: (b: Booking) => void }) {
  const shown = (Array.isArray(bookings) ? bookings : []).filter(b => momentOf(b));
  if (!shown.length) return null;
  return <div data-tai-terms-cards>{shown.map(b => <TermsCard key={b.id} b={b} onChanged={onChanged} onHide={onHide ? () => onHide(b) : undefined} />)}</div>;
}

/** B1: what a card says now, as a key: its state, the exact terms his yes would be for, what she needs, why it stopped. Another key is news. Pure. */
export const termsNow = (b: Booking): string => JSON.stringify([b.state, b.digest ?? '', b.askedAt ?? 0, b.code ?? '', b.needs ?? [], b.control?.name ?? '']);
/** The bookings he sees as cards, and those he hid (by what the card said when he hid it, so news shows it again). */
export function useTermsHidden(bookings: readonly Booking[]): { cards: Booking[]; hidden: Booking[]; hide: (b: Booking) => void; show: (b: Booking) => void } {
  const [at, setAt] = useState<Readonly<Record<string, string>>>({}), next = useRef<string | null>(null);
  const isHidden = (b: Booking) => at[b.id] === termsNow(b);
  // The button he pressed is gone: his keyboard goes on at what took its place, the pill or the card's own Hide.
  useEffect(() => { const to = next.current; next.current = null; if (to) document.querySelector<HTMLElement>(to)?.focus({ preventScroll: true }); }, [at]);
  return { cards: bookings.filter(b => !isHidden(b)), hidden: bookings.filter(isHidden), 
    hide: useCallback(b => { next.current = `[data-tai-terms-hidden="${CSS.escape(b.id)}"]`; setAt(was => ({ ...was, [b.id]: termsNow(b) })); }, []),
    show: useCallback(b => { next.current = `[data-tai-terms-card="${CSS.escape(b.id)}"] [data-tai-terms-hide]`; setAt(({ [b.id]: _gone, ...rest }) => rest); }, []) };
}
const HIDDEN_WORD: Readonly<Record<CardMoment, string>> = { ask: 'Booking waiting', changed: 'Booking waiting', step: 'Booking waiting', needs: 'Booking waiting', 'sign-in': 'Booking waiting', pay: 'Yours to pay', unsure: 'Booking not sure yet', done: 'Reserved', stopped: 'Booking stopped' };
export const hiddenWords = (b: Booking): { state: string; site: string } => ({ state: HIDDEN_WORD[momentOf(b) ?? 'stopped'], site: b.site === 'parkrdu' ? 'ParkRDU' : 'Practice site' });
/** A hidden card's pill: on the stage's corner, or beside Mini TIA. A click opens the card again. */
export function TaiTermsPills({ bookings, onShow }: { bookings: readonly Booking[]; onShow: (b: Booking) => void }) {
  return <div className="tai-terms-hidden" role="group" aria-label="Hidden booking cards">{bookings.map(b => { const w = hiddenWords(b); return <button key={b.id} type="button" className="tai-terms-hidden-pill" data-tai-terms-hidden={b.id} aria-label={`${w.state}, ${w.site}. Open its card`} title="Open the booking’s card" onClick={() => onShow(b)}>
    <span className="tai-terms-hidden-dot" data-tone={PILL[momentOf(b) ?? 'stopped'].tone} aria-hidden="true" /><span>{w.state}<i aria-hidden="true"> ·</i>{' '}<b>{w.site}</b></span></button>; })}</div>;
}
