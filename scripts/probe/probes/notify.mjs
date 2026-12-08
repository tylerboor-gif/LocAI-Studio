// v6.8.8.6 Gate V (V3) notify-0: can a LocAI app ask for notification permission and post one local notification, with
// no paid Apple developer account? LocAI Senses (module "notify", NotifyModule.swift; signed with LocAI's own free identity
// or ad hoc) reads the permission, asks for it (macOS shows its Allow prompt the first time), and posts one notification
// with fixed text. Posted means macOS accepted it, not that a banner showed (Focus can hide it), so Ty is asked.
// No spend, no private-cloud call. Numbers, booleans and codes only.
import { invokeNative } from './native-client.mjs';
import { PERMISSION_STATE } from './os-permissions.mjs';

export const NOTIFY_STATE = Object.freeze({ ...PERMISSION_STATE, provisional: 8, ephemeral: 9 });
const state = (s) => NOTIFY_STATE[String(s ?? 'unknown')] ?? 0;
export const NOTIFY_ASK = 'LocAI Senses will now ask macOS for permission to show notifications and post one test notification titled “LocAI notification check”. If macOS asks, choose Allow. Ready? (y/n)';
export const NOTIFY_SEEN = 'Did a notification titled “LocAI notification check” from LocAI Senses appear (a banner, or in Notification Center)? (y/n)';

/** Ty's answer to NOTIFY_SEEN: yes, no, or anything else (unsure: not confirmed). Pure. */
export function seenAnswer(a) {
  const w = String(a ?? '').trim().toLowerCase();
  return /^(y|yes)$/.test(w) ? true : /^(n|no)$/.test(w) ? false : null;
}
/** The receipt's result from LocAI Senses' answer and Ty's. Pure. */
export function notifyResult(status, post, seen) {
  const p = post ?? {}, metrics = { permissionBefore: state(p.before ?? status?.permission), permissionAfter: state(p.after), granted: p.granted === true, posted: p.posted === true };
  if (Number.isFinite(p.askError)) metrics.askError = p.askError;
  if (Number.isFinite(p.postError)) metrics.postError = p.postError;
  if (!metrics.posted) {
    if (p.after === 'denied') return { status: 'fail', code: 'NOTIFY_PERMISSION_DENIED', metrics };
    return { status: 'fail', code: metrics.granted ? 'NOTIFY_POST_REFUSED' : 'NOTIFY_NOT_ALLOWED', metrics };
  }
  if (seen === null || seen === undefined) return { status: 'pass', code: 'NOTIFY_POSTED_NOT_CONFIRMED', metrics };
  metrics.shown = seen === true;
  return seen ? { status: 'pass', code: 'NOTIFY_POSTED_AND_SHOWN', metrics } : { status: 'fail', code: 'NOTIFY_POSTED_NOT_SHOWN', metrics };
}

export async function run(ctx) {
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  const before = await invokeNative(ctx, 'notify', 'status', {}, 15_000);
  if (before.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (before.body?.t !== 'result') return { status: 'fail', code: 'NOTIFY_MODULE_MISSING', detail: { code: String(before.body?.code ?? 'no-answer').slice(0, 40) } };
  const ready = await ctx.ask(NOTIFY_ASK);
  if (!/^y/i.test(String(ready ?? ''))) return { status: 'not-run', code: 'OWNER_SKIPPED', metrics: { permissionBefore: state(before.body.result?.permission) } };
  // The Allow prompt waits for Ty: a minute.
  const post = await invokeNative(ctx, 'notify', 'post', {}, 60_000);
  if (post.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (post.body?.t !== 'result') return { status: 'fail', code: 'NOTIFY_CALL_FAILED', detail: { code: String(post.body?.code ?? 'no-answer').slice(0, 40) } };
  const r = post.body.result ?? {};
  let seen = null;
  if (r.posted === true) seen = seenAnswer(await ctx.ask(NOTIFY_SEEN));
  return notifyResult(before.body.result, r, seen);
}
