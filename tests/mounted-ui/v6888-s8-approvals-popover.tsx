// v6.8.8.8 session 8, Gate X4 [Ty, 12-12]: a review card (a reminder, an event, a Spotlight search) used to open in the page's
// flow and moved the stage. It now opens as a popover anchored to the composer (ui/index.tsx AnchoredPopover, portalled out of
// the page), in Mini TIA's own panel (data-anchored-inline) it stands there, and with nothing pending nothing renders.
// Production TaiRetrievalApprovals + AnchoredPopover; jsdom has no layout, so the composer's rect is stubbed (non-zero).
// Made-up reminder, fixed date. No Mac, no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiRetrievalApprovals } from '../../src/components/TaiRetrievalApprovals';
import { requestToolApproval, getPendingApprovals, settleApproval } from '../../src/utils/toolApproval';
import { REMINDER_REVIEW_TOOL } from '../../src/utils/tai/senses/reminderCreate';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const ARGS = { title: 'Stretch', listId: '', list: 'your default list', due: new Date(2031, 0, 6, 15, 42).toISOString(), allDay: false, workedOut: 'in 20 minutes, from 3:22 PM: 3:42 PM' };
const g = globalThis as unknown as { innerWidth: number; innerHeight: number };
g.innerWidth = 1440; g.innerHeight = 900;
const composer = (shown: boolean) => {
  const el = document.createElement('div'); el.setAttribute('data-tai-composer', '');
  el.getBoundingClientRect = () => (shown ? { left: 300, top: 700, width: 600, height: 80, right: 900, bottom: 780, x: 300, y: 700, toJSON() {} } : { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0, x: 0, y: 0, toJSON() {} }) as DOMRect;
  return el;
};
const ask = async () => { await act(async () => { void requestToolApproval({ name: REMINDER_REVIEW_TOOL, args: ARGS, provider: 'tai-local', providerLabel: 'TAI · local' }); }); };
const clear = async () => { await act(async () => { for (const r of getPendingApprovals()) settleApproval(r.id, { approved: false }); }); };
const popover = () => document.querySelector('[data-anchored-popover]');

await provesAsync({ claim: undefined as never, id: 'v6888.s8.x4.a_pending_review_card_opens_in_a_popover_outside_the_page_and_moves_no_layout', evidence: ['production-mount', 'production-behavior'], sourceRef: 'TaiRetrievalApprovals → ui AnchoredPopover (anchor [data-tai-composer], portal to .app-shell or body)' }, async () => {
  const anchor = composer(true), host = document.createElement('div'); document.body.append(anchor, host);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<TaiRetrievalApprovals />));
    assert.equal(host.innerHTML, '', 'nothing pending: nothing renders'); assert.equal(popover(), null);
    await ask();
    const pop = popover() as HTMLElement | null;
    assert.ok(pop, 'the card is in an anchored popover'); assert.equal(pop!.getAttribute('role'), 'dialog'); assert.equal(pop!.getAttribute('aria-label'), 'TIA approvals');
    assert.ok(pop!.hasAttribute('data-tai-approvals-popover'), 'it is marked as the approvals popover');
    assert.ok(pop!.querySelector(`[data-tai-tool-approval="${REMINDER_REVIEW_TOOL}"]`), 'the review card is inside it'); assert.match(pop!.textContent!, /Stretch/);
    assert.ok(!host.contains(pop), 'portalled outside the page container'); assert.equal(host.querySelector('[data-tai-tool-approval]'), null, 'the container\'s layout holds no card');
    assert.equal(host.querySelector('[role="group"]'), null, 'and no inline group');
    assert.equal(pop!.style.bottom, `${900 - 700 + 8}px`, 'it sits above the composer'); assert.equal(pop!.style.left, '300px');
    await clear(); assert.equal(popover(), null, 'answered: gone'); assert.equal(host.querySelector('[data-anchored-spot]'), null);
  } finally { await clear(); await act(async () => root.unmount()); anchor.remove(); host.remove(); }
});

await provesAsync({ claim: undefined as never, id: 'v6888.s8.x4.inside_data_anchored_inline_the_card_stands_inline_and_so_does_a_card_with_no_visible_composer', evidence: ['production-mount', 'production-behavior'], sourceRef: 'ui AnchoredPopover (closest [data-anchored-inline], target visibility)' }, async () => {
  // inside Mini's own panel: a visible composer exists, but the card stands where it is
  const anchor = composer(true), parent = document.createElement('div'); parent.setAttribute('data-anchored-inline', ''); document.body.append(anchor, parent);
  const root = createRoot(parent);
  try {
    await act(async () => root.render(<TaiRetrievalApprovals />)); await ask();
    assert.equal(popover(), null, 'no popover inside data-anchored-inline');
    const group = parent.querySelector('[role="group"][aria-label="TIA approvals"]'); assert.ok(group, 'an inline group with the label');
    assert.ok(group!.querySelector(`[data-tai-tool-approval="${REMINDER_REVIEW_TOOL}"]`), 'the card is inline in the parent');
    await clear(); assert.equal(parent.querySelector('[role="group"]'), null, 'answered: nothing left');
  } finally { await clear(); await act(async () => root.unmount()); anchor.remove(); parent.remove(); }
  // no visible composer (zero-size rect): inline too
  const hidden = composer(false), host = document.createElement('div'); document.body.append(hidden, host);
  const root2 = createRoot(host);
  try {
    await act(async () => root2.render(<TaiRetrievalApprovals />)); await ask();
    assert.equal(popover(), null); assert.ok(host.querySelector('[role="group"] [data-tai-tool-approval]'), 'no visible anchor: inline');
  } finally { await clear(); await act(async () => root2.unmount()); hidden.remove(); host.remove(); }
});

await provesAsync({ claim: undefined as never, id: 'v6888.s8.x4.an_approval_of_another_provider_renders_nothing_here', evidence: ['production-mount', 'production-behavior'], sourceRef: 'TaiRetrievalApprovals (filters tai-local; null when none)' }, async () => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  try {
    await act(async () => root.render(<TaiRetrievalApprovals />));
    await act(async () => { void requestToolApproval({ name: REMINDER_REVIEW_TOOL, args: ARGS, provider: 'other-provider', providerLabel: 'x' }); });
    assert.equal(host.innerHTML, '', 'not a tai-local approval: nothing'); assert.equal(popover(), null);
  } finally { await clear(); await act(async () => root.unmount()); host.remove(); }
});
finishEvidenceSuite('v6.8.8.8 session 8 Gate X4 — review cards open in a popover anchored to the composer (mounted)');
