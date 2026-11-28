// v6.8.8.3 Gate A page side: a pending Activity record the store refuses as `invalid` is tried three times, then set aside
// (never retried, shown until dismissed); a network failure is never set aside; and a saved GPT, Gemini or Kimi Welcome page
// opens that provider's chat. Real modules only: no launcher, no model, $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { pendingUnrecorded, pendingRecords, pendingSummary, pendingSetAside, pendingDismiss, recoverPendingActivity, resetPendingActivityForTests, INVALID_TRIES } from '../../src/utils/tai/capabilities/pendingActivity';
import { canonicalNavigation } from '../../src/globalNavigation';
import type { ActivityEntryInput } from '../../src/utils/tai/activity/client';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const entry = (id: string): ActivityEntryInput => ({ id, capabilityId: 'browser.act', title: 'Type on a web page', status: 'ran', effect: 'interact' }) as never;
const err = (o: Record<string, unknown>, msg = 'refused') => Object.assign(new Error(msg), o);

await provesAsync({ ...C, id: 'v6883.ga.invalid_record_is_set_aside_after_three_tries_and_never_retried', sourceRef: 'pendingActivity.recoverPendingActivity (INVALID_TRIES)' }, async () => {
  resetPendingActivityForTests();
  assert.equal(INVALID_TRIES, 3);
  let calls = 0;
  const refuse = async () => { calls++; throw err({ code: 'invalid' }, 'effect must be one of create, send'); };
  let r;
  const now = Date.now();
  localStorage.setItem('locai:tai:activity-pending:v1', JSON.stringify([{ activityId: 'act-bad-2', state: 'ended', pageId: 'page-earlier', at: now - 5000, turnId: null, title: 'Type on a web page', entry: entry('act-bad-2'), attempts: 0, lastError: null }]));
  for (let i = 1; i <= 2; i++) { await recoverPendingActivity(refuse); [r] = pendingRecords(); assert.equal(r!.state, 'ended', `try ${i}: not set aside yet`); assert.equal(r!.attempts, i); }
  await recoverPendingActivity(refuse);
  [r] = pendingRecords();
  assert.deepEqual([r!.state, r!.attempts, r!.lastCode, calls], ['set-aside', 3, 'invalid', 3], 'the third refusal sets it aside');
  // never retried again
  for (let i = 0; i < 5; i++) await recoverPendingActivity(refuse);
  assert.equal(calls, 3, 'recovery no longer calls the store for it');
  assert.equal(pendingRecords()[0]!.attempts, 3);
  // shown, and counted apart from "not in this list yet"
  assert.deepEqual(pendingSetAside().map(x => x.activityId), ['act-bad-2']);
  const s = pendingSummary();
  assert.equal(s.setAside, 1); assert.equal(s.unrecorded, 0, 'set-aside records are not in the unrecorded count');
  // what ran is kept as it was
  assert.equal(pendingSetAside()[0]!.entry.id, 'act-bad-2');
  // Dismiss removes it (and only a set-aside record can be dismissed)
  assert.equal(pendingDismiss('act-nope'), 0);
  assert.equal(pendingDismiss('act-bad-2'), 1);
  assert.equal(pendingRecords().length, 0); assert.equal(pendingSummary().setAside, 0);
  assert.equal(pendingDismiss(), 0);
});

await provesAsync({ ...C, id: 'v6883.ga.network_and_timeout_failures_keep_retrying', sourceRef: 'pendingActivity.recoverPendingActivity (only `invalid` is set aside)' }, async () => {
  resetPendingActivityForTests();
  const now = Date.now();
  localStorage.setItem('locai:tai:activity-pending:v1', JSON.stringify([{ activityId: 'act-net-1', state: 'unrecorded', pageId: 'page-earlier', at: now - 5000, turnId: null, title: 't', entry: entry('act-net-1'), attempts: 0, lastError: null }]));
  for (let i = 0; i < 6; i++) await recoverPendingActivity(async () => { throw new TypeError('Failed to fetch'); });
  const [r] = pendingRecords();
  assert.deepEqual([r!.state, r!.attempts, r!.lastCode], ['unrecorded', 6, 'network'], 'a network fault is retried, never set aside');
  assert.equal(pendingSummary().setAside, 0); assert.equal(pendingSummary().unrecorded, 1);
  await recoverPendingActivity(async () => { throw Object.assign(new Error('t'), { name: 'TimeoutError' }); });
  assert.equal(pendingRecords()[0]!.state, 'unrecorded'); assert.equal(pendingRecords()[0]!.lastCode, 'timeout');
  await recoverPendingActivity(async () => { throw err({ code: 'http-503' }); });
  assert.equal(pendingRecords()[0]!.state, 'unrecorded', 'a launcher that is down is not "invalid"');
  // and it records once the store answers
  const ids = await recoverPendingActivity(async (e) => e as never);
  assert.deepEqual(ids, ['act-net-1']); assert.equal(pendingRecords().length, 0);
});

await provesAsync({ ...C, id: 'v6883.ga.phase2_invalid_is_set_aside_at_once_and_unrecorded_count_excludes_it', sourceRef: 'pendingActivity.pendingUnrecorded (code invalid) + pendingSummary' }, async () => {
  resetPendingActivityForTests();
  pendingUnrecorded(entry('act-p2-invalid'), 't1', 'effect must be one of', 'invalid');
  pendingUnrecorded(entry('act-p2-net'), 't2', 'Failed to fetch', 'network');
  pendingUnrecorded(entry('act-p2-none'), 't3', 'who knows');
  const by = Object.fromEntries(pendingRecords().map(r => [r.activityId, r]));
  assert.deepEqual([by['act-p2-invalid']!.state, by['act-p2-invalid']!.attempts], ['set-aside', 3], 'phase 2 already tried three times');
  assert.equal(by['act-p2-net']!.state, 'unrecorded'); assert.equal(by['act-p2-none']!.state, 'unrecorded');
  const s = pendingSummary();
  assert.equal(s.setAside, 1); assert.equal(s.unrecorded, 2, 'unrecorded excludes the set-aside record');
  // recovery leaves it alone; the others are tried
  const tried: string[] = [];
  await recoverPendingActivity(async (e) => { tried.push(e.id); return e as never; });
  assert.deepEqual(tried.sort(), ['act-p2-net', 'act-p2-none']);
  assert.deepEqual(pendingRecords().map(r => r.activityId), ['act-p2-invalid']);
  // dismiss all
  assert.equal(pendingDismiss(), 1); assert.equal(pendingRecords().length, 0);
  resetPendingActivityForTests();
});

proves({ ...C, id: 'v6883.ga.saved_provider_home_pages_open_that_providers_chat', sourceRef: 'globalNavigation.canonicalNavigation' }, () => {
  for (const [home, chat] of [['gpt-home', 'gpt-chat'], ['gemini-home', 'gemini-chat'], ['kimi-home', 'kimi-chat']] as const) {
    assert.equal(canonicalNavigation({ page: home } as never).page, chat, `${home} opens ${chat}`);
    assert.equal((canonicalNavigation({ space: 'saved-space', page: home } as never) as { space: string }).space, 'saved-space', 'the saved space is kept');
    assert.equal(canonicalNavigation({ page: chat } as never).page, chat, `${chat} is unchanged`);
  }
});

finishEvidenceSuite('v6.8.8.3 Gate A page side: set-aside Activity records, network failures keep retrying, saved provider home pages open the chat');
