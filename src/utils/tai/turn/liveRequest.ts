// ── turn/liveRequest.ts (v6.8.8.9 session 9, Gate 0.10) — the measure is the live turn ──
// Cause (Ty's 12-19 records: in the measure both models called `remember` for c1 and l1; in the whole replay neither did):
// the probe built its own request (scripts/probe/probes/replay-readers-lib.mjs seatRequest: its own system text, note and
// tool rule) beside the page's builders, and the two disagreed. Every probe step that asks a local model a sentence now
// builds its request here, with the live turn's own builder: the local seat's responder (qwenResponder.ts, transport
// `qwen-local`) stopped at its engine seam (`requestOnly`), given the tools her seat offers (host.ts localSeatTools: the
// one list of tools, with the document's actions while a file is in play) and their rule. Same system text, tools,
// note, history and sampling as a turn; nothing is sent and no worker is asked.
import { createQwenResponder, samplingFields } from '../qwenResponder';
import { spineTools, spineRule, type TurnTool } from './tools';
import { governorAdviceTools } from '../capabilities/governorAdvice';
import { buildCapabilityCard, operationsOff } from '../capabilities/capabilityCard';
import { currentCapabilitySnapshot } from '../capabilities/dispatch';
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
/** The tools the local seat offers a turn (as host.ts toolsFor: his switches, the document while a file is in play, the Governor's advice while
 *  its switch is on; no shortcuts and nothing of his Mac), and their rule with the Capability Card. */
export function liveSeatTools(document: boolean): { tools: readonly unknown[]; rule: string } {
  const snapshot = (() => { try { return currentCapabilitySnapshot(); } catch { return null; } })();
  const tools = spineTools({ ...(snapshot ? { off: operationsOff(snapshot) } : {}), document, extra: governorAdviceTools() as unknown as readonly TurnTool[] });
  return { tools, rule: spineRule(snapshot ? buildCapabilityCard(snapshot, { tools }) : '') };
}
/** The local seat's request for one made-up ask, built by the live turn's own builder; nothing is sent. */
export async function liveLocalRequest(a: LiveAsk): Promise<LiveRequest> {
  const seat = a.toolsOn ? liveSeatTools(!!a.document) : null;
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
