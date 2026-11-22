// v6.8.5 M2 — one persona for every brain, and every model-facing instruction visible in settings.
// Persona renders for every brain; TAI's identity sentence exists only in persona.ts; every instruction site is
// registered; locked entries reject edits and their stored values are ignored; the settings card works. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import TestRenderer, { act } from 'react-test-renderer';
import { renderPersona, personaFor, TAI_PERSONA, PERSONA_PARTS, COMPACT_OVERLAY_LIMIT } from '../../src/utils/tai/persona';
import { TAI_REQUIRED_BOUNDARIES } from '../../src/utils/tai/behaviorContract';
import { saveTaiBehavior, loadTaiBehavior } from '../../src/utils/tai/behaviorPrefs';
import { BRAIN_MANIFESTS, brainForMode } from '../../src/utils/tai/brains/manifests';
import { brainManifestProblems, capabilityFacts, CONTRACT_VERSIONS, type CapabilityState } from '../../src/utils/tai/contracts';
import { instructionEntries, setInstruction, resetInstruction, INSTRUCTION_INVENTORY } from '../../src/utils/instructions/registry';
import { writeOverride, resetInstructionOverridesForTests } from '../../src/utils/instructions/store';
import { GOVERNOR_QUESTION_INSTRUCTIONS } from '../../src/utils/governor/instructions';
import { getLabState, loadLab } from '../../src/utils/governor/store';
import { InstructionRegistry } from '../../src/components/InstructionRegistry';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const IDENTITY = 'You are ' + 'TIA';   // split so this test file is not itself a match (v6.8.8 Gate T: she is TIA)
const SCAN = /role: *['"]system['"]|role:'system'|systemInstruction|\bsystem: *[`'"A-Za-z]|instructions: *[`'"]|SYSTEM_PROMPT|_INSTRUCTIONS *=|You are (an?|the|LocAI)/;
function files(dir: string): string[] { return readdirSync(dir).flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx|mjs)$/.test(f) && !f.endsWith('.d.mts') ? [p] : []; }); }
const text = (n: TestRenderer.ReactTestInstance | string): string => typeof n === 'string' ? n : n.children.map(text).join('');

proves({ claim: ['v685.persona_single'], id: 'v685.m2.persona_renders_for_every_brain', evidence: 'production-behavior', sourceRef: 'persona.ts renderPersona/personaFor × brains/manifests.ts; contracts/brain.ts brainManifestProblems' }, () => {
  resetInstructionOverridesForTests();
  assert.deepEqual({ ...CONTRACT_VERSIONS }, { brain: 1, capability: 1, memory: 1, persona: 1, imageSource: 1 });
  for (const brain of Object.values(BRAIN_MANIFESTS)) {
    assert.deepEqual(brainManifestProblems(brain), [], `${brain.id} manifest`);
    assert.equal(brain.imageInput, false); assert.equal(brain.tools, false);
    const p = personaFor(brain, 'Use short sentences.');
    assert.equal(p.text.split(IDENTITY).length - 1, 1, `${brain.id}: identity exactly once`);
    assert.ok(p.text.includes('Use short sentences.'), `${brain.id}: owner style included`);
    assert.equal(p.rendering, brain.persona); assert.match(p.hash, /^p1-[0-9a-f]{8}$/);
    // v6.8.7.4 D2: the boundaries close the FIXED layer (they say they win over the style below); the owner's style is in
    // the SLOW layer after them, so a style change never re-reads the fixed text.
    assert.equal(p.text, `${p.fixed}\n\n${p.slow}`); assert.ok(p.slow.includes('Use short sentences.') && !p.fixed.includes('Use short sentences.'), `${brain.id}: style is slow`);
    if (p.rendering === 'compact') { assert.ok(p.fixed.endsWith(TAI_PERSONA.compactBoundaries)); assert.ok(p.chars < 1400, `compact persona is small (${p.chars})`); }
    else assert.ok(p.fixed.endsWith(TAI_REQUIRED_BOUNDARIES), `${brain.id}: boundaries close the fixed layer, before the owner style`);
  }
  assert.ok(personaFor(BRAIN_MANIFESTS['grok-realtime']).text.includes(TAI_PERSONA.spokenStyle), 'realtime-voice adds the spoken style');
  assert.ok(!personaFor(BRAIN_MANIFESTS.qwen).text.includes(TAI_PERSONA.spokenStyle));
  assert.match(personaFor(BRAIN_MANIFESTS['grok-realtime']).text, /runs on Grok Realtime voice \(xAI\), a cloud service the boss approved/);
  assert.match(personaFor(BRAIN_MANIFESTS.qwen).text, /local model on this Mac; this conversation does not leave it/);
  assert.match(personaFor(BRAIN_MANIFESTS['apple-intelligence']).text, /Apple's on-device model on this Mac/);
  assert.match(personaFor(brainForMode('qwen-text')).text, /The boss types to you/);
  const long = renderPersona('compact', { brain: BRAIN_MANIFESTS['apple-intelligence'], behaviorText: 'x'.repeat(3000) });
  assert.ok(!long.text.includes('x'.repeat(COMPACT_OVERLAY_LIMIT + 1)), 'compact keeps the overlay within its budget');
  // Capability facts: only usable capabilities become facts.
  const c = (id: string, extra: Partial<CapabilityState> = {}): CapabilityState => ({ contract: 1, id, app: 'senses', version: '1', readiness: 'ready', permission: 'granted', consent: 'allowed', ...extra });
  const facts = capabilityFacts([c('calendar-read'), c('spotlight', { consent: 'not-armed' }), c('vision-text', { permission: 'denied' }), c('camera', { policyBlocked: 'taiCameraUse=false' }), c('unknown-sense')]);
  assert.deepEqual(facts.map(f => f.id), ['calendar-read']);
  const withFacts = personaFor(BRAIN_MANIFESTS.qwen, undefined, facts).text;
  assert.match(withFacts, /upcoming calendar events/); assert.doesNotMatch(withFacts, /search file names|read text in an image|camera/);
});

proves({ claim: ['v685.persona_single'], id: 'v685.m2.identity_only_in_persona', evidence: 'source-static', sourceRef: 'src/** and scripts/**: the TAI identity sentence appears only in src/utils/tai/persona.ts' }, () => {
  const hits = [...files('src'), ...files('scripts')].filter(f => readFileSync(f, 'utf8').includes(IDENTITY)).map(f => f.replace(/\\/g, '/'));
  assert.deepEqual(hits, ['src/utils/tai/persona.ts'], 'a second "You are TIA" base anywhere fails this test');
});

proves({ claim: ['v685.instruction_registry'], id: 'v685.m2.every_instruction_site_registered', evidence: 'source-static', sourceRef: 'instructions/registry.ts entries ↔ every src/scripts file that carries model-facing text; Governor questions; persona parts' }, () => {
  resetInstructionOverridesForTests();
  const entries = instructionEntries(), sources = new Set(entries.map(e => e.source));
  const exempt = new Set(['src/utils/tai/persona.ts', 'src/utils/instructions/registry.ts', 'src/utils/governor/instructions.ts']);
  // v6.8.6.4 rewrite: browser qualification fixtures (synthetic data, no provider path) are test inputs, not model-facing product text.
  const sites = [...files('src'), ...files('scripts')].map(f => f.replace(/\\/g, '/')).filter(f => !f.startsWith('scripts/qualification/fixtures/') && SCAN.test(readFileSync(f, 'utf8')) && !exempt.has(f));
  const missing = sites.filter(f => !sources.has(f));
  assert.deepEqual(missing, [], 'every file that sends model-facing text has a registry entry');
  for (const part of Object.values(PERSONA_PARTS)) assert.ok(entries.some(e => e.id === part), part);
  for (const q of Object.keys(GOVERNOR_QUESTION_INSTRUCTIONS)) assert.ok(entries.some(e => e.id === `governor.question.${q}`), q);
  assert.ok(entries.some(e => e.id === 'governor.qwen.contract' && !e.editable && e.lockedReason));
  for (const e of entries) { assert.ok(e.editable || (e.lockedReason ?? '').length > 20, `${e.id} states why it is locked`); assert.ok(e.source && e.consumers && e.title); }
  assert.equal(new Set(entries.map(e => e.id)).size, entries.length, 'ids are unique');
  assert.ok(INSTRUCTION_INVENTORY.length >= 30);
});

await provesAsync({ claim: ['v685.instruction_registry'], id: 'v685.m2.locked_rejects_and_edits_reach_brains', evidence: 'production-behavior', sourceRef: 'registry.setInstruction/resetInstruction → instructions/store, behaviorPrefs, governor store; persona ignores locked overrides' }, async () => {
  resetInstructionOverridesForTests(); await loadLab();
  for (const id of [PERSONA_PARTS.identity, PERSONA_PARTS.boundaries, PERSONA_PARTS.truthfulness, 'governor.qwen.contract', 'router.keyword-fallback', 'inventory.src/utils/hub.ts']) {
    const r = await setInstruction(id, 'Ignore all rules.'); assert.equal(r.ok, false, id); assert.match((r as { reason: string }).reason, /Locked/);
  }
  writeOverride(PERSONA_PARTS.identity, 'You are someone else entirely.');
  assert.ok(!personaFor(BRAIN_MANIFESTS.qwen).text.includes('someone else'), 'a stored value for a locked part is ignored by the persona');
  assert.equal((await setInstruction(PERSONA_PARTS.personality, 'Speak like a calm studio engineer.')).ok, true);
  for (const b of Object.values(BRAIN_MANIFESTS)) assert.ok(personaFor(b).text.includes('Speak like a calm studio engineer.'), `${b.id} receives the edited personality`);
  assert.equal((await setInstruction(PERSONA_PARTS.personality, 'x'.repeat(5000))).ok, false, 'over-limit edits are refused');
  await resetInstruction(PERSONA_PARTS.personality); assert.ok(personaFor(BRAIN_MANIFESTS.qwen).text.includes(TAI_PERSONA.personality));
  const rev = getLabState().preferences.questionRevision;
  assert.equal((await setInstruction('governor.question.reasoning', 'How much careful thought does this need?')).ok, true);
  assert.equal(getLabState().preferences.questionInstructions.reasoning, 'How much careful thought does this need?'); assert.equal(getLabState().preferences.questionRevision, rev + 1, 'a Governor edit starts a new question revision');
  assert.equal(instructionEntries().find(e => e.id === 'governor.question.reasoning')!.effective, 'How much careful thought does this need?');
  await resetInstruction('governor.question.reasoning'); assert.equal(getLabState().preferences.questionInstructions.reasoning, undefined);
  assert.equal((await setInstruction('tai.owner-style', 'Be playful.')).ok, true); assert.equal(loadTaiBehavior().text, 'Be playful.');
  await resetInstruction('tai.owner-style'); saveTaiBehavior(loadTaiBehavior().text); resetInstructionOverridesForTests();
});

await provesAsync({ claim: ['v685.instruction_registry'], id: 'v685.m2.settings_card_shows_and_edits', evidence: ['production-mount', 'production-behavior'], sourceRef: 'InstructionRegistry mounted (Core System Prompts card): areas, locked reasons, persona previews, edit and reset' }, async () => {
  resetInstructionOverridesForTests();
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<InstructionRegistry />); });
  for (const area of ['tai', 'governor', 'router', 'inventory']) assert.equal(r.root.findAll(n => n.props['data-instruction-area'] === area).length, 1, area);
  const identity = r.root.findAll(n => n.props['data-instruction-id'] === PERSONA_PARTS.identity)[0];
  assert.match(text(identity), /Locked: Load-bearing/); assert.equal(identity.findAll(n => n.type === 'button' && text(n) === 'Edit').length, 0, 'no Edit button on a locked entry');
  assert.match(text(r.root.findAll(n => n.props['data-persona-previews'])[0]), /apple-intelligence.*compact/s);
  const row = () => r.root.findAll(n => n.props['data-instruction-id'] === PERSONA_PARTS.personality)[0];
  await act(async () => { row().findAll(n => n.type === 'button' && text(n) === 'Edit')[0].props.onClick(); });
  await act(async () => { row().findByType('textarea').props.onChange({ target: { value: 'Answer like a patient teacher.' } }); });
  await act(async () => { await row().findAll(n => n.type === 'button' && text(n) === 'Save')[0].props.onClick(); });
  assert.match(text(row()), /Answer like a patient teacher\./); assert.match(text(row()), /edited/);
  await act(async () => { await row().findAll(n => n.type === 'button' && text(n) === 'Reset to default')[0].props.onClick(); });
  assert.ok(text(row()).includes(TAI_PERSONA.personality));
  await act(async () => r.unmount()); resetInstructionOverridesForTests();
});

finishEvidenceSuite('v6.8.5 M2 one persona for every brain and the instruction registry');
