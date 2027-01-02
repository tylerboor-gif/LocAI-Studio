// ── capabilities/controls.ts (v6.8.8.9 session 9, the contract (b)) — Abilities › Overview: the masters over the switches that exist ──
// [Ty, 12-18: "a few master controls; each one switches the abilities under it, the way Zero-egress does; switch one back on
// and what was on before comes back."] One function reads and writes each master over the switches the app already has
// (no new switch, no copy of one: a pill on Controls is the same state as the switch on its ability's card). A master is on
// when any of its switches is on. Turning a master off remembers which of its switches were on and turns them all off;
// turning it back on restores those (with nothing remembered, the switches that are on by default). Zero-egress is the same
// pattern inverted: on, it remembers which cloud switches were on and turns them off (and still overrides every cloud switch:
// capabilities/dispatch.ts, cloudPrefs.ts cloudBlockedReason); off, it restores them. Lane S builds the screen on this and
// does not change it.
import { loadShortcutPrefs, capabilitySwitchOn, setCapabilitySwitch, capabilityOnHerOwn, capabilityAsksFirst, setCapabilityAsksFirst, letTaiDecide, setLetTaiDecide, subscribeShortcutPrefs, shortcutPrefsRevision } from '../shortcutPrefs';
import { taiPrefGet, taiPrefSet } from '../prefsStore';
import { declaredCapability } from './declared';
import { loadCloudPrefs, saveCloudPrefs, setAppleCloudSwitch, subscribeCloudPrefs, cloudPrefsRevision } from '../cloudPrefs';
import { setZeroEgress, loadPaidSight, setPaidMaySee, subscribePaidSight, paidSightRevision } from '../brains/paidSight';
import { PAID_SEEABLE } from '../sourcePolicy';
import { paidBrainAllowed, setPaidBrainAllowed, subscribePaidBrainAllowed, paidBrainAllowedRevision } from '../brains/paidBrainPrefs';   // v6.8.8.10 s5 (0.1)
import { typingChoice, setTypingChoice, pressingChoice, setPressingChoice, relaxChoice, setRelaxChoice, subscribeAppHands, appHandsRevision } from '../hands/appHands';
import { heyTiaOn, setHeyTia, subscribeHeyTia, heyTiaRevision } from '../ambient/heyTia';
import { deskSeeAllowed, setDeskSeeAllowed, subscribeDeskSee } from '../senses/deskSense';
import { nativeConsent, nativeConsentArm, nativeConsentDisarm } from '../nativeClient';
import { DESKTOP_KINDS, DESKTOP_KIND_OF, desktopKindsOn, type DesktopKind } from '../senses/desktopBridge';   // v6.8.8.10 s2 (Gate A)
import { loadRealtimePrefs, saveRealtimePrefs, subscribeRealtimePrefs, realtimePrefsRevision, type RealtimePrefs } from '../realtimePrefs';   // v6.8.8.10 s3
import { browserUseChosen, setBrowserUse, subscribeBrowserUse, browserUseRevision } from '../browser/browserUsePrefs';   // v6.8.8.10 s4 (B1)

export type MasterId = 'zero-egress' | 'spending' | 'files' | 'outside' | 'own' | 'hands' | 'microphone' | 'camera' | 'cloud-see';
/** One switch that exists today, as Controls reads and writes it. `ledger`: a standing consent in the launcher goes with it
 *  (its scopes are remembered when it is turned off, and armed again on restore). */
export interface ControlSwitch { id: string; label: string; on: () => boolean; set: (on: boolean, scopes?: readonly string[]) => void | Promise<void>; byDefault: boolean; ledger?: string }
export interface ControlMaster { id: MasterId; title: string; says: string; changes: string; inverted?: boolean; switches: readonly ControlSwitch[] }

const DESKTOP_CONTROL_LABEL: Readonly<Record<DesktopKind, string>> = { finder: 'Your Finder selection', browser_tab: 'The tab in front', clipboard: 'Your clipboard, when you ask' };
// An ability that starts off (the Hub: `defaultOff`, capabilities/resolve.ts switchOf) is on only when its id is in the on list.
const cap = (id: string, label: string, byDefault = true, ledger?: string): ControlSwitch => ({ id: `cap:${id}`, label, byDefault, ...(ledger ? { ledger } : {}), on: () => (byDefault ? capabilitySwitchOn(id) : (loadShortcutPrefs().capabilitiesOn ?? []).includes(id)),
  set: async (on, scopes) => {
    // as TaiCapabilitiesView.tsx setStanding: on arms the consent first, then the switch; off clears the switch, then disarms
    if (ledger && on) await nativeConsentArm(ledger, { standing: true, ...(scopes?.length ? { scopes: [...scopes] } : {}) });
    setCapabilitySwitch(id, on);
    if (ledger && !on) await nativeConsentDisarm(ledger);
  } });
/* Lane S's finding: an ability declared On her own by default (the four Mac commands) reads on until he sets Asks first, as its
   card shows it; one that asks by default (an event, a reminder: S8) is on only when he set On her own. */
const free = (id: string, label: string, byDefault = true): ControlSwitch => ({ id: `own:${id}`, label, byDefault,
  on: () => capabilityOnHerOwn(id) || (!capabilityAsksFirst(id) && declaredCapability(id)?.defaultChoice === 'free'), set: on => setCapabilityAsksFirst(id, !on) });
const cloudPref = (k: 'appleCloud' | 'autoEscalate' | 'macgptShare', label: string, byDefault: boolean): ControlSwitch => ({ id: `cloud:${k}`, label, byDefault, on: () => loadCloudPrefs()[k] === true, set: on => { if (k === 'appleCloud') setAppleCloudSwitch(on); else saveCloudPrefs({ [k]: on }); } });
/* v6.8.8.10 s3 (Gates A3, B1), s4 (0.5): his standing cloud voice switches (realtimePrefs.ts), off by default, named for what
   they allow and never for a model (a realtime adapter added later inherits them). Both are ways out, so both sit under
   Spending money and Zero-egress; a picture has no switch of its own (What they may see › pictures and looks, read by every
   cloud brain that takes pictures). */
const realtime = (k: keyof RealtimePrefs, label: string): ControlSwitch => ({ id: `realtime:${k}`, label, byDefault: false, on: () => loadRealtimePrefs()[k], set: on => { saveRealtimePrefs({ [k]: on }); } });
const REALTIME_VOICES = realtime('voices', 'Cloud voice sessions'), REALTIME_TOOLS = realtime('tools', 'Tools in cloud voice sessions');
/* v6.8.8.10 s5 (0.1): the paid brain's standing permission (brains/paidBrainPrefs.ts), never the card itself: on unlocks
   Apple + Paid Cloud without leaving the card she is on; off (or Zero-egress on) leaves the paid card if chosen. */
const PAID_BRAIN: ControlSwitch = { id: 'paid:card', label: 'Paid brain', byDefault: false, on: paidBrainAllowed, set: on => setPaidBrainAllowed(on) };
/* v6.8.8.10 s4 (B1): computer use inside LocAI Browser, off by default (browser/browserUsePrefs.ts). */
const BROWSER_USE: ControlSwitch = { id: 'browser:computer-use', label: 'Browser computer use', byDefault: false, on: browserUseChosen, set: on => setBrowserUse(on) };
const sight = (x: typeof PAID_SEEABLE[number]): ControlSwitch => ({ id: `see:${x.source}`, label: x.label, byDefault: false, on: () => (loadPaidSight() as Record<string, boolean>)[x.source] === true, set: on => { setPaidMaySee(x.source, on); } });

export const CONTROL_MASTERS: readonly ControlMaster[] = Object.freeze([
  { id: 'zero-egress', title: 'Zero-egress', inverted: true, says: 'No cloud or paid model is asked anywhere in LocAI, and nothing she does leaves this Mac. Switching it on turns off every way out, listed here. Switch it off and the ones that were on come back.', changes: 'Permissions & Sources, and the brain cards in her side rail.',
    switches: [cloudPref('appleCloud', 'Apple private cloud', true), cloudPref('autoEscalate', 'Cloud Pro', false), cloudPref('macgptShare', 'MacGPT', false),
      PAID_BRAIN,
      cap('web.search', 'Web search and pages', true, 'browser-read'), cap('retrieval.weather', 'Weather'), REALTIME_VOICES, REALTIME_TOOLS, BROWSER_USE] },
  { id: 'spending', title: 'Spending money', says: 'What may cost money. Every use is recorded with its cost, and paying for something always asks you first.', changes: 'Automations & Retention (Hub jobs), and the brain cards in her side rail.',
    switches: [cap('hub.escalate', 'Hub jobs, within your limits', false), PAID_BRAIN, REALTIME_VOICES, REALTIME_TOOLS, BROWSER_USE] },
  { id: 'files', title: 'Writing and editing files', says: 'Where she may save or change a file. She writes a new copy beside the original and never over it.', changes: 'Permissions & Sources › Mac & files.',
    switches: [cap('files.save-folder', 'Your save folder', true, 'save-folder'), cap('files.documents', 'Word, decks and sheets', true, 'documents-write'), cap('minutes.notes-send', 'Apple Notes'), cap('scribe.start', 'Minutes')] },
  { id: 'outside', title: 'Outside contact', says: 'Reaching anyone or anything outside LocAI. A send always shows you its own card first.', changes: 'Permissions & Sources › Web & browser.',
    switches: [cap('browser.act', 'Type and press on a web page'), cap('browser.open', 'Open a web page', true, 'browser-read'), cap('web.fetch', 'Read web pages', true, 'browser-read'), cap('mac.browser.open', 'Open a page or a search')] },
  { id: 'own', title: 'Acts on her own', says: 'Off: she asks before everything. On: the ones lit here run without a card, and she tells you what she did. The rest still ask first.', changes: 'every ability’s Asks first / On her own.',
    switches: [free('mac.app.open', 'Open an app'), free('mac.media.control', 'Play and pause'), free('mac.media.play', 'Play music'), free('mac.browser.open', 'Open a page'), free('sense.calendar.create', 'Add an event', false), free('sense.reminders.create', 'Make a reminder', false),
      { id: 'pref:letTaiDecide', label: 'Read on her own', byDefault: true, on: letTaiDecide, set: setLetTaiDecide }] },
  { id: 'hands', title: 'Her hands in your apps', says: 'Typing and pressing in apps on this Mac, through Accessibility only. Your own typing or mouse stops her at once.', changes: 'Hands & Guardrails. Never-touch list: kept.',
    switches: [{ id: 'hands:typing', label: 'Type in an app', byDefault: false, on: () => typingChoice() === 'free', set: on => setTypingChoice(on ? 'free' : 'ask') },
      { id: 'hands:pressing', label: 'Press a control', byDefault: false, on: () => pressingChoice() === 'free', set: on => setPressingChoice(on ? 'free' : 'ask') },
      /* v6.8.8.10 s1 (Gate B): his pills for a press that sends and one that deletes; the master off holds them on "Ask first" and back on restores them. */
      { id: 'hands:send', label: 'Send on her own', byDefault: false, on: () => relaxChoice('send') === 'free', set: on => setRelaxChoice('send', on ? 'free' : 'ask') },
      { id: 'hands:delete', label: 'Delete on her own', byDefault: false, on: () => relaxChoice('delete') === 'free', set: on => setRelaxChoice('delete', on ? 'free' : 'ask') }, cap('mac.app.open', 'Open apps')] },
  { id: 'microphone', title: 'Microphone always on', says: 'She listens while LocAI is open and wakes on “Hey TIA”, so you never start a mic session. Audio is not stored.', changes: 'Voice.',
    // its one switch is what turning the master on means (nothing remembered: Hey TIA on)
    switches: [{ id: 'mic:hey-tia', label: 'Wake on “Hey TIA”', byDefault: true, ledger: 'hey-tia', on: heyTiaOn, set: on => setHeyTia(on) }] },
  { id: 'camera', title: 'Camera and screen', says: 'What she may look at. Pick one camera and she checks it first. Pick more than one and she asks which, as she does today. Your Finder selection, the tab in front and your clipboard are read only when you ask.', changes: 'Permissions & Sources.',
    switches: [cap('sense.look', 'Your screen and cameras'), { id: 'desk:see', label: 'Desk view', byDefault: false, on: deskSeeAllowed, set: on => setDeskSeeAllowed(on) },
      // v6.8.8.10 s2 (Gate A): the Desktop Bridge, off until he turns each on; on only when its switch is set and its standing
      // consent is armed (senses/desktopBridge.ts desktopKindsOn), so a row never reads on while the launcher would refuse it.
      ...DESKTOP_KINDS.map((k): ControlSwitch => { const d = DESKTOP_KIND_OF[k], c = cap(d.capability, DESKTOP_CONTROL_LABEL[k], true, d.ledger);
        return { ...c, byDefault: false, on: () => desktopKindsOn().includes(k) }; })] },
  { id: 'cloud-see', title: 'What cloud brains may see', says: 'Your private sources handed to a cloud brain with a turn. Apple’s private cloud reads them all; a paid brain sees only what is on here.', changes: 'Cloud may see, on each row of Permissions & Sources.',
    switches: PAID_SEEABLE.map(sight) },
] as ControlMaster[]);

export const masterOf = (id: MasterId): ControlMaster => CONTROL_MASTERS.find(m => m.id === id)!;
/** On: Zero-egress reads its own setting; any other master is on when any of its switches is. */
export function masterOn(id: MasterId): boolean {
  const m = masterOf(id);
  return m.inverted ? loadCloudPrefs().zeroEgress === true : m.switches.some(s => s.on());
}
/** How many of a master's switches are on, of how many (the card's chip). */
export const masterCount = (id: MasterId): { on: number; of: number } => { const m = masterOf(id); return { on: m.switches.filter(s => s.on()).length, of: m.switches.length }; };

/* ── what was on, remembered per master (taiPref; the ledger's scopes with it) ── */
export const REMEMBERED_KEY = 'locai:tai:controls-remembered:v1';
type Remembered = Partial<Record<MasterId, Array<{ id: string; scopes?: string[] }>>>;
const readRemembered = (): Remembered => { try { const v = JSON.parse(taiPrefGet(REMEMBERED_KEY) ?? '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
const writeRemembered = (r: Remembered) => { try { taiPrefSet(REMEMBERED_KEY, JSON.stringify(r)); } catch { /* the switches still changed */ } changed(); };
export const rememberedOf = (id: MasterId): string[] => (readRemembered()[id] ?? []).map(x => x.id);
async function scopesOf(ledger: string): Promise<string[] | undefined> {
  try { const c = await nativeConsent(); return c.capabilities?.find(x => x.id === ledger)?.scopes?.slice(0, 20); } catch { return undefined; }
}
/** Turn a master on or off. Off: remember which switches were on, then turn every one off. On: restore the remembered ones
 *  (none remembered: those on by default; for Zero-egress, none). Zero-egress inverted: on remembers the cloud switches on and sets Zero-egress
 *  (which clears the paid brain's sight and card, paidSight.ts setZeroEgress); off clears it and restores them. Returns the
 *  switch ids it changed. Never throws: a switch that fails is left as it was and not listed. */
export async function setMaster(id: MasterId, on: boolean): Promise<string[]> {
  const m = masterOf(id), off = m.inverted ? on : !on, changedIds: string[] = [];
  const turn = async (s: ControlSwitch, v: boolean, scopes?: readonly string[]) => { try { await s.set(v, scopes); changedIds.push(s.id); } catch { /* left as it was */ } };
  if (off) {
    const was = m.switches.filter(s => s.on());
    const kept = await Promise.all(was.map(async s => ({ id: s.id, ...(s.ledger && s.id.startsWith('cap:') ? { scopes: await scopesOf(s.ledger) ?? [] } : {}) })));
    if (was.length || !readRemembered()[id]) writeRemembered({ ...readRemembered(), [id]: kept });
    if (m.inverted) { try { setZeroEgress(true); } catch { /* unchanged */ } }
    for (const s of was) await turn(s, false);
  } else {
    if (m.inverted) { try { setZeroEgress(false); } catch { /* unchanged */ } }
    /* Zero-egress restores exactly what it turned off: nothing, if nothing was on, and nothing when it was turned on elsewhere (his phone, "Keep
       everything on this Mac"). v6.9 s4 (Gate 0): that last case turned the defaults on, Apple cloud among them, though he had turned it off with
       its own switch. Another master with nothing remembered turns on its defaults. */
    const remembered = readRemembered()[id], back = m.inverted ? remembered ?? [] : remembered?.length ? remembered : m.switches.filter(s => s.byDefault).map(s => ({ id: s.id }));
    for (const r of back) { const s = m.switches.find(x => x.id === r.id); if (s && !s.on()) await turn(s, true, (r as { scopes?: string[] }).scopes); }
    const rest = readRemembered(); delete rest[id]; writeRemembered(rest);
  }
  changed();
  return changedIds;
}

/* ── one subscription over every store a master reads ── */
let rev = 0; const listeners = new Set<() => void>();
function changed() { rev++; for (const f of [...listeners]) { try { f(); } catch { /* one listener never stops the rest */ } } }
let wired: Array<() => void> | null = null;
export const controlsRevision = () => `${rev}.${shortcutPrefsRevision()}.${cloudPrefsRevision()}.${paidSightRevision()}.${paidBrainAllowedRevision()}.${appHandsRevision()}.${heyTiaRevision()}.${realtimePrefsRevision()}.${browserUseRevision()}`;
export function subscribeControls(f: () => void): () => void {
  listeners.add(f);
  wired ??= [subscribeShortcutPrefs(changed), subscribeCloudPrefs(changed), subscribePaidSight(changed), subscribePaidBrainAllowed(changed), subscribeAppHands(changed), subscribeHeyTia(changed), subscribeDeskSee(changed), subscribeRealtimePrefs(changed), subscribeBrowserUse(changed)];
  return () => { listeners.delete(f); if (!listeners.size && wired) { for (const u of wired) u(); wired = null; } };
}
