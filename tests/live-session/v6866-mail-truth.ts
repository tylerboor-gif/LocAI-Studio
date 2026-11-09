// v6.8.6.6 final corrective — Mail tells the truth. "Your inbox in iCloud is empty. One account did not answer" was a false factual
// statement: an unresolved INBOX became zeros, a partial read became "empty", and the follow-up ("there are no emails in my icloud
// inbox?") missed the Mail matcher and let a model repeat the claim. Here: empty, partial, failed, unresolved mailbox and
// no-authorized-account are different results; the owner's scope (account kind, date range) travels into the read; a follow-up
// question is a fresh governed read. Real consent ledger + the Senses Mail twin (mirrors MailModule.swift) + production
// withReaders. Fixture only; $0. The Swift module itself and real Mail are exercised on Ty's Mac (probe `mail-reader`, owner smoke).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createConsentLedger } from '../../scripts/tai-native/consent.mjs';
import { createSensesTwins } from '../../scripts/tai-native/fixture-senses.mjs';
import { withReaders, mailRequest, mailRangeBounds, MAIL_LIST_DEADLINE_MS, type MailList } from '../../src/utils/tai/senses/readers';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnRoute } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: ['v6866.mail_identity'] };
type Twin = { reads: Array<{ accountId: string }>; invoke(c: { op: string; args: Record<string, unknown>; finish(v: unknown): void; fail(code: string, msg: string, cls: string): void }): void };
const BINDING: Record<string, [string, string]> = { 'sense.mail.read': ['mail', 'list'], 'sense.mail.message': ['mail', 'message'] };
const ICLOUD = 'acct:A1C10UD0-0000-4000-8000-000000000001', GOOGLE = 'acct:G00G1E00-0000-4000-8000-000000000003';
// A fixed local noon, so "today" is the same set of messages whatever time the test runs (the twin's messages are 1-26 h old).
const NOON = (() => { const d = new Date(); d.setHours(12, 0, 0, 0); return d; })();

type Sent = { id: string; args: Record<string, unknown> };
function rig(behave: string[], grants: string[] | null) {
  const ledger = createConsentLedger({ selfRoot: mkdtempSync(join(tmpdir(), 'locai-mail-truth-')), write: false });
  if (grants) ledger.arm('mail-read', { standing: true, accounts: grants });
  const twins = createSensesTwins({ behave: new Set(behave), now: () => NOON.getTime() }) as unknown as Record<string, Twin>;
  const sent: Sent[] = [];
  const dispatch = (async (req: { id: string; args?: Record<string, unknown> }) => {
    sent.push({ id: req.id, args: req.args ?? {} });
    const a = ledger.authorize('mail', BINDING[req.id][1], req.args ?? {}, null, {});
    if (!a.ok) return { status: 'refused', reason: a.error };
    a.consume();
    return new Promise(resolve => twins.mail.invoke({ op: BINDING[req.id][1], args: a.args, finish: v => resolve({ status: 'ran', result: { value: v } }), fail: (code, msg, cls) => resolve({ status: cls === 'refused' ? 'refused' : 'failed', reason: msg, code }) }));
  }) as never;
  const brainCalls: string[] = [];
  const brain = { source: 'qwen-local', async respond(t: string) { brainCalls.push(t); return 'Your inbox in iCloud is empty.'; } } as unknown as TaiResponder;
  const routes: TaiTurnRoute[] = [];
  const tai = withReaders(brain, { dispatch, now: () => NOON });
  const ask = async (text: string) => { let shown = ''; routes.length = 0; await tai.respond(text, { turnIndex: 0, onText: (t: string) => { shown += t; }, onRoute: (r: TaiTurnRoute) => routes.push(r) } as unknown as TaiResponderContext); return shown; };
  return { ledger, twins, sent, brainCalls, routes, ask };
}
const touched = (r: ReturnType<typeof rig>) => [...new Set(r.twins.mail.reads.map(x => `acct:${x.accountId}`))].sort();

await provesAsync({ ...C, id: 'v6866.mailtruth.empty_partial_failed_are_different', evidence: ['production-behavior'], sourceRef: 'MailModule twin + readers.mailAnswer + withReaders' }, async () => {
  // A real empty inbox is a truthful empty answer.
  const empty = rig(['mail-empty-icloud'], [ICLOUD]);
  assert.equal(await empty.ask('What is in my inbox?'), 'Your inbox in iCloud is empty.');
  // A missing INBOX is an explicit failure, never zeros, never "empty".
  const missing = rig(['mail-no-inbox-icloud'], [ICLOUD]);
  const said = await missing.ask('What is in my inbox?');
  assert.doesNotMatch(said, /empty|no mail|No unread/i); assert.match(said, /couldn't read your mail/); assert.match(said, /won't guess/);
  assert.equal(missing.routes.some(r => r.mailDerived || (r.restrictedSources ?? []).length), false, 'a failed read presents no Mail-derived content');
  assert.deepEqual(missing.brainCalls, [], 'no model was asked to fill the gap');
  // One account answers, another does not: the answer names what was not covered and never calls it empty.
  const mixed = rig(['mail-gmail', 'mail-empty-icloud', 'mail-no-inbox-gmail'], [ICLOUD, GOOGLE]);
  const partial = await mixed.ask('What is in my inbox?');
  assert.match(partial, /no mail in iCloud, but I can't say your inbox is empty/); assert.match(partial, /couldn't read Gmail/); assert.match(partial, /doesn't cover it/);
  assert.doesNotMatch(partial, /Your inbox .*is empty\./);
  const mixedWithMail = rig(['mail-gmail', 'mail-fail-gmail'], [ICLOUD, GOOGLE]);
  const some = await mixedWithMail.ask('What is in my inbox?');
  assert.match(some, /Your latest mail in iCloud/); assert.match(some, /couldn't read Gmail/);
  assert.deepEqual(mixedWithMail.routes.map(r => r.mailDerived).filter(Boolean), [true], 'what was read is Mail-derived and local-only');
  // Every account failing is an explicit error.
  const none = rig(['mail-gmail', 'mail-no-inbox-icloud', 'mail-fail-gmail'], [ICLOUD, GOOGLE]);
  assert.match(await none.ask('Check my email'), /couldn't read your mail this time/);
  // No authorized account: a refusal, not an empty answer.
  const off = rig([], null);
  const refused = await off.ask('Check my email');
  assert.match(refused, /can't read your mail right now/); assert.doesNotMatch(refused, /empty/);
  const noGmail = rig([], [ICLOUD]);
  assert.match(await noGmail.ask('Check my gmail inbox'), /No Gmail account is switched on/);
  // The unread-count and search shapes obey the same rule.
  const unreadPartial = rig(['mail-gmail', 'mail-no-inbox-gmail', 'mail-empty-icloud'], [ICLOUD, GOOGLE]);
  assert.match(await unreadPartial.ask('Any new email?'), /can't say your inbox is empty/);
});

await provesAsync({ ...C, id: 'v6866.mailtruth.false_empty_followup_is_a_fresh_governed_read', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'readers.mailRequest recheck → sense.mail.read; the brain is not consulted' }, async () => {
  const q = 'there are no emails in my icloud inbox?';
  assert.deepEqual(mailRequest(q), { op: 'list', mode: 'recent', recheck: true, kind: 'icloud' });
  assert.deepEqual(mailRequest('are there no emails in my iCloud inbox?'), { op: 'list', mode: 'recent', recheck: true, kind: 'icloud' });
  assert.ok(mailRequest('are you sure my inbox is empty?')?.op === 'list');
  assert.equal(mailRequest('how do emails work?'), null, 'not an inbox question');
  assert.equal(mailRequest('write an email to Sam, there is no inbox'), null, 'a change is never a read');
  const r = rig([], [ICLOUD]);
  const first = await r.ask('What is in my inbox?');
  assert.match(first, /Your latest mail in iCloud/);
  const again = await r.ask(q);
  assert.match(again, /checked Mail again just now/); assert.match(again, /Your latest mail in iCloud/);
  assert.equal(r.sent.length, 2, 'each question made its own governed read');
  assert.deepEqual(r.brainCalls, [], 'the model never repeats an earlier claim about Mail');
  // And when the world changed (the inbox really is empty now), the fresh read says so.
  const empty = rig(['mail-empty-icloud'], [ICLOUD]);
  assert.match(await empty.ask(q), /checked Mail again just now\. Your inbox in iCloud is empty\./);
});

await provesAsync({ ...C, id: 'v6866.mailtruth.scope_and_identity_reach_the_read', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'withReaders args (kind, since, until) → ledger → MailModule twin by account id' }, async () => {
  // iCloud only, Gmail only, then both.
  const both = rig(['mail-gmail'], [ICLOUD, GOOGLE]);
  await both.ask('What is in my iCloud inbox?'); assert.deepEqual(touched(both), [ICLOUD], 'asking about iCloud reads iCloud only');
  const g = rig(['mail-gmail'], [ICLOUD, GOOGLE]);
  await g.ask('Any new gmail?'); assert.deepEqual(touched(g), [GOOGLE]);
  const all = rig(['mail-gmail'], [ICLOUD, GOOGLE]);
  await all.ask('Show my latest email'); assert.deepEqual(touched(all), [GOOGLE, ICLOUD].sort());
  assert.equal(all.sent[0].args.kind, undefined);
  // Two accounts sharing a display name never cross-read: the id decides, and only the switched-on id is read.
  const same = rig(['mail-gmail', 'mail-samename'], [GOOGLE]);
  const said = await same.ask('Show my latest email');
  assert.deepEqual(touched(same), [GOOGLE]); assert.match(said, /Security alert/); assert.doesNotMatch(said, /mix is ready|Hotel/);
  const sameIcloud = rig(['mail-gmail', 'mail-samename'], [GOOGLE]);
  assert.match(await sameIcloud.ask('What is in my iCloud inbox?'), /No iCloud account is switched on/, 'the Gmail account that is NAMED iCloud is not the iCloud account');
  assert.deepEqual(touched(sameIcloud), []);
  // "latest" is not a date range; "today" is, with explicit bounds.
  const latest = rig([], [ICLOUD]);
  await latest.ask('Summarize my latest emails');
  assert.equal(latest.sent[0].args.since, undefined); assert.equal(latest.sent[0].args.until, undefined); assert.equal(latest.sent[0].args.mode, 'recent');
  const today = rig([], [ICLOUD]);
  const sum = await today.ask('Summarize today\'s emails');
  const bounds = mailRangeBounds('today', NOON);
  assert.equal(today.sent[0].args.since, bounds.since); assert.equal(today.sent[0].args.until, bounds.until);
  const midnight = new Date(NOON); midnight.setHours(0, 0, 0, 0);
  assert.equal(Date.parse(bounds.since), midnight.getTime(), 'today starts at local midnight');
  assert.equal(today.sent.filter(s => s.id === 'sense.mail.message').length, 1, 'only today\'s message (not yesterday\'s hotel mail) was read for the summary');
  assert.equal(today.brainCalls.length, 1, "the local brain summarized what was read"); void sum;
  const listToday = rig([], [ICLOUD]);
  const said2 = await listToday.ask('Any mail today?');
  assert.match(said2, /Your mail in iCloud today/); assert.match(said2, /mix is ready/); assert.doesNotMatch(said2, /Hotel confirmation/);
  const emptyToday = rig(['mail-empty-icloud'], [ICLOUD]);
  assert.equal(await emptyToday.ask('Any mail today?'), 'No mail in iCloud today.');
});

await provesAsync({ ...C, id: 'v6866.mailtruth.timeout_cancel_and_queued_followup', evidence: ['production-behavior'], sourceRef: 'withReaders over a dispatcher that times out / is cancelled' }, async () => {
  let n = 0;
  const outcomes: Array<{ status: string; reason?: string; result?: { value: MailList } }> = [
    { status: 'deadline', reason: 'Mail did not answer within 30 s' },
    { status: 'ran', result: { value: { messages: [], mode: 'recent', unread: 0, matched: 0, accounts: ['icloud'], coverage: 'complete', accountResults: [{ accountId: ICLOUD, kind: 'icloud', name: 'iCloud', status: 'ok', inbox: 0 }] } } },
  ];
  const dispatch = (async () => outcomes[n++]) as never;
  const brainCalls: string[] = [];
  const tai = withReaders({ source: 'qwen-local', async respond(t: string) { brainCalls.push(t); return 'model'; } } as unknown as TaiResponder, { dispatch });
  const ask = async (t: string, signal?: AbortSignal) => { let s = ''; await tai.respond(t, { turnIndex: 0, signal, onText: (x: string) => { s += x; } } as unknown as TaiResponderContext); return s; };
  const timedOut = await ask('Check my inbox');
  assert.match(timedOut, /couldn't read your mail this time/); assert.doesNotMatch(timedOut, /empty/);
  // The queued follow-up is its own fresh read; the timed-out one does not poison it, and nothing is replayed from it.
  assert.equal(await ask('there are no emails in my icloud inbox?'), 'I checked Mail again just now. Your inbox in iCloud is empty.');
  assert.deepEqual(brainCalls, []);
  // Cancellation (the owner's Stop) aborts instead of answering from nothing.
  const stopper = new AbortController(); stopper.abort();
  const cancelling = withReaders({ source: 'qwen-local', async respond() { return 'model'; } } as unknown as TaiResponder, { dispatch: (async () => ({ status: 'cancelled', reason: 'stopped' })) as never });
  await assert.rejects(() => cancelling.respond('Check my inbox', { turnIndex: 0, signal: stopper.signal } as unknown as TaiResponderContext), /Cancelled/);
});

proves({ ...C, id: 'v6866.mailtruth.mac_module_contract', evidence: 'source-structure', sourceRef: 'MailModule.swift (not compiled here; Ty\'s Mac compiles and runs it)' }, () => {
  const swift = readFileSync('scripts/tai-native/Senses/MailModule.swift', 'utf8');
  assert.doesNotMatch(swift, /account \\\(appleScriptLiteral\(a\.name\)\)/, 'no Mail script selects an account by display name');
  assert.match(swift, /every account whose id is/); assert.match(swift, /identity-ambiguous/); assert.match(swift, /identity-mismatch/);
  assert.doesNotMatch(swift, /if mb is missing value then return \{0/, 'an unresolved INBOX is never returned as zeros');
  assert.match(swift, /"mailbox-unresolved"/); assert.match(swift, /"no-authorized-account"/);
  // Queued work checks that it is still wanted before it starts, between accounts, and before opening a message.
  assert.match(swift, /scriptQueue\.async[\s\S]{0,400}staleReason\(call\) != nil/);
  assert.ok((swift.match(/staleReason\(call\.call\)/g) ?? []).length >= 3);
  for (const k of ['queueWaitMs', 'accountsMs', 'mailboxMs', 'fetchMs', 'totalMs']) assert.match(swift, new RegExp(`"${k}"`), `${k} is measured separately`);
  assert.match(swift, /uninterruptible/, 'the limit of an Apple event already sent is exposed');
  assert.doesNotMatch(swift, /\b(send|delete|move|set read status|make new)\b[^"\n]*of (m|msg|message)/i, 'Mail stays read only');
  assert.equal(MAIL_LIST_DEADLINE_MS, 30_000, 'the conversational deadline is the real one');
});

finishEvidenceSuite();
