/* ── v6.8.8.5 session 5 (X6, issue #63): the room's findings, for a linked ticket ─────────────────────────────────────
   "Attach the room's findings" adds every seat's latest reply to the ticket's local record, each named by its seat, model
   and reply number, and names every seat that did not reply. It is compiled from the transcript as it stands, with no
   model call, and it is not a synthesis: it never says the seats agree. Ty sees the exact text before it is added. */

export interface RoomMessage { speaker?: string; model?: string; content: string; participation?: { status?: string; reason?: string } }
export interface RoomFindings {
  text: string;
  /** Seats in the room (participants), and how many replied. */
  seats: number;
  heard: number;
  /** Models of the seats that replied, in room order. */
  models: string[];
}

/** The room's findings, from messages at or after `sinceIndex` (the replies that answer the linked ticket). */
export function roomFindings(messages: readonly RoomMessage[], participants: readonly string[], label: (speaker: string) => string, sinceIndex = 0): RoomFindings | null {
  const replies = messages.slice(Math.max(0, sinceIndex));
  const seats = participants.length ? [...participants] : [...new Set(replies.map(m => m.speaker).filter((s): s is string => !!s))];
  const heard: string[] = [], missing: string[] = [], models: string[] = [];
  for (const seat of seats) {
    const mine = replies.filter(m => m.speaker === seat);
    const said = mine.filter(m => m.content.trim());
    const last = said[said.length - 1];
    if (!last) {
      const skipped = [...mine].reverse().find(m => m.participation?.status === 'skipped');
      missing.push(`${label(seat)}${skipped ? ` (skipped: ${skipped.participation?.reason ?? 'no reason given'})` : ' (no reply yet)'}`);
      continue;
    }
    if (last.model) models.push(last.model);
    heard.push(`## ${label(seat)}${last.model ? ` · ${last.model}` : ''} · reply ${said.length}\n${last.content.trim()}`);
  }
  if (!heard.length) return null;
  const status = missing.length
    ? `Status: NEEDS_MORE_EVIDENCE. ${missing.length} of ${seats.length} seats not heard from: ${missing.join('; ')}.`
    : `Every seat replied (${seats.length}). Read each reply for where they agree and where they differ; this list does not say.`;
  const text = [`Roundtable findings: each seat's latest reply as it stands. Not a synthesis: no agreement is implied.`, status, ...heard].join('\n\n');
  return { text, seats: seats.length, heard: heard.length, models };
}
