import { TaiBoard } from './TaiWorkspaceFrame';
// ── TaiTriggersPanel.tsx (v6.8.6.3 Stage 3 Gate G) — What TAI can do → Triggers; TAI Activity → Waiting for your approval ──
// The owner's triggers: create (when it starts, what TAI does, quiet hours, where it is delivered, whether anything may
// leave this Mac), pause, run now, delete, next and last run, and the recent runs (missed, held by quiet hours, waiting
// for approval, done). The morning brief is built in and off until the owner turns it on. Pending approvals filed by
// unattended runs are answered here by the owner (Approve runs it now, through the dispatcher, as the owner's own
// confirmed request; Decline records it). Nothing here runs on render: the launcher is read when shown and on Refresh.
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import * as api from '../utils/tai/triggers/client';
import { triggerChoices } from '../utils/tai/triggers/runner';
import { declaredCapability } from '../utils/tai/capabilities/declared';
import { approvalSummary } from '../utils/tai/origin/approvalSummary';
import { decideTriggerPending } from '../utils/tai/triggers/approvals';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const when = (t: number | null | undefined) => (t ? new Date(t).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—');
const STATUS: Record<string, string> = { done: 'Done', approved: 'Approved · preparing', executing: 'Executing approved action', verified: 'Done · verified', unknown: 'Outcome unknown', expired: 'Expired', declined: 'Declined · no action executed', duplicate: 'Duplicate · not repeated', failed: 'Failed', refused: 'Not done', 'waiting-approval': 'Waiting for your approval', missed: 'Missed', 'held-quiet': 'Held (quiet hours)', skipped: 'Skipped', queued: 'Queued', running: 'Running', interrupted: 'Interrupted', cancelled: 'Cancelled' };
const startsWith = (t: api.TaiTrigger) => t.kind === 'schedule' && t.schedule ? `${t.schedule.time} on ${t.schedule.days.length === 7 ? 'every day' : t.schedule.days.map(d => DAYS[d]).join(', ')}`
  : t.kind === 'calendar' && t.calendar ? `${t.calendar.minutesBefore} min before ${t.calendar.match ? `events with “${t.calendar.match}”` : 'each event'}` : 'From your shortcut (Remote TAI)';
const does = (t: api.TaiTrigger) => t.action.kind === 'brief' ? 'Morning brief' : t.action.kind === 'instruction' ? `Says: “${t.action.text}”` : `Runs: ${t.action.capabilityId}`;
function notifyState(): string { const N = (globalThis as { Notification?: { permission: string } }).Notification; return !N ? 'Not available in this window' : N.permission === 'granted' ? 'Browser allowed · OS delivery unconfirmed' : N.permission === 'denied' ? 'Blocked (change it in System Settings → Notifications)' : 'Not allowed yet'; }

type Draft = { id?: string; name: string; kind: api.TriggerKind; time: string; days: number[]; minutesBefore: number; match: string; actionKind: 'brief' | 'instruction' | 'capability'; text: string; capabilityId: string; args: Record<string, unknown>; quiet: boolean; quietStart: string; quietEnd: string; mac: boolean; remote: boolean; next: boolean; allowEgress: boolean; weather: boolean; lat: string; lon: string };
const blank: Draft = { name: '', kind: 'schedule', time: '08:00', days: [1, 2, 3, 4, 5], minutesBefore: 30, match: '', actionKind: 'instruction', text: '', capabilityId: '', args: {}, quiet: false, quietStart: '22:00', quietEnd: '07:00', mac: true, remote: false, next: true, allowEgress: false, weather: false, lat: '', lon: '' };
const toDraft = (t: api.TaiTrigger): Draft => { const w = t.standing.find(s => s.capabilityId === 'retrieval.weather')?.args as { latitude?: number; longitude?: number } | undefined; return { ...blank, id: t.id, name: t.name, kind: t.kind, time: t.schedule?.time ?? '08:00', days: t.schedule?.days ?? [1, 2, 3, 4, 5], minutesBefore: t.calendar?.minutesBefore ?? 30, match: t.calendar?.match ?? '', actionKind: t.action.kind, text: t.action.kind === 'instruction' ? t.action.text : '', capabilityId: t.action.kind === 'capability' ? t.action.capabilityId : '', args: t.action.kind === 'capability' ? structuredClone(t.action.args) : {}, quiet: !!t.quietHours, quietStart: t.quietHours?.start ?? '22:00', quietEnd: t.quietHours?.end ?? '07:00', mac: t.delivery.mac, remote: t.delivery.remote, next: t.delivery.nextConversation, allowEgress: t.allowEgress, weather: !!w, lat: w?.latitude != null ? String(w.latitude) : '', lon: w?.longitude != null ? String(w.longitude) : '' }; };
function fromDraft(d: Draft): Partial<api.TaiTrigger> {
  const lat = Number(d.lat), lon = Number(d.lon), weatherOk = d.weather && d.lat !== '' && d.lon !== '' && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
  return { ...(d.id ? { id: d.id } : {}), name: d.name, kind: d.kind, schedule: d.kind === 'schedule' ? { time: d.time, days: d.days } : null, calendar: d.kind === 'calendar' ? { minutesBefore: d.minutesBefore, match: d.match } : null,
    action: d.actionKind === 'brief' ? { kind: 'brief' } : d.actionKind === 'instruction' ? { kind: 'instruction', text: d.text } : { kind: 'capability', capabilityId: d.capabilityId, args: d.args },
    quietHours: d.quiet ? { start: d.quietStart, end: d.quietEnd } : null, delivery: { mac: d.mac, remote: d.remote, nextConversation: d.next }, allowEgress: d.allowEgress,
    standing: weatherOk ? [{ capabilityId: 'retrieval.weather', args: { latitude: lat, longitude: lon, nonCommercial: true } }] : [] };
}


/** One read loop per visible workbench; sequential polls, cleaned on unmount, and an immediate shared refresh after decisions. */
const watchers = new Set<() => void>();
const changed = () => { for (const w of watchers) w(); };
function useTriggerView(enabled = true) {
  const [v, setV] = useState<api.TriggersView | null>(null), [error, setError] = useState('');
  const live = useRef(false), reading = useRef(false);
  const refresh = useCallback(async () => {
    if (reading.current || !live.current) return;
    reading.current = true;
    try { const next = await api.triggersView(); if (live.current) { setV(next); setError(''); } }
    catch (e) { if (live.current) setError((e as Error).message); }
    finally { reading.current = false; }
  }, []);
  useEffect(() => {
    if (!enabled) return;
    live.current = true; let timer: ReturnType<typeof setTimeout>;
    const tick = async () => { await refresh(); if (live.current) timer = setTimeout(tick, 2000); };
    const onChange = () => void refresh(); watchers.add(onChange); void tick();
    return () => { live.current = false; clearTimeout(timer); watchers.delete(onChange); };
  }, [refresh, enabled]);
  return { v, setV, error, setError, refresh };
}

export function TaiTriggersPanel() {
  const { v, setV, error, setError, refresh } = useTriggerView();
  const [selected, setSelected] = useState<string | null>(null), [draft, setDraft] = useState<Draft | null>(null), [busy, setBusy] = useState(false), [message, setMessage] = useState('');
  const titleId = useId();
  const current = v?.triggers.find(t => t.id === selected) ?? v?.triggers[0];
  const act = async (f: () => Promise<api.TriggersView>) => {
    setBusy(true); setError('');
    try { const next = await f(); setV(next); changed(); return true; }
    catch (e) { setError((e as Error).message); return false; }
    finally { setBusy(false); }
  };
  return <section className="tai-automations" data-tai-triggers aria-labelledby={titleId}>
    <header className="tai-workbench-head"><div><p className="ttune-eyebrow">Personal workflows</p><h2 id={titleId}>Automations</h2><p>At the right moment, through the permissions you chose.</p></div><button type="button" className="btn btn-primary" onClick={() => setDraft({ ...blank, args: {} })}>New automation</button></header>
    {error && <p role="alert" className="ttune-banner is-error">{error}</p>}{v?.loadError && <p role="alert">{v.loadError}</p>}
    {message && <p role="status">{message}</p>}
    <TaiBoard id="automations" panels={[
      { id: 'notifications', title: 'Notification health', span: 6, content: <section className="tai-automation-health"><div><strong>Mac notifications</strong><p data-trigger-notify>{notifyState()}</p>{notifyState() === 'Not allowed yet' && <button type="button" className="btn btn-primary" onClick={() => void (globalThis as { Notification?: { requestPermission?: () => Promise<string> } }).Notification?.requestPermission?.().then(() => setMessage(`Notifications: ${notifyState()}`)).catch(e => setError(String(e)))}>Enable notifications</button>}<small>For visible banners, check this browser in macOS Notifications and Focus. Browser acceptance alone cannot confirm a banner appeared.</small></div></section> },
      { id: 'execution', title: 'Execution & permissions', span: 6, content: <section className="tai-automation-health"><div><strong>Permissions &amp; execution</strong><p>LocAI and its window must be open. Calendar automations need your standing calendar read in Native capabilities.</p><small>Send and delete always wait for your approval. No microphone, screen, camera or spending. Scheduled runs missed while LocAI was closed are skipped.</small></div></section> },
      { id: 'workflows', title: 'Automations & approvals', span: 12, content: (<>    {!v ? <p role="status">Reading automations…</p> : <div className="tai-automation-workbench">
      <nav className="tai-automation-list" aria-label="Your automations">
        {v.triggers.map(t => <button type="button" key={t.id} data-trigger={t.id} data-trigger-enabled={t.enabled ? 'on' : 'off'} aria-pressed={current?.id === t.id} onClick={() => { setSelected(t.id); setDraft(null); }}>
          <span className="tai-automation-name">{t.name}<span className="tai-chip">{t.enabled ? 'On' : 'Paused'}</span></span><span>{startsWith(t)}</span><small>{t.running ? 'Run in progress…' : t.lastRun ? STATUS[t.lastRun.status] ?? t.lastRun.status : 'No runs yet'}</small>
        </button>)}
        <button type="button" className="locai-pill" onClick={() => void refresh()}>Refresh</button>
      </nav>
      <div className="tai-automation-detail">
        {draft ? <AutomationEditor initial={draft} busy={busy} onCancel={() => setDraft(null)} onSave={async d => { const ok = await act(() => api.saveTrigger(fromDraft(d))); if (ok) { setDraft(null); setMessage('Automation saved. Existing approval rules still apply.'); } }} /> : current && <>
          <header className="tai-workbench-head"><div><p className="ttune-eyebrow">{current.builtin ? 'Built-in workflow' : 'Your workflow'}</p><h3>{current.name}</h3><p>{does(current)}</p></div><span className="tai-chip">{current.enabled ? 'On' : 'Paused'}</span></header>
          <dl className="tai-automation-facts"><div><dt>When</dt><dd>{startsWith(current)}</dd></div><div><dt>Next</dt><dd>{current.enabled ? current.kind === 'schedule' ? when(current.nextRunAt) : 'Waiting for its start condition' : 'Paused'}</dd></div><div><dt>Last outcome</dt><dd role="status">{current.running ? 'Queued or running…' : current.lastRun ? `${STATUS[current.lastRun.status] ?? current.lastRun.status} · ${when(current.lastRun.at)}` : 'Not run yet'}{current.lastRun?.summary && <p>{current.lastRun.summary}</p>}</dd></div><div><dt>Deliver</dt><dd>{[current.delivery.mac && 'Mac notification', current.delivery.remote && 'Remote TAI', current.delivery.nextConversation && 'Next conversation'].filter(Boolean).join(' · ') || 'Activity only'}</dd></div></dl>
          <div className="tl-actions">
            <button type="button" className="btn btn-ghost" disabled={busy} data-trigger-toggle onClick={() => void act(() => api.enableTrigger(current.id, !current.enabled))}>{current.enabled ? 'Pause' : 'Turn on'}</button>
            <button type="button" className="btn btn-primary" disabled={busy || current.running} onClick={() => { setMessage(`${current.name}: requesting a run…`); void act(() => api.runTriggerNow(current.id)).then(ok => setMessage(ok ? `${current.name}: queued. Progress and completion update here automatically.` : 'The run could not be queued.')); }}>{current.running ? 'Run in progress…' : 'Run now'}</button>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setDraft(toDraft(current))}>Edit</button>
            {!current.builtin && <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => { if (confirm(`Delete ${current.name}?`)) void act(() => api.deleteTrigger(current.id)); }}>Delete</button>}
          </div>
          <TaiTriggerApprovals triggerId={current.id} view={v} onChange={() => { changed(); void refresh(); }} />
          <section aria-label="Run history"><h4>Recent runs</h4><ul className="tai-automation-runs">{v.runs.filter(r => r.triggerId === current.id).slice(0, 20).map(r => <li key={r.id} data-trigger-run={r.status}><div><strong>{STATUS[r.status] ?? r.status}</strong><time>{when(r.at)}</time></div><p>{r.summary}</p><small>Scheduled: {when(r.scheduledFor)}{r.finishedAt ? ` · Finished: ${when(r.finishedAt)}` : ''}{r.by ? ` · ${r.by}` : ''}</small>{r.delivered?.mac && <p>Mac notification: {r.delivered.mac === 'shown' ? 'Legacy browser request accepted; visible delivery unconfirmed' : r.delivered.mac}</p>}{r.actions.map((a, i) => <details key={`${a.capabilityId}-${i}`}><summary>{a.title} · {a.state}</summary><p>{a.detail || 'See TAI Activity for the dispatcher receipt and verification.'}</p></details>)}</li>)}</ul>{!v.runs.some(r => r.triggerId === current.id) && <p>No runs yet. Run now uses the same permissions as a scheduled run.</p>}</section>
        </>}
      </div>
    </div>}</>) },
    ]} />
  </section>;
}

function AutomationEditor({ initial, busy, onCancel, onSave }: { initial: Draft; busy: boolean; onCancel: () => void; onSave: (d: Draft) => Promise<void> }) {
  const [d, setDraft] = useState(initial), [step, setStep] = useState(0), [error, setError] = useState('');
  const heading = useRef<HTMLHeadingElement>(null), id = useId();
  const update = (v: Partial<Draft>) => setDraft({ ...d, ...v });
  const capability = declaredCapability(d.capabilityId), fields = capability && 'fields' in capability.inputs ? capability.inputs.fields : [];
  const choices = triggerChoices();
  const go = (n: number) => { setStep(n); setTimeout(() => heading.current?.focus(), 0); };
  const problems = () => {
    if (!d.name.trim()) return 'Give this automation a name.';
    if (d.kind === 'schedule' && !d.days.length) return 'Choose at least one day.';
    if (d.actionKind === 'instruction' && !d.text.trim()) return 'Write the reminder to deliver.';
    if (d.actionKind === 'capability' && (!capability || fields.some(f => f.required && (d.args[f.name] == null || d.args[f.name] === '')))) return 'Choose a capability and complete its required details.';
    if (d.weather && (d.lat === '' || d.lon === '' || !Number.isFinite(Number(d.lat)) || !Number.isFinite(Number(d.lon)) || Math.abs(Number(d.lat)) > 90 || Math.abs(Number(d.lon)) > 180)) return 'Enter valid weather coordinates.';
    if (d.weather && !d.allowEgress) return 'Weather needs your explicit permission to send coordinates to Open-Meteo.';
    return '';
  };
  const review = d.actionKind === 'capability' && capability ? approvalSummary(capability, d.args) : null;
  return <form className="tai-trigger-form" data-trigger-form onSubmit={e => { e.preventDefault(); if (step < 3) { go(step + 1); return; } const problem = problems(); setError(problem); if (!problem) void onSave(d); }}>
    <header><p className="ttune-eyebrow">{d.id ? 'Edit automation' : 'Create automation'}</p><ol className="tai-automation-steps" aria-label="Workflow steps">{['When', 'Do', 'Deliver', 'Review'].map((label, i) => <li key={label}><button type="button" aria-current={step === i ? 'step' : undefined} onClick={() => go(i)}>{i + 1}. {label}</button></li>)}</ol><h3 ref={heading} tabIndex={-1}>{['When should this happen?', 'What should TAI do?', 'How should it reach you?', 'Review your automation'][step]}</h3></header>
    {error && <p role="alert">{error}</p>}
    <fieldset hidden={step !== 0} disabled={step !== 0}><legend>When</legend><label>Name<input value={d.name} maxLength={60} required onChange={e => update({ name: e.target.value })} /></label>
      {d.id !== 'trg-morning-brief' && <label>Start condition<select value={d.kind} onChange={e => update({ kind: e.target.value as api.TriggerKind })}><option value="schedule">At a time</option><option value="calendar">Before calendar events</option><option value="external">From my shortcut</option></select></label>}
      {d.kind === 'schedule' && <><label>Time on this Mac<input type="time" value={d.time} required onChange={e => update({ time: e.target.value })} /></label><div className="tai-automation-days" role="group" aria-label="Days">{DAYS.map((day, i) => <label key={day}><input type="checkbox" checked={d.days.includes(i)} onChange={e => update({ days: e.target.checked ? [...d.days, i] : d.days.filter(x => x !== i) })} />{day}</label>)}</div><p>If LocAI was closed when a run was due, it is recorded as Missed and skipped.</p></>}
      {d.kind === 'calendar' && <><label>Minutes before<input type="number" min={5} max={240} value={d.minutesBefore} onChange={e => update({ minutesBefore: Number(e.target.value) })} /></label><label>Event title contains<input value={d.match} maxLength={60} onChange={e => update({ match: e.target.value })} placeholder="Any event" /></label><p>Requires your standing calendar read in Native capabilities.</p></>}
      {d.kind === 'external' && <p>Your paired shortcut starts this automation by name through Remote TAI. It cannot change these saved instructions.</p>}
    </fieldset>
    <fieldset hidden={step !== 1} disabled={step !== 1}><legend>Do</legend>{d.id !== 'trg-morning-brief' && <label>Action<select value={d.actionKind} onChange={e => update({ actionKind: e.target.value as Draft['actionKind'] })}><option value="instruction">Deliver a reminder</option><option value="capability">Use a capability</option><option value="brief">Prepare a brief</option></select></label>}
      {d.actionKind === 'instruction' && <label>Reminder<input value={d.text} required maxLength={400} onChange={e => update({ text: e.target.value })} /></label>}
      {d.actionKind === 'capability' && <><label>Capability<select required value={d.capabilityId} onChange={e => update({ capabilityId: e.target.value, args: {} })}><option value="">Choose…</option>{!choices.some(c => c.id === d.capabilityId) && d.capabilityId && <option value={d.capabilityId}>{capability?.title ?? d.capabilityId} · check readiness</option>}{choices.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}</select></label>{capability && <p>{capability.description} {choices.find(c => c.id === d.capabilityId)?.note}</p>}{fields.map(f => <label key={f.name}>{f.description || f.name}{f.required ? ' (required)' : ''}<input value={String(d.args[f.name] ?? '')} required={f.required} type={f.kind === 'number' ? 'number' : 'text'} onChange={e => update({ args: { ...d.args, [f.name]: f.kind === 'number' ? Number(e.target.value) : e.target.value } })} /></label>)}</>}
      {d.actionKind === 'brief' && <><p>Calendar, weather if enabled, and relevant action follow-ups with their sources.</p><label><input type="checkbox" checked={d.weather} onChange={e => update({ weather: e.target.checked })} /> Include weather</label>{d.weather && <><label>Latitude<input inputMode="decimal" value={d.lat} onChange={e => update({ lat: e.target.value })} /></label><label>Longitude<input inputMode="decimal" value={d.lon} onChange={e => update({ lon: e.target.value })} /></label><p>Open-Meteo receives these coordinates and your IP each run. Enable network permission in Deliver to include weather.</p></>}</>}
    </fieldset>
    <fieldset hidden={step !== 2} disabled={step !== 2}><legend>Deliver</legend><label><input type="checkbox" checked={d.mac} onChange={e => update({ mac: e.target.checked })} /> A Mac notification</label><label><input type="checkbox" checked={d.remote} onChange={e => update({ remote: e.target.checked })} /> My phone’s Remote TAI page</label><label><input type="checkbox" checked={d.next} onChange={e => update({ next: e.target.checked })} /> At the start of my next conversation</label><label><input type="checkbox" checked={d.quiet} onChange={e => update({ quiet: e.target.checked })} /> Respect quiet hours</label>{d.quiet && <div className="tai-trigger-row"><label>Quiet from<input type="time" value={d.quietStart} onChange={e => update({ quietStart: e.target.value })} /></label><label>Quiet until<input type="time" value={d.quietEnd} onChange={e => update({ quietEnd: e.target.value })} /></label></div>}<label className="tai-automation-network"><input type="checkbox" checked={d.allowEgress} onChange={e => update({ allowEgress: e.target.checked })} /> Allow this automation to use things that leave this Mac</label><p>Off by default. This does not approve sends, deletes, paid models or new capabilities.</p></fieldset>
    {step === 3 && <section className="tai-automation-review" aria-labelledby={`${id}-review`}><h4 id={`${id}-review`}>{d.name || 'Untitled automation'}</h4><dl className="ncl-facts"><dt>When</dt><dd>{d.kind === 'schedule' ? `${d.time} · ${d.days.map(x => DAYS[x]).join(', ')}` : d.kind === 'calendar' ? `${d.minutesBefore} minutes before ${d.match || 'calendar events'}` : 'From my shortcut'}</dd><dt>Do</dt><dd>{d.actionKind === 'instruction' ? d.text : d.actionKind === 'brief' ? 'Prepare a brief' : capability?.title}</dd><dt>Deliver</dt><dd>{[d.mac && 'Mac notification', d.remote && 'Remote TAI', d.next && 'Next conversation'].filter(Boolean).join(' · ') || 'Activity only'}</dd><dt>Network</dt><dd>{d.allowEgress ? 'Allowed for this automation within existing permissions' : 'Stays on this Mac'}</dd>{review?.fields.flatMap(f => [<dt key={`${f.label}-label`}>{f.label}</dt>, <dd key={f.label}>{f.value}</dd>])}</dl><p>Saving does not approve a protected action. Every send and delete still needs your current approval. New automations start paused.</p></section>}
    <div className="tl-actions">{step > 0 && <button type="button" className="btn btn-ghost" onClick={() => go(step - 1)}>Back</button>}<button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : step === 3 ? 'Save automation' : 'Continue'}</button><button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button></div>
  </form>;
}

/** Same governed approval workflow, embedded contextually or in Activity. */
export function TaiTriggerApprovals({ triggerId, view, onChange }: { triggerId?: string; view?: api.TriggersView; onChange?: () => void } = {}) {
  const state = useTriggerView(!view), v = view ?? state.v;
  const [msg, setMsg] = useState(''), [busy, setBusy] = useState(''); const titleId = useId();
  const list = (v?.pending ?? []).filter(p => (!triggerId || p.triggerId === triggerId) && p.status === 'waiting');
  const history = (v?.pending ?? []).filter(p => (!triggerId || p.triggerId === triggerId) && p.status !== 'waiting');
  const decide = async (id: string, approve: boolean) => {
    setBusy(id); try { setMsg(await decideTriggerPending(id, approve)); } catch (e) { setMsg((e as Error).message); }
    finally { setBusy(''); changed(); onChange?.(); void state.refresh(); }
  };
  if (!list.length && !msg && !history.length && !state.error) return null;
  return <section className="tai-automation-approvals" data-tai-trigger-approvals aria-labelledby={titleId}><h3 id={titleId}>Waiting for your approval</h3><p>Review the exact details. Nothing runs until you approve.</p>{(msg || state.error) && <p role="status">{msg || state.error}</p>}<ul className="tai-automation-runs">{list.map(p => <li key={p.id} data-trigger-pending={p.id}><strong>{p.title}</strong><p>From {p.name} · expires {when(p.expiresAt)}</p><dl className="ncl-facts">{p.fields.flatMap((f, i) => [<dt key={`${i}-t`}>{f.label}</dt>, <dd key={`${i}-d`}>{f.value}</dd>])}</dl><div className="tl-actions"><button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => void decide(p.id, true)}>{busy === p.id ? 'Recording decision…' : 'Approve and run'}</button><button type="button" className="btn btn-ghost" disabled={!!busy} onClick={() => void decide(p.id, false)}>Decline</button></div></li>)}</ul>{history.length > 0 && <details><summary>Approval history ({history.length})</summary><ul>{history.slice(0, 10).map(p => <li key={p.id}>{p.title} · {STATUS[p.status] ?? p.status}{p.outcome ? ` · ${p.outcome}` : ''}</li>)}</ul></details>}</section>;
}
