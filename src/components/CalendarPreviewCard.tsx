// ── CalendarPreviewCard.tsx (v6.8.5 M6) — the only way a calendar event is created ──
// Shows exactly what would be written. Nothing is written until the owner ticks "create a real event" and confirms;
// the launcher's grant is bound to these exact fields.
import { useState } from 'react';
import { createConfirmedEvent, type CalendarPreview } from '../utils/tai/senses/calendar';

export function CalendarPreviewCard({ preview, onCreated }: { preview: CalendarPreview; onCreated?: (calendar: string) => void }) {
  const [real, setReal] = useState(false);
  const [state, setState] = useState<{ phase: 'idle' | 'writing' | 'done' | 'failed'; text: string }>({ phase: 'idle', text: '' });
  const confirm = async () => {
    setState({ phase: 'writing', text: '' });
    try { const r = await createConfirmedEvent(preview); setState({ phase: 'done', text: `Created in ${r.calendar || 'your default calendar'}.` }); onCreated?.(r.calendar); }
    catch (e) { setState({ phase: 'failed', text: (e as Error).message }); }
  };
  return (
    <div className="ncl-preview" data-calendar-preview>
      <p><strong>{preview.title}</strong></p>
      <p>{preview.summary.split(' · ').slice(1).join(' · ')}</p>
      {preview.notes && <p className="ncl-fine">{preview.notes}</p>}
      <label><input type="checkbox" checked={real} disabled={state.phase === 'writing' || state.phase === 'done'} onChange={e => setReal(e.target.checked)} /> Create a real event in my calendar</label>
      <button type="button" className="tai-pill" disabled={!real || state.phase === 'writing' || state.phase === 'done'} onClick={() => void confirm()}>{state.phase === 'writing' ? 'Creating…' : 'Confirm and create'}</button>
      {state.text && <p role="status" data-calendar-result={state.phase}>{state.text}</p>}
    </div>
  );
}
