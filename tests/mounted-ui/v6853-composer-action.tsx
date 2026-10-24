// v6.8.5.3 Gate E reissue (Package C) — the Universal Composer's one context-aware primary action, truthful route outcomes
// and the anchored Destinations popup. Production LabComposer + useLabComposer + sessionStartAction (the conversation's
// own Start relayed by the host). The host's route outcomes (committed / already / refused) are proven through the real
// TaiAppHost in v6853-d2-navigation.tsx; the real composer microphone starting a real local session is exercised by the
// Test Lab mounts in tai-vision-evidence / tai-model-cards / tai-tuning-workspace. No pixels or Mac layout claimed.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { LabComposer } from '../../src/components/LabComposer';
import { useLabComposer, type ComposerNavOutcome } from '../../src/utils/testLab/useLabComposer';
import { subscribeTestLabEvents } from '../../src/utils/testLab/events';
import { clearTaiStartAction, publishTaiStartAction, type TaiStartActionState } from '../../src/utils/tai/sessionStartAction';
import { provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

const g = globalThis as unknown as { innerWidth: number; innerHeight: number };
g.innerWidth = 1440; g.innerHeight = 900;
const settle = async (ms = 30) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const props = (el: Element) => (el as unknown as Record<string, Record<string, (e?: unknown) => void>>)[Object.keys(el).find(k => k.startsWith('__reactProps'))!];
const type = async (el: Element, text: string) => { await act(async () => props(el.querySelector('#tl-command')!).onChange!({ target: { value: text } })); await settle(); };
const action = (el: Element) => el.querySelector('[data-composer-primary]')?.getAttribute('data-composer-action') ?? null;
const BASE: TaiStartActionState = { startable: false, voice: false, canStart: false, blocker: '', needsApproval: false, live: false, liveMode: null, busy: false, label: '' };

let outcome: ComposerNavOutcome | 'throw' = 'committed', navigations = 0;
function Harness({ presentation }: { presentation: 'full' | 'mini' }) {
  const m = useLabComposer({ active: true, onNavigate: async () => { navigations++; if (outcome === 'throw') throw new Error('Command changed. Preview it again.'); return outcome; }, onSay: async () => {} });
  return <LabComposer m={m} quick presentation={presentation} conversationHint="Enter sends this to TAI" />;
}

for (const presentation of ['full', 'mini'] as const) {
  await provesAsync({ claim: undefined as never, id: `v6853.ec.one_primary_action_${presentation}`, evidence: ['production-mount', 'production-behavior'], sourceRef: 'LabComposer primary slot ← useLabComposer + sessionStartAction (TaiConversation start/stop relayed by TaiAppHost)' }, async () => {
    const el = document.createElement('div'); document.body.append(el);
    const root = createRoot(el);
    let starts = 0, stops = 0;
    const own = { start: () => { starts++; }, stop: () => { stops++; } };
    try {
      await act(async () => root.render(<Harness presentation={presentation} />)); await settle(60);
      // Notes only: nothing to start, no misleading action.
      publishTaiStartAction({ ...BASE }, own); await settle();
      assert.equal(action(el), null, 'empty + Notes only → no action');
      // A voice transport selected and ready → microphone (the conversation's own Start).
      publishTaiStartAction({ ...BASE, startable: true, voice: true, canStart: true, label: 'Qwen + Apple voice' }, own); await settle();
      let mic = el.querySelector('[data-composer-primary]') as HTMLButtonElement;
      assert.equal(action(el), 'start'); assert.ok(mic.querySelector('svg'), 'a microphone glyph'); assert.equal(mic.getAttribute('aria-label'), 'Start Qwen + Apple voice');
      assert.equal(el.querySelectorAll('[data-composer-primary]').length, 1, 'one action slot'); assert.equal(el.querySelectorAll('.taui-composer-bar').length, 1, 'one row; nothing stacked');
      await act(async () => mic.click()); assert.equal(starts, 1, 'invokes exactly the published Start');
      // A text-only transport is never shown as a microphone.
      publishTaiStartAction({ ...BASE, startable: true, voice: false, canStart: true, label: 'Local Qwen · text only' }, own); await settle();
      mic = el.querySelector('[data-composer-primary]') as HTMLButtonElement;
      assert.equal(mic.querySelector('svg'), null); assert.match(mic.getAttribute('aria-label')!, /text only/);
      // Approval needed (paid / Google): the mic explains and reveals the existing consent, never starts or spends.
      const consent = document.createElement('div'); consent.setAttribute('data-tai-disclosure', 'xai-realtime');
      const box = document.createElement('input'); box.type = 'checkbox'; box.setAttribute('data-tai-consent', ''); consent.append(box); document.body.append(consent);
      let focused = 0; box.focus = () => { focused++; };   // the test DOM does not track focus; count the call
      publishTaiStartAction({ ...BASE, startable: true, voice: true, canStart: false, needsApproval: true, blocker: 'Approve the selected provider session above to enable Start.', label: 'Grok voice' }, own); await settle();
      mic = el.querySelector('[data-composer-primary]') as HTMLButtonElement;
      assert.equal(mic.getAttribute('aria-disabled'), 'true'); assert.equal(mic.disabled, false, 'still clickable so it can explain');
      await act(async () => mic.click()); await settle();
      assert.equal(starts, 1, 'no start without approval'); assert.match(el.querySelector('[data-composer-start-note]')!.textContent!, /Approve the selected provider session/);
      assert.equal(focused, 1, 'the existing approval control is brought forward'); assert.ok(!box.checked, 'never ticked for the owner');
      consent.remove();
      // Starting: an in-slot busy state; no duplicate start.
      publishTaiStartAction({ ...BASE, startable: true, voice: true, canStart: false, busy: true, blocker: 'Working…' }, own); await settle();
      assert.equal(action(el), 'busy'); assert.equal((el.querySelector('[data-composer-primary]') as HTMLButtonElement).disabled, true);
      // Live voice session: Stop, never a second Start.
      publishTaiStartAction({ ...BASE, live: true, liveMode: 'qwen-apple', voice: true }, own); await settle();
      assert.equal(action(el), 'stop'); assert.equal(el.querySelector('[data-composer-session="start"]'), null);
      await act(async () => (el.querySelector('[data-composer-primary]') as HTMLButtonElement).click()); assert.equal(stops, 1);
      // Plain text → ↑ (send) even while live; resolved destination → ↗; unfinished "/" → nothing executable.
      await type(el, 'hello TAI');
      assert.equal(action(el), 'send'); assert.equal(el.querySelector('[data-composer-primary]')!.textContent, '↑');
      await type(el, '/hub');
      assert.equal(action(el), 'navigate', 'a plain destination is executable at once (no wait for names)'); assert.equal(el.querySelector('[data-composer-primary]')!.textContent, '↗');
      await type(el, '/hu');
      assert.equal(action(el), null, 'no misleading arrow for an unfinished command');
      await type(el, '/nowhere-at-all');
      assert.equal(action(el), null); assert.ok(el.querySelector('[data-composer-slash-note]'), 'the command explains itself in the status line');
    } finally { clearTaiStartAction(); await act(async () => root.unmount()); el.remove(); }
  });
}

await provesAsync({ claim: undefined as never, id: 'v6853.ec.route_outcome_is_truthful', evidence: ['production-mount', 'production-behavior'], sourceRef: 'useLabComposer.navigate ← onNavigate outcome (TaiAppHost.navigateAsked: committed | already | failed)' }, async () => {
  const el = document.createElement('div'); document.body.append(el);
  const root = createRoot(el);
  const opened: string[] = []; const off = subscribeTestLabEvents(({ event: e }) => { if (e.type === 'composer.route-opened') opened.push(e.destination); });
  const enter = async () => { await act(async () => props(el.querySelector('#tl-command')!).onKeyDown!({ key: 'Enter', preventDefault() {} })); await settle(); };
  const status = () => el.querySelector('.taui-composer-status')!.textContent!;
  try {
    await act(async () => root.render(<Harness presentation="full" />)); await settle(60);
    outcome = 'failed'; await type(el, '/gallery'); await enter();
    assert.equal(navigations, 1); assert.match(status(), /Couldn't open .*still where you were/); assert.doesNotMatch(status(), /Destination opened/);
    assert.deepEqual(opened, [], 'no handoff reaction for a route that did not commit');
    assert.equal((el.querySelector('#tl-command') as HTMLTextAreaElement).value, '/gallery', 'the command stays for another try');
    outcome = 'already'; await type(el, '/gallery'); await enter();
    assert.match(status(), /^Already in /); assert.deepEqual(opened, []);
    outcome = 'throw'; await type(el, '/gallery'); await enter();
    assert.match(status(), /Command changed\. Preview it again\./);
    outcome = 'committed'; await type(el, '/gallery'); await enter();
    assert.match(status(), /Destination opened/); assert.deepEqual(opened, ['gallery'], 'the reaction follows the real commit');
    // Click on ↗ does the same as Enter.
    await type(el, '/hub'); await act(async () => (el.querySelector('[data-composer-primary]') as HTMLButtonElement).click()); await settle();
    assert.deepEqual(opened, ['gallery', 'hub']); assert.equal(navigations, 5);
  } finally { off(); await act(async () => root.unmount()); el.remove(); }
});

await provesAsync({ claim: undefined as never, id: 'v6853.ec.destinations_popup_anchored', evidence: ['production-mount', 'production-behavior'], sourceRef: 'LabComposer Destinations: measured content height → taiComposerMenuRect at the composer opening; Escape returns focus' }, async () => {
  const el = document.createElement('div'); document.body.append(el);
  const root = createRoot(el);
  const proto = Object.getPrototypeOf(document.createElement('div'));
  const realRect = proto.getBoundingClientRect, realScroll = Object.getOwnPropertyDescriptor(proto, 'scrollHeight');
  // The composer opening sits at y 700–760; the Destinations pill inside it; the popup's own content is 120 px tall.
  proto.getBoundingClientRect = function (this: Element) {
    if (this.matches?.('[data-composer-destinations]')) return { left: 500, top: 728, bottom: 756, right: 590, width: 90, height: 28, x: 500, y: 728, toJSON() {} };
    if (this.matches?.('.tai-void, [data-tai-composer]')) return { left: 420, top: 700, bottom: 760, right: 1020, width: 600, height: 60, x: 420, y: 700, toJSON() {} };
    return { left: 0, top: 0, bottom: 0, right: 0, width: 0, height: 0, x: 0, y: 0, toJSON() {} };
  };
  Object.defineProperty(proto, 'scrollHeight', { configurable: true, get(this: Element) { return this.matches?.('[data-composer-destination-popup]') ? 120 : 0; } });
  try {
    await act(async () => root.render(<Harness presentation="full" />)); await settle(60);
    const pill = el.querySelector('[data-composer-destinations]') as HTMLButtonElement;
    let pillFocus = 0; pill.focus = () => { pillFocus++; };
    await act(async () => pill.click()); await settle();
    const pop = document.querySelector('[data-composer-destination-popup]') as HTMLElement;
    assert.ok(pop); assert.equal(pop.style.position, 'fixed');
    const top = parseFloat(pop.style.top), h = parseFloat(pop.style.maxHeight);
    assert.equal(h, 120, 'sized to its content, not a fixed 260 px'); assert.equal(top + h, 700 - 6, 'its bottom edge sits on the composer opening (6 px gap), not floating above it');
    assert.equal(parseFloat(pop.style.left), 500, 'aligned with its trigger');
    await act(async () => props(pop).onKeyDown!({ key: 'Escape', stopPropagation() {} })); await settle();
    assert.ok(!document.querySelector('[data-composer-destination-popup]'), 'Escape closes it'); assert.equal(pillFocus, 1, 'Escape returns focus to the pill');
  } finally {
    proto.getBoundingClientRect = realRect; if (realScroll) Object.defineProperty(proto, 'scrollHeight', realScroll); else delete proto.scrollHeight;
    await act(async () => root.unmount()); el.remove();
  }
});

provesStatic({ claim: undefined as never, id: 'v6853.ec.one_start_authority', sourceRef: 'TaiConversation start → onStartAction; TaiAppHost composerNavigate = navigateAsked; components/tai imports' }, () => {
  const conv = readFileSync('src/components/tai/TaiConversation.tsx', 'utf8'), host = readFileSync('src/components/TaiAppHost.tsx', 'utf8'), comp = readFileSync('src/components/LabComposer.tsx', 'utf8');
  assert.match(conv, /ownStart\.current = \{ start, stop: p\.onStop \}/, 'the composer relays the conversation\'s own start (same consent/readiness checks)');
  assert.match(host, /onStartAction: publishTaiStartAction, composerMounted: composersMounted > 0/);
  assert.match(host, /const composerNavigate = useCallback\(\(plan: NavigationPlan\) => navigateAsked\(plan\), \[navigateAsked\]\)/, 'the route outcome reaches the composer');
  assert.doesNotMatch(comp, /controller|startSession|onStart\(/, 'the composer holds no session authority of its own');
});

finishEvidenceSuite('v6.8.5.3 Gate E reissue C — one composer primary action (mic / ↑ / ↗ / stop / busy), truthful route outcomes, anchored Destinations popup (production modules; no pixels or Mac claim)');
