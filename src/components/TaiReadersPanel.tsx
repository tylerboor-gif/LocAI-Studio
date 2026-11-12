// ── TaiReadersPanel.tsx (v6.8.6.4 Gate 7) — Reminders and Mail in "What TAI can do": clear on/off, read only ───────────
// Reminders: on/off, and each list in or out (all lists by default). Mail: on/off per ACCOUNT (v6.8.6.6 Gate 2b, R64-07):
// each Mail account has its own id, so two Gmail accounts are two switches and reordering accounts in Mail changes
// nothing. A legacy kind grant shows as on for the one account of that kind; changing any switch saves account ids.
// (Before v6.8.6.6: on/off per account kind.) iCloud first; the
// Gmail row is always shown, and can be switched on as soon as the Mail app has a Gmail account (it is read from Mail
// each time this panel opens or refreshes, so adding Gmail to Mail needs no LocAI update). Other Mail accounts are listed
// as not supported in this build. The launcher's consent ledger enforces all of it; this panel only asks it.
// Built from the shared blocks (Surface, SettingRow, Toggle, Button). Nothing here reads a reminder or a message.
import { useCallback, useEffect, useState } from 'react';
import { Surface, SurfaceHead, SettingRow, Toggle, Button, ButtonRow } from './ui';
import { nativeConsent, nativeConsentArm, nativeConsentDisarm, type NativeConsentCapability } from '../utils/tai/nativeClient';
import { mailAccounts, reminderLists, requestRemindersAccess, type MailAccount } from '../utils/tai/senses/readers';

type Lists = Array<{ id: string; name: string; open: number }>;
const KIND_LABEL: Record<string, string> = { icloud: 'iCloud', gmail: 'Gmail' };

export function TaiReadersPanel({ onChanged }: { onChanged?: () => void }) {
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

  const rem = ledger['reminders-read'], mail = ledger['mail-read'], contactsOn = !!ledger['contacts-read']?.armed, webOn = !!ledger['browser-read']?.armed;
  const remOn = !!rem?.armed, excluded = rem?.exclude ?? [];
  const setReminders = (on: boolean, exclude = excluded) => act(() => on ? nativeConsentArm('reminders-read', { standing: true, exclude }) : nativeConsentDisarm('reminders-read'));
  const kindsOn = mail?.armed ? (mail.accounts ?? []) : [];
  const supported = (accounts ?? []).filter(a => a.supported && a.enabled);
  /** Is this account read today: its own id, or a legacy kind grant that names only it. */
  const accountOn = (a: MailAccount) => kindsOn.includes(a.id) || (kindsOn.includes(a.kind) && supported.filter(x => x.kind === a.kind).length === 1);
  const setAccount = (a: MailAccount, on: boolean) => {
    // Saved as account ids (legacy kinds are converted to the accounts they cover today).
    const ids = supported.filter(x => x.id === a.id ? on : accountOn(x)).map(x => x.id);
    return act(() => ids.length ? nativeConsentArm('mail-read', { standing: true, accounts: ids }) : nativeConsentDisarm('mail-read'));
  };
  const ambiguousKinds = (['icloud', 'gmail'] as const).filter(k => kindsOn.includes(k) && supported.filter(x => x.kind === k).length > 1);
  const others = (accounts ?? []).filter(a => !a.supported);

  return <Surface data-tai-readers aria-labelledby="tai-readers-h">
    <SurfaceHead id="tai-readers-h" title="Reminders and Mail" level={4}
      help="TAI reads these on this Mac only, and only what you switch on here. He never adds, completes, sends, moves, marks or deletes anything. Activity shows each read as a count."
      actions={<Button variant="quiet" size="sm" disabled={busy} onClick={() => void refresh()}>{busy ? 'Checking…' : 'Refresh'}</Button>} />
    {error && <p className="ui-alert" role="alert">{error}</p>}
    <SettingRow label="Read your reminders" help={remOn ? `On${excluded.length ? `, ${excluded.length} list${excluded.length === 1 ? '' : 's'} left out` : ', all lists'}. Ask “what’s on my list?”, “what’s overdue?” or “anything due today?”` : 'Off. TAI can’t see your reminders.'}
      control={<Toggle label="Read your reminders" checked={remOn} onChange={on => void setReminders(on)} data-tai-reader-toggle="reminders" />} />
    {listsWhy && <p className="ui-note" data-tai-reader-why="reminders">{listsWhy}{/denied|not-requested|access/i.test(listsWhy) ? ' ' : ''}
      {/not-requested/i.test(listsWhy) && <Button size="sm" onClick={() => void act(requestRemindersAccess)}>Ask macOS for Reminders access</Button>}</p>}
    {remOn && lists && <div className="tai-reader-lists" data-tai-reader-lists>{lists.map(l => <SettingRow key={l.id} label={l.name} help={`${l.open} open`}
      control={<Toggle label={`Include ${l.name}`} checked={!excluded.includes(l.id)} onChange={inc => void setReminders(true, inc ? excluded.filter(x => x !== l.id) : [...excluded, l.id])} data-tai-reader-list={l.id} />} />)}</div>}
    {!accounts && <SettingRow label="Read Mail" help={mailWhy || 'Checking the Mail app…'} control={<Toggle label="Read Mail" checked={false} disabled onChange={() => undefined} data-tai-reader-toggle="mail-checking" />} />}
    {accounts && !supported.length && <p className="ui-note" data-tai-reader-mail-none>No iCloud or Gmail account in the Mail app. Add one in Mail › Settings › Accounts; it shows up here when you press Refresh, no LocAI update needed.</p>}
    {supported.map(a => {
      const on = accountOn(a), label = `Read Mail: ${a.name || KIND_LABEL[a.kind]}${a.name && a.name !== KIND_LABEL[a.kind] ? ` (${KIND_LABEL[a.kind]})` : ''}`;
      return <SettingRow key={a.id} label={label} help={on ? 'On. Ask “any new email?”, “emails from Sam” or “summarize the email from Sam”.' : 'Off. TAI can’t see this account.'}
        control={<Toggle label={label} checked={on} onChange={next => void setAccount(a, next)} data-tai-reader-toggle={`mail-${a.id}`} data-tai-reader-kind={a.kind} />} />;
    })}
    {ambiguousKinds.length > 0 && <p className="ui-note" role="status" data-tai-reader-ambiguous>You switched on {ambiguousKinds.map(k => KIND_LABEL[k]).join(' and ')} before LocAI told accounts apart, and Mail now has more than one. TAI reads none of them until you switch on the ones he may read.</p>}
    {others.length > 0 && <p className="ui-note" data-tai-reader-other>{others.length} other Mail account{others.length === 1 ? '' : 's'} (not iCloud or Gmail) {others.length === 1 ? 'is' : 'are'} never read in this build.</p>}
    {/* v6.8.6.6 Gate 4a: Contacts, read only, by stable identifier. macOS asks for Contacts access the first time. */}
    <SettingRow label="Read your contacts" help={contactsOn ? 'On. Ask “what’s Sam’s number?” or “when’s Mom’s birthday?”. Two people with the same name: TAI asks which.' : 'Off. TAI can’t look anyone up.'}
      control={<Toggle label="Read your contacts" checked={contactsOn} onChange={on => void act(() => on ? nativeConsentArm('contacts-read', { standing: true }) : nativeConsentDisarm('contacts-read'))} data-tai-reader-toggle="contacts" />} />
    {/* v6.8.7.1: LocAI Browser, Read tier. Pages load from the internet; TAI only reads. */}
    <SettingRow label="Let TAI open, search and read web pages" help={webOn ? 'On. Say “open apple.com”. Pages load from the internet in LocAI Browser and your search words leave this Mac. TAI only reads: nothing is clicked, typed, sent or bought.' : 'Off. TAI can’t open web pages.'}
      control={<Toggle label="Let TAI open, search and read web pages" checked={webOn} onChange={on => void act(() => on ? nativeConsentArm('browser-read', { standing: true }) : nativeConsentDisarm('browser-read'))} data-tai-reader-toggle="web" />} />
    {kindsOn.length > 0 && <ButtonRow><Button size="sm" variant="quiet" onClick={() => void act(() => nativeConsentDisarm('mail-read'))} data-tai-reader-mail-off>Turn Mail reading off</Button></ButtonRow>}
  </Surface>;
}
