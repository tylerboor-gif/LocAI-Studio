// ── teacher/seat.ts (v6.8.8.8 session 8, Gate M2) — the deep seat's own responders, for a lesson Ty starts ──
// The host registers the private cloud's and the paid brain's responders and each one's tool list when it builds the deep
// seat (host.ts), so "Teach her" asks the paid model through the same code path as a live paid turn, and builds the private
// cloud's request through its own (teacher/lesson.ts). Nothing here sends anything.
import type { TaiResponder, TaiResponderContext } from '../responder';
export interface TeacherSeat {
  pcc: TaiResponder; paid: TaiResponder;
  /** The tools each would be offered this turn (host.ts toolList), or null when that brain's tools are off. */
  toolsFor: (context: TaiResponderContext, brain: 'pcc' | 'paid' | 'local') => readonly unknown[] | null;
  /** v6.9.1 s1 (Gate B): the rule beside a brain's tools, with their Capability Card (host.ts). Absent: the rule alone. */
  ruleFor?: (tools: readonly unknown[] | null, brain: 'pcc' | 'paid' | 'local') => string;
  /** v6.8.8.9 s8 (Gate T): the local seat's responder (the deep seat's own), and whether his Deep brain is a model on this Mac
   *  now (then it is the free student). Absent: no local student. */
  local?: TaiResponder; localSeated?: () => boolean;
}
let seat: TeacherSeat | null = null;
export const setTeacherSeat = (s: TeacherSeat | null): void => { seat = s; };
export const teacherSeat = (): TeacherSeat | null => seat;
