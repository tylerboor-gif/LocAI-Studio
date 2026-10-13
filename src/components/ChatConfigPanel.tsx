import {normalSurfacePriceGate} from '../utils/normalSurfacePricing';
import {activeAlibabaProfile} from '../utils/providerConnections';
import { ProviderStoreTool } from './ProviderStoreTool';
import { SavedPromptControl } from './SavedPromptControl';
import { modelConnectionIssue, subscribeAvailability, getAvailabilityRevision } from '../utils/connectionAvailability';
import { useSyncExternalStore } from 'react';
import { useEffect } from 'react';
import {
  modelConfiguration, EFFORT_COPY, temperatureFor, thinkingFor,
  effortAllowedWithoutThinking, type Provider,
} from '../utils/modelCapabilities';
import { CHAT_MODELS, SYSTEM_PRESETS } from '../types';
import { APP_TOOLS, supportsTools, providerSupportsTools } from '../utils/appTools';
import type { ProviderKey, ToolId } from '../types';
import { toolsFor, unsupportedEnabled } from '../utils/toolCapabilities';
import { snapRail } from '../utils/railFor';
import { SchemaBuilder } from './SchemaBuilder';
import { WorkLogPanel, MemoryPanel } from './WorkLogPanel';
import { capabilityNotesFor, offersMemory } from '../utils/capabilityNotes';
import { providerName } from '../utils/providerNames';
import { McpPanel } from './McpPanel';
import type { McpServer } from '../utils/mcp';
import type { SavedSystemPrompt } from '../types';
import { DEFAULT_TOOL_ROUNDS } from '../utils/toolCapabilities';
import { TurnBudgetSection } from './TurnBudgetSection';

export interface ChatConfig {
  attachmentSearch?: boolean; attachmentFileIds?: string; mapsGrounding?: boolean;
  model: string;
  systemPrompt: string;
  temperature: number;
  maxTokens: number;
  webSearch: boolean;
  webSearchPro?: boolean;
  /** Hosted image-generation tool (Responses API — xAI + OpenAI) */
  imageGeneration?: boolean;
  /** v4.0.1: sandboxed Python via code_interpreter (xAI + OpenAI) */
  codeInterpreter?: boolean;
  /** v4.0.1: X Search — xAI only */
  xSearch?: boolean;
  /** v4.5: RAG over a store on the provider's side (OpenAI / Gemini). */
  fileSearch?: boolean;
  /** v4.5: Gemini only — reads a URL in the message before answering. */
  urlContext?: boolean;
  /** v5.2.8.1 — OpenAI computer tool / Anthropic computer_toolset. HITL. */
  computerUse?: boolean;
  /** v5.3.2 — GPT-6 Astra's Responses tools. See utils/toolCapabilities.ts. */
  applyPatch?: boolean;
  toolSearch?: boolean;
  hostedShell?: boolean;
  skills?: boolean;
  /** v5.2.8.1 — Anthropic browser_toolset. HITL. */
  browserUse?: boolean;
  /** Set by the user; file search is dropped from the request without it. */
  vectorStoreIds?: string;
  fileSearchStore?: string;
  reasoningEffort: import('../utils/modelCapabilities').Effort;
  /** v5.1.5 — Anthropic only, and SEPARATE from effort. Defaults to thinking
   *  on, which is what the 5-series does anyway. */
  thinkingMode?: 'adaptive' | 'off';
  /**
   * v5.2.7.1 — UNDEFINED NOW MEANS ON, like `parallelTools`.
   *
   * The 5.2.2 reasoning — "a model keeping notes without being asked is a
   * surprise" — held while memory was a novelty. It is now the feature the last
   * four builds were spent on, its store is visible and erasable from every
   * Account tab, and every write is in the work log. Off by default made it
   * something you had to remember to switch on in five separate spaces before
   * any test meant anything, which is exactly the trap that made Grok look like
   * it had lost an ability.
   * Explicit `false` still turns it off, per space, and that is the switch.
   */
  memory?: boolean;
  /** v5.2.2 — parallel tool use. Undefined means ON, matching the API. */
  parallelTools?: boolean;
  /** v5.2.4 — how many tool round trips one turn may take. Undefined = the
   *  transport's own default (6 on Anthropic, 4 elsewhere). */
  toolRounds?: number;
  /** v5.2.4 — dollars one turn may spend before it is stopped. 0 or undefined
   *  = no ceiling, which is the pre-5.2.4 behaviour. */
  turnCeiling?: number;
}

interface Props {
  config: ChatConfig;
  onChange: (patch: Partial<ChatConfig>) => void;
  onNewConversation: () => void;
  savedSystemPrompts: SavedSystemPrompt[];
  onSaveSystemPrompt: (name: string, content: string) => void;
  onDeleteSystemPrompt: (id: string) => void;
  /** Models offered on this tab (defaults to the full catalog) */
  models?: typeof CHAT_MODELS;
  /** GPT space: xAI's Responses-API web search doesn't apply */
  hideWebSearch?: boolean;
  /** Which provider this panel is configuring — drives copy and which controls exist */
  provider?: ProviderKey;
  /** Overrides the xAI system-prompt presets (GPT gets its own, differently worded) */
  presets?: typeof SYSTEM_PRESETS;
  /** v4.5: appends composed text to the page's composer. Absent = no builder. */
  onAppendPrompt?: (text: string) => void;
  /** v4.6: empties the transcript and leaves configuration alone. */
  onClearChat?: () => void;
  /** v4.7: remote MCP servers, shared across every tab. Absent = panel hidden. */
  mcpServers?: McpServer[];
  onMcpChange?: (next: McpServer[]) => void;
}

/**
 * The tools switchboard. Reads utils/toolCapabilities.ts and nothing else.
 *
 * Copy rule for every string in here and in the registry: written for someone
 * who does not know what "a tool" is. "Writes and runs Python to work something
 * out" beats "sandboxed code_interpreter execution", and the second sentence
 * carries the caveat that actually bites — usually that it runs on the
 * provider's machine and cannot see your files.
 */

/**
 * v5.2.4.1 — THE AGENTIC SECTION, EXTRACTED.
 *
 * It was written inline in `ChatConfigPanel`, which is every space's rail
 * EXCEPT Gemini's — Gemini has its own panel component, so it had none of the
 * 5.2.2–5.2.4 work: no switches, no budget, no work log, no memory. Ty's "these
 * updates were not extrapolated globally" is exactly that.
 *
 * Extracting it is the fix and the prevention: there is now one place to add a
 * capability and no way for a space to quietly miss one. The budget moved to
 * the TOP of the section — it was below three paragraphs of passive notes,
 * which is where a control goes to be undiscoverable.
 */
export function AgenticSection({ provider, config, onChange }: {
  provider: ProviderKey;
  config: ChatConfig;
  onChange: (patch: Partial<ChatConfig>) => void;
}) {
  const notes = capabilityNotesFor(provider);
  const defaultRounds = DEFAULT_TOOL_ROUNDS;   // v5.3.2 — see toolCapabilities.ts
  return (
    <>
      {(!!notes.switches.length || !!notes.passives.length) && (
        <div className="agentic-behavior" style={{ marginTop: 12, marginBottom: 14, minWidth: 0, overflowWrap: 'anywhere' }}>
          <div className="field-label" style={{ marginBottom: 6 }}>Agentic behaviour</div>

          {/* THE BUDGET FIRST. Rounds bound the SHAPE of a turn, dollars bound
              its COST, and a long cheap turn and a short expensive one both
              need stopping. Six rounds was a spend guard written when a tool
              call meant one image; it is the wrong number for a building
              session and it was not adjustable until 5.2.4. */}
          {/* v5.5.0.2 — extracted so Projects and the Roundtable use the SAME
              control rather than a lookalike. See TurnBudgetSection. */}
          <TurnBudgetSection
            toolRounds={config.toolRounds}
            turnCeiling={config.turnCeiling}
            defaultRounds={defaultRounds}
            onChange={onChange}
          />

          {notes.switches.map(sw => (
            <CapabilitySwitch
              key={sw.id}
              glyph={sw.glyph}
              label={sw.label}
              blurb={sw.blurb}
              hint={sw.hint}
              on={sw.defaultOn ? config[sw.id] !== false : !!config[sw.id]}
              onToggle={next => onChange({ [sw.id]: next } as Partial<ChatConfig>)}
            />
          ))}

          {!!notes.passives.length && (
            <div style={{
              fontSize: 10, color: 'var(--text-dim)', lineHeight: 1.6, marginTop: 8,
              padding: '9px 11px', borderRadius: 'var(--radius)',
              background: 'var(--bg3)', border: '1px solid var(--border)',
            }}>
              <div style={{ fontWeight: 600, fontSize: 10.5, marginBottom: 3 }}>
                {notes.passives.length === 1
                  ? 'One thing that needs no switch'
                  : `${notes.passives.length} things that need no switch`}
              </div>
              {notes.passives.map((n, i) => (
                <p key={n.title} style={{ margin: i === notes.passives.length - 1 ? 0 : '0 0 6px' }}>
                  <b>{n.title}.</b> {n.body}
                </p>
              ))}
            </div>
          )}

          {notes.caveats.map(c => (
            <div key={c} style={{
              fontSize: 9.5, color: 'var(--text-dim)', lineHeight: 1.55, marginTop: 6,
              padding: '7px 9px', borderRadius: 'var(--radius)',
              background: 'color-mix(in srgb, #d97706 12%, transparent)',
              border: '1px solid color-mix(in srgb, #d97706 30%, transparent)',
            }}>⚠ {c}</div>
          ))}
        </div>
      )}

      <div style={{ height: 1, background: 'var(--border)', margin: '2px 0 14px' }} />
      <WorkLogPanel provider={provider} />
      {offersMemory(provider) && <MemoryPanel enabled={!!config.memory} />}
    </>
  );
}

/**
 * v5.2.2 — one capability row. Deliberately the SAME control as the one in
 * `ToolsSection` rather than a second switch design: these sit ten pixels apart
 * in the same rail, and two switches that look different imply a difference
 * that is not there.
 */
export function CapabilitySwitch({ glyph, label, blurb, hint, on, onToggle, disabled }: {
  glyph: string; label: string; blurb: string; hint: string;
  on: boolean; onToggle: (next: boolean) => void; disabled?:boolean;
}) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
      padding: '8px 10px', borderRadius: 'var(--radius)', marginBottom: 6,
      background: 'var(--bg3)', border: '1px solid var(--border)',
    }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontWeight: 500, fontSize: 12 }}>
          <span aria-hidden>{glyph}</span> {label}
        </div>
        <div style={{ fontSize: 10, color: 'var(--text-dimmer)', marginTop: 1, lineHeight: 1.45 }}>
          {blurb}
        </div>
        <div style={{ fontSize: 9.5, color: 'var(--text-dimmer)', marginTop: 3, fontStyle: 'italic' }}>
          {hint}
        </div>
      </div>
      <button
        role="switch"
        aria-checked={on}
        disabled={disabled}
        aria-label={`${label}: ${blurb}`}
        onClick={() => onToggle(!on)}
        style={{
          width: 36, height: 20, borderRadius: 10, flexShrink: 0,
          background: on ? 'var(--accent)' : 'var(--bg)',
          outline: `1.5px solid ${on ? 'var(--accent)' : 'var(--border)'}`,
          border: 'none', cursor: 'pointer', position: 'relative', transition: 'all .15s',
        }}
      >
        <div style={{
          width: 14, height: 14, borderRadius: '50%',
          background: on ? 'var(--accent-contrast)' : 'var(--text-dimmer)',
          position: 'absolute', top: 2, left: on ? 18 : 2, transition: 'left .15s',
        }} />
      </button>
    </div>
  );
}


/**
 * ⚠️ v5.3.2.1 — ONE COMPONENT, EVERY SPACE. THIS WAS INLINE IN THE CHAT RAIL.
 *
 * Projects gained this app's tools in v5.3.1 — memory, images, notes, all of
 * them — and its rail went on saying "This model has no built-in tools", which
 * is true about HOSTED tools and silent about the ones the model can actually
 * use. Ty watched Claude generate an image in a Project whose rail said it
 * could not. A capability with no visible surface is indistinguishable from one
 * that was never built, which is the exact sentence the block below already
 * carried — written when the same thing happened to the chat rail.
 *
 * So it moves out. The chat rail, Projects and the Roundtable render the same
 * component from the same registry, and the next surface to gain app tools
 * cannot forget to mention them.
 */
export function AppToolsSection({ provider, model, apiBase }: {
  provider: ProviderKey;
  model: string;
  /** Proxy prefix, so the section asks the same question the request will. */
  apiBase: string | undefined;
}) {
  if (!supportsTools(model) || !providerSupportsTools(apiBase)) return null;
  return (
    <div className="agentic-behavior" style={{ marginTop: 12, marginBottom: 14, minWidth: 0, overflowWrap: 'anywhere' }}>
      <div className="field-label" style={{ marginBottom: 6 }}>This app&rsquo;s tools</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {APP_TOOLS.map(t => (
          <div key={t.name} style={{
            display: 'flex', gap: 8, alignItems: 'flex-start',
            padding: '7px 9px', borderRadius: 8,
            background: 'var(--bg3)', border: '1px solid var(--border)',
          }}>
            <span style={{ fontSize: 12, lineHeight: 1.3 }}>{t.icon}</span>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 11, fontWeight: 600 }}>{t.title}</div>
              <div style={{ fontSize: 9.5, color: 'var(--text-dimmer)', lineHeight: 1.45 }}>
                {t.name === 'generate_image' && (provider === 'anthropic' || provider === 'kimi')
                  ? 'This space has no image model of its own. Ask in plain language and a card appears — the picture is made by a neighbour that does (xAI Imagine), billed to that neighbour, after you press Run.'
                  : t.description}
              </div>
            </div>
          </div>
        ))}
      </div>
      <div style={{ fontSize: 9.5, color: 'var(--text-dimmer)', marginTop: 6, lineHeight: 1.5 }}>
        Ask for one in plain language — there is no switch and no slash command.
        A card appears naming the tool and what it would do, with the arguments
        editable, and <strong>nothing runs unless you press Run</strong>.
      </div>
    </div>
  );
}

export function ToolsSection({ provider, enabled, onToggle, hideWebSearch, configured, onConfigure, accent, label = 'Tools', model }: {
  provider: ProviderKey;
  /** v4.7 — a plain map rather than a ChatConfig, so Projects can share this
   *  component instead of keeping the hand-rolled copy that had already
   *  drifted away from it. */
  enabled: Partial<Record<ToolId, boolean>>;
  onToggle: (id: ToolId, next: boolean) => void;
  hideWebSearch?: boolean;
  configured?: Partial<Record<string, unknown>>;
  /**
   * ⚠️ v5.3.2.2 — SOMEWHERE TO SUPPLY THE CONFIG A TOOL REQUIRES.
   *
   * `requiresConfig` disables a toggle until its field is set, and for OpenAI's
   * File search that field — `vectorStoreIds` — had nowhere in the rail to be
   * set. So the switch was permanently off with "needs setup first", which is a
   * rail entry that can never be true: exactly the lying control this section
   * exists to prevent. Gemini's File Search had the identical fault until
   * v5.3.2 gave it a store field; this is the same fix for OpenAI's.
   * OpenAI's is a VECTOR STORE on your OpenAI account (`vs_…`) — unrelated to
   * Gemini's, which reads a store on your Google account.
   */
  onConfigure?: (field: string, value: string, toggle?: {id:ToolId; enabled:boolean}) => void;
  accent?: string;
  /** v4.8.3.3 — null hides the section title (parent supplies a provider header). */
  label?: string | null;
  /** v5.2.8.2 — hosted tools are per MODEL. Computer use on Haiku is a 400. */
  model?: string;
}) {
  const specs = toolsFor(provider, model).filter(t => !(hideWebSearch && t.id === 'webSearch'));
  const stale = unsupportedEnabled(provider, enabled, model);
  const tint = accent ?? 'var(--accent)';

  if (!specs.length) {
    return (
      <div style={{ marginBottom: 14 }}>
        {label != null && <div className="field-label" style={{ marginBottom: 8 }}>{label}</div>}
        <div style={{
          fontSize: 11.5, color: 'var(--text-dim)', lineHeight: 1.6,
          padding: '9px 11px', borderRadius: 'var(--radius)',
          background: 'var(--bg3)', border: '1px solid var(--border)',
        }}>
          This model has no built-in tools — it answers from what it already knows.
          It is still a strong reasoner; it just cannot look things up or run code for you.
        </div>
      </div>
    );
  }

  return (
    <div style={{ marginBottom: 14 }}>
      {label != null && <div className="field-label" style={{ marginBottom: 8 }}>{label}</div>}
      {specs.map((t, i) => {
        const on = !!enabled[t.id];
        const blocked = !!t.requiresConfig && !configured?.[t.requiresConfig];
        const cfgField = t.requiresConfig;
        if(cfgField && onConfigure) return <ProviderStoreTool key={t.id} provider={provider} field={cfgField} value={String(configured?.[cfgField]??'')} enabled={on} onChange={(v,next)=>onConfigure(cfgField,v,{id:t.id,enabled:next})} label={t.id==='attachmentSearch'?'Attachments':'Files'}/>;
        return (
          <div key={t.id}>
          <div title={t.detail} style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
            padding: '8px 10px', borderRadius: 'var(--radius)',
            marginBottom: i === specs.length - 1 ? 0 : 6,
            background: 'var(--bg3)', border: '1px solid var(--border)',
            opacity: blocked ? 0.6 : 1,
          }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 500, fontSize: 12 }}>
                <span aria-hidden>{t.glyph}</span> {t.label}
              </div>
              <div style={{ fontSize: 10, color: 'var(--text-dimmer)', marginTop: 1, lineHeight: 1.45 }}>
                {blocked
                  ? `Needs setup first — see Tips for how to connect a store.`
                  : t.blurb}
              </div>
            </div>
            <button
              role="switch"
              aria-checked={on}
              aria-label={`${t.label}: ${t.blurb}`}
              disabled={blocked}
              onClick={() => onToggle(t.id, !on)}
              style={{
                width: 36, height: 20, borderRadius: 10, flexShrink: 0,
                background: on ? tint : 'var(--bg)',
                outline: `1.5px solid ${on ? tint : 'var(--border)'}`,
                border: 'none', cursor: blocked ? 'not-allowed' : 'pointer',
                position: 'relative', transition: 'all .15s',
              }}
            >
              <div style={{
                width: 14, height: 14, borderRadius: '50%',
                background: on ? 'var(--accent-contrast)' : 'var(--text-dimmer)',
                position: 'absolute', top: 2, left: on ? 18 : 2, transition: 'left .15s',
              }} />
            </button>
          </div>
          </div>
        );
      })}

      {/* Nothing is ignored silently — 4.3 of the standing rules, applied to
          capabilities rather than to trimmed history. */}
      {stale.length > 0 && (
        <div style={{
          fontSize: 10.5, color: 'var(--text-dim)', lineHeight: 1.5, marginTop: 7,
          padding: '7px 9px', borderRadius: 'var(--radius)',
          background: 'color-mix(in srgb, #d97706 12%, transparent)',
          border: '1px solid color-mix(in srgb, #d97706 30%, transparent)',
        }}>
          Switched on elsewhere but unavailable here: {stale.join(', ')}. These are not being sent.
        </div>
      )}
    </div>
  );
}

/* `providerSupportsTools` keys on apiBase, which this panel does not receive —
   it knows `provider`. Mapped here rather than widening the prop, so the gate
   stays a single source and this stays a display concern. */
function apiBaseFor(p: string | undefined): string | undefined {
  if (p === 'openai') return '/openai';
  if (p === 'kimi') return '/kimi';
  if (p === 'anthropic') return '/anthropic';
  if (p === 'gemini') return '/gemini';
  return undefined;
}

export function ChatConfigPanel({
  config, onChange, onNewConversation,
  savedSystemPrompts, onSaveSystemPrompt, onDeleteSystemPrompt,
  models = CHAT_MODELS,
  hideWebSearch: _hideWebSearch = false, // retained for call-site compat; tools now keyed by provider
  provider = 'xai',
  onAppendPrompt,
  onClearChat,
  mcpServers,
  onMcpChange,
  presets,
}: Props) {

  const selectedModel = models.find(m => m.id === config.model) ?? models[0];
  const cap = provider as Provider;
  useSyncExternalStore(subscribeAvailability, getAvailabilityRevision, getAvailabilityRevision);

  /* v5.2.8.2 — stored config can be illegal after a model switch (or after
     restoring an older session). Snap once whenever the pair changes; snapRail
     is a no-op when the store is already legal, so this cannot loop. */
  useEffect(() => {
    const patch = snapRail(provider, config.model, {
      model: config.model,
      reasoningEffort: config.reasoningEffort,
      thinkingMode: config.thinkingMode,
      temperature: config.temperature,
      webSearch: config.webSearch,
      webSearchPro: config.webSearchPro,
      xSearch: config.xSearch,
      codeInterpreter: config.codeInterpreter,
      imageGeneration: config.imageGeneration,
      fileSearch: config.fileSearch, attachmentSearch: config.attachmentSearch, mapsGrounding: config.mapsGrounding,
      urlContext: config.urlContext,
      computerUse: config.computerUse,
      browserUse: config.browserUse,
    });
    const needed: Partial<ChatConfig> = {};
    for (const [k, v] of Object.entries(patch)) {
      if (k === 'model') continue;
      if ((config as unknown as Record<string, unknown>)[k] !== v) {
        (needed as Record<string, unknown>)[k] = v;
      }
    }
    if (Object.keys(needed).length) onChange(needed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.model, provider]);

  return (
    <div className="right-panel scrollbar-thin" style={{ fontSize: 12 }}>
      {/* Header */}
      <div className="panel-header">
        <div>
          <div style={{ fontWeight: 700, fontSize: 13 }}>{selectedModel.label}</div>
          <div style={{ fontSize: 10, color: 'var(--text-dimmer)', marginTop: 1 }}>
            ${selectedModel.inputPricePerM}/M in · ${selectedModel.outputPricePerM}/M out
          </div>
        </div>
        <button className="btn btn-ghost btn-icon" onClick={onNewConversation}
          title="New conversation (↺)" style={{ fontSize: 14 }}>↺</button>
        {/* v4.6 — clear the transcript without touching the model, system
            prompt, tools or temperature. `New conversation` resets the lot;
            this is the one people actually reach for mid-session. Confirms
            first, because it is not undoable and sits next to a button that
            looks similar. */}
        {onClearChat && (
          <button
            className="btn btn-ghost btn-icon"
            onClick={() => {
              if (window.confirm('Clear this conversation? Your model, system prompt and tool settings stay as they are.')) {
                onClearChat();
              }
            }}
            title="Clear the messages, keep every setting"
            style={{ fontSize: 13 }}
          >🗑</button>
        )}
      </div>

      <div style={{ padding: '12px 14px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 0 }}>

        {/* Model selector */}
        <div style={{ marginBottom: 14 }}>
          <div className="field-label" style={{ marginBottom: 6 }}>Model</div>
          {models.map(m => (
            /* v5.3.2.2 — a model this build knows but your key does not have is
               shown DISABLED with its reason, not dropped. See OpenAIModelInfo. */
            <button key={m.id}
              disabled={((m as { unavailable?: boolean }).unavailable || !!modelConnectionIssue(provider, m.id) || !normalSurfacePriceGate(provider,m.id,'text',provider==='alibaba'?activeAlibabaProfile()?.region:undefined).ok)}
              title={!normalSurfacePriceGate(provider,m.id,'text',provider==='alibaba'?activeAlibabaProfile()?.region:undefined).ok?normalSurfacePriceGate(provider,m.id,'text',provider==='alibaba'?activeAlibabaProfile()?.region:undefined).detail:((m as { unavailable?: boolean }).unavailable || !!modelConnectionIssue(provider, m.id)) ? 'Not available on your key yet' : undefined}
              onClick={() => onChange(snapRail(provider, m.id, {
                ...config,
                model: m.id,
              }))}
              className={`btn ${config.model === m.id ? 'btn-primary' : 'btn-ghost'}`}
              style={{
                width: '100%', textAlign: 'left', marginBottom: 5, padding: '8px 10px',
                flexDirection: 'column', alignItems: 'flex-start', height: 'auto', gap: 2,
                opacity: ((m as { unavailable?: boolean }).unavailable || !!modelConnectionIssue(provider, m.id)) ? 0.45 : 1,
                cursor: ((m as { unavailable?: boolean }).unavailable || !!modelConnectionIssue(provider, m.id)) ? 'not-allowed' : 'pointer',
              }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: config.model === m.id ? 'var(--accent-contrast)' : 'var(--text)' }}>
                  {m.label}
                </span>
                {m.badge && (
                  <span style={{
                    fontSize: 9, fontWeight: 700, padding: '1px 5px', borderRadius: 3,
                    background: config.model === m.id ? 'var(--accent-contrast)' : 'var(--accent-bg)',
                    color: config.model === m.id ? 'var(--accent)' : 'var(--accent-text)',
                  }}>{m.badge}</span>
                )}
              </div>
              <span style={{
                fontSize: 10, color: config.model === m.id ? 'var(--accent-contrast)' : 'var(--text-dimmer)',
                opacity: config.model === m.id ? 0.85 : 1,
              }}>{modelConnectionIssue(provider, m.id) ?? m.description}</span>
            </button>
          ))}
        </div>

        <div style={{ height: 1, background: 'var(--border)', margin: '2px 0 14px' }} />

        {/* v5.1.1 — Parameters sits with the system prompt now, above Tools.
            Model, instruction and the dials that shape a reply are one
            decision; tools, answer shape and connected servers are a
            different one. It used to be last, below both. */}
        {/* Parameters */}
        <div>
          <div className="field-label" style={{ marginBottom: 10 }}>Parameters</div>

          {/* ── Reasoning effort (v5.1.3 — registry-driven) ────────────────
              Every part of this used to be hand-written: which rungs to show
              (a `provider === 'kimi'` special case beside an xAI default),
              what each one means (a ladder of ternaries whose final `else`
              described xAI), and whether to show it at all (an xAI-catalogue
              flag that no other provider's models carry, which is why Claude
              had no control here at all).
              It now asks `effortFor`. A model with no ladder says so with its
              reason instead of rendering buttons the API would reject. */}
          {(() => {
            const pol = modelConfiguration(cap, config.model, { effort: config.reasoningEffort, temperature: config.temperature, thinkingMode: config.thinkingMode }).effortPolicy;
            if (!pol.levels.length) {
              return pol.reason ? (
                <div style={{ marginBottom: 14, fontSize: 9.5, color: 'var(--text-dimmer)', lineHeight: 1.5 }}>
                  🧠 {pol.reason}
                </div>
              ) : null;
            }
            const current = pol.levels.includes(config.reasoningEffort) ? config.reasoningEffort : pol.fallback;
            return (
              <div style={{ marginBottom: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontSize: 11, color: 'var(--text-dim)' }}>
                  {/* v5.1.4 — Ty asked whether thinking and effort are different
                      controls. They are, and the label now says which one this
                      is. GPT/xAI/Kimi take an EFFORT ENUM the provider
                      interprets. Anthropic takes a THINKING TOKEN BUDGET — a
                      number of tokens it may spend reasoning before it answers,
                      billed as output. Same rung names, genuinely different
                      mechanisms, so calling both "effort" was hiding a real
                      distinction. */}
                  <span title={provider === 'anthropic'
                    ? 'A budget of tokens Claude may spend thinking before it answers. Those tokens are billed as output, and are not shown in the transcript.'
                    : 'How hard the provider is told to think before answering. The provider decides what each level means.'}
                  /* ⚠️ v5.2.8 — WAS ALSO "Extended thinking", which is the name
                     of the control BELOW it. Ty's screenshot shows the phrase
                     twice with different values ("High" and "Adaptive") and no
                     way to tell which does what. This one is the DEPTH; the
                     other is the on/off. Anthropic's own docs call this depth
                     control "effort", so the app should too. */
                  >{provider === 'anthropic' ? 'Thinking effort' : 'Reasoning effort'}</span>
                  <span style={{ fontWeight: 600 }}>{EFFORT_COPY[current].label}</span>
                </div>
                <div style={{ display: 'flex', gap: 3 }}>
                  {pol.levels.map(e => {
                    /* v5.1.5 — with thinking off, Claude caps effort at high;
                       xhigh and max alongside it are a 400. Disabled with the
                       reason rather than left to fail (C5.6). */
                    const blocked = provider === 'anthropic'
                      && config.thinkingMode === 'off'
                      && !effortAllowedWithoutThinking(e);
                    return (
                      <button key={e}
                        className={`btn ${current === e ? 'btn-primary' : 'btn-ghost'}`}
                        style={{ flex: 1, padding: '4px 0', fontSize: 9, opacity: blocked ? 0.4 : 1 }}
                        disabled={blocked}
                        onClick={() => onChange({ reasoningEffort: e })}
                        title={blocked
                          ? 'Not available while extended thinking is off — Claude caps effort at High.'
                          : EFFORT_COPY[e].tip}
                      >{EFFORT_COPY[e].label}</button>
                    );
                  })}
                </div>
                <div style={{ fontSize: 9, color: 'var(--text-dimmer)', marginTop: 4, lineHeight: 1.5 }}>
                  {EFFORT_COPY[current].tip}
                  {provider === 'anthropic' && (
                    <> Sets how many tokens Claude may spend. The API default is High.</>
                  )}
                </div>
              </div>
            );
          })()}

          {/* ── v5.1.5 · EXTENDED THINKING — its own control ─────────────────
              Ty spotted that these are two settings and he was right. v5.1.3
              merged them into one ladder, which made "Off" a lie: omitting the
              thinking field on a 5-series model runs ADAPTIVE thinking, so the
              old Off still spent thinking tokens and still billed them as
              output. They are now what they are on the wire — `thinking` and
              `output_config.effort`, set independently. */}
          {(() => {
            if (provider !== 'anthropic') return null;
            const tp = thinkingFor('anthropic', config.model);
            if (!tp.supported) {
              return tp.reason ? (
                <div style={{ marginBottom: 14, fontSize: 9.5, color: 'var(--text-dimmer)', lineHeight: 1.5 }}>
                  🧠 {tp.reason}
                </div>
              ) : null;
            }
            const on = config.thinkingMode !== 'off';
            return (
              <div style={{ marginBottom: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontSize: 11, color: 'var(--text-dim)' }}>
                  <span title="Whether Claude reasons privately before answering. Those tokens are billed as output and are not shown in the transcript.">Extended thinking</span>
                  <span style={{ fontWeight: 600 }}>{on ? (tp.style === 'adaptive' ? 'Adaptive' : 'On') : 'Off'}</span>
                </div>
                <div style={{ display: 'flex', gap: 3 }}>
                  <button className={`btn ${on ? 'btn-primary' : 'btn-ghost'}`}
                    style={{ flex: 1, padding: '4px 0', fontSize: 9 }}
                    onClick={() => onChange({ thinkingMode: 'adaptive' })}
                    title={tp.style === 'adaptive'
                      ? 'Claude decides how much to think per request. Recommended, and what these models do by default.'
                      : 'Claude thinks before answering, up to the budget set by Effort.'}
                  >{tp.style === 'adaptive' ? 'Adaptive' : 'On'}</button>
                  <button className={`btn ${on ? 'btn-ghost' : 'btn-primary'}`}
                    style={{ flex: 1, padding: '4px 0', fontSize: 9 }}
                    onClick={() => onChange({
                      thinkingMode: 'off',
                      // Snap effort down rather than leaving an invalid pair on
                      // screen: the API would reject xhigh/max with thinking off.
                      ...(effortAllowedWithoutThinking(config.reasoningEffort) ? {} : { reasoningEffort: 'high' as const }),
                    })}
                    title="No private reasoning. Fastest and cheapest, and it caps Effort at High."
                  >Off</button>
                </div>
                <div style={{ fontSize: 9, color: 'var(--text-dimmer)', marginTop: 4, lineHeight: 1.5 }}>
                  {on
                    ? 'Thinking tokens are billed as output. On these models it runs by default — turning it off is a deliberate downgrade.'
                    : 'Off caps Effort at High; Extra and Max need thinking on.'}
                </div>
              </div>
            );
          })()}

          {/* v5.1.3 — the separate "this model has no effort control" card that
              used to sit here is gone. The registry block above already renders
              `pol.reason` when a model has no ladder, and two explanations of
              one fact is how they drift apart. */}

          {/* Temperature — omitted for OpenAI: GPT-5 and o-series reject custom values */}
          {provider !== 'openai' && config.model !== 'claude-haiku-5-5' && (<>
          
          <div style={{ marginBottom: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5, fontSize: 11, color: 'var(--text-dim)' }}>
              <span title="How much the model varies its wording between runs. Low means the same question tends to get the same answer; high means more variety — and more risk of it wandering.">Temperature</span>
              <span style={{ fontWeight: 600, color: 'var(--accent-text)' }}>{config.temperature.toFixed(1)}</span>
            </div>
            {(() => {
              /* v5.1.4 — Ty: "I still have no idea what the temperature slider
                 does for any provider." It had a range, two end labels and no
                 explanation, and on some models it does nothing at all because
                 the provider rejects it. Both problems are the registry's to
                 answer: what it means, and whether this model even takes one. */
              // This block only renders for providers that expose a slider at
              // all, so 'openai' cannot reach here — TypeScript proves it, and
              // an arm for it would be dead code.
              const thinkPol = thinkingFor(cap, config.model);
              const thinkingOn = thinkPol.supported
                ? config.thinkingMode !== 'off'
                : (!thinkPol.canDisable && thinkPol.style === 'adaptive');
              const tp = temperatureFor(
                cap === 'openai' ? 'openai' : cap,
                config.model,
                {
                  thinking: cap === 'anthropic' && thinkingOn,
                  reasoning: cap === 'deepseek' && config.reasoningEffort !== 'none',
                },
              );
              return (
                <>
                  <input type="range" min={0} max={2} step={0.1}
                    value={tp.supported ? config.temperature : (tp.fixed ?? config.temperature)}
                    disabled={!tp.supported}
                    onChange={e => onChange({ temperature: Number(e.target.value) })}
                    style={{ width: '100%', opacity: tp.supported ? 1 : 0.45 }} />
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, color: 'var(--text-dimmer)', marginTop: 2 }}>
                    <span title="Same question, near-identical answer every time. Best for code, extraction and anything you will compare across runs.">Precise</span>
                    <span title="A little variation. The usual default for conversation.">Balanced</span>
                    <span title="More variety in wording and ideas — and more chance of drifting off the question. Best for brainstorming and copy.">Creative</span>
                  </div>
                  <div style={{ fontSize: 9, color: 'var(--text-dimmer)', marginTop: 4, lineHeight: 1.5 }}>
                    {tp.supported
                      ? 'Controls how much wording varies between runs. It does not make the model smarter — only less predictable.'
                      : tp.reason}
                  </div>
                </>
              );
            })()}
          </div>
          </>)}

          {/* v6.1.1 — NO MAX-TOKEN CONTROL. Ruled out in v5.5.0.2 and removed
              from the budget block then, but three copies survived (here,
              Compare, and the Roundtable's seat rail) — the same hand-typed
              drift this project keeps paying for. A token cap truncates an
              answer mid-sentence for no saving worth having; the DOLLAR ceiling
              in the budget block is the bound that actually protects the wallet,
              and it stops before the money is spent rather than after. */}
        </div>


        {/* v6.1.1 — WHO CAN SEE THE REPOSITORY, said where the question comes
            up (Ty: "it's unclear who/what spaces can view the dev repo"). The
            answer is in the code and was invisible: repo tools are handed out
            only inside a Hub job whose output is the repository. Saying so in
            every interact rail costs one line and removes a standing doubt. */}
        {/* System prompt */}
        <div style={{ marginBottom: 10 }}>
          <div className="field-label" style={{ marginBottom: 6 }}>System prompt</div>
          {/* Preset chips */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 8 }}>
            {(presets ?? SYSTEM_PRESETS).map(preset => (
              <button
                key={preset.label}
                className="btn btn-ghost"
                onClick={() => onChange({ systemPrompt: preset.prompt })}
                title={preset.description}
                style={{
                  fontSize: 10, padding: '3px 8px',
                  background: config.systemPrompt === preset.prompt ? 'var(--accent-bg)' : undefined,
                  color: config.systemPrompt === preset.prompt ? 'var(--accent-text)' : undefined,
                  outline: config.systemPrompt === preset.prompt ? '1px solid var(--accent)' : undefined,
                }}
              >{preset.label}</button>
            ))}
          </div>
          <textarea
            value={config.systemPrompt}
            onChange={e => onChange({ systemPrompt: e.target.value })}
            rows={5}
            /* v5.2.8 — was a two-way test naming GPT or Grok, so Claude's,
               Gemini's and Kimi's rails all invited you to describe how you
               want GROK to behave. The same fallback-instead-of-a-lookup shape
               as `speaker`, `onSelect` and the spend chips; the registry knows
               every provider's name. */
            placeholder={`Enter how you want ${providerName(provider)} to behave here…`}
            style={{ fontSize: 12, lineHeight: 1.5, marginBottom: 6 }}
          />

          <SavedPromptControl content={config.systemPrompt} prompts={savedSystemPrompts} onSave={onSaveSystemPrompt} onLoad={content=>onChange({systemPrompt:content})} onDelete={onDeleteSystemPrompt}/>
        </div>

        {/* ── Tools (v4.5) ──────────────────────────────────────────────
            Was four hand-written switch blocks, ~140 lines of copy-paste, each
            with its own hardcoded answer to "does this provider have this
            tool". They had already drifted: Kimi was hidden entirely despite
            having hosted web search, and Gemini was not represented at all.

            Now driven by utils/toolCapabilities.ts. A provider that gains a
            tool gains a switch, a blurb and a tip with no edit here. A provider
            that lacks one shows nothing — and if a stale saved config has it
            switched on, the notice below says so rather than letting a dead
            toggle look live. */}
        <ToolsSection
          provider={provider}
          model={config.model}
          hideWebSearch={_hideWebSearch}
          /* ⚠️ v5.5.0.1 — THE CONFIG IS THE MAP. THIS WAS EIGHT FLAGS TYPED OUT.
             `ToolsSection` renders whatever `toolsFor` returns and reads its ON
             state from this object — so a tool the registry offers and this list
             does not name draws as off forever, and the toggle writes a value
             nothing reads back. That is exactly what happened to Astra's four:
             the switch looked dead while `toolAllowedOnModel` was allowing them
             the whole time, which made the headline feature of v5.5.0
             untestable.
             The registry decides which tools exist, so the registry decides
             which flags are read. Passing the config itself means a tool added
             later cannot be missed here. */
          enabled={config as Partial<Record<ToolId, boolean>>}
          configured={{ attachmentFileIds: config.attachmentFileIds, vectorStoreIds: config.vectorStoreIds, fileSearchStore: config.fileSearchStore }}
          /* v5.3.2.2 — and somewhere to set them, so File search stops being a
             switch that can never be turned on. */
          onConfigure={(field, value, toggle) => onChange({ ...config, [field]: value, ...(toggle?{[toggle.id]:toggle.enabled}:{}) })}
          onToggle={(id, next) => onChange({ [id]: next } as Partial<ChatConfig>)}
        />

        {/* ── v5.1.5 · THIS APP'S OWN TOOLS ────────────────────────────────
            These already worked — Claude enumerates them accurately when asked
            — but nothing on screen said they existed, so Ty reasonably assumed
            they were missing. A capability with no visible surface is
            indistinguishable from one that was never built.

            Deliberately NOT toggles. Unlike the hosted tools above, these are
            offered whenever the model is capable, and the safety is the
            APPROVAL PROMPT rather than a switch: nothing runs until you say so,
            per the standing rule that nothing the model requests executes
            without user approval. A toggle here would imply the opposite —
            that leaving it on lets things happen unattended.

            Rendered from APP_TOOLS so this list cannot drift from what is
            actually offered on the wire. */}
        <div style={{
          fontSize: 10, lineHeight: 1.5, color: 'var(--text-dimmer)',
          padding: '7px 9px', borderRadius: 'var(--radius)',
          background: 'var(--bg3)', border: '1px solid var(--border)', marginBottom: 14,
        }}>
          <strong style={{ color: 'var(--text-dim)' }}>File authority:</strong> this conversation uses the sources and contained workspace you explicitly attach. LocAI Source is read-only. Coding writes require this conversation&rsquo;s permission; provider runtimes see only mounted copies. You can browse repository sources from Account.
        </div>

        <div style={{ height: 1, background: 'var(--border)', margin: '2px 0 14px' }} />

        <AppToolsSection provider={provider} model={config.model} apiBase={apiBaseFor(provider)} />

        {/* v5.2.4.1 — one component, every space. This block used to live
            inline here, which meant Gemini's separate panel had none of it. */}
        <AgenticSection provider={provider} config={config} onChange={onChange} />

        <div style={{ height: 1, background: 'var(--border)', margin: '2px 0 14px' }} />

        {/* v4.5 — the options live here; the tutorial lives in Tips. Only
            mounted when the host page can actually receive the composed
            instruction, so it can never be a button that does nothing. */}
        {onAppendPrompt && <SchemaBuilder provider={provider} onSend={onAppendPrompt} />}

        {onMcpChange && (
          <>
            <div style={{ height: 1, background: 'var(--border)', margin: '2px 0 14px' }} />
            <McpPanel
              provider={provider}
              servers={mcpServers ?? []}
              onChange={onMcpChange}
              enabledTools={(['webSearch', 'webSearchPro', 'xSearch', 'codeInterpreter', 'imageGeneration', 'fileSearch', 'urlContext', 'computerUse', 'browserUse'] as ToolId[])
                .filter(id => config[id])}
            />
          </>
        )}

        <div style={{ height: 1, background: 'var(--border)', margin: '2px 0 14px' }} />

      </div>
    </div>
  );
}
