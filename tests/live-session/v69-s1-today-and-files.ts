// v6.9 session 1 (Gate B, C1): what waits for Ty is counted once and the same on Today, in what her Mac sends and on his iPhone; a Hub job can be taken off that
// list; an errand that asks him is on it; a phone revises nothing of the Hub's. The files half is marked at the end.
// Real here: needsTy.ts, hubNeeds.ts over the Hub's real job store and hubShell, todayTruth.ts, today.ts, todayNow.ts, link/mindSide.ts `todayNow`, the heartbeat
// that makes a suggestion, the contract's own reader (scripts/remote/tia-link-protocol.mjs), the phone's pocket/state.ts `reduce` and pocket/screens.tsx
// `waitingFor`, controls/hostApp.ts (linkDesk and the Hub rows). Stand-ins: the launcher's standing and sleep routes, the analyst's store, the Hub's engine (a call
// is held, never sent). Made-up data only; no time depends on today's date. No network, no model. $0.
import '../support/setup';
import { getPendingApprovals, requestToolApproval, settleApproval } from '../../src/utils/toolApproval';
import { strict as assert } from 'node:assert';
import { createServer, request } from 'node:http';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, truncateSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { createTiaLink } from '../../scripts/remote/tia-link.mjs';
import { createRemoteTai } from '../../scripts/remote/remote-tai.mjs';
import { createShelf, SHELF_LAUNCHER_LIMITS, SPOTLIGHT_LIMITS, spotlightArgs, spotlightQuery } from '../../scripts/tai-store/shelf.mjs';
import { ingressDecision } from '../../scripts/launcher-boundary.mjs';
import { guardRequest } from '../../scripts/locai-local-services.mjs';
import { zeroEgressReader } from '../../scripts/zero-egress.mjs';
import { OWNER, makeDevice, pairDevice, phoneHeaders, phoneLine } from '../support/linkClient.mjs';
import { emitNeed, activeNeeds, resetNeedsForTests, type Need } from '../../src/utils/needsTy';
import { BUCKET_WORD, countsLine, decisionsOf, waitsInAll, watchLine } from '../../src/utils/tai/standing/todayTruth';
import { todayTruth, workingJobs } from '../../src/utils/tai/standing/today';
import { cardsNow, needsNow, proposalsNow, suggestionsNow } from '../../src/utils/tai/standing/todayNow';
import { todayNow } from '../../src/utils/tai/link/mindSide';
import * as standing from '../../src/utils/tai/standing/client';
import { checkNow, lastBeat, startStanding, type StandingHost } from '../../src/utils/tai/standing/live';
import { noteBookings, noteErrands } from '../../src/utils/tai/standing/needs';
import { setSleepTransportForTests } from '../../src/utils/tai/sleep/client';
import { setAnalystBackingForTests } from '../../src/utils/tai/analyst/store';
import { taiJobs } from '../../src/utils/tai/jobs/client';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { EMPTY, reduce, type PocketState } from '../../src/pocket/state';
import { waitingFor } from '../../src/pocket/screens';
import { readBody } from '../../scripts/remote/tia-link-protocol.mjs';
import { dismissHubNeed, resetDismissedForTests, watchHubNeeds } from '../../src/utils/hubNeeds';
import { ensureJobsLoaded, setJobs, getJobs, newJob, isJobBusy, type HubJob, type HubTask } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { linkDesk, registerTaiHub } from '../../src/utils/tai/controls/hostApp';
import { hubRowActions } from '../../src/utils/tai/controls/seam';
import { hubCommands } from '../../src/utils/hubCommands';
import { reviewCards } from '../../src/utils/hubReviewCard';
import { newBuildRecord } from '../../src/utils/hubBuild';
import { putJobFile } from '../../src/utils/jobFiles';
import { pinArtifactSnapshot } from '../../src/utils/artifactSnapshots';
import { defaultManifest, encodeManifestNote, interactiveRef, mergeArtifactNote } from '../../src/utils/interactiveArtifact';
import { newDefaultPosture } from '../../src/utils/spendPosture';
import { heldEngine, role, until } from '../support/fixtures';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};

const proof = (name: string, sourceRef: string, check: () => void) => proves({ claim: undefined as never, evidence: 'production-behavior', id: `v69.s1.${name}`, sourceRef }, check);
const proofAsync = (name: string, sourceRef: string, check: () => Promise<void>) => provesAsync({ claim: undefined as never, evidence: ['production-behavior', 'production-callsite'], id: `v69.s1.${name}`, sourceRef }, check);
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
const turns = async (n = 5) => { for (let i = 0; i < n; i++) await new Promise(r => setTimeout(r, 0)); };
const need = (id: string, kind: Need['kind'], over: Partial<Need> = {}): Need => ({ id, kind, urgency: 'now', line: `${id} waits.`, target: { space: 'hub', view: 'hub', id: id.split(':')[1] ?? id }, at: 10, ...over });

/* ═══════════════════════════════ one rule of what waits ═══════════════════════════════ */
proof('decisions.each_thing_once_and_news_is_no_decision', 'standing/todayTruth.ts decisionsOf', () => {
  const needs = [
    need('hub:j1:question', 'hub-decision', { line: '“A” has a question for you.', says: 'has a question for you', at: 30 }),
    need('hub:j1:result', 'hub-finished', { urgency: 'soon', says: 'has a result ready for your review', at: 20 }),
    need('hub:j1:finished', 'hub-finished', { urgency: 'soon' }),          // the job waits, so it has not merely finished
    need('hub:j2:finished', 'hub-finished', { urgency: 'soon' }),          // only finished
    need('hub:j3:result', 'hub-finished', { urgency: 'soon' }),            // a result to judge
    need('errand:e1', 'errand', { urgency: 'soon', about: 'errand:e1' }),
    need('booking:b1', 'booking', { about: 'errand:e1' }),
    need('booking:b2', 'booking'),
    need('trigger:t1', 'trigger'),
    need('approval:act-1', 'approval'),
  ];
  const { decisions, finished } = decisionsOf(needs, [{ id: 'act-1', at: 5, line: 'A made-up card.', view: 'tai-companion' }]);
  assert.deepEqual(decisions.map(d => d.id).sort(), ['booking:b2', 'card:act-1', 'errand:e1', 'hub:j1', 'hub:j3', 'trigger:t1']);
  assert.deepEqual(finished.map(d => d.id), ['hub:j2']);
  const one = decisions.find(d => d.id === 'hub:j1')!;
  assert.deepEqual([one.needs.length, one.at, one.urgency, one.kind, one.line], [2, 20, 'now', 'hub', '“A” has a question for you and has a result ready for your review.']);
  assert.equal(decisions.find(d => d.id === 'errand:e1')!.needs.length, 2);
  const card = decisions.find(d => d.cardId === 'act-1')!;
  assert.deepEqual([card.kind, card.line, card.target.view], ['approval', 'A made-up card.', 'tai-companion'], 'the card and its need are one, told in the card’s own words');
  // Two cards and one need: it is the need of the card whose id it carries, and neither borrows the other's words or place.
  const two = decisionsOf([need('approval:hers', 'approval')], [{ id: 'chat', at: 1, line: 'Another chat asks.' }, { id: 'hers', at: 2, line: 'She asks.', view: 'tai-companion' }]).decisions;
  assert.deepEqual(two.map(d => [d.line, d.target.view]), [['Another chat asks.', ''], ['She asks.', 'tai-companion']]);
  // A card with no need of its own, and a need with no card: each counts once.
  assert.equal(decisionsOf([], [{ id: 'c1', at: 1 }]).decisions.length, 1);
  assert.deepEqual(decisionsOf([need('approval:x', 'approval')]).decisions.map(d => d.kind), ['approval']);
  // His phone holds a card for ten minutes; the Mac's stays up. The need stays with it, so the two still count the same.
  assert.equal(decisionsOf([need('approval:x', 'approval'), need('approval:y', 'approval')], [{ id: 'x', at: 1 }]).decisions.length, 2);
  assert.equal(decisionsOf([need('approval:x', 'approval'), need('approval:y', 'approval')], [{ id: 'x', at: 1 }, { id: 'y', at: 1 }]).decisions.length, 2);
});

proof('hint.its_parts_add_up_to_the_number', 'standing/todayTruth.ts countsLine, waitsInAll, BUCKET_WORD', () => {
  for (const c of [{ decisions: 14, yours: 5, suggestions: 0, ideas: 9 }, { decisions: 1, yours: 1, suggestions: 1, ideas: 1 }, { decisions: 0, yours: 2, suggestions: 3, ideas: 0 }]) {
    const line = countsLine(c);
    assert.equal(line.split(' · ').reduce((a, p) => a + Number.parseInt(p, 10), 0), waitsInAll(c), line);
  }
  assert.equal(countsLine({ decisions: 14, yours: 5, suggestions: 0, ideas: 9 }), '14 decisions · 5 yours · 0 suggestions · 9 ideas');
  assert.equal(countsLine({ decisions: 1, yours: 1, suggestions: 1, ideas: 1 }), '1 decision · 1 yours · 1 suggestion · 1 idea');
  assert.equal(countsLine({ decisions: 0, yours: 0, suggestions: 0, ideas: 0 }), 'Nothing waits on you');
  assert.deepEqual(Object.keys(BUCKET_WORD), ['decisions', 'yours', 'suggestions', 'ideas', 'away']);
});

proof('watch_line.says_only_what_is_known', 'standing/todayTruth.ts watchLine', () => {
  const only = 'TIA keeps an eye on things only while LocAI is open.';
  assert.equal(watchLine({ mode: 'auto', startsHere: true }), 'TIA keeps an eye on things even while LocAI is closed.');
  assert.equal(watchLine({ mode: 'off', startsHere: true }), only);
  assert.equal(watchLine({ mode: 'auto', startsHere: false }), only, 'she cannot start here');
  for (const unknown of [null, undefined]) assert.equal(watchLine(unknown), 'TIA keeps an eye on things while LocAI is open.', 'unknown: "only" is not claimed');
  assert.match(watchLine({ mode: 'auto', startsHere: true, last: 'failed' }), /could not carry on/);
});

/* ═══════════════════════════════ the same numbers on the Mac and the phone ═══════════════════════════════ */
const NOW = Date.now();
const task = (id: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'Do it.', roleId: 'w', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, attempts: 1, ...over });
function job(name: string, over: Partial<HubJob> = {}): HubJob {
  const j = newJob(name, '', 'Make a small thing.', { output: 'job', maxParallel: 1, reviewPolicy: 'final-output', reviewGate: false, compactAtEnd: false, jobCeilingUsd: 2, spendPosture: newDefaultPosture(2), allowUnknownSpend: true } as never);
  j.roles = [role('w', 'anthropic', 'claude-sonnet-5-5', { name: 'Writer' })];
  return { ...j, ...over };
}
const planned = (name: string) => job(name, { status: 'planned', tasks: [task('A')] });
const resultJob = (name: string) => job(name, { status: 'done', consentAt: 1, tasks: [task('A', { status: 'done' })], finalReview: { artifactIds: ['a1'], at: 1 } as never });
const asking = (name: string) => job(name, { status: 'running', consentAt: 1, tasks: [task('A', { status: 'doing' })], thread: [{ id: `q-${name}`, at: 1, kind: 'question', roleId: 'w', taskId: 'A', text: 'Which colour?', status: 'open' }] as never });
const hubNeedIds = () => activeNeeds().filter(n => n.id.startsWith('hub:'));

/* Ty's day on 12-26: 11 Hub jobs waiting, 5 loops of his, 9 ideas, 17 changes he has not looked at; and one offer. */
const ELEVEN = [...Array.from({ length: 5 }, (_, i) => planned(`Plan ${i}`)), ...Array.from({ length: 4 }, (_, i) => resultJob(`Result ${i}`)), ...Array.from({ length: 2 }, (_, i) => asking(`Question ${i}`))];
const loop = (i: number, owner: 'ty' | 'tai') => ({ id: `noticed:${owner}${i}`, what: `${owner === 'ty' ? 'Call' : 'Sort'} made-up thing ${i}`, owner, from: 'noticed' as const, state: 'open' as const, createdAt: NOW - (i + 1) * 60_000 });
const LOOPS = [...Array.from({ length: 5 }, (_, i) => loop(i, 'ty')), loop(0, 'tai')];
const FINDINGS = Array.from({ length: 9 }, (_, i) => ({ id: `idea-${i}`, subject: 'cleanup', kind: 'tidy', code: 'unlabelled', about: `about-${i}`, title: `Made-up idea ${i}`, summary: 'A made-up summary.', evidence: [{ kind: 'issue', ref: `${i + 1}` }], state: 'open', createdAt: NOW - i * 1000 }));
const BOARD = [{ id: 'n1', at: NOW - 1000, kind: 'mail', text: 'A made-up note she kept.' }];
const json = (b: unknown) => ({ ok: true, status: 200, json: async () => b }) as Response;
const state = () => ({ heartbeat: { lastBeatAt: null, lastReason: null, beats: 0 }, mailMarker: null, loops: LOOPS, dismissals: {}, board: BOARD });
standing.setStandingTransportForTests((async (url: string) => {
  const path = String(url).replace('/launcher/tai/standing/', '');
  if (path === 'state') return json(state());
  if (path === 'prefs') return json({ seeApps: true, speakUp: 'off', quietHours: null });
  if (path === 'mac' || path.startsWith('mac?')) return json({ seeApps: true, memoryPressure: 'warning', topByMemory: [{ name: 'Made Up Editor', bytes: 3 * 1024 ** 3 }] });
  return json({});
}) as typeof fetch);
setSleepTransportForTests((async () => json({ changes: Array.from({ length: 17 }, (_, i) => ({ id: `c${i}`, at: i })) })) as typeof fetch);
setAnalystBackingForTests({ load: async () => JSON.stringify({ findings: FINDINGS }), save: async () => {} });
setNativeTransportForTests((async () => new Response(`${JSON.stringify({ t: 'error', code: 'failed', message: 'no' })}\n`, { status: 200 })) as typeof fetch);
const quiet: StandingHost = { say: async () => 'unavailable', sayInConversation: async () => false, conversation: () => ({ live: false, replyActive: false, ownerSpeaking: false }), lastStopAt: () => null, openToday: () => {} };

/** What Today on the Mac reads, what her Mac sends, and what his phone makes of it: all three from the same keepers. */
async function threeSurfaces() {
  const sent = await todayNow();
  const mac = todayTruth({ needs: needsNow(), cards: cardsNow(), loops: LOOPS, suggestions: suggestionsNow(), proposals: proposalsNow(), jobs: taiJobs.jobs(), away: 17, now: NOW });
  const today = readBody('today', JSON.parse(JSON.stringify(sent))), needs = readBody('needs', JSON.parse(JSON.stringify({ needs: activeNeeds() })));
  assert.ok(today.ok, `the contract takes her Mac's day: ${today.ok ? '' : today.error}`);
  assert.ok(needs.ok, `and its needs: ${needs.ok ? '' : needs.error}`);
  const snap = reduce(EMPTY as PocketState, { type: 'snapshot', epoch: 'e1', seq: 1, at: 1, body: { turns: [], needs: (needs as any).body.needs, approvals: [], notices: [], chrome: { awake: false, capabilities: [] }, floor: { holder: 'mac' }, state: { today: (today as any).body } } } as never);
  // The same again, told one at a time after the line is up.
  let later = reduce(snap, { type: 'needs', epoch: 'e1', seq: 2, at: 2, body: { needs: [] } } as never);
  later = reduce(later, { type: 'needs', epoch: 'e1', seq: 3, at: 3, body: { needs: (needs as any).body.needs } } as never);
  later = reduce(later, { type: 'today', epoch: 'e1', seq: 4, at: 4, body: (today as any).body } as never);
  return { sent, mac, snap, later };
}
function same(o: Awaited<ReturnType<typeof threeSurfaces>>, want: { decisions: number; yours: number; suggestions: number; ideas: number }) {
  const { sent, mac, snap, later } = o;
  assert.deepEqual(mac.counts, { ...want, away: 17 }, 'Today on the Mac');
  assert.deepEqual(sent.counts, mac.counts, 'what her Mac sends');
  for (const phone of [snap, later]) {
    assert.equal(waitingFor(phone).count, want.decisions, 'his phone');
    assert.deepEqual(phone.counts, mac.counts);
    for (const [kind, n] of [['yours', want.yours], ['suggestion', want.suggestions], ['idea', want.ideas]] as const) assert.equal(phone.today.filter(x => x.kind === kind).length, n, kind);
    assert.equal(phone.today.filter(x => x.kind === 'hers').length, 1, 'hers');
  }
  assert.equal(countsLine(mac.counts).split(' · ').reduce((a, p) => a + Number.parseInt(p, 10), 0), want.decisions + want.yours + want.suggestions + want.ideas);
}

await proofAsync('parity.today_her_mac_and_his_phone_give_the_same_numbers_also_after_one_is_cleared', 'today.ts todayTruth; mindSide.ts todayNow; pocket/state.ts reduce; pocket/screens.tsx waitingFor', async () => {
  resetNeedsForTests(); resetDismissedForTests(); localStorage.clear();
  const end = startStanding(quiet, { startDelayMs: 3_600_000, briefDelayMs: 3_600_000 });
  try {
    await checkNow(); await until(() => (lastBeat()?.suggestions.length ?? 0) === 1, 'the beat’s offer');
    setJobs(ELEVEN);
    const stop = watchHubNeeds(0);
    try {
      assert.equal(hubNeedIds().length, 11, hubNeedIds().map(n => n.id).join());
      same(await threeSurfaces(), { decisions: 11, yours: 5, suggestions: 1, ideas: 9 });
      // A card that is up, with its need: one more, everywhere the Mac reads; the phone takes the card as an approval.
      const answer = requestToolApproval({ name: 'tai_made_up', args: {}, provider: 'tai-local', providerLabel: 'TIA' }), card = getPendingApprovals()[0]!;
      const withCard = await threeSurfaces();
      assert.equal(withCard.sent.counts!.decisions, 12);
      const asked = reduce(withCard.snap, { type: 'approval.asked', epoch: 'e1', seq: 2, at: 2, body: { requestId: card.id, at: 5, shown: 'A made-up action', tier: 'send' } } as never);
      assert.equal(waitingFor(asked).count, 12, 'the card and its need are one on the phone too');
      // The phone may answer a card for ten minutes. After that it still waits at the Mac, and both still say twelve.
      const late = reduce(asked, { type: 'approval.settled', epoch: 'e1', seq: 3, at: 3, body: { requestId: card.id, outcome: 'expired' } } as never);
      assert.deepEqual([late.approvals.length, waitingFor(late).count, waitingFor(late).elsewhere[0]!.kind], [0, 12, 'approval']);
      settleApproval(card.id, { approved: false, args: {} }); await answer;
      assert.equal((await threeSurfaces()).sent.counts!.decisions, 11, 'answered: gone from both');
      resetNeedsForTests(); stop();
      const again = watchHubNeeds(0);
      try {
        assert.equal(dismissHubNeed(ELEVEN[0]!.id), true);
        same(await threeSurfaces(), { decisions: 10, yours: 5, suggestions: 1, ideas: 9 });
      } finally { again(); }
    } finally { stop(); }
  } finally { end(); }
});

await proofAsync('working.a_job_that_waits_is_not_also_under_what_she_is_doing', 'today.ts workingJobs', async () => {
  const d = decisionsOf([need('hub:hj1:plan', 'hub-decision', { target: { space: 'hub', view: 'hub', id: 'hj1' } })]).decisions;
  const t = todayTruth({ needs: [need('hub:hj1:plan', 'hub-decision', { target: { space: 'hub', view: 'hub', id: 'hj1' } })], loops: [], suggestions: [], proposals: [], jobs: [], now: NOW });
  assert.equal(d.length, 1);
  const jobs = [{ id: 'a', state: 'waiting-on-you', hub: { jobId: 'hj1' } }, { id: 'b', state: 'running', hub: { jobId: 'hj2' } }, { id: 'c', state: 'running' }] as never[];
  assert.deepEqual((workingJobs(jobs, () => true, t.items) as Array<{ id: string }>).map(j => j.id), ['b', 'c']);
});

/* ═══════════════════════════════ off the list ═══════════════════════════════ */
await proofAsync('dismiss.a_job_leaves_the_list_and_comes_back_when_what_it_waits_for_changes', 'hubNeeds.ts dismissHubNeed', async () => {
  resetNeedsForTests(); resetDismissedForTests(); localStorage.clear();
  const j = planned('Waits'), k = asking('Asks'), old = planned('Since long ago'); old.updatedAt = 1234;
  setJobs([j, k, old]);
  const stop = watchHubNeeds(0);
  const ids = () => hubNeedIds().map(n => n.target.id).sort(), all = [j.id, k.id, old.id].sort();
  assert.deepEqual(ids(), all);
  assert.equal(activeNeeds().find(n => n.target.id === old.id)!.at, 1234, 'since the job’s own last change');
  assert.equal(dismissHubNeed(j.id), true);
  assert.deepEqual(ids(), [k.id, old.id].sort(), 'at once');
  assert.deepEqual(getJobs().map(x => [x.id, x.status, x.archivedAt]), [[j.id, 'planned', undefined], [k.id, 'running', undefined], [old.id, 'planned', undefined]], 'the job is untouched');
  assert.equal(dismissHubNeed('job_no_such'), false);
  stop(); resetNeedsForTests(); resetDismissedForTests();
  const again = watchHubNeeds(0);
  assert.deepEqual(ids(), [k.id, old.id].sort(), 'kept through a reload');
  setJobs(prev => prev.map(x => (x.id === j.id ? { ...x, thread: k.thread } : x)));
  await until(() => ids().includes(j.id), 'something about it changed');
  // Another question in the place of the one he put away is another thing to answer.
  assert.equal(dismissHubNeed(k.id), true); assert.ok(!ids().includes(k.id));
  setJobs(prev => prev.map(x => (x.id === k.id ? { ...x, thread: x.thread!.map(m => ({ ...m, id: `${m.id}-next`, text: 'And which size?' })) } : x)));
  await until(() => ids().includes(k.id), 'the next question is listed');
  again(); setJobs([]);
});

await proofAsync('rows.clear_archives_a_job_that_ran_and_only_hides_one_that_never_did', 'controls/hostApp.ts registerTaiHub setHubRowActions; hubMissionControl canArchiveJob', async () => {
  resetNeedsForTests(); resetDismissedForTests(); localStorage.clear();
  const ran = resultJob('Ran'); ran.startedAt = 1; ran.tasks[0]!.startedAt = 1; const never = planned('Never ran');
  setJobs([ran, never]);
  const off = registerTaiHub(heldEngine().deps, () => ({ catalogs: {}, connections: [] }) as never, () => {});
  try {
    const rows = hubRowActions()!;
    await until(() => hubNeedIds().length === 2, 'both wait');
    assert.deepEqual([rows.archives!(ran.id), rows.archives!(never.id), rows.archives!('job_no_such')], [true, false, false]);
    assert.match(rows.clear!(never.id).text, /off this list/);
    assert.equal(getJobs().find(j => j.id === never.id)!.archivedAt, undefined);
    assert.match(rows.clear!(ran.id).text, /is archived/);
    assert.ok(getJobs().find(j => j.id === ran.id)!.archivedAt, 'kept, in the archive');
    assert.deepEqual(hubNeedIds(), [], 'both gone at once');
    assert.deepEqual([rows.clear!('job_no_such').ok, rows.clear!(never.id).ok], [false, true]);
  } finally { off(); setJobs([]); }
});

/* ═══════════════════════════════ errands ═══════════════════════════════ */
await proofAsync('errands.one_that_asks_is_a_need_and_it_and_its_booking_are_one', 'standing/needs.ts errandNeed, noteErrands; standing/client.ts errandsList, errandClose', async () => {
  resetNeedsForTests(); noteBookings([]); noteErrands([]);
  const errand = (id: string, st: string) => ({ id, state: st, goal: `Made-up goal ${id}`, createdAt: 7 });
  const list = [errand('e1', 'asking'), errand('e2', 'ready'), errand('e3', 'working'), errand('e4', 'closed')];
  standing.setStandingTransportForTests((async (url: string) => (String(url).includes('errand/close') ? json({ ok: true, errand: errand('e2', 'closed') }) : json({ errands: list }))) as typeof fetch);
  await standing.errandsList();
  const ids = () => activeNeeds().map(n => n.id).sort();
  assert.deepEqual(ids(), ['errand:e1', 'errand:e2']);
  const e1 = activeNeeds().find(n => n.id === 'errand:e1')!;
  assert.deepEqual([e1.kind, e1.urgency, e1.at, e1.line], ['errand', 'soon', 7, 'The errand “Made-up goal e1” waits for your answer.']);
  assert.ok(readBody('needs', JSON.parse(JSON.stringify({ needs: activeNeeds() }))).ok, 'the contract takes it');
  // Its booking is under way and waits for nothing: the errand waits only when the booking does.
  const booking = (st: string) => ({ id: 'b1', state: st, site: 'parkrdu', siteName: '', errandId: 'e1' }) as never;
  noteBookings([booking('reserved')]);
  assert.deepEqual(ids(), ['errand:e2']);
  noteBookings([booking('asking')]);
  assert.deepEqual(ids(), ['booking:b1', 'errand:e2']);
  assert.equal(decisionsOf(activeNeeds()).decisions.length, 2);
  noteBookings([booking('stopped')]);
  assert.deepEqual(ids(), ['errand:e1', 'errand:e2'], 'a stopped booking gives the errand back');
  // Both said at once (a booking need about an errand whose own need still stands) is still one thing.
  assert.equal(decisionsOf([...activeNeeds(), need('booking:b9', 'booking', { about: 'errand:e1' })]).decisions.length, 2);
  await standing.errandClose('e2');
  assert.deepEqual(ids(), ['errand:e1']);
  noteBookings([]); noteErrands([]);
});

/* ═══════════════════════════════ a phone revises nothing ═══════════════════════════════ */
const task1 = (over: Partial<HubTask> = {}) => task('t1', { status: 'done', ...over });
async function webJob(): Promise<HubJob> {
  const j = job('Web job', { status: 'done', consentAt: 1 }), aid = 'web-art';
  j.tasks = [task1({ producedArtifactIds: [aid], artifactExpectation: 'interactive-web', verification: 'passed' } as never)];
  const manifest = { ...defaultManifest('Tiny page', ['index.html'], 'index.html', 1), contentHash: 'aaaa1111' };
  j.artifacts = [{ id: aid, title: 'Tiny page', ref: interactiveRef('', aid), createdAt: 1, lineage: { jobId: j.id, taskId: 't1', roleId: 'w' }, note: mergeArtifactNote(encodeManifestNote('', manifest), { verification: 'pass' }, 'Tiny page') }] as never;
  j.finalReview = { artifactIds: [aid], at: 1 } as never;
  await pinArtifactSnapshot(aid, 1, [{ name: 'index.html', text: '<!doctype html><title>x</title>' }]);
  return j;
}
async function docJob(): Promise<HubJob> {
  const j = job('Report job', { status: 'stopped', consentAt: 1 });
  j.tasks = [task1({ status: 'review', producedFiles: ['report.md'] })];
  await putJobFile(j.id, { name: 'report.md', text: '# made-up report\n' });
  return j;
}
const answerJob = () => job('Question job', { status: 'stopped', consentAt: 1, tasks: [task1({ status: 'review', result: 'The answer is 42.' })] });
function codeJob(): HubJob {
  const j = job('Code job', { status: 'stopped', consentAt: 1 });
  j.tasks = [task1()];
  j.codeJob = { mode: 'fix', lane: 'ci-verified', source: { kind: 'root', rootId: 'self' }, staged: { at: 1, baseFingerprint: 'f', files: 1, label: 'self' }, change: { id: 'change-1', kind: 'code-change', jobId: j.id, title: 'A made-up change', revision: 3, verification: 'pass', acceptance: 'pending', files: ['src/a.ts'], diffText: 'made-up diff', diffHash: 'beef', checks: [] } } as never;
  j.build = newBuildRecord(null, 'self') as never;
  j.finalReview = { artifactIds: ['change-1'], at: 1 } as never;
  return j;
}

await proofAsync('revise.from_a_phone_it_is_refused_for_every_kind_and_at_the_mac_it_still_goes_back', 'controls/hostApp.ts linkDesk.verdict', async () => {
  const jobs = [await webJob(), await docJob(), codeJob(), answerJob()];
  setJobs(jobs);
  const real = hubCommands(heldEngine().deps), sentBack: string[] = [], accepted: string[] = [];
  const desk = linkDesk({ ...real, sendBack: ((id: string) => { sentBack.push(id); return { ok: true }; }) as never, accept: ((id: string) => { accepted.push(id); return { ok: true }; }) as never });
  const kinds: string[] = [];
  const ref = (j: HubJob) => { const c = reviewCards(getJobs().find(x => x.id === j.id)!)[0]!; return { c, ref: { jobId: c.jobId, artifactId: c.artifactId, revision: c.revision, contentHash: c.contentHash } }; };
  for (const j of jobs) {
    const { c, ref: r } = ref(j); kinds.push(c.kind);
    const before = JSON.stringify(getJobs());
    const no = await desk.verdict({ ...r, action: 'revise', note: 'A made-up change of words.', remote: true });
    assert.deepEqual([no.ok, no.code, no.reason], [false, 'mac-only', 'Revising a Hub job stays on your Mac for now.'], c.kind);
    assert.deepEqual([sentBack, JSON.stringify(getJobs()) === before], [[], true], c.kind);
    assert.equal(isJobBusy(j.id), false);
  }
  assert.deepEqual(kinds.sort(), ['answer', 'code', 'document', 'interactive-web']);
  for (const j of jobs) {
    const { c, ref: r } = ref(j);
    const a = await desk.verdict({ ...r, action: 'accept', remote: true });
    assert.equal(a.ok, c.kind !== 'code', `${c.kind}: ${JSON.stringify(a)}`);
    const back = await desk.verdict({ ...r, action: 'revise', note: 'At the Mac.', remote: false });
    assert.equal(back.ok, true, `${c.kind}: ${JSON.stringify(back)}`);
  }
  assert.equal(accepted.length, 3); assert.equal(sentBack.length, 4);
  setJobs([]);
});

standing.setStandingTransportForTests(null); setSleepTransportForTests(null); setAnalystBackingForTests(null); setNativeTransportForTests(null); resetNeedsForTests();

/* ═══════════════════════════════ FILES HALF ═══════════════════════════════ */

/* His Shelf on a phone (Gate C2). Real: tia-link.mjs, remote-tai.mjs on 127.0.0.1, tai-store/shelf.mjs on made-up folders, the contract on a phone's line.
   Stand-ins: the drive check and place rule (as the Shelf's own tests), Spotlight itself (what `mdfind` would name is said by the test). */
const tmp = realpathSync(mkdtempSync(join(tmpdir(), 'v69-phone-shelf-')));
const put = (path: string, text: string, at = 1_000_000) => { writeFileSync(path, text); utimesSync(path, at, at); };
const papers = join(tmp, 'Made Up Papers'), second = join(tmp, 'Made Up Photos'), resting = join(tmp, 'Made Up Resting'), outside = join(tmp, 'outside');
for (const d of [papers, second, resting, outside, join(papers, '.hidden'), join(papers, 'node_modules'), join(papers, 'sub')]) mkdirSync(d, { recursive: true });
const BIG = 20 * 1024 * 1024;   // more than the sockets hold, so a download can be stopped half way
const PICTURES: Record<string, string> = { 'a.png': 'image/png', 'b.jpg': 'image/jpeg', 'c.jpeg': 'image/jpeg', 'd.webp': 'image/webp', 'e.gif': 'image/gif', 'f.heic': 'image/heic' };
put(join(papers, 'kettle-notes.md'), 'made-up notes', 3_000_000);
put(join(papers, 'sub', 'manual.txt'), 'made-up manual', 2_000_000);
Object.keys(PICTURES).forEach((n, i) => put(join(papers, n), `made-up picture ${n}`, 1_000_000 + i));
put(join(papers, 'drawing.svg'), '<svg/>'); put(join(papers, '.hidden', 'h.png'), 'x'); put(join(papers, 'node_modules', 'n.png'), 'x');
put(join(papers, 'huge.png'), 'x'); truncateSync(join(papers, 'huge.png'), BIG + 2048); put(join(papers, 'my-passwords.png'), 'x'); put(join(outside, 'away.png'), 'x'); put(join(outside, 'away.txt'), 'x');
symlinkSync(join(outside, 'away.png'), join(papers, 'linked.png')); symlinkSync(join(outside, 'away.txt'), join(papers, 'linked.txt'));
put(join(second, 'holiday.txt'), 'made-up holiday', 4_000_000); put(join(resting, 'kettle-resting.txt'), 'made-up', 5_000_000);
const NEVER = ['drawing.svg', '.hidden/h.png', 'node_modules/n.png', 'huge.png', 'my-passwords.png', 'linked.png'];

const spotlight = { calls: [] as Array<[string, string]>, hits: new Map<string, string[]>(), fail: false };
const stateDir = join(tmp, 'state');
let linkRef: any = null;
const shelfMade = (dir: string) => createShelf({ dir, limits: { ...SHELF_LAUNCHER_LIMITS, maxFileBytes: BIG + 1024 }, locationPolicy: () => null, volumeCheck: async () => ({ verdict: 'local', detail: 'An internal drive.' }),
  spotlight: async (folder: string, query: string) => { spotlight.calls.push([folder, query]); if (spotlight.fail) throw new Error('made-up failure'); return spotlight.hits.get(folder) ?? []; }, phoneChanged: () => linkRef?.shelfChanged() } as never);
const shelf = shelfMade(stateDir);
const ids: string[] = [];
for (const f of [papers, second, resting]) { const seen = await shelf.preview(f), got = await shelf.add({ path: f, previewDigest: (seen.body as any).digest }); assert.equal(got.code, 200, JSON.stringify(got.body)); ids.push((got.body as any).folder.id); }
assert.equal(shelf.pause(ids[2]!).code, 200);
const http = (port: number, path: string, { method = 'GET', headers = {}, body }: { method?: string; headers?: Record<string, string>; body?: unknown } = {}) => new Promise<any>((ok, no) => {
  const raw = body === undefined ? undefined : JSON.stringify(body);
  const r = request({ host: '127.0.0.1', port, path, method, headers: { ...headers, ...(raw === undefined ? {} : { 'Content-Type': 'application/json', 'Content-Length': String(Buffer.byteLength(raw)) }) } }, res => {
    let text = ''; res.on('data', c => { text += c; }); res.on('end', () => { let json: unknown = null; try { json = JSON.parse(text); } catch { /* not JSON */ } ok({ status: res.statusCode, headers: res.headers, text, json }); }); });
  r.on('error', no); r.end(raw);
});
const freePort = () => new Promise<number>(r => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => r(port)); }); });
const egress = zeroEgressReader(() => ({}));
let localPort = 0;
/* The Shelf as the launcher hands it to the link (scripts/dev-local.mjs). */
const link = createTiaLink({ dir: tmp, version: '1.0.0', egress, times: { pingEvery: 60_000 } as never, invokeVoice: (async () => ({})) as never, activity: async () => {},
  guard: (req: any) => { const g = ingressDecision(req, { port: localPort }); return g.ok ? guardRequest(req) : g; }, setZeroEgress: async () => {},
  shelf: { folders: () => shelf.status().folders.filter((f: any) => f.state === 'active').map((f: any) => ({ id: f.id, name: f.label })), scan: (id: string) => shelf.scanForPhone(id), read: (id: string, rel: string) => shelf.read(id, rel, { forPhone: true }),
    phone: () => shelf.phone(), search: (id: string, words: string[]) => shelf.searchForPhone(id, words), turnOff: (which: string) => shelf.setPhone({ [which]: false }, { from: 'phone' }) } } as never);
linkRef = link;
const port = await freePort();
const remote = createRemoteTai({ dir: tmp, port, link, egress } as never);
const local = createServer((_req, res) => { res.writeHead(404); res.end(); });
await new Promise<void>(r => local.listen(0, '127.0.0.1', () => r())); localPort = (local.address() as { port: number }).port;
const atMac = async (path: string, body: unknown) => { let out: any; await remote.handleLocal(new URL(`http://127.0.0.1/tai/remote/${path}`), { method: 'POST' } as never, (code: number, b: unknown) => { out = { code, body: b }; }, async () => ({ body })); return out; };
assert.equal((await atMac('settings', { ownerLogin: OWNER, enabled: true })).code, 200);
const device = makeDevice('iPhone');
const paired = await pairDevice((path: string, body: unknown) => http(port, path, { method: 'POST', headers: phoneHeaders(), body }).then((r: any) => ({ ...r.json, status: r.status })), device, (await atMac('pair/start', {})).body.code);
assert.ok(paired.id, JSON.stringify(paired));
assert.equal((await atMac('pair/confirm', { id: device.id, match: true })).code, 200);
link.fromHome('controls', { zeroEgress: false, switches: [] });
const line: any = await phoneLine(port, device);
const told: unknown[] = [];
const ask = async (type: string, body: unknown) => { const a = await line.ask(type, body); told.push(a); return a; };
const find = async (query: string) => { const a = await ask('file.find', { query }); assert.equal(a.ok, true, JSON.stringify(a)); return a.result as any; };
const names = (r: any) => r.files.map((f: any) => f.name);
const get = (url: string) => http(port, url, { headers: phoneHeaders({ Origin: null }) }) as Promise<any>;
const open = async (fileId: string) => { const a = await ask('file.open', { fileId }); assert.equal(a.ok, true, JSON.stringify(a)); return a.result.url as string; };
const DOCS = ['holiday.txt', 'kettle-notes.md', 'manual.txt'];
const tiaSees = async () => { const p: any = (await shelf.preview(papers)).body, s: any = (await shelf.scan(ids[0]!)).body; return { digest: p.digest, summary: p.summary, included: p.included, files: s.files, excluded: s.excluded }; };
const asBefore = await tiaSees();

await proofAsync('shelf_phone.both_are_off_until_he_turns_them_on_and_off_finds_what_it_did_before', 'shelf.mjs phone, scanForPhone; tia-link.mjs find', async () => {
  assert.deepEqual(shelf.phone(), { pictures: false, spotlight: false });
  assert.deepEqual((shelf.status() as any).phone, { pictures: false, spotlight: false });
  spotlight.hits.set(papers, [join(papers, 'sub', 'manual.txt')]);
  const all = await find('');
  assert.deepEqual(names(all), DOCS, 'documents only, the newest first');
  assert.deepEqual([all.may, all.spotlightMissed], [{ pictures: false, spotlight: false }, undefined]);
  assert.deepEqual(names(await find('kettle')), ['kettle-notes.md']);
  assert.equal(spotlight.calls.length, 0, 'Spotlight is never asked');
  assert.equal((await shelf.searchForPhone(ids[0]!, ['manual'])).code, 403);
  assert.equal((await shelf.read(ids[0]!, 'a.png', { forPhone: true })).code, 403);
  spotlight.hits.clear();
  // A record that cannot be read, or that says anything but a saved true, is off.
  const saved = JSON.parse(readFileSync(join(stateDir, 'shelf.json'), 'utf8'));
  for (const [i, odd] of ['not json', JSON.stringify({ ...saved, phone: { pictures: 'true', spotlight: 1 } }), JSON.stringify({ ...saved, phone: true }), JSON.stringify({ phone: { pictures: true, spotlight: true } })].entries()) {
    const dir = join(tmp, `odd-${i}`); mkdirSync(dir); writeFileSync(join(dir, 'shelf.json'), odd);
    assert.deepEqual(shelfMade(dir).phone(), { pictures: false, spotlight: false }, odd.slice(0, 60));
  }
});

await proofAsync('shelf_phone.a_phone_turns_one_off_and_never_on_and_a_ticket_already_given_ends', 'link-rules.mjs classifyControl; shelf.mjs setPhone, read; tia-link.mjs shelfChanged', async () => {
  for (const control of ['shelf:pictures', 'shelf:spotlight']) assert.equal((await ask('control.set', { control, value: true })).code, 'mac-only-loosen', control);
  for (const k of ['pictures', 'spotlight']) assert.deepEqual([shelf.setPhone({ [k]: true }, { from: 'phone' }).code, (shelf.phone() as any)[k]], [403, false], k);
  assert.equal(shelf.setPhone({ pictures: true, spotlight: true }).code, 200);
  const switches = () => line.of('controls').at(-1).body.switches.filter((s: any) => s.id.startsWith('shelf:')).map((s: any) => [s.id, s.on]);
  await until(() => line.of('controls').length && switches().every((s: any) => s[1]), 'the phone is told both are on');
  const pic = (await find('a.png')).files[0];
  assert.equal(pic.name, 'a.png');
  const url = await open(pic.fileId);
  assert.equal((await get(url)).status, 200);
  assert.equal((await ask('control.set', { control: 'shelf:pictures', value: false })).ok, true);
  assert.deepEqual(shelf.phone(), { pictures: false, spotlight: true });
  const after = await get(url);
  assert.equal(after.status, 404, 'the same ticket has ended'); assert.ok(!after.text.includes('made-up picture'));
  assert.deepEqual(names(await find('a.png')), [], 'at once');
  await until(() => !switches()[0]![1], 'the phone is told it is off');
  assert.deepEqual(switches(), [['shelf:pictures', false], ['shelf:spotlight', true]]);
  assert.equal((await ask('control.set', { control: 'shelf:spotlight', value: false })).ok, true);
  const n = spotlight.calls.length; await find('manual');
  assert.equal(spotlight.calls.length, n);
  assert.deepEqual(shelfMade(stateDir).phone(), { pictures: false, spotlight: false }, 'kept');
});

await proofAsync('shelf_phone.six_kinds_of_picture_are_shown_inline_and_nothing_else_is', 'shelf.mjs walkShelf pictures; link-tickets.mjs serve', async () => {
  assert.equal(shelf.setPhone({ pictures: true }).code, 200);
  const all = await find('');
  assert.deepEqual(names(all).sort(), [...DOCS, ...Object.keys(PICTURES)].sort());
  for (const [name, type] of Object.entries(PICTURES)) {
    const f = all.files.find((x: any) => x.name === name);
    assert.equal(f.kind, 'image', name);
    const got = await get(await open(f.fileId));
    assert.deepEqual([got.status, got.headers['content-type'], got.headers['x-content-type-options'], got.text], [200, type, 'nosniff', `made-up picture ${name}`], name);
    assert.match(got.headers['content-disposition'], /^inline;/);
  }
  for (const rel of NEVER) assert.notEqual((await shelf.read(ids[0]!, rel, { forPhone: true })).code, 200, rel);
  assert.equal((await shelf.read(ids[0]!, 'a.png')).code, 403, 'TIA’s own read takes no picture');
  assert.deepEqual(await tiaSees(), asBefore, 'what TIA sees is the same with pictures on');
  assert.equal(shelf.setPhone({ pictures: false }).code, 200);
});

await proofAsync('shelf_phone.spotlight_looks_only_in_approved_folders_and_only_what_the_scan_lists_counts', 'shelf.mjs searchForPhone, spotlightQuery, spotlightArgs; tia-link.mjs find', async () => {
  assert.equal(shelf.setPhone({ spotlight: true }).code, 200);
  spotlight.calls.length = 0;
  spotlight.hits.set(papers, [join(papers, 'sub', 'manual.txt'), join(papers, 'kettle-notes.md'), join(outside, 'away.txt'), `${papers}-next${sep}x.txt`, join(papers, 'linked.txt'),
    join(papers, '.hidden', 'h.png'), join(papers, 'node_modules', 'n.png'), join(papers, 'a.png'), join(papers, 'not-there.txt'), `${papers}/sub/../../outside/away.txt`]);
  spotlight.hits.set(second, []); spotlight.hits.set(resting, [join(resting, 'kettle-resting.txt')]);
  const r = await find('kettle');
  assert.deepEqual(r.files.map((f: any) => [f.name, f.matchedBy]), [['kettle-notes.md', 'name'], ['manual.txt', 'spotlight']], 'by name first, though older hits or both');
  assert.deepEqual(spotlight.calls.map(c => c[0]).sort(), [papers, second].sort(), 'once each, never the paused one');
  for (const [folder, query] of spotlight.calls) assert.deepEqual(spotlightArgs(folder, query), ['-onlyin', folder, '-0', query]);
  // Name matches come first even when the other file is newer.
  utimesSync(join(papers, 'sub', 'manual.txt'), 9_000_000, 9_000_000);
  assert.deepEqual(names(await find('kettle')), ['kettle-notes.md', 'manual.txt']);
  // What he types is only ever words inside quotes.
  const bare = spotlightQuery(['kettle'])!;
  const shape = (q: string) => q.replace(/"[^"\\]*\*"cdw/g, 'W');
  for (const typed of ['ke"ttle', 'kettle\\', 'kettle*', '"kettle" || kMDItemFSName == "*"', '-onlyin /', '--help', '|| true', ') || (kMDItemFSName == "*"']) {
    spotlight.calls.length = 0; await find(typed);
    for (const [folder, q] of spotlight.calls) {
      assert.ok([papers, second].includes(folder), typed);
      assert.ok(q.startsWith('(') && !q.includes('\\'), `${typed}: ${q}`);
      for (const group of q.split(' && ')) assert.equal(shape(group), shape(bare), `${typed}: ${q}`);
    }
  }
  assert.equal(spotlightQuery(['"', '*', '||', '\\']), null);
  assert.equal(spotlightQuery(["O'Brien"]), spotlightQuery(['Brien']), 'a name with a mark in it is looked for by its parts, never as one made-up word');
  assert.equal(spotlightQuery(Array.from({ length: 20 }, (_, i) => `w${i}`))!.split(' && ').length, SPOTLIGHT_LIMITS.maxWords);
});

await proofAsync('shelf_phone.spotlight_failing_leaves_names_and_says_so_and_no_answer_holds_a_path', 'tia-link.mjs find', async () => {
  spotlight.fail = true;
  const r = await find('kettle');
  assert.deepEqual([names(r), r.spotlightMissed], [['kettle-notes.md'], true]);
  const said = JSON.stringify([told, line.got]);
  for (const p of [tmp, 'v69-phone-shelf-', tmpdir() + sep]) assert.ok(!said.includes(p), `a path reached the phone (${p})`);
});

/** A download that is begun and then held: its first piece has come, the rest waits until it is let go. */
const begin = (url: string) => new Promise<{ rest: () => Promise<{ got: number; complete: boolean }> }>((ok, no) => {
  const q = request({ host: '127.0.0.1', port, path: url, headers: phoneHeaders({ Origin: null }) }, res => {
    let got = 0; res.on('error', () => {});
    const over = new Promise<void>(r => res.on('close', () => r()));
    res.once('data', (c: Buffer) => { got += c.length; res.pause(); ok({ rest: async () => { res.on('data', (d: Buffer) => { got += d.length; }); res.resume(); await over; return { got, complete: res.complete }; } }); });
  });
  q.on('error', no); q.end();
});

await proofAsync('shelf_phone.a_picture_on_its_way_stops_when_pictures_go_off_and_a_document_goes_on', 'link-tickets.mjs serve, pour; tia-link.mjs openFile still', async () => {
  const added = ['big-made-up.png', 'big-made-up.txt'].map(n => join(papers, n));
  for (const f of added) writeFileSync(f, Buffer.alloc(BIG, 'a'));
  try {
    assert.equal(shelf.setPhone({ pictures: true }).code, 200);
    const files = (await find('big-made-up')).files;
    const url = async (name: string) => open(files.find((f: any) => f.name === name).fileId);
    const picUrl = await url('big-made-up.png'), pic = await begin(picUrl), doc = await begin(await url('big-made-up.txt'));
    assert.equal(shelf.setPhone({ pictures: false }).code, 200);
    const [p, d] = await Promise.all([pic.rest(), doc.rest()]);
    assert.ok(p.got < BIG && !p.complete, `the picture is cut off: ${p.got} of ${BIG}`);
    assert.deepEqual(d, { got: BIG, complete: true }, 'the document');
    const range = await http(port, picUrl, { headers: phoneHeaders({ Origin: null, Range: 'bytes=0-9' }) });
    assert.equal(range.status, 404); assert.ok(!range.text.includes('aaaa'));
  } finally { for (const f of added) rmSync(f); }
});

await proofAsync('shelf_phone.spotlight_is_asked_with_the_folder_as_it_was_made', 'shelf.mjs searchForPhone realpathSync.native', async () => {
  assert.equal(shelf.setPhone({ spotlight: true }).code, 200);
  const made = realpathSync.native(papers);
  spotlight.fail = false; spotlight.calls.length = 0; spotlight.hits.clear(); spotlight.hits.set(made, [join(made, 'sub', 'manual.txt')]);
  const got: any = await shelf.searchForPhone(ids[0]!, ['zebra']);
  assert.deepEqual([spotlight.calls.map(c => c[0]), got.body.rels], [[made], [join('sub', 'manual.txt')]]);
});

proof('shelf_phone.a_new_snapshot_forgets_the_counts_until_the_mac_says_today_again', 'pocket/state.ts reduce snapshot', () => {
  const counts = { decisions: 1, yours: 5, suggestions: 0, ideas: 0, away: 0 };
  const body = (state: unknown) => ({ turns: [], needs: [], approvals: [], notices: [], chrome: { awake: false, capabilities: [] }, floor: { holder: 'mac' }, state });
  const first = reduce(EMPTY as PocketState, { type: 'snapshot', epoch: 'e1', seq: 1, at: 1, body: body({ today: { items: [], counts } }) } as never);
  assert.deepEqual(first.counts, counts);
  const next = reduce(first, { type: 'snapshot', epoch: 'e2', seq: 1, at: 2, body: body({}) } as never);
  assert.deepEqual([next.counts, next.today], [null, []]);
});

line.cut(); link.shutdown(); await remote.shutdown(); local.closeAllConnections(); await new Promise<void>(r => local.close(() => r()));
rmSync(tmp, { recursive: true, force: true });

finishEvidenceSuite('v6.9 s1 · one count of what waits, and a phone revises nothing of the Hub’s · $0');
