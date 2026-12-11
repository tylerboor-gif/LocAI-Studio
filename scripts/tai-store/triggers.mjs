/**
 * LocAI v6.8.6.3 Stage 3 Gate G — TAI's triggers: durable records, the schedule, missed runs, quiet hours, pending
 * approvals and delivery notices (launcher side). Nothing here executes a capability: a due run is handed to the LocAI
 * window on the Mac (the trigger runner, src/utils/tai/triggers/runner.ts), which runs it through TAI's governed
 * dispatcher with origin `trigger:<id>` (zero egress unless the owner allowed it for that trigger; no microphone,
 * screen or camera; send/delete and asked creates become pending approvals; spend is impossible).
 *
 * Kinds (v1): schedule (time of day, chosen weekdays, this Mac's time zone); calendar (N minutes before an event whose
 * title contains the owner's words: the runner reads the calendar with the standing read consent and asks this store to
 * fire, deduplicated by event); external (an authenticated call from the owner's shortcut through Remote TAI, the paired
 * credential model).
 *
 * Downtime: a scheduled time that passed while LocAI (or its window) was not running is recorded ONCE as "missed"
 * (with how many times), never caught up after closure and never stacked. A live-window lease binds scheduled pickup; a queued run nobody picked up within the dispatch deadline becomes
 * missed. Quiet hours hold a run (recorded, not run). Everything is under .locai/tai/triggers/ (mode 600).
 *
 * v6.8.7.3 D4 — "Say": TAI speaks the owner's own words aloud at the set time (the LocAI window speaks them through LocAI
 * Voice, with or without a conversation open). Nothing runs: no capability, no model. When it cannot be said aloud — quiet
 * hours, or LocAI (or its window) was not running — the words are kept for the start of the owner's next conversation
 * (when that delivery is on), saying why. Other actions keep the downtime rule above unchanged.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';

// Dispatch deadline for already-queued manual/external work; NOT a catch-up policy for scheduled outages.
export const TRIGGER_GRACE_MS = 10 * 60_000;
const MAX_TRIGGERS = 30, MAX_RUNS = 200, MAX_NOTICES = 50, PENDING_TTL_MS = 24 * 3600_000, CLAIM_TTL_MS = 120_000, MAX_FIRED_KEYS = 200;
const DAY = 86400000;
// eslint-disable-next-line no-control-regex -- strip control characters from owner-entered labels
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;
export const triggersDirFor = (selfRoot) => join(selfRoot, '.locai', 'tai', 'triggers');
export const MORNING_BRIEF_ID = 'trg-morning-brief';

/* ── schedule math (local time, DST-safe via the Date constructor) ── */
const at = (day, hhmm) => { const [, h, m] = HHMM.exec(hhmm); return new Date(day.getFullYear(), day.getMonth(), day.getDate(), Number(h), Number(m)).getTime(); };
const dayOf = (t, offset = 0) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + offset); };
/** The most recent scheduled time at or before `now` (within 8 days), or null. */
export function lastDue(schedule, now) {
  for (let i = 0; i <= 8; i++) { const day = dayOf(now, -i); if (!schedule.days.includes(day.getDay())) continue; const t = at(day, schedule.time); if (t <= now) return t; }
  return null;
}
/** The next scheduled time after `now`, or null. */
export function nextDue(schedule, now) {
  for (let i = 0; i <= 8; i++) { const day = dayOf(now, i); if (!schedule.days.includes(day.getDay())) continue; const t = at(day, schedule.time); if (t > now) return t; }
  return null;
}
/** How many scheduled times fall in (after, upTo] (bounded). */
export function dueCount(schedule, after, upTo) {
  let n = 0; for (let i = 0; i <= 60; i++) { const day = dayOf(upTo, -i); const t = schedule.days.includes(day.getDay()) ? at(day, schedule.time) : null; if (t != null && t <= upTo && t > after) n++; if (day.getTime() + DAY < after) break; }
  return n;
}
/** Is `t` inside quiet hours (start inclusive, end exclusive; may wrap past midnight)? */
export function inQuietHours(quiet, t) {
  if (!quiet || !HHMM.test(quiet.start ?? '') || !HHMM.test(quiet.end ?? '') || quiet.start === quiet.end) return false;
  const d = new Date(t), m = d.getHours() * 60 + d.getMinutes(), mm = (s) => { const [, h, x] = HHMM.exec(s); return Number(h) * 60 + Number(x); };
  const s = mm(quiet.start), e = mm(quiet.end);
  return s < e ? m >= s && m < e : m >= s || m < e;
}

/** Z3: may this automation's words be delivered to his next conversation? Never one made for a test. Pure. */
export const dueInConversation = (t) => !!t?.delivery?.nextConversation && t.madeFor !== 'test';

/* ── validation of an owner-created record ── */
export function validateTrigger(input, existing = null, now = Date.now()) {
  const t = input ?? {};
  const name = clean(t.name, 60); if (!name) return { error: 'Give the trigger a name.' };
  const kind = ['schedule', 'calendar', 'external'].includes(t.kind) ? t.kind : null; if (!kind) return { error: 'Choose when it starts: a time, before calendar events, or from your shortcut.' };
  let schedule = null, calendar = null;
  if (kind === 'schedule') {
    const days = Array.isArray(t.schedule?.days) ? [...new Set(t.schedule.days.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : [];
    if (!HHMM.test(String(t.schedule?.time ?? '')) || !days.length) return { error: 'A scheduled trigger needs a time (HH:MM) and at least one day.' };
    schedule = { time: t.schedule.time, days };
  }
  if (kind === 'calendar') {
    const minutesBefore = Math.round(Number(t.calendar?.minutesBefore));
    if (!(minutesBefore >= 5 && minutesBefore <= 240)) return { error: 'Choose 5 to 240 minutes before the event.' };
    calendar = { minutesBefore, match: clean(t.calendar?.match, 60) };
  }
  const a = t.action ?? {};
  let action;
  if (a.kind === 'brief') action = { kind: 'brief' };
  else if (a.kind === 'instruction') { const text = clean(a.text, 400); if (!text) return { error: 'Write what TIA should do.' }; action = { kind: 'instruction', text }; }
  else if (a.kind === 'say') { const text = clean(a.text, 400); if (!text) return { error: 'Write what TIA should say.' }; action = { kind: 'say', text }; }
  else if (a.kind === 'capability') {
    const capabilityId = clean(a.capabilityId, 80); if (!capabilityId) return { error: 'Choose what TIA should do.' };
    const args = a.args && typeof a.args === 'object' && !Array.isArray(a.args) ? a.args : {};
    if (JSON.stringify(args).length > 2000) return { error: 'Those details are too long.' };
    action = { kind: 'capability', capabilityId, args };
  } else return { error: 'Choose what TIA should do.' };
  const quietHours = t.quietHours && HHMM.test(String(t.quietHours.start ?? '')) && HHMM.test(String(t.quietHours.end ?? '')) ? { start: t.quietHours.start, end: t.quietHours.end } : null;
  /* v6.8.8.8 s5 (Z3). Cause (12-11: "Reminder: Boss, you said: 'Stretch your legs.'" led Ty's first turn): the automation was
     made for an owner test step of v6.8.6.3, left switched on, and nothing told its record apart from one of his own. An
     automation a probe or a test makes says so (`madeFor: 'test'`, kept from its first save): it is never delivered to his
     next conversation or his phone, whatever its delivery says (`dueInConversation`). */
  const madeFor = existing ? existing.madeFor ?? null : t.madeFor === 'test' ? 'test' : null;
  const delivery = { mac: t.delivery?.mac !== false, remote: madeFor !== 'test' && t.delivery?.remote === true, nextConversation: madeFor !== 'test' && t.delivery?.nextConversation !== false };
  // Owner standing approvals for READ capabilities only, bound to exact arguments (e.g. the brief's weather coordinates).
  // The dispatcher re-checks that the capability is read-class; anything else still becomes a pending approval.
  const standing = Array.isArray(t.standing) ? t.standing.slice(0, 3).map((x) => ({ capabilityId: clean(x?.capabilityId, 80), args: x?.args && typeof x.args === 'object' ? x.args : {} })).filter((x) => x.capabilityId && JSON.stringify(x.args).length <= 600) : [];
  return { trigger: { id: existing?.id ?? (t.id === MORNING_BRIEF_ID ? MORNING_BRIEF_ID : `trg-${randomBytes(5).toString('hex')}`), name, kind, schedule, calendar, action, quietHours, delivery,
    allowEgress: t.allowEgress === true, standing, enabled: existing ? existing.enabled : t.enabled === true, builtin: existing?.builtin ?? null, ...(madeFor ? { madeFor } : {}),
    createdAt: existing?.createdAt ?? now, updatedAt: now, enabledAt: existing?.enabledAt ?? (t.enabled === true ? now : null), lastScheduledFor: existing?.lastScheduledFor ?? null, lastRun: existing?.lastRun ?? null } };
}

const MORNING_BRIEF = (now) => ({ id: MORNING_BRIEF_ID, name: 'Morning brief', kind: 'schedule', schedule: { time: '07:30', days: [1, 2, 3, 4, 5] }, calendar: null, action: { kind: 'brief' },
  quietHours: null, delivery: { mac: true, remote: true, nextConversation: true }, allowEgress: false, standing: [], enabled: false, builtin: 'morning-brief', createdAt: now, updatedAt: now, enabledAt: null, lastScheduledFor: null, lastRun: null });

/* v6.8.6.4 Gate 4 (#96): only an owner's own words (`instruction`, and from v6.8.7.3 `say`) may lead an unrelated answer. A
 * capability run's outcome (ran, failed, waiting for approval) is a `status` notice: it waits for a greeting or an
 * explicit "any updates?", so "What's the temperature?" can never be answered with a pending calendar deletion. */
const noticeKind = (t) => t.action.kind === 'brief' ? 'brief' : t.action.kind === 'instruction' || t.action.kind === 'say' ? 'reminder' : 'status';
const clock = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export function createTriggers({ dir, now = () => Date.now(), log = () => {}, tickMs = 30_000, autoTick = true }) {
  const file = join(dir, 'triggers.json');
  let state = load();
  const waiters = new Set();
  const startedAt = now();
  const RUNNER_LEASE_MS = 45_000;
  let runner = null;
  function runnerHeartbeat(id) {
    const key = clean(id, 80); if (!key) return;
    if (!runner || runner.id !== key || now() - runner.lastSeen > RUNNER_LEASE_MS) runner = { id: key, epoch: randomBytes(8).toString('hex'), since: now(), lastSeen: now() };
    else runner.lastSeen = now();
  }
  const runnerWasPresent = due => runner && due >= startedAt && runner.since <= due && now() - runner.lastSeen <= RUNNER_LEASE_MS;
  const ext = new Map();   // external rate: triggerId → [times]

  function load() {
    const fresh = { schema: 'locai-triggers/1', triggers: [MORNING_BRIEF(now())], runs: [], pending: [], notices: [], fired: {} };
    try {
      if (!existsSync(file)) return fresh;
      const s = JSON.parse(readFileSync(file, 'utf8'));
      if (!s || !Array.isArray(s.triggers)) throw new Error('shape');
      const out = { ...fresh, ...s, runs: Array.isArray(s.runs) ? s.runs : [], pending: Array.isArray(s.pending) ? s.pending : [], notices: Array.isArray(s.notices) ? s.notices : [], fired: s.fired && typeof s.fired === 'object' ? s.fired : {} };
      if (!out.triggers.some((t) => t.id === MORNING_BRIEF_ID)) out.triggers.unshift(MORNING_BRIEF(now()));
      // A run left "running" or "queued" by a stopped LocAI is never resumed: recorded as interrupted / missed.
      for (const r of out.runs) { if (r.status === 'running') Object.assign(r, { status: 'interrupted', summary: 'LocAI stopped while this run was in progress; it was not run again.', finishedAt: now() }); if (r.status === 'queued') Object.assign(r, { status: 'missed', summary: 'LocAI stopped before this run started; not run late.', finishedAt: now() }); }
      for (const p of out.pending) if (['claimed', 'executing'].includes(p.status)) Object.assign(p, { status: p.status === 'executing' ? 'unknown' : 'cancelled', outcome: 'LocAI restarted; never automatically retried.', finishedAt: now() });
      return out;
    } catch { return { ...fresh, triggers: [], loadError: 'The triggers file could not be read, so no trigger runs. Fix or remove .locai/tai/triggers/triggers.json.' }; }
  }
  function save() { if (state.loadError) return; mkdirSync(dir, { recursive: true }); const tmp = `${file}.${process.pid}.tmp`; writeFileSync(tmp, JSON.stringify(state, null, 2), { mode: 0o600 }); renameSync(tmp, file); }
  const wake = () => { for (const w of [...waiters]) w(); };
  const runOf = (id) => state.runs.find((r) => r.id === id);
  function addRun(t, fields) {
    const r = { id: `run-${randomBytes(5).toString('hex')}`, triggerId: t.id, name: t.name, at: now(), scheduledFor: null, status: 'queued', summary: null, actions: [], delivered: null, finishedAt: null, ...fields };
    state.runs.unshift(r); if (state.runs.length > MAX_RUNS) state.runs.length = MAX_RUNS;
    if (r.status !== 'queued') t.lastRun = { at: r.at, status: r.status, summary: r.summary };
    return r;
  }
  // Pending decisions are canonical. Runs and lastRun are materialized summaries; transitions preserve initial evidence.
  function syncRun(runId) {
    const r = runOf(runId); if (!r) return;
    const pending = state.pending.filter(p => p.runId === runId);
    if (pending.length && r.status !== 'running') {
      r.initialOutcome ??= { status: r.status, summary: r.summary, actions: structuredClone(r.actions), finishedAt: r.finishedAt };
      const priority = ['executing', 'claimed', 'waiting', 'unknown', 'failed', 'refused', 'cancelled', 'expired', 'declined', 'verified', 'duplicate'];
      const status = priority.find(st => pending.some(p => p.status === st)) ?? 'unknown';
      r.status = status === 'waiting' ? 'waiting-approval' : status === 'claimed' ? 'approved' : status;
      r.summary = status === 'declined' ? 'Declined — no action executed.' : status === 'waiting' ? 'Waiting for your approval.' : status === 'claimed' ? 'Approved; waiting to dispatch.' : status === 'executing' ? 'Approved; action in progress.' : status === 'verified' ? 'Executed and independently verified.' : status === 'unknown' ? 'Execution outcome unknown; inspect Activity before retrying.' : `${status[0].toUpperCase() + status.slice(1)} — see approval history.`;
      r.approvalHistory = pending.map(({ id, capabilityId, status, decision, decidedAt, outcome, activityId, transitions }) => ({ pendingId: id, capabilityId, status, decision, decidedAt, outcome, activityId, transitions }));
      r.actions = r.actions.map(a => { const p = pending.find(p => p.capabilityId === a.capabilityId); return p ? { ...a, state: p.status, detail: p.outcome ?? r.summary } : a; });
    }
    const t = state.triggers.find(t => t.id === r.triggerId);
    // Resolving an old run must never replace a newer Last result (ties resolved by insertion order).
    if (t && state.runs.find(x => x.triggerId === t.id) === r) t.lastRun = { id: r.id, at: r.at, status: r.status, summary: r.summary };
  }
  function transition(x, status, extra = {}) {
    x.transitions ??= [];
    x.transitions.push({ from: x.status, to: status, at: now(), ...extra });
    Object.assign(x, { status, ...extra }); syncRun(x.runId);
  }
  function cancelUndispatched(triggerId, reason) {
    for (const r of state.runs) if (r.triggerId === triggerId && ['queued', 'running'].includes(r.status)) {
      r.cancelRequestedAt = now();
      if (r.status === 'queued') Object.assign(r, { status: 'cancelled', summary: reason, finishedAt: now() });
      syncRun(r.id);
    }
    for (const p of state.pending) if (p.triggerId === triggerId && ['waiting', 'claimed'].includes(p.status)) transition(p, 'cancelled', { decidedAt: now(), outcome: reason });
  }
  const busy = (t) => state.runs.some((r) => r.triggerId === t.id && (r.status === 'queued' || r.status === 'running'));
  /** v6.8.7.3 D4: a Say that could not be said aloud, or a reminder that could not run, is kept for the next conversation (when that delivery is on), with why. */
  /** v6.8.8.2 F6: text without the quote marks that wrap all of it (straight or curly, any number of layers). Pure. */
  const unquote = (x) => { let v = String(x ?? '').trim(); for (let i = 0; i < 3 && /^["“”'‘’]/.test(v) && /["“”'‘’]$/.test(v) && v.length > 1; i++) v = v.slice(1, -1).trim(); return v; };
  function keepSayForNext(t, r, why) {
    // v6.8.7.3 Checkpoint A (owner, question 8): "Remind me" gets the same late delivery as Say.
    const say = t.action?.kind === 'say', remind = t.action?.kind === 'instruction';
    if ((!say && !remind) || !dueInConversation(t)) return;
    const when = clock(r.scheduledFor ?? r.at);
    // v6.8.8.2 F6: the automation's own text may already carry quotes ("Stretch your legs" was heard as “"Stretch your legs"”).
    const quoted = `“${unquote(t.action.text)}”`;
    const text = say
      ? (why === 'quiet' ? `It was your quiet time at ${when}, so I didn’t say this aloud. You asked me to say: ${quoted}`
        : `At ${when} I was due to say this aloud, but LocAI wasn’t running then. You asked me to say: ${quoted}`)
      : (why === 'quiet' ? `It was your quiet time at ${when}, so I held this reminder: ${quoted}`
        : `At ${when} I was due to remind you, but LocAI wasn’t running then: ${quoted}`);
    for (const n of state.notices) if (n.channel === 'next' && n.triggerId === t.id && !n.consumedAt) n.consumedAt = now();
    state.notices.unshift({ id: `ntc-${randomBytes(5).toString('hex')}`, channel: 'next', triggerId: t.id, name: t.name, at: now(), kind: 'reminder', expiresAt: dayOf(now(), 1).getTime(), status: 'queued', headline: text.slice(0, 280), text });
    if (state.notices.length > MAX_NOTICES) state.notices.length = MAX_NOTICES;
    r.delivered = { mac: null, remote: false, nextConversation: true };
    r.summary = `${r.summary} You’ll hear it at the start of your next conversation.`;
    if (state.runs.find((x) => x.triggerId === t.id) === r) t.lastRun = { at: r.at, status: r.status, summary: r.summary };
  }

  /** One scheduler pass. Exported for tests (the launcher calls it every tickMs). */
  function tick() {
    if (state.loadError) return;
    const t0 = now(); let changed = false;
    for (const t of state.triggers) {
      if (!t.enabled || t.kind !== 'schedule' || !t.schedule) continue;
      const due = lastDue(t.schedule, t0); if (due == null) continue;
      const since = Math.max(t.lastScheduledFor ?? 0, t.enabledAt ?? t.createdAt ?? 0);
      if (due <= since) continue;
      t.lastScheduledFor = due; changed = true;
      if (inQuietHours(t.quietHours, due)) { keepSayForNext(t, addRun(t, { scheduledFor: due, status: 'held-quiet', summary: `Quiet hours (${t.quietHours.start}–${t.quietHours.end}): not run.`, finishedAt: t0 }), 'quiet'); continue; }
      if (!runnerWasPresent(due)) {
        const n = dueCount(t.schedule, since, due);
        keepSayForNext(t, addRun(t, { scheduledFor: due, status: 'missed', summary: `LocAI wasn’t running at ${new Date(due).toLocaleString()}${n > 1 ? ` (missed ${n} times)` : ''}; not run late.`, finishedAt: t0 }), 'missed');
        continue;
      }
      if (busy(t)) { addRun(t, { scheduledFor: due, status: 'skipped', summary: 'The previous run had not finished; this one was skipped (no stacking).', finishedAt: t0 }); continue; }
      addRun(t, { scheduledFor: due, runnerEpoch: runner.epoch, schedulingDelayMs: t0 - due });
    }
    for (const r of state.runs) if (r.status === 'queued' && ((r.runnerEpoch && (!runner || runner.epoch !== r.runnerEpoch || t0 - runner.lastSeen > RUNNER_LEASE_MS)) || t0 - r.at > TRIGGER_GRACE_MS)) { Object.assign(r, { status: 'missed', summary: 'No LocAI window on the Mac picked this run up in time; not run late.', finishedAt: t0 }); const t = state.triggers.find((x) => x.id === r.triggerId); if (t) { t.lastRun = { at: r.at, status: 'missed', summary: r.summary }; keepSayForNext(t, r, 'missed'); } changed = true; }
    for (const p of state.pending) if (['waiting', 'claimed'].includes(p.status) && t0 >= Math.min(p.expiresAt, p.claimExpiresAt ?? Infinity)) { transition(p, 'expired', { decidedAt: t0, outcome: 'Approval expired before execution.' }); changed = true; }
    if (changed) { save(); wake(); }
  }
  /** The runner asks for a calendar-relative firing (deduplicated per event and start). */
  function fireCalendar(triggerId, key, scheduledFor) {
    const t = state.triggers.find((x) => x.id === triggerId);
    if (!t || !t.enabled || t.kind !== 'calendar') return { code: 404, body: { error: 'No such enabled calendar trigger.' } };
    const k = clean(key, 200); if (!k) return { code: 422, body: { error: 'Missing event key.' } };
    const fired = (state.fired[t.id] ??= []);
    if (fired.includes(k)) return { code: 200, body: { status: 'already-fired' } };
    fired.push(k); if (fired.length > MAX_FIRED_KEYS) fired.splice(0, fired.length - MAX_FIRED_KEYS);
    const when = Number(scheduledFor) || now();
    const r = inQuietHours(t.quietHours, now()) ? addRun(t, { scheduledFor: when, status: 'held-quiet', summary: 'Quiet hours: not run.', finishedAt: now() })
      : busy(t) ? addRun(t, { scheduledFor: when, status: 'skipped', summary: 'The previous run had not finished (no stacking).', finishedAt: now() }) : addRun(t, { scheduledFor: when });
    if (r.status === 'held-quiet') keepSayForNext(t, r, 'quiet');
    save(); wake(); return { code: 200, body: { status: r.status, runId: r.id } };
  }
  /** An authenticated external call (Remote TAI, a paired device). Owner-named external triggers only; no stacking. */
  function fireExternal(ref, by, deviceId = null) {
    const want = clean(ref, 80).toLowerCase();
    const t = state.triggers.find((x) => x.kind === 'external' && (x.id === want || x.name.toLowerCase() === want));
    if (!t) return { code: 404, body: { status: 'unknown', reply: 'There is no shortcut trigger with that name in TIA.' } };
    if (!t.enabled) return { code: 409, body: { status: 'paused', reply: `${t.name} is paused in TIA.` } };
    const times = (ext.get(t.id) ?? []).filter((x) => now() - x < 10 * 60_000); if (times.length >= 6) return { code: 429, body: { status: 'rate', reply: `${t.name} ran several times just now; try again later.` } };
    times.push(now()); ext.set(t.id, times);
    if (inQuietHours(t.quietHours, now())) { keepSayForNext(t, addRun(t, { scheduledFor: now(), status: 'held-quiet', summary: 'Quiet hours: not run.', finishedAt: now(), by: clean(by, 60) }), 'quiet'); save(); return { code: 200, body: { status: 'held-quiet', reply: `${t.name} is in its quiet hours, so it didn’t run.` } }; }
    if (busy(t)) return { code: 409, body: { status: 'busy', reply: `${t.name} is already running.` } };
    const r = addRun(t, { scheduledFor: now(), by: clean(by, 60), deviceId }); save(); wake();
    return { code: 202, body: { status: 'queued', runId: r.id, reply: `${t.name} started on your Mac.` } };
  }
  /** Delivered text for a channel ('remote' | 'next'). */
  // Z3: a notice of an automation made for a test is never handed out (one queued before the mark existed included).
  const notices = (channel) => state.notices.filter((n) => n.channel === channel && !n.consumedAt && (!n.expiresAt || n.expiresAt > now()) && state.triggers.find((t) => t.id === n.triggerId)?.madeFor !== 'test').slice(0, 10);
  const view = () => ({ triggers: state.triggers.map((t) => ({ ...t, nextRunAt: t.enabled && t.kind === 'schedule' && t.schedule ? nextDue(t.schedule, now()) : null, running: busy(t) })),
    runs: state.runs.slice(0, 50), pending: state.pending.map(({ claim, ...p }) => p).filter((p) => p.status === 'waiting' || now() - (p.decidedAt ?? p.at) < 7 * DAY).slice(0, 30), loadError: state.loadError ?? null, now: now() });

  async function handleLocal(url, req, json, readBody) {
    if (!url.pathname.startsWith('/tai/triggers')) return false;
    const p = url.pathname.slice('/tai/triggers'.length).replace(/^\//, ''), get = req.method === 'GET';
    let body = {};
    if (!get) { if (req.method !== 'POST') { json(405, { error: 'GET or POST.' }); return true; } const b = await readBody(req); if (b.error) { json(400, { error: 'Bad or oversized request.' }); return true; } body = b.body ?? {}; }
    if (state.loadError && !(get && p === '')) { json(409, { error: state.loadError }); return true; }
    if (!get && p === 'runner') { runnerHeartbeat(body.id); json(200, { ok: true }); return true; }
    if (!get && p === 'runner/stop') { if (runner?.id === body.id) runner = null; tick(); save(); json(200, { ok: true }); return true; }
    if (get && p === '') { tick(); json(200, view()); return true; }
    if (!get && p === 'save') {
      const existing = body.id ? state.triggers.find((t) => t.id === body.id) : null;
      if (body.id && !existing) { json(404, { error: 'No such trigger.' }); return true; }
      if (!existing && state.triggers.length >= MAX_TRIGGERS) { json(409, { error: 'Thirty triggers is the limit; delete one first.' }); return true; }
      const v = validateTrigger(body, existing, now()); if (v.error) { json(422, { error: v.error }); return true; }
      if (existing) Object.assign(existing, v.trigger); else state.triggers.push(v.trigger);
      save(); json(200, view()); return true;
    }
    if (!get && p === 'enable') {
      const t = state.triggers.find((x) => x.id === body.id); if (!t) { json(404, { error: 'No such trigger.' }); return true; }
      t.enabled = body.enabled === true; if (t.enabled) { t.enabledAt = now(); t.lastScheduledFor = null; } t.updatedAt = now();
      if (!t.enabled) cancelUndispatched(t.id, 'Paused before dispatch; no queued action will run.');
      save(); wake(); json(200, view()); return true;
    }
    if (!get && p === 'delete') {
      const t = state.triggers.find((x) => x.id === body.id); if (!t) { json(404, { error: 'No such trigger.' }); return true; }
      if (t.builtin) { json(409, { error: 'The morning brief is built in: pause it instead.' }); return true; }
      cancelUndispatched(t.id, 'The trigger was deleted before dispatch.');
      state.triggers = state.triggers.filter((x) => x.id !== t.id); delete state.fired[t.id];
      for (const r of state.runs) if (r.triggerId === t.id && r.status === 'queued') Object.assign(r, { status: 'cancelled', summary: 'The trigger was deleted.', finishedAt: now() });
      for (const x of state.pending) if (x.triggerId === t.id && x.status === 'waiting') Object.assign(x, { status: 'cancelled', decidedAt: now() });
      save(); json(200, view()); return true;
    }
    if (!get && p === 'run-now') {   // the owner's own "Run now" (not a schedule): same governed run, recorded as by the owner
      const t = state.triggers.find((x) => x.id === body.id); if (!t) { json(404, { error: 'No such trigger.' }); return true; }
      if (busy(t)) { json(409, { error: `${t.name} is already running.` }); return true; }
      const r = addRun(t, { scheduledFor: now(), by: 'owner (Run now)' }); save(); wake(); json(200, { runId: r.id, ...view() }); return true;
    }
    // The trigger runner in the LocAI window.
    if (get && p === 'next') {
      const runnerId = url.searchParams.get('runnerId');
      // A long poll can outlive its browser window. Never claim work into a dead
      // connection; invalidate its lease so scheduled work is recorded Missed.
      const disconnected = () => {
        if (!req.socket?.destroyed) return false;
        if (runner?.id === runnerId) runner = null;
        tick(); save(); return true;
      };
      if (disconnected()) { json(200, { run: null }); return true; }
      runnerHeartbeat(runnerId);
      tick();
      const wait = Math.min(25_000, Math.max(0, Number(url.searchParams.get('wait')) || 0));
      let r = state.runs.slice().reverse().find((x) => x.status === 'queued');
      if (!r && wait) { await new Promise((resolve) => { const tm = setTimeout(() => { waiters.delete(done); resolve(); }, wait); const done = () => { clearTimeout(tm); waiters.delete(done); resolve(); }; waiters.add(done); }); r = state.runs.slice().reverse().find((x) => x.status === 'queued'); }
      if (disconnected()) { json(200, { run: null }); return true; }
      tick();
      if (r?.status !== 'queued') r = null;
      if (!r) { json(200, { run: null }); return true; }
      const t = state.triggers.find((x) => x.id === r.triggerId);
      if (!t || (!t.enabled && r.by !== 'owner (Run now)')) { Object.assign(r, { status: 'cancelled', summary: 'The trigger no longer exists.', finishedAt: now() }); save(); json(200, { run: null }); return true; }
      Object.assign(r, { status: 'running', claimedAt: now() }); save();
      json(200, { run: r, trigger: t }); return true;
    }
    if (!get && p === 'outcome') {
      const r = runOf(clean(body.runId, 40)); if (!r || r.status !== 'running') { json(404, { error: 'No such running trigger run.' }); return true; }
      // v6.8.7.3 D4: `stopped` — the owner pressed Stop while (or before) a Say was spoken; nothing of it is delivered later.
      const status = ['done', 'failed', 'waiting-approval', 'refused', 'stopped'].includes(body.status) ? body.status : 'failed';
      const actions = Array.isArray(body.actions) ? body.actions.slice(0, 10).map((a) => ({ capabilityId: clean(a?.capabilityId, 80), title: clean(a?.title, 120), state: clean(a?.state, 30), detail: clean(a?.detail, 200) })) : [];
      const text = body.text == null ? null : String(body.text).slice(0, 6000), headline = clean(body.headline, 300);
      const t = state.triggers.find((x) => x.id === r.triggerId);
      const delivered = { mac: clean(body.delivered?.mac, 60) || null, macVisible: 'unconfirmed', macPermission: clean(body.delivered?.permission, 30) || null, macRequestedAt: body.delivered?.mac === 'requested' ? now() : null, remote: false, nextConversation: false };
      if (text && t?.delivery?.remote && t.madeFor !== 'test') { state.notices.unshift({ id: `ntc-${randomBytes(5).toString('hex')}`, channel: 'remote', triggerId: r.triggerId, name: r.name, at: now(), kind: noticeKind(t), expiresAt: dayOf(now(), 1).getTime(), status: 'queued', headline, text }); delivered.remote = true; }
      if (text && t && dueInConversation(t)) { for (const n of state.notices) if (n.channel === 'next' && n.triggerId === r.triggerId && !n.consumedAt) n.consumedAt = now(); state.notices.unshift({ id: `ntc-${randomBytes(5).toString('hex')}`, channel: 'next', triggerId: r.triggerId, name: r.name, at: now(), kind: noticeKind(t), expiresAt: dayOf(now(), 1).getTime(), status: 'queued', headline, text }); delivered.nextConversation = true; }
      if (state.notices.length > MAX_NOTICES) state.notices.length = MAX_NOTICES;
      Object.assign(r, { status, summary: clean(body.summary, 600) || null, actions, delivered, finishedAt: now(), composedBy: clean(body.composedBy, 40) || null });
      syncRun(r.id);
      save(); json(200, { ok: true, run: r }); return true;
    }
    if (!get && p === 'fire') { const o = fireCalendar(clean(body.triggerId, 40), body.key, body.scheduledFor); json(o.code, o.body); return true; }
    if (!get && p === 'pending') {
      const r = runOf(clean(body.runId, 40)); if (!r || r.status !== 'running' || r.cancelRequestedAt) { json(409, { error: 'That run can no longer request approval.' }); return true; }
      const x = { id: `pend-${randomBytes(5).toString('hex')}`, runId: r.id, triggerId: r.triggerId, name: r.name, capabilityId: clean(body.capabilityId, 80), title: clean(body.title, 120), effect: clean(body.effect, 20),
        args: body.args && typeof body.args === 'object' ? JSON.parse(JSON.stringify(body.args).slice(0, 4000)) : {}, summary: clean(body.summary, 600),
        fields: Array.isArray(body.fields) ? body.fields.slice(0, 8).map((f) => ({ label: clean(f?.label, 40), value: clean(f?.value, 200) })) : [], at: now(), expiresAt: now() + PENDING_TTL_MS, status: 'waiting' };
      state.pending.unshift(x); if (state.pending.length > 100) state.pending.length = 100; save(); json(200, { id: x.id }); return true;
    }
    if (!get && p === 'run/validate') {
      const r = runOf(clean(body.runId, 40));
      if (!r || r.status !== 'running' || r.cancelRequestedAt || !state.triggers.some(t => t.id === r.triggerId && (!body.egress || t.allowEgress))) { json(409, { error: 'This automation was paused, cancelled or removed before dispatch.' }); return true; }
      json(200, { ok: true }); return true;
    }
    if (!get && ['pending/claim', 'pending/authorize', 'pending/complete', 'pending/resolve'].includes(p)) {
      const x = state.pending.find(y => y.id === clean(body.id, 40));
      if (!x) { json(404, { error: 'That approval is no longer waiting.' }); return true; }
      if (['waiting', 'claimed'].includes(x.status) && now() >= Math.min(x.expiresAt, x.claimExpiresAt ?? Infinity)) {
        transition(x, 'expired', { decidedAt: now(), outcome: 'Approval expired before execution.' }); save();
      }
      if (p === 'pending/resolve' || p === 'pending/claim') {
        if (x.status !== 'waiting') { json(409, { error: 'That approval is no longer waiting.' }); return true; }
        if (body.decision !== 'approved' && body.decision !== 'declined') { json(422, { error: 'Choose approve or decline.' }); return true; }
        // The legacy resolve endpoint may only decline: approval must be claimed BEFORE dispatch, never after.
        if (p === 'pending/resolve' && body.decision === 'approved') { json(409, { error: 'Approval must be claimed before execution.' }); return true; }
        if (body.decision === 'declined') transition(x, 'declined', { decision: 'declined', decidedAt: now(), outcome: 'Declined — no action executed.' });
        else {
          x.claim = randomBytes(24).toString('hex'); x.claimExpiresAt = Math.min(x.expiresAt, now() + CLAIM_TTL_MS);
          transition(x, 'claimed', { decision: 'approved', decidedAt: now() });
        }
      } else {
        if (!body.claim || body.claim !== x.claim) { json(409, { error: 'Invalid approval claim.' }); return true; }
        if (p === 'pending/authorize') {
          if (x.status !== 'claimed') { json(409, { error: 'That approval cannot execute again.' }); return true; }
          transition(x, 'executing', { dispatchedAt: now() });
        } else {
          if (!['claimed', 'executing'].includes(x.status)) { json(409, { error: 'That approval is already complete.' }); return true; }
          const status = ['verified', 'unknown', 'failed', 'refused', 'cancelled', 'duplicate'].includes(body.status) ? body.status : 'unknown';
          transition(x, status, { outcome: clean(body.outcome, 300), activityId: clean(body.activityId, 80) || null, finishedAt: now() });
        }
      }
      save(); wake(); json(200, { ok: true, pending: x, claim: p === 'pending/claim' ? x.claim : undefined }); return true;
    }
    if (get && p === 'notices') { json(200, { notices: notices(url.searchParams.get('channel') === 'remote' ? 'remote' : 'next') }); return true; }
    if (!get && (p === 'notices/present' || p === 'notices/consume')) {
      const n = state.notices.find(y => y.id === clean(body.id, 40));
      if (n && !n.consumedAt) {
        n.presentedAt ??= now(); n.status = 'presented';
        if (p === 'notices/consume') { n.consumedAt = now(); n.status = 'consumed'; n.consumedBasis = ['spoken', 'text-shown', 'owner-acknowledged'].includes(body.basis) ? body.basis : 'owner-acknowledged'; }
        save();
      }
      json(200, { ok: true }); return true;
    }
    json(404, { error: 'Unknown triggers route.' }); return true;
  }

  for (const r of state.runs) syncRun(r.id);
  function cancelRemoteDevice(deviceId) {
    for (const r of state.runs) if ((!deviceId || r.deviceId === deviceId) && r.deviceId && ['queued', 'running', 'waiting-approval', 'approved'].includes(r.status)) {
      r.cancelRequestedAt = now();
      if (r.status === 'queued') Object.assign(r, { status: 'cancelled', summary: 'The originating device was removed or Remote access was turned off.', finishedAt: now() });
      syncRun(r.id);
      for (const p of state.pending) if (p.runId === r.id && ['waiting', 'claimed'].includes(p.status)) transition(p, 'cancelled', { decidedAt: now(), outcome: 'Remote authority revoked before dispatch.' });
    }
    save(); wake();
  }
  let timer = null;
  if (autoTick) { tick(); timer = setInterval(tick, tickMs); timer.unref?.(); }
  return { handleLocal, tick, runnerHeartbeat, fireExternal, fireCalendar, cancelRemoteDevice, notices, view, shutdown: () => { if (timer) clearInterval(timer); timer = null; }, _state: () => state };
}
