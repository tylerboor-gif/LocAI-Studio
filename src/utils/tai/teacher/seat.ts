// ── teacher/seat.ts (v6.8.8.8 session 8, Gate M2) — the deep seat's own responders, for a lesson Ty starts ──
// The host registers the private cloud's and the paid brain's responders and each one's tool list when it builds the deep
// seat (host.ts), so "Teach her" asks the paid model through the same code path as a live paid turn, and builds the private
// cloud's request through its own (teacher/lesson.ts). Nothing here sends anything.
import type { TaiResponder, TaiResponderContext } from '../responder';
export interface TeacherSeat {
  pcc: TaiResponder; paid: TaiResponder;
  /** The tools each would be offered this turn (their named lists; host.ts toolList), or null when that brain's tools are off. */
  toolsFor: (context: TaiResponderContext, brain: 'pcc' | 'paid' | 'local') => readonly unknown[] | null;
  /** v6.8.8.9 s8 (Gate T): the local seat's responder (the deep seat's own), its tools' rule in her wording, and whether his
   *  Deep brain is a model on this Mac now (then it is the free student). Absent: no local student. */
  local?: TaiResponder; localRule?: () => string; localSeated?: () => boolean;
}
let seat: TeacherSeat | null = null;
export const setTeacherSeat = (s: TeacherSeat | null): void => { seat = s; };
export const teacherSeat = (): TeacherSeat | null => seat;
