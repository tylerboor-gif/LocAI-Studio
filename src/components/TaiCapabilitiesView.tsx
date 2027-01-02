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
import { DesktopPermissionTest } from './TaiDesktopPermission';   // v6.8.8.11 s2 (Gate C)
import { chooseFolder } from './TaiRetrievalApprovals';   // v6.8.8.9 s5 (0.5)
import { MacCommandPills, MusicLibraryPill } from './MacCommandPills';   // v6.8.8.8 s8 (R5); s9 (Y5)
import { NeverTouchCard, PressingPill, TypingPill } from './HandsAbilities';   // v6.8.8.8 s9 (H2.3, H2.4); s10 (H4) pressing
import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { TaiReadersPanel, CalendarPills } from './TaiReadersPanel';   // v6.8.6.4 Gate 7
import { DeepFallbackCard } from './TaiDeepFallback';
import { CloudMaySee } from './TaiPaidSight';   // v6.8.8.11 s5 (Gate C2): on each source's own row
import { PAID_SIGHT_OF_CAPABILITY } from '../utils/tai/brains/paidSight';   // v6.8.8.7 s2 (Gate D2): the depth chart's standing choice
import { Button, ButtonRow, Card, CardGrid, Popover, onShell, Segmented, Surface, TextArea, Toggle } from './ui';
import { AbilityStatus, MacAccessNote, SourceHead, SourceRow, capabilityFacts, inTopList, standingReadOf } from './TaiCapabilityRow';
import type { TaiCapability } from '../utils/tai/contracts';
import { currentCapabilitySnapshot, refreshCapabilityInputs } from '../utils/tai/capabilities/dispatch';
import { appleToolEligible } from '../utils/tai/capabilities/appleTools';
import { capabilityAsksFirst, setCapabilityAsksFirst, setCapabilitySwitch, setLetTaiDecide, setShortcutSwitch, subscribeShortcutPrefs, shortcutPrefsRevision } from '../utils/tai/shortcutPrefs';
import { saveCloudPrefs, setAppleCloudSwitch, subscribeCloudPrefs, cloudPrefsRevision, loadCloudPrefs, CLOUD_PREF_DEFAULTS } from '../utils/tai/cloudPrefs';
import { nativeConsent, nativeConsentArm, nativeConsentDisarm } from '../utils/tai/nativeClient';
import { OWN_CHOICE_CARD_IDS, type CapabilitySnapshot } from '../utils/tai/capabilities/resolve';
import { GOVERNOR_ADVICE_ID } from '../utils/tai/capabilities/governorAdvice';
import { TaiControls } from './TaiControls';   // v6.8.8.9 s9 (Gate S)
import { ALWAYS_LOCKED } from './handsLock';
import { requestLabView } from '../utils/tai/insights/labNav';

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
  else if (k === 'cloud-pref') setAppleCloudSwitch(on);
}

/* v6.8.8 Gate C — Listening & minutes (its settings, from the host) belongs with the capability it configures: the Take
   minutes row (`scribe.start`). If the snapshot has no such row it is shown once at the end instead, so it is never
   missing and never shown twice.
   RESUME_AFTER_G2 G2b item 7 [T]: the card keeps only the ability; its settings open from a "Settings" pill, in a popover,
   so they never push the next row of cards down. */
const MINUTES_ROW = 'scribe.start';
const minutesPill = (open: () => void) => <div className="tai-capability-settings-pill"><button type="button" className="locai-pill" aria-haspopup="dialog" onClick={open} data-tai-minutes-settings-open>Settings</button></div>;
const minutesPopover = (minutes: ReactNode, close: () => void) => <Popover title="Listening & minutes" label="Listening and minutes settings" onClose={close} className="tai-minutes-popover" data-tai-minutes-capability>{minutes}</Popover>;

/* v6.8.8.11 s5 (Gate C2; Ty 12-22, locked): four rooms, where there were ten tabs. Overview (the masters, TaiControls.tsx), Permissions
   & Sources (every source, its three answers in one row), Hands & Guardrails, and Automations & Retention, whose Advanced part
   holds the switches only a tuner moves. Every older name for a tab still opens its room (`roomOf`). */
export type AbilityRoom = 'overview' | 'permissions' | 'hands' | 'automations';
export const ABILITY_ROOMS: ReadonlyArray<{ id: AbilityRoom; label: string; help: string }> = [
  { id: 'overview', label: 'Overview', help: 'A few master controls. Each one switches the abilities under it, the way Zero-egress does. Switch one back on and what was on before comes back.' },
  { id: 'permissions', label: 'Permissions & Sources', help: 'What she may read and use, source by source: whether it is on, whether she asks first, and whether a paid or realtime brain may be sent it.' },
  { id: 'hands', label: 'Hands & Guardrails', help: 'Typing and pressing in your apps, and where she never goes.' },
  { id: 'automations', label: 'Automations & Retention', help: 'What she does without being asked, and how long things are kept.' },
];
const OLD_TABS: Readonly<Record<string, AbilityRoom>> = Object.freeze({ controls: 'overview', accounts: 'permissions', mac: 'permissions', web: 'permissions', shelf: 'permissions', brains: 'automations', decides: 'automations', own: 'automations', keep: 'automations', automations: 'automations' });
/** The room any name for a part of Abilities opens, today's or an older tab's. Pure. */
export const roomOf = (id: string | null | undefined): AbilityRoom => ABILITY_ROOMS.find(r => r.id === id)?.id ?? (id && Object.prototype.hasOwnProperty.call(OLD_TABS, id) ? OLD_TABS[id]! : 'overview');

/** Where an ability's row stands: a group of Permissions & Sources, or a part of Automations & Retention. Pure. */
export type AbilityPlace = 'accounts' | 'desktop' | 'files' | 'everyday' | 'web' | 'hub' | 'shortcuts' | 'advanced';
export function abilityPlaceOf(c: Pick<TaiCapability, 'id' | 'method'>): AbilityPlace {
  if (c.id === GOVERNOR_ADVICE_ID || c.method === 'cloud-lane') return 'advanced';
  if (c.method === 'hub-escalation') return 'hub';
  if (c.id.startsWith('shortcut:')) return 'shortcuts';
  if (/^sense\.(calendar|reminders|mail|contacts)\./.test(c.id)) return 'accounts';
  if (c.id.startsWith('sense.desktop.')) return 'desktop';
  if (c.id.startsWith('browser.') || c.id.startsWith('web.') || c.method === 'conductor-retrieval' || c.id === 'prepare.model-packet') return 'web';
  if (/^(mac|timer|nav|mic|shortcuts)\./.test(c.id)) return 'everyday';
  return 'files';
}
const PERMISSION_GROUPS: ReadonlyArray<{ id: Extract<AbilityPlace, 'accounts' | 'desktop' | 'files' | 'everyday' | 'web'>; title: string; help: string }> = [
  { id: 'accounts', title: 'Accounts', help: 'Read on this Mac. She never adds, sends, moves or deletes without asking.' },
  { id: 'files', title: 'Mac & files', help: 'Your files, notes and minutes, what she sees and what she remembers. Nothing leaves the Mac unless a cloud brain may see it.' },
  { id: 'desktop', title: 'Desktop Bridge', help: 'What you have in front of you, read only when you ask.' },
  { id: 'web', title: 'Web & browser', help: 'LocAI Browser, and what is looked up on the internet.' },
  { id: 'everyday', title: 'Everyday commands', help: '' },
];
/** How an ability runs when TIA decides, for its card: 'choice' (Ty picks Asks first / On her own), or a fixed answer. */
export function abilityRuns(c: TaiCapability, letDecide: boolean): { kind: 'choice'; own: boolean } | { kind: 'fixed'; text: string } {
  if (c.effect === 'send' || c.effect === 'delete' || c.effect === 'spend' || c.approval.policy === 'always-ask') return { kind: 'fixed', text: 'Asks every time' };
  // v6.8.8.7 s4 (H): an ability that acts on the Mac at his word (open an app, the media controls) has the same two pills.
  // v6.8.8.9 s9 (S8, Ty 12-18): an event and a reminder too (capabilities/resolve.ts OWN_CHOICE_CARD_IDS); "Asks first" by default.
  if (c.effect === 'create' && c.provenance.declaredBy === 'code' && (c.approval.policy === 'free' || c.approval.policy === 'ask') && (c.id.startsWith('mac.') || OWN_CHOICE_CARD_IDS.has(c.id))) return { kind: 'choice', own: c.approval.policy === 'free' };
  if (c.effect !== 'read') return { kind: 'fixed', text: c.approval.policy === 'free' ? 'Runs when you ask' : 'Asks first' };
  if (!c.modelCallable || c.approval.policy !== 'auto') return { kind: 'fixed', text: 'Only when you ask' };
  if (!letDecide) return { kind: 'fixed', text: 'Only when you ask (Let TIA decide is off)' };
  return { kind: 'choice', own: !capabilityAsksFirst(c.id) };
}
/** v6.8.8.8 s3 (C4): what runs at his word, said once where those cards sit. */
export const EVERYDAY_LINE = 'Opening an app, music, playing something you name, and a page or a search run when you ask, unless you set one to Asks first. An event and a reminder ask first unless you set them to On her own; your shortcuts still ask as before.';
export const RUNS_TABS = [{ id: 'ask', label: 'Asks first' }, { id: 'own', label: 'On her own' }] as const;
export function RunsChoice({ c, letDecide, disabled = false }: { c: TaiCapability; letDecide: boolean; disabled?: boolean }) {
  const r = abilityRuns(c, letDecide);
  if (r.kind === 'fixed') return <span className="ui-card-foot" data-tai-runs={c.id} data-runs="fixed">{r.text}</span>;
  return <Segmented label={`${c.title}: asks first or on her own`} tabs={RUNS_TABS} value={r.own ? 'own' : 'ask'} disabled={disabled} onChange={v => setCapabilityAsksFirst(c.id, v === 'ask')} className="tai-runs" />;
}

/** A standing read reads On only when TIA may use it: its capability switch is set and LocAI's consent is armed. */
const standingOn = (c: TaiCapability) => c.enabled && c.access?.localConsent === 'on';
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

export function TaiCapabilitiesView({ minutes, room, automations, own, keep, shelf, vision }: { minutes?: ReactNode; /** absent: every room but Overview, one after another (tests, the layout check) */ room?: AbilityRoom; /** her automations, what she does on her own, how long things are kept, and the files she can read (each its own component) */ automations?: ReactNode; own?: ReactNode; keep?: ReactNode; shelf?: ReactNode; /** which camera and display a look uses (LookSourcesSettings) */ vision?: ReactNode } = {}) {
  const [advanced, setAdvanced] = useState(false);
  const rev = useSyncExternalStore(subscribeShortcutPrefs, shortcutPrefsRevision) + useSyncExternalStore(subscribeCloudPrefs, cloudPrefsRevision);
  const [snap, setSnap] = useState<CapabilitySnapshot | null>(null), [busy, setBusy] = useState(false);
  const [scopesOf, setScopesOf] = useState<Record<string, string[] | null>>({});   // Find files / Save to your folder: the folders LocAI's consent names
  const [minutesOpen, setMinutesOpen] = useState(false);
  const [folders, setFolders] = useState<string | null>(null), [foldersFor, setFoldersFor] = useState<string | null>(null);   // the folder sheet, open (one folder per line)
  const [problem, setProblem] = useState(''), [pending, setPending] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    setBusy(true);
    const [s, ledger] = await Promise.all([refreshCapabilityInputs(), nativeConsent().catch(() => null)]);
    setSnap(s); setScopesOf(Object.fromEntries(['spotlight', 'save-folder', 'documents-write'].map(id => [id, ledger?.capabilities?.find?.(x => x.id === id)?.scopes ?? null]))); setBusy(false);   // a ledger read without its list never breaks the view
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
  if (room === 'overview') return <TaiControls />;   // s9 (S1): the masters read the switches themselves
  if (!snap) return <section className="ttune-card tai-capabilities" data-tai-capabilities aria-busy="true"><p className="tai-fine">Reading what TIA can do…</p></section>;
  const groups = METHOD_ORDER.map(m => [m, snap.entries.filter(e => e.method === m && !inTopList(e.id))] as const).filter(([, l]) => l.length);
  const showing = (r: AbilityRoom) => !room || room === r;
  const placed = (p: AbilityPlace) => groups.flatMap(([, l]) => l).filter(c => abilityPlaceOf(c) === p);
  /** LocAI's own, with no switch and nothing to decide: named in one line under their group, never a row of their own. */
  const alwaysOn = (c: TaiCapability) => !switchKind(c) && !['save-folder', 'documents-write'].includes(standingReadOf(c.id) ?? '') && !c.access && c.approval.policy !== 'refused' && !PAID_SIGHT_OF_CAPABILITY[c.id] && c.id !== MINUTES_ROW;
  const folderLines = (folders ?? '').split('\n').map(f => f.trim()).filter(Boolean);

  const row = (c: TaiCapability) => {
    const k = switchKind(c), ledger = standingReadOf(c.id), callable = appleToolEligible(c) && snap.letTaiDecide;
    const on = ledger ? standingOn(c) : c.enabled, findFiles = ledger === 'spotlight' || ledger === 'save-folder' || ledger === 'documents-write', saveFolder = ledger === 'save-folder', docs = ledger === 'documents-write';   // v6.8.8.9 s3 (D1.5)
    const scopes = ledger ? scopesOf[ledger] ?? null : null;
    const openSheet = () => { setFolders((scopes ?? []).join('\n')); setFoldersFor(ledger); };
    const onChange = (next: boolean) => {
      if (!ledger) { flip(c, next); return; }
      if (next && findFiles) { openSheet(); return; }   // On only once a folder is chosen
      void setStanding(c, ledger, next);
    };
    const control = k || saveFolder || docs   // v6.8.8.9 s3: her documents' folders have their switch too
      ? <Toggle className="tai-capability-switch" label={`${c.title} on or off`} checked={on} disabled={pending === c.id} onChange={onChange} showState={false} />
      : <span className="tai-chip is-passive" title="LocAI needs this one; it has no switch">Always on</span>;
    const folderCount = findFiles && on && scopes?.length ? (saveFolder ? `Saves into ${scopes[0]}` : `${plural(scopes.length, 'folder')} chosen`) : null;
    const source = PAID_SIGHT_OF_CAPABILITY[c.id];
    return <SourceRow key={c.id} className="tai-capability-row" data-tai-capability={c.id} data-enabled={on ? 'on' : 'off'} title={c.title} status={<AbilityStatus c={c} />} control={control} data-tai-callable={callable || undefined}
      runs={on ? <RunsChoice c={c} letDecide={snap.letTaiDecide} /> : <span className="ui-note">Off</span>} cloud={source ? <CloudMaySee source={source} /> : undefined}
      description={c.description} foot={<span className="tai-capability-facts">{capabilityFacts(c, [folderCount])}</span>}>
      {findFiles && on && <div className="tai-capability-actions" data-tai-capability-actions><Button size="sm" variant="quiet" onClick={openSheet} data-tai-folders-change>{saveFolder ? 'Change folder' : 'Change folders'}</Button></div>}
      {/* v6.8.8.7 s4 (H4): which calendars she reads, as pills; all on until he turns one off. */}
      {on && c.id === 'sense.calendar.read' && <CalendarPills onChanged={() => void refresh()} />}
      {/* v6.8.8.11 s2 (Gate C): macOS asks its question here, calmly, not in the middle of a conversation. */}
      {on && <DesktopPermissionTest capability={c.id} />}
      {c.access && <MacAccessNote c={c} onAsked={() => void refresh()} />}
      {/* v6.8.8.10 s3 (0.4). Cause (Ty's 12-20 Abilities › This Mac, image_aaba1f: "Folders TIA may search" opened inside the
          narrow card, its text box squeezed mid-word over the card's text): the sheet was rendered in the card's own glass
          surface, which traps a fixed layer and sizes it to the card. It is placed on the app shell, as DetailPill's is. */}
      {findFiles && folders !== null && foldersFor === ledger && onShell(<Popover title={saveFolder ? 'The folder TIA may save into' : docs ? 'Folders of your documents' : 'Folders TIA may search'} label={saveFolder ? 'The folder TIA may save into' : docs ? 'Folders of your documents' : 'Folders TIA may search'} onClose={() => setFolders(null)} className="tai-folders-sheet" data-tai-folders-sheet>
        <p className="ui-setting-help">{saveFolder ? 'Choose the one folder TIA may save into when you ask her to save something. She writes Markdown (.md) files there only, never over a file that is already there.' : docs ? 'Choose the folders of the documents TIA may read and change, one per line. She makes a new copy beside the original ("Name v2"), never over a file. A file you attach with + gets its copies in your save folder when it is one of these, otherwise in the first.' : 'Choose the folders TIA may search, one per line. She searches file names and details there only; what is inside a file is never read.'}</p>
        <TextArea width="full" rows={saveFolder ? 1 : 3} aria-label={saveFolder ? 'The folder TIA may save into' : docs ? 'Folders of your documents' : 'Folders TIA may search'} value={folders} onChange={e => setFolders(e.target.value)} placeholder={saveFolder ? '/Users/you/Documents/TIA' : '/Users/you/Documents/Projects'} data-tai-folders />
        <ButtonRow>
          {/* v6.8.8.9 s5 (0.5): the Mac's own folder chooser (the same one the documents card uses); a typed path still works */}
          <Button variant="secondary" onClick={() => void chooseFolder(saveFolder ? 'Choose the folder TIA may save into' : 'Choose a folder for TIA').then(r => { if (r.path) setFolders(f => saveFolder || !f?.trim() ? r.path! : `${f.trim()}\n${r.path}`); })} data-tai-folders-choose>Choose a folder</Button>
          <Button variant="primary" disabled={!folderLines.length || pending === c.id} onClick={() => { const chosen = saveFolder ? folderLines.slice(0, 1) : folderLines; setFolders(null); void setStanding(c, ledger!, true, { scopes: chosen }); }} data-tai-folders-save>
            {folderLines.length ? `Turn on with ${plural(folderLines.length, 'folder')}` : 'Choose a folder first'}</Button>
          <Button variant="quiet" onClick={() => setFolders(null)} data-tai-folders-cancel>Cancel</Button>
        </ButtonRow>
      </Popover>)}
      {minutes && c.id === MINUTES_ROW && minutesPill(() => setMinutesOpen(true))}
    </SourceRow>;
  };

  const section = (id: string, title: string, help: ReactNode, body: ReactNode) => <section key={id} className="ui-card-section tai-ability-section" data-tai-ability-group={id}>
    <div className="ui-card-section-head"><h3>{title}</h3>{help && <span>{help}</span>}</div>{body}</section>;
  const runsOf = (c: TaiCapability) => { const r = abilityRuns(c, snap.letTaiDecide); return r.kind === 'fixed' ? r.text : null; };
  const rows = (place: AbilityPlace, first?: ReactNode) => { const all = placed(place), quiet = all.filter(alwaysOn);
    return <Surface className="tai-sources"><SourceHead />{first}{all.filter(c => !alwaysOn(c)).map(row)}{quiet.length > 0 && <p className="ui-note" data-tai-always-on={quiet.map(c => c.id).join(' ')}>Always on, part of LocAI itself: {quiet.map(c => (runsOf(c) === 'Asks every time' ? `${c.title} (asks every time)` : c.title)).join(' · ')}.</p>}</Surface>; };
  return <div className="tai-capabilities" data-tai-capabilities data-tai-room={room}>
    {minutes && minutesOpen && minutesPopover(minutes, () => setMinutesOpen(false))}
    {problem && <p className="ui-alert" role="alert" data-tai-capabilities-problem>{problem}</p>}
    {showing('permissions') && <>
      <p className="ui-note" data-tai-cloud-may-see-help>“Cloud may see” is about the paid and realtime brains. Apple’s private cloud reads what she reads, unless Zero-egress is on.</p>
      <div className="tai-perms" data-tai-permission-groups>
      {PERMISSION_GROUPS.map(g => section(g.id, g.title, g.id === 'everyday' ? <span data-tai-everyday-line>{EVERYDAY_LINE}</span> : g.help,
        rows(g.id, g.id === 'accounts' || g.id === 'web' ? <TaiReadersPanel entries={snap.entries} only={g.id} onChanged={() => void refresh()} letDecide={snap.letTaiDecide} />
          : g.id === 'files' && minutes && !snap.entries.some(e => e.id === MINUTES_ROW) ? <SourceRow title="Listening & minutes" description="Take minutes, where they go, and how long scribing runs.">{minutesPill(() => setMinutesOpen(true))}</SourceRow> : undefined)))}
      {/* v6.8.8.11 Gate Z.0 (Ty 12-22): which camera and display she uses is a source like the others; it stood at the foot of System &
          Remote while LocAI's own words sent him here. Its heading is its card's own. */}
      {vision && <section className="ui-card-section tai-ability-section" data-tai-ability-group="vision">{vision}</section>}
      {shelf && section('shelf', 'Files she can read', 'Your Shelf: folders of your own documents she reads and cites.', shelf)}
      </div>
    </>}
    {showing('hands') && section('hands', 'Her hands in your apps', 'Through Accessibility only. Your own typing or mouse stops her at once.', <CardGrid>
      <TypingPill /><PressingPill /><NeverTouchCard />
      <Card title="Always locked" status={<span className="tai-chip" data-state="ready">Locked</span>} description={ALWAYS_LOCKED} data-tai-always-locked foot="Nothing on this page, and nothing she earns, can change it." />
    </CardGrid>)}
    {showing('automations') && <>
      <div className="tai-auto-split" data-tai-auto-split>
      {automations && <div data-tai-ability-group="automations">{automations}</div>}
      <div className="tai-auto-side">
      {own && section('own', 'On her own', 'What she does without being asked, when, and how much of it.', <>{own}<p className="ui-note"><Button variant="quiet" size="sm" onClick={() => requestLabView('health')} data-tai-sleep-link>When she sleeps, and what she changed · Check-up</Button></p></>)}
      {placed('hub').length > 0 && section('hub', 'Hub jobs, within your limits', 'Off until you turn it on. The two dollar limits are above, under On her own.', <Surface className="tai-sources"><SourceHead />{placed('hub').map(row)}</Surface>)}
      {section('shortcuts', 'Approved Shortcuts', 'The ones in your TAI folder you approved. Approve or change them from Shortcuts in her side rail.', placed('shortcuts').length ? <Surface className="tai-sources"><SourceHead />{placed('shortcuts').map(row)}</Surface> : <p className="ui-note">No shortcut is approved yet.</p>)}
      {keep && section('keep', 'What is kept', 'How long conversations and activity stay on this Mac.', keep)}
      </div></div>
      <section className="tai-ability-advanced" data-tai-ability-group="advanced">
        <Button variant="quiet" aria-expanded={advanced || !room} onClick={() => setAdvanced(a => !a)} data-tai-advanced-toggle>{advanced ? 'Hide advanced' : 'Advanced'}</Button>
        {(advanced || !room) && <>
          <CardGrid>
            <Card className="tai-capabilities-decide" data-tai-let-tai-decide={snap.letTaiDecide ? 'on' : 'off'} title="Let TIA decide"
              control={<Toggle label="Let TIA decide" checked={snap.letTaiDecide} onChange={setLetTaiDecide} showState={false} />}
              description={snap.letTaiDecide ? 'She may look things up herself: calendar, files, projects, read-only shortcuts. Sending and deleting always ask.' : 'TIA acts only when you ask for something explicitly. Apple Intelligence gets no tools.'}
              foot="Nothing can spend" />
            <MacCommandPills /><MusicLibraryPill /><DeepFallbackCard />
          </CardGrid>
          <Surface className="tai-sources"><SourceHead />{placed('advanced').map(row)}</Surface>
        </>}
      </section>
    </>}
    <p className="tai-fine tai-capabilities-asof">As of {new Date(snap.asOf).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })} · <Button size="sm" variant="quiet" disabled={busy} onClick={() => void refresh()} data-tai-capabilities-refresh>{busy ? 'Checking…' : 'Refresh'}</Button> · <TaiDeliveryHelp /></p>
  </div>;
}

/** v6.8.8.2 Gate E (E4): one plain paragraph each for what is new in this build. */
export const DELIVERY_HELP: ReadonlyArray<{ id: string; title: string; text: string }> = [
  { id: 'pill', title: 'The pill by her orb', text: 'When something is waiting for you, a small pill sits on the edge of TIA’s orb and says what it is: “2 changes overnight”, “1 idea”, “1 job finished”. On the big stage the same thing is a warm neuron in her network, with its pathways lit; signal runs along them when something new arrives. No pill means nothing is waiting. You can also just ask her “what’s waiting?”.' },
  { id: 'drawer', title: 'What is waiting, and the conversation', text: 'Click the pill (or the neuron) to see what is waiting. Each item says what it is and why, with how much evidence: Undo or Keep for a change she made, and Do it, Later or Dismiss for an idea. Later brings it back next conversation; Dismiss means she won’t suggest it again. On Mini TIA, click the bubble beside her to open this conversation inside her composer; it folds back when the conversation ends or goes quiet.' },
  { id: 'save', title: '“Save this”', text: 'Ask TIA to save this conversation, notes, or a write-up of what you decided. She saves it as a Markdown file in a LocAI Project (TIA unless you name one), in Apple Notes, or in the one Mac folder you chose under “Save to your folder” in Permissions & Sources. She never writes over a file that is already there. She tells you where it went once it is really saved.' },
  { id: 'sleep', title: 'The sleep pass', text: 'Overnight, or after half an hour with no conversation, TIA tidies her memory: she merges repeats, lets go of what was outdated or came from LocAI’s own text, and rewrites her handover note. She also learns from your day’s turns: which kinds of question should go to her deep brain, and short examples that help her read your requests. Each change is tried on your earlier turns first and kept only if it helps without breaking anything. It shows at the orb with Undo, and if a change makes things worse she undoes it herself and tells you. Pause it in Check-up › System & Spend.' },
];
/** v6.8.8.3 corrective G2: on demand, in a popover (no caret folds on TIA's pages). */
export function TaiDeliveryHelp() {
  const [open, setOpen] = useState(false);
  return <>
    <Button size="sm" variant="quiet" onClick={() => setOpen(true)} data-tai-delivery-help-open>How the pill, “Save this” and the sleep pass work</Button>
    {open && <Popover title="How the pill, “Save this” and the sleep pass work" label="How the pill, Save this and the sleep pass work" onClose={() => setOpen(false)} className="tai-delivery-help" data-tai-delivery-help>
      {DELIVERY_HELP.map(h => <div key={h.id} data-tai-help={h.id}><h4>{h.title}</h4><p className="ui-note">{h.text}</p></div>)}
    </Popover>}
  </>;
}

/** v6.8.6.3 Gate A (A04): the banner when TIA's cloud settings could not be read. (The Zero-egress switch is Overview's master.) */
export function CloudSettingsBanner() {
  useSyncExternalStore(subscribeCloudPrefs, cloudPrefsRevision);
  const p = loadCloudPrefs();
  if (!p.unreadable) return null;
  return <div className="tai-cloud-unreadable" role="alert" data-tai-cloud-unreadable>
    <p className="tai-fine">{p.unreadable} Until you choose, Zero-egress is on: no cloud or paid model is asked, and nothing leaves this Mac.</p>
    <ButtonRow className="tai-cloud-unreadable-actions">
      <Button size="sm" onClick={() => saveCloudPrefs({ appleCloud: false, autoEscalate: false, macgptShare: false, zeroEgress: true, appleCloudOffBySwitch: true })} data-tai-cloud-resolve="off">Keep everything on this Mac</Button>
      <Button size="sm" variant="quiet" onClick={() => saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS })} data-tai-cloud-resolve="defaults">Use the defaults</Button>
    </ButtonRow>
  </div>;
}
