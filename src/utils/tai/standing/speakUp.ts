// ── standing/speakUp.ts (v6.8.7.4 Gate 6, D6) — when TIA speaks up, and when she only puts it on the board ──
//
// One setting: Off, Important only (the default) or Chatty, and quiet hours.
//   · Important is exactly three cases: a reminder or a Say that Ty set; a job Ty asked for finishing while he is at the
//     Mac; something due within ten minutes.
//   · Chatty adds suggestions and "Since last time" when he comes back.
//   · Never while TIA is taking minutes. Never over Ty, and never over TIA's own reply: it waits (the same rule as a
//     finished job's delivery), and if the moment never comes it goes to the board instead. Stop stops it (it is spoken
//     through the same path as a Say, which Stop ends) and a line queued before Stop is never spoken.
//   · The Mac's mute is not readable in this build, so it is never assumed: the board and the notification always carry it.
//   · Everything else goes to the board and a notification that opens Today. No Mail text ever goes in a notification.
// The board notes why she spoke ("due in 8 minutes"). Pure decisions; the caller speaks.
export type SpeakUpSetting = 'off' | 'important' | 'chatty';
export type SpeakUpKind = 'set-by-ty' | 'job-finished' | 'due-soon' | 'suggestion' | 'since-last-time' | 'mail' | 'other'
  /* v6.8.8.5 session 3 (Gate C2): a provider listed a chat model LocAI has not wired in (Ty asked her to notice them). */
  | 'new-model'
  /* v6.8.8.7 s4 (C3): a timer Ty set reached zero. Something he set: quiet hours do not silence it. */
  | 'timer';
export interface SpeakUpFacts {
  setting: SpeakUpSetting; kind: SpeakUpKind;
  /** quiet hours as "HH:MM"–"HH:MM" (may wrap past midnight), or null */
  quiet?: { start: string; end: string } | null; at: Date;
  scribing: boolean; replyActive: boolean; ownerSpeaking: boolean;
  /** Ty used the Mac within the last two minutes */
  atMac: boolean;
  /** for due-soon: minutes until it is due */
  dueInMin?: number;
  /** the line came from Mail (only ever counts; still never spoken in words of a message) */
  fromMail?: boolean;
}
export type SpeakUpDecision = { act: 'speak'; why: string } | { act: 'wait'; why: string } | { act: 'board'; why: string };

export const DUE_SOON_MIN = 10;
const minutes = (hhmm: string) => { const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
export function inQuiet(q: SpeakUpFacts['quiet'], at: Date): boolean {
  if (!q) return false;
  const s = minutes(q.start), e = minutes(q.end), t = at.getHours() * 60 + at.getMinutes();
  if (s == null || e == null || s === e) return false;
  return s < e ? t >= s && t < e : t >= s || t < e;
}
/** Is this one of the cases the setting speaks for? */
export function speaksFor(f: Pick<SpeakUpFacts, 'setting' | 'kind' | 'atMac' | 'dueInMin'>): string | null {
  if (f.setting === 'off') return null;
  if (f.kind === 'set-by-ty') return 'you set it';
  if (f.kind === 'timer') return 'you set a timer';
  if (f.kind === 'job-finished' && f.atMac) return 'a job you asked for finished while you were at the Mac';
  if (f.kind === 'new-model') return 'a provider listed a new model';
  if (f.kind === 'due-soon' && f.dueInMin != null && f.dueInMin <= DUE_SOON_MIN && f.dueInMin >= 0) return `due in ${Math.max(1, Math.round(f.dueInMin))} minute${Math.round(f.dueInMin) === 1 ? '' : 's'}`;
  if (f.setting === 'chatty' && (f.kind === 'suggestion' || f.kind === 'since-last-time')) return f.kind === 'suggestion' ? 'a suggestion (Chatty)' : 'you came back (Chatty)';
  return null;
}
export function decideSpeakUp(f: SpeakUpFacts): SpeakUpDecision {
  const why = speaksFor(f);
  if (!why) return { act: 'board', why: f.setting === 'off' ? 'Speaking up is off.' : 'Not one of the cases TIA speaks up for.' };
  if (f.fromMail) return { act: 'board', why: 'Mail is never read out unasked.' };
  if (f.scribing) return { act: 'board', why: 'TIA is taking minutes.' };
  if (inQuiet(f.quiet, f.at) && f.kind !== 'timer') return { act: 'board', why: 'Quiet hours.' };   // C3: a timer he set still rings
  if (f.replyActive || f.ownerSpeaking) return { act: 'wait', why: f.ownerSpeaking ? 'You are talking.' : 'TIA is answering.' };
  return { act: 'speak', why };
}
/** A notification never carries Mail text: a line from Mail is replaced by a count-only line. */
export function notificationText(text: string, fromMail: boolean, mailCount = 0): string {
  return fromMail ? (mailCount ? `${mailCount} new email${mailCount === 1 ? '' : 's'}. Open Today in LocAI to see more.` : 'New email. Open Today in LocAI to see more.') : text.slice(0, 200);
}

/* v6.8.8.7 s4 (D2): quiet hours are one setting he can see (Abilities › Automations & Retention, and a line in TIA › Voice). Until he
   sets his own, they are 10 pm to 8 am (the launcher's DEFAULT_QUIET_HOURS). */
export const quietHoursOf = (p: { quietHours?: { start: string; end: string } | null } | null | undefined) => p?.quietHours ?? null;
const clockOf = (hhmm: string) => { const m = minutes(hhmm); if (m == null) return hhmm; const h = Math.floor(m / 60), mm = m % 60, ap = h < 12 ? 'am' : 'pm', h12 = h % 12 || 12; return mm ? `${h12}:${String(mm).padStart(2, '0')} ${ap}` : `${h12} ${ap}`; };
/** "From 10 pm to 8 am." or "Off." Pure. */
export const quietWords = (q: { start: string; end: string } | null) => (q ? `From ${clockOf(q.start)} to ${clockOf(q.end)}.` : 'Off.');
