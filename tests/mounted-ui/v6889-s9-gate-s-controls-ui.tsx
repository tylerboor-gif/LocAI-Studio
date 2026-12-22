// v6.8.8.9 session 9, Gate S (Lane S), mounted; rewritten for v6.8.8.11 session 5, Gate C2 (Ty 12-22, locked): Abilities ›
// Overview, four readouts and nine masters, in four rooms. S2/S3 each master throws its switches and brings back the ones that
// were on; a pill and its ability's row are one state; S4 Zero-egress dims "What cloud brains may see" with one line and still
// overrides a cloud switch at the dispatcher; S6 "Hey TIA" and its quiet-hours line are on the Microphone card and nowhere
// else; S9 the Governor's model advice is a switch under Advanced, off, and its tool is absent while it is off; S10 the private
// cloud's row reads fm serve, never "Needs setting up" while it answers. S5 (the brain in the seat) is gone from Abilities: the
// side rail owns it. The real components and stores; the launcher is a stand-in transport (the consent ledger, made up); no
// Mac, no model, no network, nothing reads today's date. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiControls, OVERVIEW_MASTERS, ZERO_EGRESS_DIMS_LINE } from '../../src/components/TaiControls';
import { TaiCapabilitiesWorkspace } from '../../src/components/TaiCapabilitiesWorkspace';
import { TaiCapabilitiesView } from '../../src/components/TaiCapabilitiesView';
import { TaiVoiceEngines } from '../../src/components/TaiVoiceEngines';
import { masterOf, masterOn, type MasterId } from '../../src/utils/tai/capabilities/controls';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setDispatchInputsForTests, resetDispatcherForTests, dispatchCapability, dispatchSnapshot } from '../../src/utils/tai/capabilities/dispatch';
import { resolveTaiCapabilities, loadCapabilityInputs, pccReadiness, type ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS, loadCloudPrefs, saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { capabilitySwitchOn, loadShortcutPrefs, resetShortcutPrefsForTests, setCapabilitySwitch } from '../../src/utils/tai/shortcutPrefs';
import { resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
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
  await provesAsync({ ...C, id: 'v6889.s9.s1.overview_has_four_readouts_and_the_nine_masters_in_four_rooms', sourceRef: 'TaiCapabilitiesWorkspace (opens on Overview); TaiControls OVERVIEW_MASTERS' }, async () => {
    fresh(); const m = await mount(<TaiCapabilitiesWorkspace />);
    try {
      const tabs = qa('.tai-ability-tabs [role="tab"]', m.host);
      assert.deepEqual(tabs.map(t => t.textContent), ['Overview', 'Permissions & Sources', 'Hands & Guardrails', 'Automations & Retention']);
      assert.equal(tabs.find(t => t.getAttribute('aria-selected') === 'true')?.textContent, 'Overview', 'Abilities opens on Overview');
      assert.deepEqual(qa('[data-tai-readout]', m.host).map(r => r.querySelector('.ui-stat-label')?.textContent), ['Leaves this Mac', 'Can spend money', 'Acts without asking', 'Listening'], 'four readouts on top');
      assert.deepEqual(qa('[data-tai-controls-group="masters"] [data-tai-control-master]', m.host).map(c => c.dataset.taiControlMaster), [...OVERVIEW_MASTERS]);
      for (const id of OVERVIEW_MASTERS) {
        const c = master(m.host, id); assert.ok(masterSwitch(m.host, id), `${id}: its toggle on the title line`);
        assert.equal(q('.ui-card-title', c)?.textContent, masterOf(id).title); assert.equal(q('.ui-card-text', c)?.textContent, masterOf(id).says, `${id}: one plain sentence under it`);
        assert.equal(q(':scope > .ui-card-foot', c)?.textContent, `Changes: ${masterOf(id).changes}`, `${id}: where its switches live`);
        assert.equal(qa('[data-tai-control-switch]', c).length, masterOf(id).switches.length, `${id}: its switches as pills`);
      }
      assert.equal(q('[data-tai-controls-group="seat"], [data-tai-controls-group="cloud"]', m.host), null, 'no brain in the seat, no second cloud cards');
      assert.equal(qa('[data-tai-capabilities] [data-tai-capability]', m.host).length, 0, 'Overview is the masters, not every ability row');
    } finally { await m.unmount(); }
  });

  await provesAsync({ ...C, id: 'v6889.s9.s3.each_master_turns_its_switches_off_and_back_on_brings_back_the_ones_that_were_on', sourceRef: 'TaiControls MasterCard → capabilities/controls.ts setMaster (remember what was on)' }, async () => {
    for (const id of OVERVIEW_MASTERS.filter(x => x !== 'zero-egress')) {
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
      await click(q('.tai-source-on [role="switch"]', card)); assert.equal(q('[data-tai-capability="retrieval.weather"]', m.host)!.dataset.enabled, 'on', 'turned on from its card');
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

  await provesAsync({ ...C, id: 'v6889.s9.s4.zero_egress_dims_what_cloud_brains_may_see_with_one_line_and_still_overrides_a_cloud_switch', sourceRef: 'TaiControls cloud-see card (ZERO_EGRESS_DIMS_LINE, disabled pills) · capabilities/dispatch.ts' }, async () => {
    fresh(); const m = await mount(<TaiControls />);
    try {
      const cloud = () => master(m.host, 'cloud-see');
      assert.equal(q('[data-tai-cloud-dimmed-line]', m.host), null);
      await click(masterSwitch(m.host, 'zero-egress'));
      assert.equal(q('[data-tai-cloud-dimmed-line]', cloud())!.textContent, ZERO_EGRESS_DIMS_LINE, 'with one line');
      assert.ok(qa('[data-tai-control-switch]', cloud()).length > 0 && qa('[data-tai-control-switch]', cloud()).every(b => (b as HTMLButtonElement).disabled), 'its pills are kept as they are');
      assert.equal((masterSwitch(m.host, 'cloud-see') as HTMLButtonElement).disabled, true, 'what they may see cannot be turned on past it');
      // a cloud switch turned on from its own row is still refused where it runs
      setCapabilitySwitch('retrieval.weather', true);
      resetDispatcherForTests(); setDispatchInputsForTests(inputs);
      const r = await dispatchCapability({ id: 'retrieval.weather', args: { latitude: 1, longitude: 2 }, requestedBy: 'owner-intent', exec: async () => ({ value: 'made up' }) });
      assert.equal(r.status, 'refused'); assert.match(r.reason, /Zero-egress is on, so nothing leaves this Mac/);
      await click(masterSwitch(m.host, 'zero-egress')); assert.equal(q('[data-tai-cloud-dimmed-line]', m.host), null, 'off: no longer dimmed');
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

  await provesAsync({ ...C, id: 'v6889.s9.s9.the_governors_model_advice_is_a_switch_under_advanced_off_and_its_tool_is_absent_while_off', sourceRef: 'capabilities/declared.ts retrieval.governor-advice (defaultOff); governorAdvice.ts governorAdviceTools, runGovernorAdvice; TaiCapabilitiesView abilityGroupOf' }, async () => {
    fresh();
    assert.deepEqual(governorAdviceTools(), [], 'off: no tool is offered');
    assert.deepEqual(await runGovernorAdvice({ task: 'A made-up coding task', context: { turnIndex: 1 } as TaiResponderContext, getEvidenceContext: () => ({}) as never }), { ran: false, note: GOVERNOR_OFF_NOTE }, 'a call while off runs nothing');
    const m = await mount(<TaiCapabilitiesView room="automations" />);
    try {
      assert.equal(q(`[data-tai-capability="${GOVERNOR_ADVICE_ID}"]`, m.host), null, 'not before Advanced is opened');
      await click(q('[data-tai-advanced-toggle]', m.host));
      const card = q(`[data-tai-capability="${GOVERNOR_ADVICE_ID}"]`, m.host)!; assert.ok(card, 'its row under Advanced'); assert.equal(card.dataset.enabled, 'off', 'off by default');
      await click(q('.tai-source-on [role="switch"]', card));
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
    const m = await mount(<TaiCapabilitiesView />);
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
finishEvidenceSuite('v6889 s9 Gate S: Abilities › Overview');
