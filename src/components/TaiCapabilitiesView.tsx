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
import { Button, ButtonRow, Disclosure, SettingRow, Surface, TextArea, Toggle } from './ui';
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
  const [scopesOf, setScopesOf] = useState<Record<string, string[] | null>>({});   // Find files / Save to your folder: the folders LocAI's consent names
  const [folders, setFolders] = useState<string | null>(null), [foldersFor, setFoldersFor] = useState<string | null>(null);   // the folder sheet, open (one folder per line)
  const [problem, setProblem] = useState(''), [pending, setPending] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    setBusy(true);
    const [s, ledger] = await Promise.all([refreshCapabilityInputs(), nativeConsent().catch(() => null)]);
    setSnap(s); setScopesOf(Object.fromEntries(['spotlight', 'save-folder'].map(id => [id, ledger?.capabilities?.find?.(x => x.id === id)?.scopes ?? null]))); setBusy(false);   // a ledger read without its list never breaks the view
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
    const on = ledger ? standingOn(c) : c.enabled, findFiles = ledger === 'spotlight' || ledger === 'save-folder', saveFolder = ledger === 'save-folder';
    const scopes = ledger ? scopesOf[ledger] ?? null : null;
    const openSheet = () => { setFolders((scopes ?? []).join('\n')); setFoldersFor(ledger); };
    const onChange = (next: boolean) => {
      if (!ledger) { flip(c, next); return; }
      if (next && findFiles) { openSheet(); return; }   // On only once a folder is chosen
      void setStanding(c, ledger, next);
    };
    const control = k || saveFolder
      ? <>{findFiles && on && <Button size="sm" variant="quiet" onClick={openSheet} data-tai-folders-change>{saveFolder ? 'Change folder' : 'Change folders'}</Button>}
          <Toggle className="tai-capability-switch" label={`${c.title} on or off`} checked={on} disabled={pending === c.id} onChange={onChange} /></>
      : <span className="tai-chip is-passive" title="LocAI needs this one; it has no switch">Always on</span>;
    const folderCount = findFiles && on && scopes?.length ? (saveFolder ? `Saves into ${scopes[0]}` : `${plural(scopes.length, 'folder')} chosen`) : null;
    return <SettingRow key={c.id} className="tai-capability-row" data-tai-capability={c.id} data-enabled={on ? 'on' : 'off'}
      label={<span className="tai-capability-title" title={c.description}>{c.title}</span>} chips={<CapabilityChips c={c} on={on} callable={callable} />}
      help={<span className="tai-capability-facts">{capabilityFacts(c, [folderCount])}</span>} helpFull control={control}>
      {c.access && <MacAccessNote c={c} onAsked={() => void refresh()} />}
      {findFiles && folders !== null && foldersFor === ledger && <Surface level={2} as="div" role="dialog" aria-label={saveFolder ? 'The folder TIA may save into' : 'Folders TIA may search'} className="tai-folders-sheet" data-tai-folders-sheet>
        <p className="ui-setting-help">{saveFolder ? 'Choose the one folder TIA may save into when you ask her to save something. She writes Markdown (.md) files there only, never over a file that is already there.' : 'Choose the folders TIA may search, one per line. She searches file names and details there only; what is inside a file is never read.'}</p>
        <TextArea width="full" rows={saveFolder ? 1 : 3} aria-label={saveFolder ? 'The folder TIA may save into' : 'Folders TIA may search'} value={folders} onChange={e => setFolders(e.target.value)} placeholder={saveFolder ? '/Users/you/Documents/TIA' : '/Users/you/Documents/Projects'} data-tai-folders />
        <ButtonRow>
          <Button variant="primary" disabled={!folderLines.length || pending === c.id} onClick={() => { const chosen = saveFolder ? folderLines.slice(0, 1) : folderLines; setFolders(null); void setStanding(c, ledger!, true, { scopes: chosen }); }} data-tai-folders-save>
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
    <TaiDeliveryHelp />
  </section>;
}

/** v6.8.8.2 Gate E (E4): one plain paragraph each for what is new in this build. */
export const DELIVERY_HELP: ReadonlyArray<{ id: string; title: string; text: string }> = [
  { id: 'pill', title: 'The pill by her orb', text: 'When something is waiting for you, a small pill sits on the edge of TIA’s orb and says what it is: “2 changes overnight”, “1 idea”, “1 job finished”. On the big stage the same thing is a warm neuron in her network, with its pathways lit; signal runs along them when something new arrives. No pill means nothing is waiting. You can also just ask her “what’s waiting?”.' },
  { id: 'drawer', title: 'What is waiting, and the conversation', text: 'Click the pill (or the neuron) to see what is waiting. Each item says what it is and why, with how much evidence: Undo or Keep for a change she made, and Do it, Later or Dismiss for an idea. Later brings it back next conversation; Dismiss means she won’t suggest it again. On Mini TIA, click the bubble beside her to open this conversation inside her composer; it folds back when the conversation ends or goes quiet.' },
  { id: 'save', title: '“Save this”', text: 'Ask TIA to save this conversation, notes, or a write-up of what you decided. She saves it as a Markdown file in a LocAI Project (TIA unless you name one), in Apple Notes, or in the one Mac folder you chose under “Save to your folder”. She never writes over a file that is already there. She tells you where it went once it is really saved.' },
  { id: 'sleep', title: 'The sleep pass', text: 'Overnight, or after half an hour with no conversation, TIA tidies her memory: she merges repeats, lets go of what was outdated or came from LocAI’s own text, and rewrites her handover note. She also learns from your day’s turns: which kinds of question should go to her deep brain, and short examples that help her read your requests. Each change is tried on your earlier turns first and kept only if it helps without breaking anything. It shows at the orb with Undo, and if a change makes things worse she undoes it herself and tells you. Pause it in Health › Sleep.' },
];
export function TaiDeliveryHelp() {
  return <Disclosure title="How the pill, “Save this” and the sleep pass work" className="tai-delivery-help" data-tai-delivery-help>
    {DELIVERY_HELP.map(h => <div key={h.id} data-tai-help={h.id}><h4>{h.title}</h4><p className="ui-note">{h.text}</p></div>)}
  </Disclosure>;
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
