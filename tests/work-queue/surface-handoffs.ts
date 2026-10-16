import {__useLegacyTicketFixture} from '../../src/utils/tickets';
__useLegacyTicketFixture();
// v6.6.6.9 WS-E — thinking surfaces → Work Queue drafts (explicit request +
// owner review) → structured RepairRequest / Roundtable handoff → Hub planner.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { isExplicitTicketRequest, parseTicketBlock, buildRepairRequest, renderRepairRequest } from '../../src/utils/handoffEnvelope';
import { maybeCreateDraftFromReply, confirmDraftTicket, requestWorkHandoff, buildWorkContextPacket } from '../../src/utils/workHandoff';
import { ensureTicketsLoaded, getTickets, setTickets, newTicket, upsertTicket } from '../../src/utils/tickets';
import { ensureJobsLoaded, setJobs, newJob, planJob } from '../../src/utils/hub';
import { role, scriptedEngine } from '../support/fixtures';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureTicketsLoaded(); setTickets([]);
const REF = { kind: 'repository' as const, repositorySnapshot: 'snapZ', path: 'src/components/NewModelsIndicator.tsx', sourceHash: 'h', lineStart: 40, lineEnd: 60 };
const BLOCK = '```locai-ticket\n{"title":"New Models card text escapes","problem":"Long ids push facts past the card edge.","reproduction":"Open New Models with a 90-char id.","expected":"Text stays inside the card.","acceptance":["No overflow at 360px"],"diagnosis":"Grid track auto-sized to min-content.","proposedDirection":"Pin tracks to minmax(0,1fr).","unresolvedQuestions":["Also Squad cards?"],"relatedTicketIds":["tkt_prev"]}\n```';

proves({ claim: 'handoff.explicit_only', id: 'v6669.e.explicit_request_matrix', evidence: 'production-behavior', sourceRef: 'handoffEnvelope.isExplicitTicketRequest' }, () => {
  for (const yes of ['Make a ticket for that', 'please file a bug ticket', 'can you create a Work Queue ticket?', 'ok, ticket for that', 'draft a repair ticket']) assert.equal(isExplicitTicketRequest(yes), true, yes);
  for (const no of ['what is a ticket?', 'tickets are cheap', 'the ticketing system is slow', 'LocAI looks great']) assert.equal(isExplicitTicketRequest(no), false, no);
});

await provesAsync({ claim: 'handoff.explicit_only', id: 'v6669.e.draft_with_provenance_and_review_gate', evidence: 'production-behavior', sourceRef: 'workHandoff.maybeCreateDraftFromReply / requestWorkHandoff / confirmDraftTicket' }, async () => {
  const origin = { surface: 'project' as const, conversationId: 'c1', turnId: 't1', provider: 'anthropic' };
  assert.equal(await maybeCreateDraftFromReply('Why does this overflow?', `Because… ${BLOCK}`, { origin, sourceRefs: [REF] }), null, 'no explicit request → no ticket, even with a block (no autonomous spam)');
  assert.equal(await maybeCreateDraftFromReply('make a ticket for that', 'Sure! ```locai-ticket\n{not json}\n```', { origin }), null, 'a malformed block creates nothing');
  assert.equal(getTickets().length, 0);
  const t = (await maybeCreateDraftFromReply('make a ticket for that', `Here you go. ${BLOCK}`, { origin, sourceRefs: [REF] }))!;
  assert.equal(t.status, 'draft'); assert.equal(t.awaitingOwnerReview, true);
  assert.deepEqual(t.sourceRefs, [REF]); assert.equal(t.repoSnapshotId, 'snapZ'); assert.deepEqual(t.origin, origin);
  assert.deepEqual(t.acceptance, ['No overflow at 360px']); assert.deepEqual(t.unresolvedQuestions, ['Also Squad cards?']); assert.deepEqual(t.relatedTicketIds, ['tkt_prev']);
  assert.match(t.description, /Diagnosis \(model, advisory\): Grid track[\s\S]*Proposed direction \(advisory\): Pin tracks/);
  const blocked = await requestWorkHandoff({ ticketIds: [t.id], destination: 'hub', intent: 'repair' as never });
  assert.equal(blocked.ok, false); assert.match(blocked.error!, /need your review first/, 'an unreviewed surface draft cannot be routed');
  confirmDraftTicket(t.id);
  const after = getTickets().find(x => x.id === t.id)!;
  assert.equal(after.awaitingOwnerReview, false); assert.equal(after.status, 'backlog');
  const routed = await requestWorkHandoff({ ticketIds: [t.id], destination: 'hub', intent: 'repair' as never });
  assert.doesNotMatch(routed.error ?? '', /review first/, 'after the owner confirms, the review gate no longer applies');
});

proves({ claim: 'handoff.repair_request', id: 'v6669.e.structured_repair_request', evidence: 'production-behavior', sourceRef: 'workHandoff.buildWorkContextPacket → handoffEnvelope.buildRepairRequest' }, () => {
  const t = upsertTicket({ ...newTicket({ title: 'Fix overflow', description: 'x', acceptance: ['no overflow'], reproduction: 'open popover' }), sourceRefs: [REF], proposedDirection: 'pin tracks', unresolvedQuestions: ['Squad too?'], origin: { surface: 'interact' } } as never);
  const packet = buildWorkContextPacket({ tickets: [t], input: { ticketIds: [t.id], destination: 'hub', intent: 'repair' as never }, dossier: null, egress: {} as never });
  const r = packet.repairRequest!;
  assert.equal(r.version, 1); assert.deepEqual(r.ticketIds, [t.id]); assert.deepEqual(r.acceptanceCriteria, ['no overflow']);
  assert.deepEqual(r.reproduction, ['open popover']); assert.equal(r.repositorySnapshot, 'snapZ'); assert.deepEqual(r.sourceRefs, [REF]);
  assert.deepEqual(r.proposedDirection, ['pin tracks']); assert.deepEqual(r.unresolvedQuestions, ['Squad too?']);
  const text = renderRepairRequest(r);
  assert.match(text, /^STRUCTURED REPAIR REQUEST \(version 1\)\. You own the executable plan: the direction below is ADVICE/);
  assert.match(text, /Affected source \(LocAI snapshot snapZ\):\n- src\/components\/NewModelsIndicator\.tsx:40-60/);
  assert.equal(buildWorkContextPacket({ tickets: [t], input: { ticketIds: [t.id], destination: 'project', intent: 'discuss' as never }, dossier: null, egress: {} as never }).repairRequest, undefined, 'only Hub-bound packets carry the repair request');
});

await provesAsync({ claim: 'handoff.repair_request', id: 'v6669.e.planner_receives_envelopes', evidence: 'production-behavior', sourceRef: 'hub.planJob planPrompt ← renderRepairRequest / renderRoundtableHandoff' }, async () => {
  await ensureJobsLoaded(); setJobs([]);
  const t = getTickets()[0];
  const j = newJob('Repair', '', 'Repair the selected tickets.', { output: 'job' } as never);
  j.roles = [role('lead', 'anthropic', 'claude-sonnet-5', { kind: 'lead', canWrite: false }), role('impl', 'kimi', 'kimi-k3')];
  j.workContext = { repairRequest: buildRepairRequest([t]) } as never;
  j.roundtableHandoff = { version: 1, outcome: 'Pin the tracks and add a regression.', evidence: [REF], dissent: ['Grok thinks Squad is affected too'], files: [{ name: 'plan.md', sha256: 'abc' }], origin: { surface: 'roundtable', conversationId: 'rt1' } };
  setJobs([j]);
  const eng = scriptedEngine({ plan: { tasks: [{ title: 'Fix', detail: 'x', role: 'impl', dependsOn: [] }] } });
  await planJob(eng.deps, j.id);
  const prompt = JSON.stringify(eng.calls[0].args.messages);
  assert.match(prompt, /STRUCTURED REPAIR REQUEST/); assert.match(prompt, /direction below is ADVICE/, 'the Lead still owns the plan');
  assert.match(prompt, /ROUNDTABLE HANDOFF \(selected context, not the transcript\)\. Agreed outcome: Pin the tracks/);
  assert.match(prompt, /Grok thinks Squad is affected too/);
});

finishEvidenceSuite('v6.6.6.9 WS-E — surface drafts, review gate, structured handoffs');
