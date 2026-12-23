// v6.8.8 K2 (item 9, Ty 2026-11-20) — TAI › What TAI can do: one row per capability, and no row that contradicts itself.
// Causes: TaiReadersPanel built its rows from SettingRow + Toggle while TaiCapabilitiesView built `tai-capability-row` by
// hand with raw `locai-pill` buttons; in the second list the Toggle set the capability switch while the consent line's
// "Turn off" disarmed LocAI's consent, so a row could read On, "Cannot run" and "LocAI: off" together (Find files did);
// Reminders and Mail had a row in both lists. A stand-in launcher keeps LocAI's consent ledger; the capability snapshot
// reads the same ledger, so both lists see one truth. Mounted, $0, no macOS prompt (arm() writes LocAI's ledger only).
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiCapabilitiesView } from '../../src/components/TaiCapabilitiesView';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setDispatchInputsForTests, resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS, loadCloudPrefs, saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests, setCapabilitySwitch } from '../../src/utils/tai/shortcutPrefs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v688.k2.one_row_per_capability', evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const settle = (ms = 60) => new Promise(r => setTimeout(r, ms));

// ── a stand-in launcher: LocAI's consent ledger, Reminders lists, Mail accounts, macOS's answers ──────────────────
type Row = { id: string; kind: 'standing'; armed: boolean; standing?: boolean; canStand: boolean; scopes?: string[] | null; accounts?: string[] | null; exclude?: string[] | null; armedAt?: number | null; lastUsedAt?: number | null; expiresAt: null };
const STANDING = ['calendar-read', 'spotlight', 'reminders-read', 'mail-read', 'contacts-read', 'browser-read', 'documents-write'];
let ledger: Record<string, Row> = {}, calls: Array<{ path: string; body?: Record<string, unknown> }> = [], perm: Record<string, string> = {};
const reset = (armed: Record<string, Partial<Row>> = {}, p: Record<string, string> = {}) => {
  ledger = Object.fromEntries(STANDING.map(id => [id, { id, kind: 'standing', armed: false, canStand: true, expiresAt: null, ...(armed[id] ? { armed: true, standing: true, armedAt: 1_700_000_000_000, ...armed[id] } : {}) } as Row]));
  calls = []; perm = { calendar: 'granted', reminders: 'granted', contacts: 'granted', ...p };
};
const writes = () => calls.filter(c => /consent\/(arm|disarm)$|requestAccess/.test(c.path + (c.body?.op ?? '')));
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
const frame = (result: unknown) => new Response(`${JSON.stringify({ t: 'result', result })}\n`);
setNativeTransportForTests((async (url: string, init?: RequestInit) => {
  const path = String(url).replace(/^\/launcher/, ''), body = init?.body ? JSON.parse(String(init.body)) : undefined;
  calls.push({ path, body });
  if (path === '/tai/native/consent') return json({ capabilities: Object.values(ledger), log: [] });
  if (path === '/tai/native/consent/arm') {
    const cap = String(body.capability);
    if (!STANDING.includes(cap)) return json({ error: 'asked each time' }, 400);
    if ((cap === 'spotlight' || cap === 'documents-write') && !(body.scopes?.length)) return json({ error: 'Choose at least one folder.' }, 400);
    ledger[cap] = { ...ledger[cap]!, armed: true, standing: !!body.standing, armedAt: 1_700_000_100_000, ...(body.scopes ? { scopes: body.scopes } : {}), ...(body.accounts ? { accounts: body.accounts } : {}), ...(body.exclude ? { exclude: body.exclude } : {}) };
    return json({ ok: true, expiresAt: null, standing: true });
  }
  if (path === '/tai/native/consent/disarm') { const cap = String(body.capability); const was = ledger[cap]!.armed; ledger[cap] = { ...ledger[cap]!, armed: false, scopes: null, accounts: null }; return json({ ok: true, wasArmed: was }); }
  if (path === '/tai/native/invoke') {
    if (body.module === 'reminders' && body.op === 'lists') return frame({ lists: [{ id: 'l1', name: 'Errands', open: 3 }] });
    if (body.module === 'mail' && body.op === 'accounts') return frame({ accounts: [{ id: 'acct-a', name: 'Home', kind: 'icloud', supported: true, enabled: true }, { id: 'acct-b', name: 'Work', kind: 'gmail', supported: true, enabled: true }] });
    if (body.op === 'requestAccess') { perm[body.module] = 'granted'; return frame({ permission: 'granted' }); }
  }
  return json({}, 404);
}) as typeof fetch);
const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
setDispatchInputsForTests((): ResolverInputs => ({ asOf: Date.now(), native: { apps: { senses: { state: 'ready', modules: [
  mod('calendar', { operations: ['upcoming', 'create', 'deleteCreated', 'requestAccess'], permission: { calendar: perm.calendar } }), mod('spotlight', { operations: ['search'] }),
  mod('reminders', { operations: ['read', 'lists', 'requestAccess'], permission: { reminders: perm.reminders } }), mod('contacts', { operations: ['search', 'contact', 'requestAccess'], permission: { contacts: perm.contacts } }),
  mod('mail', { operations: ['read', 'message', 'accounts'] }), mod('shortcuts', { operations: ['list', 'run'] }), mod('imageSource', { operations: ['look'] }), mod('language', { operations: ['analyze'] }) ] } } } as never,
  consent: { capabilities: Object.values(ledger) } as never, shortcuts: loadShortcutPrefs(), cloud: loadCloudPrefs(), reserved: { 'TAI Save to Notes': true, 'TAI Read Note': true, 'TAI Cloud': true, 'TAI ChatGPT': false }, navigator: true }));

const host = document.createElement('div'); document.body.appendChild(host);
let root: ReturnType<typeof createRoot>;
const q = (sel: string) => (host.querySelector(sel) ?? (/data-tai-folders/.test(sel) ? document.querySelector(sel) : null)) as HTMLElement | null,   // v6.8.8.10 s3 (0.4): the folder sheet is on the app shell (body here), not in the card
   qa = (sel: string) => [...host.querySelectorAll(sel)] as HTMLElement[];
const click = async (el: Element | null) => { assert.ok(el, 'the control is there'); await act(async () => { (el as HTMLElement).click(); await settle(); }); await act(async () => { await settle(); }); };
const mount = async () => { root = createRoot(host); await act(async () => { root.render(<TaiCapabilitiesView />); await settle(120); }); await act(async () => { await settle(120); }); };
const unmount = async () => { await act(async () => root.unmount()); };
const sw = (id: string) => q(`[data-tai-capability="${id}"] [role="switch"]`);
const checked = (id: string) => sw(id)?.getAttribute('aria-checked');
const rowText = (id: string) => q(`[data-tai-capability="${id}"]`)?.textContent ?? '';
const fresh = (armed: Record<string, Partial<Row>> = {}, p: Record<string, string> = {}) => { resetShortcutPrefsForTests(); resetDispatcherForTests(); saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS }); reset(armed, p); };

try {
  await provesAsync({ ...C, id: 'v688.k2.every_row_is_the_shared_setting_row_and_none_is_listed_twice', sourceRef: 'TaiCapabilitiesView + TaiReadersPanel → ui SettingRow (chips, helpFull) + TaiCapabilityRow' }, async () => {
    fresh();
    await mount();
    try {
      const rows = qa('[data-tai-capability]');
      assert.ok(rows.length >= 15, `${rows.length} rows`);
      // v6.8.8.11 s5 (Gate C2): every ability is one source row, its one On switch beside its label
      for (const r of rows) assert.ok(r.classList.contains('tai-source'), `${r.getAttribute('data-tai-capability')} is a source row`);
      for (const r of rows) assert.ok(r.querySelectorAll(':scope > .tai-source-on [role="switch"]').length <= 1, `${r.getAttribute('data-tai-capability')}: one On switch at most`);
      assert.equal(qa('li.tai-capability-row, .tai-capability-main').length, 0, 'no hand-built row');
      assert.equal(qa('[data-tai-capabilities] .locai-pill').length, 0, 'no raw pill button');
      assert.equal(qa('input[type="checkbox"], select').length, 0, 'no raw checkbox or native dropdown');
      assert.equal(qa('[data-tai-consent-revoke]').length + qa('.tai-capability-consent').length, 0, 'no separate Turn off and no consent line');
      // one status chip beside the label; the description on its own line; the facts at the foot
      const cal = q('[data-tai-capability="sense.calendar.read"]')!;
      assert.equal(cal.querySelectorAll('.tai-source-title [data-tai-ability-status]').length, 1, 'one status chip on the title line');
      assert.ok(cal.querySelector('.tai-source-says'), 'the description on its own line');
      assert.ok(cal.querySelector('.tai-source-foot'), 'the facts at the foot');
      // one row per capability: the top list owns Reminders, Mail, Contacts and web pages
      const below = qa('[data-tai-capability]:not([data-tai-mail-account])').map(r => r.getAttribute('data-tai-capability'));
      for (const id of ['sense.mail.message', 'web.search', 'web.fetch']) assert.ok(!below.includes(id), `${id} has no card of its own`);
      for (const id of ['sense.reminders.read', 'sense.contacts.read', 'browser.open']) assert.equal(below.filter(x => x === id).length, 1, `${id} is listed once`);
      assert.equal(new Set(below).size, below.length, 'no capability twice');
      for (const id of ['sense.reminders.read', 'sense.contacts.read', 'browser.open']) assert.equal(qa(`[data-tai-ability-group="${id === "browser.open" ? "web" : "accounts"}"] [data-tai-capability="${id}"]`).length, 1, `${id}: one card, in its group`);
      assert.ok(below.includes('sense.calendar.read') && below.includes('sense.spotlight.search'));
      // one LocAI needs: Always on, no On switch (a paid brain may be sent what it recalls, so it keeps a row for Cloud may see)
      assert.match(q('[data-tai-capability="memory.recall"] .tai-source-on')!.textContent!, /^Always on$/); assert.equal(qa('[data-tai-capability="memory.recall"] .tai-source-on [role="switch"]').length, 0);
      assert.ok(q('[data-tai-capability="memory.recall"] .tai-source-cloud [role="switch"]'), 'its Cloud may see');
      // everything else: one "enabled" switch; its card says how it asks
      assert.match(rowText('sense.calendar.create'), /Asks (first|every time)/); assert.ok(sw('sense.calendar.create'));
      assert.equal(writes().length, 0, 'opening the page changes no permission');
    } finally { await unmount(); }
  });

  await provesAsync({ ...C, id: 'v688.k2.a_row_never_reads_on_cannot_run_and_off_together', sourceRef: 'TaiCapabilityRow CapabilityChips/capabilityFacts; standingOn = switch AND consent' }, async () => {
    // Ty's Find files: its capability switch on (the default) and LocAI's consent off. It was On · Cannot run · LocAI: off.
    fresh();
    await mount();
    try {
      assert.equal(checked('sense.spotlight.search'), 'false', 'TAI may not use it: Off');
      assert.doesNotMatch(rowText('sense.spotlight.search'), /Cannot run|LocAI: off|Needs your consent/);
      assert.equal(checked('sense.reminders.read'), 'false'); assert.doesNotMatch(rowText('sense.reminders.read'), /Cannot run/);
      // "Cannot run" only where macOS has not granted access
      for (const r of qa('[data-tai-capability]')) if (/Cannot run/.test(r.textContent ?? '')) assert.fail(`${r.getAttribute('data-tai-capability')} says Cannot run while macOS has granted everything`);
      assert.match(rowText('hub.escalate'), /Not ready[\s\S]*not loaded in this window/, 'any other refusal says what it needs');
      assert.equal(writes().length, 0, 'redrawn, nothing gained or lost');
    } finally { await unmount(); }
    // armed and switched on: On; armed but the capability switch cleared: Off (TAI could not use it before either)
    fresh({ 'calendar-read': {} });
    setCapabilitySwitch('sense.contacts.read', false); ledger['contacts-read'] = { ...ledger['contacts-read']!, armed: true, standing: true };
    await mount();
    try {
      assert.equal(checked('sense.calendar.read'), 'true'); assert.match(rowText('sense.calendar.read'), /On her own[\s\S]*macOS: granted[\s\S]*last used not yet/);
      assert.equal(checked('sense.contacts.read'), 'false', 'switch cleared: Off, though consent is armed');
      assert.equal(writes().length, 0);
    } finally { await unmount(); }
  });

  await provesAsync({ ...C, id: 'v688.k2.one_switch_arms_and_sets_and_clears_and_disarms', sourceRef: 'TaiCapabilitiesView setStanding; TaiReadersPanel turn → nativeConsentArm/Disarm + setCapabilitySwitch' }, async () => {
    fresh();
    await mount();
    try {
      await click(sw('sense.calendar.read'));
      assert.deepEqual(writes().map(c => [c.path, c.body?.capability, c.body?.standing]), [['/tai/native/consent/arm', 'calendar-read', true]]);
      assert.equal(ledger['calendar-read']!.armed, true); assert.ok(!(loadShortcutPrefs().capabilitiesOff ?? []).includes('sense.calendar.read'));
      assert.equal(checked('sense.calendar.read'), 'true');
      calls = [];
      await click(sw('sense.calendar.read'));
      assert.deepEqual(writes().map(c => [c.path, c.body?.capability]), [['/tai/native/consent/disarm', 'calendar-read']]);
      assert.ok((loadShortcutPrefs().capabilitiesOff ?? []).includes('sense.calendar.read'), 'the switch is cleared'); assert.equal(ledger['calendar-read']!.armed, false);
      assert.equal(checked('sense.calendar.read'), 'false');
      // the top list does the same for Contacts and web pages (all three of the web's capabilities)
      calls = [];
      await click(sw('sense.contacts.read'));
      assert.deepEqual(writes().map(c => [c.path, c.body?.capability, c.body?.standing]), [['/tai/native/consent/arm', 'contacts-read', true]]);
      assert.equal(checked('sense.contacts.read'), 'true');
      await click(q('[data-tai-readers][data-tai-capability="browser.open"] [role="switch"]'));
      assert.equal(ledger['browser-read']!.armed, true); assert.equal(q('[data-tai-capability="browser.open"] [role="switch"]')!.getAttribute('aria-checked'), 'true');
      await click(q('[data-tai-capability="browser.open"] [role="switch"]'));
      for (const id of ['browser.open', 'web.search', 'web.fetch']) assert.ok((loadShortcutPrefs().capabilitiesOff ?? []).includes(id), `${id} cleared`);
      assert.equal(ledger['browser-read']!.armed, false);
      // a capability that is asked each time keeps its one "enabled" switch; it never touches the ledger
      calls = [];
      await click(sw('sense.calendar.create'));
      assert.ok((loadShortcutPrefs().capabilitiesOff ?? []).includes('sense.calendar.create')); assert.equal(writes().length, 0);
    } finally { await unmount(); }
  });

  await provesAsync({ ...C, id: 'v688.k2.find_files_is_on_only_once_a_folder_is_chosen', sourceRef: 'TaiCapabilitiesView Find files → folder sheet → nativeConsentArm(spotlight, { scopes, standing })' }, async () => {
    fresh();
    await mount();
    try {
      await click(sw('sense.spotlight.search'));
      assert.ok(q('[data-tai-folders-sheet][role="dialog"]'), 'switching it on opens the folder sheet');
      assert.equal(writes().length, 0, 'nothing is armed before a folder is chosen'); assert.equal(checked('sense.spotlight.search'), 'false');
      assert.equal((q('[data-tai-folders-save]') as HTMLButtonElement).disabled, true, 'no folder: it cannot be turned on');
      await click(q('[data-tai-folders-cancel]'));
      assert.equal(q('[data-tai-folders-sheet]'), null); assert.equal(checked('sense.spotlight.search'), 'false');
      await click(sw('sense.spotlight.search'));
      const area = q('[data-tai-folders]')!;
      await act(async () => { (area as unknown as Record<string, Record<string, (e: unknown) => void>>)[Object.keys(area).find(k => k.startsWith('__reactProps$'))!]!.onChange({ target: { value: '/fixture/one\n/fixture/two\n' } }); await settle(); });
      await click(q('[data-tai-folders-save]'));
      assert.deepEqual(writes().map(c => [c.path, c.body?.capability, c.body?.standing, c.body?.scopes]), [['/tai/native/consent/arm', 'spotlight', true, ['/fixture/one', '/fixture/two']]]);
      assert.equal(checked('sense.spotlight.search'), 'true'); assert.match(rowText('sense.spotlight.search'), /2 folders chosen/);
      assert.ok(q('[data-tai-folders-change]'), 'its folders can be changed');
    } finally { await unmount(); }
  });

  await provesAsync({ ...C, id: 'v6889.s3.your_documents_is_on_only_once_a_folder_is_chosen_through_documents_write', sourceRef: 'TaiCapabilitiesView Your documents → folder sheet → nativeConsentArm(documents-write, { scopes, standing })' }, async () => {
    fresh();
    await mount();
    try {
      await click(sw('files.documents'));
      const sheet = q('[data-tai-folders-sheet][role="dialog"]');
      assert.ok(sheet, 'switching it on opens the folder sheet'); assert.match(sheet!.textContent ?? '', /Folders of your documents/);
      assert.equal(writes().length, 0, 'nothing is armed before a folder is chosen'); assert.equal(checked('files.documents'), 'false');
      const area = q('[data-tai-folders]')!;
      await act(async () => { (area as unknown as Record<string, Record<string, (e: unknown) => void>>)[Object.keys(area).find(k => k.startsWith('__reactProps$'))!]!.onChange({ target: { value: '/fixture/docs\n' } }); await settle(); });
      await click(q('[data-tai-folders-save]'));
      assert.deepEqual(writes().map(c => [c.path, c.body?.capability, c.body?.standing, c.body?.scopes]), [['/tai/native/consent/arm', 'documents-write', true, ['/fixture/docs']]]);
      assert.equal(q('[data-tai-folders-sheet]'), null, 'the sheet closes once it is armed'); assert.deepEqual(ledger['documents-write']!.scopes, ['/fixture/docs']);
      assert.equal(checked('files.documents'), 'true', 'once armed with a folder its card reads On'); assert.match(rowText('files.documents'), /1 folder chosen/);
    } finally { await unmount(); }
  });

  await provesAsync({ ...C, id: 'v688.k2.mail_is_turned_on_by_its_accounts_with_no_master_switch', sourceRef: 'TaiReadersPanel setAccount → mail-read accounts + sense.mail.read switch' }, async () => {
    fresh({ 'mail-read': { accounts: ['acct-a'] } });
    await mount();
    try {
      const acct = (id: string) => q(`[data-tai-mail-account="${id}"] [role="switch"]`);
      assert.equal(acct('acct-a')?.getAttribute('aria-checked'), 'true'); assert.equal(acct('acct-b')?.getAttribute('aria-checked'), 'false');
      assert.equal(q('[data-tai-reader-mail-off]'), null, 'no "Turn Mail reading off" master');
      assert.equal(qa('[data-tai-readers] [role="switch"]').filter(s => /^Read Mail$/.test(s.getAttribute('aria-label') ?? '')).length, 0, 'no master Mail switch');
      await click(acct('acct-b'));
      assert.deepEqual(ledger['mail-read']!.accounts, ['acct-a', 'acct-b']);
      calls = [];
      await click(acct('acct-a')); await click(acct('acct-b'));
      assert.equal(ledger['mail-read']!.armed, false, 'the last account off disarms Mail'); assert.ok((loadShortcutPrefs().capabilitiesOff ?? []).includes('sense.mail.read'), 'and clears its switch');
    } finally { await unmount(); }
  });

  await provesAsync({ ...C, id: 'v688.k2.cannot_run_only_when_macos_has_not_granted_with_the_one_button_that_asks', sourceRef: 'TaiCapabilityRow macBlocked + MacAccessNote → nativeInvoke(senses, <module>, requestAccess)' }, async () => {
    fresh({ 'calendar-read': {} }, { calendar: 'not-requested', contacts: 'denied' });
    await mount();
    try {
      assert.match(rowText('sense.calendar.read'), /Cannot run/); assert.match(rowText('sense.calendar.read'), /macOS has not been asked for Calendar access yet/);
      assert.equal(qa('[data-tai-capability="sense.calendar.read"] [data-tai-mac-ask]').length, 1, 'one button that asks macOS');
      assert.match(rowText('sense.contacts.read'), /Cannot run[\s\S]*System Settings › Privacy & Security › Contacts/); assert.equal(qa('[data-tai-capability="sense.contacts.read"] [data-tai-mac-ask]').length, 0, 'denied: macOS will not ask again');
      assert.equal(qa('[data-tai-capability]').filter(r => /Cannot run/.test(r.textContent ?? '')).length, 2, 'nowhere else');
      await click(q('[data-tai-mac-ask="calendar"]'));
      assert.deepEqual(writes().map(c => [c.body?.module, c.body?.op]), [['calendar', 'requestAccess']], 'asked only from the click');
      assert.doesNotMatch(rowText('sense.calendar.read'), /Cannot run/);
    } finally { await unmount(); }
  });
} finally { setNativeTransportForTests(null); setDispatchInputsForTests(null); resetShortcutPrefsForTests(); saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS }); host.remove(); }

finishEvidenceSuite('v6.8.8 K2 · What TAI can do: one row per capability, one switch, no row that contradicts itself · mounted · $0');
