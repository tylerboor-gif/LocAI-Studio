import React, { useEffect, useState, useSyncExternalStore } from "react";
import { CLOUD_PROVIDER_ORDER } from "../globalNavigation";
import { DEFAULT_POLICY, type GovernorPolicy } from "../utils/governor/protocol";
import { getLabState, subscribeLab, updateLab } from "../utils/governor/store";

/** Draft strings are presentation state; canonical numeric policy changes only at commit. */
export function PolicySpendInput({ field, label }: { field: "spendCeilingUsd" | "maxAutomaticSpendUsd"; label: string }) {
  const lab = useSyncExternalStore(subscribeLab, getLabState);
  const value = lab.preferences.policy[field] ?? DEFAULT_POLICY[field]!;
  const [draft, setDraft] = useState(String(value)), [error, setError] = useState("");
  useEffect(() => setDraft(String(value)), [value]);
  const commit = async () => {
    const amount = Number(draft);
    if (!draft.trim() || !Number.isFinite(amount) || amount <= 0) { setError("Enter a positive finite amount; the saved policy was kept."); return; }
    try { await updateLab(s => { s.preferences.policy = { ...s.preferences.policy, [field]: amount }; }); setError(""); }
    catch (e) { setError(String(e)); }
  };
  return <label className="gp-amount">{label}<input aria-label={label} inputMode="decimal" value={draft} onChange={e => { setDraft(e.target.value); setError(""); }} onBlur={() => void commit()} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); void commit(); } }} />{error && <span role="alert">{error}</span>}</label>;
}
/* ── v6.8.2 Lane D — PREFERENCES THAT EXPLAIN THEMSELVES ───────────────────────
   Each card answers "what does this change, and why would I use it?": a plain
   title, one-sentence consequence, the current value, and the control that fits
   the setting — segmented pills for exclusive choices, switches for standing
   policies, inputs only for amounts. Storage keys and aria-labels are unchanged. */
function Card({ title, why, children }: { title: string; why: string; children: React.ReactNode }) {
  return <section className="gp-card"><h3>{title}</h3><p className="gp-why">{why}</p>{children}</section>;
}
function Segments<T extends string>({ label, value, options, onPick }: { label: string; value: T; options: ReadonlyArray<readonly [T, string, string]>; onPick: (v: T) => void }) {
  const current = options.find(o => o[0] === value);
  return <><div className="locai-pill-group" role="radiogroup" aria-label={label}>{options.map(([id, name]) => <button type="button" key={id} role="radio" aria-checked={value === id} aria-pressed={value === id} className={`locai-pill${value === id ? ' on' : ''}`} onClick={() => onPick(id)}>{name}</button>)}</div>{current && <p className="gp-effect" data-gp-effect={label}>{current[2]}</p>}</>;
}
export function PolicySwitch({ label, checked, onChange, title, consequence, aria }: { label?: string; title: string; consequence: string; checked: boolean; onChange: (v: boolean) => void; aria?: string }) {
  return <label className="gp-switch"><input type="checkbox" role="switch" aria-label={aria ?? label ?? title} checked={checked} onChange={e => onChange(e.target.checked)} /><span className="gp-switch-track" aria-hidden /><span><strong>{title}</strong><small>{consequence}</small></span></label>;
}
export function GovernorPreferences({ disabled = false }: { disabled?: boolean }) {
  const lab = useSyncExternalStore(subscribeLab, getLabState), policy = { ...DEFAULT_POLICY, ...lab.preferences.policy };
  const [error, setError] = useState("");
  const patch = (change: Partial<GovernorPolicy>) => { void updateLab(s => { s.preferences.policy = { ...DEFAULT_POLICY, ...s.preferences.policy, ...change }; }).catch(e => setError(String(e))); };
  const toggleProvider = (field: 'preferredProviders' | 'blockedProviders', provider: string, on: boolean) => patch({ [field]: on ? [...(policy[field] ?? []).filter(p => p !== provider), provider] : (policy[field] ?? []).filter(p => p !== provider) });
  return <fieldset className="governor-preferences" disabled={disabled}>
    <legend>Governor preferences</legend><p className="gp-why">Local policy for advisory auditions. Models judge; LocAI still owns permissions, privacy and spend.</p>{error && <p role="alert">{error}</p>}
    <div className="gp-cards">
      <Card title="How should the Governor optimize?" why="Sets what a recommendation favours when several eligible options can do the job.">
        <Segments label="Decision posture" value={policy.objective} onPick={objective => patch({ objective })} options={[
          ['cost', 'Cost conscious', 'Prefers the cheapest eligible option that meets the task; escalates only on clear need.'],
          ['balanced', 'Balanced', 'Weighs quality, cost and speed evenly.'],
          ['quality', 'Quality first', 'Prefers the strongest eligible option, accepting higher known cost.'],
          ['latency', 'Fast', 'Prefers quick responses; may trade some quality or cost for speed.'],
        ] as const} />
      </Card>
      <Card title="When should it spend more?" why="Controls how readily the Governor recommends a more expensive frontier option when a cheaper eligible option may be sufficient.">
        <Segments label="Frontier escalation preference" value={(policy.frontierEscalationPreference ?? 'when-needed') as 'when-needed' | 'avoid'} onPick={v => patch({ frontierEscalationPreference: v })} options={[
          ['when-needed', 'When needed', 'Recommends frontier models when the task appears to need them.'],
          ['avoid', 'Avoid if sufficient', 'Recommends frontier models only when no cheaper eligible option is likely to be enough.'],
        ] as const} />
        <div className="gp-pair"><PolicySpendInput field="spendCeilingUsd" label="Default audition spend target" /><PolicySpendInput field="maxAutomaticSpendUsd" label="Maximum policy spend target" /></div>
        <p className="gp-fact">These bound known admissions. Every live audition still needs your explicit approval.</p>
      </Card>
      <Card title="How strongly should it prefer local/private work?" why="Keeps work on this machine when that is good enough, or always.">
        <PolicySwitch title="Prefer local when quality is close" aria="Prefer local when quality is close" consequence="When eligible local and cloud options are similarly capable, bias toward local/free work." checked={!!policy.preferLocalWhenClose} onChange={v => patch({ preferLocalWhenClose: v })} />
        <PolicySwitch title="Local only" aria="Keep client/project files local" consequence="Removes cloud candidates from Governor evidence. Live Luna auditions are unavailable while this is on." checked={!!policy.localOnly} onChange={v => patch({ localOnly: v })} />
      </Card>
      <Card title="Which providers may it recommend?" why="Blocked providers are never recommended; preferred providers win ties. Neither grants a capability.">
        <div className="gp-providers">{CLOUD_PROVIDER_ORDER.map(provider => { const blocked = policy.blockedProviders?.includes(provider) ?? false, preferred = policy.preferredProviders?.includes(provider) ?? false; return (
          <div key={provider} className="gp-provider" data-state={blocked ? 'blocked' : preferred ? 'preferred' : 'allowed'}><strong>{provider}</strong>
            <span className="locai-pill-group">
              <label className={`locai-pill${preferred ? ' on' : ''}`}><input className="gp-hidden-input" aria-label={`Prefer ${provider}`} type="checkbox" checked={preferred} onChange={e => toggleProvider('preferredProviders', provider, e.target.checked)} />Prefer</label>
              <label className={`locai-pill danger${blocked ? ' on' : ''}`}><input className="gp-hidden-input" aria-label={`Block ${provider}`} type="checkbox" checked={blocked} onChange={e => toggleProvider('blockedProviders', provider, e.target.checked)} />Block</label>
            </span></div>); })}</div>
      </Card>
      <Card title="When should it ask me first?" why="How often a recommendation is held for your review, and whether it may suggest several models.">
        <Segments label="Owner review sensitivity" value={(policy.ownerReviewSensitivity ?? 'balanced') as 'balanced' | 'cautious'} onPick={v => patch({ ownerReviewSensitivity: v })} options={[
          ['balanced', 'Balanced', 'Asks you when cost, privacy or uncertainty is notable.'],
          ['cautious', 'Cautious', 'Asks you more often, including for borderline decisions.'],
        ] as const} />
        <Segments label="Collaboration preference" value={(policy.collaborationPreference ?? 'single') as 'single' | 'disagreement'} onPick={v => patch({ collaborationPreference: v })} options={[
          ['single', 'One strong model', 'Recommends a single best option.'],
          ['disagreement', 'Several when helpful', 'May recommend multiple models when disagreement adds value.'],
        ] as const} />
        <p className="gp-fact">Expensive decisions always ask first during auditions.</p>
      </Card>
      <Card title="Unknown worker prices" why="Whether a worker with no qualified price may be recommended. Unknown is never treated as free.">
        <PolicySwitch title="Allow unknown worker prices" consequence="Lets workers with unresolved pricing appear in recommendations; their spend is recorded as unresolved." checked={!!policy.allowUnknownPrices} onChange={v => patch({ allowUnknownPrices: v })} />
      </Card>
    </div>
  </fieldset>;
}
