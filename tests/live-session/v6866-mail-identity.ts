// v6.8.6.6 Gate 2b (R64-07) — account kind is not account identity. Each Mail account is switched on by its own id; a
// message reference names the account by that id, so reordering accounts in Mail never makes a reference resolve to
// another account. Decision for several Gmail accounts: each is its own switch; a legacy `gmail` grant reads none of them
// while more than one exists, and TAI says so. The real consent ledger, the LocAI Senses Mail twin (mirrors
// MailModule.swift) and the production host wrapper. Fixture only; $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createConsentLedger } from '../../scripts/tai-native/consent.mjs';
import { createSensesTwins } from '../../scripts/tai-native/fixture-senses.mjs';
import { withReaders, type MailList } from '../../src/utils/tai/senses/readers';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v6866.mail_identity' } as const;
type Twin = { invoke(c: { op: string; args: Record<string, unknown>; finish(v: unknown): void; fail(code: string, msg: string, cls: string): void }): void };
const BINDING: Record<string, [string, string]> = { 'sense.mail.read': ['mail', 'list'], 'sense.mail.message': ['mail', 'message'] };
const ICLOUD = 'acct:A1C10UD0-0000-4000-8000-000000000001', GOOGLE = 'acct:G00G1E00-0000-4000-8000-000000000003', STUDIO = 'acct:G00G1E00-0000-4000-8000-000000000004';

function rig(behave: string[], root = mkdtempSync(join(tmpdir(), 'locai-mail-id-'))) {
  const ledger = createConsentLedger({ selfRoot: root, write: false });
  const twins = createSensesTwins({ behave: new Set(behave), now: () => Date.now() }) as unknown as Record<string, Twin>;
  const call = (module: string, op: string, args: Record<string, unknown>) => new Promise<{ ok: boolean; value?: unknown; error?: string; code?: string }>(resolve =>
    twins[module].invoke({ op, args, finish: v => resolve({ ok: true, value: v }), fail: (code, msg) => resolve({ ok: false, error: msg, code }) }));
  // What the launcher does: the ledger decides and fills in the accounts, then the module runs.
  const viaLedger = async (op: string, args: Record<string, unknown>) => { const a = ledger.authorize('mail', op, args, null, {}); if (!a.ok) return { ok: false, error: a.error }; a.consume(); return call('mail', op, a.args); };
  const dispatch = (async (req: { id: string; args?: Record<string, unknown> }) => {
    const r = await viaLedger(BINDING[req.id][1], req.args ?? {});
    return r.ok ? { status: 'ran', result: { value: r.value } } : { status: 'failed', reason: r.error };
  }) as never;
  const brain: TaiResponder = { async respond() { return 'model answer'; } } as unknown as TaiResponder;
  const tai = withReaders(brain, { dispatch });
  const ask = async (text: string) => { let shown = ''; await tai.respond(text, { turnIndex: 0, onText: (t: string) => { shown += t; } } as TaiResponderContext); return shown; };
  return { ledger, call, viaLedger, ask };
}

await provesAsync({ ...C, id: 'v6866.g2b.accounts_have_their_own_ids_and_refs_survive_reordering', evidence: ['production-behavior'], sourceRef: 'fixture-senses mail twin (mirrors MailModule.swift mailAllowed + id refs) + consent.mjs MAIL_ACCOUNT_ID' }, async () => {
  const before = rig(['mail-gmail']);
  const accts = ((await before.call('mail', 'accounts', {})).value as { accounts: Array<{ id: string; kind: string }> }).accounts;
  assert.deepEqual(accts.map(a => a.id), [ICLOUD, 'acct:W0RK0000-0000-4000-8000-000000000002', GOOGLE], 'each account carries its own id');
  before.ledger.arm('mail-read', { standing: true, accounts: [GOOGLE] });
  const list = (await before.viaLedger('list', { mode: 'recent' })).value as MailList;
  assert.deepEqual(list.accountIds, [GOOGLE]); assert.equal(list.messages[0].subject, 'Security alert');
  const ref = list.messages[0].ref;
  assert.ok(ref.startsWith('G00G1E00-0000-4000-8000-000000000003/'), `the reference names the account by id: ${ref}`);
  // Ty reorders his accounts in Mail (Google is now first, iCloud last): the same reference still opens the same message.
  const after = rig(['mail-gmail', 'mail-reorder']);
  after.ledger.arm('mail-read', { standing: true, accounts: [GOOGLE] });
  const reordered = ((await after.call('mail', 'accounts', {})).value as { accounts: Array<{ id: string }> }).accounts.map(a => a.id);
  assert.deepEqual(reordered, [GOOGLE, 'acct:W0RK0000-0000-4000-8000-000000000002', ICLOUD], 'Mail lists them in another order now');
  const opened = await after.viaLedger('message', { ref });
  assert.equal(opened.ok, true); assert.equal((opened.value as { subject: string; accountId: string }).subject, 'Security alert');
  assert.equal((opened.value as { accountId: string }).accountId, GOOGLE, 'the reference resolved to the same account, not to whatever is first now');
  // An iCloud reference is refused under a Google-only grant, wherever iCloud sits in the list.
  const icloudRef = 'A1C10UD0-0000-4000-8000-000000000001/101';
  assert.match(String((await after.viaLedger('message', { ref: icloudRef })).error), /haven't switched on/);
  // An old position-based reference ("1/101") is refused, never resolved to whatever account is first now.
  const legacy = await after.viaLedger('message', { ref: '1/101' });
  assert.equal(legacy.ok, false); assert.match(String(legacy.error), /Ask for your recent mail again/);
});

await provesAsync({ ...C, id: 'v6866.g2b.two_gmail_accounts_are_two_switches', evidence: ['production-behavior'], sourceRef: 'mail twin mailAllowed (legacy kind ambiguous) + readers.mailAnswer' }, async () => {
  const r = rig(['mail-gmail2']);
  // A legacy kind grant from before v6.8.6.6 covers one account only while it is the only one of that kind.
  r.ledger.arm('mail-read', { standing: true, accounts: ['icloud', 'gmail'] });
  const legacy = (await r.viaLedger('list', { mode: 'unread' })).value as MailList;
  assert.deepEqual(legacy.accountIds, [ICLOUD], 'two Gmail accounts: neither is read on a kind grant');
  assert.deepEqual(legacy.failures, ['ambiguous-gmail']);
  assert.match(await r.ask('Any new email?'), /You have more than one Gmail account, so I didn't read them: choose which ones/);
  // Switching on one Gmail account by id reads exactly that one.
  r.ledger.arm('mail-read', { standing: true, accounts: [ICLOUD, STUDIO] });
  const one = (await r.viaLedger('list', { mode: 'unread' })).value as MailList;
  assert.deepEqual(one.accountIds, [ICLOUD, STUDIO]);
  assert.ok(one.messages.some(m => m.subject === 'Studio booking') && !one.messages.some(m => m.subject === 'Security alert'));
  // Both Gmail accounts on: named by their Mail names, never "Gmail and Gmail".
  r.ledger.arm('mail-read', { standing: true, accounts: [GOOGLE, STUDIO] });
  const both = await r.ask('Any new email?');
  assert.match(both, /in (?:Google and Gmail \(studio\)|Gmail \(studio\) and Google)/); assert.doesNotMatch(both, /Gmail and Gmail/);
  // The ledger refuses an account that is not switched on, by id.
  const asked = r.ledger.authorize('mail', 'list', { accounts: [ICLOUD], mode: 'recent' }, null, {});
  assert.equal(asked.ok, false);
  // A malformed id is never stored as a grant.
  r.ledger.arm('mail-read', { standing: true, accounts: ['acct:../../etc', GOOGLE] });
  const kept = (r.ledger.state() as Array<{ id: string; accounts: string[] | null }>).find(c => c.id === 'mail-read')!.accounts;
  assert.deepEqual(kept, [GOOGLE]);
});

finishEvidenceSuite();
