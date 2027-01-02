// ── turn/spine.ts (v6.9.1 session 1, Gate A1) — one vocabulary for what a brain may call, and what LocAI does for it ──
// Cause (the audit of 1 January): the same acts were offered under two vocabularies, 26 small tools (the paid brain, at the
// private cloud's ceiling of 26) or a list of seven whose `on_this_mac` held eleven unlike acts behind sixteen optional,
// untyped strings. Qwen 3.5 4B (28 of 36) and Gemma 4 E4B (27 of 36) missed the same cases: the kind left out, a timer sent
// to open an app, an empty reply. Now every deep brain (the model on this Mac, the private cloud, a paid brain) is offered
// the same few tools, one per domain, each with a required `action` from a closed list (turn/tools.ts spineTools).
//
// What LocAI DOES is unchanged and has its own names here: the operations (`look_up`, `set_timer`, `control_media`, …), which
// are the names the small tools had. A call is read into its operation once (`operationOf`), at the one door every call comes
// through (turn/deepTools.ts runDeepTool), so consents, cards, the dispatcher, the turn's record (`route.deepTool.ran`), the
// claim checks (capabilities/actionTruth.ts) and old saved conversations all read the words they always read. An operation's
// own name is read as itself: an old record has it, and the realtime voices declare their tools by it.
// Pure, and imports nothing: the Mac command code, the history and the probes all read it.

/** Each tool's actions, and the operation each one is. */
export const SPINE = Object.freeze({
  web: Object.freeze({ search: 'look_up', calculate: 'calculate' }),
  calendar: Object.freeze({ read: 'read_calendar', add_event: 'add_event' }),
  reminders_timers: Object.freeze({ set_timer: 'set_timer', cancel_timer: 'cancel_timer', time_left: 'time_left', add_reminder: 'add_reminder' }),
  mac_hands: Object.freeze({ open_app: 'open_app', media: 'control_media', browser: 'open_in_browser', read_window: 'read_window', private_cloud_reads_window: 'private_cloud_reads_window', type_text: 'type_in_app', press: 'press_in_app', shortcut: 'run_shortcut', desktop_context: 'desktop_context' }),
  memory: Object.freeze({ remember: 'remember', recall_past: 'recall_past' }),
  vision: Object.freeze({ look_camera: 'look_camera', look_screen: 'look_screen' }),
  files: Object.freeze({ doc_read: 'document', doc_edit: 'document', doc_create: 'document', doc_export: 'document', locai_code: 'locai_code' }),
} as const) as Readonly<Record<string, Readonly<Record<string, string>>>>;
/** The tools with one act and no `action`. */
export const SPINE_SINGLE: Readonly<Record<string, string>> = Object.freeze({ errand: 'start_errand', wait: 'wait' });
const own = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);
export const isSpineTool = (name: string): boolean => own(SPINE, name) || own(SPINE_SINGLE, name);
/** The tool an operation belongs to (`look_up`: web), or null. Pure. */
export function spineToolOf(operation: string | null | undefined): string | null {
  if (!operation) return null;
  if (isSpineTool(operation)) return operation;
  for (const [tool, acts] of Object.entries(SPINE)) if (Object.values(acts).includes(operation)) return tool;
  if (operation === 'on_this_mac') return 'mac_hands';
  return Object.entries(SPINE_SINGLE).find(([, op]) => op === operation)?.[0] ?? (operation === 'answer_errand' ? 'errand' : null);
}

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const word = (v: unknown): string => text(v).toLowerCase().replace(/[\s-]+/g, '_');
const has = (a: Record<string, unknown>, ...keys: string[]): boolean => keys.some(k => a[k] !== undefined && a[k] !== null && a[k] !== '');
/** A choice a small model wrote in `action` that belongs one level down ("pause", "search" on the Mac, "outline"): the action
 *  it can only mean, and the field the word goes to. */
const SUB_CHOICE: Readonly<Record<string, Readonly<Record<string, readonly [string, string]>>>> = Object.freeze({
  mac_hands: Object.freeze({ play: ['media', 'media_action'], pause: ['media', 'media_action'], next: ['media', 'media_action'], previous: ['media', 'media_action'], open: ['browser', 'browser_action'], search: ['browser', 'browser_action'],
    finder: ['desktop_context', 'desktop_kind'], browser_tab: ['desktop_context', 'desktop_kind'], clipboard: ['desktop_context', 'desktop_kind'] } as const),
  files: Object.freeze({ search: ['locai_code', 'code_action'], outline: ['locai_code', 'code_action'], read_range: ['locai_code', 'code_action'] } as const),
});
/** A value that only stands for "no value": a model that wrote it named no action. */
const NO_ACTION: ReadonlySet<string> = new Set(['', 'none', 'null', 'undefined', 'n/a', 'na']);
/** The action a call means when it names none: the one action its own details belong to, or null when they fit none or two. Never asked
 *  when she named one LocAI does not have: "forget" with a fact is not a keep, and "delete_event" with a title adds nothing. Pure. */
function actionByDetails(tool: string, a: Record<string, unknown>): string | null {
  const fits = ((): string[] => {
    switch (tool) {
      case 'web': return [...(has(a, 'expression') ? ['calculate'] : []), ...(has(a, 'query') ? ['search'] : [])];
      case 'calendar': return [...(has(a, 'title', 'day', 'time') ? ['add_event'] : []), ...(has(a, 'from', 'to') ? ['read'] : [])];
      case 'reminders_timers': return [...(has(a, 'amount', 'unit') ? ['set_timer'] : []), ...(has(a, 'title', 'day', 'time') ? ['add_reminder'] : [])];
      case 'mac_hands': return [...(has(a, 'media_action', 'what') ? ['media'] : []), ...(has(a, 'browser_action', 'target') ? ['browser'] : []), ...(has(a, 'control') ? ['press'] : []), ...(has(a, 'shortcut') ? ['shortcut'] : has(a, 'text') ? ['type_text'] : []), ...(has(a, 'desktop_kind') ? ['desktop_context'] : [])];
      case 'memory': return [...(has(a, 'fact') ? ['remember'] : []), ...(has(a, 'query', 'label') ? ['recall_past'] : [])];
      case 'files': return [...(has(a, 'code_action', 'path') ? ['locai_code'] : []), ...(has(a, 'changes', 'edits') ? ['doc_edit'] : []), ...(has(a, 'parts') ? ['doc_create'] : [])];
      default: return [];
    }
  })();
  return fits.length === 1 ? fits[0]! : null;
}
/** An address to open rather than words to search for: one unbroken piece with a scheme or a dot inside. Pure. */
const looksLikeAddress = (t: string): boolean => /^(?:https?:\/\/\S+|[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:[/?#:]\S*)?)$/i.test(t);
const mediaApp = (v: unknown): string => { const w = word(v).replace(/^apple_/, ''); return w || 'music'; };
/** Every action that one tool alone has, to that tool: a small model calls an action by its own name (`media`, `press`). `read` is left
 *  out: alone, it says nothing of what to read. The worker reads the same (locai-qwen-worker.py tool_actions). */
const TOOL_OF_ACTION: Readonly<Record<string, string>> = (() => { const out: Record<string, string> = {}; for (const [tool, acts] of Object.entries(SPINE)) for (const a of Object.keys(acts)) if (a !== 'read') out[a] = tool; return Object.freeze(out); })();

/** A call, read: the operation LocAI runs and its details; `tool`: the tool it came by; `read`: LocAI read the action from the
 *  details, the call having named none it has. `operation` null: the call names no act LocAI can tell, and `why` says so. */
export interface SpineCall { operation: string | null; args: Record<string, unknown>; tool: string; read?: boolean; why?: string }
/** What a brain's call is. A name that is not one of the tools is an operation's own, as it stands. Pure. */
export function operationOf(name: string, a: Record<string, unknown>): SpineCall {
  if (own(SPINE_SINGLE, name)) return { operation: SPINE_SINGLE[name]!, args: a, tool: name };
  if (!own(SPINE, name)) {
    const tool = own(TOOL_OF_ACTION, name) ? TOOL_OF_ACTION[name]! : null, mine = tool && SPINE[tool]![name] !== name;   // an operation of the same name (`set_timer`) is itself, its details already its own
    return mine ? operationOf(tool, { ...a, action: name }) : { operation: name, args: a, tool: name };
  }
  const acts = SPINE[name]!, said = word(a.action ?? a.kind);
  let action: string | null = own(acts, said) ? said : null, args = a, read = false;
  if (!action) {
    const sub = own(SUB_CHOICE, name) && own(SUB_CHOICE[name]!, said) ? SUB_CHOICE[name]![said]! : null;
    if (name === 'mac_hands' && said === 'open' && has(a, 'app') && !has(a, 'target')) action = 'open_app';
    else if (sub) { action = sub[0]; args = { ...a, [sub[1]]: a[sub[1]] ?? said }; }
    else action = name === 'files' && own(acts, `doc_${said}`) ? `doc_${said}` : name === 'vision' && own(acts, `look_${said}`) ? `look_${said}` : Object.keys(acts).find(k => acts[k] === said) ?? (NO_ACTION.has(said) ? actionByDetails(name, a) : null);
    read = !!action;
  }
  if (!action) return { operation: null, args: a, tool: name, why: `action "${String(a.action ?? '').slice(0, 40)}" is not one of ${Object.keys(acts).join(', ')}` };
  return { operation: acts[action]!, args: detailsOf(action, args), tool: name, ...(read ? { read: true } : {}) };
}
/** An action's details under the names its operation reads. Pure. */
function detailsOf(action: string, a: Record<string, unknown>): Record<string, unknown> {
  switch (action) {
    case 'open_app': return { name: a.app ?? a.name ?? a.target };
    case 'media': return { app: mediaApp(a.app), ...(has(a, 'app') ? {} : { anyPlayer: true }), action: word(a.media_action) || (has(a, 'what') ? 'play' : ''), ...(has(a, 'what') ? { what: a.what } : {}), ...(has(a, 'what_is') ? { what_is: a.what_is } : {}) };
    case 'browser': { const target = text(a.target ?? a.query);
      return { action: word(a.browser_action) || (target ? (looksLikeAddress(target) ? 'open' : 'search') : ''), target, ...(has(a, 'browser') ? { browser: a.browser } : {}), ...(has(a, 'engine') ? { engine: a.engine } : {}) }; }
    case 'shortcut': return { name: a.shortcut ?? a.name, ...(has(a, 'text') ? { input: a.text } : {}) };
    case 'desktop_context': return { kind: a.desktop_kind };
    case 'locai_code': { const { action: _a, code_action, ...rest } = a; return { ...rest, action: word(code_action) || (has(a, 'from', 'to') ? 'read_range' : has(a, 'query') ? 'search' : 'outline') }; }
    case 'doc_read': case 'doc_edit': case 'doc_create': case 'doc_export': { const { action: _a, ...rest } = a; return { ...rest, kind: action.slice(4) }; }
    default: { const { action: _a, ...rest } = a; return rest; }
  }
}

/** A call as it came off the stream (its arguments still text), by its operation's name; one that names no act keeps its tool's. Pure. */
export function readCall(c: { name: string; arguments?: string }): { name: string; arguments: string; tool: string } {
  let given: unknown = null; try { given = JSON.parse(c.arguments || '{}'); } catch { /* a broken call names its tool only */ }
  const r = operationOf(c.name, given && typeof given === 'object' && !Array.isArray(given) ? given as Record<string, unknown> : {});
  return r.operation === null || r.tool === r.operation ? { name: c.name, arguments: c.arguments ?? '', tool: c.name } : { name: r.operation, arguments: JSON.stringify(r.args), tool: c.name };
}

/** The other way: an operation LocAI did as the call a brain would have made for it, by the tools this request offers (an
 *  earlier turn in the history: hostText.ts deedCalls, mac/macCommand.ts commandToolCall); null when its tool, or that action of it
 *  (`mac_hands.shortcut`, turn/deepHistory.ts offeredNames), is not offered: a brain is never shown a call it could not make. Pure. */
export function callFor(operation: string, args: Record<string, unknown>, offered: ReadonlySet<string>): { name: string; args: Record<string, unknown> } | null {
  const tool = spineToolOf(operation);
  if (!tool || !offered.has(tool)) return null;
  if (own(SPINE_SINGLE, tool)) return { name: tool, args };
  const mine = [...offered].filter(n => n.startsWith(`${tool}.`)), can = (k: string) => !mine.length || mine.includes(`${tool}.${k}`);   // a set of tool names alone says nothing of actions
  const action = Object.keys(SPINE[tool]!).find(k => SPINE[tool]![k] === operation && can(k));
  if (!action) return null;
  switch (action) {
    case 'open_app': return { name: tool, args: { action, app: args.name } };
    case 'media': { const { app, action: media_action, ...rest } = args; return { name: tool, args: { action, media_action, app, ...rest } }; }
    case 'browser': { const { action: browser_action, ...rest } = args; return { name: tool, args: { action, browser_action, ...rest } }; }
    case 'shortcut': return { name: tool, args: { action, shortcut: args.name, ...(args.input ? { text: args.input } : {}) } };
    case 'desktop_context': return { name: tool, args: { action, desktop_kind: args.kind } };
    default: return { name: tool, args: { action, ...args } };
  }
}

/* ── What a list of tools offers, read from the tools themselves ── */
type Offered = { function?: { name?: string; parameters?: { properties?: Record<string, { enum?: readonly string[] }> } } } | null;
/** The actions a list offers of one tool ([] when the tool is not there). Pure. */
export const offeredActions = (tools: readonly unknown[] | null | undefined, tool: string): readonly string[] =>
  (tools as readonly Offered[] | null | undefined)?.find(t => t?.function?.name === tool)?.function?.parameters?.properties?.action?.enum ?? [];
/** Whether a list offers an operation, by whichever tool has it. Pure. */
export function offersOperation(tools: readonly unknown[] | null | undefined, operation: string): boolean {
  const tool = spineToolOf(operation);
  if (!tool || !tools?.length) return false;
  if (own(SPINE_SINGLE, tool)) return (tools as readonly Offered[]).some(t => t?.function?.name === tool);
  return offeredActions(tools, tool).some(a => SPINE[tool]![a] === operation);
}
