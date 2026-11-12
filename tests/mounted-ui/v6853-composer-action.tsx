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
      assert.equal(action(el), null, 'Stop has its own stable slot; no empty send action'); assert.equal(el.querySelector('[data-composer-session="start"]'), null);
      await act(async () => (el.querySelector('[data-composer-session="stop"]') as HTMLButtonElement).click()); assert.equal(stops, 1);
      // v6.8.7.1.3 (Ty): a session started by typing has its microphone off. The empty primary slot (unused while live)
      // offers the same microphone, "Talk instead", which switches this session to voice. No new button: one slot, one row.
      let voiceOns = 0;
      publishTaiStartAction({ ...BASE, live: true, liveMode: 'qwen-apple', voice: true, voiceOff: true }, { ...own, voice: () => { voiceOns++; } }); await settle();
      const talk = el.querySelector('[data-composer-primary]') as HTMLButtonElement;
      assert.equal(action(el), 'voice'); assert.ok(talk.querySelector('svg'), 'the microphone glyph'); assert.match(talk.getAttribute('aria-label')!, /^Talk instead/);
      assert.equal(el.querySelectorAll('[data-composer-primary]').length, 1); assert.equal(el.querySelectorAll('.taui-composer-bar').length, 1);
      assert.ok(el.querySelector('[data-composer-session="stop"]'), 'End session stays where it was');
      await act(async () => talk.click()); assert.equal(voiceOns, 1, 'invokes exactly the conversation\'s own switch to voice'); assert.equal(starts, 1, 'never a second Start');
      publishTaiStartAction({ ...BASE, live: true, liveMode: 'qwen-apple', voice: true, voiceOff: false }, own); await settle();
      assert.equal(action(el), null, 'microphone on: the slot is empty again');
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

await provesAsync({ claim: undefined as never, id: 'v6854.c.slash_discovery_replaces_popup', evidence: ['production-mount', 'production-behavior'], sourceRef: 'LabComposer "/" typed first → canonical registry suggestions (v6.8.6.6: never on focus); selection fills draft, Escape preserves it' }, async () => {
  const el = document.createElement('div'); document.body.append(el); const root = createRoot(el);
  try {
    await act(async () => root.render(<Harness presentation="full" />)); await settle(60);
    const input = el.querySelector('#tl-command') as HTMLTextAreaElement;
    assert.equal(el.querySelector('[data-composer-destinations]'), null);
    const before = navigations;
    // v6.8.6.6 Gate 5a (owner): focusing or clicking the empty field opens nothing; typing "/" first opens discovery.
    assert.equal(props(input).onFocus, undefined, 'no focus opener'); assert.equal(el.querySelector('[role=listbox]'), null);
    await type(el, '/');
    const options = [...el.querySelectorAll('[role=option]')];
    assert.ok(options.some(o => o.textContent?.includes('/gallery')));
    assert.match(el.querySelector('.tl-route-help')!.textContent!, /draft stays unsent/);
    await act(async () => (options.find(o => o.textContent?.includes('/gallery')) as HTMLButtonElement).click()); await settle();
    assert.equal(input.value, '/gallery'); assert.equal(navigations,before,'mouse choice only fills an unsent route');
    await act(async () => props(input).onKeyDown!({key:'Escape',preventDefault(){}})); await settle();
    assert.equal(el.querySelector('[role=listbox]'),null); assert.equal(input.value,'/gallery','Escape keeps the draft');
    await act(async()=>props(input).onKeyDown!({key:'ArrowDown',preventDefault(){}})); await settle();
    assert.ok(el.querySelector('[role=listbox]'),'ArrowDown reopens suggestions without losing focus or draft');
    await type(el,'');
    let prevented=false;
    await act(async()=>props(input).onKeyDown!({key:'Tab',preventDefault(){prevented=true;}})); await settle();
    assert.equal(prevented,false,'Tab can reach Stop/other controls from empty discovery');
    assert.equal(el.querySelector('[role=listbox]'),null);
    await type(el,'/');
    await act(async()=>props(input).onKeyDown!({key:'ArrowDown',preventDefault(){}})); await settle();
    const selected = el.querySelector('[role=option][aria-selected=true] code')!.textContent;
    await act(async()=>props(input).onKeyDown!({key:'Enter',preventDefault(){}})); await settle();
    assert.equal(input.value,selected,'keyboard selection matches the highlighted choice'); assert.equal(navigations,before);
  } finally { await act(async()=>root.unmount()); el.remove(); }
});

provesStatic({ claim: undefined as never, id: 'v6853.ec.one_start_authority', sourceRef: 'TaiConversation start → onStartAction; TaiAppHost composerNavigate = navigateAsked; components/tai imports' }, () => {
  const conv = readFileSync('src/components/tai/TaiConversation.tsx', 'utf8'), host = readFileSync('src/components/TaiAppHost.tsx', 'utf8'), comp = readFileSync('src/components/LabComposer.tsx', 'utf8');
  // v6.8.7.1.3: the conversation also relays its own switch to voice (p.onVoiceOn), held by the host like start and stop.
  assert.match(conv, /ownStart\.current = \{ start, stop: p\.onStop(?:, voice: p\.onVoiceOn)? \}/, 'the composer relays the conversation\'s own start (same consent/readiness checks)');
  assert.match(host, /onStartAction: publishTaiStartAction, composerMounted: composersMounted > 0/);
  assert.match(host, /const composerNavigate = useCallback\(\(plan: NavigationPlan\) => navigateAsked\(plan\), \[navigateAsked\]\)/, 'the route outcome reaches the composer');
  assert.doesNotMatch(comp, /controller|startSession|onStart\(/, 'the composer holds no session authority of its own');
});

finishEvidenceSuite('v6.8.5.3 Gate E reissue C — one composer primary action (mic / ↑ / ↗ / stop / busy), truthful route outcomes, anchored Destinations popup (production modules; no pixels or Mac claim)');
