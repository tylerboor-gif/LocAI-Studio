// v6.8.7.4 Gate 4 (D4) — the jobs board in TAI Activity and the badge on Mini TAI, mounted on the real queue.
// $0, no model, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import TestRenderer, { act } from 'react-test-renderer';
import { TaiJobs, TaiJobsBadge, boardOrder, JOB_STATE_WORD } from '../../src/components/TaiJobs';
import { createJobQueue, type Job } from '../../src/utils/tai/jobs/queue';
import { unseenJobs } from '../../src/utils/tai/jobs/client';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const text = (n: TestRenderer.ReactTestInstance | string): string => typeof n === 'string' ? n : n.children.map(text).join('');
const settle = () => act(async () => { await new Promise(r => setTimeout(r, 5)); });
const C = { claim: undefined as never, evidence: 'production-mount' as const };

await provesAsync({ ...C, id: 'v6874.d4.jobs_board_and_badge', sourceRef: 'components/TaiJobs.tsx (TaiJobs, TaiJobsBadge) on jobs/queue.createJobQueue' }, async () => {
  const q = createJobQueue({ persist: () => undefined });
  let board!: TestRenderer.ReactTestRenderer, badge!: TestRenderer.ReactTestRenderer;
  await act(async () => { board = TestRenderer.create(<TaiJobs queue={q} />); badge = TestRenderer.create(<TaiJobsBadge queue={q} />); });
  assert.match(text(board.root), /Nothing right now\./);
  assert.equal(badge.toJSON(), null, 'no badge with nothing to look at');
  let release!: (v: string) => void;
  await act(async () => { q.submit<string>({ kind: 'web-lookup', title: 'Looking up ferry times', origin: 'conversation', heavy: true }, ctl => { ctl.progress('Reading the second page.'); return new Promise<string>(r => { release = r; }); }, { result: v => v }); });
  await settle();
  const row = () => board.root.findByProps({ 'data-tai-jobs-list': true });
  assert.match(text(row()), /Looking up ferry times/); assert.match(text(row()), new RegExp(`${JOB_STATE_WORD.running}.*Looking up ferry times.*Reading the second page\\. · You asked · heavy · Started`));
  assert.equal(board.root.findAllByProps({ 'data-tai-job-cancel': true }).length >= 1, true, 'a running job can be cancelled');
  await act(async () => { release('The first ferry is at 7:10.'); }); await settle();
  assert.match(text(row()), /Done/); assert.match(text(row()), /The first ferry is at 7:10\./, 'a finished job of its own shows what he found');
  assert.equal(unseenJobs(q), 1);
  assert.match(text(badge.root), /^1$/, 'Mini TAI shows one finished job to look at');
  await act(async () => { board.root.findAllByProps({ 'data-tai-job-seen': true })[0]!.props.onClick(); }); await settle();
  assert.equal(badge.toJSON(), null, 'looked at: the badge goes');
  // A job LocAI's restart interrupted: offered, with Dismiss; nothing ran it.
  const offered: Job = { id: 'job-old-1234', kind: 'no-such-kind', title: 'Looking up tides', state: 'waiting-on-you', progress: 'LocAI restarted before this finished. Run it again?', result: null, origin: 'conversation', heavy: true, createdAt: 1, startedAt: null, endedAt: null, sessionId: null, turnId: null, activityIds: [], error: null, delivered: null, seen: false, offeredAgain: true, restricted: false };
  await act(async () => { q.adopt([offered]); }); await settle();
  assert.match(text(row()), /Waiting on you.*Looking up tides.*LocAI restarted before this finished\. Run it again\?/);
  assert.equal(boardOrder(q.jobs())[0]!.id, 'job-old-1234', 'open jobs come first');
  assert.match(text(badge.root), /^1$/);
  assert.equal(board.root.findAllByProps({ 'data-tai-job-rerun': true }).length, 0, 'a kind with no way to start again offers only Dismiss');
  await act(async () => { q.mark('job-old-1234', { state: 'cancelled', progress: 'Dismissed.', seen: true }); }); await settle();
  assert.match(text(row()), /Cancelled.*Looking up tides.*Dismissed\./);
  await act(async () => { board.unmount(); badge.unmount(); });
});

finishEvidenceSuite('v6.8.7.4 Gate 4 — the jobs board and the Mini TAI badge');
