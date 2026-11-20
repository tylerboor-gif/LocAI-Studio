// v6.8.5 M9 — ambient listening's setting, mounted: arming takes the owner's wake phrases and minutes; armed, it says what
// is heard and what is dropped and offers Disarm; why it ended is shown. $0.
// v6.8.6.5 Gate 1b (rewritten, not deleted: it also covers ambient listening): Background presence is removed. Its switch,
// reminders and launcher reads are gone; an owner who had it on sees one notice naming calendar triggers, once, and no
// trigger is created for him. The retired route is a recorded stub here (the real route: tests/live-session/tai-ambient.ts).
import '../support/setup';
import { strict as assert } from 'node:assert';
import TestRenderer, { act } from 'react-test-renderer';
import { BackgroundPresenceRetiredNotice, AmbientListeningSetting } from '../../src/components/TaiAlwaysOnPanel';
import { setBackgroundRetiredTransportForTests, launcherSaysBackgroundPresenceWasOn } from '../../src/utils/tai/ambient/backgroundRetired';
import { armAmbient, getAmbient, noteAmbientEnded, resetAmbientForTests, type AmbientState } from '../../src/utils/tai/ambient/ambient';
import { useAmbientLifecycle } from '../../src/utils/tai/ambient/useAmbientLifecycle';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const text = (n: TestRenderer.ReactTestInstance | string): string => typeof n === 'string' ? n : n.children.map(text).join('');
/** An event made by the test DOM (linkedom refuses Node's own Event). */
const domEvent = (type: string) => { const e = (document as unknown as { createEvent: (k: string) => Event & { initEvent: (t: string, b: boolean, c: boolean) => void } }).createEvent('Event'); e.initEvent(type, false, false); return e; };
const settle = (ms = 30) => act(async () => { await new Promise(r => setTimeout(r, ms)); });

let wasOn = false;
const calls: Array<{ path: string; method: string }> = [];
setBackgroundRetiredTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
  calls.push({ path: String(input), method: init?.method ?? 'GET' });
  if (String(input) === '/launcher/tai/retired/background-presence') return new Response(JSON.stringify({ wasOn }), { headers: { 'Content-Type': 'application/json' } });
  return new Response('{}', { status: 404 });
}) as typeof fetch);

try {
  await provesAsync({ claim: ['v685.ambient_listening'], id: 'v685.m9.always_on_panel_mounted', evidence: ['production-mount', 'production-behavior'], sourceRef: 'TaiAlwaysOnPanel.AmbientListeningSetting → onArm/onDisarm props' }, async () => {
    const armed: Array<{ wakePhrases: string[]; minutes: number }> = []; let disarmed = 0;
    const off: AmbientState = { armed: false, wakePhrases: ['Hey TAI', 'TAI'], until: null, endedBy: null };
    const props = (ambient: AmbientState, canArm = true) => ({ ambient, modeLabel: 'Qwen + Apple Intelligence', canArm, onArm: (o: { wakePhrases: string[]; minutes: number }) => armed.push(o), onDisarm: () => { disarmed++; } });
    // v6.8.6.3 Gate S round 2 (CORR-07, rewrite R-08): Ambient listening moved into TAI's settings as a CapabilitySwitch card
    // (AmbientListeningSetting). v6.8.6.5 Gate 1b: Background presence is gone; the same ambient assertions stand.
    const Both = ({ ambient, canArm = true }: { ambient: AmbientState; canArm?: boolean }) => <AmbientListeningSetting {...props(ambient, canArm)} />;
    let r!: TestRenderer.ReactTestRenderer;
    await act(async () => { r = TestRenderer.create(<Both ambient={off} />); }); await settle();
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
    // v6.8.8 Gate C: the switch is the shared Toggle (it was a raw checkbox): the same remembered choice.
    const heyTy = () => r.root.findAll(n => n.type === 'button' && n.props.role === 'switch' && n.props['aria-label'] === 'Also wake on Hey Ty')[0];
    assert.equal(heyTy().props['aria-checked'], false, 'off by default');
    assert.match(text(r.root), /anyone saying “Hey Ty” to you also wakes TAI. “Ty” on its own never does/);
    await act(async () => { heyTy().props.onClick(); input('Wake phrases').props.onChange({ target: { value: 'Hey TAI, Ty' } }); });
    await flip();
    assert.deepEqual(armed.at(-1)!.wakePhrases, ['Hey TAI', 'Hey Ty']);
    assert.equal(localStorage.getItem('locai.tai.ambientHeyTy'), '1', 'remembered in this browser');
    await act(async () => { heyTy().props.onClick(); });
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
    assert.equal(calls.length, 0, 'the ambient setting reads nothing from the launcher');
    await act(async () => r.unmount());
  });

  await provesAsync({ claim: ['v6865.background_presence_retired'], id: 'v6865.g1b.background_presence_retired_notice', evidence: ['production-mount', 'production-behavior'], sourceRef: 'TaiAlwaysOnPanel.BackgroundPresenceRetiredNotice → backgroundRetired client → /tai/retired/background-presence (recorded stub)' }, async () => {
    const notice = (r: TestRenderer.ReactTestRenderer) => r.root.findAll(n => n.props['data-tai-background-presence-retired'] !== undefined);
    let r!: TestRenderer.ReactTestRenderer;
    // Never on (this browser has no hint, the launcher says it was off): no notice; the launcher was asked once, read only.
    localStorage.clear(); calls.length = 0; wasOn = false;
    await act(async () => { r = TestRenderer.create(<BackgroundPresenceRetiredNotice />); }); await settle();
    assert.equal(notice(r).length, 0); assert.deepEqual(calls, [{ path: '/launcher/tai/retired/background-presence', method: 'GET' }]);
    await act(async () => r.unmount());
    // Another browser: no hint here, but the launcher's saved state says it was on: the notice shows, once per browser.
    localStorage.clear(); calls.length = 0; wasOn = true;
    await act(async () => { r = TestRenderer.create(<BackgroundPresenceRetiredNotice />); }); await settle();
    assert.equal(notice(r).length, 1, 'shown in a browser where the switch was never used');
    await act(async () => { r.root.findAll(n => n.type === 'button' && text(n) === 'Got it')[0].props.onClick(); }); await settle();
    assert.equal(notice(r).length, 0); await act(async () => r.unmount());
    calls.length = 0;
    await act(async () => { r = TestRenderer.create(<BackgroundPresenceRetiredNotice />); }); await settle();
    assert.equal(notice(r).length, 0, 'dismissed in this browser: gone, and no launcher read'); assert.equal(calls.length, 0);
    await act(async () => r.unmount());
    // The launcher cannot answer and there is no hint: nothing to show.
    localStorage.clear(); setBackgroundRetiredTransportForTests((async () => { throw new Error('launcher down'); }) as typeof fetch);
    await act(async () => { r = TestRenderer.create(<BackgroundPresenceRetiredNotice />); }); await settle();
    assert.equal(notice(r).length, 0); await act(async () => r.unmount());
    setBackgroundRetiredTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ path: String(input), method: init?.method ?? 'GET' });
      if (String(input) === '/launcher/tai/retired/background-presence') return new Response(JSON.stringify({ wasOn }), { headers: { 'Content-Type': 'application/json' } });
      return new Response('{}', { status: 404 });
    }) as typeof fetch);
    localStorage.clear(); calls.length = 0; wasOn = true;
    // On in this browser: the notice names calendar triggers and where to make one.
    localStorage.setItem('locai.tai.alwaysOn', '1');
    await act(async () => { r = TestRenderer.create(<BackgroundPresenceRetiredNotice />); }); await settle();
    assert.equal(notice(r).length, 1);
    assert.equal(text(notice(r)[0]).replace('Got it', ''), 'Background presence was replaced by calendar triggers. Create one under What TAI can do › Automations (for example, 10 minutes before each event).');
    assert.ok(calls.every(c => c.method === 'GET'), 'read only: no trigger is created and nothing is written');
    // Dismissed: gone, and not shown again.
    await act(async () => { r.root.findAll(n => n.type === 'button' && text(n) === 'Got it')[0].props.onClick(); }); await settle();
    assert.equal(notice(r).length, 0); await act(async () => r.unmount());
    await act(async () => { r = TestRenderer.create(<BackgroundPresenceRetiredNotice />); }); await settle();
    assert.equal(notice(r).length, 0, 'once only'); await act(async () => r.unmount());
    assert.equal(localStorage.getItem('locai.tai.alwaysOn'), null, 'dismissing clears the old hint');
    wasOn = true; assert.equal(await launcherSaysBackgroundPresenceWasOn(), true, 'the launcher\'s saved state, read on demand');
    assert.ok(calls.every(c => c.method === 'GET'));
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
} finally { setBackgroundRetiredTransportForTests(null); setNativeTransportForTests(null); resetAmbientForTests(); }

finishEvidenceSuite('v6.8.5 M9 ambient listening setting and the v6.8.6.5 Background presence notice, mounted');
