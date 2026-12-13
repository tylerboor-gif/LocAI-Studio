/** Uses the existing provider-neutral approval broker. Narrow read-only tools have no app action executor.
 *  v6.8.6.3 Stage 3 F0.1: also TAI's calendar review (one event from a conversation): the exact title, start and end,
 *  read-only; approving it lets the governed dispatcher create exactly that event (per-use grant bound to these fields). */
import { useState, useSyncExternalStore } from 'react';
import { AnchoredPopover, SettingRow, Toggle } from './ui';
import { getPendingApprovals, subscribeApprovals, settleApproval, type ApprovalRequest } from '../utils/toolApproval';
import { WEATHER_TOOL_ID, WEATHER_DISCLOSURE } from '../utils/tai/freeWeather';
import { SPOTLIGHT_TOOL_ID } from '../utils/tai/senses/spotlight';
import { CALENDAR_REVIEW_TOOL } from '../utils/tai/senses/calendarIntent';
import { REMINDER_REVIEW_TOOL } from '../utils/tai/senses/reminderCreate';
import { approvalSummary } from '../utils/tai/origin/approvalSummary';
import { TYPING_REVIEW_TOOL, PRESS_REVIEW_TOOL, HANDS_STEPS_REVIEW_TOOL, pressKindWord, type HandsStepShown } from '../utils/tai/hands/appHands';
function Approval({ request: r }: { request: ApprovalRequest }) {
  const [args, setArgs] = useState(r.args);
  const weather = r.name === WEATHER_TOOL_ID, spotlight = r.name === SPOTLIGHT_TOOL_ID;
  if (r.name === CALENDAR_REVIEW_TOOL) {
    const { fields } = approvalSummary({ id: 'sense.calendar.create', title: 'Add a calendar event' }, r.args);
    return <article className="toolcard" data-tai-tool-approval={r.name} data-tai-calendar-review>
      <strong>Add this event to your calendar?</strong><p className="tai-fine">Exactly this event, once, on this Mac. Nothing is written unless you approve.</p>
      <dl className="ncl-facts">{fields.flatMap(f => [<dt key={`${f.label}-t`}>{f.label}</dt>, <dd key={`${f.label}-d`}>{f.value}</dd>])}</dl>
      <div className="toolcard-actions"><button className="toolcard-btn" onClick={() => settleApproval(r.id, { approved: false, args: r.args })}>Decline</button>
        <button className="toolcard-btn primary" data-tai-calendar-approve onClick={() => settleApproval(r.id, { approved: true, args: r.args })}>Add this event</button></div>
    </article>;
  }
  /* v6.8.8.8 s9 (H2.3): typing in an app, under his pill "Typing in your apps" on "Ask first": exactly the text and the app,
     read-only; his yes types exactly that, once (the grant in LocAI Senses is bound to the app and the text). */
  if (r.name === TYPING_REVIEW_TOOL) {
    return <article className="toolcard" data-tai-tool-approval={r.name} data-tai-typing-review>
      <strong>Type this in {String(r.args.app ?? 'the app in front')}?</strong><p className="tai-fine">Exactly this text, once, where the cursor is. Nothing already there is replaced, and nothing is typed unless you approve.</p>
      <pre className="tai-typing-text" data-tai-typing-text>{String(r.args.text ?? '')}</pre>
      <div className="toolcard-actions"><button className="toolcard-btn" onClick={() => settleApproval(r.id, { approved: false, args: r.args })}>Decline</button>
        <button className="toolcard-btn primary" data-tai-typing-approve onClick={() => settleApproval(r.id, { approved: true, args: r.args })}>Type it</button></div>
    </article>;
  }
  /* v6.8.8.8 s10 (H4): a press: the app, its window, exactly the control, and (a send or a delete, in this build) what it does;
     read-only; his yes presses exactly that, once. */
  if (r.name === PRESS_REVIEW_TOOL) {
    const kind = pressKindWord(String(r.args.category ?? '') || null), app = String(r.args.app ?? 'the app in front'), win = String(r.args.window ?? '');
    return <article className="toolcard" data-tai-tool-approval={r.name} data-tai-press-review={String(r.args.category ?? '') || 'press'}>
      <strong>{kind ? `Press ${String(r.args.control ?? '')}? It ${kind}.` : `Press ${String(r.args.control ?? '')} in ${app}?`}</strong>
      <p className="tai-fine">{kind ? `In this build a button that ${kind} always asks you first. ` : ''}Exactly this, once. Nothing is pressed unless you approve.</p>
      <dl className="ncl-facts"><dt>App</dt><dd>{app}</dd>{win && <><dt>Window</dt><dd>{win}</dd></>}<dt>Control</dt><dd data-tai-press-control>{String(r.args.control ?? '')}</dd>{kind && <><dt>It</dt><dd>{kind}</dd></>}</dl>
      <div className="toolcard-actions"><button className="toolcard-btn" onClick={() => settleApproval(r.id, { approved: false, args: r.args })}>Decline</button>
        <button className="toolcard-btn primary" data-tai-press-approve onClick={() => settleApproval(r.id, { approved: true, args: r.args })}>Press it</button></div>
    </article>;
  }
  /* v6.8.8.8 s10 (H5) [Ty, 12-13: each multi-step task shown once as its steps before starting]: every step in his order, each
     with its exact app, control or text; one Approve runs them in turn (a send or a delete still stops at its own card). */
  if (r.name === HANDS_STEPS_REVIEW_TOOL) {
    const steps = (Array.isArray(r.args.steps) ? r.args.steps : []) as HandsStepShown[];
    const say = (st: HandsStepShown) => st.act === 'open' ? `Open ${st.app ?? 'the app'}` : st.act === 'press' ? `Press ${st.control ?? ''} in ${st.app ?? 'the app in front'}` : st.act === 'type' ? `Type in ${st.app ?? 'the app in front'}` : String(st.what ?? '');
    return <article className="toolcard" data-tai-tool-approval={r.name} data-tai-steps-review={steps.length}>
      <strong>Do these {steps.length} steps?</strong><p className="tai-fine">In this order, once each. A button that sends or deletes still asks you on its own.</p>
      <ol className="tai-steps-list">{steps.map((st, i) => <li key={i} data-tai-step={st.act}>{say(st)}{st.act === 'type' && <pre className="tai-typing-text" data-tai-typing-text>{String(st.text ?? '')}</pre>}</li>)}</ol>
      <div className="toolcard-actions"><button className="toolcard-btn" onClick={() => settleApproval(r.id, { approved: false, args: r.args })}>Decline</button>
        <button className="toolcard-btn primary" data-tai-steps-approve onClick={() => settleApproval(r.id, { approved: true, args: r.args })}>Approve</button></div>
    </article>;
  }
  // v6.8.8.6 B3: a reminder's review, in the calendar review's block (exact fields, read-only).
  if (r.name === REMINDER_REVIEW_TOOL) {
    const { fields } = approvalSummary({ id: 'sense.reminders.create', title: 'Make a reminder' }, r.args);
    return <article className="toolcard" data-tai-tool-approval={r.name} data-tai-reminder-review>
      <strong>Make this reminder?</strong><p className="tai-fine">Exactly this reminder, once, in Reminders on this Mac. Nothing is written unless you approve.</p>
      <dl className="ncl-facts">{fields.flatMap(f => [<dt key={`${f.label}-t`}>{f.label}</dt>, <dd key={`${f.label}-d`}>{f.value}</dd>])}</dl>
      <div className="toolcard-actions"><button className="toolcard-btn" onClick={() => settleApproval(r.id, { approved: false, args: r.args })}>Decline</button>
        <button className="toolcard-btn primary" data-tai-reminder-approve onClick={() => settleApproval(r.id, { approved: true, args: r.args })}>Make this reminder</button></div>
    </article>;
  }
  return <article className="toolcard" data-tai-tool-approval={r.name}>
    <strong>{r.name}</strong><p className="tai-fine">{r.providerLabel}</p>
    {weather ? <><p>{WEATHER_DISCLOSURE}</p>{(['latitude','longitude'] as const).map(k => <label key={k}>{k}<input aria-label={k} type="number" min={k === 'latitude' ? -90 : -180} max={k === 'latitude' ? 90 : 180} step="any" value={String(args[k])} onChange={e => setArgs(a => ({ ...a, [k]: e.target.value === '' ? '' : Number(e.target.value) }))}/></label>)}
      <SettingRow label="Eligible non-commercial use" help="Send only these coordinates to Open-Meteo." control={<Toggle label="This request is eligible non-commercial use" checked={args.nonCommercial === true} onChange={on => setArgs(a => ({ ...a, nonCommercial: on }))} />} /></>
      : spotlight ? <>
        <p>Search file <strong>names and details</strong> on this Mac, only in the folders you chose. File contents are never read, and nothing leaves this Mac.</p>
        <label>Name to look for<input aria-label="Name to look for" type="text" maxLength={100} value={String(args.query ?? '')} onChange={e => setArgs(a => ({ ...a, query: e.target.value }))}/></label>
        <p className="tai-fine">Folders (from your Spotlight setting, not editable here): {(Array.isArray(args.folders) ? args.folders as string[] : []).join(' · ') || 'None'}</p></>
      : <div className="tai-approval-scope"><p className="field-label">Exact read-only scope / parameters</p><pre>{JSON.stringify(args,null,2)}</pre></div>}
    <div className="toolcard-actions"><button className="toolcard-btn" onClick={() => settleApproval(r.id,{approved:false,args})}>Decline</button>
      <button className="toolcard-btn primary" disabled={(weather && (typeof args.latitude !== 'number' || typeof args.longitude !== 'number' || args.nonCommercial !== true)) || (spotlight && String(args.query ?? '').trim().length < 2)} onClick={() => settleApproval(r.id,{approved:true,args})}>Approve this read</button></div>
  </article>;
}
/** v6.8.8.8 s8 (Gate X4) [Ty, 12-12]: every card here opens as a popover anchored to the composer, over the stage, and
 *  moves nothing (the shared block `AnchoredPopover`); in Mini TIA's own panel (`data-anchored-inline`) it stands there. */
export const APPROVALS_ANCHOR = '[data-tai-composer]';
export function TaiRetrievalApprovals() {
  const pending = useSyncExternalStore(subscribeApprovals,getPendingApprovals).filter(r => r.provider === 'tai-local');
  if (!pending.length) return null;
  return <AnchoredPopover anchor={APPROVALS_ANCHOR} label="TIA approvals" data-tai-approvals-popover>{pending.map(r => <Approval key={r.id} request={r}/>)}</AnchoredPopover>;
}
