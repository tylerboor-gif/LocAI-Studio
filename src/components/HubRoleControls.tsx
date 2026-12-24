// ── HubRoleControls.tsx (v6.6.6.4 Gate E) — REAL PER-ROLE MODEL PARAMETERS ────
//
// Every control here is rendered from `hubModelContract` for the EXACT model:
//   supported → a working control with only the legal values;
//   fixed / not accepted / not available → a labelled state, with its reason;
//   unknown → an explicit Unknown, never a control that might silently fail.
// Selections persist on the role through `setRoleModelConfig` (execution policy,
// like the ceiling — it never stales an approved plan), and the "Sends" line is
// computed by `resolveHubRequest` — the same resolver the production sender
// calls — so what you see is what goes on the wire.

import { FastModeControl } from './FastModeControl';
import { hubModelContract, resolveHubRequest, type HubRequestedConfig } from '../utils/hubModelContract';
import { setRoleModelConfig, type HubRole } from '../utils/hub';
import { registryKeyFor } from '../utils/providerNames';
import type { Effort } from '../utils/modelCapabilities';

const EFFORT_LABEL: Record<Effort, string> = { none: 'None', minimal: 'Minimal', low: 'Low', medium: 'Medium', high: 'High', extra: 'Extra', max: 'Max' };

interface SegOption<T> { value: T | undefined; label: string; title?: string; disabled?: boolean }
function Seg<T extends string>({ label, value, options, onPick, disabled }: { label: string; value: T | undefined; options: SegOption<T>[]; onPick: (v: T | undefined) => void; disabled?: boolean }) {
  return (
    <div className="hub-seg" role="radiogroup" aria-label={label}>
      {options.map(o => {
        const on = o.value === value;
        return (
          <button key={o.value ?? '__default'} type="button" role="radio" aria-checked={on}
            className={`hub-seg-opt ${on ? 'is-on' : ''}`} disabled={disabled || o.disabled} title={o.title}
            onClick={() => onPick(o.value)}>{o.label}</button>
        );
      })}
    </div>
  );
}

function StatePill({ tone, children, title }: { tone: 'fixed' | 'unknown' | 'off'; children: React.ReactNode; title?: string }) {
  return <span className={`hub-ctl-state is-${tone}`} title={title} data-control-state={tone}>{children}</span>;
}

export function RoleModelControls({ jobId, role, readOnly }: { jobId: string; role: HubRole; readOnly?: boolean }) {
  if (role.resource === 'ollama' || !role.model) return null;
  const provider = registryKeyFor(role.provider);
  const c = hubModelContract(provider, role.model);
  const cfg: HubRequestedConfig = role.requestedModelConfig ?? {};
  const res = resolveHubRequest(provider, role.model, cfg);
  const set = (patch: Partial<HubRequestedConfig>) => { setRoleModelConfig(jobId, role.id, { ...cfg, ...patch }); };
  const { temperature: t, effort: e, thinking: th } = c.controls;
  const thinkingOff = res.admitted.thinkingMode === 'off';
  const thinkingFixesTemp = provider === 'anthropic' && th.state === 'budget' && !thinkingOff;
  const deepseekReasoning = provider === 'deepseek' && (res.admitted.effort ?? e.fallback) !== 'none';
  const sends = [
    res.admitted.speed ? 'fast' : null,
    res.production.effort ? `effort ${EFFORT_LABEL[res.production.effort]}` : null,
    res.production.thinkingMode ? `thinking ${res.production.thinkingMode}${res.production.thinkingBudget ? ` (${res.production.thinkingBudget.toLocaleString()} tok)` : ''}` : null,
    t.state === 'adjustable' && !thinkingFixesTemp && !deepseekReasoning ? `temperature ${res.production.temperature}` : null,
  ].filter(Boolean).join(' · ') || 'provider defaults';

  return (
    <div className="hub-controls" data-model-controls-live data-role-id={role.id}>
      <div className="hub-controls-head">
        <span className="hub-controls-title">Model controls</span>
        <span className="hub-controls-sends" data-sends title="Exactly what the production resolver will send for this role.">Sends: {sends}</span>
      </div>

      {provider !== 'gemini' && <div className="hub-ctl-row">
        <span className="hub-ctl-label">Effort</span>
        {e.state === 'ladder'
          /* v6.6.6.5 Gate I — no duplicate "Default · X" segment: the EFFECTIVE value
             (the explicit choice, else the model default the resolver sends) is the
             selected segment. Picking the selected explicit value returns to the
             default; picking the default while unset changes nothing on the wire. */
          ? <Seg<Effort> label="Reasoning effort" value={cfg.effort ?? e.fallback} disabled={readOnly}
              onPick={v => set({ effort: v === cfg.effort || (cfg.effort === undefined && v === e.fallback) ? undefined : v })}
              options={e.levels.map(l => ({ value: l, label: EFFORT_LABEL[l], disabled: provider === 'anthropic' && thinkingOff && (l === 'extra' || l === 'max'),
                title: provider === 'anthropic' && thinkingOff && (l === 'extra' || l === 'max') ? 'Requires thinking on.' : l === e.fallback ? 'Model default' : undefined }))} />
          : e.state === 'unknown'
            ? <StatePill tone="unknown" title={e.reason}>Unknown</StatePill>
            : <StatePill tone="off" title={e.reason}>Not exposed</StatePill>}
      </div>}

      <div className="hub-ctl-row">
        <span className="hub-ctl-label">Thinking</span>
        {provider === 'gemini' && e.state === 'ladder'
          ? <Seg<Effort> label="Thinking level" value={cfg.effort ?? e.fallback} disabled={readOnly} onPick={v => set({ effort: v })} options={e.levels.map(l => ({ value:l, label:EFFORT_LABEL[l] }))} />
          : th.state === 'adaptive' || th.state === 'budget'
          ? <Seg<'adaptive' | 'budget' | 'off'> label="Thinking" value={cfg.thinkingMode ?? th.state} disabled={readOnly}
              onPick={v => { const next = v === cfg.thinkingMode || (cfg.thinkingMode === undefined && v === th.state) ? undefined : v;
                set({ thinkingMode: next, ...(next === 'off' && (cfg.effort === 'extra' || cfg.effort === 'max') ? { effort: 'high' as Effort } : {}) }); }}
              options={[{ value: th.state, label: th.state === 'budget' ? 'Budget' : 'Adaptive', title: 'Model default' },
                ...(th.canDisable ? [{ value: 'off' as const, label: 'Off' }] : [])]} />
          : th.state === 'always-on' ? <StatePill tone="fixed" title={th.reason}>Always on</StatePill>
          : th.state === 'unknown' ? <StatePill tone="unknown" title={th.reason}>Unknown</StatePill>
          : <StatePill tone="off" title={th.reason}>Not available</StatePill>}
      </div>

      <div className="hub-ctl-row">
        <span className="hub-ctl-label">Temperature</span>
        {t.state === 'adjustable' && !thinkingFixesTemp && !deepseekReasoning
          ? <span className="hub-ctl-temp">
              <input type="range" min={0} max={2} step={0.05} disabled={readOnly} aria-label="Temperature"
                value={cfg.temperature ?? res.production.temperature} onChange={ev => set({ temperature: Number(ev.target.value) })} />
              <output className="hub-ctl-num">{(cfg.temperature ?? res.production.temperature).toFixed(2)}</output>
              {cfg.temperature !== undefined && <button type="button" className="hub-ctl-reset" disabled={readOnly} onClick={() => set({ temperature: undefined })} title="Return to the provider default">Default</button>}
            </span>
          : t.state === 'unknown' ? <StatePill tone="unknown" title={t.reason}>Unknown</StatePill>
          : thinkingFixesTemp ? <StatePill tone="fixed" title="Extended thinking fixes temperature at 1.">Fixed 1 · thinking on</StatePill>
          : deepseekReasoning ? <StatePill tone="fixed" title="DeepSeek reasoning owns sampling; set effort to None to use temperature.">Set by reasoning</StatePill>
          : t.state === 'fixed' ? <StatePill tone="fixed" title={t.reason}>Fixed {t.fixed}</StatePill>
          : <StatePill tone="off" title={t.reason}>Not accepted</StatePill>}
      </div>

      <FastModeControl provider={provider} model={role.model} on={cfg.speed === 'fast'} onChange={on => set({ speed: on ? 'fast' : undefined })} disabled={readOnly} row />

      {res.dropped.length > 0 && (
        <ul className="hub-ctl-dropped" data-dropped>
          {res.dropped.map(d => <li key={d.field}><strong>{d.field}</strong> not sent — {d.reason}</li>)}
        </ul>
      )}
      {c.exclusions.length > 0 && <div className="hub-fine hub-ctl-note">{c.exclusions.join(' ')}</div>}
    </div>
  );
}
