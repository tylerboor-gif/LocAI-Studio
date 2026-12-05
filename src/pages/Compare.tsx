import { runCompareGemini } from '../utils/compareGemini';
import { derivedUsd, DERIVED_TITLE } from '../utils/costBasis';
import { fmtUsd } from '../utils/hubCost';
import { Fragment, useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { ComposerReadout, ProviderCard, RailIntro, railSelectStyle, type ReadoutGroup } from '../components/RailSettings';
import { CollectionSlot } from '../components/CollectionSlot';
import { PromptDrawerChip } from '../components/PromptDrawer';
import { ReferencePicker } from '../components/ReferencePicker';
import type { HistoryEntry, ToolId } from '../types';
import { generateTextToImage, generateImage, sendChatMessage } from '../utils/api';
import { IMAGE_MODELS, CHAT_MODELS } from '../types';
import { SourcePanel } from '../components/SourcePanel';
import { OPENAI_CHAT_PRICING, openaiImageUsageReceipt, type OpenAIModelInfo, type OpenAIImageUsageLike } from '../utils/openai';
import { inferenceFetch, settleInferenceResponse } from '../utils/inferenceBroker';
import { newActionId } from '../utils/requestTrace';
import { estimateCost } from '../utils/costs';
import { geminiImage, translateGeminiError, FALLBACK_IMAGE } from '../utils/gemini';
import { ensureCollectionNamed, COMPARE_IMAGE_COLLECTION } from '../utils/chatArchive';
import { useAutoGrow } from '../hooks/useAutoGrow';
import { ToolsSection } from '../components/ChatConfigPanel';
import { McpPanel } from '../components/McpPanel';
import { mcpForRequest, type McpServer } from '../utils/mcp';
import { resolveTemperature, temperatureAudience, effortFor, EFFORT_COPY, type Effort } from '../utils/modelCapabilities';
import { resolveProductionRequest } from '../utils/modelContract';
import { InterleavedTurn, TurnPulse } from '../components/TurnBody';
import type { Speaker } from '../utils/roundtable';
import { setActiveTurn, openTurn, logWork, type TurnCursor } from '../utils/workLog';
import { runToolLoop } from '../utils/toolLoop';
import { approvalScopeFor } from '../utils/providerNames';
import { ApprovalHost } from '../components/ApprovalHost';
import { toolsForRequest } from '../utils/appTools';
import { runClientTool } from '../utils/toolBridge';
import { providerName } from '../utils/providerNames';
import { ExportButton } from '../components/ExportButton';
import { buildResponseNoteEntry } from '../utils/chatArchive';
import { sendClaudeMessage } from '../utils/anthropic';
import { PROVIDER_TINT } from '../providerTints';
import { WorkLogPanel } from '../components/WorkLogPanel';
import { COMPARE_PROVIDERS } from './CompareAccount';
import { DEFAULT_TOOL_ROUNDS } from '../utils/toolCapabilities';
import { snapToolFlags } from '../utils/railFor';
import { rateOrNull } from '../utils/pricing';

// ── Compare (v2.9.5, plan item F2) ───────────────────────────────────────────
// One prompt, two providers, fired simultaneously. xAI controls sit on the
// left in the house black, OpenAI's on the right in GPT teal, and the split
// generate button belongs to all three. Results land in their own pane and are
// archived with their provider stamp so the Gallery keeps the comparison.
// v6.2 — image/chat spend now flows into Request Trace; legacy global spend remains a numeric summary.

interface Props {
  apiKey: string;
  openaiKey: string;
  geminiKey?: string;
  /** C2 (v5.1.2) — absent or empty means Claude simply does not take a seat,
   *  exactly how Kimi behaves. No pane, no request, no error. */
  claudeKey?: string;
  claudeChatModels?: { id: string; label: string }[];
  onGenerated: (entry: HistoryEntry) => void;
  onSavePrompt?: (text: string) => void;
  injectedPrompt?: string;
  onPromptConsumed?: () => void;
  mode?: 't2i' | 'i2i' | 'chat';
  onModeChange?: (m: 't2i' | 'i2i' | 'chat') => void;
  gptChatModels?: OpenAIModelInfo[];
  /**
   * v5.0.5 — the live Gemini chat catalogue, the same list `App.tsx` discovers
   * and hands to the Gemini space.
   *
   * This rail used to carry THREE HARDCODED OPTIONS — 2.5 Flash, 2.5 Pro,
   * 2.0 Flash — while the page's own default was `gemini-3.6-flash`. Because
   * that id was not among its own options, the `<select>` fell back to
   * rendering the first one, so the rail displayed a model that was NOT the
   * one being used. Not a stale list: a lying control.
   *
   * A page must never write its own model vocabulary (rule 2, C10). Optional
   * with an empty default so a caller that has not fetched yet degrades to the
   * current default rather than to a wrong list.
   */
  geminiChatModels?: Array<{
    id: string; label: string;
    /** v5.2.6.1 — carried so this page can PRICE a Gemini reply instead of
     *  reporting $0. Optional: an entry without prices falls back, it does not
     *  print a zero. */
    inputPricePerM?: number; outputPricePerM?: number;
  }>;
  /** v3.10: Kimi joins CHAT ONLY — Moonshot has no image endpoint, so the image
   *  modes stay three-wide rather than showing a pane that explains an absence. */
  kimiKey?: string;
  kimiModels?: Array<{ id: string; label: string }>;
  onSpend?: (amount: number, provider: 'xai' | 'openai' | 'gemini' | 'kimi' | 'anthropic') => void;
  /** v5.2.7.5 — executes an approved app tool, so seats at this table can write
   *  memory like they do in their own spaces. Absent = no client tools here. */
  onRunAppTool?: (name: string, args: Record<string, unknown>) => Promise<string>;
  /** v4.8.2 — shared MCP server list; Compare chat can toggle tools against it. */
  mcpServers?: McpServer[];
  onMcpChange?: (next: McpServer[]) => void;
  /** v4.8.3.1 — portal host in StudioRail for settings (chat + generate). */
  settingsRailEl?: HTMLElement | null;
  /** v4.8.4 — this page is keep-alive mounted. Only the VISIBLE page may portal
   *  into the single shared rail host, or a hidden tab's settings win the node
   *  (that is why Text → Video was offering image models). */
  active?: boolean;
}

// Ids taken from the app's own IMAGE_MODELS catalog — 'grok-imagine-image' IS
// the fast one; there is no '-speed' alias (that 404'd in v2.9.5).
const XAI_MODELS = IMAGE_MODELS.map(m => ({ id: m.id, label: m.label }));
const ASPECTS = ['1:1', '16:9', '9:16', '4:3', '3:4'];
const GPT_MODELS = [
  { id: 'gpt-image-2', label: 'GPT Image 2' },
  { id: 'gpt-image-1.5', label: 'GPT Image 1.5' },
  { id: 'gpt-image-1-mini', label: 'GPT Image 1 Mini' },
];
const GPT_SIZES = ['1024x1024', '1536x1024', '1024x1536'];

const XAI_INK = '#0a0a0a';
const GPT_TEAL = '#0e9384';
const KIMI_CORAL = PROVIDER_TINT.kimi;
/* C2 (v5.1.2) — the DEEPER clay, matching SPEAKER_TINTS. This colour sits
   directly beside Kimi's coral in the pane row and the button stripe, which is
   exactly the adjacency the topbar tab never has. */
const CLAUDE_CLAY = '#a8482a';
const GEMINI_BLUE = '#3b82f6';

function Pane({
  side, tint, label, url, busy, error,
}: { side: string; tint: string; label: string; url: string; busy: boolean; error: string }) {
  return (
    <div style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 7 }}>
        <span style={{
          width: 20, height: 20, borderRadius: 6, background: tint, color: '#fff',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 11, fontWeight: 700, flexShrink: 0,
        }}>{side}</span>
        <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</span>
      </div>
      <div style={{
        position: 'relative', borderRadius: 14, overflow: 'hidden',
        background: 'var(--bg2)', border: `1.5px solid ${url ? tint : 'var(--border)'}`,
        minHeight: 300, display: 'flex', alignItems: 'center', justifyContent: 'center',
        transition: 'border-color 0.2s',
      }}>
        {url ? (
          <img src={url} alt={`${label} result`} style={{ width: '100%', height: 'auto', display: 'block' }} />
        ) : (
          <div style={{ textAlign: 'center', padding: 24 }}>
            <div style={{
              width: 44, height: 44, borderRadius: 13, margin: '0 auto 12px',
              background: tint, color: '#fff', opacity: 0.9,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 20, fontWeight: 700,
            }}>{side}</div>
            <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-dim)', marginBottom: 3 }}>{label}</div>
            <div style={{ fontSize: 11.5, color: 'var(--text-dimmer)' }}>
              {busy ? 'Generating…' : 'Awaiting a prompt'}
            </div>
          </div>
        )}
        {busy && (
          <div style={{
            position: 'absolute', inset: 0, background: 'color-mix(in srgb, var(--bg) 62%, transparent)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(2px)',
          }}>
            <div className="spinner" style={{ width: 26, height: 26 }} />
          </div>
        )}
      </div>
      {error && (
        <div style={{ fontSize: 11, color: 'var(--red, #dc2626)', marginTop: 7, userSelect: 'text', lineHeight: 1.5 }}>{error}</div>
      )}
    </div>
  );
}

function ChatPane({ side, who, images, tint, label, text, busy, error, usage, onSave, turn, toolStatus }: {
  /** DISPLAY GLYPH ONLY — 𝕏, G, ✦, C, K. Never an identity. See `who`. */
  side: string;
  /**
   * ⚠️ v5.3.1 — WHO THIS PANE IS, SPELLED THE WAY THE REST OF THE APP SPELLS IT.
   *
   * `side` is a glyph. v5.2.8.2 handed it to TurnPulse as a `Speaker` and v5.3.0
   * handed it to ApprovalHost as an approval scope, both behind an `as` cast that
   * kept the compiler quiet. The first crashed the entire Compare page the moment
   * a pane went busy — `SPEAKER_META["✦"]` is undefined and `meta.tint` was read
   * unguarded. The second matched nothing: `runClientTool` stamps `anthropic`,
   * and `"C" !== "anthropic"`, so no Compare approval card could ever appear.
   *
   * One prop cannot be both a label and a key. This is the key.
   */
  who: Speaker;
  /** v5.3.2 — pictures this pane generated this round, newest last. */
  images: string[];
  tint: string; label: string; text: string; busy: boolean; error: string;
  /** v5.2.6.1 — this pane's turn in the work log, so tool calls, memory writes
   *  and approvals appear UNDER THE PANE THAT MADE THEM. Five models answering
   *  at once is the one place where an unattributed activity row is useless,
   *  which is why every pane stamps its own. */
  turn?: string;
  toolStatus?: string;
  /** v5.0.4 — files this reply into the Gallery as a text entry, exactly as the
   *  per-provider chat tabs have since v4.8. Absent hides the affordance rather
   *  than showing it inert. */
  onSave?: () => void;
  /** v5.0.2 — `ms` is wall-clock for the whole request. TOTAL, not
   *  time-to-first-token: when you are comparing four engines the question is
   *  "how long until I had the answer", and a fast first token followed by a
   *  slow finish is not a fast model. */
  usage: { inTok: number; outTok: number; cost: number; ms: number } | null;
}) {
  const [saved, setSaved] = useState(false);
  return (
    <div style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 7 }}>
        <span style={{
          width: 20, height: 20, borderRadius: 6, background: tint, color: '#fff',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 11, fontWeight: 700, flexShrink: 0,
        }}>{side}</span>
        <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</span>
        {busy && <span style={{ fontSize: 10.5, color: 'var(--text-dimmer)' }}>thinking…</span>}
        <span style={{ flex: 1 }} />
        {onSave && text && !busy && (
          <button
            onClick={() => { onSave(); setSaved(true); window.setTimeout(() => setSaved(false), 1600); }}
            title="Keep this response in the Gallery"
            style={{
              background: 'none', border: 'none', cursor: 'pointer', padding: '2px 0',
              fontSize: 10.5, color: saved ? 'var(--accent-text)' : 'var(--text-dimmer)',
            }}
          >{saved ? '✓ Saved' : '⌸ Save to Gallery'}</button>
        )}
      </div>
      {/* v5.0.2 — glass. `.pane-glass` supplies the fill, the inset top
          highlight and the lift; the provider tint stays on the border, which
          is what identifies the pane. */}
      <div className="pane-glass" style={{
        borderRadius: 14,
        border: `1.5px solid ${text ? tint : 'var(--border)'}`,
        /* ⚠️ v5.3.2.1 — THE PANE GROWS WITH THE ANSWER.
           `maxHeight: 520` capped every pane at the same height and moved the
           overflow into a nested scroller, so a long reply was readable only
           through a 520px window while the column beside it sat half empty —
           and with pane HISTORY added in v5.3.2 that window now has to hold
           several rounds. The page already scrolls; a second scroller inside it
           was solving a problem the page had solved.
           `minHeight` stays so an empty pane still reads as a column. */
        minHeight: 260, padding: '14px 16px',
        fontSize: 13, lineHeight: 1.65, whiteSpace: 'pre-wrap', wordBreak: 'break-word',
        color: text ? 'var(--text)' : 'var(--text-dimmer)', userSelect: 'text',
        transition: 'border-color 0.2s',
      }}>
        {/* v5.0.4 — RICH TEXT, like every other chat surface in the app.
            This pane rendered raw markdown into a `white-space: pre-wrap` div,
            so a reply full of ###, ** and fenced code arrived as source rather
            than prose — a bad way to judge five models against each other,
            since the one that formats most heavily reads worst. `MessageContent`
            is the same component Chat, Roundtable and Projects already use. */}
        {text ? <InterleavedTurn turn={turn} content={text} /> : (busy ? null : 'Awaiting a prompt')}
        {busy && (
          <TurnPulse speaker={who} live label="Working…" />
        )}
        {busy && <span style={{ opacity: 0.5 }}>▌</span>}
      {images.map((uri, i) => (
        <img key={i} src={uri} alt="" className="cmp-pane-img" />
      ))}
      </div>
      {/* v5.3.0 — THE PANE CAN NOW ANSWER FOR ITSELF.
          Compare offered tools it had no way to approve from 5.2.7.5 until now:
          the card rendered on a hidden chat page and the turn stalled with
          nothing on screen. `ApprovalHost` is the subscriber half of ChatPage's
          card, scoped to this pane, so four panes cannot each show the same
          question. `compact` because a full-width card would break the grid. */}
      <ApprovalHost scope={approvalScopeFor(who)} layout="compact" space="compare" />
      {toolStatus && <div role="status" style={{fontSize:11,marginTop:6,color:'var(--text-dim)'}}>{toolStatus}</div>}
      {usage && (
        <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', marginTop: 6, fontFamily: 'var(--font-mono)' }}>
          {usage.inTok} in · {usage.outTok} out · {(usage.ms / 1000).toFixed(1)}s{usage.cost > 0 ? <span title={DERIVED_TITLE}>{` · ${derivedUsd(fmtUsd(usage.cost))}`}</span> : ''}
        </div>
      )}
      {error && (
        <div style={{ fontSize: 11, color: 'var(--red, #dc2626)', marginTop: 7, userSelect: 'text', lineHeight: 1.5 }}>{error}</div>
      )}
    </div>
  );
}

export interface PaneTurn {
  prompt: string;
  text: string;
  images: string[];
  at: number;
}


/**
 * ⚠️ v5.4.0 — ONE QUESTION, ONE ROW.
 *
 * v5.3.2 gave each pane its own stack with the question repeated as a small label
 * inside every column, so a three-round comparison printed the same prompt
 * fifteen times and the columns stopped lining up. A comparison is a table whose
 * ROWS are questions and whose COLUMNS are models; this renders it that way.
 *
 * Older rounds collapse to the question alone, because the reason to scroll back
 * is to find a question, not to re-read five answers at once.
 */
function PastRounds({ rounds, order, labels }: {
  rounds: Array<{ prompt: string; at: number; answers: Record<string, PaneTurn> }>;
  order: string[];
  labels: Record<string, string>;
}) {
  const [open, setOpen] = useState<number | null>(null);
  if (!rounds.length) return null;
  return (
    <div style={{ marginBottom: 14, display: 'flex', flexDirection: 'column', gap: 6 }}>
      {rounds.map((r, i) => {
        const isOpen = open === i;
        return (
          <div key={r.at + ':' + i}>
            <button
              onClick={() => setOpen(isOpen ? null : i)}
              style={{
                width: '100%', display: 'flex', alignItems: 'baseline', gap: 8,
                padding: '6px 10px', borderRadius: 8, border: '1px solid var(--border)',
                background: isOpen ? 'var(--accent-bg)' : 'var(--bg2)',
                color: isOpen ? 'var(--accent-text)' : 'var(--text-dim)',
                cursor: 'pointer', textAlign: 'left', font: 'inherit', fontSize: 12,
              }}
            >
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10 }}>{i + 1}</span>
              <span style={{
                flex: 1, minWidth: 0, overflow: 'hidden',
                textOverflow: 'ellipsis', whiteSpace: isOpen ? 'normal' : 'nowrap',
              }}>{r.prompt || 'Earlier round'}</span>
              <span aria-hidden style={{ fontSize: 10 }}>{isOpen ? '▾' : '▸'}</span>
            </button>
            {isOpen && (
              <div style={{
                display: 'grid', gap: 6, marginTop: 6,
                gridTemplateColumns: `repeat(${order.length}, minmax(0, 1fr))`,
              }}>
                {order.map(k => (
                  <div key={k} style={{
                    border: '1px solid var(--border)', borderRadius: 10, padding: '8px 9px',
                    fontSize: 11.5, lineHeight: 1.5, minWidth: 0,
                  }}>
                    <div style={{
                      fontFamily: 'var(--font-mono)', fontSize: 9.5,
                      color: 'var(--text-dimmer)', marginBottom: 4,
                    }}>{labels[k] ?? k}</div>
                    {r.answers[k]?.text
                      ? <InterleavedTurn turn={`cmp-h${i}-${k}`} content={r.answers[k].text} />
                      : <span style={{ color: 'var(--text-dimmer)' }}>—</span>}
                    {(r.answers[k]?.images ?? []).map((uri, j) => (
                      <img key={j} src={uri} alt="" className="cmp-pane-img" />
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

const EMPTY_IMGS: string[] = [];

export function ComparePage({ apiKey, openaiKey, geminiKey = '', onGenerated, onSavePrompt, injectedPrompt, onPromptConsumed, mode: modeProp, onModeChange, gptChatModels = [], geminiChatModels = [], kimiKey = '', kimiModels = [], claudeKey = '', claudeChatModels = [], onSpend, mcpServers = [], onMcpChange, settingsRailEl, active = true, onRunAppTool}: Props) {
  const [xaiModel, setXaiModel] = useState(XAI_MODELS[0]?.id ?? 'grok-imagine-image-quality');
  const [aspect, setAspect] = useState('1:1');
  const [gptModel, setGptModel] = useState(GPT_MODELS[0].id);
  const [gptSize, setGptSize] = useState('1024x1024');
  const [gptQuality, setGptQuality] = useState<'auto' | 'low' | 'medium' | 'high'>('auto');

  const [gemBusy, setGemBusy] = useState(false);
  const [gemModel, setGemModel] = useState('gemini-3.1-flash-image');
  /** The work-log turn for the comparison currently on screen. */
  const [compareTurn, setCompareTurn] = useState<string | undefined>(undefined);
  const [gemAspect, setGemAspect] = useState('1:1');
  const [xaiBusy, setXaiBusy] = useState(false);
  const [gptBusy, setGptBusy] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [started, setStarted] = useState(false);
  // v5.0.4 — the mode declarations moved up here from below the tool maps.
  // The workspace record that follows is keyed by mode, and `prompt` is now
  // derived from it — so both have to be declared before the first consumer
  // (`useAutoGrow`, a few lines down) rather than halfway down the component.
  const [modeLocal, setModeLocal] = useState<'t2i' | 'i2i' | 'chat'>('t2i');
  const mode = modeProp ?? modeLocal;
  const setMode = onModeChange ?? setModeLocal;
  void setMode; // sidebar owns switching; kept for uncontrolled use

  /* ── v5.0.4 · t2i, i2i and chat are three independent workspaces ─────────
   *
   * They used to share ONE prompt and ONE set of result URLs, so switching
   * t2i -> i2i carried the previous mode's prompt and its three images across
   * with it: you would land on Image -> Image looking at a text-to-image
   * result sitting above an empty source panel. Every per-provider pair of
   * tabs has always kept its own state; Compare was the outlier.
   *
   * Same family as the v4.8.3 bug where one shared rail host served two modes,
   * and the fix has the same shape: give each mode its own, and let the mode
   * key decide which one is on screen.
   *
   * WHY THIS SHAPE. The derived `prompt` / `setPrompt` / `setXaiUrl` … below
   * keep the exact names and signatures the rest of this 1,100-line file
   * already uses, so nothing downstream changed. That is deliberate: a rename
   * across ~40 call sites to achieve a state split would have been the risky
   * part of an otherwise contained fix.
   *
   * ASYNC COMPLETIONS LAND IN THE RIGHT PLACE FOR FREE. Each handler closes
   * over the `mode` of the render that created it, so a generation started on
   * t2i writes its result to t2i even if you switched to i2i while it ran —
   * which is what you want, and would have needed an explicit ref if the
   * setters read a live value instead. */
  interface Workspace {
    prompt: string;
    xaiUrl: string; gptUrl: string; gemUrl: string;
    xaiErr: string; gptErr: string; gemErr: string;
  }
  const BLANK: Workspace = {
    prompt: '', xaiUrl: '', gptUrl: '', gemUrl: '', xaiErr: '', gptErr: '', gemErr: '',
  };
  const [spaces, setSpaces] = useState<Record<'t2i' | 'i2i' | 'chat', Workspace>>({
    t2i: { ...BLANK }, i2i: { ...BLANK }, chat: { ...BLANK },
  });
  const ws = spaces[mode];
  const patchWs = (part: Partial<Workspace>) =>
    setSpaces(prev => ({ ...prev, [mode]: { ...prev[mode], ...part } }));

  const prompt = ws.prompt;
  const setPrompt = (v: string | ((p: string) => string)) =>
    setSpaces(prev => ({
      ...prev,
      [mode]: { ...prev[mode], prompt: typeof v === 'function' ? v(prev[mode].prompt) : v },
    }));

  const xaiUrl = ws.xaiUrl; const setXaiUrl = (v: string) => patchWs({ xaiUrl: v });
  const gptUrl = ws.gptUrl; const setGptUrl = (v: string) => patchWs({ gptUrl: v });
  const gemUrl = ws.gemUrl; const setGemUrl = (v: string) => patchWs({ gemUrl: v });
  const xaiErr = ws.xaiErr; const setXaiErr = (v: string) => patchWs({ xaiErr: v });
  const gptErr = ws.gptErr; const setGptErr = (v: string) => patchWs({ gptErr: v });
  const gemErr = ws.gemErr; const setGemErr = (v: string) => patchWs({ gemErr: v });

  const consumedRef = useRef('');
  // v4.8.1/4.8.2 — floating composer grows like every other surface
  const chatPromptRef = useRef<HTMLTextAreaElement>(null);
  const genPromptRef = useRef<HTMLTextAreaElement>(null);
  useAutoGrow(chatPromptRef, prompt, 160);
  useAutoGrow(genPromptRef, prompt, 160);

  // v4.8.2 — per-provider hosted tools for side-by-side chat
  type ToolMap = Partial<Record<ToolId, boolean>>;
  /* ⚠️ v5.3.2.1 — COMPARE SNAPS ITS TOOLS, LIKE EVERY OTHER RAIL.
     The v5.2.8.2 snapping work landed in ChatConfigPanel and Compare builds its
     own rail, so a pane left with Computer use on a 5.6 model kept it when the
     model was switched to one that cannot host it — five persisted illegal pairs
     waiting to 400, in the one surface where they would all fire at once.
     `snapToolFlags` is the same helper the Roundtable and Projects use; Gemini's
     persisted key names go through the same map so nothing in storage is
     rewritten. */
  const [xaiTools, setXaiTools] = useState<ToolMap>({});
  const [gptTools, setGptTools] = useState<ToolMap>({});
  const [gemTools, setGemTools] = useState<ToolMap>({});
  const [kimiTools, setKimiTools] = useState<ToolMap>({});
  const [mcpEnabled, setMcpEnabled] = useState(true); // global gate for this compare session

  // v4.8.3.3: chips replace the helper only after the user touches the rail.
  const [chatRailTouched, setChatRailTouched] = useState(false);
  const [genRailTouched, setGenRailTouched] = useState(false);
  const touchChatRail = () => setChatRailTouched(true);
  const touchGenRail = () => setGenRailTouched(true);

  // ── v3.1: Compare grew two more arenas ────────────────────────────────────
  const [sourceUri, setSourceUri] = useState('');
  const [sourceName, setSourceName] = useState('');


  // Chat side. Only parameters ALL THREE providers honour are offered on every side;
  // temperature is xAI-only because GPT-5 and o-series reject a custom value.
  const [xaiChatModel, setXaiChatModel] = useState('grok-4.6');
  const [gptChatModel, setGptChatModel] = useState('gpt-6.1-sol');
  const [xaiEffort, setXaiEffort] = useState<'none' | 'low' | 'medium' | 'high'>('medium');
  const [gptEffort, setGptEffort] = useState<'none' | 'low' | 'medium' | 'high'>('medium');
  const [xaiTemp, setXaiTemp] = useState(0.7);
  /* v6.5.1 — Compare no longer owns a hidden 2048 cap. Each pane resolves
     Auto from the shared model contract at send time. */
  const [systemPrompt, setSystemPrompt] = useState('');
  // v5.0.4 — so a saved reply carries the question that produced it.
  const [lastAsked, setLastAsked] = useState('');
  const [xaiReply, setXaiReply] = useState('');
  const [gptReply, setGptReply] = useState('');
  const [xaiUsage, setXaiUsage] = useState<{ inTok: number; outTok: number; cost: number; ms: number } | null>(null);
  const [kimiToolStatus,setKimiToolStatus]=useState('');
  const [kimiReply, setKimiReply] = useState('');
  const [kimiChatBusy, setKimiChatBusy] = useState(false);
  const [kimiChatErr, setKimiChatErr] = useState('');
  const [kimiChatModel, setKimiChatModel] = useState('kimi-k3');
  const [claudeChatModel, setClaudeChatModel] = useState('claude-sonnet-5');

  const [claudeReply, setClaudeReply] = useState('');
  const [claudeChatBusy, setClaudeChatBusy] = useState(false);
  const [claudeChatErr, setClaudeChatErr] = useState('');
  const [claudeUsage, setClaudeUsage] = useState<{ inTok: number; outTok: number; cost: number; ms: number } | null>(null);
  const [claudeTools, setClaudeTools] = useState<ToolMap>({});
  const [claudeEffort, setClaudeEffort] = useState<Effort>('none');
  // How many engines this mode actually uses. Kimi is chat-only (Moonshot has no
  // image endpoint), so the copy has to follow the mode rather than be swept a
  // third time — this is the fix for "three" appearing where four are running.
  // v3.11: Compare image runs join a "Compare Image" collection, as video runs
  // join "Compare Video" — so a run is filterable and deletable in one gesture.
  const compareCollRef = useRef<string | null>(null);
  useEffect(() => {
    void ensureCollectionNamed(COMPARE_IMAGE_COLLECTION).then(id => { compareCollRef.current = id; });
  }, []);

  const engines = [
    { tint: XAI_INK, glyph: '𝕏' },
    { tint: GPT_TEAL, glyph: 'G' },
    { tint: GEMINI_BLUE, glyph: '✦' },
    // Kimi and Claude are chat-only: neither Moonshot nor Anthropic has an
    // image endpoint. v5.1.3 — Claude was missing from this list entirely,
    // which is why the hero, the button and the placeholders all still said
    // "four" after it joined.
    ...(mode === 'chat' && claudeKey ? [{ tint: CLAUDE_CLAY, glyph: 'C' }] : []),
    ...(mode === 'chat' && kimiKey ? [{ tint: KIMI_CORAL, glyph: 'K' }] : []),
  ];
  const engineCount = engines.length;
  /* ⚠️ v5.1.3 — this was `engineCount === 4 ? 'four' : 'three'`, so FIVE engines
     would have read "three". A binary test standing in for a count is fine
     exactly until the count changes, and it had already changed once. A real
     map cannot go stale silently: an unlisted count falls back to the digit,
     which is ugly and honest rather than confidently wrong. */
  const NUMBER_WORD: Record<number, string> = {
    1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven',
  };
  const engineWord = NUMBER_WORD[engineCount] ?? String(engineCount);
  const EngineWordCap = engineWord.charAt(0).toUpperCase() + engineWord.slice(1);
  const [gptUsage, setGptUsage] = useState<{ inTok: number; outTok: number; cost: number; ms: number } | null>(null);
  // v5.0.2 — Gemini and Kimi were passing `usage={null}` to their panes, so
  // both showed nothing. Neither was a parsing failure: Kimi's usage already
  // arrived through the shared `sendChatMessage` callback and was discarded,
  // and Gemini's `usageMetadata` was simply never read by the client. Nothing
  // here is estimated.
  const [gemUsage, setGemUsage] = useState<{ inTok: number; outTok: number; cost: number; ms: number } | null>(null);
  const [kimiUsage, setKimiUsage] = useState<{ inTok: number; outTok: number; cost: number; ms: number } | null>(null);
  const [xaiChatBusy, setXaiChatBusy] = useState(false);
  const [gptChatBusy, setGptChatBusy] = useState(false);
  const [xaiChatErr, setXaiChatErr] = useState('');
  const [gptChatErr, setGptChatErr] = useState('');
  const [gemReply, setGemReply] = useState('');
  /* ⚠️ v5.3.2 — PICTURES LAND IN THE PANE THAT ASKED FOR THEM.
     `generate_image` already handed every caller an `onImage` sink (v5.1.8) and
     Compare passed none, so a generated picture went to the Gallery and the pane
     said only that it had made one — two of five rendered inline and three did
     not, which read as a provider difference and was a wiring one. Keyed by
     approval scope, the same key the cursors and the hosts use. */
  const [paneImages, setPaneImages] = useState<Record<string, string[]>>({});
  /** v5.3.2 — finished rounds per pane, oldest first. See the snapshot in send(). */
  const [paneHistory, setPaneHistory] = useState<Record<string, PaneTurn[]>>({});

  /* v5.4.0 — the panes each keep their own list; a ROUND is the same index across
     all of them. Derived rather than stored so the send path is untouched: it
     still appends per pane, and this reads it sideways. */
  const roundOrder = useMemo(
    () => ['xai', 'openai', 'gemini', ...(claudeKey ? ['anthropic'] : []), ...(kimiKey ? ['kimi'] : [])],
    [claudeKey, kimiKey],
  );
  const roundLabels: Record<string, string> = {
    xai: 'GROK', openai: 'GPT', gemini: 'GEMINI', anthropic: 'CLAUDE', kimi: 'KIMI',
  };
  const pastRounds = useMemo(() => {
    const depth = Math.max(0, ...roundOrder.map(k => (paneHistory[k] ?? []).length));
    const out: Array<{ prompt: string; at: number; answers: Record<string, PaneTurn> }> = [];
    for (let i = 0; i < depth; i += 1) {
      const answers: Record<string, PaneTurn> = {};
      let prompt = ''; let at = 0;
      for (const k of roundOrder) {
        const t = (paneHistory[k] ?? [])[i];
        if (!t) continue;
        answers[k] = t;
        if (!prompt) prompt = t.prompt;
        at = Math.max(at, t.at);
      }
      out.push({ prompt, at, answers });
    }
    return out;
  }, [paneHistory, roundOrder]);
  /** The question the CURRENT replies answer, captured when the round starts so
   *  a history entry can be labelled with what was actually asked. */
  const lastPromptRef = useRef('');
  const [gemChatBusy, setGemChatBusy] = useState(false);
  const [gemChatErr, setGemChatErr] = useState('');
  /* v5.1.7.1 — the routing alias rather than a pinned version. Compare fires
     five providers at once, so it feels a capacity-limited model first; letting
     Google route to whichever Flash is actually serving is strictly better than
     naming one and hoping. */
  const [gemChatModel, setGemChatModel] = useState('gemini-3.8-flash');

  // v5.3.2.1 — one effect per pane, each snapping only its own map.
  useEffect(() => {
    setXaiTools(t => snapToolFlags('xai', xaiChatModel, t as Record<string, boolean | undefined>) as ToolMap);
  }, [xaiChatModel]);
  useEffect(() => {
    setGptTools(t => snapToolFlags('openai', gptChatModel, t as Record<string, boolean | undefined>) as ToolMap);
  }, [gptChatModel]);
  useEffect(() => {
    setGemTools(t => snapToolFlags(
      'gemini', gemChatModel, t as Record<string, boolean | undefined>,
      { webSearch: 'googleSearch', codeInterpreter: 'codeExecution' },
    ) as ToolMap);
  }, [gemChatModel]);
  useEffect(() => {
    setKimiTools(t => snapToolFlags('kimi', kimiChatModel, t as Record<string, boolean | undefined>) as ToolMap);
  }, [kimiChatModel]);

  useEffect(() => {
    if (!injectedPrompt) { consumedRef.current = ''; return; }
    if (consumedRef.current === injectedPrompt) return;
    consumedRef.current = injectedPrompt;
    setPrompt(injectedPrompt);
    onPromptConsumed?.();
  }, [injectedPrompt, onPromptConsumed]);

  const busy = xaiBusy || gptBusy || gemBusy;

  async function runXai(p: string) {
    setXaiBusy(true); setXaiErr('');
    try {
      let billedCost = estimateCost('text-to-image', undefined, undefined, 1, xaiModel, '1k', xaiModel === 'grok-imagine-image-2.0' ? 'medium' : undefined).high;
      const urls = await generateTextToImage(apiKey, p, {
        model: xaiModel, aspectRatio: aspect,
        onReceipt: receipt => {
          const usd = receipt.usd ?? (receipt.confidence === 'estimated' ? receipt.estimatedUsd : undefined);
          if (usd != null && Number.isFinite(usd)) { billedCost = usd; onSpend?.(usd, 'xai'); }
        },
        ...(xaiModel === 'grok-imagine-image-2.0' ? { quality: 'medium' as const } : {}),
      });
      const url = urls[0] ?? '';
      if (!url) throw new Error('xAI returned no image');
      setXaiUrl(url);
      onGenerated({
        id: crypto.randomUUID(), provider: 'xai', mode: 'text-to-image',
        prompt: p, model: xaiModel, aspectRatio: aspect,
        outputUrl: url, inputImageUrl: '', thumbnailUrl: '',
        timestamp: Date.now(), estimatedCost: billedCost, count: 1,
      } as HistoryEntry);
    } catch (e) {
      setXaiErr(e instanceof Error ? e.message : 'xAI generation failed');
    } finally { setXaiBusy(false); }
  }

  async function runGpt(p: string) {
    setGptBusy(true); setGptErr('');
    try {
      const res = await inferenceFetch({
        actionId: newActionId('compare-openai-image'), surface: 'Compare · GPT Image', provider: 'openai', model: gptModel,
        endpoint: '/openai/v1/images/generations', kind: 'image', estimatedCostUsd: null,
        context: [{ source: 'Prompt', chars: p.trim().length }],
      }, '/openai/v1/images/generations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${openaiKey}` },
        body: JSON.stringify({
          model: gptModel, prompt: p, size: gptSize, n: 1,
          ...(gptQuality !== 'auto' ? { quality: gptQuality } : {}),
        }),
      });
      if (!res.ok) {
        const t = await res.text();
        let msg = `OpenAI rejected the request (${res.status})`;
        try { msg = (JSON.parse(t) as { error?: { message?: string } }).error?.message ?? msg; } catch { /* raw */ }
        throw new Error(msg);
      }
      const data = await res.json() as { data?: Array<{ b64_json?: string }>; usage?: OpenAIImageUsageLike };
      const receipt = openaiImageUsageReceipt(gptModel, data.usage, false);
      settleInferenceResponse(res, receipt);
      const b64 = data.data?.[0]?.b64_json;
      if (!b64) throw new Error('OpenAI returned no image data');
      const url = `data:image/png;base64,${b64}`;
      setGptUrl(url);
      onGenerated({
        id: crypto.randomUUID(), provider: 'openai', mode: 'text-to-image',
        prompt: p, model: gptModel, imageResolution: gptSize,
        outputUrl: url, inputImageUrl: '', thumbnailUrl: '',
        timestamp: Date.now(), estimatedCost: receipt.usd, count: 1,
      } as HistoryEntry);
      if (receipt.usd != null) onSpend?.(receipt.usd, 'openai');
    } catch (e) {
      setGptErr(e instanceof Error ? e.message : 'OpenAI generation failed');
    } finally { setGptBusy(false); }
  }

  async function dataUriToFile(uri: string, name: string): Promise<File> {
    const blob = await fetch(uri).then(r => r.blob());
    return new File([blob], name, { type: blob.type || 'image/png' });
  }

  async function runXaiEdit(p: string) {
    setXaiBusy(true); setXaiErr('');
    try {
      const file = await dataUriToFile(sourceUri, sourceName || 'source.png');
      /* v5.0.4 — MATCHED 1:1 TO THE xAI PAGE'S CALL SITE.
         Compare and `pages/ImageToImage.tsx` have always called the SAME
         `generateImage` in api.ts, so this was never a transport problem — it
         was an argument problem. The xAI page sends
         `{ model, aspectRatio, imageResolution, n, ...(is20 ? { quality } : {}) }`;
         this sent only the first two. Imagine 2.0 is the tiered model
         (low/medium x 1K/2K), and calling a tiered model without its tier is
         what produced the empty 500 on the proxy path. Compare's t2i branch
         already passed `quality` for 2.0 — only i2i was missing it, which is
         why one tab worked and the other didn't.
         THE xAI PAGE IS NOT TOUCHED. This moves toward it, never the reverse. */
      const is20 = xaiModel === 'grok-imagine-image-2.0';
      let billedCost = estimateCost('image-to-image', undefined, undefined, 1, xaiModel, '1k', is20 ? 'medium' : undefined, 1).high;
      const urls = await generateImage(apiKey, p, file, {
        model: xaiModel, aspectRatio: aspect, imageResolution: '1k', n: 1,
        onReceipt: receipt => {
          const usd = receipt.usd ?? (receipt.confidence === 'estimated' ? receipt.estimatedUsd : undefined);
          if (usd != null && Number.isFinite(usd)) { billedCost = usd; onSpend?.(usd, 'xai'); }
        },
        ...(is20 ? { quality: 'medium' as const } : {}),
      });
      const url = urls[0] ?? '';
      if (!url) throw new Error('xAI returned no image');
      setXaiUrl(url);
      onGenerated({
        id: crypto.randomUUID(), provider: 'xai', mode: 'image-to-image',
        prompt: p, model: xaiModel, aspectRatio: aspect,
        outputUrl: url, inputImageUrl: sourceUri, thumbnailUrl: '',
        timestamp: Date.now(), estimatedCost: billedCost, count: 1,
      } as HistoryEntry);
    } catch (e) {
      setXaiErr(e instanceof Error ? e.message : 'xAI edit failed');
    } finally { setXaiBusy(false); }
  }

  async function runGptEdit(p: string) {
    setGptBusy(true); setGptErr('');
    try {
      const blob = await fetch(sourceUri).then(r => r.blob());
      const form = new FormData();
      form.append('model', gptModel);
      form.append('prompt', p);
      form.append('image', blob, sourceName || 'source.png');
      form.append('size', gptSize);
      if (gptQuality !== 'auto') form.append('quality', gptQuality);
      const res = await inferenceFetch({
        actionId: newActionId('compare-openai-image-edit'), surface: 'Compare · GPT Image Edit', provider: 'openai', model: gptModel,
        endpoint: '/openai/v1/images/edits', kind: 'image', estimatedCostUsd: null,
        context: [{ source: 'Prompt', chars: p.trim().length }, { source: 'Input images', items: 1 }],
      }, '/openai/v1/images/edits', {
        method: 'POST', headers: { Authorization: `Bearer ${openaiKey}` }, body: form,
      });
      if (!res.ok) {
        const t = await res.text();
        let msg = `OpenAI rejected the request (${res.status})`;
        try { msg = (JSON.parse(t) as { error?: { message?: string } }).error?.message ?? msg; } catch { /* raw */ }
        throw new Error(msg);
      }
      const data = await res.json() as { data?: Array<{ b64_json?: string }>; usage?: OpenAIImageUsageLike };
      const receipt = openaiImageUsageReceipt(gptModel, data.usage, true);
      settleInferenceResponse(res, receipt);
      const b64 = data.data?.[0]?.b64_json;
      if (!b64) throw new Error('OpenAI returned no image data');
      const url = `data:image/png;base64,${b64}`;
      setGptUrl(url);
      onGenerated({
        id: crypto.randomUUID(), provider: 'openai', mode: 'image-to-image',
        prompt: p, model: gptModel, imageResolution: gptSize,
        outputUrl: url, inputImageUrl: sourceUri, thumbnailUrl: '',
        timestamp: Date.now(), estimatedCost: receipt.usd, count: 1,
      } as HistoryEntry);
      if (receipt.usd != null) onSpend?.(receipt.usd, 'openai');
    } catch (e) {
      setGptErr(e instanceof Error ? e.message : 'OpenAI edit failed');
    } finally { setGptBusy(false); }
  }

  function runChat(p: string) {
    // One clock, started before any request goes out, so the four figures are
    // comparable with each other rather than each measuring from a slightly
    // different moment.
    const t0 = performance.now();
    setLastAsked(p);
    const msgs = [
      ...(systemPrompt.trim() ? [{ role: 'system', content: systemPrompt.trim() }] : []),
      { role: 'user', content: p },
    ];
    // Global session gate: when off, no provider gets MCP this turn.
    const mcpXai = mcpEnabled ? mcpForRequest('xai', mcpServers) : [];
    const mcpGpt = mcpEnabled ? mcpForRequest('openai', mcpServers) : [];

    /* ⚠️ v5.2.6.1 — ONE TURN ID FOR THE WHOLE COMPARISON, not one per pane.
       Four providers answer the same prompt CONCURRENTLY here, and
       `setActiveTurn` is module-level state on the work log — deliberately, per
       its own header, because "exactly one turn streams at a time in one
       conversation". Compare breaks that assumption: four in flight at once
       means whichever pane stamped last would own every row, and rows would
       land under the wrong model. A single id for the round is the honest
       shape: every row belongs to THIS comparison, and the provider tag added
       in 5.2.6 already says which model produced it.
       Per-pane attribution needs the log to carry a turn per request rather
       than per app, which is a change to the bus and not to this page. */
    /* ── ⚠️ v5.2.8 · THE CONTINUATION MACHINERY, FOR COMPARE ────────────────
       Claude, Kimi and Gemini got memory here in 5.2.7.5 because their
       transports run their own tool loop. xAI and GPT do not: they REPORT a
       call and expect the caller to answer it against a held response id — the
       machinery that lives in ChatPage. Without it they were left toolless.
       This is that machinery, reduced to what a comparison pane actually needs.
       It differs from ChatPage's in two deliberate ways:
        · NO APPROVAL CARDS. Four models answer at once here; four modal cards
          racing each other is not a decision, it is an obstacle. So only tools
          that auto-run under rule 8b — memory — are offered, and anything else
          is declined with a reason the model can read. Nothing spends money or
          touches the archive without a press, which is the rule the cards
          exist to enforce.
        · EVERY parallel call is answered in ONE continuation, which is the
          contract OpenAI rejects requests for breaking (v5.2.7.3).
       Bounded at two rounds: enough to read a file and write one, short of
       anything that could run away while four panes are live. */
    const runWithTools = async (
      who: 'xai' | 'openai',
      key: string,
      base: string | undefined,
      model: string,
      opts: Record<string, unknown>,
      onDelta: (d: string) => void,
      onUsage: (u: { inputTokens: number; outputTokens: number; cost: number }) => void,
    ) => {
      /* v5.3.0 — this WAS the response-id continuation loop, written out here in
         full. It is now `runToolLoop`, because Roundtable's xAI and GPT seats and
         Projects need exactly the same machinery and the alternative was a third
         and fourth copy of a loop that has caused three separate stalls. The
         behaviour is unchanged: two rounds, every call from one response answered
         in one continuation, no tools offered on the final round. */
      await runToolLoop({
        apiKey: key,
        messages: msgs as never,
        model,
        apiBase: base,
        request: { ...opts, systemPrompt: '', memory: true, trace: { actionId: roundId, surface: 'compare-chat', kind: 'initial' } },
        tools: toolsForRequest(model, base, { memory: true, writer: providerName(who) }),
        maxRounds: 2,
        onRound: (round, names) => logWork({
          kind: 'round', provider: who, model, tool: 'chain',
          title: `Round ${round} — ${names.join(', ')}`,
          detail: 'The turn continued after the tool result rather than ending on it.',
          cursor: cursors[who],
        }),
        onDelta,
        onUsage,
        /* v5.3.0 — the reporting panes get the full set too. They could not
           before for two separate reasons and both are gone: the continuation
           machinery is now `runToolLoop`, and the pane hosts its own approval
           card. `runClientTool` still owns the sandbox rule, the card, the work
           log and the provenance stamp — this only decides who may ask. */
        runTool: (c) => runClientTool({
          name: c.name, args: c.args, provider: who,
          providerLabel: providerName(who), model, run: onRunAppTool,
          cursor: cursors[who],
          // v5.3.2 — the picture lands in the pane that asked for it, not only
          // in the Gallery. Two of five rendered inline before this.
          onImage: (uri) => setPaneImages(p => ({ ...p, [who]: [...(p[who] ?? []), uri] })),
        }),
      });
    };

    const roundId = `cmp-${Date.now()}`;
    /* ⚠️ v5.3.0 — ONE CURSOR PER PANE.
       `setActiveLen` is module state on the work log, so four simultaneous
       streams would have raced and Compare opted out of reporting length at
       all — every Compare row recorded at_len 0 and the disclosure strip could
       not place a row against the text it happened during. `openTurn` gives
       each pane its own handle. `setActiveTurn` stays for the surfaces that are
       genuinely single-stream. */
    /* ⚠️ v5.3.2 — THE PANES KEEP THEIR HISTORY.
       Each pane held one string and a new question overwrote it, so a five-way
       comparison was one-shot: you could not ask a follow-up without losing what
       you were comparing. The live reply stays exactly as it was — this snapshots
       the FINISHED round into a per-pane stack first, which is additive and
       leaves the streaming path untouched.
       Lifted to App alongside the other Compare state, so switching tabs to check
       something does not clear the thing you were checking. */
    const finished = {
      xai: xaiReply, openai: gptReply, gemini: gemReply,
      anthropic: claudeReply, kimi: kimiReply,
    } as Record<string, string>;
    if (Object.values(finished).some(t => t.trim())) {
      setPaneHistory(h => {
        const next = { ...h };
        for (const [k, text] of Object.entries(finished)) {
          if (!text.trim()) continue;
          next[k] = [...(next[k] ?? []), {
            prompt: lastPromptRef.current, text, images: paneImages[k] ?? [], at: Date.now(),
          }];
        }
        return next;
      });
    }
    lastPromptRef.current = prompt;
    setPaneImages({});   // v5.3.2 — a new round starts with no pictures
    const cursors: Record<string, TurnCursor> = {
      xai: openTurn(`${roundId}:xai`),
      openai: openTurn(`${roundId}:openai`),
      anthropic: openTurn(`${roundId}:anthropic`),
      kimi: openTurn(`${roundId}:kimi`),
      gemini: openTurn(`${roundId}:gemini`),
    };
    setActiveTurn(roundId);
    setCompareTurn(roundId);

    setXaiChatBusy(true); setXaiReply(''); setXaiChatErr(''); setXaiUsage(null);
    void runWithTools(
      'xai', apiKey, undefined, xaiChatModel,
      {
        temperature: resolveTemperature('xai', xaiChatModel, xaiTemp), maxTokens: resolveProductionRequest('xai', xaiChatModel, { temperature: xaiTemp, effort: xaiEffort }, 'compare').maxTokens,
        webSearch: !!xaiTools.webSearch,
        xSearch: !!xaiTools.xSearch,
        codeInterpreter: !!xaiTools.codeInterpreter,
        imageGeneration: !!xaiTools.imageGeneration,
        reasoningEffort: xaiEffort,
        mcpServers: mcpXai.length ? mcpXai : undefined,
      },
      (delta) => setXaiReply(r => { const n = r + delta; cursors.xai.setLen(n.length); return n; }),
      (u) => { setXaiUsage({ inTok: u.inputTokens, outTok: u.outputTokens, cost: u.cost, ms: performance.now() - t0 }); onSpend?.(u.cost, 'xai'); setXaiChatBusy(false); },
    ).catch((e: unknown) => {
      setXaiChatErr(e instanceof Error ? e.message : 'xAI chat failed');
      setXaiChatBusy(false);
    });

    if (claudeKey) {
      /* C2/C3 — Claude runs through `sendClaudeMessage`, NOT the shared
         `sendChatMessage`: Anthropic does not speak the OpenAI dialect. Same
         callbacks, so the pane, the usage readout and the spend hook are
         identical to the other four. `maxTokens` is passed explicitly because
         the API requires it. */
      setClaudeChatBusy(true); setClaudeReply(''); setClaudeChatErr(''); setClaudeUsage(null);
      const claudeReq = resolveProductionRequest('anthropic', claudeChatModel, { temperature: xaiTemp, effort: claudeEffort }, 'compare');
      void sendClaudeMessage(
        claudeKey, msgs,
        {
          model: claudeChatModel,
          systemPrompt: '',
          maxTokens: claudeReq.maxTokens ?? 8192,
          thinkingMode: claudeReq.thinkingMode === 'off' ? 'off' : claudeReq.thinkingMode,
          thinkingBudget: claudeReq.thinkingBudget,
          /* ⚠️ v5.3.0 — COMPARE HAS FULL TOOLS, AND THIS IS WHY IT COULD NOT.
             v5.2.7.5 gave the awaiting transports the whole app-tool set on the
             reasoning that they can await a decision and carry on. They can —
             but nothing on this page could MAKE one, because the card's
             subscriber lived inside ChatPage. So `generate_image` from this pane
             raised a card on the hidden claude-chat page and stalled the turn
             with nothing on screen: the same silent stall that comment claimed
             to be avoiding, arrived at from the other direction. The lesson is
             that what decides this is whether a tool needs a card, not whether
             the transport can wait for one.
             Both halves are fixed now. `ApprovalHost` below each pane is the
             subscriber, scoped so four panes cannot show the same question, and
             `runToolLoop` gives the reporting panes the continuation machinery
             that used to exist only in ChatPage. All four panes get the same
             set, on the same terms, answered where you are looking. */
          memory: true,
          clientTools: toolsForRequest(claudeChatModel, '/anthropic', {
            memory: true, writer: 'Claude',
          }) as never,
          onClientTool: (name: string, args: Record<string, unknown>) => runClientTool({
            name, args, provider: 'anthropic', providerLabel: 'Claude',
            model: claudeChatModel, run: onRunAppTool, cursor: cursors.anthropic,
            onImage: (uri) => setPaneImages(p => ({ ...p, anthropic: [...(p.anthropic ?? []), uri] })),
          }),
          temperature: resolveTemperature('anthropic', claudeChatModel, xaiTemp),
          webSearch: !!claudeTools.webSearch,
          urlContext: !!claudeTools.urlContext,
          codeInterpreter: !!claudeTools.codeInterpreter,
          // Filtered for THIS provider before it reaches the wire — the raw
          // store holds disabled servers and ones Anthropic cannot accept.
          mcpServers: mcpForRequest('anthropic', mcpServers),
          trace: { actionId: roundId, surface: 'compare-chat', kind: 'initial' },
        },
        (delta) => setClaudeReply(r => { const n = r + delta; cursors.anthropic.setLen(n.length); return n; }),
        () => {},
        (u) => { setClaudeUsage({ inTok: u.inputTokens, outTok: u.outputTokens, cost: u.cost, ms: performance.now() - t0 }); onSpend?.(u.cost, 'anthropic'); setClaudeChatBusy(false); },
      ).catch((e: unknown) => {
        setClaudeChatErr(e instanceof Error ? e.message : 'Claude chat failed');
        setClaudeChatBusy(false);
      });
    }

    if (kimiKey) {
      setKimiToolStatus(`Web available · ${kimiTools.webSearch||kimiTools.webSearchPro||kimiTools.urlContext?'authorized, unused':'not authorized'}`); setKimiChatBusy(true); setKimiReply(''); setKimiChatErr(''); setKimiUsage(null);
      void sendChatMessage(
        kimiKey, msgs,
        {
          model: kimiChatModel, systemPrompt: '',
          // v5.0.2 — was a hardcoded 0.7, which K3 rejects outright
          // (`invalid temperature: only 1 is allowed for this model`), so the
          // Kimi pane never ran while the other three answered. The registry
          // knows that constraint now; the rail copy used to be the only thing
          // that did.
          temperature: resolveTemperature('kimi', kimiChatModel, xaiTemp), maxTokens: resolveProductionRequest('kimi', kimiChatModel, { temperature: xaiTemp }, 'compare').maxTokens,
          // v5.2.7.5 — see the note on Claude's seat above.
          memory: true,
          /* v5.3.0 — this pane was byte-for-byte the same mistake as Claude's
             above, and easy to miss because the comment explaining the split sat
             only over Claude's seat. 2 of 2, not 1 of 1 — and both are now
             answerable in place. */
          appTools: toolsForRequest(kimiChatModel, '/kimi', { memory: true, writer: 'Kimi' }),
          onClientTool: (name: string, args: Record<string, unknown>) => runClientTool({
            name, args, provider: 'kimi', providerLabel: 'Kimi',
            model: kimiChatModel, run: onRunAppTool, cursor: cursors.kimi,
            onImage: (uri) => setPaneImages(p => ({ ...p, kimi: [...(p.kimi ?? []), uri] })),
          }),
          onToolEvent: e => setKimiToolStatus(e.title),
          webSearch: !!kimiTools.webSearch,
          webSearchPro: !!kimiTools.webSearchPro,
          urlContext: !!kimiTools.urlContext,
          apiBase: '/kimi', costPer1M: rateOrNull('kimi', kimiChatModel), supportsReasoning: true,
          trace: { actionId: roundId, surface: 'compare-chat', kind: 'initial' },
        },
        (delta) => setKimiReply(r => { const n = r + delta; cursors.kimi.setLen(n.length); return n; }),
        () => {},
        (u) => { setKimiUsage(prev=>({ inTok: (prev?.inTok??0)+u.inputTokens, outTok: (prev?.outTok??0)+u.outputTokens, cost:(prev?.cost??0)+u.cost, ms: performance.now() - t0 })); onSpend?.(u.cost, 'kimi'); },
      ).catch((e: unknown) => {
        setKimiChatErr(e instanceof Error ? e.message : 'Kimi chat failed');
      }).finally(()=>setKimiChatBusy(false));
    }

    setGptChatBusy(true); setGptReply(''); setGptChatErr(''); setGptUsage(null);
    void runWithTools(
      'openai', openaiKey, '/openai', gptChatModel,
      {
        temperature: resolveTemperature('openai', gptChatModel, xaiTemp), maxTokens: resolveProductionRequest('openai', gptChatModel, { temperature: xaiTemp, effort: gptEffort }, 'compare').maxTokens,
        webSearch: !!gptTools.webSearch,
        codeInterpreter: !!gptTools.codeInterpreter,
        imageGeneration: !!gptTools.imageGeneration,
        reasoningEffort: gptEffort,
        costPer1M: OPENAI_CHAT_PRICING[gptChatModel] ?? null,
        mcpServers: mcpGpt.length ? mcpGpt : undefined,
      },
      (delta) => setGptReply(r => { const n = r + delta; cursors.openai.setLen(n.length); return n; }),
      (u) => { setGptUsage({ inTok: u.inputTokens, outTok: u.outputTokens, cost: u.cost, ms: performance.now() - t0 }); onSpend?.(u.cost, 'openai'); setGptChatBusy(false); },
    ).catch((e: unknown) => {
      setGptChatErr(e instanceof Error ? e.message : 'OpenAI chat failed');
      setGptChatBusy(false);
    });

    if (geminiKey) {
      setGemChatBusy(true); setGemReply(''); setGemChatErr(''); setGemUsage(null);
      // Gemini tools (googleSearch / codeExecution) are wired through
      // geminiGenerate when those flags exist on the call — pass via any
      // supported options the helper already understands.
      void runCompareGemini({
        key: geminiKey,
        model: gemChatModel,
        prompt: p,
        systemPrompt,
        xaiTemp,
        tools: gemTools,
        // v5.3.2 — the Gemini pane offers the same tools as every other pane (declarations + a real runner).
        functionDeclarations: toolsForRequest(gemChatModel, '/gemini', { memory: true, writer: 'Gemini' }) as never,
        onFunctionCall: (name: string, args: Record<string, unknown>) => runClientTool({
          name, args, provider: 'gemini', providerLabel: 'Gemini',
          model: gemChatModel, run: onRunAppTool, cursor: cursors.gemini,
          onImage: (uri) => setPaneImages(p => ({ ...p, gemini: [...(p.gemini ?? []), uri] })),
        }),
        maxToolRounds: DEFAULT_TOOL_ROUNDS,
        trace: { actionId: roundId, surface: 'compare-chat', kind: 'initial' },
      }).then(({ text, usage, costUsd }) => {
        setGemReply(text || '(empty)');
        /* v5.2.6.1 — priced, at last. The old note was correct when written —
           no Gemini price table existed — but the model catalog has carried
           `inputPricePerM`/`outputPricePerM` since v5.1.7, and the Gemini chat
           tab has been using it. Compare was the last surface still reporting
           $0 for a request that costs money, which quietly made Gemini look
           free next to three priced columns.
           The fallbacks are Flash's published rates and are LABELLED as
           fallbacks rather than presented as a reading (C7.3): a missing
           catalogue entry should degrade to an approximation, not to a zero
           that reads as free. */
        /* v6.7 — settled by the facade from the EXACT dated rate of the model that actually answered (a fallback is
           priced as the fallback). `null` = that model's price is unknown; unknown is not free, so the tokens stay
           visible and the dollar figure stays blank rather than borrowing a neighbour's rate. */
        if (usage && costUsd != null) {
          setGemUsage({ inTok: usage.inputTokens, outTok: usage.outputTokens, cost: costUsd, ms: performance.now() - t0 });
          onSpend?.(costUsd, 'gemini');
        } else if (usage) {
          setGemUsage({ inTok: usage.inputTokens, outTok: usage.outputTokens, cost: Number.NaN, ms: performance.now() - t0 });
        }
        setGemChatBusy(false);
      }).catch((e: unknown) => {
        setGemChatErr(translateGeminiError(e));
        setGemChatBusy(false);
      });
    } else {
      setGemChatErr('Add Gemini key in Gemini → Account');
    }
  }


  async function runGemini(p: string) {
    if (!geminiKey) { setGemErr('Add Gemini key in Gemini → Account'); return; }
    setGemBusy(true); setGemErr(''); setGemUrl('');
    try {
      const blobs: Blob[] = [];
      if (mode === 'i2i' && sourceUri) {
        const r = await fetch(sourceUri);
        blobs.push(await r.blob());
      }
      const outs = await geminiImage({
        key: geminiKey,
        model: gemModel,
        prompt: p,
        sources: blobs.length ? blobs : undefined,
        aspectRatio: gemAspect,
        estimatedUsd: FALLBACK_IMAGE.find(m => m.id === gemModel)?.pricePerImage,
      });
      const url = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.onerror = () => reject(new Error('read failed'));
        r.readAsDataURL(outs[0].blob);
      });
      setGemUrl(url);
      onGenerated({
        id: `cmp-gem-${Date.now()}`,
        provider: 'gemini',
        mode: mode === 'i2i' ? 'image-to-image' : 'text-to-image',
        prompt: p,
        inputImageUrl: sourceUri || '',
        outputUrl: url,
        thumbnailUrl: url,
        model: gemModel,
        timestamp: Date.now(),
        collections: compareCollRef.current ? [compareCollRef.current] : undefined,
        estimatedCost: FALLBACK_IMAGE.find(m => m.id === gemModel)?.pricePerImage,
      });
      const gemImageCost = FALLBACK_IMAGE.find(m => m.id === gemModel)?.pricePerImage;
      if (gemImageCost != null) onSpend?.(gemImageCost, 'gemini');
    } catch (e: any) {
      setGemErr(translateGeminiError(e));
    } finally {
      setGemBusy(false);
    }
  }

  function handleGenerate() {
    const p = prompt.trim();
    if (!p || busy) return;
    setStarted(true); // the hero retires to the topbar once work begins
    // Deliberately NOT awaited together — each pane resolves the moment its own
    // provider answers, so the faster one isn't held hostage by the slower.
    if (mode === 'chat') { runChat(p); return; }
    if (mode === 'i2i') {
      if (!sourceUri) return;
      void runXaiEdit(p);
      void runGptEdit(p);
      void runGemini(p);
      return;
    }
    void runXai(p);
    void runGpt(p);
    void runGemini(p);
  }

  const selectStyle = railSelectStyle;

  // Multi-coloured Ask / Generate button — sacred; shared by both layouts
  const runButton = (
    <button
      onClick={handleGenerate}
      disabled={!prompt.trim() || busy || xaiChatBusy || gptChatBusy || gemChatBusy || kimiChatBusy || (!apiKey && !openaiKey && !geminiKey && !kimiKey && !claudeKey) || (mode === 'i2i' && !sourceUri)}
      title={`Send this prompt to all ${engineWord} providers at once`}
      style={{
        border: 'none', borderRadius: 999, cursor: prompt.trim() && !busy ? 'pointer' : 'not-allowed',
        padding: '10px 22px', fontSize: 13, fontWeight: 700, color: '#fff', flexShrink: 0,
        background: `linear-gradient(90deg, ${engines.map((e, i) => {
          const from = (i / engines.length) * 100;
          const to = ((i + 1) / engines.length) * 100;
          return `${e.tint} ${from}%, ${e.tint} ${to}%`;
        }).join(', ')})`,
        opacity: !prompt.trim() || busy || xaiChatBusy || gptChatBusy || gemChatBusy || (!apiKey && !openaiKey && !geminiKey && !kimiKey && !claudeKey) ? 0.45 : 1,
        transition: 'opacity 0.15s',
      }}>
      {mode === 'chat'
        ? (xaiChatBusy || gptChatBusy || gemChatBusy || kimiChatBusy ? '⧗ Asking all…' : `◇ Ask all ${engineWord}`)
        : busy || gemBusy ? '⧗ Generating…' : mode === 'i2i' ? '◨ Edit in all three' : '✦ Generate all three'}
    </button>
  );

  // ── v4.8.2 chat mode: hero, results, justified settings on glass pill, tools panel ──
  if (mode === 'chat') {
    // v4.8.3.1: settings live in StudioRail via portal — main column only.
    const chatSettings = (
        <div style={{ fontSize: 12, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <RailIntro />
          {/* v5.3.2 — the rail has a work log now, like every chat rail. It never
              did because the panel lives in ChatConfigPanel and Compare builds
              its own rail, and it could not have been added as written: it took
              one provider and this is five. Scoped to all five, so a row from any
              pane is visible from the rail that produced it. */}
          {/* v5.3.2.1 — open by default. It landed collapsed in v5.3.2 and a
              collapsed section reads as an absent one: Ty reported "no work log
              in the Compare rail" while the header sat there showing a count. */}
          <WorkLogPanel provider={COMPARE_PROVIDERS} startOpen />

          {/* Models */}
          <div>
            <div className="field-label" style={{ marginBottom: 8 }}>Models &amp; effort</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ padding: '10px 10px', borderRadius: 10, background: 'var(--bg3)', border: '1px solid var(--border)', borderLeft: `3px solid ${XAI_INK}` }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: XAI_INK, marginBottom: 6 }}>𝕏 xAI</div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <select value={xaiChatModel} onChange={e => { touchChatRail(); setXaiChatModel(e.target.value); }} style={selectStyle(XAI_INK)}>
                    {CHAT_MODELS.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
                  </select>
                  <select value={xaiEffort} onChange={e => { touchChatRail(); setXaiEffort(e.target.value as never); }} style={selectStyle(XAI_INK)} title="Reasoning effort">
                    {['none', 'low', 'medium', 'high'].map(v => <option key={v} value={v}>effort: {v}</option>)}
                  </select>
                </div>
              </div>
              <div style={{ padding: '10px 10px', borderRadius: 10, background: 'var(--bg3)', border: '1px solid var(--border)', borderLeft: `3px solid ${GPT_TEAL}` }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: GPT_TEAL, marginBottom: 6 }}>GPT</div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <select value={gptChatModel} onChange={e => { touchChatRail(); setGptChatModel(e.target.value); }} style={selectStyle(GPT_TEAL)} disabled={!openaiKey}>
                    {(gptChatModels.length ? gptChatModels : [{ id: 'gpt-5.2', label: 'GPT-5.2' }]).map(m => (
                      <option key={m.id} value={m.id}>{m.label}</option>
                    ))}
                  </select>
                  <select value={gptEffort} onChange={e => { touchChatRail(); setGptEffort(e.target.value as never); }} style={selectStyle(GPT_TEAL)} disabled={!openaiKey}>
                    {['none', 'low', 'medium', 'high'].map(v => <option key={v} value={v}>effort: {v}</option>)}
                  </select>
                </div>
              </div>
              <div style={{ padding: '10px 10px', borderRadius: 10, background: 'var(--bg3)', border: '1px solid var(--border)', borderLeft: `3px solid ${GEMINI_BLUE}` }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: GEMINI_BLUE, marginBottom: 6 }}>Gemini</div>
                <select value={gemChatModel} onChange={e => { touchChatRail(); setGemChatModel(e.target.value); }} style={selectStyle(GEMINI_BLUE)} disabled={!geminiKey}>
                  {/* v5.0.5 — from the discovered catalogue, never hardcoded.
                      The fallback is the CURRENT default rather than a legacy
                      list, so an un-fetched catalogue shows the model that is
                      actually in use instead of one that is not. */}
                  {(geminiChatModels.length
                    ? geminiChatModels
                    : [{ id: gemChatModel, label: gemChatModel }]
                  ).map(m => (
                    <option key={m.id} value={m.id}>{m.label}</option>
                  ))}
                </select>
              </div>
              {claudeKey && (
                <div style={{ padding: '10px 10px', borderRadius: 10, background: 'var(--bg3)', border: '1px solid var(--border)', borderLeft: `3px solid ${CLAUDE_CLAY}` }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: CLAUDE_CLAY, marginBottom: 6 }}>Claude</div>
                  <select value={claudeChatModel} onChange={e => { touchChatRail(); setClaudeChatModel(e.target.value); }} style={selectStyle(CLAUDE_CLAY)}>
                    {(claudeChatModels.length ? claudeChatModels : [{ id: claudeChatModel, label: claudeChatModel }]).map(m => (
                      <option key={m.id} value={m.id}>{m.label}</option>
                    ))}
                  </select>
                  {/* v5.1.4 — every other provider card here carries its depth
                      control and Claude's shipped without one, so the rail
                      offered a model and no way to say how hard it should
                      think. Levels come from the registry, so Haiku (which
                      takes no thinking block) correctly offers none. */}
                  {(() => {
                    const pol = effortFor('anthropic', claudeChatModel);
                    if (!pol.levels.length) return null;
                    return (
                      <select value={claudeEffort} onChange={e => { touchChatRail(); setClaudeEffort(e.target.value as typeof claudeEffort); }}
                        style={{ ...selectStyle(CLAUDE_CLAY), marginTop: 6 }}>
                        {pol.levels.map(l => (
                          <option key={l} value={l}>thinking: {EFFORT_COPY[l].label}</option>
                        ))}
                      </select>
                    );
                  })()}
                </div>
              )}
              {kimiKey && (
                <div style={{ padding: '10px 10px', borderRadius: 10, background: 'var(--bg3)', border: '1px solid var(--border)', borderLeft: `3px solid ${KIMI_CORAL}` }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: KIMI_CORAL, marginBottom: 6 }}>Kimi</div>
                  <select value={kimiChatModel} onChange={e => { touchChatRail(); setKimiChatModel(e.target.value); }} style={selectStyle(KIMI_CORAL)}>
                    {(kimiModels.length ? kimiModels : [{ id: 'moonshot-v1-auto', label: 'Kimi' }]).map(m => (
                      <option key={m.id} value={m.id}>{m.label}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          <div>
            <div className="field-label" style={{ marginBottom: 6 }}>Temperature</div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12, color: 'var(--text-dim)' }}>
              <input type="range" min={0} max={2} step={0.1} value={xaiTemp}
                onChange={e => { touchChatRail(); setXaiTemp(Number(e.target.value)); }}
                style={{ flex: 1, accentColor: XAI_INK }} />
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, minWidth: 28 }}>{xaiTemp.toFixed(1)}</span>
            </label>
            {/* v5.0.2 — this caption used to be hand-written, said "only xAI
                uses this", and was the ONLY place in the app that knew which
                models accept a temperature. Meanwhile the request builder sent
                a hardcoded 0.7 to Kimi K3, which rejects anything but 1, so the
                Kimi pane silently never ran. The copy and the code now read the
                same registry, which means this line cannot drift away from what
                is actually on the wire — and it names the models it is talking
                about rather than making the user infer them (C5.6). */}
            {(() => {
              const { honours, ignores } = temperatureAudience([
                { provider: 'xai', model: xaiChatModel, label: 'xAI' },
                { provider: 'openai', model: gptChatModel, label: 'GPT' },
                { provider: 'gemini', model: gemChatModel, label: 'Gemini' },
                ...(kimiKey ? [{ provider: 'kimi' as const, model: kimiChatModel, label: 'Kimi' }] : []),
                ...(claudeKey ? [{ provider: 'anthropic' as const, model: claudeChatModel, label: 'Claude' }] : []),
              ]);
              return (
                <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', marginTop: 4, lineHeight: 1.45 }}>
                  {honours.length > 0 && <>Applies to {honours.join(', ')}.</>}
                  {ignores.map(x => (
                    <div key={x.label}>{x.label}: {x.reason}</div>
                  ))}
                </div>
              );
            })()}
          </div>

          {/* v6.1.1 — no max-token control here either. Four panes sharing one
              token cap made the cheapest model's answer as short as the most
              expensive one's; the per-turn dollar ceiling is the bound. The
              value still exists in state at its model-appropriate default, it
              is just no longer a dial that truncates good answers. */}

          {/* Provider-grouped tools — no repeated bare "Tools" headers */}
          <div style={{ padding: '10px 10px', borderRadius: 10, background: 'var(--bg3)', border: '1px solid var(--border)', borderLeft: `3px solid ${XAI_INK}` }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: XAI_INK, marginBottom: 6 }}>𝕏 xAI tools</div>
            <ToolsSection provider="xai" model={xaiChatModel} label={null} enabled={xaiTools}
              onToggle={(id, next) => { touchChatRail(); setXaiTools(t => ({ ...t, [id]: next })); }}
              accent={XAI_INK} />
          </div>
          <div style={{ padding: '10px 10px', borderRadius: 10, background: 'var(--bg3)', border: '1px solid var(--border)', borderLeft: `3px solid ${GPT_TEAL}` }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: GPT_TEAL, marginBottom: 6 }}>GPT tools</div>
            <ToolsSection provider="openai" model={gptChatModel} label={null} enabled={gptTools}
              onToggle={(id, next) => { touchChatRail(); setGptTools(t => ({ ...t, [id]: next })); }}
              accent={GPT_TEAL} />
          </div>
          <div style={{ padding: '10px 10px', borderRadius: 10, background: 'var(--bg3)', border: '1px solid var(--border)', borderLeft: `3px solid ${GEMINI_BLUE}` }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: GEMINI_BLUE, marginBottom: 6 }}>Gemini tools</div>
            <ToolsSection provider="gemini" model={gemChatModel} label={null} enabled={gemTools}
              onToggle={(id, next) => { touchChatRail(); setGemTools(t => ({ ...t, [id]: next })); }}
              accent={GEMINI_BLUE} />
          </div>
          {claudeKey && (
            <div style={{ padding: '10px 10px', borderRadius: 10, background: 'var(--bg3)', border: '1px solid var(--border)', borderLeft: `3px solid ${CLAUDE_CLAY}` }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: CLAUDE_CLAY, marginBottom: 6 }}>Claude tools</div>
              <ToolsSection provider="anthropic" model={claudeChatModel} label={null} enabled={claudeTools}
                onToggle={(id, on) => { touchChatRail(); setClaudeTools(t => ({ ...t, [id]: on })); }}
                accent={CLAUDE_CLAY} />
            </div>
          )}
          {kimiKey && (
            <div style={{ padding: '10px 10px', borderRadius: 10, background: 'var(--bg3)', border: '1px solid var(--border)', borderLeft: `3px solid ${KIMI_CORAL}` }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: KIMI_CORAL, marginBottom: 6 }}>Kimi tools</div>
              <ToolsSection provider="kimi" model={kimiChatModel} label={null} enabled={kimiTools}
                onToggle={(id, next) => { touchChatRail(); setKimiTools(t => ({ ...t, [id]: next })); }}
                accent={KIMI_CORAL} />
            </div>
          )}

          <div>
            <label style={{
              display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, cursor: 'pointer',
              padding: '8px 10px', borderRadius: 10, background: 'var(--bg3)', border: '1px solid var(--border)',
            }}>
              <input type="checkbox" checked={mcpEnabled} onChange={e => { touchChatRail(); setMcpEnabled(e.target.checked); }} />
              <span>MCP for this session</span>
            </label>
            <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', marginTop: 4, lineHeight: 1.45 }}>
              When on, enabled servers are offered to providers that support them.
            </div>
          </div>

          {onMcpChange && (
            <McpPanel
              provider="xai"
              servers={mcpServers}
              onChange={(next) => { touchChatRail(); onMcpChange(next); }}
              enabledTools={[
                ...Object.entries(xaiTools).filter(([, v]) => v).map(([k]) => k),
                ...Object.entries(gptTools).filter(([, v]) => v).map(([k]) => k),
              ]}
            />
          )}
        </div>
    );

    // v4.8.4 B8 — one group per provider, distributed with space-between, so
    // four providers justify as evenly as three did. The old fixed 3-column
    // grid forced Gemini and Kimi to share the right-hand cell.
    const chatReadout: ReadoutGroup[] = [
      { key: 'xai', tint: XAI_INK, chips: [
        { text: `\u{1D54F} ${xaiChatModel}`, strong: true },
        { text: `effort ${xaiEffort}` },
        { text: `temp ${xaiTemp.toFixed(1)}` },
      ] },
      { key: 'gpt', tint: GPT_TEAL, chips: [
        { text: `GPT ${gptChatModel}`, strong: true },
        { text: `effort ${gptEffort}` },
      ] },
      { key: 'gemini', tint: GEMINI_BLUE, chips: [
        { text: `Gemini ${gemChatModel}`, strong: true },
      ] },
      /* v5.1.4 — Claude's chip used to be nested INSIDE this Kimi group, so the
         row distributed four groups while displaying five providers and the
         last cell carried two names crammed together. `ComposerReadout` spaces
         GROUPS, so a provider that is not its own group cannot be spaced.
         One group per provider is the contract (C4.2); this is what "justified
         edge to edge" was always supposed to mean. */
      ...(claudeKey ? [{ key: 'claude', tint: CLAUDE_CLAY, chips: [
        { text: `Claude ${claudeChatModel}`, strong: true },
        { text: `thinking ${claudeEffort}` },
      ] }] : []),
      ...(kimiKey ? [{ key: 'kimi', tint: KIMI_CORAL, chips: [
        { text: `Kimi ${kimiChatModel}`, strong: true },
      ] }] : []),
      ...(mcpEnabled ? [{ key: 'mcp', tint: 'var(--accent)', chips: [{ text: 'MCP on' }] }] : []),
    ];

    return (
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100%', paddingBottom: 210 }}>
        <div style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
          {/* Hero — full until first ask, then compact (same contract as generate modes) */}
          <div style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            textAlign: 'center', overflow: 'hidden', flexShrink: 0,
            maxHeight: started ? 42 : 200,
            transition: 'max-height 0.45s cubic-bezier(0.4, 0, 0.2, 1)',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: started ? 8 : 14, transition: 'gap 0.45s' }}>
              {engines.map((e, i) => (
                <Fragment key={e.glyph}>
                  {i > 0 && (
                    <span style={{
                      fontSize: started ? 12 : 20, fontWeight: 700, color: 'var(--text-dimmer)',
                      transition: 'font-size 0.45s',
                    }}>vs.</span>
                  )}
                  <span style={{
                    width: started ? 22 : 48, height: started ? 22 : 48, borderRadius: started ? 7 : 14,
                    background: e.tint, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: started ? 12 : 20, fontWeight: 700, transition: 'all 0.45s cubic-bezier(0.4,0,0.2,1)',
                  }}>{e.glyph}</span>
                </Fragment>
              ))}
            </div>
            {!started && (
              <>
                <h1 style={{ fontSize: 24, fontWeight: 700, margin: '16px 0 6px' }}>
                  One prompt. {EngineWordCap} independent answers.
                </h1>
                <div style={{ fontSize: 13, color: 'var(--text-dim)', maxWidth: 440, lineHeight: 1.55 }}>
                  The same question goes to every engine at once. No cross-talk — each pane is its own reply.
                </div>
              </>
            )}
          </div>

          {/* v5.0.4 — export sits with the transcript it exports, matching where
              Chat and Roundtable put theirs (v4.8: "export is a question about
              the transcript").

              A four-way comparison is ONE question and FOUR answers, so the
              bundle is written that way: the prompt once, then each reply as its
              own turn headed by the model that produced it. Exporting four
              separate single-model conversations would lose the only thing that
              made this a comparison. */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 6 }}>
            <ExportButton
              disabled={!xaiReply && !gptReply && !gemReply && !kimiReply && !claudeReply}
              bundle={() => ({
                title: lastAsked.slice(0, 60) || 'Comparison',
                surface: 'Compare · side by side',
                provider: 'compare',
                model: [xaiChatModel, gptChatModel, gemChatModel, ...(claudeKey ? [claudeChatModel] : []), ...(kimiKey ? [kimiChatModel] : [])].join(' · '),
                systemPrompt: systemPrompt.trim(),
                messages: [
                  { role: 'user' as const, content: lastAsked, timestamp: Date.now() },
                  ...([[xaiChatModel, xaiReply], [gptChatModel, gptReply], [gemChatModel, gemReply],
                       ...(claudeKey ? [[claudeChatModel, claudeReply]] : []),
                       ...(kimiKey ? [[kimiChatModel, kimiReply]] : [])] as Array<[string, string]>)
                    .filter(([, reply]) => !!reply)
                    .map(([m, reply]) => ({
                      role: 'assistant' as const,
                      content: `**${m}**\n\n${reply}`,
                      timestamp: Date.now(),
                    })),
                ],
              })}
            />
          </div>

          {/* v5.4.0 — earlier rounds live HERE, above the columns, one row per
              question. See PastRounds for why. */}
          <PastRounds
            rounds={pastRounds}
            order={roundOrder}
            labels={roundLabels}
          />

          {/* Results */}
          <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start', flex: 1, minHeight: 0, marginTop: 8 }}>
            <ChatPane side="𝕏" who="xai" images={paneImages.xai ?? EMPTY_IMGS} tint={XAI_INK} label={xaiChatModel} text={xaiReply} busy={xaiChatBusy} error={xaiChatErr} usage={xaiUsage} turn={compareTurn}
              onSave={() => onGenerated(buildResponseNoteEntry({ provider: 'xai', model: xaiChatModel, text: xaiReply, question: lastAsked, surface: 'Compare · side by side' }))} />
            <ChatPane side="G" who="gpt" images={paneImages.openai ?? EMPTY_IMGS} tint={GPT_TEAL} label={gptChatModel} text={gptReply} busy={gptChatBusy} error={gptChatErr} usage={gptUsage} turn={compareTurn}
              onSave={() => onGenerated(buildResponseNoteEntry({ provider: 'openai', model: gptChatModel, text: gptReply, question: lastAsked, surface: 'Compare · side by side' }))} />
            <ChatPane side="✦" who="gemini" images={paneImages.gemini ?? EMPTY_IMGS} tint={GEMINI_BLUE} label={gemChatModel} text={gemReply} busy={gemChatBusy} error={gemChatErr} usage={gemUsage} turn={compareTurn}
              onSave={() => onGenerated(buildResponseNoteEntry({ provider: 'gemini', model: gemChatModel, text: gemReply, question: lastAsked, surface: 'Compare · side by side' }))} />
            {claudeKey && (
              <ChatPane side="C" who="anthropic" images={paneImages.anthropic ?? EMPTY_IMGS} tint={CLAUDE_CLAY} label={claudeChatModel} text={claudeReply} busy={claudeChatBusy} error={claudeChatErr} usage={claudeUsage} turn={compareTurn}
                onSave={() => onGenerated(buildResponseNoteEntry({ provider: 'anthropic', model: claudeChatModel, text: claudeReply, question: lastAsked, surface: 'Compare · side by side' }))} />
            )}
            {kimiKey && (
              <ChatPane side="K" who="kimi" images={paneImages.kimi ?? EMPTY_IMGS} tint={KIMI_CORAL} label={kimiChatModel} text={kimiReply} busy={kimiChatBusy} error={kimiChatErr} usage={kimiUsage} toolStatus={kimiToolStatus} turn={compareTurn}
                onSave={() => onGenerated(buildResponseNoteEntry({ provider: 'kimi', model: kimiChatModel, text: kimiReply, question: lastAsked, surface: 'Compare · side by side' }))} />
            )}
          </div>

          {/* Floating glass pill */}
          <div className="chat-composer-shell floating-command-bar" data-tai-avoid>
            <div className="chat-composer-pill" style={{ padding: 12 }}>
              {/* v4.8.4 B8 — the system prompt is the OPTIONAL field and was the
                  tallest thing on the pill. It is now a single quiet line that
                  grows only if you write into it; the prompt below gets the
                  height instead. */}
              <textarea
                value={systemPrompt}
                onChange={e => setSystemPrompt(e.target.value)}
                rows={1}
                placeholder={`Optional system prompt — sent identically to all ${engineWord}…`}
                style={{
                  width: '100%', fontSize: 11.5, lineHeight: 1.4, resize: 'none', marginBottom: 6,
                  background: 'transparent', border: 'none', outline: 'none', color: 'var(--text-dim)',
                  fontFamily: 'var(--font-sans)', minHeight: 18, maxHeight: 76, overflowY: 'auto',
                  padding: 0, boxShadow: 'none',
                }}
              />
              <div style={{ height: 1, background: 'var(--border)', opacity: 0.6, margin: '0 0 8px' }} />

              {/* v4.8.4: helper until the rail is touched, then justified chips. */}
              <ComposerReadout
                touched={chatRailTouched}
                helper="Models, temperature, tools and MCP — set in the settings rail →"
                groups={chatReadout}
                style={{ marginBottom: 8 }}
              />

              <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end' }}>
                <textarea
                  ref={chatPromptRef}
                  value={prompt}
                  onChange={e => setPrompt(e.target.value)}
                  /* v5.3.2 — Enter sends, Shift+Enter newlines, same as the
                     Roundtable and every chat composer. ⌘/Ctrl+Enter still works
                     so an existing habit is not punished. The GENERATIVE composer
                     below keeps the old behaviour on purpose: image and video
                     prompts are long and paragraph-shaped, and Enter-to-send
                     there would cost people half-written prompts. */
                  onKeyDown={e => {
                    if (e.key !== 'Enter') return;
                    if (e.shiftKey) return;
                    e.preventDefault();
                    handleGenerate();
                  }}
                  rows={2}
                  placeholder={`Ask all ${engineWord} models the same question…`}
                  style={{
                    flex: 1, background: 'transparent', border: 'none', outline: 'none', resize: 'none',
                    fontSize: 13.5, color: 'var(--text)', fontFamily: 'var(--font-sans)', lineHeight: 1.55,
                    padding: '6px 0', minHeight: 58, maxHeight: 220, overflowY: 'auto', boxShadow: 'none',
                  }}
                />
                {runButton}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 6, flexWrap: 'wrap' }}>
                <PromptDrawerChip />
                <span style={{ flex: 1 }} />
                {/* v4.8.4 B8 — this used to repeat the placeholder verbatim. The
                    affordance is the shortcut; the instruction is the placeholder. */}
                <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', lineHeight: 1.45, textAlign: 'right' }}>
                  Enter to send · Shift+Enter for a new line
                  {!openaiKey && ' · OpenAI key required for GPT pane.'}
                </div>
              </div>
            </div>
          </div>
        </div>
        {active && settingsRailEl && createPortal(chatSettings, settingsRailEl)}
      </div>
    );
  }

  // ── v4.8.2 generate modes (t2i / i2i): glass pill + justified settings ──
  // v4.8.3.1: model/aspect selects live in StudioRail; pill is readout chips only.
  const genSettings = (
    <div style={{ fontSize: 12, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <RailIntro />
      <div className="field-label">Models &amp; output</div>
      <ProviderCard tint={XAI_INK} label={'\u{1D54F} xAI'}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <select value={xaiModel} onChange={e => { touchGenRail(); setXaiModel(e.target.value); }} style={selectStyle(XAI_INK)}>
            {XAI_MODELS.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
          <select value={aspect} onChange={e => { touchGenRail(); setAspect(e.target.value); }} style={selectStyle(XAI_INK)} title="Aspect ratio">
            {ASPECTS.map(a => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>
      </ProviderCard>
      <ProviderCard tint={GPT_TEAL} label="GPT">
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <select value={gptModel} onChange={e => { touchGenRail(); setGptModel(e.target.value); }} style={selectStyle(GPT_TEAL)} disabled={!openaiKey}>
            {GPT_MODELS.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
          <select value={gptQuality} onChange={e => { touchGenRail(); setGptQuality(e.target.value as never); }} style={selectStyle(GPT_TEAL)} disabled={!openaiKey}>
            <option value="auto">quality: auto</option>
            <option value="low">quality: low</option>
            <option value="medium">quality: medium</option>
            <option value="high">quality: high</option>
          </select>
          <select value={gptSize} onChange={e => { touchGenRail(); setGptSize(e.target.value); }} style={selectStyle(GPT_TEAL)} disabled={!openaiKey} title="Output size">
            {GPT_SIZES.map(sz => <option key={sz} value={sz}>{sz}</option>)}
          </select>
        </div>
      </ProviderCard>
      <ProviderCard tint={GEMINI_BLUE} label="Gemini">
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <select value={gemModel} onChange={e => { touchGenRail(); setGemModel(e.target.value); }} style={selectStyle(GEMINI_BLUE)} disabled={!geminiKey}>
            <option value="gemini-3.1-flash-image">Nano Banana 2</option>
            <option value="gemini-3-pro-image">Nano Banana Pro</option>
            <option value="gemini-3.1-flash-lite-image">Nano Banana 2 Lite</option>
          </select>
          <select value={gemAspect} onChange={e => { touchGenRail(); setGemAspect(e.target.value); }} style={selectStyle(GEMINI_BLUE)} disabled={!geminiKey} title="Aspect ratio">
            <option value="1:1">1:1</option>
            <option value="16:9">16:9</option>
            <option value="9:16">9:16</option>
          </select>
        </div>
      </ProviderCard>
      <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', lineHeight: 1.45 }}>
        No tools or MCP here — those are conversation features and belong to the Chat tab.
        The multi-coloured generate button stays on the pill.
      </div>
    </div>
  );

  // Each provider names its own output differently; the readout keeps their
  // vocabularies separate rather than pretending they agree.
  const genReadout: ReadoutGroup[] = [
    { key: 'xai', tint: XAI_INK, chips: [
      { text: `\u{1D54F} ${xaiModel}`, strong: true },
      { text: aspect },
    ] },
    { key: 'gpt', tint: GPT_TEAL, chips: [
      { text: `GPT ${gptModel}`, strong: true },
      { text: gptQuality },
      { text: gptSize },
    ] },
    { key: 'gemini', tint: GEMINI_BLUE, chips: [
      { text: `Gemini ${gemModel}`, strong: true },
      { text: gemAspect },
    ] },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100%', paddingBottom: 200, gap: 12 }}>
      {/* Hero — full until first generate, then compact */}
      <div style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        textAlign: 'center', overflow: 'hidden', flexShrink: 0,
        maxHeight: started ? 42 : 240,
        transition: 'max-height 0.45s cubic-bezier(0.4, 0, 0.2, 1)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: started ? 8 : 14, transition: 'gap 0.45s' }}>
          {engines.map((e, i) => (
            <Fragment key={e.glyph}>
              {i > 0 && (
                <span style={{
                  fontSize: started ? 12 : 22, fontWeight: 700, color: 'var(--text-dimmer)',
                  letterSpacing: '0.02em', transition: 'font-size 0.45s',
                }}>vs.</span>
              )}
              <span style={{
                width: started ? 22 : 52, height: started ? 22 : 52, borderRadius: started ? 7 : 14,
                background: e.tint, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: started ? 12 : 22, fontWeight: 700, transition: 'all 0.45s cubic-bezier(0.4,0,0.2,1)',
              }}>{e.glyph}</span>
            </Fragment>
          ))}
        </div>
        {!started && (
          <>
            <h1 style={{ fontSize: 26, fontWeight: 700, margin: '18px 0 6px' }}>
              One prompt. Three engines.
            </h1>
            <div style={{ fontSize: 13, color: 'var(--text-dim)', maxWidth: 460, lineHeight: 1.6 }}>
              The same words go to all three providers at once. Each result lands in its own
              pane and is archived with its stamp, so the comparison outlives this screen.
            </div>
          </>
        )}
      </div>

      {mode === 'i2i' && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
            <ReferencePicker
              label={sourceUri ? 'Replace from collection' : 'From collection'}
              onPick={(uri) => { setSourceUri(uri); setSourceName('from-collection.png'); }}
            />
            <span style={{ fontSize: 11, color: 'var(--text-dimmer)' }}>
              Load a source from the archive, or drop one below.
            </span>
          </div>
          <SourcePanel
            label="Source image"
            meta={sourceName || 'All three providers edit this same image'}
            previewUrl={sourceUri}
            onFile={(f) => { const r = new FileReader(); r.onload = () => { setSourceUri(String(r.result)); setSourceName(f.name); }; r.readAsDataURL(f); }}
            onDataUri={(uri) => { setSourceUri(uri); setSourceName('injected.png'); }}
            onClear={() => { setSourceUri(''); setSourceName(''); }}
            height={230}
            autoHeight
            placeholder="Drop the image all three engines will edit"
          />
        </>
      )}

      {/* Results above the composer */}
      <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start', flex: 1, minHeight: 0 }}>
        <Pane side="𝕏" tint={XAI_INK} label={mode === 'i2i' ? 'xAI · Imagine edit' : 'xAI · Imagine'} url={xaiUrl} busy={xaiBusy} error={xaiErr} />
        <Pane side="G" tint={GPT_TEAL} label={mode === 'i2i' ? 'OpenAI · GPT Image edit' : 'OpenAI · GPT Image'} url={gptUrl} busy={gptBusy} error={gptErr} />
        <Pane side="✦" tint={GEMINI_BLUE} label={mode === 'i2i' ? 'Gemini · Image edit' : 'Gemini · Image'} url={gemUrl} busy={gemBusy} error={gemErr} />
      </div>

      {/* Floating glass pill */}
      <div className="chat-composer-shell floating-command-bar" data-tai-avoid>
        <div className="chat-composer-pill" style={{ padding: 12 }}>
          <ComposerReadout
            touched={genRailTouched}
            helper="Model and size options — set in the settings rail →"
            groups={genReadout}
            style={{ marginBottom: 10 }}
          />

          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end' }}>
            <textarea
              ref={genPromptRef}
              value={prompt}
              onChange={e => setPrompt(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) handleGenerate(); }}
              rows={2}
              placeholder={mode === 'i2i'
                ? 'Describe the change — all three engines edit the same source…'
                : 'Describe the image — all three providers get exactly this…'}
              style={{
                flex: 1, background: 'transparent', border: 'none', outline: 'none', resize: 'none',
                fontSize: 13.5, color: 'var(--text)', fontFamily: 'var(--font-sans)', lineHeight: 1.55,
                padding: '6px 0', minHeight: 52, maxHeight: 200, overflowY: 'auto', boxShadow: 'none',
              }}
            />
            {runButton}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8, flexWrap: 'wrap' }}>
            <CollectionSlot />
            <PromptDrawerChip />
            {onSavePrompt && (
              <button className="btn btn-ghost" style={{ fontSize: 12 }} disabled={!prompt.trim()}
                onClick={() => { onSavePrompt(prompt.trim()); setSavedFlash(true); setTimeout(() => setSavedFlash(false), 1400); }}>
                {savedFlash ? '✓ Saved' : '💾 Save prompt'}
              </button>
            )}
            <span style={{ flex: 1 }} />
            <span style={{ fontSize: 10.5, color: 'var(--text-dimmer)', textAlign: 'right' }}>
              ⌘/Ctrl + Enter to generate
              {!openaiKey && ' · OpenAI key required for GPT pane.'}
            </span>
          </div>
        </div>
      </div>
      {active && settingsRailEl && createPortal(genSettings, settingsRailEl)}
    </div>
  );
}

