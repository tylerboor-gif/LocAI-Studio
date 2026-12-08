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
 *      none runs when it would leave conversation less than RESERVE under the limit, or while the route is limited.
 *
 *  Pure: rows in, facts out. Rows hold no text (the usage log's own rule). */

export const WINDOW_MS = 24 * 3_600_000;
export const ACCOUNT_ROUTES = Object.freeze(['pcc', 'cloud-pro']);
/** Outside estimates until this Mac has taught LocAI its own figure: public measurements put fm serve's private cloud near
 *  140 requests in 24 hours on macOS 27.2.1 (lower on the 27.3 beta); Cloud Pro near 50. Never shown without "about" and
 *  whose figure it is. */
export const OUTSIDE_ESTIMATE = Object.freeze({ pcc: 140, 'cloud-pro': 50 });
/** [default, Ty may change] What conversation keeps: checks never run when they would leave fewer than this under the limit.
 *  Cloud Pro's is the same share of its smaller estimate (60 of 140 is about 43%; 20 of 50 is 40%). */
export const RESERVE = Object.freeze({ pcc: 60, 'cloud-pro': 20 });
/** [default] Sleep, check-ups and probes together, in any 24 hours; sleep at most SLEEP_CAP of it. */
export const CHECK_BUDGET = 40, SLEEP_CAP = 15;
export const LIMIT_WAIT_FIRST_MS = 30 * 60_000, LIMIT_WAIT_MAX_MS = 4 * 3_600_000;

const CHECK_PURPOSES = new Set(['checkup', 'probe', 'test']);
/** What a call was for, as the account groups it: conversation (a turn, an escalation, or a row from before purposes were
 *  kept), sleep, or checks (check-ups, probes, tests). */
export const kindOf = (purpose) => (purpose === 'sleep' ? 'sleep' : CHECK_PURPOSES.has(purpose) ? 'checks' : 'conversation');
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
  const byKind = { conversation: 0, sleep: 0, checks: 0 };
  for (const r of day) byKind[kindOf(r.purpose)]++;
  const runs = refusalRuns(rows);
  // The limit as learned here: the count that stood at the first refusal of the latest run (LocAI sees only its own
  // calls, so Ty's other uses of the same allowance can only make a learned figure lower than Apple's).
  const firsts = runs.map(run => ({ at: run.refusals[0].at, stood: answeredBefore(rows, run.refusals[0].at) })).filter(f => f.stood > 0);
  const latest = firsts.at(-1) ?? null;
  const limit = latest ? { value: latest.stood, basis: 'learned', at: latest.at, from: firsts.length } : { value: OUTSIDE_ESTIMATE[route], basis: 'outside-estimate', at: null, from: 0 };
  // A2: limited while the latest run is still open (no answered call after it) and its wait has not passed; once it has,
  // the route waits for a conversation turn to try it first.
  // Only an answered call ends a run: a failure that is not Apple's refusal for the limit (a dropped stream, an HTTP 500)
  // leaves the route as it was.
  const lastRun = runs.at(-1), lastSaid = [...rows].reverse().find(r => r.ok || r.limit === true);
  const open = !!lastRun && lastSaid?.limit === true;
  let limited = null, turnFirst = false;
  if (open) {
    const n = lastRun.refusals.length, last = lastRun.refusals.at(-1), until = last.at + waitAfter(n);
    if (now < until) limited = { since: lastRun.refusals[0].at, lastAt: last.at, until, refusals: n };
    else turnFirst = true;
  }
  const refusals = day.filter(r => r.limit === true).map(r => ({ at: r.at, stood: answeredBefore(rows, r.at), purpose: kindOf(r.purpose) }));
  return { route, used: day.length, answered: day.filter(r => r.ok).length, byKind, refusals, limit, left: Math.max(0, limit.value - day.length), limited, turnFirst, reserve: RESERVE[route] };
}

/** The whole account at `now`: both routes and the checks' shared budget. Pure. */
export function accountOf(rows, now) {
  const list = Array.isArray(rows) ? rows.filter(r => Number.isFinite(r?.at)) : [];
  const routes = Object.fromEntries(ACCOUNT_ROUTES.map(route => [route, routeAccount(list, route, now)]));
  const day = list.filter(r => r.at > now - WINDOW_MS && r.at <= now);
  const sleepUsed = day.filter(r => kindOf(r.purpose) === 'sleep').length, checksUsed = day.filter(r => kindOf(r.purpose) !== 'conversation').length;
  return { at: now, windowMs: WINDOW_MS, routes, checks: { used: checksUsed, budget: CHECK_BUDGET, left: Math.max(0, CHECK_BUDGET - checksUsed), sleepUsed, sleepCap: SLEEP_CAP, sleepLeft: Math.max(0, SLEEP_CAP - sleepUsed) } };
}

const ROUTE_NAME = Object.freeze({ pcc: "Apple's private cloud", 'cloud-pro': 'Cloud Pro' });
const KIND_NAME = Object.freeze({ sleep: 'Sleep', checks: 'This check' });
const clock = (t) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const calls = (n) => `${n} call${n === 1 ? '' : 's'}`;
/** "62 used in the last 24 hours, of about 140 by an outside estimate (…)". Pure. */
export function usedWords(r) {
  const whose = r.limit.basis === 'learned' ? 'as learned on this Mac' : "by an outside estimate (LocAI has not learned this Mac's figure yet)";
  return `${r.used} used in the last 24 hours, of about ${r.limit.value} ${whose}`;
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
  const no = (why, line) => ({ allowed: false, ...facts, why, line });
  if (kind === 'conversation') return { allowed: !r.limited, ...facts, why: r.limited ? 'limited' : null, line: r.limited ? `${ROUTE_NAME[route]} is at its limit until about ${clock(r.limited.until)}.` : `${ROUTE_NAME[route]}: ${usedWords(r)}.` };
  if (r.limited) return no('limited', `${who} would spend ${calls(n)}, but ${ROUTE_NAME[route]} is at its limit since ${clock(r.limited.since)}; it is tried again about ${clock(r.limited.until)}, by a conversation turn first. Nothing was sent.`);
  if (r.turnFirst) return no('turn-first', `${who} would spend ${calls(n)}, but ${ROUTE_NAME[route]} refused for its limit and its wait has passed: a conversation turn tries it first. Nothing was sent.`);
  if (n > c.left) return no('check-budget', `${who} would spend ${calls(n)}, but sleep, check-ups and probes have ${c.left} of their ${c.budget} left in the last 24 hours. Nothing was sent.`);
  if (kind === 'sleep' && n > c.sleepLeft) return no('sleep-cap', `Sleep would spend ${calls(n)}, but it has ${c.sleepLeft} of its ${c.sleepCap} left in the last 24 hours. Nothing was sent.`);
  const after = r.limit.value - r.used - n;
  if (after < r.reserve) return no('reserve', `${who} would spend ${calls(n)}, which would leave conversation ${Math.max(0, after)} under the limit: ${usedWords(r)}; conversation keeps at least ${r.reserve}. Nothing was sent.`);
  return { allowed: true, ...facts, line: `${who} will spend up to ${calls(n)} of ${ROUTE_NAME[route]}: ${usedWords(r)}; checks have ${c.left} of ${c.budget} left; conversation keeps at least ${r.reserve}.` };
}

/** The launcher's gate for one call that is about to go to Apple: a limited route takes nothing; a check takes one call
 *  only when planCheck allows one. Pure. */
export function mayCall(account, { purpose = 'turn', route = 'pcc' } = {}) {
  const r = account?.routes?.[route];
  if (!r) return { ok: true };
  if (r.limited) return { ok: false, code: 'limited', message: `${ROUTE_NAME[route]} is at its limit (${r.limited.refusals} refusal${r.limited.refusals === 1 ? '' : 's'} in a row since ${clock(r.limited.since)}); nothing is sent until about ${clock(r.limited.until)}.` };
  if (kindOf(purpose) === 'conversation') return { ok: true };
  const p = planCheck(account, { purpose, planned: 1, route });
  return p.allowed ? { ok: true } : { ok: false, code: p.why, message: p.line };
}
