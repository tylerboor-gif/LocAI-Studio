// v6.6.6.9 reissue F/G — Roundtable stance cleanup: removed legacy built-ins,
// Engineering Design Sprint with RCA, explicit verdict policies, enforced
// requirements, explicit Panel default, Producer with bounded authority.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { BUILDER_TOOLS, STANCE_PRESETS, DEFAULT_STANCE_ID, resolveStanceId, stanceById, verdictInstruction, verdictTurnContext, readStanceVerdict, stanceRequirements, systemFor, verdictChair, roomVerdict, producerEligibility, normalizeRoundtableState, type RoundtableConfig } from '../../src/utils/roundtable';
import { normalizeProject } from '../../src/utils/projectModel';
import { proves, finishEvidenceSuite } from '../support/evidence';

proves({ claim: 'roundtable.stances', id: 'reissue.f.cleanup_and_default', evidence: 'production-behavior', sourceRef: 'utils/roundtable STANCE_PRESETS / DEFAULT_STANCE_ID / resolveStanceId' }, () => {
  const ids = STANCE_PRESETS.map(s => s.id);
  assert.ok(!ids.includes('build-planning') && !ids.includes('postmortem'), 'Build Planning and Post-mortem are no longer built-ins');
  assert.equal(DEFAULT_STANCE_ID, 'panel'); assert.equal(resolveStanceId(undefined), 'panel', 'Panel of Experts is the EXPLICIT default');
  assert.notEqual(STANCE_PRESETS[0].id, 'panel', 'array order is irrelevant: the default does not come from STANCE_PRESETS[0]');
  assert.equal(resolveStanceId('build-planning'), 'design-sprint'); assert.equal(resolveStanceId('postmortem'), 'engineering-design-sprint', 'saved rooms on removed stances resolve to their successors');
  assert.equal(resolveStanceId('my-custom-stance'), 'my-custom-stance', 'custom stances are untouched');
  const eds = stanceById('engineering-design-sprint')!.prompt;
  for (const step of ['GROUND the evidence', 'SYMPTOM and how to reproduce', 'MECHANISM / root cause', 'real RCA', 'SMALLEST SAFE CORRECTION', 'VERIFICATION', 'final GATE']) assert.ok(eds.includes(step), `EDS: ${step}`);
  assert.doesNotMatch(eds, /BUILD_PLAN\.md/, 'artifact production is not hardcoded around BUILD_PLAN.md');
});

proves({ claim: 'roundtable.stances', id: 'reissue.f.verdict_policies', evidence: 'production-behavior', sourceRef: 'roundtable.verdictInstruction / verdictTurnContext / readStanceVerdict' }, () => {
  const cfg = { participants: ['anthropic', 'xai', 'gpt'], rounds: 2 } as unknown as RoundtableConfig;
  const turn = (speaker: string, before: string[]) => verdictTurnContext(cfg, before.map(sp => ({ role: 'assistant', content: 'x', ts: 1, speaker: sp })) as never, 0, speaker as never);
  assert.deepEqual(turn('anthropic', []), { finalRound: false, lastSeat: false, isChair: true });
  assert.deepEqual(turn('gpt', ['anthropic', 'xai', 'gpt', 'anthropic', 'xai']), { finalRound: true, lastSeat: true, isChair: false }, 'the LAST speaker is not the chair');
  assert.deepEqual(turn('xai', ['anthropic', 'xai', 'gpt', 'anthropic']), { finalRound: true, lastSeat: false, isChair: false });
  const ds = stanceById('design-sprint'), jury = stanceById('jury'), panel = stanceById('panel'), crit = stanceById('design-critique'), eds = stanceById('engineering-design-sprint');
  assert.equal(verdictInstruction(panel, { finalRound: true, isChair: true }), '', 'Panel: no forced verdict');
  for (const id of ['devils-advocate', 'bad-friends', 'editorial']) assert.equal(verdictInstruction(stanceById(id), { finalRound: true, isChair: true }), '', `${id}: no forced verdict`);
  assert.match(verdictInstruction(ds, { finalRound: true, isChair: false }), /DISSENT: <your reason>/, 'Design Sprint: non-chair seats may record dissent (retained)');
  assert.match(verdictInstruction(ds, { finalRound: true, isChair: true }), /VERDICT: APPROVE \| REVISE \| BLOCK \| NEEDS_OWNER/);
  assert.match(verdictInstruction(eds, { finalRound: true, isChair: true }), /READY_FOR_HUB \| NEEDS_MORE_EVIDENCE \| REVISE \| BLOCKED/);
  assert.match(verdictInstruction(crit, { finalRound: true, isChair: true }), /SHIP \| SHIP_WITH_FIXES \| REVISE/);
  assert.equal(verdictInstruction(jury, { finalRound: false, isChair: false }), '', 'no verdict before the final round');
  assert.match(verdictInstruction(jury, { finalRound: true, isChair: false }), /your final turn[\s\S]*CONFIDENCE: low \| medium \| high[\s\S]*do not drift toward agreement/, 'Jury: EVERY seat gives its own verdict + confidence');
  assert.deepEqual(readStanceVerdict(ds, 'We converge.\nVERDICT: REVISE'), { verdict: 'REVISE' });
  assert.equal(readStanceVerdict(ds, 'VERDICT: sounds good'), null, 'undeclared values are not accepted as a verdict');
  assert.deepEqual(readStanceVerdict(jury, 'VERDICT: guilty as charged | CONFIDENCE: high'), { verdict: 'guilty as charged', confidence: 'high' });
});

proves({ claim: 'roundtable.stances', id: 'reissue.f.requirements_enforced', evidence: 'production-behavior', sourceRef: 'roundtable.stanceRequirements (+ RoundtableWorkspace run gate)' }, () => {
  const stance = { id: 'x', name: 'x', blurb: '', prompt: '', setup: { needsBuilder: true, builderArtifact: 'SPEC.md', needsFiles: true } };
  const base = { seats: [], tools: () => [] };
  assert.deepEqual(stanceRequirements(stance, { ...base, builder: null, fileCount: 0 }).map(r => r.kind), ['builder', 'file-reading']);
  assert.match(stanceRequirements(stance, { ...base, builder: null, fileCount: 0 })[0].message, /Choose one Producer to write SPEC\.md/);
  assert.deepEqual(stanceRequirements(stance, { ...base, builder: 'xai' as never, fileCount: 2, producerCanWrite: false }).map(r => r.kind), ['artifact-production']);
  assert.deepEqual(stanceRequirements(stance, { ...base, builder: 'xai' as never, fileCount: 2 }), [], 'met requirements → the run proceeds');
});

proves({ claim: 'roundtable.producer', id: 'reissue.g.producer_bounded', evidence: 'production-behavior', sourceRef: 'roundtable.systemFor (Producer authority)' }, () => {
  const cfg = { participants: ['xai', 'anthropic'], builder: 'xai', stanceId: 'panel', models: {}, systemPrompt: 'p' } as unknown as RoundtableConfig;
  const producer = systemFor('xai' as never, cfg, '');
  assert.match(producer, /You are the PRODUCER for this Roundtable\. You alone can write — only to THIS Roundtable's workspace files, never to LocAI's repository \(Hub alone changes LocAI\)/);
  assert.match(producer, /a spec, a revised copy of an attached file, a diff\/patch proposal, an HTML\/CSS\/SVG prototype, a schema, a ticket bundle, a Self-Build contract/, 'artifact production is general, not BUILD_PLAN-only');
  assert.match(systemFor('anthropic' as never, cfg, ''), /is the PRODUCER and the only one who can write to this Roundtable's files/);
});

proves({ claim: 'roundtable.stances', id: 'reissue.f.chair_deterministic_dissent_retained', evidence: 'production-behavior', sourceRef: 'roundtable.verdictChair / roomVerdict' }, () => {
  const ds = stanceById('design-sprint');
  const base = { participants: ['anthropic', 'xai', 'gpt'] } as unknown as RoundtableConfig;
  assert.equal(verdictChair(base), 'anthropic', 'no Producer → the first CONFIGURED participant chairs');
  assert.equal(verdictChair({ ...base, builder: 'gpt' } as never), 'gpt', 'a seated Producer chairs');
  const msgs = (xs: Array<[string, string]>) => xs.map(([sp, c]) => ({ role: 'assistant', content: c, ts: 1, speaker: sp })) as never;
  // The chair speaks FIRST in the final round; later speakers cannot overwrite its verdict.
  const v = roomVerdict(ds, base, msgs([['anthropic', 'ok\nVERDICT: REVISE'], ['xai', 'agree'], ['gpt', 'I object.\nDISSENT: the UX cost is understated\nVERDICT: APPROVE']]), 0)!;
  assert.deepEqual(v.verdict, { verdict: 'REVISE' }, 'the CHAIR\'s verdict, whatever the speaking order ("last seat wins" is gone)');
  assert.deepEqual(v.dissents, [{ seat: 'gpt', text: 'the UX cost is understated' }], 'dissent is retained beside the verdict');
  assert.equal(roomVerdict(stanceById('jury'), base, msgs([]), 0), null, 'per-seat stances have no room verdict to fake');
});

proves({ claim: 'roundtable.producer', id: 'reissue.g.producer_capability_gated', evidence: 'production-behavior', sourceRef: 'roundtable.producerEligibility (+ Make producer button, run gate)' }, () => {
  const deps = { supportsTools: (m?: string) => m !== 'no-tools-model', providerSupportsTools: (b?: string) => !!b };
  assert.deepEqual(producerEligibility('grok-4.7', '/xai', deps), { eligible: true });
  assert.match(producerEligibility('no-tools-model', '/xai', deps).reason!, /cannot call tools/);
  assert.match(producerEligibility('grok-4.7', '', deps).reason!, /provider route cannot carry file tools/);
  assert.match(producerEligibility(undefined, '/xai', deps).reason!, /Choose a model/);
  const stance = { id: 's', name: 's', blurb: '', prompt: '', setup: { needsBuilder: true, builderArtifact: 'SPEC.md' } };
  assert.deepEqual(stanceRequirements(stance, { seats: [], tools: () => [], builder: 'xai' as never, producerCanWrite: false }).map(r => r.kind), ['artifact-production'], 'an ineligible persisted Producer blocks the run');
});

proves({ claim: 'roundtable.migration', id: 'reissue.f.persisted_state_migrates', evidence: 'production-behavior', sourceRef: 'roundtable.normalizeRoundtableState ← projectModel.normalizeProject (load path)' }, () => {
  assert.deepEqual(normalizeRoundtableState({ stanceId: 'build-planning', builder: 'xai' }), { stanceId: 'design-sprint', builder: 'xai' }, 'legacy stance → successor; the persisted Builder stays (now shown as Producer)');
  assert.deepEqual(normalizeRoundtableState({ stanceId: 'postmortem' }), { stanceId: 'engineering-design-sprint' });
  const custom = { stanceId: 'postmortem', builder: null };
  assert.equal(normalizeRoundtableState(custom, ['postmortem']), custom, 'a CUSTOM stance that shares a legacy id is never remapped');
  const kept = { stanceId: 'panel' }; assert.equal(normalizeRoundtableState(kept), kept, 'unchanged state is the same object (no churn)');
  const p = normalizeProject({ id: 'p', name: 'x', files: [], chats: [], roundtable: { stanceId: 'build-planning', builder: 'gpt', participants: [] } } as never);
  assert.deepEqual([p.roundtable!.stanceId, (p.roundtable as { builder?: string }).builder], ['design-sprint', 'gpt'], 'migrates through the real project load normalizer');
});

proves({ claim: 'roundtable.producer', id: 'recovery.g1.producer_wording_everywhere', evidence: 'production-behavior', sourceRef: 'roundtable BUILDER_TOOLS + STANCE_PRESETS prompts' }, () => {
  const write = BUILDER_TOOLS.find(t => t.name === 'write_file')!;
  assert.match(JSON.stringify(write), /Only the Producer may call this/, 'the model-facing tool contract says Producer');
  for (const st of STANCE_PRESETS) assert.doesNotMatch(st.prompt, /\bthe builder\b/i, `${st.id}: no "builder" role wording in prompts`);
});

finishEvidenceSuite('v6.6.6.9 reissue — Roundtable stances + Producer');
