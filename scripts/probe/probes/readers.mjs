// Probes (v6.8.6.4 Gate 7): the Reminders and Mail readers on the owner's Mac, READ ONLY. Each reports the macOS
// permission state, whether Ty switched the reader on in LocAI, one read's latency and item COUNTS. Never a title, sender,
// subject, list name or account name (house rule 1): numbers, booleans and codes only.
//   reminders-reader  module present → macOS permission → LocAI switch → read (all lists minus the left-out ones)
//   mail-reader       module present → Mail app open → Automation allowed (accounts) → LocAI switch → unread read
// A reader Ty hasn't switched on is NOT RUN (READER_OFF), never a pass.
import { launcher } from './launcher-client.mjs';

async function senses(ctx) {
  const caps = await launcher(ctx, '/tai/native/capabilities?ensure=1&fresh=1', undefined, 60_000);
  if (caps.notRunning) return { notRun: { status: 'not-run', code: 'LOCAI_NOT_RUNNING' } };
  if (!caps.ok) return { notRun: { status: 'fail', code: `HTTP_${caps.status || 'ERROR'}` } };
  const app = caps.body?.apps?.senses;
  if (app?.state !== 'ready') return { notRun: { status: 'fail', code: 'SENSES_NOT_READY' } };
  return { modules: app.modules ?? [] };
}
async function consentOn(ctx, id) {
  const c = await launcher(ctx, '/tai/native/consent');
  const row = (c.body?.capabilities ?? []).find(x => x.id === id);
  return { on: row?.armed === true, row };
}
/** One native call through the launcher (the consent ledger decides, as for TAI). */
async function invoke(ctx, module, op, args = {}, deadlineMs) {
  const t = performance.now();
  const r = await launcher(ctx, '/tai/native/invoke', { app: 'senses', module, op, args, ...(deadlineMs ? { deadlineMs } : {}) }, 60_000);
  const ms = performance.now() - t;
  if (r.body?.t === 'result') return { ok: true, result: r.body.result, ms };
  return { ok: false, code: String(r.body?.code ?? (r.status ? `HTTP_${r.status}` : 'ERROR')), ms };
}
const CODE = (s) => String(s).toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 40);

export async function runReminders(ctx) {
  const s = await senses(ctx); if (s.notRun) return s.notRun;
  const m = s.modules.find(x => x.id === 'reminders');
  if (!m) return { status: 'fail', code: 'MODULE_MISSING' };
  const permission = String(m.permission?.reminders ?? 'unknown');
  const metrics = { permissionGranted: permission === 'granted' };
  if (permission !== 'granted') return { status: 'not-run', code: `PERMISSION_${CODE(permission)}`, metrics };
  const { on, row } = await consentOn(ctx, 'reminders-read');
  metrics.readerOn = on; metrics.listsLeftOut = (row?.exclude ?? []).length;
  if (!on) return { status: 'not-run', code: 'READER_OFF', metrics };
  const r = await invoke(ctx, 'reminders', 'read', { scope: 'all', limit: 100 });
  if (!r.ok) return { status: 'fail', code: CODE(r.code), metrics: { ...metrics, readMs: r.ms } };
  const c = r.result.counts ?? {};
  return { status: 'pass', code: 'OK', metrics: { ...metrics, readMs: r.ms, open: Number(c.open) || 0, overdue: Number(c.overdue) || 0, dueToday: Number(c.today) || 0, listsRead: Number(r.result.lists) || 0 } };
}

/** A cold first read gets a generous deadline; a warm one must be quick. Read only either way. */
export const MAIL_COLD_DEADLINE_MS = 45_000;
export const MAIL_WARM_DEADLINE_MS = 10_000;
/** The conversational Mail list deadline (src/utils/tai/senses/readers.ts MAIL_LIST_DEADLINE_MS). The probe measures a cold read with a longer
 *  deadline so it can say how long it took, but a cold read over THIS limit is a failure: the live feature would have timed out. */
export const MAIL_CONVERSATIONAL_DEADLINE_MS = 30_000;

/** Numbers only (error numbers, per-property ms, counts) and the failing stage's name; never an account id or name. */
function mailNumbers(rows, tag = 'r') {
  const out = {};
  (rows ?? []).forEach((x, i) => { for (const [k, v] of Object.entries(x)) { const key = `${tag}${i + 1}_${x.kind ?? 'x'}_${k}`; if (typeof v === 'number') out[key] = v; else if (k === 'stage' || k === 'skipped') out[key] = String(v).slice(0, 20); } });
  return out;
}
export async function runMail(ctx) {
  const s = await senses(ctx); if (s.notRun) return s.notRun;
  if (!s.modules.find(x => x.id === 'mail')) return { status: 'fail', code: 'MODULE_MISSING' };
  const a = await invoke(ctx, 'mail', 'accounts');
  if (!a.ok) return { status: a.code === 'mail-not-open' || a.code === 'permission' ? 'not-run' : 'fail', code: a.code === 'mail-not-open' ? 'MAIL_NOT_OPEN' : a.code === 'permission' ? 'AUTOMATION_NOT_ALLOWED' : CODE(a.code), metrics: { accountsMs: a.ms } };
  const accts = a.result.accounts ?? [];
  const metrics = { accountsMs: a.ms, accounts: accts.length, icloudInMail: accts.some(x => x.kind === 'icloud'), gmailInMail: accts.some(x => x.kind === 'gmail'), otherAccounts: accts.filter(x => !x.supported).length };
  const { on, row } = await consentOn(ctx, 'mail-read');
  const kinds = on ? (row?.accounts ?? []) : [];
  Object.assign(metrics, { readerOn: on, icloudOn: kinds.includes('icloud'), gmailOn: kinds.includes('gmail') });
  if (!on) return { status: 'not-run', code: 'READER_OFF', metrics };
  // v6.8.6.6 corrective: the first read (cold: Mail may still be loading its mailboxes) and the next one (warm) have their own
  // deadlines. ready-b read for 16.5 s against the 15 s default and said only DEADLINE; now the time is split into the account
  // listing and the message fetch (Senses reports both), for each read, so it says where the time goes.
  const timing = (p, r) => ({ [`${p}ReadMs`]: r.ms, ...(Number.isFinite(r.result?.timings?.accountsMs) ? { [`${p}AccountsMs`]: r.result.timings.accountsMs } : {}), ...(Number.isFinite(r.result?.timings?.fetchMs) ? { [`${p}FetchMs`]: r.result.timings.fetchMs } : {}) });
  const cold = await invoke(ctx, 'mail', 'list', { mode: 'unread', limit: 10 }, MAIL_COLD_DEADLINE_MS);
  Object.assign(metrics, timing('cold', cold));
  if (!cold.ok) return { status: 'fail', code: `COLD_${CODE(cold.code)}`, metrics };
  const warm = await invoke(ctx, 'mail', 'list', { mode: 'unread', limit: 10 }, MAIL_WARM_DEADLINE_MS);
  Object.assign(metrics, timing('warm', warm), { readMs: warm.ok ? warm.ms : cold.ms });
  if (!warm.ok) return { status: 'fail', code: `WARM_${CODE(warm.code)}`, metrics };
  const r = warm;
  Object.assign(metrics, mailNumbers(r.result.accountResults));
  const cnt = await invoke(ctx, 'mail', 'count'), tm = await invoke(ctx, 'mail', 'timing', { limit: 10 });
  Object.assign(metrics, cnt.ok ? { countMs: cnt.ms, ...mailNumbers(cnt.result.accounts, 'count') } : { countFailed: CODE(cnt.code) }, tm.ok ? mailNumbers(tm.result.accounts, 'alt') : { timingFailed: CODE(tm.code) });
  const accountFailures = (r.result.failures ?? []).length, failedAccounts = (r.result.accountResults ?? []).filter(x => x.status !== 'ok').length;
  Object.assign(metrics, { unread: Number(r.result.unread) || 0, listed: (r.result.messages ?? []).length, accountFailures, failedAccounts, coverageComplete: r.result.coverage === 'complete', windowed: r.result.windowed === true,
    ...(['queueWaitMs', 'mailboxMs'].reduce((o, k) => Number.isFinite(r.result?.timings?.[k]) ? { ...o, [`warm${k[0].toUpperCase()}${k.slice(1)}`]: r.result.timings[k] } : o, {})) });
  // Scoped reads (counts, codes and timings only): the owner's "my iCloud inbox" and "today" must reach the module as a scope.
  const scoped = async (label, args) => {
    const x = await invoke(ctx, 'mail', 'list', { mode: 'recent', limit: 3, ...args }, MAIL_WARM_DEADLINE_MS);
    metrics[`${label}Ms`] = x.ms;
    if (!x.ok) { return x.code === 'no-authorized-account' ? 'not-authorized' : 'failed'; }
    metrics[`${label}Complete`] = x.result.coverage === 'complete'; metrics[`${label}Listed`] = (x.result.messages ?? []).length;
    return x.result.coverage === 'complete' ? 'ok' : x.result.coverage === 'partial' ? 'partial' : 'unreported';
  };
  const midnight = new Date(); midnight.setHours(0, 0, 0, 0);
  const scopes = { icloudScope: await scoped('icloud', { kind: 'icloud' }), gmailScope: await scoped('gmail', { kind: 'gmail' }), todayScope: await scoped('today', { since: midnight.toISOString().replace(/\.\d{3}Z$/, 'Z'), until: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z') }) };
  Object.assign(metrics, Object.fromEntries(Object.entries(scopes).flatMap(([k, v]) => [[`${k}Ok`, v === 'ok'], [`${k}NotAuthorized`, v === 'not-authorized']])));
  // PASS means complete: every account asked about answered. Partial coverage and nonzero account failures are never an unqualified PASS.
  if (accountFailures > 0 || r.result.coverage === 'partial') return { status: 'fail', code: 'PARTIAL_COVERAGE', metrics };
  if (!['complete', 'partial'].includes(r.result.coverage) || Object.values(scopes).includes('unreported')) return { status: 'fail', code: 'COVERAGE_UNREPORTED', metrics };
  if (Object.values(scopes).includes('failed')) return { status: 'fail', code: 'SCOPED_READ_FAILED', metrics };
  if (Object.values(scopes).includes('partial')) return { status: 'fail', code: 'PARTIAL_COVERAGE', metrics };
  // The contract is the conversation's: a read that only fits the probe's longer cold deadline would have timed out for the owner.
  if (cold.ms > MAIL_CONVERSATIONAL_DEADLINE_MS) return { status: 'fail', code: 'COLD_OVER_CONVERSATIONAL_DEADLINE', metrics };
  return { status: 'pass', code: 'OK', metrics };
}
