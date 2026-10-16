import {__useLegacyTicketFixture} from '../../src/utils/tickets';
__useLegacyTicketFixture();
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { WorkQueue } from '../../src/components/WorkQueue';
import { ensureTicketsLoaded, setTickets, newTicket, getTickets, editTicket, ownerResolveTickets, ticketMatchesFilter } from '../../src/utils/tickets';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureTicketsLoaded();
const bug = newTicket({ title: 'Owner smoke bug', type: 'bug', status: 'backlog', description: 'Original defect' });
setTickets([bug]);

proves({ claim: 'workqueue.canonical_ticket', id: 'v6667.sh.edit_and_counts', evidence: 'production-behavior', sourceRef: 'tickets.editTicket + ticketMatchesFilter' }, () => {
  const edited = editTicket(bug.id, { title: 'Edited owner smoke', reproduction: 'Click then reload', acceptance: ['Stays fixed'], tags: ['smoke'], releaseBucket: '6.6.6.7' })!;
  assert.equal(edited.id, bug.id);
  assert.equal(edited.reproduction, 'Click then reload');
  assert.equal(edited.acceptance[0], 'Stays fixed');
  ownerResolveTickets([bug.id], { note: 'Verified', fixedInVersion: '6.6.6.7', regressionId: 'v6667.sh.edit_and_counts' });
  const resolved = getTickets().find(t => t.id === bug.id)!;
  assert.equal(resolved.status, 'resolved');
  assert.equal(ticketMatchesFilter(resolved, 'bug'), false);
  assert.equal(ticketMatchesFilter(resolved, 'resolved'), true);
  const revised = editTicket(bug.id, { description: 'Refined history' })!;
  assert.equal(revised.status, 'resolved');
  assert.deepEqual(revised.resolutionEvidence, resolved.resolutionEvidence);
  assert.equal(revised.routes.length, resolved.routes.length);
});

await provesAsync({ claim: 'workqueue.resolved_history', id: 'v6667.sh.mounted_resolved', evidence: 'production-mount', sourceRef: 'WorkQueue inspector → canonical edit and resolved history' }, async () => {
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<WorkQueue providers={[]} />); });
  const filters = r.root.findAll(n => n.type === 'button' && String(n.children.join('')).includes('Resolved'));
  assert.ok(filters.length);
  await act(async () => { filters[0].props.onClick(); });
  const row = r.root.findAll(n => n.type === 'button' && n.props.className === 'wq-main')[0];
  assert.ok(row);
  await act(async () => { row.props.onClick(); });
  assert.equal(r.root.findAll(n => n.props['data-ticket-history'] !== undefined).length, 1);
  assert.equal(r.root.findAll(n => n.props['data-edit-ticket'] !== undefined).length, 1);
  await act(async () => { r.root.findAll(n => n.props['data-edit-ticket'] !== undefined)[0].props.onClick(); });
  assert.equal(r.root.findAll(n => n.props['data-ticket-editor'] !== undefined).length, 1);
  await act(async () => { r.unmount(); });
});

finishEvidenceSuite('v6.6.6.7 owner-smoke Work Queue');
