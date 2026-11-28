// v6.8.8 Gate C — TAI's settings rail, mounted for real. One proof per item:
//   1. Apple Cloud is a card like Ambient listening's, with Off · When I ask · Automatic (the shared Segmented, fill form)
//      and one help line for the chosen option, over the same stored settings (one-line layout: v688-gate-c-rail-layout.ts).
//   2. Conversation style is open in the rail under its heading: no caret fold.
//   3. Wake phrases and time is open, a card under Ambient listening (v6.8.8 Gate T item 10: the "Also answer to Hey Ty" Toggle is retired)
//      and Field inputs; shown only while ambient listening is off; the phrases still reach onArm unchanged.
//   4. Listening & minutes left the rail; it is in What TAI can do › Discover capabilities with the Take minutes row, once.
//   5. The settings that were raw checkboxes are the shared Toggle, with the same stored values; the three approvals stay.
//   6. A job of TAI's own that Ty cancels leaves Today at once; Activity history still lists it.
// Real components and stores, fake transports. $0, no model, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { AppleCloudSettings, APPLE_CLOUD_POINTER } from '../../src/components/TaiCloudLanes';
import { AmbientListeningSetting } from '../../src/components/TaiAlwaysOnPanel';
import { TaiCapabilitiesWorkspace } from '../../src/components/TaiCapabilitiesWorkspace';
import { TaiMinutesSettings } from '../../src/components/TaiMinutes';
import { TaiModelSettings } from '../../src/components/TaiModelSettings';
import { TaiJobs } from '../../src/components/TaiJobs';
import { TestLab } from '../../src/pages/TestLab';
import { BannerSlot } from '../../src/components/TipsSlot';
import { idbPutStrict } from '../../src/utils/idb';
import { saveTaiTransportPreference } from '../../src/utils/tai/voicePrefs';
import { createJobQueue } from '../../src/utils/tai/jobs/queue';
import { loadCloudPrefs, saveCloudPrefs, CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { loadMinutesPrefs, resetMinutesPrefsForTests } from '../../src/utils/tai/scribe/scribePrefs';
import { setStandingTransportForTests } from '../../src/utils/tai/standing/client';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setDispatchInputsForTests, resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { loadShortcutPrefs, resetShortcutPrefsForTests } from '../../src/utils/tai/shortcutPrefs';
import type { AmbientState } from '../../src/utils/tai/ambient/ambient';
import { provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const settle = (ms = 40) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const ok = (b: unknown, status = 200) => ({ ok: status < 400, status, json: async () => b }) as Response;
setStandingTransportForTests((async (url: string) => (String(url).endsWith('prefs') ? ok({ seeApps: true, speakUp: 'important', quietHours: null, idleWork: true }) : ok({}, 404))) as typeof fetch);
setNativeTransportForTests((async () => ok({ capabilities: [] })) as typeof fetch);
globalThis.fetch = (async (input: RequestInfo | URL) => {
  const path = String(input).replace(/^\/launcher/, '').split('?')[0];
  if (path === '/tai/native/status') return Response.json({ mode: 'fixture', apps: { voice: { state: 'stopped', lastError: null }, senses: { state: 'stopped', lastError: null } } });
  if (path === '/tai/speech/tuning') return Response.json({ path: 'broker', voiceRunning: false, parameters: [], defaults: {}, active: {}, activeHash: 'abcd1234', source: 'defaults' });
  if (path === '/tai/speech/levels') return Response.json({ path: 'broker', voiceRunning: false, capturing: false });
  if (path === '/tai/speech/retained-stats') return Response.json({ since: 1, voiceRunning: false, bargeIn: {}, ambient: {}, basis: 'counts' });
  return Response.json({ state: 'stopped', configured: { pythonExists: true, modelExists: true } });
}) as typeof fetch;
const g = globalThis as { getComputedStyle?: (el: Element) => unknown };
if (typeof g.getComputedStyle !== 'function') g.getComputedStyle = (el: Element) => ({ display: (el as HTMLElement).closest?.('[hidden]') ? 'none' : 'block', visibility: 'visible', getPropertyValue: () => '' });

async function mount(node: React.ReactNode) {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(node); await new Promise(r => setTimeout(r, 90)); });
  return { host, root, q: (sel: string) => host.querySelector(sel) as HTMLElement | null, qa: (sel: string) => Array.from(host.querySelectorAll(sel)) as HTMLElement[],
    unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
}
const click = async (el: Element | null | undefined) => { assert.ok(el, 'something to click'); await act(async () => { (el as HTMLElement).click(); await new Promise(r => setTimeout(r, 40)); }); };
const reactProps = (el: Element) => (el as unknown as Record<string, { onChange?: (e: unknown) => void }>)[Object.keys(el).find(k => k.startsWith('__reactProps'))!];
const type = async (input: HTMLInputElement, value: string) => { await act(async () => { reactProps(input).onChange!({ target: { value } }); }); };
const summaries = (el: Element) => [...el.querySelectorAll('summary')].map(s => s.textContent?.trim());

/* ── item 1, rewritten for v6.8.8.2 B9 (Ty, 11-25): no three-way card; the Apple's private cloud section points to Deep brain ── */
await provesAsync({ claim: 'v688.gatec.apple_cloud_card', id: 'v688.gatec.apple_cloud_section_points_to_deep_brain', evidence: ['production-mount', 'production-behavior'], sourceRef: 'TaiCloudLanes.AppleCloudSettings (pointer + PccQuotaLine)' }, async () => {
  saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS });
  const m = await mount(<AppleCloudSettings />);
  try {
    assert.equal(m.q('[data-tai-cloud-use]'), null, 'the three-way card is retired');
    assert.equal(m.qa('[data-tai-cloud-lane="apple-cloud"] [role="switch"], [data-tai-cloud-lane="apple-cloud"] [role="radiogroup"]').length, 0, 'no control: one control, Deep brain');
    assert.equal(m.q('[data-tai-cloud-pointer]')?.textContent, APPLE_CLOUD_POINTER);
  } finally { await m.unmount(); saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS }); }
});

/* ── items 2, 3 (placement) and 4 (rail side): the rail as Test Lab shows it ── */
await provesAsync({ claim: ['v688.gatec.style_open', 'v688.gatec.minutes_in_discover'], id: 'v688.gatec.rail_style_open_minutes_gone_cards_in_order', evidence: ['production-mount'], sourceRef: 'TestLab settings-rail portal → TaiConversation (Conversation style open section; no minutes fold) → TaiModelSettings (AppleCloudSettings, AmbientListeningSetting)' }, async () => {
  await idbPutStrict('test-lab:experiments:v1', JSON.stringify([{ id: 'tai-companion', status: 'experiment', note: '', updatedAt: 0 }]));
  const host = document.createElement('div'), rail = document.createElement('div'), usage = document.createElement('div'); document.body.append(host, rail, usage);
  const root = createRoot(host);
  try {
    saveTaiTransportPreference('qwen-apple');
    await act(async () => root.render(<><BannerSlot /><TestLab active settingsRailEl={rail} usageRailEl={usage} onNavigate={async () => { throw Error('No automatic navigation'); }} /></>)); await settle(200);
    const style = rail.querySelector('[data-tai-behavior-fold]')!;
    assert.ok(style, 'Conversation style is in the rail');
    assert.equal(style.tagName, 'SECTION', 'a plain open section, not a <details> fold');
    assert.equal(style.closest('details'), null, 'and not inside any fold');
    assert.equal(style.querySelector('h4')?.textContent, 'Conversation style', 'the same heading');
    assert.ok(style.querySelector('[data-tai-personality]'), 'the same control, shown without a tap');
    assert.ok(!summaries(rail).includes('Conversation style'), 'no caret for it anywhere in the rail');
    // Listening & minutes is gone from the rail.
    assert.equal(rail.querySelector('[data-tai-minutes-fold]'), null, 'no Listening & minutes fold');
    assert.equal(rail.querySelector('[data-tai-minutes-settings]'), null, 'and none of its settings');
    assert.ok(!summaries(rail).includes('Listening & minutes'));
    // The cards: Deep brain (v6.8.8.2 B9: the one control for Apple's private cloud in Qwen + Apple), the Ambient listening
    // card, then Wake phrases and time (open).
    const cloud = rail.querySelector('[data-tai-deep-brain]'), ambient = rail.querySelector('[data-tai-ambient-setting]'), wake = rail.querySelector('[data-tai-ambient-setup]');
    assert.ok(cloud && ambient && wake, 'Deep brain, Ambient listening and Wake phrases and time are in the rail');
    assert.equal(rail.querySelector('[data-tai-cloud-use]'), null, 'no three-way Apple Cloud card');
    assert.ok(ambient.contains(wake) && wake.closest('details') === null && wake.tagName !== 'DETAILS', 'Wake phrases and time is open, inside Ambient listening’s section');
    // The six other sections stay as they were (those present here keep their folds).
    for (const kept of ['Tools']) assert.ok(summaries(rail).includes(kept) || summaries(host).includes(kept), `${kept} is unchanged`);
  } finally { await act(async () => root.unmount()); host.remove(); rail.remove(); usage.remove(); }
});

/* ── v6.8.8.3 Gate C: the rail in Ty's order, and the cloud voices under "Other voices" ── */
await provesAsync({ claim: 'v688.gatec.rail_order', id: 'v6883.c.rail_order_style_parameters_mode_setup_brain_and_other_voices', evidence: ['production-mount'], sourceRef: 'TaiCompanion settings (stylePanel, parametersPanel, workingMode, setup, sessionPanel) → TaiConversation brain chooser (Disclosure "Other voices")' }, async () => {
  await idbPutStrict('test-lab:experiments:v1', JSON.stringify([{ id: 'tai-companion', status: 'experiment', note: '', updatedAt: 0 }]));
  const host = document.createElement('div'), rail = document.createElement('div'), usage = document.createElement('div'); document.body.append(host, rail, usage);
  const root = createRoot(host);
  try {
    saveTaiTransportPreference('qwen-apple');
    await act(async () => root.render(<><BannerSlot /><TestLab active settingsRailEl={rail} usageRailEl={usage} onNavigate={async () => { throw Error('No automatic navigation'); }} /></>)); await settle(200);
    const part = (sel: string, name: string) => { const el = rail.querySelector(sel); assert.ok(el, `${name} is in the rail`); return el as HTMLElement; };
    const style = part('[data-tai-behavior-fold]', 'Conversation style'), params = part('[data-tai-config-id]', 'the parameters'), mode = part('[data-tai-working-mode]', 'working mode'), setup = part('[data-tai-setup]', 'How TIA is set up'), brain = part('[data-tai-mode-selector]', 'the brain chooser');
    const all = [...rail.querySelectorAll('*')], before = (a: HTMLElement, b: HTMLElement) => all.indexOf(a) < all.indexOf(b);   // document order (the test DOM's compareDocumentPosition is not reliable)
    assert.ok(before(style, params), 'Conversation style comes before the parameters');
    assert.ok(before(params, mode), 'the parameters before the working mode');
    assert.ok(before(mode, setup), 'the working mode before How TIA is set up');
    assert.ok(before(setup, brain), 'How TIA is set up before the brain chooser');
    assert.equal(style.getAttribute('data-provider'), (rail.querySelector('[data-tai-model-card].on') as HTMLElement).getAttribute('data-provider'), 'the style panel is tinted with the chosen brain\'s provider');
    // One compact chooser: her local brains first; the cloud voices inside "Other voices"
    const others = part('[data-tai-other-voices]', 'Other voices');
    assert.ok(others.classList.contains('ui-disclosure'), 'a shared Disclosure, not a <details>');
    assert.equal(others.querySelector('.ui-disclosure-title')?.textContent, 'Other voices');
    assert.ok(!others.classList.contains('is-open'), 'closed while a local brain is the chosen one');
    const idsIn = (el: Element) => [...el.querySelectorAll('[data-tai-model-card]')].map(c => c.getAttribute('data-tai-model-card')!);
    const cloudIds = idsIn(others);
    assert.ok(cloudIds.includes('xai-realtime') && cloudIds.some(id => id.startsWith('gemini')), `Grok Realtime and Gemini Live are inside Other voices: ${cloudIds}`);
    assert.ok(!cloudIds.some(id => ['apple-intelligence', 'qwen', 'qwen-apple'].includes(id)), 'no local brain is inside it');
    const local = [...rail.querySelectorAll('[data-tai-model-card]')].filter(c => !others.contains(c));
    assert.deepEqual(local.map(c => c.getAttribute('data-tai-model-card')), ['apple-intelligence', 'qwen', 'qwen-apple'].filter(id => idsIn(rail).includes(id)), 'the local brains are outside it, in their own order');
    assert.ok(local.length >= 2);
    assert.ok(brain.contains(others) && local.every(c => before(c as HTMLElement, others)), 'local brains first, then Other voices, all in the one chooser');
    assert.equal(rail.querySelectorAll('[data-tai-other-voices]').length, 1);
    // They stay selectable: choosing one is a pick, and the fold then opens
    const grok = others.querySelector('[data-tai-model-card][data-provider="xai"] .taui-model-pick') as HTMLButtonElement;
    assert.ok(grok, 'a Grok card'); await click(grok);
    assert.equal(brain.getAttribute('data-tai-picked'), 'xai-realtime', 'selecting a cloud card picks it');
  } finally { await act(async () => root.unmount()); host.remove(); rail.remove(); usage.remove(); saveTaiTransportPreference('qwen-apple'); }
});

/* ── item 3: Wake phrases and time, open, the shared Toggle and Fields; only while off; phrases reach onArm unchanged ── */
await provesAsync({ claim: 'v688.gatec.wake_card', id: 'v688.gatec.wake_phrases_open_card_toggle_and_fields', evidence: ['production-mount', 'production-behavior'], sourceRef: 'TaiAlwaysOnPanel.AmbientListeningSetting → CapabilityCard (Wake phrases and time) + ui Toggle + ui Field → onArm({ wakePhrases: armedPhrases(...), minutes })' }, async () => {
  localStorage.removeItem('locai.tai.ambientHeyTy');
  const off: AmbientState = { armed: false, wakePhrases: ['Hey TAI'], until: null, endedBy: null };
  const armed: Array<{ wakePhrases: string[]; minutes: number }> = [];
  const view = (ambient: AmbientState) => <AmbientListeningSetting ambient={ambient} modeLabel="Qwen + Apple Intelligence" canArm onArm={o => armed.push(o)} onDisarm={() => undefined} />;
  const m = await mount(view(off));
  try {
    const wake = () => m.q('[data-tai-ambient-setup]');
    assert.ok(wake(), 'shown while ambient listening is off');
    assert.equal(m.qa('details, summary').length, 0, 'no fold, no caret');
    assert.match(wake()!.textContent ?? '', /^✎ Wake phrases and time/, 'a card titled like the Ambient listening card');
    const surface = (e: HTMLElement) => ['padding', 'borderRadius', 'background', 'border'].map(k => e.style[k as 'padding']);
    assert.deepEqual(surface(wake()!), surface(m.q('[data-tai-ambient-setting] > div')!), 'the same card surface as the Ambient listening card');
    assert.equal(m.qa('input[type="checkbox"]').length, 0, 'no raw checkbox');
    // v6.8.8 Gate T item 10 (Ty, 11-22): the Hey Ty switch is retired.
    assert.equal([...wake()!.querySelectorAll('[role="switch"]')].filter(e => /Hey Ty/.test(e.getAttribute('aria-label') ?? '')).length, 0, 'no “Hey Ty” switch in the card');
    assert.doesNotMatch(wake()!.textContent ?? '', /Hey Ty/, 'and no “Hey Ty” text in it');
    const phrases = wake()!.querySelector('input[aria-label="Wake phrases"]') as HTMLInputElement, minutes = wake()!.querySelector('input[aria-label="Ambient minutes"]') as HTMLInputElement;
    assert.ok(phrases.classList.contains('ui-field') && minutes.classList.contains('ui-field') && minutes.classList.contains('ui-field--sm'), 'the two fields are the shared Field');
    await type(phrases, 'Hey TAI, Computer'); await type(minutes, '45');
    await click(m.q('[data-tai-ambient-setting] [role="switch"][aria-label^="Ambient listening"]'));
    assert.deepEqual(armed, [{ wakePhrases: ['Hey TAI', 'Computer'], minutes: 45 }], 'the phrases and the minutes reach onArm as before; no “Hey Ty” is added');
    assert.equal(localStorage.getItem('locai.tai.ambientHeyTy'), null, 'the retired preference is never written');
    await act(async () => { m.root.render(view({ armed: true, wakePhrases: ['Hey TAI'], until: Date.now() + 60_000, endedBy: null })); }); await settle();
    assert.equal(wake(), null, 'hidden while ambient listening is on, as before');
  } finally { await m.unmount(); localStorage.removeItem('locai.tai.ambientHeyTy'); }
});

/* ── item 4: Listening & minutes in What TAI can do › Discover capabilities, with Take minutes, once ── */
await provesAsync({ claim: 'v688.gatec.minutes_in_discover', id: 'v688.gatec.listening_and_minutes_with_take_minutes_once', evidence: ['production-mount', 'production-behavior'], sourceRef: 'TaiAppHost → TaiCapabilitiesWorkspace minutes → TaiCapabilitiesView (row scribe.start) → TaiMinutesSettings → scribePrefs' }, async () => {
  resetDispatcherForTests(); resetShortcutPrefsForTests(); resetMinutesPrefsForTests(); saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS });
  setDispatchInputsForTests((): ResolverInputs => ({ asOf: Date.now(), native: null, consent: null, shortcuts: loadShortcutPrefs(), cloud: loadCloudPrefs(), reserved: {}, navigator: true }));
  const w = await mount(<TaiCapabilitiesWorkspace minutes={<TaiMinutesSettings cloudAvailable />} />);
  try {
    await settle(150);
    assert.equal(w.qa('[data-tai-minutes-settings]').length, 1, 'shown once');
    const row = w.q('[data-tai-capability="scribe.start"]');
    assert.ok(row, 'Discover capabilities lists Take minutes as a capability row');
    const block = row!.querySelector('[data-tai-minutes-capability]')!;
    assert.ok(block?.querySelector('[data-tai-minutes-settings]'), 'its settings are with the Take minutes row');
    assert.equal(block.querySelector('h5')?.textContent, 'Listening & minutes', 'titled Listening & minutes');
    const text = block.textContent ?? '';
    for (const s of ['Take minutes', 'Minutes project', 'Keep raw transcripts for', 'Polish minutes with Apple Cloud', 'Also send new minutes to Apple Notes automatically']) assert.ok(text.includes(s), `with ${s}`);
    assert.equal(w.qa('[data-tai-capability-group="minutes"]').length, 0, 'no second, standalone copy');
    await click(block.querySelector('[data-minutes-setting="retention"] [role="radio"]:not([aria-checked="true"])'));
    assert.notEqual(loadMinutesPrefs().transcriptRetentionDays, undefined, 'its settings save as before');
    for (const tab of ['Automations', 'Files she can read']) { await click(w.qa('.tai-ability-tabs [role="tab"]').find(b => b.textContent === tab)); await settle(); assert.equal(w.q('[data-tai-minutes-settings]'), null, `not under ${tab}`); }
  } finally { await w.unmount(); setDispatchInputsForTests(null); resetMinutesPrefsForTests(); resetShortcutPrefsForTests(); }
});

/* ── item 5: the settings that were raw checkboxes are the shared Toggle; same stored values; the approvals stay ── */
await provesAsync({ claim: 'v688.gatec.shared_toggles', id: 'v688.gatec.minutes_and_default_switches_are_the_shared_toggle', evidence: ['production-mount', 'production-behavior'], sourceRef: 'TaiMinutes.TaiMinutesSettings (polish, auto-notes) → scribePrefs; TaiModelSettings SectionControls (nullLabel) → modelConfig' }, async () => {
  resetMinutesPrefsForTests();
  const m = await mount(<TaiMinutesSettings cloudAvailable />);
  try {
    assert.equal(m.qa('input[type="checkbox"]').length, 0, 'no raw checkbox in Listening & minutes');
    for (const [key, field] of [['polish', 'polishWithAppleCloud'], ['auto-notes', 'autoSendToNotes']] as const) {
      const t = () => m.q(`[data-minutes-setting="${key}"] [role="switch"]`) as HTMLButtonElement;
      assert.ok(t()?.classList.contains('ui-toggle'), `${key}: the shared Toggle`);
      const before = loadMinutesPrefs()[field];
      assert.equal(t().getAttribute('aria-checked'), String(before));
      await click(t()); assert.equal(loadMinutesPrefs()[field], !before, `${key}: the same stored setting`);
      await click(t()); assert.equal(loadMinutesPrefs()[field], before);
    }
  } finally { await m.unmount(); resetMinutesPrefsForTests(); }
  const s = await mount(<TaiModelSettings mode="qwen-apple" live={false} />);
  try {
    const t = s.q('.taui-control-default[role="switch"]') as HTMLButtonElement;
    assert.ok(t?.classList.contains('ui-toggle'), 'the "use the default" box is the shared Toggle');
    const control = t.closest('[data-tai-control]')!, range = () => control.querySelector('input[type="range"]') as HTMLInputElement;
    assert.match(t.textContent ?? '', /default/i, 'it says what it does');
    assert.equal(t.getAttribute('aria-checked'), 'true'); assert.equal(range().disabled, true, 'on: the default, no value of its own');
    await click(t); await settle();
    const after = s.q(`[data-tai-control="${control.getAttribute('data-tai-control')}"]`)!;
    assert.equal((after.querySelector('.taui-control-default[role="switch"]') as HTMLButtonElement).getAttribute('aria-checked'), 'false');
    assert.equal((after.querySelector('input[type="range"]') as HTMLInputElement).disabled, false, 'off: a value of its own (the middle, as before)');
    await click(after.querySelector('.taui-control-default[role="switch"]')); await settle();
    assert.equal((s.q(`[data-tai-control="${control.getAttribute('data-tai-control')}"] .taui-control-default`) as HTMLButtonElement).getAttribute('aria-checked'), 'true', 'and back to the default');
  } finally { await s.unmount(); }
});
provesStatic({ claim: 'v688.gatec.shared_toggles', id: 'v688.gatec.no_raw_setting_checkboxes_left_approvals_stay', sourceRef: 'TaiAlwaysOnPanel, TaiMicPill, TaiModelSettings, TaiMinutes, tai/TaiConversation, TaiRetrievalApprovals (source)' }, () => {
  const src = (f: string) => readFileSync(`src/components/${f}`, 'utf8');
  for (const f of ['TaiAlwaysOnPanel.tsx', 'TaiMicPill.tsx', 'TaiModelSettings.tsx', 'TaiMinutes.tsx']) assert.equal((src(f).match(/type="checkbox"/g) ?? []).length, 0, `${f}: no raw checkbox`);
  // v6.8.8.3 Gate C: the two approvals are switches too (Toggle), same data attributes; no raw checkbox is left in TaiConversation.
  const conv = src('tai/TaiConversation.tsx'), boxes = conv.split('\n').filter(l => l.includes('type="checkbox"'));
  assert.equal(boxes.length, 0, 'TaiConversation has no raw checkbox');
  const switches = conv.split('\n').filter(l => l.includes('<Toggle') && (l.includes('data-tai-consent') || l.includes('data-google-live-consent')));
  assert.ok(switches.some(l => l.includes('data-tai-consent')) && switches.some(l => l.includes('data-google-live-consent')), 'the paid-session and Google Live consents are Toggles');
  assert.match(conv, /<Toggle data-google-live-resume /, '"Resume the last conversation state" is the shared Toggle, same data attribute');
  assert.match(src('TaiMicPill.tsx'), /<Toggle label="Echo cancellation"/, 'Echo cancellation is the shared Toggle (mounted in v686-mic)');
  assert.equal((src('TaiRetrievalApprovals.tsx').match(/type="checkbox"/g) ?? []).length, 0, 'the non-commercial statement is a switch too (v6.8.8.3 Gate C)');
});

/* ── item 6: a job of TAI's own that Ty cancels leaves Today at once; history keeps it ── */
await provesAsync({ claim: 'v688.gatec.cancelled_leaves_today', id: 'v688.gatec.ty_cancelled_own_job_leaves_today_history_keeps_it', evidence: ['production-mount', 'production-behavior'], sourceRef: 'TaiJobs (Today: no Ty-cancelled own jobs; history: all) ← jobs/queue.ts cancel(why) / stopAll' }, async () => {
  const q = createJobQueue();
  const never = (title: string) => { const s = q.submit({ kind: 'note', title, origin: 'conversation', heavy: false }, () => new Promise<string>(() => undefined)); void s.done.catch(() => undefined); return s.job.id; };
  const a = never('Cancelled with the button'), b = never('Stopped with Stop'), c = never('Its turn ended'), d = never('Still running');
  await new Promise(r => setTimeout(r, 20));
  const today = await mount(<TaiJobs queue={q} />), history = await mount(<TaiJobs queue={q} history />);
  try {
    const ids = (v: typeof today) => v.qa('[data-tai-job]').map(r => r.getAttribute('data-tai-job')).sort();
    assert.deepEqual(ids(today), [a, b, c, d].sort());
    await click(today.q(`[data-tai-job="${a}"] [data-tai-job-cancel]`));
    assert.equal(today.q(`[data-tai-job="${a}"]`), null, 'Ty’s Cancel: gone from Today at once');
    await act(async () => { q.cancel(b, 'owner-stop'); q.cancel(c, 'turn-ended'); }); await settle();
    assert.deepEqual(ids(today), [c, d].sort(), 'Stop also counts as Ty’s cancel; a job cancelled because its turn ended is not his, and stays');
    assert.match(today.q(`[data-tai-job="${c}"]`)!.textContent ?? '', /Cancelled/);
    assert.deepEqual(ids(history), [a, b, c, d].sort(), 'Activity history still lists every one');
    assert.match(history.q(`[data-tai-job="${a}"]`)!.textContent ?? '', /Cancelled · Cancelled\./);
  } finally { await today.unmount(); await history.unmount(); q.stopAll(); }
});

finishEvidenceSuite('v6.8.8 Gate C · TAI’s settings rail: Apple Cloud card, Conversation style open, Wake phrases card, Listening & minutes in Discover, shared toggles, cancelled jobs leave Today · mounted · $0');
