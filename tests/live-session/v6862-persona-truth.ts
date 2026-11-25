// v6.8.6.2 Gate G — the persona truth fix. Two truths, separated: the model has no authority of its own; LocAI performs
// approved capabilities, and TAI may offer them, ask for them and report what LocAI did with its check. Every protection
// stays: never claim an action LocAI did not perform, never present an unverified action as done, no invented external
// facts, never tool markup as an answer. Capability facts come from the resolver snapshot (full for Qwen; ≤ 6 short lines
// for Apple); switched-off and unready capabilities are absent; nothing implies spending; "this conversation does not
// leave this Mac" is qualified; locked parts stay locked. Pure renderings over fixture snapshots; $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { renderPersona, personaFor, personaRepeats, TAI_PERSONA, PERSONA_PARTS, brainFacts, NO_MARKUP_LINE } from '../../src/utils/tai/persona';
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
  // v6.8.7.4 D2: the same truths, said once each (audit 9C/9D). The model's lack of authority is the boundaries' "Only
  // LocAI acts"; "never invent execution" is enforced by withActionTruth and said once here; the markup rule reaches only
  // brains whose output LocAI does not filter.
  assert.match(TAI_PERSONA.truthfulness, /LocAI performs only the capabilities Ty approved; offer one only when it helps with what Ty asked, or ask for it\./);
  assert.match(TAI_PERSONA.truthfulness, /Say an action ran only if LocAI reports it; else say so\./, 'never present an unverified action as done');
  assert.match(TAI_PERSONA.truthfulness, /Don't present training-data guesses as current facts or finished actions/);
  assert.match(TAI_PERSONA.truthfulness, /say plainly what is missing; never call it a content or safety refusal/);
  assert.doesNotMatch(TAI_PERSONA.truthfulness, /no tools of your own/, 'the old blanket claim is gone');
  assert.ok(personaFor(BRAIN_MANIFESTS['grok-realtime']).text.includes(NO_MARKUP_LINE) && personaFor(BRAIN_MANIFESTS['apple-cloud']).text.includes(NO_MARKUP_LINE));
  assert.ok(!personaFor(BRAIN_MANIFESTS.qwen).text.includes(NO_MARKUP_LINE), 'Qwen: the worker and qwenResponder filter markup');
  assert.match(TAI_REQUIRED_BOUNDARIES, /Only LocAI acts, under Ty’s approvals; nothing can spend money\./);
  assert.match(TAI_PERSONA.compactBoundaries, /Only LocAI acts, under Ty’s approval rules; only say an action happened if LocAI performed it\./);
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
    // v6.8.8 close (F1): her name has a sentence of its own, and Ty first appears in the next (Apple answered "who are you"
    // with "I'm Ty." when the two names shared one sentence). Was "You are TIA, the conversational voice of LocAI, Ty's
    // private workspace. You talk with Ty, and call him boss now and then."
    assert.match(p.text, /You are TIA, LocAI's assistant, there for everything on this Mac, in its accounts and through the day\. You talk with Ty, whose private workspace it is, and call him boss now and then\./, `${brain.id}: the identity sentence (v6.8.8.2 B10)`);
    // ≤ 6 short fact lines; with them the compact persona stays under 1,700 characters (about 425 tokens of Apple's 4K
    // context; PROGRESS D-17). Without facts it stays under the v6.8.5 1,400 (tai-persona-registry.tsx).
    if (brain.persona === 'compact') { assert.ok(p.fixed.endsWith(TAI_PERSONA.compactBoundaries)); assert.ok(p.chars < 1700, `compact persona is small (${p.chars})`); assert.ok(personaFor(brain).chars < 1400); }
  }
  const apple = personaFor(BRAIN_MANIFESTS['apple-intelligence'], undefined, compact).text;
  // Gate S R1 (PROGRESS R-06, PERSONA-01): a tool call is a request LocAI runs, not the model's own authority.
  assert.match(apple, /You may ask LocAI to look things up \(the calendar, files by name, LocAI Projects, Morning Brief\); LocAI runs those reads and gives you the result\./);
  assert.match(apple, /Only say LocAI looked at or did something when it did\./); assert.doesNotMatch(apple, /Nothing here can spend money/, 'D4: said once (compact boundaries, policy.ts)');
  assert.match(apple, /Only LocAI acts, under Ty’s approval rules/);
  assert.doesNotMatch(apple, /Buy Coffee/, 'a spend shortcut is never offered');
  const qwen = personaFor(BRAIN_MANIFESTS.qwen, undefined, full).text;
  // v6.8.7.4 D2 (T8, T11): one list; the dispatcher enforces each approval, so it is not repeated per capability.
  assert.match(qwen, /LocAI can, under Ty’s approval rules: [^\n]*read Ty’s calendar up to 90 days ahead, on this Mac;/);
  assert.match(qwen, /; add an event to Ty’s calendar from a preview Ty confirms;/);
  assert.match(qwen, /run Ty’s approved shortcuts \(Morning Brief\)/); assert.doesNotMatch(qwen, /Buy Coffee/); assert.doesNotMatch(qwen, /after Ty says yes\./);
  // Gate S R1 (PROGRESS R-06, PERSONA-01): the spend fact lives once, in the locked boundaries; the boundaries are said once
  // (v6.8.7.4 D2: closing the fixed layer); no fact repeats the truthfulness part's authority sentence.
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
  assert.doesNotMatch(personaFor(BRAIN_MANIFESTS.qwen, undefined, fullCapabilityFacts(s)).text, /read Ty’s calendar/, 'switched off: absent');
  assert.doesNotMatch(personaFor(BRAIN_MANIFESTS['apple-intelligence'], undefined, compactCapabilityFacts(s)).text, /the calendar,/);
  // Gate S R1 (SWITCH-01): switched off is said as not available, so it is not offered. v6.8.7.4 D2: that sentence follows
  // live readiness, so it is a TURN fact (the brain says it with the turn), never part of the persona.
  const turnFact = (f: Array<{ id: string; sentence: string }>) => f.find(x => x.id === 'lc.unavailable')?.sentence ?? '';
  assert.match(turnFact(fullCapabilityFacts(s)), /Not available right now, so do not offer them or say you will do them: [^.]*reading the calendar \(switched off\)/);
  assert.match(turnFact(compactCapabilityFacts(s)), /Not available now, do not offer: [^.]*reading the calendar/);
  assert.doesNotMatch(personaFor(BRAIN_MANIFESTS.qwen, undefined, fullCapabilityFacts(s)).text, /Not available/);
  assert.doesNotMatch(personaFor(BRAIN_MANIFESTS['apple-intelligence'], undefined, compactCapabilityFacts(s)).text, /Not available/);
  setCapabilitySwitch('sense.calendar.read', true);
  const on = personaFor(BRAIN_MANIFESTS.qwen, undefined, fullCapabilityFacts(resolveTaiCapabilities(inputs()))).text;
  s = resolveTaiCapabilities({ ...inputs(), consent: { capabilities: [] } });
  // v6.8.7.4 D2: consent is live state: the persona (fixed layer) is identical with or without it; the turn fact says it.
  assert.equal(personaFor(BRAIN_MANIFESTS.qwen, undefined, fullCapabilityFacts(s)).text, on, 'no consent: the fixed text does not change');
  assert.match(turnFact(fullCapabilityFacts(s)), /reading the calendar \(not turned on today\)[^.]*finding files \(not turned on today\)|finding files[^.]*reading the calendar/, 'no consent: said as not available this turn');
  setLetTaiDecide(false);
  assert.doesNotMatch(personaFor(BRAIN_MANIFESTS['apple-intelligence'], undefined, compactCapabilityFacts(resolveTaiCapabilities(inputs()))).text, /Your tools/, 'Let TAI decide off: Apple is not told it has tools');
  setLetTaiDecide(true);
});

proves({ ...C, id: 'v6862.g.privacy_qualified', evidence: 'production-behavior', sourceRef: 'persona.ts brainFacts' }, () => {
  for (const id of ['qwen', 'apple-intelligence', 'qwen-apple-hybrid'] as const) {
    const f = brainFacts(BRAIN_MANIFESTS[id], 'full').join(' ');
    assert.match(brainFacts(BRAIN_MANIFESTS[id], 'compact').join(' '), /does not leave it\. Only approved look-ups send anything out\./, `${id} compact`);
    // v6.8.7.4 D2 (audit B4.2): every rendering uses the short qualified wording. Checkpoint A (audit C8): the persona no
    // longer names Apple Cloud (a route that may be off); the capability list names it only while it is on.
    assert.match(f, /this conversation does not leave it\. Only approved look-ups send anything out\./, id);
    assert.doesNotMatch(f, /Apple Cloud when on/, id);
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
  assert.match(p.text, /LocAI performs only the capabilities Ty approved/);
  resetInstructionOverridesForTests();
});

finishEvidenceSuite('v6.8.6.2 Gate G — persona truth fix · renderings over fixture snapshots · $0');
