// v6.8.8 Gate A, item 2 — TIA as analyst: one "look into it" runner, clean-up proposals and model packets.
// Real modules with fakes for every read and for the local model. $0: no network, no Mac, no model, no GitHub.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { lookInto } from '../../src/utils/tai/analyst/lookInto';
import { addressedCandidates, housekeepingFindings, pathsNamed, stoppedJobCandidates, type CleanupReads, type CommitRead, type IssueRead, type JobRead } from '../../src/utils/tai/analyst/cleanup';
import { MAX_OPEN_PROPOSALS, CLEANUP_EVERY_MS, type Finding } from '../../src/utils/tai/analyst/finding';
import { cleanupStore, dismissFinding, findingsNow, loadAnalyst, setAnalystBackingForTests, writeFinding } from '../../src/utils/tai/analyst/store';
import { verifyAnswer, type LocalAsk, type TypedQuestion } from '../../src/utils/tai/analyst/verify';
import { cleanupInDowntime } from '../../src/utils/tai/analyst/downtime';
import { actOnProposal, liveActionHost, proposalActivity, DRAFT_KEPT_LINE } from '../../src/utils/tai/analyst/actions';
import { aboutThisModel, type PacketWeb, type WebPage, type RankedPassage } from '../../src/utils/tai/analyst/packet';
import { preparePacketFor, resolveDetectedModel } from '../../src/utils/tai/analyst/live';
import { recordRawCatalog, pendingDiscoveries, packetFor, confirmPacketPrices, unconfirmedPrices, updatePacketFact, PACKET_FIELDS, __resetDiscoveriesForTests, type PacketField,
  fitsPacketField, localDay, onSites, providerSites, siteOf } from '../../src/utils/modelDiscovery';
import { factsChecklist, essentialsMissing, intakeKey } from '../../src/utils/modelIntake';
import { PACKET_FIELD_QUESTION } from '../../src/utils/researchFindings';
import { __resetTicketDraftForTests, patchTicketDraft, getTicketDraft, clearTicketDraft, takeTicketSheetRequest } from '../../src/utils/ticketDraft';
import { takeWorkQueueFocus } from '../../src/utils/tickets';
import { subscribeHubSeed, clearPendingHubSeed, type HubSeedRequest } from '../../src/utils/hubSeed';
import { setActivityTransportForTests } from '../../src/utils/tai/activity/client';
import { DECLARED_CAPABILITIES } from '../../src/utils/tai/capabilities/declared';
import { proves, provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v688.gate_a.analyst', evidence: 'production-behavior' as const };
const DAY = 86_400_000, NOW = Date.parse('2026-11-22T12:00:00Z');
let mem: string | null = null;
const freshStore = async () => { mem = null; setAnalystBackingForTests({ load: async () => mem, save: async t => { mem = t; } }); await loadAnalyst(); };

// Every launcher call in this file: only TIA Activity may be written (ids and codes). Anything else fails the suite.
const calls: string[] = [];
setActivityTransportForTests((async (url: string) => { calls.push(String(url)); return { ok: true, status: 200, json: async () => ({ entry: { id: 'act-1' } }) } as Response; }) as typeof fetch);
globalThis.fetch = (async (u: string) => { calls.push(`unexpected:${u}`); return { ok: false, status: 404, json: async () => ({}) } as Response; }) as typeof fetch;

const issue = (n: number, o: Partial<IssueRead> = {}): IssueRead => ({ number: n, title: `Issue ${n}`, body: '', url: `https://github.com/o/r/issues/${n}`, createdAt: new Date(NOW - 30 * DAY).toISOString(), updatedAt: new Date(NOW - 2 * DAY).toISOString(), labels: ['bug'], milestone: null, ...o });
const sha = (c: string) => c.repeat(40).slice(0, 40);
const commit = (c: string, o: Partial<CommitRead> = {}): CommitRead => ({ sha: sha(c), date: new Date(NOW - DAY).toISOString(), subject: 'A change', body: '', files: [], url: `https://github.com/o/r/commit/${sha(c)}`, ...o });
const reads = (o: { issues?: IssueRead[] | (() => never); commits?: CommitRead[]; jobs?: JobRead[] } = {}): CleanupReads & { counts: Record<string, number> } => {
  const counts: Record<string, number> = { issues: 0, commits: 0, jobs: 0 };
  return { counts,
    issues: async () => { counts.issues++; if (typeof o.issues === 'function') o.issues(); return (o.issues as IssueRead[]) ?? []; },
    commits: async () => { counts.commits++; return o.commits ?? []; },
    jobs: async () => { counts.jobs++; return o.jobs ?? []; },
  };
};
const fakeAsk = (answer: (q: TypedQuestion) => Record<string, unknown>) => { const asked: TypedQuestion[] = []; const ask: LocalAsk = async q => { asked.push(q); return answer(q); }; return { ask, asked }; };
const cleanup = (r: CleanupReads, ask: LocalAsk, o: { mayContinue?: () => boolean } = {}) => lookInto({ subject: 'cleanup' }, { reads: r, ask, now: () => NOW, store: cleanupStore(), ...o });

try {
  // ── the runner ─────────────────────────────────────────────────────────────────────────────────────────────────────
  proves({ ...C, id: 'v688.a.verify_rules', sourceRef: 'analyst/verify.verifyAnswer' }, () => {
    const p = [{ label: 'W1', text: 'Context window: 400,000 tokens.', evidence: { kind: 'web' as const, ref: 'W1' } }];
    assert.equal(verifyAnswer({ value: '400K', cites: ['W1'] }, p).ok, true, 'the number is in the passage (400K = 400,000)');
    assert.deepEqual(verifyAnswer({ value: '512,000', cites: ['W1'] }, p), { ok: false, code: 'number-not-in-passage' });
    assert.deepEqual(verifyAnswer({ value: '400,000', cites: ['W2'] }, p), { ok: false, code: 'unknown-label' }, 'a label that was not offered');
    assert.deepEqual(verifyAnswer({ value: '400,000', cites: [] }, p), { ok: false, code: 'no-citation' });
  });

  await provesAsync({ ...C, id: 'v688.a.runner_drops_unverified_keeps_cited', sourceRef: 'analyst/lookInto → cleanup.runCleanup → verify' }, async () => {
    await freshStore();
    const i12 = issue(12, { title: 'Mic level stays at zero', body: 'The meter in src/components/TaiMic.tsx never moves.' }), i13 = issue(13, { title: 'Ticket sheet loses the title' });
    const r = reads({ issues: [i12, i13], commits: [commit('a', { subject: 'Fix the mic meter (#12)' }), commit('b', { subject: 'Keep the draft title', body: 'Closes #13', files: ['src/utils/ticketDraft.ts'] })] });
    // #12: the model says yes but cites only the issue → dropped. #13: yes citing both → written.
    const { ask, asked } = fakeAsk(q => /#12/.test(q.prompt) ? { addressed: 'yes', cites: 'I1' } : { addressed: 'yes', cites: 'I1 and C1' });
    const res = await cleanup(r, ask);
    assert.equal(asked.length, 2, 'two new candidates, two typed questions');
    assert.ok(asked.every(q => q.schema.name === 'TiaIssueAddressed' && /\[I1\]/.test(q.prompt) && /\[C1\]/.test(q.prompt)), 'labelled passages');
    assert.equal(res.dropped['no-citation'], 1, 'the claim citing one passage is dropped and counted');
    const ids = findingsNow().map(f => f.id);
    assert.ok(!ids.some(id => id.startsWith('addressed:#12')), 'never written');
    const f = findingsNow().find(x => x.id.startsWith('addressed:#13'))!;
    assert.ok(f, 'the verified claim is written');
    assert.equal(f.kind, 'issue-addressed');
    assert.deepEqual(f.evidence.map(e => [e.kind, e.ref]), [['issue', '13'], ['commit', sha('b')]], 'issue and commit evidence');
    assert.equal(f.evidence[0].url, 'https://github.com/o/r/issues/13'); assert.equal(f.evidence[1].url, `https://github.com/o/r/commit/${sha('b')}`);
    assert.deepEqual(f.actions, ['open-in-work-queue', 'dismiss']); assert.equal(f.focusIssue, 13);
    assert.ok(!/yes|I1|C1/.test(f.summary), 'the summary is LocAI\'s template, never the model\'s words');
  });

  await provesAsync({ ...C, id: 'v688.a.unsure_dropped_and_no_model_when_nothing_new', sourceRef: 'cleanup.runCleanup (judged pairs remembered)' }, async () => {
    await freshStore();
    const r = reads({ issues: [issue(20, { body: 'See src/a/b.ts' })], commits: [commit('c', { files: ['src/a/b.ts'] })] });
    const first = fakeAsk(() => ({ addressed: 'unsure', cites: 'none' }));
    const res = await cleanup(r, first.ask);
    assert.equal(first.asked.length, 1); assert.equal(res.dropped.unsure, 1); assert.equal(res.written.length, 0, 'unsure is never written');
    const again = fakeAsk(() => ({ addressed: 'yes', cites: 'I1 and C1' }));
    const res2 = await cleanup(r, again.ask);
    assert.equal(again.asked.length, 0, 'the same pair is not asked again'); assert.equal(res2.modelWoken, false, 'nothing new: no model is woken');
  });

  await provesAsync({ ...C, id: 'v688.a.no_finding_without_evidence', sourceRef: 'analyst/store.writeFinding' }, async () => {
    await freshStore();
    const bare: Finding = { id: 'x', subject: 'cleanup', kind: 'housekeeping', code: 'x', title: 't', summary: 's', evidence: [], createdAt: NOW, state: 'open', actions: ['dismiss'] };
    assert.equal(await writeFinding(bare), false); assert.equal(await writeFinding({ ...bare, evidence: [{ kind: 'issue', ref: '' }] }), false, 'evidence without a ref');
    assert.equal(findingsNow().length, 0);
  });

  await provesAsync({ ...C, id: 'v688.a.housekeeping_and_dismissed_not_reproposed', sourceRef: 'cleanup.housekeepingFindings + store dismissals' }, async () => {
    await freshStore();
    const list = [issue(1, { isIndex: true }), issue(30, { title: 'Hub lag while TIA talks' }), issue(31, { title: 'Hub lag, while TIA talks!' }), issue(32, { labels: [] }), issue(33, { updatedAt: new Date(NOW - 200 * DAY).toISOString() })];
    const hk = housekeepingFindings(list, NOW);
    assert.deepEqual(hk.map(f => f.code).sort(), ['duplicate-title', 'stale', 'unlabelled']);
    const dup = hk.find(f => f.code === 'duplicate-title')!;
    assert.deepEqual(dup.evidence.map(e => e.ref), ['31', '30']); assert.equal(dup.focusIssue, 31, 'the newer one is focused');
    const { ask, asked } = fakeAsk(() => ({ addressed: 'no', cites: 'none' }));
    await cleanup(reads({ issues: list }), ask);
    assert.equal(asked.length, 0, 'housekeeping needs no model');
    assert.equal(findingsNow().length, 3);
    await dismissFinding(dup.id);
    await cleanup(reads({ issues: list }), ask);
    assert.equal(findingsNow().filter(f => f.id === dup.id).length, 1, 'still one record, dismissed');
    assert.equal(findingsNow().find(f => f.id === dup.id)!.state, 'dismissed');
    // a fresh load (a restart) still remembers it
    setAnalystBackingForTests({ load: async () => mem, save: async t => { mem = t; } }); await loadAnalyst();
    await cleanup(reads({ issues: list }), ask);
    assert.equal(findingsNow().filter(f => f.state === 'open' && f.id === dup.id).length, 0, 'dismissed survives a restart and is not re-proposed');
  });

  await provesAsync({ ...C, id: 'v688.a.cap_and_stopped_jobs', sourceRef: 'cleanup.runCleanup (MAX_OPEN_PROPOSALS) + stoppedJobCandidates' }, async () => {
    await freshStore();
    const jobs: JobRead[] = [
      { id: 'job-a', name: 'Build the tides page', goal: 'A page of tides', status: 'stopped', createdAt: NOW - 3 * DAY, updatedAt: NOW - 2 * DAY },
      { id: 'job-b', name: 'Sort photos', goal: 'Sort', status: 'stopped', createdAt: NOW - 3 * DAY, updatedAt: NOW - 2 * DAY },
      { id: 'job-c', name: 'Sort photos', goal: 'Sort', status: 'done', createdAt: NOW - DAY, updatedAt: NOW - DAY },   // ran again later
    ];
    assert.deepEqual(stoppedJobCandidates(jobs, NOW).map(j => j.id), ['job-a'], 'a job run again later is not proposed');
    const many = Array.from({ length: 12 }, (_, k) => issue(100 + k, { title: `Same ${k % 2}`, labels: [] }));
    const r = reads({ issues: many, jobs });
    await lookInto({ subject: 'cleanup' }, { reads: { ...r, packTouches: async () => ['src/pages/Tides.tsx'] }, ask: fakeAsk(() => ({})).ask, now: () => NOW, store: cleanupStore() });
    assert.ok(findingsNow().filter(f => f.state === 'open').length <= MAX_OPEN_PROPOSALS, 'never more than five open');
    const job = findingsNow().find(f => f.id === 'job:job-a')!;
    assert.ok(job, 'the stopped job is proposed'); assert.deepEqual(job.actions, ['make-draft-job', 'file-as-ticket', 'dismiss']);
    assert.deepEqual(job.pack?.touches, ['src/pages/Tides.tsx'], 'the pack touches ride along'); assert.match(job.job!.goal, /Files this is likely to touch: src\/pages\/Tides\.tsx/);
  });

  proves({ ...C, id: 'v688.a.addressed_candidates_deterministic', sourceRef: 'cleanup.addressedCandidates / pathsNamed' }, () => {
    assert.deepEqual(pathsNamed('Broken in `src/utils/a.ts` and scripts/b.mjs.'), ['src/utils/a.ts', 'scripts/b.mjs']);
    const i = issue(7, { body: 'src/utils/a.ts' });
    const older = commit('d', { subject: 'touch #7', date: new Date(NOW - 40 * DAY).toISOString() });
    assert.equal(addressedCandidates([i], [older]).length, 0, 'a commit before the issue opened is never a candidate');
    assert.equal(addressedCandidates([i], [commit('e', { subject: 'Fix #70' })]).length, 0, '#70 is not #7');
    assert.equal(addressedCandidates([i], [commit('f', { files: ['src/utils/a.ts'] })])[0].why, 'touches-named-file');
  });

  // ── downtime ───────────────────────────────────────────────────────────────────────────────────────────────────────
  await provesAsync({ ...C, id: 'v688.a.no_beat_work_live_or_without_github', sourceRef: 'analyst/downtime.cleanupInDowntime' }, async () => {
    let ran = 0, last: number | null = null;
    const gate = (o: { idle?: boolean; mac?: boolean; skipped?: 'github-not-connected' } = {}) => ({
      now: () => NOW, idleAllowed: () => o.idle ?? true, macIdle: async () => o.mac ?? true, lastRunAt: async () => last, setLastRunAt: async (t: number) => { last = t; },
      run: async () => { ran++; return { written: [], asked: 0, candidates: 0, dropped: {}, modelWoken: false, ...(o.skipped ? { skipped: o.skipped } : {}) }; },
    });
    assert.deepEqual(await cleanupInDowntime('wake', gate()), { ran: false, why: 'not-a-timer-beat' });
    assert.deepEqual(await cleanupInDowntime('start-up', gate()), { ran: false, why: 'not-a-timer-beat' });
    assert.deepEqual(await cleanupInDowntime('timer', gate({ idle: false })), { ran: false, why: 'conversation-or-idle-off' }, 'a live conversation (or idle work off): nothing runs');
    assert.deepEqual(await cleanupInDowntime('timer', gate({ mac: false })), { ran: false, why: 'mac-busy' });
    assert.equal(ran, 0, 'no read at all in those cases');
    assert.deepEqual(await cleanupInDowntime('timer', gate({ skipped: 'github-not-connected' })), { ran: false, why: 'github-not-connected' });
    assert.equal(last, null, 'not counted as a run');
    assert.equal((await cleanupInDowntime('timer', gate())).ran, true); assert.equal(last, NOW);
    assert.deepEqual(await cleanupInDowntime('timer', gate()), { ran: false, why: 'not-due' }, `at most once every ${CLEANUP_EVERY_MS / 3_600_000} hours`);
    // GitHub not connected inside the run: nothing else is read and no model is asked.
    await freshStore();
    const r = reads({ issues: () => { throw Object.assign(new Error('Connect GitHub'), { code: 'not_connected' }); } });
    const { ask, asked } = fakeAsk(() => ({}));
    const res = await cleanup(r, ask);
    assert.equal(res.skipped, 'github-not-connected'); assert.equal(asked.length, 0); assert.equal(r.counts.commits + r.counts.jobs, 0, 'nothing more read');
    // A conversation starting mid-run stops the questions.
    await freshStore();
    const two = reads({ issues: [issue(40, { title: 'A' }), issue(41, { title: 'B' })], commits: [commit('1', { subject: '#40' }), commit('2', { subject: '#41' })] });
    let live = false; const q = fakeAsk(() => { live = true; return { addressed: 'no', cites: 'none' }; });
    await cleanup(two, q.ask, { mayContinue: () => !live });
    assert.equal(q.asked.length, 1, 'stops between questions once a conversation is live');
  });

  // ── Today's actions ──────────────────────────────────────────────────────────────────────────────────────────────────
  await provesAsync({ ...C, id: 'v688.a.file_as_ticket_never_overwrites_a_dirty_draft', sourceRef: 'analyst/actions.actOnProposal (liveActionHost: ticketDraft, tickets, hubSeed)' }, async () => {
    await freshStore(); __resetTicketDraftForTests(); takeTicketSheetRequest();
    const f: Finding = { id: 'job:job-z', subject: 'cleanup', kind: 'job-follow-up', code: 'stopped-job', title: 'Stopped', summary: 's', createdAt: NOW, state: 'open', actions: ['make-draft-job', 'file-as-ticket', 'dismiss'],
      evidence: [{ kind: 'job', ref: 'job-z', title: 'Tides' }], ticket: { title: 'Hub job stopped before it finished: Tides', type: 'task', description: 'A Hub job stopped.\n- Hub job job job-z: Tides' }, job: { name: 'Redo: Tides', goal: 'A page of tides' } };
    await writeFinding(f);
    const host = await liveActionHost();
    patchTicketDraft({ title: 'My own half-written ticket' });
    const kept = await actOnProposal(f, 'file-as-ticket', host);
    assert.deepEqual(kept, { ok: false, kept: true, text: DRAFT_KEPT_LINE });
    assert.equal(getTicketDraft().title, 'My own half-written ticket', 'Ty\'s draft is untouched'); assert.equal(takeTicketSheetRequest(), false, 'the sheet is not opened over it');
    assert.equal(findingsNow().find(x => x.id === f.id)!.state, 'open', 'the proposal is kept');
    await clearTicketDraft('discarded');
    const filed = await actOnProposal(f, 'file-as-ticket', host);
    assert.equal(filed.ok, true);
    assert.equal(getTicketDraft().title, f.ticket!.title); assert.equal(getTicketDraft().type, 'task'); assert.match(getTicketDraft().description, /job-z/, 'the description carries the evidence');
    assert.equal(takeTicketSheetRequest(), true, 'the New ticket sheet is asked for; Ty presses Create');
    assert.equal(findingsNow().find(x => x.id === f.id)!.state, 'acted');
  });

  await provesAsync({ ...C, id: 'v688.a.make_draft_job_opens_a_draft_starts_nothing', sourceRef: 'analyst/actions → hubSeed.requestHubJob' }, async () => {
    await freshStore(); calls.length = 0;
    const seeds: HubSeedRequest[] = []; const off = subscribeHubSeed(s => { seeds.push(s); });
    const f: Finding = { id: 'job:job-y', subject: 'cleanup', kind: 'job-follow-up', code: 'stopped-job', title: 'Stopped', summary: 's', createdAt: NOW, state: 'open', actions: ['make-draft-job', 'dismiss'],
      evidence: [{ kind: 'job', ref: 'job-y' }], job: { name: 'Redo: Tides', goal: 'A page of tides\n\nFiles this is likely to touch: src/pages/Tides.tsx' }, pack: { touches: ['src/pages/Tides.tsx'] } };
    await writeFinding(f);
    const r = await actOnProposal(f, 'make-draft-job', await liveActionHost());
    off(); clearPendingHubSeed();
    assert.equal(r.ok, true);
    assert.equal(seeds.length, 1); assert.equal(seeds[0].name, 'Redo: Tides'); assert.match(seeds[0].goal, /Tides\.tsx/);
    assert.equal(seeds[0].presetId, undefined, 'an ordinary draft, no preset'); assert.ok(!('start' in seeds[0]), 'nothing asks for it to start');
    assert.ok(calls.every(u => u.startsWith('/launcher/tai/activity/')), `only TIA Activity was written (${calls.join(', ')})`);
    // Open in Work Queue: the focus request only (Ty resolves or closes it there).
    const g: Finding = { ...f, id: 'addressed:#5@abcdef1', kind: 'issue-addressed', actions: ['open-in-work-queue', 'dismiss'], focusIssue: 5, evidence: [{ kind: 'issue', ref: '5' }] };
    await writeFinding(g);
    assert.equal((await actOnProposal(g, 'open-in-work-queue', await liveActionHost())).ok, true); assert.equal(takeWorkQueueFocus(), 5);
  });

  proves({ ...C, id: 'v688.a.activity_ids_and_codes_only', sourceRef: 'analyst/actions.proposalActivity' }, () => {
    const f: Finding = { id: 'addressed:#9@1234567', subject: 'cleanup', kind: 'issue-addressed', code: 'addressed', title: 'Issue #9 about my private trip', summary: 'Secret words', createdAt: NOW, state: 'open', actions: ['dismiss'], evidence: [{ kind: 'issue', ref: '9', title: 'My private trip', url: 'https://x' }, { kind: 'commit', ref: sha('9'), title: 'private subject' }] };
    const e = JSON.stringify(proposalActivity(f, 'dismiss', 'ran', NOW));
    assert.ok(!/private|Secret|trip/i.test(e), 'no titles, summaries or subjects'); assert.match(e, /issue:9/); assert.match(e, /commit:999999999999/);
  });

  // ── packets ──────────────────────────────────────────────────────────────────────────────────────────────────────────
  const page = (url: string, title: string, text: string): WebPage => ({ url, title, text, fetchedAt: NOW - 1000 });
  // v6.8.8 close (F8): a price is kept only from the provider's own site, so the price table is OpenAI's page (a site LocAI
  // already knows for OpenAI: pricingProvenance PRICE_SOURCES). Was example.test; what the test proves is unchanged.
  const PRICE_TABLE = page('https://developers.openai.com/api/docs/pricing', 'API pricing', 'Pricing per 1M tokens.\nModel gpt-9.9-astra-fixture: input $2.50; cached input $0.25; output $10.00.\nModel gpt-9.9-sol-fixture: input $1.25; cached input $0.13; output $5.00.');
  const LIMITS = page('https://example.test/astra', 'GPT-9.9 Astra Fixture', 'GPT-9.9 Astra Fixture accepts text and image input and writes text. Context window: 400,000 tokens. Max output: 128,000 tokens.');
  const fakeWeb = (on = true) => {
    const reads: string[] = [];
    const web: PacketWeb = {
      pagesOn: async () => on,
      read: async q => { reads.push(q); return /pricing/.test(q) ? [PRICE_TABLE] : /context window/.test(q) ? [LIMITS] : [page('https://example.test/other', 'Other', 'Nothing useful here about gpt-9.9-astra-fixture.')]; },
      rank: async (_q, pages) => pages.map((p, i): RankedPassage => ({ label: `W${i + 1}`, text: p.text, page: p })),
    };
    return { web, reads };
  };
  const answers: Partial<Record<PacketField, Record<string, unknown>>> = {
    'limits.context': { value: '400,000 tokens', source: 'W1' },
    'limits.maxOutput': { value: '256,000 tokens', source: 'W1' },           // not on the page: discarded
    'modalities.input': { value: 'text and image', source: 'W1' },
    'pricing.input': { value: '$1.25', source: 'W1' },                       // Sol's row: discarded
    'pricing.output': { value: '$10.00', source: 'W1' },                     // Astra's row: kept as a candidate
    'pricing.cachedInput': { value: '$0.25', source: 'W3' },                 // a label that was not offered
  };
  const packetAsk = fakeAsk(q => { const f = (Object.keys(answers) as PacketField[]).find(k => q.prompt.includes(`The fact: ${PACKET_FIELD_QUESTION[k]}.`)); return f ? answers[f]! : { value: '', source: 'not_found' }; });

  await provesAsync({ ...C, id: 'v688.a.packet_every_field_sourced_or_unknown', sourceRef: 'analyst/live.preparePacketFor → packet.preparePacket → modelDiscovery.updatePacketFact' }, async () => {
    __resetDiscoveriesForTests(); await freshStore();
    recordRawCatalog('openai', [{ id: 'gpt-9.9-astra-fixture', displayName: 'GPT-9.9 Astra Fixture' }]);
    const d = pendingDiscoveries().find(x => x.model === 'gpt-9.9-astra-fixture')!;
    assert.ok(d, 'detected');
    const w = fakeWeb();
    const run = await preparePacketFor(d, { ask: packetAsk.ask, web: w.web });
    assert.equal(run.state, 'done');
    assert.equal(w.reads.length, 5, 'five searches, not eighteen');
    const p = packetFor('openai', 'gpt-9.9-astra-fixture')!;
    for (const f of PACKET_FIELDS) {
      const x = p.facts[f];
      if (x.by !== 'tia') { assert.equal(x.status, 'known', `${f}: not looked up only because it was already known`); continue; }
      const found = x.status === 'known' && !!x.sourceUrl && !!x.fetchedAt && !!x.source;
      const unknownAfter = x.status === 'unknown' && Array.isArray(x.pagesRead) && !!x.source && x.value === null;
      assert.ok(found || unknownAfter, `${f} ends as value+source+date or unknown after looking (${JSON.stringify(x)})`);
    }
    assert.equal(p.facts['limits.context'].value, 400000); assert.equal(p.facts['limits.context'].sourceUrl, LIMITS.url); assert.equal(p.facts['limits.context'].fetchedAt, LIMITS.fetchedAt);
    assert.equal(p.facts['limits.maxOutput'].status, 'unknown', 'a number not in its passage is discarded'); assert.deepEqual(p.facts['limits.maxOutput'].pagesRead, [LIMITS.url], 'with the pages read');
    assert.equal(p.facts['pricing.input'].status, 'unknown', 'the neighbour row\'s price is discarded'); assert.equal(p.facts['pricing.input'].candidate, undefined);
    assert.equal(p.facts['pricing.cachedInput'].candidate, undefined, 'a citation that was not offered is discarded');
    assert.equal(p.facts['lifecycle.deprecation'].status, 'unknown'); assert.ok(p.facts['lifecycle.deprecation'].pagesRead!.length >= 1);
    const out = run.result!.fields.find(f => f.field === 'pricing.output')!;
    assert.equal(out.state, 'price-unresolved'); assert.equal(p.facts['pricing.output'].candidate?.amount, 10); assert.equal(p.facts['pricing.output'].candidate?.sourceUrl, PRICE_TABLE.url);
    assert.equal(run.result!.dropped['wrong-row'], 1); assert.equal(run.result!.dropped['number-not-in-passage'], 1); assert.equal(run.result!.dropped['unknown-label'], 1);
    const fnd = findingsNow().find(x => x.id === `packet:${intakeKey(d)}`)!;
    assert.ok(fnd && fnd.evidence.every(e => e.kind === 'web' && !!e.url), 'the packet finding carries the pages as evidence');
  });

  await provesAsync({ ...C, id: 'v688.a.price_unresolved_until_confirm', sourceRef: 'modelDiscovery.confirmPacketPrices + modelIntake.factsChecklist' }, async () => {
    const m = { provider: 'openai' as const, model: 'gpt-9.9-astra-fixture' };
    const p = packetFor('openai', 'gpt-9.9-astra-fixture')!;
    assert.deepEqual(unconfirmedPrices(p), ['pricing.output']);
    assert.equal(factsChecklist(m).find(f => f.id === 'price')!.known, false, 'downstream, the price is not known');
    assert.ok(essentialsMissing(m).includes('Price'), 'so it cannot be marked ready');
    assert.deepEqual(confirmPacketPrices(p.id, ['pricing.input']), [], 'a field without a candidate is not confirmed');
    assert.deepEqual(confirmPacketPrices(p.id, ['pricing.output'], NOW), ['pricing.output']);
    const after = packetFor('openai', 'gpt-9.9-astra-fixture')!.facts['pricing.output'];
    assert.equal(after.status, 'known'); assert.equal(after.value, 10); assert.equal(after.confirmedAt, NOW); assert.ok(after.source!.includes(`confirmed by Ty ${localDay(NOW)}`), after.source);   // v6.8.8 close (F9): Ty's own day, was the UTC ISO day
  });

  proves({ ...C, id: 'v688.a.table_row_taken_from_the_right_row', sourceRef: 'analyst/packet.aboutThisModel' }, () => {
    const m = { key: 'openai:gpt-9.9-astra-fixture', provider: 'openai', model: 'gpt-9.9-astra-fixture', displayName: 'GPT-9.9 Astra Fixture' };
    const p = { label: 'W1', text: PRICE_TABLE.text, pageText: PRICE_TABLE.text, evidence: { kind: 'web' as const, ref: 'W1' } };
    assert.deepEqual(aboutThisModel('$2.50', p, m), { ok: true });
    assert.deepEqual(aboutThisModel('$1.25', p, m), { ok: false, code: 'wrong-row' });
    assert.deepEqual(aboutThisModel('$2.50', { ...p, text: 'Input $2.50 per 1M tokens.', pageText: 'Gemini 4 Neon pricing. Input $2.50 per 1M tokens.' }, m), { ok: false, code: 'page-not-about-model' });
  });

  await provesAsync({ ...C, id: 'v688.a.web_pages_off_reads_nothing', sourceRef: 'analyst/packet.preparePacket (pagesOn false)' }, async () => {
    __resetDiscoveriesForTests(); await freshStore();
    // v6.8.8.4 Gate E (E2): a permanent unwired fixture id (a raw catalog id not yet known), not the real Neon a job integrates.
    recordRawCatalog('gemini', ['gemini-4-unwired-fixture']);
    const d = pendingDiscoveries().find(x => x.model === 'gemini-4-unwired-fixture')!;
    const w = fakeWeb(false); const q = fakeAsk(() => ({}));
    const run = await preparePacketFor(d, { ask: q.ask, web: w.web });
    assert.equal(run.state, 'web-off'); assert.match(run.text!, /Web pages are off/);
    assert.equal(w.reads.length, 0, 'nothing searched or read'); assert.equal(q.asked.length, 0, 'no model asked');
    assert.ok(PACKET_FIELDS.every(f => packetFor('gemini', 'gemini-4-unwired-fixture')!.facts[f].by !== 'tia'), 'no field written');
  });

  // ── v6.8.8 close: Ty's gpt-9.9-sol-fixture packet (F6 to F9), built from the strings on his card ─────────────────────────────
  const YT_TITLE = 'GPT-9.9 Sol Fixture Is Already Here? (How to Test If You\'re Routed)';
  const YT_HEADING = '9.9 Sol Fixture vs 6.1 Sol, same prompt';
  const YOUTUBE = page('https://www.youtube.com/watch?v=solfixture', YT_TITLE, `${YT_TITLE}\n${YT_HEADING}\nWe send gpt-9.9-sol-fixture and gpt-6.1-sol the same prompt with tools on.`);
  const SOL_DOCS = page('https://developers.openai.com/api/docs/models/gpt-9.9-sol-fixture', 'GPT-9.9 Sol Fixture | OpenAI API', 'GPT-9.9 Sol Fixture supports function calling and structured outputs. Built-in tools: web search, file search, code interpreter. Available in the Responses API only.');
  const SOL_PRICES = page('https://developers.openai.com/api/docs/pricing', 'API pricing', 'Pricing per 1M tokens.\nModel gpt-9.9-sol-fixture: input $2•$10; output $10.00.');
  const FORGEEKS = page('https://computingforgeeks.com/gpt-9-9-sol-fixture-api-pricing/', 'GPT-9.9 Sol Fixture API pricing explained', 'GPT-9.9 Sol Fixture tool prices: web search $0.0136 per call.');
  const TOOL_FIELDS: PacketField[] = ['tools.functionCalling', 'tools.structuredOutput', 'tools.hosted', 'transport.restrictions'];
  const fieldOf = (q: TypedQuestion) => (Object.keys(PACKET_FIELD_QUESTION) as PacketField[]).find(k => q.prompt.includes(`The fact: ${PACKET_FIELD_QUESTION[k]}.`))!;
  const solWeb = (byLookup: (q: string) => WebPage[]): PacketWeb => ({ pagesOn: async () => true, read: async q => byLookup(q),
    rank: async (_q, pages) => pages.map((p, i): RankedPassage => ({ label: `W${i + 1}`, text: p.text, page: p })) });
  const solDetected = () => { __resetDiscoveriesForTests(); recordRawCatalog('openai', [{ id: 'gpt-9.9-sol-fixture', displayName: 'GPT-9.9 Sol Fixture' }]); return pendingDiscoveries().find(x => x.model === 'gpt-9.9-sol-fixture')!; };
  const sol = { provider: 'openai' as const, model: 'gpt-9.9-sol-fixture' };

  proves({ ...C, id: 'v688.close.field_types_and_provider_sites', sourceRef: 'modelDiscovery.fitsPacketField + providerSites + onSites + localDay' }, () => {
    for (const f of TOOL_FIELDS) assert.equal(fitsPacketField(f, YT_HEADING), false, `${f}: a page heading does not answer it`);
    assert.equal(fitsPacketField('tools.functionCalling', 'yes'), true); assert.equal(fitsPacketField('tools.structuredOutput', 'No'), true);
    assert.equal(fitsPacketField('tools.hosted', 'web search, file search, code interpreter'), true);
    assert.equal(fitsPacketField('transport.restrictions', 'Responses API only (/v1/responses)'), true, 'an API path is a name, not a number');
    assert.equal(fitsPacketField('pricing.input', '$2•$10'), false, 'two prices from one row are not the input price');
    assert.equal(fitsPacketField('pricing.input', '$2.00'), true); assert.equal(fitsPacketField('pricing.input', 2), true);
    assert.equal(fitsPacketField('pricing.tools', '$10 per 1,000 calls'), true, 'one price with its unit');
    assert.equal(fitsPacketField('limits.context', '400,000 tokens'), true); assert.equal(fitsPacketField('limits.context', 'large'), false);
    // The provider's sites come from what LocAI already holds for it (API host, first-party price page), never a list here.
    assert.ok(providerSites('openai').includes('openai.com'), JSON.stringify(providerSites('openai')));
    assert.ok(!providerSites('openai').some(s => /youtube|computingforgeeks/.test(s)));
    assert.equal(siteOf('api.openai.com'), 'openai.com'); assert.equal(siteOf('Connected Alibaba deployment'), null); assert.equal(siteOf('127.0.0.1'), null);
    assert.equal(onSites(SOL_DOCS.url, providerSites('openai')), true); assert.equal(onSites(YOUTUBE.url, providerSites('openai')), false); assert.equal(onSites(FORGEEKS.url, providerSites('openai')), false);
    assert.equal(onSites('https://notopenai.com/x', ['openai.com']), false, 'a host under the site, not a look-alike');
    // F9: 01:46 UTC on the 23rd is the evening of the 22nd in a UTC-5 zone.
    assert.equal(localDay(Date.parse('2026-11-23T01:46:00Z'), 'America/New_York'), 'Nov 22, 2026');
    assert.equal(localDay(Date.parse('2026-11-23T01:46:00Z'), 'UTC'), 'Nov 23, 2026');
  });

  await provesAsync({ ...C, id: 'v688.close.tools_from_a_video_heading_not_kept', sourceRef: 'analyst/packet.preparePacket (fitsPacketField) + modelIntake.factsChecklist' }, async () => {
    const d = solDetected(); await freshStore();
    // Only the video page is read: the model hands back its heading for every tools fact. None fits its field.
    const ask = fakeAsk(q => TOOL_FIELDS.includes(fieldOf(q)) ? { value: YT_HEADING, source: 'W1' } : { value: '', source: 'not_found' });
    const run = await preparePacketFor(d, { ask: ask.ask, web: solWeb(q => /function calling/.test(q) ? [YOUTUBE] : []) });
    const p = packetFor('openai', 'gpt-9.9-sol-fixture')!;
    for (const f of TOOL_FIELDS) { assert.equal(p.facts[f].status, 'unknown', `${f} is unknown after looking`); assert.deepEqual(p.facts[f].pagesRead, [YOUTUBE.url]); }
    assert.equal(run.result!.dropped['not-its-type'], 4);
    assert.equal(factsChecklist(sol).find(f => f.id === 'tools')!.known, false, 'the summary does not say "Tools: known (9.9 Sol Fixture vs 6.1 Sol…)"');
    // A heading kept by the build before this check (still on Ty's Mac until she looks again) is not shown as known.
    updatePacketFact(p.id, 'tools.functionCalling', { value: YT_HEADING, status: 'known', by: 'tia', sourceUrl: YOUTUBE.url, sourceTitle: YT_TITLE, fetchedAt: NOW, source: `${YT_TITLE} (${YOUTUBE.url}), read 2026-11-22` });
    assert.equal(factsChecklist(sol).find(f => f.id === 'tools')!.known, false);
  });

  await provesAsync({ ...C, id: 'v688.close.provider_pages_win', sourceRef: 'analyst/packet.preparePacket (providerSites first) + analyst/live.preparePacketFor' }, async () => {
    const d = solDetected(); await freshStore();
    const answer = (q: TypedQuestion) => {
      const f = fieldOf(q);
      if (q.prompt.includes('youtube.com')) return TOOL_FIELDS.includes(f) ? { value: YT_HEADING, source: 'W1' } : { value: '', source: 'not_found' };
      if (f === 'tools.functionCalling' || f === 'tools.structuredOutput') return { value: 'yes', source: 'W1' };
      if (f === 'tools.hosted') return { value: 'web search, file search, code interpreter', source: 'W1' };
      if (f === 'transport.restrictions') return { value: 'Responses API only', source: 'W1' };
      return { value: '', source: 'not_found' };
    };
    const ask = fakeAsk(answer);
    await preparePacketFor(d, { ask: ask.ask, web: solWeb(q => /function calling/.test(q) ? [YOUTUBE, SOL_DOCS] : []) });   // the video ranks first
    const toolQs = ask.asked.filter(q => TOOL_FIELDS.includes(fieldOf(q)));
    assert.equal(toolQs.length, 4);
    assert.ok(toolQs.every(q => !q.prompt.includes('youtube.com') && q.prompt.includes(SOL_DOCS.url)), 'only the provider\'s passages are offered');
    const fc = toolQs.find(q => fieldOf(q) === 'tools.functionCalling')!;
    assert.deepEqual(fc.schema.fields[0].choices, ['yes', 'no'], 'a yes-or-no fact is asked as yes or no');
    const p = packetFor('openai', 'gpt-9.9-sol-fixture')!;
    assert.equal(p.facts['tools.functionCalling'].value, 'yes'); assert.equal(p.facts['tools.functionCalling'].sourceUrl, SOL_DOCS.url);
    assert.equal(p.facts['tools.hosted'].value, 'web search, file search, code interpreter');
    const tools = factsChecklist(sol).find(f => f.id === 'tools')!;
    assert.ok(tools.known && tools.detail!.startsWith('can call tools · GPT-9.9 Sol Fixture | OpenAI API'), tools.detail);
  });

  await provesAsync({ ...C, id: 'v688.close.one_price_from_the_provider', sourceRef: 'analyst/packet.preparePacket (price kind, provider page) + modelDiscovery.unconfirmedPrices' }, async () => {
    const d = solDetected(); await freshStore();
    const ask = fakeAsk(q => {
      const f = fieldOf(q);
      if (f === 'pricing.input') return { value: '$2•$10', source: 'W1' };
      if (f === 'pricing.output') return { value: '$10.00', source: 'W1' };
      if (f === 'pricing.tools') return { value: '$0.0136', source: 'W1' };
      return { value: '', source: 'not_found' };
    });
    // The price search reads OpenAI's table and computingforgeeks.com; OpenAI's passages win, so the other page's is not
    // offered. Then, with only the other page read, its price is still not kept.
    const run = await preparePacketFor(d, { ask: ask.ask, web: solWeb(q => /pricing/.test(q) ? [SOL_PRICES, FORGEEKS] : []) });
    let p = packetFor('openai', 'gpt-9.9-sol-fixture')!;
    // v6.8.8.5 session 3 (Gate C1): was "'$2•$10' is two prices: not the input price" (the one-price rule dropped it). With two amounts
    // the clause that names the price decides: "input $2" is the input price, so $2 is kept as the candidate. Two amounts in one
    // clause with no price word of their own are still not a price (proved below, and in v6885-s3-gate-c1-neon-pages.ts).
    assert.equal(p.facts['pricing.input'].status, 'unknown'); assert.equal(p.facts['pricing.input'].candidate?.stated, '$2', 'the clause naming the input price decides');
    assert.equal(run.result!.dropped['not-its-type'], undefined);
    const AMBIG = page('https://developers.openai.com/api/docs/pricing', 'API pricing', 'Pricing per 1M tokens.\nModel gpt-9.9-sol-fixture: $2 or $10 depending on the tier.');
    const d1 = solDetected(); await freshStore();
    const run1 = await preparePacketFor(d1, { ask: ask.ask, web: solWeb(q => /pricing/.test(q) ? [AMBIG] : []) });
    p = packetFor('openai', 'gpt-9.9-sol-fixture')!;
    assert.equal(p.facts['pricing.input'].candidate, undefined, 'two amounts the page does not tell apart are not the input price'); assert.equal(run1.result!.dropped['not-its-type'], 1);
    assert.match(p.facts['pricing.input'].why!, /2 prices were read/);
    const d0 = solDetected(); await freshStore();
    await preparePacketFor(d0, { ask: ask.ask, web: solWeb(q => /pricing/.test(q) ? [SOL_PRICES, FORGEEKS] : []) });
    p = packetFor('openai', 'gpt-9.9-sol-fixture')!;
    assert.equal(p.facts['pricing.output'].candidate?.stated, '$10.00'); assert.equal(p.facts['pricing.output'].candidate?.sourceUrl, SOL_PRICES.url);
    assert.ok(ask.asked.filter(q => fieldOf(q) === 'pricing.tools').every(q => !q.prompt.includes('computingforgeeks.com')), 'the provider\'s table wins');
    const d2 = solDetected(); await freshStore();
    const run2 = await preparePacketFor(d2, { ask: ask.ask, web: solWeb(q => /pricing/.test(q) ? [FORGEEKS] : []) });
    p = packetFor('openai', 'gpt-9.9-sol-fixture')!;
    assert.equal(p.facts['pricing.tools'].candidate, undefined, 'a price on computingforgeeks.com is not kept'); assert.equal(p.facts['pricing.tools'].status, 'unknown');
    assert.equal(run2.result!.dropped['not-provider-page'], 1);
    assert.deepEqual(unconfirmedPrices(p), [], 'nothing waits for Ty');
    // Candidates kept by the build before these checks (still on Ty's Mac) are not offered for Confirm.
    updatePacketFact(p.id, 'pricing.input', { value: null, status: 'unknown', by: 'tia', candidate: { stated: '$2•$10', amount: 2, sourceUrl: SOL_PRICES.url, sourceTitle: 'API pricing', fetchedAt: NOW } });
    updatePacketFact(p.id, 'pricing.tools', { value: null, status: 'unknown', by: 'tia', candidate: { stated: '$0.0136', amount: 0.0136, sourceUrl: FORGEEKS.url, sourceTitle: FORGEEKS.title, fetchedAt: NOW } });
    updatePacketFact(p.id, 'pricing.output', { value: null, status: 'unknown', by: 'tia', candidate: { stated: '$10.00', amount: 10, sourceUrl: SOL_PRICES.url, sourceTitle: 'API pricing', fetchedAt: NOW } });
    p = packetFor('openai', 'gpt-9.9-sol-fixture')!;
    assert.deepEqual(unconfirmedPrices(p), ['pricing.output'], 'only the one price from the provider\'s page waits for Ty ("not confirmed yet")');
    assert.deepEqual(confirmPacketPrices(p.id, ['pricing.input', 'pricing.tools', 'pricing.output'], NOW), ['pricing.output']);
  });

  await provesAsync({ ...C, id: 'v688.close.read_date_is_tys_day_in_both', sourceRef: 'modelDiscovery.localDay ← analyst/packet + modelIntake.factsChecklist + NewModelsSpace readOn' }, async () => {
    const was = process.env.TZ;
    process.env.TZ = 'America/New_York';   // UTC-5 in November
    try {
      const d = solDetected(); await freshStore();
      const at = Date.parse('2026-11-23T01:46:00Z');
      const limits = { ...page('https://developers.openai.com/api/docs/models/gpt-9.9-sol-fixture', 'GPT-9.9 Sol Fixture | OpenAI API', 'GPT-9.9 Sol Fixture: context window 400,000 tokens.'), fetchedAt: at };
      const ask = fakeAsk(q => fieldOf(q) === 'limits.context' ? { value: '400,000 tokens', source: 'W1' } : { value: '', source: 'not_found' });
      await preparePacketFor(d, { ask: ask.ask, web: solWeb(q => /context window/.test(q) ? [limits] : []) });
      const ctx = factsChecklist(sol).find(f => f.id === 'context')!;
      assert.ok(ctx.detail!.includes('read Nov 22, 2026') && !ctx.detail!.includes('2026-11-23'), ctx.detail);
      assert.equal(localDay(at), 'Nov 22, 2026', 'the card\'s fact list uses the same formatter (NewModelsSpace readOn = localDay)');
      assert.ok(packetFor('openai', 'gpt-9.9-sol-fixture')!.facts['limits.context'].source!.includes('read Nov 22, 2026'), 'and the record TIA wrote');
    } finally { if (was === undefined) delete process.env.TZ; else process.env.TZ = was; }
  });

  // ── the ask TIA's models can call ───────────────────────────────────────────────────────────────────────────────────
  proves({ ...C, id: 'v688.a.prepare_packet_capability', sourceRef: 'capabilities/declared prepare.model-packet + analyst/live.resolveDetectedModel' }, () => {
    const c = DECLARED_CAPABILITIES.find(x => x.id === 'prepare.model-packet')!;
    assert.ok(c); assert.equal(c.effect, 'read'); assert.equal(c.modelCallable, true); assert.equal(c.cost.basis, 'free'); assert.deepEqual(c.consentFrom, { kind: 'ledger', id: 'browser-read' });
    assert.ok(c.description.length <= 200);
    const list = [{ provider: 'openai', model: 'gpt-9.9-astra-fixture', firstSeenAt: 1 }, { provider: 'openai', model: 'gpt-9.9-sol-fixture', firstSeenAt: 1 }, { provider: 'gemini', model: 'gemini-4-neon', firstSeenAt: 1, facts: { displayName: 'Gemini 4 Neon', observedAvailability: 'listed' as const, fetchedAt: 1 } }] as never[];
    assert.equal(('model' in resolveDetectedModel('GPT 9.9 Astra Fixture', list)) && (resolveDetectedModel('GPT 9.9 Astra Fixture', list) as { model: { model: string } }).model.model, 'gpt-9.9-astra-fixture');
    assert.equal((resolveDetectedModel('Gemini 4 Neon', list) as { model: { model: string } }).model.model, 'gemini-4-neon', 'by display name');
    assert.deepEqual((resolveDetectedModel('gpt 9.9', list) as { choices: string[] }).choices, ['gpt-9.9-astra-fixture', 'gpt-9.9-sol-fixture'], 'two match: it asks which');
  });

  /* v6.8.8.12 s2B (0.3, rule 19): a new model's pages are read by her active deep brain, under his settings. Exactly one analyst
     file may reach a paid or cloud brain (deepAsk.ts, by these imports and no others); only the model packet uses it
     (live.ts preparePacketFor); the clean-up still has only Apple's on-device model.
     v6.8.8.12 s3 (A1, rule 19): the deep ask is free only now (no paid brain among its imports), and the one paid call of the
     analyst is brains/paidBrain.paidRead, imported alone by live.ts and made only for a reader he named. */
  provesStatic({ claim: 'v688.gate_a.analyst', id: 'v688.a.no_paid_or_cloud_path_from_analyst', sourceRef: 'src/utils/tai/analyst/** imports' }, () => {
    const dir = join(process.cwd(), 'src/utils/tai/analyst');
    const CORE = new Set(['finding.ts', 'store.ts', 'verify.ts', 'cleanup.ts', 'packet.ts', 'wholeRead.ts', 'lookInto.ts', 'downtime.ts', 'runs.ts']);
    const ALLOWED_CORE = /^(?:\.\/[a-zA-Z]+|\.\.\/browser\/webTables|\.\.\/\.\.\/modelDiscovery|\.\.\/\.\.\/researchFindings|\.\.\/\.\.\/idb|\.\.\/macStore|\.\.\/standing\/heartbeat|\.\.\/dateWords|\.\.\/\.\.\/modelNames)$/;   // v6.8.8.8 s7 Gate S: dateWords is pure (the one way she says a date); v6.8.8.12 s1: modelNames too (it imports nothing); v6.8.8.13 s3 (rule 19): macStore, the launcher's store on this Mac where her findings are kept now
    const FORBIDDEN = /brains\/|\/router\/|cloud|geminiLive|xaiRealtime|qwenResponder|hubCommands|controls\/taiHub|providers?\b|requestUsage|openai|anthropic|deepAsk/i;
    const DEEP = ['../cloudPrefs', '../localModels', '../brains/deepSeat', '../brains/deepChoice', '../brains/localSeat', '../brains/localTurns', '../brains/pccAccount', '../scribe/minutesBrains', '../browser/queryWriter', './runs', './verify'];
    for (const file of readdirSync(dir).filter(f => f.endsWith('.ts'))) {
      const src = readFileSync(join(dir, file), 'utf8');
      const specs = [...src.matchAll(/(?:from\s+|import\()\s*'([^']+)'/g)].map(m => m[1]);
      /* v6.8.8.12 s1 (A1): a type alone is no dependency (cleanup.ts names the job's shape, controls/seam.ts HubJobRead) */
      const typesOnly = new Set([...src.matchAll(/^import type [^;]*?from\s+'([^']+)'/gm)].map(m => m[1]));
      if (file === 'deepAsk.ts') { assert.deepEqual(specs.filter(s => !DEEP.includes(s)), [], 'the deep ask reaches its brains and nothing else'); continue; }
      for (const s of specs) {
        if (!(file === 'live.ts' && (s === './deepAsk' || s === '../brains/paidBrain' || s === '../cloudPrefs' /* v6.8.8.13 s1: the Zero-egress reading, which only refuses */))) assert.ok(!FORBIDDEN.test(s), `${file} imports ${s}: no paid or cloud path from the analyst`);
        if (CORE.has(file) && !typesOnly.has(s)) assert.ok(ALLOWED_CORE.test(s), `${file} imports ${s}: the runner's core takes its model and reads as injected deps`);
      }
    }
    const live = readFileSync(join(dir, 'live.ts'), 'utf8');
    const packetRun = live.indexOf('export async function preparePacketFor');
    assert.ok(packetRun > 0);
    assert.deepEqual([...live.matchAll(/createDeepAsk\(/g)].map(m => m.index! > packetRun), [true], 'made once, in the model packet\'s run');
    /* the paid call: one name imported, one call, made by the reader that only preparePacketFor builds, and only for a named one */
    assert.deepEqual([...live.matchAll(/import \{([^}]*)\} from '\.\.\/brains\/paidBrain'/g)].map(m => m[1].trim()), ['paidRead']);
    assert.equal([...live.matchAll(/\bpaidRead\(/g)].length, 1);
    const maker = live.slice(live.indexOf('function wholeReaderOf'), packetRun);
    assert.ok(maker.includes('paidRead(') && maker.includes("if (r.id === 'local') return null"));
    assert.deepEqual([...live.slice(packetRun).matchAll(/wholeReaderOf\(/g)].length, 1);
    assert.match(live, /o\.reader && o\.reader !== 'local' \? wholeReaderOf\(o\.reader,/);
    assert.match(live, /void preparePacketFor\(r\.model, \{ requestedBy: 'system' \}\)/, 'a run TIA starts names no reader');
    const cleanupRun = live.slice(live.indexOf('export async function cleanupOnBeat'), packetRun);
    assert.match(cleanupRun, /lookInto\(\{ subject: 'cleanup' \}, \{ reads: liveCleanupReads, ask: appleAsk,/);
    assert.ok(!/\bdeep\b|createDeepAsk/.test(cleanupRun), 'the clean-up has Apple\'s on-device model alone');
  });
} finally {
  setAnalystBackingForTests(null); setActivityTransportForTests(null);
}
assert.ok(!calls.some(u => u.startsWith('unexpected:')), `no unexpected network call (${calls.filter(u => u.startsWith('unexpected:')).join(', ')})`);
finishEvidenceSuite('v6.8.8 Gate A, item 2 — TIA as analyst: look into it, clean-up proposals, model packets');
