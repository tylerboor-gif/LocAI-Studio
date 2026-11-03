// ── capabilities/toolRelevance.ts (v6.8.6.3 Gate S round 3, TOOLS-01) — least privilege for model-selected tools ──────
//
// Standing consent lets TAI read the calendar or a project's files; it does not mean every question asks him to. Round 2
// (A2.4): a question about sidechain compression made Apple's model call `sense.calendar.read` and
// `projects.files.list`. Before a model-selected PERSONAL-DATA tool runs, the turn's own words must be about that kind of
// data; otherwise the call is refused before the dispatcher (receipt `not-relevant`) and the model is told to answer
// directly. The governed dispatcher, owner approval and consent are unchanged; this only narrows which turns may ask.
//
// Reasons are rule names, never the request's words or any data. Any other capability (owner read shortcuts included)
// keeps its existing behaviour: this is a targeted correction, not a new permission model.
import { calendarReadRequest, calendarToolRequest } from '../senses/calendarRange';
import { fileSearchRequest } from '../senses/spotlight';

export interface ToolEligibility { capability: string; eligible: boolean; reason: string }
export type ToolScope = 'none' | 'calendar' | undefined;

const CALENDAR = /\b(calendar|schedule[sd]?|appointments?|meetings?|events?|agenda|plans?|booked|busy|free time|commitments?|engagements?|reminders?)\b/;
const PROJECTS = /\b(projects?|files?|folders?|stems?|bounces?|uploads?)\b/;
const FIND = /\b(find|search|locate|look for|where('s| is| are)?)\b/;
const DOCS = /\b(files?|documents?|docs?|folders?|pdfs?|spreadsheets?|recordings?|audio files?|samples?)\b/;
/** The personal-data capabilities this gate covers (each needs its own kind of request). */
export const PERSONAL_DATA_TOOLS: readonly string[] = Object.freeze(['sense.calendar.read', 'projects.files.list', 'sense.spotlight.search']);

export function toolEligibility(capability: string, text: string, scope?: ToolScope): ToolEligibility {
  const t = text.toLowerCase().replace(/[’']/g, "'");
  if (scope === 'none') return { capability, eligible: false, reason: 'simple turn (LocAI rule): no tools' };
  if (scope === 'calendar') return capability === 'sense.calendar.read' ? { capability, eligible: true, reason: 'calendar question (LocAI rule)' } : { capability, eligible: false, reason: 'calendar question: only the calendar tool' };
  if (capability === 'sense.calendar.read')
    return calendarReadRequest(text) || calendarToolRequest(text) || CALENDAR.test(t) ? { capability, eligible: true, reason: 'request is about the calendar' } : { capability, eligible: false, reason: 'request is not about the calendar' };
  if (capability === 'projects.files.list')
    return PROJECTS.test(t) ? { capability, eligible: true, reason: 'request names projects or files' } : { capability, eligible: false, reason: 'request is not about projects or files' };
  if (capability === 'sense.spotlight.search')
    return fileSearchRequest(text) || (FIND.test(t) && DOCS.test(t)) ? { capability, eligible: true, reason: 'request asks to find files' } : { capability, eligible: false, reason: 'request does not ask to find files' };
  return { capability, eligible: true, reason: 'not personal data' };
}
