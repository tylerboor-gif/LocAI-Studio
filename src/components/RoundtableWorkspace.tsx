import {useResearchComposer} from '../hooks/useResearchComposer';
import {ResearchTargetPill} from './ResearchTargetPill';
import type {QualificationInsertion} from "./QualificationDraftPanel";
import { roundtableSeatEconomics, roundtableEconomicsSummary, unknownSeatLines } from '../utils/roundtableAdmission';
import { roundtablePosture, postureEnforces, newDefaultPosture, DEFAULT_ROUNDTABLE_TARGET_USD, type SpendPosture } from '../utils/spendPosture';
import { refusalScopeOf } from '../utils/budgetErrors';
import { budgetSnapshot, type BudgetRef } from '../utils/inferenceBroker';
import { spendRefusalLine, operationStopSummary } from '../utils/roundtableSpend';
import { SpendTargetControl } from './SpendTargetControl';
import { RoundtableEconomicsPills } from './RoundtableEconomicsPills';
import { textTokenEstimate } from '../utils/requestUsage';
import { LabDraftNotice } from './LabDraftNotice';
import type { WorkspaceNavigationRequest } from '../utils/testLab/commands';
import {roundtableSpendProjection} from '../utils/roundtableSpend';
import {useScopedError} from '../utils/scopedError';
import { publishWorkspaceNavigation } from '../utils/workspaceNavigation';
import { WorkspaceParentNav } from './WorkspaceParentNav';
import { ConversationEvidence } from './ConversationEvidence';
import { ProviderStoreTool, storeToolLabel } from './ProviderStoreTool';
import { createLocaiSourceAuthority, SOURCE_TOOL_NAMES, type LocaiSourceAuthority } from '../utils/locaiSourceAuthority';
import { fileBytes } from '../utils/executionFiles';
import { combineBillingReceipts } from '../utils/billingReceipt';
import { executionInputs, pinExecutionOutputs, mergeExecutionOutputs, executionArtifactReferences } from '../utils/executionImport';
import { ExecutionControl } from './ExecutionControl';
import { fmtUsd } from '../utils/hubCost';
import { supportsTools, providerSupportsTools } from '../utils/appTools';
import { isExplicitTicketRequest, LOCAI_TICKET_INSTRUCTION, type RoundtableHandoff } from '../utils/handoffEnvelope';
import { maybeCreateDraftFromReply } from '../utils/workHandoff';
import { setTurnSourceRefs, resolveScope } from '../utils/memoryTool';
import { buildLocaiSourceContext, parseSeatReadRequests, serveSeatReads, LOCAI_SOURCE_SEAT_HINT } from '../utils/locaiSourceContext';
import { LocaiSourceControl } from './LocaiSourceControl';
import { SelfBuildFreeze } from './SelfBuildFreeze';
import { EDITORIAL_LENSES, proposeEditorialLenses, editorialSearchWarning, type EditorialAssignments } from '../utils/editorialLenses';
import { lensCoverageFor, type SeatTurnState } from '../utils/roundtableCoverage';
import { profileFor, capabilityState } from '../utils/modelProfile';
import { canonicalTextRates } from '../utils/exactPricing';
import { setPreviewScope } from '../utils/preview';
import { defaultTextModel } from '../utils/modelDefaults';
import { openPreview } from '../utils/preview';
import { useCallback, useEffect, useRef, useState } from 'react';
import { buildTranscriptEntry } from '../utils/chatArchive';
import {
  loadProjects, saveProjects, newProject, newChat, extractFiles,
  buildSystemPrompt, applyFileWrite,
  MAX_ROUNDTABLES, MAX_SESSIONS_PER_ROUNDTABLE, ACCEPT_ATTR,
  type ChatProject,
  readFileForTool,
} from '../utils/projectChat';
import { searchProjectSources } from '../utils/projectModel';
import { searchPreparedProjectSources } from '../utils/documentSources';
import {
  SPEAKER_META, STANCE_PRESETS, roundsFor, DEFAULT_SPEND_CEILING, ROUNDTABLE_OUTPUT_ALLOWANCE,
  viewFor, systemFor, nextSpeaker, roundsUsed, lastHumanIndex, readVerdict, stanceById, resolveStanceId, DEFAULT_STANCE_ID, producerEligibility, roomVerdict, verdictInstruction, verdictTurnContext, stanceRequirements,
  briefFromRoundtable, HUB_READY_VERDICT,
  sliceTranscriptForWire, DEFAULT_RECENT_MESSAGE_WINDOW,
  fileToolsFor, seatParamsFor, FILE_TOOL_NAMES,
  type Speaker, type RoundtableConfig, type RoundtableMessage, type SpeakerTools, viewIdsFor } from '../utils/roundtable';
import { MessageContent } from './MessageContent';
import { InterleavedTurn, TurnPulse } from './TurnBody';
import { setActiveTurn, setActiveLen, persistedTurnActivity } from '../utils/workLog';
import { ConversationFailureView, roundtableParticipation, structuredConversationFailure } from './ConversationFailure';
import { FileContextPanel } from './FileContextPanel';
import { useAutoGrow } from '../hooks/useAutoGrow';
import { exportMessageFrom } from '../utils/conversationExport';
import { ExportButton } from './ExportButton';
import { encode } from 'gpt-tokenizer';
import { toolsFor } from '../utils/toolCapabilities';
import { snapToolFlags } from '../utils/railFor';
import { takeInterruptedUsage } from '../utils/inferenceBroker';
import { outputLimitNotice } from '../utils/outputLimit';
import { toolSwitchesFor, SAVED_TOOL_ALIASES } from '../utils/modelRequestOptions';
import { usageSpendTruth } from '../utils/hubSpendTruth';
import { shouldRecoverSeat, applyRecoveryPolicy } from '../utils/hubRecovery';
import { createPortal } from 'react-dom';
import type { Effort } from '../utils/modelCapabilities';
import { RoundtableRail } from './RoundtableRail';
import type { McpServer } from '../utils/mcp';
import type { ProviderKey } from '../utils/toolCapabilities';
import { toolsForRequest } from '../utils/appTools';
import { runClientTool } from '../utils/toolBridge';
import { approvalScopeFor, providerIdForSpeaker, registryKeyFor } from '../utils/providerNames';
import { resolveRoster, rosterLabel } from '../utils/rosters';
import type { ProviderConnection } from '../utils/providerConnections';
import { ApprovalHost } from './ApprovalHost';
import { WorkLogPanel } from './WorkLogPanel';
import { SEAT_PROVIDERS } from '../pages/CompareAccount';
import { HandoffBanner, type LinkedTickets } from './HandoffBanner';
import { attachReplyAsDiagnosis, dossierMarkdown, ticketBlock, subscribeHandoffs, takePendingHandoff, type WorkHandoffRequest } from '../utils/workHandoff';
import { roomFindings } from '../utils/roundtableFindings';
import { publishAppContext } from '../utils/appContext';
import { HubSheet } from './HubMissionControlUI';
import { Button } from './ui';
import { RoundtableBriefFields, briefDraftOf, linesOf, type BriefDraft } from './RoundtableBrief';
import { attachName, mergeWithinLimits } from '../utils/hubJobFiles';
import { bridgeOutcome } from '../utils/outcomeBridge';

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


// ── Roundtable workspace (v3.10) ─────────────────────────────────────────────
// Several providers in ONE conversation: they hear each other and answer in
// turn. Laid out like a normal chat tab: a single transcript, speaker-attributed
// bubbles, config in the sidebar.

export interface SpeakerRunArgs {
  execution?: import('../utils/executionBinding').ExecutionBinding;
  speaker: Speaker;
  model: string;
  /** Exact-model gated native JSON mode for Hub planning; never set for other turns. */
  planningJson?: boolean;
  /** v6.8 §4.3 — a Hub protocol turn (source-blind verifier) that asks for provider-native JSON MIME
   *  mode only where the exact planning route is already qualified for it. No schema is attached. */
  protocolJson?: boolean;
  /** v6.7 — stable local conversation + turn identity for Gemini continuation (see utils/geminiTurn.TurnIdentity). */
  identity?: import('../utils/geminiTurn').TurnIdentity;
  /** v6.7 — a visible notice that must not be written into the reply text (Hub worker output becomes files). */
  onNotice?: (text: string) => void;
  onToolEvent?: (event: import('../types').ChatToolEvent) => void;
  /** v5.2.6.1 — reported token usage for this seat's turn, so a roundtable
   *  message can carry the same receipt a chat message does. Optional: a
   *  provider that reports no usage produces no line rather than a zero. */
  onUsage?: (u: { inputTokens: number; outputTokens: number }) => void;
  /** v5.2.2 — resolved by `seatParamsFor`, never raw from the config. Optional
   *  so a caller that sends nothing gets the pre-5.2.2 constants. */
  temperature?: number;
  maxTokens?: number;
  /** Nobody chose `maxTokens`: under a strict budget it may shrink to fit (v6.8.8.13 s2). */
  capIsDefault?: boolean;
  effort?: Effort;
  thinkingMode?: 'adaptive' | 'budget' | 'off';
  /** v6.6.6.6 Gate E3 — Fast Mode, only ever set from an admitted Hub request. */
  speed?: 'fast';
  thinkingBudget?: number;
  onFinishReason?: (reason: string, /** the output cap that was sent, where the sender knows it */ cap?: number) => void;
  system: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string | Array<{ type: string; text?: string; input_audio?: { data: string; format: string } }> }>;
  onChunk: (d: string) => void;
  onCost: (usd: number, receipt?: import('../utils/requestTrace').UsageReceipt) => void;
  signal: AbortSignal;
  /** v6.2 — one continuation owns one budget/action across all seats and retries. */
  trace?: {
    actionId: string; surface: string; kind?: 'initial' | 'recovery' | 'worker' | 'planning' | 'review';
    budget?: BudgetRef | BudgetRef[];
    requestedTranscriptMode?: string;
    contextExtra?: Array<{ source: string; chars?: number; messages?: number; items?: number; note?: string }>;
  };
  /** v6.6.6.2 Gate C — media semantics for cost reservation. Never derived
   *  from base64 transport size. */
  usageEstimate?: { audioInputSeconds?: number; audioInputTokens?: number; audioOutputTokens?: number };
  maxToolRounds?: number;
  /** v6.8.8.12 Gate Z.0: the most output one step in the middle of a tool loop may use (Gemini's engine; the Hub sets it). */
  toolStepOutputTokens?: number;
  /** v4.3.5.1: per-speaker hosted tools */
  tools?: SpeakerTools;
  /**
   * v4.7 — custom file functions this speaker may call, already gated by role
   * (fileToolsFor). Absent means none: no builder set, or this speaker is a
   * reviewer on a provider whose sender does not support custom functions.
   */
  fileTools?: Array<{ name: string; description: string; parameters: unknown }>;
  /**
   * Executes one file tool call and returns the result the model should see.
   * Lives here rather than in the sender because the FILES are the workspace's,
   * not the transport's — and because a write has to reach React state, not
   * just IndexedDB, or the panel would show stale contents until a reload.
   */
  onFileTool?: (name: string, args: Record<string, unknown>) => Promise<string>;
}

interface Props {
  qualificationInsertion?:QualificationInsertion|null;
  onQualificationInserted?:(error?:string)=>void;
  labNavigation?: WorkspaceNavigationRequest | null;
  onLabNavigationConsumed?: () => void;
  connections: ProviderConnection[];
  /** v5.2.2 — the rail node this workspace portals its seat settings into.
   *  Same pattern Projects and the Gallery already use. Absent = no rail. */
  settingsRailEl?: HTMLDivElement | null;
  /** C3 — a hidden keep-alive page must not portal into the shared rail host,
   *  or two pages fight over one node and the visible one loses. */
  active?: boolean;
  /** v5.2.7 — the app's shared MCP servers, so the table can use them too. */
  mcpServers?: McpServer[];
  onMcpChange?: (next: McpServer[]) => void;
  /** Which providers currently have a key — the rest cannot participate */
  available: Speaker[];
  models: Partial<Record<Speaker, Array<{ id: string; label: string }>>>;
  runSpeaker: (args: SpeakerRunArgs) => Promise<void>;
  /** v5.1.8 — files a whole session into the archive. Optional: a host without
   *  an archive simply does not offer the button. */
  onGenerated?: (entry: import('../types').HistoryEntry) => void;
  /** v6.8.7.5 Gate 9 — "Start in the Hub": the brief this room wrote starts a job through hubCommands.start, as the one box does. */
  onStartHubJob?: (req: import('../utils/hubBrief').BriefJobRequest) => void;
  /**
   * v6.4.8 — project.spend stays the room total. This is the shared
   * ledger/telemetry/session-float seam so the session chips and Global Ledger
   * see the same seat charge. Absent = project total only (tests).
   */
  onSeatSpend?: (charge: {
    speaker: Speaker;
    usd: number;
    projectId: string;
    model: string;
    inputTokens?: number;
    outputTokens?: number;
    wallMs?: number;
    receipt?: import('../utils/requestTrace').UsageReceipt;
  }) => string | undefined;
  /**
   * ⚠️ v5.4.1.1 — THE SESSION, SO THE NOTE PANEL READS WHERE THE MODEL WROTE.
   * v5.4.1 scoped `add_note` per session and left the panel reading the
   * page-level key, so a model's roundtable note landed somewhere nothing
   * rendered — worse than the bug it replaced. The writer and the reader have to
   * derive the same key, which means App needs this value.
   */
  onSessionChange?: (id: string) => void;
  /**
   * ⚠️ v5.3.1 — RUNS AN APPROVED APP TOOL, exactly as the chat pages do.
   *
   * Roundtable seats had file tools and nothing else: no memory, no images, no
   * notes. It was recorded as a known gap for three builds, and the reason was
   * never the transport — `runSpeaker` already carries custom functions on every
   * provider, which is how `fileTools` works. What was missing was somewhere to
   * ANSWER an approval, and that is now `ApprovalHost`.
   */
  onRunAppTool?: (name: string, args: Record<string, unknown>, onImage?: (uri: string) => void, by?: string, askedBy?: string) => Promise<string>;
}

/** The store key the tables have always been saved under (it predates the Roundtable's own tab). Never rename it. */
const PROVIDER = 'compare' as const;
/** v6.6.3.1 — BUILD_PLAN.md preselected when present, else every durable file. */
function defaultHubPick(files: ChatProject['files']): string[] {
  const plan = files.find(f => /^build_plan\.md$/i.test(f.name));
  return plan ? [plan.id] : files.map(f => f.id);
}

/**
 * v4.8.4 — a persisted transcript can hold a speaker id from an older build,
 * and `SPEAKER_META[unknown]` is `undefined`, not a compile error, once a cast
 * is in the way. Reading `.tint` off that would white-screen a keep-alive page
 * (C2), so every lookup goes through here and unknown speakers simply render
 * as an unattributed message.
 */
function speakerMeta(id: string | undefined) {
  if (!id) return null;
  return (SPEAKER_META as Record<string, { label: string; short: string; tint: string }>)[id] ?? null;
}

export function RoundtableWorkspace({
  connections, available, models, runSpeaker, onGenerated, onSessionChange, onRunAppTool, settingsRailEl, active = true,
  mcpServers, onMcpChange, onStartHubJob, onSeatSpend, labNavigation, onLabNavigationConsumed, qualificationInsertion, onQualificationInserted,
}: Props) {
  const [projects, setProjects] = useState<ChatProject[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [activeProjectId, setActiveProjectId] = useState('');
  const [activeChatId, setActiveChatId] = useState('');
  useEffect(() => { const claim = () => { if (active) setPreviewScope(`roundtable:${activeProjectId}:${activeChatId}`); }; claim(); window.addEventListener('locai-preview-rescope', claim); return () => window.removeEventListener('locai-preview-rescope', claim); }, [active, activeProjectId, activeChatId]);
  const [pane, setPane] = useState<'panel' | 'files' | 'notes'>('panel');
  const [input, setInput] = useState('');
  const labHome = useRef(false);
  const labConsumed = useRef('');
  const [labDraft, setLabDraft] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [nowSpeaking, setNowSpeaking] = useState<Speaker | null>(null);
  const [streaming, setStreaming] = useState('');
  const [seatOutcomes, setSeatOutcomes] = useState<Partial<Record<Speaker, SeatTurnState>>>({});
  /** v5.4.1 — stances you have written, stored beside the five built-in ones. */
  const [savedStances, setSavedStances] = useState<
    Array<{ id: string; name: string; blurb: string; prompt: string }>
  >(() => {
    try { return JSON.parse(localStorage.getItem('locai-stances') ?? '[]'); } catch { return []; }
  });
  useEffect(() => {
    try { localStorage.setItem('locai-stances', JSON.stringify(savedStances)); } catch { /* quota */ }
  }, [savedStances]);
  /* v5.3.2 — pictures a seat generates during its turn, rendered under the live
     turn rather than only filed to the Gallery. Cleared when a seat starts, so
     they belong to the turn that made them. */
  const [seatImages, setSeatImages] = useState<string[]>([]);
  const [error, setError] = useScopedError(`${activeProjectId}:${activeChatId}`);
  /* v6.8.2.2 Lane B — the live continuation budget (ledger projection for the Spend Target line) and ONE Advisory notice. */
  const [liveBudget, setLiveBudget] = useState<BudgetRef | null>(null);
  const [spendNotice, setSpendNotice] = useState('');
  useEffect(() => { setLiveBudget(null); setSpendNotice(''); }, [activeProjectId, activeChatId]);
  const currentErrorScope = useRef('');
  currentErrorScope.current = `${activeProjectId}:${activeChatId}`;
  const [deliveryRetry, setDeliveryRetry] = useState<(() => Promise<void>) | null>(null);
  useEffect(() => { setDeliveryRetry(null); }, [activeProjectId, activeChatId]);
  const deliveryWarning = (scope: string, warning: string, retry: () => Promise<void>) => {
    if (scope !== currentErrorScope.current) return;
    setError(warning); setDeliveryRetry(() => retry);
  };
  /** v4.7 — every model write, newest first. Ty approves the turn, not each
   *  call: per-call confirmation was explicitly ruled out as unusable by turn
   *  five, so the log is how a batch stays reviewable after the fact. */
  // v4.8 — the room's composer grows with its text, like every other one.
  // Named composerTextRef because composerRef is already the wrapper div whose
  // measured height positions the transcript above it.
  const composerTextRef = useRef<HTMLTextAreaElement>(null);
  useAutoGrow(composerTextRef, input, 200);

  const [fileLog, setFileLog] = useState<Array<{
    at: number; by: Speaker; name: string; why: string; created: boolean;
  }>>([]);
  const [newName, setNewName] = useState('');
  const [view,setView]=useState<'home'|'chat'>('chat');
  const [rejected, setRejected] = useState<Array<{ name: string; reason: string }>>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLDivElement>(null);
  const [composerH, setComposerH] = useState(0);

  useEffect(() => {
    void loadProjects(PROVIDER).then(list => {
      setProjects(list);
      if (list.length) { const p=[...list].sort((a,b)=>b.updatedAt-a.updatedAt)[0];setActiveProjectId(p.id);setActiveChatId(p.chats.find(c=>c.id===p.lastActiveChatId)?.id??p.chats[0]?.id??''); }
      setLoaded(true);
    });
  }, []);

  useEffect(() => { if (loaded) void saveProjects(PROVIDER, projects); }, [projects, loaded]);
  useEffect(() => { if (active) publishAppContext({ roundtableId: activeProjectId || undefined }); }, [active, activeProjectId]);

  /* ── v6.6.3 §10 — routed tickets arrive THROUGH this component (it owns the
     in-memory session store; an external write would be overwritten). The
     brief lands in the composer; nothing is sent. */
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

  const [sendPicker, setSendPicker] = useState<string[] | null>(null);
  /* v6.8.7.5 Gate 9 — the brief "Send to Hub" writes from the agreed outcome (editable before anything starts). */
  const [roomBrief, setRoomBrief] = useState<BriefDraft | null>(null);
  /* v6.6.6.9 WS-E3 — owner-selected handoff context (never the transcript). */
  const [handoffLinks, setHandoffLinks] = useState<Record<string, LinkedTickets>>({});
  const applyHandoff = useCallback((req: WorkHandoffRequest) => {
    const files: Array<[string, string]> = [['TICKETS.md', `# Tickets\n\n${req.tickets.map(t => ticketBlock(t, { includeDiagnoses: req.intent === 'design-sprint' || req.includeDiagnoses === true })).join('\n\n')}\n`]];
    if (req.dossier) files.push(['REPO_DOSSIER.md', `${dossierMarkdown(req.dossier)}\n`]);
    const chat = { ...newChat(req.intent === 'design-sprint' ? 'Design sprint' : `Ticket: ${req.tickets[0]?.title ?? 'work'}`.slice(0, 60)), ticketIds: req.ticketIds };
    const existing = req.destinationId && req.destinationId !== 'new' ? projects.find(p => p.id === req.destinationId) : undefined;
    let targetId = existing?.id ?? '';
    if (existing) {
      let nextFiles = existing.files;
      for (const [name, text] of files) nextFiles = applyFileWrite(nextFiles, name, text, 'Work Queue', 'Routed tickets').files;
      setProjects(prev => prev.map(p => p.id === existing.id ? { ...p, files: nextFiles, chats: [...p.chats, chat], updatedAt: Date.now() } : p));
    } else {
      if (projects.length >= MAX_ROUNDTABLES) { setHandoffPending(null); return; }
      const stance = STANCE_PRESETS.find(x => x.id === (req.intent === 'design-sprint' ? 'engineering-design-sprint' : DEFAULT_STANCE_ID)) ?? STANCE_PRESETS[0];
      const p = newProject(req.intent === 'design-sprint' ? `Sprint · ${req.tickets[0]?.title ?? 'tickets'}`.slice(0, 60) : `Tickets · ${req.tickets[0]?.title ?? ''}`.slice(0, 60));
      p.systemPrompt = stance.prompt;
      p.roundtable = { participants: available, models: {}, stanceId: stance.id, spendCeiling: DEFAULT_ROUNDTABLE_TARGET_USD, spendPosture: newDefaultPosture(DEFAULT_ROUNDTABLE_TARGET_USD) };
      let nextFiles = p.files;
      for (const [name, text] of files) nextFiles = applyFileWrite(nextFiles, name, text, 'Work Queue', 'Routed tickets').files;
      p.files = nextFiles;
      p.chats = [chat];
      targetId = p.id;
      setProjects(prev => [...prev, p]);
    }
    setActiveProjectId(targetId);
    setActiveChatId(chat.id);
    setHandoffLinks(prev => ({ ...prev, [chat.id]: { ticketIds: req.ticketIds, egress: req.egress.text, packet: req.packet, sinceIndex: 0, dossier: req.dossier, independent: !req.includeDiagnoses } }));
    if (input.trim()) setHandoffPending(req.seed);
    else { setInput(req.seed); setHandoffPending(null); }
  }, [projects, available, input]);
  useEffect(() => {
    if (!active || !loaded) return;
    const consume = () => { const req = takePendingHandoff('roundtable'); if (req) applyHandoff(req); };
    consume();
    return subscribeHandoffs(consume);
  }, [active, loaded, applyHandoff]);

  const project = projects.find(p => p.id === activeProjectId) ?? null;
  const chat = project?.chats.find(c => c.id === activeChatId) ?? null;
  const research=useResearchComposer({scope:`roundtable:${project?.id??'none'}:${chat?.id??'none'}`,surface:'roundtable',input,setInput,request:qualificationInsertion,onConsumed:onQualificationInserted,active:active&&loaded,available:!!project&&!!chat&&!running});

  useEffect(() => { onSessionChange?.(activeChatId);if(loaded&&activeProjectId&&activeChatId)setProjects(prev=>prev.map(p=>p.id===activeProjectId&&p.lastActiveChatId!==activeChatId?{...p,lastActiveChatId:activeChatId,updatedAt:Date.now()}:p)); }, [activeChatId, activeProjectId, loaded, onSessionChange]);
  const transcript = (chat?.messages ?? []) as RoundtableMessage[];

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

  useEffect(() => { scrollToBottom(); }, [transcript.length, streaming]);

  // The composer grows as you type, so its height drives BOTH the transcript's
  // clearance in layout and the floating banners' offset. Hardcoding either is what
  // buried the "floor is yours" prompt behind the prompt pane.
  useEffect(() => {
    const el = composerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure=()=>setComposerH(Math.ceil(el.getBoundingClientRect().height||el.offsetHeight));
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, [project?.id,view]);

  const cfg: RoundtableConfig = {
    execution: project?.roundtable?.execution,
    locaiSource:project?.roundtable?.locaiSource,
    participants: (project?.roundtable?.participants as Speaker[] | undefined)?.filter(p => available.includes(p))
      ?? available,
    models: Object.fromEntries(available.map(sp => [sp, project?.roundtable?.models?.[sp] || defaultTextModel(sp, models[sp])])) as Partial<Record<Speaker, string>>,
    systemPrompt: project?.systemPrompt || stanceById(DEFAULT_STANCE_ID)!.prompt,
    spendCeiling: roundtablePosture(project?.roundtable).targetUsd,
    /* v6.8.2.2 Lane A — the ONE posture this table runs under (legacy-hard when none was ever saved). */
    spendPosture: roundtablePosture(project?.roundtable),
    rounds: project?.roundtable?.rounds,
    transcriptMode: project?.roundtable?.transcriptMode ?? 'recent',
    recentWindow: project?.roundtable?.recentWindow ?? DEFAULT_RECENT_MESSAGE_WINDOW,
    fileContextMode: project?.roundtable?.fileContextMode ?? 'index',
    tools: project?.roundtable?.tools ?? {},
    // v5.2.2 — per-seat parameters. Absent on every roundtable saved before
    // this build, which `seatParamsFor` resolves to the old constants.
    params: (project?.roundtable?.params ?? {}) as Partial<Record<Speaker, never>>,
    // v4.6.1 — absent means nobody writes, which is exactly what every
    // roundtable saved before this version ran under. Additive, no migration.
    builder: (project?.roundtable?.builder as Speaker | undefined) ?? null,
    allowPatchProposals: !!project?.roundtable?.allowPatchProposals,
  };
  /* v6.8.7.5 Gate 9 — "Send to Hub" writes a brief from the room's agreed outcome; a READY_FOR_HUB verdict offers it. */
  const roomHasOutcome = transcript.slice(lastHumanIndex(transcript)).some(m => m.speaker && (m.content ?? '').trim());
  const openSendToHub = () => {
    if (!project) return;
    setRoomBrief(briefDraftOf(briefFromRoundtable({ stance: stanceById(project.roundtable?.stanceId), cfg, transcript, sinceIndex: lastHumanIndex(transcript) })));
    setSendPicker(defaultHubPick(project.files));
  };

  const budgetPresentationScope = `${activeProjectId}:${activeChatId}:${cfg.spendPosture?.mode}:${cfg.spendPosture?.targetUsd}`;
  const budgetPresentationRef = useRef(budgetPresentationScope); budgetPresentationRef.current=budgetPresentationScope;
  useEffect(()=>{setLiveBudget(null);setSpendNotice('');},[budgetPresentationScope]);
  const editorialActive = project?.roundtable?.stanceId === 'editorial';
  const editorialSeats = cfg.participants.map(speaker => ({
    speaker, model: cfg.models[speaker] ?? '',
    profile: profileFor(providerIdForSpeaker(speaker), cfg.models[speaker] ?? ''),
    searchAvailable: toolsFor(registryKeyFor(speaker), cfg.models[speaker]).some(t => t.id === 'webSearch'),
    searchEnabled: !!(cfg.tools?.[speaker]?.webSearch || cfg.tools?.[speaker]?.googleSearch),
  }));
  const editorialAssignments = proposeEditorialLenses(editorialSeats, project?.roundtable?.editorialAssignments as EditorialAssignments);
  const editorialWarning = editorialSearchWarning(editorialSeats, editorialAssignments);
  if (editorialActive) cfg.editorialAssignments = editorialAssignments;

  function patchRoundtable(patch: Partial<RoundtableConfig>) {
    if (!project) return;
    patchProject(project.id, {
      roundtable: {
        editorialAssignments: project.roundtable?.editorialAssignments,
        participants: cfg.participants,
        models: cfg.models as Record<string, string>,
        stanceId: resolveStanceId(project.roundtable?.stanceId),
        spendCeiling: cfg.spendCeiling,
        spendPosture: cfg.spendPosture,
        rounds: cfg.rounds,
        transcriptMode: cfg.transcriptMode,
        recentWindow: cfg.recentWindow,
        fileContextMode: cfg.fileContextMode,
        tools: cfg.tools as never,
        params: cfg.params as never,
        builder: cfg.builder as never,
        allowPatchProposals: cfg.allowPatchProposals as never,
        ...patch,
      } as never,
    });
  }

  const patchProject = useCallback((id: string, patch: Partial<ChatProject>) => {
    setProjects(prev => prev.map(p => p.id === id ? { ...p, ...patch, updatedAt: Date.now() } : p));
  }, []);

  const appendMessage = useCallback((projId: string, chatId: string, msg: RoundtableMessage) => {
    setProjects(prev => prev.map(p => p.id !== projId ? p : {
      ...p, updatedAt: Date.now(),
      chats: p.chats.map(c => c.id === chatId
        ? { ...c, messages: [...c.messages, msg], updatedAt: Date.now() }
        : c),
    }));
  }, []);

  const addSpend = useCallback((projId: string, speaker: Speaker, usd: number) => {
    if (!usd) return;
    setProjects(prev => prev.map(p => p.id !== projId ? p : {
      ...p, spend: { ...(p.spend ?? {}), [speaker]: (p.spend?.[speaker] ?? 0) + usd },
    }));
  }, []);

  function createProject() {
    if (projects.length >= MAX_ROUNDTABLES) return;
    const p = newProject(newName);
    p.systemPrompt = stanceById(DEFAULT_STANCE_ID)!.prompt;
    p.roundtable = {
      participants: available, models: {},
      stanceId: DEFAULT_STANCE_ID, spendCeiling: DEFAULT_ROUNDTABLE_TARGET_USD,
      /* v6.8.2.2 Lane A — new tables are Advisory with a visible suggested target, never a secret hard stop. */
      spendPosture: newDefaultPosture(DEFAULT_ROUNDTABLE_TARGET_USD),
    };
    setProjects(prev => [...prev, p]);
    setActiveProjectId(p.id); setActiveChatId(p.chats[0].id); setNewName('');
  }

  const spendProjection=roundtableSpendProjection(project);
  const projectSpend=spendProjection.totalUsd;

  /** Runs speakers in rotation until everyone has used MAX_ROUNDS, the spend
   *  ceiling is reached, or the user stops it. Sequential by necessity: each
   *  speaker has to have heard the last. */
  async function runDebate(seedMessage?: RoundtableMessage) {
  if (!project || !chat || running) return;
    if(cfg.execution && (!cfg.builder || !cfg.participants.includes(cfg.builder))) {setError('Choose a participating Producer before starting table execution.');return;}
    setError('');
    setSeatOutcomes({});
    setRunning(true);

    const ctrl = new AbortController();
    abortRef.current = ctrl;

    let live: RoundtableMessage[] = [...transcript];
    if (seedMessage) { live = [...live, seedMessage]; appendMessage(project.id, chat.id, seedMessage); }

    /* ── v6.8.2.2 Lane B — ONE SPEND AUTHORITY ───────────────────────────────────────────────────────────────
       The continuation's money is decided by the canonical posture and the shared broker's durable ledger ONLY. The
       former `spentThisRun >= spendCeiling` stop (a second, UI-side dollar counter that could disagree with the
       ledger) is gone. Every request is metered in both postures. A refusal says its own scope: `request` skips that
       seat alone; `operation` (strict target exhausted / strict guarantee lost) stops new dispatch once, with one
       summary. Advisory has no refusal path on the target at all. */
    const posture: SpendPosture = cfg.spendPosture ?? roundtablePosture(project.roundtable);
    const enforce = postureEnforces(posture);
    const actionId = `roundtable-${project.id}-${chat.id}-${Date.now()}`;
    const presentationScope = budgetPresentationScope;
    /* v6.8.1 corrective §15/§17 — the owner's Unknown-price policy for this table reaches the shared broker. */
    const budget: BudgetRef = { id: actionId, ceilingUsd: posture.targetUsd, mode: enforce ? 'hard' : 'advisory', allowUnknownPricing: !!cfg.allowUnknownPrice, /* v6.8.2 Lane I — never implied by the Unknown-seat pill */ allowUnresolvedHostedTools: !!cfg.allowUnresolvedTools };
    setLiveBudget(budget);
    setSpendNotice('');
    let operationStop: { line: string; resolution: string } | undefined;
    let advisoryAlerted = false;
    // v6.2 — Roundtable is multiplicative: one system prompt is replayed to
    // every participating seat and again on later rounds. Full project bodies
    // are therefore an explicit opt-in; the safe/default path is the complete
    // file index plus read_file on demand. Projects keeps its separate first-turn
    // full-file policy because one Project turn does not multiply across seats.
    /* v6.6.6.9 reissue F5 — the stance's declared requirements are ENFORCED before any paid turn. */
    const reqs = stanceRequirements(stanceById(project.roundtable?.stanceId), { seats: [], builder: cfg.builder as Speaker | null, tools: () => [], fileCount: project.files.length, producerCanWrite: cfg.builder ? producerEligibility(cfg.models[cfg.builder as Speaker], PROXY_BASE[cfg.builder as Speaker], { supportsTools, providerSupportsTools }).eligible : undefined });
    const hard = reqs.filter(r => r.kind !== 'web-search');
    if (hard.length) { setError(`This stance cannot run yet: ${hard.map(r => r.message).join(' ')}`); setRunning(false); abortRef.current = null; return; }
    const filesMode = cfg.fileContextMode ?? 'index';
    /* v6.6.6.9 WS-C3 — LocAI Source joins as an INDEXED virtual source: evidence
       for the latest human message is retrieved ONCE per run and shared on the
       blackboard every seat reads; seats may ask for bounded follow-up reads.
       "Full files to every seat" governs Project files only — the repository is
       never a full file and is never distributed wholesale. */
    const locaiMode = cfg.locaiSource ?? 'auto';
    const humanNow = [...live].reverse().find(m => m.role === 'user')?.content ?? '';
    let rtReceipt:string|undefined;
    sourceAuthorityRef.current=createLocaiSourceAuthority(humanNow,locaiMode,(receipt,refs)=>{rtReceipt=receipt;rtRefs=[...rtRefs,...refs];setTurnSourceRefs(rtRoot,rtRefs,{surface:'roundtable',conversationId:chat.id});});
    const locaiShared = await buildLocaiSourceContext(humanNow, { mode: locaiMode });
    /* v6.6.6.9 WS-E1 — only an explicit owner request invites a ticket block. */
    const ticketAsked = isExplicitTicketRequest(humanNow);
    let ticketMade = false;
    let context = [buildSystemPrompt(project, undefined, { filesMode }), locaiShared?.context, sourceAuthorityRef.current.tools.length ? LOCAI_SOURCE_SEAT_HINT : '', ticketAsked ? LOCAI_TICKET_INSTRUCTION : ''].filter(Boolean).join('\n\n');
    let seatReadsServed = 0;
    const rtRoot = resolveScope({ kind: 'roundtable', id: project.id } as never, '').root!;
    let rtRefs = locaiShared?.refs ?? [];
    rtReceipt=locaiShared?.receipt;
    setTurnSourceRefs(rtRoot, rtRefs.length ? rtRefs : null, { surface: 'roundtable', conversationId: chat.id });
    const tMode = cfg.transcriptMode ?? 'recent';
    const tWindow = cfg.recentWindow ?? DEFAULT_RECENT_MESSAGE_WINDOW;

    try {
      for (;;) {
        if (ctrl.signal.aborted) break;
        const from = lastHumanIndex(live);
        const speaker = nextSpeaker(cfg, live, from);
        if (!speaker) break;

        /* Strict target exhausted before this seat (ledger truth, not a UI counter): one stop for the operation. */
        if (!operationStop && enforce) {
          const snap = budgetSnapshot(budget);
          if (snap.remainingUsd <= 1e-4) operationStop = { line: `Hard Stop target $${posture.targetUsd.toFixed(2)} reached — known $${snap.settledKnownUsd.toFixed(4)}, held $${(snap.activeReservationUsd + snap.boundedExposureUsd).toFixed(4)}.`, resolution: 'Raise the target, switch to Advisory, or send another message to start a new continuation.' };
        }
        if (operationStop) {
          const recent = live.slice(lastHumanIndex(live) + 1);
          for (const pending of cfg.participants.filter(p => !recent.some(m => m.speaker === p && m.participation))) {
            const failure = structuredConversationFailure('The strict operation stopped before this seat; see the operation summary.', { sentToProvider: false, provider: pending, model: cfg.models[pending] });
            const skipped: RoundtableMessage = { researchTarget:seedMessage?.researchTarget, role: 'assistant', content: '', ts: Date.now(), speaker: pending, model: cfg.models[pending], turnId: `${actionId}-skipped-${pending}`, participation: { status: 'skipped', reason: 'Not sent — strict operation stopped (see summary).' }, failure };
            live.push(skipped); appendMessage(project.id, chat.id, skipped);
          }
          break;
        }

        setNowSpeaking(speaker);
        setStreaming('');
        let acc = '';
        let cost = 0;
        /* v5.2.6.1 — per-seat usage, so a roundtable turn carries the same
           receipt a chat turn does. Accumulated rather than assigned: a seat
           that chains tools makes several requests and the turn's cost is all
           of them, which is the number the spend ceiling is already counting. */
        let usedIn = 0;
        let usedOut = 0;
        const model = cfg.models[speaker] || models[speaker]?.[0]?.id || '';
        /* v6.8.1 corrective Case E — the broker's canonical price authority, not a parallel lookup. */
        /* v6.8.2.1 Lane A — the broker's declared hard bound (same estimator family), not a separate ÷4 guess. */
        const estimatedInputTokens = textTokenEstimate({ context, live: live.map(m => m.content) }).bound;
        const nextRate = canonicalTextRates(registryKeyFor(speaker), model, model === 'claude-haiku-5-5' ? estimatedInputTokens : 0)?.rates;
        const reserveInput = nextRate && model === 'claude-haiku-5-5' ? Math.max(nextRate.input, ('cacheWrite' in nextRate ? nextRate.cacheWrite : 0) ?? 0, ('cacheWrite1h' in nextRate ? nextRate.cacheWrite1h : 0) ?? 0) : nextRate?.input;
        const outputAllowance = seatParamsFor(cfg, speaker).maxTokens ?? ROUNDTABLE_OUTPUT_ALLOWANCE;
        let sentCap = outputAllowance;   // a strict budget may have shrunk it (anthropic.ts fittedCap)
        const projectedUpperUsd = nextRate ? (estimatedInputTokens * reserveInput! + outputAllowance * nextRate.output) / 1_000_000 : null;
        const tools: SpeakerTools = { ...(cfg.tools?.[speaker] ?? {}) };
        if (editorialActive && editorialAssignments['Launch Coach'] === speaker) {
          const seat = editorialSeats.find(s => s.speaker === speaker);
          if (seat?.searchEnabled) {
            tools.webSearch = true;
            if (speaker === 'gemini') tools.googleSearch = true;
          }
        }
        /* Everything the work log records from here belongs to THIS seat's turn,
           and renders under it. Five models take turns in one transcript, so an
           unstamped row is a row nobody can attribute — the exact complaint that
           produced the provider tags in 5.2.6. */
        const turnId = `rt-${Date.now()}-${speaker}`;
        setActiveTurn(turnId);
        setActiveLen(0);

        const receipts: import('../utils/requestTrace').UsageReceipt[] = [];
        const seatStartedAt = performance.now();
        setSeatImages([]);   // v5.3.2 — this seat's pictures, not the last one's
        let toolCalls = 0;
        const toolEvents: import('../types').ChatToolEvent[] = [];
        let finishReason: string | undefined;
        let seatFailed = false; let failureReason=''; let completedWarning='';
        let turnFailure: import('./ConversationFailure').StructuredConversationFailure | undefined;
        const produced: import('../types').ProducedFile[] = [];
        /* v6.8.8.13 s2 (C2): a seat that was stopped, or failed, after its request had left still cost something. */
        const bookEnded = (e: unknown) => {
          const receipt = takeInterruptedUsage(e);
          if (!receipt) return;
          receipts.push(receipt); cost += usageSpendTruth(receipt).knownUsd;
          usedIn += receipt.inputTokens ?? 0; usedOut += receipt.outputTokens ?? 0;
        };
        const countedTool = runSeatTool(speaker, model, turnId, f => produced.push(f));
        const onFileTool = async (name: string, args: Record<string, unknown>) => {
          toolCalls += 1;
          const result = await countedTool(name, args);
          /* v6.7.9.2 §13 (CP-13) — delivery truth comes from THIS run's successful writes. */
          return result;
        };
        try {
          await runSpeaker({
            execution: cfg.execution && speaker===cfg.builder ? {config:cfg.execution,scopeId:`roundtable:${project.id}:${chat.id}:${speaker}`,files:await executionInputs(project.files),onWarning:(warning,retry)=>{completedWarning=warning;deliveryWarning(`${project.id}:${chat.id}`,warning,retry);},importFiles:async files=>{await pinExecutionOutputs(`table-${project.id}`,files); const merged = mergeExecutionOutputs(project.files,files); for (const f of files) { const written = merged.find(w=>w.name===f.name)!; produced.push({name:f.name,bytes:fileBytes(f).length,version:written.revisions?.length??0,by:'write_file',projectId:project.id,created:!project.files.some(w=>w.name===f.name)}); } setProjects(prev=>prev.map(p=>p.id===project.id?{...p,files:mergeExecutionOutputs(p.files,files),artifacts:[...(p.artifacts??[]),...executionArtifactReferences(p.id,files,chat.id)],updatedAt:Date.now()}:p));}}:undefined,
            speaker, model,
            // v5.2.2 — resolved, never raw: the rail may hold a hand-edited or
            // future-versioned value, and clamping belongs in one place.
            ...seatParamsFor(cfg, speaker),
            /* reissue F4 — the stance's verdict policy, only where it asks (final round / closing seat). */
            system: systemFor(speaker, cfg, context) + verdictInstruction(stanceById(project.roundtable?.stanceId), verdictTurnContext(cfg, live, from, speaker)),
            messages: viewFor(speaker, live, { mode: tMode, recentWindow: tWindow }),
            // v6.7 — the seat's own earlier answers are identified by their committed `turnId`; this turn will commit as `turnId`.
            identity: { conversationKey: chat.id, turnIds: viewIdsFor(speaker, live, { mode: tMode, recentWindow: tWindow }), newTurnId: turnId },
            onChunk: d => { acc += d; setActiveLen(acc.length); setStreaming(acc); },
            onCost: (usd, receipt) => { cost += usd; if (receipt) receipts.push(receipt); },
            onUsage: u => { usedIn += u.inputTokens; usedOut += u.outputTokens; },
            onFinishReason: (reason, cap) => { finishReason = reason; sentCap = cap ?? sentCap; },
            onToolEvent: event => { toolEvents.push(event); },
            signal: ctrl.signal,
            trace: {
              actionId, surface: 'roundtable', budget, requestedTranscriptMode: tMode,
              contextExtra: [{
                source: `Roundtable project files (${filesMode})`, items: project.files?.length ?? 0,
                chars: filesMode === 'full' ? (project.files ?? []).reduce((n, f) => n + (f.text?.length ?? 0), 0) : undefined,
                note: `${cfg.participants.length} participating seats; this system context is sent independently to each seat`,
              }],
            },
            maxToolRounds: Math.max(1, Math.min(12, cfg.toolRounds ?? 6)),
            tools,
            // v4.8 — offered whenever the project HAS files, not only when a
            // builder is set. Index mode means a big project sends a list, and
            // read_file is then the only route to a file's contents.
            /* v5.3.1 — one custom-function channel carrying BOTH sets. The
               provider does not distinguish them and neither should the seat;
               `runSeatTool` below routes by name. File tools still appear only
               when the project has files, so a fileless roundtable is unchanged. */
            fileTools: seatToolsFor(speaker, model) as never,
            onFileTool,
          });
        } catch (e) {
          seatFailed = true;
          bookEnded(e);
          /* Stopped before anything left: nothing was said and nothing is owed. Otherwise what he saw and what it cost are kept
             (they were both thrown away, and the seat's spend read $0.00). */
          if (ctrl.signal.aborted && !receipts.length && !acc.trim()) break;
          turnFailure = structuredConversationFailure(e, { provider: speaker, model, ...(ctrl.signal.aborted ? { sentToProvider: true } : {}) });
          const failure = turnFailure.safeMessage; failureReason=failure;
          /* v6.8.2.2 Lane B — a spend refusal is recorded ON THIS SEAT in one compact line (never a cloned banner).
             `request` scope: this seat alone; the next seat is still evaluated. `operation` scope: stop new dispatch and
             summarize once after the loop. Provider/network/tool failures are reported as themselves, never as budget. */
          const scope = ctrl.signal.aborted ? undefined : refusalScopeOf(e);
          if (ctrl.signal.aborted) {
            acc = acc.trim() ? `${acc}\n\n_[Stopped.]_` : `_[Stopped before ${SPEAKER_META[speaker].label} answered.]_`;
          } else if (scope) {
            const line = spendRefusalLine(e, { speaker: SPEAKER_META[speaker].label, model, posture, projectedUpperUsd, outputAllowance, estimatedInputTokens, rate: nextRate ?? null });
            failureReason = line; turnFailure = { ...turnFailure, safeMessage: line };
            if (scope === 'operation') operationStop = { line, resolution: posture.mode === 'hard' ? 'Switch to Advisory to continue, or send another message to start a new continuation. The unresolved charge stays on the ledger either way.' : 'Send another message to start a new continuation.' };
            acc = acc || `_[${line}]_`;
          } else {
            // One provider failing must not end the roundtable — the others still
            // have something to say, and a partial debate beats none.
            acc = acc || `_[${SPEAKER_META[speaker].label} could not answer: ${e instanceof Error ? e.message : String(e)}]_`;
          }
        }

        // v4.8 — NEVER commit an empty assistant turn.
        //
        // Moonshot rejects the whole request with "the message at position N
        // with role 'assistant' must not be empty", and Gemini's
        // consecutive-role merge produces a malformed part from one. A single
        // blank turn therefore poisons every LATER turn in the roundtable, by
        // every speaker — which is why Kimi failed twice and Gemini 500'd once
        // from what was really one bad message.
        //
        /* v6.5.1 — empty, truncated, or tool-narration-without-answer recover
           once under the shared policy. Dollar Ceiling still binds. */
        const verdict = shouldRecoverSeat(acc, toolCalls, finishReason);
        /* v6.8.2.1 Lane A — never auto-retry a seat that failed or was refused (economics/credentials will not change
           within this turn); recovery is only for a seat that answered empty/truncated. */
        /* v6.8.2.2 — the broker admits (or refuses, with scope) the recovery request; no parallel UI dollar test. */
        if (!seatFailed && verdict.recover && !ctrl.signal.aborted && !operationStop) {
          const policy = applyRecoveryPolicy(verdict.failureClass ?? 'empty-completion', 0);
          if (policy.allow) {
            const continuation = verdict.failureClass === 'truncated'
              ? 'Continue from where you stopped. Do not restart the answer. Stay inside this same turn.'
              : verdict.failureClass === 'empty-completion-tool-narration'
                ? 'You used tools but did not produce a settled answer. Give the actual seat contribution now, in prose. Do not call any more tools.'
                : 'You read the files but did not say anything. Give your answer now, in prose. Do not call any more tools.';
            const cutBy = finishReason;
            try {
              finishReason = undefined;
              await runSpeaker({
                speaker, model,
                ...seatParamsFor(cfg, speaker),
                /* reissue F4 — the stance's verdict policy, only where it asks (final round / closing seat). */
            system: systemFor(speaker, cfg, context) + verdictInstruction(stanceById(project.roundtable?.stanceId), verdictTurnContext(cfg, live, from, speaker)),
                identity: { singleShot: true },   // in-turn retry over synthesised messages: nothing here maps to a stored turn
                messages: [
                  ...viewFor(speaker, live, { mode: tMode, recentWindow: tWindow }),
                  ...(acc.trim() ? [{ role: 'assistant' as const, content: acc, ts: Date.now() } as RoundtableMessage] : []),
                  {
                    role: 'user',
                    content: continuation,
                    ts: Date.now(),
                  } as RoundtableMessage,
                ],
                onChunk: d => { acc += d; setActiveLen(acc.length); setStreaming(acc); },
                onCost: (usd, receipt) => { cost += usd; if (receipt) receipts.push(receipt); },
                onUsage: u => { usedIn += u.inputTokens; usedOut += u.outputTokens; },
                signal: ctrl.signal,
                trace: { actionId, surface: 'roundtable', kind: 'recovery', budget, requestedTranscriptMode: tMode },
                onFinishReason: (reason, cap) => { finishReason = reason; sentCap = cap ?? sentCap; },
                maxToolRounds: 1,
                tools: {},
              });
              seatFailed = false; turnFailure = undefined; failureReason = '';
            } catch (e) {
              bookEnded(e);
              if (acc.trim() && refusalScopeOf(e)) {
                /* v6.8.8.13 s2 (C3): the budget had no room left for the continuation. The answer he paid for stands, cut where it was,
                   and says so; it was filed as a seat that was never sent, and the other seats did not hear it. */
                finishReason = cutBy;
              } else {
              turnFailure = structuredConversationFailure(e, { provider: speaker, model }); failureReason = turnFailure.safeMessage;
              seatFailed = true;
              }
              // The retry is a courtesy. If it fails, the placeholder below is
              // still an honest record of what happened.
            }
          }
        }

        // A turn can legitimately be empty: v4.7's file tools mean a model may
        // emit only a tool call and no prose. That is a real event and worth
        // showing, so it is recorded with visible text rather than dropped.
        const terminal = shouldRecoverSeat(acc, toolCalls, finishReason);
        /* v6.8.8.13 s2 (C3): still at the cap after the one continuation. Said in the answer, not only in the seat's dot. */
        if (!seatFailed && terminal.failureClass === 'truncated') acc = `${acc.trim() ? `${acc}\n\n` : ''}${outputLimitNotice(sentCap)}`;
        setSeatOutcomes(prev => ({ ...prev, [speaker]: seatFailed ? 'failed' : terminal.failureClass === 'truncated' ? 'truncated' : terminal.recover ? 'unsettled' : 'success' }));
        const acc2 = acc.trim()
          ? acc
          : `_[${SPEAKER_META[speaker].label} used tools without adding anything to the conversation]_`;
        const msg: RoundtableMessage = {
          role: 'assistant', content: acc2, ts: Date.now(), speaker, researchTarget:seedMessage?.researchTarget,
          /* reissue C4 — this seat's answer carries the evidence it actually had (shared + seat reads so far). */
          ...(rtReceipt?{sourceReceipt:rtReceipt,sourceRefs:rtRefs.slice(0,40)}:{}),
          // Optional on the type, so every transcript saved before this build
          // simply renders no receipt rather than needing a migration (C6.5).
          ...(usedIn || usedOut ? { inputTokens: usedIn, outputTokens: usedOut } : {}),
          ...(cost > 0 ? { cost } : {}),
          receipt: combineBillingReceipts(receipts),
          ...(completedWarning?{deliveryWarning:completedWarning}:{}),
          participation:{status:seatFailed?(turnFailure?.sentToProvider ? 'failed' : 'skipped'):'completed',reason:failureReason||undefined},
          ...(turnFailure ? { failure: turnFailure } : {}),
          provider: speaker === 'anthropic' ? 'claude' : speaker, model,
          elapsedMs: Math.round(performance.now() - seatStartedAt),
          turnId,
          ...(toolEvents.length ? { toolEvents } : {}),
          /* v6.7.9.2 §11 (CP-03) — the turn's own safe work-log rows persist on the message (same
             representation Projects uses), so activity survives reload; the global log stays session-scoped. */
          ...((() => { const workLog = persistedTurnActivity(turnId); return workLog.length ? { workLog } : {}; })()),
          ...(produced.length ? { producedFiles: produced } : {}),
        };
        live = [...live, msg];
        appendMessage(project.id, chat.id, msg);
        if (ticketAsked && !ticketMade) {
          const t = await maybeCreateDraftFromReply(humanNow, acc2, { origin: { surface: 'roundtable', conversationId: chat.id, turnId, seat: SPEAKER_META[speaker].label, model }, sourceRefs: rtRefs });
          if (t) { ticketMade = true; setError(`Draft ticket ${t.id} added to Work Queue by ${SPEAKER_META[speaker].label}'s reply — review and confirm it before routing.`); }
        }
        /* v6.6.6.9 WS-C3 — a seat's bounded follow-up read goes on the shared
           blackboard for the seats after it (≤ 2 per seat, ≤ 4 per run). */
        if (sourceAuthorityRef.current?.tools.length && seatReadsServed < 4) {
          const reqs = parseSeatReadRequests(acc2).slice(0, 4 - seatReadsServed);
          if (reqs.length) {
            const served = await serveSeatReads(reqs, SPEAKER_META[speaker].label);
            seatReadsServed += reqs.length;
            context = `${context}\n\n${served.blocks.join('\n\n')}`;
            rtRefs = [...rtRefs, ...served.refs];
            setTurnSourceRefs(rtRoot, rtRefs, { surface: 'roundtable', conversationId: chat.id, seat: SPEAKER_META[speaker].label });
          }
        }
        addSpend(project.id, speaker, cost);
        const executionId = (receipts.length||usedIn||usedOut||cost>0) ? onSeatSpend?.({
          speaker, usd: cost, projectId: project.id, model, receipt: combineBillingReceipts(receipts),
          ...(usedIn || usedOut ? { inputTokens: usedIn, outputTokens: usedOut } : {}),
          wallMs: Math.round(performance.now() - seatStartedAt),
        }) : undefined;
        if (executionId) bridgeOutcome({ surface: 'roundtable', executionIds: [executionId], status: ctrl.signal.aborted ? 'abandoned' : seatFailed ? 'failed' : 'succeeded', projectId: project.id, conversationId: chat.id, taskId: turnId, failureClass: seatFailed && !ctrl.signal.aborted ? 'seat-failed' : undefined });
        /* v6.8.2.2 — Advisory: ONE loud, nonblocking notice when known ledger spend crosses the target. */
        if (!enforce && !advisoryAlerted && posture.targetUsd > 0) {
          const snap = budgetSnapshot(budget);
          if (snap.settledKnownUsd >= posture.targetUsd - 1e-9) { advisoryAlerted = true; if (budgetPresentationRef.current === presentationScope) setSpendNotice(`Advisory: known spend $${snap.settledKnownUsd.toFixed(4)} passed your $${posture.targetUsd.toFixed(2)} target. Continuing authorized work — charges may exceed the target${snap.exposures.some(x => x.amountUsd == null) ? ', and some charges are still unresolved' : ''}.`); }
        }
        setActiveTurn(undefined);
        setStreaming('');
        if (ctrl.signal.aborted) break;
      }
    } finally {
      if(live.slice(lastHumanIndex(live)+1).some(m=>m.participation?.status==='completed')&&live.slice(lastHumanIndex(live)+1).some(m=>m.participation?.status==='skipped'))setError('');
      /* v6.8.2.2 Lane B — at most ONE operation-level stop explanation, with the unsent seats summarized compactly. */
      if (operationStop) {
        const recent = live.slice(lastHumanIndex(live) + 1);
        setError(operationStopSummary(operationStop, recent.filter(m => m.participation?.status === 'skipped').map(m => SPEAKER_META[m.speaker as Speaker]?.label ?? String(m.speaker))));
      }
      setNowSpeaking(null);
      setStreaming('');
      setRunning(false);
      abortRef.current = null;
    }
  }

  function send() {
    if (!input.trim() || running || !project || !chat) return;
    if(cfg.execution&&(!cfg.builder||!cfg.participants.includes(cfg.builder))){setError('Choose a participating Producer before starting table execution.');return;}
    if (editorialActive && editorialWarning) setError(editorialWarning);
    const msg: RoundtableMessage = { role: 'user', content: input.trim(), ts: Date.now(), researchTarget:research.take(input.trim()) };
    setInput('');
    scrollToBottom();   // v5.4.1 — sending always returns you to the bottom
    void runDebate(msg);
  }

  /**
   * v4.7 — the file-tool executor, curried by speaker so permission is decided
   * HERE and not inferred from whatever the model claims to be.
   *
   * Every branch returns a STRING the model reads. Refusals are returned as
   * ordinary results rather than thrown: a reviewer that tries to write should
   * be told "you are not the builder" and carry on reviewing, not crash the
   * turn for everyone else.
   */
  /* ── v5.3.1 — SEAT TOOLS ────────────────────────────────────────────────
     A seat's custom functions are the project's file tools plus this app's tools.
     They ride one channel because that is what the wire offers, and they are
     kept apart here rather than there.

     `PROXY_BASE` matters: `toolsForRequest` asks `providerSupportsTools(apiBase)`
     before offering anything, so a seat on a provider that cannot take custom
     functions is handed an empty list and behaves exactly as it did before this
     build. That is the honest failure mode, and it is the existing one. */
  /* v6.4.2 — resolved once per render from the connection registry. Thin by
     design: the rules live in utils/rosters.ts so this file cannot drift from
     the Hub picker the way three tool-flag filters once drifted (see v5.3.0
     note below). */
  const rtConnections = connections;
  const seatRoster = (speaker: Speaker, current: string) => {
    const candidates = models[speaker] ?? [];
    const withCurrent = current && !candidates.some(m => m.id === current)
      ? [...candidates, { id: current, label: current }]
      : candidates;
    const id = providerIdForSpeaker(speaker);
    return resolveRoster(id, withCurrent, rtConnections.find(c => c.id === id));
  };

  const PROXY_BASE: Record<Speaker, string> = {
    xai: '', gpt: '/openai', gemini: '/gemini', kimi: '/kimi', anthropic: '/anthropic',
    /* v6.4.2 — DeepSeek and Z.ai proxy through static dev paths. Alibaba's host
       is derived from the connected workspace and region, so it has no static
       base; its adapter builds an absolute URL and `providerSupportsTools`
       therefore sees an empty base, which is the honest existing failure mode
       rather than a wrong proxy path. */
    deepseek: '/deepseek', zai: '/zai', alibaba: '',
  };

  const sourceAuthorityRef=useRef<LocaiSourceAuthority|null>(null);
  function seatToolsFor(speaker: Speaker, model: string) {
    const files = projects.find(p => p.id === activeProjectId)?.files ?? [];
    const fileSide = files.length ? fileToolsFor(cfg, speaker) : [];
    const appSide = onRunAppTool
      ? toolsForRequest(model, PROXY_BASE[speaker], {
        memory: true, writer: SPEAKER_META[speaker].label,
      })
      : [];
    return [...fileSide, ...(supportsTools(model)?sourceAuthorityRef.current?.tools??[]:[]), ...appSide];
  }

  function runSeatTool(speaker: Speaker, model: string, turnId: string, onProduced?: (file: import('../types').ProducedFile) => void) {
    const file = runFileTool(speaker, onProduced);
    return async (name: string, args: Record<string, unknown>): Promise<string> => {
      /* `FILE_TOOL_NAMES` is derived from the schema, so a hit really is one of
         the three literals `runFileTool` accepts — but a Set<string> cannot tell
         the compiler that. The cast is narrow and the guard above is the proof. */
      if(SOURCE_TOOL_NAMES.has(name))return sourceAuthorityRef.current?.run(name,args)??'LocAI Source not authorized';
      if (FILE_TOOL_NAMES.has(name)) return file(name as 'list_files' | 'search_sources' | 'read_file' | 'write_file', args);
      if (!onRunAppTool) {
        return 'That tool is not available at this table.';
      }
      /* Through `runClientTool` like every other surface, so the memory sandbox,
         the approval card, the work-log row and the provenance stamp all apply
         without this file knowing about any of them. The scope is this seat, so
         the card appears under the seat that asked. */
      return runClientTool({
        name, args,
        provider: approvalScopeFor(speaker),
        providerLabel: SPEAKER_META[speaker].label,
        model,
        run: (tool, input, onImage, by, askedBy) => onRunAppTool(tool,
          tool === 'add_note' ? { ...input, __locaiTurnId: turnId } : input, onImage, by, askedBy),
        /* v5.4.0 — one tier for the whole table, shared by every seat. Seats can
           read each other's notes on purpose — that is what makes a roundtable
           cumulative rather than five parallel monologues — and the manifest
           names the writer on every line so it is never a mystery whose note it
           is. Keyed on the SESSION, so a new session starts clean. */
        surface: { kind: 'roundtable', id: activeChatId || 'default' },
        /* v5.3.2 — the picture appears in the seat's own turn. Without a sink it
           went to the Gallery and the seat only said that it had made one. */
        onImage: (uri) => setSeatImages(prev => [...prev, uri]),
      });
    };
  }

  function runFileTool(speaker: Speaker, onProduced?: (file: import('../types').ProducedFile) => void) {
    return async (name: string, args: Record<string, unknown>): Promise<string> => {
      const proj = projects.find(p => p.id === activeProjectId);
      if (!proj) return 'No project is open, so there are no files to work with.';
      const files = proj.files ?? [];

      if (name === 'list_files') {
        if (!files.length) return 'The project has no files yet.';
        return files
          .map(f => `${f.name} — ${f.text.length.toLocaleString()} characters${f.source === 'model' ? ' (written here)' : ''}`)
          .join('\n');
      }

      if (name === 'read_file') {
        // v6.1.1 — one paged reader for Projects, the Roundtable and the Hub.
        return readFileForTool(files, project?.files ?? files, args);
      }

      if (name === 'search_sources') {
        /* v6.4.7 (§5) — the real seat tool path reaches the prepared index.
           `files` is already the authorized/scoped set, so preparation cannot
           widen what a seat may see. */
        const outcome = await searchPreparedProjectSources(
          files, String(args.query ?? ''), Number(args.limit) || 10, searchProjectSources,
        );
        return outcome.text;
      }

      if (name === 'write_file') {
        // The permission check is on the SPEAKER the loop is running, not on
        // anything in the arguments. A model cannot talk its way into this.
        if (cfg.builder !== speaker) {
          return `You are not the Producer for this Roundtable — ${cfg.builder ? SPEAKER_META[cfg.builder].label : 'nobody'} is. `
            + `Describe the change you want instead and they can make it.`;
        }
        const fname = String(args.name ?? '').trim();
        const content = String(args.content ?? '');
        const why = String(args.why ?? '').trim() || 'no reason given';
        if (!fname) return 'write_file needs a file name.';
        if (!content) return 'write_file needs content. To empty a file, write a single space and say so.';

        const { files: next, created, refused } = applyFileWrite(files, fname, content, SPEAKER_META[speaker].label, why);
        if (refused) return refused;
        const written = next.find(f => f.name === fname)!;
        onProduced?.({ name: fname, bytes: new TextEncoder().encode(content).length, version: written.revisions?.length ?? 0, by: 'write_file', projectId: proj.id, created });
        patchProject(proj.id, { files: next });
        setFileLog(l => [{ at: Date.now(), by: speaker, name: fname, why, created }, ...l].slice(0, 40));
        return created
          ? `Created ${fname} (${content.length.toLocaleString()} characters).`
          : `Updated ${fname} (${content.length.toLocaleString()} characters). The previous version is kept.`;
      }

      return `Unknown tool "${name}".`;
    };
  }

  async function handleFiles(list: FileList | null) {
    if (!list?.length || !project) return;
    const { files, rejected: rej } = await extractFiles(Array.from(list));
    setRejected(rej);
    if (files.length) patchProject(project.id, { files: [...project.files, ...files] });
    if (fileRef.current) fileRef.current.value = '';
  }


    const onRenameWorkspace = (id:string,child?:string)=>{const p=projects.find(x=>x.id===id);if(!p)return;const old=child?p.chats.find(x=>x.id===child)?.title:p.name;const name=window.prompt('Rename',old)?.trim();if(!name)return;patchProject(id,child?{chats:p.chats.map(c=>c.id===child?{...c,title:name}:c)}:{name});};
  const onDeleteWorkspace = (id:string,child?:string)=>{const p=projects.find(x=>x.id===id);if(!p||!window.confirm(`Delete ${child?'conversation':'parent and all conversations'}? Export first if needed.`))return;if(child){const left=p.chats.filter(c=>c.id!==child);const chats=left.length?left:[newChat('Session 1')];patchProject(id,{chats,lastActiveChatId:chats[0].id});if(activeProjectId===id&&activeChatId===child)setActiveChatId(chats[0].id);}else{const left=projects.filter(x=>x.id!==id);setProjects(left);if(activeProjectId===id){setActiveProjectId(left[0]?.id??'');setActiveChatId(left[0]?.chats[0]?.id??'');}}};
  const actionsWorkspace = (id:string,child:string)=>{const p=projects.find(x=>x.id===id),c=p?.chats.find(x=>x.id===child);return p&&c?<><ExportButton compact disabled={!c.messages.length} bundle={()=>({title:`${p.name} — ${c.title}`,surface:'Roundtable',systemPrompt:p.systemPrompt,messages:c.messages.map(m=>exportMessageFrom(m as unknown as Record<string,unknown>))})}/>{onGenerated&&<button className="btn btn-ghost btn-icon" title="Save to Gallery" disabled={!c.messages.length} onClick={()=>onGenerated(buildTranscriptEntry({title:`${p.name} — ${c.title}`,surface:'Roundtable',provider:'Roundtable',messages:c.messages.map(m=>({role:m.role,content:m.content}))}))}>▦</button>}</>:null;};
  useEffect(() => {
    if (!active) return;
    publishWorkspaceNavigation({kind:'roundtable',parentTitle:project?.name ?? 'Roundtable',headerActions:project?<><button className="btn btn-ghost pw-home-button workspace-parent-pill" title="Rename workspace" aria-label={`Rename ${project.name}`} onClick={()=>onRenameWorkspace(project.id)}>✎ Rename</button><button className="btn btn-ghost pw-home-button workspace-parent-pill" title="Delete workspace" aria-label={`Delete ${project.name}`} onClick={()=>onDeleteWorkspace(project.id)}>× Delete</button><button className={`btn btn-ghost pw-home-button workspace-parent-pill ${view==='home'?'on':''}`} onClick={()=>setView('home')}>⌂ Home / Overview</button></>:undefined,headerMeta:project?`${project.chats.length} sessions · ${project.files.length} files`:undefined,content:<WorkspaceParentNav kind="Roundtable" items={projects} selectedParent={activeProjectId} selectedChild={activeChatId} newName={newName} onNewName={setNewName} onCreate={createProject} canCreate={projects.length < MAX_ROUNDTABLES} childLimit={MAX_SESSIONS_PER_ROUNDTABLE}
      onSelect={(id,child)=>{const p=projects.find(x=>x.id===id);if(!p)return;const c=p.chats.find(x=>x.id===(child??p.lastActiveChatId))??p.chats[0];setActiveProjectId(id);setActiveChatId(c?.id??'');patchProject(id,{lastActiveChatId:c?.id});setView('chat');}}
      onNewChild={id=>{const p=projects.find(x=>x.id===id);if(!p||p.chats.length>=MAX_SESSIONS_PER_ROUNDTABLE)return;const c=newChat(`Session ${p.chats.length+1}`);patchProject(id,{chats:[...p.chats,c],lastActiveChatId:c.id});setActiveProjectId(id);setActiveChatId(c.id);setView('chat');}}



    />});
  }, [active,projects,activeProjectId,activeChatId,newName,view,onGenerated]);
  if (!loaded) return <div style={{ fontSize: 12, color: 'var(--text-dimmer)', padding: 20 }}>Loading…</div>;

  if (!project) {
    return (
      <div className="card" style={{ maxWidth: 560 }}>
        <div className="card-title">Roundtable</div>
        <div className="card-subtitle">
          {/* v5.1.3 — was "up to four models". The seat count is the roster,
              which depends on which keys are stored. */}
          One conversation, up to {available.length} model{available.length === 1 ? '' : 's'}. They hear each other and answer in turn — each gets
          {' '}{roundsFor(cfg)} turn{roundsFor(cfg) === 1 ? '' : 's'} before the floor comes back to you.
        </div>
<p className="ph-hint">{projects.length ? 'Choose a Roundtable in the sidebar to open its sessions.' : 'Choose ＋ New Roundtable in the sidebar to create your first roundtable.'}</p>
      </div>
    );
  }

  const used = roundsUsed(cfg, transcript, lastHumanIndex(transcript));
  const floorIsYours = !running && cfg.participants.every(p => (used[p] ?? 0) >= roundsFor(cfg)) && transcript.length > 0;

  return (
    <div style={{
      display: 'flex', gap: 14, alignItems: 'stretch',
      // v4.3.8 — was `height: calc(100vh - 52px - 56px)`. That magic number
      // budgeted for the topbar and nothing else: it did not count the
      // StudioPageHeader rendered as a sibling above us, .main-content's own
      // padding, or its 20px flex gap. The result overshot the available box by
      // ~99px, and because the page rule sets `overflow: hidden`, the clipped
      // band was exactly where the composer lives at bottom:0. Take the
      // remaining height from the flex parent instead of guessing at it — the
      // same shape the Gallery uses (handoff 3.11).
      flex: 1, minHeight: 0, height: '100%', overflow: 'hidden',
    }}>

      {/* Transcript */}
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', minHeight: 0, position: 'relative', overflow: 'hidden' }}>

        <div className="pw-head workspace-session-row"><button type="button" className="workspace-child-title" onClick={()=>setView('chat')} title={chat?.title}>{chat?.title || 'Untitled session'}</button>{chat&&<div className="workspace-child-actions">{actionsWorkspace(project.id,chat.id)}<button className="btn btn-ghost btn-icon" title={chat.archived?'Restore':'Archive'} aria-label={`${chat.archived?'Restore':'Archive'} ${chat.title}`} onClick={()=>patchProject(project.id,{chats:project.chats.map(c=>c.id===chat.id?{...c,archived:!c.archived}:c)})}>{chat.archived?'↶':'⌑'}</button><button className="btn btn-ghost btn-icon" title="Rename" aria-label={`Rename ${chat.title}`} onClick={()=>onRenameWorkspace(project.id,chat.id)}>✎</button><button className="btn btn-ghost btn-icon" title="Delete" aria-label={`Delete ${chat.title}`} onClick={()=>onDeleteWorkspace(project.id,chat.id)}>×</button></div>}<div className="workspace-seat-spend">
          {[...new Set([...cfg.participants,...Object.keys(spendProjection.seats).filter(p=>speakerMeta(p))])].map(p => (
            <span data-seat-spend={p} key={p} style={{
              fontSize: 10.5, fontWeight: 650, borderRadius: 999, padding: '3px 9px',
              background: `color-mix(in srgb, ${speakerMeta(p)?.tint??'var(--accent)'} 14%, transparent)`,
              color: speakerMeta(p)?.tint,
              opacity: nowSpeaking && nowSpeaking !== p ? 0.45 : 1,
            }}>
              {speakerMeta(p)?.label} {used[p as Speaker] ?? 0}/{roundsFor(cfg)}
              {spendProjection.seats[p] ? ` · ${fmtUsd(spendProjection.seats[p].usd)}${spendProjection.seats[p].unknown?' + Unknown':''}${spendProjection.seats[p].knownPartialUsd?` · known partial dimensions ${fmtUsd(spendProjection.seats[p].knownPartialUsd)}`:''}` : ''}
            </span>
          ))}
          <span style={{ flex: 1 }} />
          <span style={{ fontSize: 11, color: 'var(--text-dimmer)' }}>
            Roundtable total <strong style={{ color: 'var(--text-dim)' }}>{fmtUsd(projectSpend)}</strong>
          </span>
          </div>
        </div>


        {view==='home'&&<div className="ph pane-glass" data-roundtable-home>
          <section className="ph-brief"><div className="ph-brief-head"><h2 title={project.name}>{project.name}</h2><span>{project.chats.length} sessions · {project.files.length} sources · {fmtUsd(projectSpend)} known spend</span></div><label className="ph-label" htmlFor={`rt-objective-${project.id}`}>Table brief / objective</label><textarea id={`rt-objective-${project.id}`} className="ph-objective" value={project.objective??''} onChange={e=>patchProject(project.id,{objective:e.target.value})} placeholder="What should this table resolve or produce?"/>{project.systemPrompt&&<p className="ph-hint">{project.systemPrompt}</p>}</section>
          <div className="ph-grid roundtable-home-grid">
            <section className="ph-card"><header><h3>Sessions</h3><button className="ph-link" disabled={project.chats.length>=MAX_SESSIONS_PER_ROUNDTABLE} onClick={()=>{const c=newChat(`Session ${project.chats.length+1}`);patchProject(project.id,{chats:[...project.chats,c],lastActiveChatId:c.id});setActiveChatId(c.id);setView('chat');}}>＋ New session</button></header>{project.chats.map(c=><button className="ph-row" key={c.id} onClick={()=>{setActiveChatId(c.id);patchProject(project.id,{lastActiveChatId:c.id});setView('chat');}}><span className="ph-row-main">{c.title}</span><span className="ph-row-meta">{c.messages.length} turns</span></button>)}</section>
            <section className="ph-card"><header><h3>Shared files / sources</h3><button className="ph-link" onClick={()=>setPane('files')}>Manage</button></header>{project.files.length?project.files.map(f=><div className="ph-row" key={f.id}><span className="ph-row-main">{f.name}</span></div>):<p className="ph-empty">No shared files yet.</p>}</section>
            <section className="ph-card"><header><h3>Participants / Producer</h3><button className="ph-link" onClick={()=>setPane('panel')}>Configure</button></header>{cfg.participants.map(p=><div className="ph-row" key={p}><span className="ph-row-main">{speakerMeta(p)?.label} · {cfg.models[p]??'Default model'}{cfg.builder===p?' · Producer':''}</span></div>)}{!cfg.builder&&<p className="ph-empty">No Producer selected.</p>}</section>
            <section className="ph-card"><header><h3>Recorded spend</h3></header><div className="ph-row ph-static"><strong className="ph-row-main">Known subtotal</strong><strong className="ph-row-meta">{fmtUsd(projectSpend)}</strong></div>{Object.entries(spendProjection.seats).map(([p,s])=><div className="ph-row ph-static" key={p}><span className="ph-row-main">{speakerMeta(p)?.label??p}</span><span className="ph-row-meta">{fmtUsd(s.usd)}{s.unknown?' + Unknown':''}{s.knownPartialUsd?` · known partial dimensions ${fmtUsd(s.knownPartialUsd)}`:''}</span></div>)}</section>
            {!!project.artifacts?.length&&<section className="ph-card"><header><h3>Artifacts / outputs</h3><button className="ph-link" onClick={()=>setPane('files')}>Files</button></header><p>{project.artifacts.length} recorded artifact references. Open Files to inspect available outputs.</p></section>}
            <section className="ph-card"><header><h3>Recent activity</h3></header>{[...project.chats].sort((a,b)=>b.updatedAt-a.updatedAt).slice(0,6).map(c=><button type="button" className="ph-row" key={c.id} onClick={()=>{setActiveChatId(c.id);patchProject(project.id,{lastActiveChatId:c.id});setView('chat');}}><span className="ph-row-main">{c.title}</span><span className="ph-row-meta">{new Date(c.updatedAt).toLocaleString()}</span></button>)}</section>
          </div>
        </div>}

                {spendNotice ? <div className="context-banner" data-spend-notice role="status"><strong>Spend target passed</strong> · {spendNotice}</div> : null}
                {(()=>{const recent=transcript.slice(lastHumanIndex(transcript)+1).filter(m=>m.role==='assistant');const p=roundtableParticipation(recent,cfg.participants.length);return !running&&(p.skipped||p.failed)?<div className="context-banner" data-partial-success role="status"><strong>{p.completed ? 'Completed with partial participation' : 'No completed contributions'}</strong> · <span data-participation-equation>{p.completed} completed · {p.skipped} skipped · {p.failed} failed · {p.configured} configured</span>{p.delivered?' · Deliverables from this run are in Files.':''}</div>:null;})()}
        {/* Spend chips are pinned above the transcript, not scrolled with it —
            the number you want while reading is the running one. */}
        {sendPicker && project && onStartHubJob && (
          <HubSheet title="Send to Hub" subtitle={`${project.name} · a brief for the Hub; this Roundtable is not changed`} onClose={() => setSendPicker(null)}
            footer={<>
              <button className="btn btn-ghost" onClick={() => setSendPicker(null)}>Cancel</button>
              {onStartHubJob && roomBrief && (() => {
                /* Gate 9 — the picked files travel as job files (held on this Mac until Go), within the attach limits. */
                /* A room file is already text (a PDF or Word file was extracted when it was added), so it travels as text. */
                const picked = mergeWithinLimits([], project.files.filter(f => sendPicker.includes(f.id)).map(f => { const name = attachName(f.name); return { name: /\.(pdf|docx)$/i.test(name) ? `${name}.txt` : name, text: f.text ?? '', bytes: new TextEncoder().encode(f.text ?? '').length }; }));
                return <>
                  {picked.problems.map(p => <span key={p} className="hub-fine" data-rt-brief-file-problem>{p}</span>)}
                  <Button variant="primary" data-rt-brief-start disabled={!roomBrief.ask.trim()} title="Start a Hub job from this brief, as the Hub's one box does. The Lead plans first (a small paid turn); nothing runs until you press Go there."
                    onClick={() => {
                      /* reissue E2, kept by Gate 9 — the ACTUAL source evidence behind this room's latest answers (never empty by construction)
                         travels with the brief as the job's structured Roundtable hand-off, which the Lead's planning turn already renders. */
                      const lastHuman = [...(chat?.messages ?? [])].map((m, i) => ({ m, i })).reverse().find(x => !x.m.speaker)?.i ?? -1;
                      const evidence = [...new Map((chat?.messages ?? []).slice(lastHuman + 1).flatMap(m => m.sourceRefs ?? []).map(r => [`${r.path}:${r.lineStart}:${r.seat ?? ''}`, r])).values()].slice(0, 40);
                      const open = linesOf(roomBrief.open);
                      const handoff: RoundtableHandoff = { version: 1, outcome: roomBrief.ask.trim(), evidence, dissent: open.slice(0, 12), files: picked.accepted.map(f => ({ name: f.name })), origin: { surface: 'roundtable', conversationId: chat?.id, turnId: [...(chat?.messages ?? [])].reverse().find(m => m.turnId)?.turnId } };
                      onStartHubJob({ name: `${project.name} → crew`, ask: roomBrief.ask.trim(), acceptance: linesOf(roomBrief.acceptance), open, files: picked.accepted, handoff });
                      setSendPicker(null); setRoomBrief(null);
                    }}>Start in the Hub</Button>
                </>;
              })()}
            </>}>
            {roomBrief && <RoundtableBriefFields draft={roomBrief} onChange={setRoomBrief} />}
            {!!project.files.length && <p className="hub-fine">Files to send with it:</p>}
            {project.files.map(f => (
              <label key={f.id} className="hub-fine" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input type="checkbox" checked={sendPicker.includes(f.id)} onChange={e => setSendPicker(prev => (prev ?? []).filter(x => x !== f.id).concat(e.target.checked ? [f.id] : []))} />
                {f.name} <span>({(f.text ?? '').length} chars)</span>
              </label>
            ))}
            <div className="hub-fine">Only this brief and the files you pick go to the Hub — never the whole transcript. They stay on this Mac until you press Go on the job.</div>
          </HubSheet>
        )}
        <LabDraftNotice prompt={labDraft} onAppend={() => { if (labDraft) setInput(prev => `${prev}\n\n${labDraft}`); setLabDraft(null); }} onDismiss={() => setLabDraft(null)} />
        {chat && (handoffLinks[chat.id] || chat.ticketIds?.length || handoffPending) ? (() => {
          const link = handoffLinks[chat.id] ?? { ticketIds: chat.ticketIds ?? [] };
          const last = [...transcript].reverse().find(m => m.speaker && m.content.trim());
          /* v6.8.8.5 session 5 (#63): the whole room, every seat's latest reply since the ticket was linked. */
          const room = roomFindings(transcript, cfg.participants, sp => speakerMeta(sp)?.label ?? sp, link.sinceIndex ?? 0);
          return (
            <HandoffBanner key={chat.id} linked={link} pendingText={handoffPending}
              onReplace={() => { if (handoffPending) setInput(handoffPending); setHandoffPending(null); }}
              onAppend={() => { if (handoffPending) setInput(prev => `${prev}\n\n${handoffPending}`); setHandoffPending(null); }}
              onDismissPending={() => setHandoffPending(null)}
              latestReply={last ? { raw: last.content, provider: last.speaker, model: last.model } : null}
              onAttach={() => last ? attachReplyAsDiagnosis({ ticketIds: link.ticketIds, raw: last.content, surface: 'roundtable', surfaceId: project?.id, provider: last.speaker, model: last.model, dossier: link.dossier, independent: link.independent }) : 0}
              roomFindings={room}
              onAttachRoom={() => room ? attachReplyAsDiagnosis({ ticketIds: link.ticketIds, raw: room.text, surface: 'roundtable', surfaceId: project?.id, provider: 'roundtable', model: room.models.join(', '), dossier: link.dossier, independent: link.independent }) : 0}
              onUnlink={() => {
                setHandoffLinks(prev => { const next = { ...prev }; delete next[chat.id]; return next; });
                setProjects(prev => prev.map(p => p.id !== project?.id ? p : { ...p, chats: p.chats.map(c => c.id !== chat.id ? c : { ...c, ticketIds: [] }), updatedAt: Date.now() }));
              }}
            />
          );
        })() : null}
        <div hidden={view==='home'} className="pane-glass rt-transcript" data-transcript-clearance={composerH} ref={scrollRef} style={{
          // v5.0.2 — glass.
          flex: 1, minHeight: 0, overflowY: 'auto', borderRadius: 14,
          // v4.8.1: only reserve the Continue banner height when it is actually
          // present. Permanent +56 left a dead band under the last bubble and
          // made the cutoff look intentional. Composer clearance alone is enough
          // the rest of the time; the banner lives inside the scroll so it cannot
          // be covered.
          padding: '14px', marginBottom: composerH, scrollPaddingBottom: 14, display: view==='home'?'none':'flex', flexDirection: 'column', gap: 10,
        }}>
          {transcript.length === 0 && (
            <div style={{ fontSize: 12, color: 'var(--text-dimmer)', margin: 'auto', textAlign: 'center', maxWidth: 340, lineHeight: 1.6 }}>
              Put a question to the room. Each model answers in turn, hearing what the others said —
              {' '}{roundsFor(cfg)} turn{roundsFor(cfg) === 1 ? '' : 's'} each, then it comes back to you.
            </div>
          )}
          {(() => { const rv = roomVerdict(stanceById(project?.roundtable?.stanceId), cfg, transcript, lastHumanIndex(transcript)); return rv && (rv.verdict || rv.dissents.length) ? (
            <div className="hub-fine" data-room-verdict={rv.verdict?.verdict ?? 'none'} style={{ order: 99 }}>
              Room verdict (chair {rv.chair ? SPEAKER_META[rv.chair].label : '—'}): <b>{rv.verdict?.verdict ?? 'not stated'}</b>{rv.dissents.length ? ` · dissent: ${rv.dissents.map(d => `${SPEAKER_META[d.seat].label} — ${d.text}`).join('; ')}` : ''}
              {/* Gate 9 — a READY_FOR_HUB verdict offers the brief. */}
              {rv.verdict?.verdict === HUB_READY_VERDICT && onStartHubJob && !running && <> · <Button variant="secondary" size="sm" data-rt-ready-for-hub onClick={openSendToHub}>Send to Hub as a brief</Button></>}
            </div>) : null; })()}
          {transcript.map((m, i) => {
            const meta = speakerMeta(m.speaker);
            const verdict = m.content ? readVerdict(m.content) : null;
            return (
              <div key={i} style={{ alignSelf: meta ? 'flex-start' : 'flex-end', maxWidth: '86%' }}>
                {meta && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
                    <span style={{
                      width: 18, height: 18, borderRadius: 999, fontSize: 9.5, fontWeight: 700,
                      background: meta.tint, color: '#fff',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>{meta.short}</span>
                    <span style={{ fontSize: 11, fontWeight: 650, color: meta.tint }}>{meta.label}</span>
                  </div>
                )}
                <div style={{
                  fontSize: 13, lineHeight: 1.55, borderRadius: 12, padding: '9px 13px', userSelect: 'text',
                  background: meta ? `color-mix(in srgb, ${meta.tint} 9%, var(--bg3))` : 'var(--accent-bg)',
                  borderLeft: meta ? `2px solid ${meta.tint}` : 'none',
                }}>
                  {m.researchTarget&&<ResearchTargetPill target={m.researchTarget} result={m.role==='assistant'?{text:m.content,events:m.toolEvents,provider:m.speaker,model:m.model,turnId:m.turnId,incomplete:!!m.failure||m.participation?.status==='failed'||m.participation?.status==='skipped'}:undefined}/>}
                  {m.role === 'assistant'
                    ? <InterleavedTurn turn={m.turnId} content={m.content} activity={m.workLog} evidence={m.toolEvents} />
                    : <MessageContent text={m.content} />}
                  {/* v6.7.9.2 §8 (CP-02) shared tool disclosure; v6.8.3.1 GEM-01 — inside this seat's bubble, owned by its turn. */}
                  {m.role === 'assistant' && <div data-roundtable-tool-proof={m.turnId}><ConversationEvidence message={m}/></div>}
                </div>
                {/* v5.2.6.1 — the same receipt every chat turn carries, and the
                    same activity rows. Ty: carry the chat formatting, subtext,
                    response details and tooling forward — and honour that the
                    seats differ, which is why the figures are per SEAT and the
                    rows are stamped with the seat that produced them. */}
                {m.role === 'assistant' && !m.receipt && (m.inputTokens != null || m.elapsedMs != null) && (
                  <div style={{
                    fontSize: 10, color: 'var(--text-dimmer)', marginTop: 5,
                    fontFamily: 'var(--font-mono)',
                  }}>
                    {m.inputTokens != null
                      && `${m.inputTokens.toLocaleString()} in · ${(m.outputTokens ?? 0).toLocaleString()} out`}
                    {m.elapsedMs != null
                      && `${m.inputTokens != null ? ' · ' : ''}${(m.elapsedMs / 1000).toFixed(1)}s`}
                    {m.cost != null && m.cost > 0 && ` · ${fmtUsd(m.cost)}`}
                  </div>
                )}
                {verdict && (
                  <div style={{ fontSize: 10.5, color: meta?.tint, marginTop: 3 }}>
                    ⚖ {verdict.verdict} · confidence {verdict.confidence}
                  </div>
                )}
                {!!m.ts && (
                  <div style={{ fontSize: 10, color: 'var(--text-dimmer)', marginTop: 3 }}
                    title={new Date(m.ts).toLocaleString()}>
                    {new Date(m.ts).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </div>
                )}
              </div>
            );
          })}
          {nowSpeaking && (
            <div style={{ alignSelf: 'flex-start', maxWidth: '86%' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
                <span style={{
                  width: 18, height: 18, borderRadius: 999, fontSize: 9.5, fontWeight: 700,
                  background: SPEAKER_META[nowSpeaking].tint, color: '#fff',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  animation: 'pulse 1.4s ease-in-out infinite',
                }}>{SPEAKER_META[nowSpeaking].short}</span>
                <span style={{ fontSize: 11, fontWeight: 650, color: SPEAKER_META[nowSpeaking].tint }}>
                  {SPEAKER_META[nowSpeaking].label} is answering…
                </span>
              </div>
              <div style={{
                fontSize: 13, lineHeight: 1.55, borderRadius: 12, padding: '9px 13px',
                userSelect: 'text',
                background: `color-mix(in srgb, ${SPEAKER_META[nowSpeaking].tint} 9%, var(--bg3))`,
                borderLeft: `2px solid ${SPEAKER_META[nowSpeaking].tint}`,
              }}>{streaming ? <InterleavedTurn turn={`rt-${nowSpeaking}`} content={streaming} /> : '…'}
                {seatImages.map((uri, i) => (
                  <img key={i} src={uri} alt="" className="seat-img" />
                ))}
                <TurnPulse speaker={nowSpeaking} live label="Working…" />
              </div>
            </div>
          )}

          {/* v5.3.1 — one host per seat, in the transcript where the turn is.
              A roundtable runs its speakers in sequence, so at most one is ever
              waiting; scoping per seat anyway means the card names who asked,
              and it is the shape the Hub's parallel roles will need. */}
          {available.map(sp => (
            <ApprovalHost key={sp} scope={approvalScopeFor(sp)} layout="compact" />
          ))}
          {/* Sits below the last response and scrolls with it. Previously this
              floated above the composer at a measured offset and got buried
              twice — inside the transcript it cannot be covered at all. */}
          {floorIsYours && (
            <div style={{
              padding: '9px 12px', borderRadius: 10, fontSize: 11.5, lineHeight: 1.5,
              background: 'var(--accent-bg)', color: 'var(--accent-text)',
              display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap',
            }}>
              <span style={{ flex: 1 }}>
                Everyone has used their {roundsFor(cfg)} turn{roundsFor(cfg) === 1 ? '' : 's'}. The floor is yours — steer them, or let them carry on.
              </span>
              <button className="btn btn-ghost" style={{ fontSize: 11 }}
                onClick={() => void runDebate({ role: 'user', content: 'Continue.', ts: Date.now() })}>
                Continue anyway
              </button>
            </div>
          )}
        </div>

        {deliveryRetry && <button className="pill-btn" onClick={() => { const retry=deliveryRetry; void retry().then(()=>{setError('');setDeliveryRetry(null);}).catch(e=>setError(`Import retry failed: ${String(e)}`)); }}>Retry completed output import</button>}
        {error && (
          <div className="error-banner" style={{ position: 'absolute', left: 0, right: 0, bottom: composerH + 8, zIndex: 4, userSelect: 'text' }}><ConversationFailureView failure={structuredConversationFailure(error)}/></div>
        )}

        {/* v4.3.5.1: glass pill + transcript mode + live estimate */}
        <div hidden={view==='home'} ref={composerRef} data-tai-avoid style={{ position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 5 }}>
          <div className="chat-composer-pill" onMouseDown={focusComposer} style={{ padding: 12 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
              {research.controls}
              <textarea ref={composerTextRef} value={input} onChange={e => setInput(e.target.value)}
                /* v5.3.1 — Enter sends, Shift+Enter newlines, same as every
                   other composer in the app. Cmd/Ctrl+Enter still works so a
                   habit built on the old behaviour is not punished. */
                onKeyDown={e => {
                  if (e.key !== 'Enter') return;
                  if (e.shiftKey) return;
                  e.preventDefault();
                  send();
                }}
                rows={1} placeholder="Put a question to the room…  (⌘/Ctrl + Enter)"
                style={{
                  flex: 1, background: 'transparent', border: 'none', outline: 'none', resize: 'none',
                  fontSize: 13, color: 'var(--text)', fontFamily: 'var(--font-sans)', lineHeight: 1.5,
                  padding: '5px 0', minHeight: 22, maxHeight: 200, overflowY: 'auto', boxShadow: 'none',
                }} />
              {running ? (
                <button className="btn btn-ghost" style={{ fontSize: 12, color: 'var(--red, #dc2626)', flexShrink: 0 }}
                  onClick={() => abortRef.current?.abort()}>✕ Stop</button>
              ) : (
                <button className="btn btn-primary" style={{ fontSize: 12, flexShrink: 0, borderRadius: 999, padding: '8px 14px' }}
                  disabled={!input.trim() || cfg.participants.length === 0} onClick={send}>Ask the room</button>
              )}
            </div>
            <div data-composer-options="roundtable" style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 8, alignItems: 'center' }}>
            <LocaiSourceControl mode={cfg.locaiSource??'auto'} onChange={locaiSource=>patchRoundtable({locaiSource})} surface="roundtable-composer"/>
              {cfg.participants.length > 0 && (() => {
                /* v6.8.2 Lane I — economics as composer-option pills, not an accounting paragraph. Same canonical
                   authority the shared broker admits on; the detail sentence lives in the popover only. */
                let sent: string;
                try { sent = buildSystemPrompt(project, undefined, { filesMode: cfg.fileContextMode ?? 'index' }) + sliceTranscriptForWire(transcript, cfg.transcriptMode ?? 'recent', cfg.recentWindow ?? DEFAULT_RECENT_MESSAGE_WINDOW).map(m => m.content).join('\n') + input; } catch { sent = input; }
                const tok = sent;
                const econ = roundtableSeatEconomics(cfg.participants.map(sp => ({ speaker: sp, model: cfg.models[sp] || models[sp]?.[0]?.id || '', tools: cfg.tools?.[sp], outputAllowance: seatParamsFor(cfg, sp).maxTokens ?? ROUNDTABLE_OUTPUT_ALLOWANCE })), tok);
                return <RoundtableEconomicsPills econ={econ} ceilingUsd={cfg.spendCeiling} allowUnknown={!!cfg.allowUnknownPrice} allowTools={!!cfg.allowUnresolvedTools}
                  onAllowUnknown={v => patchRoundtable({ allowUnknownPrice: v })} onAllowTools={v => patchRoundtable({ allowUnresolvedTools: v })}
                  detail={roundtableEconomicsSummary(econ, { ceilingUsd: cfg.spendCeiling, allowUnknown: !!cfg.allowUnknownPrice, allowTools: !!cfg.allowUnresolvedTools })}
                  seatLines={unknownSeatLines(econ, sp => SPEAKER_META[sp]?.label ?? sp)} />;
              })()}
              {([
                ['continuation', 'Continuation'],
                ['recent', 'Recent history'],
                ['full', 'Entire transcript'],
              ] as const).map(([id, label]) => {
                const on = (cfg.transcriptMode ?? 'recent') === id;
                return (
                  <button key={id} type="button" onClick={() => patchRoundtable({ transcriptMode: id })}
                    style={{
                      fontSize: 10.5, padding: '4px 9px', borderRadius: 999, border: 'none', cursor: 'pointer',
                      background: on ? 'var(--accent)' : 'var(--bg3)',
                      color: on ? 'var(--accent-contrast, #fff)' : 'var(--text-dim)',
                      fontWeight: on ? 650 : 400,
                    }}>{label}</button>
                );
              })}
              <span
                style={{ fontSize: 10, color: 'var(--text-dimmer)', marginLeft: 2 }}
                title="o200k approximation (gpt-tokenizer). Actual counts differ by provider."
              >
                {(() => {
                  try {
                    const mode = cfg.transcriptMode ?? 'recent';
                    const slice = sliceTranscriptForWire(transcript, mode, cfg.recentWindow ?? DEFAULT_RECENT_MESSAGE_WINDOW);
                    const filesMode = cfg.fileContextMode ?? 'index';
                    const sys = buildSystemPrompt(project, undefined, { filesMode });
                    const body = slice.map(m => m.content).join('\n') + input;
                    const tok = encode(sys + body).length;
                    const speakers = Math.max(1, cfg.participants.length);
                    const rounds = roundsFor(cfg);
                    // Live on every keystroke / mode change (render). ≈ marks the
                    // o200k approximation so the figure is never mistaken for a
                    // per-provider truth.
                    return `≈${tok.toLocaleString()} tok/speaker · ≤${speakers}×${rounds} calls · files ${filesMode}`;
                  } catch { return ''; }
                })()}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Side pane — scrolls on its own, never with the transcript */}
      <div style={{ width: 292, flexShrink: 0, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <div style={{ display: 'flex', gap: 4, marginBottom: 8 }}>
          {(['panel', 'files', 'notes'] as const).map(t => (
            <button key={t} onClick={() => setPane(t)}
              style={{
                flex: 1, fontSize: 11, padding: '6px 4px', borderRadius: 8, border: 'none',
                cursor: 'pointer', textTransform: 'capitalize',
                background: pane === t ? 'var(--accent-bg)' : 'var(--bg3)',
                color: pane === t ? 'var(--accent-text)' : 'var(--text-dim)',
                fontWeight: pane === t ? 650 : 400,
              }}>{t}</button>
          ))}
        </div>

        {pane === 'panel' && (
          <div style={{ flex: 1, background: 'var(--bg2)', borderRadius: 12, padding: 12, overflowY: 'auto' }}>
            <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-dimmer)', marginBottom: 6 }}>
              Who is at the table
            </div>
            {/* C1 (v5.1.2) — Claude joins the rotation. This array is the one
                place the seating is decided; v5.1.0 widened the `Speaker` type
                deliberately WITHOUT touching it, so that a half-wired provider
                could not appear at the table before its transport existed.
                Its transport exists now. */}
            {(Object.keys(SPEAKER_META) as Speaker[]).map(sp => {
              const has = available.includes(sp);
              const on = cfg.participants.includes(sp);
              return (
                <div key={sp} style={{ marginBottom: 9, opacity: has ? 1 : 0.4 }}>
                  <button disabled={!has}
                    onClick={() => patchProject(project.id, {
                      roundtable: {
                        ...(project.roundtable ?? { models: {}, stanceId: DEFAULT_STANCE_ID, spendCeiling: DEFAULT_SPEND_CEILING }),
                        participants: on ? cfg.participants.filter(p => p !== sp) : [...cfg.participants, sp],
                      } as ChatProject['roundtable'],
                    })}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 7, width: '100%', textAlign: 'left',
                      border: 'none', borderRadius: 8, padding: '6px 8px',
                      cursor: has ? 'pointer' : 'not-allowed',
                      background: on ? `color-mix(in srgb, ${SPEAKER_META[sp].tint} 13%, transparent)` : 'var(--bg3)',
                      color: on ? SPEAKER_META[sp].tint : 'var(--text-dimmer)',
                    }}>
                    <span style={{ fontSize: 11.5, fontWeight: 650, flex: 1 }}>
                      {on ? '● ' : '○ '}{SPEAKER_META[sp].label}
                    </span>
                    {!has && <span style={{ fontSize: 10 }}>no key</span>}
                  </button>
                  {on && (models[sp]?.length ?? 0) > 0 && (
                    <select
                      value={cfg.models[sp] ?? models[sp]?.[0]?.id ?? ''}
                      onChange={e => {
                        const nextModel = e.target.value;
                        const providerKey: ProviderKey = registryKeyFor(sp);
                        /* v5.3.0 — was a hand-rolled Set filter here, a second
                           one in the Gemini rail and `snapRail` in
                           ChatConfigPanel: three implementations of one rule,
                           two of them added in 5.2.8.2. The next capability
                           change would have been fixed in Chat and missed here. */
                        const snapped = snapToolFlags(
                          providerKey, nextModel, (cfg.tools?.[sp] ?? {}) as Record<string, boolean>,
                        ) as Record<string, boolean>;
                        patchProject(project.id, {
                          roundtable: {
                            ...(project.roundtable ?? { participants: cfg.participants, stanceId: DEFAULT_STANCE_ID, spendCeiling: DEFAULT_SPEND_CEILING }),
                            models: { ...(project.roundtable?.models ?? {}), [sp]: nextModel },
                            tools: { ...(cfg.tools ?? {}), [sp]: snapped },
                          } as ChatProject['roundtable'],
                        });
                      }}
                      style={{
                        width: '100%', fontSize: 11, marginTop: 4, padding: '4px 8px',
                        borderRadius: 7, background: 'var(--bg3)', color: 'var(--text-dim)', border: 'none',
                      }}>
                      {/* v6.4.2 (§29/§30) — THE SAME ELIGIBILITY SEAM as the Hub
                          role picker and Projects Answering. The seat's own
                          key check above ("no key") stays as it is; what this
                          adds is per-MODEL eligibility, which the seat gate
                          cannot see: a connected provider can still be offering
                          a model that is not available in its region. */}
                      {seatRoster(sp, cfg.models[sp] ?? '').map(m => (
                        <option key={m.id} value={m.id} disabled={!m.eligible && m.id !== cfg.models[sp]} title={m.detail}>
                          {rosterLabel(m)}{m.eligible ? '' : ' — unavailable'}
                        </option>
                      ))}
                    </select>
                  )}
                  {on && has && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
                      {/* v4.8.1: drive from toolCapabilities registry so Kimi
                          web search (and any future tool) cannot drift again. */}
                      {(() => {
                        const providerKey: ProviderKey = registryKeyFor(sp);
                        const seatModel = cfg.models[sp] ?? models[sp]?.[0]?.id ?? '';
                        const specs = toolSwitchesFor(providerKey, seatModel, 'roundtable');
                        const webTruth = sp === 'alibaba' ? capabilityState('alibaba', seatModel, 'hostedWebSearch') : null;
                        if (specs.length === 0) {
                          return <span style={{ fontSize: 10, color: 'var(--text-dimmer)' }}>{webTruth?.state === 'unknown' ? 'Web availability unknown · account/region not qualified' : 'No hosted tools'}</span>;
                        }
                        return specs.map(spec => {
                          const key = spec.id;
                          const tools = cfg.tools?.[sp] ?? {};
                          const saved = SAVED_TOOL_ALIASES[key];   // an older table saved Gemini's search and code under other names
                          const onT = !!(tools as Record<string, boolean>)[key] || !!(saved && tools[saved]);
                          // Short labels for the compact speaker chips
                          const short: Record<string, string> = {
                            webSearch: 'Web', webSearchPro: 'Pro', codeInterpreter: 'Code', xSearch: 'X',
                            imageGeneration: 'Image', googleSearch: 'Search', codeExecution: 'Code',
                            computerUse: 'Computer', browserUse: 'Browser', urlContext: 'URL',
                            fileSearch: 'Files',
                          };
                          const label = short[key] ?? spec.label;
                          if(spec.requiresConfig) return <ProviderStoreTool key={key} provider={registryKeyFor(sp)} field={spec.requiresConfig} value={String((tools as Record<string,unknown>)[spec.requiresConfig]??'')} enabled={onT} label={storeToolLabel(key)} onChange={(v,next)=>patchRoundtable({tools:{...cfg.tools,[sp]:{...tools,[spec.requiresConfig!]:v,[key]:next}}})}/>;
                          return (
                            <span key={key}><button type="button"
                              onClick={() => {
                                const prev = cfg.tools ?? {};
                                const cur = { ...(prev[sp] ?? {}), [key]: !onT, ...(saved ? { [saved]: false } : {}) };
                                patchRoundtable({ tools: { ...prev, [sp]: cur } });
                              }}
                              style={{
                                fontSize: 10, padding: '3px 7px', borderRadius: 999, border: 'none', cursor: 'pointer',
                                background: onT ? `color-mix(in srgb, ${SPEAKER_META[sp].tint} 22%, transparent)` : 'var(--bg)',
                                color: onT ? SPEAKER_META[sp].tint : 'var(--text-dimmer)',
                                fontWeight: onT ? 650 : 400,
                              }}>{label}</button></span>
                          );
                        });
                      })()}
                    </div>
                  )}

                  {/* v4.6.1 — the builder role. Exactly one speaker may write to
                      this roundtable's files; a single writer removes merge
                      conflicts and last-write-wins destruction by construction.
                      A ROLE, not a hardcoded provider — someone without an xAI
                      key must be able to point it at GPT. */}
                  {(() => { const el = producerEligibility(cfg.models[sp], PROXY_BASE[sp], { supportsTools, providerSupportsTools }); return (
                  <button
                    data-make-producer={sp}
                    disabled={cfg.builder !== sp && !el.eligible}
                    onClick={() => patchRoundtable({ builder: cfg.builder === sp ? null : sp })}
                    aria-pressed={cfg.builder === sp}
                    title={cfg.builder === sp
                      ? 'This speaker can write files. Click to make it read-only.'
                      : (producerEligibility(cfg.models[sp], PROXY_BASE[sp], { supportsTools, providerSupportsTools }).reason ?? 'Let this speaker write to this Roundtable\'s files. Everyone else reads and argues.')}
                    style={{
                      marginTop: 5, width: '100%', fontSize: 10, padding: '4px 7px',
                      borderRadius: 5, cursor: 'pointer', textAlign: 'left',
                      border: `1px solid ${cfg.builder === sp ? SPEAKER_META[sp].tint : 'var(--border)'}`,
                      background: cfg.builder === sp
                        ? `color-mix(in srgb, ${SPEAKER_META[sp].tint} 14%, transparent)` : 'transparent',
                      color: cfg.builder === sp ? SPEAKER_META[sp].tint : 'var(--text-dimmer)',
                      fontWeight: cfg.builder === sp ? 650 : 400,
                    }}
                  >
                    {cfg.builder === sp ? '✎ Producer — writes to this Roundtable' : '✎ Make producer'}
                  </button>
                  ); })()}
                  {cfg.builder === sp && !producerEligibility(cfg.models[sp], PROXY_BASE[sp], { supportsTools, providerSupportsTools }).eligible && (
                    <div className="hub-fine" role="status" data-producer-ineligible={sp}>{producerEligibility(cfg.models[sp], PROXY_BASE[sp], { supportsTools, providerSupportsTools }).reason} It cannot write until you choose a tool-capable model or another Producer.</div>
                  )}
                </div>
              );
            })}

            {/* Reviewers can only talk unless this is on. Disagreement with
                nowhere to go is the failure mode of a room full of generalists. */}
            <label style={{
              display: 'flex', alignItems: 'flex-start', gap: 7, marginTop: 10,
              fontSize: 10.5, color: 'var(--text-dim)', cursor: 'pointer', lineHeight: 1.45,
            }}>
              <input
                type="checkbox"
                checked={!!cfg.allowPatchProposals}
                onChange={e => patchRoundtable({ allowPatchProposals: e.target.checked })}
                style={{ marginTop: 2 }}
              />
              <span>
                Let the others propose edits
                <span style={{ display: 'block', color: 'var(--text-dimmer)', fontSize: 10 }}>
                  They suggest; {cfg.builder ? SPEAKER_META[cfg.builder].label : 'the builder'} applies. Nothing is written without a builder.
                </span>
              </span>
            </label>

            {/* v4.7 — the write log. Ty ruled out per-call confirmation as
                unusable by the fifth message, so approval is per TURN and this
                is what makes a batch reviewable afterwards. Every entry names
                the speaker, the file and the reason the model gave; the
                previous version of each file is kept, so anything here is
                recoverable. */}
            {/* v6.6.4.2 — Send to Hub lives only on the Files pane. */}
            {fileLog.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <div style={{
                  fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.05em',
                  color: 'var(--text-dimmer)', marginBottom: 6,
                  display: 'flex', justifyContent: 'space-between', alignItems: 'baseline',
                }}>
                  <span>Files written this session</span>
                  <button
                    onClick={() => setFileLog([])}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-dimmer)', fontSize: 9.5 }}
                    title="Clear the log. The files and their previous versions are untouched."
                  >clear</button>
                </div>
                {fileLog.slice(0, 8).map((e, i) => (
                  <div key={i} style={{
                    fontSize: 10.5, lineHeight: 1.45, padding: '6px 8px', marginBottom: 4,
                    borderRadius: 'var(--radius)', background: 'var(--bg3)',
                    borderLeft: `2px solid ${SPEAKER_META[e.by].tint}`,
                  }}>
                    <div style={{ color: 'var(--text)' }}>
                      <span style={{ color: SPEAKER_META[e.by].tint, fontWeight: 650 }}>{SPEAKER_META[e.by].label}</span>
                      {' '}{e.created ? 'created' : 'updated'}{' '}
                      {/* v5.5.1 — a write in the log is the Roundtable's file card:
                          click opens the preview at that file with its history. */}
                      <span role="button" tabIndex={0} title="Open in the preview pane"
                        style={{ fontFamily: 'var(--font-mono)', fontSize: 10, cursor: 'pointer', textDecoration: 'underline dotted' }}
                        onClick={() => {
                          const f = projects.find(p => p.id === activeProjectId)?.files.find(x => x.name === e.name);
                          openPreview({ kind: 'file', title: e.name, name: e.name, text: f?.text ?? '(no longer in the project)', revisions: f?.revisions, source: SPEAKER_META[e.by].label });
                        }}>{e.name}</span>
                    </div>
                    <div style={{ color: 'var(--text-dimmer)' }}>{e.why}</div>
                  </div>
                ))}
                {fileLog.length > 8 && (
                  <div style={{ fontSize: 10, color: 'var(--text-dimmer)' }}>
                    …and {fileLog.length - 8} earlier.
                  </div>
                )}
              </div>
            )}

            {!cfg.builder && (
              <div style={{
                fontSize: 10, color: 'var(--text-dim)', marginTop: 8, lineHeight: 1.5,
                padding: '7px 9px', borderRadius: 'var(--radius)',
                background: 'var(--bg3)', border: '1px solid var(--border)',
              }}>
                No builder set — everyone can read the files, nobody can change them.
                That is the safe default and the one every earlier roundtable ran under.
              </div>
            )}

            <div style={{
              fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.05em',
              color: 'var(--text-dimmer)', margin: '14px 0 6px',
              display: 'flex', alignItems: 'baseline', gap: 8,
            }}>
              <span style={{ flex: 1 }}>How they should behave</span>
              <button
                className="btn btn-ghost"
                style={{ fontSize: 10, padding: '2px 7px', textTransform: 'none', letterSpacing: 0 }}
                onClick={() => {
                  const text = (project.systemPrompt ?? '').trim();
                  if (!text) return;
                  const name = window.prompt('Name this stance', 'My stance')?.trim();
                  if (!name) return;
                  setSavedStances(prev => [
                    ...prev.filter(x => x.name !== name),
                    { id: `user:${Date.now()}`, name, blurb: 'Saved by you', prompt: text },
                  ]);
                }}
              >Save current</button>
            </div>
            {/* ⚠️ v5.4.1 — YOUR OWN STANCES SIT BESIDE THE FIVE BUILT-IN ONES.
                The presets were a constant array with no way to add to it, so a
                stance you had refined by hand lived in the instruction box of
                one project and nowhere else. Saved stances are stored like saved
                system prompts and are per space.
                Editing a built-in one SAVES A COPY rather than overwriting it —
                the five shipped stances are documented behaviour and should
                still be there after you experiment. */}
            {/* v6.1.1 — the stance text sits ABOVE the presets (Ty). Picking a
                preset writes into this box, so the box is the thing you are
                changing; below the list it was off-screen at the moment it
                changed, and a preset looked like it had done nothing. */}
            <textarea value={project.systemPrompt}
              onChange={e => patchProject(project.id, { systemPrompt: e.target.value })}
              rows={5}
              placeholder="How this table should behave. Pick a preset below, then edit freely."
              style={{ width: '100%', fontSize: 11, lineHeight: 1.5, margin: '0 0 8px', resize: 'vertical' }} />

            {editorialActive && <section className="editorial-assignments" aria-label="Editorial lens assignments">
              <div role="status">{lensCoverageFor(editorialAssignments, seatOutcomes).filter(c => c.assigned).map(c => <div key={c.lens}>{c.lens}: {c.state} — {c.assigned}</div>)}</div>
              <strong>Proposed lenses</strong>
              <p>Based on the seated models’ capability profiles. Adjust any assignment below; smaller rooms combine lenses.</p>
              {EDITORIAL_LENSES.map(lens => <label key={lens}>{lens}
                <select aria-label={`${lens} seat`} value={editorialAssignments[lens] ?? ''} onChange={e => patchRoundtable({ editorialAssignments: { ...editorialAssignments, [lens]: e.target.value as Speaker } })}>
                  <option value="" disabled>No eligible seat</option>
                  {editorialSeats.filter(s => lens !== 'Launch Coach' || s.searchAvailable).map(s => <option key={s.speaker} value={s.speaker}>{SPEAKER_META[s.speaker].label} · {s.model}</option>)}
                </select>
              </label>)}
              {editorialWarning ? <p role="status">{editorialWarning}</p> : <p>Launch Coach: search available and enabled.</p>}
              <button type="button" className="btn btn-ghost" onClick={() => patchRoundtable({ editorialAssignments: proposeEditorialLenses(editorialSeats, {}) })}>Restore stance defaults</button>
              <p>{cfg.builder ? `Producer: ${SPEAKER_META[cfg.builder].label}` : 'Choose one seat with Make producer to authorize durable notes.'} · EDITORIAL_SESSION_NOTES.md. The manuscript is not the notes target.</p>
            </section>}

            {[...STANCE_PRESETS, ...savedStances].map(sp => (
              <button key={sp.id}
                onClick={() => patchProject(project.id, {
                  systemPrompt: sp.prompt,
                  roundtable: { ...(project.roundtable ?? { participants: cfg.participants, models: {}, spendCeiling: DEFAULT_SPEND_CEILING }), stanceId: sp.id } as ChatProject['roundtable'],
                })}
                style={{
                  display: 'block', width: '100%', textAlign: 'left', border: 'none', cursor: 'pointer',
                  borderRadius: 9, padding: '8px 10px', marginBottom: 5,
                  background: project.roundtable?.stanceId === sp.id ? 'var(--accent-bg)' : 'var(--bg3)',
                  color: project.roundtable?.stanceId === sp.id ? 'var(--accent-text)' : 'var(--text-dim)',
                }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                  <span style={{ fontSize: 11.5, fontWeight: 650, flex: 1 }}>{sp.name}</span>
                  {/* v5.4.1.1 — your own stances can be renamed and removed.
                      Save-only meant a typo was permanent. The five built-in
                      ones have no controls: they are documented behaviour and
                      editing one saves a copy. */}
                  {sp.id.startsWith('user:') && (
                    <>
                      <span
                        role="button" tabIndex={0}
                        style={{ fontSize: 10, opacity: 0.7, cursor: 'pointer' }}
                        onClick={e => {
                          e.stopPropagation();
                          const name = window.prompt('Rename stance', sp.name)?.trim();
                          if (!name) return;
                          setSavedStances(prev => prev.map(x => (x.id === sp.id ? { ...x, name } : x)));
                        }}
                        onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.click(); }}
                      >edit</span>
                      <span
                        role="button" tabIndex={0}
                        style={{ fontSize: 10, opacity: 0.7, cursor: 'pointer', color: 'var(--red, #dc2626)' }}
                        onClick={e => {
                          e.stopPropagation();
                          setSavedStances(prev => prev.filter(x => x.id !== sp.id));
                        }}
                        onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.click(); }}
                      >delete</span>
                    </>
                  )}
                </div>
                <div style={{ fontSize: 10.5, lineHeight: 1.45, marginTop: 2 }}>{sp.blurb}</div>
              </button>
            ))}


            <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-dimmer)', margin: '14px 0 6px' }}>
              Turns each
            </div>
            <div style={{ display: 'flex', gap: 4 }}>
              {[1, 2, 3].map(n => (
                <button
                  key={n}
                  className={`rt-rounds ${roundsFor(cfg) === n ? 'on' : ''}`}
                  onClick={() => patchProject(project.id, {
                    roundtable: { ...(project.roundtable ?? { participants: cfg.participants, models: {}, stanceId: DEFAULT_STANCE_ID, spendCeiling: cfg.spendCeiling }), rounds: n } as ChatProject['roundtable'],
                  })}
                  title={n === 1
                    ? 'Each model answers once, then the floor returns to you'
                    : `Each model takes ${n} turns before the floor returns`}
                >{n}</button>
              ))}
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', marginTop: 7, lineHeight: 1.5 }}>
              One turn each keeps a continuation cheap and fast. Three lets them
              actually argue. The stop button still ends a run at any point.
            </div>

            <ExecutionControl value={cfg.execution} provider={cfg.builder?registryKeyFor(cfg.builder):undefined} model={cfg.builder?cfg.models[cfg.builder]??models[cfg.builder]?.[0]?.id:undefined} surface="roundtable" onChange={execution=>patchRoundtable({execution})}/>
            {/* v6.8.2.2 Lane B — one target + one explicit mode, replacing the bare "Spend ceiling" (which was always a hard veto). */}
            <div style={{ margin: '14px 0 6px' }}>
              <SpendTargetControl posture={cfg.spendPosture!} budget={liveBudget}
                onChange={next => patchProject(project.id, {
                  roundtable: { ...(project.roundtable ?? { participants: cfg.participants, models: {}, stanceId: DEFAULT_STANCE_ID }), spendCeiling: next.targetUsd, spendPosture: next } as ChatProject['roundtable'],
                })} />
              <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', marginTop: 7, lineHeight: 1.5 }}>
                Per continuation. Every provider request is metered and receipted in both modes; each turn replays a growing transcript, so cost climbs faster than turn count.
              </div>
            </div>
            <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-dimmer)', margin: '14px 0 6px' }}>
              Tool continuations per seat
            </div>
            <input type="number" min={1} max={12} step={1} value={cfg.toolRounds ?? 6}
              onChange={e => patchProject(project.id, {
                roundtable: { ...(project.roundtable ?? { participants: cfg.participants, models: {}, stanceId: DEFAULT_STANCE_ID, spendCeiling: cfg.spendCeiling }), toolRounds: Math.max(1, Math.min(12, Number(e.target.value) || 1)) } as ChatProject['roundtable'],
              })}
              style={{ width: 80, fontSize: 12, padding: '5px 8px' }} />
            <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', marginTop: 7, lineHeight: 1.5 }}>
              A seat that calls tools may create several billable inference requests. This used to be a hidden hard-coded limit of 6.
            </div>
          </div>
        )}

        {pane === 'files' && (
          <div style={{ flex: 1, background: 'var(--bg2)', borderRadius: 12, padding: 12, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            <section data-rt-files-context aria-label="File context">
            <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-dimmer)', margin: '14px 0 6px' }}>
              Project file context
            </div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              {(['index', 'full'] as const).map(mode => {
                const on = (cfg.fileContextMode ?? 'index') === mode;
                return <button key={mode} type="button" className={on ? 'btn btn-primary' : 'btn btn-ghost'}
                  style={{ fontSize: 10.5, padding: '5px 9px' }} onClick={() => patchRoundtable({ fileContextMode: mode })}>
                  {mode === 'index' ? 'Index + read on demand' : 'Full files to every seat'}
                </button>;
              })}
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', marginTop: 7, lineHeight: 1.5 }}>
              Index mode is the v6.2 default. Full mode can be useful for small file sets, but the same file bodies are replayed independently to every participating seat and round.
            </div>
            {/* v6.6.6.9 reissue E1 — LocAI Source lives in FILES (Panel is room behaviour only); never sent whole. */}
            <p>LocAI Source quick mode is in the composer · {cfg.locaiSource??'auto'}. Repository reads remain index/read on demand.</p>
            <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', marginTop: 5, lineHeight: 1.5 }} data-locai-roundtable-note>
              LocAI Source is always index + read on demand: shared evidence once per run, bounded seat follow-up reads. "Full files" never sends the repository.
            </div>
            {(() => { const refs = [...(chat?.messages ?? [])].reverse().find(m => m.sourceRefs?.length)?.sourceRefs ?? [];
              return refs.length ? (
                <div className="hub-fine" data-rt-source-evidence style={{ marginTop: 6 }}>
                  Last source evidence · snapshot {refs.find(r => r.repositorySnapshot)?.repositorySnapshot ?? '?'} · {new Set(refs.map(r => r.path)).size} file(s)
                  <ul style={{ margin: '4px 0 0', paddingLeft: 16 }}>{[...new Map(refs.map(r => [`${r.path}:${r.lineStart}`, r])).values()].slice(0, 6).map(r => <li key={`${r.path}:${r.lineStart}`}><code>{r.path}:{r.lineStart}-{r.lineEnd}</code>{r.symbol ? ` · ${r.symbol}` : ''}{r.seat ? ` · ${r.seat}` : ''}</li>)}</ul>
                </div>) : null; })()}
            </section>
            {/* reissue H3 — freeze the agreed outcome as a Self-Build contract (MD + manifest) into this room's files. */}
            <SelfBuildFreeze origin={{ surface: 'roundtable', conversationId: chat?.id, turnId: [...(chat?.messages ?? [])].reverse().find(m => m.turnId)?.turnId }}
              sourceRefs={[...(chat?.messages ?? [])].reverse().find(m => m.sourceRefs?.length)?.sourceRefs ?? []}
              attachments={project.files.map(f => f.name)}
              onFrozen={files => patchProject(project.id, { files: [...project.files.filter(f => !files.some(x => x.name === f.name)), ...files.map(x => ({ id: `f_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`, ...x, bytes: fileBytes(x).length, source: 'model' as const, addedAt: Date.now() }))] } as never)} />
            {onStartHubJob && (
              <div className="rt-hub-send" data-surface="files" style={{ marginBottom: 10 }}>
                <button className="btn btn-primary btn-sm" disabled={!project.files.length && !roomHasOutcome}
                  data-rt-send-to-hub
                  onClick={openSendToHub}
                  title={project.files.length || roomHasOutcome
                    ? 'Writes a brief for the Hub from this room’s agreed outcome (the ask, acceptance lines, and dissent as open questions), with the files you pick. Opening it sends nothing to a model.'
                    : 'Nothing has been agreed in this session yet, and there are no saved files to send.'}>
                  ⬢ Send to Hub
                </button>
                {!project.files.length && !roomHasOutcome && <span className="hub-fine">Disabled — nothing agreed yet and no saved Roundtable files.</span>}
              </div>
            )}
            <FileContextPanel
              project={project}
              accent="var(--accent)"
              onChangeIds={(ids) => patchProject(project.id, { contextFileIds: ids })}
              onRemoveFile={(id) => patchProject(project.id, {
                files: project.files.filter(x => x.id !== id),
                contextFileIds: project.contextFileIds?.filter(x => x !== id),
              })}
              onClearAll={() => patchProject(project.id, { files: [], contextFileIds: [] })}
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

        {pane === 'notes' && (
          <div style={{ flex: 1, background: 'var(--bg2)', borderRadius: 12, padding: 12, display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontSize: 11, color: 'var(--text-dimmer)', marginBottom: 8, lineHeight: 1.5 }}>
              Yours only — never sent to any of them.
            </div>
            <textarea value={project.notes} onChange={e => patchProject(project.id, { notes: e.target.value })}
              placeholder="What you make of the argument…"
              style={{ flex: 1, fontSize: 12, lineHeight: 1.55, resize: 'none', minHeight: 220 }} />
          </div>
        )}
      </div>

      {/* v5.2.2 — seat settings live in the rail (earmark 4). Gated on `active`
          per C3: the roundtable is a keep-alive page and a hidden one portalling
          into the shared host would evict whichever page is actually on screen. */}
      {active && settingsRailEl && createPortal(
        <>
          <RoundtableRail
            cfg={cfg}
            models={models}
            onChange={next => patchRoundtable({ params: next.params })}
            mcpServers={mcpServers}
            onMcpChange={onMcpChange}
          />
          {/* v5.3.2 — seats can run this app's tools since 5.3.1, so the rail
              needs the log that shows what they ran, scoped to every seat. */}
          <WorkLogPanel provider={SEAT_PROVIDERS} startOpen />
        </>,
        settingsRailEl,
      )}
    </div>
  );
}
