// v6.8.5.3 Gate C — TAI Tuning › Personality: one TIA, four communication styles. Choosing a style changes how she talks,
// nothing else: tools, permissions, memory, guardrails, spend approval and provider residency are untouched. The status
// says truthfully when it takes effect (next turn of a live local session, pending for a paid realtime session, or the
// next start) and which style version the current session actually uses.
import { useSyncExternalStore } from 'react';
import { TAI_PROFILES, type TaiProfileId } from '../utils/tai/communicationProfile';
import { loadTaiBehavior, loadTaiCustomStyle, loadTaiProfile, restoreTaiBehaviorDefaults, saveTaiBehavior, saveTaiProfile, subscribeTaiBehavior, taiBehaviorVersion } from '../utils/tai/behaviorPrefs';
import { TaiBehaviorEditor } from './tai/TaiBehaviorEditor';
import type { TaiSessionV1 } from '../utils/tai/sessionProtocol';

export function TaiPersonalityPanel({ session, compact = false }: { session: TaiSessionV1; compact?: boolean }) {
  useSyncExternalStore(subscribeTaiBehavior, taiBehaviorVersion, taiBehaviorVersion);
  const profile = loadTaiProfile(), effective = loadTaiBehavior();
  const live = !['idle', 'stopped', 'error'].includes(session.state) && session.mode !== 'text';
  const status = !live ? `Saved · ${effective.hash}. Used from your next session start.`
    : session.behaviorPendingHash === effective.hash ? `Pending · ${effective.hash}. This live paid session keeps its current style; the change applies to the next session you approve. Nothing reconnected or was billed.`
    : session.behaviorHash === effective.hash ? `Applied · ${effective.hash}. TIA uses it from her next reply in this session.`
    : `Saved · ${effective.hash}. The current session uses ${session.behaviorHash ?? 'its start style'}.`;
  const pick = (id: TaiProfileId) => { if (id !== profile) saveTaiProfile(id); };
  return <section className={`tai-personality${compact ? ' is-compact' : ''}`} aria-label="TIA personality" data-tai-personality={profile}>
    {!compact && <p className="tai-fine">One TIA, four communication styles. Styles change how she talks, never what she may do: tools, permissions, memory, Apple's guardrails, spend approval and where your data goes stay exactly as they are.</p>}
    <div className="locai-pill-group" role="radiogroup" aria-label="Communication style">
      {TAI_PROFILES.map(p => <button key={p.id} type="button" role="radio" aria-checked={profile === p.id} data-tai-profile={p.id}
        className={`btn ${profile === p.id ? 'btn-primary' : 'btn-ghost'}`} title={p.blurb} onClick={() => pick(p.id)}>{p.label}</button>)}
    </div>
    {!compact && <p className="tai-fine">{TAI_PROFILES.find(p => p.id === profile)!.blurb}</p>}
    <p className="tai-fine" role="status" data-tai-personality-status>{status}</p>
    {profile === 'custom' && <TaiBehaviorEditor saved={{ ...effective, text: loadTaiCustomStyle() }} appliedHash={session.behaviorHash} live={live} onSave={text => { saveTaiBehavior(text); }} />}
    {!compact && <button type="button" className="btn btn-ghost" data-tai-personality-reset onClick={() => { restoreTaiBehaviorDefaults(); }}>Restore defaults</button>}
  </section>;
}
