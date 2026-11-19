import { requestTicketJob } from './utils/hubBuild';
import { requestBriefJob } from './utils/hubBrief';
import { registerTaiHub } from './utils/tai/controls/hostApp';
import {ResearchTargetPill} from './components/ResearchTargetPill';
import { GeminiTierNotice } from './components/GeminiTierNotice';
import {snapshotResearch,researchDraft,researchHubSeed} from './utils/researchTarget';
import {createCreativeSpendSink,type CreativeSpendMeta} from './utils/creativeSpend';
import { prepareTaiImageDraft } from './utils/tai/imageDraft';
import { taiPassageAvailable } from './utils/tai/hostBridge';
import {type QualificationInsertion} from "./components/QualificationDraftPanel";
import { navigateLabPlan } from './utils/testLab/navigation';
import type { NavigationPlan, WorkspaceNavigationRequest } from './utils/testLab/commands';
import { ensureProjectsLoaded, getProjects } from './utils/projectStore';
import {saveFinanceSnapshot} from './utils/providerFinance';
import {MemoryManager} from './components/MemoryManager';
import {SystemPromptCard} from './components/SystemPromptCard';
import {DiagnosticsPanel,EmbeddingSettings,MemorySelfTest,ArchiveMaintenance} from './components/DiagnosticsPanel';
import { canonicalNavigation } from './globalNavigation';
import { billingReceiptFields } from './utils/billingReceipt';
import { ConversationHeader } from './components/ConversationHeader';
import { isConversationSurface } from './components/ConversationNavSiblings';
import { subscribeAvailability, getAvailabilityRevision, syncConnectionAvailability, clearConnectionAvailability } from './utils/connectionAvailability';
import { setRuntimeModelRunner } from './utils/runtimeDeps';
import { modelRoster } from './utils/hubRoster';
import { GeminiOmniPage } from './pages/GeminiOmni';
import { setPreviewScope } from './utils/preview';
import React, { useState, useEffect, useSyncExternalStore } from 'react';
import { lazy, Suspense } from 'react';
import type { HistoryEntry } from './types';
import { IMAGE_MODELS, VIDEO_MODELS, CHAT_MODELS, CLAUDE_PRESETS, SYSTEM_PRESETS } from './types';
import { getApiKey, setApiKey, clearApiKey, useHistory, useSavedPrompts, useSavedSystemPrompts, exportAllData, parseImportData, getLastExportAt, setLastExportAt, getLastArchiveExportAt, isArchiveExportStale, ARCHIVE_STALE_DAYS , useProjects } from './hooks/useStorage';
import { useInteractConversation } from './hooks/useInteractConversation';
import { ConversationRail } from './components/ConversationRail';
import { conversationScope, activeConversationId, deliverHandoff, conversationById, patchConversation } from './utils/conversationStore';
import { presetsForConversation } from './utils/interactPresets';
import { registryKeyFor } from './utils/providerNames';
/* v5.5.1 — THE SEAM. Senders and the app-tool executor are factories with typed
   deps (utils/senders.ts, utils/runAppTool.ts). A dependency a sender does not
   name it cannot read. */
import {
  makeGeminiSender, makeClaudeSender, makeOpenAiCompatSenderFactory, makeDeepSeekSender,
  makeRunRoundtableSpeaker, makeClaudeProjectSender, makeGeminiProjectSender, makeDeepSeekProjectSender,
} from './utils/senders';
import { makeRunAppTool } from './utils/runAppTool';
import { PreviewPane } from './components/PreviewPane';
import { QuickAsk } from './components/QuickAsk';
import { ModelSweepPanel } from './components/ModelSweepPanel';
import { HubWorkspace, currentComposerActions } from './components/HubWorkspace';
import { WorkQueue } from './components/WorkQueue';
import { HubGlobalLedger } from './components/HubGlobalLedger';
import { ProjectsAccountPage } from './components/ProjectsAccount';
import { HubAccountPage, type SquadView } from './components/HubAccount';
import { repoWidget } from './components/RepoBrowser';
import { rateOrNull } from './utils/pricing';
import { requestHubJob, subscribeHubSeed, takePendingHubSeed, rememberPendingHubSeed, clearPendingHubSeed } from './utils/hubSeed';
import { withHubOnlyModels } from './utils/audioWorker';
import { buildRepairPacket, repairGoalFor, nominateBaselineCandidate, ensureBaselinesLoaded, getBaselineState, subscribeBaselines, nominateBaselineDurable, acceptBaselineCandidate } from './utils/benchHandoff';
import { getJobs as hubGetJobs } from './utils/hub';
import { TicketPill, type IntakeProvider } from './components/TicketIntake';
import { NewModelsIndicator } from './components/NewModelsIndicator';
import { packetBrief, openPacketDraft, type PacketSurface, type QualificationPacket } from './utils/modelDiscovery';
import { startModelChecks, type ModelCheckJobs } from './utils/modelCheck';   // v6.8.7.5 Gate 10 item 1
import { discoverXaiModels } from './utils/api';
import { HandoffBanner, type LinkedTickets } from './components/HandoffBanner';
import { registerHandoffHandler, setPendingHandoff, attachReplyAsDiagnosis } from './utils/workHandoff';
import { publishAppContext } from './utils/appContext';
import { recordLedger, getLedger, subscribeLedger, ensureLedgerLoaded } from './utils/ledger';
import { formatCost, estimateCost } from './utils/costs';
import { inferenceFetch, settleInferenceResponse } from './utils/inferenceBroker';
import { newActionId } from './utils/requestTrace';
import { TextToImagePage } from './pages/TextToImage';
import { ImageToImagePage } from './pages/ImageToImage';
import { MultiImageEditPage } from './pages/MultiImageEdit';
import { ImageToVideoPage } from './pages/ImageToVideo';
import { TextToVideoPage } from './pages/TextToVideo';
import { ReferenceToVideoPage } from './pages/ReferenceToVideo';
import { VideoComposerPage } from './pages/VideoComposer';
import { VideoContinuePage } from './pages/VideoContinue';
import { VideoToFramePage } from './pages/VideoToFrame';
import { HomePage } from './pages/Home';
import { VideoEditPage } from './pages/VideoEdit';
/* ⚠️ v5.3.1 — LAZY, AND THE SUSPENSE GOES INSIDE THE KeepAlive.
   Releases is the largest page in the app (2,600 lines of release history) and
   the least used — nobody opens it mid-task. Splitting it out is the cheapest
   real cut to the 3.8 MB first-paint chunk.
   The boundary must sit INSIDE its KeepAlive, never around it: the app shell
   selects its layers positionally (`.app-shell > *:nth-child(2)` and
   `:nth-child(4)`), so a Suspense wrapper added as a shell child would silently
   shift the whole layout. */
const ReleasesPage = lazy(() => import('./pages/Releases').then(m => ({ default: m.ReleasesPage })));
/** v6.8.2 Lane B — pages whose workspace fills the available window height (shared shell contract). */
export const WORKSPACE_FILL_PAGES: ReadonlySet<string> = new Set(['hub', 'hub-queue', 'hub-decision-lab', 'hub-test-lab', 'about-locai']);
const AboutLocaiPage = lazy(() => import('./pages/AboutLocai').then(m=>({default:m.AboutLocai})));
const TestLabPage = lazy(() => import('./pages/TestLab').then(m => ({default:m.TestLab})));
/* v6.8.5.3 Gate A — the one persistent TAI (Mini everywhere, the full stage inside Test Lab). Lazy: its own chunk. */
const TaiAppHost = lazy(() => import('./components/TaiAppHost'));
import { requestTestLabView, subscribeTestLabRequests } from './utils/tai/hostBridge';
import { subscribeLabView } from './utils/tai/insights/labNav';
import { onModelReplied } from './utils/modelReplies';
import { recordProvenMessage } from './utils/modelIntake';
type IntakeReplyProvider = Parameters<typeof recordProvenMessage>[0];
const DecisionLabPage = lazy(() => import('./pages/DecisionLab').then(m => ({default:m.DecisionLab})));
const TestBenchPage = lazy(() => import('./pages/TestBench').then(m => ({ default: m.TestBench })));
type LiveBenchRun = import('./pages/TestBench').LiveBenchRun;
import { mergeBenchRuns } from './utils/bench/runHistory';
type BaselineStateShape = import('./utils/benchHandoff').BaselineState;
type QualificationManifestShape = import('./utils/bench/types').QualificationManifest;

/* v6.6.6 §8/§20 — immutable run records, read at build time from the one place
   the bench writes them. There is no second QA datastore: the files under
   docs/qualification/runs ARE the runs, and the version-named qualification
   file is a promoted alias of one of them. Newest first. */
const BENCH_RUN_MODULES = import.meta.glob('../docs/qualification/runs/*.json', { eager: true }) as Record<string, { default: unknown }>;
const BENCH_RUNS = Object.entries(BENCH_RUN_MODULES)
  .map(([, m]) => m.default as { generatedAt?: string })
  .filter(r => !!r?.generatedAt)
  .sort((a, b) => String(b.generatedAt).localeCompare(String(a.generatedAt)));
import { AccountPage } from './pages/Account';
import { FilesPage } from './pages/Files';
import { GalleryPage } from './pages/Gallery';
import { ReferenceBuilderPage } from './pages/ReferenceBuilder';
import { AppBackdrop } from './components/AppBackdrop';
import { CompareAccountPage } from './pages/CompareAccount';
import { CrashGuard, KeepAlive } from './components/CrashGuard';

import { getAttention, subscribeAttention, clearAttention } from './utils/attention';
import { migrateLegacyCore, cleanupOrphanProvenance, noteRepositorySnapshot } from './utils/memoryTool';

import { SpendLedger } from './components/SpendLedger';
import { loadProjects, saveProjects, newProject, newChat } from './utils/projectChat';
import { ClaudeAccountPage } from './pages/ClaudeAccount';

import {
  ANTHROPIC_API_BASE, ANTHROPIC_SPEND_KEY, ANTHROPIC_KEY_STORAGE,
  fetchClaudeCatalog, 
  FALLBACK_CLAUDE_CHAT, type ClaudeModel,
} from './utils/anthropic';
import { SurfaceField } from './surface/SurfaceField';
import { attachPointerBus } from './surface/pointerBus';
import { initTier } from './surface/tier';

import { GptImagePage } from './pages/GptImage';
import { GeminiHome } from './pages/GeminiHome';
import { GeminiAccount } from './pages/GeminiAccount';
import { GeminiImagePage } from './pages/GeminiImage';
import { GeminiChatConfigPanel, type GeminiChatConfig } from './components/GeminiChatConfigPanel';

import { GeminiVideoPage } from './pages/GeminiVideo';
import { getGeminiKey, setGeminiKey, clearGeminiKey, fetchGeminiCatalog, veoGenerate, veoPricePerSecond, GEMINI_SPEND_KEY, type GeminiModel, type CatalogResult, FALLBACK_CHAT, FALLBACK_IMAGE } from './utils/gemini';
import { generateTextToVideo, generateVideo } from './utils/api';
import { GptAccountPage } from './pages/GptAccount';
import { GptVideoPage } from './pages/GptVideo';
import { ComparePage } from './pages/Compare';
import { ForgeImagePage } from './pages/ForgeImage';
import { ComfyImagePage } from './pages/ComfyImage';
import { ComfyBackendPage } from './pages/ComfyBackend';
import { ComfySandboxPage } from './pages/ComfySandbox';
import { CollectionProvider } from './components/CollectionSlot';
import { ComfySettings } from './components/ComfySettings';
import { APP_VERSION, LOCAL_PROMPT_MODE } from './types';
import { idbGet, idbGetAll } from './utils/idb';
import type { McpServer } from './utils/mcp';
import { mcpForRequest } from './utils/mcp';

/** Survives StrictMode's double mount so the catalog is fetched once. */
let comfyStartupProbed = false;
import {
  pingComfy, fetchComfyCatalog, unloadComfyModels, ACTIVE_LOCAL_KEY, comfyStateFromInfotext,
  EMPTY_COMFY_CATALOG, DEFAULT_COMFY_STATE, COMFY_WORKFLOW_KEY,
  buildSaveFaceModel, runComfyJob, uploadImage, newClientId, explainComfyError,
  type ComfyUIState, type ComfyCatalog,
} from './utils/comfy';
import { ForgeBackendPage } from './pages/ForgeBackend';
import { ForgeSettings } from './components/ForgeSettings';
import {
  pingForge, fetchCatalog, refreshCatalog, parseLoras, fetchModules, getActiveModules,
  DEFAULT_FORGE_STATE, EMPTY_CATALOG, inferArch, ARCH_DEFAULTS, forgeStateFromInfotext,
  type ForgeUIState, type ForgeCatalog,
} from './utils/forge';
import { GptHomePage } from './pages/GptHome';
import { GptTips } from './components/GptTips';
import { fetchOpenAIModels, catalogReadout as openAiCatalogReadout, OPENAI_CHAT_FALLBACK, OPENAI_IMAGE_FALLBACK, OPENAI_CODE_FALLBACK, OPENAI_SYSTEM_PRESETS, OPENAI_CODE_PRESETS, type OpenAIModelInfo } from './utils/openai';
import { ChatPage } from './pages/Chat';
import { ProjectWorkspace, type SendArgs } from './components/ProjectWorkspace';
/** v6.4 (#4) — additive ledger fields: the Project that incurred a charge and the
 *  model that actually ran. Old rows without them load unchanged. */
type SpendOpts = { receipt?: import('./utils/requestTrace').UsageReceipt; ledger?: boolean; projectId?: string; model?: string; taskId?: string; taskClass?: string };
/** v6.4.3 (§7) — page id → owning provider space, for the settings rail branch. */
const NEW_PROVIDER_PAGES = {
  'deepseek-chat': 'deepseek', 'deepseek-code': 'deepseek',
  'zai-chat': 'zai', 'zai-code': 'zai',
  'alibaba-chat': 'alibaba', 'alibaba-code': 'alibaba',
} as const;
const ledgerExtra = (o?: SpendOpts) => ({ ...billingReceiptFields(o?.receipt), ...(o?.projectId ? { projectId: o.projectId } : {}), ...(o?.model ? { model: o.model } : {}), ...(o?.taskId ? { taskId: o.taskId } : {}), ...(o?.taskClass ? { taskClass: o.taskClass } : {}) });
import { SPACES, SPACE_ORDER, spaceConfig, type SpaceId, SPACE_TINT } from './spaces';
import { RoundtableWorkspace } from './components/RoundtableWorkspace';
import { CompareVideoPage, type VideoRunArgs } from './pages/CompareVideo';
import { ForgeSeedLabPage } from './pages/ForgeSeedLab';
import { ComfySeedLabPage } from './pages/ComfySeedLab';
import { KimiAccountPage } from './pages/KimiAccount';
import { ConnectionsPage } from './pages/Connections';
import { KimiHome } from './pages/KimiHome';
import {
  getKimiKey, setKimiKey, clearKimiKey, fetchKimiCatalog,
  KIMI_SPEND_KEY, KIMI_API_BASE, FALLBACK_KIMI_CHAT, type KimiModel,
} from './utils/kimi';
import { ChatConfigPanel } from './components/ChatConfigPanel';
import { HistoryPanel } from './components/HistoryPanel';
import { PromptLibrary } from './components/PromptLibrary';
// v4.1 Studio chrome. Additive: Ty Mode still renders every original element.
import { StudioTopBar } from './components/StudioTopBar';
import { StudioSidebar } from './components/StudioSidebar';
import { buildProviderConnections, storedAuxiliaryCredentials, readStoredConfigs, writeStoredConfig, PROVIDER_CONNECTIONS, alibabaDeployment, initializeAlibabaProfiles, activeAlibabaProfile, ALIBABA_PROFILE_EVENT } from './utils/providerConnections';
import { V642_ROSTERS } from './utils/providerProfiles';
import { seedIncumbentProfiles, hubIncumbentCatalogs } from './utils/incumbentProfiles';
import { XAI_CHAT_EXCLUDE, registerLiveModels, selectableModels } from './utils/hubRoster';
import {
  DEEPSEEK_API_BASE, ZAI_API_BASE, alibabaChatBase, codeDefaults, newProviderKey, newProviderTips, newProviderTransport,
  DEEPSEEK_CHAT_DEFAULTS, ZAI_CHAT_DEFAULTS, ALIBABA_CHAT_DEFAULTS,
} from './utils/newProviderChat';
import { alibabaContext } from './utils/alibaba';
import { providerSelectable, resolveRoster, rosterLabel } from './utils/rosters';
import { ProviderAccountPage } from './pages/ProviderAccount';
import { ProviderImagePage } from './pages/ProviderImage';
import { ProviderVideoPage } from './pages/ProviderVideo';
import { SPEAKER_META, type Speaker } from './utils/roundtable';
import { providerIdForSpeaker } from './utils/providerNames';
import { setAlibabaPriceRegion } from './utils/pricing';
import { destinationFor, providerForSpace, spaceForProvider, type CloudProviderId, type GlobalDestinationId } from './globalNavigation';
import {
  readDestinationMemory, writeDestinationMemory, rememberVisit,
  resolveDestinationTarget, resolveProviderTarget, resolveDestinationProviders, isScopedDestination,
} from './utils/destinationMemory';
import { radialDestinationsWithVisionChat, type RadialSource, type RehearsalReceipt } from './components/RadialSendTo';
import { providerForPage, providerSurfacesFor } from './utils/providerSurfaces';
import { StudioRailHost, StudioPageHeader } from './components/StudioRail';
import { TipsSlotProvider } from './components/TipsSlot';
import { PromptDrawerProvider, ControlsSlotProvider } from './components/PromptDrawer';
import { StickyNote, StickyWidget } from './components/StickyNote';
import { loadNotes, saveNotes, putNote, excerpt, entryScope, type NoteMap, type Note } from './utils/notes';
import { WelcomeLauncher } from './components/WelcomeLauncher';
import { navFor, type CompareMode as NavCompareMode } from './nav';
import { promptScopeKey, promptInScope, scopeLabel, entryOnTab, type ScopeBreadth } from './utils/promptScope';
import { PROVIDER_TINT } from './providerTints';
import { presetsFor } from './utils/systemPrompts';
import { historyTarget, historyTargetSpace } from './utils/historyRouting';
import type { ProviderRecipe } from './types';

type Page = 'gemini-omni'
  | 'connections'
  | 'text-to-image'
  | 'image-to-image'
  | 'multi-image-edit'
  | 'text-to-video'
  | 'image-to-video'
  | 'video-continue'
  | 'video-to-frame'
  | 'reference-to-video'
  | 'video-composer'
  | 'reference-builder'
  | 'video-edit'
  | 'chat'
  | 'account'
  | 'releases'
  | 'files'
  | 'gallery'
  | 'code'
  | 'projects'
  | 'gpt-chat'
  | 'gpt-projects'
  | 'gemini-projects'
  | 'kimi-home'
  | 'kimi-chat'
  | 'kimi-projects'
  | 'kimi-account'
  | 'claude-chat'
  | 'claude-code'
  | 'claude-projects'
  | 'claude-account'
  /* ── v6.4.2 (§18/§22/§25) — the three new provider spaces ─────────────────
     Declared here so a route in `nav.ts` cannot navigate nowhere. DeepSeek has
     no creative pages by design (§22). */
  | 'deepseek-chat'
  | 'deepseek-code'
  | 'deepseek-account'
  | 'zai-chat'
  | 'zai-code'
  | 'zai-image'
  | 'zai-video'
  | 'zai-account'
  | 'alibaba-chat'
  | 'alibaba-code'
  | 'alibaba-image'
  | 'alibaba-image-edit'
  | 'alibaba-video'
  | 'alibaba-account'
  | 'roundtable'
  | 'roundtable-account'
  | 'compare-projects'
  | 'compare-account'
  | 'hub'
  | 'hub-ledger'
  | 'hub-decision-lab'
  | 'hub-test-lab'
  | 'about-locai'
  | 'retired-local'
  | 'hub-bench'
  | 'hub-queue'
  | 'hub-account'
  | 'projects-account'
  | 'forge-seedlab'
  | 'comfy-seedlab'
  | 'gpt-image'
  | 'gpt-edit'
  | 'gpt-video'
  | 'gpt-code'
  | 'gpt-home'
  | 'gpt-account'
  | 'forge-txt2img'
  | 'forge-img2img'
  | 'forge-inpaint'
  | 'forge-backend'
  | 'comfy-txt2img'
  | 'comfy-img2img'
  | 'comfy-inpaint'
  | 'comfy-sandbox'
  | 'comfy-backend'
  | 'compare'
  | 'gemini-home'
  | 'gemini-chat'
  | 'gemini-code'
  | 'gemini-image'
  | 'gemini-edit'
  | 'gemini-account'
  | 'gemini-video';

const PANEL_TITLES: Record<Page, string> = {
  'connections': 'Provider Connections',
  'gemini-omni': 'Omni history',
  'text-to-image':    'Text → Image history',
  'image-to-image':   'Image edit history',
  'multi-image-edit': 'Multi-image history',
  'text-to-video':    'Video history',
  'image-to-video':   'Video history',
  'video-continue':   'Continue history',
  'video-to-frame':   'Captured frames',
  'reference-to-video': 'Reference Video history',
  'video-composer': 'Video Composer history',
  'reference-builder':  'Reference Sets',
  'chat':              'Chat',  // right panel is config, not history
  'account':          'All generations',
  'video-edit':       'Video Edit history',
  'releases':         'Version history',
  'files':            'Files & public links',
  'gallery':          'All generations',
  'code':             'Code',
  'projects':         'Recent generations',
  'gpt-chat':         'GPT Chat',
  'gpt-projects':     'Projects',
  'gemini-projects':  'Projects',
  'kimi-home':        'Kimi',
  'kimi-chat':        'Kimi Chat',
  'kimi-projects':    'Projects',
  'kimi-account':     'Kimi Account',
  'claude-chat':      'Claude Chat',
  'deepseek-chat':    'DeepSeek Chat',
  'deepseek-code':    'DeepSeek Code',
  'deepseek-account': 'DeepSeek Account',
  'zai-chat':         'GLM Chat',
  'zai-code':         'GLM Code',
  'zai-image':        'GLM Image',
  'zai-video':        'CogVideoX Video',
  'zai-account':      'Z.ai Account',
  'alibaba-chat':     'Qwen Chat',
  'alibaba-code':     'Qwen Code',
  'alibaba-image':    'Qwen Image',
  'alibaba-image-edit': 'Qwen Image Edit',
  'alibaba-video':    'Wan Video',
  'alibaba-account':  'Alibaba Account',
  'claude-code':      'Claude Code',
  'claude-projects':  'Projects',
  'claude-account':   'Claude Account',
  'roundtable': 'Roundtable',
  'roundtable-account': 'Roundtable Account',
  'compare-projects': 'Roundtable',
  'compare-account':  'Compare Account',
  'hub':              'Mission Control',
  'hub-queue':        'Work Queue',
  'hub-ledger':       'Global Ledger',
  'hub-bench':        'Test Bench',
  'hub-decision-lab': 'Decision Lab',
  'hub-test-lab': 'Test Lab',
  'about-locai': 'About LocAI',
  'retired-local': 'Retired local spaces',
  'hub-account':      'Squad',
  'projects-account': 'Projects Account',
  'forge-seedlab':    'Forge generations',
  'comfy-seedlab':    'unComfy generations',
  'gpt-image':        'GPT generations',
  'gpt-edit':         'GPT generations',
  'gpt-video':        'GPT generations',
  'gpt-code':         'GPT Code',
  'gpt-home':         'GPT generations',
  'compare':          'All generations',
  'forge-txt2img':    'Settings',
  'forge-img2img':    'Settings',
  'forge-inpaint':    'Settings',
  'forge-backend':    'Local generations',
  'comfy-txt2img':    'Settings',
  'comfy-img2img':    'Settings',
  'comfy-inpaint':    'Settings',
  'comfy-sandbox':    'Settings',
  'comfy-backend':    'Local generations',
  'gpt-account':      'GPT generations',
  'gemini-home':      'Gemini generations',
  'gemini-chat':      'Chat',
  'gemini-code':      'Gemini Code',
  'gemini-image':     'Gemini generations',
  'gemini-edit':      'Gemini generations',
  'gemini-account':   'Gemini generations',
  'gemini-video':     'Gemini generations',
};

// v4.8.4 B5 — PAGE_MODE mapped each page to the generation mode its sidebar
// history should show. It fed `filteredHistory` and nothing else, and that fed
// the unreachable second HistoryPanel. Per-tab filtering now lives in one
// place: `entryOnTab` in utils, used by the live rail panel and the Gallery.

// Format last-export timestamp as relative time ("2m ago", "3h ago", etc.)
function formatExportTime(ts: number): string {
  if (!ts) return 'Never';
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

/* ⚠️ v6.1.2.1 — MODULE SCOPE, BECAUSE A CLOSURE HIDES A TDZ FROM THE COMPILER.
   This sat inside App(), declared around line 2126, which was fine while its
   only readers were the mounts near the bottom of the tree. v6.1.2's
   PROJECT_ARMS table reads it from a useMemo at ~1540 — earlier in the same
   function body — and `Cannot access 'PRESET_SETS' before initialization`
   crashed the whole app on first render.

   tsc did NOT catch it, and that is the lesson worth keeping: TS2448 fires for a
   direct reference (it caught exactly this shape on `onSpend` two builds ago),
   but inside a callback the compiler cannot know when the callback runs, so a
   temporal-dead-zone read there is invisible until it executes. Four imported
   constants in an object literal have no business being re-created per render
   anyway; at module scope the hazard cannot recur. */
const PRESET_SETS = {
  generic: SYSTEM_PRESETS as never,
  openaiChat: OPENAI_SYSTEM_PRESETS as never,
  openaiCode: OPENAI_CODE_PRESETS as never,
  claude: CLAUDE_PRESETS as never,
};

function lastNavigation(): { page?: Page; space?: SpaceId | 'kimi'; welcome?: boolean } {
  try { const saved = JSON.parse(sessionStorage.getItem('locai-navigation-v1') || '{}'); return saved && typeof saved === 'object' ? canonicalNavigation(saved) : {}; } catch { return {}; }
}
export default function App() {
  const accountLedger=useSyncExternalStore(subscribeLedger,getLedger,getLedger);
  useEffect(()=>{void ensureLedgerLoaded();},[]);
  // v6.8.6.6 corrective: the Shelf catches up with file changes at LocAI start, in the background (indexing yields to live work).
  useEffect(()=>{const t=setTimeout(()=>{void import('./utils/knowing/shelf').then(m=>m.reconcileShelfOnce()).catch(()=>undefined);},3000);return()=>clearTimeout(t);},[]);
  const [apiKey, setApiKeyState] = useState(() => getApiKey());
  const [page, setPage] = useState<Page>(() => lastNavigation().page || (getApiKey() || Object.values(storedAuxiliaryCredentials()).some(Boolean) ? 'image-to-video' : 'connections'));
  /* v6.1.2 — same redirect for a page restored from a previous session. */
  React.useEffect(() => {
    if (/^(gpt|gemini|kimi|claude)-projects$/.test(page)) {
      pickProjectsArm(page.replace('-projects', ''));
      setPage('projects');
    }
  }, [page]);
  const [labNavigation, setLabNavigation] = useState<{destination:'projects'|'roundtable';request:WorkspaceNavigationRequest}|null>(null);
  const [qualificationRouteError,setQualificationRouteError]=useState('');
  const [qualificationRequested,setQualificationRequested]=useState<{surface:PacketSurface;packet:QualificationPacket}|null>(null);
  /* v6.8.3.1 NM-04 — which packet's prompt actually reached a destination composer (drives the compact receipt). */
  const qualificationAttempt=React.useRef<{surface:PacketSurface;packet:QualificationPacket}|null>(null);
  const [qualificationInsertion,setQualificationInsertion]=useState<(QualificationInsertion&{surface:'interact'|'projects'|'roundtable';resolve:(error?:string)=>void})|null>(null);
  const [injectedPrompt, setInjectedPrompt] = useState('');
  const [injectedNegativePrompt, setInjectedNegativePrompt] = useState('');
  const [injectedProviderRecipe, setInjectedProviderRecipe] = useState<ProviderRecipe | null>(null);
  const [injectedImageUri, setInjectedImageUri] = useState('');
  /** v4.10 8c — one-shot, mirrors injectedImageUri's own pattern exactly.
   *  Set by handleRedo when a reference-to-video entry names the built
   *  reference it used; ReferenceToVideoPage re-selects it if still present
   *  and built, or falls back to the ad-hoc images restored alongside it and
   *  says so. */
  const [injectedReferenceCollectionId, setInjectedReferenceCollectionId] = useState('');
  // Multi-image injection: ALL source images for redo / welcome-card restores
  const [injectedImageUris, setInjectedImageUris] = useState<string[]>([]);
  const [injectedImageSlot, setInjectedImageSlot] = useState<number | null>(null);
  // v6.3 — Edit Sessions live in the Gallery archive, not KeepAlive. These are
  // one-shot navigation channels into Image → Image's session sub-workspace.
  const [editSessionSeedUri, setEditSessionSeedUri] = useState('');
  const [openEditSessionId, setOpenEditSessionId] = useState('');
  // v6.3 — one-shot local asset roles for Video Composer. These carry bytes
  // only between LocAI surfaces and never imply a provider-side upload.
  const [videoComposerStartUri, setVideoComposerStartUri] = useState('');
  const [videoComposerEndUri, setVideoComposerEndUri] = useState('');
  // Bumped when archive writes finish (imports) so the Gallery reloads at the
  // right moment instead of racing the IndexedDB writes.
  const [archiveVersion, setArchiveVersion] = useState(0);

  // ── Generation queue (v2.0) ────────────────────────────────────────────────
  // Submissions from any tab enter a single FIFO queue and run ONE at a time —
  // you can line up work across tabs instead of waiting. Each job is just a tiny
  // descriptor + closure (the page's own generation routine), so the queue itself
  // costs near-zero memory; pages keep their own loading/result/error UI, which
  // activates when their job reaches the front.
  interface QueueJob { id: string; mode: string; label: string; status: 'pending' | 'running'; run: () => Promise<void>; }
  const [genQueue, setGenQueue] = useState<QueueJob[]>([]);
  const [queueOpen, setQueueOpen] = useState(false);
  const [queueFlash, setQueueFlash] = useState(false);
  const queueBusyRef = React.useRef(false);
  const enqueueGeneration = React.useCallback((job: { mode: string; label: string; run: () => Promise<void> }) => {
    setGenQueue(q => [...q, { ...job, id: crypto.randomUUID(), status: 'pending' }]);
  }, []);
  React.useEffect(() => {
    if (queueBusyRef.current) return;
    const next = genQueue.find(j => j.status === 'pending');
    if (!next) return;
    queueBusyRef.current = true;
    setGenQueue(q => q.map(j => j.id === next.id ? { ...j, status: 'running' } : j));
    next.run()
      .catch(() => {
        // Failure detail lives in the page's error banner; the chip flashes red.
        setQueueFlash(true);
        setTimeout(() => setQueueFlash(false), 1800);
        // Auto-cancel (credit protection): a failure is nearly always systemic —
        // bad key, unverified org, quota — so drop the rest of THIS mode's queue
        // rather than replaying the same error a dozen times at full price.
        setGenQueue(q => q.filter(j => j.status === 'running' || j.mode !== next.mode));
      })
      .finally(() => {
        queueBusyRef.current = false;
        setGenQueue(q => q.filter(j => j.id !== next.id));
      });
  }, [genQueue]);
  const removeQueued = (id: string) => setGenQueue(q => q.filter(j => j.id !== id || j.status === 'running'));
  // Per-mode queue tallies so each tab can show "⧗ n" beside its submit button.
  const queueCounts = React.useMemo(() => {
    const counts: Record<string, number> = {};
    for (const j of genQueue) counts[j.mode] = (counts[j.mode] ?? 0) + 1;
    return counts;
  }, [genQueue]);
  // Per-tab model catalogs: Chat = conversational; Code = coding/agentic.
  // (No current xAI chat model returns IMAGE output — image generation is served
  // exclusively by /v1/images/generations — so no such model exists to list.)
  // v3.9.6: 4.5 was on Code and Compare but not Chat — an omission, not a
  // curation choice. It is also the model that answers with images when
  // "Imagine in chat" is enabled on the xAI console.
  // v4.3.2.1: this was an ID whitelist, so adding a model to CHAT_MODELS was not
  // enough — grok-4.6 was added and silently never appeared. Excluding the ones
  // that do not belong is the maintainable direction: a new model shows up by
  // default and only has to be argued OUT.
  const CHAT_TAB_EXCLUDE = XAI_CHAT_EXCLUDE;   // v6.6.6.4 — one list; the Hub census reads it too
  const CHAT_TAB_MODELS = CHAT_MODELS.filter(m => !CHAT_TAB_EXCLUDE.includes(m.id));
  /* v5.5.1 — G1/G2 from the v5.4.1 audit. xAI names grok-4.6 as the coding
     model; the Code tab offered 4.5 + Build only, so the same product had two
     menus. Same three on Code as Projects offers of the coding set. */
  const CODE_TAB_MODELS = CHAT_MODELS.filter(m => m.id === 'grok-4.6' || m.id === 'grok-4.5' || m.id === 'grok-build-0.1');

  // ── v4.0 Phase 0: chat sessions live in useChatSession, not raw useState ──
  // Same identifiers (chatMessages, chatConfig, …) so the rest of App and the
  // config panels keep working. The seam is now one hook per surface.
  const {
    messages: chatMessages, setMessages: setChatMessages,
    input: chatInput, setInput: setChatInput,
    config: chatConfig,
    patchConfig: patchChatConfig, resetConversation: resetChat,
    scopeKey: chatScope,
} = useInteractConversation('chat', 'xai', {
    // v4.6 — Ty's call. Verified against CHAT_MODELS rather than typed from the
    // message: 'grok-4.6' is types.ts:195. Only affects a FRESH session; an
    // existing saved config keeps whatever it had.
    model: 'grok-4.6',
    systemPrompt: '',
    temperature: 0.7,
    maxTokens: 4096,
    webSearch: false,
    reasoningEffort: 'none',
  });
  const {
    messages: codeMessages, setMessages: setCodeMessages,
    input: codeInput, setInput: setCodeInput,
    config: codeConfig,
    patchConfig: patchCodeConfig, resetConversation: resetCode,
    scopeKey: codeScope,
} = useInteractConversation('code', 'xai', {
    // v4.6 — 'grok-build-0.1' verified at types.ts:235, and it is already one of
    // the two ids CODE_TAB_MODELS narrows to, so the picker will offer it.
    model: 'grok-4.6',
    systemPrompt: '',
    temperature: 0.3,
    maxTokens: 4096,
    webSearch: false,
    codeInterpreter: true,
    reasoningEffort: 'high',
  });

  const { history, addEntry, removeEntry, updateThumbnail, clearHistory, loadFull, loadFullInputs, loadFullAudio, ensureArchived, sessionSpend, addSpend, resetSpend } = useHistory();
  const { prompts, savePrompt, deletePrompt, updatePrompt, reorderPrompt, savePromptVersion } = useSavedPrompts();
  // v3.7: the old Projects PAGE is retired in favour of per-provider chat
  // projects, but the pinned-generation store stays — the Gallery still writes
  // to it and the data is left intact rather than migrated or deleted.
  const { projects, togglePinGeneration } = useProjects();

  // ── Provider spaces (v2.8): 'xai' (LocAI Studio / xAI) and 'gpt' ──────────────────
  // Always boots into the Grok space; returning from GPT lands on the Welcome
  // screen per design. The GPT key is asked for ONCE (first click) and stored.
  const [activeSpace, setActiveSpace] = useState<SpaceId | 'kimi'>(() => lastNavigation().space || 'xai');

  // ── ComfyUI / unComfy space (v3.2) ───────────────────────────────────────
  // A second local backend, kept entirely separate from Forge's state so that
  // nothing on this side can reach into a subsystem that already works.
  const [comfyConnected, setComfyConnected] = useState(false);
  const [comfyChecking, setComfyChecking] = useState(false);
  const [comfyRefreshing, setComfyRefreshing] = useState(false);
  const [comfyCatalog, setComfyCatalog] = useState<ComfyCatalog>(EMPTY_COMFY_CATALOG);
  // ── unComfy state, v3.2.11: shared model, independent everything else ──────
  // B4 option (b): the model / text encoder / VAE / encoder-family are shared
  // across the three tabs — nobody wants to re-pick their model per tab — while
  // steps, CFG, size, seed, prompt, negative, face swap and ControlNet are held
  // PER MODE, so tuning inpaint no longer disturbs txt2img. Implemented as one
  // shared record plus three thin override records that layer on top; the merge
  // happens in the derived `comfyState` the active tab actually sees.
  type ComfyMode = 'txt2img' | 'img2img' | 'inpaint';
  const SHARED_KEYS: (keyof ComfyUIState)[] = ['unet', 'unetIsGguf', 'clip', 'clipIsGguf', 'clipType', 'vae', 'customWorkflow', 'useCustomWorkflow'];
  const [comfyShared, setComfyShared] = useState<ComfyUIState>(() => ({
    ...DEFAULT_COMFY_STATE,
    customWorkflow: localStorage.getItem(COMFY_WORKFLOW_KEY) ?? '',
  }));
  const [comfyPerMode, setComfyPerMode] = useState<Record<ComfyMode, ComfyUIState>>(() => ({
    txt2img: { ...DEFAULT_COMFY_STATE },
    img2img: { ...DEFAULT_COMFY_STATE },
    inpaint: { ...DEFAULT_COMFY_STATE },
  }));
  const [comfyPromptByMode, setComfyPromptByMode] = useState<Record<ComfyMode, string>>({ txt2img: '', img2img: '', inpaint: '' });
  const [comfyNegByMode, setComfyNegByMode] = useState<Record<ComfyMode, string>>({ txt2img: '', img2img: '', inpaint: '' });

  const comfyMode: ComfyMode = page === 'comfy-inpaint' ? 'inpaint'
    : page === 'comfy-img2img' ? 'img2img' : 'txt2img';

  // What the active tab sees: its own per-mode record with the shared model
  // fields overlaid. Sandbox and Backend read this too, always reflecting the
  // tab you last generated from.
  const comfyState: ComfyUIState = React.useMemo(() => {
    const base = comfyPerMode[comfyMode];
    const merged = { ...base };
    for (const k of SHARED_KEYS) (merged as Record<string, unknown>)[k] = comfyShared[k];
    return merged;
  }, [comfyPerMode, comfyShared, comfyMode]);

  const comfyPrompt = comfyPromptByMode[comfyMode];
  const comfyNegative = comfyNegByMode[comfyMode];
  const setComfyPrompt = React.useCallback((v: string) => setComfyPromptByMode(m => ({ ...m, [comfyMode]: v })), [comfyMode]);
  const setComfyNegative = React.useCallback((v: string) => setComfyNegByMode(m => ({ ...m, [comfyMode]: v })), [comfyMode]);
  const comfyProbedRef = React.useRef(false);

  // ── Pre-designated collection (v3.2.7) ────────────────────────────────────
  // Held once at app level rather than per page, and applied by wrapping the two
  // archive entry points. Every generating tab in every space files itself with
  // one implementation, and a provider added later inherits it for free. v3.2.6
  // put this on the two local pages, which was the wrong altitude — filing is an
  // archive concern, not a backend concern.
  // v3.3 B2: per-tab now. A single shared value pre-loaded the chosen collection
  // on every generating tab; each page remembers its own, keyed by page id.
  // v3.3.5.1 E1: per-tab, multi-collection.
  // v4.6 E2 — an image on its way from the Gallery to a chat composer. Keyed by
  // the destination page rather than held as a bare string, so a mount other
  // than the intended one can never consume it.
  // v4.7 — MCP servers are shared across every tab, not per-provider: a
  // documentation server is the same server whichever model is asking. Which
  // providers can USE it is decided by mcpForRequest, not by storing four lists.
  const [mcpServers, setMcpServersState] = useState<McpServer[]>(() => {
    try { return JSON.parse(localStorage.getItem('locai-mcp-servers') || '[]') as McpServer[]; }
    catch { return []; }
  });
  const setMcpServers = React.useCallback((next: McpServer[]) => {
    setMcpServersState(next);
    // Persisted immediately rather than in an effect: a server the user just
    // connected must survive a reload even if they navigate straight away.
    try { localStorage.setItem('locai-mcp-servers', JSON.stringify(next)); } catch { /* quota */ }
  }, []);

  const [chatInjectImage, setChatInjectImage] = useState<{ page: Page; uri: string } | null>(null);
  const attachToChat = React.useCallback((uri: string, provider: 'xai' | 'gpt' | 'gemini' | 'kimi' | 'anthropic') => {
    const target: Page = provider === 'gpt' ? 'gpt-chat'
      : provider === 'gemini' ? 'gemini-chat'
      : provider === 'kimi' ? 'kimi-chat' : provider === 'anthropic' ? 'claude-chat' : 'chat';
    setChatInjectImage({ page: target, uri });
    navigate(target);
  }, []);

  const [genCollectionByPage, setGenCollectionByPage] = useState<Record<string, string[]>>({});
  const [collRefresh, setCollRefresh] = useState(0);
  const genCollections = genCollectionByPage[page] ?? [];
  const setGenCollections = React.useCallback((v: string[]) => {
    setGenCollectionByPage(m => ({ ...m, [page]: v }));
  }, [page]);
  const fileEntry = React.useCallback((e: HistoryEntry): HistoryEntry => {
    const colls = genCollections.filter(Boolean);
    return colls.length ? { ...e, collections: [...(e.collections ?? []), ...colls] } : e;
  }, [genCollections]);

  const patchComfy = React.useCallback((patch: Partial<ComfyUIState>) => {
    const sharedPatch: Partial<ComfyUIState> = {};
    const modePatch: Partial<ComfyUIState> = {};
    for (const [k, v] of Object.entries(patch)) {
      if (SHARED_KEYS.includes(k as keyof ComfyUIState)) (sharedPatch as Record<string, unknown>)[k] = v;
      else (modePatch as Record<string, unknown>)[k] = v;
    }
    if (Object.keys(sharedPatch).length) {
      setComfyShared(prev => ({ ...prev, ...sharedPatch }));
      if (patch.customWorkflow !== undefined) {
        try { localStorage.setItem(COMFY_WORKFLOW_KEY, patch.customWorkflow); } catch { /* quota */ }
      }
    }
    if (Object.keys(modePatch).length) {
      setComfyPerMode(prev => ({ ...prev, [comfyMode]: { ...prev[comfyMode], ...modePatch } }));
    }
  }, [comfyMode]);

  const checkComfy = React.useCallback(async () => {
    setComfyChecking(true);
    try {
      const up = await pingComfy();
      setComfyConnected(up);
      if (up) {
        const cat = await fetchComfyCatalog();
        setComfyCatalog(cat);
        // Preselect the only sensible choice when there IS only one — but never
        // invent a filename, and never overwrite something already chosen.
        // Model / encoder / VAE are shared across modes; sampler / scheduler are
        // per-mode, so they are applied to all three mode records.
        setComfyShared(prev => {
          const next = { ...prev };
          const models = [...cat.ggufUnets, ...cat.safeUnets];
          if (!next.unet && cat.ggufUnets.length === 1) { next.unet = cat.ggufUnets[0]; next.unetIsGguf = true; }
          else if (!next.unet && models.length === 1) { next.unet = models[0]; next.unetIsGguf = cat.ggufUnets.includes(models[0]); }
          if (!next.clip && cat.clips.length === 1) { next.clip = cat.clips[0]; next.clipIsGguf = cat.ggufClips.includes(cat.clips[0]); }
          if (!next.vae && cat.vaes.length === 1) next.vae = cat.vaes[0];
          if (cat.clipTypes.length && !cat.clipTypes.includes(next.clipType)) next.clipType = cat.clipTypes[0];
          return next;
        });
        // B3: preselect a recommended face-restore model when the user has none.
        // CodeFormer first (best all-round), then GFPGAN, else the first listed.
        const pickRestore = (list: string[]): string | null => {
          const real = list.filter(m => m && m !== 'none');
          if (!real.length) return null;
          return real.find(m => /codeformer/i.test(m))
            ?? real.find(m => /gfpgan/i.test(m))
            ?? real[0];
        };
        setComfyPerMode(prev => {
          const out = { ...prev };
          (['txt2img', 'img2img', 'inpaint'] as ComfyMode[]).forEach(m => {
            const nx = { ...out[m] };
            if (cat.samplers.length && !cat.samplers.includes(nx.sampler)) nx.sampler = cat.samplers[0];
            if (cat.schedulers.length && !cat.schedulers.includes(nx.scheduler)) nx.scheduler = cat.schedulers[0];
            if ((!nx.faceRestoreModel || nx.faceRestoreModel === 'none')) {
              const rec = pickRestore(cat.faceRestorers);
              if (rec) nx.faceRestoreModel = rec;
            }
            out[m] = nx;
          });
          return out;
        });
      }
    } finally {
      setComfyChecking(false);
    }
  }, []);

  // Flux holds the lock by default, so probe ComfyUI once at startup rather than
  // waiting for the tab to be opened — otherwise "active" is only nominal and
  // the lock cannot tell whether anything is actually loaded.
  useEffect(() => {
    // Module-scope, not a ref: StrictMode mounts twice in dev and a ref is
    // recreated each time, which is why /object_info was fetched twice.
    if (SPACES.comfy.retired || comfyStartupProbed) return;
    comfyStartupProbed = true;
    comfyProbedRef.current = true;
    void checkComfy();
  }, [checkComfy]);

  /** Turns a photo into a saved ReActor face model, so later prompts can just
   *  name it. Runs as its own tiny graph — it produces no image, which is why it
   *  cannot be folded into a generation. */
  const saveFaceModel = React.useCallback(async (dataUri: string, name: string): Promise<string> => {
    try {
      const uploaded = await uploadImage(dataUri, `locai-face-src-${Date.now()}.png`);
      const g = buildSaveFaceModel(comfyCatalog.nodes, uploaded, name);
      await runComfyJob(g, newClientId());
      const cat = await fetchComfyCatalog();
      setComfyCatalog(cat);
      return cat.faceModels.includes(name)
        ? `✓ Saved as "${name}". Pick it under Saved face from now on.`
        : `Sent. If "${name}" does not appear in the list, press Rescan — ReActor writes it to disk and ComfyUI may need a moment.`;
    } catch (e) {
      return explainComfyError(e instanceof Error ? e.message : 'Could not save the face model');
    }
  }, [comfyCatalog.nodes]);

  const refreshComfy = React.useCallback(async () => {
    setComfyRefreshing(true);
    try { setComfyCatalog(await fetchComfyCatalog()); }
    finally { setComfyRefreshing(false); }
  }, []);

  // ── Forge (local backend) ────────────────────────────────────────────────
  // No key, no cost, no account — just a process that either answers or doesn't.
  const [forgeConnected, setForgeConnected] = useState(false);
  const [forgeChecking, setForgeChecking] = useState(false);
  const [forgeRefreshing, setForgeRefreshing] = useState(false);
  const [forgeCatalog, setForgeCatalog] = useState<ForgeCatalog>(EMPTY_CATALOG);
  const [forgeModules, setForgeModules] = useState<Array<{ name: string; label?: string }>>([]);
  const [forgeState, setForgeState] = useState<ForgeUIState>(DEFAULT_FORGE_STATE);
  const [sourceNatural, setSourceNatural] = React.useState<{ w: number; h: number } | null>(null);
  React.useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ w: number; h: number }>).detail;
      if (d && d.w > 0 && d.h > 0) setSourceNatural(d);
    };
    window.addEventListener('locai-source-dims', on);
    return () => window.removeEventListener('locai-source-dims', on);
  }, []);

  const [forgePrompt, setForgePrompt] = useState('');
  /* v5.4.1 — Compare opens on Chat. It defaulted to Text → Image, which is not
     what the space is for and is not what the nav lists first. */
  const [compareMode, setCompareMode] = useState<'t2i' | 'i2i' | 'chat' | 't2v' | 'i2v'>('chat');
  const [forgeNegative, setForgeNegative] = useState('');
  const forgeProbedRef = React.useRef(false);

  const patchForge = React.useCallback((patch: Partial<ForgeUIState>) => {
    setForgeState(prev => ({ ...prev, ...patch }));
  }, []);

  const checkForge = React.useCallback(async () => {
    setForgeChecking(true);
    try {
      const up = await pingForge();
      setForgeConnected(up);
      if (up) {
        const cat = await fetchCatalog();
        setForgeCatalog(cat);
        setForgeModules(await fetchModules());
        // Adopt whatever Forge already has attached, so a selection made in its
        // own UI carries over instead of being silently overwritten.
        const active = await getActiveModules();
        if (active.length) setForgeState(prev => (prev.modules.length ? prev : { ...prev, modules: active }));
        // v3.1 hotfix: no silent auto-attach. The setting persists server-side
        // and a bad path (or a corrupt download) poisons EVERY model, not just
        // Flux. The rail's "Attach Flux set" button remains the explicit path.
        // Adopt whatever the backend actually has, rather than assuming defaults.
        setForgeState(prev => {
          const chosen = prev.checkpoint || cat.models.find(m => m.title === cat.currentModel)?.title || cat.models[0]?.title || '';
          const arch = inferArch(cat.models.find(m => m.title === chosen)?.name || chosen);
          const ad = ARCH_DEFAULTS[arch];
          return {
          ...prev,
          // Size follows the model's training resolution — see ARCH_DEFAULTS.
          ...(prev.checkpoint ? {} : { width: ad.width, height: ad.height, steps: ad.steps, cfgScale: ad.cfgScale }),
          checkpoint: chosen,
          sampler: cat.samplers.some(s => s.name === prev.sampler) ? prev.sampler : (cat.samplers[0]?.name ?? prev.sampler),
          scheduler: cat.schedulers.some(s => s.name === prev.scheduler) ? prev.scheduler : (cat.schedulers[0]?.name ?? prev.scheduler),
          hrUpscaler: cat.upscalers.some(u => u.name === prev.hrUpscaler) ? prev.hrUpscaler : (cat.upscalers[0]?.name ?? prev.hrUpscaler),
          };
        });
      }
    } finally {
      setForgeChecking(false);
    }
  }, []);

  const refreshForge = React.useCallback(async () => {
    setForgeRefreshing(true);
    try { await refreshCatalog(); setForgeCatalog(await fetchCatalog()); setForgeModules(await fetchModules()); }
    finally { setForgeRefreshing(false); }
  }, []);

  /** Pasting a prompt containing <lora:…> tags lifts them into the stack. */
  const setForgePromptSmart = React.useCallback((text: string) => {
    if (/<lora:/i.test(text)) {
      const { clean, stack } = parseLoras(text);
      setForgePrompt(clean);
      setForgeState(prev => {
        const names = new Set(prev.loras.map(l => l.name));
        return { ...prev, loras: [...prev.loras, ...stack.filter(s => !names.has(s.name))] };
      });
      return;
    }
    setForgePrompt(text);
  }, []);
  const [openaiKey, setOpenaiKey] = useState<string>(() => localStorage.getItem('grok-studio-openai-key') ?? '');
  const [geminiKey, setGeminiKeyState] = useState<string>(() => getGeminiKey() ?? '');
  const [geminiModels, setGeminiModels] = useState<{ chat: GeminiModel[]; image: GeminiModel[] }>({ chat: FALLBACK_CHAT, image: FALLBACK_IMAGE });
  // Only the setter is used — the flag is read by Account's own catalog test.
  const [, setGeminiCatalogLive] = useState(false);
  const [geminiSessionSpend, setGeminiSessionSpend] = useState(0);
  /* v5.2.6 — the conversation moves up here with the page, through the SAME
     `useChatSession` every other space uses. Its own comment states the rule
     this satisfies: "new chat work should touch this hook and the ChatPage
     mount, not scatter more useState into App." Gemini having neither is what
     let four builds of improvements pass it by.
     The config keeps Gemini's shape — `googleSearch`, `codeExecution` and the
     rest are not `ChatConfig` fields and flattening them would average away the
     provider differences Ty asked me to respect. */
  const {
    messages: geminiChatMessages, setMessages: setGeminiChatMessages,
    input: geminiChatInput, setInput: setGeminiChatInput,
    config: geminiChatConfigRaw, setConfig: setGeminiChatConfigRaw,
    resetConversation: resetGeminiChat,
    scopeKey: geminiChatScope,
} = useInteractConversation('gemini-chat', 'gemini', {
    model: 'gemini-3.8-flash', systemPrompt: '', temperature: 0.7, maxTokens: 8192,
    googleSearch: false, codeExecution: false,
  } as never);
  /** Gemini's own config shape, read back out of the shared session. */
  const geminiChatConfig = geminiChatConfigRaw as unknown as GeminiChatConfig;
  const setGeminiChatConfig = setGeminiChatConfigRaw as unknown as
    React.Dispatch<React.SetStateAction<GeminiChatConfig>>;
  // Prefetch catalog when a key is already in localStorage so Image/Chat tabs are live immediately.
  React.useEffect(() => {
    const k = getGeminiKey();
    if (k) void fetchGeminiCatalog(k).then(applyGeminiCatalog);
  }, []);
  const [geminiSpendTotal, setGeminiSpendTotal] = useState<number>(() => Number(localStorage.getItem(GEMINI_SPEND_KEY) ?? '0') || 0);
  const addGeminiSpend = (amount: number, opts?: SpendOpts) => {
    if (opts?.ledger !== false) recordLedger({ space: 'gemini', provider: 'gemini', usd: amount, ...ledgerExtra(opts) });   // v6.0 — the ledger row behind the float (the Hub writes its own richer row)
    setGeminiSessionSpend(s => s + amount);
    setGeminiSpendTotal(prev => {
      const next = prev + amount;
      try { localStorage.setItem(GEMINI_SPEND_KEY, String(next)); } catch { /* Keep the current in-memory spend display when browser storage is unavailable. */ }
      return next;
    });
  };
  const applyGeminiCatalog = (cat: CatalogResult) => {
    setGeminiModels({ chat: cat.chat, image: cat.image });
    setGeminiCatalogLive(cat.live);
    if (cat.chat.length && !geminiChatConfig.model) {
      setGeminiChatConfig(c => c.model ? c : ({ ...c, model: cat.chat[0].id }));
    }
  };
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [pendingSpace, setPendingSpace] = useState<'gpt' | 'compare'>('gpt');
  const [keyDraft, setKeyDraft] = useState('');
  const [gptModels, setGptModels] = useState<{ chat: OpenAIModelInfo[]; image: OpenAIModelInfo[]; code: OpenAIModelInfo[] }>({ chat: OPENAI_CHAT_FALLBACK, image: OPENAI_IMAGE_FALLBACK, code: OPENAI_CODE_FALLBACK });
  const gptModelsLoadedRef = React.useRef(false);
  const gptModelsFetchedAtRef = React.useRef(0);   // v5.3.2.2 — see the re-check below
  // v4.0 Phase 0: GPT chat + code sessions via useChatSession
  /* ── v6.6.5 Checkpoint Two — FIRST SURFACE MIGRATED ───────────────────────
     GPT Chat is the proving ground for durable sibling conversations. It calls
     `useInteractConversation` instead of `useChatSession`; everything else about
     this surface — the ChatPage props below, the sender, the transport — is
     byte-for-byte what it was, because the hook returns the same ChatSession
     contract. The owner's existing single gpt-chat session is adopted as
     conversation #1 on first load (utils/conversationStore.ts
     `migrateLegacySurface`); the legacy recovery record is left on disk.

     The other fifteen surfaces still call `useChatSession` and are untouched.
     Both paths coexist deliberately so each provider can be moved and proven
     on its own rather than in one irreversible sweep. */
  const gptChatSession = useInteractConversation('gpt-chat', 'openai', {
    model: 'gpt-6.1-sol', systemPrompt: '', temperature: 0.7,
    maxTokens: 4096, webSearch: false, reasoningEffort: 'medium',
  });
  const {
    messages: gptChatMessages, setMessages: setGptChatMessages,
    input: gptChatInput, setInput: setGptChatInput,
    config: gptChatConfig,
    patchConfig: patchGptChatConfig, resetConversation: resetGptChat,
    scopeKey: gptChatScope,
} = gptChatSession;
  const {
    messages: gptCodeMessages, setMessages: setGptCodeMessages,
    input: gptCodeInput, setInput: setGptCodeInput,
    config: gptCodeConfig,
    patchConfig: patchGptCodeConfig, resetConversation: resetGptCode,
    scopeKey: gptCodeScope,
} = useInteractConversation('gpt-code', 'openai', {
    model: 'gpt-5.3-codex', systemPrompt: '', temperature: 0.3,
    maxTokens: 4096, webSearch: false, codeInterpreter: true, reasoningEffort: 'high',
  });
  // OpenAI exposes no balance/spend endpoint to a normal project key, so we keep
  // our own cumulative ledger from each response's usage object. Honest by design.
  const [gptSpendTotal, setGptSpendTotal] = useState<number>(() => Number(localStorage.getItem('grok-studio-gpt-spend') ?? '0') || 0);
  const [gptSessionSpend, setGptSessionSpend] = useState(0);
  const addGptSpend = React.useCallback((amount: number, opts?: SpendOpts) => {
    if (opts?.ledger !== false) recordLedger({ space: 'gpt', provider: 'gpt', usd: amount, ...ledgerExtra(opts) });   // v6.0 — the ledger row behind the float (the Hub writes its own richer row)
    /* ⚠️ v6.1.1 — THE SESSION BUMP BELONGS HERE, like Gemini, Claude and Kimi.
       It was left to each CALLER — `onSpend={(a) => { setGptSessionSpend(...); addGptSpend(a); }}`
       typed out at four mounts — so any caller that did not wrap it (every
       Projects turn, for one) moved the lifetime total and the ledger while the
       topbar chip stayed at <$0.01. Ty found the three numbers disagreeing on
       the GPT space. One writer, five readers. */
    setGptSessionSpend(s => s + (Number.isFinite(amount) ? amount : 0));
    setGptSpendTotal(prev => {
      const next = prev + (Number.isFinite(amount) ? amount : 0);
      try { localStorage.setItem('grok-studio-gpt-spend', String(next)); } catch { /* quota */ }
      return next;
    });
  }, []);
  // ChatModelInfo shape: the panes read `label`, `description` and the per-M
  // prices. v2.9.6 mapped to `name`, so the empty state rendered blank and the
  // price line showed literal "$/M in".
  const toCatalog = (list: OpenAIModelInfo[]) => list.map(m => {
    const p = rateOrNull('gpt', m.id);   // v6.1.2 — same resolver as the chip
    return {
      id: m.id,
      label: m.label,
      description: m.sublabel ?? '',
      supportsVision: false,
      supportsReasoningEffort: /^(gpt-5|o\d)/.test(m.id),
      inputPricePerM: p?.[0] ?? 0,
      outputPricePerM: p?.[1] ?? 0,
    };
  });
  const gptChatCatalog = React.useMemo(() => toCatalog(gptModels.chat), [gptModels]);
  const gptCodeCatalog = React.useMemo(() => toCatalog(gptModels.code), [gptModels]);

  /* ── v5.1.0 Claude (Anthropic) ─────────────────────────────────────────────
   * Chat + Code + Projects + Account. Anthropic exposes no image or video
   * endpoint, so — like Kimi — this space has no Generate section and
   * contributes nothing to the Gallery.
   *
   * The key is stored on its own localStorage prefix. It is a SEPARATE
   * credential from any Claude.ai subscription: a Pro plan does not include
   * API usage, and API spend runs on Console credits, so the figure this space
   * reports is real money that a subscription does not cover. That is stated
   * on the Account tab rather than assumed to be understood.
   */
  const [claudeKey, setClaudeKeyState] = useState(() => {
    try { return localStorage.getItem(ANTHROPIC_KEY_STORAGE) || ''; } catch { return ''; }
  });
  const setClaudeKey = React.useCallback((k: string) => {
    setClaudeKeyState(k);
    try {
      if (k) localStorage.setItem(ANTHROPIC_KEY_STORAGE, k);
      else localStorage.removeItem(ANTHROPIC_KEY_STORAGE);
    } catch { /* private mode */ }
  }, []);
  /* v5.1.3 — a ref, and the reason is load-bearing.
   * `runAppTool` is declared ~1,300 lines below `claudeSender`. Calling it from
   * inside the sender's body works, because the call happens long after render.
   * Putting it in the sender's DEPENDENCY ARRAY would not: that array is
   * evaluated during render, above the declaration, which is a temporal-dead-
   * zone ReferenceError — and on keep-alive pages one throw in a render path is
   * a white screen for the whole app (C2.4). Omitting it from the deps instead
   * would capture the first render's copy and go stale.
   * The ref sidesteps both: declared here, pointed at the live function below,
   * always current, never a dependency. */
  const runAppToolRef = React.useRef<((
    n: string,
    a: Record<string, unknown>,
    onImage?: (uri: string) => void,
    by?: string,
  ) => Promise<string>) | null>(null);
  const [claudeModels, setClaudeModels] = useState<ClaudeModel[]>(FALLBACK_CLAUDE_CHAT);
  const [claudeCatalogProblem, setClaudeCatalogProblem] = useState<string | null>(null);
  /* v5.2.4 — SESSION vs LIFETIME. The chrome says "Session:" and for Claude and
     Kimi it was rendering `claudeSpend` / `kimiSpend`, which are PERSISTED
     lifetime totals restored from storage on boot. GPT and Gemini each had a
     separate session accumulator, AND SO DID THESE TWO — `claudeSessionSpend`
     and `kimiSessionSpend` were declared, reset, and passed to the Account
     page, but the topbar chip rendered the LIFETIME figure instead. So Ty's
     chip read $0.23 while the turn that produced it cost $0.11374. Both numbers
     were right; the chip was reading the wrong one. The fix is four characters
     of variable name, and the reason it survived is that both values are money
     in dollars and neither looks obviously wrong on its own. */
  const [claudeSpend, setClaudeSpend] = useState<number>(() => {
    try { return parseFloat(localStorage.getItem(ANTHROPIC_SPEND_KEY) || '0') || 0; } catch { return 0; }
  });
  const [claudeSessionSpend, setClaudeSessionSpend] = useState(0);
  const addClaudeSpend = React.useCallback((amount: number, opts?: SpendOpts) => {
    if (opts?.ledger !== false) recordLedger({ space: 'claude', provider: 'anthropic', usd: amount, ...ledgerExtra(opts) });   // v6.0 — the ledger row behind the float (the Hub writes its own richer row)
    setClaudeSessionSpend(s => s + amount);
    setClaudeSpend(prev => {
      const next = prev + amount;
      try { localStorage.setItem(ANTHROPIC_SPEND_KEY, String(next)); } catch { /* private mode */ }
      return next;
    });
  }, []);

  /* ── v6.4.2 (§18/§23/§25) — THE THREE NEW PROVIDERS' CHAT AND CODE TABS ────
     Each is an ordinary `useChatSession` + `ChatPage` mount. They reuse the
     OpenAI-dialect transport because that is what all three speak; identity,
     pricing and provenance come from the API base through `compatProvider`,
     so a Qwen turn is never labelled or priced as OpenAI. */
  const {
    messages: deepseekChatMessages, setMessages: setDeepseekChatMessages,
    input: deepseekChatInput, setInput: setDeepseekChatInput,
    config: deepseekChatConfig, setConfig: setDeepseekChatConfig,
    patchConfig: patchDeepseekChatConfig, resetConversation: resetDeepseekChat,
  } = useInteractConversation('deepseek-chat', 'deepseek', DEEPSEEK_CHAT_DEFAULTS);
  const {
    messages: deepseekCodeMessages, setMessages: setDeepseekCodeMessages,
    input: deepseekCodeInput, setInput: setDeepseekCodeInput,
    config: deepseekCodeConfig, setConfig: setDeepseekCodeConfig,
    patchConfig: patchDeepseekCodeConfig, resetConversation: resetDeepseekCode,
  } = useInteractConversation('deepseek-code', 'deepseek', codeDefaults(DEEPSEEK_CHAT_DEFAULTS));
  const {
    messages: zaiChatMessages, setMessages: setZaiChatMessages,
    input: zaiChatInput, setInput: setZaiChatInput,
    config: zaiChatConfig, setConfig: setZaiChatConfig,
    patchConfig: patchZaiChatConfig, resetConversation: resetZaiChat,
  } = useInteractConversation('zai-chat', 'zai', ZAI_CHAT_DEFAULTS);
  const {
    messages: zaiCodeMessages, setMessages: setZaiCodeMessages,
    input: zaiCodeInput, setInput: setZaiCodeInput,
    config: zaiCodeConfig, setConfig: setZaiCodeConfig,
    patchConfig: patchZaiCodeConfig, resetConversation: resetZaiCode,
  } = useInteractConversation('zai-code', 'zai', codeDefaults(ZAI_CHAT_DEFAULTS));
  const {
    messages: alibabaChatMessages, setMessages: setAlibabaChatMessages,
    input: alibabaChatInput, setInput: setAlibabaChatInput,
    config: alibabaChatConfig, setConfig: setAlibabaChatConfig,
    patchConfig: patchAlibabaChatConfig, resetConversation: resetAlibabaChat,
  } = useInteractConversation('alibaba-chat', 'alibaba', ALIBABA_CHAT_DEFAULTS);
  const {
    messages: alibabaCodeMessages, setMessages: setAlibabaCodeMessages,
    input: alibabaCodeInput, setInput: setAlibabaCodeInput,
    config: alibabaCodeConfig, setConfig: setAlibabaCodeConfig,
    patchConfig: patchAlibabaCodeConfig, resetConversation: resetAlibabaCode,
  } = useInteractConversation('alibaba-code', 'alibaba', codeDefaults(ALIBABA_CHAT_DEFAULTS));

  /* v6.6.5 Checkpoint Two — SECOND SURFACE MIGRATED. Claude runs a different
     transport from GPT (utils/anthropic.ts, not the Responses path), which is
     the point: if the seam generalises across those two it generalises. */
  const claudeChatSession = useInteractConversation('claude-chat', 'anthropic', {
    model: 'claude-sonnet-5',
    systemPrompt: '',
    temperature: 1,
    // Anthropic REQUIRES max_tokens on every request, so this is not an
    // optional ceiling the way it is elsewhere — it is part of a valid body.
    maxTokens: 8192,
    webSearch: false,
    /* v5.1.5 — 'high' is the API's own default and thinking runs by default on
       these models, so a fresh session behaves exactly as Anthropic intends
       rather than as this app once guessed. */
    reasoningEffort: 'high',
    thinkingMode: 'adaptive',
  });
  const {
    messages: claudeChatMessages, setMessages: setClaudeChatMessages,
    input: claudeChatInput, setInput: setClaudeChatInput,
    config: claudeChatConfig, setConfig: setClaudeChatConfig,
    patchConfig: patchClaudeChatConfig, resetConversation: resetClaudeChat,
    scopeKey: claudeChatScope,
} = claudeChatSession;
  const {
    messages: claudeCodeMessages, setMessages: setClaudeCodeMessages,
    input: claudeCodeInput, setInput: setClaudeCodeInput,
    config: claudeCodeConfig,
    patchConfig: patchClaudeCodeConfig, resetConversation: resetClaudeCode,
    scopeKey: claudeCodeScope,
} = useInteractConversation('claude-code', 'anthropic', {
    model: 'claude-opus-5',
    systemPrompt: '',
    temperature: 1,
    maxTokens: 16384,
    webSearch: false,
    reasoningEffort: 'high',
    thinkingMode: 'adaptive',
  });

  // Catalogue is read from the key, never hardcoded as truth. The problem
  // string is kept so the Account tab can SAY the list is a fallback rather
  // than showing a built-in list that looks live (the v4.9.1 lesson).
  React.useEffect(() => {
    if (!claudeKey) { setClaudeModels(FALLBACK_CLAUDE_CHAT); setClaudeCatalogProblem(null); return; }
    const ac = new AbortController();
    void fetchClaudeCatalog(claudeKey, ac.signal)
      .then(cat => { setClaudeModels(cat.models); setClaudeCatalogProblem(cat.problem); })
      .catch(() => { /* aborted */ });
    return () => ac.abort();
  }, [claudeKey]);

  // A saved model that vanishes from the catalogue would 404 on every message.
  React.useEffect(() => {
    if (!claudeModels.length) return;
    if (!claudeModels.some(m => m.id === claudeChatConfig.model)) {
      setClaudeChatConfig(prev => ({ ...prev, model: claudeModels[0].id }));
    }
  }, [claudeModels, claudeChatConfig.model, setClaudeChatConfig]);

  /* ── v6.4.3 (§21) — INCUMBENT PROFILES, COMPOSED FROM LIVE CATALOGS ────────
     Seeded from App rather than inside the module because GPT's and Gemini's
     catalogs come from live `/v1/models` fetches: a util reaching for them at
     import time would capture whatever had loaded by then, which is usually
     nothing. Re-running on catalog change keeps the profiles current instead of
     freezing whatever the first fetch returned.

     This is what stops most Models & Roles cards reading "detailed profile not
     seeded" — the facts were always here, in registries nobody had connected. */


  const claudeCatalog = React.useMemo(() => claudeModels.map(m => ({
    id: m.id, label: m.label, blurb: m.blurb,
  })), [claudeModels]);

  /**
   * The Claude transport, shaped like `sendChatMessage` so `ChatPage` consumes
   * it unchanged. Thinking budget is derived from the session's max tokens and
   * clamped in ONE place (`clampThinkingBudget`) rather than per surface.
   */
  /* ── v5.2.6 · GEMINI MOVES ONTO THE SHARED PAGE ────────────────────────────
   *
   * Ty, after the fourth build in a row that skipped it: "when I said
   * extrapolate out to all interact tabs, why did you skip over Gemini?"
   * Because Gemini rendered its own page, and I kept defining "global" as
   * "everything ChatPage renders". Four builds of composer, work-log rows,
   * prompt drawer, budget and assistant text landed everywhere else and stopped
   * at the one space that was structurally different — not by decision, by
   * omission, four times.
   *
   * `sendFn` is the seam that already exists for exactly this: it is how Claude
   * joined without the page learning anything about Anthropic. Gemini's page
   * predates that seam rather than needing one of its own.
   *
   * ⚠️ WHAT STAYS GEMINI-SHAPED, because Ty is right that providers differ:
   *  · Its TOOL FLAGS keep their own names on `GeminiChatConfig`
   *    (`googleSearch`, `codeExecution`, `urlContext`, `fileSearch`) and are
   *    read from the closure here rather than flattened into `ChatConfig`.
   *    Flattening is how a provider's behaviour gets quietly averaged.
   *  · Its RAIL is still `GeminiChatConfigPanel` — its tools are not the others'
   *    tools and a shared panel would have to pretend they were.
   *  · Grounding citations and code-execution results are mapped onto
   *    `toolEvents`, so they render through the same disclosure every other
   *    space uses instead of a second renderer.
   *
   * ⚠️ AND ONE HONEST LOSS: `geminiGenerate` does not stream, so the reply
   * arrives in a single chunk rather than typing itself out. That is the
   * transport, not the page; making it stream is `streamGenerateContent` and
   * its own build. Everything else about the tab is now identical to the rest.
   */
  const geminiSender = React.useMemo(() => makeGeminiSender({ geminiChatConfig, runAppToolRef }), [geminiChatConfig]);
  /* v6.4.2 (§23) — DeepSeek's documented Responses transport. Stateless, with
     its own input-item and tool contract; see utils/deepseek.ts. */
  const deepseekSender = React.useMemo(() => makeDeepSeekSender(), []);

  const claudeSender = React.useMemo(() => makeClaudeSender({ runAppToolRef }), []);

  // ── v3.8 Kimi (Moonshot) ───────────────────────────────────────────────────
  // Chat + Projects + Account only. Moonshot exposes no image or video
  // generation endpoint, so this space has no Generate section at all and
  // contributes nothing to the Gallery — it is a pure Interact surface.
  const [kimiKey, setKimiKeyState] = useState(() => getKimiKey());
  const [connectionFocus, setConnectionFocus] = useState<CloudProviderId | null>(null);
  const [connectionRevision, setConnectionRevision] = useState(0);
  useEffect(() => {
    const changed = () => setConnectionRevision(v => v + 1);
    window.addEventListener(ALIBABA_PROFILE_EVENT, changed);
    initializeAlibabaProfiles();
    return () => window.removeEventListener(ALIBABA_PROFILE_EVENT, changed);
  }, []);
  const availabilityRevision = React.useSyncExternalStore(subscribeAvailability, getAvailabilityRevision, getAvailabilityRevision);
  const providerConnections = React.useMemo(() => {
    const stored = storedAuxiliaryCredentials();
    return buildProviderConnections({
      ...stored,
      xai: apiKey,
      openai: openaiKey,
      gemini: geminiKey,
      anthropic: claudeKey,
      kimi: kimiKey,
    }, readStoredConfigs());
  }, [apiKey, openaiKey, geminiKey, claudeKey, kimiKey, connectionRevision, availabilityRevision]);
  React.useEffect(() => {
    const credentials = { ...storedAuxiliaryCredentials(), xai: apiKey, openai: openaiKey, gemini: geminiKey, anthropic: claudeKey, kimi: kimiKey };
    const configs = readStoredConfigs();
    for (const descriptor of PROVIDER_CONNECTIONS) syncConnectionAvailability(descriptor.id, credentials[descriptor.id] ?? '', { storedConfig: configs[descriptor.id] ?? '' });
  }, [apiKey, openaiKey, geminiKey, claudeKey, kimiKey, connectionRevision]);
  /* v6.6.3 — Interact destinations for ticket routing (every provider listed; unconnected ones say so). */
  const intakeProviders = React.useMemo<IntakeProvider[]>(() => {
    const SPACE_OF: Record<string, string> = { xai: 'xai', openai: 'gpt', gemini: 'gemini', anthropic: 'claude', kimi: 'kimi', deepseek: 'deepseek', zai: 'zai', alibaba: 'alibaba' };
    return providerConnections
      .filter(c => SPACE_OF[c.id])
      .map(c => ({ space: SPACE_OF[c.id], label: c.name, connected: !!c.connected }));
  }, [providerConnections]);
  const providerConnected = React.useMemo(() => Object.fromEntries(providerConnections.map(c => [c.id, c.connected])) as Partial<Record<CloudProviderId, boolean>>, [providerConnections]);
  /* v6.4.2 — the resolved Alibaba deployment. Null until region and workspace
     are both set, which is why the chat base is empty and the space reads as
     locked rather than calling a host built from half a config. */
  const alibabaCtx = React.useMemo(() => {
    const c = providerConnections.find(x => x.id === 'alibaba');
    if (!c?.credentialPresent) return null;
    const r = alibabaContext({ apiKey: storedAuxiliaryCredentials().alibaba ?? '', config: c.configValues });
    return r.ok ? r.ctx : null;
  }, [providerConnections]);
  /* v6.4.3 (§7) — one place that says which page belongs to which new provider,
     so the rail branch and the mounts cannot disagree about it. */
  const newProviderTab = React.useCallback((space: 'deepseek' | 'zai' | 'alibaba', pageId: string) => {
    const isCode = pageId.endsWith('-code');
    const bySpace = {
      deepseek: isCode
        ? { config: deepseekCodeConfig, patch: patchDeepseekCodeConfig, reset: resetDeepseekCode, setMessages: setDeepseekCodeMessages, input: deepseekCodeInput, setInput: setDeepseekCodeInput }
        : { config: deepseekChatConfig, patch: patchDeepseekChatConfig, reset: resetDeepseekChat, setMessages: setDeepseekChatMessages, input: deepseekChatInput, setInput: setDeepseekChatInput },
      zai: isCode
        ? { config: zaiCodeConfig, patch: patchZaiCodeConfig, reset: resetZaiCode, setMessages: setZaiCodeMessages, input: zaiCodeInput, setInput: setZaiCodeInput }
        : { config: zaiChatConfig, patch: patchZaiChatConfig, reset: resetZaiChat, setMessages: setZaiChatMessages, input: zaiChatInput, setInput: setZaiChatInput },
      alibaba: isCode
        ? { config: alibabaCodeConfig, patch: patchAlibabaCodeConfig, reset: resetAlibabaCode, setMessages: setAlibabaCodeMessages, input: alibabaCodeInput, setInput: setAlibabaCodeInput }
        : { config: alibabaChatConfig, patch: patchAlibabaChatConfig, reset: resetAlibabaChat, setMessages: setAlibabaChatMessages, input: alibabaChatInput, setInput: setAlibabaChatInput },
    } as const;
    return bySpace[space];
  }, [deepseekChatConfig, deepseekCodeConfig, zaiChatConfig, zaiCodeConfig, alibabaChatConfig, alibabaCodeConfig,
      deepseekChatInput, deepseekCodeInput, zaiChatInput, zaiCodeInput, alibabaChatInput, alibabaCodeInput]);

  const newProviderCredential = React.useCallback(
    (id: 'deepseek' | 'zai' | 'alibaba') => storedAuxiliaryCredentials()[id] ?? '',
    [connectionRevision],
  );
  const deepseekKey = newProviderCredential('deepseek');
  const zaiKey = newProviderCredential('zai');
  const alibabaKey = newProviderCredential('alibaba');
  const alibabaApiBase = alibabaChatBase(alibabaCtx);

  /* v6.4.2 (§14/§21) — Alibaba's price depends on the connected REGION, which is
     connection state. The canonical resolver receives the active regional profile;
     an unresolved region or unverified exact model rate remains Unknown. */
  React.useEffect(() => {
    const alibaba = providerConnections.find(c => c.id === 'alibaba');
    const deployment = alibaba?.connected ? alibabaDeployment(alibaba.configValues) : null;
    setAlibabaPriceRegion(deployment?.region ?? null);
  }, [providerConnections]);

  const connectProvider = React.useCallback((provider: CloudProviderId, credential: string, config?: Record<string, string>) => {
    clearConnectionAvailability(provider);
    if (provider === 'xai') { setApiKey(credential); setApiKeyState(credential); }
    else if (provider === 'openai') { localStorage.setItem('grok-studio-openai-key', credential); setOpenaiKey(credential); gptModelsLoadedRef.current = false; }
    else if (provider === 'gemini') { setGeminiKey(credential); setGeminiKeyState(credential); }
    else if (provider === 'anthropic') setClaudeKey(credential);
    else if (provider === 'kimi') { setKimiKey(credential); setKimiKeyState(credential); }
    else {
      const descriptor = PROVIDER_CONNECTIONS.find(d => d.id === provider);
      const keyRef = provider === 'alibaba' ? activeAlibabaProfile()?.keyRef ?? descriptor?.credentialKey : descriptor?.credentialKey;
      if (keyRef) localStorage.setItem(keyRef, credential);
    }
    // v6.4.2 (§11) — provider-specific config, persisted as declared fields.
    if (config) writeStoredConfig(provider, config);
    setConnectionRevision(n => n + 1);
  }, [setClaudeKey]);

  const disconnectProvider = React.useCallback((provider: CloudProviderId) => {
    if (provider === 'xai') { clearApiKey(); setApiKeyState(''); }
    else if (provider === 'openai') { localStorage.removeItem('grok-studio-openai-key'); setOpenaiKey(''); }
    else if (provider === 'gemini') { clearGeminiKey(); setGeminiKeyState(''); }
    else if (provider === 'anthropic') setClaudeKey('');
    else if (provider === 'kimi') { clearKimiKey(); setKimiKeyState(''); }
    else {
      const descriptor = PROVIDER_CONNECTIONS.find(d => d.id === provider);
      const keyRef = provider === 'alibaba' ? activeAlibabaProfile()?.keyRef ?? descriptor?.credentialKey : descriptor?.credentialKey;
      if (keyRef) localStorage.removeItem(keyRef);
    }
    setConnectionRevision(n => n + 1);
  }, [setClaudeKey]);
  const [kimiModels, setKimiModels] = useState<KimiModel[]>(FALLBACK_KIMI_CHAT);
  const [kimiSpend, setKimiSpend] = useState<number>(() => {
    try { return parseFloat(localStorage.getItem(KIMI_SPEND_KEY) || '0') || 0; } catch { return 0; }
  });
  const [kimiSessionSpend, setKimiSessionSpend] = useState(0);
  // v4.0 Phase 0: Kimi chat session via useChatSession
  const {
    messages: kimiChatMessages, setMessages: setKimiChatMessages,
    input: kimiChatInput, setInput: setKimiChatInput,
    config: kimiChatConfig, setConfig: setKimiChatConfig,
    patchConfig: patchKimiChatConfig, resetConversation: resetKimiChat,
    scopeKey: kimiChatScope,
} = useInteractConversation('kimi-chat', 'kimi', {
    model: 'kimi-k3',
    systemPrompt: '',
    temperature: 0.7,
    maxTokens: 8192,
    webSearch: false,
    reasoningEffort: 'high',
  });
  // setKimiChatConfig still used by the catalog-fallback effect below

  const addKimiSpend = React.useCallback((amount: number, opts?: SpendOpts) => {
    if (opts?.ledger !== false) recordLedger({ space: 'kimi', provider: 'kimi', usd: amount, ...ledgerExtra(opts) });   // v6.0 — the ledger row behind the float (the Hub writes its own richer row)
    setKimiSessionSpend(s => s + amount);
    setKimiSpend(prev => {
      const next = prev + amount;
      try { localStorage.setItem(KIMI_SPEND_KEY, String(next)); } catch { /* private mode */ }
      return next;
    });
  }, []);

  // Catalog is fetched on key change, never hardcoded as truth.
  React.useEffect(() => {
    if (!kimiKey) { setKimiModels(FALLBACK_KIMI_CHAT); return; }
    const ac = new AbortController();
    void fetchKimiCatalog(kimiKey, ac.signal).then(cat => setKimiModels(cat.models));
    return () => ac.abort();
  }, [kimiKey]);

  // Shaped for ChatConfigPanel / ChatPage, which expect the xAI catalog type.
  const kimiCatalog = React.useMemo(() => kimiModels.map(m => {
    const price = rateOrNull('kimi', m.id);   // v6.1.2 — same resolver as the chip
    return {
      id: m.id,
      label: m.label,
      description: m.sublabel ?? '',
      supportsVision: true,
      // Every current Kimi model takes reasoning_effort; K3 cannot turn it off.
      supportsReasoningEffort: true,
      inputPricePerM: price?.[0] ?? 0,
      outputPricePerM: price?.[1] ?? 0,
    };
  }), [kimiModels]);

  React.useEffect(() => {
    seedIncumbentProfiles(hubIncumbentCatalogs({ gpt: gptChatCatalog, kimi: kimiModels, gemini: geminiModels.chat, anthropic: claudeModels }));
    /* v6.6.6.4 Gate D — live catalogs join the ONE model roster, so the census
       covers exactly what this running app offers, not only the static tables. */
    registerLiveModels('openai-chat', gptModels.chat);
    registerLiveModels('openai-code', gptModels.code);
    registerLiveModels('openai-image', gptModels.image);
    registerLiveModels('gemini-chat', geminiModels.chat);
    registerLiveModels('gemini-image', geminiModels.image);
    registerLiveModels('anthropic-chat', claudeModels);
    registerLiveModels('kimi-chat', kimiModels);
  }, [gptChatCatalog, gptModels, geminiModels.chat, geminiModels.image, claudeModels, kimiModels]);

  // If the saved model vanishes from the catalog (Moonshot retires IDs on a
  // schedule — k2.5 and moonshot-v1 sunset 31 Aug 2026), fall to the first live
  // one rather than sending a 404 model on every message.
  React.useEffect(() => {
    if (!kimiModels.length) return;
    if (!kimiModels.some(m => m.id === kimiChatConfig.model)) {
      setKimiChatConfig(prev => ({ ...prev, model: kimiModels[0].id }));
    }
  }, [kimiModels, kimiChatConfig.model]);

  // ── v3.7 project workspaces ────────────────────────────────────────────────
  // Three routes, one component. Each provider hands over a model list and a
  // send adapter; the workspace itself knows nothing about who it is talking to.
  // v3.8.1 B5: CHAT_TAB_MODELS is the CHAT tab's narrowed pair. Projects is a
  // different surface and should offer every chat-capable Grok, 4.5 included.
  /* ⚠️ v5.4.1.1 — ONE EXCLUSION LIST, NOT A WHITELIST PER SURFACE.
     Audit §4.4: xAI's Chat, Code and Projects each narrowed `CHAT_MODELS` their
     own way, so the effort control's available rungs changed with the TAB even
     though the model family is the same product — and a model added to
     `CHAT_MODELS` appeared on some surfaces and not others. v4.3.2.1 already
     learned this on the Chat tab and moved it from a whitelist to an exclusion;
     Projects kept the old shape.
     Projects now excludes the same one Chat does — the non-reasoning SKU, which
     has no place on a long-form surface — and inherits every future model by
     default. A model has to be argued OUT, once, in one place.
     Code stays deliberately narrow: it is a two-model surface by design, and
     that is a curation choice rather than an omission. */
  const xaiProjectModels = CHAT_MODELS
    .filter(m => !CHAT_TAB_EXCLUDE.includes(m.id))
    .map(m => ({ id: m.id, label: m.label || m.id }));
  const gptProjectModels = gptModels.chat.map(m => ({ id: m.id, label: m.label || m.id }));
  const geminiProjectModels = (geminiModels.chat.length ? geminiModels.chat : FALLBACK_CHAT)
    .map(m => ({ id: m.id, label: m.label || m.id }));

  // xAI and OpenAI share one transport — sendChatMessage already takes an
  // apiBase for the proxy prefix, which is exactly how the GPT Chat tab works.
  /** v5.4.1.2 — an ARRAY, because a model can issue several calls in one turn.
   *  v6.1.1 — the last single-slot ref (the Roundtable's) is gone; every
   *  transport in the app now accumulates and answers every call id. */
  const pendingToolCalls = React.useRef<Array<{ callId: string; name: string; argsJson: string }>>([]);

  const makeOpenAiCompatSender = React.useMemo(() => makeOpenAiCompatSenderFactory({ mcpServers, pendingToolCalls }), [mcpServers]);

  /** v3.10: one speaker's turn in a roundtable. xAI, GPT and Kimi share the
   *  OpenAI-compatible transport; Gemini needs its own shape. Cost is reported
   *  per call so the project ledger can accumulate it. */
  /** Per-million [input, output] for an xAI chat model, from the shared catalog. */
  const xaiPriceFor = React.useCallback((id: string): [number, number] | null => {
    const m = CHAT_MODELS.find(x => x.id === id);
    return m ? [m.inputPricePerM, m.outputPricePerM] : null;
  }, []);

  /** Holds the most recent tool call the stream emitted, for the loop below.
   *  A ref rather than state: the stream callback closes over the render it was
   *  created in, and a ref is the only thing it can read that stays current. */

  const runRoundtableSpeaker = React.useMemo(() => makeRunRoundtableSpeaker({
    apiKey, claudeKey, geminiKey, kimiKey, mcpServers, openaiKey, pendingToolCalls, xaiPriceFor,
    deepseekKey, zaiKey, alibabaKey, alibabaApiBase,
  }), [apiKey, claudeKey, geminiKey, kimiKey, mcpServers, openaiKey, xaiPriceFor,
    deepseekKey, zaiKey, alibabaKey, alibabaApiBase]);

  /** v3.11: one Compare video pane's render. Reuses the existing per-provider
   *  paths (generateTextToVideo / generateVideo for xAI, the Sora create-and-poll
   *  and Veo long-running operation) rather than writing a fourth. */
  const runCompareVideo = React.useCallback(async (a: VideoRunArgs) => {
    if (a.provider === 'xai') {
      let billedCost = estimateCost(a.sourceUri ? 'image-to-video' : 'text-to-video', a.seconds, '720p', 1, 'grok-imagine-video-1.5').high;
      const onReceipt = (receipt: import('./utils/requestTrace').UsageReceipt) => {
        const usd = receipt.usd ?? (receipt.confidence === 'estimated' ? receipt.estimatedUsd : undefined);
        if (usd != null && Number.isFinite(usd)) billedCost = usd;
      };
      const url = a.sourceUri
        ? await generateVideo(
          apiKey, a.prompt,
          new File([await (await fetch(a.sourceUri)).blob()], 'source.png', { type: 'image/png' }),
          a.seconds, '720p' as never, undefined, (m: string) => a.onProgress(m), a.signal, undefined, onReceipt)
        : await generateTextToVideo(
          apiKey, a.prompt, a.seconds, '720p' as never, a.aspect, undefined,
          (m: string) => a.onProgress(m), a.signal, undefined, onReceipt);
      return { videoUrl: url, model: 'grok-imagine-video-1.5', costUsd: billedCost };
    }

    if (a.provider === 'gemini') {
      a.onProgress('Veo is rendering…');
      const { blob } = await veoGenerate({
        key: geminiKey,
        model: 'veo-3.1-generate-preview',
        prompt: a.prompt,
        aspectRatio: a.aspect,
        imageDataUri: a.sourceUri,
        signal: a.signal,
        onStatus: (m: string) => a.onProgress(m),
      });
      const perSecond = veoPricePerSecond('veo-3.1-generate-preview', '720p');
      return { videoUrl: URL.createObjectURL(blob), model: 'veo-3.1-generate-preview', costUsd: perSecond == null ? undefined : perSecond * 8 };
    }

    // Sora. Create, then poll — the same shape the GPT Video tab uses.
    a.onProgress('Submitting to Sora…');
    const body: Record<string, unknown> = {
      model: 'sora-2', prompt: a.prompt, seconds: String(a.seconds),
      size: a.aspect === '9:16' ? '720x1280' : '1280x720',
    };
    if (a.sourceUri) body.input_reference = a.sourceUri;
    const soraEstimate = 0.10 * a.seconds;
    const created = await inferenceFetch({
      actionId: newActionId('compare-sora-video'), surface: 'Compare Video · Sora', provider: 'openai', model: 'sora-2',
      endpoint: '/openai/v1/videos', kind: 'video', estimatedCostUsd: soraEstimate,
      context: [{ source: 'Prompt', chars: a.prompt.trim().length }, ...(a.sourceUri ? [{ source: 'Input images', items: 1 }] : [])],
      note: `${a.seconds}s · ${body.size as string}`,
    }, '/openai/v1/videos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${openaiKey}` },
      body: JSON.stringify(body),
      signal: a.signal,
    });
    if (!created.ok) throw new Error(`Sora ${created.status}: ${(await created.text()).slice(0, 160)}`);
    const job = await created.json() as { id?: string };
    if (!job.id) throw new Error('Sora returned no job id');

    const settleSoraUnknown = (note: string, status: 'unknown' | 'aborted' = 'unknown') =>
      settleInferenceResponse(created, { estimatedUsd: soraEstimate, confidence: 'unknown', source: 'Sora job ended without a final provider billing receipt', pricingAsOf: '2026-09-08' }, { status, note });
    for (let i = 0; ; i++) {
      if (a.signal.aborted) { settleSoraUnknown('Compare polling cancelled before final state', 'aborted'); throw new Error('aborted'); }
      await new Promise(r => setTimeout(r, 8000));
      let st: Response;
      try {
        st = await fetch(`/openai/v1/videos/${job.id}`, { headers: { Authorization: `Bearer ${openaiKey}` }, signal: a.signal });
      } catch (e) { settleSoraUnknown('Compare polling network outcome unknown', a.signal.aborted ? 'aborted' : 'unknown'); throw e; }
      const s = await st.json() as { status?: string; error?: { message?: string } };
      a.onProgress(`Sora: ${s.status ?? 'working'} · ${i * 8}s`);
      if (s.status === 'completed') break;
      if (s.status === 'failed') { settleSoraUnknown('Sora reported generation failed'); throw new Error(s.error?.message ?? 'Sora job failed'); }
      if (i > 60) { settleSoraUnknown('Compare polling timed out'); throw new Error('Sora timed out after 8 minutes'); }
    }
    let content: Response;
    try {
      content = await fetch(`/openai/v1/videos/${job.id}/content`, { headers: { Authorization: `Bearer ${openaiKey}` }, signal: a.signal });
    } catch (e) { settleSoraUnknown('Sora content download failed after generation completed'); throw e; }
    if (!content.ok) {
      settleInferenceResponse(created, { estimatedUsd: soraEstimate, confidence: 'unknown', source: 'Sora job completed but content retrieval failed; billing assumed possible', pricingAsOf: '2026-09-08' }, { status: 'unknown' });
      throw new Error(`Sora content ${content.status}`);
    }
    settleInferenceResponse(created, { usd: soraEstimate, confidence: 'derived', source: 'OpenAI Sora 2 per-second list price', pricingAsOf: '2026-09-08', estimatedUsd: soraEstimate, serviceUnits: { video_seconds: a.seconds } });
    return {
      videoUrl: URL.createObjectURL(await content.blob()),
      model: 'sora-2',
      costUsd: soraEstimate,
    };
  }, [apiKey, openaiKey, geminiKey]);

  const kimiProjectSender = React.useCallback(
    (a: SendArgs) => makeOpenAiCompatSender(kimiKey, KIMI_API_BASE)(a),
    [kimiKey, makeOpenAiCompatSender]);
  const deepseekProjectSender = React.useMemo(
    () => makeDeepSeekProjectSender(deepseekKey, deepseekSender),
    [deepseekKey, deepseekSender],
  );
  const projectSpendFor = React.useCallback((provider: 'deepseek' | 'zai' | 'alibaba') =>
    (usd: number, opts?: SpendOpts) => {
      if (opts?.ledger === false) return;
      recordLedger({ space: 'projects', provider, usd, ...ledgerExtra(opts) });
    }, []);
  /* v6.4.8 — session floats for the three new providers, same shape as
     Claude/Kimi. Projects still writes space:'projects' via projectSpendFor;
     these writers cover Interact + Compare/Roundtable session chips. */
  const [deepseekSessionSpend, setDeepseekSessionSpend] = useState(0);
  const [zaiSessionSpend, setZaiSessionSpend] = useState(0);
  const [alibabaSessionSpend, setAlibabaSessionSpend] = useState(0);
  const addDeepseekSpend = React.useCallback((amount: number, opts?: SpendOpts) => {
    if (opts?.ledger !== false) recordLedger({ space: 'deepseek', provider: 'deepseek', usd: amount, ...ledgerExtra(opts) });
    setDeepseekSessionSpend(s => s + (Number.isFinite(amount) ? amount : 0));
  }, []);
  const addZaiSpend = React.useCallback((amount: number, opts?: SpendOpts) => {
    if (opts?.ledger !== false) recordLedger({ space: 'zai', provider: 'zai', usd: amount, ...ledgerExtra(opts) });
    setZaiSessionSpend(s => s + (Number.isFinite(amount) ? amount : 0));
  }, []);
  const addAlibabaSpend = React.useCallback((amount: number, opts?: SpendOpts) => {
    if (opts?.ledger !== false) recordLedger({ space: 'alibaba', provider: 'alibaba', usd: amount, region: activeAlibabaProfile()?.region, accountScope: activeAlibabaProfile()?.profileId, ...ledgerExtra(opts) });
    setAlibabaSessionSpend(s => s + (Number.isFinite(amount) ? amount : 0));
  }, []);

  /* Claude Projects. Not routed through `makeOpenAiCompatSender` because
     Anthropic does not speak that dialect — see utils/anthropic.ts. The file
     tools that the OpenAI-compatible senders offer are deliberately NOT wired
     here yet: that path needs Anthropic's tool_use / tool_result round trip,
     which is a different protocol again, and a half-wired read_file would look
     available and then fail. Projects on Claude reads the full file bodies the
     workspace already packs into the system prompt, which is the same content
     by a simpler route. */
  /* ── D2 (v5.1.6) · Export a project to the Roundtable ─────────────────────
   *
   * Ty's alternative to giving Projects write access, which stays refused: a
   * Projects chat has no builder role and no reviewable log, which is exactly
   * why `write_file` is stripped there. The Roundtable has both — so the answer
   * to "this project needs editing" is to move it somewhere that can do it
   * safely, not to weaken the place that cannot.
   *
   * NO BUILDER IS ASSIGNED. That was the open question in the v5.1.3 handoff,
   * and the safe answer is the one the Roundtable already defaults to and
   * describes on screen: everyone can read the files, nobody can change them
   * until you say who builds. Choosing for the user would hand write access to
   * a model they never nominated.
   *
   * Writes through `loadProjects`/`saveProjects` rather than any local state,
   * so the Roundtable picks it up on its own next load — the workspaces do not
   * share a store in memory.
   */
  const exportProjectToRoundtable = React.useCallback(async (payload: {
    name: string; files: Array<{ id: string; name: string; text: string; bytes?: number }>; seed: string; projectId?: string;
  }) => {
    const list = await loadProjects('compare');
    // v6.4 (K) — a Roundtable launched from a Project remembers it, so Project Home can list its runs.
    const rt = { ...newProject(payload.name), ...(payload.projectId ? { sourceProjectId: payload.projectId } : {}) };
    rt.files = payload.files as never;
    const seedChat = newChat('Carried over');
    seedChat.messages = [{ role: 'user', content: payload.seed, ts: Date.now() }];
    rt.chats = [seedChat];
    await saveProjects('compare', [...list, rt]);
    runSpaceTransition('roundtable', 'roundtable');
  }, [runSpaceTransition]);

  const claudeProjectSender = React.useMemo(() => makeClaudeProjectSender({ claudeKey, mcpServers }), [claudeKey, mcpServers]);

  // Gemini's generateContent is not streamed here, so the whole reply arrives as
  // a single chunk. The workspace treats that identically to a stream.
  const geminiProjectSender = React.useMemo(() => makeGeminiProjectSender({ geminiKey }), [geminiKey]);
  // gptChatConfig now lives in useChatSession above (v4.0 Phase 0)

  // ── Which local backend owns the GPU (v3.2.1) ────────────────────────────
  // Forge and ComfyUI each load a full model into the same pool of unified
  // memory; on 16 GB, running both reliably ends with one killed mid-render. So
  // exactly one holds the lock, Flux/unComfy by default, and the other space is
  // greyed out until its models are unloaded.
  //
  // The lock only bites while the holder is ACTUALLY CONNECTED. If ComfyUI is
  // not running there is nothing occupying memory, so Forge stays reachable —
  // otherwise a default would lock you out of a working backend.
  const [activeLocal, setActiveLocal] = useState<'comfy' | 'forge'>(
    () => (localStorage.getItem(ACTIVE_LOCAL_KEY) as 'comfy' | 'forge') || 'comfy',
  );
  const claimLocal = React.useCallback((who: 'comfy' | 'forge') => {
    setActiveLocal(who);
    try { localStorage.setItem(ACTIVE_LOCAL_KEY, who); } catch { /* quota */ }
  }, []);
  const localLockedOut = React.useCallback((target: 'comfy' | 'forge') => {
    if (target === activeLocal) return false;
    return activeLocal === 'comfy' ? comfyConnected : forgeConnected;
  }, [activeLocal, comfyConnected, forgeConnected]);

  /** Unloads whichever backend currently holds the lock, then hands it over. */
  const releaseAndClaim = React.useCallback(async (target: 'comfy' | 'forge') => {
    if (activeLocal === 'comfy') {
      await unloadComfyModels();
      setComfyConnected(await pingComfy());
    } else {
      await fetch('/forge/sdapi/v1/unload-checkpoint', { method: 'POST' }).catch(() => null);
    }
    claimLocal(target);
  }, [activeLocal, claimLocal]);

  /** v6.8.5.3 Gate D2 — without TAI's tunnel, a space change crossfades the workspace for ~120 ms (never blanks it). */
  function spaceCrossfade() {
    if (taiPassageAvailable()) return;
    const main = document.querySelector<HTMLElement>('.main-content');
    if (main && typeof main.animate === 'function') main.animate([{ opacity: 0.55 }, { opacity: 1 }], { duration: 120, easing: 'ease-out' });
  }
  function runSpaceTransition(target: SpaceId, landing?: Page) {
    if (SPACES[target].retired) { setActiveSpace('hub'); navigate('retired-local'); return; }
    /* ── ⚠️ v6.4.4 (§6.2) — THE VEIL BELONGS TO CHANGING PROVIDER, NOT PAGE ───
       Every navigation ran the full space transition, so moving from a
       provider's Image tab to its Video tab played the same fade as arriving
       from another provider entirely. It read as closing and reopening the
       provider, and it discarded the sense that KeepAlive state was still
       there.

       Three cases now:
         · same space, same page      → no-op. Clicking the current child must
                                        not replay an animation.
         · same space, different page → navigate immediately. No veil.
         · different space            → transition, as before. */
    if (target === activeSpace) {
      if (!landing || landing === page) return;          // current child: no-op
      navigate(landing);                                  // sibling: immediate
      return;
    }
    /* v6.8.5.3 Gate D2 (owner decision) — the Hex Tunnel REPLACES the veil. The old transition blanked the whole app with
       an opaque fade for ~430 ms and committed the route at 170 ms. The route now commits at once (never delayed by an
       animation); the persistent TAI host opens the tunnel for the committed route. When there is no tunnel (TAI closed,
       reduced motion, the horizon off or its graphics lost), a ~120 ms crossfade of the workspace stands in; nothing blanks. */
    spaceCrossfade();
    {
      setActiveSpace(target);
      // v3.8.1: the landing page now comes from the registry, NOT from an
      // if/else chain whose final `else` was GPT. That fallback is what made the
      // Kimi tab render the entire GPT welcome in v3.8 — nine of ten touchpoints
      // were updated and the tenth silently defaulted.
      const cfg = spaceConfig(target);
      /* ⚠️ v5.5.0.2 — A SPACE WITH NO KEY LANDS ON ITS ACCOUNT TAB.
         Every other space nudged the user toward its key one way or another and
         Claude did not, so a fresh Chrome profile reached the Claude space with
         no key, no prompt and no explanation. Four-of-five again.
         Derived from one table rather than a branch per space, so the ninth
         space cannot be the one that gets forgotten. */
      const KEY_PRESENT: Record<string, boolean> = {
        xai: !!apiKey, gpt: !!openaiKey, gemini: !!geminiKey,
        kimi: !!kimiKey, claude: !!claudeKey,
      };
      const ACCOUNT_PAGE: Record<string, Page> = {
        xai: 'account', gpt: 'gpt-account', gemini: 'gemini-account',
        kimi: 'kimi-account', claude: 'claude-account',
      };
      const needsKey = target in KEY_PRESENT && !KEY_PRESENT[target];
      setPage((landing ?? (needsKey ? ACCOUNT_PAGE[target] : cfg.landing)) as Page);
      // Only xAI uses the welcome OVERLAY; everywhere else home is a real route.
      setShowWelcome(target === 'xai' ? !landing : false);
      // v4.3.6: always leave Studio Welcome when changing space — otherwise
      // data-welcome stays on and the sidebar never returns.
      setStudioWelcome(false);

      // Side effects stay explicit per space — these acquire locks and fire
      // network calls, so they are deliberately not data in the registry.
      if (target === 'forge') {
        claimLocal('forge');
        if (!forgeProbedRef.current) { forgeProbedRef.current = true; void checkForge(); }
      } else if (target === 'comfy') {
        claimLocal('comfy');
        if (!comfyProbedRef.current) { comfyProbedRef.current = true; void checkComfy(); }
      } else if (target === 'gemini') {
        if (geminiKey) void fetchGeminiCatalog(geminiKey).then(applyGeminiCatalog);
      } else if (target === 'gpt' || target === 'compare') {
        /* v5.3.2.2 — re-check on entry if the catalog is older than ten minutes.
           It was fetched once per session, so a model that became available
           mid-session stayed greyed until a reload. The grey lifting IS the
           notification; nothing else is needed. */
        const age = Date.now() - gptModelsFetchedAtRef.current;
        if (openaiKey && (!gptModelsLoadedRef.current || age > 600_000)) {
          gptModelsLoadedRef.current = true;
          gptModelsFetchedAtRef.current = Date.now();
          void fetchOpenAIModels(openaiKey).then(setGptModels);
        }
      } else if (target === 'kimi') {
        if (kimiKey) void fetchKimiCatalog(kimiKey).then(cat => setKimiModels(cat.models));
      }
    }
  }

  /**
   * v4.4 — the launcher's "Open workspace" used to call only
   * `setStudioWelcome(false)`. That clears the splash but never sets a page, so
   * you landed on whatever `page` happened to hold — which initialises to
   * `image-to-video`. Main chrome came back over a tab nobody had chosen. That
   * is the boot glitch logged as P0 since the 4.3.5 era.
   *
   * The destination comes from the space's OWN nav registry rather than a
   * hardcoded page, so adding a space or reordering its tabs cannot leave this
   * pointing at something that no longer exists.
   */
  /**
   * v4.5 — one pointer listener for the whole app.
   * v5.0 — that listener MOVED to `surface/pointerBus.ts`; it did not multiply.
   *
   * The v4.5 contract is unchanged and still the reason this exists: the
   * Welcome aurora, the topbar honeycomb and the backdrop cursor all reveal
   * themselves in a pool of light around the pointer, and all of them read
   * `--wl-mx` / `--wl-my` off `:root`. Exactly one writer, rAF-coalesced, and
   * skipped entirely under reduced motion so the CSS `var()` fallbacks stay in
   * charge — the consuming rules deliberately do not declare their own.
   *
   * What changed is only WHERE it lives. The Surface field needs velocity and
   * dwell as well as position, and the wrong way to get them is a second
   * listener (C11a.1). The bus derives both inside the frame that was already
   * scheduled, from numbers already being read.
   *
   * `initTier()` runs first because it writes `data-surface` on <html>, and a
   * stylesheet that gates its motion on that attribute should learn the answer
   * before the first paint rather than after it.
   */
  React.useEffect(() => {
    initTier();
    return attachPointerBus();
  }, []);

  function defaultPageFor(space: SpaceId): Page {
    for (const group of navFor(space)) {
      const item = group.items.find(it => !['gallery', 'files', 'releases'].includes(it.page));
      if (item) return item.page as Page;
    }
    return 'text-to-image';
  }

  function switchSpace(target: SpaceId | 'kimi') {
    if (target === activeSpace) return;
    // The local backends need no key — they're processes on this machine, not
    // accounts. Only the cloud providers gate behind one.
    if (target === 'gpt') {
      if (!openaiKey) {
        setPendingSpace(target as 'gpt' | 'compare');
        setShowKeyModal(true);
        return;
      }
    }
    if (target === 'gemini' && !geminiKey) {
      runSpaceTransition('gemini', 'gemini-account');
      return;
    }
    if (target === 'kimi' && !kimiKey) {
      runSpaceTransition('kimi', 'kimi-account');
      return;
    }
    // Only one local backend at a time — see activeLocal above. Rather than
    // silently refusing, land on the holder's Backend tab where the handover
    // button is, so the way out is visible instead of guessable.
    if ((target === 'forge' || target === 'comfy') && localLockedOut(target)) {
      runSpaceTransition(activeLocal, activeLocal === 'comfy' ? 'comfy-backend' : 'forge-backend');
      return;
    }
    runSpaceTransition(target);
  }

  const activeDestination = destinationFor(page, activeSpace);
  const activeCloudProvider = providerForSpace(activeSpace);

  /* v6.4.3 (§10) — Generate's and Interact's own navigation memory. Recorded on
     every visit and read when a destination or provider is selected, so the two
     never move each other. */
  const [destinationMemory, setDestinationMemory] = React.useState(readDestinationMemory);

  /* ── v6.4.3.2 (§2.6) — THE TOP BAR FOLLOWS THE DESTINATION, NOT A GLOBAL ────
     Content state was decoupled in v6.4.3: Generate and Interact each remember
     their own provider. The top bar did not follow. It read
     `activeCloudProvider`, derived from the single `activeSpace`, so its accent
     and indicator described whichever provider was last *visited* rather than
     the one belonging to the destination you are looking at.

     Derived here instead: the space you are in when that space IS the active
     destination, otherwise that destination's own remembered provider. Reading
     memory does not write it, so rendering the top bar cannot mutate either
     space — which is what made the previous coupling hard to see. */
  const topbarProvider = React.useMemo<CloudProviderId | null>(() => {
    if (!isScopedDestination(activeDestination)) return activeCloudProvider;
    // Inside the destination, the live space is the truth.
    if (activeCloudProvider && destinationFor(page, activeSpace) === activeDestination) {
      return activeCloudProvider;
    }
    return destinationMemory[activeDestination].activeProvider ?? activeCloudProvider;
  }, [activeDestination, activeCloudProvider, destinationMemory, page, activeSpace]);
  const destinationProviders = React.useMemo(() => {
    return resolveDestinationProviders(destinationMemory, activeDestination, providerForPage(page));
  }, [activeDestination, destinationMemory, page]);
  React.useEffect(() => {
    setDestinationMemory(prev => {
      // A neutral destination page such as Connections must not overwrite the
      // Account provider remembered from the last provider-specific page.
      const next = rememberVisit(prev, activeDestination, providerForPage(page), page);
      if (next !== prev) writeDestinationMemory(next);
      return next;
    });
  }, [activeDestination, page]);
  /* v6.6.6.5 Gates C/E — xAI raw discovery once per session (silent, $0), and
     qualification packets routed to the surface the owner chose. The Hub
     gets a real seed on the Model Integration preset; Interact / Project /
     Roundtable open with a durable visible editable research draft; copying is explicit. The packet records
     every handoff, so completed research is never repeated. */
  /* v6.6.6.6 Gate D1 — authenticated with the configured xAI credential. */
  React.useEffect(() => { if (apiKey) void discoverXaiModels(apiKey); }, [apiKey]);
  /* v6.8.7.5 Gate 10 item 1 — every provider with a key has its model list read shortly after launch and every 4 hours
     (MODEL_CHECK_INTERVAL_MS), whichever space is open; a list read in the last 10 minutes is not read again. Each job is
     the same free list call the spaces make, so what it sees is recorded through recordRawCatalog. The jobs are rebuilt
     each render so the scheduled check always uses the current keys. */
  const modelCheckJobsRef = React.useRef<() => ModelCheckJobs>(() => ({}));
  modelCheckJobsRef.current = () => ({
    ...(openaiKey ? { openai: async () => { const list = await fetchOpenAIModels(openaiKey); setGptModels(list); gptModelsLoadedRef.current = true; gptModelsFetchedAtRef.current = Date.now(); return openAiCatalogReadout().error; } } : {}),
    ...(claudeKey ? { anthropic: async () => { const cat = await fetchClaudeCatalog(claudeKey); setClaudeModels(cat.models); setClaudeCatalogProblem(cat.problem); return cat.problem ?? undefined; } } : {}),
    ...(geminiKey ? { gemini: async () => { const cat = await fetchGeminiCatalog(geminiKey); applyGeminiCatalog(cat); return cat.error; } } : {}),
    ...(kimiKey ? { kimi: async () => { const cat = await fetchKimiCatalog(kimiKey); setKimiModels(cat.models); return cat.error; } } : {}),
    ...(apiKey ? { xai: async () => ((await discoverXaiModels(apiKey)).length ? undefined : 'the xAI model list could not be read') } : {}),
  });
  React.useEffect(() => startModelChecks(() => modelCheckJobsRef.current()), []);
  function routeQualificationPacket(surface: PacketSurface, packet: QualificationPacket) {
    setQualificationRequested({surface,packet});setQualificationRouteError('');
    try {
      if(!['interact','projects','roundtable','hub'].includes(surface))throw new Error('Unsupported research destination. Packet retained.');
      const qualificationDraft=openPacketDraft(packet.id,surface);
      if(surface==='hub'){
        const target=snapshotResearch(researchDraft(qualificationDraft),qualificationDraft.drafts!.hub!.text,{surface:'discovery',conversation:packet.id});
        if(!requestHubJob(researchHubSeed(target,{text:'Research not started. Canonical packet only.',incomplete:true})))throw new Error('Current Hub draft preserved. Retry when ready to replace it.');
        setQualificationRequested(null);return;
      }
      if(surface==='interact'&&!providerSurfacesFor('interact',providerConnected).some(p=>p.hasPages&&providerConnected[p.id]))
        throw new Error('Connect an eligible research model before opening Interact. The target remains unqualified and the draft is saved.');
      switchGlobalDestination(surface as GlobalDestinationId);
    } catch(error){setQualificationRouteError(String(error));}
  }
  /** v6.8.7.2 Gate 6 — the top bar's "Open New models" lands on Hub › Squad › New models. */
  const [squadViewRequest, setSquadViewRequest] = useState<{ view: SquadView; nonce: number } | undefined>(undefined);
  function openNewModels() { setSquadViewRequest(r => ({ view: 'new-models', nonce: (r?.nonce ?? 0) + 1 })); runSpaceTransition('hub', 'hub-account'); }
  /** "Send a test message": open the model's own chat (Ty picks the model there and sends one real message). */
  function sendTestMessage(m: { provider: string }) {
    const space = (m.provider === 'openai' ? 'gpt' : m.provider === 'anthropic' ? 'claude' : m.provider) as SpaceId;
    const chatPage: Partial<Record<SpaceId, Page>> = { gpt: 'gpt-chat', gemini: 'gemini-chat', kimi: 'kimi-chat', claude: 'claude-chat', xai: 'chat' };
    const landing = chatPage[space];
    if (landing) runSpaceTransition(space, landing);
  }
  async function routeLabCommand(plan: NavigationPlan) {
    await navigateLabPlan(plan, {
      destination: switchGlobalDestination,
      provider: (space, target, prompt) => { runSpaceTransition(space, target as Page); setInjectedPrompt(prompt); },
      workspace: (destination, request) => { setLabNavigation({destination,request}); runSpaceTransition(destination, destination); },
      entities: async destination => { if (destination === 'projects') { await ensureProjectsLoaded(); return getProjects(); } return loadProjects('compare'); },
    });
  }
  function switchGlobalDestination(target: GlobalDestinationId) {
    if (target === 'projects') { runSpaceTransition('projects', 'projects'); return; }
    if (target === 'roundtable') { runSpaceTransition('roundtable', 'roundtable'); return; }
    if (target === 'compare') { runSpaceTransition('compare','compare'); return; }
    if (target === 'hub') { runSpaceTransition('hub', 'hub'); return; }
    if (target === 'gallery') { setShowWelcome(false); navigate('gallery'); return; }
    if (target === 'forge') { switchSpace('forge'); return; }
    if (target === 'comfy') { switchSpace('comfy'); return; }
    if (target === 'accounts') { navigate('connections'); return; }

    /* ⚠️ v6.4.3 (§10 / RC10) — EACH DESTINATION REMEMBERS ITSELF.
       This used to resolve the provider from `activeCloudProvider`, which is
       derived from the single global `activeSpace`. One value served both
       destinations, so picking GPT in Interact silently moved Generate to GPT
       too, and returning to Generate landed wherever Interact had last been.
       The remembered provider — and the child page under it — now come from
       that destination's own memory. */
    const surfaces = providerSurfacesFor(target, providerConnected).filter(s => s.hasPages);
    const eligible = surfaces.filter(s => providerConnected[s.id]).map(s => s.id);
    const restored = resolveDestinationTarget(destinationMemory, target, eligible);
    if (!restored) { navigate('connections'); return; }
    const space = spaceForProvider(restored.provider);
    if (!space) { navigate('connections'); return; }
    const pages = surfaces.find(s => s.id === restored.provider)?.items.map(i => i.page) ?? [];
    const page = resolveProviderTarget(destinationMemory, target, restored.provider, pages);
    runSpaceTransition(space, (page ?? pages[0]) as Page | undefined);
  }

  const [lastExportAt, setLastExportAtState] = React.useState<number>(() => getLastExportAt());
  // v3.6: archive-backup clock, separate from the small JSON export above.
  const [lastArchiveAt, setLastArchiveAt] = React.useState<number>(() => getLastArchiveExportAt());
  const [wantBackupPanel, setWantBackupPanel] = React.useState(false);
  const [veoInject, setVeoInject] = React.useState<{ uri: string; slot: string; at: number } | null>(null);
  const archiveStale = isArchiveExportStale(lastArchiveAt);
  const { systemPrompts, saveSystemPrompt, deleteSystemPrompt } = useSavedSystemPrompts();
  const [showWelcome, setShowWelcome] = React.useState(true);
  // ── v4.1 Studio chrome state ───────────────────────────────────────────────
  // uiMode is the whole overhaul's escape hatch: 'ty' renders the 4.0.3 chrome
  // untouched, so a bad build is one toggle away from the shell that worked.
  // v4.2: Ty Mode retired. The 4.0.3 chrome is preserved as a complete, buildable
  // source tree at reference-v4.0.3/ in the package rather than as a live second
  // code path — keeping two chromes in one file was making every page-level
  // change cost twice and was quietly discouraging the real overhaul.
  const uiMode: 'studio' | 'ty' = 'studio';
  const [railPinned, setRailPinned] = React.useState<boolean>(
    () => localStorage.getItem('locai-rail-pinned') === '1');
  // v4.3.4.2: ProjectWorkspace portals model+tools into the Settings rail.
  const [taiUsageRailEl,setTaiUsageRailEl]=React.useState<HTMLDivElement|null>(null);
  const [projectSettingsRailEl, setProjectSettingsRailEl] = React.useState<HTMLDivElement | null>(null);
  /* v6.1 — 'Send to Hub' from Projects / the Roundtable: a job seed the Hub's
     composer opens with. Consumed once. */
  const [hubSeed, setHubSeed] = React.useState<import('./components/HubWorkspace').HubWorkspaceSeed | null>(() => takePendingHubSeed() as import('./components/HubWorkspace').HubWorkspaceSeed | null);
  const sendToHub = React.useCallback((seed: { name: string; goal: string; projectId: string; files?: string[] | Array<{ name: string; text: string }>; standalone?: boolean }) => { setHubSeed(seed); runSpaceTransition('hub', 'hub'); }, []);
  /* v6.1.2 — the same thing, asked for from a surface with no route to here.
     The Memory pane lives on six account boards; a callback prop would have to
     be passed to all six and would be missing from the seventh. */
  React.useEffect(() => subscribeHubSeed(seed => {
    if(seed.researchTarget&&(currentComposerActions()||takePendingHubSeed())&&!window.confirm('Replace the unsent Hub draft with this Model Integration research? Cancel preserves the current draft.'))return false;
    setHubSeed(seed);
    runSpaceTransition('hub', 'hub');
  }), []);
  /* v6.1 — the Roundtable's project is a session store (chatproj:compare), so
     its files are copied into the shared store under the same name (reused if
     it already exists), then the composer opens on that project. */
  /* v6.8.7.5 Gate 9 — the Roundtable wrote a brief: the Hub page starts it through hubCommands.start, as the one box does. */
  const startRoundtableBrief = React.useCallback((req: import('./utils/hubBrief').BriefJobRequest) => {
    requestBriefJob(req);
    runSpaceTransition('hub', 'hub');
  }, []);
  const sendRoundtableToHub = React.useCallback((payload: { name: string; files: Array<{ name: string; text?: string; provenance?: import('./utils/sourceCapture').SourceCapture }>; goal: string; projectId?: string; handoff?: import('./utils/handoffEnvelope').RoundtableHandoff }) => {
    const filePayload = (payload.files ?? []).map(f => ({ name: f.name, text: f.text ?? '', ...(f.provenance ? { provenance: f.provenance } : {}) }));
    if (payload.projectId) {
      setHubSeed({ name: payload.name, goal: payload.goal, projectId: payload.projectId, files: filePayload, ...(payload.handoff ? { roundtableHandoff: payload.handoff } : {}) });
    } else {
      setHubSeed({ name: payload.name, goal: payload.goal, projectId: '', files: filePayload, standalone: true, ...(payload.handoff ? { roundtableHandoff: payload.handoff } : {}) });
    }
    runSpaceTransition('hub', 'hub');
  }, []);
  /* ── v6.6.3 §6–§11 — THE ONE TRANSITION OWNER FOR ROUTED WORK ITEMS ──────
     Tickets are already persisted before this runs. Interact gets a prepared
     composer draft (never replacing unsent text), Projects/Roundtable consume
     their pending handoff inside their own component, Hub opens a draft job.
     Nothing here sends a prompt. */
  type InteractEntry = { page: Page; input: string; setInput: (t: string) => void; messages: Array<{ role: string; content: string }>; model?: string };
  const interactTable: Record<string, InteractEntry> = {
    xai: { page: 'chat', input: chatInput, setInput: setChatInput, messages: chatMessages, model: (chatConfig as { model?: string }).model },
    gpt: { page: 'gpt-chat', input: gptChatInput, setInput: setGptChatInput, messages: gptChatMessages, model: (gptChatConfig as { model?: string }).model },
    gemini: { page: 'gemini-chat', input: geminiChatInput, setInput: setGeminiChatInput, messages: geminiChatMessages, model: (geminiChatConfigRaw as { model?: string }).model },
    kimi: { page: 'kimi-chat', input: kimiChatInput, setInput: setKimiChatInput, messages: kimiChatMessages, model: (kimiChatConfig as { model?: string }).model },
    claude: { page: 'claude-chat', input: claudeChatInput, setInput: setClaudeChatInput, messages: claudeChatMessages, model: (claudeChatConfig as { model?: string }).model },
    deepseek: { page: 'deepseek-chat', input: deepseekChatInput, setInput: setDeepseekChatInput, messages: deepseekChatMessages, model: (deepseekChatConfig as { model?: string }).model },
    zai: { page: 'zai-chat', input: zaiChatInput, setInput: setZaiChatInput, messages: zaiChatMessages, model: (zaiChatConfig as { model?: string }).model },
    alibaba: { page: 'alibaba-chat', input: alibabaChatInput, setInput: setAlibabaChatInput, messages: alibabaChatMessages, model: (alibabaChatConfig as { model?: string }).model },
  };
  const qualificationInputTargets:Record<string,{input:string;setInput:(text:string)=>void}>={
    chat:{input:chatInput,setInput:setChatInput},code:{input:codeInput,setInput:setCodeInput},
    'gpt-chat':{input:gptChatInput,setInput:setGptChatInput},'gpt-code':{input:gptCodeInput,setInput:setGptCodeInput},
    'kimi-chat':{input:kimiChatInput,setInput:setKimiChatInput},'gemini-chat':{input:geminiChatInput,setInput:setGeminiChatInput},
    'claude-chat':{input:claudeChatInput,setInput:setClaudeChatInput},'claude-code':{input:claudeCodeInput,setInput:setClaudeCodeInput},
    'deepseek-chat':{input:deepseekChatInput,setInput:setDeepseekChatInput},'deepseek-code':{input:deepseekCodeInput,setInput:setDeepseekCodeInput},
    'zai-chat':{input:zaiChatInput,setInput:setZaiChatInput},'zai-code':{input:zaiCodeInput,setInput:setZaiCodeInput},
    'alibaba-chat':{input:alibabaChatInput,setInput:setAlibabaChatInput},'alibaba-code':{input:alibabaCodeInput,setInput:setAlibabaCodeInput},
  };
  const qualificationSurface:PacketSurface|null=qualificationRouteError?qualificationRequested?.surface??null:['interact','projects','roundtable','hub'].includes(activeDestination)?activeDestination as PacketSurface:null;
  async function applyQualificationDraft(packet:QualificationPacket,text:string):Promise<void>{
    await insertQualificationDraft(packet,text);
    setQualificationRequested(null);setQualificationRouteError('');
  }
  async function insertQualificationDraft(packet:QualificationPacket,text:string):Promise<void>{
    if(qualificationSurface==='hub'){
      if(currentComposerActions()&&!window.confirm('Open a new Model Integration draft with this research prompt? This replaces the current unsent Hub composer; saved jobs stay unchanged.'))throw new Error('Current Hub draft preserved. The research prompt remains available.');
      setHubSeed({name:`Model Integration · ${packet.model}`,goal:text,projectId:'',presetId:'model-integration',standalone:true});runSpaceTransition('hub','hub');return;
    }
    if(qualificationSurface==='interact'||qualificationSurface==='projects'||qualificationSurface==='roundtable'){
      if(qualificationSurface==='interact'&&!qualificationInputTargets[page])throw new Error('Open an existing eligible Interact conversation, then retry. Research is retained.');
      const surface=qualificationSurface;
      await new Promise<void>((resolve,reject)=>{
        const id=`qualification-${packet.id}-${Date.now()}`;
        const complete=(error?:string)=>{setQualificationInsertion(current=>current?.id===id?null:current);if(error)reject(new Error(error));else resolve();};
        setQualificationInsertion({id,surface,text,packet,targetPage:page,complete,resolve:complete});
      });return;
    }
    throw new Error('This destination cannot use the draft. Copy it explicitly or retry in a supported conversation.');
  }
  React.useEffect(()=>{
    const request=qualificationRequested;
    if(!request||qualificationRouteError||request.surface!==qualificationSurface||qualificationAttempt.current===request)return;
    if(request.surface==='interact'&&!qualificationInputTargets[page])return;
    qualificationAttempt.current=request;
    void applyQualificationDraft(request.packet,request.packet.drafts?.[request.surface]?.text??packetBrief(request.packet)).catch(error=>setQualificationRouteError(error instanceof Error?error.message:String(error)));
  },[qualificationRequested,qualificationSurface,page,qualificationRouteError]);
  const interactRef = React.useRef(interactTable);
  interactRef.current = interactTable;
  // runSpaceTransition reads current state; the once-registered handler must call the latest one.
  const transitionRef = React.useRef(runSpaceTransition);
  transitionRef.current = runSpaceTransition;
  const [interactLinks, setInteractLinks] = React.useState<Record<string, LinkedTickets & { space: string; pending: string | null; conversationId?: string }>>({});
  React.useEffect(() => registerHandoffHandler(async req => {
    if (req.destination === 'interact') {
      const space = req.destinationId ?? req.provider ?? '';
      const entry = interactRef.current[space];
      if (!entry) throw new Error(`Unknown Interact destination "${space}".`);
      /* ── v6.6.5 §21 — A TICKET NOW TARGETS A CONVERSATION ──────────────────
         Before this, a handoff could only name a SPACE: it dropped the seed
         into whatever conversation that space happened to be showing, which
         with durable siblings means "some conversation, we'll see which".
         `destinationConversationId` names the exact one — or `'new'` for a
         fresh conversation — and `deliverHandoff` selects it before the seed
         is placed, so the draft lands where the owner chose.

         Nothing is sent either way. The packet becomes context on the
         conversation; the seed becomes an unsent draft, and an unsent draft
         already in the composer is never overwritten. */
      /* v6.6.5.3 — ONE Interact route. The topbar Ticket path used to skip
         deliverHandoff when no exact conversation id was supplied, which dropped
         diagnosis policy on the everyday path. Always deliver, attaching policy
         to the named conversation, the current one, or a newly created one. */
      const target = req.destinationConversationId;
      const delivered = await deliverHandoff({
        surfaceKey: entry.page,
        provider: registryKeyFor(space as never),
        destinationConversationId: target === 'new'
          ? undefined
          : (target || activeConversationId(entry.page) || undefined),
        ticketIds: req.ticketIds,
        packet: typeof req.packet === 'string' ? req.packet : JSON.stringify(req.packet),
        title: req.destinationLabel,
        diagnosisPolicy: req.diagnosisPolicy,
        diagnosisModel: req.diagnosisModel || req.model,
        attachmentEgress: req.attachmentEgress,
      });
      const landed = conversationById(delivered.conversationId);
      if (!landed?.input?.trim()) patchConversation(delivered.conversationId, { input: req.seed });
      setInteractLinks(prev => ({ ...prev, [entry.page]: {
        space, ticketIds: req.ticketIds, egress: req.egress.text, packet: req.packet,
        sinceIndex: landed?.messages.length ?? 0,
        dossier: req.dossier, independent: !req.includeDiagnoses,
        pending: landed?.input?.trim() ? req.seed : null,
        conversationId: delivered.conversationId,
      } }));
      transitionRef.current(space as SpaceId, entry.page);
      return;
    }
    if (req.destination === 'project') {
      if (!req.destinationId) throw new Error('Choose a Project.');
      setPendingHandoff('project', req);
      transitionRef.current('projects', 'projects');
      return;
    }
    if (req.destination === 'roundtable') {
      setPendingHandoff('roundtable', req);
      transitionRef.current('roundtable', 'roundtable');
      return;
    }
    if (req.destination === 'hub' && req.start === 'fix-with-hub') {
      /* v6.8.7.5 Gate 7 — no preset and no hand set-up on this route: the Hub page starts an ordinary job whose brief is the issue. */
      if (req.ticketIds.length !== 1 || !req.repoRootId) throw new Error('Fix with the Hub takes one ticket and its repository.');
      requestTicketJob({ ticketId: req.ticketIds[0], rootId: req.repoRootId });
      transitionRef.current('hub', 'hub');
      return;
    }
    if (req.destination === 'hub') {
      const first = req.tickets[0];
      const selfHeal = req.workflow === 'self-heal' && !!req.repairBundle;
      const repairSeed = {
        name: selfHeal
          ? (req.tickets.length === 1 ? `Fix: ${first.title}`.slice(0, 80) : `Tickets (${req.tickets.length})${req.releaseBucket ? ` · ${req.releaseBucket}` : ''}`)
          : (req.tickets.length === 1 ? `Ticket: ${first.title}`.slice(0, 80) : `Mission Control draft · ${req.tickets.length} tickets`),
        goal: req.seed, projectId: '', standalone: true,
        ...(selfHeal ? { presetId: 'repair-ticket-backlog' } : {}), ticketIds: req.ticketIds, repoRootId: req.repoRootId,
        workContext: req.packet,
        releaseBucket: req.releaseBucket ?? req.tickets.find(t => t.releaseBucket)?.releaseBucket,
      };
      rememberPendingHubSeed(repairSeed);
      setHubSeed(repairSeed);
      transitionRef.current('hub', 'hub');
      return;
    }
    throw new Error(`Unsupported destination ${req.destination}.`);
  }), []);
  React.useEffect(() => { publishAppContext({ page, space: activeSpace }); }, [page, activeSpace]);
  React.useEffect(() => { localStorage.setItem('locai-rail-pinned', railPinned ? '1' : '0'); }, [railPinned]);
  /** Studio's Welcome is a destination, not an xAI-only overlay. */
  const [studioWelcome, setStudioWelcome] = React.useState(() => lastNavigation().welcome
    ?? !!(getApiKey() || Object.values(storedAuxiliaryCredentials()).some(Boolean)));
  React.useLayoutEffect(() => {
    if (studioWelcome) setPreviewScope('welcome');
    else if (!['projects', 'roundtable', 'hub'].includes(page)) setPreviewScope(page);
    else window.dispatchEvent(new Event('locai-preview-rescope'));
  }, [page, studioWelcome]);
  const [recoveryError, setRecoveryError] = React.useState(false);
  React.useEffect(() => {
    const error = () => setRecoveryError(true);
    window.addEventListener('locai-recovery-error', error);
    return () => window.removeEventListener('locai-recovery-error', error);
  }, []);
  React.useEffect(() => {
    try { sessionStorage.setItem('locai-navigation-v1', JSON.stringify({ page, space: activeSpace, welcome: studioWelcome })); } catch { /* navigation is optional */ }
  }, [page, activeSpace, studioWelcome]);
  // v5.1.9 — pages stay mounted after the first Welcome exit so drafts survive
  // going back to Welcome. They are not mounted on the initial splash, so first
  // paint does not pay for every keep-alive tab.
  const [pagesUnlocked, setPagesUnlocked] = React.useState(false);
  React.useEffect(() => {
    if (!studioWelcome) setPagesUnlocked(true);
  }, [studioWelcome]);
  // Text-only metadata for the Welcome strip. Loaded once, lazily, and only
  // while the launcher is actually on screen — thumbnails are hydrated per-card
  // by useArchiveThumb, so this stays tiny even on a large archive.
  // v4.8.4 B3 — the strip says "From your archive", and now it means it.
  //
  // The 4.8.3 loader stopped after 400 parsed records while walking the meta
  // keys in ASCENDING KEY ORDER, then sorted that slice by timestamp. On an
  // archive of four thousand entries that is a fixed, arbitrary tenth of the
  // library — the shuffle could never reach the other nine tenths. It now reads
  // the whole index in a single `getAll` transaction (one round trip instead of
  // one per record) and shuffles across everything.
  //
  // `outputUrl` and `prompt` are optional here because they are optional in the
  // archive: a record written before a field existed simply lacks it. Recent
  // in WelcomeLauncher now says so too, rather than promising a string the
  // spine does not guarantee.
  const [archiveRecents, setArchiveRecents] = React.useState<Array<{
    id: string; thumbnailUrl?: string; outputUrl?: string; provider?: string;
    prompt?: string; mode?: string; model?: string; timestamp?: number;
  }>>([]);
  React.useEffect(() => {
    if (!studioWelcome || archiveRecents.length) return;
    let cancelled = false;
    void (async () => {
      try {
        const rows = await idbGetAll('meta:');
        if (cancelled) return;
        const out: Array<Record<string, unknown>> = [];
        for (const row of rows) {
          if (typeof row.value !== 'string' || !row.value) continue;
          try { out.push(JSON.parse(row.value) as Record<string, unknown>); } catch { /* skip corrupt */ }
        }
        out.sort((a, b) => Number(b.timestamp ?? 0) - Number(a.timestamp ?? 0));
        setArchiveRecents(out.map(r => ({
          id: String(r.id ?? ''), thumbnailUrl: r.thumbnailUrl as string | undefined,
          outputUrl: r.outputUrl as string | undefined, provider: r.provider as string | undefined,
          prompt: r.prompt as string | undefined, mode: r.mode as string | undefined,
          model: r.model as string | undefined, timestamp: r.timestamp as number | undefined,
        })).filter(r => r.id));
      } catch { /* the launcher degrades to no strip rather than breaking */ }
    })();
    return () => { cancelled = true; };
  }, [studioWelcome, archiveRecents.length]);
  const [promptBreadth, setPromptBreadth] = React.useState<ScopeBreadth>('page');
  /** Rail mount node for the mirrored composer controls (image/video only). */
  const [railControlsSlot, setRailControlsSlot] = React.useState<HTMLDivElement | null>(null);
  /** Set when the rail's recap sends you to a specific archive entry. */
  const [galleryFocusId, setGalleryFocusId] = React.useState<string | undefined>(undefined);
  /** v4.10 — deep link from a Gallery chip's "Open in Builder" action
   *  (Phase 10), mirroring galleryFocusId's own one-shot-then-cleared shape. */
  const [referenceBuilderFocusId, setReferenceBuilderFocusId] = React.useState<string | undefined>(undefined);

  // ── Notes (v4.3) ───────────────────────────────────────────────────────────
  // One store for tab stickies and entry notes; the scope key decides which.
  const [notes, setNotes] = React.useState<NoteMap>(() => loadNotes());
  React.useEffect(() => { saveNotes(notes); }, [notes]);
  const patchNote = React.useCallback((scope: string, patch: Partial<Note>) => {
    setNotes(m => putNote(m, scope, patch));
  }, []);
  const [injectedVideoUrl, setInjectedVideoUrl] = React.useState<string>('');
  const [injectedAudioUrl, setInjectedAudioUrl] = React.useState<string>('');
  const [videoContinueSourceId, setVideoContinueSourceId] = React.useState<string>('');
  const genCountRef = React.useRef(0);

  // v3.3.1 B2: this used to poll the prepaid-balance endpoint on load and after
  // every generation, but the value has not been shown in the UI since 3.2.12,
  // so it was a discarded call that only produced the red 400s in the console.
  // The Account tab still fetches balance when you open it (where it IS shown).
  const refreshCredit = React.useCallback(async () => { /* intentionally a no-op now */ }, []);

  // Wrap addSpend to also refresh credit balance after generation
  // xAI lifetime ledger — mirrors the GPT one so both account tabs show parity.
  const [xaiSpendTotal, setXaiSpendTotal] = useState<number>(() => Number(localStorage.getItem('grok-studio-xai-spend') ?? '0') || 0);
  const [creativeSink]=useState(()=>createCreativeSpendSink());
  const onSpend = React.useCallback((amount: number, opts?: SpendOpts) => {
    if (opts?.ledger !== false) recordLedger({ space: 'xai', provider: 'xai', usd: amount, ...ledgerExtra(opts) });   // v6.0 — the ledger row behind the float (the Hub writes its own richer row)
    addSpend(amount);
    setXaiSpendTotal(prev => {
      const next = prev + (Number.isFinite(amount) ? amount : 0);
      try { localStorage.setItem('grok-studio-xai-spend', String(next)); } catch { /* quota */ }
      return next;
    });
    setTimeout(refreshCredit, 3000);

  }, [addSpend, refreshCredit]);

  /* ── v6.1.1 — ONE WRITER PER PROVIDER, FROM ONE TABLE ──────────────────────
     Compare and the Roundtable each dispatched spend by hand, and each list was
     different: Compare's video handler knew about gpt and gemini and sent Kimi
     and Claude's money to xAI's counter. Both also bumped the GPT and Claude
     session floats themselves, which now that the add* functions do it would
     count every dollar twice. A Record, not an if-chain with a fallback — the
     rule this project wrote after the fifth provider went missing from a chain.
     An unknown key is LOUD and still lands on the ledger rather than being
     quietly charged to whoever the fallback names. */
  const addSpendFor = React.useCallback((provider: string, usd: number) => {
    const table: Record<string, (n: number) => void> = {
      xai: onSpend, grok: onSpend,
      gpt: addGptSpend, openai: addGptSpend,
      gemini: addGeminiSpend, google: addGeminiSpend,
      kimi: addKimiSpend, moonshot: addKimiSpend,
      claude: addClaudeSpend, anthropic: addClaudeSpend,
      deepseek: addDeepseekSpend,
      zai: addZaiSpend, glm: addZaiSpend,
      alibaba: addAlibabaSpend, qwen: addAlibabaSpend,
    };
    const fn = table[provider];
    if (!fn) {
      console.warn('[spend] no ledger writer for provider', provider, '— recording it unattributed');
      recordLedger({ space: 'unknown', provider, usd });
      return;
    }
    fn(usd);
  }, [onSpend, addGptSpend, addGeminiSpend, addKimiSpend, addClaudeSpend, addDeepseekSpend, addZaiSpend, addAlibabaSpend]);

  const onRoundtableSeatSpend = React.useCallback((charge: {
    speaker: Speaker; usd: number; projectId: string; model: string;
    inputTokens?: number; outputTokens?: number; wallMs?: number; receipt?: import('./utils/requestTrace').UsageReceipt;
  }) => {
    const execution = recordLedger({
      space: 'compare',
      provider: providerIdForSpeaker(charge.speaker),
      usd: charge.usd,
      projectId: charge.projectId,
      model: charge.model,
      inputTokens: charge.inputTokens,
      outputTokens: charge.outputTokens,
      wallMs: charge.wallMs,
      taskClass: 'roundtable', ...billingReceiptFields(charge.receipt),
    });
    const bump: Partial<Record<Speaker, (n: number, opts?: SpendOpts) => void>> = {
      xai: onSpend, gpt: addGptSpend, gemini: addGeminiSpend, kimi: addKimiSpend,
      anthropic: addClaudeSpend, deepseek: addDeepseekSpend, zai: addZaiSpend, alibaba: addAlibabaSpend,
    };
    bump[charge.speaker]?.(charge.usd, { ledger: false, projectId: charge.projectId, model: charge.model });
    return execution.id;
  }, [onSpend, addGptSpend, addGeminiSpend, addKimiSpend, addClaudeSpend, addDeepseekSpend, addZaiSpend, addAlibabaSpend]);

  /* ── v6.1.2 — THE PROJECTS ARM TABLE ────────────────────────────────────────
     Everything that used to differ between the five Projects mounts, in one
     Record: which key pays, which models the picker lists, which sender runs
     the turn, and where the money is recorded. A sixth provider is a row here
     and nothing else — which is the difference between this and the five
     hand-maintained mounts it replaces. */
  const PROJECT_ARMS = React.useMemo(() => ({
    xai: {
      id: 'xai' as const, label: 'Grok', accent: 'var(--accent)',
      presets: presetsFor('xai', 'project', PRESET_SETS),
      models: xaiProjectModels, send: makeOpenAiCompatSender(apiKey, ''),
      notReady: apiKey ? undefined : 'Add an xAI key in Account to start chatting.',
      onSpend,
    },
    gpt: {
      id: 'gpt' as const, label: 'GPT', accent: '#0e9384',
      presets: presetsFor('gpt', 'project', PRESET_SETS),
      models: gptProjectModels, send: makeOpenAiCompatSender(openaiKey, '/openai'),
      notReady: openaiKey ? undefined : 'Add an OpenAI key in the GPT Account tab to start chatting.',
      onSpend: addGptSpend,
    },
    gemini: {
      id: 'gemini' as const, label: 'Gemini', accent: '#3b82f6',
      presets: presetsFor('gemini', 'project', PRESET_SETS),
      models: geminiProjectModels, send: geminiProjectSender,
      notReady: geminiKey ? undefined : 'Add a Gemini key in the Gemini Account tab to start chatting.',
      onSpend: addGeminiSpend,
    },
    kimi: {
      id: 'kimi' as const, label: 'Kimi', accent: PROVIDER_TINT.kimi,
      presets: presetsFor('kimi', 'project', PRESET_SETS),
      models: kimiModels.map(m => ({ id: m.id, label: m.label })), send: kimiProjectSender,
      notReady: kimiKey ? undefined : 'Add a Kimi key in the Kimi Account tab to start chatting.',
      onSpend: addKimiSpend,
    },
    claude: {
      id: 'claude' as const, label: 'Claude', accent: '#d97757',
      presets: presetsFor('claude', 'project', PRESET_SETS),
      models: claudeModels.map(m => ({ id: m.id, label: m.label })), send: claudeProjectSender,
      notReady: claudeKey ? undefined : 'Add an Anthropic key in the Claude Account tab to start chatting.',
      onSpend: addClaudeSpend,
    },
    deepseek: {
      id: 'deepseek' as const, label: 'DeepSeek', accent: PROVIDER_TINT.deepseek,
      presets: presetsFor('deepseek', 'project', PRESET_SETS),
      models: V642_ROSTERS.deepseek, send: deepseekProjectSender,
      notReady: providerSelectable(providerConnections.find(c => c.id === 'deepseek')).ok
        ? undefined : providerSelectable(providerConnections.find(c => c.id === 'deepseek')).detail,
      onSpend: projectSpendFor('deepseek'),
    },
    zai: {
      id: 'zai' as const, label: 'GLM', accent: PROVIDER_TINT.zai,
      presets: presetsFor('zai', 'project', PRESET_SETS),
      models: V642_ROSTERS.zai, send: makeOpenAiCompatSender(zaiKey, ZAI_API_BASE),
      notReady: providerSelectable(providerConnections.find(c => c.id === 'zai')).ok
        ? undefined : providerSelectable(providerConnections.find(c => c.id === 'zai')).detail,
      onSpend: projectSpendFor('zai'),
    },
    alibaba: {
      id: 'alibaba' as const, label: 'Qwen', accent: PROVIDER_TINT.alibaba,
      presets: presetsFor('alibaba', 'project', PRESET_SETS),
      models: V642_ROSTERS.alibaba, send: makeOpenAiCompatSender(alibabaKey, alibabaApiBase),
      notReady: providerSelectable(providerConnections.find(c => c.id === 'alibaba')).ok
        ? undefined : providerSelectable(providerConnections.find(c => c.id === 'alibaba')).detail,
      onSpend: projectSpendFor('alibaba'),
    },
  }), [apiKey, openaiKey, geminiKey, kimiKey, claudeKey, xaiProjectModels, gptProjectModels,
    geminiProjectModels, kimiModels, claudeModels, makeOpenAiCompatSender, geminiProjectSender,
    kimiProjectSender, claudeProjectSender, deepseekProjectSender, onSpend, addGptSpend,
    addGeminiSpend, addKimiSpend, addClaudeSpend, providerConnections, projectSpendFor,
    zaiKey, alibabaKey, alibabaApiBase]);
  const PROJECT_ARM_LIST = React.useMemo(
    () => Object.values(PROJECT_ARMS).map(a => ({ id: a.id, label: a.label, accent: a.accent, ready: !a.notReady })),
    [PROJECT_ARMS],
  );
  type ProjectArmId = keyof typeof PROJECT_ARMS;
  const [projectsProvider, setProjectsProvider] = React.useState<ProjectArmId>(
    () => (localStorage.getItem('locai-projects-arm') as ProjectArmId) || 'xai',
  );
  /* The picker hands back a ProviderId (the store's type); only executable
     project arms are accepted, so Compare remains deliberately separate. */
  const pickProjectsArm = React.useCallback((id: string) => {
    if (id in PROJECT_ARMS) setProjectsProvider(id as ProjectArmId);
  }, [PROJECT_ARMS]);
  React.useEffect(() => { try { localStorage.setItem('locai-projects-arm', projectsProvider); } catch { /* private mode */ } }, [projectsProvider]);
  const projectsArm = PROJECT_ARMS[projectsProvider] ?? PROJECT_ARMS.xai;

  const collaborationCatalogs = React.useMemo<Record<Speaker, Array<{ id: string; label: string }>>>(() => ({
    xai: CHAT_TAB_MODELS.map(m => ({ id: m.id, label: m.label || m.id })),
    gpt: selectableModels('openai', gptModels.chat, 'roundtable').map(m => ({ id: m.id, label: m.label || m.id })),
    gemini: selectableModels('gemini', geminiModels.chat.length ? geminiModels.chat : FALLBACK_CHAT, 'roundtable').map(m => ({ id: m.id, label: m.label || m.id })),
    kimi: selectableModels('kimi', kimiModels, 'roundtable').map(m => ({ id: m.id, label: m.label })),
    anthropic: selectableModels('anthropic', claudeModels, 'roundtable').map(m => ({ id: m.id, label: m.label })),
    deepseek: [...V642_ROSTERS.deepseek],
    zai: [...V642_ROSTERS.zai],
    alibaba: [...V642_ROSTERS.alibaba],
  }), [gptModels.chat, geminiModels.chat, kimiModels, claudeModels]);
  /* §17.4 — Hub AND Squad consume this one catalog; Roundtable, Interact and
     Projects consume `collaborationCatalogs` and never see Hub-only audio models. */
  const hubCatalogs = React.useMemo(() => withHubOnlyModels(collaborationCatalogs), [collaborationCatalogs]);
  const radialContext = {catalogs:{openai:[...hubCatalogs.gpt,...gptModels.image],xai:[...hubCatalogs.xai,...IMAGE_MODELS,...VIDEO_MODELS],gemini:[...hubCatalogs.gemini,...(geminiModels.image.length?geminiModels.image:FALLBACK_IMAGE)],kimi:hubCatalogs.kimi,anthropic:hubCatalogs.anthropic,deepseek:hubCatalogs.deepseek,zai:hubCatalogs.zai,alibaba:hubCatalogs.alibaba},connections:providerConnections};
  /* v6.8.5.3 Gate A — image drops on TAI go through the shared Radial Send-To, from the persistent host or Test Lab alike. */
  const onTaiImageDraft = (receipt: RehearsalReceipt, source: RadialSource) => prepareTaiImageDraft(radialContext,receipt,source,{
      onSendToI2I:handleSendToI2I, onSendToI2V:handleSendToI2V,
      onSendToMulti:handleSendToMulti, onSendToR2V:handleSendToR2V,
      onSendToVideoComposer:handleSendToVideoComposer, onSendToVeo:handleSendToVeo,
      onSendToGptEdit:handleSendToGptEdit, onSendToGeminiEdit:handleSendToGeminiEdit,
      onSendToGenerate:(uri,route)=>{runSpaceTransition(route.startsWith('alibaba')?'alibaba':'zai',route);setInjectedImageUri(uri);},
      onAttachToChat:(uri,provider,model)=>{
        if(provider==='gpt')patchGptChatConfig({model});
        else if(provider==='anthropic')patchClaudeChatConfig({model});
        else if(provider==='gemini')setGeminiChatConfig(c=>({...c,model}));
        else if(provider==='kimi')setKimiChatConfig(c=>({...c,model}));
        else patchChatConfig({model});
        attachToChat(uri,provider);
      },
    });
  const [benchRuns, setBenchRuns] = React.useState<Array<Record<string, unknown>>>(() => [...BENCH_RUNS] as Array<Record<string, unknown>>);
  const [benchBusy, setBenchBusy] = React.useState(false);
  const stageBenchInput = React.useCallback(async (role: 'baseline' | 'build-plan' | 'build-plan-addendum' | 'candidate', file: File) => {
    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
      reader.onerror = () => reject(reader.error ?? new Error('The input could not be read.'));
      reader.readAsDataURL(file);
    });
    const response = await fetch('/launcher/bench/intake', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role, name: file.name, base64 }) });
    const result = await response.json() as { path?: string; name?: string; bytes?: number; sha256?: string; error?: string };
    if (!response.ok || !result.path || !result.sha256) throw new Error(result.error || 'The Bench input could not be staged.');
    return { path: result.path, name: result.name || file.name, bytes: result.bytes || file.size, sha256: result.sha256 };
  }, []);
  /* ── v6.6.6.1 §10.6 — THE BROWSER TRACKS THE RUN ──────────────────────────
     The previous version awaited one long fetch: no run id while it ran, no way
     to distinguish "still going" from "the launcher died", and a reload made an
     in-flight qualification invisible. Starting a run now returns a token
     immediately and the state is polled until it settles. */
  const [benchLive, setBenchLive] = React.useState<LiveBenchRun | null>(null);
  /* v6.6.6.9 G4 — the launcher's on-disk run history is authoritative; merge it
     on load (effect, not render) and after each run settles. */
  const refreshBenchRuns = React.useCallback(async () => {
    try {
      const res = await fetch('/launcher/bench/runs');
      if (!res.ok) return;
      const body = await res.json() as { runs?: Array<Record<string, unknown>> };
      if (Array.isArray(body.runs)) setBenchRuns(prev => mergeBenchRuns(prev, body.runs!));
    } catch { /* launcher offline: the bundled history still shows */ }
  }, []);
  React.useEffect(() => { void refreshBenchRuns(); }, [refreshBenchRuns]);
  const benchPoll = React.useRef<number | null>(null);
  React.useEffect(() => () => { if (benchPoll.current) window.clearInterval(benchPoll.current); }, []);

  const trackBenchRun = React.useCallback((token: string) => {
    if (benchPoll.current) window.clearInterval(benchPoll.current);
    benchPoll.current = window.setInterval(async () => {
      try {
        const res = await fetch(`/launcher/bench/status?token=${encodeURIComponent(token)}`);
        if (!res.ok) throw new Error(`launcher ${res.status}`);
        const status = await res.json() as LiveBenchRun & { manifest?: Record<string, unknown> | null };
        setBenchLive({
          token: status.token, state: status.state, startedAt: status.startedAt, finishedAt: status.finishedAt,
          profile: status.profile, lanes: status.lanes, candidate: status.candidate,
          runId: status.runId, exitCode: status.exitCode, output: status.output,
        });
        if (status.state !== 'running') {
          if (benchPoll.current) { window.clearInterval(benchPoll.current); benchPoll.current = null; }
          setBenchBusy(false);
          /* A completed run is added once, by run id, so polling cannot
             duplicate it and a refused gate still yields a stored record. */
          if (status.manifest) setBenchRuns(prev => mergeBenchRuns(prev, [status.manifest!]));
          void refreshBenchRuns();
        }
      } catch {
        if (benchPoll.current) { window.clearInterval(benchPoll.current); benchPoll.current = null; }
        setBenchBusy(false);
        setBenchLive(prev => prev ? { ...prev, state: 'failed' } : prev);
      }
    }, 1500);
  }, [refreshBenchRuns]);

  /* ── §8.1/§9 — WHAT THE OWNER DOES WITH A FINISHED RUN ────────────────────
     Both handlers END in an explicit owner decision. The fix pass opens the Hub
     composer pre-filled with the real evidence rather than starting a job, and
     the nomination records a candidate without touching the accepted baseline. */
  /* §2.1 (recovery) — canonical baseline state lives in the durable store, not
     in this component. App mirrors it for rendering and writes through the
     store's own API. */
  /* §2 — rebuild the frozen plan authority from the plan input a run recorded. */
  const frozenPlanFromRun = React.useCallback(async (m: QualificationManifestShape) => {
    const input = m.inputs?.find(i => i.role === 'build-plan');
    if (!input?.source || !input.sha256) return undefined;
    try {
      const res = await fetch(`/launcher/bench/input?path=${encodeURIComponent(input.source)}`);
      const body = await res.json() as { ok?: boolean; text?: string };
      if (!res.ok || !body.text) return undefined;
      const { parseBuildPlanClaims, verifyParserCompleteness } = await import('./utils/bench/planClaims');
      const { freezePlanReceipt, sha256Hex } = await import('./utils/bench/receipts');
      const sha = await sha256Hex(body.text);
      if (sha !== input.sha256) return undefined;
      const parsed = parseBuildPlanClaims(body.text);
      if (verifyParserCompleteness(body.text, parsed).length) return undefined;
      return await freezePlanReceipt({ path: input.source, label: input.label, markdownBytes: new TextEncoder().encode(body.text).length, markdownSha256: sha, manifest: parsed });
    } catch { return undefined; }
  }, []);

  const [baselineState, setBaselineState] = React.useState<BaselineStateShape>(() => getBaselineState());
  React.useEffect(() => {
    const off = subscribeBaselines(() => setBaselineState({ ...getBaselineState() }));
    void ensureBaselinesLoaded();
    return off;
  }, []);
  const sendBenchRunToHub = React.useCallback(async (manifest: Record<string, unknown>, previous: Record<string, unknown> | null) => {
    const m = manifest as unknown as QualificationManifestShape;
    const packet = buildRepairPacket(m, { previous: (previous as unknown as QualificationManifestShape) ?? null });
    /* ⚠️ §1.1 (recovery) — THE PACKET TRAVELS, NOT JUST ITS PROSE.
       This used to pass `goal` alone, which turned an evidence-linked repair
       into a bug report. The structured packet, the frozen plan the failed run
       was graded against, and the contained workspace holding the exact failed
       candidate all go with it. */
    const failedJob = hubGetJobs().find(j => j.qualificationRun?.runId === m.runId || j.candidatePackage?.qualification.runId === m.runId);
    setHubSeed({
      name: `Repair ${packet.buildPlan.release} · run ${packet.failedRunId}`,
      goal: repairGoalFor(packet),
      projectId: '',
      standalone: true,
      repairPacket: packet,
      /* The plan the run was graded against — never reattached by hand. */
      /* §2 (recovery) — the EXECUTABLE plan authority, not plan metadata.
         A contained Build From Plan job already holds its frozen receipt. For
         an externally staged candidate there is no such job, and passing only
         a label and a SHA gave the repair job nothing it could grade against:
         no claims, no parser version, no coverage gate. The plan file the run
         recorded is read back and frozen with the SAME parser, and its SHA is
         checked against what the run recorded — a plan that has changed since
         is refused rather than silently substituted. */
      buildPlan: failedJob?.settings.buildPlan ?? await frozenPlanFromRun(m),
      /* The candidate's own contained lineage, when the failed candidate was a
         Build From Plan workspace. Absent for an externally staged ZIP, which
         the repair job then stages from the identity in the packet. */
      candidateWorkspaceId: failedJob?.id,
      /* §1.3 — where the qualified candidate actually is, so a repair of an
         externally staged candidate builds its fixed copy from THAT file. */
      candidateSourcePath: failedJob ? undefined : packet.candidate.source || undefined,
    });
    runSpaceTransition('hub', 'hub');
  }, [runSpaceTransition]);
  const nominateBenchBaseline = React.useCallback((manifest: Record<string, unknown>) => {
    void nominateBaselineDurable(nominateBaselineCandidate(manifest as unknown as QualificationManifestShape));
  }, []);
  /* §2.2 — the owner's explicit Accept as Baseline. Nothing else writes it. */
  const acceptBenchBaseline = React.useCallback(async (candidateId: string) => {
    const r = await acceptBaselineCandidate(candidateId);
    if (!r.ok) window.alert(r.reason ?? 'That candidate could not be promoted.');
  }, []);

  const runBenchFromUi = React.useCallback(async (input: { profile: string; lanes: string[]; baseline: string; plan: string; addenda?: string[]; candidate: string }) => {
    setBenchBusy(true);
    setBenchLive(null);
    try {
      const response = await fetch('/launcher/bench/run', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
      const result = await response.json() as { started?: boolean; token?: string; startedAt?: number; error?: string };
      if (!response.ok || !result.token) {
        setBenchBusy(false);
        window.alert(result.error || 'Test Bench run could not be started.');
        return;
      }
      setBenchLive({
        token: result.token, state: 'running', startedAt: result.startedAt ?? Date.now(),
        profile: input.profile, lanes: input.lanes, candidate: input.candidate || '.',
      });
      trackBenchRun(result.token);
    } catch (error) {
      setBenchBusy(false);
      window.alert(error instanceof Error ? error.message : 'The dev launcher is not running.');
    }
  }, [trackBenchRun]);
  const collaborationAvailable = React.useMemo(() =>
    (Object.keys(SPEAKER_META) as Speaker[]).filter(speaker => {
      const provider = providerIdForSpeaker(speaker);
      return providerSelectable(providerConnections.find(c => c.id === provider)).ok;
    }), [providerConnections]);



  /* v6.0 — what the Hub engine may reach: one role turn, one spend hook. A
     table for the spend hook, so a sixth provider cannot fall through. */
  /* v6.6.6.8 AR2 — Runtime II model.invoke uses the SAME speaker sender as the
     Hub, with the artifact session ceiling as a broker budget: the canonical
     pricing / reservation / typed error path, never a provider bypass. */
  React.useEffect(() => {
    setRuntimeModelRunner({
      available: () => modelRoster().filter(e => e.kinds.some(k => k === 'text' || k === 'code') && e.status === 'selectable').map(e => e.model),
      providerOf: m => modelRoster().find(e => e.model === m)?.provider,
      invoke: async a => {
        let text = ''; let usd: number | null = null;
        await runRoundtableSpeaker({
          speaker: a.provider as never, model: a.model,
          system: a.messages.filter(m => m.role === 'system').map(m => m.content).join('\n\n'),
          messages: a.messages.filter(m => m.role !== 'system') as never,
          maxTokens: a.maxOutputTokens, planningJson: a.json,
          onChunk: (d: string) => { text += d; }, onCost: (c: number) => { usd = (usd ?? 0) + c; }, signal: a.signal,
          trace: { actionId: `rt_${Date.now().toString(36)}`, surface: 'artifact-runtime', kind: 'worker', budget: { id: a.budget.id, ceilingUsd: a.budget.ceilingUsd, committedUsd: a.budget.committedUsd } },
        } as never);
        return { text, usd };
      },
    });
    return () => setRuntimeModelRunner(null);
  }, [runRoundtableSpeaker]);

  const hubEngine = React.useMemo(() => ({
    runTurn: runRoundtableSpeaker,
    getConnections: () => providerConnections,
    onSpend: (provider: Speaker, usd: number) => {
      /* ⚠️ v6.4.2 (§21/§26) — THIS HOOK IS THE LIFETIME ACCUMULATOR, NOT THE LEDGER.
         The canonical Hub ledger row is already written by `runRoleTurn` in
         utils/hub.ts with full correlation (job, role, task, project, model), and
         that is why every incumbent here passes `{ ledger: false }`.

         An earlier draft of this branch wrote `recordLedger` for the providers
         that have no lifetime accumulator. That would have produced a SECOND row
         for the same charge — double-counted spend, and two telemetry executions
         for one call. The new providers simply have no lifetime accumulator yet,
         so there is nothing to bump and nothing to record: the money is already
         captured once, canonically, by the ledger row. Per-role and per-job
         totals read from the ledger, so nothing is lost.

         A table, not an if-chain, so a ninth provider cannot fall through. */
      const table = { xai: onSpend, gpt: addGptSpend, gemini: addGeminiSpend, kimi: addKimiSpend, anthropic: addClaudeSpend } as const;
      (table as Partial<Record<Speaker, typeof onSpend>>)[provider]?.(usd, { ledger: false });
    },
  }), [runRoundtableSpeaker, onSpend, addGptSpend, addGeminiSpend, addKimiSpend, addClaudeSpend, providerConnections]);
  /* v6.8.7.5 Gate 8 — TAI at the controls: TAI gets the Hub's own commands, here where the engine and the crew's inputs
     live. One hook; the logic is utils/tai/controls/. Read through a ref so a catalog change never re-registers. */
  const taiHubCrewRef = React.useRef({ catalogs: hubCatalogs as never, connections: providerConnections });
  taiHubCrewRef.current = { catalogs: hubCatalogs as never, connections: providerConnections };
  useEffect(() => registerTaiHub(hubEngine, () => taiHubCrewRef.current, () => setPage('hub' as Page)), [hubEngine]);

  /* v5.5.0.3 — ONE writer for a hand-set lifetime total. Storage key and React
     state are written TOGETHER; writing only one is the exact mechanism that
     lost imported spend totals (state held the boot value and the next turn
     wrote stale + amount back over the import). Table, not if-chain, so a
     sixth provider cannot fall through silently. */
  const setLifetimeSpend = React.useCallback((provider: 'xai' | 'gpt' | 'gemini' | 'kimi' | 'claude', value: number) => {
    if(!Number.isFinite(value)||value<0)return;
    saveFinanceSnapshot({provider:provider==='gpt'?'openai':provider==='claude'?'anthropic':provider,kind:'funds',amountUsd:value,source:'owner-console',note:'Owner console value, separate from historical LocAI running tally.'});
  }, []);

  function handleLogout() { clearApiKey(); setApiKeyState(''); }

  const addEntryAndTrack = React.useCallback((entry: HistoryEntry) => {
    addEntry(entry);
    setShowWelcome(false);
    genCountRef.current += 1;
  }, [addEntry]);

  // Keep a ref to latest history for auto-export (avoids stale closure)
  const historyRef = React.useRef(history);
  React.useEffect(() => { historyRef.current = history; }, [history]);

  // Auto-export removed in v1.9.6: generations persist locally in IndexedDB
  // (history, full-res images, video blobs, and the permanent gallery archive),
  // so the every-10-generations JSON download is redundant. Manual export
  // buttons (topbar ⬇ and welcome screen) remain.

  // One-time starter prompts for the Code tab — vibe-coding templates for
  // laypeople. Bracketed [PLACEHOLDERS] mark where the user fills in details.
  React.useEffect(() => {
    const FLAG = 'grok-studio-code-starters-v1';
    if (localStorage.getItem(FLAG)) return;
    localStorage.setItem(FLAG, '1');
    const starters: Array<[string, string]> = [
      ['Build me a home budgeting tool…',
       'Build a single-file HTML/JS home budgeting tool I can open in my browser. Before sending, replace the brackets: my monthly take-home pay is [AMOUNT] and my fixed bills are [LIST EACH BILL AND ITS AMOUNT]. Let me log expenses by category, set a monthly limit per category, and show remaining budget as a simple bar for each. Store everything in localStorage so my data persists between visits, and include a reset button. Keep the design clean, readable, and mobile-friendly.'],
      ['Build me a project schedule…',
       'Create a project schedule for [DESCRIBE YOUR PROJECT IN ONE SENTENCE] starting [START DATE] and finishing by [DEADLINE]. Break it into phases with tasks, owners (use [TEAM MEMBER NAMES, or say "just me"]), durations, and dependencies, then render it as a markdown table plus a simple week-by-week text Gantt view. Flag the critical path and any task with less than [NUMBER] days of slack. If anything is ambiguous, ask me up to 3 clarifying questions before you build.'],
      ['Build me a frontend UI…',
       'Build a responsive frontend UI in a single HTML file (vanilla JS + CSS, no build step) for [DESCRIBE YOUR APP IDEA IN ONE SENTENCE]. It needs these sections: [LIST 2–4 SCREENS OR SECTIONS]. Use a [DARK or LIGHT] theme with [ACCENT COLOR] accents, rounded cards, and a fixed top navigation bar. Include realistic placeholder data so it looks alive, and comment the code so I can edit it myself. Keep it accessible and mobile-first.'],
    ];
    starters.reverse().forEach(([title, text]) => savePrompt(text, 'code' as never, title));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Starter prompts for the GPT Code tab. Deliberately NOT the Grok set reworded:
  // Codex models follow an explicit spec, a stated definition of done, and a
  // "ask before assuming" instruction far more literally than Grok does, so
  // these lead with constraints and acceptance criteria.
  React.useEffect(() => {
    const FLAG = 'grok-studio-gptcode-starters-v1';
    if (localStorage.getItem(FLAG)) return;
    localStorage.setItem(FLAG, '1');
    const starters: Array<[string, string]> = [
      ['Build me a home budgeting tool…',
       'Act as a senior frontend engineer. Build a home budgeting tool as ONE self-contained HTML file (vanilla JS + CSS, no build step, no dependencies).\n\nContext to use — replace the brackets before sending:\n· monthly take-home pay: [AMOUNT]\n· fixed bills: [LIST EACH BILL AND ITS AMOUNT]\n\nRequirements:\n1. Log an expense with amount, category and date.\n2. Set a monthly limit per category; show remaining budget as a bar per category.\n3. Persist everything in localStorage; include a clearly-labelled reset button.\n4. Clean, readable, mobile-first layout.\n\nDone means: I can open the file directly in a browser, add an expense, reload the page, and still see it. Comment anything I would need to change to add a category.\n\nIf any requirement is ambiguous, ask me up to three questions BEFORE writing code.'],
      ['Build me a project schedule…',
       'Act as a project planner. Produce a schedule for [DESCRIBE YOUR PROJECT IN ONE SENTENCE], starting [START DATE] and finishing by [DEADLINE], with these people available: [TEAM MEMBER NAMES, or "just me"].\n\nReturn exactly these sections, in this order:\n1. Assumptions — everything you had to infer, as a list.\n2. Phases and tasks — a markdown table with columns: task, owner, duration, depends on.\n3. Week-by-week view — a plain-text timeline, one line per week.\n4. Risks — the critical path, plus any task with under [NUMBER] days of slack.\n\nUse working days, not calendar days. State any assumption rather than silently choosing for me. If the deadline is not achievable with the given scope, say so plainly in section 4 and show what would have to give.'],
      ['Build me a frontend UI…',
       'Act as a frontend engineer with strong design judgement. Build a responsive UI as ONE self-contained HTML file (vanilla JS + CSS, no build step) for [DESCRIBE YOUR APP IDEA IN ONE SENTENCE].\n\nSpec:\n· screens or sections: [LIST 2–4]\n· theme: [DARK or LIGHT] with [ACCENT COLOR] accents\n· fixed top navigation, rounded cards, generous whitespace\n· realistic placeholder data so it looks alive, not empty\n\nConstraints: mobile-first; keyboard accessible; no external fonts or CDNs; comment each section so I can edit it myself.\n\nDone means: it opens in a browser with no errors in the console and every navigation item shows a distinct screen. Before you write code, restate the spec back to me in three lines so I can confirm it.'],
      ['Review and harden my code…',
       'Review the code I paste next. Do not rewrite it wholesale and do not restate what it does.\n\nReturn findings ordered by severity (critical → minor). For each: the exact function or line, why it matters in one sentence, and a concrete fix as a small diff or snippet.\n\nCover, in this order: correctness bugs, security issues, unhandled failure paths, performance traps, then maintainability. If a section is genuinely fine, say so in one line rather than inventing something.\n\nEnd with the single change you would make first, and why that one.'],
      ['Debug this with me…',
       'Help me debug. Here is what I have:\n· what I expected: [EXPECTED BEHAVIOUR]\n· what happens instead: [ACTUAL BEHAVIOUR]\n· exact error text: [PASTE IT, or "none"]\n· how to reproduce: [STEPS]\n\nWork one hypothesis at a time. For each: state the hypothesis, the single cheapest way for me to test it, and what each outcome would rule in or out. Then STOP and wait for my result before proposing the next.\n\nAim for the root cause. If a fix would only hide the symptom, say so explicitly and tell me what it would be masking.'],
    ];
    starters.reverse().forEach(([title, text]) => savePrompt(text, 'gpt-code' as never, title));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Ask the browser to mark this origin's storage as persistent, so IndexedDB
  // (history, images, video blobs, gallery archive) is protected from automatic
  // eviction under disk pressure. Browsers may grant silently or ignore; fail-soft.
  React.useEffect(() => {
    try { void navigator.storage?.persist?.(); } catch { /* unsupported */ }
  }, []);

  // v3.6: the backup panel writes the archive clock to localStorage, so re-read it
  // on every navigation — otherwise the topbar keeps claiming you are out of date
  // for the rest of the session after you have just backed up.
  React.useEffect(() => {
    setLastArchiveAt(getLastArchiveExportAt());
    if (page !== 'gallery' && wantBackupPanel) setWantBackupPanel(false);
  }, [page, wantBackupPanel]);

  async function handleImportHistory(entries: HistoryEntry[]) {
    // JSON imports populate the GALLERY ARCHIVE only. The sidebar history is the
    // live working set (your own generations, persisted until the cap cycles them
    // out) and is no longer touched by imports — previously an import flooded the
    // sidebar and pushed current work off the 50-entry cap, evicting its full-res
    // images. Awaited so the Gallery refreshes only AFTER records exist.
    await ensureArchived(entries);
    setArchiveVersion(v => v + 1);
  }

  // Manual JSON backup (history + prompt libraries), also updates the "Last export" widget.
  const doExport = React.useCallback((filename: string) => {
    const data = exportAllData(historyRef.current as unknown[]);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    const now = Date.now();
    setLastExportAt(now); setLastExportAtState(now);
  }, []);

  function handleManualExport() {
    doExport(`grok-studio-backup-${new Date().toISOString().slice(0, 10)}.json`);
  }

  // Per-tab saved-prompt export: only the prompts for the given mode. This is a
  // separate artifact from the full history backup, so prompt libraries can be
  // moved between builds without touching history.
  function exportPromptsForMode(mode: string) {
    const subset = (prompts as Array<{ mode: string }>).filter(p => p.mode === mode);
    const payload = { type: 'grok-studio-prompts', mode, exportedAt: new Date().toISOString(), prompts: subset };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `grok-prompts-${mode}-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const importPromptsInputRef = React.useRef<HTMLInputElement>(null);
  function triggerImportPrompts() { importPromptsInputRef.current?.click(); }
  function onImportPromptsFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        // Accept either our per-tab prompt export {prompts:[...]} or a bare array
        const list: Array<{ text: string; mode: string }> = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed.prompts) ? parsed.prompts : [];
        let n = 0;
        list.forEach(p => { if (p && p.text && p.mode) { savePrompt(p.text, p.mode as never); n++; } });
        if (n === 0) alert('No saved prompts found in that file.');
      } catch (err) {
        alert('Could not read that prompts file — is it a LocAI Studio prompts export?');
        console.error('[import prompts] failed:', err);
      }
    };
    reader.readAsText(file);
  }

  // Import history from a JSON file chosen via a hidden input (used by welcome + topbar).
  const importHistoryInputRef = React.useRef<HTMLInputElement>(null);
  function triggerImportHistory() { importHistoryInputRef.current?.click(); }
  function onImportHistoryFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseImportData(String(reader.result));
        void handleImportHistory(parsed.history as HistoryEntry[]);
        handleImportPrompts(parsed.savedPrompts, parsed.systemPrompts);
      } catch (err) {
        alert('Could not read that backup file — is it a LocAI Studio JSON export?');
        console.error('[import] failed:', err);
      }
    };
    reader.readAsText(file);
  }

  function handleImportPrompts(savedPromptsRaw: unknown[], systemPromptsRaw: unknown[]) {
    // Import saved prompts (generation tabs)
    const existing = new Set(prompts.map((p: {id: string}) => p.id));
    (savedPromptsRaw as Array<{id: string; text: string; mode: string; savedAt: number}>)
      .filter(p => !existing.has(p.id))
      .forEach(p => savePrompt(p.text, p.mode as never));
    // Import system prompts (chat tab)
    const existingSys = new Set(systemPrompts.map((p: {id: string}) => p.id));
    (systemPromptsRaw as Array<{id: string; name: string; content: string; savedAt: number}>)
      .filter(p => !existingSys.has(p.id))
      .forEach(p => saveSystemPrompt(p.name, p.content));
  }

  /** v3.6: a restored archive part 1 carries a state.json with the saved prompt
   *  libraries and projects. History records themselves go straight into IndexedDB
   *  by the importer, so this only re-hydrates the small localStorage-backed
   *  collections that the Gallery does not own. */
  function handleRestoreState(state: unknown) {
    const s = state as { savedPrompts?: unknown[]; systemPrompts?: unknown[]; projects?: unknown[] } | null;
    if (!s) return;
    if (Array.isArray(s.savedPrompts) || Array.isArray(s.systemPrompts)) {
      handleImportPrompts(s.savedPrompts ?? [], s.systemPrompts ?? []);
    }
    if (Array.isArray(s.projects) && s.projects.length) {
      try {
        const existing = JSON.parse(localStorage.getItem('grok-studio-projects') || '[]') as Array<{ id: string }>;
        const have = new Set(existing.map(p => p.id));
        const merged = [...existing, ...(s.projects as Array<{ id: string }>).filter(p => p?.id && !have.has(p.id))];
        localStorage.setItem('grok-studio-projects', JSON.stringify(merged));
      } catch { /* a malformed projects blob must not abort the media restore */ }
    }
  }

  /** v3.9.1: reopen an archived local generation's settings in the tab that made
   *  it. Both backends already have infotext parsers — forgeStateFromInfotext
   *  and comfyStateFromInfotext — written for drag-and-drop PNG import, so this
   *  reuses them rather than adding a third way to read a settings string. */
  function handleOpenSettings(rec: { provider?: string; settings?: string; prompt: string; negativePrompt?: string }) {
    if (!rec.settings) return;
    if (rec.provider === 'forge') {
      patchForge(forgeStateFromInfotext(rec.settings));
      setForgePromptSmart(rec.prompt);
      setForgeNegative(rec.negativePrompt ?? '');
      if (activeSpace !== 'forge') runSpaceTransition('forge', 'forge-txt2img');
      else navigate('forge-txt2img');
    } else if (rec.provider === 'comfy') {
      patchComfy(comfyStateFromInfotext(rec.settings));
      setComfyPrompt(rec.prompt);
      setComfyNegative(rec.negativePrompt ?? '');
      if (activeSpace !== 'comfy') runSpaceTransition('comfy', 'comfy-txt2img');
      else navigate('comfy-txt2img');
    }
  }

  function navigate(p: Page) {
    if (/^(forge|comfy)-/.test(p)) { p = 'retired-local'; setActiveSpace('hub'); }
    if (p === 'compare-projects') p = 'roundtable';
    if (p === 'roundtable' || p === 'roundtable-account') setActiveSpace('roundtable');
    // Prevent bleed across tabs: clear ALL pending injections before switching.
    // Send-to handlers set these AFTER calling navigate(), so their values reach
    // the destination page uncorrupted.
    setInjectedPrompt('');
    setInjectedImageUri('');
    setInjectedImageUris([]);
    setInjectedImageSlot(null);
    setInjectedVideoUrl('');
    setVideoContinueSourceId('');
    // v3.3.2 B2: selecting a sidebar tab dismisses the xAI welcome screen, the
    // same way it already does on the GPT home. Any real page leaves the splash.
    setShowWelcome(false);
    // v4.3.6: Studio Welcome must clear too — leaving studioWelcome true kept
    // data-welcome=on and hid the sidebar on every subsequent page (nav lock).
    setStudioWelcome(false);
    /* v6.1.2 — the four per-provider project pages are gone from the nav but a
       saved page id, a deep link or an old session can still name one. Land on
       the one Projects surface with that provider answering, rather than on a
       page that no longer renders. */
    if (/^(gpt|gemini|kimi|claude)-projects$/.test(p)) {
      pickProjectsArm(p.replace('-projects', ''));
      setPage('projects');
    } else {
      setPage(p);
    }
    setTimeout(() => {
      document.querySelector('.main-content')?.scrollTo({ top: 0, behavior: 'auto' });
    }, 0);
  }

  function navigateFromHome(p: Page, prompt?: string, imageUri?: string, imageUris?: string[]) {
    // navigate() clears pending injections to prevent bleed across tabs, so we
    // MUST call it BEFORE setting the ones we want the destination page to consume.
    setShowWelcome(false);
    navigate(p);
    if (prompt) setInjectedPrompt(prompt);
    if (imageUri) setInjectedImageUri(imageUri);
    if (imageUris && imageUris.length) setInjectedImageUris(imageUris);
  }

  function goHome() {
    const home = spaceConfig(activeSpace).home;
    if (home) { setPage(home as Page); return; }
    setShowWelcome(true); // xAI only — its welcome is an overlay, not a route
  }

  // Select: navigate to the page for this entry (for thumbnail clicks)
  // Gallery → jump to a mode's tab with the archived prompt pre-filled
  function handleGalleryUsePrompt(entry: Pick<HistoryEntry, 'mode' | 'prompt' | 'provider' | 'originSurface'>) {
    const target = historyTarget(entry) as Page;
    const space = historyTargetSpace(target) as SpaceId;
    setShowWelcome(false);
    if (space !== activeSpace) runSpaceTransition(space, target); else navigate(target);
    setInjectedPrompt(entry.prompt);
  }

  /** GPT records live on GPT tabs — mode alone would send them to the xAI pages. */
  function gptTargetFor(entry: HistoryEntry): Page {
    return entry.mode === 'image-to-image' ? 'gpt-edit'
      : entry.mode === 'text-to-video' || entry.mode === 'image-to-video' ? 'gpt-video'
      : 'gpt-image';
  }

  function handleSelectHistoryEntry(entry: HistoryEntry) {
    const target = historyTarget(entry) as Page;
    const space = historyTargetSpace(target) as SpaceId;
    if (space !== activeSpace) runSpaceTransition(space, target); else navigate(target);
    setInjectedPrompt(entry.prompt);
  }

  // Redo: restore original inputs (prompt + source image) to the generation pane.
  // The source image may have been offloaded to IndexedDB, so load it on demand.
  // ↻ Redo on GPT: carry a prompt (and its source, when there is one) across.
  // An image-sourced generation belongs in Image Edit, not Text → Image.
  const GPT_EDIT_SOURCE_MODES = ['image-to-image', 'multi-image-edit', 'image-to-video', 'video-edit', 'reference-to-video'];
  async function handleRedoGpt(entry: HistoryEntry) {
    if (!openaiKey) { setShowKeyModal(true); return; }
    setInjectedPrompt(entry.prompt ?? '');
    const wantsEdit = GPT_EDIT_SOURCE_MODES.includes(entry.mode);
    if (wantsEdit) {
      // Prefer the original source; fall back to the output so the pane isn't empty.
      const input = await loadFull(entry, 'input');
      const seed = input || await loadFull(entry, 'output');
      if (seed) setInjectedImageUri(seed);
    }
    const target: Page = wantsEdit ? 'gpt-edit' : 'gpt-image';
    if (activeSpace !== 'gpt') runSpaceTransition('gpt', target); else setPage(target);
  }

  /** Sidebar send: use an output as the GPT edit source. */
  function handleSendToGptEdit(dataUri: string) {
    setInjectedImageUri(dataUri);
    if (activeSpace !== 'gpt') runSpaceTransition('gpt', 'gpt-edit'); else setPage('gpt-edit');
  }

  const addEntryFiled = React.useCallback((e: HistoryEntry) => {
    const r = addEntry(fileEntry({ ...e, originSurface: e.originSurface ?? page }));
    setCollRefresh(k => k + 1);
    return r;
  }, [addEntry, fileEntry, page]);
  const addEntryAndTrackFiled = React.useCallback((e: HistoryEntry) => {
    const r = addEntryAndTrack(fileEntry({ ...e, originSurface: e.originSurface ?? page }));
    setCollRefresh(k => k + 1);
    return r;
  }, [fileEntry, page]);

  async function handleRedo(entry: HistoryEntry) {
    // Local generations restore their whole recipe, not just the prompt. The
    // archive stores it as A1111 infotext, which is the same format the v2.5
    // parser already reads from other tools' files — so one format serves
    // import, export and redo rather than three.
    const prov0 = entry.provider ?? 'xai';
    if (prov0 === 'comfy' || prov0 === 'forge') {
      const needsSource = entry.mode === 'image-to-image' || entry.mode === 'multi-image-edit';
      const source = needsSource ? await loadFull(entry, 'input') : '';
      if (prov0 === 'comfy') {
        // The tab we are about to land on, which may differ from the current
        // one — so write the prompt, negative and settings to THAT mode's record
        // rather than whichever tab happens to be open. patchComfy routes by the
        // current mode, so target the destination directly here.
        const destMode: 'txt2img' | 'img2img' | 'inpaint' = needsSource ? 'img2img' : 'txt2img';
        setComfyPromptByMode(m => ({ ...m, [destMode]: entry.prompt ?? '' }));
        setComfyNegByMode(m => ({ ...m, [destMode]: entry.negativePrompt ?? '' }));
        if (entry.settings) {
          const restored = comfyStateFromInfotext(entry.settings);
          const sharedPart: Partial<ComfyUIState> = {};
          const modePart: Partial<ComfyUIState> = {};
          for (const [k, v] of Object.entries(restored)) {
            if (SHARED_KEYS.includes(k as keyof ComfyUIState)) (sharedPart as Record<string, unknown>)[k] = v;
            else (modePart as Record<string, unknown>)[k] = v;
          }
          if (Object.keys(sharedPart).length) setComfyShared(prev => ({ ...prev, ...sharedPart }));
          if (Object.keys(modePart).length) setComfyPerMode(prev => ({ ...prev, [destMode]: { ...prev[destMode], ...modePart } }));
        }
        if (source) setInjectedImageUri(source);
        runSpaceTransition('comfy', needsSource ? 'comfy-img2img' : 'comfy-txt2img');
      } else {
        setForgeNegative(entry.negativePrompt ?? '');
        setForgePromptSmart(entry.prompt ?? '');
        if (entry.settings) patchForge(forgeStateFromInfotext(entry.settings));
        if (source) setInjectedImageUri(source);
        runSpaceTransition('forge', needsSource ? 'forge-img2img' : 'forge-txt2img');
      }
      return;
    }
    if (prov0 === 'zai' || prov0 === 'alibaba') {
      const target = historyTarget(entry) as Page;
      const targetSpace = historyTargetSpace(target) as SpaceId;
      const inputs = await loadFullInputs(entry);
      if (inputs.length) setInjectedImageUris(inputs);
      else {
        const input = await loadFull(entry, 'input');
        if (input) setInjectedImageUri(input);
      }
      if (entry.inputVideoUrl || entry.providerRecipe?.kind === 'wan-video') {
        const videoInput = await loadFull(entry, 'input', { mediaOnly: true });
        if (videoInput?.startsWith('data:video') || videoInput?.startsWith('blob:') || videoInput?.startsWith('http')) setInjectedVideoUrl(videoInput);
      }
      if (entry.inputAudioUrl !== undefined || entry.providerRecipe?.kind === 'wan-video') {
        const audioInput = await loadFullAudio(entry);
        if (audioInput) setInjectedAudioUrl(audioInput);
      }
      setInjectedPrompt(entry.prompt ?? '');
      setInjectedNegativePrompt(entry.negativePrompt ?? (entry.providerRecipe?.kind === 'qwen-image' ? entry.providerRecipe.negativePrompt ?? '' : ''));
      setInjectedProviderRecipe(entry.providerRecipe ?? null);
      if (targetSpace !== activeSpace) runSpaceTransition(targetSpace, target); else navigate(target);
      return;
    }
    // GPT records redo INSIDE the GPT space — never on the xAI tabs.
    if ((entry.provider ?? 'xai') === 'openai') {
      if (!openaiKey) { setShowKeyModal(true); return; }
      const target = gptTargetFor(entry);
      setInjectedPrompt(entry.prompt ?? '');
      if (target === 'gpt-edit') {
        const input = await loadFull(entry, 'input');
        if (input) setInjectedImageUri(input);
      }
      if (activeSpace !== 'gpt') runSpaceTransition('gpt', target); else setPage(target);
      return;
    }
    // Redoing an xAI generation from inside another space returns home first.
    if (activeSpace !== 'xai') {
      spaceCrossfade();
      setActiveSpace('xai');
      setShowWelcome(false);
    }
    if (entry.mode === 'video-extend') {
      navigate('video-continue');
      setInjectedPrompt(entry.prompt ?? '');
      let source = await loadFull(entry, 'input', { mediaOnly: true });
      if (!source && entry.videoContinuationOf) {
        const parent = history.find(candidate => candidate.id === entry.videoContinuationOf);
        if (parent) source = await loadFull(parent, 'output', { mediaOnly: true });
      }
      if (source) {
        setVideoContinueSourceId(entry.videoContinuationOf ?? '');
        setInjectedVideoUrl(source);
      }
      return;
    }
    handleSelectHistoryEntry(entry);
    if (entry.mode === 'multi-image-edit' || entry.mode === 'reference-to-video') {
      // Entries made before v2.9.8 stored only a singular input, so the indexed
      // lookup finds nothing — fall back rather than restoring an empty pane.
      // Restore ALL source images (each stored individually in IndexedDB).
      // r2v was falling through to the single-image path, which is why redo
      // only ever produced reference 1 — and dropped it into whichever pane
      // happened to be free.
      // v4.10 8c — a reference-to-video entry that used a BUILT reference
      // also carries referenceCollectionId. Firing this ALONGSIDE the ad-hoc
      // restoration below (never instead of it) means the ad-hoc images act
      // as an unconditional safety net: if the collection was since deleted
      // or unbuilt, the page still has something to fall back to rather than
      // an empty composer.
      if (entry.mode === 'reference-to-video' && entry.referenceCollectionId) {
        setInjectedReferenceCollectionId(entry.referenceCollectionId);
      }
      const inputs = await loadFullInputs(entry);
      if (inputs.length) { setInjectedImageUris(inputs); return; }
      const single = await loadFull(entry, 'input');
      if (single) { setInjectedImageUri(single); setInjectedImageSlot(0); return; }
      // Nothing stored at all (ancient or imported): use the output frame so the
      // pane isn't left empty — same courtesy the single-source modes already get.
      const out = await loadFull(entry, 'output');
      if (out && out.startsWith('data:image')) { setInjectedImageUri(out); setInjectedImageSlot(0); }
      return;
    }
    const input = await loadFull(entry, 'input');
    if (input) { setInjectedImageUri(input); return; }
    // No stored input (imported/older/external records): fall back to the output
    // image as the working source so the panes aren't left empty.
    const IMG_SOURCE_MODES = ['image-to-image', 'image-to-video', 'video-edit', 'reference-to-video'];
    if (IMG_SOURCE_MODES.includes(entry.mode)) {
      const out = await loadFull(entry, 'output');
      if (out && out.startsWith('data:image')) setInjectedImageUri(out);
    }
  }

  // Send-to handlers: navigate first (clears state), THEN set injections so they land uncorrupted
  function handleSendToI2I(dataUri: string) { navigate('image-to-image'); setInjectedImageUri(dataUri); }
  function handleStartEditSession(dataUri: string) {
    setOpenEditSessionId('');
    setEditSessionSeedUri(dataUri);
    navigate('image-to-image');
  }
  function handleOpenEditSession(sessionId: string) {
    setEditSessionSeedUri('');
    setOpenEditSessionId(sessionId);
    navigate('image-to-image');
  }
  // v3.3 E2: send a finished image straight into unComfy for a local edit or inpaint.
  // ── v3.9.4 B2: cross-provider send-to ─────────────────────────────────────
  // Every space that can take an image as input now has a door from the Gallery.
  // These all ride the one injectedImageUri channel, which is already routed per
  // page — no new plumbing, just new destinations.
  function handleSendToGeminiEdit(dataUri: string) { runSpaceTransition('gemini', 'gemini-edit'); setInjectedImageUri(dataUri); }
  function handleSendToForgeI2I(dataUri: string) { runSpaceTransition('forge', 'forge-img2img'); setInjectedImageUri(dataUri); }
  function handleSendToForgeInpaint(dataUri: string) { runSpaceTransition('forge', 'forge-inpaint'); setInjectedImageUri(dataUri); }
  /** Veo frames and asset references need their own channel because the target
   *  slot cannot be inferred from the image alone. `style` is retained as an
   *  internal compatibility alias and lands in the documented asset-ref pool. */
  function handleSendToVeo(dataUri: string, slot: 'first' | 'last' | 'subject' | 'style') {
    setVeoInject({ uri: dataUri, slot, at: Date.now() });
    runSpaceTransition('gemini', 'gemini-video');
  }

  function handleSendToComfyI2I(dataUri: string) { runSpaceTransition('comfy', 'comfy-img2img'); setInjectedImageUri(dataUri); }
  function handleSendToComfyInpaint(dataUri: string) { runSpaceTransition('comfy', 'comfy-inpaint'); setInjectedImageUri(dataUri); }
  function handleSendToCapture(videoUrl: string) { navigate('video-to-frame'); setInjectedVideoUrl(videoUrl); }
  function handleSendToContinue(videoUrl: string, sourceEntryId = '') {
    navigate('video-continue');
    setVideoContinueSourceId(sourceEntryId);
    setInjectedVideoUrl(videoUrl);
  }
  function handleSendToI2V(dataUri: string) { navigate('image-to-video'); setInjectedImageUri(dataUri); }
  function handleSendToVideoComposer(dataUri: string, slot: 'start' | 'end') {
    navigate('video-composer');
    if (slot === 'start') setVideoComposerStartUri(dataUri);
    else setVideoComposerEndUri(dataUri);
  }
  // slot 0/1 targets a specific Multi source pane; undefined = first empty slot
  function handleSendToMulti(dataUri: string, slot?: number) {
    navigate('multi-image-edit');
    setInjectedImageUri(dataUri);
    setInjectedImageSlot(slot ?? null);
  }

  // Same slot-targeting for Reference → Video's reference panes
  function handleSendToR2V(dataUri: string, slot?: number) {
    navigate('reference-to-video');
    setInjectedImageUri(dataUri);
    setInjectedImageSlot(slot ?? null);
  }

  async function handleContinue(entry: HistoryEntry) {
    const source = await loadFull(entry, 'output', { mediaOnly: true });
    if (!source) {
      alert('The archived video bytes are unavailable. Restore or import the source clip before continuing it.');
      return;
    }
    handleSendToContinue(source, entry.id);
    if (entry.prompt) setInjectedPrompt(entry.prompt);
  }

  // v4.8.4 B5 — `activeMode`, `spaceProvider` and `GPT_TAB_MODES` existed only
  // to build `filteredHistory` for the unreachable second HistoryPanel. Their
  // job (per-tab history filtering) is done by `entryOnTab` in utils, which the
  // live rail panel and the Gallery both use.
  // ── v4.1 Studio derivations ────────────────────────────────────────────────
  // Which local backend actually holds the GPU. The v3.9 rule is unchanged: the
  // lock only applies while the holder is CONNECTED, so an offline backend can
  // never lock you out of a working one.
  const gpuHolder: 'forge' | 'comfy' | null =
    comfyConnected ? 'comfy' : forgeConnected ? 'forge' : null;
  /** The exact tab key prompts save under — one definition, was a 12-branch ternary. */
  /* v5.4.1.1 — the four preset lists this build actually has, handed to one
     resolver so no mount picks a provider's prompts by hand again. */
  const scopeKey = promptScopeKey(page, compareMode as NavCompareMode);
  /**
   * ⚠️ v5.4.1.1 — ONE NOTE KEY, DERIVED ONCE, USED BY WRITER AND READER.
   *
   * v5.4.1 scoped `add_note` per roundtable session and left the note panel, the
   * note body and the collapsed excerpt all reading the page-level key. A
   * model's note was written to a key nothing rendered — a regression shipped
   * while fixing the thing it broke.
   * Derived here so both ends cannot drift again. Chat, Code and the generative
   * pages keep the page-level note, which is still what they want.
   */
  const [rtSessionId, setRtSessionId] = useState('');
  const noteScopeKey = page === 'roundtable' && rtSessionId
    ? `${scopeKey}:${rtSessionId}`
    : scopeKey;
  /**
   * ⚠️ v5.4.1 — THE STICKY NOTE IS PER SESSION ON THE ROUNDTABLE.
   *
   * `scopeKey` is per PAGE, which was right when a note was a scratchpad for a
   * tab. Sessions became a real object since, and every roundtable was sharing
   * one note — a finding written at one table turned up at the next one with no
   * indication it came from somewhere else.
   * Scoped the same way memory is. Chat, Code and the generative pages keep the
   * page-level note, which is still what they want.
   */

  /** v4.2: controls appear in both the composer and the rail on generative
   *  image and video pages only. Chat and code already have real rail panels
   *  and must not get a second copy of anything. */
  const dualControlPage = React.useMemo(() => ([
    'text-to-image', 'image-to-image', 'multi-image-edit',
    'text-to-video', 'image-to-video', 'video-continue', 'video-to-frame',
    'reference-to-video', 'video-composer', 'video-edit',
    'gpt-image', 'gpt-edit', 'gpt-video',
    'gemini-image', 'gemini-edit', 'gemini-video',
    'zai-image', 'zai-video', 'alibaba-image', 'alibaba-image-edit', 'alibaba-video',
  ].includes(page)), [page]);
  /** Label + hint for the current page, straight from the nav registry. */
  const pageMeta = React.useMemo(() => {
    for (const g of navFor(activeSpace)) {
      for (const it of g.items) {
        const hit = it.compareMode
          ? page === 'compare' && compareMode === it.compareMode
          : page === it.page;
        if (hit) return { label: it.label, hint: it.hint };
      }
    }
    return { label: PANEL_TITLES[page] ?? '', hint: undefined as string | undefined };
  }, [activeSpace, page, compareMode]);
  /** Per-space spend, shown in the rail where the space's context surrounds it. */
  const studioSpend = React.useMemo(() => {
    const money = (n: number) => formatCost(n);
    if (activeSpace === 'forge' || activeSpace === 'comfy') {
      return [{ label: 'Local renders', value: '', free: true,
        title: 'Local generation bills nothing — it costs GPU time and electricity' }];
    }
    /* ⚠️ v5.2.7.1 — A TABLE. This was an if-chain naming gpt, gemini and xai,
       then a fallback that rendered `money(0)` — so Claude and Kimi, which have
       had real session accumulators since 5.2.4, reported $0.00 forever, and
       Compare listed three of five. Not a missing feature: a fallback standing
       in for a lookup, which is the same shape as `onSelect`, `speaker` and the
       Kimi-gated tool path in this very build.
       Written as data so a sixth space cannot be forgotten — an unknown space
       still falls back, but the four it used to swallow are now named. */
    const chip: Record<string, { label: string; value: number }> = {
      xai: { label: 'xAI', value: sessionSpend },
      gpt: { label: 'GPT', value: gptSessionSpend },
      gemini: { label: 'Gemini', value: geminiSessionSpend },
      kimi: { label: 'Kimi', value: kimiSessionSpend },
      claude: { label: 'Claude', value: claudeSessionSpend },
      deepseek: { label: 'DeepSeek', value: deepseekSessionSpend },
      zai: { label: 'GLM', value: zaiSessionSpend },
      alibaba: { label: 'Qwen', value: alibabaSessionSpend },
    };
    const one = chip[activeSpace];
    if (one) return [{ label: one.label, value: money(one.value) }];
    /* Compare and the Roundtable seat every provider you hold a key for. */
    if ((activeSpace === 'compare' || activeSpace === 'roundtable')) {
      const seated = [
        chip.xai, chip.gpt, chip.gemini,
        ...(kimiKey ? [chip.kimi] : []),
        ...(claudeKey ? [chip.claude] : []),
        ...(deepseekKey ? [chip.deepseek] : []),
        ...(zaiKey ? [chip.zai] : []),
        ...(alibabaKey ? [chip.alibaba] : []),
      ];
      return seated.map(c => ({ label: c.label, value: money(c.value) }));
    }
    return [{ label: spaceConfig(activeSpace).label, value: money(0) }];
  }, [activeSpace, sessionSpend, gptSessionSpend, geminiSessionSpend,
    kimiSessionSpend, claudeSessionSpend, deepseekSessionSpend, zaiSessionSpend, alibabaSessionSpend,
    kimiKey, claudeKey, deepseekKey, zaiKey, alibabaKey]);
  /** Saved-prompt counts per tab, for the sidebar badges. */
  const promptCounts = React.useMemo(() => {
    const out: Record<string, number> = {};
    for (const pr of prompts) out[pr.mode as string] = (out[pr.mode as string] ?? 0) + 1;
    return out;
  }, [prompts]);

  /**
   * v4.3.2: executes an app tool the user has APPROVED. Called only from a
   * proposal card — there is no auto-run path. The returned string is handed
   * back to the model as the tool result, so it must describe the outcome in
   * plain language rather than returning raw data.
   *
   * generate_image deliberately routes the user to the generative page with the
   * prompt loaded rather than firing a generation from the chat tab. The image
   * pages own model choice, aspect handling, collection filing and cost display;
   * duplicating that here would be a second, worse generation path — and the
   * user still presses Generate, which keeps the "nothing spends without a
   * click" property intact end to end.
   */
  /**
   * v5.1.8 — `onImage` (E2). The caller passes a sink and receives every image
   * this tool produces, so the surface that ASKED for the picture can show it.
   * Optional: a caller that does not pass one behaves exactly as before, which
   * is why no existing call site changed.
   */
  /* v5.2.8.1 — writer is the mount's `by`, falling back to providerName(activeSpace)
     only for leftover callers that have not been threaded yet. */
  /* v5.3.2.1 — `askedBy` is the provider KEY of the model that asked, as opposed
     to `by`, which is its display name. Image routing needs the key, and needs
     the ASKER rather than the tab: see the routing block below. */
  const runAppTool = React.useMemo(() => makeRunAppTool({ activeSpace, addEntryFiled, apiKey, geminiKey, noteScopeKey, notes, openaiKey, patchNote, savePrompt, scopeKey, onSpend: addSpendFor }),
    [activeSpace, addEntryFiled, apiKey, geminiKey, noteScopeKey, notes, openaiKey, patchNote, savePrompt, scopeKey, addSpendFor]);
  // See `runAppToolRef` above: pointed at the live function now that it exists.
  runAppToolRef.current = runAppTool;
  /** Speakers Compare will use — four for chat, three where Kimi has no endpoint. */
  /* C2 (v5.1.2) — Claude joins the chat and roundtable seats. It is absent from
     the generate list because Anthropic has no image endpoint, which is the same
     reason Kimi is absent there. The multi-colour Ask all / Render button builds
     its stripe from THIS array via `compareSplit`, so the count follows the real
     responder list rather than a hardcoded four (C4: do not restyle away). */
  /* ⚠️ v5.1.3 — THE TAB ICON AND A REQUEST ARE DIFFERENT QUESTIONS.
     There used to be a `compareResponders` list here answering "who will answer
     THIS request", so it was mode-dependent — and the topbar painted the
     Compare tab from it. Off the Compare page that list collapsed to the three
     generate engines, which is why Kimi and Claude vanished from the icon
     whenever the tab was not active. One variable, two meanings, and the wrong
     meaning won three quarters of the time.
     It is DELETED rather than kept alongside this one: Compare computes its own
     engine list internally, so nothing else consumed it, and a dead variable
     with an explanation attached is still dead code.
     The icon asks who Compare REPRESENTS — the full roster, gated only by which
     keys exist, never by which tab is open. */
  const compareRoster = React.useMemo<Array<'xai' | 'gpt' | 'gemini' | 'kimi' | 'anthropic'>>(() => ([
    ...(apiKey ? ['xai' as const] : []),
    ...(openaiKey ? ['gpt' as const] : []),
    ...(geminiKey ? ['gemini' as const] : []),
    ...(kimiKey ? ['kimi' as const] : []),
    ...(claudeKey ? ['anthropic' as const] : []),
  ]), [apiKey, openaiKey, geminiKey, kimiKey, claudeKey]);
  /** Why a space cannot serve a request right now — shown, never hidden. */
  const spaceUnavailable = React.useMemo<Partial<Record<SpaceId, string>>>(() => ({
    ...(apiKey ? {} : { xai: 'no xAI key stored yet.' }),
    ...(openaiKey ? {} : { gpt: 'no OpenAI key stored yet.' }),
    ...(geminiKey ? {} : { gemini: 'no Gemini key stored yet.' }),
    ...(kimiKey ? {} : { kimi: 'no Moonshot key stored yet.' }),
    ...(claudeKey ? {} : { claude: 'no Anthropic key stored yet.' }),
    ...(providerSelectable(providerConnections.find(c => c.id === 'deepseek')).ok ? {} : { deepseek: providerSelectable(providerConnections.find(c => c.id === 'deepseek')).detail }),
    ...(providerSelectable(providerConnections.find(c => c.id === 'zai')).ok ? {} : { zai: providerSelectable(providerConnections.find(c => c.id === 'zai')).detail }),
    ...(providerSelectable(providerConnections.find(c => c.id === 'alibaba')).ok ? {} : { alibaba: providerSelectable(providerConnections.find(c => c.id === 'alibaba')).detail }),
    ...((apiKey || openaiKey || geminiKey || kimiKey || claudeKey)
      ? {}
      : { compare: 'connect at least one cloud responder first.' }),
    ...(forgeConnected ? {} : { forge: 'the Forge backend is not answering.' }),
    ...(comfyConnected ? {} : { comfy: 'the ComfyUI backend is not answering.' }),
  }), [apiKey, openaiKey, geminiKey, kimiKey, claudeKey, providerConnections, forgeConnected, comfyConnected]);

  /* ⚠️ v5.5.0.1 — THESE MOVED BACK ABOVE THE GATE, AND THE COMMENT BELOW SAYS
     WHY IT MATTERED THE FIRST TIME. Login returns early when there is no key,
     so every hook under that return runs only once a key exists. Safari has
     one, so first paint takes the studio path and runs them all — a fresh
     Chrome profile does NOT, so the render after login is longer than the
     render before it and React aborts the tree.
     It was fixed once and later work put more hooks underneath again, which is
     why Chrome would not boot at all. Nothing here is conditional; they simply
     have to be above the return. */
  /* v5.2.5 — attention bus. Re-rendering the topbar on every change is cheap;
     the alternative is each chip subscribing separately, which is eight
     subscriptions to say one thing. */
  /* v5.2.7 — give the accidental smoke-test file its proper name, once. Idempotent
     and conservative: it does nothing if Core_Memories.md already exists, because
     merging two histories is a decision rather than a migration. */
  /* v6.6.6.9 D8 — startup (effect, never render): migrate, then remove orphan provenance sidecars. */
  /* v6.8.7.2 D1/D9 — a request to open a Decision Lab lens/tab (e.g. "Model health is in the Decision Lab") or a Test Lab
     view from another page navigates there; the page takes the pending view when it shows. */
  const navigateRef = React.useRef(navigate); navigateRef.current = navigate;
  React.useEffect(() => subscribeLabView(() => navigateRef.current('hub-decision-lab')), []);
  React.useEffect(() => subscribeTestLabRequests(() => navigateRef.current('hub-test-lab')), []);
  React.useEffect(() => onModelReplied(r => recordProvenMessage(r.provider as IntakeReplyProvider, r.model)), []);   // D12: Proven after one real reply
  React.useEffect(() => { void migrateLegacyCore().then(() => cleanupOrphanProvenance()); }, []);
  /* v6.6.6.9 reissue I2 — repository freshness initializes INDEPENDENTLY at startup
     (status only: no source is read into any prompt), so stale code-derived memory
     is marked stale immediately. */
  React.useEffect(() => { void fetch('/launcher/repo/status').then(r => (r.ok ? r.json() : null)).then((st: { snapshot?: string } | null) => { if (st?.snapshot) noteRepositorySnapshot(st.snapshot); }).catch(() => {}); }, []);

  const [attention, setAttention] = React.useState(getAttention());
  React.useEffect(() => subscribeAttention(() => setAttention(getAttention())), []);
  /* Arriving in a space clears its claim — you are here, it has your attention.
     Anything still genuinely blocked will raise it again on the next tick. */
  React.useEffect(() => { clearAttention(activeSpace); }, [activeSpace]);

  const accountSurface = page === 'connections' || page === 'account' || ['gpt-account','gemini-account','claude-account','kimi-account','deepseek-account','zai-account','alibaba-account','compare-account','roundtable-account','projects-account'].includes(page);
  const showRail = page !== 'hub-decision-lab' && page !== 'about-locai' && page !== 'retired-local' && (accountSurface || page === 'hub-test-lab' || (spaceConfig(activeSpace).hasRail || page === 'kimi-chat'
    || page === 'gallery' || page === 'reference-builder' || page === 'roundtable'));
  // v3.8.1: the xAI welcome is an OVERLAY, and several routes render through it
  // rather than under it. That condition was duplicated in three places; the
  // sidebar's new Welcome item made a fourth, so it is now one constant. Note
  // 'projects' is in the pass-through list, which is why the Welcome button has
  // to move the page as well as raise the flag.
  // v4.2: the legacy xAI welcome overlay is gone — Studio's launcher replaces it.
  const xaiWelcomeVisible = false;
  // v4.8.4 B5 — `historyBlank` / `filteredHistory` / `handleSendPrompt` fed the
  // unreachable second HistoryPanel only. The live rail panel does its own
  // per-tab filtering (`entryOnTab(h, scopeKey)`), so nothing visible changes.

  // Shared props for all pages
  /* v5.2.5 — the composer drawer's list, scoped exactly the way the prompt
     library scopes its own: same `promptInScope`, same breadth control, so a
     prompt saved on this tab appears here and a prompt sent from another space
     appears when the breadth allows it. One scoping rule, two surfaces. */
  const tabPrompts = React.useMemo(
    () => prompts
      .filter(p => promptInScope(p.mode as string, scopeKey, promptBreadth))
      .map(p => ({ id: p.id, text: p.text, savedAt: p.savedAt })),
    [prompts, scopeKey, promptBreadth],
  );

  /**
   * v5.2.6 — every composer that can receive text, in one place.
   *
   * `null` means "this page has no composer of its own", which is a real answer
   * and the reason this returns a value rather than performing the write: the
   * generative pages genuinely do want `setInjectedPrompt`, and conflating
   * "unknown page" with "injected page" is what hid the bug.
   */
  const setInputFor = React.useCallback((p: string): ((t: string) => void) | null => {
    const table: Record<string, (t: string) => void> = {
      'chat': setChatInput,
      'code': setCodeInput,
      'gpt-chat': setGptChatInput,
      'gpt-code': setGptCodeInput,
      'kimi-chat': setKimiChatInput,
      'claude-chat': setClaudeChatInput,
      'claude-code': setClaudeCodeInput,
      'gemini-chat': setGeminiChatInput,
    };
    if (table[p]) return table[p];
    if (p.startsWith('forge-')) return setForgePromptSmart;
    if (p.startsWith('comfy-')) return setComfyPrompt;
    return null;
  }, [setChatInput, setCodeInput, setGptChatInput, setGptCodeInput, setKimiChatInput,
    setClaudeChatInput, setClaudeCodeInput, setGeminiChatInput, setForgePromptSmart,
    setComfyPrompt]);

  // v6.4.1 — there is no mandatory-provider gate. A fresh install enters the
  // Connections destination with every provider branch visible and locked.

  // v4.1.5 BUG FIX: this flag blanks the prompt shelf (`prompts={onWelcome ? []
  // : ...}`). In Studio it stayed true on the xAI space because nothing there
  // clears the legacy showWelcome, so every saved prompt vanished from the
  // drawer while the sidebar counts still showed them. Studio has its own
  // welcome state and must use it.
  const onWelcome = uiMode === 'studio' ? studioWelcome : (showWelcome && activeSpace === 'xai') || page === 'gpt-home' || page === 'gemini-home' || page === 'kimi-home';
  // v3.8.1: the third grid column is collapsed entirely in spaces that generate
  // nothing. Kimi's rail would be either empty or full of other providers' work,
  // and neither earns 272px on a space whose value is long context. Chat keeps
  // its config panel — that is a different component in the same slot.
  // v3.10.1: the conversation surfaces produce no generations, so a generations
  // rail beside them is 272px of nothing. Applies to the Roundtable and to
  // Compare's chat mode alike.
  // v4.6.1 — column reservation asks "is there a rail", not "is it a history
  // rail". Compare answers no to the second and yes to the first.
  // v4.8.3.1: compare chat settings live in StudioRail (portal) — rail must show.
  // v4.9 — the Gallery reaches every space's nav, and as of this build it owns
  // a rail of its own (maintenance, collections, backup). Pinning it to the
  // page rather than the space means it cannot be switched off by whichever
  // space you happened to walk in from.
  /* v5.2.2 — the Roundtable gets its rail back (earmark 4). It was excluded in
     v4.6.1 because the page had nothing to put there and an empty rail is worse
     than none; now it holds the per-seat parameters and the how-to-use panel.
     ⚠️ THE COLUMN IS ONLY RESERVED WHEN PINNED. `data-rail` reads
     `railPinned && showRail`, so by default the rail is an overlay and the
     roundtable keeps every pixel of width it had yesterday. Pinning it is an
     explicit choice to trade 272px for standing access — which is exactly the
     bargain every other space already offers. */

  const commonProps = {
    tabPrompts,
    onSavePrompt: savePrompt,
    onPromptConsumed: () => setInjectedPrompt(''),
    onSpend: onSpend,
    enqueueGeneration,
    queueCounts,
  };
  // Per-page prompt injection — only the active page receives the prompt to prevent bleed
  const promptFor = (p: Page) => page === p ? injectedPrompt : '';

  // v4.1.3: in Studio the prompt shelf moves out of the sidebar and into the
  // settings rail — it is a per-tab tool, not navigation, and parking it under
  // the nav left a column of dead space with the list clipped at the viewport.
  const promptShelf = (
        <PromptLibrary
          scopeFilter={uiMode === 'studio'
            ? (m) => promptInScope(m, scopeKey, promptBreadth)
            : undefined}
          scopeLabelFor={uiMode === 'studio' ? scopeLabel : undefined}
          scopeControls={uiMode === 'studio' ? (
            <div className="prompt-scope" role="group" aria-label="Which prompts to show">
              {([['page', 'This page'], ['space', 'This tab'], ['all', 'Everywhere']] as const).map(([id, label]) => (
                <button
                  key={id}
                  className={promptBreadth === id ? 'on' : ''}
                  aria-pressed={promptBreadth === id}
                  onClick={() => setPromptBreadth(id)}
                  title={id === 'page' ? 'Only prompts saved on this exact tab'
                    : id === 'space' ? `Every prompt saved anywhere in ${spaceConfig(activeSpace).label}`
                    : 'Every saved prompt, wherever it lives'}
                >{label}</button>
              ))}
            </div>
          ) : undefined}
          prompts={onWelcome ? [] : prompts.map(pr => (
            // v3.3.2 B4: prompts now save under their EXACT tab (comfy-txt2img,
            // forge-inpaint, …) and show only there. Legacy prompts saved under
            // the shared LOCAL_PROMPT_MODE before this build are surfaced on the
            // txt2img tab of their space so they are not lost — cross-tab reuse
            // is the job of the E1 send-to control, not of a shared shelf.
            (pr.mode as string) === LOCAL_PROMPT_MODE
              ? { ...pr, mode: (page.startsWith('forge-') ? 'forge-txt2img' : 'comfy-txt2img') as never }
              : pr
          ))}
          onRestore={(p) => {
            // A local-generation prompt carries its parameters; restore them all.
            // Forge and unComfy share the shelf but not the state shape, so the
            // snapshot goes to whichever page is actually open — a Forge recipe
            // opened on the unComfy page restores only what the two have in
            // common rather than writing nonsense into the other's fields.
            const onComfy = page.startsWith('comfy-');
            if (p.negativePrompt !== undefined) {
              if (onComfy) setComfyNegative(p.negativePrompt); else setForgeNegative(p.negativePrompt);
            }
            if (p.settings) {
              try {
                const raw = JSON.parse(p.settings) as Record<string, unknown>;
                if (onComfy) {
                  const s: Partial<ComfyUIState> = {};
                  for (const k of ['unet', 'unetIsGguf', 'clip', 'clipType', 'vae', 'sampler',
                    'scheduler', 'steps', 'width', 'height', 'seed', 'seedLocked', 'batchSize',
                    'denoise', 'guidance', 'loras'] as const) {
                    if (raw[k] !== undefined) (s as Record<string, unknown>)[k] = raw[k];
                  }
                  // Forge calls it cfgScale, ComfyUI calls it cfg — accept either
                  // so a recipe saved on one page is not useless on the other.
                  if (raw.cfg !== undefined) s.cfg = Number(raw.cfg);
                  else if (raw.cfgScale !== undefined) s.cfg = Number(raw.cfgScale);
                  patchComfy(s);
                } else {
                  const s = raw as Partial<ForgeUIState>;
                  if (raw.cfgScale === undefined && raw.cfg !== undefined) {
                    (s as { cfgScale?: number }).cfgScale = Number(raw.cfg);
                  }
                  patchForge(s);
                }
              } catch { /* older prompts have no settings blob */ }
            }
          }}
          /* ⚠️ v5.2.6 — WAS AN IF/ELSE CHAIN WITH A SILENT FALLBACK.
             It named chat, code, gpt-chat, gpt-code, forge and comfy, then sent
             everything else to `setInjectedPrompt` — which `ChatPage` does not
             read, because it owns `input`/`setInput`. So Use did nothing at all
             on claude-chat, claude-code, kimi-chat and gemini-chat: the exact
             tabs whose drawer had just been restored.
             This is the v3.8 fault verbatim, and the codebase already documents
             it: "nine of ten touchpoints were updated and the tenth silently
             defaulted." A tenth branch would only move the cliff, so the mapping
             is a TABLE — a page missing from it is missing visibly, and
             `setInputFor` returns null rather than pretending. */
          onSelect={(text, saved) => {
            if (saved?.target === 'negative') { setInjectedNegativePrompt(text); return; }
            const setter = setInputFor(page);
            if (setter) setter(text);
            else setInjectedPrompt(text);
          }}
          onDelete={deletePrompt}
          onUpdate={updatePrompt}
          onReorder={reorderPrompt}
          onSaveVersion={savePromptVersion}
          activeMode={scopeKey as never}
          onExport={() => exportPromptsForMode(scopeKey as never)}
          onImport={triggerImportPrompts}
          onSendToTab={(text, dest) => {
            // Cross-space destinations need the space switched, not just the page.
            const space = dest.startsWith('comfy-') ? 'comfy'
              : dest.startsWith('forge-') ? 'forge'
              : dest.startsWith('gpt-') ? 'gpt'
              : dest === 'compare' ? 'compare' : 'xai';
            if (space !== activeSpace) { runSpaceTransition(space, dest as Page); }
            else { navigate(dest as Page); }
            setInjectedPrompt(text);
          }}
          sendTargets={[
            { id: 'text-to-image', label: 'xAI · Text→Image' },
            { id: 'image-to-image', label: 'xAI · Image→Image' },
            { id: 'gpt-image', label: 'GPT · Image' },
            { id: 'gpt-edit', label: 'GPT · Edit' },
            { id: 'compare', label: 'Compare' },
            { id: 'forge-txt2img', label: 'Forge · Text→Image' },
            { id: 'forge-img2img', label: 'Forge · Image→Image' },
            { id: 'comfy-txt2img', label: 'unComfy · Text→Image' },
            { id: 'comfy-img2img', label: 'unComfy · Image→Image' },
            { id: 'comfy-inpaint', label: 'unComfy · Inpaint' },
          ].filter(t => t.id !== page)}
        />
  );

  return (
    <TipsSlotProvider activePage={page}>
    {/* v6.8.7.2 D11 — asks once per key before the first Gemini 4 Hydrogen message (free tier may use content). */}
    <GeminiTierNotice />
    {/* v5.3.1 — outermost of the slot providers so both the page header and
        every keep-alive page mount sit inside it. See components/TipsSlot.tsx. */}
    <ControlsSlotProvider slot={dualControlPage ? railControlsSlot : null} pageKey={`${page}:${compareMode}`}>
    <PromptDrawerProvider value={{
      count: promptCounts[scopeKey] ?? 0,
      shelf: uiMode === 'studio' ? promptShelf : null,
    }}>
    <CollectionProvider values={genCollections} onChange={setGenCollections} refreshKey={collRefresh}>
    <div
      className="app-shell"
      data-space={activeSpace}
      data-destination={activeDestination}
      // v4.5: the topbar honeycomb reads this. One inline value beats seven
      // CSS rules, and it comes from the same registry as the chips.
      style={{ ['--space-tint' as string]: SPACE_TINT[activeSpace] } as React.CSSProperties}
      data-ui={uiMode}
      // v4.1: in Studio the rail is an overlay unless pinned, so the grid must
      // NOT reserve 272px for it — that was the whole point of retiring the
      // history shelf. Pinned puts it back in the column exactly as before.
      data-rail={(() => {
        // v4.3.6: never reserve the grid column on Welcome/home pages — pin stays
        // an overlay there so the layout cannot be squished (Kimi home was the
        // first visible case; same trap exists on GPT/Gemini/xAI home).
        const onHome = studioWelcome
          || page === 'kimi-home' || page === 'gpt-home' || page === 'gemini-home'
         
          /* ⚠️ v5.2.4.1 — WAS `showWelcome && activeSpace === 'xai'`, WHICH IS
             NOT THE SAME QUESTION. `showWelcome` is a FLAG, not a fact about
             the screen: `switchSpace` sets it true for any entry into xAI
             without an explicit landing page (App.tsx ~1544), and the routes
             that clear it are the three that go through their own handlers.
             Arrive in xAI any other way — the space chip, a return from another
             provider — and the flag stays true while the overlay is nowhere in
             sight. `onHome` then forced `data-rail` to 'off' forever, so
             pinning stopped shifting the page IN THE xAI SPACE ONLY, and only
             after you had been somewhere else first. Exactly Ty's repro.

             `xaiWelcomeVisible` is the value that decides whether the overlay
             actually renders (used at the `<main>` className and at the mount
             itself). Asking THAT means the guard is answering the question it
             was written to ask: "is a welcome screen on this page right now".
             The v4.3.6 intent is unchanged — a real welcome page still refuses
             to reserve the column. */
          || (xaiWelcomeVisible && activeSpace === 'xai');
        if (onHome) return 'off';
        if (uiMode === 'studio') return (railPinned && showRail ? 'on' : 'off');
        return showRail ? 'on' : 'off';
      })()}
      data-welcome={studioWelcome ? 'on' : undefined}
      data-page={page}
      /* v6.8.2 Lane B — ONE workspace-shell contract (53-v682.css): app shell → main content → page mount →
         workspace root → scroll owner. Fill pages own their scroll panes; no per-page height selectors. */
      data-workspace={WORKSPACE_FILL_PAGES.has(page) ? 'fill' : undefined}
    >
      <header className="topbar">
        {uiMode === 'studio' ? (
          <StudioTopBar
            mark={<div className="topbar-logo" onClick={goHome} style={{ cursor: 'pointer' }} title="Home">
              <span className="logo-grok" style={spaceConfig(activeSpace).logo.nameColor ? { color: spaceConfig(activeSpace).logo.nameColor } : undefined}>{spaceConfig(activeSpace).logo.name}</span>
              {activeSpace !== 'comfy' && <span className="logo-studio">Studio</span>}
            </div>}
            version={APP_VERSION}
            onOpenReleases={() => { setStudioWelcome(false); navigate('releases'); }}
            activeDestination={activeDestination}
            activeProvider={topbarProvider}
            destinationProviders={destinationProviders}
            projectsResponderTint={projectsArm.id === 'xai' ? SPACE_TINT.xai : projectsArm.accent}
            onWelcome={studioWelcome}
            onGoWelcome={() => setStudioWelcome(true)}
            onSwitchDestination={(id) => { setStudioWelcome(false); switchGlobalDestination(id); }}
            gpuHolder={gpuHolder}
            // The ICON takes the roster; the Ask-all button inside Compare still
          // takes the responders, because that one really is per-request.
          compareResponders={compareRoster}
            attention={attention}
            quickAsk={<QuickAsk geminiKey={geminiKey} models={geminiModels.chat} onSpend={addGeminiSpend} />}
            ticketTrigger={<><NewModelsIndicator onOpen={openNewModels} /><TicketPill providers={intakeProviders} /></>}
          />
        ) : (<>
        <div className="space-tabs">
          {SPACE_ORDER.map(id => {
            const cfg = SPACES[id];
            const locked = (id === 'forge' || id === 'comfy') && localLockedOut(id);
            const holder = id === 'forge' ? 'unComfy' : 'Forge';
            /* v5.2.5 — a space that is waiting on you says so from the topbar.
               Ty missed two stalled turns because the only signal was on the
               page he was not looking at. The ripple stops the moment the space
               is opened, because arriving IS the acknowledgement. */
            const waiting = attention.find(a => a.space === id);
            return (
              <button
                key={id}
                data-tab={id}
                className={`space-tab ${activeSpace === id ? 'active' : ''}${waiting ? ' needs-you' : ''}`}
                onClick={() => switchSpace(id)}
                style={locked ? { opacity: 0.4 } : undefined}
                aria-label={waiting ? `${cfg.label} — ${waiting.note}` : undefined}
                title={locked
                  ? `Locked — ${holder} is holding the models. Unload them first.`
                  : waiting ? waiting.note : cfg.tabTitle}
              >
                {cfg.label}{locked ? ' 🔒' : ''}
                {waiting && <span className="needs-dot" aria-hidden />}
              </button>
            );
          })}
        </div>
        <div className="topbar-logo" onClick={goHome} style={{ cursor: 'pointer' }} title="Home">
          {(() => {
            // v3.8.1: logo comes from the registry, so a new space cannot end up
            // wearing another provider's wordmark.
            const lg = spaceConfig(activeSpace).logo;
            if (lg.parts) {
              return (
                <>
                  {lg.parts.map((pt, i) => pt.separator
                    ? <span key={i} className="logo-studio" style={{ opacity: 0.5, margin: '0 2px' }}>{pt.text}</span>
                    : <span key={i} className="logo-grok" style={pt.color ? { color: pt.color } : undefined}>{pt.text}</span>)}
                  <span className="logo-slash">/</span>
                </>
              );
            }
            return (
              <>
                <span className="logo-grok" style={lg.nameColor ? { color: lg.nameColor } : undefined}>{lg.name}</span>
                {activeSpace !== 'comfy' && <span className="logo-studio">Studio</span>}
                <span className="logo-slash">/</span>
                {lg.suffix && (
                  <span className="logo-aurora" style={lg.suffixColor ? { color: lg.suffixColor } : undefined}>{lg.suffix}</span>
                )}
              </>
            );
          })()}
          <span
            onClick={() => { setShowWelcome(false); navigate('releases'); }}
            title="View release notes"
            style={{ fontSize: 10, color: 'var(--text-dimmer)', marginLeft: 8, fontFamily: 'var(--font-mono)', cursor: 'pointer' }}
          >v{APP_VERSION}</span>
        </div>
        </>)}
        <div className="topbar-right">
          <div className="total-spend" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {(genQueue.length > 0 || queueFlash) && (
              <span style={{ position: 'relative' }}>
                <button
                  onClick={() => setQueueOpen(o => !o)}
                  title="Generation queue — click to view"
                  className={queueFlash ? 'queue-chip-fail' : ''}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 5,
                    background: queueFlash ? 'var(--red, #dc2626)' : 'var(--accent-bg, var(--bg3))',
                    border: 'none', borderRadius: 999,
                    padding: '3px 10px', cursor: 'pointer', fontSize: 11, fontWeight: 600,
                    color: queueFlash ? '#fff' : 'var(--accent-text, var(--text-dim))', fontFamily: 'var(--font-sans)',
                  }}
                >{queueFlash
                    ? '⚠ generation failed'
                    : `◌ ${genQueue.filter(j => j.status === 'running').length ? 'running' : 'queued'} · ${genQueue.length}`}</button>
                {queueOpen && (
                  <div style={{
                    position: 'absolute', top: 'calc(100% + 8px)', right: 0, zIndex: 120,
                    background: 'var(--bg2)', borderRadius: 12, minWidth: 260, maxWidth: 340,
                    boxShadow: '0 8px 32px rgba(0,0,0,0.25)', padding: 8,
                  }}>
                    {genQueue.map((j, i) => (
                      <div key={j.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', borderRadius: 8, fontSize: 11 }}>
                        <span style={{ flexShrink: 0, color: j.status === 'running' ? 'var(--accent-text)' : 'var(--text-dimmer)' }}>
                          {j.status === 'running' ? '◌' : `${i}.`}
                        </span>
                        <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-dim)' }}>
                          <strong style={{ fontWeight: 600 }}>{j.mode}</strong> · {j.label}
                        </span>
                        {j.status === 'pending' && (
                          <button onClick={() => removeQueued(j.id)} title="Remove from queue"
                            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-dimmer)', fontSize: 12, padding: '0 2px', lineHeight: 1 }}>✕</button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </span>
            )}
            <button
              onClick={() => {
                if (activeSpace === 'gpt') setGptSessionSpend(0);
                else if (activeSpace === 'gemini') setGeminiSessionSpend(0);
                else if (activeSpace === 'claude') setClaudeSessionSpend(0);
                else if (activeSpace === 'kimi') setKimiSessionSpend(0);
                else if (activeSpace === 'deepseek') setDeepseekSessionSpend(0);
                else if (activeSpace === 'zai') setZaiSessionSpend(0);
                else if (activeSpace === 'alibaba') setAlibabaSessionSpend(0);
                else if ((activeSpace === 'compare' || activeSpace === 'roundtable')) {
                  resetSpend(); setGptSessionSpend(0); setGeminiSessionSpend(0);
                  setClaudeSessionSpend(0); setKimiSessionSpend(0);
                  setDeepseekSessionSpend(0); setZaiSessionSpend(0); setAlibabaSessionSpend(0);
                  setKimiSpend(0);
                  try { localStorage.setItem(KIMI_SPEND_KEY, '0'); } catch { /* private mode */ }
                }
                else resetSpend();
              }}
              title="Reset session spend to $0.00"
              style={{
                background: 'none', border: 'none', cursor: 'pointer',
                color: 'var(--text-dimmer)', fontSize: 12, padding: '0 2px',
                fontFamily: 'var(--font-sans)', lineHeight: 1,
              }}
            >↺</button>
            {/* Each space keeps its own running total; Compare shows every
                eligible seat, including DeepSeek / GLM / Qwen. */}
            {(activeSpace === 'compare' || activeSpace === 'roundtable') ? (
              <span style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                <span title="xAI session spend">𝕏 <strong>{formatCost(sessionSpend)}</strong></span>
                <span style={{ color: 'var(--border)' }}>·</span>
                <span title="GPT session spend" style={{ color: PROVIDER_TINT.gpt }}>G <strong>{formatCost(gptSessionSpend)}</strong></span>
                <span style={{ color: 'var(--border)' }}>·</span>
                <span title="Gemini session spend" style={{ color: PROVIDER_TINT.gemini }}>✦ <strong>{formatCost(geminiSessionSpend)}</strong></span>
                {kimiKey && (
                  <>
                    <span style={{ color: 'var(--border)' }}>·</span>
                    <span title="Kimi session spend" style={{ color: PROVIDER_TINT.kimi }}>K <strong>{formatCost(kimiSessionSpend)}</strong></span>
                  </>
                )}
                {claudeKey && (
                  <>
                    <span style={{ color: 'var(--border)' }}>·</span>
                    <span title="Claude session spend" style={{ color: PROVIDER_TINT.anthropic }}>C <strong>{formatCost(claudeSessionSpend)}</strong></span>
                  </>
                )}
                {deepseekKey && (
                  <>
                    <span style={{ color: 'var(--border)' }}>·</span>
                    <span title="DeepSeek session spend" style={{ color: PROVIDER_TINT.deepseek }}>D <strong>{formatCost(deepseekSessionSpend)}</strong></span>
                  </>
                )}
                {zaiKey && (
                  <>
                    <span style={{ color: 'var(--border)' }}>·</span>
                    <span title="GLM session spend" style={{ color: PROVIDER_TINT.zai }}>Z <strong>{formatCost(zaiSessionSpend)}</strong></span>
                  </>
                )}
                {alibabaKey && (
                  <>
                    <span style={{ color: 'var(--border)' }}>·</span>
                    <span title="Qwen session spend" style={{ color: PROVIDER_TINT.alibaba }}>Q <strong>{formatCost(alibabaSessionSpend)}</strong></span>
                  </>
                )}
              </span>
            ) : (
              /* v5.1.1 — two fixes in one line. The figure fell through to
                 xAI's spend for any space it did not name, so the Claude tab
                 showed xAI's number; and the value was neutral-coloured while
                 every other spend readout carries its provider's tint. It now
                 names Claude and Kimi, and takes the space tint so the chrome
                 agrees with the space you are in. */
              <>Session: <strong style={{ color: SPACE_TINT[activeSpace] }}>{formatCost(
                activeSpace === 'gpt' ? gptSessionSpend
                : activeSpace === 'gemini' ? geminiSessionSpend
                : activeSpace === 'kimi' ? kimiSessionSpend
                : activeSpace === 'claude' ? claudeSessionSpend
                : activeSpace === 'deepseek' ? deepseekSessionSpend
                : activeSpace === 'zai' ? zaiSessionSpend
                : activeSpace === 'alibaba' ? alibabaSessionSpend
                : sessionSpend
              )}</strong></>
            )}
            <span style={{ color: 'var(--border)', fontSize: 14 }}>·</span>
            <span style={{ fontSize: 11, color: 'var(--text-dim)' }} title={lastExportAt ? `Full timestamp: ${new Date(lastExportAt).toLocaleString()}` : 'No exports yet — auto-exports every 10 generations'}>
              {/* v5.1.1 — was `--accent-text`, which is a STATE colour and
                  near-black in the light theme, so this read as plain bold text
                  in every space. The space tint is the atmosphere colour. */}
              Last export:&nbsp;<strong style={{ color: SPACE_TINT[activeSpace] }}>
                {formatExportTime(lastExportAt)}
              </strong>
            </span>
            <button
              onClick={handleManualExport}
              title="Export a JSON backup now (history + saved prompts)"
              style={{
                background: 'none', border: 'none', cursor: 'pointer',
                color: 'var(--text-dimmer)', fontSize: 12, padding: '0 2px', lineHeight: 1,
              }}
            >⬇</button>
            {/* v3.6: archive-backup staleness. The JSON export above covers settings
                and prompts; THIS one covers the library, and its loss is the only
                unrecoverable one — so it gets a visible clock of its own. */}
            <span style={{ color: 'var(--border)', fontSize: 14 }}>·</span>
            {/* v6.8.2 Lane A §4.4 — a navigation utility in the LocAI nav-pill grammar (not a square ghost button). */}<button className={`locai-pill about-utility${page==='about-locai'?' on':''}`} aria-label="About LocAI" aria-current={page==='about-locai'?'page':undefined} title="How LocAI Works" onClick={()=>navigate('about-locai')}>ⓘ <span>About LocAI</span></button>
            <button
              onClick={() => { setWantBackupPanel(true); navigate('gallery'); }}
              title={lastArchiveAt
                ? `Full archive backup taken ${new Date(lastArchiveAt).toLocaleString()} — anything older than ${ARCHIVE_STALE_DAYS} days is worth refreshing`
                : 'No full archive backup has ever been taken. The Gallery lives in this browser only.'}
              style={{
                background: archiveStale ? 'color-mix(in srgb, #f59e0b 16%, transparent)' : 'none',
                border: archiveStale ? '0.5px solid color-mix(in srgb, #f59e0b 42%, transparent)' : 'none',
                borderRadius: 999, cursor: 'pointer', lineHeight: 1,
                color: archiveStale ? '#b45309' : 'var(--text-dimmer)',
                fontSize: 11, padding: archiveStale ? '3px 9px' : '0 2px',
                fontWeight: archiveStale ? 600 : 400,
                display: 'flex', alignItems: 'center', gap: 5,
              }}
            >
              ⛨ {archiveStale
                ? (lastArchiveAt ? 'Archive backup out of date' : 'Archive never backed up')
                : 'Archive backed up'}
            </button>
          </div>
          <button className="btn btn-ghost btn-icon" onClick={handleLogout}>Log out</button>
        </div>
      </header>

      <aside className="sidebar scrollbar-thin">
        {/* v4.6.1 — sits beneath the nav items; .sidebar > *:not(.comb) is
            lifted above it in index.css. */}
          <StudioSidebar
            space={activeSpace}
            page={page}
            destination={activeDestination}
            providerConnected={providerConnected}
            compareMode={compareMode as NavCompareMode}
            onNavigate={(p, cm) => {
              setStudioWelcome(false);
              if (cm) setCompareMode(cm);
              navigate(p as Page);
            }}
            onProviderNavigate={(provider, p, cm) => {
              const providerSpace = spaceForProvider(provider);
              if (!providerConnected[provider] || !providerSpace) {
                setConnectionFocus(provider); navigate('connections'); return;
              }
              if (cm) setCompareMode(cm);
              runSpaceTransition(providerSpace, p as Page);
            }}
            onLockedProvider={(provider) => { setConnectionFocus(provider); navigate('connections'); }}
            onProviderSelect={(provider, pages) => {
              // §10 — restore this destination's remembered child under that
              // provider; its default only when nothing is remembered.
              const space = spaceForProvider(provider);
              if (!space) { setConnectionFocus(provider); navigate('connections'); return; }
              const target = resolveProviderTarget(destinationMemory, activeDestination, provider, pages);
              runSpaceTransition(space, (target ?? pages[0]) as Page | undefined);
            }}
            offline={{ forge: !forgeConnected, comfy: !comfyConnected }}
          />
        {/* v4.8.4 B5 — the 4.0.3 hand-rolled sidebar lived here as the `else` of
            `uiMode === 'studio' ? …`. `uiMode` has been the const 'studio' since
            v4.2, so the branch could not evaluate: 273 lines and 56 nav-item
            buttons that contradicted the standing rule that the sidebar is driven
            by nav.ts alone. StudioSidebar above is and always was the live one. */}

        {/* The prompt shelf lives in the composer drawer; nothing here now. */}
        <input ref={importPromptsInputRef} type="file" accept="application/json,.json" onChange={onImportPromptsFile} style={{ display: 'none' }} />
        {/* Always rendered so Gallery/welcome imports work regardless of overlay state */}
        <input ref={importHistoryInputRef} type="file" accept="application/json,.json" onChange={onImportHistoryFile} style={{ display: 'none' }} />
      </aside>

      {/* ── Main content: all pages always mounted, CSS toggles visibility ── */}
      {/* This preserves React state (form values, results) when switching tabs */}
      <main className={`main-content scrollbar-thin${accountSurface ? ' accounts-content' : ''}${xaiWelcomeVisible ? ' welcome-active' : ''}`} style={accountSurface?{display:'flex',flexDirection:'column',minHeight:0,overflow:'hidden'}:undefined}>
        {/* v5.1.7.2 — an INNER guard around the page area only.
            The root guard in main.tsx stops a blank page; this one keeps the
            top bar and sidebar alive when a single page throws, so you can
            navigate away from the broken surface instead of losing the app.
            v5.1.9 — `resetKey` clears a previous page's error WITHOUT remounting
            keep-alive children. `key={page}` was the thing that wiped drafts. */}
        <CrashGuard resetKey={page} where={`Page: ${page}`}>
      {/* v6.8.2 Lane A — Decision Lab, Test Lab and About use the canonical page header like every other page. */}
      {uiMode === 'studio' && !studioWelcome && page !== 'retired-local' && pageMeta.label && (
        <StudioPageHeader
          space={`${spaceConfig(activeSpace).label} · ${page === 'compare' ? 'Side by side' : 'Studio'}`}
          page={pageMeta.label}
          surfaceKey={page}
          hint={pageMeta.hint}
        />
      )}
      {uiMode !== 'studio' && isConversationSurface(page) && <div className="studio-pagehead"><ConversationHeader key={page} surfaceKey={page} fallback={pageMeta.label}/></div>}
      {qualificationRouteError&&qualificationRequested&&<div className="research-route-notice" role="alert"><ResearchTargetPill draft={{packet:qualificationRequested.packet,originalBrief:packetBrief(qualificationRequested.packet)}}/><span>{qualificationRouteError}</span><button type="button" onClick={()=>routeQualificationPacket(qualificationRequested.surface,qualificationRequested.packet)}>Retry research handoff</button></div>}
      {interactLinks[page] && (() => {
        const link = interactLinks[page];
        const entry = interactTable[link.space];
        const replies = (entry?.messages ?? []).slice(link.sinceIndex ?? 0).filter(m => m.role === 'assistant' && m.content.trim());
        const last = replies[replies.length - 1];
        return (
          <HandoffBanner linked={link} pendingText={link.pending}
            onReplace={() => { if (link.pending) entry?.setInput(link.pending); setInteractLinks(prev => ({ ...prev, [page]: { ...link, pending: null } })); }}
            onAppend={() => { if (link.pending) entry?.setInput(`${entry.input}\n\n${link.pending}`); setInteractLinks(prev => ({ ...prev, [page]: { ...link, pending: null } })); }}
            onDismissPending={() => setInteractLinks(prev => ({ ...prev, [page]: { ...link, pending: null } }))}
            latestReply={last ? { raw: last.content, provider: link.space, model: entry?.model } : null}
            onAttach={() => last ? attachReplyAsDiagnosis({ ticketIds: link.ticketIds, raw: last.content, surface: 'interact', surfaceId: page, provider: link.space, model: entry?.model, dossier: link.dossier, independent: link.independent }) : 0}
            onUnlink={() => setInteractLinks(prev => { const next = { ...prev }; if (link.pending) next[page] = { ...link, ticketIds: [] }; else delete next[page]; return next; })}
          />
        );
      })()}
      {uiMode === 'studio' && studioWelcome && (
        <WelcomeLauncher
          onOpenAbout={()=>navigate('about-locai')}
          // §12 — the landing routes through the app's own destination switcher,
          // so Welcome cannot disagree with the top bar about where a door goes.
          onOpenDestination={(id) => { setStudioWelcome(false); switchGlobalDestination(id); }}
          gpuHolder={gpuHolder}
          // navigate() clears the welcome flags itself and scrolls the new page
          // to the top, so this is one call, not two pieces of state to keep
          // in agreement.
          onExit={() => navigate(defaultPageFor(activeSpace))}
          onOpenGallery={() => navigate('gallery')}
          unavailable={spaceUnavailable}
          // v4.3.9 — reads the ARCHIVE, not the working set.
          //
          // WelcomeLauncher's own comment claimed it drew "from the WHOLE
          // archive". It did not: `history` is capped at MAX_HISTORY = 50 in
          // useStorage.ts, and the launcher then filters out every video mode.
          // With eight stills among the last fifty generations, the strip could
          // only ever show eight cards no matter what SHOWN was set to.
          // `archiveRecents` reads meta: from IndexedDB, the same permanent
          // index the Gallery uses, so the strip finally means what it says.
          recents={archiveRecents}
          onOpenRecent={(id) => {
            // v4.8.3: thumbnail click → Gallery focused on this entry.
            setStudioWelcome(false);
            setGalleryFocusId(id);
            navigate('gallery');
          }}
          onRedoRecent={(id) => {
            // Redo → load meta if needed, restore recipe into originating tab.
            void (async () => {
              let entry: HistoryEntry | undefined = history.find(h => h.id === id);
              if (!entry) {
                try {
                  const raw = await idbGet(`meta:${id}`);
                  if (typeof raw === 'string' && raw) {
                    const m = JSON.parse(raw) as Record<string, unknown>;
                    entry = {
                      id: String(m.id ?? id),
                      provider: m.provider as string | undefined,
                      mode: (m.mode as HistoryEntry['mode']) || 'text-to-image',
                      prompt: String(m.prompt ?? ''),
                      inputImageUrl: String(m.inputImageUrl ?? ''),
                      inputImageUrls: m.inputImageUrls as string[] | undefined,
                      inputVideoUrl: m.inputVideoUrl as string | undefined,
                      outputUrl: String(m.outputUrl ?? ''),
                      thumbnailUrl: m.thumbnailUrl as string | undefined,
                      model: m.model as string | undefined,
                      timestamp: Number(m.timestamp ?? Date.now()),
                      estimatedCost: Number(m.estimatedCost ?? 0),
                      negativePrompt: m.negativePrompt as string | undefined,
                      settings: m.settings as string | undefined,
                      aspectRatio: m.aspectRatio as string | undefined,
                      resolution: m.resolution as string | undefined,
                      duration: m.duration as number | undefined,
                      collections: m.collections as string[] | undefined,
                    };
                  }
                } catch { /* corrupt meta */ }
              }
              if (!entry) return;
              setStudioWelcome(false);
              const prov = String(entry.provider ?? '').toLowerCase();
              if (prov.includes('gpt') || prov === 'openai') void handleRedoGpt(entry);
              else void handleRedo(entry);
            })();
          }}
          onLaunch={(space, target, cm, text) => {
            setStudioWelcome(false);
            if (space !== activeSpace) switchSpace(space);
            if (cm) setCompareMode(cm);
            navigate(target as Page);
            // Hand the prompt over through the same injection path the prompt
            // library already uses, so every page consumes it the way it
            // already knows how.
            if (text) {
              if (target === 'chat') setChatInput(text);
              else if (target === 'code') setCodeInput(text);
              else if (target === 'gpt-chat') setGptChatInput(text);
              else if (target === 'gpt-code') setGptCodeInput(text);
              else if (target.startsWith('forge-')) setForgePromptSmart(text);
              else if (target.startsWith('comfy-')) setComfyPrompt(text);
              else setInjectedPrompt(text);
            }
          }}
        />
      )}
      {pagesUnlocked && (
      <div style={{ display: studioWelcome ? 'none' : 'contents' }}>
        <KeepAlive show={page === 'connections'} where="connections" fill>
          <ConnectionsPage
            connections={providerConnections}
            focus={connectionFocus}
            onFocusConsumed={() => setConnectionFocus(null)}
            onConnect={connectProvider}
            onDisconnect={disconnectProvider}
            globalWidgets={[
              {id:'global-spend',title:'Global provider spend',defaultSpan:12,node:(<SpendLedger
              title="Spend — every provider"
              subtitle="Session figures reset when the app restarts. All-time is this browser’s recorded tally; unresolved costs remain partial. This is not an invoice."
              session={[
                { label: 'xAI', value: sessionSpend, tint: '#5E6AD2' },
                { label: 'GPT', value: gptSessionSpend, tint: '#0e9384' },
                { label: 'Gemini', value: geminiSessionSpend, tint: '#3b82f6' },
                { label: 'Kimi', value: kimiSessionSpend, tint: PROVIDER_TINT.kimi },
                { label: 'Claude', value: claudeSessionSpend, tint: '#d97757' },{label:'DeepSeek',value:deepseekSessionSpend,tint:'#4d6bfe'},{label:'Z.ai',value:zaiSessionSpend,tint:'#6370ed'},{label:'Alibaba',value:alibabaSessionSpend,tint:'#ff6a00'},
              ]}
              allTime={[
                { label: 'xAI', value: xaiSpendTotal, tint: '#5E6AD2', onSet: v => setLifetimeSpend('xai', v) },
                { label: 'GPT', value: gptSpendTotal, tint: '#0e9384', onSet: v => setLifetimeSpend('gpt', v) },
                { label: 'Gemini', value: geminiSpendTotal, tint: '#3b82f6', onSet: v => setLifetimeSpend('gemini', v) },
                { label: 'Kimi', value: kimiSpend, tint: PROVIDER_TINT.kimi, onSet: v => setLifetimeSpend('kimi', v) },
                { label: 'Claude', value: claudeSpend, tint: '#d97757', onSet: v => setLifetimeSpend('claude', v) },
                ...(['deepseek','zai','alibaba'] as const).map(provider=>({label:PROVIDER_CONNECTIONS.find(d=>d.id===provider)!.name,value:accountLedger.filter(r=>r.provider===provider).reduce((sum,r)=>sum+r.usd,0),tint:PROVIDER_TINT[provider]})),
              ]}
              footnote={`Session total ${formatCost(sessionSpend + gptSessionSpend + geminiSessionSpend + kimiSessionSpend + claudeSessionSpend + deepseekSessionSpend + zaiSessionSpend + alibabaSessionSpend)}. Forge and unComfy cost GPU time, not money, and are not counted.`}
            />)},
              repoWidget(),
              {id:'system-prompts',title:'Core System Prompts',defaultSpan:12,node:<SystemPromptCard provider="all" label="all providers"/>},
              {id:'memory',title:'Memory',defaultSpan:12,node:<MemoryManager/>},
              {id:'memory-test',title:'Memory Self-Test',defaultSpan:6,node:<MemorySelfTest/>},
              {id:'semantic',title:'Semantic Search',defaultSpan:6,node:<EmbeddingSettings hasOpenAiKey={!!openaiKey} openaiKey={openaiKey}/>},
              {id:'diagnostics',title:'App Diagnostics',defaultSpan:12,node:<DiagnosticsPanel includeOperatorWidgets={false}/>},
              {id:'archive-maintenance',title:'Archive Maintenance',defaultSpan:6,node:<ArchiveMaintenance/>},
              {id:'sweep',title:'Model Sweep',defaultSpan:12,node:<ModelSweepPanel openaiKey={openaiKey}/>}
            ]}
          />
        </KeepAlive>
        <KeepAlive show={page === 'compare-account' || page === 'roundtable-account'} where="compare-account" fill>
          <CompareAccountPage
            onSetLife={setLifetimeSpend}
            xai={sessionSpend}
            gpt={gptSessionSpend}
            gemini={geminiSessionSpend}
            kimi={kimiSessionSpend}
            claude={claudeSessionSpend}
            xaiLife={xaiSpendTotal}
            gptLife={gptSpendTotal}
            geminiLife={geminiSpendTotal}
            kimiLife={kimiSpend}
            claudeLife={claudeSpend}
            apiKey={apiKey}
            openaiKey={openaiKey}
          />
        </KeepAlive>
        <KeepAlive show={page === 'releases'} where="releases">
          <Suspense fallback={<div style={{ padding: 24, color: 'var(--text-dim)', fontSize: 12 }}>Loading release notes…</div>}>
            <ReleasesPage />
          </Suspense>
        </KeepAlive>
        <KeepAlive show={page === 'files'} where="files">
          <FilesPage apiKey={apiKey} />
        </KeepAlive>
        {/* v4.0 Phase 0: keep-alive for Kimi + GPT chat */}
        <KeepAlive show={page === 'kimi-chat'} where='kimi-chat'>
          <ConversationRail surfaceKey="kimi-chat" />
          <ChatPage qualificationInsertion={qualificationInsertion?.surface==='interact'?qualificationInsertion:null} onQualificationInserted={error=>qualificationInsertion?.resolve(error)} sessionKey="kimi-chat" scopeKey={kimiChatScope} provider="kimi"
            mcpServers={mcpForRequest(page.startsWith('gpt') ? 'openai' : page.startsWith('kimi') ? 'kimi' : 'xai', mcpServers)}
            injectedImage={chatInjectImage?.page === page ? chatInjectImage.uri : undefined}
            onInjectedImageConsumed={() => setChatInjectImage(null)}
            savedPrompts={systemPrompts}
            onGenerated={entry => addEntryFiled({ ...entry, originSurface: entry.originSurface || 'kimi-chat' })}
            apiKey={kimiKey}
            apiBase={KIMI_API_BASE}
            /* ⚠️ v5.2.7.5 — THIS ONE LINE IS WHY KIMI COULD NOT USE MEMORY.
               Every other ChatPage mount passes it; this one never did. Without
               it `onClientTool` is undefined, `offerClientTools` is false, and
               `body.tools` is never attached — so Kimi was told nothing and
               said so, truthfully, for three builds while we treated her as the
               unreliable narrator. The diagnostic row read "4 declared, handler
               MISSING", which is exactly this.
               Guarded now by a smoke check (utils/smokeTest.ts): the fourth
               "one mount forgot" bug in this project deserves a fence. */
            onRunAppTool={runAppTool}
            providerLabel="Kimi"
            costPer1M={rateOrNull('kimi', kimiChatConfig.model)}
            modelCatalog={kimiCatalog as never}
            config={kimiChatConfig}
            messages={kimiChatMessages}
            setMessages={setKimiChatMessages}
            onSpend={addKimiSpend}
            onSavePrompt={(text) => savePrompt(text, 'kimi-chat' as never)}
            input={kimiChatInput}
            setInput={setKimiChatInput}
            introTips={
              <GptTips
                title="Tips for Kimi chat"
                items={[
                  <>Kimi is built for <strong>long jobs</strong>. K3 reads a million tokens, so paste the whole file, the whole transcript, the whole stack trace rather than an excerpt.</>,
                  <>It <strong>always reasons</strong> — there is no off switch. Use the effort control in the sidebar: Low when you want it back quickly, Max when you want it right.</>,
                  <>Expect it to be <strong>slower than Grok or GPT</strong>. First tokens can take a while; that is the model thinking, not a stall.</>,
                  <>Kimi reads images and video but <strong>cannot draw them</strong> — that is why this space has no Generate tabs.</>,
                ]}
              />
            }
          />
        </KeepAlive>
        <KeepAlive show={page === 'gpt-chat'} where='gpt-chat'>
          {/* v6.6.5 §16/§17 — sibling conversations for this surface only.
              Compact, inside Interact, and no global nav was touched. */}
          <ConversationRail surfaceKey="gpt-chat" />
          <ChatPage qualificationInsertion={qualificationInsertion?.surface==='interact'?qualificationInsertion:null} onQualificationInserted={error=>qualificationInsertion?.resolve(error)} sessionKey="gpt-chat" scopeKey={gptChatScope} provider="gpt"
            mcpServers={mcpForRequest(page.startsWith('gpt') ? 'openai' : page.startsWith('kimi') ? 'kimi' : 'xai', mcpServers)}
            injectedImage={chatInjectImage?.page === page ? chatInjectImage.uri : undefined}
            onInjectedImageConsumed={() => setChatInjectImage(null)}
            savedPrompts={systemPrompts}
            onGenerated={entry => addEntryFiled({ ...entry, originSurface: entry.originSurface || 'gpt-chat' })}
            apiKey={openaiKey}
            apiBase="/openai"
            costPer1M={rateOrNull('gpt', gptChatConfig.model)}
            modelCatalog={gptChatCatalog as never}
            config={gptChatConfig}
            messages={gptChatMessages}
            setMessages={setGptChatMessages}
            onSpend={addGptSpend}
            onSavePrompt={(text) => savePrompt(text, 'gpt-chat' as never)}
            onRunAppTool={runAppTool}
            providerLabel="GPT"
            input={gptChatInput}
            setInput={setGptChatInput}
            introTips={
              <GptTips
                title="Tips for GPT chat"
                items={[
                  <>Models sort cheap-to-strong in the right panel: <strong>Luna</strong> for quick stuff, <strong>Terra</strong> for daily work, <strong>Sol</strong> for hard problems. Prices shown are per million tokens.</>,
                  <>Every reply shows its real token usage and cost underneath — and the counter in the footer prices your draft as you type.</>,
                  <>Long conversations re-send their whole history each turn, so costs climb. Starting a fresh conversation resets the meter.</>,
                  <>Reasoning effort (right panel) trades speed and cost for depth — high effort bills hidden thinking tokens as output.</>,
                ]}
              />
            }
          />
        </KeepAlive>
        {/* v2.9.7: GPT generate tabs stay MOUNTED (display toggle) exactly like the
            xAI ones — conditional rendering was destroying in-flight Sora renders
            and image jobs the moment you navigated away. */}
        <KeepAlive show={page === 'gpt-image'} where='gpt-image' asFlex>
          <GptImagePage
            variant="generate"
            apiKey={openaiKey}
            models={gptModels.image}
            onGenerated={entry => addEntryFiled({ ...entry, originSurface: entry.originSurface || 'gpt-image' })}
            onSpend={(usd,meta?:CreativeSpendMeta)=>{if(meta?.creative)void creativeSink.report('gpt',usd,meta,delta=>addGptSpend(delta,{ledger:false})).catch(error=>console.error('Creative receipt projection failed',error));else addGptSpend(usd);}}
            enqueueGeneration={enqueueGeneration}
            queueCounts={queueCounts}
            injectedPrompt={page === 'gpt-image' ? injectedPrompt : ''}
            onPromptConsumed={() => setInjectedPrompt('')}
            onSavePrompt={(text) => savePrompt(text, 'gpt-image' as never)}
          />
        </KeepAlive>
        <KeepAlive show={page === 'gpt-edit'} where='gpt-edit' asFlex>
          <GptImagePage
            variant="edit"
            apiKey={openaiKey}
            models={gptModels.image}
            onGenerated={entry => addEntryFiled({ ...entry, originSurface: entry.originSurface || 'gpt-edit' })}
            onSpend={(usd,meta?:CreativeSpendMeta)=>{if(meta?.creative)void creativeSink.report('gpt',usd,meta,delta=>addGptSpend(delta,{ledger:false})).catch(error=>console.error('Creative receipt projection failed',error));else addGptSpend(usd);}}
            enqueueGeneration={enqueueGeneration}
            queueCounts={queueCounts}
            injectedPrompt={page === 'gpt-edit' ? injectedPrompt : ''}
            onPromptConsumed={() => setInjectedPrompt('')}
            injectedImageUri={page === 'gpt-edit' ? injectedImageUri : ''}
            onImageConsumed={() => setInjectedImageUri('')}
            onSavePrompt={(text) => savePrompt(text, 'gpt-edit' as never)}
          />
        </KeepAlive>
        <KeepAlive show={page === 'gpt-video'} where='gpt-video' asFlex>
          <GptVideoPage
            apiKey={openaiKey}
            onGenerated={entry => addEntryFiled({ ...entry, originSurface: entry.originSurface || 'gpt-video' })}
            onSpend={(usd,meta?:CreativeSpendMeta)=>{if(meta?.creative)void creativeSink.report('gpt',usd,meta,delta=>addGptSpend(delta,{ledger:false})).catch(error=>console.error('Creative receipt projection failed',error));else addGptSpend(usd);}}
            enqueueGeneration={enqueueGeneration}
            queueCounts={queueCounts}
            injectedPrompt={page === 'gpt-video' ? injectedPrompt : ''}
            onPromptConsumed={() => setInjectedPrompt('')}
            injectedImageUri={page === 'gpt-video' ? injectedImageUri : ''}
            onImageConsumed={() => setInjectedImageUri('')}
            onSavePrompt={(text) => savePrompt(text, 'gpt-video' as never)}
          />
        </KeepAlive>
        {(['forge-txt2img', 'forge-img2img', 'forge-inpaint'] as Page[]).map(p => (
          <KeepAlive key={p} show={page === p} where={p} asFlex>
            <ForgeImagePage
              variant={p === 'forge-inpaint' ? 'inpaint' : p === 'forge-img2img' ? 'img2img' : 'txt2img'}
              state={forgeState}
              catalog={forgeCatalog}
              connected={forgeConnected}
              prompt={forgePrompt}
              setPrompt={setForgePromptSmart}
              negative={forgeNegative}
              setNegative={setForgeNegative}
              onStateChange={patchForge}
              onGenerated={entry=>addEntryFiled({...entry,originSurface:p})}
              onSavePrompt={(text, extras) => savePrompt(text, p as never, undefined, extras)}
              enqueueGeneration={enqueueGeneration}
              queueCounts={queueCounts}
              injectedPrompt={page === p ? injectedPrompt : ''}
              onPromptConsumed={() => setInjectedPrompt('')}
              injectedImageUri={page === p ? injectedImageUri : ''}
              onImageConsumed={() => setInjectedImageUri('')}
              onOpenBackend={() => navigate('forge-backend')}
            />
          </KeepAlive>
        ))}
        {/* Seed lab tabs stay mounted too — a twelve-cell grid is a ten-minute
            run, and conditional rendering would abandon it the moment you
            glanced at the Gallery. */}
        <KeepAlive show={page === 'forge-seedlab'} where='forge-seedlab' asFlex>
          <ForgeSeedLabPage
            state={forgeState}
            catalog={forgeCatalog}
            connected={forgeConnected}
            prompt={forgePrompt}
            setPrompt={setForgePromptSmart}
            negative={forgeNegative}
            setNegative={setForgeNegative}
            onStateChange={patchForge}
            onGenerated={entry => addEntryFiled({ ...entry, originSurface: entry.originSurface || 'forge-seedlab' })}
            onOpenBackend={() => navigate('forge-backend')}
          />
        </KeepAlive>
        <KeepAlive show={page === 'comfy-seedlab'} where='comfy-seedlab' asFlex>
          <ComfySeedLabPage
            state={comfyState}
            catalog={comfyCatalog}
            connected={comfyConnected}
            prompt={comfyPrompt}
            setPrompt={setComfyPrompt}
            negative={comfyNegative}
            setNegative={setComfyNegative}
            onStateChange={patchComfy}
            onGenerated={entry => addEntryFiled({ ...entry, originSurface: entry.originSurface || 'comfy-seedlab' })}
            onOpenBackend={() => navigate('comfy-backend')}
          />
        </KeepAlive>

        {/* Persistent mounts, same as every other generate tab: display:none
            rather than conditional rendering, so a ComfyUI job that takes two
            minutes survives you navigating away and back. */}
        {(['comfy-txt2img', 'comfy-img2img', 'comfy-inpaint'] as Page[]).map(p => (
          <KeepAlive key={p} show={page === p} where={p} asFlex>
            <ComfyImagePage
              variant={p === 'comfy-inpaint' ? 'inpaint' : p === 'comfy-img2img' ? 'img2img' : 'txt2img'}
              state={comfyState}
              catalog={comfyCatalog}
              connected={comfyConnected}
              prompt={comfyPrompt}
              setPrompt={setComfyPrompt}
              negative={comfyNegative}
              setNegative={setComfyNegative}
              onStateChange={patchComfy}
              onGenerated={entry=>addEntryFiled({...entry,originSurface:p})}
              onSavePrompt={(text, extras) => savePrompt(text, p as never, undefined, extras)}
              enqueueGeneration={enqueueGeneration}
              queueCounts={queueCounts}
              injectedPrompt={page === p ? injectedPrompt : ''}
              onPromptConsumed={() => setInjectedPrompt('')}
              injectedImageUri={page === p ? injectedImageUri : ''}
              onImageConsumed={() => setInjectedImageUri('')}
              onOpenBackend={() => navigate('comfy-backend')}
              forgeBusy={forgeConnected}
              onOpenForge={() => runSpaceTransition('forge', 'forge-backend')}
            />
          </KeepAlive>
        ))}
        {(page === 'comfy-backend' || page === 'forge-backend') && (() => {
          const holder = activeLocal;
          const other = holder === 'comfy' ? 'forge' : 'comfy';
          const holderName = holder === 'comfy' ? 'unComfy' : 'Forge';
          const otherName = other === 'comfy' ? 'unComfy' : 'Forge';
          const holderLive = holder === 'comfy' ? comfyConnected : forgeConnected;
          const onThisHoldersPage = (page === 'comfy-backend') === (holder === 'comfy');
          if (!onThisHoldersPage) return null;
          return (
            <div className="card" style={{ borderLeft: '3px solid var(--accent)' }}>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
                {holderName} currently owns the GPU
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.65, marginBottom: 10 }}>
                Only one local backend runs at a time — two models in the same pool of
                unified memory ends with one of them killed mid-render. {otherName} is greyed
                out until {holderName} gives the memory back.
                {!holderLive && <> Nothing is loaded right now, so you can switch freely.</>}
              </div>
              <button className="btn btn-primary" style={{ fontSize: 12 }}
                onClick={() => { void releaseAndClaim(other).then(() => runSpaceTransition(other)); }}>
                ⏏ Unload {holderName} and switch to {otherName} →
              </button>
            </div>
          );
        })()}
        <KeepAlive show={page === 'comfy-sandbox'} where='comfy-sandbox'>
          <ComfySandboxPage state={comfyState} catalog={comfyCatalog} connected={comfyConnected} />
        </KeepAlive>
        <KeepAlive show={page === 'comfy-backend'} where='comfy-backend'>
          <ComfyBackendPage
            connected={comfyConnected}
            checking={comfyChecking}
            catalog={comfyCatalog}
            state={comfyState}
            onCheck={() => void checkComfy()}
            onRefresh={() => void refreshComfy()}
            refreshing={comfyRefreshing}
            forgeConnected={forgeConnected}
            onUnloadForge={() => { void fetch('/forge/sdapi/v1/unload-checkpoint', { method: 'POST' }).catch(() => null); }}
          />
        </KeepAlive>
        <KeepAlive show={page === 'forge-backend'} where='forge-backend'>
          <ForgeBackendPage
            connected={forgeConnected}
            checking={forgeChecking}
            catalog={forgeCatalog}
            onCheck={() => void checkForge()}
            onRefresh={() => void refreshForge()}
            refreshing={forgeRefreshing}
            checkpoint={forgeState.checkpoint}
            modules={forgeState.modules}
          />
        </KeepAlive>
        <KeepAlive show={page === 'compare' && (compareMode === 't2v' || compareMode === 'i2v')} where="compare-video">
          <CompareVideoPage
            settingsRailEl={projectSettingsRailEl}
            active={page === 'compare' && (compareMode === 't2v' || compareMode === 'i2v')}
            mode={compareMode === 'i2v' ? 'i2v' : 't2v'}
            hasKey={{ xai: !!apiKey, gpt: !!openaiKey, gemini: !!geminiKey }}
            runVideo={runCompareVideo}
            onGenerated={entry => addEntryFiled({ ...entry, originSurface: entry.originSurface || 'compare-video' })}
            onSavePrompt={(text) => savePrompt(text, `compare-${compareMode}` as never)}
            onSpend={(usd, provider) => addSpendFor(provider, usd)}
          />
        </KeepAlive>

        <KeepAlive show={page === 'compare' && compareMode !== 't2v' && compareMode !== 'i2v'} where="compare">
          <ComparePage
            onRunAppTool={runAppTool}
            apiKey={apiKey}
            openaiKey={openaiKey}
            geminiKey={geminiKey}
            onGenerated={entry => addEntryFiled({ ...entry, originSurface: entry.originSurface || 'compare' })}
            onSavePrompt={(text) => savePrompt(text, `compare-${compareMode}` as never)}
            mode={compareMode === 't2v' || compareMode === 'i2v' ? 't2i' : compareMode}
            onModeChange={setCompareMode}
            // v4.8.4 B2 — this page stays MOUNTED behind the video tabs, and a
            // mounted portal still writes to the shared rail host. Without this
            // gate the hidden image-compare settings won the node and Text →
            // Video offered you Imagine Image 2.0 at 1024x1024.
            active={page === 'compare' && compareMode !== 't2v' && compareMode !== 'i2v'}
            gptChatModels={gptModels.chat}
            geminiChatModels={geminiModels.chat.length ? geminiModels.chat : FALLBACK_CHAT}
            kimiKey={kimiKey}
            kimiModels={kimiModels.map(m => ({ id: m.id, label: m.label }))}
            claudeKey={claudeKey}
            claudeChatModels={claudeModels.map(m => ({ id: m.id, label: m.label }))}
            settingsRailEl={projectSettingsRailEl}
            onSpend={(amount, provider) => addSpendFor(provider, amount)}
            injectedPrompt={page === 'compare' ? injectedPrompt : ''}
            onPromptConsumed={() => setInjectedPrompt('')}
            mcpServers={mcpServers}
            onMcpChange={setMcpServers}
          />
        </KeepAlive>
        <KeepAlive show={page === 'gpt-code'} where='gpt-code'>
          <ConversationRail surfaceKey="gpt-code" showMode={false} />
          <ChatPage qualificationInsertion={qualificationInsertion?.surface==='interact'?qualificationInsertion:null} onQualificationInserted={error=>qualificationInsertion?.resolve(error)} sessionKey="gpt-code" scopeKey={gptCodeScope} provider="gpt"
            mcpServers={mcpForRequest(page.startsWith('gpt') ? 'openai' : page.startsWith('kimi') ? 'kimi' : 'xai', mcpServers)}
            injectedImage={chatInjectImage?.page === page ? chatInjectImage.uri : undefined}
            onInjectedImageConsumed={() => setChatInjectImage(null)}
            savedPrompts={systemPrompts}
            onGenerated={entry => addEntryFiled({ ...entry, originSurface: entry.originSurface || 'gpt-code' })}
            apiKey={openaiKey}
            apiBase="/openai"
            costPer1M={rateOrNull('gpt', gptCodeConfig.model)}
            modelCatalog={gptCodeCatalog as never}
            config={gptCodeConfig}
            messages={gptCodeMessages}
            setMessages={setGptCodeMessages}
            onSpend={addGptSpend}
            onSavePrompt={(text) => savePrompt(text, 'gpt-code' as never)}
            onRunAppTool={runAppTool}
            providerLabel="GPT"
            input={gptCodeInput}
            setInput={setGptCodeInput}
            introTips={
              <GptTips
                title="New to AI coding? Start here"
                defaultOpen
                items={[
                  <>Open <strong>Saved Prompts</strong> in the left sidebar — five starter templates are waiting (budgeting tool, project schedule, frontend UI, code review, debugging). Hit <strong>↑ Use</strong> on one.</>,
                  <>Replace every <strong>[BRACKETED]</strong> part with your details before sending — that's the whole trick. The more specific, the better the result.</>,
                  <>When Codex replies with code, copy it into a plain text file, save it as <strong>something.html</strong>, and double-click it — it opens in your browser like any webpage. No installs.</>,
                  <>Something broken? Paste the exact error text back into the chat and say what you expected. Codex debugs best with specifics, one problem at a time.</>,
                  <>Pick a preset above (Engineer, Debugger, Refactor…) to set the working style, and use <strong>⤴ Ver</strong> on a prompt card to save improved versions as you refine.</>,
                ]}
              />
            }
          />
        </KeepAlive>
        <KeepAlive show={page === 'gpt-home'} where='gpt-home'>
          <GptHomePage
            onNavigate={(p, prm) => { if (prm) setInjectedPrompt(prm); navigate(p as never); }}
            onImportHistory={triggerImportHistory}
            onExport={handleManualExport}
          />
        </KeepAlive>
        <KeepAlive show={page === 'gpt-account'} where='gpt-account' fill>
          <GptAccountPage onOpenConnections={()=>navigate('connections')}
            apiKey={openaiKey}
            onChangeKey={(k) => { localStorage.setItem('grok-studio-openai-key', k); setOpenaiKey(k); gptModelsLoadedRef.current = false; }}
            onClearKey={() => { localStorage.removeItem('grok-studio-openai-key'); setOpenaiKey(''); }}
            totalSpend={gptSessionSpend}
            lifetimeSpend={gptSpendTotal}
            onResetLifetime={() => { localStorage.removeItem('grok-studio-gpt-spend'); setGptSpendTotal(0); }}
            onSetLifetime={v => setLifetimeSpend('gpt', v)}
          />
        </KeepAlive>
        <KeepAlive show={page === 'gemini-home'} where='gemini-home'>
          <GeminiHome
            onNavigate={(pg, prompt) => {
              if (prompt) setInjectedPrompt(prompt);
              navigate(pg as Page);
            }}
            onImportHistory={triggerImportHistory}
            onExport={handleManualExport}
          />
        </KeepAlive>
        <KeepAlive show={page === 'gemini-account'} where='gemini-account' fill>
          <GeminiAccount onOpenConnections={()=>navigate('connections')}
            onSetSpend={v => setLifetimeSpend('gemini', v)}
            apiKey={geminiKey}
            onKeyChange={(k) => {
              setGeminiKeyState(k);
              if (k) void fetchGeminiCatalog(k).then(applyGeminiCatalog);
            }}
            onCatalog={applyGeminiCatalog}
            spendTotal={geminiSpendTotal}
            sessionSpend={geminiSessionSpend}
            openaiKey={openaiKey}
            onResetSpend={() => {
              setGeminiSpendTotal(0);
              setGeminiSessionSpend(0);
              try { localStorage.setItem(GEMINI_SPEND_KEY, '0'); } catch { /* Keep the current in-memory spend display when browser storage is unavailable. */ }
            }}
          />
        </KeepAlive>
        {/* B1: keep generation tabs mounted so in-flight work survives tab switches */}
        <KeepAlive show={page === 'gemini-image'} where='gemini-image'>
          <GeminiImagePage
            variant="generate"
            apiKey={geminiKey}
            models={geminiModels.image.length ? geminiModels.image : FALLBACK_IMAGE}
            onGenerated={entry => addEntryFiled({ ...entry, originSurface: entry.originSurface || 'gemini-image' })}
            onSpend={(usd,meta?:CreativeSpendMeta)=>{if(meta?.creative)void creativeSink.report('gemini',usd,meta,delta=>addGeminiSpend(delta,{ledger:false})).catch(error=>console.error('Creative receipt projection failed',error));else addGeminiSpend(usd);}}
            injectedPrompt={page === 'gemini-image' ? injectedPrompt : ''}
            onPromptConsumed={() => setInjectedPrompt('')}
            onSavePrompt={(t) => savePrompt(t, 'gemini-image' as never)}
          />
        </KeepAlive>
        <KeepAlive show={page === 'gemini-edit'} where='gemini-edit'>
          <GeminiImagePage
            variant="edit"
            apiKey={geminiKey}
            models={geminiModels.image.length ? geminiModels.image : FALLBACK_IMAGE}
            onGenerated={entry => addEntryFiled({ ...entry, originSurface: entry.originSurface || 'gemini-edit' })}
            onSpend={(usd,meta?:CreativeSpendMeta)=>{if(meta?.creative)void creativeSink.report('gemini',usd,meta,delta=>addGeminiSpend(delta,{ledger:false})).catch(error=>console.error('Creative receipt projection failed',error));else addGeminiSpend(usd);}}
            injectedPrompt={page === 'gemini-edit' ? injectedPrompt : ''}
            onPromptConsumed={() => setInjectedPrompt('')}
            injectedImageUri={page === 'gemini-edit' ? injectedImageUri : ''}
            onImageConsumed={() => setInjectedImageUri('')}
            onSavePrompt={(t) => savePrompt(t, 'gemini-edit' as never)}
          />
        </KeepAlive>
        <KeepAlive show={page === 'gemini-chat'} where="gemini-chat">
          {/* v5.2.6 — the SAME page every other space uses. See `geminiSender`
              for what stays Gemini-shaped and what is now shared. */}
          <ConversationRail surfaceKey="gemini-chat" />
          <ChatPage qualificationInsertion={qualificationInsertion?.surface==='interact'?qualificationInsertion:null} onQualificationInserted={error=>qualificationInsertion?.resolve(error)} sessionKey="gemini-chat" scopeKey={geminiChatScope} provider="gemini"
            {...commonProps}
            apiKey={geminiKey}
            apiBase="/gemini"
            sendFn={geminiSender}
            /* v6.1.2 — the catalog's own per-model price when it has one, then
               the shared resolver. Was a hardcoded 0.15/0.60 fallback. */
            costPer1M={rateOrNull('gemini', geminiChatConfig.model)}
            modelCatalog={(geminiModels.chat.length ? geminiModels.chat : FALLBACK_CHAT) as never}
            config={geminiChatConfig as never}
            messages={geminiChatMessages}
            setMessages={setGeminiChatMessages}
            onSpend={addGeminiSpend}
            onGenerated={entry => addEntryFiled({ ...entry, originSurface: entry.originSurface || 'gemini-chat' })}
            savedPrompts={systemPrompts}
            onSavePrompt={(text) => savePrompt(text, 'gemini-chat' as never)}
            input={geminiChatInput}
            setInput={setGeminiChatInput}
            providerLabel="Gemini"
            onRunAppTool={runAppTool}
            mcpServers={mcpForRequest('gemini', mcpServers)}
          />
        </KeepAlive>
        <KeepAlive show={page === 'gemini-omni'} where="gemini-omni">
          <GeminiOmniPage apiKey={geminiKey} onGenerated={addEntryFiled} onSpend={addGeminiSpend} onSavePrompt={t=>savePrompt(t,'gemini-omni' as never)} injectedPrompt={page==='gemini-omni'?injectedPrompt:''} onPromptConsumed={()=>setInjectedPrompt('')} />
        </KeepAlive>
        <KeepAlive show={page === 'gemini-video'} where='gemini-video'>
          <GeminiVideoPage
            apiKey={geminiKey}
            onGenerated={entry => addEntryFiled({ ...entry, originSurface: entry.originSurface || 'gemini-video' })}
            onSpend={(usd,meta?:CreativeSpendMeta)=>{if(meta?.creative)void creativeSink.report('gemini',usd,meta,delta=>addGeminiSpend(delta,{ledger:false})).catch(error=>console.error('Creative receipt projection failed',error));else addGeminiSpend(usd);}}
            injectedPrompt={page === 'gemini-video' ? injectedPrompt : ''}
            injectedSlot={page === 'gemini-video' ? veoInject : null}
            onSlotConsumed={() => setVeoInject(null)}
            onPromptConsumed={() => setInjectedPrompt('')}
            onSavePrompt={(text) => savePrompt(text, 'gemini-video' as never)}
            onSaveNegativePrompt={text=>savePrompt(text,'gemini-video' as never,undefined,{target:'negative'})}
            injectedNegativePrompt={page==='gemini-video'?injectedNegativePrompt:''}
            onNegativePromptConsumed={()=>setInjectedNegativePrompt('')}
          />
        </KeepAlive>
        {/* ── v6.1.2 — ONE PROJECTS SURFACE ─────────────────────────────────
            Projects used to be a page inside each provider space: five mounts,
            five nav entries, and a list that had to explain why GPT's project
            was visible in xAI's space. The store has been shared since v6.0, so
            the space boundary was the only thing still pretending otherwise —
            and five copies of one mount is the surface-grid risk in miniature
            (the v6.1.1 spend fix had to be applied five times by hand).

            One mount now, driven by a table: the ARM decides which key pays,
            which models are listed and which sender runs, and it follows the
            chat you are in. Opening a chat another model started switches the
            arm instead of refusing — which is the capability the shared store
            always implied and never delivered. */}
        <KeepAlive show={page === 'projects'} where='projects' fill>
          <ProjectWorkspace
            qualificationInsertion={qualificationInsertion?.surface==='projects'?qualificationInsertion:null}
            onQualificationInserted={error=>qualificationInsertion?.resolve(error)}
            onRunAppTool={runAppTool}
            provider={projectsArm.id}
            presets={projectsArm.presets as never}
            accent={projectsArm.accent}
            models={projectsArm.models}
            onSend={projectsArm.send}
            notReady={projectsArm.notReady}
            settingsRailEl={projectSettingsRailEl}
            active={page === 'projects'}
            labNavigation={labNavigation?.destination === 'projects' ? labNavigation.request : null}
            onLabNavigationConsumed={() => setLabNavigation(null)}
            onExportToRoundtable={exportProjectToRoundtable}
            onSendToHub={sendToHub}
            onGenerated={entry => addEntryFiled({ ...entry, originSurface: entry.originSurface || 'projects' })}
            onSpend={projectsArm.onSpend}
            providerChoices={PROJECT_ARM_LIST}
            connections={providerConnections}
            onProviderChange={pickProjectsArm}
          />
        </KeepAlive>
        {/* Persistent mount: a roundtable is minutes long and must survive the
            user glancing at the Gallery. */}
        {/* v4.3.8 — this mount is a flex item of .main-content, which is a flex
            column. Roundtable owns its own scrolling, so the mount must hand it
            the leftover height after the page header rather than letting it
            guess with viewport math. Still display-toggled only (5.3). */}
        <KeepAlive show={page === 'roundtable'} where="compare-projects" fill>
          <RoundtableWorkspace
            qualificationInsertion={qualificationInsertion?.surface==='roundtable'?qualificationInsertion:null}
            onQualificationInserted={error=>qualificationInsertion?.resolve(error)}
            connections={providerConnections}
            onSessionChange={setRtSessionId}
            available={collaborationAvailable}
            models={collaborationCatalogs}
            runSpeaker={runRoundtableSpeaker}
            onSeatSpend={onRoundtableSeatSpend}
            /* v5.3.1 — the seats can use this app's tools now. Same executor the
               chat pages get, so memory, images and notes behave identically at
               the table and the approval card appears on the seat that asked. */
            onRunAppTool={runAppTool}
            onGenerated={entry => addEntryFiled({ ...entry, originSurface: entry.originSurface || 'compare-projects' })}
            settingsRailEl={projectSettingsRailEl}
            active={page === 'roundtable'}
            labNavigation={labNavigation?.destination === 'roundtable' ? labNavigation.request : null}
            onLabNavigationConsumed={() => setLabNavigation(null)}
            mcpServers={mcpServers}
            onMcpChange={setMcpServers}
            onSendToHub={sendRoundtableToHub}
            onStartHubJob={startRoundtableBrief}
          />
        </KeepAlive>

        {/* v6.0 — THE HUB. A crew of roles over one shared project. Its turns
            are the Roundtable speaker turns (senders.ts); its files are the
            unified project store; its money is the ledger. Keep-alive like
            every long-running surface. */}
        <KeepAlive show={page === 'hub'} where="hub" fill>
          <HubWorkspace
            active={page === 'hub'}
            engine={hubEngine}
            settingsRailEl={projectSettingsRailEl}
            seed={hubSeed}
            onSeedConsumed={() => { clearPendingHubSeed(); setHubSeed(null); }}
            catalogs={hubCatalogs}
            connections={providerConnections}
                      onNavigate={(p: string) => setPage(p as Page)}
          />
        </KeepAlive>
        <KeepAlive show={page === 'hub-queue'} where="hub-queue" fill>
          <WorkQueue catalogs={hubCatalogs as unknown as Record<string, Array<{ id: string }>>} providers={intakeProviders} connections={providerConnections} />
        </KeepAlive>
        <KeepAlive show={page === 'hub-ledger'} where="hub-ledger" fill>
          <HubGlobalLedger active={page === 'hub-ledger'} />
        </KeepAlive>
        {/* v6.6.6 §8 — Test Bench. Runs are produced by `npm run bench` and
            stored immutably under docs/qualification/runs; the page reads them
            and never executes anything itself, which is what keeps the browser
            bundle free of the node-only half of the engine. */}
        <KeepAlive show={page === 'about-locai'} where="about-locai" fill><Suspense fallback={<div>Loading About LocAI…</div>}><AboutLocaiPage active={page === 'about-locai'} /></Suspense></KeepAlive>
        {page === 'retired-local' && <section className="pane-glass retired-local"><h1>Forge / unComfy are retired</h1><p>These local image-generation spaces left normal navigation in v6.8. Their code, adapters, settings and saved data are preserved for possible future revival. This saved route opens a notice instead of starting either backend.</p><button className="btn btn-primary" onClick={()=>switchGlobalDestination('generate')}>Open Generate</button><button className="btn btn-ghost" onClick={()=>switchGlobalDestination('gallery')}>Open Gallery</button></section>}
        <KeepAlive show={page === 'hub-test-lab'} where="hub-test-lab" fill>
          <Suspense fallback={<div className="hub-fine">Loading Test Lab…</div>}>
            <TestLabPage usageRailEl={taiUsageRailEl} settingsRailEl={projectSettingsRailEl} active={page === 'hub-test-lab'} onNavigate={routeLabCommand} radialContext={radialContext} xaiApiKey={apiKey}
              loadGalleryImage={id=>loadFull(history.find(h=>h.id===id)??{id} as HistoryEntry,'output')}
              onTaiImageDraft={onTaiImageDraft} hostedTai />
          </Suspense>
        </KeepAlive>
        <KeepAlive show={page === 'hub-decision-lab'} where="hub-decision-lab" fill>
          <Suspense fallback={<div className="hub-fine">Loading Decision Lab…</div>}>
            <DecisionLabPage active={page === 'hub-decision-lab'} apiKey={openaiKey}
              context={{catalogs:{openai:[...hubCatalogs.gpt,...gptModels.image],xai:[...hubCatalogs.xai,...IMAGE_MODELS,...VIDEO_MODELS],gemini:[...hubCatalogs.gemini,...(geminiModels.image.length?geminiModels.image:FALLBACK_IMAGE)],kimi:hubCatalogs.kimi,anthropic:hubCatalogs.anthropic,deepseek:hubCatalogs.deepseek,zai:hubCatalogs.zai,alibaba:hubCatalogs.alibaba},connections:providerConnections}}
              onSpend={usd => addGptSpend(usd,{ledger:false})} onOpenTestLabView={view => { requestTestLabView(view); navigate('hub-test-lab'); }} />
          </Suspense>
        </KeepAlive>
        <KeepAlive show={page === 'hub-bench'} where="hub-bench" fill>
          <Suspense fallback={<div className="hub-fine" style={{ padding: 16 }}>Loading Test Bench…</div>}>
            <TestBenchPage active={page === 'hub-bench'} runs={benchRuns as never} busy={benchBusy} onStage={stageBenchInput} onRun={runBenchFromUi}
              live={benchLive} onDismissLive={() => setBenchLive(null)}
              onSendToHubForFix={((a: never, b: never) => { void sendBenchRunToHub(a, b); }) as never}
              onNominateBaseline={nominateBenchBaseline as never}
              baselineCandidates={baselineState.candidates}
              acceptedBaseline={baselineState.accepted}
              onAcceptBaseline={acceptBenchBaseline} />
          </Suspense>
        </KeepAlive>
        <KeepAlive show={page === 'projects-account'} where="projects-account" fill><ProjectsAccountPage /></KeepAlive>
        <KeepAlive show={page === 'hub-account'} where="hub-account" fill>
          <HubAccountPage
            active={page === 'hub-account'}
            viewRequest={squadViewRequest}
            newModels={{ onRoute: routeQualificationPacket, onBatch: () => runSpaceTransition('hub', 'hub'), onSendTest: sendTestMessage }}
            settingsRailEl={projectSettingsRailEl}
            connections={providerConnections}
            catalogs={hubCatalogs}
          />
        </KeepAlive>

        {/* ── v6.4.2 — DeepSeek / Z.ai / Alibaba chat, code and account ──────
            Keep-alive like every other chat surface, so drafts and transcripts
            survive navigation. Each passes its own API base; `compatProvider`
            resolves identity from it, which is what keeps pricing and the work
            log naming the real provider rather than OpenAI. */}
        {/* §23 — DeepSeek carries its own documented Responses serializer.
            Z.ai and Alibaba stay on the shared OpenAI-dialect path, which is
            what both of them actually speak, so `sendFn` is undefined and
            ChatPage falls back to `sendChatMessage`. */}
        {([
          { space: 'deepseek' as const, label: 'DeepSeek', base: DEEPSEEK_API_BASE, sendFn: deepseekSender,
            chat: { key: 'deepseek-chat' as const, messages: deepseekChatMessages, setMessages: setDeepseekChatMessages, input: deepseekChatInput, setInput: setDeepseekChatInput, config: deepseekChatConfig, setConfig: setDeepseekChatConfig },
            code: { key: 'deepseek-code' as const, messages: deepseekCodeMessages, setMessages: setDeepseekCodeMessages, input: deepseekCodeInput, setInput: setDeepseekCodeInput, config: deepseekCodeConfig, setConfig: setDeepseekCodeConfig } },
          { space: 'zai' as const, label: 'GLM', base: ZAI_API_BASE, sendFn: undefined,
            chat: { key: 'zai-chat' as const, messages: zaiChatMessages, setMessages: setZaiChatMessages, input: zaiChatInput, setInput: setZaiChatInput, config: zaiChatConfig, setConfig: setZaiChatConfig },
            code: { key: 'zai-code' as const, messages: zaiCodeMessages, setMessages: setZaiCodeMessages, input: zaiCodeInput, setInput: setZaiCodeInput, config: zaiCodeConfig, setConfig: setZaiCodeConfig } },
          { space: 'alibaba' as const, label: 'Qwen', base: alibabaChatBase(alibabaCtx), sendFn: undefined,
            chat: { key: 'alibaba-chat' as const, messages: alibabaChatMessages, setMessages: setAlibabaChatMessages, input: alibabaChatInput, setInput: setAlibabaChatInput, config: alibabaChatConfig, setConfig: setAlibabaChatConfig },
            code: { key: 'alibaba-code' as const, messages: alibabaCodeMessages, setMessages: setAlibabaCodeMessages, input: alibabaCodeInput, setInput: setAlibabaCodeInput, config: alibabaCodeConfig, setConfig: setAlibabaCodeConfig } },
        ]).flatMap(p => {
          const key = newProviderKey(p.space);
          const connection = providerConnections.find(c => c.id === p.space);
          const credential = newProviderCredential(p.space);
          /* §29/§30 — even a single-model roster goes through the resolver, so a
             disconnected or region-unavailable model is disabled with its reason
             attached rather than silently offered. */
          return [p.chat, p.code].map(tab => (
            <KeepAlive key={tab.key} show={page === tab.key} where={tab.key}>
              <ConversationRail surfaceKey={tab.key} showMode={tab.key.endsWith('-chat')} />
              <ChatPage qualificationInsertion={qualificationInsertion?.surface==='interact'?qualificationInsertion:null} onQualificationInserted={error=>qualificationInsertion?.resolve(error)} sessionKey={tab.key}
                scopeKey={conversationScope(tab.key, activeConversationId(tab.key))}
                provider={p.space}
                onRunAppTool={runAppTool}
                {...commonProps}
                apiKey={credential}
                apiBase={p.base}
                sendFn={p.sendFn}
                {...newProviderTransport(p.space, tab.config.model)}
                costPer1M={rateOrNull(key, tab.config.model)}
                modelCatalog={resolveRoster(p.space, V642_ROSTERS[p.space], connection,{surface:'interact'})
                  .map(m => ({ id: m.id, label: rosterLabel(m), disabled: !m.eligible, hint: m.detail })) as never}
                config={tab.config}
                messages={tab.messages}
                setMessages={tab.setMessages}
                onSpend={(usd: number, meta) => (p.space === 'deepseek' ? addDeepseekSpend : p.space === 'zai' ? addZaiSpend : addAlibabaSpend)(usd, { model: tab.config.model, ...meta })}
                onGenerated={entry => addEntryFiled({ ...entry, originSurface: entry.originSurface || tab.key })}
                savedPrompts={systemPrompts}
                onSavePrompt={(text) => savePrompt(text, tab.key as never)}
                input={tab.input}
                setInput={tab.setInput}
                providerLabel={p.label}
                introTips={<GptTips title={`Tips for ${p.label}`} items={newProviderTips(p.space, connection)} />}
              />
            </KeepAlive>
          ));
        })}
        {/* ── v6.4.2 (§19/§20/§27) — the creative branches ───────────────────
            Provider-native by design: Wan's 2–30s range and Qwen's six-result
            count have no counterpart on Z.ai, and CogVideoX's 5-or-10 enum has
            none on Alibaba. DeepSeek appears here not at all (§22). */}
        {(['alibaba', 'zai'] as const).flatMap(id => [
          <KeepAlive key={`${id}-image`} show={page === `${id}-image`} where={`${id}-image`} fill>
            <ProviderImagePage
              provider={id}
              workflow="text-to-image"
              connection={providerConnections.find(c => c.id === id)}
              alibabaCtx={alibabaCtx}
              zaiKey={newProviderCredential('zai')}
              onGenerated={entry => addEntryFiled({ ...entry, originSurface: entry.originSurface || `${id}-image` })}
              onSpend={(usd, meta) => recordLedger({
                space: id, provider: id, model: meta.model, usd,
                images: meta.images,
                spendClassification: meta.confidence??'unknown', billing:{pricingConfidence:meta.confidence??'unknown'}, region:id==='alibaba'?alibabaCtx?.deployment.region:undefined,accountScope:id==='alibaba'?activeAlibabaProfile()?.profileId:undefined, pricingBasis: 'image-tier',
                note: `${meta.images} image(s); provider-reported USD unavailable`,
              })}
              onSavePrompt={text => savePrompt(text, `${id}-image` as never)}
              onSaveNegativePrompt={id === 'alibaba' ? text => savePrompt(text, 'alibaba-image' as never, undefined, { target: 'negative' }) : undefined}
              injectedPrompt={page === `${id}-image` ? injectedPrompt : ''}
              injectedNegativePrompt={page === `${id}-image` ? injectedNegativePrompt : ''}
              injectedImages={page === `${id}-image` ? (injectedImageUris.length ? injectedImageUris : injectedImageUri ? [injectedImageUri] : []) : []}
              injectedRecipe={page === `${id}-image` ? injectedProviderRecipe : null}
              onPromptConsumed={() => setInjectedPrompt('')}
              onInjectionConsumed={() => { setInjectedNegativePrompt(''); setInjectedProviderRecipe(null); setInjectedImageUri(''); setInjectedImageUris([]); }}
            />
          </KeepAlive>,
          id === 'alibaba' ? <KeepAlive key="alibaba-image-edit" show={page === 'alibaba-image-edit'} where="alibaba-image-edit" fill>
            <ProviderImagePage
              provider="alibaba"
              workflow="image-to-image"
              connection={providerConnections.find(c => c.id === 'alibaba')}
              alibabaCtx={alibabaCtx}
              zaiKey=""
              onGenerated={entry => addEntryFiled({ ...entry, originSurface: entry.originSurface || 'alibaba-image-edit' })}
              onSpend={(usd, meta) => recordLedger({
                space: 'alibaba', provider: 'alibaba', model: meta.model, usd, images: meta.images,
                spendClassification: meta.confidence??'unknown', billing:{pricingConfidence:meta.confidence??'unknown'}, region:alibabaCtx?.deployment.region,accountScope:activeAlibabaProfile()?.profileId, pricingBasis: 'image-tier', note: `${meta.images} image(s); provider-reported USD unavailable`,
              })}
              onSavePrompt={text => savePrompt(text, 'alibaba-image-edit' as never)}
              onSaveNegativePrompt={text => savePrompt(text, 'alibaba-image-edit' as never, undefined, { target: 'negative' })}
              injectedPrompt={page === 'alibaba-image-edit' ? injectedPrompt : ''}
              injectedNegativePrompt={page === 'alibaba-image-edit' ? injectedNegativePrompt : ''}
              injectedImages={page === 'alibaba-image-edit' ? (injectedImageUris.length ? injectedImageUris : injectedImageUri ? [injectedImageUri] : []) : []}
              injectedRecipe={page === 'alibaba-image-edit' ? injectedProviderRecipe : null}
              onPromptConsumed={() => setInjectedPrompt('')}
              onInjectionConsumed={() => { setInjectedNegativePrompt(''); setInjectedProviderRecipe(null); setInjectedImageUri(''); setInjectedImageUris([]); }}
            />
          </KeepAlive> : null,
          <KeepAlive key={`${id}-video`} show={page === `${id}-video`} where={`${id}-video`} fill>
            <ProviderVideoPage
              provider={id}
              connection={providerConnections.find(c => c.id === id)}
              alibabaCtx={alibabaCtx}
              zaiKey={newProviderCredential('zai')}
              onGenerated={entry => addEntryFiled({ ...entry, originSurface: `${id}-video` })}
              onSpend={(usd, meta) => recordLedger({
                space: id, provider: id, model: meta.model, usd,
                videoSeconds: meta.seconds ?? undefined,
                spendClassification: meta.confidence??'unknown', billing:{pricingConfidence:meta.confidence??'unknown'}, region:id==='alibaba'?alibabaCtx?.deployment.region:undefined,accountScope:id==='alibaba'?activeAlibabaProfile()?.profileId:undefined, pricingBasis: 'video-seconds',
                note: `${meta.seconds ?? '?'}s of video; provider-reported USD unavailable`,
              })}
              onSavePrompt={text => savePrompt(text, `${id}-video` as never)}
              injectedPrompt={page === `${id}-video` ? injectedPrompt : ''}
              injectedImages={page === `${id}-video` ? (injectedImageUris.length ? injectedImageUris : injectedImageUri ? [injectedImageUri] : []) : []}
              injectedVideoUrl={page === `${id}-video` ? injectedVideoUrl : ''}
              injectedAudioUrl={page === `${id}-video` ? injectedAudioUrl : ''}
              injectedRecipe={page === `${id}-video` ? injectedProviderRecipe : null}
              onInjectionConsumed={() => { setInjectedPrompt(''); setInjectedProviderRecipe(null); setInjectedImageUri(''); setInjectedImageUris([]); setInjectedVideoUrl(''); setInjectedAudioUrl(''); }}
            />
          </KeepAlive>,
        ])}
        {(['deepseek', 'zai', 'alibaba'] as const).map(id => (
          <KeepAlive key={`${id}-account`} show={page === `${id}-account`} where={`${id}-account`} fill>
            <ProviderAccountPage
              provider={id}
              apiKey={newProviderCredential(id)}
              connection={providerConnections.find(c => c.id === id)}
              spaceLabel={spaceConfig(id).label}
              onOpenConnections={() => { setConnectionFocus(id); navigate('connections'); }}
            />
          </KeepAlive>
        ))}

        {/* ── Claude (v5.1.0) ───────────────────────────────────────────────
            Chat and Code are keep-alive `display:none` divs like every other
            chat surface, so their drafts and transcripts survive navigation.
            Both hand `ChatPage` the Anthropic transport via `sendFn`; nothing
            else about the page differs. */}
        <KeepAlive show={page === 'claude-chat'} where='claude-chat'>
          {/* v6.6.5 §16/§17 — the second migrated surface gets the same rail. */}
          <ConversationRail surfaceKey="claude-chat" />
          <ChatPage qualificationInsertion={qualificationInsertion?.surface==='interact'?qualificationInsertion:null} onQualificationInserted={error=>qualificationInsertion?.resolve(error)} sessionKey="claude-chat" scopeKey={claudeChatScope} provider="anthropic"
            injectedImage={chatInjectImage?.page === page ? chatInjectImage.uri : undefined}
            onInjectedImageConsumed={()=>setChatInjectImage(null)}
            onRunAppTool={runAppTool}
            {...commonProps}
            apiKey={claudeKey}
            apiBase={ANTHROPIC_API_BASE}
            sendFn={claudeSender}
            mcpServers={mcpForRequest('anthropic', mcpServers)}
            costPer1M={rateOrNull('anthropic', claudeChatConfig.model)}
            modelCatalog={claudeCatalog as never}
            config={claudeChatConfig}
            messages={claudeChatMessages}
            setMessages={setClaudeChatMessages}
            onSpend={addClaudeSpend}
            onGenerated={entry => addEntryFiled({ ...entry, originSurface: entry.originSurface || 'claude-chat' })}
            savedPrompts={systemPrompts}
            onSavePrompt={(text) => savePrompt(text, 'claude-chat' as never)}
            input={claudeChatInput}
            setInput={setClaudeChatInput}
            providerLabel="Claude"
            introTips={
              <GptTips
                title="Tips for Claude chat"
                items={[
                  <>Claude reads a <strong>million tokens</strong> on Opus 5 and Sonnet 5. Paste the whole file rather than an excerpt.</>,
                  <>Effort here is a <strong>thinking budget</strong>, not a dial — turning it up spends more tokens before the answer starts, and those tokens are billed as output.</>,
                  <>Extended thinking <strong>fixes temperature at 1</strong>, so the temperature control switches itself off when you enable it. That is Anthropic's rule, not this app's.</>,
                  <>Claude reads images and PDFs but <strong>cannot draw them</strong> — that is why this space has no Generate tabs.</>,
                  <><strong>It can ask to use this app&rsquo;s own tools</strong> — generating an image, saving a prompt, adding a note. There is no toggle: just ask for one in plain language (&ldquo;save that as a prompt&rdquo;). A confirmation appears naming the tool and what it would do, and <strong>nothing runs unless you agree</strong>. Decline and it carries on without it.</>,
                ]}
              />
            }
          />
        </KeepAlive>

        <KeepAlive show={page === 'claude-code'} where='claude-code'>
          <ConversationRail surfaceKey="claude-code" showMode={false} />
          <ChatPage qualificationInsertion={qualificationInsertion?.surface==='interact'?qualificationInsertion:null} onQualificationInserted={error=>qualificationInsertion?.resolve(error)} sessionKey="claude-code" scopeKey={claudeCodeScope} provider="anthropic"
            {...commonProps}
            apiKey={claudeKey}
            apiBase={ANTHROPIC_API_BASE}
            sendFn={claudeSender}
            mcpServers={mcpForRequest('anthropic', mcpServers)}
            costPer1M={rateOrNull('anthropic', claudeCodeConfig.model)}
            modelCatalog={claudeCatalog as never}
            config={claudeCodeConfig}
            messages={claudeCodeMessages}
            setMessages={setClaudeCodeMessages}
            onSpend={addClaudeSpend}
            onGenerated={entry => addEntryFiled({ ...entry, originSurface: entry.originSurface || 'claude-code' })}
            savedPrompts={systemPrompts}
            onSavePrompt={(text) => savePrompt(text, 'claude-code' as never)}
            /* ⚠️ v5.2.8 — MISSING, exactly as Kimi's was. Claude's Code tab
               could not run a single app tool: no memory, no save_prompt, no
               images. Found by auditing every mount before Ty's build test
               rather than by another round of screenshots.
               `onRunAppTool` is REQUIRED on ChatPage now (see its Props), so a
               mount that omits it fails the build instead of shipping a tab
               with silently no tools. Four of these have now reached a
               release. */
            onRunAppTool={runAppTool}
            input={claudeCodeInput}
            setInput={setClaudeCodeInput}
            providerLabel="Claude"
            /* v5.1.1 — every other Code tab shows an intro panel before first
               use; Claude's Chat got one and Code did not. The content is
               Code-specific rather than a copy of Chat's: what this tab is FOR
               differs, and generic tips are the kind of filler that trains
               people to ignore the panel. */
            introTips={
              <GptTips
                title="Tips for Claude Code"
                items={[
                  <>This tab starts on <strong>Opus 5</strong> with a bigger token ceiling than Chat. Sonnet 5 is the cheaper option and is strong at production code — switch in the rail.</>,
                  <>Paste <strong>whole files</strong>, not snippets. A million tokens of context means the surrounding code is usually what makes the answer correct.</>,
                  <>Turn <strong>effort up for hard debugging</strong>. It buys thinking tokens before the answer, billed as output — worth it on a real bug, wasteful on a rename.</>,
                  <>For work spanning several files, use <strong>Projects</strong> instead: attach them once and every turn can see them.</>,
                ]}
              />
            }
          />
        </KeepAlive>


        <KeepAlive show={page === 'claude-account'} where='claude-account' fill>
          <ClaudeAccountPage onOpenConnections={()=>navigate('connections')}
            onSetSpend={v => setLifetimeSpend('claude', v)}
            apiKey={claudeKey}
            onKeyChange={setClaudeKey}
            spend={claudeSpend}
            sessionSpend={claudeSessionSpend}
            models={claudeModels}
            catalogProblem={claudeCatalogProblem}
            openaiKey={openaiKey}
            onResetSpend={() => {
              setClaudeSpend(0);
              setClaudeSessionSpend(0);
              try { localStorage.setItem(ANTHROPIC_SPEND_KEY, '0'); } catch { /* private mode */ }
            }}
          />
        </KeepAlive>

        <KeepAlive show={page === 'kimi-home'} where='kimi-home'>
          <KimiHome apiKey={kimiKey} onNavigate={(p, prompt) => { navigate(p as Page); if (prompt) setKimiChatInput(prompt); }} />
        </KeepAlive>
        <KeepAlive show={page === 'kimi-account'} where='kimi-account' fill>
          <KimiAccountPage onOpenConnections={()=>navigate('connections')}
            onSetSpend={v => setLifetimeSpend('kimi', v)}
            onKeyChange={(k) => setKimiKeyState(k)}
            onCatalog={(cat) => setKimiModels(cat.models)}
            spendTotal={kimiSpend}
            sessionSpend={kimiSessionSpend}
            openaiKey={openaiKey}
            onResetSpend={() => {
              setKimiSpend(0);
              setKimiSessionSpend(0);
              try { localStorage.setItem(KIMI_SPEND_KEY, '0'); } catch { /* private mode */ }
            }}
          />
        </KeepAlive>
        {/* v5.2.1 — `fill` is load-bearing: the Gallery route sets
            `.main-content { overflow: hidden }`, so this wrapper is the only
            thing that can bound the wall. Without it nothing scrolls. */}
        <KeepAlive show={page === 'gallery'} where='gallery' fill>
        <GalleryPage
          settingsRailEl={projectSettingsRailEl}
          active={page === 'gallery'}
          onOpenInBuilder={id => { setReferenceBuilderFocusId(id); navigate('reference-builder'); }}
          focusId={galleryFocusId}
          onFocusConsumed={() => setGalleryFocusId(undefined)}
          entryNote={(id) => notes[entryScope(id)]?.text ?? ''}
          onEntryNote={(id, text) => patchNote(entryScope(id), { text })}
          initialShowBackup={wantBackupPanel} onUsePrompt={handleGalleryUsePrompt} loadFull={loadFull} onImport={triggerImportHistory} refreshKey={archiveVersion * 100000 + history.length} onSendToI2I={handleSendToI2I} onSendToI2V={handleSendToI2V} onSendToMulti={handleSendToMulti}
          onSendToR2V={handleSendToR2V} onSendToCapture={handleSendToCapture} onRedo={handleRedo} onRedoGpt={handleRedoGpt} onSendToComfyI2I={handleSendToComfyI2I} radialContext={radialContext} onSendToGenerate={(uri,route)=>{runSpaceTransition(route.startsWith('alibaba')?'alibaba':'zai',route);setInjectedImageUri(uri);}} onPrepareRadialDraft={entry=>setInjectedPrompt(entry.prompt)}
          onAttachToChat={(uri,provider,draft)=>{
            if(draft){
              const canonical=provider==='gpt'?'openai':provider;
              const route=radialDestinationsWithVisionChat(radialContext).find(p=>p.id===canonical)?.items.find(d=>d.page===`chat:${canonical}`);
              if(!route?.eligible||!route.models?.includes(draft.model))throw new Error('Image-input model is no longer eligible.');
              const sourceText=`Gallery source ${draft.sourceId}\n${draft.prompt}${draft.settings?`\nOriginal generation settings (source context):\n${draft.settings}`:''}`;
              if(provider==='gpt'){patchGptChatConfig({model:draft.model});setGptChatInput(gptChatInput?`${gptChatInput}\n\n${sourceText}`:sourceText);}
              else if(provider==='anthropic'){patchClaudeChatConfig({model:draft.model});setClaudeChatInput(claudeChatInput?`${claudeChatInput}\n\n${sourceText}`:sourceText);}
              else if(provider==='gemini'){setGeminiChatConfig(c=>({...c,model:draft.model}));setGeminiChatInput(geminiChatInput?`${geminiChatInput}\n\n${sourceText}`:sourceText);}
              else if(provider==='kimi'){setKimiChatConfig(c=>({...c,model:draft.model}));setKimiChatInput(kimiChatInput?`${kimiChatInput}\n\n${sourceText}`:sourceText);}
              else {patchChatConfig({model:draft.model});setChatInput(chatInput?`${chatInput}\n\n${sourceText}`:sourceText);}
            }
            attachToChat(uri,provider);
          }} onSendToComfyInpaint={handleSendToComfyInpaint} projects={projects.map(pr => ({ id: pr.id, name: pr.name, pinnedGenerations: pr.pinnedGenerations }))} onToggleProjectPin={togglePinGeneration} openaiKey={openaiKey} history={history} onRestoreState={handleRestoreState} onOpenSettings={handleOpenSettings}
          onSendToGptEdit={handleSendToGptEdit} onSendToGeminiEdit={handleSendToGeminiEdit}
          onSendToForgeI2I={handleSendToForgeI2I} onSendToForgeInpaint={handleSendToForgeInpaint}
          onSendToVeo={handleSendToVeo}
          onStartEditSession={handleStartEditSession}
          onOpenEditSession={handleOpenEditSession}
          onSendToVideoComposer={handleSendToVideoComposer}
          onSendToContinue={handleSendToContinue} />
        </KeepAlive>

        <KeepAlive show={page === 'reference-builder'} where='reference-builder' fill>
        <ReferenceBuilderPage
          apiKey={apiKey}
          settingsRailEl={projectSettingsRailEl}
          active={page === 'reference-builder'}
          focusCollectionId={referenceBuilderFocusId}
          onFocusConsumed={() => setReferenceBuilderFocusId(undefined)}
          onAddEntry={entry=>addEntryFiled({...entry,originSurface:'reference-builder'})}
          onSpend={onSpend}
          // v4.10 — Phase 8 adds the actual reference PICKER inside
          // Reference → Video's own rail; this button only needs to get the
          // user there. Auto-selecting the just-built reference is that
          // picker's job (it can default to the most recently built one),
          // not a second injected-selection mechanism duplicating it.
          onUseInVideo={() => navigate('video-composer')}
        />
        </KeepAlive>

        {/* Welcome overlay — persists across gen tabs until first generation.
            Hidden on account AND releases (they're full pages, not gen tabs). */}
        {xaiWelcomeVisible && (
          <div className="home-overlay">
            <HomePage history={history} onNavigate={navigateFromHome} onImportHistory={triggerImportHistory} onExport={handleManualExport} />
          </div>
        )}

        {/* v4.0 Phase 0: keep-alive mounts — draft + in-flight work survive tab switches */}
        <KeepAlive show={page === 'chat'} where='chat'>
          <ConversationRail surfaceKey="chat" />
          <ChatPage qualificationInsertion={qualificationInsertion?.surface==='interact'?qualificationInsertion:null} onQualificationInserted={error=>qualificationInsertion?.resolve(error)} sessionKey="chat" scopeKey={chatScope} provider="xai"
            mcpServers={mcpForRequest(page.startsWith('gpt') ? 'openai' : page.startsWith('kimi') ? 'kimi' : 'xai', mcpServers)}
            injectedImage={chatInjectImage?.page === page ? chatInjectImage.uri : undefined}
            onInjectedImageConsumed={() => setChatInjectImage(null)}
            savedPrompts={systemPrompts}
            onGenerated={entry => addEntryFiled({ ...entry, originSurface: entry.originSurface || 'chat' })}
            apiKey={apiKey}
            config={chatConfig}
            messages={chatMessages}
            setMessages={setChatMessages}
            onSpend={onSpend}
            onSavePrompt={(text) => savePrompt(text, 'chat' as never)}
            onRunAppTool={runAppTool}
            providerLabel="Grok"
            input={chatInput}
            setInput={setChatInput}
          />
        </KeepAlive>
        <KeepAlive show={page === 'code'} where='code'>
          <ConversationRail surfaceKey="code" showMode={false} />
          <ChatPage qualificationInsertion={qualificationInsertion?.surface==='interact'?qualificationInsertion:null} onQualificationInserted={error=>qualificationInsertion?.resolve(error)} sessionKey="code" scopeKey={codeScope} provider="xai"
            mcpServers={mcpForRequest(page.startsWith('gpt') ? 'openai' : page.startsWith('kimi') ? 'kimi' : 'xai', mcpServers)}
            injectedImage={chatInjectImage?.page === page ? chatInjectImage.uri : undefined}
            onInjectedImageConsumed={() => setChatInjectImage(null)}
            savedPrompts={systemPrompts}
            onGenerated={entry => addEntryFiled({ ...entry, originSurface: entry.originSurface || 'code' })}
            apiKey={apiKey}
            config={codeConfig}
            messages={codeMessages}
            setMessages={setCodeMessages}
            onSpend={onSpend}
            onSavePrompt={(text) => savePrompt(text, 'code' as never)}
            onRunAppTool={runAppTool}
            providerLabel="Grok"
            input={codeInput}
            setInput={setCodeInput}
          />
        </KeepAlive>
        {/* Account page — keep-alive so tokenizer drafts and management forms survive a glance away */}
        <KeepAlive show={page === 'account'} where='account' fill>
{/* ⚠️ v5.4.1.2 — THE BOARD IS THE PAGE. `.acct-page` is a TWO-COLUMN grid
              and the widget board was a CHILD of it, so it could never be wider
              than half the window — the right-justified column with dead space
              beside it, reported four times. GptAccount.tsx's own header comment
              describes this exact fix being applied to that page; xAI's never
              received it. The spans and the storage key were never the problem. */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18, width: '100%' }}>
            <AccountPage onOpenConnections={()=>navigate('connections')} totalSpend={sessionSpend} history={history} apiKey={apiKey} openaiKey={openaiKey} onLogout={handleLogout} onImportHistory={handleImportHistory} onImportPrompts={handleImportPrompts}
              /* v6.0 — Notes by tab is an Account widget now (Ty), not a Gallery row. */

            />
          </div>
        </KeepAlive>

        {/* Generation pages — always mounted, toggled with display */}
        <KeepAlive show={page === 'text-to-image'} where='text-to-image' asFlex>
          <TextToImagePage
            apiKey={apiKey}
            onGenerated={entry => addEntryAndTrackFiled({ ...entry, originSurface: entry.originSurface || 'text-to-image' })}
            {...commonProps}
            onSpend={(usd,meta?:CreativeSpendMeta)=>{if(meta?.creative)void creativeSink.report('xai',usd,meta,delta=>onSpend(delta,{ledger:false})).catch(error=>console.error('Creative receipt projection failed',error));else onSpend(usd);}}
            injectedPrompt={promptFor('text-to-image')}
            onSendToI2I={handleSendToI2I}
            onSendToI2V={handleSendToI2V}
            onSendToMulti={handleSendToMulti}
            onSendToR2V={handleSendToR2V}
            onStartEditSession={handleStartEditSession}
          />
        </KeepAlive>

        <KeepAlive show={page === 'image-to-image'} where='image-to-image' asFlex>
          <ImageToImagePage
            apiKey={apiKey}
            onGenerated={entry => addEntryAndTrackFiled({ ...entry, originSurface: entry.originSurface || 'image-to-image' })}
            {...commonProps}
            onSpend={(usd,meta?:CreativeSpendMeta)=>{if(meta?.creative)void creativeSink.report('xai',usd,meta,delta=>onSpend(delta,{ledger:false})).catch(error=>console.error('Creative receipt projection failed',error));else onSpend(usd);}}
            injectedPrompt={promptFor('image-to-image')}
            injectedImageUri={page === 'image-to-image' ? injectedImageUri : ''}
            onImageConsumed={() => setInjectedImageUri('')}
            onSendToI2I={handleSendToI2I}
            onSendToI2V={handleSendToI2V}
            onSendToMulti={handleSendToMulti}
            onSendToR2V={handleSendToR2V}
            editSessionSeedUri={page === 'image-to-image' ? editSessionSeedUri : ''}
            openEditSessionId={page === 'image-to-image' ? openEditSessionId : ''}
            onEditSessionSeedConsumed={() => setEditSessionSeedUri('')}
            onOpenEditSessionConsumed={() => setOpenEditSessionId('')}
          />
        </KeepAlive>

        <KeepAlive show={page === 'multi-image-edit'} where='multi-image-edit' asFlex>
          <MultiImageEditPage
            apiKey={apiKey}
            onGenerated={entry => addEntryAndTrackFiled({ ...entry, originSurface: entry.originSurface || 'multi-image-edit' })}
            {...commonProps}
            onSpend={(usd,meta?:CreativeSpendMeta)=>{if(meta?.creative)void creativeSink.report('xai',usd,meta,delta=>onSpend(delta,{ledger:false})).catch(error=>console.error('Creative receipt projection failed',error));else onSpend(usd);}}
            injectedPrompt={promptFor('multi-image-edit')}
            injectedImageUri={page === 'multi-image-edit' ? injectedImageUri : ''}
            injectedImageSlot={injectedImageSlot}
            onImageConsumed={() => { setInjectedImageUri(''); setInjectedImageSlot(null); }}
            injectedImageUris={page === 'multi-image-edit' ? injectedImageUris : []}
            onImagesConsumed={() => setInjectedImageUris([])}
            onSendToI2V={handleSendToI2V}
            onSendToI2I={handleSendToI2I}
            onSendToR2V={handleSendToR2V}
            onStartEditSession={handleStartEditSession}
          />
        </KeepAlive>

        <KeepAlive show={page === 'text-to-video'} where='text-to-video' asFlex>
          <TextToVideoPage
            apiKey={apiKey}
            onGenerated={entry => addEntryAndTrackFiled({ ...entry, originSurface: entry.originSurface || 'text-to-video' })}
            {...commonProps}
            onSpend={(usd,meta?:CreativeSpendMeta)=>{if(meta?.creative)void creativeSink.report('xai',usd,meta,delta=>onSpend(delta,{ledger:false})).catch(error=>console.error('Creative receipt projection failed',error));else onSpend(usd);}}
            injectedPrompt={promptFor('text-to-video')}
            onThumbnailCaptured={updateThumbnail}
            onSendToCapture={handleSendToCapture}
          />
        </KeepAlive>

        <KeepAlive show={page === 'image-to-video'} where='image-to-video' asFlex>
          <ImageToVideoPage
            apiKey={apiKey}
            onGenerated={entry => addEntryAndTrackFiled({ ...entry, originSurface: entry.originSurface || 'image-to-video' })}
            {...commonProps}
            onSpend={(usd,meta?:CreativeSpendMeta)=>{if(meta?.creative)void creativeSink.report('xai',usd,meta,delta=>onSpend(delta,{ledger:false})).catch(error=>console.error('Creative receipt projection failed',error));else onSpend(usd);}}
            injectedPrompt={promptFor('image-to-video')}
            injectedImageUri={page === 'image-to-video' ? injectedImageUri : ''}
            onImageConsumed={() => setInjectedImageUri('')}
            onThumbnailCaptured={updateThumbnail}
            onSendToCapture={handleSendToCapture}
          />
        </KeepAlive>

        <KeepAlive show={page === 'reference-to-video'} where='reference-to-video' asFlex>
          <ReferenceToVideoPage
            apiKey={apiKey}
            onGenerated={entry => addEntryAndTrackFiled({ ...entry, originSurface: entry.originSurface || 'reference-to-video' })}
            {...commonProps}
            onSpend={(usd,meta?:CreativeSpendMeta)=>{if(meta?.creative)void creativeSink.report('xai',usd,meta,delta=>onSpend(delta,{ledger:false})).catch(error=>console.error('Creative receipt projection failed',error));else onSpend(usd);}}
            injectedPrompt={promptFor('reference-to-video')}
            injectedImageUri={page === 'reference-to-video' ? injectedImageUri : ''}
            injectedImageSlot={injectedImageSlot}
            onImageConsumed={() => { setInjectedImageUri(''); setInjectedImageSlot(null); }}
            injectedImageUris={page === 'reference-to-video' ? injectedImageUris : []}
            onImagesConsumed={() => setInjectedImageUris([])}
            injectedReferenceCollectionId={page === 'reference-to-video' ? injectedReferenceCollectionId : ''}
            onReferenceCollectionConsumed={() => setInjectedReferenceCollectionId('')}
          />
        </KeepAlive>

        <KeepAlive show={page === 'video-composer'} where='video-composer' asFlex>
          <VideoComposerPage
            apiKey={apiKey}
            onGenerated={entry => addEntryAndTrackFiled({ ...entry, originSurface: entry.originSurface || 'video-composer' })}
            onSavePrompt={text => savePrompt(text, 'video-composer' as never)}
            injectedPrompt={promptFor('video-composer')}
            onPromptConsumed={() => setInjectedPrompt('')}
            onSpend={onSpend}
            enqueueGeneration={enqueueGeneration}
            queueCounts={queueCounts}
            injectedStartUri={page === 'video-composer' ? videoComposerStartUri : ''}
            injectedEndUri={page === 'video-composer' ? videoComposerEndUri : ''}
            onInjectedStartConsumed={() => setVideoComposerStartUri('')}
            onInjectedEndConsumed={() => setVideoComposerEndUri('')}
            onSendToCapture={handleSendToCapture}
            onContinueVideo={videoUrl => handleSendToContinue(videoUrl)}
          />
        </KeepAlive>

        <KeepAlive show={page === 'video-continue'} where='video-continue' asFlex>
          <VideoContinuePage
            apiKey={apiKey}
            onGenerated={entry => addEntryAndTrackFiled({ ...entry, originSurface: entry.originSurface || 'video-continue' })}
            onSavePrompt={text=>savePrompt(text,'video-continue' as never)}
            onSpend={onSpend}
            enqueueGeneration={enqueueGeneration}
            queueCounts={queueCounts}
            injectedPrompt={promptFor('video-continue')}
            onPromptConsumed={() => setInjectedPrompt('')}
            injectedVideoUrl={page === 'video-continue' ? injectedVideoUrl : ''}
            injectedSourceEntryId={page === 'video-continue' ? videoContinueSourceId : ''}
            onVideoConsumed={() => { setInjectedVideoUrl(''); setVideoContinueSourceId(''); }}
            onSendToCapture={handleSendToCapture}
          />
        </KeepAlive>

        <KeepAlive show={page === 'video-edit'} where='video-edit' asFlex>
          <VideoEditPage
            apiKey={apiKey}
            onGenerated={entry => addEntryAndTrackFiled({ ...entry, originSurface: entry.originSurface || 'video-edit' })}
            {...commonProps}
            injectedPrompt={promptFor('video-edit')}
            injectedVideoUrl={page === 'video-edit' ? injectedVideoUrl : ''}
            onVideoConsumed={() => setInjectedVideoUrl('')}
          />
        </KeepAlive>

        <KeepAlive show={page === 'video-to-frame'} where='video-to-frame' asFlex>
          <VideoToFramePage
            onSendToI2V={handleSendToI2V}
            onSendToI2I={handleSendToI2I}
            onSendToMulti={handleSendToMulti}
            onSendToR2V={handleSendToR2V}
            onGenerated={entry => addEntryAndTrackFiled({ ...entry, originSurface: entry.originSurface || 'video-to-frame' })}
            injectedFrame={page === 'video-to-frame' ? injectedImageUri : ''}
            onFrameConsumed={() => setInjectedImageUri('')}
            injectedVideoUrl={page === 'video-to-frame' ? injectedVideoUrl : ''}
            onVideoConsumed={() => setInjectedVideoUrl('')}
          />
        </KeepAlive>
      </div>
      )}
        </CrashGuard>
      </main>

      {/* v4.1.1: Studio owns its rail rather than wrapping the old chain, which
          could resolve to nothing once HistoryPanel was retired. */}
      {/* Tab sticky. Not on Welcome (no tab to annotate) and not on the Gallery,
          which carries the read-only summary and per-entry notes instead. */}
      {!studioWelcome && page !== 'gallery' && notes[noteScopeKey]?.open && !notes[noteScopeKey]?.collapsed && (
        <StickyNote
          scope={noteScopeKey}
          label={pageMeta.label || 'This tab'}
          note={notes[noteScopeKey]}
          onChange={(patch) => patchNote(noteScopeKey, patch)}
          onCollapse={() => patchNote(noteScopeKey, { collapsed: true })}
          onDismiss={() => patchNote(noteScopeKey, { open: false, text: '' })}
        />
      )}

      <StudioRailHost
        studio={uiMode === 'studio'}
        quiet={accountSurface}
        hide={uiMode === 'studio' && (studioWelcome || !showRail)}
        pageLabel={pageMeta.label || 'Settings'}
        pinned={railPinned}
        onTogglePin={setRailPinned}
        spend={studioSpend}
        spendOverride={page==='hub-test-lab'?<div ref={setTaiUsageRailEl} data-tai-usage-slot/>:undefined}
        queueCount={genQueue.length}
        onControlsSlot={dualControlPage ? setRailControlsSlot : undefined}
        history={(page === 'gallery' || page === 'reference-builder') ? undefined : (
          <HistoryPanel
            compact
            panelTitle="Recent"
            history={history.filter(h => entryOnTab(h, scopeKey)).slice(0, 5)}
            onRemove={removeEntry}
            onClear={clearHistory}
            onRedo={handleRedo}
            // v4.3.9 — the rail's small button now loads the prompt text only.
            // Reuses the Gallery's existing handler rather than growing a
            // second one; staying on the current page is the whole point, so
            // no navigate() when the entry already belongs here.
            onUsePrompt={(entry) => {
              if (!entry.prompt) return;
              if (entryOnTab(entry, scopeKey)) setInjectedPrompt(entry.prompt);
              else handleGalleryUsePrompt(entry);
            }}
            onContinue={entry => { void handleContinue(entry); }}
            onThumbnailCaptured={updateThumbnail}
            loadFull={loadFull}
            onOpenInGallery={(entry) => { setGalleryFocusId(entry.id); navigate('gallery'); }}
            // v4.9 B3 — Edit sends the card's output to the image-edit page of
            // the space you are currently in, not always xAI's. The destination
            // comes from the space registry (C10) rather than a switch here, so
            // a new space wires this up by filling in one field.
            onSendToI2I={SPACES[activeSpace].editPage
              ? (dataUri: string) => {
                  const target = SPACES[activeSpace].editPage as string;
                  if (activeSpace === 'xai') navigate(target as Page);
                  else runSpaceTransition(activeSpace, target as Page);
                  setInjectedImageUri(dataUri);
                }
              : undefined}
          />
        )}
        noteWidget={(page !== 'gallery' && page !== 'reference-builder') ? (
          <StickyWidget
            text={excerpt(notes[noteScopeKey]?.text ?? '', 70)}
            onExpand={() => patchNote(noteScopeKey, { open: true, collapsed: false })}
          />
        ) : undefined}
        emptyNote={"This page's own controls sit in the bar at the bottom of the canvas."}
      >
      {page === 'chat' ? (
        <ChatConfigPanel
          /* v5.2.4.1 — WAS OMITTED, so this rail rendered `provider`'s
             default. It happened to be 'xai' and these ARE the xAI mounts, so
             nothing was visibly wrong — but the rail was agreeing with the
             wire by luck. Every mount now states its provider, and the smoke
             test fails if one stops doing so. */
          provider="xai"
          mcpServers={mcpServers}
          onMcpChange={setMcpServers}
          config={chatConfig}
          onChange={patchChatConfig}
          onNewConversation={resetChat}
          savedSystemPrompts={systemPrompts}
          onSaveSystemPrompt={saveSystemPrompt}
          onDeleteSystemPrompt={deleteSystemPrompt}
          models={CHAT_TAB_MODELS}
          onClearChat={() => setChatMessages([])}
          // v4.5: the schema builder composes an instruction; this is where
          // it lands. Appended, never replacing — a draft in progress is not
          // something to silently discard.
          onAppendPrompt={(t) => setChatInput((chatInput.trim() ? chatInput.trimEnd() + '\n\n' : '') + t)}
        />
      ) : (page === 'comfy-txt2img' || page === 'comfy-img2img' || page === 'comfy-inpaint' || page === 'comfy-sandbox') ? (
        <ComfySettings
          state={comfyState}
          onChange={patchComfy}
          catalog={comfyCatalog}
          connected={comfyConnected}
          mode={page === 'comfy-inpaint' ? 'inpaint' : page === 'comfy-img2img' ? 'img2img' : 'txt2img'}
          onRefresh={() => void refreshComfy()}
          refreshing={comfyRefreshing}
          onDiagnose={() => navigate('comfy-backend')}
          onSaveFaceModel={saveFaceModel}
          sourceNatural={page === 'comfy-inpaint' || page === 'comfy-img2img' ? sourceNatural : null}
        />
      ) : (page === 'forge-txt2img' || page === 'forge-img2img' || page === 'forge-inpaint') ? (
        <ForgeSettings
          state={forgeState}
          onChange={patchForge}
          catalog={forgeCatalog}
          connected={forgeConnected}
          mode={page === 'forge-inpaint' ? 'inpaint' : page === 'forge-img2img' ? 'img2img' : 'txt2img'}
          modules={forgeModules}
          onInsertEmbedding={(token) => setForgeNegative(n => (n ? `${n}, ${token}` : token))}
          onRefresh={() => void refreshForge()}
          refreshing={forgeRefreshing}
          onDiagnose={() => navigate('forge-backend')}
          sourceNatural={page === 'forge-inpaint' || page === 'forge-img2img' ? sourceNatural : null}
        />
      ) : page === 'gpt-code' ? (
        <ChatConfigPanel
          mcpServers={mcpServers}
          onMcpChange={setMcpServers}
          config={gptCodeConfig}
          onChange={patchGptCodeConfig}
          onNewConversation={resetGptCode}
          savedSystemPrompts={systemPrompts}
          onSaveSystemPrompt={saveSystemPrompt}
          onDeleteSystemPrompt={deleteSystemPrompt}
          models={gptCodeCatalog as never}
          onClearChat={() => setGptCodeMessages([])}
          hideWebSearch
          provider="openai"
          presets={OPENAI_CODE_PRESETS as never}
          // v4.5: the schema builder composes an instruction; this is where
          // it lands. Appended, never replacing — a draft in progress is not
          // something to silently discard.
          onAppendPrompt={(t) => setGptCodeInput((gptCodeInput.trim() ? gptCodeInput.trimEnd() + '\n\n' : '') + t)}
        />
      ) : NEW_PROVIDER_PAGES[page as keyof typeof NEW_PROVIDER_PAGES] ? (
        /* ── v6.4.3 (§7) — CONFIG PARITY FOR THE v6.4.2 PROVIDERS ────────────
           v6.4.2 mounted Chat and Code for DeepSeek, Z.ai and Alibaba with no
           rail branch at all, so those six tabs had no Model section, no system
           prompt, no tools and no budget — the rail simply showed the empty
           note. They use the SAME panel as Claude and GPT rather than a fourth
           bespoke one; `provider` is what makes it render each one's real tool
           registry instead of another provider's toggles.

           Model lists come from `resolveRoster`, so a model that is not
           callable on this connection is disabled with its reason rather than
           silently offered — the same seam the Hub and Roundtable pickers use.
           No control is shown that the provider does not support: none of the
           three exposes an effort dial LocAI can set, and GLM-5.3-Flash reasons
           unconditionally, so no thinking switch is invented for them. */
        (() => {
          const space = NEW_PROVIDER_PAGES[page as keyof typeof NEW_PROVIDER_PAGES];
          const tab = newProviderTab(space, page as string);
          const connection = providerConnections.find(c => c.id === space);
          return (
            <ChatConfigPanel
              provider={space}
              mcpServers={mcpServers}
              onMcpChange={setMcpServers}
              config={tab.config}
              onChange={tab.patch}
              onNewConversation={tab.reset}
              savedSystemPrompts={systemPrompts}
              onSaveSystemPrompt={saveSystemPrompt}
              onDeleteSystemPrompt={deleteSystemPrompt}
              models={resolveRoster(space, V642_ROSTERS[space], connection,{surface:'interact'})
                .map(m => ({ id: m.id, label: rosterLabel(m), disabled: !m.eligible, hint: m.detail })) as never}
              onClearChat={() => tab.setMessages([])}
              onAppendPrompt={(t) => tab.setInput((tab.input.trim() ? `${tab.input.trimEnd()}\n\n` : '') + t)}
            />
          );
        })()
      ) : page === 'claude-chat' || page === 'claude-code' ? (
        /* v5.1.0 — Claude's chat and Code tabs share the standard config panel.
           `provider="anthropic"` is what makes the tools section render from
           the registry (web search, URL, code, computer/browser) rather than
           showing another provider's toggles. */
        <ChatConfigPanel
          mcpServers={mcpServers}
          onMcpChange={setMcpServers}
          config={page === 'claude-code' ? claudeCodeConfig : claudeChatConfig}
          onChange={page === 'claude-code' ? patchClaudeCodeConfig : patchClaudeChatConfig}
          onNewConversation={page === 'claude-code' ? resetClaudeCode : resetClaudeChat}
          savedSystemPrompts={systemPrompts}
          onSaveSystemPrompt={saveSystemPrompt}
          onDeleteSystemPrompt={deleteSystemPrompt}
          models={claudeCatalog as never}
          // v5.1.3 — Claude's own chips, not the xAI set with a name swapped.
          // v6.6.5.1 §7 — and mode-aware, like GPT. Claude has one group today,
          // so Coding offers the same chips rather than a borrowed coding voice.
          presets={presetsForConversation('claude', claudeChatSession.mode, PRESET_SETS) as never}
          onClearChat={() => (page === 'claude-code' ? setClaudeCodeMessages([]) : setClaudeChatMessages([]))}
          provider="anthropic"
          onAppendPrompt={(t) => (page === 'claude-code'
            ? setClaudeCodeInput((claudeCodeInput.trim() ? claudeCodeInput.trimEnd() + '\n\n' : '') + t)
            : setClaudeChatInput((claudeChatInput.trim() ? claudeChatInput.trimEnd() + '\n\n' : '') + t))}
        />
      ) : page === 'kimi-chat' ? (
        <ChatConfigPanel
          mcpServers={mcpServers}
          onMcpChange={setMcpServers}
          config={kimiChatConfig}
          onChange={patchKimiChatConfig}
          onNewConversation={resetKimiChat}
          savedSystemPrompts={systemPrompts}
          onSaveSystemPrompt={saveSystemPrompt}
          onDeleteSystemPrompt={deleteSystemPrompt}
          models={kimiCatalog as never}
          onClearChat={() => setKimiChatMessages([])}
          // v4.8 — hideWebSearch removed. It was set when Kimi genuinely had no
          // hosted search, and nobody revisited it once the v4.5 registry said
          // otherwise — so registry and panel disagreed and the registry lost.
          // The echo loop behind it is wired in api.ts: a toggle that does
          // nothing is worse than no toggle at all.
          provider="kimi"
          // v4.5: the schema builder composes an instruction; this is where
          // it lands. Appended, never replacing — a draft in progress is not
          // something to silently discard.
          onAppendPrompt={(t) => setKimiChatInput((kimiChatInput.trim() ? kimiChatInput.trimEnd() + '\n\n' : '') + t)}
        />
      ) : page === 'gpt-chat' ? (
        <ChatConfigPanel
          mcpServers={mcpServers}
          onMcpChange={setMcpServers}
          config={gptChatConfig}
          onChange={patchGptChatConfig}
          onNewConversation={resetGptChat}
          savedSystemPrompts={systemPrompts}
          onSaveSystemPrompt={saveSystemPrompt}
          onDeleteSystemPrompt={deleteSystemPrompt}
          models={gptChatCatalog as never}
          onClearChat={() => setGptChatMessages([])}
          hideWebSearch
          provider="openai"
          // v6.6.5.1 §7 — the preset group follows the CONVERSATION'S MODE, not
          // a page id. The GPT Code page is gone; its Engineer / Reviewer /
          // Debugger / Architect / Refactor set is the original constant from
          // utils/openai.ts, offered again the moment this conversation is
          // switched to Coding. Nothing was rewritten from memory.
          presets={presetsForConversation('gpt', gptChatSession.mode, PRESET_SETS) as never}
          // v4.5: the schema builder composes an instruction; this is where
          // it lands. Appended, never replacing — a draft in progress is not
          // something to silently discard.
          onAppendPrompt={(t) => setGptChatInput((gptChatInput.trim() ? gptChatInput.trimEnd() + '\n\n' : '') + t)}
        />
      ) : page === 'gemini-chat' ? (
        <GeminiChatConfigPanel
          models={geminiModels.chat.length ? geminiModels.chat : FALLBACK_CHAT}
          config={geminiChatConfig}
          presets={presetsFor('gemini', 'chat', PRESET_SETS)}
          savedSystemPrompts={systemPrompts}
          onSaveSystemPrompt={saveSystemPrompt}
          onDeleteSystemPrompt={deleteSystemPrompt}
          onChange={(patch) => setGeminiChatConfig(c => ({ ...c, ...patch }))}
          onNewConversation={resetGeminiChat}
          mcpServers={mcpServers}
          onMcpChange={setMcpServers}
        />
      ) : page === 'code' ? (
        <ChatConfigPanel
          /* v5.2.4.1 — WAS OMITTED, so this rail rendered `provider`'s
             default. It happened to be 'xai' and these ARE the xAI mounts, so
             nothing was visibly wrong — but the rail was agreeing with the
             wire by luck. Every mount now states its provider, and the smoke
             test fails if one stops doing so. */
          provider="xai"
          mcpServers={mcpServers}
          onMcpChange={setMcpServers}
          config={codeConfig}
          onChange={patchCodeConfig}
          onNewConversation={resetCode}
          savedSystemPrompts={systemPrompts}
          onSaveSystemPrompt={saveSystemPrompt}
          onDeleteSystemPrompt={deleteSystemPrompt}
          models={CODE_TAB_MODELS}
          onClearChat={() => setCodeMessages([])}
          // v4.5: the schema builder composes an instruction; this is where
          // it lands. Appended, never replacing — a draft in progress is not
          // something to silently discard.
          onAppendPrompt={(t) => setCodeInput((codeInput.trim() ? codeInput.trimEnd() + '\n\n' : '') + t)}
        />
      ) : (page === 'projects' || page === 'gpt-projects' || page === 'gemini-projects' || page === 'kimi-projects' || page === 'claude-projects' || page === 'compare' || page === 'gallery' || page === 'reference-builder' || page === 'roundtable' || page === 'hub' || page === 'hub-queue' || page === 'hub-ledger' || page === 'hub-account' || page === 'projects-account' || page === 'hub-test-lab') ? (
        /* v4.3.4.2: ProjectWorkspace portals model+tools into this node.
           v4.8.3.2: Compare chat/generate also portal settings here so StudioRail
           hasPanel is true (empty note was showing because studio mode fell through to null).
           v4.10: Gallery and Reference Builder portal their own rail content here too. */
        <div ref={setProjectSettingsRailEl} className="project-settings-rail-host" />
      ) : (
        /* v4.8.4 B5 — this was a SECOND HistoryPanel behind
           `uiMode === 'studio' ? null : …`, unreachable since v4.2. The live
           generations rail is the HistoryPanel passed to StudioRailHost as the
           `history` prop further up; this one only made the rail's children
           look more complicated than they are. */
        null
      )}
      </StudioRailHost>
      {/* Space transition veil — persists for key-entry and every switch */}

      {/* First-visit GPT key modal (only when no key is stored) */}
      {showKeyModal && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 500, background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}
          onClick={() => setShowKeyModal(false)}>
          <div className="card" onClick={e => e.stopPropagation()} style={{ width: 420, maxWidth: '100%' }}>
            <div className="card-title">Connect OpenAI</div>
            <div className="card-subtitle" style={{ marginBottom: 14 }}>
              Paste an API key from platform.openai.com. It's stored only in this
              browser and sent only to api.openai.com — same local-first deal as your xAI key.
            </div>
            <input
              type="password"
              value={keyDraft}
              onChange={e => setKeyDraft(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && keyDraft.trim().startsWith('sk-')) { localStorage.setItem('grok-studio-openai-key', keyDraft.trim()); setOpenaiKey(keyDraft.trim()); setKeyDraft(''); setShowKeyModal(false); runSpaceTransition(pendingSpace); } }}
              placeholder="sk-…"
              autoFocus
              style={{ width: '100%', fontSize: 13, fontFamily: 'var(--font-mono)', padding: '9px 12px', marginBottom: 12 }}
            />
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button className="btn btn-ghost" style={{ fontSize: 12 }} onClick={() => setShowKeyModal(false)}>Cancel</button>
              <button className="btn btn-primary" style={{ fontSize: 12 }}
                disabled={!keyDraft.trim().startsWith('sk-')}
                onClick={() => {
                  const k = keyDraft.trim();
                  localStorage.setItem('grok-studio-openai-key', k);
                  setOpenaiKey(k);
                  setKeyDraft('');
                  setShowKeyModal(false);
                  runSpaceTransition(pendingSpace);
                }}>Enter →</button>
            </div>
          </div>
        </div>
      )}

      {/* v4.10.2 — mounted LAST, deliberately. `.app-backdrop` is z-index:-1
          so it paints behind every in-flow child regardless of DOM order, and
          `.app-shell` uses POSITIONAL selectors (`> *:nth-child(2)` styles the
          sidebar, `> *:nth-child(4)` places the rail in the grid) — inserting
          a first child would have silently shifted both by one. Last costs
          nothing and shifts nothing. */}
      <AppBackdrop />
      {/* v5.0 — the Living Surface. AFTER `AppBackdrop` and at the same
          z-index:-1, so the lattice paints ON the base wash rather than under
          it: equal z-index resolves by DOM order, and the wash is the ground
          the field is drawn on. Still behind every in-flow child, so it
          disturbs no overlay and needs no stacking contest with the rail, the
          composer or any popover. The same `nth-child` reasoning as the two
          layers above applies unchanged — this stays last. */}
      <SurfaceField />
      {/* v5.5.1 — the preview pane. position:fixed, so its place in the DOM does
          not shift the positional grid children above; mounted last for the
          same reason the backdrop is. */}
      {recoveryError && <div role="alert" style={{ position: 'fixed', bottom: 16, left: 16, zIndex: 999, padding: 12, background: 'var(--bg2)', border: '1px solid var(--accent)', borderRadius: 10 }}>Session recovery could not be saved. Export any work you want to keep. <button onClick={() => setRecoveryError(false)}>Dismiss</button></div>}
      <PreviewPane />
      {/* v6.8.5.3 Gate A — the persistent TAI host. Last for the same positional reason; everything it draws outside
          Test Lab is position:fixed, and the full stage is portaled into Test Lab's slot. */}
      <Suspense fallback={null}><TaiAppHost route={page} space={activeSpace} onNavigate={routeLabCommand} xaiApiKey={apiKey} radialContext={radialContext} onTaiImageDraft={onTaiImageDraft} /></Suspense>
    </div>
    </CollectionProvider>
    </PromptDrawerProvider>
    </ControlsSlotProvider>
    </TipsSlotProvider>
  );
}
