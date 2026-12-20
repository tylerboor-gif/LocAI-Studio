// v6.8.6.2 Gate A — TaiCapability contract v1 and the resolver. The effect-class derivation table, the stricter-only
// rule, Unknown propagation, readiness mapped from broker manifests, the capability switches, spend refused, and a
// deterministic snapshot that references (never copies) model facts. Fixture inputs only: no launcher, $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { deriveApproval, EFFECT_POLICY, POLICY_RANK, policyEffect, SPEND_REFUSAL } from '../../src/utils/tai/capabilities/policy';
import { resolveTaiCapabilities, type ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { DECLARED_CAPABILITIES } from '../../src/utils/tai/capabilities/declared';
import { CAPABILITY_CONTRACT_VERSION, CONTRACT_VERSIONS } from '../../src/utils/tai/contracts';
import { BRAIN_MANIFESTS } from '../../src/utils/tai/brains/manifests';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, recordShortcutListing, resetShortcutPrefsForTests, setCapabilitySwitch, setLetTaiDecide, setShortcutApproval, setShortcutSwitch, letTaiDecide } from '../../src/utils/tai/shortcutPrefs';
import { proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: ['v6862.capability_contract'] };
const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
const native = (over: Record<string, unknown> = {}) => ({ apps: { senses: { state: 'ready', lastError: null, modules: [
  mod('calendar', { operations: ['requestAccess', 'upcoming', 'create', 'deleteCreated'], permission: { calendar: 'granted' } }),
  mod('spotlight', { operations: ['search'] }), mod('language', { operations: ['embed', 'identify', 'entities'] }), mod('imageSource', { operations: ['look', 'list'] }),
  mod('shortcuts', { operations: ['list', 'run', 'cancel', 'open'] }), ...((over.extra as never[]) ?? [])] }, voice: { state: 'ready', lastError: null, modules: [] } } });
const consent = (armed: Record<string, boolean | string[]>) => ({ capabilities: Object.entries(armed).map(([id, v]) => ({ id, kind: id === 'calendar-create' ? 'per-use' : 'standing', armed: v !== false, ...(Array.isArray(v) ? { scopes: v } : {}) })) as never[] });
const inputs = (o: Partial<ResolverInputs> = {}): ResolverInputs => ({ asOf: 1_800_000_000_000, native: native(), consent: consent({ 'calendar-read': true, spotlight: ['/Users/o/Music'], language: true }),
  shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: { 'TAI Save to Notes': true, 'TAI Read Note': true, 'TAI Cloud': true, 'TAI ChatGPT': false }, navigator: true, ...o });
const byId = (s: ReturnType<typeof resolveTaiCapabilities>, id: string) => s.entries.find(e => e.id === id)!;

proves({ ...C, id: 'v6862.a.contract_version', evidence: 'production-behavior', sourceRef: 'contracts/capability.ts (additive to CapabilityContract v1)' }, () => {
  assert.equal(CAPABILITY_CONTRACT_VERSION, 1);
  assert.equal(CONTRACT_VERSIONS.capability, 1, 'TaiCapability is additive to the same contract version');
});

proves({ ...C, id: 'v6862.a.derivation_table', evidence: 'production-behavior', sourceRef: 'capabilities/policy.ts deriveApproval / EFFECT_POLICY' }, () => {
  assert.equal(deriveApproval({ effect: 'read', consentInPlace: true }).policy, 'auto');
  assert.equal(deriveApproval({ effect: 'read', consentInPlace: false, existingCard: 'the weather card' }).policy, 'ask');
  assert.equal(deriveApproval({ effect: 'read', consentInPlace: false }).policy, 'refused');
  assert.equal(deriveApproval({ effect: 'create', ownerChoice: 'free' }).policy, 'free');
  assert.equal(deriveApproval({ effect: 'create', ownerChoice: 'ask' }).policy, 'ask');
  assert.equal(deriveApproval({ effect: 'create', defaultChoice: 'free' }).policy, 'free', 'a declared default when the owner has not chosen');
  assert.equal(deriveApproval({ effect: 'create' }).policy, 'ask', 'no choice and no default: ask');
  for (const e of ['send', 'delete'] as const) {
    assert.equal(deriveApproval({ effect: e }).policy, 'always-ask');
    assert.equal(deriveApproval({ effect: e, ownerChoice: 'free', consentInPlace: true }).policy, 'always-ask', `${e}: no remembered consent loosens it`);
    assert.equal(EFFECT_POLICY[e].rememberable, false);
  }
  const spend = deriveApproval({ effect: 'spend', ownerChoice: 'free' });
  assert.equal(spend.policy, 'refused'); assert.match(spend.source, /later build/); assert.equal(SPEND_REFUSAL, 'Spending arrives in a later build.');
  assert.equal(policyEffect('unknown'), 'send'); assert.equal(deriveApproval({ effect: 'unknown' }).policy, 'always-ask', 'unknown effect asks every time');
});

proves({ ...C, id: 'v6862.a.stricter_only', evidence: 'production-behavior', sourceRef: 'capabilities/policy.ts stricter()' }, () => {
  const order = Object.entries(POLICY_RANK).sort((a, b) => a[1] - b[1]).map(([k]) => k);
  assert.deepEqual(order, ['auto', 'free', 'ask', 'always-ask', 'refused']);
  for (const effect of ['read', 'create', 'send', 'delete', 'spend'] as const) for (const owner of ['auto', 'free', 'ask', 'always-ask', 'refused'] as const) {
    const base = deriveApproval({ effect, consentInPlace: true, defaultChoice: 'free' }), tightened = deriveApproval({ effect, consentInPlace: true, defaultChoice: 'free', ownerStricter: owner });
    assert.ok(POLICY_RANK[tightened.policy] >= POLICY_RANK[base.policy], `${effect}/${owner}: an owner approval never loosens`);
    assert.equal(tightened.policy, POLICY_RANK[owner] > POLICY_RANK[base.policy] ? owner : base.policy);
  }
});

resetShortcutPrefsForTests();
proves({ ...C, id: 'v6862.a.readiness_from_manifests', evidence: 'production-behavior', sourceRef: 'capabilities/resolve.ts readinessOf (broker manifest shape)' }, () => {
  const s = resolveTaiCapabilities(inputs());
  assert.equal(byId(s, 'sense.calendar.read').readiness, 'ready');
  assert.match(byId(s, 'sense.calendar.read').sources!.readiness!, /broker manifest calendar@1/);
  const denied = resolveTaiCapabilities(inputs({ native: { apps: { senses: { state: 'ready', modules: [mod('calendar', { operations: ['upcoming'], permission: { calendar: 'denied' } })] } } } }));
  assert.equal(byId(denied, 'sense.calendar.read').readiness, 'not-set-up'); assert.match(byId(denied, 'sense.calendar.read').readinessReason!, /calendar access is denied/);
  assert.equal(byId(denied, 'sense.calendar.delete-created').readiness, 'unavailable', 'an operation the manifest does not list is unavailable');
  assert.equal(byId(denied, 'sense.spotlight.search').readiness, 'unavailable', 'a module the build lacks');
  const stopped = resolveTaiCapabilities(inputs({ native: { apps: { senses: { state: 'stopped', modules: [] } } } }));
  assert.equal(byId(stopped, 'sense.spotlight.search').readiness, 'unavailable'); assert.match(byId(stopped, 'sense.spotlight.search').readinessReason!, /Senses is stopped/);
  const preparing = resolveTaiCapabilities(inputs({ native: native({ extra: [] }) }));
  assert.equal(byId(preparing, 'sense.language').readiness, 'ready');
  assert.equal(byId(s, 'notes.read').readiness, 'ready'); assert.equal(byId(s, 'cloud.macgpt').readiness, 'not-set-up');
  assert.equal(byId(s, 'hub.escalate').readiness, 'not-ready', 'v6.8.7.5 Gate 8: real now; not ready until the Hub is loaded in this window'); assert.equal(byId(s, 'hub.escalate').enabled, false, 'and off until switched on');
});

proves({ ...C, id: 'v6862.a.unknown_propagation', evidence: 'production-behavior', sourceRef: 'capabilities/resolve.ts (launcher unreachable, Shortcuts unlisted)' }, () => {
  const s = resolveTaiCapabilities(inputs({ native: null, consent: null, reserved: { 'TAI Save to Notes': null, 'TAI Read Note': null, 'TAI Cloud': null, 'TAI ChatGPT': null } }));
  for (const id of ['sense.calendar.read', 'sense.spotlight.search', 'sense.look', 'notes.read', 'minutes.notes-send', 'cloud.apple-cloud']) assert.equal(byId(s, id).readiness, 'unknown', `${id} stays Unknown, never ready`);
  assert.equal(byId(s, 'sense.calendar.read').approval.policy, 'refused', 'no ledger: consent not in place');
  assert.equal(s.sources.native, 'unavailable'); assert.equal(s.sources.consent, 'unavailable');
  recordShortcutListing(['Morning Brief'], false, 1); setShortcutApproval('Morning Brief', 'free');
  const sc = byId(resolveTaiCapabilities(inputs()), 'shortcut:Morning Brief');
  assert.equal(sc.effect, 'unknown'); assert.equal(sc.approval.policy, 'always-ask'); assert.equal(sc.modelCallable, false);
  assert.equal(sc.inputs.type, 'unknown'); assert.equal(sc.cost.basis, 'unknown');
});

proves({ ...C, id: 'v6862.a.consent_drives_read_policy', evidence: 'production-behavior', sourceRef: 'capabilities/resolve.ts consentOf (launcher consent ledger rows)' }, () => {
  const on = resolveTaiCapabilities(inputs()), off = resolveTaiCapabilities(inputs({ consent: consent({ 'calendar-read': false, spotlight: [] as string[] }) }));
  assert.equal(byId(on, 'sense.calendar.read').approval.policy, 'auto');
  assert.equal(byId(off, 'sense.calendar.read').approval.policy, 'refused');
  assert.equal(byId(on, 'sense.spotlight.search').approval.policy, 'auto', 'folders chosen');
  assert.equal(byId(off, 'sense.spotlight.search').approval.policy, 'refused', 'no folders chosen: nothing to search (the conductor’s card asks only once folders are chosen)');
  assert.equal(byId(on, 'retrieval.weather').approval.policy, 'ask', 'the weather card stays');
  assert.equal(byId(on, 'sense.calendar.create').approval.policy, 'ask', 'create: the preview card');
  assert.equal(byId(on, 'sense.calendar.delete-created').approval.policy, 'always-ask');
  assert.equal(byId(on, 'mic.choose').approval.policy, 'free', 'the v6.8.6.1 behavior is the declared default');
  assert.equal(byId(on, 'hub.escalate').approval.policy, 'refused');
  // rewritten for v6.8.8.9 s9 (S10): Apple Cloud off is its switch (enabled false, refused at the dispatcher as switched off), not a
  // consent that "needs setting up"; Zero-egress is what refuses it.
  const appleOff = byId(resolveTaiCapabilities(inputs({ cloud: { ...CLOUD_PREF_DEFAULTS, appleCloud: false } })), 'cloud.apple-cloud');
  assert.equal(appleOff.enabled, false); assert.notEqual(appleOff.approval.policy, 'refused');
  assert.equal(byId(resolveTaiCapabilities(inputs({ cloud: { ...CLOUD_PREF_DEFAULTS, zeroEgress: true } })), 'cloud.apple-cloud').approval.policy, 'refused', 'Zero-egress refuses it');
});

resetShortcutPrefsForTests();
proves({ ...C, id: 'v6862.a.switches', evidence: 'production-behavior', sourceRef: 'shortcutPrefs.ts capability switches → resolver' }, () => {
  assert.equal(letTaiDecide(), true, 'Let TAI decide is on by default');
  assert.equal(resolveTaiCapabilities(inputs({ shortcuts: loadShortcutPrefs() })).letTaiDecide, true);
  setLetTaiDecide(false); assert.equal(resolveTaiCapabilities(inputs({ shortcuts: loadShortcutPrefs() })).letTaiDecide, false); setLetTaiDecide(true);
  setCapabilitySwitch('sense.calendar.read', false);
  assert.equal(byId(resolveTaiCapabilities(inputs({ shortcuts: loadShortcutPrefs() })), 'sense.calendar.read').enabled, false);
  setCapabilitySwitch('sense.calendar.read', true);
  assert.equal(byId(resolveTaiCapabilities(inputs({ shortcuts: loadShortcutPrefs() })), 'sense.calendar.read').enabled, true);
  recordShortcutListing(['Morning Brief'], false, 1); setShortcutApproval('Morning Brief', 'ask'); setShortcutSwitch('Morning Brief', false);
  assert.equal(byId(resolveTaiCapabilities(inputs({ shortcuts: loadShortcutPrefs() })), 'shortcut:Morning Brief').enabled, false, 'a shortcut’s switch lives on its own approval row');
  assert.equal(byId(resolveTaiCapabilities(inputs({ cloud: { ...CLOUD_PREF_DEFAULTS, appleCloud: false } })), 'cloud.apple-cloud').enabled, false, 'Apple Cloud’s switch is its existing setting');
  // Additive fields survive a folder listing (the store keeps them).
  recordShortcutListing(['Morning Brief', 'Other'], false, 2);
  assert.equal(loadShortcutPrefs().shortcuts.find(s => s.name === 'Morning Brief')!.enabled, false);
});

proves({ ...C, id: 'v6862.a.snapshot_deterministic_references', evidence: 'production-behavior', sourceRef: 'capabilities/resolve.ts resolveTaiCapabilities + declared.ts' }, () => {
  const a = resolveTaiCapabilities(inputs()), b = resolveTaiCapabilities(inputs());
  assert.equal(JSON.stringify(a), JSON.stringify(b), 'same inputs, byte-identical snapshot');
  assert.equal(a.asOf, 1_800_000_000_000);
  assert.equal(new Set(a.entries.map(e => e.id)).size, a.entries.length, 'ids are unique');
  for (const e of a.entries) {
    for (const forbidden of ['contextTokens', 'price', 'usd', 'inputPerMillion', 'model']) assert.ok(!(forbidden in e), `${e.id} copies no model fact or price (${forbidden})`);
    if (e.cost.ref?.startsWith('brain:')) assert.ok(BRAIN_MANIFESTS[e.cost.ref.slice(6) as keyof typeof BRAIN_MANIFESTS], `${e.id} references an existing brain manifest`);
    if (e.effect === 'spend') assert.equal(e.approval.policy, 'refused');
    if (e.modelCallable) assert.equal(e.effect, 'read', `${e.id}: only read capabilities are model-callable`);
    assert.ok(e.description.length <= 200, `${e.id} description is bounded for a model`);
  }
  assert.ok(DECLARED_CAPABILITIES.every(d => d.method !== 'cloud-lane' || !d.modelCallable), 'lanes are brains, never tools');
});

finishEvidenceSuite('v6.8.6.2 Gate A — TaiCapability contract, effect-class policy and resolver · fixtures · $0');
