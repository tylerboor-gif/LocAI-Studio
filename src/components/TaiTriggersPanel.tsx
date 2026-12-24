import { standingPrefsGet } from '../utils/tai/standing/client';
import { TaiBoard } from './TaiWorkspaceFrame';
// ── TaiTriggersPanel.tsx (v6.8.6.3 Stage 3 Gate G; v6.8.7.3 D4) — What TIA can do → Automations; TAI Activity ─────────
// The owner's automations: create (when it starts, the conditions, what TIA does, how it reaches him, whether anything
// may leave this Mac), pause, run now, delete, next and last run, and the recent runs (missed, held by quiet hours,
// waiting for approval, done). The morning brief is built in and off until the owner turns it on. Pending approvals filed
// by unattended runs are answered here by the owner (Approve runs it now, through the dispatcher, as the owner's own
// confirmed request; Decline records it). Nothing here runs on render: the launcher is read when shown and on Refresh.
//
// v6.8.7.3 D4: the builder shows every section at once (When, If, Do) and takes the choices in any order; no steps.
// Save stays off until the automation is complete, with one plain line saying what is still missing. "Say" (TIA speaks the
// owner's words aloud at that time) sits under Do with one text field. Built from the shared blocks (components/ui).
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import * as api from '../utils/tai/triggers/client';
import { triggerChoices } from '../utils/tai/triggers/runner';
import { declaredCapability } from '../utils/tai/capabilities/declared';
import { leavesMac } from '../utils/tai/capabilities/policy';
import { approvalSummary } from '../utils/tai/origin/approvalSummary';
import { decideTriggerPending } from '../utils/tai/triggers/approvals';
import { Button, ButtonRow, DetailPill, Field, Segmented, Select, SettingRow, Surface, SurfaceHead, Toggle } from './ui';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const when = (t: number | null | undefined) => (t ? new Date(t).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—');
const STATUS: Record<string, string> = { done: 'Done', approved: 'Approved · preparing', executing: 'Executing approved action', verified: 'Done · verified', unknown: 'Outcome unknown', expired: 'Expired', declined: 'Declined · no action executed', duplicate: 'Duplicate · not repeated', failed: 'Failed', refused: 'Not done', 'waiting-approval': 'Waiting for your approval', missed: 'Missed', 'held-quiet': 'Held (quiet hours)', skipped: 'Skipped', queued: 'Queued', running: 'Running', interrupted: 'Interrupted', cancelled: 'Cancelled', stopped: 'Stopped by you' };
const startsWith = (t: api.TaiTrigger) => t.kind === 'schedule' && t.schedule ? `${t.schedule.time} on ${t.schedule.days.length === 7 ? 'every day' : t.schedule.days.map(d => DAYS[d]).join(', ')}`
  : t.kind === 'calendar' && t.calendar ? `${t.calendar.minutesBefore} min before ${t.calendar.match ? `events with “${t.calendar.match}”` : 'each event'}` : 'From your shortcut (Remote TIA)';
const does = (t: api.TaiTrigger) => t.action.kind === 'brief' ? 'Morning brief' : t.action.kind === 'say' ? `Says aloud: “${t.action.text}”` : t.action.kind === 'instruction' ? `Reminds you: “${t.action.text}”` : `Runs: ${t.action.capabilityId}`;
function notifyState(): string { const N = (globalThis as { Notification?: { permission: string } }).Notification; return !N ? 'Not available in this window' : N.permission === 'granted' ? 'Browser allowed · OS delivery unconfirmed' : N.permission === 'denied' ? 'Blocked (change it in System Settings → Notifications)' : 'Not allowed yet'; }

type ActionKind = 'say' | 'instruction' | 'capability' | 'brief';
export type Draft = { id?: string; name: string; kind: api.TriggerKind; time: string; days: number[]; minutesBefore: number; match: string; actionKind: ActionKind; text: string; capabilityId: string; args: Record<string, unknown>; quiet: boolean; quietStart: string; quietEnd: string; mac: boolean; remote: boolean; next: boolean; allowEgress: boolean; weather: boolean; lat: string; lon: string };
export const blankDraft = (): Draft => ({ name: '', kind: 'schedule', time: '08:00', days: [1, 2, 3, 4, 5], minutesBefore: 30, match: '', actionKind: 'say', text: '', capabilityId: '', args: {}, quiet: false, quietStart: '22:00', quietEnd: '07:00', mac: true, remote: false, next: true, allowEgress: false, weather: false, lat: '', lon: '' });
const toDraft = (t: api.TaiTrigger): Draft => { const w = t.standing.find(s => s.capabilityId === 'retrieval.weather')?.args as { latitude?: number; longitude?: number } | undefined; return { ...blankDraft(), id: t.id, name: t.name, kind: t.kind, time: t.schedule?.time ?? '08:00', days: t.schedule?.days ?? [1, 2, 3, 4, 5], minutesBefore: t.calendar?.minutesBefore ?? 30, match: t.calendar?.match ?? '', actionKind: t.action.kind, text: t.action.kind === 'instruction' || t.action.kind === 'say' ? t.action.text : '', capabilityId: t.action.kind === 'capability' ? t.action.capabilityId : '', args: t.action.kind === 'capability' ? structuredClone(t.action.args) : {}, quiet: !!t.quietHours, quietStart: t.quietHours?.start ?? '22:00', quietEnd: t.quietHours?.end ?? '07:00', mac: t.delivery.mac, remote: t.delivery.remote, next: t.delivery.nextConversation, allowEgress: t.allowEgress, weather: !!w, lat: w?.latitude != null ? String(w.latitude) : '', lon: w?.longitude != null ? String(w.longitude) : '' }; };
/** A name when the owner left it blank: the words of a Say or reminder. */
const autoName = (d: Draft) => d.name.trim() || (d.actionKind === 'say' && d.text.trim() ? `Say “${d.text.trim()}”`.slice(0, 60) : d.actionKind === 'instruction' && d.text.trim() ? `Remind me: ${d.text.trim()}`.slice(0, 60) : d.actionKind === 'brief' ? 'Brief' : '');
export function fromDraft(d: Draft): Partial<api.TaiTrigger> {
  const lat = Number(d.lat), lon = Number(d.lon), weatherOk = d.actionKind === 'brief' && d.weather && d.lat !== '' && d.lon !== '' && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
  return { ...(d.id ? { id: d.id } : {}), name: autoName(d), kind: d.kind, schedule: d.kind === 'schedule' ? { time: d.time, days: [...d.days].sort() } : null, calendar: d.kind === 'calendar' ? { minutesBefore: d.minutesBefore, match: d.match } : null,
    action: d.actionKind === 'brief' ? { kind: 'brief' } : d.actionKind === 'say' ? { kind: 'say', text: d.text } : d.actionKind === 'instruction' ? { kind: 'instruction', text: d.text } : { kind: 'capability', capabilityId: d.capabilityId, args: d.args },
    quietHours: d.quiet ? { start: d.quietStart, end: d.quietEnd } : null, delivery: { mac: d.mac, remote: d.remote, nextConversation: d.next }, allowEgress: d.allowEgress,
    standing: weatherOk ? [{ capabilityId: 'retrieval.weather', args: { latitude: lat, longitude: lon, nonCommercial: true } }] : [] };
}
/** Everything still missing, in plain words (empty when the automation is complete). */
export function missingParts(d: Draft): string[] {
  const out: string[] = [];
  const capability = declaredCapability(d.capabilityId), fields = capability && 'fields' in capability.inputs ? capability.inputs.fields : [];
  if (d.kind === 'schedule' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(d.time)) out.push('a time');
  if (d.kind === 'schedule' && !d.days.length) out.push('at least one day');
  if (d.kind === 'calendar' && !(d.minutesBefore >= 5 && d.minutesBefore <= 240)) out.push('5 to 240 minutes before the event');
  if (d.quiet && d.quietStart === d.quietEnd) out.push('a quiet time that starts and ends at different times');
  if (d.actionKind === 'say' && !d.text.trim()) out.push('the words TIA should say');
  if (d.actionKind === 'instruction' && !d.text.trim()) out.push('the reminder');
  if (d.actionKind === 'capability' && (!capability || fields.some(f => f.required && (d.args[f.name] == null || d.args[f.name] === '')))) out.push('a capability and its required details');
  else if (d.actionKind === 'capability' && capability && !d.allowEgress && leavesMac(capability, d.args)) out.push('your permission for this to leave this Mac (under If)');   // v6.8.8.13 s2: without it the run is refused each time (capabilities/dispatch.ts)
  if (d.actionKind === 'brief' && d.weather && (d.lat === '' || d.lon === '' || !Number.isFinite(Number(d.lat)) || !Number.isFinite(Number(d.lon)) || Math.abs(Number(d.lat)) > 90 || Math.abs(Number(d.lon)) > 180)) out.push('a valid place for the weather');
  if (d.actionKind === 'brief' && d.weather && !d.allowEgress) out.push('your permission for the weather to leave this Mac (under If)');
  if (!autoName(d) && !((d.actionKind === 'say' || d.actionKind === 'instruction') && !d.text.trim())) out.push('a name');   // the words name it
  return out;
}
const andList = (xs: string[]) => xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;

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
  const [selected, setSelected] = useState<string | null>(null), [draft, setDraft] = useState<Draft | null>(null), [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [confirmDelete, setConfirmDelete] = useState(false);
  const titleId = useId();
  const current = v?.triggers.find(t => t.id === selected) ?? v?.triggers[0];
  const act = async (f: () => Promise<api.TriggersView>) => {
    setBusy(true); setError('');
    try { const next = await f(); setV(next); changed(); return true; }
    catch (e) { setError((e as Error).message); return false; }
    finally { setBusy(false); }
  };
  return <section className="tai-automations" data-tai-triggers aria-labelledby={titleId}>
    <header className="tai-workbench-head"><div><p className="ttune-eyebrow">Personal workflows</p><h2 id={titleId}>Automations</h2><p>At the right moment, through the permissions you chose.</p></div><Button variant="primary" onClick={() => setDraft(blankDraft())}>New automation</Button></header>
    {error && <p role="alert" className="ttune-banner is-error">{error}</p>}{v?.loadError && <p role="alert">{v.loadError}</p>}
    {message && <p role="status">{message}</p>}
    <TaiBoard id="automations" panels={[
      { id: 'notifications', title: 'Notification health', span: 6, content: <Surface level={2}><SurfaceHead level={4} title="Mac notifications" help={<span data-trigger-notify>{notifyState()}</span>} actions={notifyState() === 'Not allowed yet' ? <Button variant="primary" size="sm" onClick={() => void (globalThis as { Notification?: { requestPermission?: () => Promise<string> } }).Notification?.requestPermission?.().then(() => setMessage(`Notifications: ${notifyState()}`)).catch(e => setError(String(e)))}>Enable notifications</Button> : undefined} /><p className="ui-surface-help">For visible banners, check this browser in macOS Notifications and Focus. Browser acceptance alone cannot confirm a banner appeared.</p></Surface> },
      { id: 'execution', title: 'Execution & permissions', span: 6, content: <Surface level={2}><SurfaceHead level={4} title="Permissions & execution" help="LocAI and its window must be open. Calendar automations need your standing calendar read in Abilities › Permissions & Sources." /><p className="ui-surface-help">Send and delete always wait for your approval. No microphone, screen, camera or spending. Runs missed while LocAI was closed are skipped; a Say is told to you at the start of your next conversation instead.</p></Surface> },
      { id: 'workflows', title: 'Automations & approvals', span: 12, content: (<>{!v ? <p role="status">Reading automations…</p> : <div className="tai-automation-workbench">
        <nav className="tai-automation-list" aria-label="Your automations">
          {v.triggers.map(t => <button type="button" key={t.id} data-trigger={t.id} data-trigger-enabled={t.enabled ? 'on' : 'off'} aria-pressed={current?.id === t.id} onClick={() => { setSelected(t.id); setDraft(null); setConfirmDelete(false); }}>
            <span className="tai-automation-name">{t.name}<span className="tai-chip">{t.enabled ? 'On' : 'Paused'}</span></span><span>{startsWith(t)}</span><small>{t.running ? 'Run in progress…' : t.lastRun ? STATUS[t.lastRun.status] ?? t.lastRun.status : 'No runs yet'}</small>
          </button>)}
          <Button variant="quiet" size="sm" onClick={() => void refresh()}>Refresh</Button>
        </nav>
        <Surface level={1} className="tai-automation-pane">
          {draft ? <AutomationEditor initial={draft} busy={busy} onCancel={() => setDraft(null)} onSave={async d => { const ok = await act(() => api.saveTrigger(fromDraft(d))); if (ok) { setDraft(null); setMessage(d.id ? 'Automation saved. Existing approval rules still apply.' : 'Automation saved. It starts paused: turn it on when you’re ready.'); } }} /> : current && <>
            <SurfaceHead title={current.name} help={does(current)} actions={<span className="tai-chip">{current.enabled ? 'On' : 'Paused'}</span>} />
            <dl className="tai-automation-facts"><div><dt>When</dt><dd>{startsWith(current)}</dd></div><div><dt>Next</dt><dd>{current.enabled ? current.kind === 'schedule' ? when(current.nextRunAt) : 'Waiting for its start condition' : 'Paused'}</dd></div><div><dt>Last outcome</dt><dd role="status">{current.running ? 'Queued or running…' : current.lastRun ? `${STATUS[current.lastRun.status] ?? current.lastRun.status} · ${when(current.lastRun.at)}` : 'Not run yet'}{current.lastRun?.summary && <p>{current.lastRun.summary}</p>}</dd></div><div><dt>Also tells you</dt><dd>{[current.delivery.mac && 'Mac notification', current.delivery.remote && 'Remote TIA', current.delivery.nextConversation && 'Next conversation'].filter(Boolean).join(' · ') || 'Activity only'}</dd></div></dl>
            <ButtonRow>
              <Button disabled={busy} data-trigger-toggle onClick={() => void act(() => api.enableTrigger(current.id, !current.enabled))}>{current.enabled ? 'Pause' : 'Turn on'}</Button>
              <Button variant="primary" disabled={busy || current.running} onClick={() => { setMessage(`${current.name}: requesting a run…`); void act(() => api.runTriggerNow(current.id)).then(ok => setMessage(ok ? `${current.name}: queued. Progress and completion update here automatically.` : 'The run could not be queued.')); }}>{current.running ? 'Run in progress…' : 'Run now'}</Button>
              <Button disabled={busy} onClick={() => setDraft(toDraft(current))}>Edit</Button>
              {!current.builtin && (confirmDelete
                ? <><Button variant="danger" disabled={busy} data-trigger-delete-confirm onClick={() => { setConfirmDelete(false); void act(() => api.deleteTrigger(current.id)); }}>Delete {current.name}</Button><Button variant="quiet" onClick={() => setConfirmDelete(false)}>Keep it</Button></>
                : <Button variant="danger" disabled={busy} onClick={() => setConfirmDelete(true)}>Delete</Button>)}
            </ButtonRow>
            {v.pending?.some?.(x => x.triggerId === current.id) ? <p className="ui-note" data-trigger-approvals-link>A run of this automation is waiting for your approval in Activity.</p> : null}
            <section aria-label="Run history"><h4>Recent runs</h4><RunList runs={v.runs.filter(r => r.triggerId === current.id).slice(0, 20)} />{!v.runs.some(r => r.triggerId === current.id) && <p>No runs yet. Run now uses the same permissions as a scheduled run.</p>}</section>
          </>}
        </Surface>
      </div>}</>) },
      /* v6.8.8 U1 (item 3) — what Say automations said, with the automations (it was in TAI Activity). */
      ...(saidRuns(v).length ? [{ id: 'said', title: 'Said by your automations', span: 12 as const, content: <TaiTriggerSaid view={v} /> }] : []),
    ]} />
  </section>;
}

function RunList({ runs }: { runs: api.TriggerRun[] }) {
  return <ul className="tai-automation-runs">{runs.map(r => <li key={r.id} data-trigger-run={r.status}><Surface as="div" level={2}>
    <div><strong>{STATUS[r.status] ?? r.status}</strong> <time>{when(r.at)}</time></div><p>{r.summary}</p>
    <small>Scheduled: {when(r.scheduledFor)}{r.finishedAt ? ` · Finished: ${when(r.finishedAt)}` : ''}{r.by ? ` · ${r.by}` : ''}</small>
    {r.delivered?.mac && <p>Mac notification: {r.delivered.mac === 'shown' ? 'Legacy browser request accepted; visible delivery unconfirmed' : r.delivered.mac}</p>}
    {r.actions.map((a, i) => <DetailPill key={`${a.capabilityId}-${i}`} title={`${a.title} · ${a.state}`}><p>{a.detail || 'See TIA Activity for the dispatcher receipt and verification.'}</p></DetailPill>)}
  </Surface></li>)}</ul>;
}

const KIND_OPTIONS = [{ value: 'schedule', label: 'At a time' }, { value: 'calendar', label: 'Before calendar events' }, { value: 'external', label: 'From my shortcut' }] as const;
const ACTIONS: ReadonlyArray<{ id: ActionKind; label: string }> = [{ id: 'say', label: 'Say' }, { id: 'instruction', label: 'Remind me' }, { id: 'capability', label: 'Use a capability' }, { id: 'brief', label: 'Prepare a brief' }];

/** The builder: When, If and Do all at once, in any order. Exported for its mounted test. */
export function AutomationEditor({ initial, busy, onCancel, onSave }: { initial: Draft; busy: boolean; onCancel: () => void; onSave: (d: Draft) => Promise<void> }) {
  const [d, setDraft] = useState(initial);
  const id = useId();
  const update = (v: Partial<Draft>) => setDraft(x => ({ ...x, ...v }));
  const [standingQuiet, setStandingQuiet] = useState<{ start: string; end: string } | null>(null);
  useEffect(() => { let live = true; void standingPrefsGet().then(p => { if (live) setStandingQuiet(p.quietHours ?? null); }).catch(() => undefined); return () => { live = false; }; }, []);
  const capability = declaredCapability(d.capabilityId), fields = capability && 'fields' in capability.inputs ? capability.inputs.fields : [];
  const choices = triggerChoices();
  const builtin = d.id === 'trg-morning-brief';
  const missing = missingParts(d);
  const review = d.actionKind === 'capability' && capability ? approvalSummary(capability, d.args) : null;
  const capOptions = [...(!choices.some(c => c.id === d.capabilityId) && d.capabilityId ? [{ value: d.capabilityId, label: `${capability?.title ?? d.capabilityId} · check readiness` }] : []), ...choices.map(c => ({ value: c.id, label: c.title }))];
  return <form className="tai-trigger-builder" data-trigger-form aria-labelledby={`${id}-title`} onSubmit={e => { e.preventDefault(); if (!missing.length && !busy) void onSave(d); }}>
    <SurfaceHead id={`${id}-title`} title={d.id ? 'Edit automation' : 'New automation'} help="Fill these in any order. New automations start paused." />
    <SettingRow label="Name" htmlFor={`${id}-name`} help="Leave it blank and TIA names it after what it does." control={<Field id={`${id}-name`} width="md" value={d.name} maxLength={60} onChange={e => update({ name: e.target.value })} placeholder={autoName({ ...d, name: '' }) || 'Morning stretch'} />} />

    <Surface level={2} as="section" aria-labelledby={`${id}-when`} data-trigger-section="when">
      <SurfaceHead level={4} id={`${id}-when`} title="When" />
      {!builtin && <SettingRow label="Starts" control={<Select label="Starts" value={d.kind} options={KIND_OPTIONS} onChange={k => update({ kind: k })} />} />}
      {d.kind === 'schedule' && <>
        <SettingRow label="Time on this Mac" htmlFor={`${id}-time`} control={<Field id={`${id}-time`} type="time" width="sm" value={d.time} onChange={e => update({ time: e.target.value })} />} />
        <SettingRow label="Days" help="Tap a day to add or remove it." control={<ButtonRow aria-label="Days" className="tai-trigger-days">{DAYS.map((day, i) => <Button key={day} size="sm" variant={d.days.includes(i) ? 'primary' : 'quiet'} aria-pressed={d.days.includes(i)} data-day={i} onClick={() => update({ days: d.days.includes(i) ? d.days.filter(x => x !== i) : [...d.days, i] })}>{day}</Button>)}</ButtonRow>} />
      </>}
      {d.kind === 'calendar' && <>
        <SettingRow label="Minutes before" htmlFor={`${id}-mins`} help="5 to 240 minutes. Needs your standing calendar read in Abilities › Permissions & Sources." control={<Field id={`${id}-mins`} type="number" width="sm" min={5} max={240} value={d.minutesBefore} onChange={e => update({ minutesBefore: Number(e.target.value) })} />} />
        <SettingRow label="Event title contains" htmlFor={`${id}-match`} control={<Field id={`${id}-match`} width="md" value={d.match} maxLength={60} placeholder="Any event" onChange={e => update({ match: e.target.value })} />} />
      </>}
      {d.kind === 'external' && <p className="ui-surface-help">Your paired shortcut starts this automation by name through Remote TIA. It can’t change what’s saved here.</p>}
    </Surface>

    <Surface level={2} as="section" aria-labelledby={`${id}-if`} data-trigger-section="if">
      <SurfaceHead level={4} id={`${id}-if`} title="If" />
      <SettingRow label="Not during my quiet time" help="In your quiet time it doesn’t run. A Say waits for your next conversation instead." control={<Toggle label="Not during my quiet time" checked={d.quiet} onChange={quiet => update(quiet && standingQuiet ? { quiet, quietStart: standingQuiet.start, quietEnd: standingQuiet.end } : { quiet })} />} />
      {/* v6.8.8.3 Gate C (D2): quiet hours have one home (Abilities › Automations & Retention). An automation reads them when this is switched on. */}
      {d.quiet && <p className="ui-note" data-trigger-quiet-note>{standingQuiet ? `Uses your quiet hours, ${d.quietStart} to ${d.quietEnd}. Change them in Abilities.` : `Your quiet hours are off in Abilities, so this uses ${d.quietStart} to ${d.quietEnd}.`}</p>}
      <SettingRow label="May use things that leave this Mac" help="Off by default: no web pages and no cloud. This never approves sends, deletes, paid models or new capabilities." control={<Toggle label="May use things that leave this Mac" checked={d.allowEgress} onChange={allowEgress => update({ allowEgress })} />} />
    </Surface>

    <Surface level={2} as="section" aria-labelledby={`${id}-do`} data-trigger-section="do">
      <SurfaceHead level={4} id={`${id}-do`} title="Do" />
      {!builtin && <Segmented label="What TIA does" tabs={ACTIONS} value={d.actionKind} onChange={k => update({ actionKind: k })} />}
      {d.actionKind === 'say' && <SettingRow label="Say" htmlFor={`${id}-say`} help="TIA says these words aloud, in her voice, at that time." control={<Field id={`${id}-say`} width="lg" value={d.text} maxLength={400} placeholder="Stand up and stretch" data-trigger-say onChange={e => update({ text: e.target.value })} />} />}
      {d.actionKind === 'instruction' && <SettingRow label="Reminder" htmlFor={`${id}-remind`} help="TIA writes it up on this Mac and tells you." control={<Field id={`${id}-remind`} width="lg" value={d.text} maxLength={400} onChange={e => update({ text: e.target.value })} />} />}
      {d.actionKind === 'capability' && <>
        <SettingRow label="Capability" help={capability ? `${capability.description} ${choices.find(c => c.id === d.capabilityId)?.note ?? ''}` : 'Send and delete always wait for your approval.'} control={<Select label="Capability" width="lg" value={d.capabilityId} options={capOptions} onChange={capabilityId => update({ capabilityId, args: {} })} />} />
        {fields.map(f => <SettingRow key={f.name} label={`${f.description || f.name}${f.required ? ' (required)' : ''}`} htmlFor={`${id}-f-${f.name}`} control={<Field id={`${id}-f-${f.name}`} width="md" value={String(d.args[f.name] ?? '')} type={f.kind === 'number' ? 'number' : 'text'} onChange={e => update({ args: { ...d.args, [f.name]: f.kind === 'number' ? Number(e.target.value) : e.target.value } })} />} />)}
        {review && <dl className="ncl-facts">{review.fields.flatMap(f => [<dt key={`${f.label}-label`}>{f.label}</dt>, <dd key={f.label}>{f.value}</dd>])}</dl>}
      </>}
      {d.actionKind === 'brief' && <>
        <p className="ui-surface-help">Calendar, weather if you include it, and follow-ups on recent actions, with their sources.</p>
        <SettingRow label="Include weather" help="Open-Meteo receives this place and your IP each run. It needs “May use things that leave this Mac”." control={<Toggle label="Include weather" checked={d.weather} onChange={weather => update({ weather })} />} />
        {d.weather && <SettingRow label="Place" control={<span className="tai-trigger-times"><Field aria-label="Latitude" inputMode="decimal" width="sm" value={d.lat} onChange={e => update({ lat: e.target.value })} /> <Field aria-label="Longitude" inputMode="decimal" width="sm" value={d.lon} onChange={e => update({ lon: e.target.value })} /></span>} />}
      </>}
      <SettingRow label="Also tell me by Mac notification" control={<Toggle label="Also tell me by Mac notification" checked={d.mac} onChange={mac => update({ mac })} />} />
      <SettingRow label="Also tell me on my phone’s Remote TIA page" control={<Toggle label="Also tell me on my phone’s Remote TIA page" checked={d.remote} onChange={remote => update({ remote })} />} />
      <SettingRow label="Tell me at the start of my next conversation" help={d.actionKind === 'say' ? 'Only if she couldn’t say it aloud at the time.' : undefined} control={<Toggle label="Tell me at the start of my next conversation" checked={d.next} onChange={next => update({ next })} />} />
    </Surface>

    <p className="tai-trigger-missing" role="status" data-trigger-missing={missing.length ? 'yes' : 'no'}>{missing.length ? `To save, add ${andList(missing)}.` : 'Ready to save. Saving never approves a protected action.'}</p>
    <ButtonRow><Button type="submit" variant="primary" disabled={busy || missing.length > 0} data-trigger-save>{busy ? 'Saving…' : 'Save automation'}</Button><Button variant="quiet" onClick={onCancel}>Cancel</Button></ButtonRow>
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
  return <Surface level={2} className="tai-automation-approvals-pane" data-tai-trigger-approvals aria-labelledby={titleId}>
    <SurfaceHead id={titleId} title="Waiting for your approval" help="Review the exact details. Nothing runs until you approve." />
    {(msg || state.error) && <p role="status">{msg || state.error}</p>}
    <ul className="tai-automation-runs">{list.map(p => <li key={p.id} data-trigger-pending={p.id}><strong>{p.title}</strong><p>From {p.name} · expires {when(p.expiresAt)}</p><dl className="ncl-facts">{p.fields.flatMap((f, i) => [<dt key={`${i}-t`}>{f.label}</dt>, <dd key={`${i}-d`}>{f.value}</dd>])}</dl>
      <ButtonRow><Button variant="primary" disabled={!!busy} onClick={() => void decide(p.id, true)}>{busy === p.id ? 'Recording decision…' : 'Approve and run'}</Button><Button disabled={!!busy} onClick={() => void decide(p.id, false)}>Decline</Button></ButtonRow></li>)}</ul>
    {history.length > 0 && <DetailPill title={`Approval history (${history.length})`}><ul>{history.slice(0, 10).map(p => <li key={p.id}>{p.title} · {STATUS[p.status] ?? p.status}{p.outcome ? ` · ${p.outcome}` : ''}</li>)}</ul></DetailPill>}
  </Surface>;
}

const saidRuns = (v: api.TriggersView | null | undefined) => { const sayIds = new Set((v?.triggers ?? []).filter(t => t.action.kind === 'say').map(t => t.id)); return (v?.runs ?? []).filter(r => sayIds.has(r.triggerId)).slice(0, 10); };
/** v6.8.7.3 D4 — what Say automations said aloud (or why they didn't), newest first. v6.8.8 U1: shown in What TIA can do ›
 *  Automations (it was in TAI Activity); there it reads the panel's own view, so there is one read loop. */
export function TaiTriggerSaid({ view }: { view?: api.TriggersView | null } = {}) {
  const state = useTriggerView(view === undefined), v = view === undefined ? state.v : view;
  const runs = saidRuns(v);
  const titleId = useId();
  if (!runs.length) return null;
  return <Surface level={2} data-tai-trigger-said aria-labelledby={titleId}>
    <SurfaceHead id={titleId} title="Said by your automations" help="What TIA said aloud for you, and anything she couldn’t say." />
    <RunList runs={runs} />
  </Surface>;
}
