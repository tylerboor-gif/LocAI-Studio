// v6.8.8.9 session 9, Gate S (Lane S), mounted: Abilities › Controls, the board Ty approved ("Abilities › Controls", 12-18).
// S1 "All" becomes "Controls" with four readouts on top, the other areas as they were; S2/S3 each master throws its switches and
// brings back the ones that were on; a pill and its ability's card are one state; S4 Zero-egress dims the cloud group with one
// line and still overrides a cloud switch at the dispatcher; S5 the brain in the seat is the side rail's Deep brain setting,
// a brain with no parameters reads so (no slider); S6 "Hey TIA" and its quiet-hours line are on the Microphone card and
// nowhere else, and the voice settings differ only by them; S9 the Governor's model advice is a switch under Brains & Hub, off,
// and its tool is absent while it is off; S10 the private cloud's card reads fm serve, never "Needs setting up" while it
// answers. The real components and stores; the launcher is a stand-in transport (the consent ledger, made up); no Mac, no
// model, no network, nothing reads today's date. $0.
import '../support/setup';
import { setPaidBrainAllowed, PAID_CARD_OFF_NOTE, PAID_CARD_ZERO_EGRESS_NOTE } from '../../src/utils/tai/brains/paidBrainPrefs';
import { paidReadiness } from '../../src/utils/tai/brains/paidBrain';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiControls, LOCAL_MASTERS, ZERO_EGRESS_DIMS_LINE, BrainInTheSeat } from '../../src/components/TaiControls';
import { TaiCapabilitiesWorkspace } from '../../src/components/TaiCapabilitiesWorkspace';
import { TaiCapabilitiesView } from '../../src/components/TaiCapabilitiesView';
import { TaiVoiceEngines } from '../../src/components/TaiVoiceEngines';
import { masterOf, masterOn, type MasterId } from '../../src/utils/tai/capabilities/controls';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setDispatchInputsForTests, resetDispatcherForTests, dispatchCapability, dispatchSnapshot } from '../../src/utils/tai/capabilities/dispatch';
import { resolveTaiCapabilities, loadCapabilityInputs, pccReadiness, type ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS, loadCloudPrefs, saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { capabilitySwitchOn, loadShortcutPrefs, resetShortcutPrefsForTests, setCapabilitySwitch } from '../../src/utils/tai/shortcutPrefs';
import { resetPaidChoiceForTests, paidChoice } from '../../src/utils/tai/brains/paidChoice';
import { loadDeepBrainChoice } from '../../src/utils/tai/brains/deepSeat';
import { HEY_TIA_LABEL, resetHeyTiaForTests, heyTiaOn } from '../../src/utils/tai/ambient/heyTia';
import { armAmbient, getAmbient, resetAmbientForTests } from '../../src/utils/tai/ambient/ambient';
import { setStandingTransportForTests } from '../../src/utils/tai/standing/client';
import { GOVERNOR_ADVICE_ID, GOVERNOR_ADVICE_TOOL_NAME, GOVERNOR_OFF_NOTE, governorAdviceTools, runGovernorAdvice } from '../../src/utils/tai/capabilities/governorAdvice';
import type { TaiResponderContext } from '../../src/utils/tai/responder';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };

/* ── the launcher, made up: the consent ledger keeps what is armed; the local models' status lists both as installed ── */
const armed = new Map<string, string[] | undefined>(), calls: string[] = [];
let armFails = false;
setNativeTransportForTests((async (input: string, init?: RequestInit) => {
  const url = String(input), body = init?.body ? JSON.parse(String(init.body)) : {};
  if (url.endsWith('/tai/native/consent/arm')) { calls.push(`arm:${body.capability}`); if (armFails) return Response.json({ error: 'The consent ledger could not keep it.' }, { status: 500 }); armed.set(body.capability, body.scopes); return Response.json({ ok: true, expiresAt: null, standing: true }); }
  if (url.endsWith('/tai/native/consent/disarm')) { calls.push(`disarm:${body.capability}`); const was = armed.delete(body.capability); return Response.json({ ok: true, wasArmed: was }); }
  if (url.endsWith('/tai/native/consent')) return Response.json({ capabilities: [...armed].map(([id, scopes]) => ({ id, kind: 'standing', standing: true, armed: true, ...(scopes ? { scopes } : {}) })), log: [] });
  return Response.json({}, { status: 404 });
}) as typeof fetch);
globalThis.fetch = (async (input: RequestInfo | URL) => {
  const url = String(input);
  if (url.endsWith('/launcher/tai/local/status')) return Response.json({ state: 'stopped', configured: { profiles: [{ key: 'qwen3.5-4b', pythonExists: true, modelExists: true }, { key: 'gemma4-e4b', pythonExists: true, modelExists: true }] } });
  return Response.json({}, { status: 404 });
}) as typeof fetch;
setStandingTransportForTests((async () => ({ ok: false, status: 404, json: async () => ({}) }) as Response) as typeof fetch);

const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
let pcc: ResolverInputs['pcc'] = { state: 'ready', reason: null };
const inputs = (): ResolverInputs => ({ asOf: 1_900_000_000_000, native: { apps: { senses: { state: 'ready', modules: [
  mod('calendar', { operations: ['calendars', 'upcoming', 'create', 'deleteCreated', 'requestAccess'], permission: { calendar: 'granted' } }), mod('apps', { operations: ['open', 'find', 'openURL', 'browsers'] }), mod('media', { operations: ['control', 'play'] })] } } } as never,
  consent: { capabilities: [...armed.keys()].map(id => ({ id, kind: 'standing', armed: true, standing: true, canStand: true })) } as never, shortcuts: loadShortcutPrefs(), cloud: loadCloudPrefs(),   // v6.8.8.10 s2 (Gate A, rule 19): the stand-in ledger's armed consents are what the snapshot reads (the three Desktop Bridge switches are on only with theirs armed)
   reserved: { 'TAI Save to Notes': true, 'TAI Read Note': true, 'TAI Cloud': true, 'TAI ChatGPT': false }, navigator: true, pcc });

function fresh() {
  localStorage.clear(); resetShortcutPrefsForTests(); resetPaidChoiceForTests(); resetHeyTiaForTests(); resetAmbientForTests(); saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS });
  armed.clear(); calls.length = 0; armFails = false; pcc = { state: 'ready', reason: null };
  resetDispatcherForTests(); setDispatchInputsForTests(inputs);
}
const q = (sel: string, within: ParentNode = document) => within.querySelector(sel) as HTMLElement | null, qa = (sel: string, within: ParentNode = document) => [...within.querySelectorAll(sel)] as HTMLElement[];
const click = async (el: Element | null) => { assert.ok(el, 'the control is there'); await act(async () => { (el as HTMLElement).click(); await new Promise(r => setTimeout(r, 80)); }); await settle(60); };
const mount = async (node: React.ReactElement) => { const host = document.createElement('div'); document.body.append(host); const root = createRoot(host); await act(async () => { root.render(node); await new Promise(r => setTimeout(r, 120)); }); await settle(80); return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } }; };
const master = (h: ParentNode, id: MasterId) => q(`[data-tai-control-master="${id}"]`, h)!;
const masterSwitch = (h: ParentNode, id: MasterId) => q('.ui-card-head [role="switch"]', master(h, id));
const pill = (h: ParentNode, sw: string, within?: ParentNode) => q(`[data-tai-control-switch="${sw}"]`, within ?? h);
const pressed = (h: ParentNode, id: MasterId) => qa('[data-tai-control-switch]', master(h, id)).filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.dataset.taiControlSwitch).sort();

try {
  await provesAsync({ ...C, id: 'v6889.s9.s1.all_becomes_controls_with_four_readouts_the_eight_masters_and_the_cloud_group_and_the_other_areas_stay', sourceRef: 'TaiCapabilitiesView ABILITY_GROUPS (controls); TaiCapabilitiesWorkspace (opens on Controls); TaiControls' }, async () => {
    fresh(); const m = await mount(<TaiCapabilitiesWorkspace vision={<section data-tai-vision-preferences>Vision</section>} />);
    try {
      const tabs = qa('.tai-ability-tabs [role="tab"]', m.host);
      assert.deepEqual(tabs.map(t => t.textContent), ['Controls', 'Decides', 'Accounts', 'This Mac', 'Web', 'Brains & Hub', 'On her own', 'Keep', 'Automations', 'Files she can read'], '"All" is "Controls"; the other areas stay');
      assert.equal(tabs.find(t => t.getAttribute('aria-selected') === 'true')?.textContent, 'Controls', 'Abilities opens on Controls');
      assert.deepEqual(qa('[data-tai-readout]', m.host).map(r => r.querySelector('.ui-stat-label')?.textContent), ['Leaves this Mac', 'Can spend money', 'Acts without asking', 'Listening'], 'four readouts on top');
      assert.deepEqual(qa('[data-tai-controls-group="local"] [data-tai-control-master]', m.host).map(c => c.dataset.taiControlMaster), [...LOCAL_MASTERS], 'TIA on this Mac: the eight masters in the board\'s order');
      for (const id of LOCAL_MASTERS) {
        const c = master(m.host, id); assert.ok(masterSwitch(m.host, id), `${id}: its toggle on the title line`);
        assert.equal(q('.ui-card-title', c)?.textContent, masterOf(id).title); assert.equal(q('.ui-card-text', c)?.textContent, masterOf(id).says, `${id}: one plain sentence under it`);
        assert.equal(q(':scope > .ui-card-foot', c)?.textContent, `Changes: ${masterOf(id).changes}`, `${id}: where its switches live`);
        assert.equal(qa('[data-tai-control-switch]', c).length, masterOf(id).switches.length, `${id}: its switches as pills`);
      }
      assert.deepEqual(qa('[data-tai-controls-group="cloud"] .ui-card-title', m.host).map(t => t.textContent), ['What they may see', 'What they may do', 'What they may spend', 'What she learns from them'], 'Cloud and paid brains: four cards');
      assert.ok(q('[data-tai-controls-group="seat"]', m.host), 'the brain in the seat');
      assert.equal(qa('[data-tai-capabilities] [data-tai-capability]', m.host).length, 0, 'Controls is the masters, not every ability card');
      assert.equal(q('[data-tai-vision-preferences]', m.host), null, 'the Vision fold is under This Mac');
      await click(tabs.find(t => t.textContent === 'This Mac')!); assert.equal(qa('[data-tai-vision-preferences]', m.host).length, 1, 'there it is, once');
    } finally { await m.unmount(); }
  });

  await provesAsync({ ...C, id: 'v6889.s9.s3.each_master_turns_its_switches_off_and_back_on_brings_back_the_ones_that_were_on', sourceRef: 'TaiControls MasterCard → capabilities/controls.ts setMaster (remember what was on)' }, async () => {
    for (const id of [...LOCAL_MASTERS.filter(x => x !== 'zero-egress'), 'cloud-see'] as MasterId[]) {
      fresh();
      // a made-up mix: the first switch on, every other one after it alternately off and on
      const sw = masterOf(id).switches, want = sw.filter((_, i) => i % 2 === 0).map(s => s.id).sort();
      for (const [i, s] of sw.entries()) await s.set(i % 2 === 0);
      const m = await mount(<TaiControls />);
      try {
        assert.equal(masterOn(id), true, `${id}: on before`); assert.deepEqual(pressed(m.host, id), want, `${id}: the pills show what is on`);
        assert.equal(masterSwitch(m.host, id)!.getAttribute('aria-checked'), 'true');
        await click(masterSwitch(m.host, id));
        assert.equal(masterOn(id), false, `${id}: off`); assert.deepEqual(pressed(m.host, id), [], `${id}: every switch off`); assert.equal(masterSwitch(m.host, id)!.getAttribute('aria-checked'), 'false');
        await click(masterSwitch(m.host, id));
        assert.equal(masterOn(id), true, `${id}: on again`); assert.deepEqual(pressed(m.host, id), want, `${id}: the same ones are back, and only those`);
      } finally { await m.unmount(); }
    }
  });

  await provesAsync({ ...C, id: 'v6889.s9.s3.zero_egress_on_turns_the_ways_out_off_and_off_brings_back_those_that_were_on', sourceRef: 'TaiControls → setMaster(zero-egress) (inverted)' }, async () => {
    fresh(); saveCloudPrefs({ appleCloud: true, autoEscalate: false, macgptShare: true }); setCapabilitySwitch('retrieval.weather', true); setCapabilitySwitch('web.search', false);
    const m = await mount(<TaiControls />);
    try {
      const before = pressed(m.host, 'zero-egress'); assert.deepEqual(before, ['cap:retrieval.weather', 'cloud:appleCloud', 'cloud:macgptShare']);
      assert.equal(q('[data-tai-readout="leaves"] .ui-stat-value', m.host)!.textContent, '3 ways out');
      await click(masterSwitch(m.host, 'zero-egress'));
      assert.equal(loadCloudPrefs().zeroEgress, true); assert.deepEqual(pressed(m.host, 'zero-egress'), [], 'every way out is off');
      assert.equal(q('[data-tai-readout="leaves"] .ui-stat-value', m.host)!.textContent, 'Nothing'); assert.equal(q('[data-tai-master-chip]', master(m.host, 'zero-egress'))!.textContent, 'On: nothing leaves');
      await click(masterSwitch(m.host, 'zero-egress'));
      assert.equal(loadCloudPrefs().zeroEgress, false); assert.deepEqual(pressed(m.host, 'zero-egress'), before, 'the ones that were on are back');
    } finally { await m.unmount(); }
  });

  await provesAsync({ ...C, id: 'v6889.s9.s2.a_pill_and_its_ability_card_are_one_state', sourceRef: 'TaiControls Pills (ControlSwitch.on/set) ↔ TaiCapabilitiesView card (resolver snapshot, setCapabilitySwitch, RunsChoice)' }, async () => {
    fresh();
    // the Weather pill off → its card reads off
    let m = await mount(<TaiControls />);
    try { await click(pill(m.host, 'cap:retrieval.weather', master(m.host, 'zero-egress'))); assert.equal(capabilitySwitchOn('retrieval.weather'), false); } finally { await m.unmount(); }
    m = await mount(<TaiCapabilitiesView />);
    try {
      const card = q('[data-tai-capability="retrieval.weather"]', m.host)!; assert.equal(card.dataset.enabled, 'off', 'its card reads off');
      await click(q('.ui-card-head [role="switch"]', card)); assert.equal(q('[data-tai-capability="retrieval.weather"]', m.host)!.dataset.enabled, 'on', 'turned on from its card');
      // "Open an app": the card's On her own, then the pill
      const choice = () => q('[role="radiogroup"]', q('[data-tai-capability="mac.app.open"]', m.host)!)!;
      await click(q('[data-segment="own"]', choice()));
    } finally { await m.unmount(); }
    m = await mount(<TaiControls />);
    try {
      assert.equal(pill(m.host, 'cap:retrieval.weather', master(m.host, 'zero-egress'))!.getAttribute('aria-pressed'), 'true', 'the pill reads the card\'s change');
      const own = pill(m.host, 'own:mac.app.open', master(m.host, 'own'))!; assert.equal(own.getAttribute('aria-pressed'), 'true', 'On her own on the card is the lit pill');
      await click(own); assert.equal(own.getAttribute('aria-pressed'), 'false');
    } finally { await m.unmount(); }
    m = await mount(<TaiCapabilitiesView />);
    try { assert.equal(q('[aria-checked="true"]', q('[role="radiogroup"]', q('[data-tai-capability="mac.app.open"]', m.host)!)!)!.dataset.segment, 'ask', 'the pill off is Asks first on its card'); } finally { await m.unmount(); }
  });

  await provesAsync({ ...C, id: 'v6889.s9.s4.zero_egress_dims_the_cloud_group_with_one_line_and_still_overrides_a_cloud_switch', sourceRef: 'TaiControls cloud section (data-dimmed, ZERO_EGRESS_DIMS_LINE, disabled pills) · capabilities/dispatch.ts refusalFor (Zero-egress)' }, async () => {
    fresh(); const m = await mount(<TaiControls />);
    try {
      const cloud = () => q('[data-tai-controls-group="cloud"]', m.host)!;
      assert.equal(cloud().dataset.dimmed, 'false'); assert.equal(q('[data-tai-cloud-dimmed-line]', m.host), null);
      await click(masterSwitch(m.host, 'zero-egress'));
      assert.equal(cloud().dataset.dimmed, 'true', 'dimmed'); assert.equal(q('[data-tai-cloud-dimmed-line]', m.host)!.textContent, ZERO_EGRESS_DIMS_LINE, 'with one line');
      assert.ok(qa('[data-tai-control-switch]', cloud()).length > 0 && qa('[data-tai-control-switch]', cloud()).every(b => (b as HTMLButtonElement).disabled), 'its pills are kept as they are');
      assert.equal((masterSwitch(m.host, 'cloud-see') as HTMLButtonElement).disabled, true, 'what they may see cannot be turned on past it');
      // a cloud switch turned on from its own card is still refused where it runs
      setCapabilitySwitch('retrieval.weather', true);
      resetDispatcherForTests(); setDispatchInputsForTests(inputs);
      const r = await dispatchCapability({ id: 'retrieval.weather', args: { latitude: 1, longitude: 2 }, requestedBy: 'owner-intent', exec: async () => ({ value: 'made up' }) });
      assert.equal(r.status, 'refused'); assert.match(r.reason, /Zero-egress is on, so nothing leaves this Mac/);
      // v6.8.8.10 s5 (Z0.2, rule 19; was: the pill chooses nothing under Zero-egress): it is chosen at once, says why it will not answer, and does not answer
      await click(q('[data-tai-seat-pill="paid:gemini"]', m.host)); assert.ok(paidChoice(), 'chosen'); assert.equal(q('[data-tai-seat-note]', m.host)!.textContent, PAID_CARD_ZERO_EGRESS_NOTE);
      const ready = paidReadiness(); assert.ok(!ready.ready && ready.why === 'switch-off', 'it may not answer');
      await click(masterSwitch(m.host, 'zero-egress')); assert.equal(cloud().dataset.dimmed, 'false', 'off: no longer dimmed');
    } finally { await m.unmount(); }
  });

  await provesAsync({ ...C, id: 'v6889.s9.s5.the_brain_in_the_seat_is_the_deep_brain_setting_and_a_brain_with_no_parameters_says_so', sourceRef: 'TaiControls BrainInTheSeat → deepSeat.saveDeepBrain / loadDeepBrainChoice, paidChoice; modelConfig localControls (read only)' }, async () => {
    fresh(); const m = await mount(<BrainInTheSeat />);
    try {
      assert.deepEqual(qa('[data-tai-seat-pill]', m.host).map(p => p.textContent), ['Private cloud', 'Cloud Pro', 'Qwen 3.5 4B', 'Gemma 4 E4B', 'Paid: Gemini', 'Paid: Claude'], 'the paid brains among the others');
      await click(q('[data-tai-seat-pill="gemma4-e4b"]', m.host)); assert.equal(loadDeepBrainChoice(), 'gemma4-e4b', 'the same setting the side rail holds');
      const params = q('[data-tai-seat-params="gemma4-e4b"]', m.host)!; assert.ok(params); assert.equal(params.dataset.provider, 'gemma', 'in her own tint');
      assert.deepEqual(qa('[data-tai-seat-param]', params).map(r => r.dataset.taiSeatParam), ['temperature', 'topP', 'topK']);
      assert.equal(qa('input', m.host).length, 0, 'read here; nothing that cannot move is drawn as a slider');
      await click(q('[data-tai-seat-pill="pcc"]', m.host)); assert.equal(loadDeepBrainChoice(), 'pcc');
      assert.equal(q('[data-tai-seat-params="none"] .ui-card-text', m.host)!.textContent, 'Set by Apple. Nothing here can move.');
      // v6.8.8.10 s5 (Z0.2): with Paid brain off the pill still chooses, and the card says why it will not answer
      await click(q('[data-tai-seat-pill="paid:gemini"]', m.host)); assert.ok(paidChoice(), 'chosen with the switch off'); assert.equal(q('[data-tai-seat-note]', m.host)!.textContent, PAID_CARD_OFF_NOTE);
      setPaidBrainAllowed(true);
      await click(q('[data-tai-seat-pill="paid:anthropic"]', m.host)); assert.equal(paidChoice() !== null, true, 'the paid brain chosen'); assert.equal(q('[data-tai-seat-note]', m.host)?.textContent ?? '', '', 'switch on: no note');
      assert.equal(q('[role="radio"][aria-checked="true"]', m.host)!.dataset.taiSeatPill, 'paid:anthropic');
      assert.match(q('[data-tai-seat-params="none"] .ui-card-text', m.host)!.textContent!, /on its card in Accounts/);
      await click(q('[data-tai-seat-pill="qwen3.5-4b"]', m.host)); assert.equal(paidChoice(), null, 'a free brain leaves the paid one'); assert.equal(loadDeepBrainChoice(), 'qwen3.5-4b');
    } finally { await m.unmount(); }
  });

  await provesAsync({ ...C, id: 'v6889.s9.s6.hey_tia_is_on_the_microphone_card_only_and_the_voice_settings_differ_only_by_it', sourceRef: 'TaiControls microphone master (setMaster → setHeyTia; disarmAmbient on off) with HeyTiaLine, QuietHoursRow; TaiVoiceEngines rows' }, async () => {
    fresh(); const v = await mount(<TaiVoiceEngines />);
    try {
      assert.deepEqual(qa('.ui-setting-label', v.host).map(l => l.textContent), ['Fallback Apple voice', 'First audio limit', 'Keep TIA ready while LocAI is open', 'Idle unload'], 'the rail\'s voice settings, less "Hey TIA" and its quiet hours, nothing else changed');
      assert.equal(qa('[role="switch"]', v.host).filter(s => s.getAttribute('aria-label') === HEY_TIA_LABEL).length, 0); assert.equal(q('[data-tai-quiet-hours-line]', v.host), null);
    } finally { await v.unmount(); }
    const m = await mount(<TaiControls />);
    try {
      const mic = master(m.host, 'microphone'); assert.ok(q('[data-tai-hey-tia="off"]', mic)); assert.ok(q('[data-tai-quiet-hours-line]', mic), 'its quiet-hours line is here');
      assert.equal(q('[data-tai-readout="listening"] .ui-stat-value', m.host)!.textContent, 'When you start');
      await click(masterSwitch(m.host, 'microphone')); assert.ok(calls.includes('arm:hey-tia'), 'his one yes, a standing consent'); assert.equal(heyTiaOn(), true);
      assert.ok(q('[data-tai-hey-tia="on"]', master(m.host, 'microphone'))); assert.equal(q('[data-tai-readout="listening"] .ui-stat-value', m.host)!.textContent, 'Always');
      await act(async () => { await armAmbient({ minutes: 5 }); }); assert.equal(getAmbient().armed, true); calls.length = 0;
      await click(pill(m.host, 'mic:hey-tia', master(m.host, 'microphone'))); assert.equal(heyTiaOn(), false);
      assert.ok(calls.includes('disarm:hey-tia') && calls.includes('disarm:ambient-listening'), `the yes ends and so does the listening on: ${calls.join(', ')}`); assert.equal(getAmbient().endedBy, 'owner');
      armFails = true; await click(masterSwitch(m.host, 'microphone')); assert.equal(heyTiaOn(), false, 'a refused yes is not claimed'); assert.ok(q('[data-tai-controls-problem]', m.host), 'it says so');
    } finally { await m.unmount(); }
  });

  await provesAsync({ ...C, id: 'v6889.s9.s9.the_governors_model_advice_is_a_switch_under_brains_off_and_its_tool_is_absent_while_off', sourceRef: 'capabilities/declared.ts retrieval.governor-advice (defaultOff); governorAdvice.ts governorAdviceTools, runGovernorAdvice; TaiCapabilitiesView abilityGroupOf' }, async () => {
    fresh();
    assert.deepEqual(governorAdviceTools(), [], 'off: no tool is offered');
    assert.deepEqual(await runGovernorAdvice({ task: 'A made-up coding task', context: { turnIndex: 1 } as TaiResponderContext, getEvidenceContext: () => ({}) as never }), { ran: false, note: GOVERNOR_OFF_NOTE }, 'a call while off runs nothing');
    const m = await mount(<TaiCapabilitiesView group="brains" />);
    try {
      const card = q(`[data-tai-capability="${GOVERNOR_ADVICE_ID}"]`, m.host)!; assert.ok(card, 'its card under Brains & Hub'); assert.equal(card.dataset.enabled, 'off', 'off by default');
      await click(q('.ui-card-head [role="switch"]', card));
    } finally { await m.unmount(); }
    assert.deepEqual(governorAdviceTools().map(t => t.function.name), [GOVERNOR_ADVICE_TOOL_NAME], 'on: the one tool');
    // on: one evidence card, the frozen preview, advice only (a stand-in Governor; the real dispatcher)
    const cards: Array<Record<string, unknown>> = [];
    const preview = { id: 'p-1', results: [{ snapshot: { eligibleModels: [{ id: 'made-up-a' }, { id: 'made-up-b' }] }, projection: { payload: { n: 2 } } }] };
    const governor = async () => ({ loadLab: async () => ({ preferences: { policy: {} } }), applePromotionOf: () => ({ stage: 'advisory' }), syncAppleCandidate: async () => true, currentAppleBuild: async () => 'x',
      previewAudition: () => preview, runAudition: async () => ({ id: 'a-1', results: [{ status: 'completed', explanation: 'Made-up model A suits it.', answers: [{ questionId: 'q1', value: 'made-up-a' }], snapshot: { id: 's-1' }, evidenceRefs: ['e-1'] }] }),
      APPLE: { id: 'apple' }, QWEN: { id: 'qwen' }, firstPassCandidate: () => 'qwen', governorFirstPass: () => ({ whenUnsure: 'ask' }) }) as never;
    const r = await runGovernorAdvice({ task: 'A made-up coding task', kind: 'build', context: { turnIndex: 1, currentTurnId: 'gov-1' } as TaiResponderContext, getEvidenceContext: () => ({}) as never,
      deps: { governor, ask: (async (req: { args: Record<string, unknown> }) => { cards.push(req.args); return { approved: true, args: req.args }; }) as never } });
    assert.equal(cards.length, 1, 'one evidence card'); assert.deepEqual(cards[0]!.eligibleModels, ['made-up-a', 'made-up-b']);
    assert.equal(r.ran, true); assert.match((r as { said: string }).said, /^Made-up model A suits it\.\nAdvisory only\. q1: made-up-a\. No Hub execution or provider call was started\.$/);
  });

  await provesAsync({ ...C, id: 'v6889.s9.s10.the_private_clouds_card_reads_fm_serve_never_needs_setting_up_while_it_answers', sourceRef: 'capabilities/resolve.ts pccReadiness, consentOf (cloud-pref), loadCapabilityInputs (pccStatus); TaiCapabilityRow AbilityStatus' }, async () => {
    fresh(); saveCloudPrefs({ appleCloud: false });   // the Deep brain on a model on this Mac: the lane's switch off, the private cloud still serving
    const of = () => resolveTaiCapabilities(inputs()).entries.find(e => e.id === 'cloud.apple-cloud')!;
    assert.equal(of().readiness, 'ready', 'fm serve is ready'); assert.notEqual(of().approval.policy, 'refused', 'its switch being off is not "needs setting up"'); assert.equal(of().enabled, false);
    const m = await mount(<TaiCapabilitiesView group="brains" />);
    try {
      const status = q('[data-tai-capability="cloud.apple-cloud"] [data-tai-ability-status]', m.host)!; assert.equal(status.dataset.taiAbilityStatus, 'ready'); assert.equal(status.textContent, 'Ready');
      assert.doesNotMatch(m.host.textContent!, /Needs setting up/);
    } finally { await m.unmount(); }
    pcc = { state: 'window-closed', reason: 'Its Terminal window was closed (made up).' }; assert.equal(of().readiness, 'not-ready'); assert.equal(of().readinessReason, 'Its Terminal window was closed (made up).');
    pcc = null; assert.equal(of().readiness, 'unknown', 'not read: Unknown, never a guess');
    assert.deepEqual(pccReadiness({ state: 'missing', reason: null }), { readiness: 'unavailable', reason: 'fm is not on this Mac.', source: 'fm serve (the launcher)' });
    saveCloudPrefs({ zeroEgress: true }); pcc = { state: 'ready', reason: null }; assert.equal(of().approval.policy, 'refused', 'Zero-egress still refuses it');
    // the live inputs read fm serve's state (a read only: nothing is sent to Apple)
    const live = await loadCapabilityInputs({ pccStatus: async () => ({ state: 'ready', reason: null }), listReserved: async () => [] });
    assert.deepEqual(live.pcc, { state: 'ready', reason: null });
    resetDispatcherForTests(); setDispatchInputsForTests(inputs); assert.ok((await dispatchSnapshot('cloud.apple-cloud')).entries.some(e => e.id === 'cloud.apple-cloud'));
  });
} finally { setDispatchInputsForTests(null); setNativeTransportForTests(null); setStandingTransportForTests(null); resetShortcutPrefsForTests(); resetHeyTiaForTests(); resetAmbientForTests(); }
finishEvidenceSuite('v6889 s9 Gate S: Abilities › Controls');
