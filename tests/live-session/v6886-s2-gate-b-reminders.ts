// v6.8.8.6 session 2, Gate B3 — "remind me to …": one reminder, exactly as Ty confirmed it. The production dispatcher, the
// real launcher routes with the consent ledger and the LocAI Senses fixture twin (as tai-senses.ts does), the production
// host rule, and A5's one-claim launcher guard. Nothing here touches the owner's Reminders; the Mac is checked by the probe kit.
// Fixed clock: every date below is relative to NOW (2026-11-04 10:00 local), never to the day the test runs.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { mkdtempSync } from 'node:fs';
import { createActivityStore } from '../../scripts/tai-store/activity.mjs';
import { installCapabilityPhase2 } from '../../src/utils/tai/capabilities/phase2';
import { resetVerificationForTests } from '../../src/utils/tai/capabilities/verify';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { setNativeTransportForTests, nativeInvoke, nativeConsentGrant, nativeCapabilities } from '../../src/utils/tai/nativeClient';
import { dispatchCapability, setDispatchInputsForTests, resetDispatcherForTests, registerCapabilityExecutor, type ApprovalAnswer } from '../../src/utils/tai/capabilities/dispatch';
import { actionStatesFor, resetActionStatesForTests } from '../../src/utils/tai/capabilities/actionState';
import { resetActionRecordsForTests } from '../../src/utils/tai/capabilities/actionRecords';
import { registerActionClaimTransport, type ActionClaim, type ClaimReading, type ClaimTransport } from '../../src/utils/tai/capabilities/actionClaims';
import { resetPendingActivityForTests } from '../../src/utils/tai/capabilities/pendingActivity';
import { DECLARED_CAPABILITIES } from '../../src/utils/tai/capabilities/declared';
import { postcheckArgs } from '../../src/utils/tai/capabilities/verify';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { loadShortcutPrefs, resetShortcutPrefsForTests } from '../../src/utils/tai/shortcutPrefs';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { approvalSummary } from '../../src/utils/tai/origin/approvalSummary';
import { REMINDER_REVIEW_TOOL, draftReminder, previewReminder, proposeReminder, reminderCreateRequest, reminderFromActionItem, reminderReview, withReminderRequests, type ReminderPreview } from '../../src/utils/tai/senses/reminderCreate';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never };
const NOW = new Date(2026, 10, 4, 10, 0);
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m);
const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
const inputs = (reminders = true): ResolverInputs => ({ asOf: Date.now(), native: { apps: { senses: { state: 'ready', modules: reminders ? [mod('reminders', { operations: ['requestAccess', 'lists', 'read', 'create', 'createdStatus'], permission: { reminders: 'granted' } })] : [mod('imageSource', { operations: ['look'] })] } } } as never,
  consent: { capabilities: [] as never[] }, shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: {}, navigator: true });
const activity = createActivityStore({ dir: mkdtempSync(join(tmpdir(), 'locai-remcreate-act-')) });
let phase2Off: (() => void) | null = null;
/** The production phase 2 (Activity Ledger, duplicate guard, verification) over a real store in a temp folder. */
const fresh = (reminders = true) => { phase2Off?.(); registerActionClaimTransport(null); resetDispatcherForTests(); resetVerificationForTests();
  phase2Off = installCapabilityPhase2({ append: async e => activity.append(e), event: async (id, k, d) => activity.event(id, k, d), duplicate: async (c, k, w) => activity.duplicate(c, k, w), remember: async () => null, sleep: async () => {} }); resetShortcutPrefsForTests(); resetActionRecordsForTests(); resetPendingActivityForTests(); resetActionStatesForTests(); setDispatchInputsForTests(() => inputs(reminders)); };

/** The REAL launcher (createTaiServices over a local http server) with the fixture broker, which now serves senses.reminders
 *  (FIXTURE_MODULES.senses lists it): the real consent ledger, the real invoke route, the fixture twin. `behave` is the
 *  fixture broker's --behave list (LOCAI_TAI_NATIVE_FIXTURE_BEHAVE). `log` records each native call by module.op. */
async function realLauncher(behave: string[] = []) {
  const env: Record<string, string> = { LOCAI_TAI_NATIVE_FIXTURE: '1', ...(behave.length ? { LOCAI_TAI_NATIVE_FIXTURE_BEHAVE: behave.join(',') } : {}) };
  const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => env[k], platform: 'linux' });
  const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(url, req, json, res))) json(404, {}); });
  server.keepAliveTimeout = 0; await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
  const port = (server.address() as { port: number }).port;
  const log: string[] = [];
  setNativeTransportForTests(((input: string, init?: RequestInit) => {
    const path = String(input).replace(/^\/launcher/, '');
    if (path === '/tai/native/invoke' && init?.body) { const b = JSON.parse(String(init.body)) as { module: string; op: string }; log.push(`${b.module}.${b.op}`); }
    return fetch(`http://127.0.0.1:${port}${path}`, init);
  }) as typeof fetch);
  const ledger = (tai.native as unknown as { consent: { arm(cap: string, o: { minutes: number }): unknown } }).consent;
  return { ledger, log, close: async () => { setNativeTransportForTests(null); await tai.native.shutdown(); await new Promise<void>(r => server.close(() => r())); } };
}

const CARD = previewReminder({ title: 'Call the venue', due: at(5, 15) });
const approveShown = (shown: Array<Record<string, unknown>> = []) => (async (q: { args: Record<string, unknown> }) => { shown.push(q.args); return { approved: true, args: q.args }; }) as never;
const decline = (async (q: { args: Record<string, unknown> }) => ({ approved: false, args: q.args })) as never;
const ctxFor = (turnId: string, extra: Partial<TaiResponderContext> = {}): TaiResponderContext => ({ turnIndex: 1, origin: 'typed', currentTurnId: turnId, sessionId: 's1', ...extra } as TaiResponderContext);
const brain = { respond: async (t: string) => `brain: ${t}` } as unknown as TaiResponder;
const turns = { n: 0 }; const nextTurn = () => `rt-${++turns.n}`;

/* ── pure: the words become an exact draft, or an honest question ── */
await provesAsync({ ...C, id: 'v6886.s2b.reminder_phrases_recognised_changes_not', evidence: 'production-behavior', sourceRef: 'reminderCreate.reminderCreateRequest' }, async () => {
  for (const t of ['Remind me to call the venue tomorrow at 3 PM', 'remind me to buy strings', 'Add a reminder to call mom', 'Please set a reminder to stretch', 'create a new reminder: remind me to pay rent']) assert.ok(reminderCreateRequest(t), t);
  for (const t of ['What reminders do I have?', "What's overdue?", 'Mark the domain reminder as done', 'Delete the reminder about the NAS', 'cancel my reminder to call Sam', 'Add an event tomorrow at 3 PM']) assert.equal(reminderCreateRequest(t), false, `OLD: nothing recognised a create (it fell to the model); now only a create is: ${t}`);
});

await provesAsync({ ...C, id: 'v6886.s2b.draft_is_exact_or_asks', evidence: 'production-behavior', sourceRef: 'reminderCreate.draftReminder (title, day, time, passed, ambiguous)' }, async () => {
  const d = draftReminder('Remind me to call the venue tomorrow at 3 PM', NOW);
  assert.ok(d.kind === 'draft'); if (d.kind !== 'draft') return;
  assert.equal(d.title, 'Call the venue', 'the time words end the title'); assert.equal(d.due!.getTime(), at(5, 15).getTime()); assert.equal(d.allDay, false); assert.equal(d.listName, null);
  const day = draftReminder('Remind me to buy strings on Friday', NOW);
  assert.ok(day.kind === 'draft' && day.allDay === true && day.due!.getTime() === at(6, 0).getTime(), 'a day with no time is an all-day reminder, not an invented hour');
  const time = draftReminder('Remind me to stretch at 4 pm', NOW);
  assert.ok(time.kind === 'draft' && time.due!.getTime() === at(4, 16).getTime() && !time.allDay, 'a time with no day is today');
  const none = draftReminder('Remind me to file taxes', NOW); assert.ok(none.kind === 'draft' && none.due === null, 'no day and no time: no due date, never a guessed one');
  const list = draftReminder('Remind me to water the plants on my Home list', NOW); assert.ok(list.kind === 'draft' && list.listName === 'Home' && list.title === 'Water the plants', 'the list name is not part of the title');
  const quoted = draftReminder('Remind me to "Send invoice" tomorrow', NOW); assert.ok(quoted.kind === 'draft' && quoted.title === 'Send invoice');
  const noTitle = draftReminder('Remind me to', NOW); assert.equal(noTitle.kind, 'unclear'); if (noTitle.kind === 'unclear') { assert.ok(noTitle.missing.includes('what the reminder should say')); assert.match(noTitle.sentence, /didn’t make a reminder yet/); }
  const amb = draftReminder('Remind me to pay rent at 3', NOW); assert.equal(amb.kind, 'unclear', 'OLD: an unmarked 3 would be guessed; now asked'); if (amb.kind === 'unclear') assert.ok(amb.missing.includes('whether the time is AM or PM'));
  const passedTime = draftReminder('Remind me to stretch at 9 am', NOW); assert.equal(passedTime.kind, 'unclear'); if (passedTime.kind === 'unclear') assert.match(passedTime.sentence, /already passed/);
  const passedDay = draftReminder('Remind me to call Sam on November 3, 2026', NOW); assert.equal(passedDay.kind, 'unclear'); if (passedDay.kind === 'unclear') assert.match(passedDay.sentence, /already passed/);
});

await provesAsync({ ...C, id: 'v6886.s2b.preview_validates_and_describes', evidence: 'production-behavior', sourceRef: 'reminderCreate.previewReminder' }, async () => {
  const p = previewReminder({ title: '  Call  ', due: at(5, 15) }); assert.equal(p.title, 'Call'); assert.equal(p.due, at(5, 15).toISOString()); assert.equal(p.listId, ''); assert.equal(p.list, 'your default list'); assert.match(p.summary, /^Call · due .*3:00 PM · your default list$/);
  assert.equal(previewReminder({ title: 'x', due: null, allDay: true }).allDay, false, 'allDay without a due date is not all-day');
  assert.equal(previewReminder({ title: 'x', due: null }).summary, 'x · no due date · your default list');
  assert.throws(() => previewReminder({ title: ' ', due: null }), /needs a title/); assert.throws(() => previewReminder({ title: 'x'.repeat(201), due: null }), /up to 200/); assert.throws(() => previewReminder({ title: 'x', due: 'not a date' }), /not a date/);
});

await provesAsync({ ...C, id: 'v6886.s2b.minutes_action_item_unresolved_when_has_no_due_and_says_so', evidence: 'production-behavior', sourceRef: 'reminderCreate.reminderFromActionItem (B4)' }, async () => {
  const a = reminderFromActionItem({ what: 'Send the draft.', when: undefined }, NOW); assert.deepEqual([a.preview.title, a.preview.due, a.unresolved, a.preview.said], ['Send the draft', null, null, undefined]);
  const day = reminderFromActionItem({ what: 'Send the draft', when: 'Friday' }, NOW); assert.deepEqual([day.preview.due, day.preview.allDay, day.unresolved], [at(6, 0).toISOString(), true, null]);
  const t = reminderFromActionItem({ what: 'Send the draft', when: 'tomorrow at 3 PM' }, NOW); assert.deepEqual([t.preview.due, t.preview.allDay], [at(5, 15).toISOString(), false]);
  for (const when of ['next week', 'by 3', 'sometime']) { const u = reminderFromActionItem({ what: 'Send the draft', when }, NOW); assert.equal(u.preview.due, null, `OLD risk: "${when}" guessed into a date; now no due date`); assert.equal(u.unresolved, when); assert.equal(u.preview.said, when, 'the words as said travel on the card'); }
  const sum = approvalSummary({ id: 'sense.reminders.create', title: 'Make a reminder' }, { title: 'Send the draft', listId: '', list: 'your default list', due: '', allDay: false, said: 'next week' });
  assert.deepEqual(sum.fields.map(f => f.label), ['Reminder', 'Due', 'List', 'Said in the meeting']); assert.equal(sum.fields[1].value, 'No due date'); assert.match(sum.fields[3].value, /^next week/);
});

/* ── the capability declarations, the card text and the read-back args ── */
await provesAsync({ ...C, id: 'v6886.s2b.declared_capabilities_and_card_text', evidence: 'production-behavior', sourceRef: 'declared.ts sense.reminders.create / created-status; verify.postcheckArgs; approvalSummary reminders branch' }, async () => {
  const create = DECLARED_CAPABILITIES.find(c => c.id === 'sense.reminders.create')!, status = DECLARED_CAPABILITIES.find(c => c.id === 'sense.reminders.created-status')!;
  assert.ok(create && status, 'OLD: neither capability was declared, so Reminders could only be read');
  assert.equal(create.effect, 'create'); assert.equal(create.defaultChoice, 'ask'); assert.equal(create.modelCallable, false, 'the model cannot call it: only the host rule and the minutes button');
  assert.equal(create.consentFrom.kind, 'card'); assert.deepEqual(create.duplicateKey?.fields, ['title', 'due']);
  assert.equal(create.verification?.postcheck.capabilityId, 'sense.reminders.created-status', 'read back by id through the read-only capability');
  assert.equal(status.effect, 'read'); assert.equal(status.modelCallable, false);
  assert.deepEqual(postcheckArgs(create, {}, { reminderId: 'r-9' }), { reminderIds: ['r-9'] }, 'the read-back asks for the id that was made');
  assert.deepEqual(postcheckArgs(create, {}, {}), { reminderIds: [''] }, 'no id in the evidence asks for nothing real');
  const s = approvalSummary({ id: 'sense.reminders.create', title: 'Make a reminder' }, { title: 'Call the venue', listId: 'list-travel', list: 'Travel', due: at(5, 15).toISOString(), allDay: false });
  assert.deepEqual(s.fields.map(f => [f.label, f.value]).filter(([l]) => l !== 'Due'), [['Reminder', 'Call the venue'], ['List', 'Travel']]); assert.match(s.fields[1].value, /3:00/); assert.match(s.text, /^Make the reminder “Call the venue”: due /);
  assert.equal(approvalSummary({ id: 'sense.reminders.create', title: 'x' }, { title: 'A', listId: '', due: '', allDay: false }).fields[2].value, 'Your default list');
  assert.match(approvalSummary({ id: 'sense.reminders.create', title: 'x' }, { title: 'A', listId: 'list-x', due: '', allDay: false }).fields[2].value, /The list you named/);
});

/* ── the review: a changed card is a decline ── */
await provesAsync({ ...C, id: 'v6886.s2b.review_changed_card_is_a_decline', evidence: 'production-callsite', sourceRef: 'reminderCreate.reminderReview (same fields or declined)' }, async () => {
  const args = { title: 'Call the venue', listId: '', list: 'your default list', due: '', allDay: false };
  const run = (answer: unknown) => reminderReview(CARD, undefined, (async (q: { name: string }) => { assert.equal(q.name, REMINDER_REVIEW_TOOL); return answer; }) as never)(null, args);
  assert.deepEqual(await run({ approved: true, args: { ...args } }), { approved: true, by: 'owner (reminder review)' });
  const edited = await run({ approved: true, args: { ...args, title: 'Call the florist' } }); assert.equal(edited.approved, false, 'OLD risk: an edited card was approved as shown; now it is a decline'); assert.equal(edited.by, 'owner (changed the review)');
  assert.equal((await run({ approved: true, args: { ...args, extra: 1 } })).approved, false, 'an added field is a change'); assert.equal((await run({ approved: true })).approved, false, 'an approval carrying no fields is not an approval of these');
  assert.deepEqual(await run({ approved: false }), { approved: false, by: 'owner (reminder review)' });
});

/* ── the end-to-end path: real dispatcher, real launcher and consent ledger, fixture twin ── */
const L = await realLauncher();
try {
  await nativeInvoke('senses', 'reminders', 'requestAccess', {}); L.ledger.arm('reminders-read', { minutes: 10 }); L.log.length = 0;
  const readAll = async () => JSON.stringify((await nativeInvoke<{ items?: unknown[] } & Record<string, unknown>>('senses', 'reminders', 'read', { scope: 'all', limit: 100 })).result);

  fresh();
  await provesAsync({ ...C, id: 'v6886.s2b.approved_review_grants_creates_and_reads_back_by_id', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'proposeReminder → dispatchCapability(sense.reminders.create) → nativeConsentGrant(reminders-create) → senses.reminders.create → sense.reminders.created-status' }, async () => {
    const shown: Array<Record<string, unknown>> = [];
    const out = await proposeReminder(CARD, { turnId: 't-e2e-1', sessionId: 's1' }, { review: approveShown(shown), verifyWaitMs: 4000 });
    assert.equal(shown.length, 1, 'exactly one review'); assert.equal(shown[0].title, 'Call the venue'); assert.equal(shown[0].due, at(5, 15).toISOString());
    assert.equal(out.kind, 'made', `OLD: Reminders could not be written at all; now ${out.sentence}`);
    if (out.kind !== 'made') return;
    assert.equal(out.checked, 'verified', 'read back by its id through created-status'); assert.match(out.reminder.reminderId, /^fixture-reminder-/); assert.equal(out.reminder.list, 'Home', 'default list');
    assert.match(out.sentence, /^Made “Call the venue” in Home, due .*3:00 PM\. I read it back: it’s in Reminders\.$/);
    assert.ok((await readAll()).includes('Call the venue'), 'it is really in the twin\'s Reminders');
    assert.deepEqual(L.log.filter(x => x !== 'reminders.read'), ['reminders.create', 'reminders.createdStatus'], 'one create (behind a grant), then the read back by id; nothing else was touched');
    assert.equal(actionStatesFor('t-e2e-1').find(a => a.capabilityId === 'sense.reminders.create')?.state, 'verified');
  });

  fresh();
  await provesAsync({ ...C, id: 'v6886.s2b.declined_review_writes_nothing_and_says_so', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'proposeReminder declined → no grant, no create' }, async () => {
    const before = await readAll(), callsBefore = L.log.filter(x => x !== 'reminders.read').length;
    const out = await proposeReminder(previewReminder({ title: 'Declined thing', due: at(6, 9) }), { turnId: 't-e2e-2' }, { review: decline });
    assert.deepEqual([out.kind, out.kind === 'not-made' && out.why], ['not-made', 'declined']); assert.match(out.sentence, /didn’t make “Declined thing”/);
    assert.equal(await readAll(), before, 'nothing was written'); assert.equal(L.log.filter(x => x !== 'reminders.read').length, callsBefore, 'a declined card reached no native call at all');
    assert.ok(!(await readAll()).includes('Declined thing'));
  });

  fresh();
  await provesAsync({ ...C, id: 'v6886.s2b.a_grant_for_one_card_cannot_make_another_reminder', evidence: 'production-behavior', sourceRef: 'consent.authorize reminders-create binding (launcher route)' }, async () => {
    const g = await nativeConsentGrant('reminders-create', { bind: { title: 'Call the venue', listId: '', due: '', allDay: false } });
    await assert.rejects(nativeInvoke('senses', 'reminders', 'create', { title: 'Something else', listId: '', due: '', allDay: false }, { consentRef: g.consentRef }), /differs from the card you confirmed; nothing was made/, 'OLD: no such binding existed; now another title is refused at the launcher');
    await assert.rejects(nativeInvoke('senses', 'reminders', 'create', { title: 'Call the venue', listId: '', due: '', allDay: false }), /go-ahead each time|confirm/i, 'no grant, no reminder');
    await assert.rejects(nativeConsentGrant('reminders-create'), /confirmed review card/, 'no grant without a bound card');
    assert.ok(!(await readAll()).includes('Something else'));
  });

  fresh();
  await provesAsync({ ...C, id: 'v6886.s2b.end_to_end_through_the_host_rule', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'withReminderRequests → proposeReminder → dispatcher → launcher; the list Ty named is resolved by name' }, async () => {
    const shown: Array<Record<string, unknown>> = [];
    const r = withReminderRequests(brain, { now: () => NOW, review: approveShown(shown), verifyWaitMs: 4000 });
    let said = ''; const reply = await r.respond('Add a reminder to book the hotel on November 6 at 9 AM on my Travel list', ctxFor('t-e2e-4', { onText: t => { said += t; } }));
    assert.equal(shown.length, 1); assert.equal(shown[0].list, 'Travel'); assert.equal(shown[0].listId, 'list-travel', 'the name Ty said resolved to the list id by Reminders itself'); assert.equal(shown[0].title, 'Book the hotel');
    assert.match(reply, /^Made “Book the hotel” in Travel, due .*9:00 AM\. I read it back/); assert.equal(said, reply);
    assert.ok((await readAll()).includes('Book the hotel'));
    // A plain question is not a create: it goes to the brain and shows no card.
    shown.length = 0; assert.equal(await r.respond('What reminders do I have?', ctxFor('t-e2e-5')), 'brain: What reminders do I have?'); assert.equal(shown.length, 0);
  });

  fresh();
  await provesAsync({ ...C, id: 'v6886.s2b.unknown_list_says_so_and_makes_nothing', evidence: 'production-behavior', sourceRef: 'withReminderRequests listNamed → "couldn\'t find a Reminders list"' }, async () => {
    let reviews = 0; const before = await readAll();
    const r = withReminderRequests(brain, { now: () => NOW, review: (async (q: { args: unknown }) => { reviews++; return { approved: true, args: q.args }; }) as never });
    const reply = await r.respond('Remind me to call Sam tomorrow at 3 PM on my Garage list', ctxFor('t-e2e-6'));
    assert.match(reply, /couldn’t find a Reminders list called “Garage”/); assert.match(reply, /Nothing|didn’t make a reminder/); assert.equal(reviews, 0, 'no card was shown for a list that does not exist'); assert.equal(await readAll(), before);
    const unclear = await withReminderRequests(brain, { now: () => NOW }).respond('Remind me to pay rent at 3', ctxFor('t-e2e-7')); assert.match(unclear, /AM or PM/);
  });

  fresh();
  await provesAsync({ ...C, id: 'v6886.s2b.same_reminder_twice_is_a_duplicate', evidence: 'production-behavior', sourceRef: 'declared duplicateKey title+due → dispatch duplicate guard → proposeReminder duplicate' }, async () => {
    const card = previewReminder({ title: 'Once only', due: at(8, 11) }); const before = (await readAll()).split('Once only').length;
    const a = await proposeReminder(card, { turnId: 't-dup-1' }, { review: approveShown(), verifyWaitMs: 3000 }); assert.equal(a.kind, 'made');
    const b = await proposeReminder(card, { turnId: 't-dup-2' }, { review: approveShown(), verifyWaitMs: 3000 });
    assert.deepEqual([b.kind, b.kind === 'not-made' && b.why], ['not-made', 'duplicate'], 'OLD: a second ask made a second reminder'); assert.match(b.sentence, /didn’t make it again/);
    assert.equal((await readAll()).split('Once only').length, before + 1, 'made once');
  });

  fresh();
  await provesAsync({ ...C, id: 'v6886.s2b.nothing_is_claimed_when_reminders_is_not_ready', evidence: 'production-behavior', sourceRef: 'dispatch readiness → refused → proposeReminder not-made (refused)' }, async () => {
    fresh(false);
    const out = await proposeReminder(previewReminder({ title: 'Not ready', due: null }), { turnId: 't-ref-1' }, { review: approveShown() });
    assert.deepEqual([out.kind, out.kind === 'not-made' && out.why], ['not-made', 'refused']); assert.match(out.sentence, /^I didn’t make “Not ready”:/); assert.ok(!(await readAll()).includes('Not ready'));
  });
} finally { await L.close(); }

/* ── the failure sentences (the twin's behave switches, through the same real launcher) ── */
for (const [behave, id, check] of [
  ['reminders-create-fails', 'v6886.s2b.a_failed_save_says_failed_and_not_made', (o: { kind: string; why?: string; sentence: string }) => { assert.deepEqual([o.kind, o.why], ['not-made', 'failed']); assert.match(o.sentence, /^Making “Fail me reminders-create-fails” failed:/); assert.doesNotMatch(o.sentence, /^Made/); }],
  ['reminders-readback-missing', 'v6886.s2b.a_reminder_the_read_back_cannot_find_is_never_called_verified', (o: { kind: string; checked?: string; sentence: string }) => { assert.equal(o.kind, 'made'); assert.notEqual(o.checked, 'verified', 'OLD: created:true was reported as verified; now the read-back must find it (the Activity entry is not wired in this test, so the sentence is not-yet here; not-found has its own case with deps.entry)'); assert.doesNotMatch(o.sentence, /I read it back: it’s in Reminders/); assert.match(o.sentence, /^Made “Fail me reminders-readback-missing”/); assert.equal(actionStatesFor('t-reminders-readback-missing').find(a => a.capabilityId === 'sense.reminders.create')?.state, 'unknown', 'the action ends unknown (not verified, not failed)'); }],
] as const) {
  const R = await realLauncher([behave]);
  try {
    await nativeInvoke('senses', 'reminders', 'requestAccess', {}); fresh();
    await provesAsync({ ...C, id, evidence: ['production-callsite', 'production-behavior'], sourceRef: `proposeReminder with the twin behaving ${behave}` }, async () => {
      const out = await proposeReminder(previewReminder({ title: `Fail me ${behave}`, due: at(9, 10) }), { turnId: `t-${behave}` }, { review: approveShown(), verifyWaitMs: 5000 });
      (check as (o: never) => void)(out as never);
    });
  } finally { await R.close(); }
}

/* ── the outcomes that need no launcher: the executors stand in (a recorded write) ── */
const writes: Array<Record<string, unknown>> = [];
let readBack: 'found' | 'missing' | 'slow' = 'found';
const reg = (created = true, throws = false) => {
  writes.length = 0;
  registerCapabilityExecutor('sense.reminders.create', async (args) => { if (throws) throw new Error('Reminders refused it.'); writes.push({ ...args }); return { value: { created, reminderId: 'r-1', title: String(args.title), list: 'Home', listId: '', due: String(args.due || '') || undefined, allDay: args.allDay === true }, evidence: { created, reminderId: 'r-1', savedDue: String(args.due || ''), savedTitle: String(args.title) } }; });
  registerCapabilityExecutor('sense.reminders.created-status', async (args) => {
    if (readBack === 'slow') await new Promise(r => setTimeout(r, 120));
    const found = readBack === 'missing' ? [] : [{ reminderId: String((args.reminderIds as string[])[0]), title: 'Slow check', due: '' }];
    return { value: { items: found.map(f => ({ ...f, ours: true, exists: true })) }, evidence: { items: found, count: found.length } };
  });
};
const run = (title: string, extra: Record<string, unknown> = {}, deps: Record<string, unknown> = {}) => proposeReminder(previewReminder({ title, due: at(10, 9) }), { turnId: nextTurn(), ...extra }, { review: approveShown(), verifyWaitMs: 2000, ...deps });

fresh(); reg(); readBack = 'found';
await provesAsync({ ...C, id: 'v6886.s2b.no_answer_is_not_a_decline_and_writes_nothing', evidence: 'production-behavior', sourceRef: 'reminderReview timeout → by "no answer" → proposeReminder no-answer' }, async () => {
  // The review's own five-minute timeout cannot be waited for: the timeout signal is made to have already fired.
  const real = AbortSignal.timeout; (AbortSignal as { timeout: (ms: number) => AbortSignal }).timeout = () => AbortSignal.abort();
  let silent;
  try { silent = await proposeReminder(previewReminder({ title: 'Silent', due: null }), { turnId: nextTurn() }, { review: (async () => ({ approved: false })) as never }); } finally { (AbortSignal as { timeout: typeof real }).timeout = real; }
  assert.deepEqual([silent.kind, silent.kind === 'not-made' && silent.why], ['not-made', 'no-answer'], 'OLD risk: silence read as a decline or as consent; now its own outcome'); assert.match(silent.sentence, /no one approved “Silent” in time/);
  assert.equal(writes.length, 0, 'nothing was written');
  const declined = await run('Declined', {}, { review: decline }); assert.equal(declined.kind === 'not-made' && declined.why, 'declined'); assert.equal(writes.length, 0);
});

fresh(); reg(false);
await provesAsync({ ...C, id: 'v6886.s2b.created_false_is_unconfirmed_not_made', evidence: 'production-behavior', sourceRef: 'proposeReminder: result.created !== true → unconfirmed' }, async () => {
  const o = await run('Maybe'); assert.deepEqual([o.kind, o.kind === 'not-made' && o.why], ['not-made', 'unconfirmed']); assert.match(o.sentence, /didn’t confirm that “Maybe” was made\. I can’t say it’s there/);
});

fresh(); reg(true, true);
await provesAsync({ ...C, id: 'v6886.s2b.a_throwing_executor_is_failed_never_made', evidence: 'production-behavior', sourceRef: 'dispatch failed → proposeReminder failed' }, async () => {
  const o = await run('Throws'); assert.deepEqual([o.kind, o.kind === 'not-made' && o.why], ['not-made', 'failed']); assert.match(o.sentence, /failed: .*Reminders refused it/);
});

fresh(); reg(); readBack = 'missing';
await provesAsync({ ...C, id: 'v6886.s2b.read_back_that_finds_nothing_is_never_verified', evidence: 'production-behavior', sourceRef: 'verify postcheck (created-status items[]) finds nothing → unverified → action state unknown' }, async () => {
  const turnId = nextTurn(); const o = await run('Gone', { turnId }, { verifyWaitMs: 6000 });
  assert.equal(o.kind, 'made'); assert.notEqual(o.kind === 'made' && o.checked, 'verified', 'OLD risk: created:true alone was enough to say it was there'); assert.doesNotMatch(o.sentence, /I read it back: it’s in Reminders/);
  assert.equal(actionStatesFor(turnId).find(a => a.capabilityId === 'sense.reminders.create')?.state, 'unknown');
});

fresh(); reg(); readBack = 'missing';
await provesAsync({ ...C, id: 'v6886.s2b.read_back_not_found_is_said_and_never_verified', evidence: 'production-behavior', sourceRef: 'proposeReminder deps.entry: unverified "Not found…" → checked not-found, other reasons → not-yet, verified → verified' }, async () => {
  const entryOf = (e: { outcome?: string; outcomeReason?: string } | null) => ({ entry: async () => e as never });
  const nf = await run('Not found one', {}, { verifyWaitMs: 6000, ...entryOf({ outcome: 'unverified', outcomeReason: 'Not found when read back by id.' }) });
  assert.ok(nf.kind === 'made' && nf.checked === 'not-found', `OLD: not-found was unreachable; got ${JSON.stringify(nf)}`);
  assert.match(nf.sentence, /But when I read it back I couldn’t find it; please look\. It’s in TIA Activity\.$/); assert.doesNotMatch(nf.sentence, /I read it back: it’s in Reminders/);
  const other = await run('Other reason', {}, { verifyWaitMs: 6000, ...entryOf({ outcome: 'unverified', outcomeReason: 'The check could not run.' }) });
  assert.ok(other.kind === 'made' && other.checked === 'not-yet', 'an unverified entry whose reason is not "Not found" is not-yet, never a claim it is missing'); assert.match(other.sentence, /haven’t read it back yet/);
  const none = await run('No entry', {}, { verifyWaitMs: 6000, ...entryOf(null) });
  assert.ok(none.kind === 'made' && none.checked === 'not-yet', 'no entry to read is not-yet');
  const ok = await run('Entry verified', {}, { verifyWaitMs: 6000, ...entryOf({ outcome: 'verified' }) });
  assert.ok(ok.kind === 'made' && ok.checked === 'verified', 'a verified entry says verified'); assert.match(ok.sentence, /I read it back: it’s in Reminders\.$/);
});

fresh(); reg(); readBack = 'slow';
await provesAsync({ ...C, id: 'v6886.s2b.slow_read_back_says_not_yet_never_verified', evidence: 'production-behavior', sourceRef: 'proposeReminder verifyWaitMs elapsed → checked not-yet' }, async () => {
  const o = await run('Slow check', {}, { verifyWaitMs: 5 }); assert.ok(o.kind === 'made' && o.checked === 'not-yet', `got ${JSON.stringify(o)}`); assert.match(o.sentence, /haven’t read it back yet/); assert.doesNotMatch(o.sentence, /it’s in Reminders\.$/);
  await new Promise(r => setTimeout(r, 400));
});

/* ── A5: the launcher claim is taken for this capability ── */
function fakeLauncher() {
  const table = new Map<string, ActionClaim & { boot: string }>();
  const view = (c: ActionClaim & { boot: string }): ActionClaim => ({ ...c, reading: (c.outcome ?? 'in-progress') as ClaimReading });
  const t: ClaimTransport = {
    async claim(c) { const prior = table.get(c.actionId); if (prior) return { ok: false, existing: view(prior) }; const rec = { actionId: c.actionId, capabilityId: c.capabilityId, title: c.title, paramsDigest: c.paramsDigest, claimedAt: 1_700_000_000_000, outcome: null, outcomeAt: null, detail: null, reading: 'in-progress' as ClaimReading, boot: 'b1' } as ActionClaim & { boot: string }; table.set(c.actionId, rec); const made = view(rec); return { ok: true, ['claim']: made } as never; },
    async finish(id, outcome, detail) { const c = table.get(id); if (!c || c.outcome) return !!c; c.outcome = outcome; c.outcomeAt = 1_700_000_001_000; c.detail = detail; return true; },
    async read(id) { const c = table.get(id); return c ? view(c) : null; },
  };
  return { t, table };
}
fresh(); reg(); readBack = 'found';
await provesAsync({ ...C, id: 'v6886.s2b.reminder_create_takes_the_launcher_claim_once', evidence: 'production-behavior', sourceRef: 'dispatch.ts claim before beginAction (A5) for sense.reminders.create (effect create)' }, async () => {
  const F = fakeLauncher(); registerActionClaimTransport(F.t);
  const approve = async (): Promise<ApprovalAnswer> => ({ approved: true, by: 'owner (card)' });
  const args = { title: 'Claimed', listId: '', list: 'your default list', due: '', allDay: false };
  const a = await dispatchCapability({ id: 'sense.reminders.create', args, requestedBy: 'owner-intent', approve, actionId: 'rem-claim-1' });
  assert.equal(a.status, 'ran'); assert.equal(F.table.get('rem-claim-1')?.capabilityId, 'sense.reminders.create', 'OLD: a reminder create took no claim (the capability did not exist); now the launcher holds one'); assert.equal(writes.length, 1);
  await new Promise(r => setTimeout(r, 10)); assert.equal(F.table.get('rem-claim-1')!.outcome, 'completed');
  resetActionRecordsForTests();   // a second window with no browser record
  const b = await dispatchCapability({ id: 'sense.reminders.create', args, requestedBy: 'owner-intent', approve, actionId: 'rem-claim-1' });
  assert.equal(b.status, 'duplicate'); assert.equal(writes.length, 1, 'the second window did not write a second reminder'); registerActionClaimTransport(null);
});

/* ── B2 through the real launcher and the fixture broker: show and cancel are served, version 2 ── */
await provesAsync({ ...C, id: 'v6886.s2b.notify_show_and_cancel_through_the_launcher', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'launcher /tai/native/invoke → fixture broker notify twin (show, cancel); manifest version 2' }, async () => {
  const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => ({ LOCAI_TAI_NATIVE_FIXTURE: '1' } as Record<string, string>)[k], platform: 'linux' });
  const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(url, req, json, res))) json(404, {}); });
  server.keepAliveTimeout = 0; await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
  const port = (server.address() as { port: number }).port;
  setNativeTransportForTests(((input: string, init?: RequestInit) => fetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch);
  try {
    const shown = (await nativeInvoke<{ shown: boolean; scheduled: boolean }>('senses', 'notify', 'show', { id: 'tia-1', body: 'Stand-up soon' })).result;
    assert.deepEqual([shown.shown, shown.scheduled], [true, false], 'OLD: the module had no show (unknown operation)');
    const later = (await nativeInvoke<{ shown: boolean; scheduled: boolean }>('senses', 'notify', 'show', { id: 'tia-2', body: 'Call Sam', at: new Date(Date.now() + 3_600_000).toISOString() })).result;
    assert.deepEqual([later.shown, later.scheduled], [false, true], 'a future time is scheduled, not claimed shown');
    assert.equal((await nativeInvoke<{ cancelled: boolean }>('senses', 'notify', 'cancel', { id: 'tia-2' })).result.cancelled, true);
    await assert.rejects(nativeInvoke('senses', 'notify', 'show', { id: 'bad id', body: 'x' }), /needs an id/);
    await assert.rejects(nativeInvoke('senses', 'notify', 'show', { id: 'ok', body: ' ' }), /needs a line to show/);
    const n = (await nativeCapabilities(true)).apps.senses.modules.find(m => m.id === 'notify')!; assert.deepEqual([n.version, n.operations], ['3', ['status', 'post', 'show', 'cancel', 'pending']], 'v6.8.8.6 s3 Gate N: version 3 with pending (was 2, without)');
  } finally { setNativeTransportForTests(null); await tai.native.shutdown(); await new Promise<void>(r => server.close(() => r())); }
});

finishEvidenceSuite('v6.8.8.6 session 2 Gate B3 — reminders create: draft, review, grant, write, read back · fixtures · $0');
