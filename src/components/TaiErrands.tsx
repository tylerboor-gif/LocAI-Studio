// ── TaiErrands.tsx (v6.8.8.6 session 5A, Gate F) — an errand on Today ──
// Today's locked look (docs/reference/tia-design/today.dc.html) puts errands with her jobs under "TIA is working on": a
// status pill, the errand's title, its steps as a row of pills (WorkSteps: green done, amber now, grey ahead), one line of
// the terms she gathered, and two pills: Review (what she found, each with its source, what she tried and what changed; it
// opens over the page) and Cancel it. The record is the launcher's (it survives a restart). In session 5A an errand ends at
// "ready to act": nothing here presses anything on any page.
// v6.8.8.6 session 6C (K3, Ty's screenshot of 12-07): the row is stacked (title line, the actions in one row under it, then
// the steps, the line and the booking card at full width), where it was a two-column list row that left the card short
// and the actions floating beside it. Once there is a booking, the badge and the line say that booking's state on its
// site (bookingStatus); "she presses nothing yet" shows only while there is none. A reserved errand is closed, not
// cancelled: the reservation stays on the site.
import { useCallback, useEffect, useState } from 'react';
import { Badge, Button, ButtonRow, DetailPill } from './ui';
import { WorkSteps } from './TaiJobs';
import { bookingStart, errandClose, errandsList, subscribeErrands, type Booking, type Errand } from '../utils/tai/standing/client';
import { bookingStatus, bookingSteps, momentOf, outcomeLine } from '../utils/tai/errands/booking';
import { matchBookingEmail } from '../utils/tai/errands/errand';
import { TermsCard } from './TaiTermsCard';
import { errandStatus, errandSteps, fieldSaid, termsLine, gaveDays, FIELD_WORD, TRIP_FIELDS } from '../utils/tai/errands/record';

const SOURCE_WORD: Readonly<Record<string, string>> = { calendar: 'Calendar', mail: 'Mail', shelf: 'Shelf', spotlight: 'Files', ty: 'You said' };
const TRIED_WORD: Readonly<Record<string, string>> = { found: 'found', nothing: 'nothing found', unavailable: 'not available', 'not-approved': 'off, not read', failed: 'did not work', asked: 'asked you' };

/** The open errands (newest first), kept current: read once, again on every beat, and whenever one is saved or closed. */
export function useOpenErrands(beat: unknown): { errands: Errand[]; reload: () => Promise<void> } {
  const [errands, setErrands] = useState<Errand[]>([]);
  const reload = useCallback(async () => { try { setErrands((await errandsList()).errands.filter(e => e.state !== 'closed')); } catch { /* the launcher is not reachable: nothing to list */ } }, []);
  useEffect(() => { void reload(); }, [reload, beat]);
  useEffect(() => subscribeErrands(() => { void reload(); }), [reload]);
  return { errands, reload };
}

/** v6.8.8.6 session 6B (E1): the errand's bookings, one per site; the one on the site he chose now leads, then the newest. */
export function bookingsInOrder(e: Errand, bookings: readonly Booking[]): Booking[] {
  const chosen = (b: Booking) => Number((b.site ?? 'practice') === e.booking?.site);
  return [...bookings].sort((a, b) => chosen(b) - chosen(a) || b.updatedAt - a.updatedAt);
}
const SITE_NAME = (b: Booking) => { const n = b.siteName || (b.site === 'parkrdu' ? 'ParkRDU' : 'the practice site'); return n[0]!.toUpperCase() + n.slice(1); };
/** K3f: a title starts with a capital letter (the goal is kept as he said it). */
const capital = (t: string) => (t ? t[0]!.toUpperCase() + t.slice(1) : t);
/** K3h: what the second action says on an errand whose booking is reserved. */
export const CLOSE_RESERVED_LINE = 'This closes the errand here. The reservation stays; cancel it on the site.';
export function ErrandRow({ e, onClosed, bookings = [] }: { e: Errand; onClosed?: () => void; /** v6.8.8.6 session 5B (G2); session 6B (E1): each site's booking for this trip */ bookings?: readonly Booking[] }) {
  const ordered = bookingsInOrder(e, bookings), booking = ordered[0] ?? null, others = ordered.slice(1);
  const current = bookings.find(b => (b.site ?? 'practice') === e.booking?.site) ?? null;
  // v6.8.8.6 session 6 (H6): a reserved booking's confirmation email, matched by sender, subject and date (never a body).
  useEffect(() => { for (const b of bookings) if (b.state === 'reserved' && !b.email) void matchBookingEmail(b).then(x => { if (x) onClosed?.(); }, () => undefined); }, [bookings, onClosed]);
  const [note, setNote] = useState('');
  const terms = termsLine(e);
  const status = booking ? bookingStatus(booking) : errandStatus(e);
  const line = booking ? [terms, bookingStatus(booking).line].filter(Boolean).join(' · ')
    : `${terms || 'Nothing found yet'}${e.state === 'ready' ? ' · ready to act; she presses nothing yet' : e.missing.length ? ` · needs ${e.missing.map(k => FIELD_WORD[k]).join(' and ')}` : ''}`;
  const reserved = booking?.state === 'reserved';
  const close = async () => {
    try { await errandClose(e.id, reserved ? 'done' : 'cancelled', 'ty'); onClosed?.(); } catch (err) { setNote(`${reserved ? 'It was not closed' : 'It was not cancelled'}: ${(err as Error).message}`); }
  };
  return <li className="ui-list-row ui-list-row--stacked" data-tai-errand={e.id} data-state={e.state}>
    <div className="ui-list-title" data-tai-errand-title><Badge tone={status.tone} data-tai-errand-state>{status.word}</Badge> {capital(e.goal)}</div>
    <ButtonRow data-tai-errand-actions>
      <DetailPill title="Review" data-tai-errand-review>
        <div data-tai-errand-detail>
          <p className="ui-list-meta">The details, and where each came from. A detail from a source counts once you say it is right.</p>
          <ul className="ui-list" data-tai-errand-fields>{TRIP_FIELDS.map(k => {
            const f = e.fields[k];
            return <li key={k} className="ui-list-row" data-tai-errand-field={k}>
              <div><div className="ui-list-title">{FIELD_WORD[k][0]!.toUpperCase() + FIELD_WORD[k].slice(1)}: {f ? fieldSaid(f) : 'not known yet'}</div>
                {f && <div className="ui-list-meta">{SOURCE_WORD[f.from] ?? f.from}{f.confirmed ? ' · you confirmed it' : ' · not confirmed yet'}</div>}</div>
            </li>;
          })}</ul>
          {e.evidence.length > 0 && <ul className="ui-list" data-tai-errand-evidence>{e.evidence.map(x => <li key={x.id} className="ui-list-row" data-tai-evidence-source={x.source}>
            <div><div className="ui-list-title"><Badge>{SOURCE_WORD[x.source] ?? x.source}</Badge> {x.title}</div>
              <div className="ui-list-meta">{[x.when, x.detail].filter(Boolean).join(' · ')}</div></div>
          </li>)}</ul>}
          <p className="ui-list-meta" data-tai-errand-tried>Looked in: {e.tried.length ? [...new Map(e.tried.map(t => [t.source ?? t.what, t])).values()].map(t => `${SOURCE_WORD[t.source ?? ''] ?? t.what}, ${TRIED_WORD[t.outcome] ?? t.outcome}`).join(' · ') : 'nothing yet'}.</p>
          {e.revisions.length > 0 && <p className="ui-list-meta" data-tai-errand-revisions>Changed: {e.revisions.map(r => `${FIELD_WORD[r.field]} from ${r.from || 'nothing'} to ${r.to}`).join(' · ')}.</p>}
        </div>
      </DetailPill>
      {/* v6.8.8.6 session 6: on the site he chose (ParkRDU or the practice site); values a page needs later she asks for then. */}
      {e.state === 'ready' && e.booking?.wanted && e.booking.site && e.fields.leaves?.day && e.fields.returns?.day && (!current || ['stopped', 'failed'].includes(current.state)) &&
        <Button size="sm" variant="secondary" data-tai-errand-book onClick={() => { const k = e.booking!; void bookingStart({ errandId: e.id, site: k.site, in: e.fields.leaves!.day!, out: e.fields.returns!.day!, goal: e.goal, ...(k.vehicle ? { plate: k.vehicle } : {}), ...(k.lot ? { lot: k.lot } : {}), ...(k.inTime ? { inTime: k.inTime } : {}), ...(k.outTime ? { outTime: k.outTime } : {}) }).then(() => onClosed?.(), err => setNote(`${k.site === 'parkrdu' ? 'ParkRDU' : 'The practice site'} did not open: ${(err as Error).message}`)); }}>Go on to {e.booking.site === 'parkrdu' ? 'ParkRDU' : 'the practice site'}</Button>}
      <Button size="sm" variant="quiet" data-tai-errand-cancel onClick={() => void close()}>{reserved ? 'Close this errand' : 'Cancel it'}</Button>
    </ButtonRow>
    {reserved && <p className="ui-list-meta" data-tai-errand-close-line>{CLOSE_RESERVED_LINE}</p>}
    <WorkSteps steps={booking || e.booking?.wanted ? bookingSteps(booking, gaveDays(e)) : errandSteps(e)} />
    <div className="ui-list-meta" data-tai-errand-terms>{line}</div>
    {note && <div className="ui-list-meta" role="status">{note}</div>}
    {booking && momentOf(booking) && <TermsCard b={booking} errand={e} onChanged={onClosed} />}
    {booking && !momentOf(booking) && <div className="ui-list-meta" data-tai-booking-state={booking.state}>{outcomeLine(booking)}</div>}
    {others.map(b => <div key={b.id} className="ui-list-meta" data-tai-booking-site={b.site ?? 'practice'} data-tai-booking-state={b.state}>{SITE_NAME(b)}: {outcomeLine(b)}</div>)}
  </li>;
}
