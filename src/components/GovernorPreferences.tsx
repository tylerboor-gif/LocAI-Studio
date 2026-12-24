import React, { useEffect, useState, useSyncExternalStore } from "react";
import { CLOUD_PROVIDER_ORDER } from "../globalNavigation";
import { Toggle } from "./ui";
import { APPLE, DEFAULT_POLICY, governorFirstPass, type GovernorPolicy } from "../utils/governor/protocol";
import { APPLE_PROMOTION_ORDER, applePromotionOf, getLabState, setApplePromotion, subscribeLab, syncAppleCandidate, updateLab, type ApplePromotionStage } from "../utils/governor/store";
import { appleBuildOf } from "../utils/governor/protocol";
import { currentAppleBuild } from "../utils/tai/appleBuild";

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
  return <div className="gp-switch"><Toggle label={aria ?? label ?? title} checked={checked} onChange={onChange} /><span><strong>{title}</strong><small>{consequence}</small></span></div>;
}
export function GovernorPreferences({ disabled = false }: { disabled?: boolean }) {
  const lab = useSyncExternalStore(subscribeLab, getLabState), policy = { ...DEFAULT_POLICY, ...lab.preferences.policy };
  const [error, setError] = useState(""), [accept, setAccept] = useState(false);
  const first = governorFirstPass(policy), promotion = applePromotionOf(lab);
  const at = APPLE_PROMOTION_ORDER.indexOf(promotion.stage);
  const nextStage: ApplePromotionStage | undefined = APPLE_PROMOTION_ORDER[at + 1], prevStage: ApplePromotionStage | undefined = at > 0 ? APPLE_PROMOTION_ORDER[at - 1] : undefined;
  const build = appleBuildOf(lab.candidates.find(c => c.id === APPLE.id) ?? APPLE);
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
        <PolicySwitch title="Local only" aria="Keep client/project files local" consequence="Removes cloud candidates from Governor evidence. Live auditions of Luna and Gemini Decision 2 are unavailable while this is on." checked={!!policy.localOnly} onChange={v => patch({ localOnly: v })} />
      </Card>
      <Card title="Which providers may it recommend?" why="Blocked providers are never recommended; preferred providers win ties. Neither grants a capability.">
        <div className="gp-providers">{CLOUD_PROVIDER_ORDER.map(provider => { const blocked = policy.blockedProviders?.includes(provider) ?? false, preferred = policy.preferredProviders?.includes(provider) ?? false; return (
          <div key={provider} className="gp-provider" data-state={blocked ? 'blocked' : preferred ? 'preferred' : 'allowed'}><strong>{provider}</strong>
            <span className="locai-pill-group">
              <span className={`locai-pill${preferred ? ' on' : ''}`}><Toggle showState={false} label={`Prefer ${provider}`} checked={preferred} onChange={on => toggleProvider('preferredProviders', provider, on)} />Prefer</span>
              <span className={`locai-pill danger${blocked ? ' on' : ''}`}><Toggle showState={false} label={`Block ${provider}`} checked={blocked} onChange={on => toggleProvider('blockedProviders', provider, on)} />Block</span>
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
      <Card title="Who answers first?" why="The first pass decides the Governor's questions when TIA asks which model or worker to use.">
        <Segments label="Governor first pass" value={first.firstPass} onPick={v => { if (v === 'apple-on-device' && promotion.stage !== 'default-first-pass') { setError('Apple on-device can be the first pass only after you promote it to "default first pass" below.'); return; } patch({ firstPass: v }); }} options={[
          ['apple-on-device', 'Apple on-device', promotion.stage === 'default-first-pass' ? "Apple's on-device model answers first; fast and free." : 'Available after Apple is promoted to default first pass (below).'],
          ['qwen', 'Qwen', 'Local Qwen answers first (the default).'],
          ['luna', 'Luna', 'Prefers GPT-6 Luna; each paid run needs its own approval in Decision Lab, so TIA will not run it for you.'],
          ['gemini-decision', 'Gemini Decision 2', 'Prefers Google’s Decisions model; each paid run needs its own approval in Decision Lab, so TIA will not run it for you.'],
          ['rules-only', 'Rules only', 'No model judges; TIA only describes the eligible options.'],
        ] as const} />
        <Segments label="When the first pass is unsure" value={first.whenUnsure} onPick={v => patch({ whenUnsure: v })} options={[
          ['ask', 'Ask me', 'TIA says what was uncertain and waits for you (the default).'],
          ['escalate-qwen', 'Escalate to Qwen', 'Qwen decides next, after you approve sending it the evidence.'],
          ['escalate-luna', 'Escalate to Luna', 'Points you to a Luna audition in Decision Lab; paid runs always need your approval.'],
          ['escalate-gemini-decision', 'Escalate to Gemini Decision 2', 'Points you to its audition in Decision Lab; paid runs always need your approval.'],
        ] as const} />
        <p className="gp-fact" data-gp-fresh>Fresh information: TIA's existing tools and approval cards only. No new automatic sources.</p>
      </Card>
      <Card title="What may Apple's Governor see?" why="Personal sources Apple's on-device Governor candidate may receive as evidence. All off by default; no Governor question uses them in this version.">
        {(['calendar', 'screen', 'files'] as const).map(k => <PolicySwitch key={k} title={k === 'calendar' ? 'Calendar' : k === 'screen' ? 'Screen captures' : 'Files (names and details)'} aria={`Apple data access: ${k}`}
          consequence={first.appleDataAccess[k] ? 'Allowed when a question needs it; each sense still needs its own consent.' : 'Not sent to Apple.'} checked={first.appleDataAccess[k]} onChange={v => patch({ appleDataAccess: { ...first.appleDataAccess, [k]: v } })} />)}
      </Card>
      <Card title="Apple on-device candidate" why="Apple's model earns trust in steps. Each step is yours: advisory (auditions only) → shadow (decides beside Qwen, acting on nothing) → default first pass.">
        <p className="gp-fact" data-apple-stage={promotion.stage}>Now: <strong>{promotion.stage === 'default-first-pass' ? 'default first pass' : promotion.stage}</strong> · macOS build {build}</p>
        {nextStage && <div className="gp-switch"><Toggle checked={accept} onChange={setAccept} label={`Accept promotion to ${nextStage}`} /><span><strong>I accept moving Apple to {nextStage === 'default-first-pass' ? 'default first pass' : nextStage}</strong><small>{nextStage === 'shadow' ? 'Apple will answer the same Governor questions beside Qwen; its answers are recorded in Decision Lab and act on nothing.' : 'Apple can then be chosen as the first pass above.'}</small></span></div>}
        <div className="gp-pair">
          {nextStage && <button type="button" className="locai-pill" disabled={!accept} onClick={() => void setApplePromotion(nextStage, { ownerAccepted: accept }).then(() => setAccept(false)).catch(e => setError(String(e)))}>Promote to {nextStage === 'default-first-pass' ? 'default first pass' : nextStage}</button>}
          {prevStage && <button type="button" className="locai-pill" onClick={() => void setApplePromotion(prevStage, { ownerAccepted: true, note: 'Stepped back by the owner' }).then(() => promotion.stage === 'default-first-pass' && first.firstPass === 'apple-on-device' ? patch({ firstPass: 'qwen' }) : undefined).catch(e => setError(String(e)))}>Step back to {prevStage}</button>}
          <button type="button" className="locai-pill" onClick={() => void currentAppleBuild().then(b => syncAppleCandidate(b)).catch(e => setError(String(e)))}>Check macOS build</button>
        </div>
        {promotion.history.length > 0 && <ol className="gp-history">{promotion.history.slice(-5).reverse().map(h => <li key={h.at}>{new Date(h.at).toLocaleDateString()} · {h.from} → {h.to}{h.note ? ` · ${h.note}` : ''}</li>)}</ol>}
      </Card>
      <Card title="Unknown worker prices" why="Whether a worker with no qualified price may be recommended. Unknown is never treated as free.">
        <PolicySwitch title="Allow unknown worker prices" consequence="Lets workers with unresolved pricing appear in recommendations; their spend is recorded as unresolved." checked={!!policy.allowUnknownPrices} onChange={v => patch({ allowUnknownPrices: v })} />
      </Card>
    </div>
  </fieldset>;
}
