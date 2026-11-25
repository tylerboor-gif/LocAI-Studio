/**
 * v6.8.6.2 Gate H0 — "What TIA can do" (a TAI Tuning area): the human-readable face of the capability resolver
 * snapshot, and the home of the capability switches (§4.2.1). "Let TIA decide" at the top (on by default: Apple
 * Intelligence may look things up itself with read capabilities); then one row per capability, grouped by how it runs,
 * each with its effect, what leaves the Mac, cost basis, readiness, approval policy, whether TIA's model can call it,
 * its verifier, and its switch. Off means TIA neither uses nor offers it. Refused and unready rows say why. Apart from
 * the switches the view is read-only. Switches are stored with each capability's existing settings; the dispatcher
 * enforces them at execution (this view is the owner's choice, not the lock).
 * v6.8.8 K2 (item 9): every row is the shared SettingRow (TaiCapabilityRow.tsx says why); a standing read has one switch
 * (the capability switch and LocAI's standing consent together); Find files is turned on by choosing its folders; a
 * capability the top list already shows (Reminders, Mail, Contacts, web pages) is not listed again.
 */
import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { TaiReadersPanel } from './TaiReadersPanel';   // v6.8.6.4 Gate 7
import { Button, ButtonRow, SettingRow, Surface, TextArea, Toggle } from './ui';
import { CapabilityChips, MacAccessNote, capabilityFacts, inTopList, standingReadOf } from './TaiCapabilityRow';
import type { TaiCapability } from '../utils/tai/contracts';
import { currentCapabilitySnapshot, refreshCapabilityInputs } from '../utils/tai/capabilities/dispatch';
import { appleToolEligible } from '../utils/tai/capabilities/appleTools';
import { setCapabilitySwitch, setLetTaiDecide, setShortcutSwitch, subscribeShortcutPrefs, shortcutPrefsRevision } from '../utils/tai/shortcutPrefs';
import { saveCloudPrefs, subscribeCloudPrefs, cloudPrefsRevision, loadCloudPrefs, CLOUD_PREF_DEFAULTS } from '../utils/tai/cloudPrefs';
import { nativeConsent, nativeConsentArm, nativeConsentDisarm } from '../utils/tai/nativeClient';
import type { CapabilitySnapshot } from '../utils/tai/capabilities/resolve';

const METHOD_LABEL: Record<TaiCapability['method'], string> = {
  'native-sense': 'Senses on this Mac', shortcut: 'Shortcuts', 'host-rule': 'LocAI itself', 'conductor-retrieval': 'Look-ups with your approval', memory: 'Memory', 'cloud-lane': 'Cloud brains', 'hub-escalation': 'The Hub',
};
const METHOD_ORDER: TaiCapability['method'][] = ['native-sense', 'host-rule', 'shortcut', 'conductor-retrieval', 'memory', 'cloud-lane', 'hub-escalation'];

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

/** A standing read reads On only when TIA may use it: its capability switch is set and LocAI's consent is armed. */
const standingOn = (c: TaiCapability) => c.enabled && c.access?.localConsent === 'on';
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

export function TaiCapabilitiesView({ minutes }: { minutes?: ReactNode } = {}) {
  const rev = useSyncExternalStore(subscribeShortcutPrefs, shortcutPrefsRevision) + useSyncExternalStore(subscribeCloudPrefs, cloudPrefsRevision);
  const [snap, setSnap] = useState<CapabilitySnapshot | null>(null), [busy, setBusy] = useState(false);
  const [scopes, setScopes] = useState<string[] | null>(null);           // Find files: the folders LocAI's consent names
  const [folders, setFolders] = useState<string | null>(null);           // the folder sheet, open (one folder per line)
  const [problem, setProblem] = useState(''), [pending, setPending] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    setBusy(true);
    const [s, ledger] = await Promise.all([refreshCapabilityInputs(), nativeConsent().catch(() => null)]);
    setSnap(s); setScopes(ledger?.capabilities?.find?.(x => x.id === 'spotlight')?.scopes ?? null);   // a ledger read without its list never breaks the view setBusy(false);
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => { if (snap) setSnap(currentCapabilitySnapshot()); }, [rev]);   // a switch applies at once (local)
  /** One switch for a standing read. On: standing consent is armed, then the capability switch is set (if arming is
   *  refused nothing changes). Off: the switch is cleared first (TIA stops using it at once), then consent is disarmed. */
  const setStanding = async (c: TaiCapability, ledger: string, on: boolean, opts: { scopes?: string[] } = {}) => {
    setPending(c.id);
    try {
      if (on) { await nativeConsentArm(ledger, { standing: true, ...opts }); setCapabilitySwitch(c.id, true); }
      else { setCapabilitySwitch(c.id, false); await nativeConsentDisarm(ledger); }
      setProblem('');
    } catch (e) { setProblem(`${c.title}: ${(e as Error).message}`); }
    setPending(null); await refresh();
  };
  if (!snap) return <section className="ttune-card tai-capabilities" data-tai-capabilities aria-busy="true"><p className="tai-fine">Reading what TIA can do…</p></section>;
  const groups = METHOD_ORDER.map(m => [m, snap.entries.filter(e => e.method === m && !inTopList(e.id))] as const).filter(([, l]) => l.length);
  const folderLines = (folders ?? '').split('\n').map(f => f.trim()).filter(Boolean);

  const row = (c: TaiCapability) => {
    const k = switchKind(c), ledger = standingReadOf(c.id), callable = appleToolEligible(c) && snap.letTaiDecide;
    const on = ledger ? standingOn(c) : c.enabled, findFiles = ledger === 'spotlight';
    const onChange = (next: boolean) => {
      if (!ledger) { flip(c, next); return; }
      if (next && findFiles) { setFolders((scopes ?? []).join('\n')); return; }   // On only once a folder is chosen
      void setStanding(c, ledger, next);
    };
    const control = k
      ? <>{findFiles && on && <Button size="sm" variant="quiet" onClick={() => setFolders((scopes ?? []).join('\n'))} data-tai-folders-change>Change folders</Button>}
          <Toggle className="tai-capability-switch" label={`${c.title} on or off`} checked={on} disabled={pending === c.id} onChange={onChange} /></>
      : <span className="tai-chip is-passive" title="LocAI needs this one; it has no switch">Always on</span>;
    const folderCount = findFiles && on && scopes?.length ? `${plural(scopes.length, 'folder')} chosen` : null;
    return <SettingRow key={c.id} className="tai-capability-row" data-tai-capability={c.id} data-enabled={on ? 'on' : 'off'}
      label={<span className="tai-capability-title" title={c.description}>{c.title}</span>} chips={<CapabilityChips c={c} on={on} callable={callable} />}
      help={<span className="tai-capability-facts">{capabilityFacts(c, [folderCount])}</span>} helpFull control={control}>
      {c.access && <MacAccessNote c={c} onAsked={() => void refresh()} />}
      {findFiles && folders !== null && <Surface level={2} as="div" role="dialog" aria-label="Folders TIA may search" className="tai-folders-sheet" data-tai-folders-sheet>
        <p className="ui-setting-help">Choose the folders TIA may search, one per line. She searches file names and details there only; what is inside a file is never read.</p>
        <TextArea width="full" rows={3} aria-label="Folders TIA may search" value={folders} onChange={e => setFolders(e.target.value)} placeholder="/Users/you/Documents/Projects" data-tai-folders />
        <ButtonRow>
          <Button variant="primary" disabled={!folderLines.length || pending === c.id} onClick={() => { const chosen = folderLines; setFolders(null); void setStanding(c, 'spotlight', true, { scopes: chosen }); }} data-tai-folders-save>
            {folderLines.length ? `Turn on with ${plural(folderLines.length, 'folder')}` : 'Choose a folder first'}</Button>
          <Button variant="quiet" onClick={() => setFolders(null)} data-tai-folders-cancel>Cancel</Button>
        </ButtonRow>
      </Surface>}
      {minutes && c.id === MINUTES_ROW && minutesSettings(minutes)}
    </SettingRow>;
  };

  return <section className="ttune-card tai-capabilities" aria-labelledby="tai-capabilities-h" data-tai-capabilities>
    <header className="tai-capabilities-head">
      <h3 id="tai-capabilities-h">What TIA can do</h3>
      <span className="tai-chip is-passive">As of {new Date(snap.asOf).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</span>
      <Button size="sm" variant="quiet" disabled={busy} onClick={() => void refresh()} data-tai-capabilities-refresh>{busy ? 'Checking…' : 'Refresh'}</Button>
    </header>
    {problem && <p className="ui-alert" role="alert" data-tai-capabilities-problem>{problem}</p>}
    {/* v6.8.8 U1 (item 5): the shared Toggle in place of the older raw-checkbox switch; the same stored setting. */}
    <SettingRow className="tai-capabilities-decide" data-tai-let-tai-decide={snap.letTaiDecide ? 'on' : 'off'} label="Let TIA decide"
      help={snap.letTaiDecide ? 'Apple Intelligence may look things up itself (calendar, files, projects, read-only shortcuts). Creating follows your Ask first / Run freely choices; sending and deleting always ask; nothing can spend.' : 'TIA acts only when you ask for something explicitly. Apple Intelligence gets no tools.'}
      control={<Toggle label="Let TIA decide" checked={snap.letTaiDecide} onChange={setLetTaiDecide} />} />
    <ZeroEgressControls />
    <TaiReadersPanel entries={snap.entries} onChanged={() => void refresh()} />
    {groups.map(([m, list]) => <div key={m} className="tai-capabilities-group" data-tai-capability-group={m}>
      <h4>{METHOD_LABEL[m]}</h4>
      <div className="tai-capabilities-list">{list.map(row)}</div>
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
      <ButtonRow className="tai-cloud-unreadable-actions">
        <Button size="sm" onClick={() => saveCloudPrefs({ appleCloud: false, autoEscalate: false, macgptShare: false, zeroEgress: false })} data-tai-cloud-resolve="off">Keep cloud off</Button>
        <Button size="sm" variant="quiet" onClick={() => saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS })} data-tai-cloud-resolve="defaults">Use the defaults</Button>
      </ButtonRow>
    </div>}
    <SettingRow className="tai-capabilities-decide" data-tai-zero-egress={p.zeroEgress ? 'on' : 'off'} label="Zero-egress"
      help={p.zeroEgress ? 'Nothing TIA does leaves this Mac: no Apple Cloud, no MacGPT, no weather look-ups, and cloud voice sessions do not connect. Your other cloud settings are kept for when you turn this off.' : 'Off: your cloud settings below decide (Apple Cloud, MacGPT and approved look-ups).'}
      control={<Toggle label="Zero-egress" checked={p.zeroEgress} onChange={on => saveCloudPrefs({ zeroEgress: on })} />} />
  </>;
}
