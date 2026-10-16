import {__useLegacyTicketFixture} from '../../src/utils/tickets';
__useLegacyTicketFixture();
// v6.6.6.6 Gate K — Work Queue lifecycle: one contextual action bar, one
// routing authority grouped by purpose, explicit Resolve with evidence, Bench
// reconciliation of linked tickets, and developer fixtures off the queue.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { WorkQueue } from '../../src/components/WorkQueue';
import { WorkQueueDevUtilities } from '../../src/components/WorkQueueDevUtilities';
import { ensureTicketsLoaded, setTickets, getTickets, newTicket, reconcileTicketsWithBench, ownerResolveTickets, type BenchClaimOutcome } from '../../src/utils/tickets';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureTicketsLoaded(); await ensureProjectsLoaded(); setProjects([]);
type R = TestRenderer.ReactTestRenderer; type N = TestRenderer.ReactTestInstance;
const textOf = (n: N | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');
const byAttr = (r: R | N, attr: string) => ('root' in r ? r.root : r).findAll(n => typeof n.type === 'string' && n.props[attr] !== undefined);
const settle = () => act(async () => { await new Promise(res => setTimeout(res, 30)); });
const T = (id: string) => getTickets().find(t => t.id === id)!;
const providers = [{ space: 'claude', label: 'Claude', connected: true }, { space: 'gpt', label: 'GPT', connected: false }] as never;

const a = newTicket({ title: 'Stop shows on completed jobs', type: 'bug' });
const b = newTicket({ title: 'Grok long-context output under-billed', type: 'bug' });
setTickets([a, b]);

async function mount(): Promise<R> {
  let r!: R;
  await act(async () => { r = TestRenderer.create(<WorkQueue providers={providers} />); });
  await settle();
  return r;
}
const selectTicket = async (r: R, id: string) => {
  const box = r.root.findAll(n => n.type === 'input' && n.props.type === 'checkbox' && typeof n.props.onChange === 'function' && textOf(n.parent!).length >= 0)
    .find(n => JSON.stringify(n.props).includes(id) || n.props['aria-label']?.includes?.(id));
  if (box) { await act(async () => { box.props.onChange({ target: { checked: true } }); }); return; }
  // Fall back to the inspector's "Select to route / resolve" (itself under test below).
  const row = r.root.findAll(n => n.type === 'button' && n.props.className === 'wq-main' && textOf(n).includes(T(id).title))[0];
  await act(async () => { row.props.onClick(); });
  await act(async () => { byAttr(r, 'data-inspector-select')[0].props.onClick(); });
};

await provesAsync({ claim: 'workqueue.action_bar', id: 'v6666.k.one_action_bar', evidence: 'production-mount', sourceRef: 'src/components/WorkQueue.tsx selection bar' }, async () => {
  const r = await mount();
  await selectTicket(r, a.id);
  const actions = byAttr(r, 'data-wq-action').map(n => n.props['data-wq-action']);
  assert.deepEqual(actions, ['repair', 'discuss', 'release', 'resolve', 'defer', 'clear'], 'one contextual bar, in the planned order');
  const bar = r.root.findAll(n => n.props.role === 'toolbar')[0];
  assert.ok(!bar.findAll(n => n.type === 'button').some(n => /^Send$/.test(textOf(n).trim())), 'the redundant generic Send button is gone');
  const groups = bar.findAll(n => n.type === 'optgroup').map(n => n.props.label);
  assert.deepEqual(groups, ['Discuss with model/provider', 'Open in Roundtable'], 'routing grouped by purpose (no Projects exist here); Hub is its own action');
  assert.ok(!bar.findAll(n => n.type === 'option').some(n => /Mission Control draft|Repair with Hub/.test(textOf(n))), 'Hub is not repeated in the router');
  r.unmount();
});

await provesAsync({ claim: 'workqueue.single_router', id: 'v6666.k.inspector_no_router', evidence: 'production-mount', sourceRef: 'WorkQueue.tsx ticket inspector' }, async () => {
  const r = await mount();
  const row = r.root.findAll(n => n.type === 'button' && n.props.className === 'wq-main' && textOf(n).includes(b.title))[0];
  await act(async () => { row.props.onClick(); });
  const aside = r.root.findAll(n => n.type === 'aside')[0];
  assert.ok(aside, 'the inspector opens');
  assert.equal(aside.findAll(n => n.type === 'select').length, 0, 'no second router inside the inspector');
  await act(async () => { byAttr(aside, 'data-inspector-select')[0].props.onClick(); });
  assert.ok(r.root.findAll(n => n.props.role === 'toolbar').length === 1, 'selecting from the inspector opens the ONE action bar');
  r.unmount();
});

await provesAsync({ claim: 'workqueue.resolve_ticket', id: 'v6666.k.resolve_with_evidence', evidence: 'production-mount', sourceRef: 'WorkQueue.tsx Resolve form → tickets.ownerResolveTickets' }, async () => {
  const r = await mount();
  await selectTicket(r, a.id);
  await act(async () => { byAttr(r, 'data-wq-action').find(n => n.props['data-wq-action'] === 'resolve')!.props.onClick(); });
  const set = async (field: string, value: string) => { await act(async () => { byAttr(r, 'data-resolve-field').find(n => n.props['data-resolve-field'] === field)!.props.onChange({ target: { value } }); }); };
  await set('fixedInVersion', '6.6.6.6'); await set('regressionId', 'v6666.h.stop_only_for_execution'); await set('receipt', 'fp-abc123'); await set('note', 'Stop driven by execution');
  await act(async () => { byAttr(r, 'data-resolve-confirm')[0].props.onClick(); });
  const t = T(a.id);
  assert.equal(t.status, 'resolved');
  assert.deepEqual([t.resolutionEvidence?.fixedInVersion, t.resolutionEvidence?.regressionId, t.resolutionEvidence?.receipt, t.resolutionEvidence?.by], ['6.6.6.6', 'v6666.h.stop_only_for_execution', 'fp-abc123', 'owner']);
  assert.match(t.history!.at(-1)!.note!, /fixed in 6\.6\.6\.6 · regression v6666\.h\.stop_only_for_execution · receipt fp-abc123/);
  assert.notEqual(T(b.id).status, 'resolved', 'unselected tickets are untouched');
  r.unmount();
});

proves({ claim: 'workqueue.bench_reconcile', id: 'v6666.k.bench_reconciliation', evidence: 'production-behavior', sourceRef: 'tickets.reconcileTicketsWithBench (FAIL-of-exact-id, fresh only)' }, () => {
  const ID = 'v6666.e.grok_boundary';
  ownerResolveTickets([b.id], { regressionId: ID, fixedInVersion: '6.6.6.6', note: 'exact contract authority' });
  const resolvedAt = T(b.id).resolutionEvidence!.at;
  const fresh = resolvedAt + 1000, stale = resolvedAt - 1000;
  const r = (outcome: BenchClaimOutcome, at = fresh) => ({ [ID]: { outcome, at, release: '6.6.6.7' } });

  // Nothing but a fresh FAIL of the exact id may reopen an owner-resolved ticket.
  for (const outcome of ['passed', 'unqualified', 'not-run', 'missing', 'harness-error'] as const) {
    reconcileTicketsWithBench(r(outcome));
    assert.equal(T(b.id).status, 'resolved', `${outcome} does not reopen`);
    assert.equal(T(b.id).resolutionEvidence!.benchVerdict!.outcome, outcome, `${outcome} is still recorded`);
  }
  reconcileTicketsWithBench(r('failed', stale));
  assert.equal(T(b.id).status, 'resolved', 'STALE evidence (older than the resolution) does not reopen');
  assert.equal(T(b.id).resolutionEvidence!.benchVerdict!.stale, true);
  reconcileTicketsWithBench({ [`${ID}_v2`]: { outcome: 'failed', at: fresh }, 'v6666.e': { outcome: 'failed', at: fresh } });
  assert.equal(T(b.id).status, 'resolved', 'a renamed / prefix id is not the exact linked id');
  assert.deepEqual(reconcileTicketsWithBench({ 'unrelated.id': { outcome: 'failed', at: fresh } }), [], 'unlinked results touch nothing');

  // The one real reopen: a fresh FAIL of the exact id — and the prior resolution is preserved.
  const before = T(b.id);
  reconcileTicketsWithBench(r('failed'));
  const after = T(b.id);
  assert.equal(after.status, 'reopened');
  assert.equal(after.resolution, before.resolution, 'the prior resolution text is kept');
  assert.equal(after.resolutionEvidence!.regressionId, ID, 'the resolution evidence stays on the ticket');
  assert.equal(after.resolutionHistory?.length, 1); assert.equal(after.resolutionHistory![0].fixedInVersion, '6.6.6.6');
  assert.equal(after.resolutionHistory![0].benchVerdict!.outcome, 'failed');
  assert.ok(after.history!.length > before.history!.length, 'history is appended, never replaced');
  assert.match(after.history!.at(-1)!.note!, /v6666\.e\.grok_boundary FAILED in 6\.6\.6\.7; prior resolution kept/);
  assert.ok(before.history!.every(h => after.history!.some(x => x.at === h.at && x.status === h.status)), 'every earlier history entry survives');
  // A fresh owner Resolve after the reopen keeps the earlier resolution in history.
  ownerResolveTickets([b.id], { regressionId: ID, fixedInVersion: '6.6.6.8' });
  assert.equal(T(b.id).status, 'resolved'); assert.equal(T(b.id).resolutionHistory![0].fixedInVersion, '6.6.6.6');
});

await provesAsync({ claim: 'workqueue.dev_utilities', id: 'v6666.k.fixtures_off_queue', evidence: 'production-mount', sourceRef: 'WorkQueue.tsx (no demo) + WorkQueueDevUtilities (Test Bench)' }, async () => {
  const r = await mount();
  assert.ok(!r.root.findAll(n => n.type === 'button').some(n => /Seed sample-todo|Run offline demo|Promote a health finding/.test(textOf(n))), 'no developer fixtures on the production queue');
  r.unmount();
  let d!: R;
  await act(async () => { d = TestRenderer.create(<WorkQueueDevUtilities />); });
  const before = getTickets().length;
  await act(async () => { byAttr(d, 'data-dev-seed')[0].props.onClick(); });
  assert.ok(getTickets().length > before, 'the moved seeding utility still works from the Test Bench');
  d.unmount();
});

finishEvidenceSuite('v6.6.6.6 Gate K — Work Queue action hierarchy + real ticket resolution');
