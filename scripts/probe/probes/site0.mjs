// v6.8.8.6 session 5B (G5), stage `site-0`: a read-only look at ParkRDU's booking page, with Ty watching. Her own LocAI
// Browser (a fresh, non-persistent data store: signed out, no cookies of Ty's) opens the page, is brought forward so he
// sees it, and lists the page's controls: by role, how many submit a form, how many submit by POST, how many fields are
// a card, a password or a one-time code, and which the commit rules (scripts/tai-native/commit-rules.mjs, the same file
// the app uses) put in Commit. It presses, types and selects nothing: it stops on that page, before any account or
// payment step. Counts in the receipt; the controls' own labels (the public site's words, never Ty's) in the detail.
// Session 6 reads ParkRDU's flow from this. About 1 minute; no spend; one public web page loads.
import { createNativeSupervisor } from '../../tai-native/supervisor.mjs';
import { classifyStep, isExcludedField } from '../../tai-native/commit-rules.mjs';
import { quitLauncherBrowser } from './browse-lib.mjs';
import { PARKRDU_URL } from '../../tai-native/site-step.mjs';

/** ParkRDU's booking page (v6.8.8.6 session 6: the address Ty's site-0 run read; www.parkrdu.com/ was a guess). The same
 *  address her bookings open (site-step.mjs BOOKING_SITES). `ctx.url` (LOCAI_SITE0_URL) overrides it. */
export const SITE0_URL = PARKRDU_URL;
export const SITE0_MAX_LABELS = 60;

/** The page's controls as counts and labels. Pure. */
export function site0Summary(elements = []) {
  const els = Array.isArray(elements) ? elements : [];
  const byRole = {};
  for (const e of els) byRole[e.role ?? 'other'] = (byRole[e.role ?? 'other'] ?? 0) + 1;
  const submits = els.filter((e) => e.submit), posts = submits.filter((e) => String(e.form?.method ?? '').toLowerCase() === 'post');
  const secrets = els.filter((e) => isExcludedField(e)), sensitiveForms = submits.filter((e) => e.form?.sensitive);
  const commit = els.filter((e) => classifyStep(e, e.role === 'textbox' ? 'type' : e.role === 'combobox' ? 'select' : 'press').tier === 'commit');
  const labels = els.slice(0, SITE0_MAX_LABELS).map((e) => ({ role: String(e.role ?? ''), name: String(e.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 60), postsForm: !!(e.submit && String(e.form?.method ?? '').toLowerCase() === 'post'), commit: commit.includes(e) }));
  return {
    metrics: { controls: els.length, buttons: byRole.button ?? 0, links: byRole.link ?? 0, textboxes: byRole.textbox ?? 0, selects: byRole.combobox ?? 0,
      submits: submits.length, postSubmits: posts.length, secretFields: secrets.length, sensitiveForms: sensitiveForms.length, commitControls: commit.length,
      accountOrPayment: secrets.length || sensitiveForms.length ? 1 : 0 },
    labels,
  };
}

export async function run(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const url = String(ctx.url ?? process.env.LOCAI_SITE0_URL ?? SITE0_URL);
  if (!/^https:\/\//.test(url) && !ctx.twin) return { status: 'fail', code: 'NOT_HTTPS' };
  if (!ctx.twin) await quitLauncherBrowser(ctx);   // one LocAI Browser window on screen
  const sup = createNativeSupervisor({ selfRoot: ctx.root, mode: ctx.twin ? 'fixture' : 'native', ...(ctx.twin ? { platform: 'linux', browserLoopback: true } : {}) });
  const call = async (op, args = {}) => { try { const o = await sup.invoke('browser', 'browser', op, args, { deadlineMs: 30000 }); return { ok: true, result: o.result }; } catch (e) { return { ok: false, code: String(e?.code ?? 'error') }; } };
  try {
    ctx.event?.('starting LocAI Browser');
    await sup.ensure('browser');
    const opened = await call('open', { url, taskId: `site0-${Date.now()}` });
    if (!opened.ok) return { status: 'fail', code: `OPEN_${opened.code.toUpperCase().replace(/\W+/g, '_')}` };
    await call('show');   // Ty watches: her window comes forward on the page
    const ob = await call('observe');
    if (!ob.ok) return { status: 'fail', code: 'OBSERVE_FAILED' };
    const s = site0Summary(ob.result.elements);
    const metrics = { pagesRead: 1, pressed: 0, ...s.metrics, truncated: ob.result.truncated ? 1 : 0 };
    ctx.out?.write?.(`site-0: ${metrics.controls} controls (${metrics.buttons} buttons, ${metrics.links} links, ${metrics.textboxes} text fields, ${metrics.selects} menus); ${metrics.submits} submit a form, ${metrics.postSubmits} by POST; ${metrics.commitControls} are Commit by the rules; ${metrics.accountOrPayment ? 'an account or payment step is on this page: she stopped here' : 'no account or payment field on this page'}. Nothing was pressed.\n`);
    return { status: 'pass', code: metrics.accountOrPayment ? 'STOPPED_AT_ACCOUNT_OR_PAYMENT' : 'READ_FIRST_PAGE', metrics, detail: { labels: s.labels } };
  } finally { await sup.shutdown().catch(() => {}); }
}
