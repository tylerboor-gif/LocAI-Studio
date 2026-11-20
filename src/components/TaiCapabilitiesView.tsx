/**
 * v6.8.6.2 Gate H0 — "What TAI can do" (a TAI Tuning area): the human-readable face of the capability resolver
 * snapshot, and the home of the capability switches (§4.2.1). "Let TAI decide" at the top (on by default: Apple
 * Intelligence may look things up itself with read capabilities); then one row per capability, grouped by how it runs,
 * each with its effect, what leaves the Mac, cost basis, readiness, approval policy, whether TAI's model can call it,
 * its verifier, and its switch. Off means TAI neither uses nor offers it. Refused and unready rows say why. Apart from
 * the switches the view is read-only. Switches are stored with each capability's existing settings; the dispatcher
 * enforces them at execution (this view is the owner's choice, not the lock).
 */
import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { TaiReadersPanel } from './TaiReadersPanel';   // v6.8.6.4 Gate 7
import { SettingRow, Toggle } from './ui';
import type { TaiCapability } from '../utils/tai/contracts';
import { currentCapabilitySnapshot, refreshCapabilityInputs } from '../utils/tai/capabilities/dispatch';
import { appleToolEligible } from '../utils/tai/capabilities/appleTools';
import { setCapabilitySwitch, setLetTaiDecide, setShortcutSwitch, subscribeShortcutPrefs, shortcutPrefsRevision } from '../utils/tai/shortcutPrefs';
import { saveCloudPrefs, subscribeCloudPrefs, cloudPrefsRevision, loadCloudPrefs, CLOUD_PREF_DEFAULTS } from '../utils/tai/cloudPrefs';
import { nativeConsentDisarm } from '../utils/tai/nativeClient';
import type { CapabilitySnapshot } from '../utils/tai/capabilities/resolve';

const METHOD_LABEL: Record<TaiCapability['method'], string> = {
  'native-sense': 'Senses on this Mac', shortcut: 'Shortcuts', 'host-rule': 'LocAI itself', 'conductor-retrieval': 'Look-ups with your approval', memory: 'Memory', 'cloud-lane': 'Cloud brains', 'hub-escalation': 'The Hub',
};
const METHOD_ORDER: TaiCapability['method'][] = ['native-sense', 'host-rule', 'shortcut', 'conductor-retrieval', 'memory', 'cloud-lane', 'hub-escalation'];
const EFFECT: Record<string, string> = { read: 'Looks up', configure: 'Changes a setting', create: 'Creates', send: 'Sends', delete: 'Deletes', spend: 'Spends', unknown: 'Unknown effect' };
const POLICY: Record<string, string> = { auto: 'Runs on its own', free: 'Runs freely', ask: 'Asks first', 'always-ask': 'Asks every time', refused: 'Cannot run' };
const READINESS: Record<string, string> = { ready: 'Ready', 'not-ready': 'Not ready', unavailable: 'Unavailable', 'not-set-up': 'Not set up', unknown: 'Unknown' };
const COST: Record<string, string> = { free: '$0', 'quota-metered': '$0 to LocAI · daily limit applies', billed: 'Billed', unknown: 'Cost unknown' };
/** A refusal in plain words: consent that is not in place says where to give it. */
const why = (source: string) => /consent is not in place/.test(source) ? 'Needs your consent first: Test Lab → Native capabilities' : source.replace(/^\w+ · /, '');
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

/* v6.8.8 Gate C — Listening & minutes (its settings, from the host) belongs with the capability it configures: the Take
   minutes row (`scribe.start`). It is shown under that row, open, titled "Listening & minutes". If the snapshot has no such
   row it is shown once at the end instead, so it is never missing and never shown twice. */
const MINUTES_ROW = 'scribe.start';
const minutesSettings = (minutes: ReactNode) => <div className="tai-capability-settings" data-tai-minutes-capability>
  <h5 className="tai-capability-settings-head">Listening &amp; minutes</h5>{minutes}</div>;

export function TaiCapabilitiesView({ minutes }: { minutes?: ReactNode } = {}) {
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
    {/* v6.8.8 U1 (item 5): the shared Toggle in place of the older raw-checkbox switch; the same stored setting. */}
    <SettingRow className="tai-capabilities-decide" data-tai-let-tai-decide={snap.letTaiDecide ? 'on' : 'off'} label="Let TAI decide"
      help={snap.letTaiDecide ? 'Apple Intelligence may look things up itself (calendar, files, projects, read-only shortcuts). Creating follows your Ask first / Run freely choices; sending and deleting always ask; nothing can spend.' : 'TAI acts only when you ask for something explicitly. Apple Intelligence gets no tools.'}
      control={<Toggle label="Let TAI decide" checked={snap.letTaiDecide} onChange={setLetTaiDecide} />} />
    <ZeroEgressControls />
    <TaiReadersPanel onChanged={() => void refresh()} />
    {groups.map(([m, list]) => <div key={m} className="tai-capabilities-group" data-tai-capability-group={m}>
      <h4>{METHOD_LABEL[m]}</h4>
      <ul className="tai-capabilities-list">{list.map(c => { const k = switchKind(c), callable = appleToolEligible(c) && snap.letTaiDecide; return <li key={c.id} className="tai-capability-row" data-tai-capability={c.id} data-enabled={c.enabled ? 'on' : 'off'}>
        <div className="tai-capability-main">
          <span className="tai-capability-title" title={c.description}>{c.title}</span>
          <span className="tai-chip" data-effect={c.effect}>{EFFECT[c.effect] ?? c.effect}</span>
          <span className="tai-chip" data-state={c.readiness === 'ready' ? 'ready' : c.readiness === 'unknown' ? 'unknown' : 'missing'} title={c.readinessReason}>{READINESS[c.readiness]}</span>
          <span className="tai-chip is-passive" data-tai-capability-policy={c.approval.policy} title={c.approval.source}>{POLICY[c.approval.policy]}</span>
          {callable && <span className="tai-chip is-passive" data-tai-capability-callable>TAI can call it</span>}
          {k ? <Toggle className="tai-capability-switch" label={`${c.title} on or off`} checked={c.enabled} onChange={on => flip(c, on)} />
            : <span className="tai-chip is-passive" title="LocAI needs this one; it has no switch">Always on</span>}
        </div>
        <p className="tai-capability-facts">{where(c)} · {COST[c.cost.basis]}{c.verification ? ` · checked afterwards through ${c.verification.postcheck.capabilityId}` : ''}{c.approval.policy === 'refused' || c.readiness !== 'ready' ? ` · ${c.readiness !== 'ready' && c.readinessReason ? c.readinessReason : why(c.approval.source)}` : ''}</p>
        {c.access && <ConsentLine c={c} onChanged={() => void refresh()} />}
        {minutes && c.id === MINUTES_ROW && minutesSettings(minutes)}
      </li>; })}</ul>
    </div>)}
    {minutes && !snap.entries.some(e => e.id === MINUTES_ROW) && <div className="tai-capabilities-group" data-tai-capability-group="minutes">{minutesSettings(minutes)}</div>}
  </section>;
}

/** v6.8.6.3 Gate A (A04): the Zero-egress switch, and the banner when TAI's cloud settings could not be read. */
export function ZeroEgressControls() {
  useSyncExternalStore(subscribeCloudPrefs, cloudPrefsRevision);
  const p = loadCloudPrefs();
  return <>
    {p.unreadable && <div className="tai-cloud-unreadable" role="alert" data-tai-cloud-unreadable>
      <p className="tai-fine">{p.unreadable} Until you choose, no cloud lane runs: Apple Cloud and MacGPT are off and nothing escalates.</p>
      <div className="tai-cloud-unreadable-actions">
        <button type="button" className="locai-pill" onClick={() => saveCloudPrefs({ appleCloud: false, autoEscalate: false, macgptShare: false, zeroEgress: false })} data-tai-cloud-resolve="off">Keep cloud off</button>
        <button type="button" className="locai-pill tai-pill-tertiary" onClick={() => saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS })} data-tai-cloud-resolve="defaults">Use the defaults</button>
      </div>
    </div>}
    <SettingRow className="tai-capabilities-decide" data-tai-zero-egress={p.zeroEgress ? 'on' : 'off'} label="Zero-egress"
      help={p.zeroEgress ? 'Nothing TAI does leaves this Mac: no Apple Cloud, no MacGPT, no weather look-ups, and cloud voice sessions do not connect. Your other cloud settings are kept for when you turn this off.' : 'Off: your cloud settings below decide (Apple Cloud, MacGPT and approved look-ups).'}
      control={<Toggle label="Zero-egress" checked={p.zeroEgress} onChange={on => saveCloudPrefs({ zeroEgress: on })} />} />
  </>;
}

/** v6.8.6.3 Gate B: a sense's two permissions, always visible: macOS's and LocAI's (standing, for today or off), since
 *  when and when it was last used, with one-tap Turn off. Turning a read sense on lives in Native capabilities. */
const when = (t?: number | null) => t ? new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : null;
function ConsentLine({ c, onChanged }: { c: TaiCapability; onChanged: () => void }) {
  const a = c.access!;
  const local = a.localConsent === 'unknown' ? 'unknown' : a.localConsent === 'off' ? 'off' : a.localKind === 'standing' ? `on until you turn it off${a.localSince ? ` · since ${when(a.localSince)}` : ''}` : a.localKind === 'per-use' ? 'asked each time' : `on for today${a.localExpiresAt ? ` (until ${new Date(a.localExpiresAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })})` : ''}`;
  const id = c.id === 'sense.calendar.read' ? 'calendar-read' : c.id === 'sense.spotlight.search' ? 'spotlight' : c.id === 'sense.reminders.read' ? 'reminders-read' : c.id === 'sense.mail.read' ? 'mail-read' : null;
  return <p className="tai-capability-facts tai-capability-consent" data-tai-capability-consent={a.localKind} data-consent-on={a.localConsent}>
    <span>macOS: {a.platform ?? 'not asked'} · LocAI: {local}{a.canStand ? ` · last used ${when(a.lastUsedAt) ?? 'not yet'}` : ''}</span>
    {id && a.localConsent === 'on' && <button type="button" className="locai-pill tai-pill-tertiary" onClick={() => void nativeConsentDisarm(id).finally(onChanged)} data-tai-consent-revoke={id}>Turn off</button>}
  </p>;
}

