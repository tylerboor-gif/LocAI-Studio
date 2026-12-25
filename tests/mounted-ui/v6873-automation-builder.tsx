// v6.8.7.3 D4 — the automation builder, mounted for real: When, If and Do all shown at once and filled in any order (no
// steps), Save off until the automation is complete with ONE plain line saying what is missing, "Say" under Do with one
// text field, and a saved Say landing in the launcher's store through the same route as every automation (paused). Also:
// what a Say said shows in TAI Activity. The launcher's trigger store runs in-process; no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { createTriggers } from '../../scripts/tai-store/triggers.mjs';
import { setTriggersTransportForTests, saveTrigger, runTriggerNow, nextTriggerRun, postTriggerOutcome } from '../../src/utils/tai/triggers/client';
import { TaiTriggersPanel, TaiTriggerSaid } from '../../src/components/TaiTriggersPanel';
import { TaiSayingNow } from '../../src/components/TaiSayingNow';
import { sayAloud, resetSayForTests } from '../../src/utils/tai/triggers/sayAloud';
import { setStandingTransportForTests } from '../../src/utils/tai/standing/client';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node, HTMLInputElement: domWindow.HTMLInputElement });
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = () => new Promise(r => setTimeout(r, 20));
const click = async (el: Element | null | undefined) => { assert.ok(el, 'element to click'); await act(async () => { el!.dispatchEvent(new domWindow.Event('click', { bubbles: true })); await settle(); }); };
// This DOM has no `oninput`, so call the field's own change handler, as a keystroke would.
const typeInto = async (el: Element | null | undefined, text: string) => { assert.ok(el, 'field'); const k = Object.keys(el!).find(x => x.startsWith('__reactProps$'))!; await act(async () => { (el as any)[k].onChange({ target: { value: text } }); await settle(); }); };
Object.defineProperty(domWindow, 'confirm', { value: () => { throw new Error('the browser confirm() must not be used'); }, configurable: true });

let clock = new Date(2026, 10, 2, 9, 0).getTime();
const store = createTriggers({ dir: mkdtempSync(join(tmpdir(), 'locai-builder-test-')), now: () => clock, autoTick: false });
const saves: any[] = [];
setTriggersTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
  const u = new URL(String(input).replace('/launcher', 'http://launcher.invalid'));
  const body = init?.body ? JSON.parse(String(init.body)) : {};
  if (u.pathname.endsWith('/save')) saves.push(body);
  let code = 0, out: unknown = null;
  await store.handleLocal(u, { method: init?.method ?? 'GET' } as never, (c: number, b: unknown) => { code = c; out = b; }, async () => ({ body }));
  return new Response(JSON.stringify(out), { status: code || 404 });
}) as typeof fetch);

const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
await act(async () => { root.render(<TaiTriggersPanel />); await settle(); await settle(); });
const button = (label: string, scope: ParentNode = host) => [...scope.querySelectorAll('button')].find(b => b.textContent?.trim() === label);
const form = () => host.querySelector('[data-trigger-form]')!;
const missing = () => [...form().querySelectorAll('[data-trigger-missing]')];
const save = () => form().querySelector('[data-trigger-save]') as HTMLButtonElement;
const section = (s: string) => form().querySelector(`[data-trigger-section="${s}"]`)!;

await provesAsync({ ...C, id: 'v6873.d4.every_section_at_once_no_steps', sourceRef: 'TaiTriggersPanel AutomationEditor (When, If, Do; blocks)' }, async () => {
  await click(button('New automation'));
  assert.ok(form(), 'the builder opened');
  for (const s of ['when', 'if', 'do']) assert.ok(section(s), `${s} is shown`);
  assert.deepEqual(['when', 'if', 'do'].map(s => section(s).querySelector('.ui-surface-title')?.textContent), ['When', 'If', 'Do']);
  assert.equal(button('Continue', form()), undefined, 'no steps to walk through'); assert.equal(form().querySelector('[aria-current="step"]'), null);
  assert.equal(form().querySelector('input[type="checkbox"], select'), null, 'shared blocks only: no raw checkboxes or native menus');
  // "Say" sits under Do, chosen, with one text field
  const doOptions = [...section('do').querySelectorAll('[role="radio"]')].map(r => r.textContent);
  assert.deepEqual(doOptions, ['Say', 'Remind me', 'Use a capability', 'Prepare a brief']);
  assert.equal(section('do').querySelector('[role="radio"][aria-checked="true"]')?.textContent, 'Say');
  assert.equal(section('do').querySelectorAll('[data-trigger-say]').length, 1, 'one text field for Say');
});

await provesAsync({ ...C, id: 'v6873.d4.save_off_with_one_line_until_complete_any_order', sourceRef: 'AutomationEditor missingParts → one status line; Save disabled' }, async () => {
  assert.equal(save().disabled, true, 'nothing filled in: Save is off');
  assert.equal(missing().length, 1, 'one line'); assert.equal(missing()[0].textContent, 'To save, add the words TIA should say.');
  // Any order: If first (quiet time), then When (days), then Do (the words), then When again (time).
  await click(section('if').querySelector('[role="switch"][aria-label="Not during my quiet time"]'));
  assert.equal(section('if').querySelector('[role="switch"][aria-label="Not during my quiet time"]')?.getAttribute('aria-checked'), 'true');
  for (const d of [1, 2, 3, 4, 5]) await click(section('when').querySelector(`[data-day="${d}"]`));
  assert.equal(missing()[0].textContent, 'To save, add at least one day and the words TIA should say.', 'everything still missing, in one plain line');
  await typeInto(section('do').querySelector('[data-trigger-say]'), 'Stand up');
  assert.equal(missing()[0].textContent, 'To save, add at least one day.'); assert.equal(save().disabled, true);
  await click(section('when').querySelector('[data-day="1"]'));
  await click(section('when').querySelector('[data-day="3"]'));
  assert.equal(section('when').querySelector('[data-day="1"]')?.getAttribute('aria-pressed'), 'true');
  await typeInto(section('when').querySelector('input[type="time"]'), '15:00');
  assert.equal(save().disabled, false, 'complete: Save is on'); assert.equal(missing().length, 1); assert.match(missing()[0].textContent ?? '', /^Ready to save/);
  // switching what TAI does and back keeps the words; a reminder needs its own words too
  await click([...section('do').querySelectorAll('[role="radio"]')].find(r => r.textContent === 'Use a capability'));
  assert.equal(save().disabled, true); assert.match(missing()[0].textContent ?? '', /a capability and its required details/);
  assert.equal(section('do').querySelector('[data-trigger-say]'), null);
  await click([...section('do').querySelectorAll('[role="radio"]')].find(r => r.textContent === 'Say'));
  assert.equal((section('do').querySelector('[data-trigger-say]') as HTMLInputElement).value, 'Stand up', 'the words are kept');
  assert.equal(save().disabled, false);
});

await provesAsync({ ...C, id: 'v6873.d4.say_saved_through_the_same_route_paused', sourceRef: 'AutomationEditor fromDraft → client.saveTrigger → POST /tai/triggers/save → triggers.mjs validateTrigger' }, async () => {
  await act(async () => { form().dispatchEvent(new domWindow.Event('submit', { bubbles: true, cancelable: true })); await settle(); await settle(); });
  assert.equal(saves.length, 1);
  const sent = saves[0];
  assert.deepEqual(sent.action, { kind: 'say', text: 'Stand up' });
  assert.deepEqual(sent.schedule, { time: '15:00', days: [1, 3] }); assert.deepEqual(sent.quietHours, { start: '22:00', end: '07:00' });
  assert.equal(sent.name, 'Say “Stand up”', 'a blank name is taken from the words');
  assert.equal(sent.allowEgress, false); assert.deepEqual(sent.standing, []);
  assert.equal(host.querySelector('[data-trigger-form]'), null, 'the builder closed');
  assert.match(host.textContent ?? '', /It starts paused/);
  const saved = store.view().triggers.find((t: any) => t.action.kind === 'say');
  assert.ok(saved); assert.equal(saved.enabled, false, 'paused until the owner turns it on');
  assert.match(host.querySelector(`[data-trigger="${saved.id}"]`)?.textContent ?? '', /Say “Stand up”/);
});

await provesAsync({ ...C, id: 'v6873.d4.said_shows_in_tai_activity', sourceRef: 'TaiTriggerSaid (the trigger store’s run history for Say automations); v6.8.8 U1: shown in What TAI can do › Automations (TaiTriggersPanel), no longer in TAI Activity' }, async () => {
  await act(async () => root.render(<TaiTriggerSaid />));
  await act(async () => { await settle(); });
  assert.equal(host.querySelector('[data-tai-trigger-said]'), null, 'nothing said yet: nothing shown');
  const saved = store.view().triggers.find((t: any) => t.action.kind === 'say');
  await runTriggerNow(saved.id);
  const { run } = await nextTriggerRun(0, 'builder-runner');
  await postTriggerOutcome({ runId: run!.id, status: 'done', summary: 'Said aloud: “Stand up”.', actions: [], text: null });
  await act(async () => { await new Promise(r => setTimeout(r, 2200)); });
  const said = host.querySelector('[data-tai-trigger-said]');
  assert.ok(said, 'TAI Activity lists what the automation said');
  assert.match(said!.textContent ?? '', /Said by your automations/); assert.match(said!.textContent ?? '', /Said aloud: “Stand up”\./);
  assert.equal(said!.querySelector('[data-trigger-run]')?.getAttribute('data-trigger-run'), 'done');
  await act(async () => root.unmount()); host.remove();
});

await provesAsync({ ...C, id: 'v6873.d4.saying_banner_with_stop_on_every_page', sourceRef: 'TaiAppHost → TaiSayingNow (sayingNow store) → Stop → stopSaying → interrupt' }, async () => {
  const h = document.createElement('div'); document.body.append(h); const r = createRoot(h);
  await act(async () => { r.render(<TaiSayingNow />); await settle(); });
  assert.equal(h.querySelector('[data-tai-saying]'), null, 'nothing shown while TAI is not saying anything');
  const commands: any[] = [];
  const bridge = { async get() { return { ok: true, status: 200, body: { state: 'running', subscribed: false } }; }, async events() {}, async post(_p: string, b: any) { commands.push(b ?? {}); return { ok: true, status: 202, body: {} }; } };
  let result: Promise<{ outcome: string }> | null = null;
  await act(async () => { result = sayAloud('Stand up', { id: 'banner-run', name: 'Stretch' }, { bridge, pollMs: 1, speakTimeoutMs: 5000 }); await settle(); });
  const banner = h.querySelector('[data-tai-saying]');
  assert.ok(banner, 'shown while he speaks, with or without a conversation');
  assert.match(banner!.textContent ?? '', /TIA is saying “Stand up”/);
  await click(banner!.querySelector('[data-tai-saying-stop]'));
  assert.equal((await result!).outcome, 'stopped');
  assert.ok(commands.some(c => c.cmd === 'interrupt' && c.cause === 'stop-control'));
  await act(async () => { await settle(); });
  assert.equal(h.querySelector('[data-tai-saying]'), null, 'gone once stopped');
  await act(async () => r.unmount()); h.remove(); resetSayForTests();
});

await provesAsync({ ...C, id: 'v6883.c.editor_copies_the_standing_quiet_hours_when_its_switch_is_turned_on', sourceRef: 'AutomationEditor (no quiet-time fields; standingPrefsGet → quietHours copied) — v6.8.8.3 Gate C D2' }, async () => {
  const quietCases: Array<{ quiet: { start: string; end: string } | null; copied: { start: string; end: string }; note: RegExp }> = [
    { quiet: { start: '23:15', end: '06:45' }, copied: { start: '23:15', end: '06:45' }, note: /^Uses your quiet hours, 23:15 to 06:45\. Change them in Abilities\.$/ },
    { quiet: null, copied: { start: '22:00', end: '07:00' }, note: /^Your quiet hours are off in Abilities, so this uses 22:00 to 07:00\.$/ },
  ];
  for (const c of quietCases) {
    setStandingTransportForTests((async (url: string) => ({ ok: true, status: 200, json: async () => (String(url).endsWith('prefs') ? { seeApps: true, speakUp: 'important', quietHours: c.quiet, idleWork: true } : {}) }) as Response) as typeof fetch);
    const h = document.createElement('div'); document.body.append(h); const r = createRoot(h);
    const sentBefore = saves.length;
    try {
      await act(async () => { r.render(<TaiTriggersPanel />); await settle(); await settle(); });
      await click(button('New automation', h));
      const f = h.querySelector('[data-trigger-form]')!, sec = (n: string) => f.querySelector(`[data-trigger-section="${n}"]`)!;
      assert.equal(f.querySelector('[aria-label="Quiet from"], [aria-label="Quiet until"]'), null, 'the editor has no quiet-time fields of its own');
      assert.equal(f.querySelector('[data-trigger-quiet-note]'), null, 'no note while the switch is off');
      await click(sec('if').querySelector('[role="switch"][aria-label="Not during my quiet time"]'));
      assert.match(f.querySelector('[data-trigger-quiet-note]')!.textContent ?? '', c.note);
      assert.equal(f.querySelector('[aria-label="Quiet from"], [aria-label="Quiet until"]'), null, 'and still no fields to edit');
      for (const d of [2, 4]) await click(sec('when').querySelector(`[data-day="${d}"]`));
      await typeInto(sec('do').querySelector('[data-trigger-say]'), 'Quiet case');
      await typeInto(sec('when').querySelector('input[type="time"]'), '09:30');
      await act(async () => { f.dispatchEvent(new domWindow.Event('submit', { bubbles: true, cancelable: true })); await settle(); await settle(); });
      assert.equal(saves.length, sentBefore + 1, 'saved once');
      assert.deepEqual(saves.at(-1).quietHours, c.copied, c.quiet ? 'the standing quiet hours were copied into the automation' : 'with no standing quiet hours the old default applies');
    } finally { await act(async () => r.unmount()); h.remove(); }
  }
  setStandingTransportForTests(null);
});

// v6.8.8.13 s2 (Gate 0.2): an ability that leaves this Mac would be refused at every run without the permission.
await provesAsync({ ...C, id: 'v68813.s2.gate02.the_builder_asks_before_saving_a_page_that_leaves_this_mac', sourceRef: 'TaiTriggersPanel missingParts → policy.ts leavesMac' }, async () => {
  for (const [name, url, asks] of [['Open the news', 'https://news.example/', true], ['Open my page', 'http://localhost:5173/', false]] as const) {
    await saveTrigger({ name, kind: 'external', action: { kind: 'capability', capabilityId: 'mac.browser.open', args: { url } }, allowEgress: false });
    const id = store.view().triggers.find((t: any) => t.name === name)!.id;
    const h = document.createElement('div'); document.body.append(h); const r = createRoot(h);
    try {
      await act(async () => { r.render(<TaiTriggersPanel />); await settle(); await settle(); });
      await click(h.querySelector(`[data-trigger="${id}"]`));
      await click(button('Edit', h));
      const f = h.querySelector('[data-trigger-form]')!, line = () => f.querySelector('[data-trigger-missing]')!.textContent ?? '';
      const saveButton = () => f.querySelector('[data-trigger-save]') as HTMLButtonElement;
      assert.equal(saveButton().disabled, asks, name);
      if (asks) {
        assert.match(line(), /your permission for this to leave this Mac \(under If\)/);
        await click(f.querySelector('[role="switch"][aria-label="May use things that leave this Mac"]'));
        assert.equal(saveButton().disabled, false, 'with the permission it saves');
      } else assert.match(line(), /^Ready to save/);
    } finally { await act(async () => r.unmount()); h.remove(); }
  }
});

setTriggersTransportForTests(null);
finishEvidenceSuite('v6873 automation builder (mounted; launcher trigger store in-process)');
