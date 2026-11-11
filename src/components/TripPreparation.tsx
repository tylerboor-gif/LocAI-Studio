import { useEffect, useRef, useState } from 'react';
import { Button, ButtonRow, Disclosure, Field, Select, SettingRow, Toggle } from './ui';
import { nativeInvoke } from '../utils/tai/nativeClient';
import { type MailAccount } from '../utils/tai/senses/readers';
import { createTripDraft, readTripEvidence, type TripDraft, type TripEvidence, type TripSearch } from '../utils/tai/hands/tripPreparation';
import type { ParkingTerms } from '../utils/tai/hands/pilot';
const EMPTY: ParkingTerms = { site:'', airport:'', lot:'', arrival:'', departure:'', timezone:'', vehicle:'', options:[], amountMinor:0, feesMinor:0, currency:'USD', materialTerms:'' };
export function TripPreparation({ saved, onSave, active }: { saved?: TripDraft; onSave: (draft: TripDraft) => Promise<void>; active: boolean }) {
  const [terms, setTerms] = useState<ParkingTerms>(() => structuredClone(saved?.terms ?? EMPTY));
  const [search, setSearch] = useState<TripSearch>({ start:'', end:'', accountId:'', sender:'', subject:'' });
  const [accounts, setAccounts] = useState<MailAccount[]>([]), [evidence, setEvidence] = useState<TripEvidence | null>(null);
  const [confirmed, setConfirmed] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [savedAt, setSavedAt] = useState(saved?.preparedAt ?? 0);
  const controller = useRef<AbortController | null>(null);
  const cancel = () => { controller.current?.abort(); controller.current = null; setBusy(false); };
  useEffect(() => { if (!active) cancel(); return () => { controller.current?.abort(); }; }, [active]);
  useEffect(() => { const hide=()=>{if(document.hidden)cancel();}; document.addEventListener('visibilitychange',hide);return()=>document.removeEventListener('visibilitychange',hide); },[]);
  const update = <K extends keyof ParkingTerms>(key: K, value: ParkingTerms[K]) => { setTerms(t => ({ ...t, [key]: value })); setConfirmed(false); setSavedAt(0); };
  const query = <K extends keyof TripSearch>(key: K, value: TripSearch[K]) => { cancel(); setSearch(s=>({...s,[key]:value}));setEvidence(null);setConfirmed(false); };
  async function refreshAccounts() {
    setError(''); try { const {result}=await nativeInvoke<{accounts:MailAccount[]}>('senses','mail','accounts',{}, {deadlineMs:10000});setAccounts(result.accounts.filter(a=>a.enabled&&a.supported)); }
    catch(e){setError((e as Error).message);}
  }
  async function read() {
    cancel();const c=new AbortController();controller.current=c;setBusy(true);setError('');setEvidence(null);setConfirmed(false);
    try { const result=await readTripEvidence(search,c.signal);if(!c.signal.aborted)setEvidence(result); }
    catch(e){if(!c.signal.aborted)setError((e as Error).message);}
    finally {if(controller.current===c){controller.current=null;setBusy(false);}}
  }
  async function save() {
    setError('');try{const draft=createTripDraft(terms,evidence,confirmed);await onSave(draft);setSavedAt(draft.preparedAt);}
    catch(e){setError((e as Error).message);}
  }
  return <Disclosure title="Prepare a trip for review" data-trip-preparation>
    <p className="ui-note">Read a narrow Calendar/Mail window, then confirm your own trip facts. The draft stays on this Mac. The parking rehearsal uses dummy data; this draft cannot book or pay.</p>
    <Disclosure title="Find permitted trip evidence">
      <SettingRow label="From" help="Include a UTC offset, for example 2027-01-10T00:00-05:00." htmlFor="trip-search-from" control={<Field id="trip-search-from" width="md" value={search.start} onChange={e=>query('start',e.target.value)} />} />
      <SettingRow label="Until" help="At most 21 days after From." htmlFor="trip-search-until" control={<Field id="trip-search-until" width="md" value={search.end} onChange={e=>query('end',e.target.value)} />} />
      <SettingRow label="Mail account" help="Reads only this account, if you have permitted it." control={<Select label="Trip Mail account" width="md" value={search.accountId} options={[{value:'',label:'Choose an account'},...accounts.map(a=>({value:a.id,label:a.name}))]} onChange={v=>query('accountId',v)} />} />
      <SettingRow label="Sender contains" htmlFor="trip-search-sender" control={<Field id="trip-search-sender" width="md" maxLength={80} value={search.sender} onChange={e=>query('sender',e.target.value)} />} />
      <SettingRow label="Subject contains" help="Supply a sender or subject to narrow the search." htmlFor="trip-search-subject" control={<Field id="trip-search-subject" width="md" maxLength={80} value={search.subject} onChange={e=>query('subject',e.target.value)} />} />
      <ButtonRow><Button size="sm" variant="quiet" disabled={busy} onClick={()=>void refreshAccounts()}>Refresh accounts</Button><Button size="sm" disabled={busy} onClick={()=>void read()}>{busy?'Reading permitted sources…':'Read trip evidence'}</Button><Button size="sm" variant="danger" disabled={!busy} onClick={cancel}>Stop reading</Button></ButtonRow>
      {evidence&&<><p className="ui-note">Calendar: {evidence.calendar.state} · {evidence.calendar.events.length} candidates. Mail: {evidence.mail.state} · {evidence.mail.messages.length} candidates. Read {new Date(evidence.observedAt).toLocaleString()}.</p><ul>{evidence.calendar.events.map((e,i)=><li key={e.eventId??i}>{e.title} · {e.start} / {e.end} · {e.location}</li>)}{evidence.mail.messages.map(m=><li key={m.ref}>{m.subject} · {m.from} · {m.date} · {m.accountName??m.account}</li>)}</ul><ul>{evidence.questions.map(q=><li key={q}>{q}</li>)}</ul></>}
    </Disclosure>
    <Disclosure title="Review exact trip and parking terms">
      {([['site','Site'],['airport','Airport'],['lot','Lot'],['arrival','Arrival with UTC offset'],['departure','Departure with UTC offset'],['timezone','Timezone, such as America/New_York'],['vehicle','Vehicle you confirm'],['materialTerms','Current material terms']] as const).map(([key,label])=><SettingRow key={key} label={label} htmlFor={'trip-'+key} control={<Field id={'trip-'+key} width="md" maxLength={500} value={terms[key]} onChange={e=>update(key,e.target.value)} />} />)}
      <SettingRow label="Selected options" help="Comma-separated, as shown in the proposal." htmlFor="trip-options" control={<Field id="trip-options" width="md" value={terms.options.join(', ')} onChange={e=>update('options',e.target.value.split(',').map(s=>s.trim()).filter(Boolean))} />} />
      <SettingRow label="Total in minor units" help="USD: 7200 means $72.00, including all fees." htmlFor="trip-total" control={<Field id="trip-total" width="sm" type="number" min={0} step={1} value={terms.amountMinor} onChange={e=>update('amountMinor',Number(e.target.value))} />} />
      <SettingRow label="Included fees in minor units" htmlFor="trip-fees" control={<Field id="trip-fees" width="sm" type="number" min={0} step={1} value={terms.feesMinor} onChange={e=>update('feesMinor',Number(e.target.value))} />} />
      <SettingRow label="Currency" htmlFor="trip-currency" control={<Field id="trip-currency" width="sm" maxLength={3} value={terms.currency} onChange={e=>update('currency',e.target.value.toUpperCase())} />} />
    </Disclosure>
    <SettingRow label="I checked these exact details" help="Changing any field clears this confirmation. Saving also clears any pending simulation approval." control={<Toggle label="Trip details reviewed" checked={confirmed} onChange={setConfirmed} />} />
    <ButtonRow><Button size="sm" disabled={!confirmed||busy} onClick={()=>void save()}>Save reviewed trip draft</Button></ButtonRow>
    {savedAt>0&&<p className="ui-note" role="status">Saved for review {new Date(savedAt).toLocaleString()}. No booking or payment was authorized.</p>}
    {saved&&<Disclosure title="Saved draft uncertainties"><ul>{saved.questions.map(q=><li key={q}>{q}</li>)}</ul></Disclosure>}
    {error&&<p className="ui-alert" role="alert">{error}</p>}
  </Disclosure>;
}
