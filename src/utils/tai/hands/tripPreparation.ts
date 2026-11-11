// Bounded approved readers and a reviewable draft. No account writes or booking transport.
import { nativeInvoke } from '../nativeClient';
import { upcomingEvents, type CalendarEvent } from '../senses/calendar';
import { MAIL_LIST_DEADLINE_MS, type MailList, type MailMessage } from '../senses/readers';
import type { ParkingTerms } from './pilot';
export interface TripEvidenceRef { kind: 'calendar' | 'mail'; id: string; observedAt: number; accountId?: string }
export interface TripEvidence {
  calendar: { state: 'read' | 'unavailable'; events: CalendarEvent[] };
  mail: { state: 'read' | 'partial' | 'unavailable' | 'wrong-account'; messages: MailMessage[] };
  refs: TripEvidenceRef[]; questions: string[]; observedAt: number;
}
export interface TripDraft { terms: ParkingTerms; refs: TripEvidenceRef[]; questions: string[]; ownerConfirmedAt: number; preparedAt: number }
export interface TripSearch { start: string; end: string; accountId: string; sender: string; subject: string }
const reads = new Set<AbortController>();
export function stopTripPreparationReads() { for (const c of reads) c.abort(); }
export function validateTripSearch(input: TripSearch) {
  const start = new Date(input.start), end = new Date(input.end);
  if (![input.start,input.end].every(v=>/(?:Z|[+-]\d{2}:\d{2})$/.test(v)) || !Number.isFinite(+start) || !Number.isFinite(+end) || +end <= +start || +end - +start > 21 * 86400000) throw new Error('Choose a trip evidence window of up to 21 days.');
  if (!/^acct:[A-Za-z0-9._-]{1,80}$/.test(input.accountId)) throw new Error('Choose one supported Mail account.');
  if ((!input.sender.trim() && !input.subject.trim()) || input.sender.length > 80 || input.subject.length > 80) throw new Error('Narrow the Mail search with a sender or subject of up to 80 characters.');
  return { start, end };
}
export async function readTripEvidence(input: TripSearch, ownerSignal: AbortSignal): Promise<TripEvidence> {
  const range = validateTripSearch(input), controller = new AbortController();
  const signal = AbortSignal.any([ownerSignal, controller.signal]); reads.add(controller);
  try {
    signal.throwIfAborted();
    const observedAt = Date.now();
    const [calendar, mail] = await Promise.allSettled([
      upcomingEvents({ start: range.start, end: range.end, limit: 20, signal }),
      nativeInvoke<MailList>('senses', 'mail', 'list', { mode: 'search', accounts: [input.accountId], since: range.start.toISOString(), until: range.end.toISOString(),
        sender: input.sender.trim(), subject: input.subject.trim(), limit: 10 }, { signal, deadlineMs: MAIL_LIST_DEADLINE_MS }),
    ]);
    signal.throwIfAborted();
    const result: TripEvidence = { observedAt, refs: [], questions: [], calendar: { state: 'unavailable', events: [] }, mail: { state: 'unavailable', messages: [] } };
    if (calendar.status === 'fulfilled') {
      const events = calendar.value.events.filter(e => Number.isFinite(Date.parse(e.start)) && Date.parse(e.start) < +range.end && Date.parse(e.end) > +range.start).slice(0,20);
      result.calendar = { state: 'read', events };
      result.refs.push(...events.filter(e => e.eventId).map(e => ({ kind: 'calendar' as const, id: e.eventId!, observedAt })));
      if (!events.length) result.questions.push('No calendar event matched this interval. Confirm the trip dates yourself.');
    } else result.questions.push('Calendar was unavailable or not permitted; trip dates are not established.');
    if (mail.status === 'fulfilled') {
      const m = mail.value.result;
      const accountIds=m.accountIds??m.accountResults?.map(a=>a.accountId)??[];
      const identityKnown=accountIds.length===1&&accountIds[0]===input.accountId;
      const wrong = m.messages.some(x => x.accountId !== input.accountId) || m.accountResults?.some(x => x.accountId !== input.accountId) || m.accountIds?.some(x => x !== input.accountId);
      if (!identityKnown&&!wrong) { result.mail={state:'unavailable',messages:[]};result.questions.push('Mail did not verify the selected account identity; no trip facts were inferred.'); }
      else if (wrong) { result.mail = { state: 'wrong-account', messages: [] }; result.questions.push('Mail returned a different account identity. Those messages were excluded.'); }
      else {
        const partial = m.coverage !== 'complete' || m.windowExhausted || !!m.failures?.length || m.accountResults?.some(a => a.status !== 'ok' || a.windowExhausted);
        result.mail = { state: partial ? 'partial' : 'read', messages: m.messages.slice(0,10) };
        result.refs.push(...result.mail.messages.map(x => ({ kind: 'mail' as const, id: x.ref, observedAt, accountId: input.accountId })));
        if (partial) result.questions.push('Mail coverage is incomplete. Missing messages do not establish that no trip exists.');
        else if (!m.messages.length) result.questions.push('No matching mail in this account and interval. Confirm the trip details yourself.');
      }
    } else result.questions.push('Mail was unavailable or not permitted. No trip facts were inferred from it.');
    result.questions.push('Confirm arrival, departure, timezone, vehicle and current site terms; source text alone never approves a booking.');
    return result;
  } finally { reads.delete(controller); }
}
/** Owner-confirmed fields stay distinct from evidence candidates. No credentials are accepted. */
export function createTripDraft(terms: ParkingTerms, evidence: Pick<TripEvidence, 'refs' | 'questions'> | null, ownerConfirmed: boolean, now = Date.now()): TripDraft {
  if (!ownerConfirmed) throw new Error('Review and confirm these exact trip details before saving the draft.');
  for (const key of ['site','airport','lot','arrival','departure','timezone','vehicle','currency','materialTerms'] as const) if (!terms[key].trim() || terms[key].length > 500) throw new Error('Complete the trip, location, vehicle, currency and material terms.');
  const dated = (v: string) => /(?:Z|[+-]\d{2}:\d{2})$/.test(v) && Number.isFinite(Date.parse(v));
  if (!dated(terms.arrival) || !dated(terms.departure) || Date.parse(terms.departure) <= Date.parse(terms.arrival)) throw new Error('Use arrival before departure, with a UTC offset on each time.');
  try { new Intl.DateTimeFormat('en', { timeZone: terms.timezone }).format(now); } catch { throw new Error('Choose a valid timezone.'); }
  if (!Number.isSafeInteger(terms.amountMinor) || terms.amountMinor < 0 || !Number.isSafeInteger(terms.feesMinor) || terms.feesMinor < 0 || terms.feesMinor > terms.amountMinor || !/^[A-Z]{3}$/.test(terms.currency)) throw new Error('Enter a total and included fees as whole minor units, with a three-letter currency.');
  if (terms.options.length > 10 || terms.options.some(o => typeof o !== 'string' || o.length > 100)) throw new Error('Keep selected options bounded.');
  const refs = (evidence?.refs ?? []).slice(0,30).map(r => ({...r}));
  const questions = [...(evidence?.questions ?? [])].filter(q=>!q.startsWith('Confirm arrival, departure'));
  if (!refs.length) questions.push('No source references were available; these are owner-confirmed facts only.');
  if (refs.some(r => now - r.observedAt > 10 * 60 * 1000 || r.observedAt > now)) questions.push('Some source evidence is stale. Refresh before using the draft.');
  return { terms: structuredClone(terms), refs, questions: [...new Set(questions)], preparedAt: now, ownerConfirmedAt: now };
}
