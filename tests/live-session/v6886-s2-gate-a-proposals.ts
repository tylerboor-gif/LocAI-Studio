// v6.8.8.6 session 2, Gate A7 — one proposal per subject, and a snoozed one still holds its place among the open ones (MAX_OPEN_PROPOSALS: five at v6.8.8.6, ten from v6.8.8.8 s8 I1).
// Old faults: a proposal's id carried a commit or an issue list, so issue #12 at a newer commit was proposed twice; and the
// cap counted open proposals only, so "Later" (snooze) made room for one more. Real store with an in-memory backing. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { MAX_OPEN_PROPOSALS, IDEA_RETIRE_DAYS, retiredIdea, aboutOf, holdsPlace, openProposals, proposalWhy, type Finding } from '../../src/utils/tai/analyst/finding';
import { addressedFinding, housekeepingFindings, jobFinding, type AddressedCandidate, type IssueRead, type JobRead } from '../../src/utils/tai/analyst/cleanup';
import { cleanupStore, findingsNow, loadAnalyst, setAnalystBackingForTests, snoozeFinding, writeFinding } from '../../src/utils/tai/analyst/store';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: ['v6886.s2.gate_a_proposals'] };
const NOW = Date.now();   // v6.8.8.8 s8 I1 (rule 19): an idea untouched for 14 days retires, so what is "written just now" is relative to the real clock
let mem: string | null = null;
const freshStore = async () => { mem = null; setAnalystBackingForTests({ load: async () => mem, save: async t => { mem = t; } }); await loadAnalyst(); };
const ev = [{ kind: 'issue' as const, ref: '12', title: 'Issue 12', date: new Date(NOW).toISOString() }];
const finding = (id: string, o: Partial<Finding> = {}): Finding => ({ id, subject: 'cleanup', kind: 'issue-addressed', code: 'addressed', createdAt: NOW, state: 'open', title: `T ${id}`, summary: 'S', evidence: ev as never, actions: ['dismiss'], ...o } as Finding);
const iss = (n: number, title: string): IssueRead => ({ number: n, title, body: '', url: `https://github.com/o/r/issues/${n}`, createdAt: new Date(NOW).toISOString(), updatedAt: new Date(NOW).toISOString(), labels: ['bug'], milestone: null });

await provesAsync({ ...C, id: 'v6886.s2a.one_proposal_per_issue_across_commits', evidence: 'production-behavior', sourceRef: 'store.writeFinding (aboutOf) ← cleanup.addressedFinding' }, async () => {
  await freshStore();
  const cand = (sha: string): AddressedCandidate => ({ key: `addressed:#12@${sha}`, issue: { ...iss(12, 'Fix the tides page'), isIndex: false } as never, commit: { sha: sha.repeat(40).slice(0, 40), date: new Date(NOW).toISOString(), subject: 'Fix tides', body: '', files: [], url: 'https://github.com/o/r/commit/x' } } as never);
  const a = addressedFinding(cand('a'), NOW), b = addressedFinding(cand('b'), NOW + 1000);
  assert.notEqual(a.id, b.id, 'the ids differ (they carry the commit), which is how the old store let both in');
  assert.equal(aboutOf(a), 'issue:#12'); assert.equal(aboutOf(b), 'issue:#12');
  assert.equal(await writeFinding(a), true);
  assert.equal(await writeFinding(b), false, 'OLD: both were written (two proposals about issue #12); now only the first');
  assert.equal(findingsNow().filter(f => f.subject === 'cleanup').length, 1);
  // A different issue is a different subject.
  assert.equal(await writeFinding(finding('addressed:#13@a', { about: 'issue:#13' })), true);
  // Once the first is dismissed the subject is free again (dismissed ones do not hold a place).
  assert.equal(holdsPlace({ state: 'dismissed' }), false); assert.equal(holdsPlace({ state: 'acted' }), false);
});

await provesAsync({ ...C, id: 'v6886.s2a.a_snoozed_proposal_still_holds_its_place', evidence: 'production-behavior', sourceRef: 'store.cleanupStore().openCount (holdsPlace) ← cleanup.room' }, async () => {
  await freshStore();
  for (let k = 1; k <= MAX_OPEN_PROPOSALS; k++) assert.equal(await writeFinding(finding(`p${k}`, { about: `issue:#${k}` })), true);
  assert.equal(cleanupStore().openCount(), MAX_OPEN_PROPOSALS);
  await snoozeFinding('p1', NOW + 10);
  assert.equal(cleanupStore().openCount(), MAX_OPEN_PROPOSALS, 'OLD: snoozing one made it one fewer open and room for one more; now a snoozed one still counts');
  assert.ok(cleanupStore().openCount() >= MAX_OPEN_PROPOSALS, 'so the run has no room (cleanup.room is openCount < MAX_OPEN_PROPOSALS)');
  // The same subject as the snoozed one is not written either.
  assert.equal(await writeFinding(finding('p1-again', { about: 'issue:#1' })), false, 'a snoozed subject is not proposed again');
});

proves({ ...C, id: 'v6886.s2a.open_proposals_dedupes_legacy_same_subject', evidence: 'production-behavior', sourceRef: 'finding.openProposals (aboutOf; a finding with no `about` is its own subject)' }, () => {
  const legacy = [finding('x@1', { about: 'issue:#7', createdAt: NOW - 200 }), finding('x@2', { about: 'issue:#7', createdAt: NOW - 100 }), finding('old-1', { createdAt: NOW - 250 }), finding('old-2', { createdAt: NOW - 240 })];
  const shown = openProposals(legacy);
  assert.deepEqual(shown.map(f => f.id), ['x@2', 'old-2', 'old-1'], 'OLD: x@1 and x@2 both showed; now the newest of a subject only, and a finding with no subject is its own');
  assert.equal(aboutOf(finding('old-1')), 'old-1');
  assert.deepEqual(openProposals([finding('s', { state: 'snoozed' })]), [], 'a snoozed one is not shown');
});

proves({ ...C, id: 'v6888.s8.i1.an_idea_untouched_for_14_days_retires_and_no_longer_holds_a_place_and_the_cap_is_ten', evidence: 'production-behavior', sourceRef: 'finding.ts MAX_OPEN_PROPOSALS, IDEA_RETIRE_DAYS, retiredIdea, holdsPlace, openProposals' }, () => {
  const DAY = 86_400_000, T = Date.UTC(2031, 0, 6, 9);   // an injected clock
  assert.equal(MAX_OPEN_PROPOSALS, 10); assert.equal(IDEA_RETIRE_DAYS, 14);
  const idea = (o: Partial<Finding> = {}) => finding('i', { createdAt: T - 13 * DAY, ...o });
  assert.equal(retiredIdea(idea(), T), false, '13 days: not yet'); assert.equal(retiredIdea(idea({ createdAt: T - 15 * DAY }), T), true, '15 days: retired');
  assert.equal(retiredIdea(idea({ createdAt: T - 14 * DAY }), T), false, 'exactly 14 days is not past it'); assert.equal(retiredIdea(idea({ createdAt: T - 14 * DAY - 1 }), T), true);
  assert.equal(retiredIdea(idea({ createdAt: T - 30 * DAY, updatedAt: T - DAY }), T), false, 'newer evidence keeps it');
  assert.equal(retiredIdea(idea({ createdAt: T - 30 * DAY, state: 'snoozed', stateAt: T - 2 * DAY }), T), false, 'a snooze keeps it');
  assert.equal(retiredIdea(idea({ createdAt: T - 30 * DAY, state: 'open', stateAt: T - 2 * DAY }), T), true, 'stateAt counts only for a snoozed idea');
  assert.equal(holdsPlace(idea({ createdAt: T - 30 * DAY }), T), false, 'a retired idea holds no place'); assert.equal(holdsPlace(idea(), T), true);
  assert.equal(holdsPlace(idea({ state: 'snoozed' }), T), true); assert.equal(holdsPlace(idea({ state: 'dismissed' }), T), false);
  const many = Array.from({ length: 12 }, (_, k) => finding(`m${k}`, { about: `issue:#${100 + k}`, createdAt: T - k * 1000 }));
  assert.equal(openProposals(many, 'cleanup', T).length, 10, 'ten shown, the newest');
  assert.deepEqual(openProposals(many, 'cleanup', T).map(f => f.id), many.slice(0, 10).map(f => f.id));
  const mixed = [finding('new', { about: 'issue:#1', createdAt: T - DAY }), finding('old', { about: 'issue:#2', createdAt: T - 20 * DAY })];
  assert.deepEqual(openProposals(mixed, 'cleanup', T).map(f => f.id), ['new'], 'the retired one is kept in the record but not shown');
  assert.equal(mixed.length, 2);
});

proves({ ...C, id: 'v6886.s2a.cleanup_findings_name_their_subject', evidence: 'production-behavior', sourceRef: 'cleanup.ts addressedFinding / housekeepingFindings / jobFinding set `about`' }, () => {
  const dups = housekeepingFindings([iss(3, 'Same Title!'), iss(5, 'same title')], NOW).find(f => f.code === 'duplicate-title')!;
  assert.match(aboutOf(dups), /^duplicate:/); assert.doesNotMatch(aboutOf(dups), /#3|#5/, 'the subject does not carry the issue list, so one more duplicate is the same subject');
  const job = jobFinding({ id: 'j9', name: 'Sort photos', goal: 'Sort', status: 'stopped', createdAt: NOW, updatedAt: NOW } as JobRead, NOW, null);
  assert.equal(aboutOf(job), 'job:j9');
  const stale = housekeepingFindings(Array.from({ length: 4 }, (_, k) => ({ ...iss(20 + k, `Old ${k}`), updatedAt: new Date(NOW - 400 * 86_400_000).toISOString() })), NOW);
  for (const f of stale) assert.equal(aboutOf(f), f.code, 'unlabelled and stale are one subject each, named by their code');
});

proves({ ...C, id: 'v6886.s2a.proposal_why_text_per_code', evidence: 'production-behavior', sourceRef: 'finding.proposalWhy' }, () => {
  const w = (code: string, n = 2) => proposalWhy({ code, createdAt: NOW, evidence: Array.from({ length: n }, () => ev[0]) as never });
  assert.match(w('addressed'), /^TIA read the issue and a later commit/);
  assert.match(w('duplicate-title'), /^These open issues have the same title/);
  assert.match(w('unlabelled'), /^Most open issues in this repository have a label or milestone, and these have neither\./);
  assert.match(w('stale'), /^These open issues have not changed in over \d+ days\./);
  assert.match(w('stopped-job'), /^This Hub job stopped before it finished/);
  assert.match(w('something-new'), /^TIA found this while the Mac was idle\./, 'an unknown code still gets a truthful line');
  assert.match(w('addressed', 2), /from 2 pieces of evidence\.$/); assert.match(w('addressed', 1), /from 1 piece of evidence\.$/);
  assert.match(w('addressed'), /Found [A-Z][a-z]+, [A-Z][a-z]+ \d+, from/, 'names the day it was found');
});

finishEvidenceSuite('v6.8.8.6 session 2 Gate A7 — one proposal per subject, snoozed ones hold their place · fixtures · $0');
