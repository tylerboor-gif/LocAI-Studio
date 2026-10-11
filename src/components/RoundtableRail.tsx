// ── components/RoundtableRail.tsx (v5.2.2) ───────────────────────────────────
//
// Earmark 4, shipped — and shipped the way Ty asked for it: the roundtable
// PANEL is untouched. Seats, models, tools, rounds, transcript mode, spend
// ceiling and the builder role all stay on the page where they have always
// been. What moves into the rail is the thing that never had a home: the
// per-seat generation parameters.
//
// WHY THIS BELONGS IN THE RAIL AND NOT IN THE PANEL. The panel answers "who is
// at the table and what may they touch" — composition. These answer "how does
// each of them think" — calibration. Composition is set once before a run;
// calibration is what you fiddle with between runs when the table is too
// agreeable, or Grok is too long-winded, or Claude keeps ending on a shrug.
// Different rhythm, different surface. The rail is also where every other space
// in this app puts exactly these three controls, which is the consistency
// argument that decided it.
//
// ⚠️ EVERY CONTROL ASKS THE REGISTRY FIRST. A roundtable can seat five
// providers at once, and they do not agree about any of these parameters: the
// 5-series models fix temperature, Gemini exposes no effort rung through this
// app's sender, and Kimi has always run at high effort by construction. A
// control that cannot work is rendered DISABLED WITH ITS REASON — never hidden
// (C5.6) — because the mismatch between engines is information, and because a
// slider that silently does nothing is the exact failure this project keeps
// finding in its own history.

import { useState } from 'react';
import {
  modelConfiguration, thinkingFor, EFFORT_COPY, type Effort,
} from '../utils/modelCapabilities';
import { outputCapFor } from '../utils/modelContract';
import {
  seatParamsFor, SPEAKER_META, type RoundtableConfig, type Speaker,
} from '../utils/roundtable';
import { registryKeyFor } from '../utils/providerNames';
import { capabilityNotesFor } from '../utils/capabilityNotes';
import { exactTextPrice } from '../utils/exactPricing';
import { McpPanel } from './McpPanel';
import type { McpServer } from '../utils/mcp';

function Disabled({ reason }: { reason: string }) {
  return <div className="rtr-reason">{reason}</div>;
}

function Seat({ speaker, cfg, modelLabel, onChange }: {
  speaker: Speaker;
  cfg: RoundtableConfig;
  modelLabel: string;
  onChange: (patch: { temperature?: number; maxTokens?: number; effort?: Effort; thinkingMode?: 'adaptive' | 'off' }) => void;
}) {
  const provider = registryKeyFor(speaker);
  const model = cfg.models[speaker] ?? '';
  const published = exactTextPrice(provider === 'openai' ? 'gpt' : provider, model);
  const resolved = seatParamsFor(cfg, speaker);
  const native = modelConfiguration(provider, model, {
    effort: resolved.effort,
    temperature: resolved.temperature,
    thinkingMode: resolved.thinkingMode === 'off' ? 'off' : 'adaptive',
  });
  const tempPolicy = native.temperaturePolicy;
  const effortPolicy = native.effortPolicy;
  // Gemini's roundtable arm calls `geminiGenerate`, which takes temperature and
  // maxOutputTokens but has no effort parameter in this app's client. Saying so
  // beats offering a rung that never reaches the wire.
  const effortLevels = effortPolicy.levels;

  return (
    <div className="rtr-seat">
      <div className="rtr-seat-head">
        <span className="rtr-seat-name">{SPEAKER_META[speaker].label}</span>
        <span className="rtr-seat-model">{modelLabel || model || 'no model'}</span>
      </div>
      <div className="rtr-reason" data-seat-published-price={speaker}>{published
        ? `Published list: $${published.input}/$${published.output} per 1M input/output tokens${published.note ? ` · ${published.note}` : ''}. Actual spend appears on receipts.`
        : 'Published exact-model text rate: Unknown. Actual spend appears on receipts.'}</div>

      <label className="rtr-row">
        <span className="rtr-lbl">Temperature</span>
        {tempPolicy.supported ? (
          <>
            <input
              type="range" min={0} max={2} step={0.05}
              value={resolved.temperature}
              onChange={e => onChange({ temperature: Number(e.target.value) })}
            />
            <span className="rtr-val">{resolved.temperature.toFixed(2)}</span>
          </>
        ) : (
          <span className="rtr-val rtr-fixed">
            {tempPolicy.fixed == null ? 'Provider-owned' : `${tempPolicy.fixed} · fixed`}
          </span>
        )}
      </label>
      {!tempPolicy.supported && (
        <Disabled reason={tempPolicy.reason ?? 'This model accepts only its own temperature.'} />
      )}

      {/* v6.5.1 — output cap is model-contract Auto, not a hidden 2048 slider.
          Dollar Ceiling / Turn Ceiling remain the product limiters. */}
      {(() => {
        const cap = outputCapFor(provider, model);
        const label = resolved.omitMaxTokens || resolved.maxTokens == null
          ? (cap.mode === 'required' ? `Auto · ${cap.nativeDefault ?? 'required'}` : 'Auto · provider-managed')
          : `Auto · ${resolved.maxTokens}`;
        return (
          <div className="rtr-row">
            <span className="rtr-lbl">Output cap</span>
            <span className="rtr-val rtr-fixed">{label}</span>
          </div>
        );
      })()}
      {!thinkingFor(provider, model).supported ? null : (
        <Disabled reason={thinkingFor(provider, model).style === 'budget'
          ? 'This model uses a fixed thinking budget. LocAI raises max_tokens above it automatically.'
          : 'Thinking follows the exact model contract, not a Roundtable-only Adaptive default.'} />
      )}

      <div className="rtr-row rtr-row-wrap">
        <span className="rtr-lbl">Effort</span>
        {effortLevels.length ? (
          <div className="rtr-rungs">
            {effortLevels.map(l => (
              <button
                key={l}
                type="button"
                className={`rtr-rung${resolved.effort === l ? ' on' : ''}`}
                title={EFFORT_COPY[l].tip}
                onClick={() => onChange({ effort: l })}
              >{EFFORT_COPY[l].label}</button>
            ))}
          </div>
        ) : (
          <Disabled reason={speaker === 'gemini'
            ? 'Gemini answers at one setting through this transport — there is no rung to move.'
            : (effortPolicy.reason ?? 'This model exposes no reasoning-effort control.')} />
        )}
      </div>
      {/* ⚠️ v5.4.1.1 — EXTENDED THINKING, PER SEAT. Audit §4.4: the seat shape
          persisted temperature, maxTokens and effort and not this, so a Claude
          seat set to Adaptive reverted on reload while its neighbours kept
          theirs. `thinkingFor` is the authority for whether the control exists
          at all — a model that cannot disable thinking is not offered the
          choice, exactly as the chat rail behaves. */}
      {(() => {
        const t = thinkingFor(provider, model);
        if (!t.supported) return null;
        const mode = resolved.thinkingMode ?? (t.style === 'budget' ? 'budget' : 'adaptive');
        return (
          <div className="rtr-row">
            <span className="rtr-lbl">Thinking</span>
            <div className="rtr-rungs">
              {t.style === 'budget' ? (
                <button
                  type="button"
                  className={`rtr-rung${mode !== 'off' ? ' on' : ''}`}
                  onClick={() => onChange({ thinkingMode: 'adaptive' })}
                >Fixed budget</button>
              ) : (
                <button
                  type="button"
                  className={`rtr-rung${mode === 'adaptive' ? ' on' : ''}`}
                  onClick={() => onChange({ thinkingMode: 'adaptive' })}
                >Adaptive</button>
              )}
              {(t.canDisable || t.lowest) && (
                <button
                  type="button"
                  className={`rtr-rung${mode === 'off' ? ' on' : ''}`}
                  onClick={() => onChange({ thinkingMode: 'off', ...(t.lowest && (resolved.effort === 'extra' || resolved.effort === 'max') ? { effort: 'high' as Effort } : {}) })}
                >{t.lowest ? 'Between tools' : 'Off'}</button>
              )}
            </div>
          </div>
        );
      })()}
      {effortLevels.length > 0 && resolved.effort && resolved.effort !== 'none' && (
        <div className="rtr-note">
          Thinking tokens are billed as output, and every speaker thinks on every round.
          Raising this raises the whole table&rsquo;s bill, not one seat&rsquo;s.
        </div>
      )}
    </div>
  );
}

const TIPS: Array<{ q: string; a: React.ReactNode }> = [
  {
    q: 'What is a roundtable actually for?',
    a: <>Disagreement you can read. One model answering alone sounds equally confident whether it
       is right or guessing; several models working the same brief expose the seams — where they
       agree is usually solid, where they split is usually where the real problem is. Use it for
       decisions, reviews and designs, not for lookups.</>,
  },
  {
    q: 'How does it BUILD something rather than just talk?',
    a: <>Give the table a project with files, then name a <b>builder</b> in the panel. Exactly one
       seat may write; everyone else reads and argues. That single-writer rule is the design, not
       a limitation — several models editing one file in one turn has no good failure mode. The
       builder calls <code>write_file</code>, the rest call <code>read_file</code>, and every
       call is visible in the transcript.</>,
  },
  {
    q: 'Who should hold the builder seat?',
    a: <>Whoever you trust to take instruction, not whoever argues best. The builder is a scribe
       with strong opinions: it has to fold three critiques into one file without quietly
       rewriting the parts nobody objected to. Grok is the default because its tool surface is
       the one this app understands best; point it at GPT or Claude if that suits the work.</>,
  },
  {
    q: 'What can each seat do on its own?',
    a: <>Per seat, in the panel: <b>Grok</b> has web and X search plus code execution;
       <b> GPT</b> has web search, code and image generation; <b>Gemini</b> has Google Search and
       code execution; <b>Claude</b> has web search and reads the project files;
       <b> Kimi</b> has hosted web search. A seat with no tools is not a lesser seat — it is the
       one arguing from what it already knows, which is often the useful counterweight.</>,
  },
  {
    q: 'Does the table remember anything between sessions?',
    a: <><b>Access to core memories is off by default.</b> A roundtable starts scope-only —
       it knows this project and nothing a model learned elsewhere. Switch core memories on
       per seat if you want the table to draw on what the models have written down globally;
       it makes every round a little more expensive, because those notes are read as input
       tokens on each turn.</>,
  },
  {
    q: 'How do I stop it running away with my money?',
    a: <>The spend ceiling in the panel is a hard stop, checked before every turn including
       retries. Rounds cap how many times each seat speaks before the floor comes back to you.
       Transcript mode is the quiet one: <i>recent</i> sends a window instead of the whole
       conversation, and on a long table that is the difference between a linear bill and a
       quadratic one.</>,
  },
  {
    q: 'Something came back empty. Why?',
    a: <>A seat that reads files and then says nothing gets exactly one retry, with its tools
       withheld — which is what forces prose instead of another read. If it still says nothing,
       the placeholder stands rather than a fabricated turn being invented for it.</>,
  },
];

export function RoundtableRail({ cfg, models, onChange, mcpServers, onMcpChange }: {
  cfg: RoundtableConfig;
  models: Partial<Record<Speaker, Array<{ id: string; label: string }>>>;
  onChange: (next: RoundtableConfig) => void;
  /** v5.2.7 — the shared MCP list. Optional so a caller that has none simply
   *  renders no panel rather than an inert one. */
  mcpServers?: McpServer[];
  onMcpChange?: (next: McpServer[]) => void;
}) {
  const [openTip, setOpenTip] = useState<number | null>(null);
  const seats = cfg.participants;

  const patchSeat = (sp: Speaker, patch: { temperature?: number; maxTokens?: number; effort?: Effort }) => {
    onChange({
      ...cfg,
      params: { ...(cfg.params ?? {}), [sp]: { ...(cfg.params?.[sp] ?? {}), ...patch } },
    });
  };

  return (
    <div className="rtr">
      <div className="field-label" style={{ marginBottom: 8 }}>Seat settings</div>

      {!seats.length && (
        <p className="rtr-empty">
          No seats yet. Pick participants in the panel and their controls appear here.
        </p>
      )}

      {seats.map(sp => (
        <Seat
          key={sp}
          speaker={sp}
          cfg={cfg}
          modelLabel={models[sp]?.find(m => m.id === cfg.models[sp])?.label ?? ''}
          onChange={patch => patchSeat(sp, patch)}
        />
      ))}

      {!!seats.length && (
        <button
          className="btn rtr-reset-defaults"
          onClick={() => onChange({ ...cfg, params: {} })}
          title="Restores each seat’s provider/model/tool settings to its saved/default values."
        >Restore seat defaults</button>
      )}

      <div style={{ height: 1, background: 'var(--border)', margin: '14px 0' }} />

      {/* ── v5.2.7 · AGENTIC BEHAVIOUR, PER SEAT ──────────────────────────
          Ty: "No agentic panel in the siderail yet? Also, will it accept MCP
          for providers that support it?"
          It will, and the answer has to be per SEAT rather than per page —
          which is what makes this different from every other rail in the app.
          A roundtable can hold five providers at once, and they do not agree
          about ANY of this: Claude has a native memory schema, Kimi and Gemini
          have no remote MCP at all, only xAI and OpenAI hold state between
          rounds. So each seat gets its own capability notes, read from the same
          registry the chat rails use, and a seat's caveats are its own.
          The MCP panel is single and shared, because the SERVER LIST is shared:
          which seats can actually reach it is decided per request by
          `mcpForRequest`, and each seat's notes say whether it can. */}
      {!!seats.length && (
        <>
          <div style={{ height: 1, background: 'var(--border)', margin: '14px 0' }} />
          <div className="field-label" style={{ marginBottom: 8 }}>Agentic behaviour</div>
          {seats.map(sp => {
            const notes = capabilityNotesFor(registryKeyFor(sp));
            if (!notes.passives.length && !notes.caveats.length) return null;
            return (
              <details key={sp} className="rtr-tip" style={{ marginBottom: 5 }}>
                <summary className="rtr-tip-q" style={{ listStyle: 'none' }}>
                  <span>{SPEAKER_META[sp].label}</span>
                  <span className="rtr-tip-caret" aria-hidden>▸</span>
                </summary>
                <div className="rtr-tip-a">
                  {notes.passives.map(n => (
                    <p key={n.title} style={{ margin: '0 0 6px' }}><b>{n.title}.</b> {n.body}</p>
                  ))}
                  {notes.caveats.map(c => (
                    <p key={c} style={{ margin: '0 0 6px', color: 'var(--text-dimmer)' }}>⚠ {c}</p>
                  ))}
                </div>
              </details>
            );
          })}
        </>
      )}

      {onMcpChange && (
        <>
          <div style={{ height: 1, background: 'var(--border)', margin: '14px 0' }} />
          <McpPanel
            provider="xai"
            servers={mcpServers ?? []}
            onChange={onMcpChange}
            enabledTools={[]}
          />
          <p className="rtr-reason" style={{ marginTop: 6 }}>
            One server list, shared by the table. Each seat gets it only if its provider
            supports remote MCP — xAI, OpenAI and Claude do; Kimi and Gemini do not, and
            their turns simply go out without it.
          </p>
        </>
      )}

      <div style={{ height: 1, background: 'var(--border)', margin: '14px 0' }} />
      <div className="field-label" style={{ marginBottom: 8 }}>Using the roundtable</div>
      <div className="rtr-tips">
        {TIPS.map((t, i) => (
          <div key={t.q} className="rtr-tip">
            <button
              type="button"
              className="rtr-tip-q"
              aria-expanded={openTip === i}
              onClick={() => setOpenTip(openTip === i ? null : i)}
            >
              <span>{t.q}</span>
              <span className="rtr-tip-caret" aria-hidden>{openTip === i ? '▾' : '▸'}</span>
            </button>
            {openTip === i && <div className="rtr-tip-a">{t.a}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}
