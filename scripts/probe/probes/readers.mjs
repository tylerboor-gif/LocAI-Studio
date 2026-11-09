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
  return { status: 'pass', code: 'OK', metrics: { ...metrics, unread: Number(r.result.unread) || 0, listed: (r.result.messages ?? []).length, accountFailures: (r.result.failures ?? []).length, windowed: r.result.windowed === true } };
}
