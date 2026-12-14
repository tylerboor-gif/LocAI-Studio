// ── capabilities/appleTools.ts (v6.8.6.2 Gate D) — the Apple model's tools: it asks, the dispatcher answers ──────────
//
// The tool list comes from the resolver snapshot: only capabilities that are model-callable, read-class, ready, switched
// on and auto-approved, and only while "Let TAI decide" is on; at most 8, each description ≤ 200 characters. A toolCall
// chunk from LocAI Senses is answered by `dispatchCapability({ requestedBy: 'apple-tool-call' })` (which refuses anything
// else whatever the model names) and the result goes back with `appleModel.toolResult`, rendered compactly (≤ 1,500
// characters: Apple's context is small and shared). Receipts carry tool, ms, outcome and result size, never content.
import type { CapabilitySnapshot } from './resolve';
import type { TaiCapability } from '../contracts';
import { dispatchCapability } from './dispatch';
import { capabilityAsksFirst } from '../shortcutPrefs';
import { sayDate } from '../dateWords';
import './bindings';
import '../senses/calendar';
import '../senses/spotlight';
import '../senses/readers';
import { renderRemindersForTool, type RemindersRead } from '../senses/readers';
import { calendarRangeText, type CalendarEvent } from '../senses/calendar';

/** v6.8.8.8 s4 (Gate R, rule 22): Apple's tool limits, from the one file the stand-in reads too (held equal to
 *  AppleToolCalls.swift by test). */
export { APPLE_TOOL_LIMITS } from '../../../../scripts/tai-native/apple-tool-limits.mjs';
import { APPLE_TOOL_LIMITS } from '../../../../scripts/tai-native/apple-tool-limits.mjs';
/** Preference order when more than 8 qualify (LocAI's own senses first, then the owner's read shortcuts by name). */
const ORDER = ['sense.calendar.read', 'sense.reminders.read', 'sense.spotlight.search', 'projects.files.list'];

/** v6.8.8.8 s6 (D6): `optional`, the field's own mark (absent: required), as LocAI Senses reads it (apple-tool-limits.mjs). */
export interface AppleToolField { name: string; kind: 'string' | 'enum' | 'boolean'; description: string; choices?: string[]; optional?: boolean }
export interface AppleToolDecl { name: string; description: string; fields: AppleToolField[] }
export interface AppleToolSet { decls: AppleToolDecl[]; byName: ReadonlyMap<string, string>; hash: string }
export interface AppleToolReceipt { name: string; capability: string; ms: number; outcome: string; resultChars: number; /** Gate S R2: the day range a calendar read covered. */ range?: { start: string; end: string } }

/** A Foundation Models tool name for a capability id: snake_case, ≤ 64. */
export function appleToolName(id: string): string {
  const base = id.replace(/^sense\./, '').replace(/^shortcut:/, 'shortcut_').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const n = /^[a-z]/.test(base) ? base : `t_${base}`;
  return n.slice(0, 64);
}

function fieldsOf(c: TaiCapability): AppleToolField[] {
  // v6.8.8.8 s6 (D6): a tool argument is required unless marked; her read tools keep what they had (every argument
  // optional: the model may leave out a range, a query or a shortcut's text), so each is marked optional here.
  if (c.inputs.type === 'text') return [{ name: 'input', kind: 'string', description: 'The text to give it.', optional: true }];
  if (c.inputs.type !== 'object') return [];
  return c.inputs.fields.slice(0, 8).map(f => ({ name: f.name.replace(/[^a-z0-9_]/gi, '_').toLowerCase(), kind: f.kind === 'boolean' ? 'boolean' : f.kind === 'enum' ? 'enum' : 'string', description: f.description.slice(0, 200), ...(f.kind === 'enum' && f.choices ? { choices: f.choices } : {}), optional: true }));
}

/** Is this capability offered to the Apple model now? */
/** v6.8.8.3 corrective G2: a read Ty set to "Asks first" on its card is not offered to the model (shortcutPrefs.ts). */
export const appleToolEligible = (c: TaiCapability) => c.modelCallable && c.effect === 'read' && c.readiness === 'ready' && c.enabled && c.approval.policy === 'auto' && !capabilityAsksFirst(c.id);

export function appleToolList(snapshot: CapabilitySnapshot): AppleToolSet {
  if (!snapshot.letTaiDecide) return { decls: [], byName: new Map(), hash: 'off' };
  const rank = (id: string) => { const i = ORDER.indexOf(id); return i < 0 ? ORDER.length : i; };
  const eligible = snapshot.entries.filter(appleToolEligible).sort((a, b) => rank(a.id) - rank(b.id) || a.id.localeCompare(b.id)).slice(0, APPLE_TOOL_LIMITS.maxTools);
  const byName = new Map<string, string>(), decls: AppleToolDecl[] = [];
  for (const c of eligible) {
    let name = appleToolName(c.id);
    for (let i = 2; byName.has(name); i++) name = `${appleToolName(c.id).slice(0, 60)}_${i}`;
    byName.set(name, c.id);
    decls.push({ name, description: c.description.slice(0, APPLE_TOOL_LIMITS.maxDescriptionChars), fields: fieldsOf(c) });
  }
  return { decls, byName, hash: decls.map(d => d.name).join(',') || 'none' };
}

const bound = (t: string) => t.length <= APPLE_TOOL_LIMITS.maxResultChars ? t : `${t.slice(0, APPLE_TOOL_LIMITS.maxResultChars - 1)}…`;
const day = (iso: string) => sayDate(iso);   // v6.8.8.8 s7 Gate S: the one way she says a date

/** The compact text the model reads for a tool result. */
export function renderAppleToolResult(id: string, value: unknown): string {
  if (id === 'sense.calendar.read') {
    const v = value as { events: CalendarEvent[]; start: string; end: string };
    return bound(calendarRangeText(v.events ?? [], new Date(v.start), new Date(v.end), false, APPLE_TOOL_LIMITS.maxResultChars));
  }
  if (id === 'sense.reminders.read') return bound(renderRemindersForTool(value as RemindersRead));   // v6.8.6.4 Gate 7
  if (id === 'projects.files.list') {
    const v = value as { project: string | null; files: Array<{ name: string; addedAt: number }>; known?: string[] };
    if (!v.project) return bound(`No project by that name. Projects: ${(v.known ?? []).join(', ') || 'none'}.`);
    if (!v.files.length) return `The ${v.project} project has no files.`;
    return bound([`Files in ${v.project}, newest first:`, ...v.files.map(f => `- ${f.name}${f.addedAt ? ` (${day(new Date(f.addedAt).toISOString())})` : ''}`)].join('\n'));
  }
  if (id === 'sense.spotlight.search') {
    const v = value as { results: Array<{ name: string; path: string; modified?: string }>; complete: boolean };
    if (!v.results?.length) return 'No files with that name in the folders Ty chose.';
    return bound([`Files found (names only; contents not read)${v.complete ? '' : ', partial'}:`, ...v.results.slice(0, 20).map(r => `- ${r.name} — ${r.path.replace(/\/[^/]+$/, '')}${r.modified ? ` (${day(r.modified)})` : ''}`)].join('\n'));
  }
  if (id.startsWith('shortcut:')) {
    const v = value as { text?: string | null; outcome?: string; outputBytes?: number };
    return bound(v.text?.trim() || (v.outcome === 'non-text' ? `It produced something that isn’t text (${v.outputBytes ?? 0} bytes).` : 'It returned nothing.'));
  }
  return bound(typeof value === 'string' ? value : JSON.stringify(value));
}

/** Answer one toolCall from the Apple model through the dispatcher. Never throws: a refusal is a typed error result. */
export async function answerAppleToolCall(tools: AppleToolSet, call: { callId: string; name: string; arguments: unknown }, ctx: { turnId?: string; sessionId?: string; signal?: AbortSignal }): Promise<{ result?: string; error?: string; receipt: AppleToolReceipt }> {
  const t0 = performance.now();
  const id = tools.byName.get(call.name);
  const receipt = (outcome: string, chars: number): AppleToolReceipt => ({ name: String(call.name).slice(0, 64), capability: id ?? 'none', ms: Math.round(performance.now() - t0), outcome, resultChars: chars });
  if (!id) return { error: `${String(call.name).slice(0, 64)} is not one of TAI’s tools.`, receipt: receipt('refused', 0) };
  const raw = call.arguments && typeof call.arguments === 'object' ? call.arguments as Record<string, unknown> : {};
  const args = Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v === 'string' || typeof v === 'boolean').map(([k, v]) => [k, typeof v === 'string' ? v.slice(0, 2000) : v]));
  const run = await dispatchCapability({ id, args, requestedBy: 'apple-tool-call', turnId: ctx.turnId, sessionId: ctx.sessionId, signal: ctx.signal, why: `Apple Intelligence asked for ${id}` });
  if (run.status !== 'ran') return { error: run.reason, receipt: receipt(run.status, 0) };
  const result = renderAppleToolResult(id, run.result!.value);
  const v = run.result!.value as { start?: unknown; end?: unknown };
  return { result, receipt: { ...receipt('ok', result.length), ...(id === 'sense.calendar.read' && typeof v?.start === 'string' && typeof v?.end === 'string' ? { range: { start: v.start, end: v.end } } : {}) } };
}
