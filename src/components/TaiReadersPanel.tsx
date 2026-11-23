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
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Surface, SurfaceHead, SettingRow, Toggle, Button } from './ui';
import { CapabilityChips, MacAccessNote, macBlocked } from './TaiCapabilityRow';
import type { TaiCapability } from '../utils/tai/contracts';
import { nativeConsent, nativeConsentArm, nativeConsentDisarm, type NativeConsentCapability } from '../utils/tai/nativeClient';
import { capabilitySwitchOn, setCapabilitySwitch, subscribeShortcutPrefs, shortcutPrefsRevision } from '../utils/tai/shortcutPrefs';
import { mailAccounts, reminderLists, requestRemindersAccess, type MailAccount } from '../utils/tai/senses/readers';

type Lists = Array<{ id: string; name: string; open: number }>;
const KIND_LABEL: Record<string, string> = { icloud: 'iCloud', gmail: 'Gmail' };
/** The capabilities each top-list permission covers (their switches are set and cleared with it). */
const REMINDERS = ['sense.reminders.read'], CONTACTS = ['sense.contacts.read'], MAIL = ['sense.mail.read'], WEB = ['browser.open', 'web.search', 'web.fetch'];

export function TaiReadersPanel({ onChanged, entries }: { onChanged?: () => void; entries?: readonly TaiCapability[] }) {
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
  const chips = (id: string, on: boolean) => { const c = entry(id); return c ? <CapabilityChips c={c} on={on} /> : undefined; };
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

  return <Surface data-tai-readers aria-labelledby="tai-readers-h">
    <SurfaceHead id="tai-readers-h" title="Reminders and Mail" level={4}
      help="TIA reads these on this Mac only, and only what you switch on here. She never adds, completes, sends, moves, marks or deletes anything. Activity shows each read as a count."
      actions={<Button variant="quiet" size="sm" disabled={busy} onClick={() => void refresh()}>{busy ? 'Checking…' : 'Refresh'}</Button>} />
    {error && <p className="ui-alert" role="alert">{error}</p>}
    <SettingRow className="tai-capability-row" data-tai-capability="sense.reminders.read" data-enabled={remOn ? 'on' : 'off'} label="Read your reminders" chips={chips(REMINDERS[0]!, remOn)} helpFull
      help={remOn ? `On${excluded.length ? `, ${excluded.length} list${excluded.length === 1 ? '' : 's'} left out` : ', all lists'}. Ask “what’s on my list?”, “what’s overdue?” or “anything due today?”` : 'Off. TIA can’t see your reminders.'}
      control={<Toggle label="Read your reminders" checked={remOn} onChange={on => void setReminders(on)} data-tai-reader-toggle="reminders" />}>
      {macNote(REMINDERS[0]!)}
      {listsWhy && <p className="ui-note" data-tai-reader-why="reminders">{listsWhy}{/denied|not-requested|access/i.test(listsWhy) ? ' ' : ''}
        {!remAskedByRow && /not-requested/i.test(listsWhy) && <Button size="sm" onClick={() => void act(requestRemindersAccess)}>Ask macOS for Reminders access</Button>}</p>}
      {remOn && lists && <div className="tai-reader-lists" data-tai-reader-lists>{lists.map(l => <SettingRow key={l.id} label={l.name} help={`${l.open} open`}
        control={<Toggle label={`Include ${l.name}`} checked={!excluded.includes(l.id)} onChange={inc => void setExcluded(inc ? excluded.filter(x => x !== l.id) : [...excluded, l.id])} data-tai-reader-list={l.id} />} />)}</div>}
    </SettingRow>
    {!accounts && <SettingRow label="Read Mail" help={mailWhy || 'Checking the Mail app…'} helpFull control={<Toggle label="Read Mail" checked={false} disabled onChange={() => undefined} data-tai-reader-toggle="mail-checking" />} />}
    {accounts && !supported.length && <p className="ui-note" data-tai-reader-mail-none>No iCloud or Gmail account in the Mail app. Add one in Mail › Settings › Accounts; it shows up here when you press Refresh, no LocAI update needed.</p>}
    {supported.map(a => {
      const on = accountOn(a), label = `Read Mail: ${a.name || KIND_LABEL[a.kind]}${a.name && a.name !== KIND_LABEL[a.kind] ? ` (${KIND_LABEL[a.kind]})` : ''}`;
      return <SettingRow key={a.id} className="tai-capability-row" data-tai-capability="sense.mail.read" data-tai-mail-account={a.id} data-enabled={on ? 'on' : 'off'} label={label} chips={chips(MAIL[0]!, on)} helpFull
        help={on ? 'On. Ask “any new email?”, “emails from Sam” or “summarize the email from Sam”.' : 'Off. TIA can’t see this account.'}
        control={<Toggle label={label} checked={on} onChange={next => void setAccount(a, next)} data-tai-reader-toggle={`mail-${a.id}`} data-tai-reader-kind={a.kind} />} />;
    })}
    {ambiguousKinds.length > 0 && <p className="ui-note" role="status" data-tai-reader-ambiguous>You switched on {ambiguousKinds.map(k => KIND_LABEL[k]).join(' and ')} before LocAI told accounts apart, and Mail now has more than one. TIA reads none of them until you switch on the ones she may read.</p>}
    {others.length > 0 && <p className="ui-note" data-tai-reader-other>{others.length} other Mail account{others.length === 1 ? '' : 's'} (not iCloud or Gmail) {others.length === 1 ? 'is' : 'are'} never read in this build.</p>}
    {/* v6.8.6.6 Gate 4a: Contacts, read only, by stable identifier. macOS asks for Contacts access the first time. */}
    <SettingRow className="tai-capability-row" data-tai-capability="sense.contacts.read" data-enabled={contactsOn ? 'on' : 'off'} label="Read your contacts" chips={chips(CONTACTS[0]!, contactsOn)} helpFull
      help={contactsOn ? 'On. Ask “what’s Sam’s number?” or “when’s Mom’s birthday?”. Two people with the same name: TIA asks which.' : 'Off. TIA can’t look anyone up.'}
      control={<Toggle label="Read your contacts" checked={contactsOn} onChange={on => void turn(CONTACTS, on, () => nativeConsentArm('contacts-read', { standing: true }), () => nativeConsentDisarm('contacts-read'))} data-tai-reader-toggle="contacts" />}>
      {macNote(CONTACTS[0]!)}
    </SettingRow>
    {/* v6.8.7.1: LocAI Browser, Read tier. Pages load from the internet; TIA only reads. */}
    <SettingRow className="tai-capability-row" data-tai-capability="browser.open" data-enabled={webOn ? 'on' : 'off'} label="Let TIA open, search and read web pages" chips={chips(WEB[0]!, webOn)} helpFull
      help={webOn ? 'On. Say “open apple.com”. Pages load from the internet in LocAI Browser and your search words leave this Mac. TIA only reads: nothing is clicked, typed, sent or bought.' : 'Off. TIA can’t open web pages.'}
      control={<Toggle label="Let TIA open, search and read web pages" checked={webOn} onChange={on => void turn(WEB, on, () => nativeConsentArm('browser-read', { standing: true }), () => nativeConsentDisarm('browser-read'))} data-tai-reader-toggle="web" />} />
  </Surface>;
}
