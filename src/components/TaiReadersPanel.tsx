// ── TaiReadersPanel.tsx (v6.8.6.4 Gate 7) — Reminders and Mail in "What TIA can do": clear on/off, read only ───────────
// Reminders: on/off, and each list in or out (all lists by default). Mail: on/off per ACCOUNT (v6.8.6.6 Gate 2b, R64-07):
// each Mail account has its own id, so two Gmail accounts are two switches and reordering accounts in Mail changes
// nothing. A legacy kind grant shows as on for the one account of that kind; changing any switch saves account ids.
// (Before v6.8.6.6: on/off per account kind.) iCloud first; the
// Gmail row is always shown, and can be switched on as soon as the Mail app has a Gmail account (it is read from Mail
// each time this panel opens or refreshes, so adding Gmail to Mail needs no LocAI update). Other Mail accounts are listed
// as not supported in this build. The launcher's consent ledger enforces all of it; this panel only asks it.
// Built from the shared blocks (Surface, SettingRow, Toggle, Button). Nothing here reads a reminder or a message.
// v6.8.8 K2 (item 9): each row is the same row as the list below (TaiCapabilityRow.tsx): its chips under the label, its
// help at the row's full width. One switch per capability, meaning "TIA may use this": it reads On only when the
// capability switch is set and LocAI's consent is armed; On arms the consent and sets the switch, Off clears the switch
// and disarms. Mail is turned on by its account switches (no second master switch; "Turn Mail reading off" is gone).
import { CloudMaySee } from './TaiPaidSight';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Toggle, Button } from './ui';
import { RunsChoice } from './TaiCapabilitiesView';
import { AbilityStatus, MacAccessNote, SourceRow, macBlocked } from './TaiCapabilityRow';
import type { TaiCapability } from '../utils/tai/contracts';
import { nativeConsent, nativeConsentArm, nativeConsentDisarm, type NativeConsentCapability } from '../utils/tai/nativeClient';
import { capabilitySwitchOn, setCapabilitySwitch, subscribeShortcutPrefs, shortcutPrefsRevision } from '../utils/tai/shortcutPrefs';
import { mailAccounts, reminderLists, requestRemindersAccess, type MailAccount } from '../utils/tai/senses/readers';
import { calendarList, type CalendarInfo } from '../utils/tai/senses/calendar';

type Lists = Array<{ id: string; name: string; open: number }>;
const KIND_LABEL: Record<string, string> = { icloud: 'iCloud', gmail: 'Gmail' };
/** The capabilities each top-list permission covers (their switches are set and cleared with it). */
const REMINDERS = ['sense.reminders.read'], CONTACTS = ['sense.contacts.read'], MAIL = ['sense.mail.read'], WEB = ['browser.open', 'web.search', 'web.fetch'];

export function TaiReadersPanel({ onChanged, entries, only = 'accounts', letDecide = true }: { onChanged?: () => void; entries?: readonly TaiCapability[]; only?: 'accounts' | 'web'; letDecide?: boolean }) {
  useSyncExternalStore(subscribeShortcutPrefs, shortcutPrefsRevision);
  const [ledger, setLedger] = useState<Record<string, NativeConsentCapability>>({});
  const [lists, setLists] = useState<Lists | null>(null), [listsWhy, setListsWhy] = useState('');
  const [accounts, setAccounts] = useState<MailAccount[] | null>(null), [mailWhy, setMailWhy] = useState('');
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    setBusy(true);
    try { const c = await nativeConsent(); setLedger(Object.fromEntries(c.capabilities.filter(x => x.id === 'reminders-read' || x.id === 'mail-read' || x.id === 'contacts-read' || x.id === 'browser-read').map(x => [x.id, x]))); setError(''); }
    catch (e) { setError(`The LocAI launcher is not reachable: ${(e as Error).message}`); }
    try { setLists(await reminderLists()); setListsWhy(''); } catch (e) { setLists(null); setListsWhy((e as Error).message); }
    try { setAccounts(await mailAccounts()); setMailWhy(''); } catch (e) { setAccounts(null); setMailWhy((e as Error).message); }
    setBusy(false);
  }, []);
  useEffect(() => { const t = setTimeout(() => void refresh(), 0); return () => clearTimeout(t); }, [refresh]);
  const act = async (fn: () => Promise<unknown>) => { try { await fn(); setError(''); } catch (e) { setError((e as Error).message); } await refresh(); onChanged?.(); };
  const switchesOn = (ids: readonly string[]) => ids.every(capabilitySwitchOn);
  /** On: the consent is armed first (if that is refused nothing changes), then the switches are set. Off: the switches are
   *  cleared first (TIA stops at once), then the consent is disarmed. */
  const turn = (ids: readonly string[], on: boolean, arm: () => Promise<unknown>, disarm: () => Promise<unknown>) =>
    act(async () => { if (on) { await arm(); for (const id of ids) setCapabilitySwitch(id, true); } else { for (const id of ids) setCapabilitySwitch(id, false); await disarm(); } });
  const entry = (id: string) => entries?.find(e => e.id === id) ?? null;
  const macNote = (id: string) => { const c = entry(id); return c ? <MacAccessNote c={c} onAsked={() => { void refresh(); onChanged?.(); }} /> : null; };

  const rem = ledger['reminders-read'], mail = ledger['mail-read'];
  const remOn = !!rem?.armed && switchesOn(REMINDERS), excluded = rem?.exclude ?? [];
  const contactsOn = !!ledger['contacts-read']?.armed && switchesOn(CONTACTS), webOn = !!ledger['browser-read']?.armed && switchesOn(WEB);
  const setReminders = (on: boolean) => turn(REMINDERS, on, () => nativeConsentArm('reminders-read', { standing: true, exclude: excluded }), () => nativeConsentDisarm('reminders-read'));
  const setExcluded = (exclude: string[]) => act(() => nativeConsentArm('reminders-read', { standing: true, exclude }));
  const kindsOn = mail?.armed ? (mail.accounts ?? []) : [];
  const supported = (accounts ?? []).filter(a => a.supported && a.enabled);
  /** Is this account read today: its own id, or a legacy kind grant that names only it; and Mail's switch is set. */
  const accountOn = (a: MailAccount) => switchesOn(MAIL) && (kindsOn.includes(a.id) || (kindsOn.includes(a.kind) && supported.filter(x => x.kind === a.kind).length === 1));
  const setAccount = (a: MailAccount, on: boolean) => {
    // Saved as account ids (legacy kinds are converted to the accounts they cover today); only accounts shown On stay on.
    const ids = supported.filter(x => x.id === a.id ? on : accountOn(x)).map(x => x.id);
    return turn(MAIL, ids.length > 0, () => nativeConsentArm('mail-read', { standing: true, accounts: ids }), () => nativeConsentDisarm('mail-read'));
  };
  const ambiguousKinds = (['icloud', 'gmail'] as const).filter(k => kindsOn.includes(k) && supported.filter(x => x.kind === k).length > 1);
  const others = (accounts ?? []).filter(a => !a.supported);
  const remEntry = entry(REMINDERS[0]!), remAskedByRow = !!remEntry && !!macBlocked(remEntry);

  // v6.8.8.11 s5 (Gate C2): each reader is one row (SourceRow): its switch, how she uses it and whether a cloud brain may see it,
  // side by side; the Reminders lists as chips under it. `only` picks Accounts or the web.
  const runs = (id: string, on: boolean) => { const c = entry(id); return c && on ? <RunsChoice c={c} letDecide={letDecide} /> : null; };
  const status = (id: string, _on: boolean) => { const c = entry(id); return c ? <AbilityStatus c={c} /> : undefined; };
  if (only === 'web') return <SourceRow className="tai-capability-row" data-tai-readers data-tai-capability="browser.open" data-enabled={webOn ? 'on' : 'off'} title="Open, search and read pages" runs={runs(WEB[0]!, webOn)} status={status(WEB[0]!, webOn)}
      control={<Toggle label="Let TIA open, search and read web pages" checked={webOn} showState={false} onChange={on => void turn(WEB, on, () => nativeConsentArm('browser-read', { standing: true }), () => nativeConsentDisarm('browser-read'))} data-tai-reader-toggle="web" />}
      description={webOn ? '“Open apple.com.” Pages load from the internet in LocAI Browser and your search words leave this Mac. TIA only reads: nothing is clicked, typed, sent or bought.' : 'Off. TIA can’t open web pages.'}>
      {error && <p className="ui-alert" role="alert">{error}</p>}
    </SourceRow>;
  return <>
    {error && <p className="ui-alert" role="alert" data-tai-readers>{error}</p>}
    <SourceRow className="tai-capability-row" data-tai-readers data-tai-capability="sense.reminders.read" data-enabled={remOn ? 'on' : 'off'} title="Reminders" runs={runs(REMINDERS[0]!, remOn)} cloud={<CloudMaySee source="reminders" />} status={status(REMINDERS[0]!, remOn)}
      control={<Toggle label="Read your reminders" checked={remOn} showState={false} onChange={on => void setReminders(on)} data-tai-reader-toggle="reminders" />}
      description={remOn ? `Ask “what’s on my list?” or “anything due today?”.${lists?.length ? ' Pick the lists she may read.' : ''}` : 'Off. TIA can’t see your reminders.'}
      foot={remOn ? (excluded.length ? `${excluded.length} list${excluded.length === 1 ? '' : 's'} left out` : 'all lists') : undefined}>
      {macNote(REMINDERS[0]!)}
      {listsWhy && <p className="ui-note" data-tai-reader-why="reminders">{listsWhy}{/denied|not-requested|access/i.test(listsWhy) ? ' ' : ''}
        {!remAskedByRow && /not-requested/i.test(listsWhy) && <Button size="sm" onClick={() => void act(requestRemindersAccess)}>Ask macOS for Reminders access</Button>}</p>}
      {remOn && lists && <div className="ui-chipfilter tai-reader-lists" role="group" aria-label="Reminder lists she may read" data-tai-reader-lists>{lists.map(l => { const inc = !excluded.includes(l.id);
        return <button key={l.id} type="button" className={`ui-chip${inc ? ' is-selected' : ''}`} aria-pressed={inc} aria-label={`Include ${l.name}`} data-tai-reader-list={l.id}
          onClick={() => void setExcluded(inc ? [...excluded, l.id] : excluded.filter(x => x !== l.id))}>{l.name}<span className="ui-chip-count">{l.open}</span></button>; })}</div>}
    </SourceRow>
    {!accounts && <SourceRow title="Mail" status={<span className="tai-chip is-passive">{mailWhy ? 'Mail not open' : 'Checking'}</span>} control={<Toggle label="Read Mail" checked={false} disabled showState={false} onChange={() => undefined} data-tai-reader-toggle="mail-checking" />}
      description={mailWhy ? `${mailWhy} Open the Mail app and ask again. LocAI never opens it for you.` : 'Checking the Mail app…'} foot={<Button variant="quiet" size="sm" disabled={busy} onClick={() => void refresh()}>{busy ? 'Checking…' : 'Check again'}</Button>} />}
    {accounts && !supported.length && <SourceRow title="Mail" status={<span className="tai-chip is-passive">No account</span>} description="No iCloud or Gmail account in the Mail app. Add one in Mail › Settings › Accounts; it shows up here when you check again." data-tai-reader-mail-none
      foot={<Button variant="quiet" size="sm" disabled={busy} onClick={() => void refresh()}>{busy ? 'Checking…' : 'Check again'}</Button>} />}
    {supported.map(a => {
      const on = accountOn(a), label = `Read Mail: ${a.name || KIND_LABEL[a.kind]}${a.name && a.name !== KIND_LABEL[a.kind] ? ` (${KIND_LABEL[a.kind]})` : ''}`;
      return <SourceRow key={a.id} className="tai-capability-row" data-tai-capability="sense.mail.read" data-tai-mail-account={a.id} data-enabled={on ? 'on' : 'off'} title={`Mail: ${a.name || KIND_LABEL[a.kind]}`} runs={runs(MAIL[0]!, on)} cloud={<CloudMaySee source="mail" />} status={status(MAIL[0]!, on)}
        control={<Toggle label={label} checked={on} showState={false} onChange={next => void setAccount(a, next)} data-tai-reader-toggle={`mail-${a.id}`} data-tai-reader-kind={a.kind} />}
        description={on ? 'Ask “any new email?”, “emails from Sam” or “summarize the email from Sam”.' : 'Off. TIA can’t see this account.'} foot="Counts only in Activity" />;
    })}
    {ambiguousKinds.length > 0 && <p className="ui-note" role="status" data-tai-reader-ambiguous>You switched on {ambiguousKinds.map(k => KIND_LABEL[k]).join(' and ')} before LocAI told accounts apart, and Mail now has more than one. TIA reads none of them until you switch on the ones she may read.</p>}
    {others.length > 0 && <p className="ui-note" data-tai-reader-other>{others.length} other Mail account{others.length === 1 ? '' : 's'} (not iCloud or Gmail) {others.length === 1 ? 'is' : 'are'} never read in this build.</p>}
    {/* v6.8.6.6 Gate 4a: Contacts, read only, by stable identifier. macOS asks for Contacts access the first time. */}
    <SourceRow className="tai-capability-row" data-tai-capability="sense.contacts.read" data-enabled={contactsOn ? 'on' : 'off'} title="Contacts" runs={runs(CONTACTS[0]!, contactsOn)} cloud={<CloudMaySee source="contacts" />} status={status(CONTACTS[0]!, contactsOn)}
      control={<Toggle label="Read your contacts" checked={contactsOn} showState={false} onChange={on => void turn(CONTACTS, on, () => nativeConsentArm('contacts-read', { standing: true }), () => nativeConsentDisarm('contacts-read'))} data-tai-reader-toggle="contacts" />}
      description={contactsOn ? '“What’s Sam’s number?” Two people with the same name: she asks which.' : 'Off. TIA can’t look anyone up.'}>
      {macNote(CONTACTS[0]!)}
    </SourceRow>
  </>;
}

/* v6.8.8.7 s4 (H4): which calendars she reads. The "Read your calendar" card shows the Mac's calendars as pills (name, and
   the account when two share a name), as the Reminders card shows its lists; all on until he turns one off. A calendar
   turned off is never read, by her or for the brief: the launcher's consent ledger leaves it out of every calendar read. */
export function CalendarPills({ onChanged }: { onChanged?: () => void }) {
  const [cals, setCals] = useState<CalendarInfo[] | null>(null), [why, setWhy] = useState(''), [excluded, setExcluded] = useState<string[]>([]);
  const refresh = useCallback(async () => {
    try { const c = await nativeConsent(); setExcluded(c.capabilities.find(x => x.id === 'calendar-read')?.exclude ?? []); } catch { /* the pills show what macOS lists */ }
    try { setCals(await calendarList()); setWhy(''); } catch (e) { setCals(null); setWhy((e as Error).message); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  const set = async (next: string[]) => { try { await nativeConsentArm('calendar-read', { standing: true, exclude: next }); setWhy(''); } catch (e) { setWhy((e as Error).message); } await refresh(); onChanged?.(); };
  if (why) return <p className="ui-note" data-tai-calendar-why>{why}</p>;
  if (!cals?.length) return null;
  const shared = (c: CalendarInfo) => cals.filter(x => x.name === c.name).length > 1;
  return <div className="ui-chipfilter tai-reader-lists" role="group" aria-label="Calendars she may read" data-tai-calendar-lists>{cals.map(c => { const inc = !excluded.includes(c.id);
    return <button key={c.id} type="button" className={`ui-chip${inc ? ' is-selected' : ''}`} aria-pressed={inc} aria-label={`Include ${c.name}${c.account ? ` (${c.account})` : ''}`} title={c.account || undefined} data-tai-calendar={c.id}
      onClick={() => void set(inc ? [...excluded, c.id] : excluded.filter(x => x !== c.id))}>{c.name}{shared(c) && c.account ? ` · ${c.account}` : ''}</button>; })}</div>;
}
