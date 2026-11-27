// v6.8.7.4 Gate 6 (D6) — "What TAI may do without asking": every row is bound to the setting that already exists, never a copy.
// Fake launcher transports and the in-memory storage; $0, no model, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { TaiAllowed, applyIdleWorkPref } from '../../src/components/TaiAllowed';
import { setStandingTransportForTests, heavyIdleAllowed, resetStandingClientForTests, type StandingPrefs } from '../../src/utils/tai/standing/client';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { loadCloudPrefs, saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { deskSeeAllowed, setDeskSeeAllowed } from '../../src/utils/tai/senses/deskSense';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: 'v6874.g6_allowed', evidence: 'production-mount' as const };
const settle = (ms = 40) => new Promise(r => setTimeout(r, ms));

let prefs: StandingPrefs = { seeApps: true, speakUp: 'important', quietHours: null, idleWork: true };
const saved: Array<Partial<StandingPrefs>> = [];
setStandingTransportForTests((async (url: string, init?: RequestInit) => {
  const path = String(url).replace('/launcher/tai/standing/', '');
  const ok = (b: unknown, status = 200) => ({ ok: status < 400, status, json: async () => b }) as Response;
  if (path === 'prefs') { if (init?.method === 'POST') { const p = JSON.parse(String(init.body)); saved.push(p); prefs = { ...prefs, ...p }; } return ok(prefs); }
  if (path === 'idle') return ok({ ok: true, macIdleMs: 999_999, pressure: 'normal', power: { source: 'ac', batteryPercent: null } });
  return ok({}, 404);
}) as typeof fetch);

const consent: Record<string, { armed: boolean; accounts?: string[] }> = { 'calendar-read': { armed: true }, 'reminders-read': { armed: false }, 'mail-read': { armed: true, accounts: ['acct-1'] } };
const consentCalls: Array<{ path: string; body: Record<string, unknown> }> = [];
setNativeTransportForTests((async (url: string, init?: RequestInit) => {
  const path = String(url).replace('/launcher', '');
  const ok = (b: unknown) => ({ ok: true, status: 200, json: async () => b }) as Response;
  if (path === '/tai/native/consent' && !init?.method) return ok({ capabilities: Object.entries(consent).map(([id, c]) => ({ id, label: id, kind: 'standing', how: '', armed: c.armed, expiresAt: null, byDefault: false, scopes: null, pendingGrants: 0, lastUse: null, standing: c.armed, canStand: true, accounts: c.accounts ?? null, exclude: null })), log: [] });
  const body = JSON.parse(String(init?.body ?? '{}')); consentCalls.push({ path, body });
  if (path.endsWith('/consent/arm')) consent[body.capability] = { armed: true, accounts: body.accounts };
  if (path.endsWith('/consent/disarm')) consent[body.capability] = { armed: false };
  return ok({ ok: true });
}) as typeof fetch);
globalThis.fetch = (async () => ({ ok: false, status: 404, json: async () => ({}) }) as Response) as typeof fetch;

let opened = 0;
const mount = async () => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(<TaiAllowed onOpenReaders={() => { opened++; }} />); await settle(80); });
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const attr = (h: Element, a: string, v: string) => ([...h.querySelectorAll(`[${a}]`)] as HTMLElement[]).find(e => e.getAttribute(a) === v) ?? null;
const toggle = (h: Element, id: string) => attr(h, 'data-tai-allowed-toggle', id)!;
const row = (h: Element, id: string) => attr(h, 'data-tai-allowed-row', id);
const on = (h: Element, id: string) => toggle(h, id).getAttribute('aria-checked') === 'true';
const click = async (el: Element | null) => { assert.ok(el, 'control present'); await act(async () => { (el as HTMLElement).click(); await settle(60); }); };
const type = async (el: Element | null, value: string) => {
  assert.ok(el); const key = Object.keys(el).find(k => k.startsWith('__reactProps'))!;
  await act(async () => { (el as unknown as Record<string, { onChange: (e: unknown) => void }>)[key]!.onChange({ target: { value } }); await settle(60); });
};

await provesAsync({ ...C, id: 'v6874.g6.allowed_every_row_and_the_ask_line', sourceRef: 'TaiAllowed (PageColumns, SettingRow)' }, async () => {
  const m = await mount();
  try {
    assert.match(m.host.textContent ?? '', /TIA asks before doing anything else\./);
    for (const id of ['apple-cloud', 'desk', 'apps', 'calendar', 'reminders', 'mail', 'speak-up', 'quiet-hours', 'idle-work']) assert.ok(row(m.host, id), `row ${id}`);
    assert.match(row(m.host, 'speak-up')!.textContent ?? '', /Important only: a reminder or Say you set, a job you asked for finishing while you’re at the Mac, and something due within ten minutes\./);
    assert.match(row(m.host, 'idle-work')!.textContent ?? '', /away from the Mac for two minutes, memory is normal, and it’s on power or above 30% battery/);
    for (const t of m.host.querySelectorAll('[data-tai-allowed-toggle]')) assert.equal((t as HTMLElement).getAttribute('role'), 'switch');
  } finally { await m.unmount(); }
});

await provesAsync({ ...C, id: 'v6874.g6.allowed_cloud_and_desk_bound_to_their_own_settings', sourceRef: 'cloudPrefs.loadCloudPrefs/saveCloudPrefs; deskSense.deskSeeAllowed/setDeskSeeAllowed' }, async () => {
  saveCloudPrefs({ appleCloud: true }); setDeskSeeAllowed(true);
  const m = await mount();
  try {
    // v6.8.8.2 B9 (Ty, 11-25): one control for Apple's private cloud (Deep brain). This row says where it is and what it is
    // set to, and follows it; it switches nothing itself.
    const pointer = () => m.host.querySelector('[data-tai-allowed-pointer="apple-cloud"]')?.textContent;
    assert.equal(toggle(m.host, 'apple-cloud'), null, 'no second switch'); assert.equal(pointer(), 'Deep brain · Private cloud'); assert.equal(on(m.host, 'desk'), true);
    await act(async () => { saveDeepBrain('qwen'); await settle(20); });   // changed in Deep brain: the row follows
    assert.equal(pointer(), 'Deep brain · Qwen'); assert.equal(loadCloudPrefs().appleCloud, false, 'and the Apple Cloud consent with it');
    await click(toggle(m.host, 'desk'));
    assert.equal(deskSeeAllowed(), false, 'saved in the existing desk setting'); assert.equal(on(m.host, 'desk'), false);
    await act(async () => { saveDeepBrain('pcc'); setDeskSeeAllowed(true); await settle(20); });   // changed elsewhere: the rows follow
    assert.equal(pointer(), 'Deep brain · Private cloud'); assert.equal(on(m.host, 'desk'), true);
  } finally { await m.unmount(); }
});

await provesAsync({ ...C, id: 'v6874.g6.allowed_apps_and_idle_work_saved_in_standing_prefs', sourceRef: 'standing/client.standingPrefsSave, setIdleWorkAllowed' }, async () => {
  prefs = { seeApps: true, speakUp: 'important', quietHours: null, idleWork: true }; resetStandingClientForTests();
  const m = await mount();
  try {
    assert.equal(on(m.host, 'apps'), true); assert.equal(on(m.host, 'idle-work'), true);
    await click(toggle(m.host, 'apps')); assert.equal(prefs.seeApps, false); assert.equal(on(m.host, 'apps'), false);
    await click(toggle(m.host, 'idle-work')); assert.equal(prefs.idleWork, false); assert.equal(on(m.host, 'idle-work'), false);
    assert.equal(heavyIdleAllowed(), false, 'idle work off: TAI’s own heavy work never starts by itself');
    await click(toggle(m.host, 'idle-work')); assert.equal(prefs.idleWork, true);
  } finally { await m.unmount(); }
  // On the host mounting, the saved choice reaches the queue.
  prefs = { ...prefs, idleWork: false }; resetStandingClientForTests();
  await applyIdleWorkPref();
  assert.equal(heavyIdleAllowed(), false, 'a saved Off applies at start');
  prefs = { ...prefs, idleWork: true }; await applyIdleWorkPref(); await settle(30);
  heavyIdleAllowed(); await settle(30);
  assert.equal(heavyIdleAllowed(), true, 'a saved On lets the queue read idle time again');
  resetStandingClientForTests();
});

await provesAsync({ ...C, id: 'v6874.g6.allowed_calendar_reminders_toggle_mail_opens_readers', sourceRef: 'nativeClient.nativeConsent/nativeConsentArm/nativeConsentDisarm' }, async () => {
  const m = await mount();
  try {
    assert.equal(on(m.host, 'calendar'), true); assert.equal(on(m.host, 'reminders'), false);
    consentCalls.length = 0;
    await click(toggle(m.host, 'calendar'));
    assert.deepEqual(consentCalls.map(c => [c.path, c.body.capability]), [['/tai/native/consent/disarm', 'calendar-read']]); assert.equal(on(m.host, 'calendar'), false);
    await click(toggle(m.host, 'reminders'));
    assert.equal(consentCalls.at(-1)!.path, '/tai/native/consent/arm'); assert.equal(consentCalls.at(-1)!.body.standing, true); assert.equal(on(m.host, 'reminders'), true);
    assert.equal(row(m.host, 'mail')!.querySelector('[role="switch"]'), null, 'Mail has no switch here: it needs accounts');
    assert.match(row(m.host, 'mail')!.textContent ?? '', /^Counting your new email.*On/);
    await click(m.host.querySelector('[data-tai-allowed-mail-open]'));
    assert.equal(opened, 1, 'opens the existing readers settings');
  } finally { await m.unmount(); }
});

await provesAsync({ ...C, id: 'v6874.g6.allowed_speak_up_and_quiet_hours_save_and_clear', sourceRef: 'standing/client.standingPrefsSave + live.forgetStandingPrefs' }, async () => {
  prefs = { seeApps: true, speakUp: 'important', quietHours: null, idleWork: true }; saved.length = 0;
  const m = await mount();
  try {
    const sel = attr(m.host, 'data-tai-allowed-select', 'speak-up')!;
    assert.match(sel.querySelector('button')!.getAttribute('aria-label') ?? '', /Important only/);
    await click(sel.querySelector('button'));
    const opts = [...sel.querySelectorAll('[role="option"]')] as HTMLElement[];
    assert.deepEqual(opts.map(o => o.textContent), ['Off (your own Say automations still speak)', 'Important only', 'Chatty'], 'Ty’s answer 4 (the close): Off says that his own Say automations still speak');
    await click(opts.find(o => o.getAttribute('data-value') === 'chatty')!);
    assert.equal(prefs.speakUp, 'chatty'); assert.match(sel.querySelector('button')!.getAttribute('aria-label') ?? '', /Chatty/);
    assert.equal(attr(m.host, 'data-tai-allowed-quiet', 'start'), null, 'no times while quiet hours are off');
    await click(toggle(m.host, 'quiet-hours'));
    assert.deepEqual(prefs.quietHours, { start: '22:00', end: '07:00' }); assert.equal(on(m.host, 'quiet-hours'), true);
    await type(attr(m.host, 'data-tai-allowed-quiet', 'start'), '23:30');
    assert.deepEqual(prefs.quietHours, { start: '23:30', end: '07:00' });
    await type(attr(m.host, 'data-tai-allowed-quiet', 'end'), '8');
    assert.deepEqual(prefs.quietHours, { start: '23:30', end: '07:00' }, 'a half-typed time is not saved');
    assert.ok(m.host.querySelector('[data-tai-allowed-quiet-bad]'), 'it says what to type');
    await type(attr(m.host, 'data-tai-allowed-quiet', 'end'), '06:45');
    assert.deepEqual(prefs.quietHours, { start: '23:30', end: '06:45' });
    await click(toggle(m.host, 'quiet-hours'));
    assert.equal(prefs.quietHours, null, 'turned off: saved as null'); assert.equal(on(m.host, 'quiet-hours'), false);
    assert.equal(attr(m.host, 'data-tai-allowed-quiet', 'start'), null);
  } finally { await m.unmount(); }
});

finishEvidenceSuite('v6.8.7.4 Gate 6 — What TAI may do without asking');
