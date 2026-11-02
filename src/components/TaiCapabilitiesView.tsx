/**
 * v6.8.6.2 Gate H0 — "What TAI can do" (a TAI Tuning area): the human-readable face of the capability resolver
 * snapshot, and the home of the capability switches (§4.2.1). "Let TAI decide" at the top (on by default: Apple
 * Intelligence may look things up itself with read capabilities); then one row per capability, grouped by how it runs,
 * each with its effect, what leaves the Mac, cost basis, readiness, approval policy, whether TAI's model can call it,
 * its verifier, and its switch. Off means TAI neither uses nor offers it. Refused and unready rows say why. Apart from
 * the switches the view is read-only. Switches are stored with each capability's existing settings; the dispatcher
 * enforces them at execution (this view is the owner's choice, not the lock).
 */
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import type { TaiCapability } from '../utils/tai/contracts';
import { currentCapabilitySnapshot, refreshCapabilityInputs } from '../utils/tai/capabilities/dispatch';
import { appleToolEligible } from '../utils/tai/capabilities/appleTools';
import { setCapabilitySwitch, setLetTaiDecide, setShortcutSwitch, subscribeShortcutPrefs, shortcutPrefsRevision } from '../utils/tai/shortcutPrefs';
import { saveCloudPrefs, subscribeCloudPrefs, cloudPrefsRevision } from '../utils/tai/cloudPrefs';
import type { CapabilitySnapshot } from '../utils/tai/capabilities/resolve';

const METHOD_LABEL: Record<TaiCapability['method'], string> = {
  'native-sense': 'Senses on this Mac', shortcut: 'Shortcuts', 'host-rule': 'LocAI itself', 'conductor-retrieval': 'Look-ups with your approval', memory: 'Memory', 'cloud-lane': 'Cloud brains', 'hub-escalation': 'Later builds',
};
const METHOD_ORDER: TaiCapability['method'][] = ['native-sense', 'host-rule', 'shortcut', 'conductor-retrieval', 'memory', 'cloud-lane', 'hub-escalation'];
const EFFECT: Record<string, string> = { read: 'Looks up', create: 'Creates', send: 'Sends', delete: 'Deletes', spend: 'Spends', unknown: 'Unknown effect' };
const POLICY: Record<string, string> = { auto: 'Runs on its own', free: 'Runs freely', ask: 'Asks first', 'always-ask': 'Asks every time', refused: 'Cannot run' };
const READINESS: Record<string, string> = { ready: 'Ready', 'not-ready': 'Not ready', unavailable: 'Unavailable', 'not-set-up': 'Not set up', unknown: 'Unknown' };
const COST: Record<string, string> = { free: '$0', 'quota-metered': '$0 to LocAI · daily limit applies', billed: 'Billed', unknown: 'Cost unknown' };
/** A refusal in plain words: consent that is not in place says where to give it. */
const why = (source: string) => /consent is not in place/.test(source) ? 'Needs your consent first: Decision Lab → Native capabilities' : source.replace(/^\w+ · /, '');
const where = (c: TaiCapability) => c.egress ?? (c.residency === 'this-mac' ? 'Nothing leaves this Mac.' : c.residency);

function switchKind(c: TaiCapability): 'capability' | 'cloud-pref' | 'shortcut' | null {
  if (c.method === 'shortcut' && c.id.startsWith('shortcut:')) return 'shortcut';
  const s = c.sources?.enabled ?? '';
  return s.startsWith('capability switches') ? 'capability' : s.startsWith('cloud-lane settings') ? 'cloud-pref' : null;
}
function flip(c: TaiCapability, on: boolean) {
  const k = switchKind(c);
  if (k === 'capability') setCapabilitySwitch(c.id, on);
  else if (k === 'shortcut') setShortcutSwitch(c.binding.shortcutName!, on);
  else if (k === 'cloud-pref') saveCloudPrefs({ appleCloud: on });
}

export function TaiCapabilitiesView() {
  const rev = useSyncExternalStore(subscribeShortcutPrefs, shortcutPrefsRevision) + useSyncExternalStore(subscribeCloudPrefs, cloudPrefsRevision);
  const [snap, setSnap] = useState<CapabilitySnapshot | null>(null), [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => { setBusy(true); setSnap(await refreshCapabilityInputs()); setBusy(false); }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => { if (snap) setSnap(currentCapabilitySnapshot()); }, [rev]);   // a switch applies at once (local)
  if (!snap) return <section className="ttune-card tai-capabilities" data-tai-capabilities aria-busy="true"><p className="tai-fine">Reading what TAI can do…</p></section>;
  const groups = METHOD_ORDER.map(m => [m, snap.entries.filter(e => e.method === m)] as const).filter(([, l]) => l.length);
  return <section className="ttune-card tai-capabilities" aria-labelledby="tai-capabilities-h" data-tai-capabilities>
    <header className="tai-capabilities-head">
      <h3 id="tai-capabilities-h">What TAI can do</h3>
      <span className="tai-chip is-passive">As of {new Date(snap.asOf).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</span>
      <button type="button" className="locai-pill tai-pill-tertiary" disabled={busy} onClick={() => void refresh()}>{busy ? 'Checking…' : 'Refresh'}</button>
    </header>
    <label className="gp-switch tn-switch tai-capabilities-decide" data-switch-on={snap.letTaiDecide} data-tai-let-tai-decide={snap.letTaiDecide ? 'on' : 'off'}>
      <input type="checkbox" role="switch" aria-label="Let TAI decide" checked={snap.letTaiDecide} onChange={e => setLetTaiDecide(e.target.checked)} />
      <span className="gp-switch-track" aria-hidden />
      <span><strong>Let TAI decide <span className="tn-switch-state" data-switch-state>{snap.letTaiDecide ? 'On' : 'Off'}</span></strong>
        <small>{snap.letTaiDecide ? 'Apple Intelligence may look things up itself (calendar, files, projects, read-only shortcuts). Creating follows your Ask first / Run freely choices; sending and deleting always ask; nothing can spend.' : 'TAI acts only when you ask for something explicitly. Apple Intelligence gets no tools.'}</small></span>
    </label>
    {groups.map(([m, list]) => <div key={m} className="tai-capabilities-group" data-tai-capability-group={m}>
      <h4>{METHOD_LABEL[m]}</h4>
      <ul className="tai-capabilities-list">{list.map(c => { const k = switchKind(c), callable = appleToolEligible(c) && snap.letTaiDecide; return <li key={c.id} className="tai-capability-row" data-tai-capability={c.id} data-enabled={c.enabled ? 'on' : 'off'}>
        <div className="tai-capability-main">
          <span className="tai-capability-title" title={c.description}>{c.title}</span>
          <span className="tai-chip" data-effect={c.effect}>{EFFECT[c.effect] ?? c.effect}</span>
          <span className="tai-chip" data-state={c.readiness === 'ready' ? 'ready' : c.readiness === 'unknown' ? 'unknown' : 'missing'} title={c.readinessReason}>{READINESS[c.readiness]}</span>
          <span className="tai-chip is-passive" data-tai-capability-policy={c.approval.policy} title={c.approval.source}>{POLICY[c.approval.policy]}</span>
          {callable && <span className="tai-chip is-passive" data-tai-capability-callable>TAI can call it</span>}
          {k ? <label className="gp-switch tn-switch tai-capability-switch" data-switch-on={c.enabled}>
              <input type="checkbox" role="switch" aria-label={`${c.title} on or off`} checked={c.enabled} onChange={e => flip(c, e.target.checked)} />
              <span className="gp-switch-track" aria-hidden /><span className="tn-switch-state" data-switch-state>{c.enabled ? 'On' : 'Off'}</span></label>
            : <span className="tai-chip is-passive" title="LocAI needs this one; it has no switch">Always on</span>}
        </div>
        <p className="tai-capability-facts">{where(c)} · {COST[c.cost.basis]}{c.verification ? ` · checked afterwards through ${c.verification.postcheck.capabilityId}` : ''}{c.approval.policy === 'refused' || c.readiness !== 'ready' ? ` · ${c.readiness !== 'ready' && c.readinessReason ? c.readinessReason : why(c.approval.source)}` : ''}</p>
      </li>; })}</ul>
    </div>)}
  </section>;
}
