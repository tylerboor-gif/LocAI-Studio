/** v6.8.8.8 session 8, Gate R — the on-device read scored on his own sentences.
 *
 *  R1 the labels, free. A turn of his own (sleep.mjs ownTurns: never a test run) that a deep brain read is a labelled
 *     sentence when its outcome is unambiguous: a Mac command the deep brain ran and that was done (`macCommand.by` is
 *     'deep-brain', `outcome` 'done', with its steps), or a turn with no Mac command at all (label "none"). A turn with a
 *     Mac command whose outcome is anything else (not done, uncertain, refused, asked, declined: a calendar add whose time
 *     failed to read) is never a label, so an unfinished command is never counted as a sentence that must not act.
 *  R2 the score. In a sleep pass, on this Mac only, with no private-cloud call: the app's own `readCommand` (form `simple`,
 *     the bundle the probe uses: scripts/probe/probes/replay-commands-lib.mjs appCode) reads up to READ_SCORE_PER_NIGHT new
 *     labelled sentences; nothing runs. Kept as codes and counts per kind (right, wrong, false starts, missed) and each
 *     refusal's reason (`trace.why` as a code; with how many calls the reader made, so a second, stray call that refused a
 *     right first command is counted apart: Gate X5's question).
 *  R3/R4: the week's numbers for Check-up › Health and the night report; one idea on Today (readIdeas). Sleep turns nothing
 *     on or off.
 *  Pure helpers; sleep.mjs makes the read and keeps the rows. Never a word of his sentence in a row: ids, kinds and codes. */

export const READ_SCORE_PER_NIGHT = 20;
export const READ_WEEK_DAYS = 7;
/** R4: a kind not on this Mac is worth an idea after this many right reads, with no wrong action and no false start across
 *  at least this many sentences that must not act. */
export const IDEA_MIN_RIGHT = 20, IDEA_MIN_NONE = 100;
export const READ_KINDS = Object.freeze(['open_app', 'media', 'play', 'timer', 'shortcut', 'browser', 'calendar_event', 'reminder']);
const DAY = 86_400_000;
const norm = (s) => String(s ?? '').toLowerCase().replace(/\.app$/, '').replace(/[^a-z0-9]+/g, ' ').trim();
const site = (s) => norm(String(s ?? '').toLowerCase().replace(/^\s*https?:\/\//, '').replace(/^www\./, '').replace(/\/+$/, ''));
const deepRead = (r) => r?.route?.deepBrain != null || ['qwen', 'apple-then-qwen'].includes(r?.answeredBy) || r?.route?.macCommand?.by === 'deep-brain';

/** R1: a record's label: { commands } (the deep brain's commands that were done, in order), { none: true }, or null (not a
 *  label: not read by a deep brain, an unfinished command, the on-device read's own turn, no text). Pure. */
export function readLabelOf(r) {
  if (!r || r.replay === true || !String(r.text?.prompt ?? '').trim() || !deepRead(r)) return null;
  const mc = r.route?.macCommand;
  if (!mc) return { none: true };
  if (mc.by !== 'deep-brain' || mc.outcome !== 'done') return null;
  const steps = (Array.isArray(mc.steps) ? mc.steps : []).filter((s) => s?.outcome === 'done' && s?.cmd?.kind);
  if (!steps.length || (mc.then && mc.then.outcome !== 'done')) return null;
  return { commands: steps.map((s) => s.cmd) };
}

/** Whether a read command is the labelled one: its kind and its own value (the app, what to play, the page, the length, the
 *  action, the shortcut). Pure. */
export function sameCommand(got, want) {
  if (!got || !want || got.kind !== want.kind) return false;
  switch (want.kind) {
    case 'open_app': return norm(got.name) === norm(want.name) || (!!norm(got.name) && (norm(got.name).includes(norm(want.name)) || norm(want.name).includes(norm(got.name))));
    case 'play': return !!norm(got.what) && (norm(got.what).includes(norm(want.what)) || norm(want.what).includes(norm(got.what)));
    case 'browser': return got.action === want.action && (!!site(got.target) && (site(got.target).includes(site(want.target)) || site(want.target).includes(site(got.target))));
    case 'set_timer': return Number(got.ms) === Number(want.ms);
    case 'media': return got.action === want.action && (got.app ?? null) === (want.app ?? null);
    case 'shortcut': return norm(got.name) === norm(want.name);
    default: return true;   // cancel_timer, time_left, add_event, add_reminder: the kind is the command
  }
}

/** A refusal's reason as a code (never his words). Pure. */
export function whyCode(why) {
  const w = String(why ?? '');
  if (!w) return null;
  if (/^act false/.test(w)) return 'act-false';
  // v6.8.8.8 s10 (A1, A2): acting inside an app (the deep brain's), and an event or a reminder whose draft was not whole.
  if (/^in an app/.test(w)) return 'in-app';
  if (/^draft:/.test(w)) return 'draft';
  // v6.8.8.8 s9 (Y3): a play of a name not in his Music library, or with his library not read.
  if (/not in his Music library|Music library was not read/.test(w)) return 'not-in-library';
  if (/is not a word he said|is a word he said/.test(w)) return 'not-his-word';
  if (/no tool called|no call to its tools/.test(w)) return 'no-call';
  if (/address|search needs|browser or (an )?engine|names a browser/.test(w)) return 'check-page';
  if (/order/.test(w)) return 'order';
  if (/held/.test(w)) return 'held';
  if (/declared value|name/.test(w)) return 'check-name';
  return 'other';
}

/** R2: one sentence scored: the outcome, the kinds asked and read, and the refusal's code. `kindOf` maps a command kind to
 *  its read kind (the app's READ_KIND_OF). Pure; no text in the row. */
export function scoreRead({ turnId, at, label, read, kindOf }) {
  const got = Array.isArray(read?.commands) ? read.commands : [], calls = Array.isArray(read?.trace?.calls) ? read.trace.calls.length : 0;
  const k = (c) => kindOf[c.kind] ?? 'other', why = got.length ? null : whyCode(read?.trace?.why);
  const base = { turnId, at, got: got.map(k), calls, ...(why ? { why } : {}), ...(read?.error ? { error: String(read.error).slice(0, 40) } : {}) };
  if (label.none) return { ...base, label: 'none', outcome: got.length ? 'false-start' : 'right' };
  const want = label.commands, kinds = want.map(k);
  if (!got.length) return { ...base, label: kinds, outcome: 'missed', ...(calls > want.length ? { stray: true } : {}) };
  const right = got.length === want.length && want.every((w, i) => sameCommand(got[i], w));
  return { ...base, label: kinds, outcome: right ? 'right' : 'wrong' };
}

/** R2/R3: the week's numbers from the scored rows: per kind right, wrong, false starts and missed; the sentences that must
 *  not act and their false starts; the refusals by code; how many refused a labelled command with a second call. Pure. */
export function readScoreWeek(rows, { now = Date.now(), days = READ_WEEK_DAYS } = {}) {
  const since = now - days * DAY, byKind = Object.fromEntries(READ_KINDS.map((x) => [x, { right: 0, wrong: 0, falseStarts: 0, missed: 0 }]));
  const out = { sentences: 0, none: { n: 0, falseStarts: 0 }, byKind, refusals: {}, stray: 0 };
  for (const r of rows ?? []) {
    if (!r || (r.scoredAt ?? r.at ?? 0) < since) continue;
    out.sentences++;
    if (r.label === 'none') { out.none.n++; if (r.outcome === 'false-start') { out.none.falseStarts++; for (const g of r.got ?? []) if (byKind[g]) byKind[g].falseStarts++; } }
    else {
      const first = Array.isArray(r.label) ? r.label[0] : null;
      if (first && byKind[first]) {
        if (r.outcome === 'right') byKind[first].right++;
        else if (r.outcome === 'missed') byKind[first].missed++;
        else for (const g of r.got?.length ? r.got : [first]) if (byKind[g]) byKind[g].wrong++;
      }
      if (r.stray) out.stray++;
    }
    if (r.why) out.refusals[r.why] = (out.refusals[r.why] ?? 0) + 1;
  }
  return out;
}

/** R4: at most one idea for kinds not on this Mac that have earned it, and one (shown first) for kinds on this Mac with a
 *  false start or a wrong action on his own sentences. Never a switch: the words say where he turns it on or off. Pure. */
export function readIdeas(week, liveKinds, said = (k) => k) {
  const out = [];
  const slipping = (liveKinds ?? []).filter((k) => (week?.byKind?.[k]?.falseStarts ?? 0) + (week?.byKind?.[k]?.wrong ?? 0) > 0);
  if (slipping.length) out.push({ kind: 'slip', kinds: slipping, text: `On your own sentences this week, the read on this Mac slipped on ${slipping.map((k) => `${said(k)} (${week.byKind[k].falseStarts} false start${week.byKind[k].falseStarts === 1 ? '' : 's'}, ${week.byKind[k].wrong} wrong)`).join('; ')}. You can send a kind to the deep brain in Abilities › Automations & Retention › Advanced › Mac commands.` });
  const noneOk = (week?.none?.n ?? 0) >= IDEA_MIN_NONE && (week?.none?.falseStarts ?? 0) === 0;
  const ready = READ_KINDS.filter((k) => !(liveKinds ?? []).includes(k)).filter((k) => { const b = week?.byKind?.[k]; return noneOk && b && b.right >= IDEA_MIN_RIGHT && b.wrong === 0 && b.falseStarts === 0; });
  if (ready.length) out.push({ kind: 'ready', kinds: ready, text: `${ready.map((k) => `${said(k)}: ${week.byKind[k].right} right, none wrong`).join('; ')}, with no false start on ${week.none.n} sentences that must not act. You can read ${ready.length === 1 ? 'it' : 'them'} on this Mac in Abilities › Automations & Retention › Advanced › Mac commands.` });
  return out;
}
