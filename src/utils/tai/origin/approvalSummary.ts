// ── origin/approvalSummary.ts (v6.8.6.3 Stage 3 F0.1) — what an approval shows, in words, wherever it is answered ──────
// The Mac card, the remote page and the trigger's pending list all show the SAME exact fields. A calendar event shows its
// title, day and times in this Mac's time zone with the year; anything else shows its arguments. Bounded, no secrets.
import type { TaiCapability } from '../contracts';

const when = (iso: unknown) => { const d = new Date(String(iso)); return Number.isFinite(d.getTime()) ? d.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : String(iso ?? ''); };
export interface ApprovalField { label: string; value: string }
export function approvalSummary(capability: Pick<TaiCapability, 'id' | 'title'>, args: Record<string, unknown>): { text: string; fields: ApprovalField[] } {
  if (capability.id === 'sense.calendar.create') {
    const fields = [{ label: 'Title', value: String(args.title ?? '') }, { label: 'Starts', value: when(args.start) }, { label: 'Ends', value: when(args.end) }];
    if (args.notes) fields.push({ label: 'Notes', value: String(args.notes).slice(0, 200) });
    return { text: `Add “${String(args.title ?? '').slice(0, 120)}” to your calendar: ${when(args.start)} – ${when(args.end)}.`, fields };
  }
  if (capability.id === 'sense.reminders.create') {   // v6.8.8.6 B3
    const allDay = args.allDay === true, due = String(args.due ?? '');
    const dueText = !due ? 'No due date' : allDay ? new Date(due).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : when(due);
    const fields = [{ label: 'Reminder', value: String(args.title ?? '') }, { label: 'Due', value: dueText }, { label: 'List', value: String(args.list ?? '') || (args.listId ? 'The list you named' : 'Your default list') }];
    if (args.workedOut) fields.push({ label: 'Worked out', value: String(args.workedOut).slice(0, 80) });   // v6.8.8.6 2B: "in 20 minutes, from 3:22 PM: 3:42 PM"
    if (args.said) fields.push({ label: 'Said in the meeting', value: `${String(args.said).slice(0, 80)} (not a date TIA could set exactly)` });
    return { text: `Make the reminder “${String(args.title ?? '').slice(0, 120)}”: ${dueText.toLowerCase() === 'no due date' ? 'no due date' : `due ${dueText}`}.`, fields };
  }
  if (capability.id === 'sense.calendar.delete-created') return { text: 'Delete one event TIA added.', fields: [{ label: 'Event', value: String(args.eventId ?? '').slice(0, 80) }] };
  const fields = Object.entries(args).slice(0, 8).map(([k, v]) => ({ label: k.slice(0, 40), value: (typeof v === 'string' ? v : JSON.stringify(v) ?? '').slice(0, 200) }));
  return { text: `${capability.title}: ${JSON.stringify(args).slice(0, 400)}`, fields };
}
