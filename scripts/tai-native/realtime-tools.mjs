// v6.8.8.10 s3 (Gate B): the tools a realtime voice (Gemini Live 1, Grok Realtime) may be offered, by name, in ONE place.
// The page's bridge (src/utils/tai/brains/realtimeTools.ts) declares and runs only these; the Gemini Live wire
// (scripts/gemini-live-wire.mjs), which the launcher's broker locks into the single-use token, refuses any other name; the
// xAI session update is built from the same list. A stand-in reads this file too (house rule 22). v6.8.8.10 s4 (B4):
// `web_errand` joins the list: declared only while his Browser computer use switch is on as well (browser/computerUse.ts).
// v6.8.8.11 s4 (Gate C): `recall_past`, only while her memory of him may be seen by a cloud brain (paidSight.ts `memory`).
// v6.8.8.13 s5 (Gate A): `locai_code`, only while he lets her read LocAI's source and a cloud brain may see it (paidSight.ts `locaiCode`).
export const REALTIME_TOOL_NAMES = Object.freeze(['look_up', 'read_calendar', 'remember', 'recall_past', 'desktop_context', 'on_this_mac', 'look_camera', 'web_errand', 'locai_code']);
export const REALTIME_TOOLS_LATER = Object.freeze([]);
export const REALTIME_TOOL_MAX = 9;
/** A declaration's description at most (on_this_mac's, her longest, is about 1,700 characters: each kind on its line). */
export const REALTIME_TOOL_DESCRIPTION_MAX = 2400;
/** A list of function declarations a realtime voice may be offered, or the reason it may not. Pure. */
export function realtimeToolsProblem(tools) {
  if (!Array.isArray(tools)) return 'tools must be a list';
  if (tools.length > REALTIME_TOOL_MAX) return `at most ${REALTIME_TOOL_MAX} tools`;
  const seen = new Set();
  for (const t of tools) {
    if (!t || typeof t !== 'object' || Array.isArray(t)) return 'a tool must be an object';
    if (!REALTIME_TOOL_NAMES.includes(t.name)) return `${String(t.name).slice(0, 40)} is not a realtime tool`;
    if (seen.has(t.name)) return `${t.name} is declared twice`;
    seen.add(t.name);
    if (typeof t.description !== 'string' || !t.description.trim() || t.description.length > REALTIME_TOOL_DESCRIPTION_MAX) return `${t.name} needs a short description`;
    if (!t.parameters || typeof t.parameters !== 'object' || t.parameters.type !== 'object') return `${t.name} needs object parameters`;
    if (JSON.stringify(t.parameters).length > 4000) return `${t.name}'s parameters are too long`;
    if (Object.keys(t).some(k => !['name', 'description', 'parameters'].includes(k))) return `${t.name} has a field LocAI does not send`;
  }
  return null;
}
