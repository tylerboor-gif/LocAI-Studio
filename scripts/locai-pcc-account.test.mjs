// v6.8.8.7 session 2, Gate A: the allowance account (scripts/locai-pcc-account.mjs). Pure: made-up usage rows, fixed timestamps,
// no clock, no network, no model. $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { accountOf, routeAccount, planCheck, mayCall, isLimitReceipt, waitAfter, kindOf, routeOf, usedWords,
  OUTSIDE_ESTIMATE, CONVERSATION_SHARE, reserveFor, KINDS, kindOfRow, useOf, CHECK_BUDGET, SLEEP_CAP, LIMIT_WAIT_FIRST_MS, LIMIT_WAIT_MAX_MS, WINDOW_MS } from './locai-pcc-account.mjs';

const MIN = 60_000, HOUR = 3_600_000, T0 = Date.UTC(2026, 10, 28, 6, 0, 0);   // a fixed made-up clock
/** n answered calls on a route, one a minute from `from`. */
const answered = (n, { from = T0, purpose = 'turn', route } = {}) => Array.from({ length: n }, (_, i) => ({ at: from + i * MIN, ok: true, purpose, ...(route ? { route } : {}) }));
const refused = (at, over = {}) => ({ at, ok: false, limit: true, code: 'limited', purpose: 'turn', ...over });

test('constants: the outside estimates, the reserves, the checks\' budget and the waits', () => {
  assert.deepEqual({ ...OUTSIDE_ESTIMATE }, { pcc: 140, 'cloud-pro': 50 });
  assert.equal(CONVERSATION_SHARE, 0.55);
  assert.deepEqual([reserveFor(140), reserveFor(50), reserveFor(0)], [77, 28, 0], 'conversation keeps more than half: 77 of about 140, 28 of about 50');
  assert.equal(reserveFor(100), 55, 'reserveFor is exact for 100'); assert.equal(reserveFor(140), 77); assert.equal(reserveFor(50), 28);
  assert.deepEqual([...KINDS], ['conversation', 'sleep', 'checks', 'overrides', 'proving']);
  assert.equal(CHECK_BUDGET, 40); assert.equal(SLEEP_CAP, 15);
  assert.equal(LIMIT_WAIT_FIRST_MS, 30 * MIN); assert.equal(LIMIT_WAIT_MAX_MS, 4 * HOUR); assert.equal(WINDOW_MS, 24 * HOUR);
});

test('kindOf and routeOf: what a call was for and which route it spent', () => {
  for (const p of ['turn', 'escalation', 'none', undefined, 'something-new']) assert.equal(kindOf(p), 'conversation', String(p));
  assert.equal(kindOf('sleep'), 'sleep'); assert.equal(kindOf('prove'), 'proving');
  assert.equal(kindOfRow({ purpose: 'probe', override: true }), 'overrides', 'a call under Run it anyway is an override whatever it was for'); assert.equal(kindOfRow({ purpose: 'probe' }), 'checks'); assert.equal(kindOfRow({ purpose: 'prove' }), 'proving');
  for (const p of ['checkup', 'probe', 'test', /* v6.8.8.12 s2B: a new model's pages read for its facts */ 'facts']) assert.equal(kindOf(p), 'checks', p);
  assert.equal(routeOf({ route: 'cloud-pro' }), 'cloud-pro'); assert.equal(routeOf({ route: 'pcc' }), 'pcc'); assert.equal(routeOf({}), 'pcc', 'an older row has no route: it is pcc'); assert.equal(routeOf(null), 'pcc');
});

test('waitAfter: 30 minutes for the first refusal, doubling for each one in a row, at most 4 hours', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 20].map(waitAfter), [30 * MIN, 60 * MIN, 120 * MIN, 4 * HOUR, 4 * HOUR, 4 * HOUR, 4 * HOUR, 4 * HOUR]);
  assert.equal(waitAfter(0), 30 * MIN, 'no refusals reads as the first wait, never less');
});

test('accountOf: the day split by kind (conversation, sleep, checks), counting only the last 24 hours', () => {
  const now = T0 + 30 * HOUR;
  const rows = [
    { at: now - 25 * HOUR, ok: true, purpose: 'turn' },                     // outside the window
    ...answered(3, { from: now - 10 * HOUR, purpose: 'turn' }), ...answered(2, { from: now - 9 * HOUR, purpose: 'escalation' }), { at: now - 8 * HOUR, ok: true },
    ...answered(4, { from: now - 7 * HOUR, purpose: 'sleep' }),
    ...answered(1, { from: now - 6 * HOUR, purpose: 'checkup' }), ...answered(2, { from: now - 5 * HOUR, purpose: 'probe' }), { at: now - 4 * HOUR, ok: false, purpose: 'test' },
  ];
  const a = accountOf(rows, now), r = a.routes.pcc;
  assert.deepEqual(r.byKind, { conversation: 6, sleep: 4, checks: 3, overrides: 0, proving: 0 });
  assert.equal(r.used, 13); assert.equal(r.answered, 13, 'used is what Apple answered'); assert.equal(r.refused, 1, 'the failed test call is refused, kept beside, never added in');
  assert.deepEqual(r.refusedByKind, { conversation: 0, sleep: 0, checks: 1, overrides: 0, proving: 0 });
  assert.equal(r.left, 140 - 13); assert.equal(r.reserve, 77);
  assert.equal(a.at, now); assert.equal(a.windowMs, WINDOW_MS);
  assert.deepEqual(a.checks, { used: 7, budget: 40, left: 33, sleepUsed: 4, sleepCap: 15, sleepLeft: 11 });
  assert.deepEqual(accountOf([], now).routes.pcc.byKind, { conversation: 0, sleep: 0, checks: 0, overrides: 0, proving: 0 });
  assert.equal(accountOf(null, now).routes.pcc.used, 0, 'no rows, or not a list: an empty account');
  assert.equal(accountOf([{ at: 'x', ok: true }, null, { ok: true }].filter(Boolean), now).routes.pcc.used, 0, 'a row with no time is not counted');
});

test('accountOf: the window is open at its start and closed at now (a row exactly 24 h old is out; one at now is in)', () => {
  const now = T0 + 40 * HOUR;
  assert.equal(accountOf([{ at: now - WINDOW_MS, ok: true }], now).routes.pcc.used, 0);
  assert.equal(accountOf([{ at: now - WINDOW_MS + 1, ok: true }], now).routes.pcc.used, 1);
  assert.equal(accountOf([{ at: now, ok: true }, { at: now + 1, ok: true }], now).routes.pcc.used, 1);
});

test('cloud-pro rows count on their own route; the checks\' budget is shared by both', () => {
  const now = T0 + HOUR + 10 * MIN;
  const rows = [...answered(5, { route: 'cloud-pro', purpose: 'probe' }), ...answered(7, { from: T0 + 10 * MIN }), refused(T0 + HOUR, { route: 'cloud-pro' })];
  const a = accountOf(rows, now);
  assert.equal(a.routes['cloud-pro'].used, 5, 'the refusal is not an answered call'); assert.equal(a.routes['cloud-pro'].refused, 1); assert.equal(a.routes.pcc.used, 7);
  assert.equal(a.routes['cloud-pro'].reserve, 3, 'its limit is learned as 5, so its reserve is 55% of 5, rounded up');
  assert.ok(a.routes['cloud-pro'].limited, 'Cloud Pro refused: Cloud Pro is limited'); assert.equal(a.routes.pcc.limited, null, 'the private cloud is not');
  assert.equal(a.routes['cloud-pro'].limit.basis, 'learned'); assert.equal(a.routes['cloud-pro'].limit.value, 5, 'learned from its own answered calls only: the seven private-cloud answers do not count');
  assert.equal(a.routes.pcc.limit.basis, 'outside-estimate', 'a Cloud Pro refusal teaches the private cloud nothing');
  assert.equal(a.checks.used, 5, 'the five Cloud Pro probes count against the shared checks budget');
});

test('a refusal limits the route for 30 minutes from the refusal; a second in a row for 60, a third 120, then 4 h at most', () => {
  const rows = [...answered(20)], t = T0 + 30 * MIN;
  const one = [...rows, refused(t)];
  let r = routeAccount(one, 'pcc', t + 29 * MIN);
  assert.deepEqual(r.limited, { since: t, lastAt: t, until: t + 30 * MIN, refusals: 1 }); assert.equal(r.turnFirst, false);
  r = routeAccount(one, 'pcc', t + 30 * MIN);
  assert.equal(r.limited, null, 'at the end of the wait it is no longer limited'); assert.equal(r.turnFirst, true);
  const two = [...one, refused(t + 31 * MIN)];
  r = routeAccount(two, 'pcc', t + 31 * MIN + 59 * MIN);
  assert.deepEqual(r.limited, { since: t, lastAt: t + 31 * MIN, until: t + 31 * MIN + 60 * MIN, refusals: 2 }, 'since is the run\'s first refusal, the wait runs from the last');
  assert.equal(routeAccount(two, 'pcc', t + 31 * MIN + 60 * MIN).limited, null);
  const many = [...rows]; let at = t; for (let i = 0; i < 6; i++) { many.push(refused(at)); at += waitAfter(i + 1); }
  const last = many.at(-1).at;
  r = routeAccount(many, 'pcc', last + 1);
  assert.equal(r.limited.refusals, 6); assert.equal(r.limited.until - r.limited.lastAt, 4 * HOUR, 'capped at 4 hours');
  assert.equal(routeAccount(many, 'pcc', last + 4 * HOUR).limited, null);
});

test('after the wait only a conversation call may go (turn-first); an answered call ends the run', () => {
  // 130 answered, then a refusal: the limit learned is 130, so once the day has rolled over checks fit again
  const t = T0 + 3 * HOUR, rows = [...answered(130), refused(t)], later = t + 31 * MIN;
  const a = accountOf(rows, later);
  assert.equal(a.routes.pcc.turnFirst, true); assert.equal(a.routes.pcc.limited, null);
  for (const purpose of ['probe', 'checkup', 'test', 'sleep', 'facts']) { const m = mayCall(a, { purpose }); assert.equal(m.ok, false, purpose); assert.equal(m.code, 'turn-first', purpose); }
  for (const purpose of ['turn', 'escalation', 'none']) assert.deepEqual(mayCall(a, { purpose }), { ok: true }, purpose);
  // the turn tries it and Apple answers, a day on: the run is over and checks may go again
  const turn = T0 + 27 * HOUR, b = accountOf([...rows, { at: turn, ok: true, purpose: 'turn' }], turn + MIN);
  assert.equal(b.routes.pcc.turnFirst, false); assert.equal(b.routes.pcc.limited, null);
  assert.deepEqual(mayCall(b, { purpose: 'probe' }), { ok: true });
  assert.equal(accountOf(rows, turn - MIN).routes.pcc.turnFirst, true, 'until that turn, still waiting for one');
  // the turn is refused again: a second refusal in the same run, and a longer wait
  const c = accountOf([...rows, refused(later)], later + MIN);
  assert.equal(c.routes.pcc.limited.refusals, 2); assert.equal(c.routes.pcc.limited.until, later + 60 * MIN);
  assert.equal(mayCall(c, { purpose: 'turn' }).code, 'limited', 'a limited route takes no conversation call either');
});

// A failure that is not a limit refusal (a 500, a stream that ended early), during the wait or after it, leaves the route
// limited or turn-first: only an answered call ends the run.
test('a failure that is not a limit refusal does not end the run (only an answered call does)', () => {
  const t = T0 + 3 * HOUR, rows = [...answered(130), refused(t)], later = t + 31 * MIN;
  const d = accountOf([...rows, { at: later, ok: false, purpose: 'turn', code: 'http-500', httpStatus: 500 }], later + MIN);
  assert.equal(d.routes.pcc.turnFirst, true, 'still waiting for an answered turn');
  const e = accountOf([...rows, { at: t + 5 * MIN, ok: false, purpose: 'turn', code: 'stream-ended-early' }], t + 10 * MIN);
  assert.ok(e.routes.pcc.limited, 'a non-limit failure inside the wait does not lift it');
});

test('the run is per route: Cloud Pro answering does not end the private cloud\'s run', () => {
  const t = T0 + 30 * MIN, later = t + 40 * MIN;
  const rows = [...answered(20), refused(t), { at: t + 35 * MIN, ok: true, purpose: 'turn', route: 'cloud-pro' }];
  const a = accountOf(rows, later);
  assert.equal(a.routes.pcc.turnFirst, true, 'still waiting for its own turn'); assert.equal(a.routes['cloud-pro'].turnFirst, false);
});

test('the limit is learned as the answered calls in the 24 h before the first refusal of the latest run; an outside estimate with none', () => {
  const now = T0 + 20 * HOUR;
  const none = routeAccount(answered(5), 'pcc', now);
  assert.deepEqual(none.limit, { value: 140, basis: 'outside-estimate', at: null, from: 0 });
  assert.equal(routeAccount([], 'cloud-pro', now).limit.value, 50); assert.equal(routeAccount([], 'cloud-pro', now).limit.basis, 'outside-estimate');
  // a refusal after 12 answered calls: the limit is 12; the later refusals in the same run do not move it
  const rows = [...answered(12), refused(T0 + 15 * MIN), refused(T0 + 50 * MIN), refused(T0 + 2 * HOUR)];
  const r = routeAccount(rows, 'pcc', T0 + 3 * HOUR);
  assert.deepEqual(r.limit, { value: 12, basis: 'learned', at: T0 + 15 * MIN, from: 1 });
  // an answered call ends the run; the next refusal starts a new one and the newest run is what is learned
  const rows2 = [...rows, ...answered(30, { from: T0 + 5 * HOUR }), refused(T0 + 6 * HOUR)];
  const r2 = routeAccount(rows2, 'pcc', T0 + 6 * HOUR + MIN);
  assert.equal(r2.limit.value, 42, 'the 12 and 30 answered inside the 24 h before it'); assert.equal(r2.limit.from, 2); assert.equal(r2.limit.at, T0 + 6 * HOUR);
  // answered calls older than 24 h before the refusal are not what stood
  const old = routeAccount([...answered(10, { from: T0 - 30 * HOUR }), ...answered(4), refused(T0 + 10 * MIN)], 'pcc', T0 + HOUR);
  assert.equal(old.limit.value, 4);
  // a refusal with nothing answered before it teaches nothing (the outside estimate stays)
  assert.equal(routeAccount([refused(T0)], 'pcc', T0 + MIN).limit.basis, 'outside-estimate');
  assert.equal(r.left, 0, 'left never goes below zero'); assert.equal(routeAccount(answered(3), 'pcc', T0 + HOUR).left, 137);
});

test('refusals: each limit refusal of the last 24 hours with the count that stood, by kind', () => {
  const now = T0 + 5 * HOUR;
  const rows = [...answered(8), refused(T0 + 20 * MIN, { purpose: 'probe' }), refused(T0 + HOUR), refused(T0 - 30 * HOUR)];
  const r = routeAccount(rows, 'pcc', now);
  assert.deepEqual(r.refusals, [{ at: T0 + 20 * MIN, stood: 8, purpose: 'checks' }, { at: T0 + HOUR, stood: 8, purpose: 'conversation' }], 'the older refusal is outside the window');
  assert.equal(r.used, 8, 'a refusal is not an answer'); assert.equal(r.refused, 2);
});

test('planCheck: allowed, in words, with what it will spend and what is left', () => {
  const now = T0 + 5 * HOUR, a = accountOf(answered(40), now);
  const p = planCheck(a, { purpose: 'probe', planned: 3 });
  assert.equal(p.allowed, true); assert.equal(p.why, null); assert.equal(p.planned, 3);
  assert.deepEqual([p.used, p.limit, p.basis, p.reserve, p.checksLeft, p.sleepLeft], [40, 140, 'outside-estimate', 77, 40, 15]);
  assert.match(p.line, /^This check will spend up to 3 calls of Apple's private cloud: 40 answered in the last 24 hours, of about 140 by an outside estimate/);
  assert.match(p.line, /checks have 40 of 40 left; conversation keeps at least 77\.$/);
  assert.match(planCheck(a, { purpose: 'sleep', planned: 1 }).line, /^Sleep will spend up to 1 call of /);
  assert.match(usedWords(a.routes.pcc), /^40 answered in the last 24 hours, of about 140 by an outside estimate \(LocAI has not learned/);
});

test('planCheck refuses: limited, turn-first, check-budget, sleep-cap and reserve, each with its reason and nothing sent', () => {
  const t = T0 + 30 * MIN, base = answered(20);
  const lim = accountOf([...base, refused(t)], t + 5 * MIN);
  const limited = planCheck(lim, { purpose: 'probe', planned: 1 });
  assert.deepEqual([limited.allowed, limited.why], [false, 'limited']); assert.match(limited.line, /at its limit since .*tried again about .*Nothing was sent\.$/);
  const tf = planCheck(accountOf([...base, refused(t)], t + 40 * MIN), { purpose: 'checkup', planned: 1 });
  assert.deepEqual([tf.allowed, tf.why], [false, 'turn-first']); assert.match(tf.line, /a conversation turn tries it first\. Nothing was sent\.$/);
  const used = accountOf(answered(10, { purpose: 'probe' }), T0 + 5 * HOUR);   // 10 of 40 used by checks
  assert.equal(planCheck(used, { purpose: 'probe', planned: 30 }).allowed, true, 'exactly what is left fits');
  const over = planCheck(used, { purpose: 'probe', planned: 31 });
  assert.deepEqual([over.allowed, over.why], [false, 'check-budget']); assert.match(over.line, /have 30 of their 40 left/);
  const slept = accountOf(answered(12, { purpose: 'sleep' }), T0 + 5 * HOUR);   // sleep has 3 of 15 left, checks 28 of 40
  assert.equal(planCheck(slept, { purpose: 'sleep', planned: 3 }).allowed, true);
  const cap = planCheck(slept, { purpose: 'sleep', planned: 4 });
  assert.deepEqual([cap.allowed, cap.why], [false, 'sleep-cap']); assert.match(cap.line, /Sleep would spend 4 calls, but it has 3 of its 15 left/);
  assert.equal(planCheck(slept, { purpose: 'probe', planned: 4 }).allowed, true, 'the sleep cap is sleep\'s alone');
  // reserve: 140 - used - planned must stay at least 77. used is conversation (not the checks' budget) so only the reserve bites.
  const busy = accountOf(answered(62), T0 + 5 * HOUR);
  assert.equal(planCheck(busy, { purpose: 'probe', planned: 1 }).allowed, true, '140 - 62 - 1 = 77: exactly the reserve');
  const res = planCheck(accountOf(answered(63), T0 + 5 * HOUR), { purpose: 'probe', planned: 1 });
  assert.deepEqual([res.allowed, res.why], [false, 'reserve']); assert.match(res.line, /would leave conversation 76 under the limit.*conversation keeps at least 77\. Nothing was sent\.$/);
  // the reserve follows the learned limit: 30 answered then a refusal teaches 30, so a check would leave less than the reserve
  const learned = accountOf([...answered(30), refused(T0 + 40 * MIN)], T0 + 40 * MIN + 31 * MIN + 60 * MIN);
  assert.equal(learned.routes.pcc.limit.value, 30);
  assert.equal(planCheck({ ...learned, routes: { ...learned.routes, pcc: { ...learned.routes.pcc, turnFirst: false } } }, { purpose: 'probe', planned: 1 }).why, 'reserve');
  // Cloud Pro has its own reserve of 28 of about 50
  assert.equal(planCheck(accountOf(answered(21, { route: 'cloud-pro' }), T0 + 5 * HOUR), { purpose: 'probe', planned: 1, route: 'cloud-pro' }).allowed, true, '50 - 21 - 1 = 28');
  assert.equal(planCheck(accountOf(answered(22, { route: 'cloud-pro' }), T0 + 5 * HOUR), { purpose: 'probe', planned: 1, route: 'cloud-pro' }).why, 'reserve');
  // no account, no route: nothing is sent
  assert.deepEqual([planCheck(null, {}).allowed, planCheck(null, {}).why], [false, 'no-account']);
  assert.equal(planCheck(lim, { purpose: 'probe', route: 'nowhere' }).why, 'no-account');
});

test('planCheck upTo: sleep spends what fits, at most what it asked for', () => {
  const a = accountOf([...answered(5, { purpose: 'sleep' }), ...answered(40, { from: T0 + HOUR })], T0 + 5 * HOUR);   // sleep left 10, checks left 35, room 140-45-77=18
  assert.equal(planCheck(a, { purpose: 'sleep', planned: 15, upTo: true }).planned, 10, 'sleep\'s own share is the smallest');
  assert.equal(planCheck(a, { purpose: 'sleep', planned: 4, upTo: true }).planned, 4, 'never more than asked');
  assert.equal(planCheck(a, { purpose: 'sleep', planned: 15, upTo: true }).allowed, true);
  const tight = accountOf([...answered(30, { purpose: 'sleep', from: T0 }), ...answered(0)], T0 + 5 * HOUR);
  const none = planCheck(tight, { purpose: 'sleep', planned: 15, upTo: true });
  assert.equal(none.allowed, false, 'check-budget is spent: not even one'); assert.equal(none.why, 'sleep-cap');
  const reserveTight = accountOf(answered(62, { from: T0 }), T0 + 5 * HOUR);   // room = 140 - 62 - 77 = 1
  assert.equal(planCheck(reserveTight, { purpose: 'sleep', planned: 15, upTo: true }).planned, 1);
  assert.equal(planCheck(reserveTight, { purpose: 'sleep', planned: 15, upTo: true }).allowed, true);
  assert.equal(planCheck(a, { purpose: 'turn', planned: 15, upTo: true }).planned, 15, 'upTo does not shrink a conversation call');
});

test('planCheck for conversation is a yes unless the route is limited', () => {
  const a = accountOf(answered(139), T0 + 5 * HOUR);
  const p = planCheck(a, { purpose: 'turn', planned: 1 });
  assert.equal(p.allowed, true, 'conversation is never held back by the reserve or the budget'); assert.equal(p.why, null);
  const lim = accountOf([...answered(10), refused(T0 + 20 * MIN)], T0 + 25 * MIN);
  const q = planCheck(lim, { purpose: 'turn', planned: 1 });
  assert.deepEqual([q.allowed, q.why], [false, 'limited']);
});

test('mayCall: a limited route takes nothing; a check takes one call only when planCheck allows one; conversation otherwise goes', () => {
  const a = accountOf(answered(20), T0 + 5 * HOUR);
  assert.deepEqual(mayCall(a, { purpose: 'probe' }), { ok: true }); assert.deepEqual(mayCall(a, { purpose: 'turn' }), { ok: true });
  assert.deepEqual(mayCall(a), { ok: true }, 'the default is a turn on the private cloud');
  assert.deepEqual(mayCall(null, { purpose: 'probe' }), { ok: true }, 'no account to judge by: the call is not stopped here');
  const lim = accountOf([...answered(20), refused(T0 + 30 * MIN)], T0 + 40 * MIN);
  for (const purpose of ['turn', 'probe', 'sleep']) { const m = mayCall(lim, { purpose }); assert.equal(m.ok, false); assert.equal(m.code, 'limited'); assert.match(m.message, /at its limit \(1 refusal in a row since .*nothing is sent until about /); }
  assert.equal(mayCall(lim, { purpose: 'turn', route: 'cloud-pro' }).ok, true, 'the other route is not limited');
  assert.match(mayCall(accountOf([...answered(2), refused(T0 + 5 * MIN), refused(T0 + 40 * MIN)], T0 + 41 * MIN), { purpose: 'turn' }).message, /2 refusals in a row/);
  const spent = accountOf(answered(40, { purpose: 'checkup' }), T0 + 5 * HOUR);
  const m = mayCall(spent, { purpose: 'probe' }); assert.deepEqual([m.ok, m.code], [false, 'check-budget']);
  assert.deepEqual(mayCall(spent, { purpose: 'turn' }), { ok: true }, 'a turn does not draw on the checks\' budget');
  const sleepSpent = accountOf(answered(15, { purpose: 'sleep' }), T0 + 5 * HOUR);
  assert.equal(mayCall(sleepSpent, { purpose: 'sleep' }).code, 'sleep-cap'); assert.equal(mayCall(sleepSpent, { purpose: 'probe' }).ok, true);
  assert.equal(mayCall(accountOf(answered(80), T0 + 5 * HOUR), { purpose: 'test' }).code, 'reserve');
  assert.deepEqual(mayCall(spent, { purpose: 'probe', override: true }), { ok: true }, 'a check on Ty\'s word is let through');
  assert.equal(mayCall(lim, { purpose: 'probe', override: true }).code, 'limited', 'but never past a limit');
  assert.deepEqual(mayCall(lim, { purpose: 'prove' }), { ok: true }, 'the launcher\'s own proving call is never refused, a limit included');
  assert.deepEqual(mayCall(spent, { purpose: 'prove' }), { ok: true });
});

test('isLimitReceipt: HTTP 429, Apple\'s error naming 429 or a rate limit; not a plain stream-ended-early, an answered call or nothing', () => {
  assert.equal(isLimitReceipt({ ok: false, httpStatus: 429 }), true);
  assert.equal(isLimitReceipt({ ok: false, httpStatus: 200, error: { code: 'http-429' } }), true);
  assert.equal(isLimitReceipt({ ok: false, httpStatus: 200, error: { code: 'apple-error', apple: '429' } }), true);
  assert.equal(isLimitReceipt({ ok: false, error: { code: 'apple-error', apple: 'HTTP 429 Too Many Requests' } }), true);
  assert.equal(isLimitReceipt({ ok: false, error: { code: 'apple-error', apple: 'rate_limited' } }), true);
  assert.equal(isLimitReceipt({ ok: false, error: { code: 'apple-error', apple: 'quota exceeded' } }), true);
  assert.equal(isLimitReceipt({ ok: false, httpStatus: 200, error: { code: 'stream-ended-early', body: '' } }), false, 'a plain stream-ended-early is not a refusal for the limit');
  assert.equal(isLimitReceipt({ ok: false, httpStatus: 200, error: { code: 'stream-ended-early', body: 'Rate limit' } }), false, 'only Apple\'s code counts, never words in a body');
  assert.equal(isLimitReceipt({ ok: false, httpStatus: 500, error: { code: 'http-500' } }), false);
  assert.equal(isLimitReceipt({ ok: false, error: { code: 'apple-error', apple: '4290' } }), false, '429 as part of a longer number is not 429');
  assert.equal(isLimitReceipt({ ok: true, httpStatus: 429 }), false, 'an answered call is never a refusal');
  assert.equal(isLimitReceipt(null), false); assert.equal(isLimitReceipt(undefined), false); assert.equal(isLimitReceipt({}), false, 'no ok flag reads as not ok but has no code: not a limit');
});

test('F1 the count is answered calls: refused and not-reached rows sit beside it, never added in; usedWords says so', () => {
  const now = T0 + 5 * HOUR;
  const rows = [...answered(62), ...Array.from({ length: 9 }, (_, i) => ({ at: T0 + 2 * HOUR + i * MIN, ok: false, purpose: 'turn', code: 'http-500' })),
    ...Array.from({ length: 4 }, (_, i) => ({ at: T0 + 3 * HOUR + i * MIN, ok: false, purpose: 'turn', code: 'not-in-this-context' }))];
  const r = routeAccount(rows, 'pcc', now);
  assert.deepEqual([r.used, r.answered, r.refused, r.notReached], [62, 62, 9, 4], 'the closed-window rows are not a call Apple saw and not a refusal');
  assert.equal(r.left, 78);
  assert.equal(usedWords(r), '62 answered in the last 24 hours, of about 140 by an outside estimate (LocAI has not learned this Mac\'s figure yet) \u00b7 9 refused');
  assert.equal(usedWords({ ...r, refused: 0 }).includes('refused'), false);
  assert.equal(r.limit.basis, 'outside-estimate', 'a refusal that is not a limit teaches no limit');
});

test('F1 five kinds: overrides and proving rows are their own kinds and are not drawn from the checks\' budget', () => {
  const now = T0 + 5 * HOUR;
  const rows = [...answered(2, { purpose: 'probe' }), ...answered(3, { purpose: 'probe', from: T0 + HOUR }).map(r => ({ ...r, override: true })), ...answered(2, { purpose: 'prove', from: T0 + 2 * HOUR }),
    { at: T0 + 3 * HOUR, ok: false, purpose: 'prove', code: 'not-in-this-context' }, { at: T0 + 4 * HOUR, ok: false, purpose: 'probe', override: true, code: 'http-500' }];
  const a = accountOf(rows, now), r = a.routes.pcc;
  assert.deepEqual(r.byKind, { conversation: 0, sleep: 0, checks: 2, overrides: 3, proving: 2 });
  assert.deepEqual(r.refusedByKind, { conversation: 0, sleep: 0, checks: 0, overrides: 1, proving: 0 });
  assert.equal(r.notReached, 1);
  assert.equal(a.checks.used, 2, 'only answered sleep and checks rows are drawn from the budget'); assert.equal(a.checks.left, 38);
});

test('F1 a proving refusal is no part of a limit run, and a limit learned counts only answered calls', () => {
  const t = T0 + HOUR, rows = [...answered(10), { at: t, ok: false, limit: true, purpose: 'prove', code: 'limited' }];
  const r = routeAccount(rows, 'pcc', t + MIN);
  assert.equal(r.limited, null); assert.equal(r.limit.basis, 'outside-estimate');
});

test('F2 reserve: 77 of about 140, 28 of about 50; a learned limit changes the reserve', () => {
  const now = T0 + 5 * HOUR, a = accountOf([...answered(10), ...answered(10, { route: 'cloud-pro' })], now);
  assert.equal(a.routes.pcc.reserve, 77); assert.equal(a.routes['cloud-pro'].reserve, 28);
  const t = T0 + 3 * HOUR, l = accountOf([...answered(60), refused(t)], t + 6 * HOUR);
  assert.equal(l.routes.pcc.limit.value, 60); assert.equal(l.routes.pcc.reserve, 33, 'a learned 60 keeps 33');
});

test('F3 planCheck: only the budget and the reserve refuse in a way Ty can override, with what it would leave; never a limit, never sleep', () => {
  const now = T0 + 5 * HOUR;
  const budget = planCheck(accountOf(answered(40, { purpose: 'probe' }), now), { purpose: 'probe', planned: 3 });
  assert.equal(budget.why, 'check-budget'); assert.equal(budget.overridable, true); assert.equal(budget.leftAfter, 140 - 40 - 3);
  assert.equal(budget.overrideLine, 'Run it anyway: it would spend 3 calls of Apple\'s private cloud and leave conversation about 97 of about 140.');
  const res = planCheck(accountOf(answered(63), now), { purpose: 'checkup', planned: 1 });
  assert.equal(res.why, 'reserve'); assert.equal(res.overridable, true); assert.match(res.overrideLine, /^Run it anyway: it would spend 1 call of .* leave conversation about 76 of about 140\.$/);
  const t = T0 + 30 * MIN, base = answered(20);
  assert.equal(planCheck(accountOf([...base, refused(t)], t + 5 * MIN), { purpose: 'probe' }).overridable, undefined, 'limited');
  assert.equal(planCheck(accountOf([...base, refused(t)], t + 40 * MIN), { purpose: 'probe' }).overridable, undefined, 'turn-first');
  const sleepRes = planCheck(accountOf(answered(63), now), { purpose: 'sleep', planned: 1 });
  assert.equal(sleepRes.why, 'reserve'); assert.equal(sleepRes.overridable, undefined, 'sleep is never overridden');
  assert.equal(planCheck(accountOf(answered(15, { purpose: 'sleep' }), now), { purpose: 'sleep', planned: 1 }).overridable, undefined, 'sleep-cap');
  assert.equal(planCheck(accountOf(answered(10), now), { purpose: 'probe' }).overridable, undefined, 'an allowed plan has none');
});

const day = (y, mo, d, h = 12) => new Date(y, mo, d, h, 0, 0).getTime();   // local clock, so the day names are the machine's
test('F4 useOf: one row per day newest first with answered/refused/notReached by route and kind; days outside the range or with no call are left out', () => {
  const now = day(2026, 10, 28, 15);
  const rows = [
    { at: day(2026, 10, 28, 9), ok: true, purpose: 'turn' }, { at: day(2026, 10, 28, 10), ok: false, purpose: 'turn', code: 'http-500' }, { at: day(2026, 10, 28, 11), ok: false, purpose: 'turn', code: 'not-in-this-context' },
    { at: day(2026, 10, 28, 12), ok: true, purpose: 'probe', override: true }, { at: day(2026, 10, 28, 13), ok: true, purpose: 'turn', route: 'cloud-pro' },
    { at: day(2026, 10, 26, 9), ok: true, purpose: 'sleep' },
    { at: day(2026, 8, 1, 9), ok: true, purpose: 'turn' },                // more than 30 days back
    { at: now + 60_000, ok: true, purpose: 'turn' },                      // after now
  ];
  const u = useOf(rows, now);
  assert.equal(u.days, 30); assert.equal(u.at, now); assert.equal(u.today, '2026-11-28');
  assert.deepEqual(u.dayRows.map(d => [d.day, d.calls]), [['2026-11-28', 5], ['2026-11-26', 1]]);
  const p = u.dayRows[0].routes.pcc;
  assert.deepEqual([p.answered, p.refused, p.notReached], [2, 1, 1]);
  assert.deepEqual(p.byKind.conversation, { answered: 1, refused: 1 }); assert.deepEqual(p.byKind.overrides, { answered: 1, refused: 0 });
  assert.deepEqual(u.dayRows[0].routes['cloud-pro'].byKind.conversation, { answered: 1, refused: 0 });
  assert.deepEqual(u.dayRows[1].routes.pcc.byKind.sleep, { answered: 1, refused: 0 });
  assert.equal(useOf(rows, now, { days: 100 }).dayRows.length, 3, 'a longer range reaches the older day');
  assert.deepEqual(useOf(null, now).dayRows, []);
});

test('F4 useOf: today\'s conversations by id, newest first; unnamed rows group by what they were for', () => {
  const now = day(2026, 10, 28, 18);
  const rows = [
    { at: day(2026, 10, 28, 8), ok: true, purpose: 'turn', conversation: 'sess-a' }, { at: day(2026, 10, 28, 9), ok: true, purpose: 'turn', conversation: 'sess-a' },
    { at: day(2026, 10, 28, 10), ok: false, purpose: 'turn', conversation: 'sess-b', code: 'http-500' },
    { at: day(2026, 10, 28, 11), ok: true, purpose: 'turn' }, { at: day(2026, 10, 28, 12), ok: true, purpose: 'sleep' }, { at: day(2026, 10, 28, 13), ok: true, purpose: 'probe' },
    { at: day(2026, 10, 27, 12), ok: true, purpose: 'turn', conversation: 'sess-old' },
  ];
  const c = useOf(rows, now).conversations;
  assert.deepEqual(c.map(x => x.id), ['(checks)', '(sleep)', '(no conversation named)', 'sess-b', 'sess-a'], 'newest first call first');
  assert.deepEqual(c.map(x => x.named), [false, false, false, true, true]);
  const a = c.find(x => x.id === 'sess-a');
  assert.deepEqual([a.calls, a.first, a.last], [2, day(2026, 10, 28, 8), day(2026, 10, 28, 9)]); assert.equal(a.routes.pcc.answered, 2);
  assert.deepEqual(c.find(x => x.id === 'sess-b').routes.pcc.byKind.conversation, { answered: 0, refused: 1 });
});
