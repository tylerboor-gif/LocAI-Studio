/** v6.8.8.7 session 2, Gate A — the allowance, told truthfully. One account of LocAI's calls to Apple's cloud, kept in the
 *  launcher from the usage log every call already writes (`.locai/tai/pcc/usage.jsonl`, scripts/locai-pcc-service.mjs).
 *
 *  Why (planner, 12-07): Apple's private cloud through `fm serve` has a limit on requests that Apple's own quota gauge does
 *  not show. That gauge (LocAI Senses' privateCloud quota) is Apple's three-state quota for apps that hold Apple's
 *  entitlement; `fm serve` is not counted by it, so it said "below the limit" while every call was refused with 429. The
 *  launcher's log learned only from that gauge's state changes, which never came.
 *
 *  A1  For each route to Apple's cloud (`pcc`: fm serve's private cloud and the old "TAI Cloud" shortcut, which spends the
 *      same allowance; `cloud-pro`: the "TAI Cloud Pro" shortcut): the calls of the last 24 hours by what they were for,
 *      each limit refusal with the count that stood when it came, and the limit as learned on this Mac (the count that
 *      stood at the first refusal of the latest run of refusals), or, until one is learned, an outside estimate.
 *  A2  A route that refused for its limit is limited: nothing is sent to it until a wait has passed (30 minutes after the
 *      first refusal, doubling with each refusal in a row, at most 4 hours), and the first call after the wait is a
 *      conversation turn's, never a check's.
 *  A4  Sleep, check-ups and probes share one budget (CHECK_BUDGET calls in 24 hours, sleep at most SLEEP_CAP of it) and
 *      none runs when it would leave conversation less than reserveFor(limit) (CONVERSATION_SHARE of it, s3 F2) under the limit, or while the route is limited.
 *
 *  Pure: rows in, facts out. Rows hold no text (the usage log's own rule). */

export const WINDOW_MS = 24 * 3_600_000;
export const ACCOUNT_ROUTES = Object.freeze(['pcc', 'cloud-pro']);
/** Outside estimates until this Mac has taught LocAI its own figure: public measurements put fm serve's private cloud near
 *  140 requests in 24 hours on macOS 27.2.1 (lower on the 27.3 beta); Cloud Pro near 50. Never shown without "about" and
 *  whose figure it is. */
export const OUTSIDE_ESTIMATE = Object.freeze({ pcc: 140, 'cloud-pro': 50 });
/** v6.8.8.7 s3 (F2, Ty 12-08: "more than half"): what conversation keeps, as a share of each route's limit, learned or
 *  estimated: checks never run when they would leave conversation fewer than this many answered calls under the limit.
 *  55% of about 140 is 77; of about 50, 28. The one place it is named, so it can be raised later. */
export const CONVERSATION_SHARE = 0.55;
// In whole percent, so the share is exact (100 × 0.55 is 55.000…01 in floating point and would round up to 56).
export const reserveFor = (limitValue) => Math.ceil(Math.max(0, Math.floor(Number(limitValue) || 0)) * Math.round(CONVERSATION_SHARE * 100) / 100);
/** [default] Sleep, check-ups and probes together, in any 24 hours; sleep at most SLEEP_CAP of it. */
export const CHECK_BUDGET = 40, SLEEP_CAP = 15;
export const LIMIT_WAIT_FIRST_MS = 30 * 60_000, LIMIT_WAIT_MAX_MS = 4 * 3_600_000;

const CHECK_PURPOSES = new Set(['checkup', 'probe', 'test', /* v6.8.8.12 s2B: a new model's pages read for its facts */ 'facts']);
/** What a call was for, as the account groups it: conversation (a turn, an escalation, or a row from before purposes were
 *  kept), sleep, or checks (check-ups, probes, tests). v6.8.8.7 s3 (F5): `prove`, the launcher's own call that proves a
 *  route answers at start, is its own kind (`proving`), never budgeted and never held back by the reserve. */
export const kindOf = (purpose) => (purpose === 'sleep' ? 'sleep' : purpose === 'prove' ? 'proving' : CHECK_PURPOSES.has(purpose) ? 'checks' : 'conversation');
/** v6.8.8.7 s3 (F3): a logged row's kind: a call made under Ty's "Run it anyway" is his override, whatever its purpose. */
export const kindOfRow = (row) => (row?.override === true ? 'overrides' : kindOf(row?.purpose));
export const KINDS = Object.freeze(['conversation', 'sleep', 'checks', 'overrides', 'proving']);
/** v6.8.8.7 s3 (F5): fm serve's "not available in this context" (the Terminal window is not open): the call never reached
 *  Apple, so it is neither answered nor refused; the account keeps it apart. */
export const NOT_REACHED_CODES = Object.freeze(['not-in-this-context']);
const notReached = (r) => !r.ok && NOT_REACHED_CODES.includes(r.code);
export const routeOf = (row) => (row?.route === 'cloud-pro' ? 'cloud-pro' : 'pcc');

/** Did Apple refuse this call for its limit? HTTP 429 from fm serve, or Apple's own error object in the stream naming
 *  429 or a rate limit (session 1's capture, 12-07: Apple's code was 429). Read from Apple's code, never from text TIA said. */
export function isLimitReceipt(receipt) {
  if (!receipt || receipt.ok) return false;
  if (receipt.httpStatus === 429 || receipt.error?.code === 'http-429') return true;
  const apple = String(receipt.error?.apple ?? '');
  return /(^|\D)429(\D|$)/.test(apple) || /rate[_ -]?limit|too[_ -]?many[_ -]?requests|quota[_ -]?exceeded/i.test(apple);
}

/** The wait after `n` refusals in a row (n ≥ 1). Pure. */
export const waitAfter = (n) => Math.min(LIMIT_WAIT_MAX_MS, LIMIT_WAIT_FIRST_MS * 2 ** Math.max(0, n - 1));

/** The runs of limit refusals on one route, oldest first: each run starts at a refusal after an answered call (or the log's
 *  start) and holds every refusal until the next answered call. Rows sorted by time. Pure. */
function refusalRuns(rows) {
  const runs = [];
  let open = null;
  for (const r of rows) {
    if (r.limit === true) { if (!open) { open = { refusals: [] }; runs.push(open); } open.refusals.push(r); }
    else if (r.ok) open = null;
  }
  return runs;
}

/** The calls on `route` that answered in the WINDOW_MS before `at`. Pure. */
const answeredBefore = (rows, at) => rows.filter(r => r.ok && r.at < at && r.at >= at - WINDOW_MS).length;

/** One route's account at `now`. Pure. */
export function routeAccount(allRows, route, now) {
  const rows = allRows.filter(r => routeOf(r) === route).sort((a, b) => a.at - b.at);
  const day = rows.filter(r => r.at > now - WINDOW_MS && r.at <= now);
  /* v6.8.8.7 s3 (F1): the count is of calls Apple answered. Refused calls are kept beside it, never added in (12-08: the chip
     read "285 of about 140" because every logged row was counted, the 503s of a closed Terminal window included); a call
     that never reached Apple (fm's "not in this context") is neither. */
  const answered = day.filter(r => r.ok), refusedRows = day.filter(r => !r.ok && !notReached(r));
  const byKind = Object.fromEntries(KINDS.map(k => [k, 0])), refusedByKind = Object.fromEntries(KINDS.map(k => [k, 0]));
  for (const r of answered) byKind[kindOfRow(r)]++;
  for (const r of refusedRows) refusedByKind[kindOfRow(r)]++;
  // The proving call at start says nothing of the limit's runs: it neither starts, extends nor ends one (F5).
  const runs = refusalRuns(rows.filter(r => r.purpose !== 'prove'));
  // The limit as learned here: the count that stood at the first refusal of the latest run (LocAI sees only its own
  // calls, so Ty's other uses of the same allowance can only make a learned figure lower than Apple's).
  const firsts = runs.map(run => ({ at: run.refusals[0].at, stood: answeredBefore(rows, run.refusals[0].at) })).filter(f => f.stood > 0);
  const latest = firsts.at(-1) ?? null;
  const limit = latest ? { value: latest.stood, basis: 'learned', at: latest.at, from: firsts.length } : { value: OUTSIDE_ESTIMATE[route], basis: 'outside-estimate', at: null, from: 0 };
  // A2: limited while the latest run is still open (no answered call after it) and its wait has not passed; once it has,
  // the route waits for a conversation turn to try it first.
  // Only an answered call ends a run: a failure that is not Apple's refusal for the limit (a dropped stream, an HTTP 500)
  // leaves the route as it was.
  const lastRun = runs.at(-1), lastSaid = [...rows].reverse().find(r => r.purpose !== 'prove' && (r.ok || r.limit === true));
  const open = !!lastRun && lastSaid?.limit === true;
  let limited = null, turnFirst = false;
  if (open) {
    const n = lastRun.refusals.length, last = lastRun.refusals.at(-1), until = last.at + waitAfter(n);
    if (now < until) limited = { since: lastRun.refusals[0].at, lastAt: last.at, until, refusals: n };
    else turnFirst = true;
  }
  const refusals = day.filter(r => r.limit === true).map(r => ({ at: r.at, stood: answeredBefore(rows, r.at), purpose: kindOfRow(r) }));
  return { route, used: answered.length, answered: answered.length, refused: refusedRows.length, notReached: day.filter(notReached).length, byKind, refusedByKind, refusals, limit,
    left: Math.max(0, limit.value - answered.length), limited, turnFirst, reserve: reserveFor(limit.value) };
}

/** The whole account at `now`: both routes and the checks' shared budget. Pure. */
export function accountOf(rows, now) {
  const list = Array.isArray(rows) ? rows.filter(r => Number.isFinite(r?.at)) : [];
  const routes = Object.fromEntries(ACCOUNT_ROUTES.map(route => [route, routeAccount(list, route, now)]));
  const day = list.filter(r => r.at > now - WINDOW_MS && r.at <= now);
  // F1: the budget reads answered calls; F3/F5: his overrides and the proving call are not drawn from it.
  const sleepUsed = day.filter(r => r.ok && kindOfRow(r) === 'sleep').length, checksUsed = day.filter(r => r.ok && ['sleep', 'checks'].includes(kindOfRow(r))).length;
  return { at: now, windowMs: WINDOW_MS, routes, checks: { used: checksUsed, budget: CHECK_BUDGET, left: Math.max(0, CHECK_BUDGET - checksUsed), sleepUsed, sleepCap: SLEEP_CAP, sleepLeft: Math.max(0, SLEEP_CAP - sleepUsed) } };
}

const ROUTE_NAME = Object.freeze({ pcc: "Apple's private cloud", 'cloud-pro': 'Cloud Pro' });
const KIND_NAME = Object.freeze({ sleep: 'Sleep', checks: 'This check' });
const clock = (t) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const calls = (n) => `${n} call${n === 1 ? '' : 's'}`;
/** "62 answered in the last 24 hours, of about 140 by an outside estimate (…) · 9 refused". Pure. */
export function usedWords(r) {
  const whose = r.limit.basis === 'learned' ? 'as learned on this Mac' : "by an outside estimate (LocAI has not learned this Mac's figure yet)";
  return `${r.answered} answered in the last 24 hours, of about ${r.limit.value} ${whose}${r.refused ? ` · ${r.refused} refused` : ''}`;
}

/** A4: may a check (sleep, a check-up, a probe) spend `planned` calls on `route` now? Says so in words either way, before it
 *  starts: what it will spend and what is left. Conversation is never refused here (only a limit stops it). Pure. */
export function planCheck(account, { purpose = 'probe', planned = 1, route = 'pcc', upTo = false } = {}) {
  const r = account?.routes?.[route], c = account?.checks;
  if (!r || !c) return { allowed: false, why: 'no-account', line: 'LocAI could not read its account of private-cloud calls, so nothing was sent.' };
  const kind = kindOf(purpose), who = KIND_NAME[kind] ?? 'This check';
  let n = Math.max(0, Math.floor(Number(planned) || 0));
  // `upTo` (sleep: it spends what it needs, at most `planned`): the plan is what fits now, when at least one call does.
  if (upTo && kind !== 'conversation') { const room = Math.min(c.left, kind === 'sleep' ? c.sleepLeft : Infinity, r.limit.value - r.used - r.reserve); n = room >= 1 ? Math.min(n, room) : Math.min(n, 1); }
  const facts = { why: null, planned: n, used: r.used, limit: r.limit.value, basis: r.limit.basis, checksLeft: c.left, sleepLeft: c.sleepLeft, reserve: r.reserve };
  /* v6.8.8.7 s3 (F3): a check the budget refuses (the checks' budget, or conversation's reserve), never one Apple's limit
     refuses, can be run that once on Ty's word: the plan says what it would spend and what would be left for conversation. */
  const leftAfter = Math.max(0, r.limit.value - r.used - n);
  const no = (why, line) => ({ allowed: false, ...facts, why, line, ...(OVERRIDABLE.has(why) && kind !== 'sleep' ? { overridable: true, leftAfter, overrideLine: `Run it anyway: it would spend ${calls(n)} of ${ROUTE_NAME[route]} and leave conversation about ${leftAfter} of about ${r.limit.value}.` } : {}) });
  if (kind === 'conversation') return { allowed: !r.limited, ...facts, why: r.limited ? 'limited' : null, line: r.limited ? `${ROUTE_NAME[route]} is at its limit until about ${clock(r.limited.until)}.` : `${ROUTE_NAME[route]}: ${usedWords(r)}.` };
  if (r.limited) return no('limited', `${who} would spend ${calls(n)}, but ${ROUTE_NAME[route]} is at its limit since ${clock(r.limited.since)}; it is tried again about ${clock(r.limited.until)}, by a conversation turn first. Nothing was sent.`);
  if (r.turnFirst) return no('turn-first', `${who} would spend ${calls(n)}, but ${ROUTE_NAME[route]} refused for its limit and its wait has passed: a conversation turn tries it first. Nothing was sent.`);
  if (n > c.left) return no('check-budget', `${who} would spend ${calls(n)}, but sleep, check-ups and probes have ${c.left} of their ${c.budget} left in the last 24 hours. Nothing was sent.`);
  if (kind === 'sleep' && n > c.sleepLeft) return no('sleep-cap', `Sleep would spend ${calls(n)}, but it has ${c.sleepLeft} of its ${c.sleepCap} left in the last 24 hours. Nothing was sent.`);
  const after = r.limit.value - r.used - n;
  if (after < r.reserve) return no('reserve', `${who} would spend ${calls(n)}, which would leave conversation ${Math.max(0, after)} under the limit: ${usedWords(r)}; conversation keeps at least ${r.reserve}. Nothing was sent.`);
  return { allowed: true, ...facts, line: `${who} will spend up to ${calls(n)} of ${ROUTE_NAME[route]}: ${usedWords(r)}; checks have ${c.left} of ${c.budget} left; conversation keeps at least ${r.reserve}.` };
}

const OVERRIDABLE = new Set(['check-budget', 'reserve']);

/** The launcher's gate for one call that is about to go to Apple: a limited route takes nothing; a check takes one call
 *  only when planCheck allows one. Pure. */
export function mayCall(account, { purpose = 'turn', route = 'pcc', override = false } = {}) {
  // F5: the launcher's own proving call at start is never budgeted and never held back, not even by a limit (it is how a
  // route is known to reach Apple at all; at most one per route per start).
  if (purpose === 'prove') return { ok: true };
  const r = account?.routes?.[route];
  if (!r) return { ok: true };
  if (r.limited) return { ok: false, code: 'limited', message: `${ROUTE_NAME[route]} is at its limit (${r.limited.refusals} refusal${r.limited.refusals === 1 ? '' : 's'} in a row since ${clock(r.limited.since)}); nothing is sent until about ${clock(r.limited.until)}.` };
  if (kindOf(purpose) === 'conversation') return { ok: true };
  // F3: a call under Ty's "Run it anyway" is let through by its grant (only a limit, above, stops it).
  if (override) return { ok: true };
  const p = planCheck(account, { purpose, planned: 1, route });
  return p.allowed ? { ok: true } : { ok: false, code: p.why, message: p.line };
}

/* ── v6.8.8.7 s3 (F4): the use view. Every call on either route is kept 60 days (the usage log's rule); Ty sees one row per
   day for the last USE_DAYS and one per conversation today, each with answered and refused calls by route and by what they
   were for. Rows hold no text: a conversation is named by its id. ── */
export const USE_DAYS = 30;
const localDay = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function tally(rows) {
  const out = {};
  for (const route of ACCOUNT_ROUTES) out[route] = { answered: 0, refused: 0, notReached: 0, byKind: Object.fromEntries(KINDS.map(k => [k, { answered: 0, refused: 0 }])) };
  for (const r of rows) {
    const t = out[routeOf(r)];
    if (notReached(r)) { t.notReached++; continue; }
    const k = t.byKind[kindOfRow(r)];
    if (r.ok) { t.answered++; k.answered++; } else { t.refused++; k.refused++; }
  }
  return out;
}
/** One row per day (newest first, days with no call left out) and one per conversation today (by its first call). Pure. */
export function useOf(allRows, now, { days = USE_DAYS } = {}) {
  const list = (Array.isArray(allRows) ? allRows : []).filter(r => Number.isFinite(r?.at) && r.at <= now);
  const today = localDay(now), from = now - days * 86_400_000;
  const byDay = new Map();
  for (const r of list) { if (r.at < from) continue; const d = localDay(r.at); if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push(r); }
  const dayRows = [...byDay.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([day, rows]) => ({ day, calls: rows.length, routes: tally(rows) }));
  const byConv = new Map();
  for (const r of list) {
    if (localDay(r.at) !== today) continue;
    const id = typeof r.conversation === 'string' && r.conversation ? r.conversation : null;
    const key = id ?? (kindOfRow(r) === 'conversation' ? '(no conversation named)' : `(${kindOfRow(r)})`);
    if (!byConv.has(key)) byConv.set(key, []);
    byConv.get(key).push(r);
  }
  const conversations = [...byConv.entries()].map(([id, rows]) => ({ id, named: !id.startsWith('('), first: Math.min(...rows.map(r => r.at)), last: Math.max(...rows.map(r => r.at)), calls: rows.length, routes: tally(rows) }))
    .sort((a, b) => b.first - a.first);
  return { at: now, days, today, dayRows, conversations };
}
