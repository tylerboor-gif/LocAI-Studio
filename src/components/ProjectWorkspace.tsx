import {useResearchComposer} from '../hooks/useResearchComposer';
import { derivedUsd, DERIVED_TITLE } from '../utils/costBasis';
import {ResearchTargetPill} from './ResearchTargetPill';
import type {QualificationInsertion} from "./QualificationDraftPanel";
import { LabDraftNotice } from './LabDraftNotice';
import type { WorkspaceNavigationRequest } from '../utils/testLab/commands';
import {useScopedError} from '../utils/scopedError';
import { publishWorkspaceNavigation } from '../utils/workspaceNavigation';
import { WorkspaceParentNav } from './WorkspaceParentNav';
import { ConversationEvidence } from './ConversationEvidence';
import { combineBillingReceipts } from '../utils/billingReceipt';
import type { MemorySourceRef } from '../utils/memorySourceRefs';
import { createLocaiSourceAuthority, SOURCE_TOOL_NAMES } from '../utils/locaiSourceAuthority';
import { fileBytes } from '../utils/executionFiles';
import { executionInputs, pinExecutionOutputs, mergeExecutionOutputs, executionArtifactReferences } from '../utils/executionImport';
import { ExecutionControl } from './ExecutionControl';
import { useSyncExternalStore as useAvailabilityStore } from 'react';
import { isExplicitTicketRequest, LOCAI_TICKET_INSTRUCTION } from '../utils/handoffEnvelope';
import { maybeCreateDraftFromReply } from '../utils/workHandoff';
import { setTurnSourceRefs, projectMemoryRoot } from '../utils/memoryTool';
import { buildLocaiSourceContext, prepareLocaiDigest } from '../utils/locaiSourceContext';
import { LocaiSourceControl } from './LocaiSourceControl';
import { SelfBuildFreeze } from './SelfBuildFreeze';
import { modelConnectionIssue, subscribeAvailability, getAvailabilityRevision } from '../utils/connectionAvailability';
import { setPreviewScope } from '../utils/preview';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildTranscriptEntry } from '../utils/chatArchive';
import { createPortal } from 'react-dom';
import { temperatureFor, thinkingFor } from '../utils/modelCapabilities';
import { resolveProductionRequest } from '../utils/modelContract';
import { effortLevelsFor } from '../utils/railFor';
import type { Effort } from '../utils/modelCapabilities';
import {
  newProject, newChat, extractFiles,
  identityLine,
  windowMessages, stripToolMarkupForWire, hasToolArtifacts,
  MAX_PROJECTS_PER_PROVIDER, MAX_CHATS_PER_PROJECT, ACCEPT_ATTR,
  READ_FILE_CAP, PER_FILE_CHAR_BUDGET, TOTAL_FILE_CHAR_BUDGET, HISTORY_MESSAGE_WINDOW,
  type ChatProject, type ProjectChat, type ProviderId, type ProjectFile,
  applyFileWrite, applyV4A,
} from '../utils/projectChat';
import {
  PROVIDER_LABEL as PROJECT_PROVIDER_LABEL, messageProvider,
  addProjectSpend, projectSpendBreakdown, withSourceAccess, withNewSources, removeSource,
  buildProjectSystemPrompt, runProjectSourceTool, liveSourceHashes, buildConversationIndex,
  readProjectChat, READ_PROJECT_CHAT_TOOL, siblingChats, describeProjectContext, addArtifactRef,
  type SourceAccess,
} from '../utils/projectModel';
import { ProjectHome, ProjectSpendChip, ProjectContextInspector } from './ProjectPanels';
import { providerSelectable } from '../utils/rosters';
import type { ProviderConnection } from '../utils/providerConnections';
import { providerIdForSpeaker } from '../utils/providerNames';
import { logWork, persistedTurnActivity } from '../utils/workLog';
import { encode } from 'gpt-tokenizer';
import { imageFromClipboard, MediaBlock } from './ChatMedia';
import { MessageContent } from './MessageContent';
import { InterleavedTurn, TurnPulse } from './TurnBody';
import { setActiveTurn, setActiveLen } from '../utils/workLog';
import { FileContextPanel } from './FileContextPanel';
import { ToolsSection, AppToolsSection } from './ChatConfigPanel';
import { SchemaBuilder } from './SchemaBuilder';
import type { ProviderKey } from '../types';
import { BUILDER_TOOLS } from '../utils/roundtable';
import { useAutoGrow } from '../hooks/useAutoGrow';
import { exportMessageFrom, isLegacyToolTranscript } from '../utils/conversationExport';
import { ExportButton } from './ExportButton';
import { toolsForRequest, projectWriteTools, WRITE_TOOL_NAMES } from '../utils/appTools';
import { useSharedProjects, ensureProjectsLoaded, getProjects } from '../utils/projectStore';
import type { ProducedFile } from '../types';
import { FileCard } from './FileCard';
import { runClientTool } from '../utils/toolBridge';
import { approvalScopeFor, providerName, registryKeyFor } from '../utils/providerNames';
import { SPACE_TINT } from '../spaces';
import { ApprovalHost } from './ApprovalHost';
import { snapToolFlags } from '../utils/railFor';
import { takeInterruptedUsage } from '../utils/inferenceBroker';
import { usageSpendTruth } from '../utils/hubSpendTruth';
import { DEFAULT_TOOL_ROUNDS, type ToolId } from '../utils/toolCapabilities';
import { TurnBudgetSection } from './TurnBudgetSection';
import { WorkLogPanel } from './WorkLogPanel';
import { ConversationFailureView, structuredConversationFailure } from './ConversationFailure';
import { usePublishTips } from './TipsSlot';
import { ChatTips } from './ChatTips';
import { cancelApprovalsFor } from '../utils/toolApproval';
import { removeProjectSourceAssets } from '../utils/documentSources';
import { HandoffBanner, type LinkedTickets } from './HandoffBanner';
import { attachReplyAsDiagnosis, subscribeHandoffs, takePendingHandoff, type WorkHandoffRequest } from '../utils/workHandoff';
import { publishAppContext } from '../utils/appContext';
import { bridgeOutcome } from '../utils/outcomeBridge';
import { getExecutions } from '../utils/telemetry';
import { noteSupplied } from '../utils/knowing/modelSaw';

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


// ── Project workspace (v3.7) ─────────────────────────────────────────────────
// One chassis, three providers. Nothing in here is provider-aware: the caller
// passes an accent, a model list and a send adapter, exactly as CloudImageStudio
// takes option pills and an adapter. Forge and unComfy deliberately have no
// project tab — they are image backends with no chat surface.
//
// Layout: chat rail on the left (projects, then that project's chats), the chat
// itself in the middle, and a three-tab side pane on the right for Files, the
// project Instruction, and Notes. The rail lives INSIDE the page rather than
// hijacking the global prompts sidebar — a project's chat list is scoped to one
// provider and one route, and putting it in a shared global surface would leak
// it into every other tab.

/** v4.8 — the read half of BUILDER_TOOLS. Imported rather than redeclared so a
 *  change to the schema reaches both surfaces. */
const PROJECT_READ_TOOLS = BUILDER_TOOLS.filter(t => t.name !== 'write_file');
/** v5.3.1 — the names that belong to the PROJECT rather than to the app, so one
 *  incoming call can be routed to the right handler. Derived, not retyped. */
/* v6.5.1.1 — no surface-owned universal output cap. */

/** v5.3.2.2 — the model a project opens on, by name. See the note at the
 *  effect below for why a positional default is not one. */
const PROJECT_DEFAULT_MODEL: Record<string, string> = {
  xai: 'grok-4.6',
  gpt: 'gpt-5.6-terra',
  gemini: 'gemini-3.8-flash',
  kimi: 'kimi-k3',
  claude: 'claude-sonnet-5',
};

/** v5.3.2.1 — Gemini persists two tool flags under its own names; the same map
 *  the Gemini rail uses, so snapping never rewrites what is already in storage. */
const GEMINI_PERSISTED_KEYS = { webSearch: 'googleSearch', codeInterpreter: 'codeExecution' } as const;

const PROJECT_TOOL_NAMES: ReadonlySet<string> = new Set<string>(PROJECT_READ_TOOLS.map(t => t.name));
/** Proxy prefix per project provider — `toolsForRequest` needs it to ask whether
 *  the provider takes custom functions before offering any. */
const PROJECT_PROXY_BASE: Record<string, string> = {
  xai: '', gpt: '/openai', gemini: '/gemini', kimi: '/kimi', anthropic: '/anthropic', claude: '/anthropic',
};

export interface SendArgs {
  attachmentSearch?: boolean; attachmentFileIds?: string; vectorStoreIds?: string; mapsGrounding?: boolean;
  toolSearch?: boolean; computerUse?: boolean;
  execution?: import('../utils/executionBinding').ExecutionBinding;
  /** v6.7 — stable local conversation + turn identity for Gemini continuation (see utils/geminiTurn.TurnIdentity). */
  identity?: import('../utils/geminiTurn').TurnIdentity;
  model: string;
  system: string;
  /** v5.0.6 — the Projects rail had Model and Tools and nothing else, while
   *  the sender hardcoded `temperature: apiBase ? 1 : 0.7` and
   *  `maxTokens: 4096`. Optional so an older caller is unchanged; the sender
   *  falls back to exactly what it used to hardcode. */
  temperature?: number;
  maxTokens?: number;
  /** v6.8.8.13 s2 (C3): the contract chose `maxTokens`, not the owner; under a strict ceiling it may shrink to fit. */
  capIsDefault?: boolean;
  /** Content is a string, or an OpenAI-style parts array when a turn carries an
   *  image. Every provider behind makeOpenAiCompatSender accepts both. */
  messages: Array<{
    role: 'user' | 'assistant';
    content: string | Array<{ type: string; text?: string; image_url?: { url: string } }>;
  }>;
  onChunk: (delta: string) => void;
  signal: AbortSignal;
  /** v4.8 — list_files / read_file over this project's own files. Present
   *  whenever the project has files, because index mode (projectChat
   *  AUTO_INDEX_THRESHOLD) sends a LIST above 20 files and read_file is then
   *  the only route to a body. */
  fileTools?: Array<{ name: string; description: string; parameters: unknown }>;
  onFileTool?: (name: string, args: Record<string, unknown>) => Promise<string>;
  /** v4.3.4.1: dedicated sink for hosted image-tool bytes — never into onChunk. */
  /** v6.7.9.2 §10 (CP-04) — provider-native tool / search / code / grounding events, normalized as the shared
   *  ChatToolEvent. Collected per turn, persisted on the message, rendered by ToolDisclosure, kept on reload/export. */
  onToolEvent?: (event: import('../types').ChatToolEvent) => void;
  onImage?: (dataUri: string) => void;
  /**
   * ⚠️ v5.3.2.2 — REASONING EFFORT AND THINKING, WHICH PROJECTS NEVER SENT.
   * The rail resolved temperature per model and nothing else, so a project on a
   * reasoning model ran at whatever the transport defaulted to and the user had
   * no control and no readout. Added to the contract FIRST: a rail control whose
   * value the sender does not read is the lying control this project has removed
   * three times.
   */
  reasoningEffort?: Effort;
  thinkingMode?: 'adaptive' | 'off';
  /** v5.5.0.1 — the rail's spend ceiling and tool-round budget for this turn. */
  turnCeiling?: number;
  toolRounds?: number;
  /** v6.2 — stable parent id and explainable project context for every child request. */
  actionId?: string;
  traceContext?: Array<{ source: string; chars?: number; messages?: number; items?: number; note?: string }>;
  /** v4.3.5: usage from the provider — projects meter spend like Chat. */
  onUsage?: (u: { inputTokens: number; outputTokens: number; cost: number; receipt?: import('../utils/requestTrace').UsageReceipt }) => void;
  /** v4.3.4: provider-native tools — same flags Chat/Code pass to sendChatMessage. */
  webSearch?: boolean;
  webSearchPro?: boolean;
  /** v4.7 — reached Projects with the shared registry. */
  fileSearch?: boolean;
  urlContext?: boolean;
  xSearch?: boolean;
  codeInterpreter?: boolean;
  imageGeneration?: boolean;
  googleSearch?: boolean;
  codeExecution?: boolean;
  /* v6.8.8.13 s2 (Gate B): the rest of the registry's switches. The workspace has spread them all since v5.5.0.2; the senders
     read them through modelRequestOptions.ts `hostedToolOptions`, never by a list of their own. */
  browserUse?: boolean; applyPatch?: boolean; hostedShell?: boolean; skills?: boolean; skillIds?: string; fileSearchStore?: string;
}

interface Props {
  qualificationInsertion?:QualificationInsertion|null;
  onQualificationInserted?:(error?:string)=>void;
  labNavigation?: WorkspaceNavigationRequest | null;
  onLabNavigationConsumed?: () => void;
  provider: ProviderId;
  /**
   * ⚠️ v5.3.1 — RUNS AN APPROVED APP TOOL. Projects had NO tool path at all —
   * no memory, no images, no notes, on any provider — while the chat tab of the
   * same space had all three. The transport was never the obstacle: this surface
   * already carries custom functions for `read_file`. What was missing was a
   * place to answer an approval, which `ApprovalHost` now provides.
   */
  onRunAppTool?: (name: string, args: Record<string, unknown>, onImage?: (uri: string) => void) => Promise<string>;
  /**
   * ⚠️ v5.3.2.2 — THIS SPACE'S OWN PRESETS, NOT ONE SET FOR EVERY PROJECT.
   * Each provider ships its own preloaded system prompts and Projects had none,
   * so a prompt available in two clicks on Chat had to be retyped here. Passed
   * in rather than resolved inside: there is no single right set, and the space
   * that mounts this is the thing that knows which one is its own.
   */
  presets?: Array<{ label: string; prompt: string }>;
  accent: string;
  models: Array<{ id: string; label: string }>;
  onSend: (args: SendArgs) => Promise<void>;
  /** Shown when the provider has no key configured yet */
  notReady?: string;
  /** v4.3.4.2: mount node in the app slide-out Settings rail. Model + tools
   *  portal here so Projects match Chat/Code (settings not buried in a tab). */
  settingsRailEl?: HTMLElement | null;
  /**
   * v5.1.6 (D2) — hand this project to a new Roundtable.
   *
   * Optional: a host that has no roundtable simply does not pass it and the
   * button renders disabled with its reason, rather than existing and failing.
   */
  /** v6.1.1 — a project turn's cost, to the space that owns the key. Without
   *  this, project spend reached the per-project chip and NOTHING else: not the
   *  provider's lifetime total, not the topbar chip, not the ledger. Ty found
   *  three numbers disagreeing on GPT and all three were honest about different
   *  things. This makes them one fact with three views. */
  onSpend?: (usd: number, opts?: { ledger?: boolean; projectId?: string; model?: string; taskId?: string; taskClass?: string; receipt?: import('../utils/requestTrace').UsageReceipt }) => void;
  onExportToRoundtable?: (payload: { name: string; files: ProjectFile[]; seed: string; projectId?: string }) => void;
  /** v6.1 — seed a Hub job from this chat: the project is shared, so only the goal travels. */
  onSendToHub?: (seed: { name: string; goal: string; projectId: string }) => void;
  /* ── v6.1.2 — ONE PROJECTS SURFACE, MANY MODELS ────────────────────────────
     When the host passes these, this workspace stops belonging to a provider:
     the picker chooses which key pays, and opening a chat another model started
     switches to that model rather than refusing to continue it. Without them
     the component behaves exactly as before (a provider space's Projects tab),
     so any host that mounts it the old way is unchanged. */
  providerChoices?: Array<{ id: ProviderId; label: string; accent: string; ready: boolean }>;
  /** Canonical connection/eligibility records from App. Never reconstruct keys locally. */
  connections?: ProviderConnection[];
  onProviderChange?: (id: ProviderId) => void;
  /** v5.1.8 — files this chat's transcript into the archive. */
  onGenerated?: (entry: import('../types').HistoryEntry) => void;
  /**
   * v5.1.9 — Projects stay mounted (keep-alive). The rail host is a singleton
   * (C3), so only the visible workspace may portal into it. Being mounted is
   * not being visible.
   */
  active?: boolean;
}


export function ProjectWorkspace({ provider, accent, models, onSend, onRunAppTool, presets, notReady, settingsRailEl, onExportToRoundtable, onSendToHub, onGenerated, onSpend, providerChoices, connections = [], onProviderChange, active = true, labNavigation, onLabNavigationConsumed, qualificationInsertion, onQualificationInserted }: Props) {
  /* v6.0 — ONE store for every provider (utils/projectStore.ts). This
     workspace no longer owns a copy; it subscribes and writes through the one
     setter. `loaded` is the store's flag, so the first render after a slow IDB
     open cannot flush an empty list over real data. */
  useAvailabilityStore(subscribeAvailability, getAvailabilityRevision, getAvailabilityRevision);
  const [projects, setProjects, loaded] = useSharedProjects();
  // v4.7 — the workspace speaks 'xai' | 'gpt' | 'gemini' | 'kimi'; the tool
  // registry speaks 'openai' where the workspace says 'gpt'. One translation,
  // here, rather than a conditional at every consumer.
  // v5.3.2.2 — one conversion, in providerNames. See registryKeyFor.
  const registryProvider: ProviderKey = registryKeyFor(provider);

  /**
   * v4.8 — read-only file access for Projects chats.
   *
   * Deliberately NO write_file here. The Roundtable has a builder role that
   * decides who may write and a log that makes it reviewable; a Projects chat
   * has neither, and a model quietly rewriting an uploaded document with no
   * record is not a thing to add casually. Reading is the half that index mode
   * requires.
   */
  const runProjectFileTool = useCallback(async (
    projectId: string,
    name: string,
    args: Record<string, unknown>,
  ): Promise<string> => {
    /* v6.4 (E) — one handler, in projectModel, for what a model may list and read:
       Available and Pinned sources are readable; Excluded ones are neither listed
       nor readable. Read from the store, not a render-time copy, so a source the
       builder wrote earlier in this same turn is visible. */
    const proj = getProjects().find(p => p.id === projectId);
    // v6.4.7 (§5) — awaited: search_sources now consults the prepared index.
    return proj ? await runProjectSourceTool(proj, name, args) : 'This project is no longer available.';
  }, []);

  const [activeProjectId, setActiveProjectId] = useState('');
  const [activeChatId, setActiveChatId] = useState('');
  useEffect(() => { const claim = () => { if (active) setPreviewScope(`projects:${activeProjectId}`); }; claim(); window.addEventListener('locai-preview-rescope', claim); return () => window.removeEventListener('locai-preview-rescope', claim); }, [active, activeProjectId]);
  const [pane, setPane] = useState<'files' | 'instruction' | 'notes'>('files');
  /* v6.4 (I) — the Project is the object: Home sits above its conversations. */
  const [view, setView] = useState<'home' | 'chat'>('chat');
  const [spendOpen, setSpendOpen] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);
  const [input, setInput] = useState('');
  const labHome = useRef(false);
  const labConsumed = useRef('');
  const [labDraft, setLabDraft] = useState<string | null>(null);
  // v3.9.6: an image pasted into the composer, attached to the next message.
  const [pendingImage, setPendingImage] = useState('');
  // v4.8 — shared autogrow, same as every other composer.
  const composerRef = useRef<HTMLTextAreaElement>(null);
  useAutoGrow(composerRef, input, 200);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useScopedError(`${activeProjectId}:${activeChatId}`);
  const currentErrorScope = useRef('');
  currentErrorScope.current = `${activeProjectId}:${activeChatId}`;
  const [deliveryRetry, setDeliveryRetry] = useState<(() => Promise<void>) | null>(null);
  useEffect(() => { setDeliveryRetry(null); }, [activeProjectId, activeChatId]);
  const deliveryWarning = (scope: string, warning: string, retry: () => Promise<void>) => {
    if (scope !== currentErrorScope.current) return;
    setError(warning); setDeliveryRetry(() => retry);
  };
  const [rejected, setRejected] = useState<Array<{ name: string; reason: string }>>([]);
  const [model, setModel] = useState('');
  const [streaming, setStreaming] = useState('');
  /* ⚠️ v5.5.0 — THIS WAS DECLARED AND NEVER SET.
     `InterleavedTurn turn={liveTurn}` places work-log rows — tool calls, round
     markers, line breaks — inside the streaming text by matching the turn they
     were logged against. `liveTurn` was always '' so nothing ever matched, and
     the live reply rendered as one undifferentiated block.
     It showed up as "Claude dumps his answer all at once" because Claude does
     its tool work first and writes once at the end, so it had the least text to
     hide the missing structure behind. Every provider was affected; Claude just
     made it obvious. Set at turn start, cleared when the turn commits. */
  const [liveTurn, setLiveTurn] = useState('');
  const [streamingImages, setStreamingImages] = useState<string[]>([]);
  // v5.0.7 — `lastUsage` (one header line of truth for the whole transcript)
  // is gone; the figures live on each message now.
  /* v5.0.6 — the rail carried Model and Tools and nothing else, while the
   * sender hardcoded temperature and a 4,096-token cap. Session state rather
   * than per-project persistence: persisting these touches the saved project
   * schema, which is its own build (C6.4 — do not extend the spine casually).
   * Pages are keep-alive, so they survive navigation within a session. */
  /* v5.0.7 — HISTORY SCOPE, the control this composer was missing.
   * Chat and Roundtable both let you choose how much conversation rides on a
   * turn; Projects silently sent a fixed window and told you about it in a
   * 10px line at the top of the page. One state, and — deliberately — ONE
   * slicing function below feeds BOTH the wire and the readout, so what the
   * row claims and what the request carries cannot drift apart (C10: two
   * sources for one decision is how every lying control in this app started). */
  const [tMode, setTMode] = useState<'turn' | 'recent' | 'full'>('recent');
  const [temperature, setTemperature] = useState(0.7);
  const [effort, setEffort] = useState<Effort>('medium');
  /** v5.5.0.1 — restored; see the rail. Sent with the turn so the limit the user
   *  sees is the limit the sender enforces. */
  const [turnCeiling, setTurnCeiling] = useState(0);   // v6.0 — 0 = no ceiling, like Chat (was 1.00 here only)
  const [toolRounds, setToolRounds] = useState(DEFAULT_TOOL_ROUNDS);
  const [thinkingMode, setThinkingMode] = useState<'adaptive' | 'off'>('adaptive');
  /* ⚠️ v5.3.2.1 — PROJECTS IS A LONG-FORM SURFACE AND SHIPPED WITH A SHORT CAP.
     4,096 was the chat default carried over. Ty asked Claude to read eight
     project documents and the turn ended mid-answer with nothing to say why —
     a reasoning model counts its thinking against this budget, so a cap that is
     fine for a chat reply is spent before a long answer starts.
     The DOLLAR ceiling is the bound that matters and it holds on every hop since
     v5.3.0. This one now opens at the model's own maximum, so it stops being a
     trap you have to know about. Same change in the Roundtable, for the same
     reason. */
  // v5.3.2.2 — no longer user-adjustable; see the rail note.
  const productionRequest = resolveProductionRequest(registryProvider, model, { temperature, effort, thinkingMode }, 'projects');
  const maxTokens = productionRequest.maxTokens;

  /* v5.3.2.1 — Projects publishes its tips too. `usePublishTips` was wired into
     ChatPage alone in v5.3.1, so the pill appeared on Chat and Code and nowhere
     else — and Projects is the surface where a new user is most likely to need
     the guidance, because it has files, instructions and a tool surface at once. */
  /* v5.4.1 — memoised. Fresh JSX here is what drove the publish loop above;
     the hook now guards against it too, but a caller should not rely on that. */
  const projectTips = useMemo(
    () => <ChatTips provider={registryProvider} />,
    [registryProvider],
  );
  usePublishTips(`project:${provider}`, projectTips, active);

  /* ⚠️ v5.3.2.1 — PROJECTS SNAPS ITS TOOLS ON A MODEL CHANGE, LIKE EVERY RAIL.
     The v5.2.8.2 snapping work landed in `ChatConfigPanel` and Projects builds
     its own rail, so a project saved with Computer use on a 5.6 model kept it
     when the model was switched to one that cannot host it — a persisted illegal
     pair, which is precisely what `snapToolFlags` exists to clear. Gemini's
     renamed keys go through the same `keyMap` the Gemini rail uses, so nothing
     in storage is rewritten. */
  useEffect(() => {
    const proj = projects.find(p => p.id === activeProjectId);
    if (!proj || !model) return;
    const flags = (proj.tools ?? {}) as Record<string, boolean | undefined>;
    const next = snapToolFlags(registryProvider, model, flags, GEMINI_PERSISTED_KEYS);
    if (next !== flags) patchProject(proj.id, { tools: next as Record<string, boolean> });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, registryProvider]);
  useEffect(() => {
    const levels = effortLevelsFor(registryProvider, model);
    if (!levels.length || levels.includes(effort)) return;
    setEffort(levels.includes('high') ? 'high' : levels[0]);
  }, [effort, model, registryProvider]);
  const [newName, setNewName] = useState('');
  const [newChatName, setNewChatName] = useState('');
  /** v5.5.0.1 — confirm-once for deleting a whole project. */
  // v3.8.1 B4: drag-and-drop onto the Files pane, not just the upload button.
  const fileRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  /* v5.3.2.1 — the same treatment Chat got in v5.3.1. Stop is about the TURN,
     not about the socket: abort the request, then stand the page down here
     rather than waiting for the network to agree. `stoppedRef` also cancels any
     approval still waiting, because a card nobody will answer is the other half
     of a hung turn. */
  const stoppedRef = useRef(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const columnRef = useRef<HTMLDivElement>(null);
  const approvalRowRef = useRef<HTMLDivElement>(null);
  // v6.0 — card height → transcript padding, composer height → card offset.
  useEffect(() => {
    const col = columnRef.current, row = approvalRowRef.current;
    if (!col || !row) return;
    const composer = col.querySelector('.chat-composer-shell--inline') as HTMLElement | null;
    const apply = () => {
      col.style.setProperty('--pw-card-h', `${row.offsetHeight}px`);
      col.style.setProperty('--pw-composer-h', `${composer?.offsetHeight ?? 64}px`);
    };
    const ro = new ResizeObserver(apply);
    ro.observe(row); if (composer) ro.observe(composer);
    apply();
    return () => ro.disconnect();
  }, [loaded, activeProjectId, view]);

  useEffect(() => {
    void ensureProjectsLoaded();
  }, []);
  // First project / first OWN chat once the shared list is in.
  useEffect(() => {
    if (!loaded || activeProjectId || !projects.length || labHome.current) return;
    const newest = [...projects].sort((a, b) => b.createdAt - a.createdAt)[0];
    setActiveProjectId(newest.id);
    const remembered = newest.chats.find(c => c.id === newest.lastActiveChatId);
    // Display order is creation order, but resume the conversation used most
    // recently when a legacy project has no valid remembered id.
    const own = remembered ?? [...newest.chats].sort((a, b) => b.updatedAt - a.updatedAt)[0];
    setActiveChatId(own?.id ?? '');
    setView('chat');
  }, [loaded, projects, activeProjectId, provider]);

  useEffect(() => {
    /* ⚠️ v5.3.2.2 — A NAMED DEFAULT, NOT A POSITIONAL ONE.
       This took `models[0].id`. v5.3.2 put `gpt-6-astra` first in the GPT order,
       so GPT Projects silently defaulted to a model the key cannot call — which
       is why its rail offered Tool search, Hosted shell and Skills while Chat
       and Code did not, and why a send would have failed. A default that changes
       whenever someone reorders a menu is not a default.
       Falls back to first-available only when the named one is not on this key. */
    /* v6.1.2 — the arm can change under this surface now (one Projects space,
       a picker for who answers), and a model id from the previous provider is
       not merely wrong, it is a 404 on send. So: pick a default when there is
       none AND when the held id is not in this arm's catalog. */
    if (models.length && (!model || !models.some(m => m.id === model))) {
      const want = PROJECT_DEFAULT_MODEL[provider];
      const named = want && models.find(m => m.id === want);
      setModel(named ? named.id : models[0].id);
    }
  }, [models, model, provider]);

  // Persist on every change once the initial load has happened — writing before
  // that would flush an empty array over real data on a slow IDB open.

  const project = projects.find(p => p.id === activeProjectId) ?? null;
  const chat = project?.chats.find(c => c.id === activeChatId) ?? null;
  const research=useResearchComposer({scope:`projects:${project?.id??'none'}:${chat?.id??'none'}`,surface:'projects',input,setInput,request:qualificationInsertion,onConsumed:onQualificationInserted,active:active&&loaded,available:!!project&&!!chat&&!busy});

  useEffect(() => { if (active) publishAppContext({ projectId: activeProjectId || undefined, provider }); }, [active, activeProjectId, provider]);

  /* ── v6.6.3 §9 — a routed ticket opens a NEW conversation in the chosen
     Project with the draft in the composer. Nothing is sent; an unsent draft
     is never replaced silently. */
  const [handoffPending, setHandoffPending] = useState<string | null>(null);
  useEffect(() => {
    if (!active || !loaded || !labNavigation || labConsumed.current === labNavigation.id) return;
    labConsumed.current = labNavigation.id;
    if (!labNavigation.entityId) {
      labHome.current = true;
      setActiveProjectId(''); setActiveChatId(''); setView('home');
    } else {
      const target = projects.find(p => p.id === labNavigation.entityId);
      const child = target?.chats.find(c => c.id === target.lastActiveChatId) ?? target?.chats[0];
      if (!target || !child) { setError('Test Lab destination is no longer available. Return to the Lab and refresh names.'); }
      else {
        labHome.current = false;
        setActiveProjectId(target.id); setActiveChatId(child.id); setView('chat');
        if (labNavigation.prompt) {
          if (input.trim()) setLabDraft(labNavigation.prompt);
          else { setInput(labNavigation.prompt); setLabDraft(null); }
        }
      }
    }
    onLabNavigationConsumed?.();
  }, [active, loaded, labNavigation, onLabNavigationConsumed, projects, input, setError]);

  const [handoffLinks, setHandoffLinks] = useState<Record<string, LinkedTickets>>({});
  const applyHandoff = useCallback((req: WorkHandoffRequest) => {
    const target = projects.find(p => p.id === req.destinationId);
    if (!target) return;
    const c = { ...newChat(`Ticket: ${req.tickets[0]?.title ?? 'work'}`.slice(0, 60)), originProvider: provider, ticketIds: req.ticketIds };
    patchProject(target.id, { chats: [...target.chats, c], lastActiveChatId: c.id });
    setActiveProjectId(target.id);
    setActiveChatId(c.id);
    setView('chat');
    setHandoffLinks(prev => ({ ...prev, [c.id]: { ticketIds: req.ticketIds, egress: req.egress.text, packet: req.packet, sinceIndex: 0, dossier: req.dossier, independent: !req.includeDiagnoses } }));
    if (input.trim()) setHandoffPending(req.seed);
    else { setInput(req.seed); setHandoffPending(null); }
  }, [projects, provider, input]);
  useEffect(() => {
    if (!active || !loaded) return;
    const consume = () => { const req = takePendingHandoff('project'); if (req) applyHandoff(req); };
    consume();
    return subscribeHandoffs(consume);
  }, [active, loaded, applyHandoff]);
  /* ⚠️ v6.4 (B1) — A PROJECT OWNS ITS CONVERSATIONS; NO PROVIDER DOES.
     v6.0 filtered this list to the answering provider's chats and made the rest
     read-only "foreign" conversations, while the v6.1.2 picker let Grok → GPT →
     Gemini answer inside one conversation. Those two designs contradicted each
     other. Every conversation is listed; any configured provider answers next. */
  const ownChats = [...(project?.chats ?? [])].sort((a, b) => b.createdAt - a.createdAt);
  const PROVIDER_LABEL = PROJECT_PROVIDER_LABEL;
  /** v6.4 (C) — one colour per provider. Grok uses its space tint rather than
   *  var(--accent), which in the Projects space is the Projects slate. */
  const accentFor = (p?: string): string => {
    if (!p) return 'var(--text-dimmer)';
    if (p === 'xai') return SPACE_TINT.xai;
    return providerChoices?.find(c => c.id === p)?.accent ?? (SPACE_TINT as Record<string, string>)[p] ?? accent;
  };

  /* ⚠️ v5.4.1 — TWO DIFFERENT RULES, WHICH IS WHY ONE EFFECT WAS NOT ENOUGH.
     SENDING always returns you to the bottom: you have just asked something and
     the answer is down there. STREAMING only follows if you were already near
     the bottom — dragging someone back down while they are deliberately reading
     an earlier turn is worse than not scrolling at all.
     `nearBottom` is measured before the write, and the scroll is deferred a
     frame so the new content has been laid out; reading `scrollHeight` in the
     same tick gives the height from before the message existed, which is the
     likeliest reason the old effect looked unreliable. */
  const scrollToBottom = () => {
    /* ⚠️ v5.4.1.1 — A STREAMING REPLY DRAGS YOU DOWN. v5.4.1 only followed if
       you were already near the bottom, on the reasoning that pulling someone
       away from an earlier turn is rude. Ty tested it and wants the opposite:
       when a reply is arriving, the reply is the thing. `force` stays for send. */
    requestAnimationFrame(() => {
      const el = scrollRef.current;
      if (el) el.scrollTo({ top: el.scrollHeight });
    });
  };

  useEffect(() => { scrollToBottom(); }, [chat?.messages.length, streaming]);

  const patchProject = useCallback((id: string, patch: Partial<ChatProject>) => {
    setProjects(prev => prev.map(p => p.id === id ? { ...p, ...patch, updatedAt: Date.now() } : p));
  }, []);

  const patchChat = useCallback((projId: string, chatId: string, patch: Partial<ProjectChat>) => {
    setProjects(prev => prev.map(p => p.id !== projId ? p : {
      ...p, updatedAt: Date.now(),
      chats: p.chats.map(c => c.id === chatId ? { ...c, ...patch, updatedAt: Date.now() } : c),
    }));
  }, []);

  function createProject() {
    if (projects.length >= MAX_PROJECTS_PER_PROVIDER) return;
    const base = newProject(newName);
    const p = { ...base, origin: provider, lastActiveChatId: base.chats[0]?.id };   // v6.1 — remember where it was made
    setProjects(prev => [...prev, p]);
    setActiveProjectId(p.id);
    setActiveChatId(p.chats[0].id);
    setView('chat');
    setNewName('');
  }

  function addChat() {
    if (!project || ownChats.length >= MAX_CHATS_PER_PROJECT) return;
    const c = { ...newChat(newChatName.trim() || `Chat ${ownChats.length + 1}`), originProvider: provider };   // v6.4 — origin, not owner
    patchProject(project.id, { chats: [...project.chats, c], lastActiveChatId: c.id });
    setActiveChatId(c.id);
    setView('chat');
    setNewChatName('');
  }

  /** v4.3.4.2: remove a chat from this project. Keeps at least one empty chat
   *  so the workspace never has a project with nowhere to type. */
  async function handleFiles(list: FileList | null) {
    if (!list?.length || !project) return;
    setError('');
    const { files, rejected: rej } = await extractFiles(Array.from(list));
    setRejected(rej);
    // v6.4 (E1) — new sources arrive Available on demand, even under an explicit selection.
    if (files.length) patchProject(project.id, withNewSources(project, files));
    if (fileRef.current) fileRef.current.value = '';
  }

  async function send() {
    if (!project || !chat || !input.trim() || busy) return;
    const text = input.trim();
    setInput('');
    setError('');
    setBusy(true);
    setStreaming('');
    scrollToBottom();   // v5.4.1 — sending always returns you to the bottom
    setStreamingImages([]);

    const researchTarget=research.take(text);
    const nextMessages = [...chat.messages, {
      role: 'user' as const, content: text, ts: Date.now(), researchTarget,
      ...(pendingImage ? { imageDataUri: pendingImage } : {}),
    }];
    setPendingImage('');
    patchChat(project.id, chat.id, {
      messages: nextMessages,
      // First user turn names the chat, so a rail of "Chat 1/2/3" does not stay
      // meaningless once a project has three of them.
      title: chat.messages.length === 0 ? text.slice(0, 34) : chat.title,
    });

    /* ⚠️ v5.3.2.2 — TWO FAULTS IN ONE PLACE, AND THEY COMPOUND.
       (1) The assistant turn was written by a single `patchChat` AFTER the send
       resolved. Until then the reply lived only in `streaming`, component state.
       A reload mid-stream therefore lost the whole answer — however much of it
       you had already read — while the provider had completed and billed. Ty
       watched a long answer arrive, the tab reload, and the turn vanish.
       (2) Every chunk called `setStreaming(acc)` with the WHOLE accumulated
       answer, re-rendering the transcript and re-parsing that growing markdown
       in `InterleavedTurn`. An n-chunk reply did O(n²) parse work, in a tree
       that also held 359 KB of project files. That is the memory blow-up.

       `liveRef` is the truth. The RENDER is throttled to one frame, so parse
       cost is bounded by time rather than by chunk count. The PERSIST is
       throttled to two seconds, so a reload keeps nearly everything without
       writing the project store on every token.
       `commitAssistant` always rebuilds from `nextMessages`, so calling it twice
       replaces rather than appends — one function for the partial, the final and
       the interrupted cases. */
    /* v6.4 (B2) — this turn's engine, captured once. The reply is stamped with
       it, spend is attributed to it, and switching the picker mid-turn cannot
       re-attribute anything already in flight. */
    const turnProvider = provider;
    const turnModel = model;
    const turnModelLabel = models.find(m => m.id === model)?.label ?? model;
    const turnId = `pj-${Date.now()}`;   // v5.3.2.2 — hoisted: the partial persist needs it
    setLiveTurn(turnId);                 // v5.5.0 — so the live rows interleave
    const liveRef = { current: '' };
    let renderTimer: number | null = null;
    let lastPersist = 0;

    let sourceReceipt:string|undefined;
    let sourceRefs:MemorySourceRef[]=[];
    /* v6.7.9.2 §10 (CP-04) — structured provider-native tool events for THIS turn. */
    const toolEvents: import('../types').ChatToolEvent[] = [];
    const commitAssistant = (content: string, extra: Record<string, unknown> = {}) => {
      const workLog = persistedTurnActivity(turnId);
      patchChat(project.id, chat.id, {
        messages: [...nextMessages, {
          role: 'assistant' as const, content, ts: Date.now(), turnId, researchTarget,
          provider: turnProvider, model: turnModel, modelLabel: turnModelLabel,
          ...(workLog.length ? { workLog } : {}),
          ...(toolEvents.length ? { toolEvents: [...toolEvents] } : {}),
          ...extra,
          ...(sourceReceipt?{sourceReceipt,sourceRefs:sourceRefs.slice(0,40)}:{}),
        }],
      });
    };

    const pumpChunk = (d: string) => {
      liveRef.current += d;
      setActiveLen(liveRef.current.length);
      if (renderTimer === null) {
        renderTimer = window.setTimeout(() => {
          renderTimer = null;
          setStreaming(liveRef.current);
        }, 16);
      }
      const now = performance.now();
      if (now - lastPersist > 2000) {
        lastPersist = now;
        commitAssistant(liveRef.current);
      }
    };

    const controller = new AbortController();
    stoppedRef.current = false;   // v5.3.2.1 — a new turn is not a stopped one
    abortRef.current = controller;
    let acc = '';
    // Boxed, not a bare `let`: the write happens inside bookUsage, which TypeScript's flow analysis cannot see, so a bare local
    // would be narrowed to `null` at the read site below.
    const turnUsage: { u: { inputTokens: number; outputTokens: number; cost: number; receipt?: import('../utils/requestTrace').UsageReceipt } | null } = { u: null };
    const bookUsage = (u: NonNullable<typeof turnUsage.u>) => {
      // v6.2 — a visible Project turn may contain multiple paid provider
      // requests (file/tool continuations). The global/session ledgers are
      // updated per request below; the assistant message must show the SAME
      // aggregate truth instead of overwriting itself with the final hop.
      turnUsage.u = turnUsage.u
        ? {
          inputTokens: turnUsage.u.inputTokens + u.inputTokens,
          outputTokens: turnUsage.u.outputTokens + u.outputTokens,
          cost: turnUsage.u.cost + u.cost,
          receipt: combineBillingReceipts([turnUsage.u.receipt,u.receipt].filter((r): r is import('../utils/requestTrace').UsageReceipt=>!!r)),
        }
        : { ...u };
      /* v6.4 (D) — the Project's durable ledger, written through the store's
         functional updater: a turn with several paid hops used to read one
         stale `project.spend` per hop and keep only the last. The ledger row
         carries the Project and the model that actually ran. */
      onSpend?.(u.cost, { projectId: project.id, model: turnModel, taskId: turnId, taskClass: 'project-turn', receipt: u.receipt });
      setProjects(prev => prev.map(p => p.id === project.id
        ? { ...addProjectSpend(p, turnProvider, turnModel, u.cost), updatedAt: Date.now() } : p));
    };
    const usageOnMessage = () => (turnUsage.u ? { inputTokens: turnUsage.u.inputTokens, outputTokens: turnUsage.u.outputTokens, cost: turnUsage.u.cost, receipt:turnUsage.u.receipt } : {});
    try {
      /* v5.5.1 — the hosted patch tool is a write; the builder switch governs it
         like the function-shaped writers. Folded into the flags before the spread
         so the send path reads ONE object. */
      const tools: Record<string, boolean> = {
        ...((project.tools ?? {}) as Record<string, boolean>),
        applyPatch: !!((project.tools as Record<string, boolean> | undefined)?.applyPatch && project.builder),
      };
      const generatedImages: string[] = [];
      const producedFiles: ProducedFile[] = [];   // v5.5.1 — the file cards for this reply
      /* ⚠️ v6.4 (E2) — "FULL FIRST, INDEX LATER" IS RETIRED. The fingerprint lived on
         the CHAT, so every new sibling chat re-billed full copies of the Project's
         files. Bodies ride only when the user pinned them; every other readable
         source is in the manifest and arrives through read_file. */
      const built = buildProjectSystemPrompt(project, provider);
      /* v6.6.6.9 WS-C2 — LocAI Source (virtual): gated retrieval, pinned refs and
         the Deep Work subsystem digest, bounded, for THIS turn. Project files keep
         their own Off / On Demand / Pin / Deep Work behaviour, unchanged. */
      const sourceAuthority=createLocaiSourceAuthority(text,project.locaiSource?.mode??'auto',(receipt,refs)=>{sourceReceipt=receipt;sourceRefs=[...sourceRefs,...refs];setTurnSourceRefs(projectMemoryRoot(project.id),sourceRefs,{surface:'project',conversationId:chat.id,provider,turnId});commitAssistant(liveRef.current);});
      const locai = await buildLocaiSourceContext(text, project.locaiSource ?? { mode: 'auto' });
      sourceReceipt=locai?.receipt;sourceRefs=locai?.refs??[];
      if (locai?.retrieved) patchProject(project.id, { locaiSource: { ...(project.locaiSource ?? { mode: 'auto' }), lastRefs: locai.refs.filter(r => !r.seat) } });
      const ticketAsked = isExplicitTicketRequest(text);
      const system = [built.system, locai?.context, ticketAsked ? LOCAI_TICKET_INSTRUCTION : ''].filter(Boolean).join('\n\n');
      setTurnSourceRefs(projectMemoryRoot(project.id), locai?.refs ?? null, { surface: 'project', conversationId: chat.id, provider, turnId });
      const turnIndex = project.crossChat ? buildConversationIndex(project, chat.id) : '';
      // Window history + strip tool chrome for the wire. UI keeps full messages.
      const turnStartedAt = performance.now();
      /* v5.2.6.1 — the same stamp Chat and the Roundtable use, so a tool call,
         a memory write or an approval made during THIS turn renders under THIS
         message rather than only in the rail. Cleared in `finally` so a tool
         that resolves late cannot staple itself to the next turn. */
      setActiveTurn(turnId);
      setActiveLen(0);
      setLiveTurn(turnId);
      let completedWarning='';
      /* Appended to the system prompt rather than injected as a message: it is
         context about the project, not a turn anyone took, and a fake turn in
         the transcript would be indistinguishable from something the user said. */
      const wireSlice = sliceForMode(nextMessages, { includesDraft: true });
      const forWire = wireSlice.map(m => {
        const text = stripToolMarkupForWire(m.content);
        return m.imageDataUri
          ? {
            role: m.role as 'user' | 'assistant',
            content: [
              { type: 'image_url', image_url: { url: m.imageDataUri } },
              { type: 'text', text },
            ],
          }
          : { role: m.role as 'user' | 'assistant', content: text };
      });
      if (project.execution && !project.builder) throw new Error('Enable this project’s Producer permission before starting execution.');
      /* v6.8.6.5 Gate 4b: what this turn supplies, itemized, for the "what the model saw" record (metadata only). */
      noteSupplied(turnId, {
        turnId, conversationId: chat.id,
        supplied: [
          ...built.coverage.filter(c => c.extent !== 'listed').map(c => ({ id: c.name, kind: 'project-file', revision: c.hash || 'unknown', chars: c.suppliedChars, extent: c.extent, ...(c.extent === 'partial' ? { span: { unit: 'chars' as const, start: 1, end: c.suppliedChars } } : {}) })),
          ...built.coverage.filter(c => c.extent === 'listed' && !c.reason?.startsWith('omitted')).map(c => ({ id: c.name, kind: 'project-file', revision: c.hash || 'unknown', chars: 0, extent: 'listed' as const })),
          { id: chat.id, kind: 'conversation', revision: 'unknown', chars: null, extent: wireSlice.length < nextMessages.length ? 'partial' as const : 'full' as const, span: { unit: 'messages' as const, start: nextMessages.length - wireSlice.length + 1, end: nextMessages.length } },
          ...(locai ? [{ id: 'LocAI Source', kind: 'repository', revision: 'unknown', chars: locai.context.length, extent: 'partial' as const }] : []),
        ],
        omitted: [
          ...built.coverage.filter(c => c.reason?.startsWith('omitted')).map(c => ({ id: c.name, kind: 'project-file', reason: c.reason! })),
          ...built.coverage.filter(c => c.extent === 'partial').map(c => ({ id: c.name, kind: 'project-file', reason: `rest of the body not supplied (${(c.chars - c.suppliedChars).toLocaleString()} characters); ${c.reason}` })),
          ...(wireSlice.length < nextMessages.length ? [{ id: chat.id, kind: 'conversation', reason: `messages 1–${nextMessages.length - wireSlice.length} not sent (history mode)` }] : []),
        ],
      });
      await onSend({
        onToolEvent: event => { toolEvents.push(event); },
        execution: project.execution ? { config:project.execution, scopeId:`project:${project.id}:${chat.id}`, files:await executionInputs(project.files.filter(f=>!project.contextFileIds || project.contextFileIds.includes(f.id))), onWarning:(warning,retry)=>{completedWarning=warning;deliveryWarning(`${project.id}:${chat.id}`,warning,retry);},importFiles:async files=>{ if(files.length&&!project.builder) throw new Error('Enable this project’s Producer permission to import execution outputs.'); await pinExecutionOutputs(`project-${project.id}`,files); setProjects(prev=>prev.map(p=>p.id===project.id ? {...p,files:mergeExecutionOutputs(p.files,files),artifacts:[...(p.artifacts??[]),...executionArtifactReferences(p.id,files,chat.id)],updatedAt:Date.now()} : p)); } } : undefined,
        // v6.7 — stable local identity: earlier ASSISTANT messages are identified by their committed `turnId`; this turn commits as `turnId`.
        identity: { conversationKey: chat.id, turnIds: wireSlice.map(m => (m.role === 'assistant' ? (m as { turnId?: string }).turnId : undefined)), newTurnId: turnId },
        temperature,
        maxTokens, capIsDefault: true,
        // v5.3.2.2 — see the note on SendArgs.
        reasoningEffort: effort,
        thinkingMode,
        turnCeiling,   // v5.5.0.1 — the rail's number, not a constant
        toolRounds,
        actionId: turnId,
        traceContext: [
          { source: 'Project sources · pinned bodies', items: built.pinned, chars: built.pinnedChars, note: 'Full bodies the user pinned' },
          { source: 'Project sources · on-demand index', items: built.available, chars: built.manifestChars, note: 'Manifest only; bodies arrive through read_file' },
          ...(turnIndex ? [{ source: 'Cross-chat index', items: siblingChats(project, chat.id).length, chars: turnIndex.length, note: 'Index only; bodies arrive through read_project_chat' }] : []),
          ...(locai ? [{ source: 'LocAI Source (read only)', items: locai.refs.length, chars: locai.context.length, note: locai.receipt }] : []),
        ],
        // v4.8 — read tools, present only when there is something to read.
        /* v5.3.1 — one custom-function channel carrying the project's read tools
           AND this app's tools. `toolsForRequest` asks the provider whether it
           takes custom functions at all, so a provider that does not is handed
           an empty list and behaves exactly as before. */
        fileTools: [
          ...sourceAuthority.tools,
          ...(project.files?.length ? PROJECT_READ_TOOLS : []),
          // v6.4 (F2) — offered only when Cross-chat awareness is on and there is a sibling to read.
          ...(turnIndex ? [READ_PROJECT_CHAT_TOOL] : []),
          /* v5.5.1 — EVERY provider can build, behind the builder switch. Off means
             the tools are not offered at all — no lying control. */
          ...projectWriteTools(project.builder),
          ...(onRunAppTool
            ? toolsForRequest(model, PROJECT_PROXY_BASE[provider], {
              memory: true, writer: providerName(approvalScopeFor(registryProvider)),
              scopeRoot: `/memories/scope/proj:${project.id}`,   // v6.0 — one notes file per writer
            })
            : []),
        ] as never,
        onFileTool: async (n, a) => {
          if(SOURCE_TOOL_NAMES.has(n))return sourceAuthority.run(n,a);
          /* ⚠️ v5.5.0 — apply_patch EXECUTES HERE, AGAINST PROJECT FILES.
             The model proposes a diff and never writes; this applies it and
             answers. Three guarantees the rest of the app already relies on and
             this inherits for free: it arrived through `runClientTool`, so it
             showed an approval card and nothing ran until Ty pressed Run; the
             previous contents are pushed onto the file's version history rather
             than overwritten; and a failure is REPORTED rather than thrown,
             because OpenAI's design expects the model to read the reason and
             correct its next diff.
             Only project files. There is no repo access in this build, and a
             patch aimed at a path this project does not hold is refused by
             name. */
          /* v5.5.1 — EVERY WRITE IS A CARD. This handler used to apply an
             apply_patch call directly (the v5.5.0 comment above believed the
             card had already been shown; on this path it had not — pending
             calls reach onFileTool straight from the sender). The three write
             tools now route through runClientTool, which brokers the approval
             card and only then calls `executeWrite`. Reads stay card-free. */
          if (WRITE_TOOL_NAMES.has(n)) {
            if (!project.builder && n !== 'apply_patch') {
              return 'Refused: this project\'s Producer switch is off, so nothing may be written. Tell the user so they can turn it on in the settings rail. Do NOT write the content to memory or a note instead — that is not what was asked.';
            }
            const executeWrite = async (_name: string, a2: Record<string, unknown>): Promise<string> => {
              const proj = getProjects().find(p => p.id === project.id);
              const writer = providerName(approvalScopeFor(registryProvider));
              const target = String((a2.name ?? a2.path) ?? '').split('/').pop() ?? '';
              const why = String(a2.why ?? '').trim() || (n === 'apply_patch' ? 'apply_patch' : 'no reason given');
              if (!target) return `${n} needs a file name.`;
              const file = proj?.files.find(f => f.name === target);
              let nextText: string;
              if (n === 'write_file') {
                nextText = String(a2.content ?? '');
                if (!nextText) return 'write_file needs content. To empty a file, write a single space and say so.';
              } else {
                const op = String(a2.operation ?? 'update');
                if (op === 'delete') {
                  return `Refused: this app does not delete project files from a patch. `
                    + `Remove "${target}" in the Files pane if that is what you want.`;
                }
                if (!file && op !== 'create') {
                  return `No project file called "${target}". Call list_files for the exact names`
                    + (n === 'apply_patch' ? ', or use create if it is meant to be new.' : ', or use write_file to create it.');
                }
                const applied = applyV4A(file?.text ?? '', String(a2.diff ?? ''));
                if (applied.problem) return `Could not apply the patch: ${applied.problem}`;
                nextText = applied.text;
              }
              const { files: nextFiles, created, refused } = applyFileWrite(proj?.files ?? [], target, nextText, writer, why);
              if (refused) return refused;
              /* v6.4 — a created source is Available on demand, and what the model
                 wrote is registered as a Project artifact (a reference, not a copy). */
              const createdIds = nextFiles.filter(f => !(proj?.files ?? []).some(x => x.id === f.id)).map(f => f.id);
              patchProject(project.id, {
                files: nextFiles,
                ...(createdIds.length && proj?.contextFileIds !== undefined ? { contextFileIds: [...(proj?.contextFileIds ?? []), ...createdIds] } : {}),
                artifacts: addArtifactRef(proj ?? project, { kind: 'file', ref: target, title: target, chatId: chat.id, provider: turnProvider, model: turnModel }),
              });
              const written = nextFiles.find(f => f.name === target);
              producedFiles.push({
                name: target, bytes: nextText.length, created,
                version: written?.revisions?.length ?? 0,
                by: n as ProducedFile['by'], projectId: project.id,
              });
              /* v6.0 — the return text CLOSES THE LOOP. Grok re-read the file to
                 verify its own write and looked like it never finished (Ty, smoke
                 4/10). The app applied it; there is nothing to verify. */
              return (created
                ? `Created ${target} (${nextText.length.toLocaleString()} characters).`
                : `Applied to ${target}. The previous version is kept in that file's history.`)
                + ' Done — the app has applied it. Reply to the user now; do not re-read the file to verify.';
            };
            return runClientTool({
              name: n, args: a,
              provider: approvalScopeFor(registryProvider),
              providerLabel: providerName(approvalScopeFor(registryProvider)),
              model,
              run: executeWrite,
              surface: { kind: 'project', id: project.id },
            });
          }
          if (n === 'read_project_chat') {
            const latest = getProjects().find(p => p.id === project.id) ?? project;
            const out = readProjectChat(latest, chat.id, a, { enabled: !!latest.crossChat });
            logWork({
              kind: 'run', provider: registryProvider, model, tool: 'read_project_chat',
              title: `Read project conversation ${String(a.chat ?? '')}`.trim(),
              detail: `messages ${String(a.from ?? 1)}–${String(a.to ?? 'end')}`,
              ok: out.startsWith('Conversation "'),
            });
            return out;
          }
          if (PROJECT_TOOL_NAMES.has(n)) {
            return project.files?.length
              ? runProjectFileTool(project.id, n, a)
              : 'This project has no files yet.';
          }
          if (!onRunAppTool) return 'That tool is not available in Projects.';
          /* Through `runClientTool`, so the memory sandbox, the approval card,
             the work log and the provenance stamp all apply unchanged. */
          return runClientTool({
            name: n, args: a,
            provider: approvalScopeFor(registryProvider),
            providerLabel: providerName(approvalScopeFor(registryProvider)),
            model,
            run: onRunAppTool,
            /* v5.4.0 — this project's own memory tier. Notes, decisions and file
               digests written here stay with the project; Core is still readable
               and still writable when the model decides something belongs there. */
            /* v6.4 (G5/H) — Core is read-only for models here, and the live source
               hashes travel with the scope so a changed source marks its digest STALE. */
            surface: { kind: 'project', id: project.id, liveHashes: liveSourceHashes(getProjects().find(p => p.id === project.id) ?? project) },
          });
        },
        model,
        /* D1 — the digest rides on the SYSTEM prompt, not as a message. It is
           context about the project rather than a turn anyone took, and a
           synthetic turn in the transcript would be indistinguishable from
           something the user actually said. Empty when the toggle is off, so
           this is a no-op for every existing project. */
        system: turnIndex ? `${system}\n\n${turnIndex}` : system,
        messages: forWire,
        onChunk: (d) => { acc += d; pumpChunk(d); },
        onImage: (uri) => {
          generatedImages.push(uri);
          setStreamingImages(prev => [...prev, uri]);
        },
        onUsage: bookUsage,
        signal: controller.signal,
        /* ⚠️ v5.5.0.2 — SPREAD, NEVER ENUMERATE. THE THIRD TIME THIS BIT US.
           Seven flags were typed out here and `applyPatch`, `toolSearch`,
           `hostedShell`, `skills`, `fileSearch`, `computerUse` and `browserUse`
           were not among them — so Astra's "Edit files" toggle stored `true` and
           this threw it away. GPT reported it accurately three builds running.
           The comment that used to sit on this block said it out loud: "a toggle
           the send path does not read is a switch that does nothing, which is the
           failure the registry exists to prevent." It was written when someone
           added two flags by hand. The lesson was recorded and the SHAPE was
           left, so it happened again — and v5.5.0.1 fixed the display map ten
           lines away and never looked here.
           Spreading means a tool added to the registry reaches the wire with no
           edit in this file. The one alias Gemini persists under a second name is
           folded in after. */
        ...(tools as Record<string, boolean>),
        codeInterpreter: !!(tools.codeInterpreter || tools.codeExecution),
      });
      // v5.3.2.2 — same function as the partial writes, so the final commit
      // REPLACES them rather than appending a duplicate turn.
      if (renderTimer !== null) { window.clearTimeout(renderTimer); renderTimer = null; }
      setLiveTurn('');   // v5.5.0 — the committed message carries the rows from here
      commitAssistant(acc, {
        /* reissue C4 — the receipt rides on THIS answer, not a generic "last retrieval". */
        ...(locai ? { sourceReceipt: locai.receipt, sourceRefs: locai.refs.slice(0, 40) } : {}),
        // v5.0.7 — the figures live ON the message now, like Chat. A single
        // "last N in / N out" header line was one turn of truth for a whole
        // transcript.
        ...usageOnMessage(),
        ...(completedWarning?{deliveryWarning:completedWarning}:{}),
        elapsedMs: Math.round(performance.now() - turnStartedAt),
        ...(generatedImages.length ? { generatedImages: [...generatedImages] } : {}),
        ...(producedFiles.length ? { producedFiles: [...producedFiles] } : {}),
      });
      bridgeOutcome({ surface: 'projects', executionIds: getExecutions().filter(e => e.taskId === turnId).map(e => e.id), status: 'succeeded', projectId: project.id, conversationId: chat.id, taskId: turnId });
      /* v6.6.6.9 WS-E1 — explicit owner request only → host creates an owner-review draft. */
      if (ticketAsked) void maybeCreateDraftFromReply(text, acc, { origin: { surface: 'project', conversationId: chat.id, turnId, provider }, sourceRefs: locai?.refs }).then(t => { if (t) setError(`Draft ticket ${t.id} added to Work Queue — review and confirm it before routing.`); });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (!/abort/i.test(msg)) setError(msg);
      // A partial answer is kept rather than discarded — losing a long streamed
      // reply to a network blip is worse than showing it was cut short.
      if (renderTimer !== null) { window.clearTimeout(renderTimer); renderTimer = null; }
      /* v6.8.8.13 s2 (C2): stopped, or dropped, after it had left: what is known of its cost is booked and shown like any turn's. */
      const ended = takeInterruptedUsage(e);
      if (ended) bookUsage({ inputTokens: ended.inputTokens ?? 0, outputTokens: ended.outputTokens ?? 0, cost: usageSpendTruth(ended).knownUsd, receipt: ended });
      commitAssistant(acc ? `${acc}\n\n_[interrupted]_` : '', { failure: structuredConversationFailure(e, /abort/i.test(msg) ? { sentToProvider: !!turnUsage.u } : {}), participation: { status: 'failed' }, ...usageOnMessage() });
      const executionIds = getExecutions().filter(ex => ex.taskId === turnId).map(ex => ex.id);
      if (executionIds.length) bridgeOutcome({ surface: 'projects', executionIds, status: /abort/i.test(msg) ? 'abandoned' : 'failed', projectId: project.id, conversationId: chat.id, taskId: turnId, failureClass: msg.slice(0, 120) });
    } finally {
      setActiveTurn(undefined);
      setStreaming('');
      setStreamingImages([]);
      setBusy(false);
      abortRef.current = null;
    }
  }

  /* ⚠️ THIS BLOCK MUST STAY ABOVE **EVERY** EARLY RETURN IN THIS COMPONENT.
   *
   * There are two: `if (!loaded)` immediately below, and `if (!project)` some
   * lines after it. v5.1.6 put this under both — white screen. v5.1.7 moved it
   * above the second and I verified against that one guard alone, so it still
   * sat under `if (!loaded)` and still white-screened, because `loaded` is
   * false on the very first render and true on the next: hook count changes,
   * React throws, and on a keep-alive page that takes the whole app down
   * (C2.4).
   *
   * THE LESSON IS THE VERIFICATION, NOT THE MOVE. Checking "no hooks after the
   * guard I was thinking about" proves nothing; the check has to be "no hooks
   * after ANY guard". The packaging step now asserts exactly that.
   *
   * Guards live inside the expressions, never around the hook — a hook may not
   * be conditional. `project` and `chat` are possibly undefined here, which is
   * fine: the digest is simply empty.
   */
  const conversationIndex = project && chat && project.crossChat ? buildConversationIndex(project, chat.id) : '';
  const crossChatTokens = useMemo(
    // Same tokenizer as the draft estimate, so the two figures are comparable.
    () => (conversationIndex ? encode(conversationIndex).length : 0),
    [conversationIndex],
  );

  const onRenameWorkspace = (id:string,child?:string)=>{const p=projects.find(x=>x.id===id);if(!p)return;const old=child?p.chats.find(x=>x.id===child)?.title:p.name;const name=window.prompt('Rename',old)?.trim();if(!name)return;patchProject(id,child?{chats:p.chats.map(c=>c.id===child?{...c,title:name}:c)}:{name});};
  const onDeleteWorkspace = (id:string,child?:string)=>{const p=projects.find(x=>x.id===id);if(!p||!window.confirm(`Delete ${child?'conversation':'parent and all conversations'}? Export first if needed.`))return;if(child){const left=p.chats.filter(c=>c.id!==child);const chats=left.length?left:[newChat('Chat 1')];patchProject(id,{chats,lastActiveChatId:chats[0].id});if(activeProjectId===id&&activeChatId===child)setActiveChatId(chats[0].id);}else{const left=projects.filter(x=>x.id!==id);setProjects(left);if(activeProjectId===id){setActiveProjectId(left[0]?.id??'');setActiveChatId(left[0]?.chats[0]?.id??'');}}};
  const onArchiveWorkspace = (id:string,child:string)=>{const p=projects.find(x=>x.id===id);if(p)patchProject(id,{chats:p.chats.map(c=>c.id===child?{...c,archived:!c.archived}:c)});};
  const actionsWorkspace = (id:string,child:string)=>{const p=projects.find(x=>x.id===id),c=p?.chats.find(x=>x.id===child);return p&&c?<><ExportButton compact disabled={!c.messages.length} bundle={()=>({title:`${p.name} — ${c.title}`,surface:'Project',systemPrompt:p.systemPrompt,messages:c.messages.map(m=>exportMessageFrom(m as unknown as Record<string,unknown>))})}/>{onGenerated&&<button className="btn btn-ghost btn-icon" title="Save to Gallery" disabled={!c.messages.length} onClick={()=>onGenerated(buildTranscriptEntry({title:`${p.name} — ${c.title}`,surface:'Project',provider:'Project',messages:c.messages.map(m=>({role:m.role,content:m.content}))}))}>▦</button>}</>:null;};
  useEffect(() => {
    if (!active) return;
    publishWorkspaceNavigation({kind:'projects',parentTitle:project?.name ?? 'Project',headerActions:project?<><button className="btn btn-ghost pw-home-button workspace-parent-pill" title="Rename workspace" aria-label={`Rename ${project.name}`} onClick={()=>onRenameWorkspace(project.id)}>✎ Rename</button><button className="btn btn-ghost pw-home-button workspace-parent-pill" title="Delete workspace" aria-label={`Delete ${project.name}`} onClick={()=>onDeleteWorkspace(project.id)}>× Delete</button><button className={`btn btn-ghost pw-home-button workspace-parent-pill ${view==='home'?'on':''}`} onClick={()=>setView('home')}>⌂ Home / Overview</button></>:undefined,content:<WorkspaceParentNav kind="Project" items={projects} selectedParent={activeProjectId} selectedChild={activeChatId} newName={newName} onNewName={setNewName} onCreate={createProject} canCreate={projects.length < MAX_PROJECTS_PER_PROVIDER} childLimit={MAX_CHATS_PER_PROJECT}
      onSelect={(id,child)=>{const p=projects.find(x=>x.id===id);if(!p)return;const c=p.chats.find(x=>x.id===(child??p.lastActiveChatId))??p.chats[0];setActiveProjectId(id);setActiveChatId(c?.id??'');patchProject(id,{lastActiveChatId:c?.id});setView('chat');}}
      onNewChild={id=>{const p=projects.find(x=>x.id===id);if(!p||p.chats.length>=MAX_CHATS_PER_PROJECT)return;const c=newChat(`Chat ${p.chats.length+1}`);patchProject(id,{chats:[...p.chats,c],lastActiveChatId:c.id});setActiveProjectId(id);setActiveChatId(c.id);setView('chat');}}




    />});
  }, [active,projects,activeProjectId,activeChatId,newName,view,onGenerated]);
  if (!loaded) {
    return <div style={{ fontSize: 12, color: 'var(--text-dimmer)', padding: 20 }}>Loading projects…</div>;
  }

  if (!project) {
    return (
      <div className="card" style={{ maxWidth: 520 }}>
        <div className="card-title">Projects</div>
        <div className="card-subtitle">
          A project holds a shared instruction, a set of files, and up to {MAX_CHATS_PER_PROJECT} chats
          that all work from the same context. Up to {MAX_PROJECTS_PER_PROVIDER} shared projects. Stored projects do not add model context until selected.
        </div>
<p className="ph-hint">{projects.length ? 'Choose a Project in the sidebar to open its conversations.' : 'Choose ＋ New Project in the sidebar to create your first project.'}</p>
      </div>
    );
  }

  const builtForTurn = buildProjectSystemPrompt(project, provider);
  const systemForTurn = builtForTurn.system;
  const contextChars = systemForTurn.length;
  const turnAccent = accentFor(provider);
  const spend = projectSpendBreakdown(project);
  /* ONE slicer for wire and readout. 'turn' sends only what you type — the
   * draft plus nothing older, so pre-send it slices to the newest message. */
  function sliceForMode<T>(msgs: T[], opts?: { includesDraft?: boolean }): T[] {
    if (tMode === 'full') return msgs;
    if (tMode === 'turn') {
      // 'This turn' sends the draft and nothing else. At send time the draft
      // is already the last element, so slice(-1) IS the draft; pre-send it
      // is not in the list yet, so the honest answer is "no history at all" —
      // returning slice(-1) there would count a stale message in the estimate.
      return opts?.includesDraft ? msgs.slice(-1) : [];
    }
    return windowMessages(msgs);
  }

  const historyForWire = sliceForMode(chat?.messages ?? []);
  const historyChars = historyForWire.reduce((n, m) => n + stripToolMarkupForWire(m.content).length, 0);
  let draftTokens = 0;
  try {
    draftTokens = encode(systemForTurn + historyForWire.map(m => m.content).join('\n') + input).length;
  } catch {
    draftTokens = Math.ceil((contextChars + historyChars + input.length) / 4);
  }

  /* v6.4.2 — one resolver, asked per arm. A provider can hold a key and still
     not be callable (Alibaba without a workspace), and that is exactly the case
     a local `hasKey` check cannot see. */
  const answeringSelectable = (choiceId: string) => {
    const id = providerIdForSpeaker(choiceId);
    const record = connections.find(c => c.id === id);
    // Providers with no entry in the registry (e.g. the Roundtable pseudo-arm)
    // are not gated by it.
    return record ? providerSelectable(record) : { ok: true as const };
  };

  const contextParts = describeProjectContext(project, provider, {
    chat, built: builtForTurn, historySent: historyForWire.length, historyTotal: chat?.messages.length ?? 0,
    historyChars, crossChatIndex: conversationIndex, pendingImage: !!pendingImage, memory: !!onRunAppTool,
    draftTokens: draftTokens + crossChatTokens,
  });

  return (
    /* ⚠️ v5.4.1.1 — THE ROW IS BOUNDED, WHICH IS WHY THE PANES CAN SCROLL.
       v5.4.1 gave the three children `overflow-y: auto` and this row had no
       height at all — only `minHeight: 520`. A flex row with no bound grows to
       its tallest child, so the children had nothing to scroll INSIDE and the
       whole page scrolled instead. The fix last build was correct and completely
       inert, which is why Ty reported it twice.
       `height: 100%` + `minHeight: 0` here, and `minHeight: 0` on every ancestor
       between this and the page shell, is what actually gives them a height. */
    <div style={{
      display: 'flex', gap: 14, alignItems: 'stretch',
      height: '100%', minHeight: 0, overflow: 'hidden',
    }}>
      {/* ── Chat ── */}
      {/* ⚠️ v5.4.0 — `minHeight: 0`, AND THAT IS THE WHOLE BUG.
          The transcript below sets `flex: 1; overflowY: auto`, which should have
          scrolled. A flex child defaults to `min-height: auto` and refuses to
          shrink below its own content, so this column grew past the viewport and
          the transcript never got a height to scroll inside — messages simply
          ran off the bottom until they were long enough to clip.
          The same nesting exists in Compare's panes and the Roundtable; both are
          fixed in this build. */}
      <div className="pw-column" ref={columnRef} style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', position: 'relative' }}>
        {/* v6.4 (C/D) — where you are, who answers next, and what this Project has
            cost. The identity chip is the current turn; the spend chip is the
            Project's lifetime total across every model and does not reset when the
            responder changes. */}
        <div className="pw-head">
          <button type="button" className="workspace-child-title" onClick={()=>setView('chat')} title={chat?.title}>{chat?.title || 'Untitled chat'}</button>{chat&&<div className="workspace-child-actions">{actionsWorkspace(project.id,chat.id)}<button className="btn btn-ghost btn-icon" title={chat.archived?'Restore':'Archive'} aria-label={`${chat.archived?'Restore':'Archive'} ${chat.title}`} onClick={()=>onArchiveWorkspace(project.id,chat.id)}>{chat.archived?'↶':'⌑'}</button><button className="btn btn-ghost btn-icon" title="Rename" aria-label={`Rename ${chat.title}`} onClick={()=>onRenameWorkspace(project.id,chat.id)}>✎</button><button className="btn btn-ghost btn-icon" title="Delete" aria-label={`Delete ${chat.title}`} onClick={()=>onDeleteWorkspace(project.id,chat.id)}>×</button></div>}
          <div className="workspace-model-spend"><span className="pw-identity" style={{ ['--tint' as string]: turnAccent }}
            title="Answering the next turn. Earlier replies keep the colour and badge of the model that wrote them.">
            <span className="pw-identity-dot" aria-hidden />
            {PROVIDER_LABEL[provider] ?? provider} · {(models.find(m => m.id === model)?.label ?? model) || 'Model'}
          </span>
          <ProjectSpendChip breakdown={spend} open={spendOpen} onToggle={() => setSpendOpen(o => !o)} accentFor={accentFor} /></div>
        </div>

        {/* v5.0.7 — the transcript is glass, like Chat's and Roundtable's.
            The bubbles inside are opaque ladder plates (v5.0.6), so this is
            the correct hierarchy: lit field, glass frame, solid content —
            never solid frame around solid content on an invisible field. */}
        {view === 'home' ? (
          <ProjectHome
            project={project}
            accentFor={accentFor}
            spend={spend}
            canAddChat={ownChats.length < MAX_CHATS_PER_PROJECT}
      onOpenChat={(id) => { setActiveChatId(id); setView('chat'); patchProject(project.id, { lastActiveChatId: id }); }}
            onNewChat={addChat}
            onPatch={(patch) => patchProject(project.id, patch)}
            onOpenSources={() => setPane('files')}
          />
        ) : (
        <div ref={scrollRef} className="pane-glass" style={{
          // v5.5.0 — `minHeight: 0` so this claims the leftover height and ends
          // at the composer, which is now in flow beneath it rather than fixed.
          flex: 1, minHeight: 0, overflowY: 'auto', borderRadius: 14,
          // v5.5.0 — the 120px bottom pad and the 300px floor both existed to leave
          // room for a FIXED composer that is no longer floating over this pane.
          padding: 14, display: 'flex', flexDirection: 'column', gap: 10,
        }}>
          {chat && chat.messages.length === 0 && !streaming && (
            <div /* v5.5.0.1 — reads from the TOP, like the Roundtable. `margin: auto` parked
                 the hint in the dead centre of a tall pane, which made the chat look
                 like it never reached the composer even when the pane did. */
              style={{ fontSize: 12, color: 'var(--text-dimmer)', margin: '0 auto', paddingTop: 28, textAlign: 'center', maxWidth: 320, lineHeight: 1.6 }}>
              Every chat in <strong>{project.name}</strong> follows the same instruction and sees the
              same {project.files.length} file{project.files.length === 1 ? '' : 's'}.
            </div>
          )}
          {/* ⚠️ v5.3.2.1 — THE HOST LIVES AT THE FOOT, NOT ON A MESSAGE.
              v5.3.2 mounted it against the LAST ASSISTANT MESSAGE, which is a
              message that does not exist yet while the turn that raised the card
              is still in flight — the assistant turn is committed after the send
              resolves, and the send is waiting on the card. So a tool request
              could hang with no host rendered to answer it, and Ty had to reload.
              At the foot it is always mounted, it still renders only cards for
              this space's scope, and it cannot be raced by the transcript. */}
          {/* v6.1.1 — a foreign chat is stamped at the TOP of what you are
              reading, in the owning space's tint. The composer already refuses
              with a reason, but by then you have read the whole conversation
              believing it happened here (Ty). */}
          {chat?.messages.map((m, i) => (
            /* v5.3.2.2 — the in-flight turn is persisted every two seconds so a
               reload keeps it, and the live block below is already showing it.
               Skip the committed copy while it is still streaming, or the same
               text renders twice. */
            busy && streaming && m.role === 'assistant' && i === chat.messages.length - 1 ? null : (
            <div key={i} style={{
              alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
              maxWidth: '84%', fontSize: 13, lineHeight: 1.55,
              /* v5.0.6 — the assistant bubble was flat `--bg3`, the same opaque
                 grey Chat carried until v5.0.5. Onto the ladder, so it reads as
                 a plate on a lit surface and flips correctly with the theme. */
              background: m.role === 'user'
                ? 'color-mix(in srgb, var(--text) 6%, var(--bg2))'
                : `color-mix(in srgb, ${accentFor(messageProvider(m, chat, project))} 7%, var(--bg2))`,
              /* v6.4 (B2/C) — a historical reply wears the provider that WROTE it. The
                 accent variable also reaches its tool/activity rows. */
              ...(m.role === 'assistant' ? {
                ['--accent' as string]: accentFor(messageProvider(m, chat, project)),
                borderLeft: `2px solid ${accentFor(messageProvider(m, chat, project))}`,
              } : {}),
              borderRadius: 12, padding: '9px 13px', userSelect: 'text',
            }}>
              {m.role === 'assistant' && (
                <div className="pw-msg-badge" style={{ ['--tint' as string]: accentFor(messageProvider(m, chat, project)) }}>
                  <span className="pw-msg-badge-dot" aria-hidden />
                  {PROVIDER_LABEL[messageProvider(m, chat, project) ?? ''] ?? 'Model'}
                  {(m.modelLabel || m.model) ? <span className="pw-msg-badge-model"> · {m.modelLabel ?? m.model}</span> : null}
                </div>
              )}
              {m.imageDataUri && (
                <img src={m.imageDataUri} alt="attached"
                  style={{ maxWidth: 220, borderRadius: 9, display: 'block', marginBottom: 7 }} />
              )}
              {m.producedFiles?.map((pf, fi) => (
                <FileCard key={fi} file={pf}
                  resolve={name => {
                    const f = projects.find(p => p.id === pf.projectId)?.files.find(x => x.name === name);
                    return f ? { ...f, revisions: f.revisions } : null;
                  }} />
              ))}
              {m.generatedImages?.map((uri, gi) => (
                <MediaBlock key={gi} seg={{ type: 'image', url: uri, alt: 'generated image' }}
                  onRemove={() => patchChat(project.id, chat.id, {
                    messages: chat.messages.map((x, mi) => mi === i
                      ? { ...x, generatedImages: (x.generatedImages ?? []).filter((_, k) => k !== gi) }
                      : x),
                  })} />
              ))}
              {/* v4.3.3.6: same rich-text path as Chat/Code — bold, headings, code
                  blocks, media. Raw whiteSpace:pre-wrap left **asterisks** and tool
                  markup looking broken. */}
              {m.researchTarget&&<ResearchTargetPill target={m.researchTarget} result={m.role==='assistant'?{text:m.content,events:m.toolEvents,provider:m.provider,model:m.model,turnId:m.turnId,incomplete:!!m.failure}:undefined}/>}
              {m.role === 'assistant' ? (
                <InterleavedTurn turn={m.turnId} content={m.content} activity={m.workLog} evidence={m.toolEvents} />
              ) : (
                <MessageContent text={m.content} />
              )}
              {/* v5.3.1 — a project turn can ask for an app tool now, so it needs
                  somewhere to be answered. Scoped to this space's provider, the
                  same key `runClientTool` stamps above, so a card raised here
                  cannot surface on the provider's chat tab instead. */}
              {/* v5.0.7 — the turn's own receipt, on the turn. Same shape as
                  Chat: tokens, elapsed, money. Every field is optional on the
                  type, so pre-5.0.7 messages simply render no line. */}
                                                                          {m.role === 'assistant' && !m.receipt && (m.inputTokens != null || m.elapsedMs != null) && (
                <div style={{ fontSize: 10, color: 'var(--text-dimmer)', marginTop: 7, fontFamily: 'var(--font-mono)' }}>
                  {m.inputTokens != null && `${m.inputTokens.toLocaleString()} in · ${(m.outputTokens ?? 0).toLocaleString()} out`}
                  {m.elapsedMs != null && `${m.inputTokens != null ? ' · ' : ''}${(m.elapsedMs / 1000).toFixed(1)}s`}
                  {m.cost != null && m.cost > 0 && <span title={DERIVED_TITLE}>{` · ${derivedUsd(`$${m.cost.toFixed(5)}`)}`}</span>}
                </div>
              )}
              {/* v5.2.6.1 — structured rows for what actually ran this turn.
                  The raw `<details>` dump below stays for TRANSCRIPTS SAVED
                  BEFORE the work log existed, where the only record of a tool
                  call is markup embedded in the text; deleting it would erase
                  the history of every project chat older than this build. New
                  turns get the rows and, having no embedded markup, show no
                  dump — the two never both appear for the same turn. */}
              {m.role === 'assistant' && <ConversationEvidence message={m}/>}
              {/* v6.7.9.2 §14 (CP-08) — compatibility only: a transcript saved before structured events/work-log rows
                  existed. A turn with a turnId (every new turn) never enters this path by string sniffing. */}
              {isLegacyToolTranscript(m, hasToolArtifacts(m.content)) && (
                <details style={{ marginTop: 8, fontSize: 11, color: 'var(--text-dimmer)' }}>
                  <summary style={{ cursor: 'pointer', userSelect: 'none' }} data-legacy-transcript-details>Legacy transcript details</summary>
                  <pre style={{
                    marginTop: 6, whiteSpace: 'pre-wrap', wordBreak: 'break-word',
                    fontSize: 10.5, lineHeight: 1.45, maxHeight: 180, overflow: 'auto',
                    background: 'var(--bg)', borderRadius: 8, padding: '8px 10px',
                  }}>{m.content}</pre>
                </details>
              )}
            </div>
          )))}
          {(streaming || streamingImages.length > 0) && (
            <div style={{
              alignSelf: 'flex-start', maxWidth: '84%', fontSize: 13, lineHeight: 1.55,
              background: `color-mix(in srgb, ${turnAccent} 7%, var(--bg2))`, borderRadius: 12, padding: '9px 13px', userSelect: 'text',
              ['--accent' as string]: turnAccent, borderLeft: `2px solid ${turnAccent}`,
            }}>
              <div className="pw-msg-badge" style={{ ['--tint' as string]: turnAccent }}>
                <span className="pw-msg-badge-dot" aria-hidden />{PROVIDER_LABEL[provider] ?? provider}
                <span className="pw-msg-badge-model"> · {models.find(mm => mm.id === model)?.label ?? model}</span>
              </div>
              {streamingImages.map((uri, gi) => (
                <MediaBlock key={gi} seg={{ type: 'image', url: uri, alt: 'generated image' }} />
              ))}
              {streaming ? <InterleavedTurn turn={liveTurn} content={streaming} /> : null}
              <TurnPulse
                /* v5.3.2.2 — was a FOURTH inline provider mapping in this file.
                   Speaker spells OpenAI 'gpt' where the registry spells it
                   'openai'; that one difference is the whole conversion. */
                speaker={registryProvider === 'openai' ? 'gpt' : registryProvider}
                live={!!busy}
                /* v5.4.1.2 — the provider's own glyph and an ellipsis, so the
                   indicator reads as a model thinking rather than a stray dot. */
                label={`${(models.find(m => m.id === model)?.label ?? providerName(approvalScopeFor(registryProvider)))} is thinking…`}
              />
            </div>
          )}
          {/* ⚠️ v5.4.1.1 — THE "FORMULATING" INDICATOR LIVES INSIDE THE
              TRANSCRIPT. It sat after the scroll container, so between pressing
              send and the first token — the one stretch where you most need to
              know something is happening — it was behind the composer. Inside
              the scroll column it sits above the composer and scrolls with the
              conversation. */}
          {busy && !streaming && streamingImages.length === 0 && (
            <div style={{
              alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: 8,
              marginTop: 6, fontSize: 12, color: 'var(--text-dim)',
            }}>
              <span style={{
                width: 8, height: 8, borderRadius: 99, background: turnAccent,
                animation: 'pulse 1.2s ease-in-out infinite',
              }} />
              <span>
                {(project.tools?.webSearch || project.tools?.xSearch) ? 'Working (tools may run)…' : 'Answering…'}
              </span>
            </div>
          )}
        </div>
        )}

        {/* ⚠️ v5.4.1.2 — OUT OF THE SCROLLER, INTO THE COMPOSER ROW.
            `position: sticky` only escapes ancestors that allow overflow, and
            bounding the row in v5.4.1.1 made this column `overflow: hidden` —
            so the fix that let the panes scroll is what started clipping the
            card. It sits in normal flow above the composer now: nothing can clip
            it, and because it is still inside the page it cannot follow you to
            another tab the way a window-level overlay did in v5.2. */}
        {/* v6.0 — HOVERS OVER THE TRANSCRIPT, DOES NOT SHRINK IT. In flow, the
            card took its height from the transcript (Ty: "truncated the chat
            pane"). It is absolutely positioned above the composer now, inside
            this column (so it still cannot follow you to another page), and a
            ResizeObserver hands its height to the transcript as bottom padding
            so the last messages stay reachable behind it. */}
        <div className="pw-approval-row pw-approval-row--hover" ref={approvalRowRef}>
          <ApprovalHost scope={approvalScopeFor(registryProvider)} layout="inline" />
        </div>

        {/* v5.4.1 — the pulse moved INSIDE the transcript. It rendered after the
            scroll container, so the composer sat on top of it — the one moment
            you most need to know something is happening was the one moment you
            could not see it. */}

        {deliveryRetry && <button className="pill-btn" onClick={() => { const retry=deliveryRetry; void retry().then(()=>{setError('');setDeliveryRetry(null);}).catch(e=>setError(`Import retry failed: ${String(e)}`)); }}>Retry completed output import</button>}
        {error && <div className="error-banner" style={{ marginTop: 8, userSelect: 'text' }}><ConversationFailureView failure={structuredConversationFailure(error)}/></div>}
        {notReady && <div style={{ fontSize: 11, color: 'var(--text-dimmer)', marginTop: 8 }}>{notReady}</div>}

        {/* ⚠️ v5.4.1.2 — THE COMPOSER IS A CHILD OF THE CENTRE COLUMN NOW.
            It was a sibling of the three columns, so it spanned the whole row
            and read as a detached bar while the transcript stopped short of
            it. Inside the column it is exactly the width of the conversation
            it belongs to — the shape the Roundtable already had. */}
        {/* v4.3.4.2: glass pill composer — same language as Chat / FloatingCommandBar */}
        <LabDraftNotice prompt={labDraft} onAppend={() => { if (labDraft) setInput(prev => `${prev}\n\n${labDraft}`); setLabDraft(null); }} onDismiss={() => setLabDraft(null)} />
        {view === 'chat' && chat && (handoffLinks[chat.id] || chat.ticketIds?.length) ? (() => {
          const link = handoffLinks[chat.id] ?? { ticketIds: chat.ticketIds ?? [] };
          const last = [...chat.messages].reverse().find(m => m.role === 'assistant' && m.content.trim());
          return (
            <HandoffBanner key={chat.id} linked={link} pendingText={handoffPending}
              onReplace={() => { if (handoffPending) setInput(handoffPending); setHandoffPending(null); }}
              onAppend={() => { if (handoffPending) setInput(prev => `${prev}\n\n${handoffPending}`); setHandoffPending(null); }}
              onDismissPending={() => setHandoffPending(null)}
              latestReply={last ? { raw: last.content, provider: last.provider, model: last.model } : null}
              onAttach={() => last ? attachReplyAsDiagnosis({ ticketIds: link.ticketIds, raw: last.content, surface: 'project', surfaceId: project?.id, provider: last.provider ?? provider, model: last.model, dossier: link.dossier, independent: link.independent }) : 0}
            />
          );
        })() : null}
        {view === 'chat' && (
        <div className="chat-composer-shell chat-composer-shell--inline" data-tai-avoid>
          <div className="chat-composer-pill" onMouseDown={focusComposer} style={{ padding: 12, position: 'relative', ['--accent' as string]: turnAccent }}>
            {contextOpen && <ProjectContextInspector parts={contextParts} onClose={() => setContextOpen(false)} />}
            {pendingImage && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, padding: '0 4px' }}>
                <img src={pendingImage} alt="attachment" style={{ height: 44, borderRadius: 7, objectFit: 'cover' }} />
                <button className="btn btn-ghost" style={{ fontSize: 11 }} onClick={() => setPendingImage('')}>✕ Remove</button>
                <span style={{ fontSize: 10.5, color: 'var(--text-dimmer)' }}>Attached to your next message</span>
              </div>
            )}
            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
              {research.controls}
              <textarea ref={composerRef} value={input} onChange={e => setInput(e.target.value)}
                onPaste={e => { void imageFromClipboard(e).then(uri => { if (uri) setPendingImage(uri); }); }}
                /* v5.3.2.1 — Enter sends, Shift+Enter newlines, ⌘/Ctrl+Enter kept.
                   Same handler shape as the Roundtable and the chat composers;
                   Projects was the last surface still requiring a modifier. */
                onKeyDown={e => {
                  if (e.key !== 'Enter') return;
                  if (e.shiftKey) return;
                  e.preventDefault();
                  void send();
                }}
                rows={1}
                placeholder={`Message ${project.name} — ${PROVIDER_LABEL[provider] ?? 'this model'} answers next  (Enter to send, Shift+Enter for a new line)`}
                style={{
                  flex: 1, background: 'transparent', border: 'none', outline: 'none', resize: 'none',
                  fontSize: 13, color: 'var(--text)', fontFamily: 'var(--font-sans)', lineHeight: 1.5,
                  padding: '5px 0', minHeight: 22, maxHeight: 200, overflowY: 'auto', boxShadow: 'none',
                }}
              />
              {busy ? (
                <button className="btn btn-ghost" style={{ fontSize: 12, color: 'var(--red, #dc2626)', flexShrink: 0 }}
                  onClick={() => {
                    stoppedRef.current = true;
                    abortRef.current?.abort();
                    cancelApprovalsFor(approvalScopeFor(registryProvider));
                    setBusy(false);
                    setActiveTurn(undefined);
                  }}>✕ Stop</button>
              ) : (
                <button className={`btn btn-primary pw-send ${input.trim() && model && !notReady ? 'ready' : ''}`} style={{ ['--send-accent' as string]: turnAccent, borderRadius: 999, padding: '8px 16px', flexShrink: 0 }}
                  disabled={!input.trim() || !model || !!notReady} onClick={() => void send()}>Send</button>
              )}
            </div>
            {/* ── v5.0.7 · THE SCOPE ROW ─────────────────────────────────────
                One row that answers "what am I about to send" — files AND
                history — with the history control right on it. The file half
                counts the ACTUAL selection: `contextFileIds === undefined` is
                the legacy all-files state, anything else is a deliberate pick,
                and reporting "full files" while boxes are unticked is exactly
                the lie this row exists to end. Both halves derive from the same
                values the send path reads, so the row cannot describe a request
                the wire does not make. */}

            {(() => {
              const total = project.files.length;
              const filesLabel = total === 0
                ? 'no sources'
                : `${builtForTurn.pinned} pinned · ${builtForTurn.available} on demand${builtForTurn.excluded ? ` · ${builtForTurn.excluded} off` : ''}`;
              const histLabel = tMode === 'turn'
                ? 'no history — just this message'
                : `history ${historyForWire.length}/${chat?.messages.length ?? 0}`;
              const MODES: Array<['turn' | 'recent' | 'full', string, string]> = [
                ['turn', 'This turn', 'Sends only what you type — no memory of the conversation. Cheapest.'],
                ['recent', 'Recent', 'Sends the last few messages. The sensible default.'],
                ['full', 'Everything', 'Sends the whole conversation. Most faithful; the cost climbs every turn.'],
              ];
              return (
                <div data-composer-options="projects" style={{
                  display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap',
                  marginBottom: 8, padding: '0 2px',
                }}>
                  <div style={{ display: 'flex', gap: 4 }}>
                    {MODES.map(([id, label, tip]) => (
                      <button key={id} type="button" title={tip}
                        onClick={() => setTMode(id)}
                        style={{
                          fontSize: 10.5, padding: '3px 9px', borderRadius: 999, cursor: 'pointer',
                          border: '1px solid var(--border)',
                          background: tMode === id ? 'color-mix(in srgb, var(--accent) 14%, var(--bg2))' : 'transparent',
                          color: tMode === id ? 'var(--text)' : 'var(--text-dimmer)',
                          fontWeight: tMode === id ? 600 : 400,
                        }}
                      >{label}</button>
                    ))}
                  </div>
                  <LocaiSourceControl mode={project.locaiSource?.mode??'auto'} onChange={mode=>patchProject(project.id,{locaiSource:{...(project.locaiSource??{mode:'auto'}),mode}})} surface="project-composer"/>
                  {/* v6.4 (M) — the scope row opens the Context inspector: what the next
                      responder receives. Transparency, not a confirmation step. */}
                  <button type="button" className="pw-context-chip" aria-expanded={contextOpen}
                    onClick={() => setContextOpen(o => !o)} title="What the next responder will receive">
                    <span className="pw-context-chip-label">Context</span>
                    {filesLabel} · {histLabel}
                    {conversationIndex ? ` · cross-chat index ${crossChatTokens.toLocaleString()} tok` : ''}
                    {' '}· ~{(draftTokens + crossChatTokens).toLocaleString()} tok est.
                  </button>
                </div>
              );
            })()}
          </div>
        </div>
        )}
      </div>


      {/* ── Side pane: files / instruction / notes (settings live in the app rail) ── */}
      <div style={{ width: 288, flexShrink: 0, display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', gap: 4, marginBottom: 8 }}>
          {(['files', 'instruction', 'notes'] as const).map(t => (
            <button key={t} onClick={() => setPane(t)}
              style={{
                flex: 1, fontSize: 11, padding: '6px 4px', borderRadius: 8, border: 'none', cursor: 'pointer',
                textTransform: 'capitalize',
                background: pane === t ? `color-mix(in srgb, ${accent} 15%, transparent)` : 'var(--bg3)',
                color: pane === t ? accent : 'var(--text-dim)',
                fontWeight: pane === t ? 650 : 400,
              }}>{t}</button>
          ))}
        </div>

        {pane === 'files' && (
          <div className="pane-glass" style={{ flex: 1, borderRadius: 12, padding: 12, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            <LocaiSourceCard project={project} onPatch={ls => patchProject(project.id, { locaiSource: ls })} />
            {/* reissue H3 — freeze an agreed outcome as a Self-Build contract into this Project's files. */}
            <SelfBuildFreeze origin={{ surface: 'project', conversationId: chat?.id }} sourceRefs={[...(chat?.messages ?? [])].reverse().find(m => m.sourceRefs?.length)?.sourceRefs ?? project.locaiSource?.lastRefs ?? []}
              attachments={project.files.map(f => f.name)}
              onFrozen={files => patchProject(project.id, { files: [...project.files.filter(f => !files.some(x => x.name === f.name)), ...files.map(x => ({ id: `f_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`, ...x, bytes: fileBytes(x).length, source: 'model' as const, addedAt: Date.now() }))] } as never)} />
            <FileContextPanel
              project={project}
              accent={accent}
              onChangeIds={(ids) => patchProject(project.id, { contextFileIds: ids, pinnedFileIds: (project.pinnedFileIds ?? []).filter(x => ids === undefined || ids.includes(x)) })}
              onRemoveFile={(id) => { patchProject(project.id, removeSource(project, id)); void removeProjectSourceAssets(id); }}
              onClearAll={() => { const ids = project.files.map(f => f.id); patchProject(project.id, { files: [], contextFileIds: undefined, pinnedFileIds: undefined }); void Promise.all(ids.map(removeProjectSourceAssets)); }}
              authority={{ onSetAccess: (ids: string[], access: SourceAccess) => patchProject(project.id, withSourceAccess(project, ids, access)) }}
              fileInputRef={fileRef}
              onAddClick={() => fileRef.current?.click()}
              acceptAttr={ACCEPT_ATTR}
              onFilesPicked={(list) => void handleFiles(list)}
            />
            {rejected.length > 0 && (
              <div style={{ marginTop: 10, fontSize: 10.5, color: '#b45309', lineHeight: 1.5 }}>
                {rejected.map(r => <div key={r.name}>{r.name} — {r.reason}</div>)}
              </div>
            )}
          </div>
        )}

        {pane === 'instruction' && (
          /* ⚠️ v5.4.1 — THIS PANE SCROLLS ITSELF, AND STOPS AT ITS OWN HEIGHT.
              All three columns were nested in one scroll container, so a long
              instruction dragged the project list and the conversation down with
              it. The Roundtable has had independent columns since v4.8; Projects
              never got the same treatment.
              `maxHeight` keeps a new project compact — it only grows a scrollbar
              once the instruction or the notes are long enough to need one. */
          <div className="pane-glass" style={{
            flex: '0 1 auto', borderRadius: 12, padding: 12,
            display: 'flex', flexDirection: 'column',
            maxHeight: '100%', minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain',
          }}>
            {providerChoices && providerChoices.length > 0 && (
              <div className="pw-armpicker" title="The provider answering the next turn. Connection eligibility comes from the shared Accounts registry.">
                <div className="pw-armpicker-lbl">Answering</div>
                <div className="pw-armpicker-row">
                  {providerChoices.map(c => {
                    const sel = answeringSelectable(c.id);
                    const usable = c.ready && sel.ok;
                    return <button key={c.id} type="button"
                      className={`pw-arm ${c.id === provider ? 'on' : ''} ${usable ? '' : 'notready'} ${!sel.ok && c.ready ? 'ineligible' : ''}`}
                      style={{ ['--tint' as string]: c.accent }} disabled={!usable}
                      title={usable ? `Answer with ${c.label}` : !c.ready ? `${c.label} has no key yet — add one in Accounts.` : `${c.label}: ${sel.detail}`}
                      onClick={() => onProviderChange?.(c.id)}>{c.label}</button>;
                  })}
                </div>
              </div>
            )}
            <div style={{ fontSize: 11, color: 'var(--text-dimmer)', lineHeight: 1.5, marginBottom: 8 }}>
              Sent with every message in this project only.
              <span style={{ opacity: 0.75 }}> ({project.name})</span>
            </div>
            {identityLine(provider) && (
              <div style={{
                fontSize: 10.5, lineHeight: 1.5, color: 'var(--text-dimmer)',
                background: 'var(--bg3)', borderRadius: 8, padding: '7px 9px', marginBottom: 7,
              }}>
                {identityLine(provider)}
                <div style={{ marginTop: 4, opacity: 0.8 }}>
                  Sent first, every time. Not editable — shown so nothing reaches the model unseen.
                </div>
              </div>
            )}
            <textarea value={project.systemPrompt}
              onChange={e => patchProject(project.id, { systemPrompt: e.target.value })}
              placeholder="You are helping with…"
              style={{ flex: 1, fontSize: 12, lineHeight: 1.55, resize: 'none', minHeight: 220 }} />
            {/* v5.3.2.2 — this space's presets. Selecting one WRITES INTO THE
                FIELD rather than applying invisibly, so what is sent is always
                what you can see. */}
            {!!presets?.length && (
              <div style={{ marginTop: 8 }}>
                <div className="field-label" style={{ marginBottom: 5 }}>Start from</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {presets.filter(p => p.prompt).map(p => (
                    <button key={p.label} className="btn btn-ghost" style={{ fontSize: 11, padding: '3px 9px' }}
                      onClick={() => patchProject(project.id, { systemPrompt: p.prompt })}>
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {pane === 'notes' && (
          /* v5.4.1 — same treatment as the instruction pane above. */
          <div className="pane-glass" style={{
            flex: '0 1 auto', borderRadius: 12, padding: 12,
            display: 'flex', flexDirection: 'column',
            maxHeight: '100%', minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain',
          }}>
            <div style={{ fontSize: 11, color: 'var(--text-dimmer)', lineHeight: 1.5, marginBottom: 8 }}>
              Yours only — never sent to the model.
            </div>
            <textarea value={project.notes}
              onChange={e => patchProject(project.id, { notes: e.target.value })}
              placeholder="Working notes, decisions, things to try…"
              style={{ flex: 1, fontSize: 12, lineHeight: 1.55, resize: 'none', minHeight: 220 }} />
          </div>
        )}

      </div>

      {/* v4.3.4.2: model + tools in the app Settings rail (portal). */}
      {settingsRailEl && active && project && createPortal(
        <div style={{ padding: '4px 0 12px', fontSize: 12 }}>
          <div style={{ fontSize: 11, color: 'var(--text-dimmer)', lineHeight: 1.5, marginBottom: 12 }}>
            <div className="pw-rail-section">Responder &amp; model</div>
            <span style={{ color: turnAccent, fontWeight: 600 }}>{PROVIDER_LABEL[provider] ?? provider}</span> answers the next turn in every conversation of this project. Change it with Answering in the project list; the model and its controls below apply to it.
          </div>
          <div style={{ marginBottom: 14 }}>
            <div className="field-label" style={{ marginBottom: 6 }}>Model</div>
            <select value={model} onChange={e => setModel(e.target.value)}
              style={{ width: '100%', fontSize: 12, padding: '7px 9px', borderRadius: 8 }}>
              {models.map(m => (
                <option key={m.id} value={m.id} disabled={!!modelConnectionIssue(provider, m.id)}>{m.label}{modelConnectionIssue(provider, m.id) ? ' — unavailable on this connection' : ''}</option>
              ))}
              {models.length === 0 && <option value="">No models — check Account</option>}
            </select>
            {/* ── v5.0.6 · Temperature and Max tokens ──────────────────────
                Both were being sent by the provider senders and neither was on
                screen, so the rail described a request it did not control.
                The temperature control ASKS THE REGISTRY whether this model
                accepts one and disables itself with the reason attached when it
                does not (C5.6: a control that cannot work is visibly disabled
                with its reason, never hidden — the mismatch between engines is
                information). That is also what stops this becoming the "lying
                control" the Compare model picker was. */}
            {(() => {
              const policy = temperatureFor(
                // ProviderId is 'gpt' here; the capability registry keys the
                // same provider as 'openai'. Mapped explicitly rather than cast
                // — an unchecked cast is how a silently-wrong key survives
                // (C2.5), and this one decides what goes on the wire.
                registryProvider,   // v5.3.2.2 — was a second mapping that dropped 'claude' to 'xai'
                model,
                { reasoning: registryProvider === 'deepseek' && effort !== 'none' },
              );
              if (!policy.supported && policy.fixed === undefined) return <div className="hub-fine">{policy.reason}</div>;
              return (
                <div style={{ marginTop: 12 }}>
                  <div className="field-label" style={{ marginBottom: 6 }}>Temperature</div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12, color: 'var(--text-dim)' }}>
                    <input
                      type="range" min={0} max={2} step={0.1}
                      value={policy.supported ? temperature : (policy.fixed ?? 1)}
                      disabled={!policy.supported}
                      onChange={e => setTemperature(Number(e.target.value))}
                      style={{ flex: 1, opacity: policy.supported ? 1 : 0.5 }}
                    />
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, minWidth: 26 }}>
                      {(policy.supported ? temperature : (policy.fixed ?? 1)).toFixed(1)}
                    </span>
                  </label>
                  {!policy.supported && (
                    <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', marginTop: 4, lineHeight: 1.4 }}>
                      {policy.reason}
                    </div>
                  )}
                </div>
              );
            })()}

            <div style={{ marginTop: 12 }}>
              {/* ⚠️ v5.3.2.2 — MAX TOKENS IS GONE, NOT DEFAULTED HIGHER.
                  v5.3.2.1 read "the ceiling should be off by default" as "open it
                  to maximum", which still left a control that could cut a long
                  read off mid-answer if anyone touched it. Projects is long-form
                  work: the request now carries the model's own maximum and the
                  only bound you have to think about is the dollar ceiling. */}
              {/* v5.5.0.2 — the same component Chat uses, rather than the pair of
                  sliders v5.5.0.1 invented here. See TurnBudgetSection — placed
                  after the model controls since v5.5.0.3. */}
              <div className="field-label" style={{ marginBottom: 6 }}>Reasoning effort</div>
              {(() => {
                const levels = effortLevelsFor(registryProvider, model);
                if (!levels.length) {
                  return (
                    <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', lineHeight: 1.45 }}>
                      This model does not expose a reasoning-effort control.
                    </div>
                  );
                }
                return (
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    {levels.map((l: Effort) => (
                      <button key={l} className="btn btn-ghost"
                        onClick={() => setEffort(l)}
                        style={{
                          fontSize: 11, padding: '3px 9px',
                          borderColor: effort === l ? accent : undefined,
                          color: effort === l ? accent : undefined,
                        }}>{l}</button>
                    ))}
                  </div>
                );
              })()}
              {(() => {
                const t = thinkingFor(registryProvider, model);
                if (!t.supported) {
                  return t.reason ? (
                    <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', marginTop: 8, lineHeight: 1.45 }}>
                      {t.reason}
                    </div>
                  ) : null;
                }
                return (
                  <div style={{ marginTop: 12 }}>
                    <div className="field-label" style={{ marginBottom: 6 }}>Extended thinking</div>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button className="btn btn-ghost" onClick={() => setThinkingMode('adaptive')}
                        style={{
                          fontSize: 11, padding: '3px 9px',
                          borderColor: thinkingMode === 'adaptive' ? accent : undefined,
                          color: thinkingMode === 'adaptive' ? accent : undefined,
                        }}>Adaptive</button>
                      {t.canDisable && (
                        <button className="btn btn-ghost" onClick={() => setThinkingMode('off')}
                          style={{
                            fontSize: 11, padding: '3px 9px',
                            borderColor: thinkingMode === 'off' ? accent : undefined,
                            color: thinkingMode === 'off' ? accent : undefined,
                          }}>Off</button>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* v5.5.0.3 — Ty: the budget block sat between Temperature and
                  Reasoning effort, splitting the model configuration in two. It
                  now follows the last model control (effort / thinking) so the
                  rail reads model → model → model → money. Same component Chat
                  uses; nothing about its behaviour changed. */}
              <div className="pw-rail-section" style={{ marginTop: 16 }}>Turn budget</div>
              <div style={{ marginTop: 6 }}>
                <ExecutionControl value={project.execution} provider={registryKeyFor(provider)} model={model} surface="projects" onChange={execution=>patchProject(project.id,{execution})}/>
                <TurnBudgetSection
                  toolRounds={toolRounds}
                  turnCeiling={turnCeiling}
                  defaultRounds={DEFAULT_TOOL_ROUNDS}
                  accent={accent}
                  onChange={patch => {
                    if (patch.toolRounds !== undefined) setToolRounds(patch.toolRounds);
                    if (patch.turnCeiling !== undefined) setTurnCeiling(patch.turnCeiling);
                  }}
                />
              </div>
              <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', marginTop: 8, lineHeight: 1.45 }}>
                Output cap: Auto{productionRequest.omitMaxTokens ? ' · provider-managed' : productionRequest.maxTokens != null ? ` · ${productionRequest.maxTokens.toLocaleString()} required by the model contract` : ''}.
                Dollar Ceiling and Turn Ceiling are the product limiters.
              </div>
            </div>

            {/* ── D1 (v5.1.6) · Cross-chat awareness ──────────────────────
                Off by default. When on, each turn carries a short digest of the
                project's OTHER chats — what each asked and where it landed —
                so a new chat starts knowing what the others established.
                The composer states its token cost on its own segment before you
                send, which is the whole reason this is safe to offer: a context
                feature you cannot price is one you cannot judge. */}
            {/* ── v5.5.1 · The builder switch ───────────────────────────────
                Off: no write tool is offered, on any provider. On: write_file,
                edit_file (and Astra's apply_patch) reach the wire; every write
                is an approval card and a new revision. Per project. */}
            {/* v6.4 (E5/L) — every retrieval limit that governs this surface, stated
                where the controls are, so one slider is never mistaken for all of them. */}
            <div className="pw-rail-section" style={{ marginTop: 16 }}>Context &amp; retrieval</div>
            <div className="pw-limits">
              <div><span>Sources</span><strong>{builtForTurn.pinned} pinned · {builtForTurn.available} on demand · {builtForTurn.excluded} off</strong></div>
              <div><span>Pinned bodies</span><strong>{PER_FILE_CHAR_BUDGET / 1000}k chars per source · {TOTAL_FILE_CHAR_BUDGET / 1000}k total</strong></div>
              <div><span>read_file</span><strong>{READ_FILE_CAP.toLocaleString()} chars per call · no line limit</strong></div>
              <div><span>History · Recent</span><strong>last {HISTORY_MESSAGE_WINDOW} messages</strong></div>
              <div><span>read_project_chat</span><strong>{project.crossChat ? `${READ_FILE_CAP.toLocaleString()} chars per call` : 'off'}</strong></div>
            </div>
            <div style={{ fontSize: 10, color: 'var(--text-dimmer)', marginTop: 6, lineHeight: 1.45 }}>
              Choose Pin, On demand or Off for each source in the Files pane. The memory read cap under Turn budget applies to memory entries only.
            </div>

            <div style={{ marginTop: 14 }}>
              {/* v6.6.6.9 final recovery G1 — the write-capable role is called the Producer everywhere. */}
              <div className="field-label" style={{ marginBottom: 6 }}>Producer</div>
              <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 11, color: 'var(--text-dim)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={!!project.builder}
                  onChange={e => patchProject(project.id, { builder: e.target.checked })}
                  style={{ marginTop: 2 }}
                />
                <span>
                  This project's chats may <strong>write project files</strong>. Every write
                  shows a card first and keeps the previous version. Off by default; with it
                  off the write tools are not offered at all.
                </span>
              </label>
            </div>

            <div style={{ marginTop: 14 }}>
              <div className="field-label" style={{ marginBottom: 6 }}>Cross-chat awareness</div>
              <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 11, color: 'var(--text-dim)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={!!project.crossChat}
                  onChange={e => patchProject(project.id, { crossChat: e.target.checked })}
                  style={{ marginTop: 2 }}
                />
                <span>
                  Let this chat see the others in this project.
                  <span style={{ display: 'block', fontSize: 10, color: 'var(--text-dimmer)', marginTop: 2, lineHeight: 1.5 }}>
                    Off: other conversations are invisible to the model. On: it receives a small index
                    (titles, activity, which models took part) and can read any of them in full with
                    read_project_chat — every read appears in the Work Log. No extra model call, no background cost.
                  </span>
                </span>
              </label>
            </div>

            {/* ── D2 (v5.1.6) · Export to Roundtable ───────────────────────
                Ty's alternative to giving Projects write access, which stays
                refused: a Projects chat has no builder role and no reviewable
                log, and that is the whole reason `write_file` is stripped here.
                The Roundtable HAS both — so the answer to "I need this project
                edited" is to move it somewhere that can do it safely. */}
            {provider !== 'compare' && (<button
              type="button"
              className="btn btn-ghost"
              style={{ width: '100%', marginTop: 12, fontSize: 11 }}
              /* Not offered inside the Roundtable itself — `provider === 'compare'`
                 IS the roundtable, and exporting it to a new one would just
                 duplicate it. Hidden rather than disabled: a control whose only
                 reason for existing is elsewhere should not occupy space here. */
              disabled={!onExportToRoundtable || !project.files.length}
              title={!project.files.length
                ? 'Add at least one file first — a roundtable with nothing to read has nothing to build from.'
                : 'Copies this project\u2019s files and this chat\u2019s recent history into a new roundtable.'}
              onClick={() => {
                if (!onExportToRoundtable || !chat) return;
                onExportToRoundtable({
                  name: `${project.name} (from Projects)`,
                  projectId: project.id,
                  files: project.files,
                  seed: [
                    `Carried over from the "${project.name}" project chat "${chat.title || 'Untitled'}".`,
                    '',
                    ...sliceForMode(chat.messages).slice(-6).map(m => `**${m.role === 'user' ? 'Ty' : 'Assistant'}:** ${m.content.slice(0, 600)}`),
                  ].join('\n'),
                });
              }}
            >⇥ Send to Roundtable</button>)}
            {onSendToHub && chat && (
              <button className="btn btn-ghost" style={{ fontSize: 11, width: '100%' }}
                title="Open the Hub's job composer with this chat's last exchange as the goal. The project is already shared, so the crew sees these files."
                onClick={() => {
                  const last = [...chat.messages].reverse().find(m => m.role === 'assistant');
                  const ask = [...chat.messages].reverse().find(m => m.role === 'user');
                  onSendToHub({
                    name: `${chat.title || project.name} → crew`,
                    projectId: project.id,
                    goal: [ask ? `From the "${chat.title || 'Untitled'}" chat:\n${ask.content.slice(0, 1200)}` : '', last ? `\n\nWhere it got to:\n${last.content.slice(0, 1600)}` : '', '\n\nGoal for the crew: (say what done looks like)'].join(''),
                  });
                }}
              >⬢ Send to Hub</button>)}

            {onGenerated && chat && (
              <button
                type="button"
                className="btn btn-ghost"
                style={{ width: '100%', marginTop: 8, fontSize: 11 }}
                disabled={!chat.messages.length}
                title={chat.messages.length ? 'Keep this conversation in the Gallery' : 'Nothing to save yet'}
                onClick={() => {
                  const entry = buildTranscriptEntry({
                    provider,
                    surface: 'Projects',
                    title: `${project.name} — ${chat.title || 'Untitled'}`,
                    messages: chat.messages.map(m => ({ role: m.role, content: m.content })),
                  });
                  onGenerated(entry);
                  // v6.4 (J) — a reference to the Gallery item, never a second copy.
                  patchProject(project.id, { artifacts: addArtifactRef(project, { kind: 'gallery', ref: entry.id, title: `Transcript — ${chat.title || 'Untitled'}`, chatId: chat.id }) });
                }}
              >▦ Save this chat to Gallery</button>
            )}

          </div>
          {/* ── Tools (v4.7) ────────────────────────────────────────────
              B1/B7: Projects never received the v4.5 registry. It kept a
              hand-rolled block with hardcoded provider conditions, and it had
              already drifted the same way ChatConfigPanel had — the outer
              condition admitted Gemini but every inner toggle excluded it in
              four of five cases, and Kimi was shut out entirely despite having
              hosted web search. Two rails, two answers to one question.

              Now the same registry, the same copy, the same gating. A provider
              that gains a tool gains it here with no edit. */}
          {/* v5.3.2.1 — the app tools appear here now. Projects has been able to
              run them since v5.3.1 and the rail only ever described HOSTED tools,
              so a project whose model could generate an image said it could not. */}
          {/* ⚠️ v5.4.1.2 — MEMORY IS EXPLAINED WHERE IT IS USED.
              This project has a memory of its own and nothing on the surface
              said so, so the feature existed and nobody knew. Two sentences and
              a link to where it lives; the Account page keeps the full manager. */}
          <div style={{ marginBottom: 14 }}>
            <div className="field-label" style={{ marginBottom: 6 }}>Memory</div>
            <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', lineHeight: 1.5 }}>
              This project has a memory of its own, separate from Core. Models read an
              <strong> index</strong> first and open only what they need; a digest records the
              source's hash, so it is marked stale when that source changes. What models write is an
              observation or proposal — you accept facts and decisions, and only you promote Project
              knowledge to Core, from Project Home.
            </div>
          </div>
          <WorkLogPanel provider={registryProvider} archivedEntries={(chat?.messages ?? []).flatMap(m => m.workLog ?? [])} />
          <AppToolsSection
            provider={registryProvider}
            model={model}
            apiBase={PROJECT_PROXY_BASE[provider]}
          />
          <ToolsSection
            provider={registryProvider}
            model={model}
            /* v5.5.0.1 — same fix as the chat rail: the stored tool map IS the
               map, so a tool the registry adds later cannot be missed here. The
               one alias Gemini persists under a second name is folded in rather
               than the whole set being retyped. */
            enabled={{
              ...(project.tools ?? {}),
              codeInterpreter: !!(project.tools?.codeInterpreter || project.tools?.codeExecution),
              webSearch: !!(project.tools?.webSearch || project.tools?.googleSearch),
            } as Partial<Record<ToolId, boolean>>}
            configured={project.tools}
            onConfigure={(field,value,toggle)=>patchProject(project.id,{tools:{...project.tools,[field]:value,...(toggle?{[toggle.id]:toggle.enabled}:{})}})}
            accent={accent}
            onToggle={(id, next) => {
              // Gemini's persisted field names predate the shared ToolId set and
              // are already in users' storage; mapping rather than renaming
              // avoids a migration that would silently reset everyone's toggles.
              const key = registryProvider === 'gemini'
                ? ({ webSearch: 'googleSearch', codeInterpreter: 'codeExecution' } as Record<string, string>)[id] ?? id
                : id;
              patchProject(project.id, { tools: { ...project.tools, [key]: next } });
            }}
          />

          {/* The schema builder, which Projects also never received. Composes
              into this project's own draft box. */}
          <SchemaBuilder provider={registryProvider} onSend={(t) => setInput(v => (v.trim() ? v.trimEnd() + '\n\n' : '') + t)} />
        </div>,
        settingsRailEl,
      )}
    </div>
  );
}

// v4.8.4 — the local ToolToggle was superseded by ChatConfigPanel's
// ToolsSection (v4.7) and had been unreferenced since; removed rather than
// left to drift a second time.

/* ── v6.6.6.9 WS-C2 — the LocAI Source VIRTUAL source card (Projects) ─────────
   Separate from the Project's files. Auto = On Demand (gated retrieval);
   Pin keeps specific retrieved refs (path + range), never the repository;
   Deep Work prepares a reusable SUBSYSTEM MAP ($0) that later turns carry
   instead of raw source. Read only. */
export function LocaiSourceCard({ project, onPatch }: { project: ChatProject; onPatch: (ls: NonNullable<ChatProject['locaiSource']>) => void }) {
  const ls = project.locaiSource ?? { mode: 'auto' as const };
  const [topic, setTopic] = useState('');
  const [busyDigest, setBusyDigest] = useState(false);
  const [err, setErr] = useState('');
  const pins = ls.pins ?? [];
  return (
    <section className="locai-card locai-card--rail" data-locai-card aria-label="LocAI Source">
      {/* v6.6.6.9 reissue D1/D2 — vertical, legible in the narrow rail; a VIRTUAL
          source (the repository), visibly distinct from uploaded Project files. */}
      <div className="locai-card-title"><strong>LocAI Source</strong><span className="locai-badge" title="The live LocAI repository, read only — not an uploaded file.">read only · virtual</span></div>
      <p className="ph-hint">Quick mode is in the composer · {ls.mode}. Advanced source preparation and evidence remain here.</p>
      <div className="hub-fine locai-card-help">Auto = On Demand retrieval · Pin = specific refs · Deep Work = subsystem map</div>
      {ls.lastRefs?.length ? (
        <div className="locai-card-row"><span className="hub-fine">Last retrieval: {ls.lastRefs.length} ref{ls.lastRefs.length === 1 ? '' : 's'} · snapshot {ls.lastRefs[0].repositorySnapshot}</span>
          <button type="button" className="hub-linkbtn" data-locai-pin-last onClick={() => onPatch({ ...ls, pins: [...pins, ...ls.lastRefs!.filter(r => !pins.some(p => p.path === r.path && p.lineStart === r.lineStart))].slice(0, 6) })}>Pin these refs</button></div>
      ) : null}
      {pins.length > 0 && (
        <ul className="locai-pins">{pins.map((p, i) => (
          <li key={`${p.path}:${p.lineStart}`} data-locai-pin={p.path}><code>{p.path}:{p.lineStart}-{p.lineEnd}</code>{p.symbol ? ` · ${p.symbol}` : ''}
            <button type="button" className="hub-linkbtn" onClick={() => onPatch({ ...ls, pins: pins.filter((_, j) => j !== i) })}>Unpin</button></li>
        ))}</ul>
      )}
      <div className="hub-fine">Deep Work · map a subsystem</div>
      <div className="locai-card-row">
        <input value={topic} onChange={e => setTopic(e.target.value)} placeholder="pricing registry" aria-label="Subsystem to map" data-locai-digest-topic />
        <button type="button" className="btn btn-ghost btn-sm" disabled={!topic.trim() || busyDigest || ls.mode === 'off'} data-locai-digest
          onClick={async () => { setBusyDigest(true); setErr(''); try { onPatch({ ...ls, digest: await prepareLocaiDigest(topic.trim()) }); setTopic(''); } catch (e) { setErr(String((e as Error)?.message ?? e)); } finally { setBusyDigest(false); } }}>
          {busyDigest ? 'Mapping…' : 'Prepare map'}</button>
      </div>
      {ls.digest && <div className="hub-fine" data-locai-digest-state>Digest “{ls.digest.topic}” · snapshot {ls.digest.snapshot} · {ls.digest.refs.length} refs <button type="button" className="hub-linkbtn" onClick={() => onPatch({ ...ls, digest: undefined })}>Clear</button></div>}
      {err && <div className="hub-fine" role="alert">{err}</div>}
    </section>
  );
}
