// v6.8.8.7 session 4, Gate D (D2, D3), mounted: Mini TIA's held brief (MiniBrief, "Got it"), quiet hours in TIA › Allowed (the default
// is said until he sets his own; his times and "off" are his, saved with quietSet) and in TIA › Voice (a line saying where they
// are, with a way to change them), and "Hey TIA": the Voice toggle (his one yes is a standing consent; off disarms it and
// stops listening), and ambient listening staying armed across TIA's pages while it is on. The real components; the launcher
// is a stand-in transport (prefs and the consent ledger); nothing reads today's date. $0, no Mac, no microphone, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiAllowed } from '../../src/components/TaiAllowed';
import { TaiControls } from '../../src/components/TaiControls';   // v6.8.8.9 s9 (S6): Hey TIA and quiet hours moved here from TaiVoiceEngines
import { MiniBrief } from '../../src/components/tai/TaiMiniConversation';
import { useAmbientLifecycle } from '../../src/utils/tai/ambient/useAmbientLifecycle';
import { armAmbient, getAmbient, resetAmbientForTests } from '../../src/utils/tai/ambient/ambient';
import { resetHeyTiaForTests, heyTiaOn, HEY_TIA_LABEL, readHeyTia, setHeyTia } from '../../src/utils/tai/ambient/heyTia';
import { showStartBrief, startBriefShown } from '../../src/utils/tai/standing/startBrief';
import { resetStartBriefForTests } from '../../src/utils/tai/standing/live';
import { setStandingTransportForTests, resetStandingClientForTests, type StandingPrefs } from '../../src/utils/tai/standing/client';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { subscribeTestLabRequests } from '../../src/utils/tai/hostBridge';
import { resetTtsPrefsForTests } from '../../src/utils/tai/ttsPrefs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const settle = async (ms = 40) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };

/* ── the launcher: prefs and the consent ledger ── */
let prefs: StandingPrefs = { seeApps: true, speakUp: 'important', quietHours: { start: '22:00', end: '08:00' }, quietSet: false, idleWork: true };
const saved: Array<Partial<StandingPrefs>> = [];
let heyTia = false, armFails = false; let nativeCalls: Array<{ path: string; body: Record<string, any> | null }> = [];
const rig = () => {
  prefs = { seeApps: true, speakUp: 'important', quietHours: { start: '22:00', end: '08:00' }, quietSet: false, idleWork: true }; saved.length = 0; heyTia = false; armFails = false; nativeCalls = [];
  resetStandingClientForTests(); resetHeyTiaForTests(); resetAmbientForTests(); resetTtsPrefsForTests();
  setStandingTransportForTests((async (url: string, init?: RequestInit) => {
    const path = String(url).replace('/launcher/tai/standing/', ''), ok = (b: unknown, status = 200) => ({ ok: status < 400, status, json: async () => b }) as Response;
    if (path === 'prefs') { if (init?.method === 'POST') { const p = JSON.parse(String(init.body)); saved.push(p); prefs = { ...prefs, ...p }; } return ok(prefs); }
    if (path === 'idle') return ok({ ok: true, macIdleMs: 999_999, pressure: 'normal', power: { source: 'ac', batteryPercent: null } });
    return ok({}, 404);
  }) as typeof fetch);
  setNativeTransportForTests((async (url: string, init?: RequestInit) => {
    const path = String(url).replace('/launcher', ''), body = init?.body ? JSON.parse(String(init.body)) : null; nativeCalls.push({ path, body });
    const j = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
    if (path === '/tai/native/consent') return j({ capabilities: [{ id: 'hey-tia', kind: 'standing', armed: heyTia, standing: heyTia }], log: [] });
    if (path === '/tai/native/consent/arm') { if (armFails) return j({ error: 'The consent ledger could not keep it.' }, 500); if (body.capability === 'hey-tia') heyTia = true; return j({ ok: true, expiresAt: body.capability === 'hey-tia' ? null : Date.now() + 600_000, standing: !!body.standing }); }
    if (path === '/tai/native/consent/disarm') { if (body.capability === 'hey-tia') heyTia = false; return j({ ok: true, wasArmed: true }); }
    return j({}, 404);
  }) as typeof fetch);
  globalThis.fetch = (async () => ({ ok: false, status: 404, json: async () => ({}) }) as Response) as typeof fetch;
};
const off = () => { setStandingTransportForTests(null); setNativeTransportForTests(null); resetHeyTiaForTests(); resetAmbientForTests(); resetStandingClientForTests(); };
const q = (sel: string, within: ParentNode = document) => within.querySelector(sel) as HTMLElement | null, qa = (sel: string, within: ParentNode = document) => [...within.querySelectorAll(sel)] as HTMLElement[];
const attr = (h: Element, a: string, v: string) => qa(`[${a}]`, h).find(e => e.getAttribute(a) === v) ?? null;
const click = async (el: Element | null) => { assert.ok(el, 'control present'); await act(async () => { (el as HTMLElement).click(); await new Promise(r => setTimeout(r, 60)); }); };
const type = async (el: Element | null, value: string) => { assert.ok(el); const key = Object.keys(el).find(k => k.startsWith('__reactProps'))!; await act(async () => { (el as unknown as Record<string, { onChange: (e: unknown) => void }>)[key]!.onChange({ target: { value } }); await new Promise(r => setTimeout(r, 60)); }); };
const mount = async (node: React.ReactElement, ms = 80) => { const host = document.createElement('div'); document.body.append(host); const root = createRoot(host); await act(async () => { root.render(node); await new Promise(r => setTimeout(r, ms)); }); return { host, root, unmount: async () => { await act(async () => root.unmount()); host.remove(); } }; };

/* ── D2: Mini TIA holds the brief until he closes it ── */
await provesAsync({ ...C, id: 'v6887.s4.d2.mini_tia_holds_the_start_brief_in_her_dialog_until_he_says_got_it', sourceRef: 'TaiMiniConversation.tsx MiniBrief (data-tai-mini-brief, data-tai-mini-brief-close) ← startBrief.showStartBrief' }, async () => {
  resetStartBriefForTests(); const m = await mount(<MiniBrief />);
  try {
    assert.equal(m.host.innerHTML, '', 'nothing held: nothing drawn');
    await act(async () => { showStartBrief('While LocAI was closed, Stretch came due.', 123); }); await settle(20);
    const b = q('[data-tai-mini-brief]', m.host)!; assert.ok(b, 'her brief is in the dialog'); assert.equal(b.getAttribute('aria-label'), 'Your brief');
    assert.match(b.textContent!, /TIA\s*While LocAI was closed, Stretch came due\./);
    assert.equal(q('[data-tai-mini-brief-close]', b)!.textContent, 'Got it');
    await act(async () => { showStartBrief('A second held line.', 124); }); await settle(20); assert.match(q('[data-tai-mini-brief]', m.host)!.textContent!, /A second held line\./, 'a new one replaces it');
    assert.equal(qa('[data-tai-mini-brief]', m.host).length, 1, 'one at a time');
    await click(q('[data-tai-mini-brief-close]', m.host)); assert.equal(q('[data-tai-mini-brief]', m.host), null, 'closed'); assert.equal(startBriefShown(), null, 'and gone: it is not held for another time');
  } finally { await m.unmount(); resetStartBriefForTests(); }
});

/* ── D2: TIA › Allowed ── */
await provesAsync({ ...C, id: 'v6887.s4.d2.allowed_says_the_default_until_he_sets_his_own_and_keeps_his_choice_as_his', sourceRef: 'TaiAllowed.tsx quiet-hours row (quietSet, description)' }, async () => {
  rig(); const m = await mount(<TaiAllowed />);
  try {
    const row = () => attr(m.host, 'data-tai-allowed-row', 'quiet-hours')!, toggle = () => attr(m.host, 'data-tai-allowed-toggle', 'quiet-hours')!;
    assert.equal(toggle().getAttribute('aria-checked'), 'true', 'on by default'); assert.equal(attr(m.host, 'data-tai-allowed-quiet', 'start')!.getAttribute('value') ?? (attr(m.host, 'data-tai-allowed-quiet', 'start') as HTMLInputElement).value, '22:00'); assert.equal((attr(m.host, 'data-tai-allowed-quiet', 'end') as HTMLInputElement).value, '08:00');
    assert.match(row().textContent!, /Until you set your own: 10 pm to 8 am\./, 'the default says it is the default');
    assert.match(row().textContent!, /a brief at LocAI’s start shows in Mini TIA instead\. A timer you set still rings and speaks\./, 'what quiet hours do not hold, and what they hold');
    await type(attr(m.host, 'data-tai-allowed-quiet', 'start'), '23:15');
    assert.deepEqual(saved.at(-1), { quietHours: { start: '23:15', end: '08:00' }, quietSet: true }, 'his times are saved as his'); assert.doesNotMatch(row().textContent!, /Until you set your own/, 'no longer the default');
    await click(toggle()); assert.deepEqual(saved.at(-1), { quietHours: null, quietSet: true }, 'off is his choice too'); assert.equal(prefs.quietHours, null); assert.equal(attr(m.host, 'data-tai-allowed-quiet', 'start'), null, 'no times while off');
    await click(toggle()); assert.deepEqual(saved.at(-1)!.quietSet, true); assert.deepEqual(prefs.quietHours, { start: '23:15', end: '08:00' }, 'turned on again: the times he typed, kept on the page');
  } finally { await m.unmount(); off(); }
});

/* ── D2, D3: rewritten for v6.8.8.9 s9 (S6, Ty 12-18): "Hey TIA" and its quiet-hours line left TIA › Voice for Abilities ›
   Controls › Microphone always on (TaiControls.tsx); the same switch, the same line, the same consent. ── */
const micCard = (h: Element) => q('[data-tai-control-master="microphone"]', h)!;
await provesAsync({ ...C, id: 'v6887.s4.d2.voice_says_where_quiet_hours_are_and_what_they_are_now_with_a_way_to_change_them', sourceRef: 'TaiVoiceEngines.tsx QuietHoursRow (data-tai-quiet-hours-line, data-tai-quiet-hours-open) on TaiControls Microphone always on ← standingPrefsGet, quietWords' }, async () => {
  rig(); let requested = 0; const un = subscribeTestLabRequests(() => { requested++; }); const m = await mount(<TaiControls />, 120);
  try {
    const line = () => q('[data-tai-quiet-hours-line]', micCard(m.host))!;
    assert.match(line().textContent!, /Quiet hours/); assert.match(line().textContent!, /From 10 pm to 8 am\. She doesn’t speak up then \(a timer you set still rings\); a brief at LocAI’s start shows in Mini TIA instead\./);
    await click(q('[data-tai-quiet-hours-open]', m.host)); assert.equal(requested, 1, 'Change opens where they are set (TIA › Abilities)');
    await m.unmount(); prefs = { ...prefs, quietHours: null, quietSet: true };
    const m2 = await mount(<TaiControls />, 120); assert.match(q('[data-tai-quiet-hours-line]', m2.host)!.textContent!, /Off\. She doesn’t speak up then/, 'he turned them off: it says Off'); await m2.unmount();
    setStandingTransportForTests((async () => ({ ok: false, status: 500, json: async () => ({}) }) as Response) as typeof fetch);
    const m3 = await mount(<TaiControls />, 120); assert.match(q('[data-tai-quiet-hours-line]', m3.host)!.textContent!, /Quiet hours could not be read\./, 'a launcher that cannot say is said, not guessed'); await m3.unmount();
  } finally { un(); off(); }
});

await provesAsync({ ...C, id: 'v6887.s4.d3.hey_tia_toggle_asks_for_one_standing_yes_and_off_ends_it_and_stops_listening', sourceRef: 'TaiControls Microphone always on (its master, one switch: mic:hey-tia) ← heyTia.setHeyTia, readHeyTia; ambient.disarmAmbient(owner)' }, async () => {
  rig(); const m = await mount(<TaiControls />, 120);
  try {
    const sw = () => q('.ui-card-head [role="switch"]', micCard(m.host))!, rowOf = () => q('[data-tai-hey-tia]', micCard(m.host))!;
    assert.ok(sw(), 'one toggle, in the shared blocks, on the card\'s title line'); assert.equal(sw().getAttribute('aria-checked'), 'false'); assert.equal(rowOf().getAttribute('data-tai-hey-tia'), 'off'); assert.match(rowOf().textContent!, /Off: you turn listening on yourself, for 30 minutes at a time\./);
    assert.equal(q('[data-tai-control-switch="mic:hey-tia"]', micCard(m.host))!.textContent, 'Wake on “Hey TIA”'); assert.equal(rowOf().getAttribute('title'), HEY_TIA_LABEL);
    assert.ok(nativeCalls.some(c => c.path === '/tai/native/consent'), 'the page reads his yes from the ledger when it opens'); assert.equal(nativeCalls.filter(c => c.path === '/tai/native/consent/arm' || c.path === '/tai/native/consent/disarm').length, 0, 'and writes nothing');
    await click(sw()); assert.deepEqual(nativeCalls.filter(c => c.path === '/tai/native/consent/arm').map(c => c.body), [{ capability: 'hey-tia', standing: true }], 'his one yes, kept as a standing consent');
    assert.equal(sw().getAttribute('aria-checked'), 'true'); assert.equal(rowOf().getAttribute('data-tai-hey-tia'), 'on'); assert.match(rowOf().textContent!, /On: she listens for “Hey TIA” whenever LocAI is open, and the microphone shows it\. Anything not said to her is dropped inside LocAI Voice/); assert.equal(heyTiaOn(), true);
    // off: the consent is disarmed, and listening that is on stops as his own act
    await act(async () => { await armAmbient({ minutes: 5 }); }); assert.equal(getAmbient().armed, true); nativeCalls.length = 0;
    await click(sw()); assert.deepEqual(nativeCalls.filter(c => c.path === '/tai/native/consent/disarm').map(c => c.body.capability), ['hey-tia', 'ambient-listening'], 'the standing yes ends, and so does the listening that was on');
    assert.equal(getAmbient().armed, false); assert.equal(getAmbient().endedBy, 'owner', 'ended by him'); assert.equal(sw().getAttribute('aria-checked'), 'false'); assert.equal(rowOf().getAttribute('data-tai-hey-tia'), 'off');
    // a refused yes is said and nothing is claimed on
    armFails = true; await click(sw()); await settle(60); assert.equal(sw().getAttribute('aria-checked'), 'false'); assert.ok(q('[data-tai-controls-problem]', m.host), 'it says why'); assert.equal(heyTiaOn(), false);
  } finally { await m.unmount(); off(); }
  // a yes he gave before: the toggle opens on
  rig(); heyTia = true; const m2 = await mount(<TaiControls />, 120);
  try { assert.equal(q('[data-tai-hey-tia="on"]', micCard(m2.host)) !== null, true, 'kept across a restart: on when Controls opens'); } finally { await m2.unmount(); off(); }
});

/* ── D3: ambient listening is kept across TIA's pages while it is on ── */
await provesAsync({ ...C, id: 'v6887.s4.d3.leaving_tias_pages_does_not_end_ambient_listening_while_hey_tia_is_on', sourceRef: 'ambient/useAmbientLifecycle.ts (heyTiaKeepsAcrossPages)' }, async () => {
  rig(); const stops: string[] = []; let state = 'listening';
  const Host = ({ active }: { active: boolean }) => { const { ambient } = useAmbientLifecycle({ active, sessionState: state, liveState: () => state, stopSession: async (r: string) => { stops.push(r); state = 'stopped'; } }); return <i data-armed={String(ambient.armed)} />; };
  const setHidden = (v: boolean) => Object.defineProperty(document, 'hidden', { value: v, configurable: true });
  const tabHidden = async () => { setHidden(true); await act(async () => { document.dispatchEvent(new (domWindow as unknown as { Event: typeof Event }).Event('visibilitychange')); }); await settle(20); setHidden(false); };
  const arm = async () => { await act(async () => { await armAmbient({ minutes: 5 }); }); state = 'listening'; stops.length = 0; };
  const m = await mount(<Host active />);
  try {
    // off: leaving the page and a hidden tab end it, as before
    await arm(); await act(async () => m.root.render(<Host active={false} />)); await settle(40);
    assert.equal(getAmbient().armed, false, 'off: leaving ends it'); assert.equal(getAmbient().endedBy, 'test-lab-hidden'); assert.deepEqual(stops, ['ambient listening ended']);
    await act(async () => m.root.render(<Host active />)); resetAmbientForTests(); await arm(); await tabHidden(); assert.equal(getAmbient().armed, false, 'off: a hidden tab ends it'); assert.equal(getAmbient().endedBy, 'test-lab-hidden');
    // on: it listens while LocAI is open
    heyTia = true; await act(async () => { await readHeyTia(); }); assert.equal(heyTiaOn(), true);
    resetAmbientForTests(); await arm(); await act(async () => m.root.render(<Host active={false} />)); await settle(40);
    assert.equal(getAmbient().armed, true, 'on: leaving TIA\'s pages does not end it'); assert.deepEqual(stops, [], 'and the ambient session is not stopped'); await tabHidden(); assert.equal(getAmbient().armed, true, 'on: nor does a hidden tab');
    // his own off still ends it: the lifecycle never keeps what he turned off
    await act(async () => { await (await import('../../src/utils/tai/ambient/ambient')).disarmAmbient('owner'); }); await act(async () => { await setHeyTia(false); }); resetAmbientForTests(); await arm();
    await act(async () => m.root.render(<Host active />)); await act(async () => m.root.render(<Host active={false} />)); await settle(40); assert.equal(getAmbient().armed, false, 'toggle off again: back to ending on leaving');
  } finally { await m.unmount(); off(); }
});

finishEvidenceSuite('v6887-s4-her-day-ui');
