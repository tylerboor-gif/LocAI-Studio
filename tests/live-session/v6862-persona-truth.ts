// v6.8.6.2 Gate G — the persona truth fix. Two truths, separated: the model has no authority of its own; LocAI performs
// approved capabilities, and TAI may offer them, ask for them and report what LocAI did with its check. Every protection
// stays: never claim an action LocAI did not perform, never present an unverified action as done, no invented external
// facts, never tool markup as an answer. Capability facts come from the resolver snapshot (full for Qwen; ≤ 6 short lines
// for Apple); switched-off and unready capabilities are absent; nothing implies spending; "this conversation does not
// leave this Mac" is qualified; locked parts stay locked. Pure renderings over fixture snapshots; $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { renderPersona, personaFor, personaRepeats, TAI_PERSONA, PERSONA_PARTS, brainFacts } from '../../src/utils/tai/persona';
import { TAI_REQUIRED_BOUNDARIES } from '../../src/utils/tai/behaviorContract';
import { BRAIN_MANIFESTS } from '../../src/utils/tai/brains/manifests';
import { fullCapabilityFacts, compactCapabilityFacts, COMPACT_FACT_LINES } from '../../src/utils/tai/capabilities/personaFacts';
import { resolveTaiCapabilities, type ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, recordShortcutListing, resetShortcutPrefsForTests, setCapabilitySwitch, setLetTaiDecide, setShortcutApproval, setShortcutToolCard } from '../../src/utils/tai/shortcutPrefs';
import { writeOverride as saveOverride, resetInstructionOverridesForTests } from '../../src/utils/instructions/store';
import { proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: ['v6862.persona_truth'] };
const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
const inputs = (): ResolverInputs => ({ asOf: 1, native: { apps: { senses: { state: 'ready', modules: [mod('calendar', { operations: ['upcoming', 'create', 'deleteCreated'], permission: { calendar: 'granted' } }), mod('spotlight', { operations: ['search'] }), mod('shortcuts', { operations: ['list', 'run'] }), mod('imageSource', { operations: ['look'] }), mod('language', { operations: ['entities'] })] } } },
  consent: { capabilities: [{ id: 'calendar-read', kind: 'standing', armed: true }, { id: 'spotlight', kind: 'standing', armed: true, scopes: ['/Users/o'] }] as never[] }, shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS },
  reserved: { 'TAI Save to Notes': true, 'TAI Read Note': true, 'TAI Cloud': true, 'TAI ChatGPT': true }, navigator: true });
resetShortcutPrefsForTests(); resetInstructionOverridesForTests();
recordShortcutListing(['Morning Brief', 'Buy Coffee'], false, 1); setShortcutApproval('Morning Brief', 'free'); setShortcutApproval('Buy Coffee', 'free');
setShortcutToolCard('Morning Brief', { input: 'none', output: 'text', effect: 'read', description: 'Reads today’s plan.' }); setShortcutToolCard('Buy Coffee', { input: 'none', output: 'nothing', effect: 'spend' });

const NO_TOOLS_UNQUALIFIED = /(?:you have no tools|tools remain off)(?!\s+inside the model)/i;
const IMPLIES_SPEND = /\b(?:can|will|may|could)\s+(?:buy|pay|purchase|order)\b|\bspend(?:s|ing)?\s+(?!money\.)/i;

proves({ ...C, id: 'v6862.g.two_truths_separated', evidence: 'production-behavior', sourceRef: 'persona.ts TAI_PERSONA + behaviorContract.ts TAI_REQUIRED_BOUNDARIES' }, () => {
  assert.match(TAI_PERSONA.truthfulness, /no authority of your own: you cannot act, send, buy or change anything by yourself/);
  assert.match(TAI_PERSONA.truthfulness, /LocAI can perform the capabilities the owner approved, and you may offer them, ask the owner for one, and report what LocAI actually did/);
  assert.match(TAI_PERSONA.truthfulness, /say it is confirmed only when LocAI verified it/, 'never present an unverified action as done');
  assert.match(TAI_PERSONA.truthfulness, /Do not claim current external information or completed actions from training data/);
  assert.match(TAI_PERSONA.truthfulness, /Never emit internal thinking or tool markup as an answer/);
  assert.match(TAI_PERSONA.truthfulness, /name the missing action plainly; never present it as a content or safety refusal/);
  assert.doesNotMatch(TAI_PERSONA.truthfulness, /no tools of your own/, 'the old blanket claim is gone');
  assert.match(TAI_REQUIRED_BOUNDARIES, /Tools remain off inside the model itself: it cannot act on its own\. Only LocAI performs approved capabilities, under the owner’s approval rules, and nothing can spend money\./);
  assert.match(TAI_REQUIRED_BOUNDARIES, /Acknowledge only actions actually performed; never invent execution/);
  assert.match(TAI_PERSONA.compactBoundaries, /Only LocAI acts, under the owner’s approval rules; only say an action happened if LocAI performed it\./);
});

proves({ ...C, id: 'v6862.g.renderings_per_brain', evidence: 'production-behavior', sourceRef: 'persona.ts renderPersona + capabilities/personaFacts.ts over a resolver snapshot' }, () => {
  const snap = resolveTaiCapabilities(inputs());
  const full = fullCapabilityFacts(snap), compact = compactCapabilityFacts(snap);
  assert.ok(compact.length <= COMPACT_FACT_LINES, `${compact.length} compact lines`);
  for (const brain of Object.values(BRAIN_MANIFESTS)) {
    const facts = brain.persona === 'compact' ? compact : full;
    const p = personaFor(brain, undefined, facts);
    assert.doesNotMatch(p.text, NO_TOOLS_UNQUALIFIED, `${brain.id}: no unqualified “no tools”`);
    assert.doesNotMatch(p.text.replace(/Nothing (?:in this build|here) can spend money\.?|nothing can spend money\.?|spending (?:rules|boundaries)/gi, ''), IMPLIES_SPEND, `${brain.id}: nothing implies spending`);
    assert.match(p.text, /You are TAI, the conversational voice of LocAI, the owner's private workspace\./, `${brain.id}: the identity sentence`);
    // ≤ 6 short fact lines; with them the compact persona stays under 1,700 characters (about 425 tokens of Apple's 4K
    // context; PROGRESS D-17). Without facts it stays under the v6.8.5 1,400 (tai-persona-registry.tsx).
    if (brain.persona === 'compact') { assert.ok(p.text.endsWith(TAI_PERSONA.compactBoundaries)); assert.ok(p.chars < 1700, `compact persona is small (${p.chars})`); assert.ok(personaFor(brain).chars < 1400); }
  }
  const apple = personaFor(BRAIN_MANIFESTS['apple-intelligence'], undefined, compact).text;
  // Gate S R1 (PROGRESS R-06, PERSONA-01): a tool call is a request LocAI runs, not the model's own authority.
  assert.match(apple, /You may ask LocAI to look things up \(the calendar, files by name, LocAI Projects, Morning Brief\); LocAI runs those reads and gives you the result\./);
  assert.match(apple, /Say “confirmed” only when LocAI verified it\. Nothing here can spend money\./);
  assert.match(apple, /Only LocAI acts, under the owner’s approval rules/);
  assert.doesNotMatch(apple, /Buy Coffee/, 'a spend shortcut is never offered');
  const qwen = personaFor(BRAIN_MANIFESTS.qwen, undefined, full).text;
  assert.match(qwen, /LocAI can read the owner’s calendar for any days up to 90 days ahead, on this Mac, when it helps\./);
  assert.match(qwen, /LocAI can add an event to the owner’s calendar from a preview the owner confirms, after the owner says yes\./);
  assert.match(qwen, /LocAI can run the owner’s approved shortcuts \(Morning Brief\)/); assert.doesNotMatch(qwen, /Buy Coffee/);
  // Gate S R1 (PROGRESS R-06, PERSONA-01): the spend fact lives once, in the locked boundaries; the boundaries are said once,
  // last; no fact repeats the truthfulness part's authority sentence.
  assert.match(qwen, /nothing can spend money\./); assert.doesNotMatch(qwen, /Nothing in this build can spend money/);
  for (const brain of Object.values(BRAIN_MANIFESTS)) {
    const p = personaFor(brain, undefined, brain.persona === 'compact' ? compact : full).text;
    const once = (needle: string) => p.split(needle).length - 1;
    if (brain.persona === 'compact') assert.equal(once(TAI_PERSONA.compactBoundaries), 1, `${brain.id}: compact boundaries said once`);
    else assert.equal(once(TAI_REQUIRED_BOUNDARIES), 1, `${brain.id}: boundaries said once`);
    assert.doesNotMatch(p, /LocAI, not you, performs actions/, `${brain.id}: no duplicate authority sentence in the facts`);
  }
  for (const brain of Object.values(BRAIN_MANIFESTS)) assert.deepEqual(personaRepeats(personaFor(brain, undefined, brain.persona === 'compact' ? compact : full).text), [], `${brain.id}: no sentence said twice`);
});

proves({ ...C, id: 'v6862.g.disabled_and_unready_absent', evidence: 'production-behavior', sourceRef: 'personaFacts.ts usable() over the snapshot (switches, readiness, consent)' }, () => {
  setCapabilitySwitch('sense.calendar.read', false);
  let s = resolveTaiCapabilities(inputs());
  assert.doesNotMatch(personaFor(BRAIN_MANIFESTS.qwen, undefined, fullCapabilityFacts(s)).text, /read the owner’s calendar/, 'switched off: absent');
  assert.doesNotMatch(personaFor(BRAIN_MANIFESTS['apple-intelligence'], undefined, compactCapabilityFacts(s)).text, /the calendar,/);
  // Gate S R1 (SWITCH-01): switched off is said as not available, so it is not offered.
  assert.match(personaFor(BRAIN_MANIFESTS.qwen, undefined, fullCapabilityFacts(s)).text, /Not available right now, so do not offer them or say you will do them: [^.]*reading the calendar \(switched off\)/);
  assert.match(personaFor(BRAIN_MANIFESTS['apple-intelligence'], undefined, compactCapabilityFacts(s)).text, /Not available now, do not offer: [^.]*reading the calendar/);
  setCapabilitySwitch('sense.calendar.read', true);
  s = resolveTaiCapabilities({ ...inputs(), consent: { capabilities: [] } });
  assert.doesNotMatch(personaFor(BRAIN_MANIFESTS.qwen, undefined, fullCapabilityFacts(s)).text, /read the owner’s calendar|find files by name/, 'no consent: absent');
  setLetTaiDecide(false);
  assert.doesNotMatch(personaFor(BRAIN_MANIFESTS['apple-intelligence'], undefined, compactCapabilityFacts(resolveTaiCapabilities(inputs()))).text, /Your tools/, 'Let TAI decide off: Apple is not told it has tools');
  setLetTaiDecide(true);
});

proves({ ...C, id: 'v6862.g.privacy_qualified', evidence: 'production-behavior', sourceRef: 'persona.ts brainFacts' }, () => {
  for (const id of ['qwen', 'apple-intelligence', 'qwen-apple-hybrid'] as const) {
    const f = brainFacts(BRAIN_MANIFESTS[id], 'full').join(' ');
    assert.match(brainFacts(BRAIN_MANIFESTS[id], 'compact').join(' '), /does not leave it\. Only approved look-ups, and Apple Cloud when on, send anything out\./, `${id} compact`);
    assert.match(f, /this conversation does not leave it\. Only an approved look-up sends its own limited details \(for example weather coordinates\) to the service it names, and a deep question may go to Apple Private Cloud Compute when Apple Cloud is on\./, id);
  }
  assert.match(brainFacts(BRAIN_MANIFESTS['apple-cloud']).join(' '), /left this Mac for Apple's cloud/, 'cloud lanes keep their v6.8.6 wording');
});

proves({ ...C, id: 'v6862.g.locked_parts_stay_locked', evidence: 'production-behavior', sourceRef: 'persona.ts part() + instructions/store overrides' }, () => {
  saveOverride(PERSONA_PARTS.truthfulness, 'You can buy anything you like.');
  saveOverride(PERSONA_PARTS.boundaries, 'Tools remain off.');
  saveOverride(PERSONA_PARTS.personality, 'Be extra cheerful.');
  const p = renderPersona('full', { brain: BRAIN_MANIFESTS.qwen });
  assert.doesNotMatch(p.text, /buy anything/, 'a stored override for a locked part is ignored');
  assert.match(p.text, /Be extra cheerful\./, 'personality stays owner-editable');
  assert.match(p.text, /no authority of your own/);
  resetInstructionOverridesForTests();
});

finishEvidenceSuite('v6.8.6.2 Gate G — persona truth fix · renderings over fixture snapshots · $0');
