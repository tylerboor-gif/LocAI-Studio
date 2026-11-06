// v6.8.5 M9 — Test Lab → Ambient · always on, mounted: arming takes the owner's wake phrases and minutes; armed, it
// says what is heard and what is dropped and offers Disarm; why it ended is shown; Always on switches the background
// layer and warms the brain; due reminders appear and are raised once. One read when shown, none after (no polling).
// The background routes are a recorded stub here (the real routes: tests/live-session/tai-ambient.ts). $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import TestRenderer, { act } from 'react-test-renderer';
import { TaiAlwaysOnPanel, AmbientListeningSetting } from '../../src/components/TaiAlwaysOnPanel';
import { setBackgroundTransportForTests, type BackgroundStatus, type TaiReminder } from '../../src/utils/tai/ambient/background';
import { armAmbient, getAmbient, noteAmbientEnded, resetAmbientForTests, type AmbientState } from '../../src/utils/tai/ambient/ambient';
import { useAmbientLifecycle } from '../../src/utils/tai/ambient/useAmbientLifecycle';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const text = (n: TestRenderer.ReactTestInstance | string): string => typeof n === 'string' ? n : n.children.map(text).join('');
/** An event made by the test DOM (linkedom refuses Node's own Event). */
const domEvent = (type: string) => { const e = (document as unknown as { createEvent: (k: string) => Event & { initEvent: (t: string, b: boolean, c: boolean) => void } }).createEvent('Event'); e.initEvent(type, false, false); return e; };
const settle = (ms = 30) => act(async () => { await new Promise(r => setTimeout(r, ms)); });

let status: BackgroundStatus = { alwaysOn: false, leadMinutes: 10, watch: 'off', reason: 'Always on is off.', nextReadAt: null, pending: 0, upcoming: 0 };
let reminders: TaiReminder[] = [{ id: 'r1', title: 'Mix review', start: new Date(Date.now() + 9 * 60000).toISOString(), location: 'Room B', dueAt: Date.now() - 1000, raised: false }];
const calls: Array<{ path: string; body?: unknown }> = [];
setBackgroundTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
  const path = String(input).replace('/launcher/tai/background/', ''), body = init?.body ? JSON.parse(String(init.body)) : undefined;
  calls.push({ path, body });
  const json = (x: unknown) => new Response(JSON.stringify(x), { headers: { 'Content-Type': 'application/json' } });
  if (path === 'status') return json(status);
  if (path === 'reminders') return json({ reminders });
  if (path === 'always-on') { status = { ...status, alwaysOn: body.enabled, watch: body.enabled ? 'watching' : 'off', reason: body.enabled ? 'Reading your next 24 hours every 10 minutes; reminders 10 minutes before.' : 'Always on is off.' }; return json(status); }
  if (path === 'raised') { reminders = reminders.filter(r => r.id !== body.id); return json({ ok: true }); }
  return new Response('{}', { status: 404 });
}) as typeof fetch);

try {
  await provesAsync({ claim: ['v685.ambient_listening', 'v685.always_on_background'], id: 'v685.m9.always_on_panel_mounted', evidence: ['production-mount', 'production-behavior'], sourceRef: 'TaiAlwaysOnPanel → onArm/onDisarm/onWarm props; ambient/background client → /tai/background/* (recorded stub)' }, async () => {
    const armed: Array<{ wakePhrases: string[]; minutes: number }> = []; let disarmed = 0, warmed = 0;
    const off: AmbientState = { armed: false, wakePhrases: ['Hey TAI', 'TAI'], until: null, endedBy: null };
    const props = (ambient: AmbientState, canArm = true) => ({ ambient, modeLabel: 'Qwen + Apple Intelligence', canArm, onArm: (o: { wakePhrases: string[]; minutes: number }) => armed.push(o), onDisarm: () => { disarmed++; }, onWarm: () => { warmed++; } });
    // v6.8.6.3 Gate S round 2 (CORR-07, rewrite R-08): Ambient listening moved into TAI's settings as a CapabilitySwitch card
    // (AmbientListeningSetting); Background presence stays in this panel. The same assertions, on the component that now
    // owns each control.
    const Both = ({ ambient, canArm = true }: { ambient: AmbientState; canArm?: boolean }) => { const p = props(ambient, canArm); return <><AmbientListeningSetting {...p} /><TaiAlwaysOnPanel onWarm={p.onWarm} /></>; };
    let r!: TestRenderer.ReactTestRenderer;
    // Never switched on in this browser: nothing is read on render (Test Lab renders without launcher calls).
    await act(async () => { r = TestRenderer.create(<Both ambient={off} />); }); await settle();
    assert.equal(calls.length, 0, 'no read on render');
    assert.match(text(r.root), /Click Refresh to read the background layer/);
    await act(async () => { r.unmount(); });
    // Switched on before: one read when shown, and the due reminder appears.
    localStorage.setItem('locai.tai.alwaysOn', '1');
    await act(async () => { r = TestRenderer.create(<Both ambient={off} />); }); await settle();
    assert.deepEqual(calls.map(c => c.path).sort(), ['reminders', 'status'], 'one read when shown');
    // Disarmed: explains itself and the arming controls.
    assert.match(text(r.root), /Call TAI by name while you work\. Uses Qwen \+ Apple Intelligence/);
    assert.match(text(r.root), /You switch it on each time; it turns off after its time, when you leave Test Lab, at the end of the day and when LocAI closes\./);
    const input = (label: string) => r.root.findAll(n => n.type === 'input' && n.props['aria-label'] === label)[0];
    await act(async () => { input('Wake phrases').props.onChange({ target: { value: 'Hey TAI, Computer ,  ' } }); input('Ambient minutes').props.onChange({ target: { value: '999' } }); });
    // v6.8.5.3 Gate E: ambient listening is a switch in the same style as background presence (on = arm, off = disarm).
    const arm = () => r.root.findAll(n => n.type === 'button' && n.props.role === 'switch' && String(n.props['aria-label']).startsWith('Ambient listening'))[0];
    const flip = async () => { await act(async () => { arm().props.onClick(); }); };
    assert.equal(arm().props.role, 'switch'); assert.equal(arm().props['aria-checked'], false);
    await flip();
    assert.deepEqual(armed, [{ wakePhrases: ['Hey TAI', 'Computer'], minutes: 240 }], 'phrases trimmed; minutes capped at 240');
    // Gate D: "Hey Ty" is the owner's explicit, remembered choice (off by default); "Ty" alone is always dropped.
    const heyTy = () => r.root.findAll(n => n.type === 'input' && n.props['aria-label'] === 'Also wake on Hey Ty')[0];
    assert.equal(heyTy().props.checked, false, 'off by default');
    assert.match(text(r.root), /anyone saying “Hey Ty” to you also wakes TAI. “Ty” on its own never does/);
    await act(async () => { heyTy().props.onChange({ target: { checked: true } }); input('Wake phrases').props.onChange({ target: { value: 'Hey TAI, Ty' } }); });
    await flip();
    assert.deepEqual(armed.at(-1)!.wakePhrases, ['Hey TAI', 'Hey Ty']);
    assert.equal(localStorage.getItem('locai.tai.ambientHeyTy'), '1', 'remembered in this browser');
    await act(async () => { heyTy().props.onChange({ target: { checked: false } }); });
    assert.equal(localStorage.getItem('locai.tai.ambientHeyTy'), null);
    // Not armable while a live session runs or a non-local option is chosen.
    await act(async () => { r.update(<Both ambient={off} canArm={false} />); });
    assert.equal(arm().props.disabled, true); assert.match(text(r.root), /stop any live session first/);
    // Armed: says what is heard and what is dropped; Disarm.
    const until = Date.now() + 30 * 60000;
    await act(async () => { r.update(<Both ambient={{ armed: true, wakePhrases: ['Hey TAI'], until, endedBy: null }} />); });
    assert.equal(r.root.findAll(n => n.props['data-ambient'])[0].props['data-ambient'], 'armed');
    assert.match(text(r.root), /TAI answers only when you start with “Hey TAI”\./); assert.match(String(arm().props['aria-label']), /Anything else is dropped inside LocAI Voice: never sent, stored or recorded\./);
    assert.equal(arm().props['aria-checked'], true, 'the switch shows it armed');
    await flip();
    assert.equal(disarmed, 1, 'switching it off disarms');
    // Why it ended.
    await act(async () => { r.update(<Both ambient={{ ...off, endedBy: 'test-lab-hidden' }} />); });
    assert.match(text(r.root), /Ambient listening ended: Test Lab was hidden\./);
    // Due reminder: shown, raised once.
    assert.match(text(r.root.findAll(n => n.props['data-tai-reminder'] === 'r1')[0]), /TAI: “Mix review” starts at .* \(Room B\)\./);
    await act(async () => { r.root.findAll(n => n.type === 'button' && text(n) === 'Got it')[0].props.onClick(); }); await settle();
    assert.deepEqual(calls.find(c => c.path === 'raised')?.body, { id: 'r1' });
    assert.equal(r.root.findAll(n => n.props['data-tai-reminder']).length, 0);
    // Background presence (shown as "Always on" before v6.8.5.3): switches the layer and warms the brain; it does not listen.
    const sw = () => r.root.findAll(n => n.type === 'input' && n.props['aria-label'] === 'Background presence')[0];
    assert.match(text(r.root), /Background presence.*Does not listen: ambient listening is in TAI's settings, under Apple Cloud\./);
    assert.equal(r.root.findAll(n => n.type === 'input' && n.props['aria-label'] === 'Always on').length, 0, 'no "Always on" label to confuse with listening');
    assert.equal(sw().props.checked, false);
    await act(async () => { sw().props.onChange({ target: { checked: true } }); }); await settle();
    assert.equal(sw().props.checked, true); assert.equal(warmed, 1);
    assert.equal(r.root.findAll(n => n.props['data-background'])[0].props['data-background'], 'watching');
    assert.equal(localStorage.getItem('locai.tai.alwaysOn'), '1');
    await act(async () => { sw().props.onChange({ target: { checked: false } }); }); await settle();
    assert.equal(sw().props.checked, false); assert.equal(warmed, 1, 'switching off does not warm');
    assert.equal(localStorage.getItem('locai.tai.alwaysOn'), null, 'off: Test Lab reads nothing on render again');
    const reads = calls.length; await settle(200);
    assert.equal(calls.length, reads, 'no polling');
    await act(async () => r.unmount());
  });

  await provesAsync({ claim: ['v685.ambient_listening'], id: 'v685.m9.test_lab_ambient_lifecycle', evidence: ['production-mount', 'production-behavior'], sourceRef: 'useAmbientLifecycle (TestLab): Test Lab hidden / tab hidden / session ended / launcher ended → disarm (+ stop the ambient session); later live sessions untouched' }, async () => {
    const ledger: string[] = [];
    setNativeTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input); ledger.push(`${path.split('/').pop()}:${init?.body ? JSON.parse(String(init.body)).capability : ''}`);
      return new Response(JSON.stringify({ ok: true, expiresAt: Date.now() + 30 * 60000 }), { headers: { 'Content-Type': 'application/json' } });
    }) as typeof fetch);
    let state = 'listening'; const stops: string[] = [];
    function Host({ active, sessionState }: { active: boolean; sessionState: string }) {
      const { ambient } = useAmbientLifecycle({ active, sessionState, liveState: () => state, stopSession: async (reason: string) => { stops.push(reason); state = 'stopped'; } });
      return <i data-armed={String(ambient.armed)} data-ended={ambient.endedBy ?? ''} />;
    }
    const doc = document as unknown as { hidden: boolean; dispatchEvent: (e: Event) => boolean };
    const setHidden = (v: boolean) => Object.defineProperty(document, 'hidden', { value: v, configurable: true });
    let r!: TestRenderer.ReactTestRenderer;
    const arm = async () => { await act(async () => { await armAmbient({ minutes: 30 }); }); state = 'listening'; stops.length = 0; };
    await act(async () => { r = TestRenderer.create(<Host active sessionState="listening" />); });
    const view = () => r.root.findByType('i').props;
    // Leaving Test Lab.
    await arm(); assert.equal(view()['data-armed'], 'true');
    await act(async () => { r.update(<Host active={false} sessionState="listening" />); }); await settle();
    assert.equal(getAmbient().endedBy, 'test-lab-hidden'); assert.deepEqual(stops, ['ambient listening ended']);
    assert.ok(ledger.includes('disarm:ambient-listening'), 'the launcher\'s consent is disarmed too');
    // The browser tab hidden.
    await act(async () => { r.update(<Host active sessionState="listening" />); });
    resetAmbientForTests(); await arm();
    setHidden(true); await act(async () => { doc.dispatchEvent(domEvent('visibilitychange')); }); await settle(); setHidden(false);
    assert.equal(getAmbient().armed, false); assert.equal(getAmbient().endedBy, 'test-lab-hidden'); assert.equal(stops.length, 1);
    // The session ended by itself: disarm only.
    resetAmbientForTests(); await arm();
    state = 'stopped'; await act(async () => { r.update(<Host active sessionState="stopped" />); }); await settle();
    assert.equal(getAmbient().endedBy, 'session-ended'); assert.equal(stops.length, 0, 'nothing more to stop');
    // The launcher ended it (timeout): the ambient session stops once.
    await act(async () => { r.update(<Host active sessionState="listening" />); });
    resetAmbientForTests(); await arm();
    await act(async () => { noteAmbientEnded('timeout'); }); await settle();
    assert.equal(view()['data-ended'], 'timeout'); assert.deepEqual(stops, ['ambient listening ended']);
    // A live session started afterwards is never stopped by that earlier ending.
    state = 'listening'; stops.length = 0;
    await act(async () => { r.update(<Host active sessionState="connecting" />); }); await act(async () => { r.update(<Host active sessionState="listening" />); }); await settle();
    assert.equal(stops.length, 0, 'the later live session keeps running');
    await act(async () => r.unmount());
  });
} finally { setBackgroundTransportForTests(null); setNativeTransportForTests(null); resetAmbientForTests(); }

finishEvidenceSuite('v6.8.5 M9 Test Lab ambient and Always on panel, mounted');
