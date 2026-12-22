// ── turn/liveRequest.ts (v6.8.8.9 session 9, Gate 0.10) — the measure is the live turn ──
// Cause (Ty's 12-19 records: in the measure both models called `remember` for c1 and l1; in the whole replay neither did):
// the probe built its own request (scripts/probe/probes/replay-readers-lib.mjs seatRequest: its own system text, note and
// tool rule) beside the page's builders, and the two disagreed. Every probe step that asks a local model a sentence now
// builds its request here, with the live turn's own builder: the local seat's responder (qwenResponder.ts, transport
// `qwen-local`) stopped at its engine seam (`requestOnly`), given the tools her seat offers (host.ts localSeatTools: the
// local tool list in her live wording, the document tool while a file is in play) and their rule. Same system text, tools,
// wording, note, history and sampling as a turn; nothing is sent and no worker is asked.
import { createQwenResponder, samplingFields } from '../qwenResponder';
import { turnToolsFor, wordedTools, toolRuleFor, DOCUMENT_TOOL, RECALL_PAST_TOOL, type TurnTool } from './tools';
import { governorAdviceTools } from '../capabilities/governorAdvice';
import { deepToolList, toolWordingNow } from '../router/intents';
import type { ToolWording } from './tools';
import type { TaiResponderContext } from '../responder';
import { loadTaiBehavior } from '../behaviorPrefs';
import type { TaiTurnV1, TaiTurnRoute } from '../sessionProtocol';
import type { TurnDocument } from '../documents/inPlay';

/** One earlier exchange of a made-up conversation: his words, her reply, and what LocAI did on that turn (its route). */
export interface LiveExchange { said: string; reply?: string; route?: Partial<TaiTurnRoute> }
export interface LiveAsk {
  text: string;
  history?: readonly LiveExchange[];
  /** her tools on (his switch "uses her tools"), as the seat offers them; off: no tools, as a turn with the switch off */
  toolsOn: boolean;
  /** a made-up document in play (its first page of parts), as a turn with a file carries it */
  document?: TurnDocument | null;
  /** the sampling of the ask (the profile's own, or a setting under measure) */
  sampling: { temperature: number; topP: number; topK: number | null; maxTokens: number };
  /** the slot of the turn's note for her own sentence (mac/herWords.ts didThisLine), when asked for one */
  didThis?: string;
  /** the turn's note's tried line, as the hybrid brain hands it */
  tried?: string;
  /** a measure of another wording of her tools (replay-qwen-wordings): her live wording otherwise */
  wording?: ToolWording;
  /** close-9 C: one line in her note of what LocAI last did (LAST_DID_LIVE's question for the deep brain), as a fact of the turn */
  lastDid?: string;
}
export interface LiveRequest { messages: ReadonlyArray<Record<string, unknown>>; tools?: readonly unknown[]; sampling: LiveAsk['sampling'] }

/** The made-up conversation as the page's turns (ids and times fixed, so the same ask builds the same body). Pure. */
export function liveHistory(h: readonly LiveExchange[] = [], at = 1_700_000_000_000): TaiTurnV1[] {
  const out: TaiTurnV1[] = [];
  h.forEach((x, i) => {
    out.push({ id: `live-u${i + 1}`, role: 'user', source: 'typed', recognizedOn: 'none', status: 'final', revisions: 0, startedAt: at + i * 60_000, updatedAt: at + i * 60_000, text: x.said } as TaiTurnV1);
    if ((x.reply ?? '').trim() || x.route) out.push({ id: `live-a${i + 1}`, role: 'assistant', responseId: `live-r${i + 1}`, source: 'qwen-local', generatedText: x.reply ?? '', heardText: x.reply ?? '', heardMs: 0, delivery: 'heard',
      startedAt: at + i * 60_000 + 1000, updatedAt: at + i * 60_000 + 2000, ...(x.route ? { route: x.route } : {}) } as unknown as TaiTurnV1);
  });
  return out;
}
/** As host.ts toolsFor: the document tool while a file is in play, recall_past always (v6.8.8.11 s4), the Governor's advice while
 *  his switch is on (S9). */
const extraOf = (document: boolean) => { const extra = [...(document ? [DOCUMENT_TOOL] : []), RECALL_PAST_TOOL, ...(governorAdviceTools() as unknown as readonly TurnTool[])]; return extra.length ? { extra } : {}; };
/** The tools the local seat offers a turn, in her live wording, and their rule (host.ts localSeatTools, localSeatRule). Pure. */
export function liveSeatTools(document: boolean, wording?: ToolWording): { tools: readonly unknown[]; rule: string } {
  const w = wording ?? toolWordingNow('local');
  const tools = wordedTools(turnToolsFor(deepToolList('local'), { shortcuts: [], screen: true, ...extraOf(document) }), w) as readonly unknown[];
  return { tools, rule: toolRuleFor(w, tools) };
}
/** The local seat's request for one made-up ask, built by the live turn's own builder; nothing is sent. */
export async function liveLocalRequest(a: LiveAsk): Promise<LiveRequest> {
  const seat = a.toolsOn ? liveSeatTools(!!a.document, a.wording) : null;
  const responder = createQwenResponder({ transport: 'qwen-local', getSampling: () => ({ ...a.sampling, configId: 'live-request' }), ...(seat ? { seatTools: () => seat.tools, seatRule: () => seat.rule } : {}) });
  let request: { messages: readonly unknown[]; tools?: readonly unknown[] } | null = null;
  const history = liveHistory(a.history);
  // the conversation style he has chosen, as the live adapters pass it (localTextAdapter.ts, appleSpeechAdapter.ts getBehavior)
  const context: TaiResponderContext = { history, currentTurnId: `live-u${history.length + 1}`, sessionId: 'live-request', signal: new AbortController().signal, behaviorText: loadTaiBehavior().text,
    ...(seat ? { turnTools: { tools: seat.tools, rule: seat.rule, onCall: () => undefined } } : { turnTools: undefined }),
    ...(a.document ? { document: a.document } : {}), ...(a.didThis ? { didThis: a.didThis } : {}), ...(a.tried ? { tried: a.tried } : {}),
    ...(a.lastDid ? { capabilities: [{ id: 'last-did', sentence: `What LocAI last did on this Mac: ${a.lastDid}` }] } : {}),
    requestOnly: (r: { messages: readonly unknown[]; tools?: readonly unknown[] }) => { request = r; } } as unknown as TaiResponderContext;
  await responder.respond(a.text, context);
  const got = request as { messages: readonly unknown[]; tools?: readonly unknown[] } | null;
  if (!got) throw new Error('The live builder made no request for this ask.');
  return { messages: got.messages as ReadonlyArray<Record<string, unknown>>, ...(got.tools ? { tools: got.tools } : {}), sampling: { ...a.sampling } };
}
/** The generate body the live turn sends for this request (qwenResponder.ts: messages, tools, and its sampling fields). Pure. */
export const liveGenerateBody = (r: LiveRequest, requestId: string) => ({ requestId, messages: r.messages, ...(r.tools ? { tools: r.tools } : {}), ...samplingFields(r.sampling) });
