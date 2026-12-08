// v6.8.8.6 session 2 (Gate B4) — "Make a reminder" on a minutes action item. The real MinutesCard and the real TaiRetrievalApprovals
// mounted together over the production dispatcher; the Reminders write is a recording stand-in registered as the capability's
// executor. The button only opens the review; nothing is written until the owner approves the exact card shown.
// No test depends on today's date: the action items' "when" words resolve to no due date on any day.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MinutesCard } from '../../src/components/TaiMinutes';
import { TaiRetrievalApprovals } from '../../src/components/TaiRetrievalApprovals';
import { getPendingApprovals } from '../../src/utils/toolApproval';
import { registerCapabilityExecutor, resetDispatcherForTests, setDispatchInputsForTests } from '../../src/utils/tai/capabilities/dispatch';
import { resetActionRecordsForTests } from '../../src/utils/tai/capabilities/actionRecords';
import { resetPendingActivityForTests } from '../../src/utils/tai/capabilities/pendingActivity';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { loadShortcutPrefs } from '../../src/utils/tai/shortcutPrefs';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { REMINDER_REVIEW_TOOL } from '../../src/utils/tai/senses/reminderCreate';
import { resetMinutesDeliveryForTests, type MinutesRecord } from '../../src/utils/tai/scribe/minutesDelivery';
import type { MeetingMinutes } from '../../src/utils/tai/scribe/minutes';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: ['mounted-ui', 'production-behavior'] as ['mounted-ui', 'production-behavior'] };
const g = globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }; g.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.fetch = (async () => { throw new Error('No network'); }) as typeof fetch;
const settle = (ms = 30) => new Promise(r => setTimeout(r, ms));

const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
const inputs = (): ResolverInputs => ({ asOf: Date.now(), native: { apps: { senses: { state: 'ready', modules: [mod('reminders', { operations: ['requestAccess', 'lists', 'read', 'create', 'createdStatus'], permission: { reminders: 'granted' } })] } } } as never,
  consent: { capabilities: [] as never[] }, shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: {}, navigator: true });
resetDispatcherForTests(); resetActionRecordsForTests(); resetPendingActivityForTests(); resetMinutesDeliveryForTests(); setDispatchInputsForTests(inputs);
const writes: Array<Record<string, unknown>> = [];
registerCapabilityExecutor('sense.reminders.create', async (args) => { writes.push({ ...args }); return { value: { created: true, reminderId: `r-${writes.length}`, title: String(args.title), list: 'Home', listId: '', allDay: false }, evidence: { created: true, reminderId: `r-${writes.length}` } }; });
registerCapabilityExecutor('sense.reminders.created-status', async () => ({ value: { items: [] }, evidence: { items: [], count: 0 } }));

const T0 = Date.parse('2026-10-28T14:00:00Z');
const minutes: MeetingMinutes = { version: 1, id: 'min-remind', meetingId: 'mtg-r', title: 'Launch planning', startedAt: T0, endedAt: T0 + 3600_000, durationSec: 3600, mic: null, summary: 'The team planned the launch.', decisions: [], openQuestions: [],
  actionItems: [{ what: 'Send the draft', who: 'Dana', when: 'sometime', at: T0 + 1000 }, { what: 'Book the venue', who: 'Unassigned', when: null, at: T0 + 2000 }], gaps: [],
  provenance: { rolling: { brain: 'apple', notes: 0, failures: 0 }, final: 'qwen', brains: [], cloudPolish: 'off', notes: [], transcriptId: 'mtg-r', transcriptRetentionDays: 30, generatedAt: T0, ungrounded: { who: 0, when: 0 } } };
const record: MinutesRecord = { id: minutes.id, meetingId: 'mtg-r', title: minutes.title, startedAt: T0, sessionId: null, projectId: null, projectName: null, fileId: null, notes: null, savedAt: T0 };

const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
const q = (sel: string) => host.querySelector(sel) as HTMLElement | null;
const remindButtons = () => [...host.querySelectorAll('[data-minutes-action="remind"]')] as HTMLButtonElement[];
const click = async (el: Element | null | undefined) => { assert.ok(el, 'control present'); await act(async () => { (el as HTMLElement).click(); await settle(); }); };

try {
  await provesAsync({ ...C, id: 'v6886.s2b.mounting_alone_writes_nothing_and_each_action_item_has_a_remind_button', sourceRef: 'TaiMinutes MinutesCard action items (data-minutes-action="remind")' }, async () => {
    await act(async () => { root.render(<><MinutesCard record={record} minutes={minutes} /><TaiRetrievalApprovals /></>); await settle(60); });
    const buttons = remindButtons();
    assert.equal(buttons.length, 2, 'OLD: an action item had no way to become a reminder; now each has a Make a reminder button'); assert.ok(buttons.every(b => b.textContent === 'Make a reminder' && b.type === 'button' && !b.disabled));
    assert.equal(getPendingApprovals().length, 0, 'mounting opened no review'); assert.equal(writes.length, 0, 'mounting wrote nothing'); assert.equal(q('[data-tai-reminder-review]'), null);
  });

  await provesAsync({ ...C, id: 'v6886.s2b.clicking_opens_the_exact_review_and_writes_nothing_until_approve', sourceRef: 'MinutesCard.remind → proposeReminder → requestToolApproval → TaiRetrievalApprovals reminder card' }, async () => {
    await click(remindButtons()[0]);
    const pending = getPendingApprovals();
    assert.equal(pending.length, 1, 'one pending approval'); assert.equal(pending[0].name, REMINDER_REVIEW_TOOL);
    assert.deepEqual(pending[0].args, { title: 'Send the draft', listId: '', list: 'your default list', due: '', allDay: false, said: 'sometime' }, 'the exact fields: an unresolved "when" is no due date, and the words are kept as said');
    assert.equal(writes.length, 0, 'OLD risk: a click that wrote straight away; now nothing is written while the card is open');
    const card = q('[data-tai-reminder-review]')!; assert.ok(card, 'the reminder review card is shown beside the other approvals');
    const text = card.textContent!; assert.match(text, /Make this reminder\?/); assert.match(text, /Reminder.*Send the draft/s); assert.match(text, /Due.*No due date/s); assert.match(text, /List.*your default list/s); assert.match(text, /Said in the meeting.*sometime/s);
    assert.ok(q('[data-tai-reminder-approve]'), 'an approve button is on the card'); assert.equal(card.querySelectorAll('input').length, 0, 'the card is read-only: nothing to edit');
    assert.match(q('.taui-minutes-card')!.textContent!, /Review the reminder in TIA’s approvals\./, 'the minutes card says where the review is');
    assert.match(q('.taui-minutes-card')!.textContent!, /“sometime” isn’t a date I can set exactly/);
    assert.deepEqual(remindButtons().map(b => b.disabled), [true, true], 'no second review while one is open'); assert.match(remindButtons()[0].textContent!, /Waiting for your review/);
    await act(async () => { await settle(80); }); assert.equal(writes.length, 0, 'still nothing written after waiting');
  });

  await provesAsync({ ...C, id: 'v6886.s2b.approving_writes_exactly_the_card_once', sourceRef: 'data-tai-reminder-approve → settleApproval → grant → create' }, async () => {
    await click(q('[data-tai-reminder-approve]')); await act(async () => { await settle(80); });
    assert.equal(writes.length, 1, 'written once, after the approve'); assert.equal(writes[0].title, 'Send the draft'); assert.equal(writes[0].due, ''); assert.equal(writes[0].allDay, false);
    assert.equal(getPendingApprovals().length, 0, 'the card is gone'); assert.equal(q('[data-tai-reminder-review]'), null);
    assert.match(q('.taui-minutes-card')!.textContent!, /Made “Send the draft” in Home, with no due date\./, 'the note says what happened');
    assert.deepEqual(remindButtons().map(b => b.disabled), [false, false], 'the buttons are ready again');
  });

  await provesAsync({ ...C, id: 'v6886.s2b.declining_writes_nothing_and_says_so', sourceRef: 'TaiRetrievalApprovals Decline → proposeReminder declined' }, async () => {
    await click(remindButtons()[1]);
    const pending = getPendingApprovals(); assert.equal(pending.length, 1); assert.deepEqual(pending[0].args, { title: 'Book the venue', listId: '', list: 'your default list', due: '', allDay: false }, 'no "when": no due date and no "said" line');
    assert.doesNotMatch(q('[data-tai-reminder-review]')!.textContent!, /Said in the meeting/);
    const decline = [...q('[data-tai-reminder-review]')!.querySelectorAll('button')].find(b => b.textContent === 'Decline')!; await click(decline); await act(async () => { await settle(80); });
    assert.equal(writes.length, 1, 'nothing more was written (still the one from the approval)'); assert.equal(getPendingApprovals().length, 0);
    assert.match(q('.taui-minutes-card')!.textContent!, /didn’t make “Book the venue”\. Nothing was added/);
  });
} finally { await act(async () => root.unmount()); host.remove(); }
finishEvidenceSuite('v6.8.8.6 session 2 Gate B4 — Make a reminder on a minutes action item (mounted) · fixtures · $0');
