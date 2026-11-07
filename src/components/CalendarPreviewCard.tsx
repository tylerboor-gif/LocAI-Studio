// ── CalendarPreviewCard.tsx (v6.8.5 M6) — the only way a calendar event is created ──
// Shows exactly what would be written. Nothing is written until the owner ticks "create a real event" and confirms;
// the launcher's grant is bound to these exact fields.
// v6.8.6.2: the write runs through TAI's dispatcher. A repeat of the same event within a day asks "Do it again?" (the
// duplicate guard), and the event is checked afterwards through a calendar read; the result shows here when it is known.
import { useState } from 'react';
import { createConfirmedEvent, createConfirmedEventAgain, type CalendarPreview } from '../utils/tai/senses/calendar';
import { activityEntry } from '../utils/tai/activity/client';
import { SettingRow, Toggle } from './ui';

export function CalendarPreviewCard({ preview, onCreated }: { preview: CalendarPreview; onCreated?: (calendar: string) => void }) {
  const [real, setReal] = useState(false);
  const [state, setState] = useState<{ phase: 'idle' | 'writing' | 'done' | 'failed' | 'duplicate'; text: string }>({ phase: 'idle', text: '' });
  const [check, setCheck] = useState('');
  const created = (r: { calendar: string; activityId?: string; pendingVerification?: Promise<unknown> | null }) => {
    setState({ phase: 'done', text: `Created in ${r.calendar || 'your default calendar'}.` }); onCreated?.(r.calendar);
    if (r.activityId && r.pendingVerification) { setCheck('Checking…'); void r.pendingVerification.then(() => activityEntry(r.activityId!)).then(e => setCheck(e.outcome === 'verified' ? 'Verified: it is on your calendar.' : e.outcome === 'needs-owner-look' ? 'Needs your look: the calendar shows something close, not exactly this.' : `Unverified: ${e.outcomeReason ?? 'not found yet'}. It is in TAI Activity.`)).catch(() => setCheck('')); }
  };
  const confirm = async () => {
    setState({ phase: 'writing', text: '' });
    try {
      const r = await createConfirmedEvent(preview);
      if (r.duplicate) { setState({ phase: 'duplicate', text: `You already have ${r.duplicate.title} from ${new Date(r.duplicate.at).toLocaleString()}. Do it again?` }); return; }
      created(r);
    } catch (e) { setState({ phase: 'failed', text: (e as Error).message }); }
  };
  const again = async () => { setState({ phase: 'writing', text: '' }); try { created(await createConfirmedEventAgain(preview)); } catch (e) { setState({ phase: 'failed', text: (e as Error).message }); } };
  return (
    <div className="ncl-preview" data-calendar-preview>
      <p><strong>{preview.title}</strong></p>
      <p>{preview.summary.split(' · ').slice(1).join(' · ')}</p>
      {preview.notes && <p className="ncl-fine">{preview.notes}</p>}
      {/* v6.8.6.4 Gate 5: the shared Toggle, not a raw checkbox. */}
      <SettingRow label="Create a real event in my calendar" control={<Toggle label="Create a real event in my calendar" checked={real} disabled={state.phase === 'writing' || state.phase === 'done'} onChange={setReal} />} />
      <button type="button" className="tai-pill" disabled={!real || state.phase === 'writing' || state.phase === 'done'} onClick={() => void confirm()}>{state.phase === 'writing' ? 'Creating…' : 'Confirm and create'}</button>
      {state.text && <p role="status" data-calendar-result={state.phase}>{state.text}{check && <> <span className="tai-chip" data-calendar-check>{check}</span></>}</p>}
      {state.phase === 'duplicate' && <span className="ncl-actions"><button type="button" className="tai-pill" onClick={() => void again()}>Add it again</button><button type="button" className="tai-pill" onClick={() => setState({ phase: 'idle', text: '' })}>Keep the one I have</button></span>}
    </div>
  );
}
