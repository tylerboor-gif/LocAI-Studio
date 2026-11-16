// ── now.ts (v6.8.6.2 Gate S R2) — the owner's actual local date, time and time zone, for every turn of every brain ──
// Round 2: Apple's model read November 2026 events through its calendar tool and described them as February 2025: no
// brain was ever told today's date, and calendar lines carried no year. This line is built fresh for each turn (so a
// session that crosses midnight moves with it) and says "the owner's Mac clock", never a guess.
// v6.8.7.4 D2: Qwen reads it in the turn's LocAI note (start of the final user message), never in the system message, so
// the minute changing no longer invalidates the cached prompt. Minute precision is unchanged.

/** One plain sentence: weekday, full date with year, local time and the IANA time zone. */
export function nowLine(d: Date = new Date()): string {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const date = d.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const short = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(d).find(p => p.type === 'timeZoneName')?.value;
  return `Right now it is ${date}, ${time}, ${tz}${short ? ` (${short})` : ''}, by the owner's Mac clock. Use this for “today”, “tomorrow” and every date and year you say.`;
}

/** v6.8.7.4 D2 (audit D21): the short form of the same line (Apple's light turns): date, time, whose clock. */
export function shortNowLine(d: Date = new Date()): string {
  const date = d.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  return `It is ${date}, ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}, by the owner's Mac clock.`;
}
