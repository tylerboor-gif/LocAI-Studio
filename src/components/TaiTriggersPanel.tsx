// ── TaiTriggersPanel.tsx (v6.8.6.3 Stage 3 Gate G) — What TAI can do → Triggers; TAI Activity → Waiting for your approval ──
// The owner's triggers: create (when it starts, what TAI does, quiet hours, where it is delivered, whether anything may
// leave this Mac), pause, run now, delete, next and last run, and the recent runs (missed, held by quiet hours, waiting
// for approval, done). The morning brief is built in and off until the owner turns it on. Pending approvals filed by
// unattended runs are answered here by the owner (Approve runs it now, through the dispatcher, as the owner's own
// confirmed request; Decline records it). Nothing here runs on render: the launcher is read when shown and on Refresh.
import { useCallback, useEffect, useState } from 'react';
import * as api from '../utils/tai/triggers/client';
import { triggerChoices } from '../utils/tai/triggers/runner';
import { dispatchCapability, confirmCapabilityRun } from '../utils/tai/capabilities/dispatch';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const when = (t: number | null | undefined) => (t ? new Date(t).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—');
const STATUS: Record<string, string> = { done: 'Done', failed: 'Failed', refused: 'Not done', 'waiting-approval': 'Waiting for your approval', missed: 'Missed', 'held-quiet': 'Held (quiet hours)', skipped: 'Skipped', queued: 'Queued', running: 'Running', interrupted: 'Interrupted', cancelled: 'Cancelled' };
const startsWith = (t: api.TaiTrigger) => t.kind === 'schedule' && t.schedule ? `${t.schedule.time} on ${t.schedule.days.length === 7 ? 'every day' : t.schedule.days.map(d => DAYS[d]).join(', ')}`
  : t.kind === 'calendar' && t.calendar ? `${t.calendar.minutesBefore} min before ${t.calendar.match ? `events with “${t.calendar.match}”` : 'each event'}` : 'From your shortcut (Remote TAI)';
const does = (t: api.TaiTrigger) => t.action.kind === 'brief' ? 'Morning brief' : t.action.kind === 'instruction' ? `Says: “${t.action.text}”` : `Runs: ${t.action.capabilityId}`;
function notifyState(): string { const N = (globalThis as { Notification?: { permission: string } }).Notification; return !N ? 'Not available in this window' : N.permission === 'granted' ? 'Allowed' : N.permission === 'denied' ? 'Blocked (change it in System Settings → Notifications)' : 'Not allowed yet'; }

type Draft = { id?: string; name: string; kind: api.TriggerKind; time: string; days: number[]; minutesBefore: number; match: string; actionKind: 'brief' | 'instruction' | 'capability'; text: string; capabilityId: string; quiet: boolean; quietStart: string; quietEnd: string; mac: boolean; remote: boolean; next: boolean; allowEgress: boolean; weather: boolean; lat: string; lon: string };
const blank: Draft = { name: '', kind: 'schedule', time: '08:00', days: [1, 2, 3, 4, 5], minutesBefore: 30, match: '', actionKind: 'instruction', text: '', capabilityId: '', quiet: false, quietStart: '22:00', quietEnd: '07:00', mac: true, remote: false, next: true, allowEgress: false, weather: false, lat: '', lon: '' };
const toDraft = (t: api.TaiTrigger): Draft => { const w = t.standing.find(s => s.capabilityId === 'retrieval.weather')?.args as { latitude?: number; longitude?: number } | undefined; return { ...blank, id: t.id, name: t.name, kind: t.kind, time: t.schedule?.time ?? '08:00', days: t.schedule?.days ?? [1, 2, 3, 4, 5], minutesBefore: t.calendar?.minutesBefore ?? 30, match: t.calendar?.match ?? '', actionKind: t.action.kind, text: t.action.kind === 'instruction' ? t.action.text : '', capabilityId: t.action.kind === 'capability' ? t.action.capabilityId : '', quiet: !!t.quietHours, quietStart: t.quietHours?.start ?? '22:00', quietEnd: t.quietHours?.end ?? '07:00', mac: t.delivery.mac, remote: t.delivery.remote, next: t.delivery.nextConversation, allowEgress: t.allowEgress, weather: !!w, lat: w?.latitude != null ? String(w.latitude) : '', lon: w?.longitude != null ? String(w.longitude) : '' }; };
function fromDraft(d: Draft): Partial<api.TaiTrigger> {
  const lat = Number(d.lat), lon = Number(d.lon), weatherOk = d.weather && d.lat !== '' && d.lon !== '' && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
  return { ...(d.id ? { id: d.id } : {}), name: d.name, kind: d.kind, schedule: d.kind === 'schedule' ? { time: d.time, days: d.days } : null, calendar: d.kind === 'calendar' ? { minutesBefore: d.minutesBefore, match: d.match } : null,
    action: d.actionKind === 'brief' ? { kind: 'brief' } : d.actionKind === 'instruction' ? { kind: 'instruction', text: d.text } : { kind: 'capability', capabilityId: d.capabilityId, args: {} },
    quietHours: d.quiet ? { start: d.quietStart, end: d.quietEnd } : null, delivery: { mac: d.mac, remote: d.remote, nextConversation: d.next }, allowEgress: d.allowEgress,
    standing: weatherOk ? [{ capabilityId: 'retrieval.weather', args: { latitude: lat, longitude: lon, nonCommercial: true } }] : [] };
}

export function TaiTriggersPanel() {
  const [v, setV] = useState<api.TriggersView | null>(null), [error, setError] = useState(''), [draft, setDraft] = useState<Draft | null>(null), [busy, setBusy] = useState(false), [, setTick] = useState(0);
  const refresh = useCallback(async () => { try { setV(await api.triggersView()); setError(''); } catch (e) { setError(`Triggers could not be read: ${(e as Error).message}`); } }, []);
  useEffect(() => { const t = setTimeout(() => void refresh(), 0); return () => clearTimeout(t); }, [refresh]);
  const act = async (f: () => Promise<api.TriggersView | unknown>) => { setBusy(true); try { const r = await f(); if (r && typeof r === 'object' && Array.isArray((r as api.TriggersView).triggers) && Array.isArray((r as api.TriggersView).runs) && Array.isArray((r as api.TriggersView).pending)) setV(r as api.TriggersView); else await refresh(); setError(''); return true; } catch (e) { setError((e as Error).message); return false; } finally { setBusy(false); } };
  const choices = draft?.actionKind === 'capability' ? triggerChoices() : [];
  const d = draft;
  return (
    <section className="dl-surface ncl" data-tai-triggers aria-labelledby="tai-triggers-h">
      <h2 id="tai-triggers-h">Triggers</h2>
      <p>Things TAI does by himself at a time, before calendar events, or when your shortcut asks. They run on this Mac while LocAI is open, keep everything on this Mac unless you allow otherwise, never use the microphone, screen or camera, never spend, and never send or delete without you: those wait for your approval in TAI Activity. A run missed while LocAI was closed is reported, not run late.</p>
      {error && <p role="alert" className="ncl-smoke" data-smoke-status="fail">{error}</p>}
      <dl className="ncl-facts"><dt>Mac notifications</dt><dd data-trigger-notify>{notifyState()} {notifyState() === 'Not allowed yet' && <button type="button" className="btn btn-ghost" onClick={() => void (globalThis as { Notification?: { requestPermission?: () => Promise<string> } }).Notification?.requestPermission?.().then(() => setTick(x => x + 1))}>Allow</button>}</dd></dl>
      {!v ? <p>Reading…</p> : <>
        {v.loadError && <p role="alert">{v.loadError}</p>}
        <ul className="ncl-list tai-trigger-list">{v.triggers.map(t => <li key={t.id} data-trigger={t.id} data-trigger-enabled={t.enabled ? 'on' : 'off'}>
          <strong>{t.name}</strong> · {startsWith(t)} · {does(t)}{t.quietHours ? ` · quiet ${t.quietHours.start}–${t.quietHours.end}` : ''}{t.allowEgress ? ' · may use the internet' : ''}
          <div className="ncl-fine">{t.enabled ? `Next: ${t.kind === 'schedule' ? when(t.nextRunAt) : t.kind === 'calendar' ? 'checked every few minutes' : 'when your shortcut asks'}` : 'Paused'} · Last: {t.lastRun ? `${STATUS[t.lastRun.status] ?? t.lastRun.status} ${when(t.lastRun.at)}${t.lastRun.summary ? ` — ${t.lastRun.summary}` : ''}` : 'never'}</div>
          <div className="tl-actions">
            <button type="button" className="btn btn-ghost" disabled={busy} data-trigger-toggle onClick={() => void act(() => api.enableTrigger(t.id, !t.enabled))}>{t.enabled ? 'Pause' : 'Turn on'}</button>
            <button type="button" className="btn btn-ghost" disabled={busy || t.running} onClick={() => void act(() => api.runTriggerNow(t.id))}>Run now</button>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setDraft(toDraft(t))}>Edit</button>
            {!t.builtin && <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => { if (confirm(`Delete ${t.name}?`)) void act(() => api.deleteTrigger(t.id)); }}>Delete</button>}
          </div></li>)}</ul>
        {!d && <div className="tl-actions"><button type="button" className="btn btn-primary" onClick={() => setDraft({ ...blank })}>New trigger</button><button type="button" className="btn btn-ghost" onClick={() => void refresh()}>Refresh</button></div>}
        {d && <form className="tai-trigger-form" data-trigger-form onSubmit={e => { e.preventDefault(); void act(() => api.saveTrigger(fromDraft(d))).then(ok => { if (ok) setDraft(null); }); }}>
          <label className="ncl-fine">Name<input value={d.name} maxLength={60} onChange={e => setDraft({ ...d, name: e.target.value })} required /></label>
          {d.id !== 'trg-morning-brief' && <fieldset><legend>When it starts</legend>
            {(['schedule', 'calendar', 'external'] as const).map(k => <label key={k}><input type="radio" checked={d.kind === k} onChange={() => setDraft({ ...d, kind: k })} /> {k === 'schedule' ? 'At a time' : k === 'calendar' ? 'Before calendar events' : 'From my shortcut'}</label>)}
          </fieldset>}
          {d.kind === 'schedule' && <div className="tai-trigger-row"><label>Time<input type="time" value={d.time} onChange={e => setDraft({ ...d, time: e.target.value })} /></label>
            <span>{DAYS.map((n, i) => <label key={n}><input type="checkbox" checked={d.days.includes(i)} onChange={e => setDraft({ ...d, days: e.target.checked ? [...d.days, i] : d.days.filter(x => x !== i) })} />{n}</label>)}</span></div>}
          {d.kind === 'calendar' && <div className="tai-trigger-row"><label>Minutes before<input type="number" min={5} max={240} value={d.minutesBefore} onChange={e => setDraft({ ...d, minutesBefore: Number(e.target.value) })} /></label><label>Events whose title contains<input value={d.match} maxLength={60} placeholder="(any event)" onChange={e => setDraft({ ...d, match: e.target.value })} /></label>
            <p className="ncl-fine">Uses your standing calendar read (Native capabilities). If it is off, nothing is read and nothing fires.</p></div>}
          {d.kind === 'external' && <p className="ncl-fine">Your shortcut calls <code>/remote/api/trigger</code> with this trigger’s name, using its paired credential (see the Ask TAI recipe).</p>}
          {d.id !== 'trg-morning-brief' && <fieldset><legend>What TAI does</legend>
            <label><input type="radio" checked={d.actionKind === 'instruction'} onChange={() => setDraft({ ...d, actionKind: 'instruction' })} /> Tell me something (written on this Mac, no actions)</label>
            <label><input type="radio" checked={d.actionKind === 'capability'} onChange={() => setDraft({ ...d, actionKind: 'capability' })} /> Use one of TAI’s capabilities</label>
            <label><input type="radio" checked={d.actionKind === 'brief'} onChange={() => setDraft({ ...d, actionKind: 'brief' })} /> A brief (calendar, follow-ups)</label>
          </fieldset>}
          {d.actionKind === 'instruction' && <label className="ncl-fine">What to say<input value={d.text} maxLength={400} onChange={e => setDraft({ ...d, text: e.target.value })} /></label>}
          {d.actionKind === 'capability' && <label className="ncl-fine">Capability<select value={d.capabilityId} onChange={e => setDraft({ ...d, capabilityId: e.target.value })}><option value="">Choose…</option>{choices.map(c => <option key={c.id} value={c.id}>{c.title} — {c.note}</option>)}</select></label>}
          {d.actionKind === 'brief' && <fieldset><legend>Weather in the brief</legend>
            <label><input type="checkbox" checked={d.weather} onChange={e => setDraft({ ...d, weather: e.target.checked, allowEgress: e.target.checked || d.allowEgress })} /> Include current weather (Open-Meteo, free non-commercial: these coordinates and your IP leave this Mac each run)</label>
            {d.weather && <div className="tai-trigger-row"><label>Latitude<input inputMode="decimal" value={d.lat} onChange={e => setDraft({ ...d, lat: e.target.value })} /></label><label>Longitude<input inputMode="decimal" value={d.lon} onChange={e => setDraft({ ...d, lon: e.target.value })} /></label></div>}
          </fieldset>}
          <fieldset><legend>Quiet hours</legend><label><input type="checkbox" checked={d.quiet} onChange={e => setDraft({ ...d, quiet: e.target.checked })} /> Don’t run between</label>
            {d.quiet && <span className="tai-trigger-row"><input type="time" aria-label="Quiet from" value={d.quietStart} onChange={e => setDraft({ ...d, quietStart: e.target.value })} /> and <input type="time" aria-label="Quiet until" value={d.quietEnd} onChange={e => setDraft({ ...d, quietEnd: e.target.value })} /></span>}</fieldset>
          <fieldset><legend>Deliver to</legend>
            <label><input type="checkbox" checked={d.mac} onChange={e => setDraft({ ...d, mac: e.target.checked })} /> A Mac notification</label>
            <label><input type="checkbox" checked={d.remote} onChange={e => setDraft({ ...d, remote: e.target.checked })} /> My phone’s Remote TAI page</label>
            <label><input type="checkbox" checked={d.next} onChange={e => setDraft({ ...d, next: e.target.checked })} /> TAI tells me when I next talk to him</label></fieldset>
          <label className="ncl-fine"><input type="checkbox" checked={d.allowEgress} onChange={e => setDraft({ ...d, allowEgress: e.target.checked })} /> Allow this trigger to use things that leave this Mac (off by default; cloud lanes and paid models never run from a trigger’s approval)</label>
          <div className="tl-actions"><button type="submit" className="btn btn-primary" disabled={busy}>Save</button><button type="button" className="btn btn-ghost" onClick={() => setDraft(null)}>Cancel</button></div>
        </form>}
        <details className="taui-fold"><summary>Recent runs</summary>
          <ul className="ncl-list">{v.runs.length ? v.runs.slice(0, 20).map(r => <li key={r.id} data-trigger-run={r.status}><strong>{r.name}</strong> · {STATUS[r.status] ?? r.status} · {when(r.scheduledFor ?? r.at)}{r.by ? ` · ${r.by}` : ''}{r.summary ? <div className="ncl-fine">{r.summary}</div> : null}
            {r.actions.length > 0 && <div className="ncl-fine">{r.actions.map(a => `${a.title}: ${a.state}`).join(' · ')}</div>}</li>) : <li>No runs yet.</li>}</ul>
        </details>
      </>}
    </section>
  );
}

/** TAI Activity → actions unattended triggers could not take without you. */
export function TaiTriggerApprovals() {
  const [list, setList] = useState<api.TriggerPending[]>([]), [msg, setMsg] = useState(''), [busy, setBusy] = useState('');
  const refresh = useCallback(async () => { try { setList((await api.triggersView()).pending.filter(p => p.status === 'waiting')); } catch { /* the Triggers panel reports launcher errors */ } }, []);
  useEffect(() => { const t = setTimeout(() => void refresh(), 0); return () => clearTimeout(t); }, [refresh]);
  if (!list.length && !msg) return null;
  const decide = async (p: api.TriggerPending, approve: boolean) => {
    setBusy(p.id);
    try {
      if (!approve) { await api.resolveTriggerPending(p.id, 'declined'); setMsg(`Declined: ${p.title} (${p.name}). Nothing was done.`); return; }
      // The owner's click here is the confirmation for exactly these arguments (single use, two minutes).
      const r = await dispatchCapability({ id: p.capabilityId, args: p.args, requestedBy: 'owner-intent', confirmation: confirmCapabilityRun(p.capabilityId, p.args), why: `Approved from trigger ${p.name}` });
      await api.resolveTriggerPending(p.id, 'approved', `${r.status}: ${r.reason}`);
      setMsg(r.status === 'ran' ? `${p.title} ran (approved by you from ${p.name}). TAI Activity has the record.` : `${p.title}: ${r.reason}`);
    } catch (e) { setMsg((e as Error).message); } finally { setBusy(''); void refresh(); }
  };
  return (
    <section className="dl-surface ncl" data-tai-trigger-approvals aria-labelledby="tai-trigger-approvals-h">
      <h2 id="tai-trigger-approvals-h">Waiting for your approval</h2>
      <p className="ncl-fine">Actions your triggers could not take by themselves. Nothing has happened yet.</p>
      {msg && <p role="status">{msg}</p>}
      <ul className="ncl-list">{list.map(p => <li key={p.id} data-trigger-pending={p.id}><strong>{p.title}</strong> · from {p.name} · {when(p.at)} (expires {when(p.expiresAt)})
        <dl className="ncl-facts">{p.fields.flatMap(f => [<dt key={`${f.label}-t`}>{f.label}</dt>, <dd key={`${f.label}-d`}>{f.value}</dd>])}</dl>
        <div className="tl-actions"><button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => void decide(p, true)}>Approve and run</button><button type="button" className="btn btn-ghost" disabled={!!busy} onClick={() => void decide(p, false)}>Decline</button></div></li>)}</ul>
    </section>
  );
}
