// ── HubSeatChooser.tsx (v6.8.8.4 Gate D3) — ONE SEAT'S PROVIDER AND MODEL ──
//
// The Team editor's provider and model fields, moved here unchanged so the one box's draft crew changes a seat with the
// same chooser before Start (Ty: "I should be able to make crew selections here before starting a job"). Not a second
// chooser: Team renders this component too.
//
// v6.4.2 (§29/§30) — ELIGIBILITY COMES FROM ONE PLACE. `connectionFor` maps a Speaker to its connection record, and
// `roleRoster` resolves that provider's catalogue through `resolveRoster`. Both are thin on purpose: the rules live in
// utils/rosters.ts, and this component's job is to render them, not to restate them.

import { useCallback } from 'react';
import type { HubRole } from '../utils/hub';
import { defaultTextModel } from '../utils/modelDefaults';
import { rateFor } from '../utils/hubCost';
import { resolveRoster, rosterLabel, providerSelectable } from '../utils/rosters';
import type { ProviderConnection } from '../utils/providerConnections';
import { providerIdForSpeaker } from '../utils/providerNames';
import { SPEAKER_META, type Speaker } from '../utils/roundtable';

const SPEAKERS = (Object.keys(SPEAKER_META) as Speaker[]).map(id => ({ id, label: SPEAKER_META[id].label }));

export function SeatChooser({ role: r, catalogs, connections, onPatch }: {
  role: HubRole;
  catalogs: Partial<Record<Speaker, ReadonlyArray<{ id: string; label?: string }>>>;
  connections: readonly ProviderConnection[];
  onPatch: (patch: Partial<HubRole>) => void;
}) {
  const connectionFor = useCallback((speaker: Speaker) => connections.find(c => c.id === providerIdForSpeaker(speaker)), [connections]);
  const roleRoster = useCallback(
    (speaker: Speaker, current: string) => {
      const candidates = (catalogs[speaker] ?? []).map(m => ({ id: m.id, label: m.label ?? m.id }));
      // Keep whatever the role already holds in the list even if it is no
      // longer offered, so an existing job renders its own configuration
      // rather than appearing to have no model at all.
      const withCurrent = current && !candidates.some(m => m.id === current)
        ? [...candidates, { id: current, label: current }]
        : candidates;
      // §22 — a Hub role is crew work. A creative service offered here would be
      // a wrong answer wearing the shape of a choice.
      return resolveRoster(providerIdForSpeaker(speaker), withCurrent, connectionFor(speaker), { modelClass: 'crew' });
    },
    [catalogs, connectionFor],
  );
  const { assumed } = r.model ? rateFor(r.provider, r.model) : { assumed: true };
  return (
    <>
      <label className="hub-field" title="Which provider answers for this role."><span>Provider</span>
        <select value={r.provider} onChange={e => { const p = e.target.value as Speaker; onPatch({ provider: p, model: defaultTextModel(p, catalogs[p]), tools: {}, requestedModelConfig: undefined, selectionBasis: 'owner-selection', selectionDetail: 'You changed the provider; its default model filled the seat.' }); }}>
          {/* v6.4.2 (§29/§30) — a provider with no usable connection is
              shown DISABLED with its reason, not omitted. A short list is
              how a user concludes a provider does not exist (C5.6). */}
          {SPEAKERS.map(s => {
            const sel = providerSelectable(connectionFor(s.id));
            return (
              <option key={s.id} value={s.id} disabled={!sel.ok && s.id !== r.provider} title={sel.detail}>
                {s.label}{sel.ok ? '' : ' — not connected'}
              </option>
            );
          })}
        </select>
        {(() => { const sel = providerSelectable(connectionFor(r.provider)); return sel.ok ? null : <span className="hub-fine">{sel.detail}</span>; })()}
        </label>
      <label className="hub-field" title={`The exact model this role spends on, from your live catalog.${assumed ? ' Rate for the estimate is assumed (not in the pricing table).' : ''}`}><span>Model</span>
        <select value={r.model} onChange={e => onPatch({ model: e.target.value, requestedModelConfig: undefined, selectionBasis: 'owner-selection', selectionDetail: undefined })}>
          {!r.model && <option value="">pick a model</option>}
          {/* THE SINGLE ELIGIBILITY SEAM. This picker asks
              `resolveRoster` rather than re-deriving connection or
              region rules locally — those rules already disagreed once
              across five provider vocabularies, and a second copy here
              would be the sixth. */}
          {roleRoster(r.provider, r.model).map(m => (
            <option key={m.id} value={m.id} disabled={!m.eligible && m.id !== r.model} title={m.detail}>
              {rosterLabel(m)}{m.eligible ? '' : ` — ${m.reason === 'region-unavailable' ? 'not in this region' : 'unavailable'}`}
            </option>
          ))}
        </select>
        {(() => {
          const picked = roleRoster(r.provider, r.model).find(m => m.id === r.model);
          return picked && !picked.eligible ? <span className="hub-fine hub-warn">{picked.detail}</span> : null;
        })()}
        </label>
    </>
  );
}
