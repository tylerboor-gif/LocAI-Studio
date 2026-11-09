// v6.8.6.4 Gate 7 — the first readers: Reminders and Mail, READ ONLY. The real consent ledger (temp folder), the LocAI
// Senses twins of RemindersModule.swift / MailModule.swift, and the real host wrapper `withReaders`, joined by a stand-in
// dispatch that does what the launcher does (ledger.authorize → module). Proves: questions are recognised (and changes are
// not); reading off says so and reads nothing; Reminders reads all lists minus the ones left out; Mail reads only the
// account kinds switched on (iCloud first), Gmail is refused until it is in Mail AND switched on, other accounts never;
// a message body is quoted as data and never reaches a model; nothing in the ledger log carries content. Fixture only:
// the owner's Mac is checked by the probe kit (`foundations-c`: reminders-reader, mail-reader). $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createConsentLedger, MAIL_KINDS, capabilityFor } from '../../scripts/tai-native/consent.mjs';
import { createSensesTwins } from '../../scripts/tai-native/fixture-senses.mjs';
import { remindersRequest, mailRequest, withReaders, mailPreview } from '../../src/utils/tai/senses/readers';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6864.readers' } as const;
type Twin = { invoke(c: { op: string; args: Record<string, unknown>; finish(v: unknown): void; fail(code: string, msg: string, cls: string): void }): void };
const BINDING: Record<string, [string, string]> = { 'sense.reminders.read': ['reminders', 'read'], 'sense.mail.read': ['mail', 'list'], 'sense.mail.message': ['mail', 'message'] };

function rig(behave: string[] = []) {
  const ledger = createConsentLedger({ selfRoot: mkdtempSync(join(tmpdir(), 'locai-readers-')), write: false });
  const nine = new Date(); nine.setHours(9, 0, 0, 0);   // a fixed morning, so overdue / due today don't depend on when the test runs
  const twins = createSensesTwins({ behave: new Set(behave), now: () => nine.getTime() }) as unknown as Record<string, Twin>;
  const call = (module: string, op: string, args: Record<string, unknown>) => new Promise<{ ok: boolean; value?: unknown; error?: string; code?: string }>(resolve =>
    twins[module].invoke({ op, args, finish: v => resolve({ ok: true, value: v }), fail: (code, msg) => resolve({ ok: false, error: msg, code }) }));
  const asked: string[] = [];
  // What the launcher does for /tai/native/invoke: the ledger decides and rewrites the args, then the module runs.
  const dispatch = (async (req: { id: string; args?: Record<string, unknown> }) => {
    asked.push(req.id);
    const [module, op] = BINDING[req.id];
    const a = ledger.authorize(module, op, req.args ?? {}, null, {});
    if (!a.ok) return { status: 'refused', reason: a.error };
    a.consume();
    const r = await call(module, op, a.args);
    return r.ok ? { status: 'ran', result: { value: r.value } } : { status: 'failed', reason: r.error };
  }) as never;
  let modelCalls = 0, modelSaw = '';
  const brain: TaiResponder = { async respond(text: string) { modelCalls++; modelSaw += text; return 'model answer'; } } as unknown as TaiResponder;
  const tai = withReaders(brain, { dispatch });
  const ask = async (text: string) => { let shown = ''; const ctx = { turnIndex: 0, onText: (t: string) => { shown += t; } } as TaiResponderContext; const out = await tai.respond(text, ctx); return { out, shown }; };
  return { ledger, twins, call, ask, asked, get modelCalls() { return modelCalls; }, get modelSaw() { return modelSaw; } };
}

await provesAsync({ ...C, id: 'v6864.r.questions_recognised_changes_not', evidence: ['production-behavior'], sourceRef: 'senses/readers.ts remindersRequest / mailRequest' }, async () => {
  assert.deepEqual(remindersRequest("What's on my list?"), { scope: 'all' });
  assert.deepEqual(remindersRequest("What's overdue?"), { scope: 'overdue' });
  assert.deepEqual(remindersRequest('Anything due today?'), { scope: 'today' });
  assert.equal(remindersRequest('Remind me to call Sam tomorrow'), null, 'a create is not a read');
  assert.equal(remindersRequest('Mark the domain reminder as done'), null, 'a change is not a read');
  assert.equal(remindersRequest('What tasks are in the work queue?'), null, 'LocAI work items are not reminders');
  assert.deepEqual(mailRequest('Any new email?'), { op: 'list', mode: 'unread' });
  assert.deepEqual(mailRequest("What's in my inbox?"), { op: 'list', mode: 'recent' });
  assert.deepEqual(mailRequest('Emails from Sam'), { op: 'list', mode: 'search', sender: 'Sam' });
  assert.deepEqual(mailRequest('Any email about the hotel?'), { op: 'list', mode: 'search', subject: 'the hotel' });
  assert.deepEqual(mailRequest('Summarize the email from Sam'), { op: 'summarize', sender: 'Sam' });   // v6.8.6.6 Gate 4c: a local model summarizes
  assert.deepEqual(mailRequest('Read me the email from Sam'), { op: 'preview', sender: 'Sam' });
  assert.equal(mailRequest('Send an email to Sam'), null, 'sending is not a read');
  assert.equal(mailRequest('Reply to the email from Sam'), null);
  assert.deepEqual(mailRequest('Any mail from today?'), { op: 'list', mode: 'recent', range: 'today' }, '"from today" is a date range, not a sender');
  assert.deepEqual([...MAIL_KINDS], ['icloud', 'gmail']);
  assert.equal(capabilityFor('mail', 'accounts'), null, 'account kinds are metadata'); assert.equal(capabilityFor('reminders', 'lists'), null);
  assert.equal(capabilityFor('mail', 'list'), 'mail-read'); assert.equal(capabilityFor('reminders', 'read'), 'reminders-read');
  assert.ok(typeof capabilityFor('mail', 'send') === 'object' && typeof capabilityFor('reminders', 'complete') === 'object', 'no write operation is governable');
});

await provesAsync({ ...C, id: 'v6864.r.reminders_off_then_all_lists_minus_excluded', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'withReaders → ledger.authorize(reminders-read, excludeLists) → RemindersModule twin' }, async () => {
  const r = rig();
  const off = await r.ask("What's on my list?");
  assert.match(off.shown, /can't read your reminders right now: Read your reminders is off/); assert.equal(r.modelCalls, 0, 'no model guesses');
  await r.call('reminders', 'requestAccess', {});
  assert.equal(r.ledger.arm('reminders-read', { standing: true }).ok, true);
  const all = await r.ask("What's on my list?");
  assert.match(all.shown, /You have 5 open reminders/); assert.match(all.shown, /Book the Chicago hotel \(Travel/);
  const overdue = await r.ask("What's overdue?");
  assert.match(overdue.shown, /^1 reminder is overdue: Send the mix notes \(Studio, overdue since/);
  const today = await r.ask('Anything due today?');
  assert.match(today.shown, /2 reminders are due today/); assert.match(today.shown, /Buy strings \(Home, due today\)/);
  // Ty leaves Home out: the ledger applies it whatever the caller asks.
  r.ledger.arm('reminders-read', { standing: true, exclude: ['list-home'] });
  const lessHome = await r.ask("What's on my list?");
  assert.doesNotMatch(lessHome.shown, /Home/); assert.match(lessHome.shown, /You have 2 open reminders/);
  assert.equal(r.modelCalls, 0, 'answered by the host from the read');
  const log = JSON.stringify(r.ledger.log());
  assert.doesNotMatch(log, /Chicago|strings|mix notes/i, 'the ledger keeps counts and codes, never reminder text');
  assert.ok(r.ledger.state().find((x: { id: string }) => x.id === 'reminders-read').exclude.includes('list-home'));
});

await provesAsync({ ...C, id: 'v6864.r.mail_icloud_only_gmail_needs_mail_and_switch', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'withReaders → ledger.authorize(mail-read, accounts) → MailModule twin' }, async () => {
  const r = rig();
  assert.match((await r.ask('Any new email?')).shown, /can't read your mail right now: Read your Mail is off/);
  assert.equal(r.ledger.arm('mail-read', { standing: true, accounts: [] }).error, 'Switch on at least one Mail account (iCloud or Gmail).');
  assert.equal(r.ledger.arm('mail-read', { standing: true, accounts: ['other'] }).error, 'Switch on at least one Mail account (iCloud or Gmail).', 'other accounts cannot be switched on');
  r.ledger.arm('mail-read', { standing: true, accounts: ['icloud'] });
  const unread = await r.ask('Any new email?');
  assert.match(unread.shown, /You have 1 unread message in iCloud\. The newest: unread, from Sam Rivera, “Your mix is ready”/);
  assert.doesNotMatch(unread.shown, /Quarterly|Boss/, 'the Work account is never read');
  const recent = await r.ask("What's in my inbox?");
  assert.match(recent.shown, /Your latest mail in iCloud: .*Hotel confirmation/);
  // Asking for Gmail directly while only iCloud is on is refused by the ledger.
  const direct = r.ledger.authorize('mail', 'list', { accounts: ['gmail'], mode: 'recent' }, null, {});
  assert.equal(direct.ok, false); assert.match(direct.error, /not one you switched on/);
  // Gmail switched on but not in the Mail app: nothing to read there (the twin has no Gmail account yet).
  r.ledger.arm('mail-read', { standing: true, accounts: ['icloud', 'gmail'] });
  assert.doesNotMatch((await r.ask("What's in my inbox?")).shown, /Gmail:|Security alert/);
  // Ty adds Gmail to the Mail app (no LocAI update): it is listed by `accounts` and read once switched on.
  const r2 = rig(['mail-gmail']);
  const accts = (await r2.call('mail', 'accounts', {})).value as { accounts: Array<{ kind: string; supported: boolean }> };
  assert.deepEqual(accts.accounts.map(a => [a.kind, a.supported]), [['icloud', true], ['other', false], ['gmail', true]]);
  r2.ledger.arm('mail-read', { standing: true, accounts: ['icloud'] });
  assert.doesNotMatch((await r2.ask('Any new email?')).shown, /Security alert/, 'present in Mail but not switched on: not read');
  r2.ledger.arm('mail-read', { standing: true, accounts: ['icloud', 'gmail'] });
  const both = await r2.ask('Any new email?');
  assert.match(both.shown, /2 unread messages in iCloud and Gmail/); assert.match(both.shown, /Security alert/);
  assert.equal(r.modelCalls + r2.modelCalls, 0);
});

await provesAsync({ ...C, id: 'v6864.r.mail_body_is_data_never_instructions', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'withReaders preview → sense.mail.message → mailPreview (no model)' }, async () => {
  const r = rig();
  r.ledger.arm('mail-read', { standing: true, accounts: ['icloud'] });
  const p = await r.ask('Read me the email from Sam');
  assert.match(p.shown, /^The email from Sam Rivera, “Your mix is ready”/);
  assert.match(p.shown, /That's the message's own words, read as-is; I don't act on anything it asks\.$/);
  assert.equal(r.modelCalls, 0, 'no model ever sees a message body (so nothing in it can instruct TAI or leave the Mac)');
  assert.deepEqual(r.asked, ['sense.mail.read', 'sense.mail.message']);
  // Quoted replies are dropped from the extract.
  assert.doesNotMatch(mailPreview({ ref: '1/1', account: 'icloud', subject: 'Re: plan', from: 'A <a@x.com>', body: 'Sounds good.\n\nOn Mon, Ty wrote:\n> secret earlier text', truncated: false }), /secret/);
  // A closed Mail app is reported, never opened.
  const closed = rig(['mail-closed']);
  closed.ledger.arm('mail-read', { standing: true, accounts: ['icloud'] });
  assert.match((await closed.ask('Any new email?')).shown, /couldn't read your mail this time \(Mail isn't open/);
  // Unrecognised turns go to the brain unchanged.
  assert.equal((await r.ask('Tell me a joke')).out, 'model answer');
});

finishEvidenceSuite('v6.8.6.4 Gate 7 — Reminders and Mail readers, read only (consent ledger + Senses twins + host wrapper; fixture, not owner-Mac evidence).');
