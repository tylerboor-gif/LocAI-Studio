// ── SquadParty.tsx (v6.8.8.12 session 2B, A2; Ty 12-23) — Hub › Squad › Models & Roles, the party at the top ──
// Six slots, one per core role, each with the model equipped in it. Swapping a model equips that seat everywhere from then on: the
// crew that picks itself, New job, and any job preset that gives the seat no model of its own (hub.ts equipSeat). "Send party to a
// new job" opens the Hub's one box with the seats that are in; it is a shortcut, never a step a job needs, and it spends nothing.
// v6.8.8.12 session 3 (B1): his own roles are seats of the party too, made and changed here ("New role", the pencil); and a click on a
// card picks that seat for equipping: the next model clicked on the bench below goes into it (HubAccount.tsx keeps which seat).
// Under it, a job preset's own crew and models (hub.ts savePresetCrew). Shared blocks only; what a model can do is modelSheet.ts.
import { useMemo, useState, type CSSProperties } from 'react';
import { PresetEditor, needsOf, newPreset, newRole, presetToEdit, roleToEdit } from './SquadEditors';
import { explicitReviewPolicy, REVIEW_POLICY_LABEL } from '../utils/hubLifecycle';
import { benchmarkById } from '../data/benchmarks';
import { equipSeat, rolePresetNamed, roleFromPreset, savePresetCrew, getPresets, withSeat, type HubRole, type JobPreset, type RolePreset, type SeatChoice } from '../utils/hub';
import type { BriefJobRequest } from '../utils/hubBrief';
import { tokensShort, usdShort, type ModelSheet } from '../utils/modelSheet';
import { fmtUsd } from '../utils/hubCost';
import type { Speaker } from '../utils/roundtable';
import { Badge, Button, ButtonRow, IconButton, Select, Surface, SurfaceHead, Toggle, type SelectOption } from './ui';

export const PARTY_ROLES = ['lead', 'implementer', 'qa', 'reviewer', 'designer', 'researcher'] as const;
const FIRST_PARTY: readonly string[] = ['lead', 'implementer', 'qa'];
const IN_KEY = 'locai:squad:party:v1';
const readIn = (): ReadonlySet<string> => { try { const v = JSON.parse(localStorage.getItem(IN_KEY) ?? 'null') as unknown; return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : FIRST_PARTY); } catch { return new Set(FIRST_PARTY); } };

/** One model a seat can take, as Squad lists it. */
export interface SeatModel { speaker: Speaker; model: string; label: string; provider: string; accent: string; eligible: boolean; why?: string; legacy: boolean; sheet: ModelSheet }
const valueOf = (c: SeatChoice) => `${c.provider}|${c.model}`;
const choiceOf = (v: string): SeatChoice => { const i = v.indexOf('|'); return { provider: v.slice(0, i) as Speaker, model: v.slice(i + 1) }; };
/** The menu of a seat: models he can use now, today's first; how many more wait on a key is said, not hidden. */
function seatOptions(models: readonly SeatModel[]): SelectOption<string>[] {
  const can = models.filter(m => m.eligible), off = models.length - can.length;
  return [...[...can].sort((a, b) => Number(a.legacy) - Number(b.legacy)).map(m => ({ value: valueOf({ provider: m.speaker, model: m.model }), label: m.label, hint: [m.provider, m.sheet.price ? `${usdShort(m.sheet.price.input)} in, ${usdShort(m.sheet.price.output)} out` : 'price unknown', m.legacy ? 'older' : ''].filter(Boolean).join(' · ') })),
    ...(off ? [{ value: '|off', label: `${off} more are not available now`, hint: 'Connect their provider in Settings, or see why on their own tile below.', disabled: true }] : [])];
}
const effortWord = (s: ModelSheet) => (s.defaultEffort ? `Effort ${s.defaultEffort}` : s.efforts.length ? 'Effort: its own default' : 'No effort setting');

export function PartyBuilder({ roles, models, defaultModel, onSend, onEditRole, equipping = null, onEquipping, fresh = null }: {
  roles: readonly RolePreset[]; models: readonly SeatModel[];
  /** The model a seat takes when none is equipped (the provider's default). */ defaultModel: (speaker: Speaker) => string;
  /** Opens the Hub's one box with these seats. */ onSend?: (req: BriefJobRequest) => void;
  /** Opens the role editor (SquadEditors.tsx). */ onEditRole?: (role: RolePreset) => void;
  /** The seat a model picked on the bench goes into, by role id. */ equipping?: string | null; onEquipping?: (roleId: string | null) => void;
  /** The seat a model just went into. */ fresh?: string | null;
}) {
  const [inParty, setInParty] = useState(readIn);
  const options = useMemo(() => seatOptions(models), [models]);
  const own = roles.filter(r => !r.builtIn).map(r => r.id);
  const slots = [...PARTY_ROLES, ...own].flatMap(id => { const role = roles.find(r => r.id === id); if (!role) return []; const model = role.model || defaultModel(role.provider); return [{ role, model, info: models.find(m => m.speaker === role.provider && m.model === model) }]; });
  const put = (id: string, on: boolean) => setInParty(prev => { const next = new Set(prev); if (on) next.add(id); else next.delete(id); try { localStorage.setItem(IN_KEY, JSON.stringify([...next])); } catch { /* kept for this visit */ } return next; });
  const going = slots.filter(s => inParty.has(s.role.id)), stuck = going.filter(s => !s.info?.eligible);
  const send = () => onSend?.({ ask: '', acceptance: [], open: [], files: [], review: true, crew: going.map(s => roleFromPreset(s.role, s.model)) as HubRole[] });
  return (
    <Surface className="sq-party" data-squad-party>
      <SurfaceHead level={2} title="Your party" help="Click a seat, then a model below, to equip it. It counts for every job from now on."
        actions={<ButtonRow>{onEditRole && <Button data-new-role onClick={() => onEditRole(newRole())}>＋ New role</Button>}<Button variant="primary" data-send-party disabled={!onSend || !going.length || stuck.length > 0} title="Opens the “What do you want?” box with exactly these seats. Nothing is spent until you press Start there; any job can also be started without it." onClick={send}>Send party to a new job</Button></ButtonRow>} />
      <div className="sq-slots" role="list" aria-label="Party">
        {slots.map(({ role, model, info }) => {
          const on = inParty.has(role.id), aimed = equipping === role.id;
          return (
            <Surface key={role.id} level={2} as="article" role="listitem" className={`sq-slot${on ? ' is-in' : ''}${aimed ? ' is-aimed' : ''}${fresh === role.id ? ' is-fresh' : ''}`} data-party-slot={role.id} data-in-party={on ? 'yes' : 'no'} data-equipping={aimed ? '' : undefined} style={{ '--sq-tint': info?.accent ?? 'var(--text-dim)' } as CSSProperties}>
              <div className="sq-slot-head"><span className="sq-slot-crest" aria-hidden>{role.icon}</span><span className="sq-slot-role">{role.name}</span>{onEditRole && <IconButton icon="edit" className="sq-slot-edit" label={role.builtIn ? `Copy ${role.name} to make your own` : `Edit ${role.name}`} data-edit-role={role.id} onClick={() => onEditRole(roleToEdit(role))} />}<Toggle label={`${role.name} in the party`} checked={on} showState={false} onChange={v => put(role.id, v)} data-party-toggle={role.id} /></div>
              {/* the whole card is this button (its ::after covers the card); the switch, the pencil and the menu sit above it */}
              <button type="button" className="sq-slot-model" data-equip-slot={role.id} aria-pressed={aimed} disabled={!onEquipping} title={aimed ? 'Done equipping this seat' : `Equip ${role.name}: then click a model below`} onClick={() => onEquipping?.(aimed ? null : role.id)}><strong data-slot-model={model}>{info?.label ?? (model || 'No model')}</strong><span>{info?.provider ?? role.provider}<span className="nm-sr"> in {role.name}: equip another model</span></span></button>
              <div className="sq-slot-tags">
                {info && !info.eligible && <Badge tone="warn" title={info.why}>Not available now</Badge>}
                {!info && <Badge tone="warn">Pick a model</Badge>}
                {info?.sheet.speed && <Badge title={`This model can run in ${info.sheet.speed.name}, at ${info.sheet.speed.multiplier}× its price. Off until you turn it on for a job.`} data-slot-speed>{info.sheet.speed.name}</Badge>}
                {info && <Badge>{effortWord(info.sheet)}</Badge>}
                {role.tools.webSearch && <Badge title="This seat searches the web with its provider's own search, which its provider charges for.">Web search</Badge>}
                <Badge title={role.canWrite ? 'This seat may write files.' : 'This seat reads and reports; it writes no files.'}>{role.canWrite ? 'Writes' : 'Read-only'}</Badge>
              </div>
              <div className="sq-slot-foot">
                <span className="sq-wallet" title="The most this seat may spend in one job, until you change it there.">Wallet {role.ceilingUsd ? fmtUsd(role.ceilingUsd) : 'no limit'}</span>
                <span className="sq-slot-swap">
                  {role.selectionBasis === 'owner-selection' && role.builtIn && <Button variant="quiet" size="sm" data-unequip={role.id} title="Back to the model this seat starts with." onClick={() => equipSeat(role.id, null)}>Reset</Button>}
                  <Select label={`Model for ${role.name}`} action="Swap model" portal value={valueOf({ provider: role.provider, model })} options={options} onChange={v => equipSeat(role.id, choiceOf(v))} data-swap-model={role.id} />
                </span>
              </div>
            </Surface>
          );
        })}
      </div>
      <p className="ui-note" role="status" data-party-line>{!going.length ? 'Nobody is in the party yet. Switch a seat on to send it to a job.' : stuck.length ? `${stuck.map(s => s.role.name).join(' and ')} ${stuck.length === 1 ? 'needs' : 'need'} a model you can use now.`
        : `${going.length} ${going.length === 1 ? 'seat' : 'seats'} in: ${going.map(s => s.role.name).join(', ')}.${going.some(s => s.role.canWrite) ? '' : ' None of them may write files.'}`}</p>
    </Surface>
  );
}

/** A job preset's crew, and the model each of its seats takes when it is not the party's. */
export function PresetSlots({ presets, roles, models, defaultModel }: { presets: readonly JobPreset[]; roles: readonly RolePreset[]; models: readonly SeatModel[]; defaultModel: (speaker: Speaker) => string }) {
  const [picked, setPicked] = useState(presets[0]?.id ?? ''), [editing, setEditing] = useState<JobPreset | null>(null);
  const options = useMemo(() => seatOptions(models), [models]);
  const preset = presets.find(p => p.id === picked) ?? presets[0];
  if (!preset) return null;
  const seats = preset.crew.flatMap(n => { const r = rolePresetNamed(roles, n); return r ? [r] : []; }), save = (crew: string[], own: Record<string, SeatChoice>) => savePresetCrew(preset.id, { crew, seats: own }), own = preset.seats ?? {}, names = seats.map(r => r.name);
  const labelOf = (r: RolePreset) => { const model = r.model || defaultModel(r.provider), m = models.find(x => x.speaker === r.provider && x.model === model); return { label: m?.label ?? model, provider: m?.provider ?? r.provider, accent: m?.accent ?? 'var(--text-dim)' }; };
  const add = roles.filter(r => !names.includes(r.name));
  const review = explicitReviewPolicy(preset.settings), needs = needsOf(preset), bench = preset.benchmark ? benchmarkById(preset.benchmark) : undefined;
  const facts = [preset.hint, preset.settings?.output === 'job' ? 'works in the job’s own workspace' : 'works on the project’s files', review ? `review: ${REVIEW_POLICY_LABEL[review]}` : '', needs.length ? `needs: ${needs.join(', ')}` : ''].filter(Boolean);
  return (
    <Surface className="sq-presets" data-preset-slots={preset.id}>
      <SurfaceHead level={2} title="Job presets" help="The crew a preset brings, and the model of each seat. A seat follows your party until you give it a model here."
        actions={<ButtonRow><Select label="Job preset" value={preset.id} portal options={presets.map(p => ({ value: p.id, label: p.name, hint: p.hint }))} onChange={setPicked} data-preset-pick />
          {preset.builtIn && (preset.seats !== undefined) && <Button variant="quiet" data-preset-reset title="This preset's own crew again, each seat on your party's model." onClick={() => savePresetCrew(preset.id, null)}>Reset</Button>}
          <Button data-edit-preset title={preset.builtIn ? 'A built-in stays as LocAI wrote it: this starts your own copy.' : 'Its goal, crew, output and review'} onClick={() => setEditing(presetToEdit(preset))}>{preset.builtIn ? 'Copy and edit' : 'Edit preset'}</Button>
          <Button data-new-preset onClick={() => setEditing(newPreset())}>＋ New preset</Button></ButtonRow>} />
      <p className="ui-note sq-preset-facts" data-preset-facts>{bench && <Badge data-benchmark={preset.benchmark} data-crew-selection={bench.crewSelection}>Benchmark · {bench.crewSelection.replace('-', ' ')} crew</Badge>} {facts.join(' · ')}{preset.migrationNotes?.map(n => <span key={n}> · {n}</span>)}</p>
      {editing && <PresetEditor start={editing} roles={roles} onClose={() => setEditing(null)} onSaved={name => setPicked(getPresets().jobs.find(j => j.name === name && !j.builtIn)?.id ?? preset.id)} />}
      <ul className="sq-seats">
        {seats.map(r => { const mine = own[r.name], shown = labelOf(mine ? withSeat(r, mine) : r); return (
          <li key={r.id} className="sq-seat" data-preset-seat={r.name} style={{ '--sq-tint': shown.accent } as CSSProperties}>
            <span className="sq-seat-role"><span aria-hidden>{r.icon}</span> {r.name}</span>
            <span className="sq-seat-model"><strong>{shown.label}</strong> <span>{mine ? shown.provider : 'from your party'}</span></span>
            {mine && <Button variant="quiet" size="sm" onClick={() => { const { [r.name]: _gone, ...rest } = own; save(names, rest); }}>Use the party’s</Button>}
            <Select label={`Model for ${r.name} in ${preset.name}`} action="Change" portal value={mine ? valueOf(mine) : valueOf({ provider: r.provider, model: r.model || defaultModel(r.provider) })} options={options} onChange={v => save(names, { ...own, [r.name]: choiceOf(v) })} data-preset-model={r.name} />
            <IconButton icon="close" label={`Take ${r.name} out of ${preset.name}`} disabled={names.length < 2} onClick={() => save(names.filter(n => n !== r.name), own)} data-preset-remove={r.name} />
          </li>); })}
      </ul>
      {add.length > 0 && <Select label={`Add a seat to ${preset.name}`} action="Add a seat" portal value="" options={add.map(r => ({ value: r.name, label: r.name, hint: r.canWrite ? 'may write' : 'read-only' }))} onChange={v => save([...names, v], own)} data-preset-add />}
    </Surface>
  );
}

/** "1M" context and the like, one label over one figure; shared by a model's tile and its sheet. */
export const contextWord = (s: ModelSheet): string => (s.context ? tokensShort(s.context) : 'Unknown');
