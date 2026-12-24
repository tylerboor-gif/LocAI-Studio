// ── SquadBench.tsx (v6.8.8.12 session 2B, A2; Ty 12-23) — Squad's models: today's first, older ones in a fold; one model's sheet ──
// A tile holds figures and skills only, each from the model's own record (utils/modelSheet.ts): no sentence that every model shares.
// A skill's colour is how LocAI knows it: green, its own runs show it; amber, only written down; dim and struck through, not offered;
// v6.8.8.12 session 3 (B1): while a seat is being equipped, a click on a model he can use puts it in that seat.
// a dashed outline, nobody has checked. With a search or a filter on, every match shows, older ones marked.
import type { CSSProperties } from 'react';
import { SKILL_STATE_WORD, usdShort, type ModelSheet, type Skill } from '../utils/modelSheet';
import type { LessonAggregate } from '../utils/telemetry';
import type { ModelPreference, ModelProfile } from '../utils/modelProfile';
import { fmtUsd } from '../utils/hubCost';
import { contextWord } from './SquadParty';
import { Badge, Button, ButtonRow, DetailPill, Disclosure, TextArea } from './ui';

export interface BenchRow { key: string; provider: string; providerLabel: string; model: string; label: string; accent: string; eligible: boolean; detail?: string; legacy: boolean; sheet: ModelSheet; profile: ModelProfile }
type Observed = LessonAggregate | undefined;
const pass = (o: Observed) => (o?.completionRate == null ? 'no result yet' : `${Math.round(o.completionRate * 100)}% pass`);
export const recordWord = (o: Observed) => (o ? `${o.executions} calls · ${o.tasks} tasks · ${pass(o)}` : 'No runs here yet');
const priceWord = (s: ModelSheet) => (s.price ? `${usdShort(s.price.input)} / ${usdShort(s.price.output)}` : 'Unknown');
const effortRange = (s: ModelSheet) => (!s.efforts.length ? 'None' : s.efforts.length === 1 ? s.efforts[0] : `${s.efforts[0]} to ${s.efforts[s.efforts.length - 1]}`);

export function SkillChips({ skills }: { skills: readonly Skill[] }) {
  return <ul className="sq-skills" aria-label="Skills">{skills.map(s => <li key={s.id} className={`sq-skill is-${s.state}`} data-skill={s.id} data-skill-state={s.state} title={`${SKILL_STATE_WORD[s.state]}. ${s.why}`}>{s.label}<span className="nm-sr"> ({SKILL_STATE_WORD[s.state]})</span></li>)}</ul>;
}
export function SkillKey() {
  return <p className="sq-key" data-skill-key><span className="sq-skill is-proven">Proven</span> LocAI’s own runs used it <span className="sq-skill is-documented">Documented</span> written down, not seen here yet <span className="sq-skill is-unsupported">Unsupported</span> not offered <span className="sq-skill is-unknown">Not verified</span> nobody has checked</p>;
}

/** The seat being equipped, the model it has, and what puts another in it. */
export interface EquipTarget { role: string; equippedKey: string; take: (key: string) => void }
/** Which seat takes the next model, always in sight while he looks through the bench. */
export function EquipBanner({ role, model, onDone }: { role: { name: string; icon: string }; model?: string; onDone: () => void }) {
  return <div className="sq-equip-banner" role="status" data-equip-banner><span className="sq-slot-crest" aria-hidden>{role.icon}</span><span className="sq-equip-words"><strong>Equipping {role.name}</strong> <span>{model ? `· now ${model} ` : ''}· click any available model below to slot it</span></span><Button size="sm" variant="primary" data-equip-done onClick={onDone}>Done</Button></div>;
}
function Tile({ row, observed, preference, selected, onSelect, equip }: { row: BenchRow; observed: Observed; preference?: ModelPreference; selected: boolean; onSelect: () => void; equip?: EquipTarget | null }) {
  const s = row.sheet, worn = equip?.equippedKey === row.key, can = !!equip && row.eligible && !worn;
  return (
    <button type="button" className={`sq-model${selected ? ' is-selected' : ''}${can ? ' can-equip' : ''}${worn ? ' is-worn' : ''}${equip && !row.eligible ? ' is-out' : ''}`} aria-pressed={selected} data-equip={worn ? 'worn' : can ? 'can' : undefined} data-squad-model={row.key} data-legacy={row.legacy ? '' : undefined} onClick={() => (can ? equip!.take(row.key) : onSelect())} style={{ '--sq-tint': row.accent } as CSSProperties}>
      <span className="sq-model-head"><strong>{row.label}</strong><span className="sq-model-tags">{s.speed && <Badge data-model-speed>{s.speed.name}</Badge>}{preference?.pinned && <Badge>Preferred</Badge>}{preference?.disabled && <Badge>Off</Badge>}{row.legacy && <Badge>Older</Badge>}{!row.eligible && <Badge tone="warn" title={row.detail}>Not available</Badge>}</span></span>
      <span className="sq-model-provider">{row.providerLabel}</span>
      <span className="sq-figures">
        <span><small>Context</small><b data-figure="context">{contextWord(s)}</b></span>
        <span><small>$ in / out</small><b data-figure="price">{priceWord(s)}</b></span>
        <span><small>Effort</small><b data-figure="effort">{effortRange(s)}</b></span>
      </span>
      <SkillChips skills={s.skills} />
      {equip && (can || worn) ? <span className="sq-equip">{worn ? `In ${equip.role} now` : `Click to equip → ${equip.role}`}</span> : <span className="sq-record" data-figure="record">{recordWord(observed)}</span>}
    </button>
  );
}

export function SquadBench({ crew, creative, filtering, selectedKey, onSelect, observedOf, preferences, equip = null }: {
  crew: { front: BenchRow[]; legacy: BenchRow[] }; creative: BenchRow[]; /** a search or a filter is on: show every match */ filtering: boolean;
  selectedKey?: string; onSelect: (key: string) => void; observedOf: (key: string) => Observed; preferences: Record<string, ModelPreference>; /** a seat is being equipped (crew models only) */ equip?: EquipTarget | null;
}) {
  const grid = (rows: readonly BenchRow[], seat = equip) => <div className="sq-bench">{rows.map(r => <Tile key={r.key} row={r} observed={observedOf(r.key)} preference={preferences[r.key]} selected={r.key === selectedKey} onSelect={() => onSelect(r.key)} equip={seat} />)}</div>;
  const shown = filtering ? [...crew.front, ...crew.legacy] : crew.front;
  return <>
    {shown.length > 0 && <section aria-label="Crew models" data-squad-front={shown.length}>{grid(shown)}</section>}
    {!filtering && crew.legacy.length > 0 && <Disclosure lazy title={`Legacy & older generations (${crew.legacy.length})`} hint="Still yours to use; search finds them too" data-squad-legacy>{grid(crew.legacy)}</Disclosure>}
    {creative.length > 0 && (filtering ? <section aria-label="Creative services" data-squad-creative={creative.length}>{grid(creative, null)}</section>
      : <Disclosure lazy title={`Creative services (${creative.length})`} hint="Image and video models, not crew seats" data-squad-creative={creative.length}>{grid(creative, null)}</Disclosure>)}
    {!shown.length && !creative.length && <p className="hub-empty small">No models match these filters.</p>}
  </>;
}

/** One model in full, in the right rail. */
export function CharacterSheet({ row, observed, preference, onPreference }: { row: BenchRow; observed: Observed; preference: ModelPreference; onPreference: (patch: ModelPreference) => void }) {
  const s = row.sheet, p = row.profile;
  const line = (label: string, value: string, id: string) => <div className="sq-line"><dt>{label}</dt><dd data-sheet={id}>{value}</dd></div>;
  return (
    <div className="sq-sheet" data-character-sheet={row.key} style={{ '--sq-tint': row.accent } as CSSProperties}>
      <header><p className="sq-sheet-kicker">Model character sheet</p><h3>{row.label}</h3><p className="ui-note">{row.providerLabel} · {row.model}</p></header>
      <Badge tone={row.eligible ? 'good' : 'warn'}>{row.eligible ? 'Available on this connection' : row.detail ?? 'Not available'}</Badge>
      <ButtonRow>
        <Button size="sm" aria-pressed={!!preference.pinned} onClick={() => onPreference({ pinned: !preference.pinned })}>{preference.pinned ? 'Preferred ✓' : 'Prefer'}</Button>
        <Button size="sm" variant="quiet" aria-pressed={!!preference.disabled} onClick={() => onPreference({ disabled: !preference.disabled })}>{preference.disabled ? 'Off: turn it back on' : 'Turn it off'}</Button>
      </ButtonRow>
      <dl className="sq-lines">
        {line('Context window', s.context ? `${s.context.toLocaleString('en-US')} tokens` : 'Unknown', 'context')}
        {line('Longest reply', s.maxOutput === 'unlimited' ? 'No limit stated' : s.maxOutput ? `${s.maxOutput.toLocaleString('en-US')} tokens` : 'Unknown', 'output')}
        {line('Price per 1M', s.price ? `${usdShort(s.price.input)} in, ${usdShort(s.price.output)} out` : p.pricing?.perImage != null ? `${usdShort(p.pricing.perImage)} an image` : p.pricing?.perSecond != null ? `${usdShort(p.pricing.perSecond)} a second` : 'Unknown', 'price')}
        {line('Speed', s.speed ? `${s.speed.name}, at ${s.speed.multiplier}× the price` : 'Standard only', 'speed')}
        {line('Effort', s.efforts.length ? `${s.efforts.join(', ')}${s.defaultEffort ? ` · ${s.defaultEffort} unless you set it` : ''}` : 'None recorded', 'effort')}
        {line('Takes in', s.takes.join(', ') || 'Unknown', 'input')}
        {line('Gives back', s.gives.join(', ') || 'Unknown', 'outputs')}
      </dl>
      <p className="ui-note">Figures from {s.basis}.</p>
      <section><h4>Skills</h4><SkillChips skills={s.skills} /><ul className="sq-why">{s.skills.filter(k => k.state === 'proven').map(k => <li key={k.id}><b>{k.label}</b> {k.why}</li>)}</ul></section>
      <section><h4>Combat record</h4>{observed ? <dl className="sq-lines">
        {line('Runs', recordWord(observed), 'record')}
        {line('Cost of a success', observed.costPerSuccessUsd == null ? 'Unknown' : fmtUsd(observed.costPerSuccessUsd), 'cost')}
        {line('Time of a success', observed.timePerSuccessMs == null ? 'Unknown' : `${Math.round(observed.timePerSuccessMs / 1000)} s`, 'time')}
        {line('Retries', String(observed.retries), 'retries')}
        {observed.unpricedExecutions > 0 && line('Calls with no price', String(observed.unpricedExecutions), 'unpriced')}
      </dl> : <p className="ui-note">LocAI has not run it yet.</p>}</section>
      <label className="sq-note"><span>Your note</span><TextArea width="full" rows={3} value={preference.note ?? ''} onChange={e => onPreference({ note: e.target.value })} placeholder="Your own word on this model" /></label>
      {(p.providerPositioning || !!p.notes?.length || !!p.external?.length) && <DetailPill title="What else is written down"><ul className="sq-why">
        {p.providerPositioning && <li><b>Its provider says</b> {p.providerPositioning}</li>}
        {p.notes?.map(n => <li key={n}>{n}</li>)}
        {p.external?.map((e, i) => <li key={`${e.source}-${i}`}><b>{e.benchmark}</b> {e.modelId}{e.relatedVariant ? ' (a related model)' : ''}{e.score != null ? ` · ${e.score}` : ''} · {e.source}, read {e.retrievedAt}</li>)}
      </ul></DetailPill>}
    </div>
  );
}
