// ── SquadEditors.tsx (v6.8.8.12 session 3, B1; Ty 12-23) — making and changing a role or a job preset, where it is used ──
// "Presets & Repository" was a page of its own beside the page that shows the same roles and presets. It is gone: "New role" stands in
// Your party, "New preset" in Job presets, and each opens one of these over the page. Everything the old page could do is here:
//   · A role: name, icon, provider, model, kind, ceiling, may it write, its brief. A built-in's name and brief are LocAI's, so
//     changing one starts a copy; its model is swapped on its card.
//   · A job preset: name, hint, goal, crew, output, review, what it needs. A built-in is copied the same way.
// Nothing is saved before Save. The store is hub.ts (saveRolePreset, saveJobPreset), as before.
import { useState, type ReactNode } from 'react';
import { deleteJobPreset, deleteRolePreset, saveJobPreset, saveRolePreset, type JobPreset, type RolePreset } from '../utils/hub';
import { REVIEW_POLICY_LABEL, reviewPolicyOf, withReviewPolicy, type ReviewPolicy } from '../utils/hubLifecycle';
import { SPEAKER_META, type Speaker } from '../utils/roundtable';
import { providerIdForSpeaker } from '../utils/providerNames';
import { resolveRoster, rosterLabel } from '../utils/rosters';
import type { ProviderConnection } from '../utils/providerConnections';
import { RoleIconPicker, sanitizeRoleIcon } from './RoleIconPicker';
import { Button, ButtonRow, Field, Popover, Select, SettingRow, TextArea, Toggle, onShell } from './ui';

const SPEAKERS = (Object.keys(SPEAKER_META) as Speaker[]).map(id => ({ value: id, label: SPEAKER_META[id].label }));
export const newRole = (): RolePreset => ({ id: '', name: '', icon: '●', kind: 'worker', provider: 'kimi', model: '', ceilingUsd: 1, canWrite: false, tools: {}, brief: '' });
export const newPreset = (): JobPreset => ({ id: '', name: '', hint: '', goal: '', crew: ['Lead', 'Implementer', 'Scribe'] });
/** His own to change; a built-in starts a copy. */
export const roleToEdit = (r: RolePreset): RolePreset => (r.builtIn ? { ...r, id: '', name: `${r.name} (copy)`, builtIn: false } : { ...r });
export const presetToEdit = (p: JobPreset): JobPreset => (p.builtIn ? { ...p, id: '', name: `${p.name} (copy)`, builtIn: false } : { ...p });

const Labelled = ({ label, wide = false, children }: { label: string; wide?: boolean; children: ReactNode }) => <div className={`sq-field${wide ? ' is-wide' : ''}`}><span className="sq-field-label">{label}</span>{children}</div>;
function Foot({ canSave, onSave, onClose, onDelete }: { canSave: boolean; onSave: () => void; onClose: () => void; onDelete?: () => void }) {
  return <ButtonRow className="sq-edit-foot">{onDelete && <Button variant="danger" size="sm" className="sq-edit-delete" data-squad-delete onClick={onDelete}>Delete</Button>}<Button variant="quiet" onClick={onClose}>Cancel</Button><Button variant="primary" data-squad-save disabled={!canSave} onClick={onSave}>Save</Button></ButtonRow>;
}

export function RoleEditor({ start, roles, catalogs, connections, onClose }: { start: RolePreset; roles: readonly RolePreset[]; catalogs: Partial<Record<Speaker, Array<{ id: string; label: string }>>>; connections: readonly ProviderConnection[]; onClose: () => void }) {
  const [role, setRole] = useState(start), set = (p: Partial<RolePreset>) => setRole(r => ({ ...r, ...p }));
  const provider = providerIdForSpeaker(role.provider), roster = resolveRoster(provider, catalogs[role.provider] ?? [], connections.find(c => c.id === provider));
  const mine = { selectionBasis: 'owner-selection' as const, selectionDetail: undefined };
  return onShell(
    <Popover title={start.id ? `Edit ${start.name}` : 'New role'} label={start.id ? `Edit the role ${start.name}` : 'New role'} onClose={onClose} className="sq-edit" data-role-editor={start.id || 'new'}>
      <div className="sq-edit-grid">
        {!start.id && !start.recommendationId && <Labelled label="Start from" wide><Select label="Start from" portal width="full" value="" action="An existing role, or fill in your own below" options={roles.map(r => ({ value: r.id, label: r.name, hint: r.brief.slice(0, 90) }))} onChange={id => { const from = roles.find(r => r.id === id); if (from) setRole({ ...from, id: '', name: `${from.name} (copy)`, builtIn: false }); }} data-role-from /></Labelled>}
        <Labelled label="Name"><Field autoFocus width="full" aria-label="Role name" value={role.name} onChange={e => set({ name: e.target.value })} /></Labelled>
        <Labelled label="Icon"><RoleIconPicker value={role.icon} used={roles.map(r => r.icon)} onChange={icon => set({ icon })} /></Labelled>
        <Labelled label="Provider"><Select<Speaker> label="Provider" portal width="full" value={role.provider} options={SPEAKERS} onChange={p => set({ provider: p, model: '', userOverrode: !!role.recommendedModel, ...mine })} /></Labelled>
        <Labelled label="Model"><Select label="Model" portal width="full" value={role.model ?? ''} options={[{ value: '', label: 'Its provider’s current default' }, ...roster.map(m => ({ value: m.id, label: rosterLabel(m), hint: m.eligible ? undefined : 'not available now', disabled: !m.eligible && m.id !== role.model }))]} onChange={model => set({ model, userOverrode: !!role.recommendedModel && model !== role.recommendedModel, ...mine })} /></Labelled>
        <Labelled label="Kind"><Select<RolePreset['kind']> label="Kind" portal width="full" value={role.kind} options={[{ value: 'worker', label: 'Worker' }, { value: 'lead', label: 'Lead' }]} onChange={kind => set({ kind })} /></Labelled>
        <Labelled label="Most it may spend in a job, $"><Field type="number" min={0} step={0.25} width="full" aria-label="Ceiling in dollars" value={role.ceilingUsd} onChange={e => set({ ceilingUsd: Math.max(0, Number(e.target.value) || 0) })} /></Labelled>
        <div className="is-wide"><SettingRow label="May write" help="Lets this role change files in the project." control={<Toggle checked={role.canWrite} onChange={canWrite => set({ canWrite })} label="May write" />} /></div>
        {role.recommendationId && <p className="ui-note is-wide">Recommendation evidence: {role.recommendationId}{role.userOverrode ? ' · overridden by you' : ' · selected'}</p>}
        <Labelled label="Brief" wide><TextArea width="full" rows={5} aria-label="Brief" placeholder="What this role does, and what it leaves to others." value={role.brief} onChange={e => set({ brief: e.target.value })} /></Labelled>
        <p className="ui-note is-wide">A role spends through its provider’s own connection; the Hub has no key of its own.</p>
      </div>
      <Foot canSave={!!role.name.trim()} onClose={onClose}
        onSave={() => { saveRolePreset({ ...role, name: role.name.trim(), id: role.id || undefined, icon: sanitizeRoleIcon(role.icon) || '●' }); onClose(); }}
        onDelete={start.id ? () => { if (window.confirm(`Delete the role “${start.name}”?`)) { deleteRolePreset(start.id); onClose(); } } : undefined} />
    </Popover>);
}

const NEEDS = [['requiresRepository', 'Repository'], ['requiresBuildPlan', 'Build plan'], ['requiresTicketBundle', 'Ticket bundle'], ['requiresAudio', 'Audio'], ['qualificationRequired', 'Qualification']] as const;
/** What a preset asks for before it can run, in words. */
export const needsOf = (p: Pick<JobPreset, 'requirements'>): string[] => NEEDS.filter(([k]) => p.requirements?.[k]).map(([, label]) => label.toLowerCase());
export function PresetEditor({ start, roles, onClose, onSaved }: { start: JobPreset; roles: readonly RolePreset[]; onClose: () => void; onSaved?: (name: string) => void }) {
  const [job, setJob] = useState(start), set = (p: Partial<JobPreset>) => setJob(j => ({ ...j, ...p }));
  const chip = (key: string, label: ReactNode, on: boolean, flip: () => void) => <button key={key} type="button" className={`hub-chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={flip}>{label}</button>;
  return onShell(
    <Popover title={start.id ? `Edit ${start.name}` : 'New preset'} label={start.id ? `Edit the job preset ${start.name}` : 'New job preset'} onClose={onClose} className="sq-edit" data-preset-editor={start.id || 'new'}>
      <div className="sq-edit-grid">
        <Labelled label="Name"><Field autoFocus width="full" aria-label="Preset name" value={job.name} onChange={e => set({ name: e.target.value })} /></Labelled>
        <Labelled label="Hint"><Field width="full" aria-label="Hint" value={job.hint} onChange={e => set({ hint: e.target.value })} /></Labelled>
        <Labelled label="Goal" wide><TextArea width="full" rows={5} aria-label="Goal" value={job.goal} onChange={e => set({ goal: e.target.value })} /></Labelled>
        <Labelled label="Crew" wide><div className="hub-chips" role="group" aria-label="Crew">{roles.map(r => { const on = job.crew.includes(r.name); return chip(r.id, <>{r.icon} {r.name}</>, on, () => set({ crew: on ? job.crew.filter(c => c !== r.name) : [...job.crew, r.name] })); })}</div></Labelled>
        <Labelled label="Output"><Select<'project' | 'job'> label="Output" portal width="full" value={job.settings?.output === 'job' ? 'job' : 'project'} options={[{ value: 'project', label: 'Project files' }, { value: 'job', label: 'Job workspace' }]} onChange={output => set({ settings: { ...(job.settings ?? {}), output } })} /></Labelled>
        <Labelled label="Review"><Select<ReviewPolicy> label="Review" portal width="full" value={reviewPolicyOf(job.settings?.reviewPolicy || job.settings?.reviewGate !== undefined ? job.settings : { reviewPolicy: 'final-output' })} options={(['final-output', 'every-task', 'off'] as const).map(p => ({ value: p, label: REVIEW_POLICY_LABEL[p] }))} onChange={policy => set({ settings: { ...(job.settings ?? {}), ...withReviewPolicy(policy) } })} /></Labelled>
        <Labelled label="What it needs before it can run" wide><div className="hub-chips" role="group" aria-label="What it needs">{NEEDS.map(([key, label]) => chip(key, label, !!job.requirements?.[key], () => set({ requirements: { ...(job.requirements ?? {}), [key]: !job.requirements?.[key] } })))}</div></Labelled>
      </div>
      <Foot canSave={!!job.name.trim() && !!job.goal.trim() && job.crew.length > 0} onClose={onClose}
        onSave={() => { saveJobPreset({ ...job, name: job.name.trim(), id: job.id || undefined }); onSaved?.(job.name.trim()); onClose(); }}
        onDelete={start.id ? () => { if (window.confirm(`Delete the preset “${start.name}”?`)) { deleteJobPreset(start.id); onClose(); } } : undefined} />
    </Popover>);
}
