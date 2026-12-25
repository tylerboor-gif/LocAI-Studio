// ── triggers/runner.ts (v6.8.6.3 Stage 3 Gate G) — due trigger runs execute HERE, through the governed dispatcher ─────────
// The launcher keeps the schedule and the records (scripts/tai-store/triggers.mjs); TAI's dispatcher, consents and
// capabilities live in this LocAI window, so a due run is long-polled from the launcher and executed here, one at a time,
// as its own turn with origin `trigger:<id>` bound to that turn alone (origin/turnOrigin.ts). The dispatcher then:
//   · keeps everything on this Mac unless the owner allowed egress for that trigger (zero egress by default): no cloud, and
//     no web page opened, in LocAI Browser or his own (capabilities/policy.ts leavesMac);
//   · refuses microphones, screen and camera for triggers; spend is impossible;
//   · never approves unattended: a read the owner pre-approved for this trigger (exact arguments) may run; anything else
//     that needs approval (send, delete, a create set to Ask) is filed here as a pending approval in TAI Activity.
// What it does: the morning brief (brief.ts), a capability the owner chose, or a short instruction written by the
// on-device model with no tools (it cannot act). Delivery: a Mac notification (only with the OS permission), the remote
// page, and TAI's next conversation (the launcher keeps those notices). Calendar-relative triggers are found here every
// few minutes with the standing calendar read and asked of the launcher, which deduplicates them per event.
import { emitNeed } from '../../needsTy';
import { triggerNeed } from '../standing/needs';
import { pollHoldMs, whileOpen } from '../../launcherPool';
import { dispatchCapability, currentCapabilitySnapshot, type ApprovalAnswer } from '../capabilities/dispatch';
import { actionStatesFor } from '../capabilities/actionState';
import { leavesMac } from '../capabilities/policy';
import { bindTurnOrigin, closeTurnOrigin, type TurnOrigin } from '../origin/turnOrigin';
import { approvalSummary } from '../origin/approvalSummary';
import type { CalendarEvent } from '../senses/calendar';
import { buildMorningBrief } from './brief';
import * as api from './client';
import { sayAloud, lastSayStopAt, type SayResult } from './sayAloud';

export type NotifyResult = 'requested' | 'not-allowed' | 'unavailable';
export interface TriggerRunnerDeps {
  dispatch?: typeof dispatchCapability;
  /** On-device writing (no tools). Throws when unavailable. */
  compose?: (prompt: string, signal?: AbortSignal) => Promise<string>;
  notify?: (title: string, body: string) => NotifyResult;
  activity?: () => Promise<import('../activity/client').ActivityEntry[]>;
  now?: () => number; idleRetryMs?: number; calendarScanMs?: number; fetchImpl?: typeof fetch;
  /** v6.8.7.3 D4: speak a Say aloud (default: LocAI Voice through the launcher), and when the owner last pressed Stop. */
  say?: (text: string, o: { id: string; name: string }) => Promise<SayResult>;
  lastStopAt?: () => number;
}
const sameArgs = (a: Record<string, unknown>, b: Record<string, unknown>) => JSON.stringify(Object.keys(a).sort().map(k => [k, a[k]])) === JSON.stringify(Object.keys(b).sort().map(k => [k, b[k]]));

/** A Mac notification from this LocAI window, only when macOS/the browser already allows it (never asked here). */
export function browserNotify(title: string, body: string): NotifyResult {
  const N = (globalThis as { Notification?: { permission: string; new (t: string, o: { body: string }): unknown } }).Notification;
  if (!N) return 'unavailable';
  if (N.permission !== 'granted') return 'not-allowed';
  try { new N(title, { body }); return 'requested'; } catch { return 'unavailable'; }
}

/** Execute one claimed run (exported for tests). */
export async function executeTriggerRun(run: api.TriggerRun, trigger: api.TaiTrigger, d: TriggerRunnerDeps = {}): Promise<Parameters<typeof api.postTriggerOutcome>[0]> {
  const dispatch = d.dispatch ?? dispatchCapability, turnId = `trigger-${run.id}`;
  let pendingFiled = 0;
  const approve = async (c: { id: string; title: string; effect: string }, args: Record<string, unknown>): Promise<ApprovalAnswer> => {
    if (c.effect === 'read' && trigger.standing.some(s => s.capabilityId === c.id && sameArgs(s.args, args))) return { approved: true, by: `owner standing approval (trigger ${trigger.name})` };
    const { text, fields } = approvalSummary(c, args);
    const filed = await api.fileTriggerPending({ runId: run.id, capabilityId: c.id, title: c.title, effect: c.effect, args, summary: text, fields });
    if (filed?.id) emitNeed(triggerNeed({ id: filed.id, name: trigger.name, title: c.title, at: Date.now() }));   // v6.8.8.12 s1 (A3)
    pendingFiled++;
    return { approved: false, by: 'unattended (trigger): pending approval filed' };
  };
  const origin: TurnOrigin = { kind: 'trigger', triggerId: trigger.id, name: trigger.name, allowCloud: trigger.allowEgress === true, approve: approve as never, validate: async (c, args) => { await api.validateTriggerRun(run.id, !!c && leavesMac(c, args)); } };
  bindTurnOrigin(turnId, origin);
  const actions = () => actionStatesFor(turnId).map(a => ({ capabilityId: a.capabilityId, title: a.title, state: a.state, ...(a.detail ? { detail: a.detail } : {}) }));
  try {
    let status: 'done' | 'failed' | 'waiting-approval' | 'refused' | 'stopped' = 'done', summary = '', text: string | null = null, headline = '', composedBy: string | undefined;
    if (trigger.action.kind === 'brief') {
      const w = trigger.standing.find(s => s.capabilityId === 'retrieval.weather')?.args as { latitude?: number; longitude?: number } | undefined;
      const pending = await api.triggersView().then(v => v.pending.filter(p => p.status === 'waiting').length).catch(() => 0);
      const b = await buildMorningBrief({ dispatch, turnId, now: new Date(d.now?.() ?? Date.now()), weather: w && typeof w.latitude === 'number' && typeof w.longitude === 'number' ? { latitude: w.latitude, longitude: w.longitude } : null,
        activity: d.activity, pendingApprovals: pending, compose: d.compose, fetchImpl: d.fetchImpl });
      text = b.full; headline = b.headline; composedBy = b.composedBy;
      summary = `Brief ready (${b.composedBy === 'apple-on-device' ? 'written on this Mac by Apple Intelligence' : 'LocAI’s own wording'}): ${b.sections.map(s => `${s.title} ${s.status}`).join(', ')}.`;
    } else if (trigger.action.kind === 'say') {
      // v6.8.7.3 D4: the owner's own words, spoken aloud now (sayAloud.ts). Heard: done, nothing repeated later. Stopped:
      // nothing delivered later (house rule 3). Not said (voice not ready, LocAI Voice unavailable): kept for the next
      // conversation, saying why. A Say queued before the owner pressed Stop never starts.
      const words = trigger.action.text;
      const stoppedAt = (d.lastStopAt ?? lastSayStopAt)();
      if (stoppedAt && run.at <= stoppedAt) {
        status = 'stopped'; summary = 'Not said: you pressed Stop before it started.'; headline = summary;
      } else {
        const r = await (d.say ?? sayAloud)(words, { id: run.id, name: trigger.name });
        if (r.outcome === 'spoken') { summary = `Said aloud: “${words}”.`; headline = summary; }
        else if (r.outcome === 'stopped') { status = 'stopped'; summary = `Stopped by you${r.heard ? ` after “${r.heard.slice(0, 120)}”` : ' before it was heard'}.`; headline = summary; }
        else if (r.outcome === 'unconfirmed') { summary = `Asked LocAI Voice to say “${words}”, but it didn’t confirm it finished.`; headline = summary; }
        else {
          status = 'failed';
          const why = r.outcome === 'held' ? 'TIA’s voice wasn’t ready in time' : r.outcome === 'nothing-to-say' ? 'there was nothing to say aloud' : `LocAI Voice wasn’t available${r.detail ? ` (${r.detail.replace(/\.$/, '')})` : ''}`;
          summary = `Not said aloud: ${why}.${trigger.delivery.nextConversation ? ' You’ll hear it at the start of your next conversation.' : ''}`;
          text = `I couldn’t say this aloud when it was due (${why}). You asked me to say: “${words}”`; headline = text.slice(0, 280);
        }
      }
    } else if (trigger.action.kind === 'instruction') {
      const instruction = trigger.action.text;
      try { text = d.compose ? (await d.compose(`Ty set this reminder for themselves: “${instruction}”. Say it back to them in one or two short, friendly sentences. Do not claim to have done anything.`)).trim() : ''; composedBy = 'apple-on-device'; }
      catch { text = ''; }
      if (!text) { text = instruction; composedBy = 'owner-text'; }
      headline = text.slice(0, 280); summary = composedBy === 'owner-text' ? 'Your words, as written (on-device writing unavailable).' : 'Written on this Mac by Apple Intelligence (no tools).';
    } else {
      const { capabilityId, args } = trigger.action;
      const r = await dispatch<unknown>({ id: capabilityId, args, requestedBy: 'system', turnId, why: `Trigger ${trigger.name}` });
      if (r.status === 'ran' && r.result?.evidence?.played === false) {
        // It ran and nothing plays: said as that, never as done. With nothing allowed to leave this Mac, it looked in his library only.
        const v = r.result.value as { notLookedUp?: boolean; searched?: boolean } | null;
        status = 'failed'; summary = v?.notLookedUp ? 'It didn’t start from your Music library, and nothing was looked up online.' : v?.searched ? 'It didn’t start playing, so the app’s search was opened instead.' : 'It didn’t start playing.';
        headline = `${trigger.name}: ${summary}`; text = headline;
      } else if (r.status === 'ran') { const v = r.result?.value; text = typeof v === 'string' ? v.slice(0, 4000) : `${r.capability?.title ?? capabilityId} ran.`; headline = `${trigger.name}: ${r.capability?.title ?? capabilityId} ran.`; summary = headline; }
      else if (r.status === 'declined' && pendingFiled) { status = 'waiting-approval'; summary = `${r.capability?.title ?? capabilityId} is waiting for your approval in TIA Activity.`; headline = summary; text = summary; }
      else { status = r.status === 'failed' ? 'failed' : 'refused'; summary = r.reason; headline = `${trigger.name}: not done. ${r.reason}`.slice(0, 280); text = headline; }
    }
    await api.validateTriggerRun(run.id);
    const mac = trigger.delivery.mac && text ? (d.notify ?? browserNotify)(`TIA · ${trigger.name}`, headline || text.slice(0, 200)) : undefined;
    return { runId: run.id, status, summary, actions: actions(), text, headline, ...(mac ? { delivered: { mac, permission: (globalThis as { Notification?: { permission: string } }).Notification?.permission ?? 'unavailable' } } : {}), ...(composedBy ? { composedBy } : {}) };
  } catch (e) {
    return { runId: run.id, status: 'failed', summary: String((e as Error)?.message ?? e).slice(0, 300), actions: actions(), text: null };
  } finally { closeTurnOrigin(turnId); }
}

/** Calendar-relative triggers due now (exported for tests). */
export async function scanCalendarTriggers(view: api.TriggersView, d: TriggerRunnerDeps = {}): Promise<number> {
  const now = d.now?.() ?? Date.now(), dispatch = d.dispatch ?? dispatchCapability; let fired = 0;
  for (const t of view.triggers.filter(x => x.enabled && x.kind === 'calendar' && x.calendar)) {
    const turnId = `trigger-scan-${t.id}-${now}`;
    bindTurnOrigin(turnId, { kind: 'trigger', triggerId: t.id, name: t.name, allowCloud: false });
    try {
      const mb = t.calendar!.minutesBefore * 60000;
      const r = await dispatch<{ events: CalendarEvent[] }>({ id: 'sense.calendar.read', requestedBy: 'system', turnId, args: { start: new Date(now).toISOString(), end: new Date(now + mb + 15 * 60000).toISOString() }, why: `Trigger ${t.name}: upcoming events` });
      if (r.status !== 'ran') continue;
      const match = t.calendar!.match.toLowerCase();
      for (const e of r.result?.value.events ?? []) {
        const s = Date.parse(e.start);
        if (e.allDay || !(now >= s - mb && now < s) || (match && !e.title.toLowerCase().includes(match))) continue;
        await api.fireCalendarTrigger(t.id, `${e.eventId ?? e.title}|${e.start}`, s - mb).then(x => { if (x.status === 'queued') fired++; }).catch(() => undefined);
      }
    } finally { closeTurnOrigin(turnId); }
  }
  return fired;
}

/** Start the runner in the LocAI window. Returns a stop function. Idle when the launcher has nothing. */
export function startTriggerRunner(d: TriggerRunnerDeps = {}): () => void {
  let stopped = false, lastScan = 0;
  const runnerId = `runner-${Math.random().toString(36).slice(2)}`;
  const pause = (ms: number) => new Promise<void>(r => { const t = setTimeout(r, ms) as unknown as { unref?: () => void }; t.unref?.(); });
  void (async () => {
    while (!stopped) {
      try {
        if (Date.now() - lastScan > (d.calendarScanMs ?? 5 * 60_000)) { lastScan = Date.now(); const v = await api.triggersView(); if (v.triggers.some(t => t.enabled && t.kind === 'calendar')) await scanCalendarTriggers(v, d); }
        const asked = Date.now();
        // R4: while a conversation or the Desk Lab holds a stream, this poll does not hold a connection (it asks again in a second).
        const { run, trigger } = await whileOpen('poll', () => api.nextTriggerRun(pollHoldMs(20_000), runnerId));
        if (run && trigger) { const out = await executeTriggerRun(run, trigger, d); await api.postTriggerOutcome(out); }
        else if (Date.now() - asked < 1000) await pause(1000);
      } catch { await pause(d.idleRetryMs ?? 15_000); }
    }
  })();
  return () => { stopped = true; void api.stopTriggerRunner(runnerId).catch(() => undefined); };
}
/** The capabilities a trigger may be set to run, with what the owner should know (read runs; create follows its own
 *  policy; send/delete always wait for approval; spend never). */
export function triggerChoices() {
  return currentCapabilitySnapshot().entries.filter(c => c.enabled && c.method !== 'hub-escalation' && c.effect !== 'spend' && c.effect !== 'configure' && c.id !== 'sense.look' && !c.id.startsWith('mic.') && c.id !== 'scribe.start')
    .map(c => ({ id: c.id, title: c.title, effect: c.effect, note: c.effect === 'read' ? 'Runs unattended (a read).' : c.approval.policy === 'auto' ? 'Runs unattended (you set it to run freely).' : 'Waits for your approval in TIA Activity each time.' }));
}
