// ── brains/realtimeTools.ts (v6.8.8.10 session 3, Gate B1; Gate C1's camera look) — her tools for a realtime voice ──
// [Ty, 12-20: realtime tools, off by default, metered on the chip.] One bridge for Gemini Live 1 and Grok Realtime:
//  · what is DECLARED: her safe tools (look_up, read_calendar, remember, recall_past, desktop_context, on_this_mac; look_camera on Live 1;
//    v6.8.8.13 s5: locai_code), by the names in scripts/tai-native/realtime-tools.mjs (the wire refuses any other), only while his Tools in cloud voice
//    sessions switch is on (realtimePrefs.ts; Zero-egress off), and each private source only as the paid brain may see it
//    (paidSight.ts: a realtime voice is a cloud brain: calendar, memory, what he has open and his screen each need their
//    "may see" switch). s4 (0.5): look_camera follows the one picture policy every cloud brain reads (cloudLookAllowed:
//    her camera ability and pictures and looks), offered to any voice whose model takes pictures; no model is named.
//    s4 (B4): web_errand, only while his Browser computer use switch is on too: the paid brain works the errand in LocAI
//    Browser (browser/computerUse.ts) and the voice is handed its short summary, or where it stopped for him.
//  · how a call RUNS: through turn/deepTools.ts runDeepTool, the very path the deep seat's calls take (the dispatcher, its
//    consents and cards, the never-touch list, the keeper, the Desktop Bridge's counts-only record, Activity), with a relay
//    seat in the deep brain's place: where the deep seat would be asked to answer from what LocAI read, the relay hands that
//    read back as text, and the realtime voice answers from it in its own voice. A call for a tool not declared this session,
//    or not known at all, is never run.
//  · what is RECORDED: on the reply it belongs to, the tool, whether it ran and how it ended (route.realtimeTools), and the
//    route facts the noticer and the record already read (what he has open, a keep, the web's sources). Never the data.
import type { TaiResponder, TaiResponderContext } from '../responder';
import type { TaiTurnRoute } from '../sessionProtocol';
import { LOOK_CAMERA_TOOL_NAME, type TurnTool } from '../turn/tools';
import { REALTIME_LOOK_UP, REALTIME_READ_CALENDAR, REALTIME_REMEMBER, RECALL_PAST_TOOL, LOCAI_CODE_TOOL, ON_THIS_MAC_TOOL, ON_THIS_MAC_NO_SCREEN, desktopContextTool } from './realtimeDeclarations';   // v6.9.1 s1 (A1)
import { runDeepTool, type DeepToolDeps } from '../turn/deepTools';
import { desktopKindsOn } from '../senses/desktopBridge';
import { locaiCodeOffered } from '../senses/locaiCode';   // v6.8.8.13 s5 (Gate A)
import { paidMaySee } from './paidSight';
import { realtimeToolsAllowed, realtimeLookAllowed } from '../realtimePrefs';
import { browserUseAllowed } from '../browser/browserUsePrefs';
import { runWebErrand, type WebErrandRun } from '../browser/computerUse';
import { PERSONA_RECORD } from '../personaRecord';
import { REALTIME_TOOL_NAMES, REALTIME_TOOLS_LATER, realtimeToolsProblem, type RealtimeToolDeclaration } from '../../../../scripts/tai-native/realtime-tools.mjs';

export type { RealtimeToolDeclaration };
export { LOOK_CAMERA_TOOL_NAME };   // v6.8.8.11 s3 (A1): one name for every brain (turn/tools.ts)
/** What the declarations are built from (read now by default; tests pass their own). `look`: the picture policy for a
 *  realtime voice now (realtimePrefs.ts realtimeLookAllowed); `vision`: whether this voice's model takes pictures (an
 *  adapter's fact, never a switch). */
export interface RealtimeToolSources { tools: boolean; look: boolean; vision: boolean; maySee: (source: 'calendar' | 'memory' | 'desktop' | 'desk') => boolean; desktopKinds: readonly string[]; /** s4 (B4) */ browser?: boolean; /** v6.8.8.13 s5 (Gate A): he lets her read LocAI's source, and a cloud brain may see it */ code?: boolean }
export const realtimeSourcesNow = (o: { vision: boolean }): RealtimeToolSources => ({ tools: realtimeToolsAllowed(), look: realtimeLookAllowed(), vision: o.vision, browser: browserUseAllowed(),
  maySee: s => paidMaySee(s), desktopKinds: desktopKindsOn(), code: locaiCodeOffered('paid') });

/** A JSON schema as a realtime provider takes it: type, description, properties, items, required and enum only. Pure. */
export function realtimeSchema(x: unknown): Record<string, unknown> {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return {};
  const o = x as Record<string, unknown>, out: Record<string, unknown> = {};
  if (typeof o.type === 'string') out.type = o.type;
  if (typeof o.description === 'string') out.description = o.description;
  if (o.properties && typeof o.properties === 'object') out.properties = Object.fromEntries(Object.entries(o.properties as Record<string, unknown>).map(([k, v]) => [k, realtimeSchema(v)]));
  if (o.items) out.items = realtimeSchema(o.items);
  if (Array.isArray(o.required) && o.required.length) out.required = o.required.filter(r => typeof r === 'string');
  if (Array.isArray(o.enum)) out.enum = o.enum.filter(e => typeof e === 'string');
  return out;
}
const declare = (t: TurnTool): RealtimeToolDeclaration => ({ name: t.function.name, description: t.function.description, parameters: realtimeSchema(t.function.parameters) as RealtimeToolDeclaration['parameters'] });
const him = PERSONA_RECORD.boss.name;
/** Gate C1: one camera snapshot, to a voice whose model takes pictures (attached to the call's own result). */
export const LOOK_CAMERA_DECLARATION: RealtimeToolDeclaration = Object.freeze({ name: LOOK_CAMERA_TOOL_NAME,
  description: `Take one photo with ${him}'s camera when he asks what he is holding or showing you, or asks you to look at something. LocAI takes one frame and sends it to you with the result; answer from it. Never on your own, and never to watch.`,
  parameters: Object.freeze({ type: 'object' as const, properties: Object.freeze({ what: { type: 'string', description: 'What he asked you to look at, in a few words.' } }) }) }) as RealtimeToolDeclaration;

/** s4 (B4): a web errand in LocAI Browser, worked by the paid brain. */
export const WEB_ERRAND_TOOL_NAME = 'web_errand';
export const WEB_ERRAND_DECLARATION: RealtimeToolDeclaration = Object.freeze({ name: WEB_ERRAND_TOOL_NAME,
  description: `Do a task for ${him} on a website in LocAI Browser, her own browser window: look something up on a site, check prices, hours or availability. The paid brain works the page; it never signs in, pays, books, sends or deletes (those stop for ${him}). Use only when he asks for a task on a site.`,
  parameters: Object.freeze({ type: 'object' as const, properties: Object.freeze({ goal: { type: 'string', description: 'What he wants done or found, in one sentence.' }, url: { type: 'string', description: 'The https address of the site, if he named one.' } }), required: ['goal'] }) }) as RealtimeToolDeclaration;
/** The functions a realtime voice is offered this session: none while his switches are off. Pure over `src`. */
export function realtimeToolList(src: RealtimeToolSources): RealtimeToolDeclaration[] {
  const out: RealtimeToolDeclaration[] = [];
  if (src.tools) {
    out.push(declare(REALTIME_LOOK_UP));
    if (src.maySee('calendar')) out.push(declare(REALTIME_READ_CALENDAR));
    if (src.maySee('memory')) out.push(declare(REALTIME_REMEMBER), declare(RECALL_PAST_TOOL));   // v6.8.8.11 s4 (Gate C)
    const desktop = src.maySee('desktop') ? desktopContextTool(src.desktopKinds) : null;
    if (desktop) out.push(declare(desktop));
    out.push(declare(src.maySee('desk') ? ON_THIS_MAC_TOOL : ON_THIS_MAC_NO_SCREEN));
  }
  if (src.tools && src.look && src.vision) out.push(LOOK_CAMERA_DECLARATION);
  if (src.tools && src.browser) out.push(WEB_ERRAND_DECLARATION);
  if (src.tools && src.code) out.push(declare(LOCAI_CODE_TOOL));
  const problem = realtimeToolsProblem(out);
  if (problem) throw new Error(`Realtime tools: ${problem}`);   // a declaration LocAI built that its own gate refuses is a defect, never sent
  return out;
}

/** What a realtime tool call came to: the text handed back to the voice, and the reply's record of it. */
export interface RealtimeToolRun { ok: boolean; output: string; outcome: string; route: Partial<TaiTurnRoute> }
export const NOT_OFFERED_LINE = 'LocAI did not run that: it is not one of the tools offered in this conversation. Say so plainly.';
export const LATER_LINE = 'LocAI cannot do errands from a realtime voice yet. Say so plainly.';
/** The route facts a realtime reply keeps from a call (the ones the record and the noticer read; never the data). */
const KEPT_ROUTE = ['desktopRead', 'kept', 'webLookup', 'restrictedSources', 'macCommand', 'deepTool'] as const;

/** v6.8.8.10 s3 (B1): what LocAI handed a seat to answer from, as text for a realtime voice (its read, its line). Pure. */
export function relayText(ctx: TaiResponderContext): string {
  const parts = [ctx.hostRead, ctx.hostData?.text, ctx.kept, ctx.tried, ctx.unread, ctx.documentDone].filter((x): x is string => typeof x === 'string' && !!x.trim());
  return parts.join('\n\n').slice(0, 24_000);
}
/** The seat a realtime call runs with: never a model, it hands back what LocAI read (relayText). */
export const relaySeat = (): TaiResponder => ({ source: 'xai-realtime', label: 'Realtime voice (LocAI hands the read back)', async respond(_text, ctx) { const out = relayText(ctx); if (out) ctx.onText?.(out); return out; } });

/** Run one call a realtime voice made. Never throws for a refusal; an abort is thrown. */
export async function runRealtimeTool(call: { id: string; name: string; args: unknown }, o: { offered: readonly string[]; text: string; sessionId?: string; turnId?: string; signal?: AbortSignal; deps?: DeepToolDeps;
  /** Gate C1: the camera look (the adapter takes and sends the frame). */ look?: (what: string) => Promise<{ ok: boolean; output: string; outcome: string }>;
  /** s4 (B4): the web errand's runner (tests pass a stand-in). */ webErrand?: (req: { goal: string; url?: string }, ctx: { signal?: AbortSignal; sessionId?: string }) => Promise<WebErrandRun> }): Promise<RealtimeToolRun> {
  const name = String(call.name ?? '').slice(0, 64), started = Date.now();
  const record = (ok: boolean, outcome: string, route: Partial<TaiTurnRoute> = {}) => ({ ...route, realtimeTools: [{ name, ok, outcome: outcome.slice(0, 60), ms: Date.now() - started }] } as Partial<TaiTurnRoute>);
  if ((REALTIME_TOOLS_LATER as readonly string[]).includes(name)) return { ok: false, output: LATER_LINE, outcome: 'not-offered-yet', route: record(false, 'not-offered-yet') };
  if (!(REALTIME_TOOL_NAMES as readonly string[]).includes(name) || !o.offered.includes(name)) return { ok: false, output: NOT_OFFERED_LINE, outcome: 'not-offered', route: record(false, 'not-offered') };
  const args = call.args && typeof call.args === 'object' && !Array.isArray(call.args) ? call.args as Record<string, unknown> : {};
  if (name === LOOK_CAMERA_TOOL_NAME) {
    const r = o.look ? await o.look(String(args.what ?? '').slice(0, 200)) : { ok: false, output: 'LocAI could not take a photo here.', outcome: 'no-camera' };
    return { ...r, route: record(r.ok, r.outcome) };
  }
  if (name === WEB_ERRAND_TOOL_NAME) {
    const r = await (o.webErrand ?? runWebErrand)({ goal: String(args.goal ?? o.text ?? '').slice(0, 300), ...(typeof args.url === 'string' && args.url ? { url: args.url.slice(0, 2000) } : {}) }, { ...(o.signal ? { signal: o.signal } : {}), ...(o.sessionId ? { sessionId: o.sessionId } : {}) });
    const outcome = r.state === 'paused' ? `paused-${r.pause?.state ?? 'stop'}` : r.state;
    return { ok: r.ok, output: `${r.said} Say this to him in your own words.`, outcome, route: { ...record(r.ok, outcome), webErrand: { state: r.state, steps: r.steps, ...(r.pause ? { stoppedAt: r.pause.state } : {}), ...(r.provider ? { provider: r.provider, model: r.model } : {}) } } as Partial<TaiTurnRoute> };
  }
  let route: Partial<TaiTurnRoute> = {}, heard = '';
  const context: TaiResponderContext = { turnIndex: 0, ...(o.sessionId ? { sessionId: o.sessionId } : {}), ...(o.turnId ? { currentTurnId: o.turnId } : {}), ...(o.signal ? { signal: o.signal } : {}), history: [],
    onRoute: r => { route = { ...route, ...r }; }, onText: t => { heard += t; } } as TaiResponderContext;
  const words = await runDeepTool({ text: o.text, words: '', calls: [{ id: call.id || `rt-${started}`, name, arguments: JSON.stringify(args) }], context, seat: relaySeat(), lane: 'paid', ...(o.deps ? { deps: o.deps } : {}) });
  const output = (words || heard).trim() || 'LocAI ran it and has nothing to add.';
  const ran = (route as { deepTool?: { ran?: string | null; outcome?: string } }).deepTool;
  const ok = !!ran?.ran && !/^(refused|not-|failed)/.test(ran.outcome ?? '');
  const kept: Partial<TaiTurnRoute> = Object.fromEntries(KEPT_ROUTE.filter(k => (route as Record<string, unknown>)[k] !== undefined).map(k => [k, (route as Record<string, unknown>)[k]]));
  return { ok, output: output.slice(0, 24_000), outcome: ran?.outcome ?? (ran?.ran ? 'ran' : 'not-run'), route: record(ok, ran?.outcome ?? (ran?.ran ? 'ran' : 'not-run'), kept) };
}
