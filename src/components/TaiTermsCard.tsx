/**
 * v6.8.8.6 session 5B (G2) — the exact-terms card, to the locked mock-up (docs/reference/tia-design/terms-card.dc.html).
 * One booking's exact terms, each with where it came from, one primary pill, and its five moments: she asks; a term
 * changed since his yes (the changed term marked; nothing pressed); the page did not answer (pressed once, not again;
 * the booking's one id shown); reserved (the confirmation read from the page); a payment step (his to press). The yes
 * pill sends the digest of the terms on this card: his yes is bound to these exact terms, that control and that page.
 * Shown where TIA's approvals show and under the errand on Today. Built from the shared blocks (house rule 9).
 */
import { useCallback, useEffect, useState } from 'react';
import { Badge, Button, ButtonRow, Surface } from './ui';
import { bookingCheck, bookingShow, bookingStop, bookingYes, bookingsList, subscribeErrands, TERM_KEYS, type Booking, type Errand, type TermKey } from '../utils/tai/standing/client';
import { momentOf, termSource, type CardMoment } from '../utils/tai/errands/booking';

const TERM_TITLE: Readonly<Record<TermKey, string>> = { lot: 'Lot', in: 'In', out: 'Out', vehicle: 'Vehicle', price: 'Price', fees: 'Fees', total: 'Total', cancelling: 'Cancelling' };
const PILL: Readonly<Record<CardMoment, { word: string; tone: 'warn' | 'good' | 'neutral' }>> = {
  ask: { word: 'Waiting on you', tone: 'warn' }, changed: { word: 'Waiting on you', tone: 'warn' }, unsure: { word: 'Not sure yet', tone: 'neutral' },
  done: { word: 'Reserved', tone: 'good' }, pay: { word: 'Yours to do', tone: 'warn' },
};
/** The headline and the line under it, per moment. Pure (exported for tests). */
export function cardWords(b: Booking): { headline: string; sub: string } {
  const t = b.terms, m = momentOf(b);
  if (m === 'changed') {
    const up = b.was?.total && b.was.total !== t.total;
    return { headline: up ? `The total is ${t.total} now. Still reserve it?` : 'A term changed. Still reserve it?', sub: `It was ${b.was?.total ?? t.total} when you said yes. She stopped before pressing anything.` };
  }
  if (m === 'unsure') return { headline: 'She can’t tell yet whether it went through.', sub: 'One press, no answer from the page.' };
  if (m === 'done') return { headline: `Reserved for ${t.total}.`, sub: 'The page shows the same terms you approved.' };
  if (m === 'pay') return { headline: `Ready for you to pay ${t.total}.`, sub: 'Everything up to payment is done and matches the terms here.' };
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

export function TermsCard({ b, errand, onChanged }: { b: Booking; errand?: Errand | null; onChanged?: () => void }) {
  const [busy, setBusy] = useState(false), [note, setNote] = useState('');
  const m = momentOf(b);
  if (!m) return null;
  const pill = PILL[m], words = cardWords(b);
  const confirmedDays = !!errand?.fields.leaves?.confirmed && !!errand?.fields.returns?.confirmed;
  const act = async (f: () => Promise<unknown>, failed: string) => {
    setBusy(true); setNote('');
    try { await f(); onChanged?.(); } catch (err) { setNote(`${failed} (${String((err as { code?: string })?.code ?? (err as Error)?.message ?? 'error')}).`); } finally { setBusy(false); }
  };
  return (
    <Surface level={2} as="section" className="ui-terms-card" aria-label="Exact terms" data-tai-terms-card={b.id} data-tai-terms-moment={m}>
      <div className="ui-list-title"><Badge tone={pill.tone} data-tai-terms-pill>{pill.word}</Badge> <span className="ui-list-meta">Parking for your trip · practice site on this Mac</span></div>
      <h3 className="ui-terms-headline" data-tai-terms-headline>{words.headline}</h3>
      <p className="ui-list-meta">{words.sub}</p>
      <ul className="ui-list" data-tai-terms>
        {TERM_KEYS.map(k => {
          const changed = m === 'changed' && (b.changed ?? []).includes(k);
          return <li key={k} className="ui-list-row" data-tai-term={k} {...(changed ? { 'data-tai-term-changed': true } : {})}>
            <div><div className="ui-list-meta">{TERM_TITLE[k]}</div>
              <div className={k === 'total' ? 'ui-terms-total' : 'ui-list-title'}>{b.terms[k]}</div></div>
            <div className="ui-list-meta">{changed ? <Badge tone="warn">was {b.was?.[k]}</Badge> : termSource(k, confirmedDays)}</div>
          </li>;
        })}
      </ul>
      {(m === 'ask' || m === 'changed') && <>
        <p className="ui-list-meta">Yes lets her press one button, once: <strong>{b.control.name}</strong> on this page. If anything above changes first, she stops and asks again. She never types a card, a password or a code.</p>
        <ButtonRow>
          <Button variant="primary" disabled={busy} data-tai-terms-yes onClick={() => void act(() => bookingYes(b.id, b.digest), 'She did not press it')}>{m === 'changed' ? `Yes, reserve at ${b.terms.total}` : `Yes, press ${b.control.name}`}</Button>
          <Button variant="quiet" disabled={busy} data-tai-terms-change onClick={() => void act(async () => { await bookingStop(b.id); setNote('Stopped. Tell TIA what to change.'); }, 'She could not stop')}>Change something</Button>
          <Button variant="quiet" disabled={busy} data-tai-terms-stop onClick={() => void act(() => bookingStop(b.id), 'She could not stop')}>Stop here</Button>
        </ButtonRow>
      </>}
      {m === 'pay' && <>
        <p className="ui-list-meta">The next button takes payment. That one is yours: she has filled nothing in and will not press it. Her browser is open on the page for you.</p>
        <ButtonRow>
          <Button variant="primary" disabled={busy} data-tai-terms-show onClick={() => void act(() => bookingShow(b.id), 'Her browser could not be shown')}>Show me the page</Button>
          <Button variant="quiet" disabled={busy} data-tai-terms-stop onClick={() => void act(() => bookingStop(b.id), 'She could not stop')}>Stop here</Button>
        </ButtonRow>
      </>}
      {m === 'unsure' && <>
        <p className="ui-list-meta" data-tai-terms-once>She pressed {b.control.name} once{b.pressedAt ? ` at ${new Date(b.pressedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ''} and the page did not answer in time. She has not pressed again and will not. Booking <strong>{b.id}</strong> (the same one, however many times she checks).</p>
        <ButtonRow>
          <Button variant="primary" disabled={busy} data-tai-terms-check onClick={() => void act(() => bookingCheck(b.id), 'The page could not be read')}>Check the page again</Button>
        </ButtonRow>
      </>}
      {m === 'done' && <p className="ui-list-meta" data-tai-terms-confirmation>Confirmation <strong>{b.confirmation}</strong>, read from the page{b.confirmedBy === 'later-read' ? ' when she checked it again' : ''}. Booking {b.id} · pressed once.</p>}
      {note && <p className="ui-list-meta" role="status">{note}</p>}
    </Surface>
  );
}

/** The cards TIA's conversation shows: every booking still waiting on him or on the page, and one reserved in the last 10
 *  minutes. The host reads the bookings once (useBookings in TaiAppHost) and passes them down, so a card showing in Mini or
 *  on the stage makes no launcher call of its own. */
export const CARD_RECENT_MS = 10 * 60_000;
export function TaiTermsCards({ bookings, onChanged }: { bookings: readonly Booking[]; onChanged?: () => void }) {
  const shown = (Array.isArray(bookings) ? bookings : []).filter(b => b.state === 'asking' || b.state === 'changed' || b.state === 'uncertain' || b.state === 'payment' || (b.state === 'reserved' && Date.now() - b.updatedAt < CARD_RECENT_MS));
  if (!shown.length) return null;
  return <div data-tai-terms-cards>{shown.map(b => <TermsCard key={b.id} b={b} onChanged={onChanged} />)}</div>;
}
