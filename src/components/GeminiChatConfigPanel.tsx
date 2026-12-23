import { SavedPromptControl } from './SavedPromptControl';
// ── components/GeminiChatConfigPanel.tsx (v5.3.0) ────────────────────────────
//
// MOVED OUT OF pages/GeminiChat.tsx, WHICH IS GONE.
//
// That file exported three things and App.tsx imported two: this panel and the
// config type. The third — `GeminiChatPage`, 390-odd lines with its own tool
// call, its own MCP panel and its own composer — was imported by nothing.
// v5.2.6 had converted `gemini-chat` to the shared ChatPage with a custom
// sender, and the old page was left behind looking entirely alive.
//
// It typechecked. It read as live. Anyone asked to fix something on Gemini chat
// had a coin-flip chance of editing the half that does not run, making a change
// that compiles, builds and does nothing — the failure this project has already
// paid for twice. So the live half moved here, to components/, which is where a
// rail panel belongs anyway, and the file went with the dead half.
//
// The tools rail below is the LIVE one. The audit that found this initially
// listed it as part of the dead page; it is not, and deleting it would have
// taken the Gemini rail with it.
import { FastModeControl } from './FastModeControl';
import { useEffect } from 'react';
import { type GeminiModel } from '../utils/gemini';
import { APP_TOOLS, supportsTools } from '../utils/appTools';
import { AgenticSection } from './ChatConfigPanel';
import { McpPanel } from './McpPanel';
import type { McpServer } from '../utils/mcp';
import { toolsFor } from '../utils/toolCapabilities';
import { snapToolFlags } from '../utils/railFor';
import type { SavedSystemPrompt } from '../types';
import type { PromptPreset } from '../utils/systemPrompts';
import { SYSTEM_PRESETS } from '../types';
import { presetsFor } from '../utils/systemPrompts';
import type { ToolId } from '../types';
import { effortFor, temperatureFor, geminiEffort, EFFORT_COPY, type Effort } from '../utils/modelCapabilities';
import { outputCapFor } from '../utils/modelContract';

/** ToolId -> the field name Gemini's config has historically used. Kept as a
 *  mapping rather than renaming the config fields, because those values are
 *  already persisted in users' storage and a rename without a migration would
 *  silently reset everyone's toggles. */
const GEMINI_TOOL_KEY: Partial<Record<ToolId, keyof GeminiChatConfig>> = {
  webSearch: 'googleSearch',
  codeInterpreter: 'codeExecution',
  urlContext: 'urlContext',
  fileSearch: 'fileSearch', mapsGrounding: 'mapsGrounding', computerUse: 'computerUse',
};

export interface GeminiChatConfig { mapsGrounding?: boolean; computerUse?: boolean;
  model: string;
  systemPrompt: string;
  temperature: number;
  maxTokens: number;
  /** v6.7 — a thinking level the owner CHOSE. `undefined` = the provider default (never a
   *  translation of the old `temperature`). Sent only where Google lists it for this model. */
  thinkingLevel?: Effort;
  /** v6.8.8.12 s2A (A2): Google's Priority tier for this chat, off until he turns it on. */
  fast?: boolean;
  /** v4.0.1 Path B */
  googleSearch?: boolean;
  codeExecution?: boolean;
  /** v4.5 — Gemini alone can read a link in your message before answering. */
  urlContext?: boolean;
  /** v4.5 — RAG over a store on the user's own Google account. */
  fileSearch?: boolean;
  fileSearchStore?: string;
  /** v5.2.3 — the shared /memories store, offered as a function tool. */
  memory?: boolean;
  /** v5.2.3 — parallel function calls. Undefined means ON, matching the API. */
  parallelTools?: boolean;
}



export function GeminiChatConfigPanel({
  models, config, onChange, onNewConversation, mcpServers, onMcpChange, presets, savedSystemPrompts = [], onSaveSystemPrompt, onDeleteSystemPrompt,
}: {
  models: GeminiModel[];
  presets?: PromptPreset[];
  savedSystemPrompts?: SavedSystemPrompt[];
  onSaveSystemPrompt?: (name: string, content: string) => void;
  onDeleteSystemPrompt?: (id: string) => void;
  config: GeminiChatConfig;
  onChange: (patch: Partial<GeminiChatConfig>) => void;
  onNewConversation: () => void;
  /** v5.2.4.1 — Gemini gets the MCP panel back. Ty: "that's the one true way to
   *  verify". Removing it in 5.2.4 removed the only instrument as well as the
   *  feature, which is the wrong trade — a panel that reports honestly beats no
   *  panel at all. */
  mcpServers?: McpServer[];
  onMcpChange?: (next: McpServer[]) => void;
}) {
  const promptPresets = presets ?? presetsFor('gemini', 'chat', { generic: [...SYSTEM_PRESETS], openaiChat: [], openaiCode: [], claude: [] });
  const selected = models.find(m => m.id === config.model) ?? models[0];
  const gemini2x = /^gemini-2(\.|-|$)/i.test(config.model);

  /* v5.2.8.2 — persisted 2.x sessions can still have googleSearch on from a
     3.x pick.
     v5.3.0 — through `snapToolFlags` rather than four hand-written lines. This
     store renamed its keys (`webSearch` is persisted as `googleSearch`), which
     is what `keyMap` is for: the rule is shared, the field names already in the
     user's localStorage are untouched. */
  useEffect(() => {
    const flags = config as unknown as Record<string, boolean | undefined>;
    const next = snapToolFlags('gemini', config.model, flags, GEMINI_TOOL_KEY as Partial<Record<ToolId, string>>);
    if (next !== flags) onChange(next as Partial<GeminiChatConfig>);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.model]);
  return (
    <div className="right-panel scrollbar-thin" style={{ fontSize: 12, '--accent': 'var(--gemini, #4285f4)' } as React.CSSProperties}>
      <div className="panel-header">
        <div>
          <div style={{ fontWeight: 700, fontSize: 13 }}>{selected?.label || 'Gemini'}</div>
          <div style={{ fontSize: 10, color: 'var(--text-dimmer)', marginTop: 1 }}>
            {selected?.role || 'Chat'}
          </div>
        </div>
        <button className="btn btn-ghost btn-icon" onClick={onNewConversation} title="New conversation" style={{ fontSize: 14 }}>↺</button>
      </div>
      <div style={{ padding: '12px 14px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 0 }}>
        <div style={{ marginBottom: 14 }}>
          <div className="field-label" style={{ marginBottom: 6 }}>Model</div>
          {models.map(m => (
            <button
              key={m.id}
              onClick={() => {
                // v5.3.0 — same one rule as the effect above.
                const snapped = snapToolFlags(
                  'gemini', m.id, config as unknown as Record<string, boolean | undefined>,
                  GEMINI_TOOL_KEY as Partial<Record<ToolId, string>>,
                );
                onChange({ ...(snapped as Partial<GeminiChatConfig>), model: m.id });
              }}
              className={`btn ${config.model === m.id ? 'btn-primary' : 'btn-ghost'}`}
              style={{
                width: '100%', textAlign: 'left', marginBottom: 5, padding: '8px 10px',
                flexDirection: 'column', alignItems: 'flex-start', height: 'auto', gap: 2,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: config.model === m.id ? '#fff' : 'var(--text)' }}>
                  {m.label}
                </span>
                {m.badge && (
                  <span style={{
                    fontSize: 9, fontWeight: 700, letterSpacing: '0.04em',
                    padding: '1px 6px', borderRadius: 999,
                    background: config.model === m.id ? 'rgba(255,255,255,0.2)' : 'var(--bg3)',
                    color: config.model === m.id ? '#fff' : 'var(--text-dim)',
                  }}>{m.badge}</span>
                )}
              </div>
              {m.role && (
                <div style={{ fontSize: 10, color: config.model === m.id ? 'rgba(255,255,255,0.85)' : 'var(--text-dimmer)' }}>
                  {m.role}
                </div>
              )}
            </button>
          ))}
          {config.model==='gemini-4-argon'&&<details className="hint" data-gemini-argon-contract style={{margin:'6px 0',fontSize:10,lineHeight:1.5}}>
            <summary>Gemini 4 Argon · model information · Paid API only</summary>
            <dl><dt>Thinking</dt><dd>Medium by default; sampling is inactive.</dd><dt>Context / output</dt><dd>Unified input/output context 1,048,576 tokens; synchronous output up to 65,536 including thinking.</dd><dt>Cache</dt><dd>Implicit cache hits only.</dd><dt>Unavailable in this LocAI path</dt><dd>Background long decode, explicit caching, Live and native image generation. No automatic fallback. Unknown capabilities remain Unknown; pricing stays in the canonical registry.</dd></dl>
          </details>}
          {models.length === 0 && (
            <div style={{ fontSize: 11, color: 'var(--text-dimmer)' }}>No models — Account → Test connection</div>
          )}
        </div>

        <div style={{ marginBottom: 14 }}>
          <div className="field-label" style={{ marginBottom: 6 }}>System prompt</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 8 }}>
            {promptPresets.map(p => <button key={p.label} className={`btn ${config.systemPrompt === p.prompt ? 'btn-primary' : 'btn-ghost'}`} style={{ fontSize: 10, padding: '3px 8px' }} onClick={() => onChange({ systemPrompt: p.prompt })}>{p.label}</button>)}
          </div>
          <textarea
            value={config.systemPrompt}
            onChange={e => onChange({ systemPrompt: e.target.value })}
            rows={4}
            placeholder="Enter how you want Gemini to behave…"
            style={{ width: '100%', fontSize: 12, resize: 'vertical' }}
          />
        </div>

        <SavedPromptControl content={config.systemPrompt} prompts={savedSystemPrompts} onSave={onSaveSystemPrompt} onLoad={content=>onChange({systemPrompt:content})} onDelete={onDeleteSystemPrompt}/>


        {/* v6.7 — every control here asks the shared model-capability authority. It used to hard-code a
            Temperature input and a 65,536 ceiling for every Gemini model, including ones that removed
            sampling. A control the model cannot honour is shown DISABLED WITH ITS REASON (C5.6). */}
        {(() => {
          const tp = temperatureFor('gemini', config.model);
          const pol = effortFor('gemini', config.model);
          const cap = outputCapFor('gemini', config.model);
          /* A level saved as "xhigh" by an older build is the same choice as 'extra'; the request honours it, so the rail shows it. */
          const saved = config.thinkingLevel ? geminiEffort(config.thinkingLevel) : undefined;
          const chosen = saved && pol.levels.includes(saved) ? saved : undefined;
          const shown = chosen ?? (pol.providerDefault && pol.providerDefault !== 'off' ? pol.providerDefault : undefined);
          return (
            <div style={{ marginBottom: 14 }}>
              <div className="field-label" style={{ marginBottom: 6 }}>Parameters</div>
              {pol.levels.length > 0 ? (
                <div style={{ marginBottom: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontSize: 11, color: 'var(--text-dim)' }}>
                    <span title="How hard Gemini is told to think before answering. Google defines what each level means for this model.">Thinking</span>
                    <span style={{ fontWeight: 600 }}>{chosen ? EFFORT_COPY[chosen].label : `Default${shown ? ` · ${EFFORT_COPY[shown].label}` : pol.providerDefault === 'off' ? ' · Off' : ''}`}</span>
                  </div>
                  <div style={{ display: 'flex', gap: 3 }}>
                    <button className={`btn ${!chosen ? 'btn-primary' : 'btn-ghost'}`} style={{ flex: 1.3, padding: '4px 0', fontSize: 9 }}
                      onClick={() => onChange({ thinkingLevel: undefined })}
                      title="Send no level — Google applies this model's own default.">Default</button>
                    {pol.levels.map(e => (
                      <button key={e} className={`btn ${chosen === e ? 'btn-primary' : 'btn-ghost'}`} style={{ flex: 1, padding: '4px 0', fontSize: 9 }}
                        onClick={() => onChange({ thinkingLevel: e })} title={EFFORT_COPY[e].tip}>{EFFORT_COPY[e].label}</button>
                    ))}
                  </div>
                  <div style={{ fontSize: 9, color: 'var(--text-dimmer)', marginTop: 4, lineHeight: 1.5 }}>
                    {chosen ? EFFORT_COPY[chosen].tip : `Google's default for this model is ${pol.providerDefault === 'off' ? 'thinking off' : EFFORT_COPY[(pol.providerDefault ?? pol.fallback) as Effort].label}. Thinking tokens are billed as output.`}
                  </div>
                </div>
              ) : pol.reason ? (
                <div style={{ marginBottom: 10, fontSize: 9.5, color: 'var(--text-dimmer)', lineHeight: 1.5 }}>🧠 {pol.reason}</div>
              ) : null}
              <FastModeControl provider="gemini" model={config.model} on={!!config.fast} onChange={fast => onChange({ fast })} />
              <div style={{ fontSize: 11, color: 'var(--text-dim)', marginBottom: 6 }}>
                Temperature — {tp.supported ? config.temperature.toFixed(1) : 'Provider default'}
              </div>
              {tp.supported ? <input type="range" aria-label="Temperature" min={0} max={2} step={0.1} value={config.temperature}
                onChange={e => onChange({ temperature: Number(e.target.value) })} style={{ width: '100%', accentColor: 'var(--accent)' }} />
                : <div style={{ fontSize: 9.5, color: 'var(--text-dimmer)', marginBottom: 8 }}>{tp.reason}</div>}
              <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>Output — Automatic · model limit{cap.max ? ` (${cap.max.toLocaleString()} tokens)` : ''}</div>
            </div>
          );
        })()}

        {/* v4.0.1 Path B — Gemini-native tools (not Responses-style) */}
        {/* v4.5 — Gemini's tools come from utils/toolCapabilities.ts like every
            other provider's. Two hand-written switches became four (url_context
            and file_search were simply missing), and the copy is now written for
            someone who has never heard of "grounding". Keys are the shared ToolId
            names, mapped to Gemini's wire names by the registry. */}
        <div style={{ marginBottom: 14 }}>
          <div className="field-label" style={{ marginBottom: 8 }}>Gemini tools</div>
          {gemini2x && (
            <div style={{
              fontSize: 10.5, color: 'var(--text-dim)', lineHeight: 1.5, marginBottom: 8,
              padding: '7px 9px', borderRadius: 'var(--radius)',
              background: 'color-mix(in srgb, #d97706 12%, transparent)',
              border: '1px solid color-mix(in srgb, #d97706 30%, transparent)',
            }}>
              Gemini 2.x cannot combine Google Search / code / URL with this app&rsquo;s tools in one request. Hosted switches are off; pick a 3-series model if you want both.
            </div>
          )}
          {/* ⚠️ v5.3.2 — THE UNLOCK. File Search has been permanently blocked since
              it was added: `requiresConfig` disables the toggle until
              `fileSearchStore` is set, and the rail had nowhere to set it. The
              tip said "see Tips" and the Tips said to configure it on Google's
              side, which was true and useless — the app still needed the name.
              Shown only when the model can host it, so it does not become a
              stray field on a 2.x model that cannot use it either way. */}
          {toolsFor('gemini', config.model).some(t => t.id === 'fileSearch') && (
            <div style={{ marginBottom: 8 }}>
              <div className="field-label" style={{ marginBottom: 4 }}>File Search store</div>
              <input
                className="input"
                value={config.fileSearchStore ?? ''}
                onChange={e => onChange({ fileSearchStore: e.target.value.trim() })}
                placeholder="fileSearchStores/my-store"
                spellCheck={false}
                style={{ width: '100%', fontFamily: 'var(--font-mono)', fontSize: 11 }}
              />
              <div style={{ fontSize: 10, color: 'var(--text-dimmer)', marginTop: 3, lineHeight: 1.45 }}>
                The full resource name from your Google account. Paste it here and the
                File Search switch below becomes usable.
              </div>
            </div>
          )}
          {toolsFor('gemini', config.model).map((t, i, arr) => {
            const key = GEMINI_TOOL_KEY[t.id];
            const on = !!key && !!config[key];
            const blocked = !!t.requiresConfig && !config.fileSearchStore;
            return (
              <div key={t.id} style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
                padding: '8px 10px', borderRadius: 'var(--radius)',
                marginBottom: i === arr.length - 1 ? 0 : 6,
                background: 'var(--bg3)', border: '1px solid var(--border)',
                opacity: blocked ? 0.6 : 1,
              }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 500, fontSize: 12 }}>
                    <span aria-hidden>{t.glyph}</span> {t.label}
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--text-dimmer)', marginTop: 1, lineHeight: 1.45 }}>
                    {blocked ? 'Needs a File Search store on your Google account — see Tips.' : t.blurb}
                  </div>
                </div>
                <button
                  role="switch"
                  aria-checked={on}
                  aria-label={`${t.label}: ${t.blurb}`}
                  disabled={blocked || !key}
                  onClick={() => key && onChange({ [key]: !on } as Partial<GeminiChatConfig>)}
                  style={{
                    width: 36, height: 20, borderRadius: 10, flexShrink: 0, border: 'none',
                    background: on ? 'var(--accent)' : 'var(--bg)',
                    outline: `1.5px solid ${on ? 'var(--accent)' : 'var(--border)'}`,
                    cursor: blocked ? 'not-allowed' : 'pointer', position: 'relative', transition: 'all .15s',
                  }}
                >
                  <div style={{
                    width: 14, height: 14, borderRadius: '50%',
                    background: on ? '#fff' : 'var(--text-dimmer)',
                    position: 'absolute', top: 2, left: on ? 18 : 2, transition: 'left .15s',
                  }} />
                </button>
              </div>
            );
          })}
        </div>

        {supportsTools(config.model) && (
          <div style={{ marginTop: 4, marginBottom: 14 }}>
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
                    <div style={{ fontSize: 9.5, color: 'var(--text-dimmer)', lineHeight: 1.45 }}>{t.description}</div>
                  </div>
                </div>
              ))}
            </div>
            <div style={{ fontSize: 9.5, color: 'var(--text-dimmer)', marginTop: 6, lineHeight: 1.5 }}>
              Ask for one in plain language — there is no switch. A card appears, and nothing runs unless you press Run.
            </div>
          </div>
        )}

        {/* v5.2.4.1 — the same agentic section every other space has had since
            5.2.2. Gemini's rail is a separate component, so it silently missed
            every one of those builds; the section is now one shared component
            and cannot be missed again. */}
        <AgenticSection
          provider="gemini"
          config={config as never}
          onChange={onChange as never}
        />

        {onMcpChange && (
          <McpPanel
            provider="gemini"
            servers={mcpServers ?? []}
            onChange={onMcpChange}
            enabledTools={[
              config.googleSearch ? 'webSearch' : '',
              config.codeExecution ? 'codeInterpreter' : '',
            ].filter(Boolean)}
          />
        )}

        <div style={{ fontSize: 10, color: 'var(--text-dimmer)', fontFamily: 'var(--font-mono)', marginTop: 'auto' }}>
          {config.model}
        </div>
      </div>
    </div>
  );
}
