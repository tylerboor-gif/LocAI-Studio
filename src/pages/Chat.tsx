import {useResearchComposer} from '../hooks/useResearchComposer';
import { derivedUsd, DERIVED_TITLE } from '../utils/costBasis';
import {ResearchTargetPill} from '../components/ResearchTargetPill';
import type {QualificationInsertion} from '../components/QualificationDraftPanel';
import {getRequestTrace} from '../utils/requestTrace';
import { exportMessageFrom } from '../utils/conversationExport';
import {normalSurfacePriceGate} from '../utils/normalSurfacePricing';
import {activeAlibabaProfile} from '../utils/providerConnections';
import { ConversationEvidence } from '../components/ConversationEvidence';
import { combineBillingReceipts } from '../utils/billingReceipt';
import { takeInterruptedUsage } from '../utils/inferenceBroker';
import { usageSpendTruth } from '../utils/hubSpendTruth';
import { hostedToolOptions, lastRequestTools, type ToolSwitches } from '../utils/modelRequestOptions';
import type { UsageReceipt } from '../utils/requestTrace';
import { createLocaiSourceAuthority, SOURCE_TOOL_NAMES, type LocaiSourceAuthority } from '../utils/locaiSourceAuthority';
import { useRecoveredState, isRecoveryFiles } from '../hooks/useRecoveredState';
import { isExplicitTicketRequest, LOCAI_TICKET_INSTRUCTION } from '../utils/handoffEnvelope';
import { maybeCreateDraftFromReply } from '../utils/workHandoff';
import { setTurnSourceRefs, resolveScope } from '../utils/memoryTool';
import { buildLocaiSourceContext } from '../utils/locaiSourceContext';
import { LocaiSourceControl } from '../components/LocaiSourceControl';
import type { LocaiSourceMode } from '../utils/repoIntel';
import { toolsForRequest, parseToolArgs, supportsTools, APP_TOOLS, isHitlComputer, type ToolProposal } from '../utils/appTools';
import { resolveTemperature, effortFor } from '../utils/modelCapabilities';
import { GptTips } from '../components/GptTips';
import { ChatTips } from '../components/ChatTips';
import { STARTER_CHAT_PROMPTS } from '../utils/starterPrompts';
import { ComposerPromptShelf } from '../components/ComposerPromptShelf';
import { useAutoGrow } from '../hooks/useAutoGrow';
import { ExportButton } from '../components/ExportButton';
import { DistillButton } from '../components/DistillPlanModal';   // v6.9 s2 (Gate C)
import { useSlashPalette, BASE_SLASH_COMMANDS, toolSlashCommands, SCHEMA_SLASH_COMMAND } from '../components/PromptDrawer';
import { ToolProposalCard } from '../components/ToolProposalCard';
import {
  subscribeApprovals, getPendingApprovals, settleApproval, cancelApprovalsFor,
} from '../utils/toolApproval';
import { logWork, settleWork, summarise, trimResult, persistedTurnActivity } from '../utils/workLog';
import { runClientTool } from '../utils/toolBridge';
import { requestAttention, clearAttention } from '../utils/attention';
import { usePromptShelf } from '../components/PromptDrawer';
import { chatSystemFor } from '../utils/systemPrompts';
import { providerName } from '../utils/providerNames';
import { imageRunHint } from '../utils/imageCapabilities';
import { responsesAreStateful } from '../utils/api';
import { beginStop, noteDelta, noteSettled, noteToolCall, finishStop } from '../utils/stopDiagnostics';
import { usePublishTips } from '../components/TipsSlot';
import { bridgeOutcome } from '../utils/outcomeBridge';
import { getExecutions } from '../utils/telemetry';

/* v5.2.6.1 — one speaker→provider mapping. It was written out by hand at four
   call sites, each spelling `speaker === 'gpt' ? 'openai' : …` with its own
   tail, and each tail assumed a different set of spaces. `anthropic` and
   `gemini` already ARE provider keys; only GPT differs, and only because the
   roundtable named that seat `gpt` before `openai` existed as a key. */
function providerOf(s: Speaker): ProviderKey {
  return s === 'gpt' ? 'openai' : s;
}

/**
 * ⚠️ v5.2.7 — speaker → SPACE, which is a THIRD vocabulary and the reason the
 * attention ripple never fired on any tab.
 *
 * This app has three names for Anthropic depending on where you stand: the
 * transport calls it `anthropic` (a ProviderKey), the roundtable seat calls it
 * `anthropic` too, and the SPACE — what the topbar chips are keyed by, what
 * `activeSpace` holds — calls it `claude`. Attention was raised with the
 * speaker and looked up by the space, so the two never met.
 *
 * Written out here rather than inferred, because the mapping is not derivable:
 * four of the five names happen to coincide and exactly one does not, which is
 * precisely the shape that survives review and fails in use.
 */
/** v5.2.7.4 — the name this provider writes under, matching the per-provider
 *  memory files in `memoryTool.ts`. One spelling, used by the tool description
 *  and by the provenance stamp, so a file and its signature cannot disagree. */
/* v5.2.8 — was a local table; three of these existed and disagreed. See
   utils/providerNames.ts. */
const WRITER_NAME: Record<Speaker, string> = {
  xai: providerName('xai'), gpt: providerName('gpt'), gemini: providerName('gemini'),
  kimi: providerName('kimi'), anthropic: providerName('anthropic'),
  deepseek: providerName('deepseek'), zai: providerName('zai'), alibaba: providerName('alibaba'),
};

function spaceOf(s: Speaker): string {
  return s === 'anthropic' ? 'claude' : s;
}
import { InterleavedTurn, TurnPulse } from '../components/TurnBody';
import { setActiveTurn, setActiveLen } from '../utils/workLog';
import { XAI_TOOL_INVOCATION_USD } from '../utils/costs';
import { useState, useRef, useEffect } from 'react';
import type { ChatMessage, SavedSystemPrompt, ProviderKey } from '../types';
import type { SchemaDraft } from '../utils/structuredOutput';
import { CHAT_MODELS } from '../types';
import { encode } from 'gpt-tokenizer';
import { buildChatWire, CHAT_HISTORY_WINDOW, IMAGE_REPLAY_TURNS, type ChatTranscriptMode } from '../utils/chatWire';
import { structuredConversationFailure } from '../components/ConversationFailure';
import { SPEAKER_META, type Speaker } from '../utils/roundtable';
import type { ChatConfig } from '../components/ChatConfigPanel';
import React from 'react';
import { sendChatMessage } from '../utils/api';
import { resolveInteractCapabilities, imageIntakeVerdict } from '../utils/interactCapabilities';
import { codingToolSchemas, runCodingTool, conversationIdFromScope } from '../utils/interactCodingTools';
import { ConversationImagePanel } from '../components/ConversationImagePanel';
import { recordImage, type ImageGenerationToolConfig } from '../utils/interactImaging';
import { subscribeConversations, getConversations, archivedView, closeArchivedView } from '../utils/conversationStore';
import { ArchivedConversation } from '../components/ArchivedConversation';
import { peekDiagnosisTurn, clearDiagnosisTurn, diagnosisSendOverlay } from '../utils/diagnosisTurn';
import { prepareDiagnosisInputs } from '../utils/diagnosisAttachmentLoad';
import { appendImagesToUserMessage } from '../utils/diagnosisAttachments';
import { registryKeyFor } from '../utils/providerNames';
import { MediaBlock, imageFromClipboard } from '../components/ChatMedia';
import { ensureChatCollection, buildChatImageEntry, buildResponseNoteEntry } from '../utils/chatArchive';
import { extractFiles, ACCEPT_ATTR, packAttachedFiles, readFileForTool } from '../utils/projectChat';
import type { HistoryEntry } from '../types';
import { DEFAULT_TOOL_ROUNDS } from '../utils/toolCapabilities';

/* v5.4.0 — clicking the pill's padding focuses the field, so the whole pill is a
   click target instead of just the text box. Guarded so a click on a button,
   link or the field itself behaves normally. */
function focusComposer(e: React.MouseEvent<HTMLDivElement>) {
  const el = e.target as HTMLElement;
  if (el.closest('button, a, select, textarea, input')) return;
  const ta = e.currentTarget.querySelector('textarea, input[type="text"]') as HTMLElement | null;
  if (!ta) return;
  e.preventDefault();
  ta.focus();
}


interface Props {
  qualificationInsertion?:QualificationInsertion|null;
  onQualificationInserted?:(error?:string)=>void;
  sessionKey: string;
  /**
   * v6.6.5 §15 — where this conversation's OWN transient state lives: staged
   * image, attachments, sources, transcript window. Defaults to `sessionKey`
   * for any surface not yet on the conversation store, which is exactly the
   * old behaviour. Siblings must never share these.
   */
  scopeKey?: string;
  apiKey: string;
  config: ChatConfig;
  messages: ChatMessage[];
  setMessages: (msgs: ChatMessage[] | ((prev: ChatMessage[]) => ChatMessage[])) => void;
  onSpend: (amount: number, opts?: { taskId?: string; taskClass?: string; receipt?: import('../utils/requestTrace').UsageReceipt }) => void;
  onSavePrompt?: (text: string) => void;
  /** v4.6 — the saved-prompt list, for quick access from the composer.
   *  Managing them stays in the settings rail; this only loads. */
  savedPrompts?: SavedSystemPrompt[];
  /** v5.2.5 — the user's own composer prompts for THIS tab, already scoped by
   *  App via `promptInScope`. Distinct from `savedPrompts`, which are system
   *  prompts belonging to the settings rail. */
  tabPrompts?: Array<{ id: string; text: string; title?: string; savedAt: number }>;
  /** v4.6 — an image handed in from the Gallery. `imageDataUri` is local state,
   *  so it cannot be set from outside; this is consumed into it once and then
   *  cleared by the parent, which keeps a single owner for the attachment. */
  /**
   * v5.1.0 — an alternate transport, for a provider that does not speak
   * OpenAI's dialect.
   *
   * Kimi and GPT reuse `sendChatMessage` because both speak chat/completions.
   * Anthropic does not — different body, different streaming events, `system`
   * as a top-level field, `max_tokens` required. Rather than thread a second
   * protocol through that function (and put every existing caller at risk),
   * this page accepts a sender with the SAME CALLBACK SIGNATURE and defaults to
   * the one it always used. The protocol differs; the contract does not, so
   * nothing else on this page changes.
   */
  sendFn?: typeof sendChatMessage;
  /* ── v6.4.2 (§23) — DOES THIS ADAPTER STREAM? ──────────────────────────────
     Defaults to true, which is what every pre-v6.4.2 transport does, so no
     existing mount changes. DeepSeek's Responses adapter is one-shot in this
     release, and a page that says "Composing…" while nothing can possibly
     arrive incrementally is promising something it will not deliver. Passing
     `streams={false}` changes the waiting language and states the transport
     rather than leaving the user to infer it from a stalled bubble. */
  streams?: boolean;
  /** Shown beside the composer when `streams` is false. */
  transportNote?: string;
  /* ── v6.4.3 (§6) — THE MOUNT'S DECLARED PROVIDER ──────────────────────────
     Optional only so incumbent mounts migrate without a flag day; the three
     v6.4.2 providers MUST pass it, and a fixture asserts they do. When present
     it wins outright — no URL is consulted. */
  provider?: Speaker;
  /** v4.7 — remote MCP server blocks, already filtered for this provider. */
  mcpServers?: Array<Record<string, unknown>>;
  injectedImage?: string;
  onInjectedImageConsumed?: () => void;
  /** Restores a saved answer shape into the rail's builder, if one came with
   *  the prompt. Absent = the shape badge simply does not appear. */
  onLoadSchema?: (draft: SchemaDraft) => void;
  // Lifted so an unsent draft survives navigating away from the chat tab.
  input: string;
  setInput: (v: string) => void;
  /** GPT space: proxy prefix + pricing (null = unknown → $0 recorded) */
  apiBase?: string;
  costPer1M?: [number, number] | null;
  /** Replaces the xAI model catalog in the GPT space (empty state, vision flag) */
  modelCatalog?: typeof CHAT_MODELS;
  /** Rendered inside the empty state — the GPT Code tab's laymen walkthrough lives here */
  introTips?: React.ReactNode;
  /** v3.9.6.4: files images produced by a hosted tool into the archive */
  onGenerated?: (entry: HistoryEntry) => void;
  /** v4.3.2: executes an approved app tool. Returns a short line describing what
   *  happened, which is sent back to the model as the tool result. Owned by App
   *  because generation, prompts and notes all live there. */
  /** v5.1.8 — the third argument is an image sink: a tool that produces
   *  pictures hands them back so they render in this conversation (E2). */
  /**
   * ⚠️ v5.2.8 — REQUIRED, and deliberately not optional.
   *
   * Kimi's mount omitted this and shipped a tab with no tools for three builds;
   * Claude's Code tab omitted it too and was found in the same audit. An
   * optional prop that every mount is supposed to pass is a guarantee nobody
   * checks — so the type checks it. A page that genuinely wants no tools passes
   * `undefined` explicitly, which is a decision on the record rather than an
   * omission.
   */
  onRunAppTool: undefined | ((
    name: string,
    args: Record<string, unknown>,
    onImage?: (uri: string) => void,
    by?: string,
  ) => Promise<string>);
  /** Human label for whoever will be billed, shown on the proposal card. */
  providerLabel?: string;
}

// MessageContent (markdown + code blocks + media) lives in components/MessageContent.tsx
// so ProjectWorkspace can share the same renderer.

// v4.4 — the second sentence exists because models kept apologising for a
// limitation this client does not have. Grok would answer "I can't render an
// interactive preview in this chat (it's text-only)" and downgrade to a JSON
// description of a page, because that is true of most chat clients. It is not
// true here: MessageContent renders html/svg/xml blocks live in a sandboxed
// frame. Telling the model what its output surface can do is cheaper than
// working around its assumption on every turn.
/** Our cap, not the provider's. Reported to the user rather than applied quietly. */
/* v6.1.2 — the caps live in utils/projectChat (PER_FILE_CHAR_BUDGET /
   TOTAL_FILE_CHAR_BUDGET). This file used to keep its own copy of both. */

/* v5.2.7.1 — the text moved to utils/systemPrompts.ts so the Account tab can
   show and edit it. Ty found it in a console dump of a failed request, which is
   the wrong place to meet the words your model is being given on every turn.
   `chatSystemFor` resolves: your own system prompt if you wrote one, otherwise
   this provider's default, edited or shipped. */

/** The page every chat surface mounts. While an archived conversation is being read, its reader stands in place of the live
 *  chat, which stays mounted but off screen (`reading`): an answer still arriving there is not lost, and nothing can be sent. */
export function ChatPage(props: Props) {
  React.useSyncExternalStore(subscribeConversations, getConversations, getConversations);
  const archived = archivedView(props.sessionKey);
  /* A picture or a research draft handed to this page goes to the live chat's composer, so show that. */
  const handedIn = !!props.injectedImage || props.qualificationInsertion?.targetPage === props.sessionKey;
  useEffect(() => { if (handedIn) closeArchivedView(props.sessionKey); }, [handedIn, props.sessionKey]);
  return <>
    {archived && <ArchivedConversation conversation={archived} />}
    <LiveChatPage {...props} reading={!!archived} />
  </>;
}

/** What the model hears when it edits a file here ("Edit files" is on): a chat holds no project files, and nothing was changed. */
const NO_FILES_TO_EDIT = 'Nothing was changed: this chat has no project files to edit. Show the edit in your reply, or say that file edits work in Projects with its Producer switch on.';

// v4.3.2: custom tool calls. The model may PROPOSE an action; the user runs it.
// Held in a ref alongside state because the stream callback closes over the
// render in which it was created, and a ref is the only thing it can read that
// stays current.
function LiveChatPage({ reading, qualificationInsertion,onQualificationInserted,sessionKey, apiKey, config, messages, setMessages, onSpend, onSavePrompt, input, setInput, apiBase, costPer1M, modelCatalog, introTips, onGenerated, onRunAppTool, providerLabel, savedPrompts: _savedPrompts, onLoadSchema, injectedImage, onInjectedImageConsumed, mcpServers, sendFn, tabPrompts, streams = true, transportNote, provider, scopeKey }: Props & { reading: boolean }) {
  // v5.1.0 — see `sendFn` on Props. Defaults to the OpenAI-dialect transport.
  const send = sendFn ?? sendChatMessage;
  /* Per-conversation, not per-surface. See Props.scopeKey. */
  const scope = scopeKey ?? sessionKey;
  /* v6.6.5 §19/§20 — a Coding conversation's workspace tools, offered to the
     MODEL. A mode the model cannot reach is a panel, not a mode. Empty in Chat,
     and `workspace_edit` is absent entirely unless the owner granted write
     authority on THIS conversation. */
  const conversationId = React.useMemo(() => conversationIdFromScope(scope), [scope]);
  React.useSyncExternalStore(subscribeConversations, getConversations, getConversations);
  const codingTools = React.useMemo(() => codingToolSchemas(conversationId), [conversationId]);
  // input / setInput are lifted props (draft persists across navigation)
  const [justSaved, setJustSaved] = useState(false);
  const [savedNoteId, setSavedNoteId] = useState<string | null>(null);
  // v4.6 — same three-mode vocabulary as the Roundtable. Local to the mount, so
  // each tab remembers its own choice for the session; a Code tab used for
  // one-off snippets wants 'turn' while a Chat tab mid-argument wants 'recent'.
  const [transcriptMode, setTranscriptMode] = useRecoveredState<ChatTranscriptMode>(scope, 'transcript', 'recent', (v): v is ChatTranscriptMode => v === 'turn' || v === 'recent' || v === 'full');
  /* v6.6.6.9 WS-C1 — LocAI Source for THIS conversation: available but unarmed by default. */
  const sourceAuthorityRef=useRef<LocaiSourceAuthority | null>(null);
  const [locaiMode, setLocaiMode] = useRecoveredState<LocaiSourceMode>(scope, 'locai-source', 'auto', (v): v is LocaiSourceMode => v === 'off' || v === 'auto' || v === 'armed');
  // Starter prompts shipped with the app, plus anything the user saved from
  // this composer. Distinct from `savedPrompts`, which are SYSTEM prompts and
  // belong to the settings rail — v4.6 fed the shelf the wrong list.
  /* ⚠️ v5.2.5 — THE DRAWER WAS SHOWING EVERYONE THE SAME FIVE STARTERS.
     It filtered `savedPrompts` — the SYSTEM prompt list — with
     `p.id.startsWith('chat:')`. Two things wrong with that. The user's composer
     prompts are not in `savedPrompts` at all; they live in the saved-prompt
     library with a `mode` carrying their scope key. And `'chat:'` matches only
     the shipped starters and xAI's chat tab, whose page id happens to be the
     bare string `chat` — so a prompt saved on `claude-chat`, `gpt-chat` or
     `kimi-chat` was invisible everywhere, including where it was saved.
     `promptScope.ts` has implemented exactly this since v4.6 — scope key plus a
     breadth so a prompt can be sent between tabs and spaces — and the
     generative tabs use it. The composer never did. It does now: the page hands
     down the already-scoped list, because App owns the library and the current
     scope key and this component should not learn about either. */
  /* The shared prompt shelf, when the app is providing one. */
  const { shelf, count: promptCount } = usePromptShelf();

  const chatPrompts = React.useMemo(
    () => [
      ...(tabPrompts ?? []).map(p => ({
        id: p.id,
        // The library stores text, not titles; the first line is what the user
        // will recognise, and the full text is what loads.
        name: (p.title || p.text.split('\n')[0] || 'Saved prompt').slice(0, 60),
        content: p.text,
        savedAt: p.savedAt,
      })),
      ...STARTER_CHAT_PROMPTS,
    ],
    [tabPrompts],
  );
  const [imageDataUri, setImageDataUri, imageReady] = useRecoveredState(scope, 'image', '', (v): v is string => typeof v === 'string');
  // Consume-once. Clearing it in the parent immediately means navigating away
  // and back does not silently re-attach an image you already removed.
  useEffect(() => {
    if (!injectedImage) return;
    setImageDataUri(injectedImage);
    onInjectedImageConsumed?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [injectedImage]);
  // v3.10: files dropped or picked in a chat. Projects has handled zips since
  // v3.7; the plain chat tabs never did, so a dropped .zip did nothing at all.
  // Same extractFiles path, so DEFLATE zips expand here too.
  const [attachedFiles, setAttachedFiles, filesReady] = useRecoveredState<Array<{ name: string; text: string }>>(scope, 'attachments', [], isRecoveryFiles);
  /* ── v6.1.2 — CHAT AND CODE CAN READ WHAT THEY DROPPED ──────────────────────
     The packer truncates at 20k a file and omits past 120k, says so, and — until
     now — offered no way out, because these two tabs had no file tool at all.
     GPT and Claude paged their way through a project's files while the same
     model on the Chat tab could only report the gap. Files attached in this chat
     session are kept here (cleared with the conversation) so `list_files` and
     `read_file` mean the same thing on every surface. */
  const [sessionFiles, setSessionFiles, sourcesReady] = useRecoveredState<Array<{ name: string; text: string }>>(scope, 'sources', [], isRecoveryFiles);
  const sessionFilesRef = React.useRef(sessionFiles);
  sessionFilesRef.current = sessionFiles;
  const sessionFileCount = sessionFiles.length;
  /** The same two schemas the project surfaces use, scoped to this chat. */
  const chatFileTools = React.useMemo(() => (sessionFileCount === 0 ? [] : [
    {
      type: 'function' as const,
      name: 'list_files',
      description: 'List the files attached in this conversation, with their sizes.',
      parameters: { type: 'object', properties: {}, required: [], additionalProperties: false },
    },
    {
      type: 'function' as const,
      name: 'read_file',
      description:
        'Read a file attached in this conversation. Large files come back in pieces: the reply '
        + 'states the total line count and which lines you were given; call again with `from` set '
        + 'to the next line to continue. Use this for anything the attachment block marked '
        + 'truncated or omitted.',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Exact file name.' },
          from: { type: 'number', description: 'First line to read (1-based).' },
          to: { type: 'number', description: 'Last line to read.' },
        },
        required: ['name'],
        additionalProperties: false,
      },
    },
  ]), [sessionFileCount]);
  /** Answers a file call locally; returns null for anything that is not ours. */
  const runChatFileTool = React.useCallback((name: string, args: Record<string, unknown>): string | null => {
    const files = sessionFilesRef.current;
    if (name === 'list_files') {
      return files.length
        ? files.map(f => `${f.name} — ${f.text.length.toLocaleString()} characters`).join('\n')
        : 'No files are attached to this conversation.';
    }
    if (name === 'read_file') return readFileForTool(files, files, args);
    return null;
  }, []);

  /**
   * v4.7 — pack attached files ONCE, for both the sender and the estimator.
   *
   * Two bugs met here. The block was built inline at send time, so the token
   * estimate never counted it: attach a 40k-character file and the composer
   * still quoted the cost of your one-line question. And nothing recorded on
   * the message that files had been attached at all, so the transcript showed
   * a bare sentence and there was no way to tell whether a document had gone
   * out once, twice, or been silently capped.
   *
   * The caps are OURS, not the provider's — 20k characters per file, 60k total
   * — and they are reported rather than applied quietly.
   */
  const packAttachments = React.useCallback(packAttachedFiles, []);
  const [dropActive, setDropActive] = useState(false);
  /** Proposals raised by the model this turn, awaiting the user's decision. */
  const [proposals, setProposals] = useState<ToolProposal[]>([]);

  /* ── v5.2.2 · THE OTHER HALF OF THE APPROVAL SURFACE ──────────────────────
     Two transports, two shapes, one card. The OpenAI dialect REPORTS a tool
     call and this page holds it as a proposal (`onToolCall` above). Anthropic
     AWAITS a decision inside its round loop, which is the stronger contract —
     the turn is genuinely paused — but it had no card, so v5.1.3 answered it
     with `window.confirm`. The broker keeps the promise and hands the question
     here, so both dialects now raise the same editable, costed card. */
  /** v5.2.4 — what this turn has cost so far, across every hop of a recursion. */
  const turnSpendRef = useRef(0);
  /* v5.3.0 — MOVED UP FROM BELOW `runProposal`. The continuation hop needs to
     install its own controller, and a ref declared after the function that uses
     it only works by the accident that a function declaration runs later. */
  const abortRef = useRef<AbortController | null>(null);
  /** v5.3.0 — set when this turn has hit its ceiling. Gates the NEXT model
   *  request; tokens already in flight are already spent. */
  const ceilingHitRef = useRef(false);
  const diagnosisTurnRef = React.useRef<ReturnType<typeof peekDiagnosisTurn>>(null);
  const diagnosisResolvedRef = React.useRef<ReturnType<typeof diagnosisSendOverlay> | null>(null);
  /** v5.3.1 — the user pressed Stop. Gates every hop that has not started yet,
   *  so the turn is over even where the socket has not noticed. */
  const stoppedRef = useRef(false);
  /** v5.3.1 — which hop is in flight, for the stop diagnostics only. */
  const hopRef = useRef(0);
  /** v5.3.1 — did the page hand THIS send a signal? The whole point of the
   *  5.3.0 fix, and the thing a report has to be able to state as fact. */
  const signalPassedRef = useRef(false);
  /**
   * v5.3.0 — THE ONE PLACE THE TURN IS CHARGED, AND THE ONLY PLACE THAT DECIDES
   * WHETHER IT MAY CONTINUE.
   *
   * v5.2.4 put this rule inline in `handleSend`'s usage callback. `runProposal`
   * — the continuation hop, and the only path that can actually run away — grew
   * afterwards and never got a copy, so the control that exists to bound a tool
   * loop was enforced everywhere except inside one. A rule that two callers need
   * does not live in one of them.
   *
   * Accumulates unconditionally rather than only when a ceiling is set, so the
   * figure is available to the error text at the bottom of `handleSend` and so
   * turning the ceiling on mid-conversation behaves.
   */
  const chargeTurn = React.useCallback((cost: number): boolean => {
    turnSpendRef.current += cost;
    const diagCap = diagnosisTurnRef.current?.policy.spendCeilingUsd;
    const cap = (typeof diagCap === 'number' && diagCap > 0) ? diagCap : (config.turnCeiling ?? 0);
    if (cap <= 0) return false;
    const hit = turnSpendRef.current >= cap;
    if (hit) ceilingHitRef.current = true;
    return hit;
  }, [config.turnCeiling]);
  /** v5.2.7.3 — the parallel-call batch for the response now in flight. */
  const batchRef = useRef<PendingBatch | null>(null);
  /** v5.3.0 — via a function, not a direct assignment: assigning `null` inline
   *  narrows `batchRef.current` to `null` for the rest of the enclosing function
   *  and every later read collapses to `never`. */
  const clearBatch = React.useCallback(() => { batchRef.current = null; }, []);

  /**
   * v5.2.7.4 — the stream has ended, so the set of calls is final. If every one
   * of them already has an output (the common case: memory auto-runs and
   * finishes long before the stream does), continue now; otherwise the last
   * tool to settle will.
   */
  /** Carries a completed batch into the continuation once the stream has ended.
   *  v5.2.8.2 — calls through a ref so it always sees the CURRENT config.
   *  The previous `useCallback(..., [])` captured mount-time Medium even after
   *  the rail was switched to Off, which is why hop 2 400'd on reasoning_effort. */
  const runProposalRef = useRef<
    (callId: string, args: Record<string, unknown>, known?: ToolProposal, precomputed?: string, round?: number) => Promise<void>
  >(async () => {});
  const continueAfterBatch = React.useCallback(async (callId: string, round = 0) => {
    const b = batchRef.current;
    const call = b?.calls.find(c => c.callId === callId);
    if (!b || !call) return;
    await runProposalRef.current(callId, call.args,
      { callId, name: call.name, args: call.args, status: 'done' } as ToolProposal,
      b.outputs.get(callId) ?? '', round);
  }, []);

  const sealBatch = React.useCallback((flush: (callId: string) => void) => {
    const b = batchRef.current;
    if (!b || b.sealed) return;
    b.sealed = true;
    const ready = b.calls.length > 0 && b.calls.every(c => b.outputs.has(c.callId));
    if (ready) flush(b.calls[b.calls.length - 1].callId);
  }, []);

  /* ── v5.2.7.3 · SAY WHAT IS HAPPENING WHILE NOTHING IS HAPPENING ──────────
     Ty, on a Grok turn that sat silent for a minute: it is still hard to tell a
     reply is in flight. The desktop apps solve this with a changing line —
     "Triangulating…" — and the important property is that the words CHANGE,
     because a static label reads as a frozen screen after ten seconds.
     ⚠️ COSTS NOTHING. These are picked locally, on a timer, from a fixed list.
     No request, no token, no model asked what it is doing — asking would be a
     second call to answer a cosmetic question, on the user's money.
     Deliberately vague verbs: this app cannot know what the model is actually
     doing, and inventing a specific claim ("Reading your files…") would be a
     lie rendered in the same place we render facts. */
  const THINKING_WORDS = [
    'Thinking', 'Working it through', 'Considering the angles', 'Drafting',
    'Weighing it up', 'Following the thread', 'Composing', 'Turning it over',
  ];
  const [thinkTick, setThinkTick] = useState(0);
  const anyStreaming = messages.some(m => m.isStreaming);
  useEffect(() => {
    if (!anyStreaming) return;
    const t = window.setInterval(() => setThinkTick(n => n + 1), 3200);
    return () => window.clearInterval(t);
  }, [anyStreaming]);
  /* A one-shot adapter gets honest waiting language: the cycling verbs imply
     work arriving progressively, which is exactly what will not happen. */
  const thinkingLabel = streams
    ? `${THINKING_WORDS[thinkTick % THINKING_WORDS.length]}…`
    : 'Waiting for the complete reply…';


  /* Leaving the conversation must not leave a promise hanging inside a round
     loop that will never be answered — that is a turn frozen forever. */
  /** Response id for continuing after a tool result is returned. */
  const responseIdRef = useRef<string>('');
  /** Whether THIS model can take app tools — drives both the request and the tips. */
  const toolsAvailable = supportsTools(config.model) && !!onRunAppTool;

  // v4.3.2.1: the palette shipped inside FloatingCommandBar, but the chat and
  // code tabs render their own composer — so "/" did nothing on the two pages
  // most likely to want it. Same hook, wired to this page's textarea.
  // Which provider this mount is. Pure function of props, so it is declared
  // before anything that reads it — v4.5 moved it up from the render body.
  /* ⚠️ v6.4.3 (§6) — IDENTITY IS DECLARED, NOT INFERRED FROM A URL.
     The v5.2.6.1 table below fixed Gemini-becomes-GPT by replacing a fallback
     CHAIN with a lookup, and its closing line — "an unknown base falls to xAI,
     which is the historic default AND correct" — held while every provider on
     this page had a static base.

     It stopped holding in v6.4.2. DeepSeek, Z.ai and Alibaba arrived with bases
     the table does not list, so all three fell through to `xai`: the owner's
     smoke showed them answering in Grok's tint, under Grok's avatar, with
     Grok's tips and disclaimer. Alibaba made it structural — its base is
     per-connection (`/alibaba-api/{region}/{workspace}`), so no table of
     strings could ever have matched it.

     A base URL says where a request goes. It was never an identity. Every mount
     now DECLARES its provider, and `speaker` drives what it always drove: tint,
     avatar, tips, disclaimer, tool registry, capability lookup, Work Log
     attribution, memory writer, slash identity, cost estimate, loading accent.

     The table survives only so pre-v6.4.2 mounts keep working while they are
     migrated. It is never consulted when `provider` is supplied. */
  const SPEAKER_BY_BASE: Record<string, Speaker> = {
    '/anthropic': 'anthropic',
    '/kimi': 'kimi',
    '/gemini': 'gemini',
    '/openai': 'gpt',
  };
  const speaker: Speaker = provider ?? SPEAKER_BY_BASE[apiBase ?? ''] ?? 'xai';
  /* v6.8.8.13 s2 (Gate B): every tool switch this page's settings show for this model, read from the list they are drawn from. */
  const hostedToolsOf = (model: string) => {
    const diagnosis = diagnosisResolvedRef.current;
    const tools = hostedToolOptions(registryKeyFor(speaker), model, (diagnosis ? { ...config, webSearch: !!diagnosis.webSearch, codeInterpreter: !!diagnosis.codeInterpreter } : config) as ToolSwitches, 'interact');
    // Where the composer has its own image control, that control decides: its Off is off, whatever the settings say.
    return imagingExposed.generation && conversationId ? { ...tools, imageGeneration: !!imageTool } : tools;
  };
  /* Claude needs a cap on every request and there is no control for one here, so the contract picks it from the effort
     (modelContract.ts `claudeChatCap`); the number saved with an older chat was a default nobody chose. */
  const capFor = registryKeyFor(speaker) === 'anthropic' ? undefined : config.maxTokens;
  /* v6.8.8.13 s2 (C2): a turn that was stopped, or dropped, after its request had left. What is known of its cost is booked like
     any turn's; the rest is unresolved, on the message and in the ledger, instead of $0.00. */
  const turnWriter = useRef(setMessages);
  const bookInterrupted = (messageId: string, receipt: UsageReceipt | undefined) => {
    if (!receipt) return;
    const known = usageSpendTruth(receipt).knownUsd;
    turnWriter.current(prev => prev.map(m => m.id !== messageId ? m : {
      ...m, receipt: combineBillingReceipts([m.receipt, receipt].filter((r): r is UsageReceipt => !!r)),
      inputTokens: (m.inputTokens ?? 0) + (receipt.inputTokens ?? 0), outputTokens: (m.outputTokens ?? 0) + (receipt.outputTokens ?? 0),
      cost: (m.cost ?? 0) + known, costEstimated: true,
    }));
    onSpend(known, { taskId: messageId, taskClass: 'interact-turn', receipt });
    chargeTurn(known);
  };
  /* v6.6.6.9 WS-E1 — once a ticket-requested reply SETTLES, the host (not the
     model) creates an owner-review draft from its block. Effect, runs once/message. */
  useEffect(() => {
    const due = messages.find(m => m.role === 'assistant' && m.ticketRequest && !m.isStreaming && !m.ticketDraftId);
    if (!due) return;
    setMessages(prev => prev.map(m => m.id === due.id ? { ...m, ticketDraftId: 'pending' } : m));
    void maybeCreateDraftFromReply(due.ticketRequest!, due.content, { origin: { surface: 'interact', provider: speaker, model: due.servedModel ?? due.effectiveModel ?? 'unverified', turnId: due.id }, sourceRefs: due.sourceRefs })
      .then(t => setMessages(prev => prev.map(m => m.id === due.id ? { ...m, ticketDraftId: t?.id ?? 'none' } : m)));
  }, [messages, speaker, config.model]);
  /* v5.3.1 — the tips used to live only in the empty state, so the first message
     took them away permanently. They are published to the page header instead,
     where the pill reopens them for as long as the page exists. `visible` is
     this mount's own answer to "am I on screen": pages are keep-alive and hidden
     with display:none, and a hidden mount publishing is the exact fault the
     controls slot shipped with in v4.2.0. */
  const pageHostRef = useRef<HTMLDivElement | null>(null);
  const [tipsVisible, setTipsVisible] = useState(false);
  /* v5.4.1 — was dependency-less, so it ran after EVERY render of every chat
     page. React bails out when the value is unchanged so it never looped, but it
     is work on every keystroke for a value that only changes on navigation.
     `page` is the real trigger. */
  useEffect(() => {
    const el = pageHostRef.current;
    setTipsVisible(!!el && el.offsetParent !== null);
  }, [apiBase, providerLabel, speaker]);
  /* ⚠️ v5.3.2.1 — THE PILL CARRIES EVERYTHING THE UI TOLD YOU ONCE.
     v5.3.1 published `introTips`, which is the short per-space blurb — so the
     pill showed four bullets about the provider and nothing about what the tools
     do, which models enforce structured outputs, or what effort costs. That is
     the guidance the empty state used to carry and the pill was meant to give
     back.
     `ChatTips` is generated FROM THE REGISTRIES — `toolsFor`, STRUCTURED_SUPPORT
     — so a tool added later appears here with no edit. Writing a tips document
     by hand would be a fourth place the truth lives, and it would drift by the
     next build.
     It is appended rather than replacing the blurb, and it renders even where a
     space passes no `introTips` at all — which is why xAI and GPT had no pill. */
  const tipsNode = React.useMemo(() => (
    <>
      {introTips}
      <ChatTips provider={speaker === 'gpt' ? 'openai' : speaker} />
    </>
  ), [introTips, speaker]);
  usePublishTips(`${speaker}:${providerLabel ?? 'chat'}`, tipsNode, tipsVisible);

  /* v5.3.0 — SCOPED. This was `cancelAllApprovals`, registered by all six chat
     mounts against one shared broker, so any single page unmounting declined
     every other provider's waiting card and told its model the user had refused.
     `speaker` is fixed per mount (derived from apiBase), so this is still
     effectively mount-only. */
  useEffect(() => () => cancelApprovalsFor(speaker), [speaker]);

  const [allAwaiting, setAllAwaiting] = useState(getPendingApprovals());
  useEffect(() => subscribeApprovals(() => setAllAwaiting(getPendingApprovals())), []);
  /* ⚠️ v5.2.7 — SCOPED TO THIS PAGE'S PROVIDER.
     The broker's pending list is global, and every chat page is KEPT ALIVE — so
     all five rendered every pending card, and switching space carried the card
     with you. Filtering here rather than in the broker is deliberate: the
     broker must keep holding every promise, because the turn that raised one is
     still waiting on it whether or not you are looking at that space. What was
     wrong was five subscribers each assuming the queue was theirs.
     The topbar ripple (below) is what tells you a card is waiting somewhere
     else — that is its whole job, and it could not do it while every page
     showed every card. */
  const awaiting = React.useMemo(
    () => allAwaiting.filter(a => a.provider === speaker),
    [allAwaiting, speaker],
  );

  /* v5.2.5 — tell the topbar. A pending approval card is the commonest reason a
     turn stops dead, and until now the only way to find out was to already be
     looking at the page it stopped on. */
  useEffect(() => {
    /* ⚠️ v5.2.7 — TWO KINDS OF WAITING, AND IT ONLY KNEW ABOUT ONE.
       This watched the approval BROKER, which is the awaiting route (Claude,
       Kimi, Gemini). xAI and GPT report their calls and wait on a proposal
       CARD instead — a different queue entirely — so on the two spaces where Ty
       actually hit a stall, nothing was ever raised.
       And it would not have shown even when raised: attention is keyed by
       SPEAKER ('anthropic') while the topbar chips are keyed by SPACE
       ('claude'), so Claude's ripple could never match a chip. `spaceOf` is the
       single mapping; see the note on it. That is why this never fired
       anywhere, on any tab. */
    const pending = awaiting.length
      + proposals.filter(p => p.status === 'proposed').length;
    if (pending) {
      requestAttention(spaceOf(speaker), 'approval',
        `${providerLabel ?? 'A model'} is waiting on you — `
        + `${pending === 1 ? (awaiting[0]?.name ?? 'a tool call') : `${pending} tool calls`}`);
    } else {
      clearAttention(spaceOf(speaker), 'approval');
    }
  }, [awaiting, proposals, speaker, providerLabel]);

  // v4.5 — the palette is provider-aware on chat and code tabs. Tool commands
  // come first because they are the ones that change what the model can DO;
  // the framing shortcuts below them are image-prompt habits that mean little
  // in a conversation. Rebuilt only when the provider changes.
  const slashCommands = React.useMemo(
    () => [...toolSlashCommands(providerOf(speaker)), SCHEMA_SLASH_COMMAND, ...BASE_SLASH_COMMANDS],
    [speaker],
  );
  const slash = useSlashPalette(input, slashCommands);
  const [slashIndex, setSlashIndex] = useState(0);
  useEffect(() => { setSlashIndex(0); }, [slash.query, slash.open]);

  /**
   * Runs an approved tool, then hands the outcome back to the model so it can
   * carry on with the result in hand. The continuation reuses previous_response_id
   * rather than resending the transcript — the provider already holds it, and
   * resending would duplicate the conversation and bill for it twice.
   */
  /**
   * @param known  v5.2.7 — an auto-run tool (memory) has no card and therefore
   *   is not in `proposals` yet; state updates are not synchronous, so a caller
   *   that has just created one passes it in. Reusing this function rather than
   *   writing a second continuation path is deliberate: the continuation, the
   *   image attachment, the work-log settle and the response-id handling are all
   *   here, and a copy of them would be one more place to drift.
   */
/* ⚠️ v5.2.7.3 — THE OPENAI 400, AND WHY IT ONLY BIT SOMETIMES.
 *
 * "No tool output found for function call call_TAMfredo…" — and the body we
 * sent carried an output for call_LDssj…, a DIFFERENT id. That is the whole
 * bug: the model made TWO function calls in one response, and the continuation
 * answered one of them.
 *
 * OpenAI is explicit that the results of parallel calls "are included together
 * in one response back to the model": every `function_call` in a response must
 * have a matching `function_call_output` in the NEXT request, in one request,
 * or the turn is rejected. Our continuation was written when one call per
 * response was the only shape, and parallel tool use has been ON BY DEFAULT
 * since 5.2.2 — so this failed exactly when the model was efficient, which is
 * why it looked intermittent.
 *
 * This collects every call belonging to one response and holds the continuation
 * until all of them have an output. Auto-run tools resolve immediately; a tool
 * behind an approval card waits for the press. Either way the continuation goes
 * once, complete.
 */
interface PendingBatch {
  responseId: string;
  calls: Array<{ callId: string; name: string; args: Record<string, unknown> }>;
  outputs: Map<string, string>;
  /**
   * ⚠️ v5.2.7.4 — THE PIECE 5.2.7.3 WAS MISSING, AND WHY IT STILL 400'd.
   *
   * Batching alone is not enough, because the calls arrive ONE AT A TIME while
   * the stream is still running. Memory auto-runs the instant its call appears,
   * so the first output was ready — and complete, as far as the batch could
   * tell — before the model had finished asking for the second. We sent the
   * continuation with one output, and OpenAI named the id we had not answered.
   *
   * A batch is only complete when the STREAM HAS ENDED (so no further calls can
   * arrive) AND every call it collected has an output. `sealed` is that first
   * condition. Until it is set, a finished tool records its result and waits.
   */
  sealed: boolean;
}

  async function runProposal(
    callId: string,
    args: Record<string, unknown>,
    known?: ToolProposal,
    /**
     * v5.2.7.4 — an output that has ALREADY been produced. Used only by
     * `continueAfterBatch`, when the stream ends after every tool has finished
     * and something has to carry the completed set into the continuation. The
     * tool is not run again; this re-enters the settle-and-continue half of the
     * function, which is the only part that needs doing twice.
     */
    precomputed?: string,
    /** v5.2.7.5 — which tool round this is. Bounds the loop; see the note on
     *  the continuation's `appTools`. */
    round = 0,
  ) {
    /* v6.8.8.13 s2: this turn's own conversation. The page's `setMessages` follows the chat on screen, and a tool round can end
       after he has switched to another one: its answer was then written there. */
    const setMessages = turnWriter.current;
    // v5.0.5 — one clock per turn, started before the request goes out, so the
    // figure reported is the whole round trip rather than the tail of it.
    const turnStartedAt = performance.now();
    const p = known ?? proposals.find(x => x.callId === callId);
    if (!p || (precomputed === undefined && !onRunAppTool)) return;
    setIsStreaming(true);
    setProposals(prev => prev.map(x => x.callId === callId ? { ...x, status: 'running', args } : x));
    let output = '';
    let failed = false;
    if (precomputed !== undefined) {
      output = precomputed;
    } else try {
      output = await onRunAppTool!(p.name, args, (uri) => {
        /* E2 — attach to the most recent assistant turn, which is the one whose
           tool call this is. Kept OFF the message text for the reason the
           v3.9.6.4 note below gives: a data URI in `content` is replayed as
           tokens on every later turn and re-regexed on every render, which once
           hung the conversation and burned credits. `generatedImages` is the
           field that already exists for exactly this. */
        setMessages(prev => {
          const idx = [...prev].reverse().findIndex(m => m.role === 'assistant');
          if (idx < 0) return prev;
          const at = prev.length - 1 - idx;
          return prev.map((m, i) => i === at
            ? { ...m, generatedImages: [...(m.generatedImages ?? []), uri] }
            : m);
        });
      }, WRITER_NAME[speaker]);
    } catch (e) {
      failed = true;
      output = e instanceof Error ? e.message : String(e);
    }
    setProposals(prev => prev.map(x => x.callId === callId
      ? { ...x, status: failed ? 'failed' : 'done', result: failed ? undefined : output, error: failed ? output : undefined }
      : x));
    settleWork(`wl-${callId}`, {
      kind: failed ? 'failed' : 'run',
      title: failed ? `${p.name} failed` : `Ran ${p.name}`,
      detail: summarise(args),
      result: trimResult(output),
      ms: performance.now() - turnStartedAt,
      ok: !failed,
    });
    /* ⚠️ v5.2.7.3 — hold the continuation until EVERY call from this response
       has an output. Answering one of two is the 400 described at PendingBatch.
       A failed tool still counts as answered: the model needs to hear that it
       failed, and the provider needs the id accounted for either way. */
    const batch = batchRef.current;
    if (batch) {
      batch.outputs.set(callId, failed ? `The tool failed: ${output}` : output);
      const missing = batch.calls.filter(c => !batch.outputs.has(c.callId));
      if (!batch.sealed) {
        // The reply is still streaming: more calls may yet arrive, and a
        // continuation sent now would answer a set that is not final.
        logWork({
          kind: 'round', provider: speaker, model: config.model, tool: 'batch',
          title: 'Holding — the reply is still asking for tools',
          detail: 'Answers to parallel tool calls must go back in one request, so this waits '
            + 'until the model has finished asking.',
        });
        return;
      }
      if (missing.length) {
        logWork({
          kind: 'round', provider: speaker, model: config.model, tool: 'batch',
          title: `Holding — ${missing.length} more tool call${missing.length === 1 ? '' : 's'} to answer`,
          detail: 'This reply asked for several tools at once. They must be returned together '
            + 'or the provider rejects the turn.',
        });
        return;
      }
    }
    if (!responseIdRef.current) return;

    /* ⚠️ v5.2.8 — ONE BUBBLE PER TURN. The comment above has said this since
       v4 and the code did the opposite: every round created a NEW assistant
       message, so Ty's GPT turn rendered as three — the tool rows, then the
       "ended without a written reply" notice from the round that only called
       tools, then the actual answer. All three were one turn.
       The continuation now streams into the message that is already there:
       whichever assistant message came last, which is the one whose tool call
       this is. It only creates one if there is somehow none to continue, which
       cannot happen through the normal path but must not throw if it does. */
    // v5.3.2 — the SAME default the rail displays. These were 4 and (6|4).
    const maxRounds = Math.max(1, diagnosisResolvedRef.current?.toolRounds ?? config.toolRounds ?? DEFAULT_TOOL_ROUNDS);
    const continuationModel=[...messages].reverse().find(m=>m.role==='assistant')?.effectiveModel ?? diagnosisResolvedRef.current?.model ?? config.model;
    let contId = '';
    setMessages(prev => {
      const idx = [...prev].reverse().findIndex(m => m.role === 'assistant');
      if (idx >= 0) {
        const at = prev.length - 1 - idx;
        contId = prev[at].id;
        return prev.map((m, i) => i === at ? { ...m, isStreaming: true } : m);
      }
      contId = `a-${Date.now()}`;
      return [...prev, { id: contId, role: 'assistant', requestedModel:config.model, effectiveModel:continuationModel,responseProvider:speaker,content: '', isStreaming: true } as ChatMessage];
    });
    /* ⚠️ v5.3.0 — THE BATCH IS CONSUMED BY THIS REQUEST.
       `batchRef` means "the batch for the response now in flight". It was
       assigned on the first tool call of a response and never cleared, so after
       any tool turn it kept reporting calls that had already been answered.
       Three end-of-turn conditions read it — the bubble's `isStreaming`, the
       guard around `setIsStreaming(false)`, and `more` in handleSend's finally —
       so a stale batch left the page streaming forever, and because the composer
       shows Stop while streaming, it left the conversation unusable until a
       reload. This was the other half of the v5.2.8.2 fix that kept the pulse
       alive THROUGH hop 2: when an edit keeps state alive longer, that same edit
       owns the question of what ends it.
       Clearing it here means a new `onToolCall` starts a fresh batch and the
       guards below test THIS hop's calls. */
    /* v5.3.1 — Stop is authoritative over the TURN. If the user pressed it, no
       further request is made, regardless of whether the previous one has
       noticed yet. Checked here rather than only at the button because a
       continuation can be scheduled before the press lands. */
    if (stoppedRef.current) {
      setIsStreaming(false);
      setActiveTurn(undefined);
      setMessages(prev => prev.map(m => (m.isStreaming ? { ...m, isStreaming: false } : m)));
      return;
    }
    const consumed = batchRef.current;
    clearBatch();
    /* ⚠️ v5.3.1 — EVERY PROVIDER SHOWS ITS ROUNDS, NOT JUST CLAUDE.
       The Anthropic transport has written "Round 1 — memory" since 5.1.3
       (App.tsx, the onRound handler) because its awaiting loop knows which round
       it is on. This path knows too — `round` is a parameter — and simply never
       logged it. So a Claude turn read as a sequence of decisions and every
       other provider's read as one stray tool call, and it looked like a
       capability gap when it was a missing call. Same kind, same wording. */
    if (consumed?.calls.length) {
      logWork({
        kind: 'round', provider: speaker, model: config.model, tool: 'chain',
        title: `Round ${round + 1} — ${consumed.calls.map(c => c.name).join(', ')}`,
        detail: 'The turn continued after the tool result rather than ending on it. '
          + 'Sequential tool use is the model chaining calls inside one reply.',
      });
    }
    /* v5.3.0 — HOP 2 GETS ITS OWN CONTROLLER, AND STOP FINALLY WORKS.
       `send` takes the abort signal as its seventh argument. This call passed
       six, so every continuation ran unstoppable while the composer displayed a
       Stop button — the page lock added in 5.2.8.2 kept the button visible with
       nothing behind it. A fresh controller per hop, because the previous one
       may already be aborted. */
    const hopAbort = new AbortController();
    abortRef.current = hopAbort;
    hopRef.current = round + 1;       // v5.3.1 — 1+ means a tool continuation
    signalPassedRef.current = true;   // v5.3.1 — this send is given hopAbort.signal
    /* v5.3.0 — the ceiling stops the NEXT request, not the tool the user just
       approved. The tool has run and its row is in the work log; what does not
       happen is another paid call to the model. */
    if (ceilingHitRef.current) {
      setIsStreaming(false);
      setActiveTurn(undefined);
      setMessages(prev => prev.map(m => m.id === contId
        ? {
          ...m, isStreaming: false,
          content: m.content
            || '_[Stopped: this turn reached its dollar ceiling. The action above ran; the model was not asked to continue.]_',
        }
        : m));
      return;
    }
    /* ⚠️ v5.3.1 — A STATELESS PROVIDER NEEDS THE TRANSCRIPT BACK.
       This sent `[]` unconditionally, on the reasonable assumption that the
       provider was holding the conversation under `previous_response_id`. xAI
       and OpenAI do. Moonshot does not — its responses run with store=false —
       so a Kimi continuation arrived with no history AND a reference to a
       response that was never stored, and 400'd on every tool turn.
       The transport decides the SHAPE (see `responsesAreStateful` in api.ts);
       this only makes sure the facts it needs are in its hands. Sending the
       transcript to a stateful provider costs nothing: it ignores `input` when
       it is chaining. */
    const replayWire = responsesAreStateful(apiBase)
      ? []
      : buildChatWire(messages, chatSystemFor(speaker, config.systemPrompt), '', transcriptMode).messages;
    try {
      await send(
        apiKey,
        replayWire,
        {
          model: continuationModel,
          systemPrompt: chatSystemFor(speaker, config.systemPrompt),
          /* v5.0.8 — resolved, never raw. This page serves all four provider
             chat tabs, and a fresh GPT session defaults to 0.7 — which GPT-5
             rejects outright. Same fire as the Projects file-tool continuation,
             one surface over. `speaker` is this mount's provider, derived
             above from apiBase. */
          // v5.1.5 — Anthropic only; every other transport ignores it.
          thinkingMode: config.thinkingMode,
          ...(config.fast ? { speed: 'fast' as const } : {}),
          // v5.2.2 — likewise Anthropic-only, and likewise carried on the shared
          // options object so this page stays provider-neutral.
          // v5.2.7.1 — undefined means ON. See the note on ChatConfig.memory.
          memory: diagnosisResolvedRef.current ? diagnosisResolvedRef.current.memory : config.memory !== false,
          parallelTools: config.parallelTools,
          maxToolRounds: diagnosisResolvedRef.current?.toolRounds ?? config.toolRounds ?? DEFAULT_TOOL_ROUNDS,
          onMcpDebug: ({ phase, detail }) => logWork({
            kind: 'hosted', provider: speaker, model: config.model, tool: 'mcp',
            title: phase === 'tools' ? `Tools sent with this request — ${detail}`
              : phase === 'sent' ? 'MCP servers attached to this request'
              : phase === 'listed' ? 'MCP server reported its tools'
                : phase === 'called' ? `MCP call — ${detail.split('\n')[0]}`
                  : `MCP call failed — ${detail.split('\n')[0]}`,
            detail,
            ok: phase !== 'failed',
          }),
          temperature: resolveTemperature(
            providerOf(speaker),
            continuationModel,
            config.temperature,
          ),
          maxTokens: capFor,
          // v4.7 — already filtered for this provider by mcpForRequest upstream.
          mcpServers,
          webSearch: false, ...(round + 1 >= maxRounds ? lastRequestTools(registryKeyFor(speaker), hostedToolsOf(continuationModel)) : hostedToolsOf(continuationModel)),
          reasoningEffort: config.reasoningEffort,
          supportsReasoning: effortFor(providerOf(speaker), continuationModel).levels.length > 0,
          apiBase,
          costPer1M,
          /* v5.2.3 — the AWAITING route, used by transports with no server-side
             conversation state (Kimi today). xAI and OpenAI keep the reporting
             route via `onToolCall` below, because they can continue a held
             response by id; both end at the same card and the same work log. */
          onClientTool: (name, args) => {
              if(SOURCE_TOOL_NAMES.has(name))return sourceAuthorityRef.current?.run(name,args)??Promise.resolve('LocAI Source not authorized');
              /* v6.1.2 — this conversation's own files answer first; anything
                 else goes to the app-tool bridge exactly as before. */
              const coding = runCodingTool(conversationId, name, args);
              if (coding) return coding;
              const local = runChatFileTool(name, args);
              if (local !== null) return Promise.resolve(local);
              if(!onRunAppTool)return Promise.resolve('App tool not available');
              return runClientTool({
              name, args,
              provider: speaker,
              /* v5.2.7.6 — Kimi's mount passes no `providerLabel`, so her memory
                 writes were stamped "This Provider" while everyone else's said
                 their name. The registry already knows: `WRITER_NAME` is the
                 same table the memory files are named from, so a file and its
                 provenance cannot disagree. */
              providerLabel: providerLabel ?? WRITER_NAME[speaker] ?? 'This provider',
              model: config.model,
              run: onRunAppTool,
              /* v5.2.7.1 — same attachment `runProposal` uses: the image goes on
                 the most recent assistant turn, in `generatedImages` rather than
                 the message text, because a data URI in `content` is replayed as
                 tokens on every later turn (v3.9.6.4). Without this the awaiting
                 route filed pictures to the Gallery and showed nothing in chat,
                 which is why only Grok appeared to render them. */
              onImage: (uri: string) => setMessages(prev => {
                const idx = [...prev].reverse().findIndex(m => m.role === 'assistant');
                if (idx < 0) return prev;
                const at = prev.length - 1 - idx;
                return prev.map((m, i) => i === at
                  ? { ...m, generatedImages: [...(m.generatedImages ?? []), uri] }
                  : m);
              }),
              });
            },
          previousResponseId: responseIdRef.current,
          /* ⚠️ v5.2.7.5 — THE CONTINUATION WAS A CUL-DE-SAC, AND THAT IS WHY
             GPT WENT SILENT.
             It sent `appTools` — the log proved it, all four went out again —
             but no `onToolCall`. So the obvious second round (write Core, then
             write Shared) had nowhere to land: the call was never surfaced,
             never answered, and the turn ended with reasoning tokens and no
             text. An empty bubble, three builds running.
             Now it registers into a fresh batch and answers exactly like the
             first round, bounded by `round`. And on the LAST permitted round
             the tools are WITHHELD, which is what forces prose instead of a
             fourth request — the technique the Anthropic transport and the
             Roundtable retry have both used since v4. Without it a model can
             ask forever and never speak. */
          appTools: round + 1 >= maxRounds
            ? []
            : [...(supportsTools(continuationModel)?sourceAuthorityRef.current?.tools??[]:[]), ...chatFileTools, ...toolsForRequest((continuationModel), apiBase, {
              memory: diagnosisResolvedRef.current ? diagnosisResolvedRef.current.memory : config.memory !== false, writer: WRITER_NAME[speaker],
            })],
          onToolCall: round + 1 >= maxRounds ? undefined : ({ callId: cid, name, argsJson }) => {
            noteToolCall(name);   // v5.3.1 — a call after a Stop is the loudest symptom
            const cargs = parseToolArgs(argsJson);
            const rid2 = responseIdRef.current || 'pending';
            if (!batchRef.current || batchRef.current.responseId !== rid2) {
              batchRef.current = { responseId: rid2, calls: [], outputs: new Map(), sealed: false };
            }
            if (!batchRef.current.calls.some(c => c.callId === cid)) {
              batchRef.current.calls.push({ callId: cid, name, args: cargs ?? {} });
            }
            logWork({
              id: `wl-${cid}`, kind: 'proposal', provider: speaker, model: config.model,
              tool: name, title: `${providerLabel ?? 'The model'} asked to run ${name}`,
              detail: cargs ? summarise(cargs) : argsJson.slice(0, 160),
            });
            /* v6.1.2 — reading this conversation's own files is autonomous, for
               the same reason memory is: it is a read of something the user
               already put in front of the model, it writes nothing, and a card
               for every page of a paged read would be a click per 60k chars. */
            if ((name === 'list_files' || name === 'read_file') && cargs !== undefined) {
              void (async () => {
                const output = runChatFileTool(name, cargs ?? {}) ?? '(no output)';
                await runProposal(cid, cargs ?? {}, {
                  callId: cid, name, args: cargs ?? {}, status: 'running',
                } as ToolProposal, output, round + 1);
              })();
              return;
            }
            if (SOURCE_TOOL_NAMES.has(name) && cargs) { void (async()=>{const output=await sourceAuthorityRef.current?.run(name,cargs)??'LocAI Source not authorized';await runProposal(cid,cargs,{callId:cid,name,args:cargs,status:'running'} as ToolProposal,output,round+1);})();return; }
            if (name === 'apply_patch') { void runProposal(cid, cargs ?? {}, { callId: cid, name, args: cargs ?? {}, status: 'running' } as ToolProposal, NO_FILES_TO_EDIT, round + 1); return; }
            if (name === 'memory' && cargs) {
              void (async () => {
                const output = await runClientTool({
                  name, args: cargs, provider: speaker,
                  providerLabel: providerLabel ?? WRITER_NAME[speaker],
                  model: config.model,
                });
                await runProposal(cid, cargs, {
                  callId: cid, name, args: cargs, status: 'running',
                } as ToolProposal, output, round + 1);
              })();
              return;
            }
            setProposals(prev => [...prev, {
              callId: cid, name, args: cargs ?? {}, status: 'proposed',
            } as ToolProposal]);
          },
          /* Every call from this response, together. See PendingBatch. */
          toolResults: consumed?.calls.length
            ? consumed.calls.map(c => {
              /* ⚠️ v5.4.1.1 — AN EMPTY OUTPUT IS A MISSING OUTPUT.
                 A call whose result never landed in the batch was sent back with
                 `''`, and a provider reads that as no answer at all: "No tool
                 output found for function call …", on a turn already billed. A
                 sentence the model can act on costs nothing and keeps the turn
                 alive. */
              const out = consumed.outputs.get(c.callId)
                || 'The tool returned nothing. Treat this call as unanswered and continue without it.';
              return {
                callId: c.callId,
                name: c.name,
                output: out,
                // v5.3.2 — re-serialised for a stateless replay, which has to send
                // the call as well as its answer. See `toolResults` in api.ts.
                argsJson: JSON.stringify(c.args ?? {}),
                screenshot: isHitlComputer(c.name) && out.startsWith('data:image') ? out : undefined,
              };
            })
            : [{
              callId, output, name: p.name,
              argsJson: JSON.stringify(args ?? {}),   // v5.3.2 — see above
              screenshot: isHitlComputer(p.name) && output.startsWith('data:image') ? output : undefined,
            }],
          onToolEvent: (ev) => {
            setMessages(prev => prev.map(m => m.id === contId
              ? { ...m, toolEvents: [...(m.toolEvents ?? []), ev] }
              : m));
          },
          onResponseId: (id) => { if (id) responseIdRef.current = id; },
        },
        /* v5.2.8 — report the reply's length as it grows, so a row that fires
           mid-stream records where it happened. See `at_len` in workLog.ts. */
        (delta) => {
          noteDelta(delta.length);   // v5.3.1 — no-op unless a Stop is pending
          setMessages(prev => prev.map(m => {
            if (m.id !== contId) return m;
            const content = m.content + delta;
            setActiveLen(content.length);
            return { ...m, content };
          }));
        },
        () => {},
        ({ inputTokens, outputTokens, cost, estimated, missing, receipt }) => {
          const servedTrace=receipt?.economicRequestId?getRequestTrace().find(t=>t.economicRequestId===receipt.economicRequestId&&t.requestedModel&&t.model!==t.requestedModel):undefined;
          const elapsedMs = performance.now() - turnStartedAt;
          setMessages(prev => prev.map(m => m.id === contId
            ? {
              ...m, ...(servedTrace?{servedModel:servedTrace.model}:{}),
              // v5.3.0 — a stopped turn is not a streaming one.
              isStreaming: !ceilingHitRef.current
                && !!(batchRef.current && batchRef.current.calls.length && round + 1 < maxRounds),
              elapsedMs,
              /* Rounds share one message now, so their figures must add up
                 rather than the last one replacing the rest — the same fix
                 v5.2.4 made for the main send. */
              inputTokens: (m.inputTokens ?? 0) + inputTokens,
              outputTokens: (m.outputTokens ?? 0) + outputTokens,
              cost: (m.cost ?? 0) + cost,
              receipt:combineBillingReceipts([m.receipt,receipt].filter((r):r is import('../utils/requestTrace').UsageReceipt=>!!r)),
              costEstimated: m.costEstimated || estimated,
              usageMissing: missing && !(m.inputTokens || inputTokens),
              /* v5.2.8.1 — do NOT write the empty-reply placeholder until the
                 TURN is finished. A tool-only round used to stamp
                 "ended without a written reply" onto the bubble, then the
                 continuation appended the real sentence. */
              content: m.content || (round + 1 >= maxRounds
                ? '_[Stopped: this turn reached its tool-round limit. The work was done — see the '
                  + 'rows above — but the model did not summarise it. Raise “Tool rounds” in the '
                  + 'rail to let it keep going.]_'
                : (batchRef.current?.calls.length && round + 1 < maxRounds
                  ? m.content
                  : '_[The model ended this turn without a written reply. Any tools it ran are '
                    + 'listed above.]_')),
            }
            : m));
          onSpend(cost, { taskId: contId, taskClass: 'interact-turn', receipt });
          /* v5.3.0 — the continuation is charged against the same ceiling as
             hop 1. This is the hop that can run away; it was the one not being
             counted. See `chargeTurn`. */
          if (chargeTurn(cost)) {
            abortRef.current?.abort();
            setMessages(prev => prev.map(m => m.id === contId
              ? { ...m, content: `${m.content}\n\n_Stopped: this turn reached its $${((diagnosisTurnRef.current?.policy.spendCeilingUsd) || config.turnCeiling || 0).toFixed(2)} ceiling._` }
              : m));
          }
          if (ceilingHitRef.current
            || !(batchRef.current && batchRef.current.calls.length && round + 1 < maxRounds)) {
            setIsStreaming(false);
            setActiveTurn(undefined);
          }
        },
        // v5.3.0 — the seventh argument, absent since this loop was written.
        hopAbort.signal,
      );
      /* v5.2.7.4 — the stream is over, so no further tool calls can arrive.
         Seal the batch; if every call already has an output, this sends the
         one complete continuation. See PendingBatch. */
      sealBatch(cid => { void continueAfterBatch(cid, round + 1); });
    } catch (e) {
      setIsStreaming(false);
      setActiveTurn(undefined);
      // v5.3.0 — a stop or a ceiling already wrote its own sentence above.
      bookInterrupted(contId, takeInterruptedUsage(e));
      if (hopAbort.signal.aborted) { noteSettled('aborted'); return; }
      noteSettled('error', e instanceof Error ? e.message : String(e));
      setMessages(prev => prev.map(m => m.id === contId
        ? { ...m, isStreaming: false, content: `_[Could not continue after the action: ${e instanceof Error ? e.message : String(e)}]_` }
        : m));
    }
  }
  runProposalRef.current = runProposal;
  const [attachNote, setAttachNote] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const research=useResearchComposer({scope,surface:'interact',input,setInput,request:qualificationInsertion?.targetPage===sessionKey?qualificationInsertion:null,onConsumed:onQualificationInserted,available:!!conversationId&&!isStreaming});
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  // v4.8 — extracted to a shared hook; this was the second of what would have
  // been five copies.
  useAutoGrow(textareaRef, input);
  // In the GPT space the catalog comes from the live /v1/models fetch.
  // v5.2.8.1 — identity is speaker, never `!!apiBase`. `/kimi` is an apiBase,
  // so the old `isGpt` made Kimi's footer say "GPT can make mistakes".
  const displayName = providerName(speaker);
  // v3.9: the avatar letter was hardcoded 'G', which was fine while every space
  // was Grok or GPT. Kimi made it wrong. Derived from apiBase rather than a new
  // prop so no call site has to change.
  // v4.3.8 — the speaker identity now comes from SPEAKER_META, the same
  // registry the Roundtable's bubbles and chips read (handoff 3.2:
  // "the tab chip and the response panes must read the same source"). The old
  // avatarLetter was 'K' for Kimi and 'G' for everything else, so Grok wore
  // GPT's initial. Nothing here hardcodes a colour.
  const speakerMeta = SPEAKER_META[speaker];
  const catalog = modelCatalog ?? CHAT_MODELS;
  const selectedModel = catalog.find(m => m.id === config.model) ?? catalog[0];
  /* v6.6.5 §6 — composer affordances come from ONE resolver, not from a catalog
     flag here and an unconditional paste handler forty lines below. Before this,
     `supportsVision` hid the paperclip while Cmd+V still attached an image —
     and for Gemini the transport then dropped it silently. */
  const interactCaps = React.useMemo(
    () => resolveInteractCapabilities(registryKeyFor(provider ?? 'grok'), config.model ?? ''),
    [provider, config.model],
  );
  const imageIntake = imageIntakeVerdict(interactCaps);
  /* v6.6.5.1 §15 — the conversational image experience, MOUNTED. v6.6.5 built
     `ConversationImagePanel`, `interactImaging` and the MaskCanvas reuse and
     never rendered any of it in a production surface, so none of it could be
     reached. Exposure is gated on the capability resolver, so it appears only
     where the transport genuinely does image generation. */
  const [imageTool, setImageTool] = React.useState<ImageGenerationToolConfig | null>(null);
  const submittedImageRef = React.useRef<{ tool: ImageGenerationToolConfig | null; refs: string[] }>({ tool: null, refs: [] });
  const [imageRefs, setImageRefs] = React.useState<string[]>([]);
  /* §17 — the resolving preview. Never recorded, never filed. */
  const [imagePartial, setImagePartial] = React.useState<{ url: string; index: number } | null>(null);
  const imagingExposed = React.useMemo(() => ({
    generation: interactCaps.imageGeneration.uiExposes,
    editing: interactCaps.imageEditing.uiExposes,
    partials: interactCaps.partialImages.uiExposes,
  }), [interactCaps]);

  // v4.3.8 — pre-send estimate for THIS turn, on every provider.
  //
  // Two things were wrong before. It was gated behind `isGpt`, so the xAI Chat
  // and Code tabs — the two that run longest — never showed a number at all.
  // And on GPT it counted only the draft textarea, which is the cheapest part
  // of the request: the system prompt and the replayed history are what
  // actually cost money.
  //
  // It now encodes exactly what buildChatWire will send. o200k is GPT's
  // tokenizer, not Grok's, so this is an approximation off-OpenAI and is
  // labelled as one rather than presented as a reading.
  const estimate = React.useMemo(() => {
    const probe: ChatMessage[] = input || imageDataUri
      ? [...messages, {
          id: '__draft', role: 'user', content: input,
          imageDataUri: imageDataUri || undefined, timestamp: 0,
        } as ChatMessage]
      : messages;
    // The estimate reads the SAME mode the sender will use, or the number on
    // screen is a different question from the one being billed.
    // Counts the files waiting to go out, not just the typed draft.
    const w = buildChatWire(
      probe, chatSystemFor(speaker, config.systemPrompt),
      packAttachments(attachedFiles).block, transcriptMode,
    );
    let tokens: number;
    try { tokens = encode(w.text).length; } catch { tokens = Math.ceil(w.text.length / 4); }
    // v4.7 — o200k is GPT's tokenizer. On xAI it is a close enough proxy to be
    // useful. On Kimi it is not: Moonshot's vocabulary handles CJK and code
    // differently and o200k reads low by roughly a fifth on mixed content, which
    // is why the pre-send figure disagreed with the spend chip (that comes from
    // the API's own usage numbers and is correct).
    //
    // Correcting by a measured constant would be inventing precision we do not
    // have. Instead the estimate is scaled to the direction of the known error
    // and LABELLED as a different kind of number — see the footer, which reads
    // "rough" rather than "~" on Kimi.
    if (speaker === 'kimi') tokens = Math.ceil(tokens * 1.2);
    // Input-side only. Output length is unknown before the model answers, and
    // inventing one would be a made-up number on a spend figure.
    const cost = costPer1M ? (tokens * costPer1M[0]) / 1_000_000 : null;
    return { tokens, cost, ...w };
  }, [messages, input, imageDataUri, config.systemPrompt, costPer1M, transcriptMode, attachedFiles, packAttachments]);

  /* ⚠️ v5.4.1 — SENDING RETURNS YOU TO THE BOTTOM; STREAMING ONLY FOLLOWS IF
     YOU WERE ALREADY THERE. This scrolled on every `messages` change, so it
     dragged you down while you were deliberately reading an earlier turn, and it
     used a smooth scroll that a fast stream could not keep up with. */
  const sentAtRef = useRef(0);
  useEffect(() => {
    /* v5.4.1.1 — always follow. See the note in ProjectWorkspace: a reply that
       is arriving is the thing you want to be looking at. */
    const justSent = Date.now() - sentAtRef.current < 1200;
    bottomRef.current?.scrollIntoView({ behavior: justSent ? 'auto' : 'smooth' });
  }, [messages, reading]);

  // Auto-resize textarea
  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight, 180) + 'px';
  }, [input]);

  async function takeFiles(list: FileList | null) {
    if (!list?.length) return;
    const imgs = Array.from(list).filter(f => f.type.startsWith('image/'));
    if (imgs[0]) handleImageAttach(imgs[0]);
    const rest = Array.from(list).filter(f => !f.type.startsWith('image/'));
    if (!rest.length) return;
    const { files, rejected } = await extractFiles(rest);
    if (files.length) setAttachedFiles(prev => [...prev, ...files.map(f => ({ name: f.name, text: f.text }))]);
    setAttachNote(rejected.length ? rejected.map(r => `${r.name} — ${r.reason}`).join(' · ') : '');
  }

  function handleImageAttach(file: File) {
    const reader = new FileReader();
    reader.onload = e => setImageDataUri(e.target?.result as string);
    reader.readAsDataURL(file);
  }

  async function handleSend() {
    if (reading) return;   // an archived chat is on screen; this one's composer is not
    const priceGate=normalSurfacePriceGate(providerOf(speaker),config.model,'text',speaker==='alibaba'?activeAlibabaProfile()?.region:undefined);
    if(!priceGate.ok){setAttachNote(priceGate.detail);return;}
    // v5.0.5 — one clock per turn, started before the request goes out, so the
    // figure reported is the whole round trip rather than the tail of it.
    const turnStartedAt = performance.now();
    const text = input.trim();
    if (isStreaming || !imageReady || !filesReady || !sourcesReady) return;

    const pendingDiagnosis = peekDiagnosisTurn(conversationId ?? undefined);
    diagnosisTurnRef.current = pendingDiagnosis;
    diagnosisResolvedRef.current = diagnosisSendOverlay({
      model: config.model,
      memory: config.memory !== false,
      webSearch: !!config.webSearch,
      codeInterpreter: !!config.codeInterpreter,
      toolRounds: config.toolRounds,
      turnCeiling: config.turnCeiling,
    }, pendingDiagnosis);

    let diagnosisBlock = '';
    let diagnosisImages: string[] = [];
    if (pendingDiagnosis && conversationId) {
      const diagCaps = resolveInteractCapabilities(
        registryKeyFor(provider ?? 'grok'),
        diagnosisResolvedRef.current?.model || config.model,
      );
      const prepared = await prepareDiagnosisInputs(conversationId, {
        acceptsImage: imageIntakeVerdict(diagCaps).accept,
      });
      diagnosisBlock = prepared.fileBlock;
      diagnosisImages = prepared.images;
    }
    const outgoingImages = [...new Set([imageDataUri, ...diagnosisImages].filter(Boolean))];
    const outgoingImage = outgoingImages[0] || '';
    if (!text && !outgoingImage) return;

    // Packed before the message is built, because the message records what the
    // packing actually did — which files went whole, which were cut, which did
    // not fit at all.
    const { block: fileBlock, manifest } = packAttachments(attachedFiles);
    if (attachedFiles.length) {
      // Keep the bodies for read_file before the composer chips clear.
      const known = new Set(sessionFilesRef.current.map(f => f.name));
      sessionFilesRef.current = [...sessionFilesRef.current, ...attachedFiles.filter(f => !known.has(f.name))];
      setSessionFiles(sessionFilesRef.current);
      setAttachedFiles([]);
    }

    const researchTarget=research.take(text);
    const userMsg: ChatMessage = {
      researchTarget,
      id: crypto.randomUUID(),
      role: 'user',
      content: text,
      imageDataUri: outgoingImage || undefined,
      // What actually went out, recorded on the message. Without this the
      // transcript shows a bare sentence and a document that cost 20k
      // characters leaves no trace at all.
      attachments: manifest.length ? manifest : undefined,
      timestamp: Date.now(),
    };

    const assistantId = crypto.randomUUID();
    /* v5.2.4 — everything the work log records from here until the turn ends
       belongs to this message, and renders under it. Cleared in the same place
       the turn is torn down, so a tool that resolves late cannot staple itself
       to the next message. */
    setActiveTurn(assistantId);
    setActiveLen(0);
    sentAtRef.current = Date.now();   // v5.4.1 — see the scroll rule above
    turnSpendRef.current = 0;
    ceilingHitRef.current = false;   // v5.3.0 — a new turn starts under the ceiling
    clearBatch();                    // v5.3.0 — no batch survives into a new turn
    const assistantMsg: ChatMessage = {
      researchTarget,
      id: assistantId,
      role: 'assistant',
      requestedModel: config.model,
      effectiveModel: diagnosisResolvedRef.current?.model || config.model,
      responseProvider: speaker,
      content: '',
      isStreaming: true,
      isSearching: false,
      timestamp: Date.now(),
    };

    turnWriter.current = setMessages;
    setMessages(prev => [...prev, userMsg, assistantMsg]);
    setInput('');
    setImageDataUri('');
    setIsStreaming(true);
    const myAbort = new AbortController();   // v5.3.0 — see the finally below
    abortRef.current = myAbort;
    hopRef.current = 0;               // v5.3.1 — the first request of the turn
    signalPassedRef.current = true;   // v5.3.1 — myAbort.signal goes on the wire
    stoppedRef.current = false;       // v5.3.1 — a new turn is not a stopped one

    // Build messages for API (convert history to API format)
    // Attached text rides with THIS turn only, prepended to the user's words.
    // It is not stored on the message, so it is never replayed on later turns —
    // the discipline the v3.9.6.4 image fix established.
    // v3.11.1: per-file cap alone was not enough — a dropped project zip expands
    // to dozens of files and the combined block timed the request out. Budget the
    // WHOLE attachment and name what did not fit, so nothing is trimmed silently.
    // v4.3.8 — this used to be `[...messages, userMsg]` sent whole: no window,
    // no cleaning, and every attached image's base64 replayed from the first
    // turn onward. Projects and Roundtable both got this treatment in 4.3.5;
    // Chat and Code never did, and they are the tabs that run longest.
    // buildChatWire is also what the composer's estimate reads, so the number
    // on screen and the bytes on the wire cannot drift apart.
    /* v6.6.6.9 WS-C1 — gated, bounded, read-only LocAI source for THIS turn
       only (never stored on the message, never replayed, never memory). */
    sourceAuthorityRef.current=createLocaiSourceAuthority(text,locaiMode,(receipt,refs)=>setMessages(prev=>prev.map(m=>m.id===assistantId?{...m,sourceReceipt:receipt,sourceRefs:[...(m.sourceRefs??[]),...refs]}:m)));
    const locai = await buildLocaiSourceContext(text, { mode: locaiMode });
    if (locai) setMessages(prev => prev.map(m => m.id === assistantId ? { ...m, sourceReceipt: locai.receipt, sourceRefs: locai.refs } : m));
    /* v6.6.6.9 D5/D6 — refs attach only to an EXPLICIT memory write this turn. */
    setTurnSourceRefs(resolveScope({ kind: 'chat' }, '').root!, locai?.refs ?? null, { surface: 'interact', provider: speaker, model: config.model });
    /* v6.6.6.9 WS-E1 — ONLY an explicit owner request adds the ticket instruction. */
    const ticketAsked = isExplicitTicketRequest(text);
    if (ticketAsked) setMessages(prev => prev.map(m => m.id === assistantId ? { ...m, ticketRequest: text } : m));
    const outgoingBlock = [locai?.context, fileBlock, diagnosisBlock, ticketAsked ? LOCAI_TICKET_INSTRUCTION : ''].filter(Boolean).join('\n\n');
    const wire = buildChatWire([...messages, userMsg], chatSystemFor(speaker, config.systemPrompt), outgoingBlock, transcriptMode);
    const apiMessages = appendImagesToUserMessage(wire.messages, outgoingImages);

    submittedImageRef.current = { tool: imageTool, refs: imageRefs };
    const resolved = diagnosisResolvedRef.current;
    const dispatchModel=resolved?.model || config.model;
    setMessages(prev=>prev.map(m=>m.id===assistantId?{...m,effectiveModel:dispatchModel}:m));
    try {
      await send(
        apiKey,
        apiMessages,
        {
          model: dispatchModel,
          cacheIdentity: conversationId ?? scope,
          systemPrompt: chatSystemFor(speaker, config.systemPrompt),
          /* v5.0.8 — resolved, never raw. This page serves all four provider
             chat tabs, and a fresh GPT session defaults to 0.7 — which GPT-5
             rejects outright. Same fire as the Projects file-tool continuation,
             one surface over. `speaker` is this mount's provider, derived
             above from apiBase. */
          // v5.1.5 — Anthropic only; every other transport ignores it.
          thinkingMode: config.thinkingMode,
          ...(config.fast ? { speed: 'fast' as const } : {}),
          // v5.2.2 — likewise Anthropic-only, and likewise carried on the shared
          // options object so this page stays provider-neutral.
          // v5.2.7.1 — undefined means ON. See the note on ChatConfig.memory.
          memory: resolved ? resolved.memory : config.memory !== false,
          parallelTools: config.parallelTools,
          maxToolRounds: resolved?.toolRounds ?? config.toolRounds ?? DEFAULT_TOOL_ROUNDS,   // the number the settings show
          lastMessageChanges: !!outgoingBlock,
          onMcpDebug: ({ phase, detail }) => logWork({
            kind: 'hosted', provider: speaker, model: config.model, tool: 'mcp',
            title: phase === 'tools' ? `Tools sent with this request — ${detail}`
              : phase === 'sent' ? 'MCP servers attached to this request'
              : phase === 'listed' ? 'MCP server reported its tools'
                : phase === 'called' ? `MCP call — ${detail.split('\n')[0]}`
                  : `MCP call failed — ${detail.split('\n')[0]}`,
            detail,
            ok: phase !== 'failed',
          }),
          temperature: resolveTemperature(
            providerOf(speaker),
            diagnosisResolvedRef.current?.model || config.model,
            config.temperature,
          ),
          maxTokens: capFor,
          // v4.7 — already filtered for this provider by mcpForRequest upstream.
          mcpServers,
          webSearch: false, ...hostedToolsOf(dispatchModel),
          reasoningEffort: config.reasoningEffort,
          // v6.7 — local turn identity for transports that keep provider continuation state (Gemini Interactions).
          conversationKey: scope, turnIds: wire.ids, newTurnId: assistantId, newUserText: userMsg.content,
          supportsReasoning: effortFor(providerOf(speaker), diagnosisResolvedRef.current?.model || config.model).levels.length > 0,
          apiBase,
          costPer1M,
          // Tools are offered ONLY when this exact model is verified capable.
          // Roundtable and the chat pages both expose older models on purpose,
          // and an old model handed a tools array either errors or silently
          // ignores the instructions — silent being the worse of the two.
          /* §16 — the image tool travels on the real request, with its
             references. One turn: it is cleared after the send so a later
             message does not silently re-run an edit nobody asked for. */
          imageTool: imageTool ?? undefined,
          imageReferences: imageRefs,
          appTools: [...(supportsTools(config.model)?sourceAuthorityRef.current?.tools??[]:[]), ...chatFileTools, ...codingTools, ...toolsForRequest((diagnosisResolvedRef.current?.model || config.model), apiBase, {
            memory: (diagnosisTurnRef.current ? diagnosisTurnRef.current.policy.memory : config.memory !== false),
            // v5.2.7.4 — so the description can name this model's own file.
            writer: WRITER_NAME[speaker],
          })],
          /* v5.2.3 — the AWAITING route, used by transports with no server-side
             conversation state (Kimi today). xAI and OpenAI keep the reporting
             route via `onToolCall` below, because they can continue a held
             response by id; both end at the same card and the same work log. */
          onClientTool: (name, args) => {
              if(SOURCE_TOOL_NAMES.has(name))return sourceAuthorityRef.current?.run(name,args)??Promise.resolve('LocAI Source not authorized');
              /* v6.1.2 — this conversation's own files answer first; anything
                 else goes to the app-tool bridge exactly as before. */
              const coding = runCodingTool(conversationId, name, args);
              if (coding) return coding;
              const local = runChatFileTool(name, args);
              if (local !== null) return Promise.resolve(local);
              if(!onRunAppTool)return Promise.resolve('App tool not available');
              return runClientTool({
              name, args,
              provider: speaker,
              /* v5.2.7.6 — Kimi's mount passes no `providerLabel`, so her memory
                 writes were stamped "This Provider" while everyone else's said
                 their name. The registry already knows: `WRITER_NAME` is the
                 same table the memory files are named from, so a file and its
                 provenance cannot disagree. */
              providerLabel: providerLabel ?? WRITER_NAME[speaker] ?? 'This provider',
              model: config.model,
              run: onRunAppTool,
              /* v5.2.7.1 — same attachment `runProposal` uses: the image goes on
                 the most recent assistant turn, in `generatedImages` rather than
                 the message text, because a data URI in `content` is replayed as
                 tokens on every later turn (v3.9.6.4). Without this the awaiting
                 route filed pictures to the Gallery and showed nothing in chat,
                 which is why only Grok appeared to render them. */
              onImage: (uri: string) => setMessages(prev => {
                const idx = [...prev].reverse().findIndex(m => m.role === 'assistant');
                if (idx < 0) return prev;
                const at = prev.length - 1 - idx;
                return prev.map((m, i) => i === at
                  ? { ...m, generatedImages: [...(m.generatedImages ?? []), uri] }
                  : m);
              }),
              });
            },
          onResponseId: (id) => { if (id) responseIdRef.current = id; },
          onToolEvent: (ev) => {
            setMessages(prev => prev.map(m => m.id === assistantId
              ? { ...m, toolEvents: [...(m.toolEvents ?? []), ev] }
              : m));
            /* v5.2.3 — hosted tools are billed PER INVOCATION on xAI, on top of
               tokens, and nothing in this app was counting them. This puts the
               figure where it can be seen per call. It is deliberately NOT
               added to the spend ledger in this build: that is a shared money
               path and it moves on its own, with its own blast-radius check. */
            const per = speaker === 'xai' ? (XAI_TOOL_INVOCATION_USD[ev.tool] ?? 0) : 0;
            /* v6.2 — DO NOT add this estimate to the spend ledger here. xAI's
               current `usage.cost_in_usd_ticks` is the authoritative billed
               amount and already includes server-side tool charges. `onDone`
               records that receipt once. Adding the per-tool list-price estimate
               here would double-count the same hosted-tool spend. Keep `per`
               only as an explanatory line-item in the work log. */
            logWork({
              kind: 'hosted', provider: speaker, model: config.model, tool: ev.tool,
              title: per
                ? `${ev.tool.replace(/_/g, ' ')} · ${ev.title} · $${per.toFixed(4)}`
                : `${ev.tool.replace(/_/g, ' ')} · ${ev.title}`,
              detail: ev.code || undefined,
              result: ev.output ? trimResult(ev.output) : undefined,
              ok: true,
            });
          },
          onToolCall: ({ callId, name, argsJson }) => {
            noteToolCall(name);   // v5.3.1 — a call after a Stop is the loudest symptom
            const args = parseToolArgs(argsJson);
            /* ⚠️ v5.2.7 — MEMORY DOES NOT RAISE A CARD, ON EITHER ROUTE.
               `toolBridge` has intercepted `memory` before the approval since
               5.2.2 (rule 8b: sandboxed local state, no spend, no archive, no
               network, fully inspectable). This route never learned that, so
               xAI and GPT asked — and GPT's turn stopped dead waiting for a
               press Ty had no reason to expect. One capability, two routes, the
               second missing the special case: the same fault as the model gate
               and `onSelect`.
               Handled by the same `runClientTool` the other route uses, so the
               policy and the logging live in one place and cannot diverge
               again. The turn continues with the result. */
            /* v5.2.7.3 — register every call against the response that made it,
               so the continuation can wait for all of them (see PendingBatch). */
            const rid = responseIdRef.current || 'pending';
            if (!batchRef.current || batchRef.current.responseId !== rid) {
              batchRef.current = { responseId: rid, calls: [], outputs: new Map(), sealed: false };
            }
            if (!batchRef.current.calls.some(c => c.callId === callId)) {
              batchRef.current.calls.push({ callId, name, args: args ?? {} });
            }

            if (SOURCE_TOOL_NAMES.has(name) && args) { void (async()=>{const output=await sourceAuthorityRef.current?.run(name,args)??'LocAI Source not authorized';await runProposal(callId,args,{callId,name,args,status:'running'} as ToolProposal,output);})();return; }
            if (name === 'apply_patch') { void runProposal(callId, args ?? {}, { callId, name, args: args ?? {}, status: 'running' } as ToolProposal, NO_FILES_TO_EDIT); return; }
            if (name === 'memory' && args) {
              void (async () => {
                const output = await runClientTool({
                  name, args, provider: speaker,
                  providerLabel: providerLabel ?? WRITER_NAME[speaker],
                  model: config.model,
                });
                await runProposal(callId, args, {
                  callId, name, args, status: 'running',
                } as ToolProposal, output);
              })();
              return;
            }
            logWork({
              id: `wl-${callId}`, kind: 'proposal', provider: speaker, model: config.model,
              tool: name, title: `${providerLabel ?? 'The model'} asked to run ${name}`,
              detail: args ? summarise(args) : argsJson.slice(0, 160),
            });
            // A malformed payload is surfaced, never guessed at.
            setProposals(prev => [...prev, {
              callId, name,
              args: args ?? {},
              status: args ? 'proposed' : 'failed',
              error: args ? undefined : 'Could not read the arguments for this action.',
            }]);
          },
        },
        // onChunk
        (delta) => {
          noteDelta(delta.length);   // v5.3.1 — no-op unless a Stop is pending
          setMessages(prev => prev.map(m => {
            if (m.id !== assistantId) return m;
            const content = m.content + delta;
            // v5.2.8 — see `at_len` in workLog.ts: rows record where in the
            // reply they fired so the transcript can print them in order.
            setActiveLen(content.length);
            return { ...m, content };
          }));
        },
        // onSearching
        (searching, tool) => {
          setMessages(prev => prev.map(m =>
            m.id === assistantId
              ? { ...m, isSearching: searching, searchingTool: searching ? (tool || m.searchingTool) : undefined }
              : m
          ));
        },
        // onDone
        ({ inputTokens, outputTokens, cost, estimated, missing, receipt, intermediate }) => {
          const servedTrace=receipt?.economicRequestId?getRequestTrace().find(t=>t.economicRequestId===receipt.economicRequestId&&t.requestedModel&&t.model!==t.requestedModel):undefined;
          const elapsedMs = performance.now() - turnStartedAt;
          /* ⚠️ v5.2.4 — ADD, DO NOT REPLACE. A turn that uses client tools on a
             provider with no server-side state (Kimi, Gemini) recurses: each
             hop is its own request and calls this with its own usage. The
             ledger was already right because `onSpend` is called per hop, but
             the MESSAGE showed the last hop only — so a four-round turn read as
             cheap while the running total climbed, and the two disagreed on
             screen for reasons neither of them explained. */
          setMessages(prev => prev.map(m =>
            m.id === assistantId
              ? {
                ...m, ...(servedTrace?{servedModel:servedTrace.model}:{}),
                /* v5.2.8.2 — keep the pulse alive when this stream ended because
                   tools still need answering. The old always-false is why
                   "Grok is thinking…" died the moment the first tool row landed. */
                isStreaming: !!intermediate || !!(batchRef.current && batchRef.current.calls.length),
                isSearching: false, elapsedMs,
                inputTokens: (m.inputTokens ?? 0) + inputTokens,
                outputTokens: (m.outputTokens ?? 0) + outputTokens,
                cost: (m.cost ?? 0) + cost,
              receipt:combineBillingReceipts([m.receipt,receipt].filter((r):r is import('../utils/requestTrace').UsageReceipt=>!!r)),
                costEstimated: m.costEstimated || estimated,
                usageMissing: (m.usageMissing || missing) && !((m.inputTokens ?? 0) + inputTokens),
              }
              : m
          ));
          onSpend(cost, { taskId: assistantId, taskClass: 'interact-turn', receipt });
          /* ── v5.2.4 · THE CEILING ─────────────────────────────────────────
             A round count is a poor proxy for cost: one round might read a
             200k-token file and the next might be a one-line answer. This is
             the control that actually protects the account, and it is enforced
             HERE because this is the only place that knows what the turn has
             cost so far, including hops a recursion has already made.
             Aborting stops the NEXT hop, not the one in flight: tokens already
             spent are spent, and pretending otherwise would make the ceiling a
             lie in the other direction. */
          // v5.3.0 — the rule moved to `chargeTurn`; this is only the response.
          if (chargeTurn(cost)) {
            abortRef.current?.abort();
            setMessages(prev => prev.map(m => m.id === assistantId
              ? { ...m, content: `${m.content}\n\n_Stopped: this turn reached its $${((diagnosisTurnRef.current?.policy.spendCeilingUsd) || config.turnCeiling || 0).toFixed(2)} ceiling._` }
              : m));
          }
        },
        myAbort.signal,
        // onImage — v3.9.6.4. Kept OFF the message text: a data URI in `content`
        // is replayed as tokens on every later turn and re-regexed on every
        // render, which is what hung the conversation and burned credits.
        (dataUri) => {
          setMessages(prev => prev.map(m =>
            m.id === assistantId
              ? { ...m, generatedImages: [...(m.generatedImages ?? []), dataUri] }
              : m
          ));
          /* v6.6.5.1 §19 — LOCAL CANONICAL LINEAGE, recorded on the real path.
             The Gallery entry below is the asset; this is the RECORD of how the
             image came to exist — prompt, model, action, and which image it was
             edited from. It is written here, in the production `onImage`
             handler, because lineage recorded anywhere else would describe
             turns that did not happen. Provider ids are receipts, not
             authority: this chain stays correct with every one of them gone. */
          if (conversationId) {
            const submitted = submittedImageRef.current;
            const acted = (submitted.tool?.action as string | undefined) ?? 'auto';
            recordImage(conversationId, {
              url: dataUri,
              prompt: text,
              action: acted === 'generate' ? 'generate'
                : acted === 'edit' || submitted.tool?.input_image_mask || submitted.refs.length ? 'edit'
                : 'generate',
              masked: !!submitted.tool?.input_image_mask,
              model: (submitted.tool?.model as string | undefined) ?? config.model,
            });
          }
          // Auto-file into the archive, tagged Chat. Best-effort: a filing
          // failure must never break the conversation that produced it.
          if (onGenerated) {
            void ensureChatCollection().then(collId => {
              onGenerated(buildChatImageEntry(dataUri, {
                provider: apiBase === '/kimi' ? 'kimi' : apiBase ? 'openai' : 'xai',
                model: (submittedImageRef.current.tool?.model as string | undefined) ?? config.model,
                userPrompt: text,
              }, collId));
            }).catch(() => { /* archive unavailable */ });
          }
          /* One turn's settings, spent. A later plain message must not silently
             re-run an edit or re-apply a mask nobody asked for again. */
          setImageTool(null); setImageRefs([]); setImagePartial(null);
        },
        /* §17 — intermediate frames land here and nowhere else. */
        (partialUri, index) => setImagePartial({ url: partialUri, index }),
      );
      /* v5.2.7.4 — the stream is over, so no further tool calls can arrive.
         Seal the batch; if every call already has an output, this sends the
         one complete continuation. See PendingBatch. */
      /* v5.3.1 — a stopped turn does not continue. Sealing is still correct
         (the batch must not outlive its response) but the flush is skipped. */
      noteSettled('resolved');
      {
        const executionIds = getExecutions().filter(ex => ex.taskId === assistantId).map(ex => ex.id);
        if (executionIds.length) bridgeOutcome({ surface: 'interact', executionIds, status: 'succeeded', conversationId: conversationId ?? undefined, taskId: assistantId });
      }
      sealBatch(cid => { if (!stoppedRef.current) void continueAfterBatch(cid, 0); });
    } catch (e) {
      const left = takeInterruptedUsage(e);
      bookInterrupted(assistantId, left);
      noteSettled(
        e instanceof Error && e.name === 'AbortError' ? 'aborted' : 'error',
        e instanceof Error ? e.message : undefined,
      );
      {
        const executionIds = getExecutions().filter(ex => ex.taskId === assistantId).map(ex => ex.id);
        if (executionIds.length) bridgeOutcome({ surface: 'interact', executionIds, status: e instanceof Error && e.name === 'AbortError' ? 'abandoned' : 'failed', conversationId: conversationId ?? undefined, taskId: assistantId, failureClass: e instanceof Error ? e.message.slice(0, 120) : 'unknown' });
      }
      /* v5.2.7.2 — "Cancelled" told Ty nothing. An AbortError reaches here from
         three different places — you pressed stop, the turn hit its dollar
         ceiling, or a hop inside a tool loop aborted — and they need different
         responses from the reader. The signal knows which. */
      const errText = e instanceof Error && e.name !== 'AbortError'
        ? e.message
        : abortRef.current?.signal.aborted
          ? (turnSpendRef.current > 0 && config.turnCeiling && turnSpendRef.current >= config.turnCeiling
            ? `Stopped at the $${config.turnCeiling.toFixed(2)} ceiling for this turn.`
            : 'Cancelled — the request was stopped from this app.')
          : 'The connection closed before the reply finished. Nothing was cancelled here, so '
            + 'this is usually the provider or the network dropping the stream — try again.';
      setImagePartial(null);
      setMessages(prev => prev.map(m =>
        m.id === assistantId
          ? { ...m, isStreaming: false, isSearching: false, content: m.content || `⚠ ${errText}`, failure: structuredConversationFailure(e, e instanceof Error && e.name === 'AbortError' ? { sentToProvider: !!left || !!m.receipt } : {}) }
          : m
      ));
    } finally {
      const workLog = persistedTurnActivity(assistantId);
      if (workLog.length) setMessages(prev => prev.map(m => m.id === assistantId ? { ...m, workLog } : m));
      const more = !!(batchRef.current && batchRef.current.calls.length);
      if (!more) {
        if (conversationId) clearDiagnosisTurn(conversationId);
        diagnosisTurnRef.current = null;
        diagnosisResolvedRef.current = null;
      }
      if (!more) {
        setActiveTurn(undefined);
        setIsStreaming(false);
      }
      /* v5.3.0 — a continuation may already have installed its own controller
         before this finally runs: `sealBatch` fires on the line above the catch
         and `runProposal` reaches its first await synchronously. Clearing
         unconditionally made Stop inert for the hop that had just started. */
      if (abortRef.current === myAbort) abortRef.current = null;
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    // The palette owns the keyboard while open, or Enter sends "/wide" to the
    // model as a message instead of running the command.
    if (slash.open && slash.matches.length > 0) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setSlashIndex(i => (i + 1) % slash.matches.length); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); setSlashIndex(i => (i - 1 + slash.matches.length) % slash.matches.length); return; }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const cmd = slash.matches[Math.min(slashIndex, slash.matches.length - 1)];
        const next = cmd.run(input);
        setInput(next === null ? '' : next);
        return;
      }
      if (e.key === 'Escape') { e.preventDefault(); setInput(''); return; }
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  const isEmpty = messages.length === 0;

  return (
    <div ref={pageHostRef} style={{ display: reading ? 'none' : 'flex', flexDirection: 'column', minHeight: '100%', paddingBottom: 140 }}>

      {/* Empty state */}
      {isEmpty && (
        <div style={{
          flex: 1, display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center',
          color: 'var(--text-dimmer)', paddingBottom: 40, minHeight: 'calc(100vh - 220px)',
        }}>
          <div style={{ fontSize: 32, marginBottom: 12, opacity: 0.4 }}>✦</div>
          <div style={{ fontSize: 18, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--text-dim)', marginBottom: 6 }}>
            {selectedModel.label}
          </div>
          <div style={{ fontSize: 13, color: 'var(--text-dimmer)', textAlign: 'center', maxWidth: 360 }}>
            {selectedModel.description}
          </div>
          {(introTips || onRunAppTool) && (
            <div style={{ marginTop: 30, width: '100%', maxWidth: 560, textAlign: 'left' }}>
              {introTips}

              {/* v4.3.2: the actions and shortcuts this tab has gained. Rendered
                  here rather than added to each mount's introTips so all four
                  chat and code surfaces carry it and none can drift. The copy
                  changes with the selected model, because "ask it to make an
                  image" is bad advice on a model that cannot take tools. */}
              {/* v4.5 — tools, answer shape and the / menu, explained per
                  provider. Above the action tips because it covers what the tab
                  can DO at all; the action tips cover one specific feature. */}
              <ChatTips provider={providerOf(speaker)} />

              {onRunAppTool && (
                <GptTips
                  defaultOpen
                  title={toolsAvailable ? 'New: ask it to do things' : 'Actions and shortcuts'}
                  items={toolsAvailable ? [
                    <>You can now <strong>ask for an action</strong>, not just an answer. Try <em>“save that as a prompt called Neon alley”</em> or <em>“make an image of a rain-slick Tokyo alley”</em>.</>,
                    <><strong>Nothing runs on its own.</strong> The model proposes; a card appears with the details filled in and you press <strong>Run</strong>. Edit anything first — the card is the form.</>,
                    <>Available actions: {APP_TOOLS.map(t => t.title).join(', ')}. Images are generated <strong>here in the conversation</strong> and filed to the gallery — you are not thrown out to another tab.</>,
                    <>Type <strong>/</strong> at the start of the box for shortcuts — framing, detail, clear. Arrow keys to move, Enter to pick, Escape to close.</>,
                  ] : [
                    <>Type <strong>/</strong> at the start of the box for shortcuts — framing, detail, clear. Arrow keys to move, Enter to pick, Escape to close.</>,
                    <><strong>{config.model}</strong> does not support app actions. Switch to a Grok 4 or GPT-5 model in the right panel and you will be able to ask it to save prompts, take notes and set up images for you.</>,
                  ]}
                />
              )}
            </div>
          )}
          {config.webSearch && (
            <div style={{ marginTop: 12, fontSize: 12, color: 'var(--text-dimmer)' }}>
              🌐 Web search enabled — the model will search when relevant
            </div>
          )}
        </div>
      )}

      {/* Messages */}
      {!isEmpty && (
        <div style={{ flex: 1, padding: '8px 4px 24px' }}>
          {/* v4.3.8 — the Roundtable's message treatment, brought to Chat and
              Code. Speaker badge and name sit ABOVE the bubble rather than as a
              floating avatar beside it, the bubble carries the speaker tint on
              a left rule, and the model is named in the header while it is
              answering. Ty asked for these to read as one language; the styling
              is lifted from RoundtableWorkspace rather than re-invented, and
              the tints come from SPEAKER_META so they cannot drift. */}
          {messages.map((msg, mi) => {
            const isLastAssistant = msg.role === 'assistant'
              && !messages.slice(mi + 1).some(x => x.role === 'assistant');
            const turnLive = !!msg.isStreaming || (isLastAssistant && (
              proposals.some(p => p.status === 'proposed' || p.status === 'running')
              || awaiting.length > 0
            ));
            return (
            <div key={msg.id} style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: msg.role === 'user' ? 'flex-end' : 'flex-start',
              marginBottom: 16,
            }}>
              {msg.role === 'assistant' && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
                  <span style={{
                    width: 18, height: 18, borderRadius: 999, fontSize: 9.5, fontWeight: 700,
                    background: speakerMeta.tint, color: '#fff',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    animation: msg.isStreaming ? 'pulse 1.4s ease-in-out infinite' : undefined,
                  }}>{speakerMeta.short}</span>
                  <span style={{ fontSize: 11, fontWeight: 650, color: speakerMeta.tint }}>
                    {providerLabel ?? speakerMeta.label}
                  </span>
                  <span style={{ fontSize: 10.5, color: 'var(--text-dimmer)' }}>
                    {msg.servedModel ?? msg.effectiveModel ?? 'Legacy · model unverified'}{msg.isStreaming ? ' is answering…' : ''}
                  </span>
                </div>
              )}

              <div className={`chat-bubble ${msg.role}`} style={{ maxWidth: '78%' }}>

                {msg.role === 'assistant' && msg.ticketDraftId && msg.ticketDraftId !== 'pending' && msg.ticketDraftId !== 'none' && <span className="locai-receipt" data-ticket-draft={msg.ticketDraftId}>Draft ticket {msg.ticketDraftId} in Work Queue · review before routing</span>}
                {/* Image preview for user messages */}
                {msg.role === 'user' && !!msg.attachments?.length && (
                  <div style={{
                    display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 6,
                    justifyContent: 'flex-end',
                  }}>
                    {msg.attachments.map((a, ai) => (
                      <span
                        key={ai}
                        title={a.state === 'full'
                          ? `${a.name} — sent in full (${a.chars.toLocaleString()} characters)`
                          : a.state === 'truncated'
                            ? `${a.name} — sent, but cut at 20,000 characters of ${a.chars.toLocaleString()}`
                            : `${a.name} — NOT sent; the request was already at its size limit`}
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: 4,
                          fontSize: 10, padding: '2px 7px', borderRadius: 999,
                          border: '1px solid var(--border)',
                          background: a.state === 'omitted'
                            ? 'color-mix(in srgb, #c0392b 10%, transparent)' : 'var(--bg3)',
                          color: a.state === 'full' ? 'var(--text-dim)' : 'var(--text-dimmer)',
                        }}
                      >
                        <span aria-hidden>{a.state === 'omitted' ? '⊘' : a.state === 'truncated' ? '✂' : '📎'}</span>
                        {a.name}
                      </span>
                    ))}
                  </div>
                )}
                {msg.role === 'user' && msg.imageDataUri && (
                  <img
                    src={msg.imageDataUri}
                    alt="attached"
                    style={{
                      maxWidth: 200, maxHeight: 200, borderRadius: 10,
                      display: 'block', marginLeft: 'auto', marginBottom: 6,
                    }}
                  />
                )}

                {/* Message bubble */}
                <div style={{
                  padding: '9px 13px',
                  borderRadius: 12,
                  /* v5.0.5 — OFF `--accent`, ONTO THE ELEVATION LADDER.
                     The user bubble was `--accent-bg` and the assistant bubble
                     mixed a tint into `--bg3`. In the light theme `--accent` is
                     near-black, so "accent background" is a grey slab — and for
                     xAI the speaker tint is deliberately grey too, which made a
                     grey reply sit on a grey question. That is the same trap as
                     the v4.9 aurora and the v5.0.4 nav marker.
                     Both now mix from `--bd-a1` (chromatic, per space) over
                     `--bg2`, which flips with the theme — so the bubbles are
                     light plates on a light theme and dark plates on a dark one,
                     and neither is derived from a state colour. */
                  background: msg.role === 'user'
                    ? 'color-mix(in srgb, var(--bd-a1) 13%, var(--bg2))'
                    : `color-mix(in srgb, ${speakerMeta.tint} 8%, var(--bg2))`,
                  borderLeft: msg.role === 'assistant' ? `2px solid ${speakerMeta.tint}` : 'none',
                  color: 'var(--text)',
                  fontSize: 13.5,
                  lineHeight: 1.6,
                  userSelect: 'text',
                }}>
                  {/* ⚠️ v5.2.7.2 — SILENCE IS NOT THE SAME AS NOTHING HAPPENING.
                      A reasoning model can spend thirty seconds before its first
                      token, and until now the bubble was simply empty — which
                      reads as a hung request, and Ty has sat through several
                      wondering. `isSearching` covers a tool; this covers the
                      gap it does not: streaming, no tool, no text yet.
                      Deliberately plain wording — "thinking" is what the model
                      is billed for and what the effort control calls it, so the
                      indicator uses the same word rather than inventing one. */}
                  {/* ⚠️ v5.3.1 — REMOVED, NOT MOVED. This block printed the
                      rotating word with three dots, and `TurnPulse` below prints
                      the SAME rotating word with the speaker's mark. Both were
                      live in the same instant, which is why Ty's Gemini capture
                      says "Working it through…" twice in one bubble.
                      It was correct when it was written: nothing else covered
                      "streaming, no tool, no text yet". v5.2.8.2 widened
                      TurnPulse to stay live for the whole turn and that case
                      became covered twice. The pulse wins — it carries the
                      speaker's identity and colour, which this never did.
                      Nothing is lost: an empty bubble still shows a signal. */}
                  {/* v5.3.1 — gated on a NAMED tool, not on `isSearching` alone.
                      The fallback used to be `${config.model} is thinking…`,
                      which is the pulse's job and made GPT announce itself twice.
                      What this line is genuinely good at is saying what is
                      happening RIGHT NOW — searching, running code, generating —
                      and that is all it says now. */}
                  {msg.isSearching && msg.searchingTool && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-dim)', marginBottom: msg.content ? 8 : 0 }}>
                      <span style={{ animation: 'spin 1s linear infinite', display: 'inline-block' }}>
                        {msg.searchingTool === 'image_generation' ? '🖼'
                          : msg.searchingTool === 'code_interpreter' ? '</>'
                          : msg.searchingTool === 'x_search' ? '𝕏'
                          : msg.searchingTool === 'web_search' ? '🌐'
                          /* v4.3.8: no tool named yet is NOT a web search. The
                             globe here is why a code run looked like one. */
                          : '✳'}
                      </span>
                      <span style={{ fontSize: 12 }}>
                        {msg.searchingTool === 'image_generation' ? 'Generating an image…'
                          : msg.searchingTool === 'code_interpreter' ? 'Running code…'
                          : msg.searchingTool === 'x_search' ? 'Searching X…'
                          : msg.searchingTool === 'web_search' ? 'Searching the web…'
                          /* Unreachable now that the block requires a named
                             tool — kept as the exhaustive arm so a new tool id
                             renders a spinner rather than an empty row. */
                          : 'Working…'}
                      </span>
                    </div>
                  )}
                  {/* What the hosted tools actually did — collapsed by default,
                      expandable, and never sent back to the model. */}

                  {msg.role === 'assistant' && msg.generatedImages?.map((uri, gi) => (
                    <MediaBlock key={gi} seg={{ type: 'image', url: uri, alt: 'generated image' }}
                      onRemove={() => setMessages(prev => prev.map(x => x.id === msg.id
                        ? { ...x, generatedImages: (x.generatedImages ?? []).filter((_, k) => k !== gi) }
                        : x))} />
                  ))}
                  {msg.role === 'assistant' ? (
                    <InterleavedTurn turn={msg.id} content={msg.content} activity={msg.workLog} evidence={msg.toolEvents} />
                  ) : (
                    <div style={{ whiteSpace: 'pre-wrap' }}>{msg.content}</div>
                  )}
                  {msg.role === 'assistant' && (
                    <TurnPulse speaker={speaker} live={turnLive} label={thinkingLabel} />
                  )}
                  {msg.isStreaming && !msg.content && !msg.isSearching && (
                    <span style={{ opacity: 0.5 }}>▋</span>
                  )}
                  {msg.isStreaming && msg.content && (
                    <span style={{ opacity: 0.5, animation: 'blink 1s step-end infinite' }}>▋</span>
                  )}
                  {msg.role === 'assistant' && !msg.isStreaming && !!msg.content.trim() && onGenerated && (
                    <button
                      onClick={() => {
                        const asked = [...messages].reverse().find(x => x.role === 'user' && x.timestamp < msg.timestamp);
                        onGenerated(buildResponseNoteEntry({
                          provider: speaker,
                          model: msg.servedModel ?? msg.effectiveModel ?? 'unverified',
                          text: msg.content,
                          question: asked?.content,
                          surface: providerLabel ?? speaker,
                        }));
                        setSavedNoteId(msg.id);
                        window.setTimeout(() => setSavedNoteId(null), 1600);
                      }}
                      title="Keep this response in the Gallery"
                      style={{
                        background: 'none', border: 'none', cursor: 'pointer', padding: '2px 0',
                        fontSize: 10.5, color: savedNoteId === msg.id ? 'var(--accent-text)' : 'var(--text-dimmer)',
                        marginTop: 4, marginBottom: 2,
                      }}
                    >{savedNoteId === msg.id ? '✓ Saved to Gallery' : '⌸ Save to Gallery'}</button>
                  )}
                  {/* v6.8.3.1 GEM-01 — tool/search evidence belongs to THIS assistant turn: inside its bubble, never a sibling. */}
                  {msg.researchTarget&&<ResearchTargetPill target={msg.researchTarget} result={msg.role==='assistant'?{text:msg.content,events:msg.toolEvents,provider:msg.responseProvider??speaker,model:msg.effectiveModel??msg.requestedModel,turnId:msg.id,incomplete:!!msg.failure||msg.isStreaming}:undefined}/>}
                  {msg.role === 'assistant' && <ConversationEvidence message={msg} live={msg.isStreaming}/>}
                </div>

                {/* Token usage */}
                                {msg.role === 'assistant' && !msg.receipt && !msg.isStreaming && (msg.cost !== undefined || msg.usageMissing) && (
                  <div style={{ fontSize: 10, color: 'var(--text-dimmer)', marginTop: 5, paddingLeft: 4 }}>
                    {msg.usageMissing
                      ? 'usage not returned'
                      : `${msg.inputTokens?.toLocaleString()} in · ${msg.outputTokens?.toLocaleString()} out`}
                    {msg.elapsedMs ? ` · ${(msg.elapsedMs / 1000).toFixed(1)}s` : ''}
                    {!msg.usageMissing && msg.cost !== undefined && <span title={msg.costEstimated ? undefined : DERIVED_TITLE}>{` · ${msg.costEstimated ? `est. $${msg.cost.toFixed(5)}` : derivedUsd(`$${msg.cost.toFixed(5)}`)}`}</span>}
                  </div>
                )}
                {!!msg.timestamp && (
                  <div style={{ fontSize: 10, color: 'var(--text-dimmer)', marginTop: 3, paddingLeft: 4 }}
                    title={new Date(msg.timestamp).toLocaleString()}>
                    {new Date(msg.timestamp).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </div>
                )}
              </div>
            </div>
          );
          })}

          {/* v4.3.2: actions the model has proposed. They sit at the foot of the
              transcript because they belong to the turn that raised them, and
              nothing here has run — every card waits for a click. */}
          {awaiting.map(a => (
            <ToolProposalCard
              key={a.id}
              proposal={{ callId: a.id, name: a.name, args: a.args, status: 'proposed' }}
              providerLabel={a.providerLabel}
              costHint={imageRunHint(a.args) ?? (a.name === 'generate_image'
                ? `${Number(a.args.count ?? 1)} image${Number(a.args.count ?? 1) === 1 ? '' : 's'} · billed to ${a.providerLabel}`
                : 'no cost')}
              onRun={(args) => settleApproval(a.id, { approved: true, args })}
              onCancel={() => settleApproval(a.id, { approved: false, args: a.args })}
            />
          ))}

          {proposals.filter(p => p.status === 'proposed' || p.status === 'running').map(p => (
            <ToolProposalCard
              key={p.callId}
              proposal={p}
              providerLabel={providerLabel ?? 'this provider'}
              costHint={p.name === 'generate_image'
                ? `${Number(p.args.count ?? 1)} image${Number(p.args.count ?? 1) === 1 ? '' : 's'} · billed to ${providerLabel ?? 'this provider'}`
                : 'no cost'}
              onRun={(args) => { void runProposal(p.callId, args); }}
              onCancel={() => setProposals(prev => prev.filter(x => x.callId !== p.callId))}
            />
          ))}
          <div ref={bottomRef} />
        </div>
      )}

      {slash.open && slash.matches.length > 0 && (
        <div className="slash-palette chat-slash" role="listbox" aria-label="Commands">
          {slash.matches.map((c, i) => (
            <button
              key={c.id}
              role="option"
              aria-selected={i === slashIndex}
              className={`slash-item ${i === slashIndex ? 'on' : ''}`}
              onMouseEnter={() => setSlashIndex(i)}
              onClick={() => { const n = c.run(input); setInput(n === null ? '' : n); }}
            >
              <span className="slash-cmd">/{c.id}</span>
              <span className="slash-label">{c.label}</span>
              <span className="slash-hint">{c.hint}</span>
            </button>
          ))}
        </div>
      )}
      {/* v4.0.3 — fixed floating glass pill (same language as FloatingCommandBar) */}
      <div className="chat-composer-shell floating-command-bar" data-tai-avoid>
        <div className="chat-composer-pill" onMouseDown={focusComposer} style={{ padding: 12 }}>
          {/* §23 — stated, not inferred. A non-streaming adapter otherwise looks
              like a slow one, and the difference matters when deciding whether
              to wait or to cancel. */}
          {!streams && transportNote && (
            <div className="chat-transport-note" title="How this app talks to the provider in this release">
              ◷ {transportNote}
            </div>
          )}
          {imageDataUri && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, padding: '0 8px' }}>
              <img src={imageDataUri} alt="attach" style={{ height: 48, borderRadius: 6, objectFit: 'cover' }} />
              <button className="btn btn-ghost btn-icon" style={{ fontSize: 11 }}
                onClick={() => setImageDataUri('')}>✕ Remove</button>
            </div>
          )}

          {(attachedFiles.length > 0 || attachNote) && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8, padding: '0 8px' }}>
              {attachedFiles.map((f, i) => (
                <span key={i} style={{
                  fontSize: 10.5, borderRadius: 999, padding: '3px 9px',
                  background: 'var(--accent-bg)', color: 'var(--accent-text)',
                  display: 'inline-flex', alignItems: 'center', gap: 6,
                }}>
                  {f.name}
                  <button onClick={() => setAttachedFiles(prev => prev.filter((_, j) => j !== i))}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', padding: 0, fontSize: 10 }}>✕</button>
                </span>
              ))}
              {attachedFiles.length > 0 && (
                <span style={{ fontSize: 10.5, color: 'var(--text-dimmer)' }}>sent with your next message</span>
              )}
              {attachNote && <span style={{ fontSize: 10.5, color: '#b45309' }}>{attachNote}</span>}
            </div>
          )}

          <div
            onDragOver={e => { e.preventDefault(); if (!dropActive) setDropActive(true); }}
            onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropActive(false); }}
            onDrop={e => { e.preventDefault(); setDropActive(false); void takeFiles(e.dataTransfer.files); }}
            style={{
              display: 'flex', alignItems: 'flex-end', gap: 10,
              padding: '4px 8px 8px',
              borderRadius: 14,
              outline: dropActive ? '1px dashed var(--accent)' : 'none',
              background: dropActive ? 'var(--accent-bg)' : 'transparent',
            }}
          >
            {/* §17 — a frame that is still rendering, labelled as one. It is
                never filed to the Gallery and never becomes a lineage parent. */}
            {imagePartial && (
              <div className="conv-image-partial" data-partial={imagePartial.index} aria-live="polite">
                <img src={imagePartial.url} alt={`Image still rendering, preview ${imagePartial.index + 1}`} />
                <span className="hub-fine">Still rendering — preview {imagePartial.index + 1}, not the final image.</span>
              </div>
            )}
            <label style={{ cursor: 'pointer', color: 'var(--text-dimmer)', padding: '6px 2px', flexShrink: 0 }}
              title="Attach text files or a .zip — expanded here in the browser">
              <input type="file" multiple accept={ACCEPT_ATTR} style={{ display: 'none' }}
                onChange={e => { void takeFiles(e.target.files); e.currentTarget.value = ''; }} />
              🗎
            </label>

            {imageIntake.accept && (
              <label style={{ cursor: 'pointer', color: 'var(--text-dimmer)', padding: '6px 2px', flexShrink: 0 }}
                title="Attach image">
                <input type="file" accept="image/*" style={{ display: 'none' }}
                  onChange={e => { const f = e.target.files?.[0]; if (f) handleImageAttach(f); }} />
                📎
              </label>
            )}

            {research.controls}
            <textarea
              ref={textareaRef}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              onPaste={e => {
                /* §8 — paste obeys the same verdict as the paperclip. An
                   unsupported image says so instead of vanishing into a turn
                   that gets billed without it. Text paste is untouched. */
                void imageFromClipboard(e).then(uri => {
                  if (!uri) return;
                  if (!imageIntake.accept) { setAttachNote(imageIntake.message ?? 'This model does not accept images.'); return; }
                  setImageDataUri(uri);
                });
              }}
              placeholder="Send a message… (Shift+Enter for new line)"
              rows={1}
              style={{
                flex: 1,
                background: 'transparent',
                border: 'none',
                outline: 'none',
                resize: 'none',
                fontSize: 13,
                color: 'var(--text)',
                fontFamily: 'var(--font-sans)',
                lineHeight: 1.5,
                padding: '5px 0',
                minHeight: 22,
                maxHeight: 190,   // v4.6.1: matches the autogrow ceiling above
                overflowY: 'auto',
                boxShadow: 'none',
              }}
            />

            {onSavePrompt && input.trim() && !isStreaming && (
              <button
                onClick={() => { onSavePrompt(input.trim()); setJustSaved(true); setTimeout(() => setJustSaved(false), 1400); }}
                title="Save this message to your prompt library"
                style={{
                  background: 'none', border: 'none', cursor: 'pointer',
                  color: justSaved ? 'var(--accent-text)' : 'var(--text-dimmer)', fontSize: 15, padding: '4px 4px',
                  flexShrink: 0, lineHeight: 1,
                }}
              >{justSaved ? '✓' : '🔖'}</button>
            )}

            {isStreaming ? (
              <button
                onClick={() => {
                  /* ⚠️ v5.3.1 — STOP IS ABOUT THE TURN, NOT ABOUT THE SOCKET.
                     This used to call `.abort()` and hope. Aborting is a request
                     to the network; the turn being over is this page's own
                     decision, and making the user wait for the first to
                     acknowledge the second is why a press looked like it did
                     nothing. Stand down here, immediately and unconditionally.
                     Then record what actually happened — see
                     utils/stopDiagnostics.ts for why a report rather than a
                     guess. */
                  const c = abortRef.current;
                  stoppedRef.current = true;
                  c?.abort();
                  beginStop({
                    surface: providerLabel ?? speaker,
                    provider: speaker,
                    model: config.model,
                    apiBase,
                    hop: hopRef.current,
                    hadController: !!c,
                    abortedFlag: !!c?.signal.aborted,
                    signalPassed: signalPassedRef.current,
                  });
                  setIsStreaming(false);
                  setImagePartial(null);
                  setActiveTurn(undefined);
                  setMessages(prev => prev.map(m => (m.isStreaming
                    ? { ...m, isStreaming: false, isSearching: false }
                    : m)));
                  /* Two seconds is long enough for a live stream to betray
                     itself and short enough that the row lands while the user
                     is still looking at the turn they stopped. */
                  window.setTimeout(() => {
                    const report = finishStop();
                    if (!report) return;
                    logWork({
                      kind: 'diagnostic', provider: speaker, model: config.model,
                      tool: 'stop',
                      title: 'Stop did not fully take — diagnostic',
                      detail: 'Expand for the full report, then paste it into the build notes.',
                      result: report,
                      ok: false,
                    });
                  }, 2000);
                }}
                style={{
                  width: 32, height: 32, borderRadius: '50%', border: 'none',
                  background: 'var(--bg3)', color: 'var(--text)', cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 14, flexShrink: 0,
                }}
                title="Stop generating"
              >■</button>
            ) : (
              <button
                onClick={handleSend}
                disabled={(!input.trim() && !imageDataUri) || !imageReady || !filesReady || !sourcesReady || !normalSurfacePriceGate(providerOf(speaker),config.model,'text',speaker==='alibaba'?activeAlibabaProfile()?.region:undefined).ok}
                style={{
                  width: 32, height: 32, borderRadius: '50%', border: 'none',
                  background: (input.trim() || imageDataUri) ? 'var(--accent)' : 'var(--bg3)',
                  color: (input.trim() || imageDataUri) ? 'var(--accent-contrast)' : 'var(--text-dimmer)',
                  cursor: (input.trim() || imageDataUri) ? 'pointer' : 'default',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 16, flexShrink: 0,
                  transition: 'all 0.15s',
                }}
                title="Send (Enter)"
              >↑</button>
            )}
          </div>

          <div className="composer-utility-row" style={{ fontSize: 10, color: 'var(--text-dimmer)', textAlign: 'center', marginTop: 4, padding: '0 8px' }}>
            <span className="composer-utility" data-composer-utility="locai-source"><LocaiSourceControl mode={locaiMode} onChange={setLocaiMode} surface="interact" /></span>
            {imagingExposed.generation && conversationId && (
              <span className="composer-utility" data-composer-utility="image">
                <ConversationImagePanel conversationId={conversationId} exposed={imagingExposed}
                  railOn={!!config.imageGeneration}
                  onConfigure={(tool, refs) => { setImageTool(tool); setImageRefs(refs); }} />
              </span>
            )}
            {/* v4.6 — transcript mode, in the composer footer beside the number
                it changes. Putting the control next to its consequence is the
                whole point; buried in the rail it would be a setting nobody
                connects to the cost. */}
            {/* v4.6.1 — the shelf lives HERE now: same row as the transcript
                toggles, left-justified, below the text. In the action row it
                opened upward into a clipped region and got cut off. It is also
                fed CHAT prompts, not system prompts — those two lists were
                conflated in v4.6. System prompts stay in the settings rail,
                which is where they are managed. */}
            {/* v4.8 — export sits with the transcript controls, because it is
                a question about the transcript. */}
            <DistillButton kind="interact" id={conversationId ?? scope ?? speaker} disabled={!messages.length || isStreaming} now={config.model}
              source={() => ({ kind: 'interact', id: conversationId ?? scope ?? speaker, title: messages.find(m => m.role === 'user')?.content.slice(0, 60) || 'Conversation', messages, by: `${providerLabel ?? speaker} · ${config.model}` })} />
            <ExportButton
              disabled={!messages.length}
              bundle={() => ({
                title: messages.find(m => m.role === 'user')?.content.slice(0, 60) || 'Conversation',
                surface: apiBase === '/kimi' ? 'Kimi chat' : apiBase ? 'GPT chat' : 'xAI chat',
                provider: providerLabel ?? speaker,
                model: config.model,
                systemPrompt: chatSystemFor(speaker, config.systemPrompt),
                messages: messages.map(m => ({...exportMessageFrom(m as unknown as Record<string,unknown>), imageDataUri:m.imageDataUri, attachments:m.attachments})),
              })}
            />
            {!isStreaming && (
              <ComposerPromptShelf
                prompts={chatPrompts}
                /* v5.2.5.1 — the real library when the app provides one, which
                   it does in Studio. Edit, delete, versions and send-to-tab
                   were generative-tab-only because this composer rendered its
                   own list; one capability with two implementations is how the
                   poorer one survives unnoticed. */
                content={shelf}
                /* v5.2.7 — the chip counted `chatPrompts` (starters plus this
                   tab's prompts) while the drawer showed the shared library's
                   scoped list. Two lists, one number, and the number belonged to
                   the list nobody was looking at. `promptCount` comes from the
                   same context as the shelf, so they cannot disagree. */
                count={shelf ? promptCount : chatPrompts.length}
                onLoad={(p) => {
                  setInput(input.trim() ? input.trimEnd() + '\n\n' + p.content : p.content);
                  if (p.schemaDraft && onLoadSchema) onLoadSchema(p.schemaDraft);
                }}
              />
            )}
            <span style={{ display: 'inline-flex', gap: 3, marginRight: 8, marginLeft: 8, verticalAlign: 'middle' }}>
              {([
                ['turn', 'This turn', 'Sends only what you just typed — no memory of the conversation. Cheapest.'],
                ['recent', 'Recent', `Sends the last ${CHAT_HISTORY_WINDOW} messages. The sensible default.`],
                ['full', 'Everything', 'Sends the whole conversation. Most faithful, and the cost climbs every turn.'],
              ] as const).map(([m, label, why]) => (
                <button
                  key={m}
                  onClick={() => setTranscriptMode(m)}
                  title={why}
                  aria-pressed={transcriptMode === m}
                  style={{
                    fontSize: 10, padding: '2px 7px', borderRadius: 999, cursor: 'pointer',
                    border: `1px solid ${transcriptMode === m ? 'var(--accent)' : 'var(--border)'}`,
                    background: transcriptMode === m ? 'var(--accent-bg)' : 'transparent',
                    color: transcriptMode === m ? 'var(--accent-text)' : 'var(--text-dimmer)',
                    fontWeight: transcriptMode === m ? 600 : 400,
                  }}
                >{label}</button>
              ))}
            </span>
            {config.model} · {displayName} can make mistakes — verify important info
            <span style={{ color: 'var(--accent-text)', fontWeight: 600 }}>
              {' · '}{speaker === 'kimi' ? 'roughly ' : '~'}{estimate.tokens.toLocaleString()} tokens this turn
              {estimate.cost !== null ? ` · ~$${estimate.cost.toFixed(4)}` : ''}
            </span>
            {/* v6.1.2 — A ZERO AND AN UNKNOWN ARE NOT THE SAME NUMBER. When no
                published rate matches this model id the app cannot cost the
                turn, and every spend figure downstream — the chip, the lifetime
                total, the ledger, the dollar ceiling — is quietly lower than
                what you are paying. Ty found GPT's all-time frozen this way.
                Say it where the money is displayed, not in a comment. */}
            {costPer1M === null && (
              <span
                style={{ color: 'var(--amber)', fontWeight: 600 }}
                title={`No published rate matches "${config.model}", so this turn is not counted anywhere — not in the chip, the lifetime total or the ledger. Pick an exact model with qualified pricing. Provider actual spend is recorded separately in Billing & reconciliation.`}
              >{' · '}{speaker === 'gemini' && /-latest$/i.test(config.model) ? 'Dynamic alias · exact price unknown until the served model is known' : 'price unqualified — sending blocked'}</span>
            )}
            {speaker === 'kimi' && (
              <span
                title="Counted with GPT's tokenizer, which is the closest one available offline. Moonshot's differs, so treat this as a ballpark. The spend figure in the top bar comes from Moonshot itself and is exact."
                style={{ color: 'var(--text-dimmer)' }}
              >{' '}(estimated with a different tokenizer)</span>
            )}
            {estimate.imagesOnWire > 0 && (
              <span>{' · '}{estimate.imagesOnWire} image{estimate.imagesOnWire === 1 ? '' : 's'} attached</span>
            )}
            {/* Nothing is trimmed silently — 4.3. */}
            {(estimate.droppedMessages > 0 || estimate.droppedImages > 0) && (
              <span title={`History is windowed to the last ${CHAT_HISTORY_WINDOW} messages and images replay for the last ${IMAGE_REPLAY_TURNS} attachments. Older turns stay in this transcript; they are just not re-sent.`}>
                {' · '}
                {estimate.droppedMessages > 0 ? `${estimate.droppedMessages} older msg${estimate.droppedMessages === 1 ? '' : 's'} not re-sent` : ''}
                {estimate.droppedMessages > 0 && estimate.droppedImages > 0 ? ', ' : ''}
                {estimate.droppedImages > 0 ? `${estimate.droppedImages} older image${estimate.droppedImages === 1 ? '' : 's'} not re-sent` : ''}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
