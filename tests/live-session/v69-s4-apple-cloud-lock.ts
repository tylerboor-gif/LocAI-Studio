// v6.9 session 4, Gate 0: Ty turns Apple Cloud off with its switch at the Mac; a paired phone that then picked Private cloud or Cloud Pro
// silently turned it on again. A model on this Mac being picked turns the lane off too, and that must not lock the phone out.
// Real here: link/mindSide.ts pickBrain, deepSeat.ts, cloudPrefs.ts, the Controls switch, the Abilities row and banner (mounted),
// insights/runSeat.ts, scripts/zero-egress.mjs. Stand-ins: the capability snapshot's inputs; `fetch` answers nothing. No network, model or date.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { createLinkMind } from '../../src/utils/tai/link/mindSide';
import { loadDeepBrain, loadDeepBrainChoice, saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { CLOUD_PREF_DEFAULTS, loadCloudPrefs, saveCloudPrefs, setAppleCloudSwitch, lendAppleCloud } from '../../src/utils/tai/cloudPrefs';
import { CONTROL_MASTERS, setMaster } from '../../src/utils/tai/capabilities/controls';
import { CloudSettingsBanner, TaiCapabilitiesView } from '../../src/components/TaiCapabilitiesView';
import { setDispatchInputsForTests } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { loadShortcutPrefs, resetShortcutPrefsForTests } from '../../src/utils/tai/shortcutPrefs';
import { seatForRun } from '../../src/utils/tai/insights/runSeat';
import { PCC_ID, CLOUD_PRO_ID } from '../../src/utils/tai/brains/brainList';
import { DEEP_BRAIN_KEY, DEFAULT_LOCAL_MODEL } from '../../src/utils/tai/localModels';
import { CLOUD_PREFS_KEY, readCloudRecord, zeroEgressWhy } from '../../scripts/zero-egress.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};
globalThis.fetch = (async () => new Response('{}', { status: 404 })) as typeof fetch;

const proof = (id: string, sourceRef: string, check: () => Promise<void>) => provesAsync({ claim: undefined as never, evidence: ['production-behavior', 'production-callsite'], id: `v69.s4.apple_cloud.${id}`, sourceRef }, check);
const REFUSAL = 'Apple cloud is off. Turn it on at your Mac.';
const LOCAL = DEFAULT_LOCAL_MODEL.key, LOCAL_BRAIN = `local:${LOCAL}`;
const mind = createLinkMind({ where: 'window', publish: () => {}, session: () => ({ turns: [] }) as never, subscribe: () => () => {}, submit: (async () => ({ accepted: false })) as never, stop: async () => {}, mode: () => 'qwen-apple' });
const pick = (brain: string, remote: boolean) => mind.handle('brain.pick', { brain, remote });
const phonePicks = async (brain: string) => { const r = await pick(brain, true); assert.equal(r.ok, true, `${brain}: ${JSON.stringify(r)}`); };
const macPicks = async (brain: string) => { const r = await pick(brain, false); assert.equal(r.ok, true, `${brain}: ${JSON.stringify(r)}`); };
/** Both cloud brains refused, and nothing moved. */
async function phoneIsRefused(why: string) {
  const brain = localStorage.getItem(DEEP_BRAIN_KEY), record = localStorage.getItem(CLOUD_PREFS_KEY);
  for (const id of [PCC_ID, CLOUD_PRO_ID]) {
    const r = await pick(id, true) as { ok: boolean; code?: string; reason?: string };
    assert.equal(r.ok, false, `${why}: ${id} ${JSON.stringify(r)}`); assert.equal(r.code, 'mac-only-loosen', `${why}: ${JSON.stringify(r)}`); assert.equal(r.reason, REFUSAL, why);
  }
  assert.equal(loadCloudPrefs().appleCloud, false, why);
  assert.equal(localStorage.getItem(DEEP_BRAIN_KEY), brain, `${why}: the stored brain is unchanged`);
  assert.equal(localStorage.getItem(CLOUD_PREFS_KEY), record, `${why}: the settings are unchanged`);
}
const phoneIsAllowed = async (brain: string = PCC_ID) => { await phonePicks(brain); assert.equal(loadCloudPrefs().appleCloud, true); assert.equal(loadCloudPrefs().appleCloudOffBySwitch, false); };
const fresh = () => { localStorage.clear(); resetShortcutPrefsForTests(); };
const onPcc = () => { fresh(); saveDeepBrain('pcc'); };
const controlsSwitch = CONTROL_MASTERS.flatMap(m => m.switches).find(s => s.id === 'cloud:appleCloud')!;

/** Mount a real component, run, unmount. */
async function mounted(el: React.ReactElement, run: (click: (sel: string) => Promise<void>, until: (sel: string) => Promise<void>) => Promise<void>) {
  const host = document.createElement('div'); document.body.appendChild(host); const root = createRoot(host);
  const click = (sel: string) => act(async () => { const b = host.querySelector(sel) as HTMLButtonElement | null; assert.ok(b, sel); b.click(); });
  const until = async (sel: string) => { for (let i = 0; i < 200 && !host.querySelector(sel); i++) await act(async () => { await new Promise(r => setTimeout(r, 10)); }); assert.ok(host.querySelector(sel), sel); };
  try { await act(async () => root.render(el)); await run(click, until); } finally { await act(async () => root.unmount()); host.remove(); }
}

await proof('off_by_the_controls_switch_the_phone_cannot_turn_it_on', 'capabilities/controls.ts cloudPref; mindSide.ts pickBrain', async () => {
  onPcc(); await controlsSwitch.set(false);
  await phoneIsRefused('Controls switch');
  await controlsSwitch.set(true); await phoneIsAllowed();
});

await proof('off_by_the_ability_rows_switch_the_phone_cannot_turn_it_on', 'TaiCapabilitiesView.tsx flip', async () => {
  onPcc();
  setDispatchInputsForTests((): ResolverInputs => ({ asOf: Date.now(), native: { apps: { senses: { state: 'ready', modules: [] } } }, consent: { capabilities: [] as never[] }, shortcuts: loadShortcutPrefs(), cloud: loadCloudPrefs(), reserved: {}, navigator: true }));
  const row = '[data-tai-capability="cloud.apple-cloud"]';
  try {
    await mounted(React.createElement(TaiCapabilitiesView), async (click, until) => {
      await until(`${row}[data-enabled="on"]`);
      await click(`${row} .tai-capability-switch`); await until(`${row}[data-enabled="off"]`);
      await phoneIsRefused('Abilities row');
      await click(`${row} .tai-capability-switch`); await until(`${row}[data-enabled="on"]`);
      await phoneIsAllowed();
    });
  } finally { setDispatchInputsForTests(null); }
});

await proof('keep_everything_on_this_mac_holds_and_use_the_defaults_clears', 'TaiCapabilitiesView.tsx CloudSettingsBanner', async () => {
  for (const choice of ['off', 'defaults']) {
    onPcc(); localStorage.setItem(CLOUD_PREFS_KEY, 'damaged');
    await mounted(React.createElement(CloudSettingsBanner), async click => { await click(`[data-tai-cloud-resolve="${choice}"]`); });
    assert.equal(loadCloudPrefs().unreadable, undefined);
    if (choice === 'off') await phoneIsRefused('Keep everything on this Mac'); else await phoneIsAllowed(CLOUD_PRO_ID);
  }
});

await proof('a_local_brain_alone_never_locks_the_phone_out', 'deepSeat.ts appleCloudOffAtMac', async () => {
  fresh(); await macPicks(LOCAL_BRAIN); assert.equal(loadCloudPrefs().appleCloud, false);
  await phoneIsAllowed();
  await phonePicks(LOCAL_BRAIN); assert.equal(loadCloudPrefs().appleCloud, false);
  await phoneIsAllowed(CLOUD_PRO_ID);
});

await proof('a_local_brain_between_does_not_clear_the_switch', 'deepSeat.ts saveDeepBrain appleCloudOffBySwitch', async () => {
  for (const who of [phonePicks, macPicks]) {
    onPcc(); setAppleCloudSwitch(false);
    await who(LOCAL_BRAIN); assert.equal(loadDeepBrainChoice(), LOCAL);
    await phoneIsRefused(who === phonePicks ? 'phone picked local first' : 'Mac picked local first');
  }
});

await proof('the_mac_picking_a_cloud_brain_turning_the_switch_on_or_the_defaults_end_it', 'deepSeat.ts saveDeepBrain; cloudPrefs.ts setAppleCloudSwitch', async () => {
  const ways: Array<[string, () => unknown]> = [['saveDeepBrain', () => saveDeepBrain('pcc')], ['brain.pick at the Mac', () => macPicks(CLOUD_PRO_ID)], ['the switch on', () => setAppleCloudSwitch(true)], ['use the defaults', () => saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS })]];
  for (const [name, way] of ways) {
    onPcc(); setAppleCloudSwitch(false); await macPicks(LOCAL_BRAIN); await way();
    assert.equal(loadCloudPrefs().appleCloudOffBySwitch, false, name); assert.equal(loadCloudPrefs().appleCloud, true, name);
    await phonePicks(LOCAL_BRAIN); await phoneIsAllowed();
  }
});

await proof('a_record_without_the_field_is_whole_and_a_wrong_one_is_damaged', 'scripts/zero-egress.mjs CLOUD_PREF_FIELDS', async () => {
  fresh();
  const old = { appleCloud: true, autoEscalate: true, macgptShare: false, zeroEgress: false };
  localStorage.setItem(CLOUD_PREFS_KEY, JSON.stringify(old));
  assert.equal(readCloudRecord(JSON.stringify(old)).state, 'ok'); assert.equal(zeroEgressWhy(JSON.stringify(old)), null);
  assert.equal(loadCloudPrefs().appleCloudOffBySwitch, false); assert.equal(loadCloudPrefs().unreadable, undefined);
  const bad = JSON.stringify({ ...old, appleCloud: false, appleCloudOffBySwitch: 'no' });
  localStorage.setItem(CLOUD_PREFS_KEY, bad);
  assert.equal(readCloudRecord(bad).state, 'damaged'); assert.ok(zeroEgressWhy(bad)); assert.ok(loadCloudPrefs().unreadable); assert.equal(loadCloudPrefs().zeroEgress, true);
  await phoneIsRefused('damaged settings');
});

await proof('settings_saved_before_the_field_read_a_cloud_brain_with_the_lane_off_as_the_switch', 'deepSeat.ts appleCloudOffAtMac, loadDeepBrain', async () => {
  const old = () => localStorage.setItem(CLOUD_PREFS_KEY, JSON.stringify({ appleCloud: false, autoEscalate: true, macgptShare: false, zeroEgress: false }));
  for (const stored of ['pcc', 'cloud-pro']) {
    fresh(); localStorage.setItem(DEEP_BRAIN_KEY, stored); old();
    await phoneIsRefused(`stored ${stored}`);
    await phonePicks(LOCAL_BRAIN); await phoneIsRefused(`stored ${stored}, then a local brain`);
    await macPicks(PCC_ID); await phonePicks(LOCAL_BRAIN); await phoneIsAllowed();
  }
  // No brain ever picked: the retired switch is all that could have turned it off, also once the brain is migrated to Qwen.
  fresh(); old(); await phoneIsRefused('nothing stored');
  assert.equal(loadDeepBrain(), 'qwen'); await phoneIsRefused('after the migration');
});

await proof('a_replays_seat_puts_the_switch_back_with_the_brain', 'insights/runSeat.ts seatForRun', async () => {
  onPcc(); setAppleCloudSwitch(false);
  const restore = seatForRun(LOCAL_BRAIN); assert.equal(loadDeepBrainChoice(), LOCAL); restore();
  assert.equal(loadDeepBrainChoice(), 'pcc'); assert.equal(loadCloudPrefs().appleCloud, false); assert.equal(loadCloudPrefs().appleCloudOffBySwitch, true);
  await phoneIsRefused('after a replay');
});

await proof('zero_egress_on_then_off_puts_apple_cloud_back_as_it_was', 'capabilities/controls.ts setMaster', async () => {
  onPcc();
  await setMaster('zero-egress', true); assert.equal(loadCloudPrefs().appleCloud, false); await phoneIsRefused('under Zero-egress');
  await setMaster('zero-egress', false); assert.equal(loadCloudPrefs().appleCloud, true); assert.equal(loadCloudPrefs().appleCloudOffBySwitch, false); await phoneIsAllowed();
  onPcc(); setAppleCloudSwitch(false);
  await setMaster('zero-egress', true); await setMaster('zero-egress', false);
  await phoneIsRefused('off before Zero-egress, still off after');
});

/** The record on disk, as a new window would read it. */
const stored = () => JSON.parse(localStorage.getItem(CLOUD_PREFS_KEY)!) as { appleCloud: boolean; appleCloudOffBySwitch: boolean };
/** While a replay has the lane, this page reads it as on; the phone is still refused and nothing moves. */
async function phoneIsRefusedDuringAReplay(why: string) {
  const brain = localStorage.getItem(DEEP_BRAIN_KEY), record = localStorage.getItem(CLOUD_PREFS_KEY);
  for (const id of [PCC_ID, CLOUD_PRO_ID]) { const r = await pick(id, true) as { ok: boolean; reason?: string }; assert.equal(r.ok, false, `${why}: ${id}`); assert.equal(r.reason, REFUSAL, why); }
  assert.equal(localStorage.getItem(DEEP_BRAIN_KEY), brain, why); assert.equal(localStorage.getItem(CLOUD_PREFS_KEY), record, why);
}

await proof('a_replay_for_the_private_cloud_borrows_the_lane_and_the_record_keeps_the_switch_off', 'insights/runSeat.ts seatForRun; cloudPrefs.ts lendAppleCloud; deepSeat.ts saveDeepBrain lent', async () => {
  for (const before of [CLOUD_PRO_ID, LOCAL_BRAIN]) {
    fresh(); saveDeepBrain(before === CLOUD_PRO_ID ? 'cloud-pro' : LOCAL); setAppleCloudSwitch(false);
    const was = loadDeepBrainChoice(), restore = seatForRun(PCC_ID);
    try {
      assert.equal(loadDeepBrainChoice(), 'pcc'); assert.equal(loadCloudPrefs().appleCloud, true, `${before}: the run uses it`);
      assert.equal(stored().appleCloudOffBySwitch, true, `${before}: and the record still says off`);
      await phoneIsRefusedDuringAReplay(`during a replay from ${before}`);
    } finally { restore(); }
    assert.equal(loadDeepBrainChoice(), was); assert.equal(loadCloudPrefs().appleCloud, false, before); assert.equal(loadCloudPrefs().appleCloudOffBySwitch, true, before);
  }
});

await proof('a_window_closed_in_the_middle_of_a_replay_leaves_apple_cloud_off', 'cloudPrefs.ts readStored', async () => {
  onPcc(); saveDeepBrain(LOCAL); setAppleCloudSwitch(false);
  seatForRun(PCC_ID); assert.equal(loadCloudPrefs().appleCloud, true);
  lendAppleCloud(false);   // a new page: nothing is lent, and nothing was restored
  assert.equal(loadCloudPrefs().appleCloud, false); assert.equal(loadCloudPrefs().appleCloudOffBySwitch, true);
  await phoneIsRefused('after a window closed in the middle');
});

await proof('what_he_does_with_the_switch_during_a_replay_stays', 'insights/runSeat.ts seatForRun restore', async () => {
  for (const [onBefore, onDuring] of [[true, false], [false, true]] as const) {
    fresh(); saveDeepBrain(LOCAL); setAppleCloudSwitch(onBefore);
    const restore = seatForRun(PCC_ID); setAppleCloudSwitch(onDuring); restore();
    const why = `${onBefore ? 'on' : 'off'} before, turned ${onDuring ? 'on' : 'off'} during`;
    assert.equal(loadDeepBrainChoice(), LOCAL, why); assert.equal(loadCloudPrefs().appleCloud, onDuring, why); assert.equal(loadCloudPrefs().appleCloudOffBySwitch, !onDuring, why);
    if (onDuring) await phoneIsAllowed(); else await phoneIsRefused(why);
  }
});

await proof('zero_egress_saved_on_elsewhere_then_off_turns_nothing_on', 'capabilities/controls.ts setMaster with nothing remembered', async () => {
  const web = CONTROL_MASTERS.flatMap(m => m.switches).find(s => s.id === 'cap:web.search')!;
  const fetchWas = globalThis.fetch;
  globalThis.fetch = (async () => new Response('{"ok":true}', { headers: { 'Content-Type': 'application/json' } })) as typeof fetch;   // the launcher would let a consent be armed
  try {
    onPcc(); setAppleCloudSwitch(false); await web.set(false); assert.equal(web.on(), false);
    saveCloudPrefs({ zeroEgress: true });   // as his phone's change and "Keep everything on this Mac" save it: nothing remembered
    assert.deepEqual(await setMaster('zero-egress', false), [], 'nothing is turned on');
    assert.equal(loadCloudPrefs().zeroEgress, false); assert.equal(loadCloudPrefs().appleCloud, false); assert.equal(loadCloudPrefs().appleCloudOffBySwitch, true); assert.equal(web.on(), false, 'the web search he had off stays off');
    await phoneIsRefused('after Zero-egress was turned on elsewhere and off here');
  } finally { globalThis.fetch = fetchWas; }
});

mind.stop();
finishEvidenceSuite('v69-s4-apple-cloud-lock');
