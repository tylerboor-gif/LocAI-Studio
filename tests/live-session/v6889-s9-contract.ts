// v6.8.8.9 session 9, the contract: (a) brains/brainList.ts, one list of brains for every screen (order, hasNumbers, tint, a new profile with no code,
// installed filter, brainOfRecord and countByBrain with stand-in records for five brains, brainName); (b) capabilities/controls.ts, the Controls masters over the
// switches that exist, with "remember what was on" (off remembers exactly the switches that were on, on restores those; with nothing remembered the default ones;
// Zero-egress inverted; "Acts on her own"; masterOn, masterCount, subscribeControls). Made-up records, in-memory prefs; the launcher's consent routes are a stand-in
// transport (no Mac, no network). $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { brainList, brainOfRecord, countByBrain, brainName, localBrainId, paidBrainId, APPLE_ID, PCC_ID, CLOUD_PRO_ID, GROK_ID, GEMINI_LIVE_ID } from '../../src/utils/tai/brains/brainList';
import { LOCAL_MODEL_PROFILES, nameOf } from '../../src/utils/tai/localModels';
import { paidModels, resetPaidChoiceForTests, paidChoice } from '../../src/utils/tai/brains/paidChoice';
import { CONTROL_MASTERS, masterOf, masterOn, masterCount, setMaster, rememberedOf, subscribeControls, REMEMBERED_KEY } from '../../src/utils/tai/capabilities/controls';
import { setCapabilitySwitch, capabilitySwitchOn, capabilityOnHerOwn, setCapabilityAsksFirst } from '../../src/utils/tai/shortcutPrefs';
import { loadCloudPrefs, saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { taiPrefGet } from '../../src/utils/tai/prefsStore';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };

/* ── (a) the list of brains ── */
const gemma = LOCAL_MODEL_PROFILES.find(p => p.key === 'gemma4-e4b')!, qwen = LOCAL_MODEL_PROFILES.find(p => p.key === 'qwen3.5-4b')!;
const paid = paidModels()[0]!;

proves({ ...C, id: 'v6889.s9.contract.a_brain_with_nothing_in_the_period_is_listed_with_no_numbers_in_the_order_he_chooses', sourceRef: 'brains/brainList.ts brainList' }, () => {
  const none = brainList();
  assert.deepEqual(none.slice(0, 2).map(b => b.id), [APPLE_ID, PCC_ID]);
  assert.deepEqual(none.map(b => b.id), [APPLE_ID, PCC_ID, ...LOCAL_MODEL_PROFILES.map(p => localBrainId(p.key))], 'no Cloud Pro, paid or realtime brain with nothing to show');
  assert.ok(none.every(b => b.hasNumbers === false && b.turns === 0), 'a brain with nothing is listed with no numbers');
  const full = brainList({ cloudPro: true, paidChosen: paid.id, realtime: { grok: true, geminiLive: true } });
  assert.deepEqual(full.map(b => b.id), [APPLE_ID, PCC_ID, CLOUD_PRO_ID, ...LOCAL_MODEL_PROFILES.map(p => localBrainId(p.key)), paidBrainId(paid.id), GROK_ID, GEMINI_LIVE_ID], 'Apple, private cloud, Cloud Pro, local, paid, realtime');
  assert.equal(full.find(b => b.id === paidBrainId(paid.id))!.name, paid.label);
});

proves({ ...C, id: 'v6889.s9.contract.numbers_list_a_brain_that_is_otherwise_not_listed_and_set_hasNumbers', sourceRef: 'brains/brainList.ts brainList (counts)' }, () => {
  const l = brainList({ counts: { [CLOUD_PRO_ID]: 2, [paidBrainId(paid.id)]: 3, [GROK_ID]: 1, [GEMINI_LIVE_ID]: 0, [APPLE_ID]: 7.4, 'paid:unlisted': 0 } });
  const by = Object.fromEntries(l.map(b => [b.id, b]));
  assert.ok(by[CLOUD_PRO_ID]?.hasNumbers && by[CLOUD_PRO_ID].turns === 2); assert.equal(by[paidBrainId(paid.id)]?.turns, 3); assert.equal(by[GROK_ID]?.hasNumbers, true);
  assert.equal(by[GEMINI_LIVE_ID], undefined, 'zero turns and no key: not listed'); assert.equal(by['paid:unlisted'], undefined);
  assert.equal(by[APPLE_ID]!.turns, 7, 'turns are rounded'); assert.equal(by[PCC_ID]!.hasNumbers, false);
});

proves({ ...C, id: 'v6889.s9.contract.each_brain_wears_its_own_tint_and_a_new_profile_needs_no_code', sourceRef: 'brains/brainList.ts brainList (tint, profiles)' }, () => {
  const l = brainList({ paidChosen: paid.id, cloudPro: true, realtime: { grok: true, geminiLive: true } }), by = Object.fromEntries(l.map(b => [b.id, b]));
  assert.equal(by[APPLE_ID]!.tint, 'apple'); assert.equal(by[PCC_ID]!.tint, 'apple'); assert.equal(by[CLOUD_PRO_ID]!.tint, 'apple');
  assert.equal(by[GROK_ID]!.tint, 'xai'); assert.equal(by[GEMINI_LIVE_ID]!.tint, 'gemini');
  assert.equal(by[paidBrainId(paid.id)]!.tint, paid.provider === 'anthropic' ? 'claude' : 'gemini');
  for (const p of LOCAL_MODEL_PROFILES) { const b = by[localBrainId(p.key)]!; assert.ok(b, `${p.key} is listed`); assert.equal(b.kind, 'local'); assert.equal(b.key, p.key); assert.equal(b.name, nameOf(p)); assert.equal(b.tint, p.tint === 'gemma' ? 'gemma' : 'qwen'); }
  assert.equal(by[localBrainId('gemma4-e4b')]!.tint, 'gemma'); assert.equal(by[localBrainId('qwen3.5-4b')]!.tint, 'qwen');
  assert.equal(l.filter(b => b.kind === 'local').length, LOCAL_MODEL_PROFILES.length, 'one entry per profile in scripts/local-models.json');
  const claude = paidModels().find(m => m.provider === 'anthropic'); if (claude) assert.equal(brainList({ paidChosen: claude.id }).find(b => b.id === paidBrainId(claude.id))!.tint, 'claude');
});

proves({ ...C, id: 'v6889.s9.contract.installed_filters_local_models_but_keeps_one_with_numbers', sourceRef: 'brains/brainList.ts brainList (installed)' }, () => {
  const only = (l: ReturnType<typeof brainList>) => l.filter(b => b.kind === 'local').map(b => b.key);
  assert.deepEqual(only(brainList({ installed: [] })), []); assert.deepEqual(only(brainList({ installed: null })), LOCAL_MODEL_PROFILES.map(p => p.key));
  assert.deepEqual(only(brainList({ installed: ['qwen3.5-4b'] })), ['qwen3.5-4b']);
  assert.deepEqual(only(brainList({ installed: ['qwen3.5-4b'], counts: { [localBrainId('gemma4-e4b')]: 4 } })), LOCAL_MODEL_PROFILES.map(p => p.key).filter(k => k === 'qwen3.5-4b' || k === 'gemma4-e4b'), 'a model no longer installed stays while the period holds its turns');
});

// stand-in records for five brains
const R = {
  apple: { mode: 'apple-intelligence', answeredBy: 'apple' },
  gemma: { mode: 'local', answeredBy: 'qwen', localModel: 'gemma4-e4b', qwen: { used: true } },
  qwen: { mode: 'local', answeredBy: 'qwen', localModel: 'qwen3.5-4b', qwen: { used: true } },
  pcc: { mode: 'local', answeredBy: 'qwen', route: { deepBrain: 'pcc' } },
  paid: { mode: 'local', answeredBy: 'paid', route: { deepBrain: 'paid', paidModel: 'gemini-4-neon' } },
  grok: { mode: 'xai-realtime', answeredBy: 'xai' }, live: { mode: 'gemini-live-free' }, livePaid: { mode: 'gemini-live-paid', answeredBy: 'gemini' },
};
proves({ ...C, id: 'v6889.s9.contract.brainOfRecord_names_who_answered_never_qwen_on_a_gemma_or_private_cloud_row', sourceRef: 'brains/brainList.ts brainOfRecord, brainName (Gate B3)' }, () => {
  assert.equal(brainOfRecord(R.apple), APPLE_ID);
  assert.equal(brainOfRecord(R.gemma), 'local:gemma4-e4b', 'a Gemma record is Gemma\'s id'); assert.notEqual(brainOfRecord(R.gemma), localBrainId('qwen3.5-4b'));
  assert.equal(brainOfRecord(R.qwen), 'local:qwen3.5-4b');
  assert.equal(brainOfRecord(R.pcc), PCC_ID, 'a private-cloud deep turn is the private cloud even with answeredBy qwen');
  assert.equal(brainOfRecord({ ...R.gemma, route: { deepBrain: 'pcc' } }), PCC_ID, 'the route wins over the local model field');
  assert.equal(brainOfRecord({ answeredBy: 'qwen', route: { deepBrain: 'cloud-pro' } }), CLOUD_PRO_ID);
  assert.equal(brainOfRecord(R.paid), 'paid:gemini-4-neon'); assert.equal(brainOfRecord({ answeredBy: 'qwen', route: { deepBrain: 'paid', paidSpend: { model: 'claude-sonnet-5-5' } } }), 'paid:claude-sonnet-5-5'); assert.equal(brainOfRecord({ answeredBy: 'qwen', route: { deepBrain: 'paid' } }), 'paid');
  assert.equal(brainOfRecord(R.grok), GROK_ID, 'a realtime mode wins whatever answeredBy says'); assert.equal(brainOfRecord(R.live), GEMINI_LIVE_ID); assert.equal(brainOfRecord(R.livePaid), GEMINI_LIVE_ID);
  assert.equal(brainOfRecord({ mode: 'local', answeredBy: 'none', localModel: 'gemma4-e4b' }), null); assert.equal(brainOfRecord({ answeredBy: null }), null); assert.equal(brainOfRecord({}), null);
  assert.equal(brainOfRecord({ answeredBy: 'pcc' }), PCC_ID);
  // names follow who answered
  assert.equal(brainName(brainOfRecord(R.gemma)), nameOf(gemma)); assert.ok(!/qwen/i.test(brainName(brainOfRecord(R.gemma))!), `a Gemma row never reads Qwen: ${brainName(brainOfRecord(R.gemma))}`);
  assert.equal(brainName(brainOfRecord(R.qwen)), nameOf(qwen)); assert.equal(brainName(PCC_ID), 'Private cloud'); assert.ok(!/qwen/i.test(brainName(PCC_ID)!));
  assert.equal(brainName(APPLE_ID), 'Apple on this Mac'); assert.equal(brainName(CLOUD_PRO_ID), 'Cloud Pro'); assert.equal(brainName(GROK_ID), 'Grok Realtime'); assert.equal(brainName(GEMINI_LIVE_ID), 'Gemini Live');
  assert.equal(brainName(paidBrainId(paid.id)), paid.label); assert.equal(brainName('paid:not-a-model'), 'not-a-model'); assert.equal(brainName('local:future-model'), 'future-model');
  assert.equal(brainName(null), null); assert.equal(brainName(undefined), null); assert.equal(brainName('nonsense'), null);
});

proves({ ...C, id: 'v6889.s9.contract.countByBrain_over_records_of_five_brains_lists_five_and_filters_by_one', sourceRef: 'brains/brainList.ts countByBrain, brainList' }, () => {
  const records = [R.apple, R.apple, R.gemma, R.gemma, R.gemma, R.qwen, R.pcc, R.paid, R.grok, { answeredBy: 'none' }];
  const counts = countByBrain(records);
  assert.deepEqual(counts, { [APPLE_ID]: 2, 'local:gemma4-e4b': 3, 'local:qwen3.5-4b': 1, [PCC_ID]: 1, 'paid:gemini-4-neon': 1, [GROK_ID]: 1 }, 'a record no brain answered is not counted');
  const l = brainList({ counts }), ids = l.filter(b => b.hasNumbers).map(b => b.id);
  assert.deepEqual(new Set(ids), new Set([APPLE_ID, PCC_ID, 'local:gemma4-e4b', 'local:qwen3.5-4b', 'paid:gemini-4-neon', GROK_ID]));
  // picking one filters the records to it
  const picked = records.filter(r => brainOfRecord(r) === 'local:gemma4-e4b'); assert.equal(picked.length, 3); assert.ok(picked.every(r => brainName(brainOfRecord(r)) === nameOf(gemma)));
  assert.deepEqual(countByBrain([]), {});
});

/* ── (b) the Controls masters ── */
// the launcher's consent routes, made up: arm/disarm keep a set; GET lists what is armed with the scopes it was armed with
const armed = new Map<string, string[] | undefined>(), calls: string[] = [];
setNativeTransportForTests((async (input: string, init?: RequestInit) => {
  const url = String(input), body = init?.body ? JSON.parse(String(init.body)) : {};
  if (url.endsWith('/tai/native/consent/arm')) { calls.push(`arm:${body.capability}`); armed.set(body.capability, body.scopes); return Response.json({ ok: true, expiresAt: null, standing: true }); }
  if (url.endsWith('/tai/native/consent/disarm')) { calls.push(`disarm:${body.capability}`); const was = armed.delete(body.capability); return Response.json({ ok: true, wasArmed: was }); }
  if (url.endsWith('/tai/native/consent')) return Response.json({ capabilities: [...armed].map(([id, scopes]) => ({ id, scopes })), log: [] });
  return Response.json({ ok: true });
}) as typeof fetch);

function reset() { localStorage.clear(); resetPaidChoiceForTests(); armed.clear(); calls.length = 0; }
const swOn = (m: string) => masterOf(m as never).switches.filter(s => s.on()).map(s => s.id);

try {
  await provesAsync({ ...C, id: 'v6889.s9.contract.every_master_is_one_pill_over_switches_that_exist', sourceRef: 'capabilities/controls.ts CONTROL_MASTERS' }, async () => {
    reset();
    assert.deepEqual(CONTROL_MASTERS.map(m => m.id), ['zero-egress', 'spending', 'files', 'outside', 'own', 'hands', 'microphone', 'camera', 'cloud-see']);
    for (const m of CONTROL_MASTERS) { assert.ok(m.title && m.says && m.switches.length, m.id); assert.equal(new Set(m.switches.map(s => s.id)).size, m.switches.length, `${m.id}: no switch twice`); }
    assert.ok(Object.isFrozen(CONTROL_MASTERS));
  });

  await provesAsync({ ...C, id: 'v6889.s9.contract.files_off_turns_off_and_remembers_exactly_the_switches_that_were_on_and_on_restores_those', sourceRef: 'capabilities/controls.ts setMaster' }, async () => {
    reset();
    const sw = masterOf('files').switches; assert.deepEqual(sw.map(s => s.id), ['cap:files.save-folder', 'cap:files.documents', 'cap:minutes.notes-send', 'cap:scribe.start']);
    // two on, two off
    setCapabilitySwitch('files.save-folder', true); setCapabilitySwitch('files.documents', true); setCapabilitySwitch('minutes.notes-send', false); setCapabilitySwitch('scribe.start', false);
    assert.deepEqual(swOn('files'), ['cap:files.save-folder', 'cap:files.documents']); assert.equal(masterOn('files'), true); assert.deepEqual(masterCount('files'), { on: 2, of: 4 });
    const turnedOff = await setMaster('files', false);
    assert.deepEqual(turnedOff.sort(), ['cap:files.documents', 'cap:files.save-folder']); assert.deepEqual(swOn('files'), []); assert.equal(masterOn('files'), false); assert.deepEqual(masterCount('files'), { on: 0, of: 4 });
    assert.deepEqual(rememberedOf('files').sort(), ['cap:files.documents', 'cap:files.save-folder']); assert.ok(taiPrefGet(REMEMBERED_KEY)?.includes('files.save-folder'));
    const back = await setMaster('files', true);
    assert.deepEqual(back.sort(), ['cap:files.documents', 'cap:files.save-folder']); assert.deepEqual(swOn('files'), ['cap:files.save-folder', 'cap:files.documents'], 'the same two are on');
    assert.equal(capabilitySwitchOn('minutes.notes-send'), false, 'the one that was off stays off'); assert.equal(capabilitySwitchOn('scribe.start'), false);
    assert.deepEqual(rememberedOf('files'), [], 'what was remembered is used up');
    // the ledger-backed ones were disarmed going off and armed again going on
    assert.ok(calls.includes('disarm:save-folder') && calls.includes('disarm:documents-write') && calls.includes('arm:save-folder') && calls.includes('arm:documents-write'), JSON.stringify(calls));
    assert.ok(armed.has('save-folder') && armed.has('documents-write'));
  });

  await provesAsync({ ...C, id: 'v6889.s9.contract.the_ledger_scopes_a_switch_had_come_back_with_it', sourceRef: 'capabilities/controls.ts setMaster (scopesOf)' }, async () => {
    reset();
    setCapabilitySwitch('files.save-folder', true); setCapabilitySwitch('files.documents', false); setCapabilitySwitch('minutes.notes-send', false); setCapabilitySwitch('scribe.start', false);
    armed.set('save-folder', ['/Made/Up/Folder']);
    await setMaster('files', false); armed.clear();
    await setMaster('files', true);
    assert.deepEqual(armed.get('save-folder'), ['/Made/Up/Folder'], 'armed again with the scopes it had');
  });

  await provesAsync({ ...C, id: 'v6889.s9.contract.on_with_nothing_remembered_turns_on_the_switches_that_are_on_by_default', sourceRef: 'capabilities/controls.ts setMaster (byDefault)' }, async () => {
    reset();
    for (const id of ['files.save-folder', 'files.documents', 'minutes.notes-send', 'scribe.start']) setCapabilitySwitch(id, false);
    assert.equal(masterOn('files'), false); assert.deepEqual(rememberedOf('files'), []);
    await setMaster('files', true);
    assert.deepEqual(swOn('files').sort(), masterOf('files').switches.filter(s => s.byDefault).map(s => s.id).sort(), 'only the by-default ones');
    assert.equal(capabilitySwitchOn('scribe.start'), true, 'scribe.start is by default');
    // spending's by-default list is empty, and the Hub (an ability that starts off) reads off on fresh prefs
    assert.deepEqual(masterOf('spending').switches.filter(s => s.byDefault), []);
    assert.equal(masterOf('spending').switches.find(s => s.id === 'cap:hub.escalate')!.on(), false, 'a default-off ability is on only when it is in the on list');
  });

  await provesAsync({ ...C, id: 'v6889.s9.contract.acts_on_her_own_turns_abilities_to_asks_first_and_back', sourceRef: 'capabilities/controls.ts own master' }, async () => {
    reset();
    for (const id of ['mac.app.open', 'mac.media.control']) setCapabilityAsksFirst(id, false);
    setCapabilityAsksFirst('mac.media.play', true); setCapabilityAsksFirst('mac.browser.open', true);
    assert.equal(capabilityOnHerOwn('mac.app.open'), true); assert.equal(masterOn('own'), true);
    await setMaster('own', false);
    for (const id of ['mac.app.open', 'mac.media.control', 'mac.media.play', 'mac.browser.open']) assert.equal(capabilityOnHerOwn(id), false, `${id} asks first`);
    assert.equal(masterOn('own'), swOn('own').includes('pref:letTaiDecide'), 'the read-on-her-own pref is part of it');
    await setMaster('own', true);
    assert.equal(capabilityOnHerOwn('mac.app.open'), true, 'back on her own'); assert.equal(capabilityOnHerOwn('mac.media.control'), true);
    assert.equal(capabilityOnHerOwn('mac.media.play'), false, 'one that asked first stays asking first'); assert.equal(capabilityOnHerOwn('mac.browser.open'), false);
  });

  await provesAsync({ ...C, id: 'v6889.s9.contract.zero_egress_is_inverted_on_remembers_the_cloud_switches_that_were_on_and_turns_them_off_and_off_restores_them', sourceRef: 'capabilities/controls.ts zero-egress master' }, async () => {
    reset();
    saveCloudPrefs({ appleCloud: true, autoEscalate: true, macgptShare: false, zeroEgress: false });
    setCapabilitySwitch('web.search', true); setCapabilitySwitch('retrieval.weather', false);
    assert.equal(masterOn('zero-egress'), false);
    const wasOn = swOn('zero-egress'); assert.ok(wasOn.includes('cloud:appleCloud') && wasOn.includes('cloud:autoEscalate') && wasOn.includes('cap:web.search') && !wasOn.includes('cloud:macgptShare'));
    await setMaster('zero-egress', true);
    assert.equal(loadCloudPrefs().zeroEgress, true); assert.equal(masterOn('zero-egress'), true);
    assert.equal(loadCloudPrefs().appleCloud, false); assert.equal(loadCloudPrefs().autoEscalate, false); assert.equal(capabilitySwitchOn('web.search'), false, 'the web switch is off'); assert.equal(paidChoice(), null);
    assert.deepEqual(rememberedOf('zero-egress').sort(), [...wasOn].sort());
    await setMaster('zero-egress', false);
    assert.equal(loadCloudPrefs().zeroEgress, false); assert.equal(masterOn('zero-egress'), false);
    assert.equal(loadCloudPrefs().appleCloud, true); assert.equal(loadCloudPrefs().autoEscalate, true); assert.equal(loadCloudPrefs().macgptShare, false, 'the one that was off stays off');
    assert.equal(capabilitySwitchOn('web.search'), true); assert.equal(capabilitySwitchOn('retrieval.weather'), false);
    assert.deepEqual(rememberedOf('zero-egress'), []);
  });

  await provesAsync({ ...C, id: 'v6889.s9.contract.zero_egress_with_nothing_on_sets_and_clears_and_off_turns_nothing_back_on', sourceRef: 'capabilities/controls.ts setMaster (inverted, none on)' }, async () => {
    reset();
    saveCloudPrefs({ appleCloud: false, autoEscalate: false, macgptShare: false }); for (const id of ['web.search', 'retrieval.weather']) setCapabilitySwitch(id, false);
    await setMaster('zero-egress', true); assert.equal(loadCloudPrefs().zeroEgress, true);
    await setMaster('zero-egress', false); assert.equal(loadCloudPrefs().zeroEgress, false);
    assert.equal(loadCloudPrefs().appleCloud, false, 'nothing was on when Zero-egress went on, so turning it off turns nothing back on');
    assert.equal(loadCloudPrefs().autoEscalate, false); assert.equal(loadCloudPrefs().macgptShare, false);
  });

  await provesAsync({ ...C, id: 'v6889.s9.contract.subscribeControls_fires_on_a_change_and_stops_when_unsubscribed', sourceRef: 'capabilities/controls.ts subscribeControls' }, async () => {
    reset(); let n = 0; const off = subscribeControls(() => { n++; });
    setCapabilitySwitch('web.fetch', false); assert.ok(n >= 1, 'a switch changing fires it');
    const before = n; saveCloudPrefs({ macgptShare: true }); assert.ok(n > before, 'a cloud setting changing fires it');
    const b2 = n; await setMaster('hands', true); assert.ok(n > b2, 'a master fires it');
    off(); const b3 = n; setCapabilitySwitch('web.fetch', true); assert.equal(n, b3, 'unsubscribed: silent');
  });
} finally { setNativeTransportForTests(null); }

finishEvidenceSuite('v6889-s9-contract');
