// v6.8.8.6 session 2 Gate B2/B3 — the notification `show`/`cancel` twin and the reminders `create`/`createdStatus` twin, and the
// consent ledger's per-use 'reminders-create' grant bound to the exact card. Fixture twins only (no Mac); fixed clocks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createSensesTwins } from './fixture-senses.mjs';
import { createConsentLedger, capabilityFor, reminderBinding, CONSENT_CAPABILITIES } from './consent.mjs';

const NOW = Date.UTC(2026, 10, 5, 12, 0, 0);
const run = (twin, op, args = {}) => new Promise(resolve => twin.invoke({ op, args, finish: v => resolve({ ok: true, value: v }), fail: (code, message, cls) => resolve({ ok: false, code, message, cls }) }));
const rig = (...behave) => { const t = createSensesTwins({ behave: new Set(behave), now: () => NOW }); return { t, reminders: t.reminders, notify: t.notify }; };
const ledger = () => createConsentLedger({ selfRoot: mkdtempSync(join(tmpdir(), 'locai-rem-')), write: false, now: () => NOW });
const CARD = { title: 'Call the venue', listId: '', due: '2026-11-06T15:00:00.000Z', allDay: false };

/* ── B2: notify show / cancel ── */
test('B2 notify manifest is version 3 with show, cancel and pending, not probe-only (old: version 1 [status, post] probeOnly; then version 2 without pending)', () => {
  const m = rig().notify.manifest();
  assert.deepEqual(m.operations, ['status', 'post', 'show', 'cancel', 'pending'], 'session 3 Gate N adds pending (ids and times of the ones waiting). old: the module could only post the probe notification; now it can show and cancel TIA reminders');
  assert.equal(m.version, '3'); assert.equal(m.probeOnly, false, 'old: probeOnly true; show is real use');
  assert.ok('notifications' in m.permission, 'the manifest reports the notifications permission');
});
test('B2 show now: shown true, nothing scheduled, titled TIA under locai-tia-<id>', async () => {
  const { notify } = rig();
  const r = await run(notify, 'show', { id: 'standup', body: 'Stand-up in five minutes' });
  assert.equal(r.ok, true); assert.equal(r.value.shown, true, 'a notification with no time shows now'); assert.equal(r.value.scheduled, false);
  const [s] = notify.shown(); assert.equal(s.id, 'locai-tia-standup', 'the id is namespaced so TIA never touches another app\'s notification'); assert.equal(s.title, 'TIA'); assert.equal(s.at, null);
});
test('B2 show at a future time schedules it and keeps the time; a past time shows now', async () => {
  const { notify } = rig(); const at = new Date(NOW + 3600_000).toISOString();
  const r = await run(notify, 'show', { id: 'later', body: 'Call Sam', at });
  assert.equal(r.value.scheduled, true); assert.equal(r.value.shown, false, 'scheduled is not shown yet (never claimed as shown)');
  assert.equal(notify.shown()[0].at, at, 'the scheduled time is kept exactly');
  const past = await run(notify, 'show', { id: 'past', body: 'Old', at: new Date(NOW - 60_000).toISOString() });
  assert.equal(past.value.shown, true); assert.equal(past.value.scheduled, false, 'a time already passed is shown now, not scheduled in the past');
});
test('B2 the same id replaces; cancel removes; body is clipped to 200', async () => {
  const { notify } = rig();
  await run(notify, 'show', { id: 'a', body: 'first' }); await run(notify, 'show', { id: 'a', body: 'second' });
  assert.deepEqual(notify.shown().map(s => s.body), ['second'], 'same id replaces (old fault would be two banners for one reminder)');
  await run(notify, 'show', { id: 'b', body: 'x'.repeat(500) }); assert.equal(notify.shown().find(s => s.id === 'locai-tia-b').body.length, 200);
  const c = await run(notify, 'cancel', { id: 'a' }); assert.equal(c.value.cancelled, true);
  assert.deepEqual(notify.shown().map(s => s.id), ['locai-tia-b'], 'cancel removed only that notification');
});
test('B2 bad id, empty body and bad date are refused and show nothing', async () => {
  const { notify } = rig();
  for (const args of [{ body: 'x' }, { id: '', body: 'x' }, { id: 'has space', body: 'x' }, { id: 'a/b', body: 'x' }, { id: 'x'.repeat(121), body: 'x' }]) { const r = await run(notify, 'show', args); assert.equal(r.ok, false, JSON.stringify(args)); assert.equal(r.cls, 'invalid'); }
  assert.equal((await run(notify, 'show', { id: 'ok', body: '   ' })).ok, false, 'an empty line is refused');
  assert.equal((await run(notify, 'show', { id: 'ok', body: 'x', at: 'next tuesday' })).ok, false, 'a date that is not ISO is refused');
  assert.equal((await run(notify, 'cancel', {})).ok, false, 'cancel needs an id');
  assert.deepEqual(notify.shown(), [], 'nothing was shown by any refused call');
});
test('B2 denied permission (notify-denied) shows nothing and says so', async () => {
  const { notify } = rig('notify-denied');
  const r = await run(notify, 'show', { id: 'a', body: 'x' });
  assert.deepEqual([r.ok, r.value.shown, r.value.scheduled, r.value.permission], [true, false, false, 'denied'], 'old fault to avoid: claiming shown when macOS refused');
  assert.deepEqual(notify.shown(), []);
});

/* ── B3: reminders create / createdStatus in the twin ── */
test('B3 manifest: version 2 with create and createdStatus', () => {
  const m = rig().reminders.manifest(); assert.equal(m.version, '2'); assert.deepEqual(m.operations, ['requestAccess', 'lists', 'read', 'create', 'createdStatus']);
});
test('B3 create needs a consentRef and a title; refuses an unknown list and a bad date', async () => {
  const { reminders } = rig(); await run(reminders, 'requestAccess');
  assert.equal((await run(reminders, 'create', { ...CARD })).code, 'consent', 'no consentRef, no reminder');
  assert.equal((await run(reminders, 'create', { ...CARD, title: ' ', consentRef: 'c' })).code, 'invalid');
  assert.equal((await run(reminders, 'create', { ...CARD, listId: 'list-nope', consentRef: 'c' })).code, 'invalid');
  assert.equal((await run(reminders, 'create', { ...CARD, due: 'soon', consentRef: 'c' })).code, 'invalid');
  assert.deepEqual(reminders.made(), [], 'no refused call made anything');
});
test('B3 a made reminder is read back by id as ours, joins later reads, and an id it did not make is ours:false', async () => {
  const { reminders } = rig(); await run(reminders, 'requestAccess');
  const made = await run(reminders, 'create', { ...CARD, listId: 'list-travel', consentRef: 'c' });
  assert.equal(made.value.created, true); assert.equal(made.value.list, 'Travel'); assert.equal(made.value.due, CARD.due);
  const st = await run(reminders, 'createdStatus', { reminderIds: [made.value.reminderId, 'someone-elses'] });
  assert.deepEqual(st.value.items.map(i => [i.reminderId, i.ours, i.exists ?? null]), [[made.value.reminderId, true, true], ['someone-elses', false, null]], 'old fault to avoid: reading back a reminder TIA did not make');
  assert.equal(st.value.items[0].title, 'Call the venue');
  const read = await run(reminders, 'read', { scope: 'all', limit: 100 });
  assert.ok(JSON.stringify(read.value).includes('Call the venue'), 'the made reminder appears in later reads');
});
test('B3 all-day and no-due reminders', async () => {
  const { reminders } = rig(); await run(reminders, 'requestAccess');
  const day = await run(reminders, 'create', { title: 'Renew passport', due: '2026-11-10T00:00:00.000Z', allDay: true, consentRef: 'c' });
  assert.equal(day.value.allDay, true); assert.ok(day.value.due);
  const none = await run(reminders, 'create', { title: 'Someday', consentRef: 'c' });
  assert.equal(none.value.due, undefined, 'no due date stays no due date'); assert.equal(none.value.list, 'Home', 'default list');
});
test('B3 behave reminders-create-fails: nothing made, error class error', async () => {
  const { reminders } = rig('reminders-create-fails'); await run(reminders, 'requestAccess');
  const r = await run(reminders, 'create', { ...CARD, consentRef: 'c' });
  assert.deepEqual([r.ok, r.code, r.cls], [false, 'save-failed', 'error']); assert.deepEqual(reminders.made(), []);
});
test('B3 behave reminders-readback-missing: created, but the read-back does not find it', async () => {
  const { reminders } = rig('reminders-readback-missing'); await run(reminders, 'requestAccess');
  const made = await run(reminders, 'create', { ...CARD, consentRef: 'c' });
  const st = await run(reminders, 'createdStatus', { reminderIds: [made.value.reminderId] });
  assert.deepEqual([st.value.items[0].ours, st.value.items[0].exists], [true, false]);
});
test('B3 permission denied: create and createdStatus refuse', async () => {
  const { reminders } = rig('reminders-denied');
  assert.equal((await run(reminders, 'create', { ...CARD, consentRef: 'c' })).cls, 'denied'); assert.equal((await run(reminders, 'createdStatus', { reminderIds: ['x'] })).cls, 'denied');
});

/* ── B3: the consent ledger ── */
test('B3 consent: capabilityFor and the per-use capability', () => {
  assert.equal(capabilityFor('reminders', 'create'), 'reminders-create', 'old: reminders had no governed create (refused as no governed operation)');
  assert.equal(capabilityFor('reminders', 'createdStatus'), null, 'createdStatus needs no consent beyond macOS permission');
  assert.equal(capabilityFor('reminders', 'read'), 'reminders-read'); assert.equal(capabilityFor('reminders', 'lists'), null);
  assert.match(capabilityFor('reminders', 'delete').refuse, /no governed operation delete/, 'nothing deletes or edits');
  assert.equal(CONSENT_CAPABILITIES['reminders-create'].kind, 'per-use');
});
test('B3 reminderBinding binds title, listId, due and allDay (and ignores anything else)', () => {
  const b = reminderBinding(CARD);
  assert.equal(b, reminderBinding({ ...CARD, extra: 'x', consentRef: 'c', list: 'Home' }));
  for (const k of [{ title: 'Other' }, { listId: 'list-home' }, { due: '2026-11-06T16:00:00.000Z' }, { allDay: true }]) assert.notEqual(b, reminderBinding({ ...CARD, ...k }), JSON.stringify(k));
});
test('B3 consent: a grant needs a bind; a matching call is allowed once; a changed card is refused', () => {
  const l = ledger();
  assert.match(l.grant('reminders-create').error, /confirmed review card/, 'no grant without a bind');
  assert.match(l.grant('reminders-create', { bind: {} }).error, /confirmed review card/);
  const g = l.grant('reminders-create', { bind: CARD }); assert.equal(g.ok, true);
  for (const k of [{ title: 'Call the florist' }, { due: '2026-11-07T15:00:00.000Z' }, { listId: 'list-home' }, { allDay: true }]) {
    const r = l.authorize('reminders', 'create', { ...CARD, ...k }, g.consentRef, {});
    assert.equal(r.ok, false, JSON.stringify(k)); assert.equal(r.code, 'consent'); assert.equal(r.error, 'The reminder differs from the card you confirmed; nothing was made.', 'old fault to avoid: a grant for one reminder making another');
  }
  const ok = l.authorize('reminders', 'create', { ...CARD }, g.consentRef, {}); assert.equal(ok.ok, true, 'the exact card is allowed');
  ok.consume();
  assert.equal(l.authorize('reminders', 'create', { ...CARD }, g.consentRef, {}).ok, false, 'a grant is single use');
});
test('B3 consent: no grant, no create; createdStatus needs none', () => {
  const l = ledger();
  assert.equal(l.authorize('reminders', 'create', { ...CARD }, null, {}).ok, false);
  assert.equal(l.authorize('reminders', 'createdStatus', { reminderIds: ['a'] }, null, {}).ok, true);
});
