// ── mac/commands.ts (v6.8.8.7 session 4, Gate H) — her hands on the Mac: the one place a Mac command is run ──
// A command comes from one of two readers: the on-device command read (router/commandRead.ts, H5 and C5: one small typed
// call to Apple's on-device model beside the routing decision) or the deep brain's turn tools (turn/tools.ts, run by
// turn/deepTools.ts). Either way it runs here, through the governed dispatcher (capabilities/dispatch.ts): the ability's
// "Asks first" or "On her own" pill decides, Activity records it, and LocAI says what it did in its own marked line (never
// a model's words). Nothing here leaves the Mac, so it works with Zero-egress on and with the private cloud at its limit.
//   · open an app (H1): `mac.app.open`, LocAI Senses' `apps` module. She opens; she never quits, hides or closes.
//   · play, pause, next, previous in Music, TV or Spotify (H2): `mac.media.control`, LocAI Senses' `media` module.
//   · one of his approved shortcuts (H3): his existing Ask-first path (ownerShortcuts.ts askShortcutRun): every run is
//     confirmed with its exact input, as it always has been. No new approval path. v6.8.8.7 s5 (F8): one he lets run
//     freely (it only looks up or creates) runs at once (ownerShortcuts.ts askOrRunShortcut).
//   · v6.8.8.7 s5 (F6): up to two commands in one message, in his order (runMacCommands), said in one marked line.
// "Asks first": she asks in one line, and his next yes (the same reading the shortcuts use) runs exactly that, once.
import type { TaiResponder, TaiResponderContext } from '../responder';
import type { TaiTurnRoute } from '../sessionProtocol';
import { dispatchCapability, dispatchSnapshot, confirmCapabilityRun, registerCapabilityExecutor, type RequestedBy } from '../capabilities/dispatch';
import { policyNeedsAsk } from '../capabilities/policy';
import { nativeInvoke } from '../nativeClient';
import { confirmsRun, declinesRun } from '../shortcutIntents';
import { askOrRunShortcut } from '../ownerShortcuts';

import { MEDIA_APPS, MEDIA_ACTIONS, cleanAppName, type MacCommand, type MediaApp } from './macCommand';
import { setTimer, cancelTimer, timersNow, readTimers, leftLine, durationWords } from '../standing/timers';
export { MEDIA_APPS, MEDIA_ACTIONS, cleanAppName, type MacCommand, type MediaApp, type MediaAction } from './macCommand';
export const APP_OPEN_CAPABILITY = 'mac.app.open', MEDIA_CAPABILITY = 'mac.media.control';
/** v6.8.8.7 s4 (C1): his timers, LocAI's own (effect configure: they change nothing outside LocAI). */
export const TIMER_SET_CAPABILITY = 'timer.set', TIMER_CANCEL_CAPABILITY = 'timer.cancel';
type ActCommand = Exclude<MacCommand, { kind: 'shortcut' } | { kind: 'time_left' }>;
const MEDIA_NAME: Record<MediaApp, string> = { music: 'Music', tv: 'TV', spotify: 'Spotify' };

/* ── the two executors (the dispatcher runs them; nothing else does) ── */
registerCapabilityExecutor(APP_OPEN_CAPABILITY, async (args, { signal }) => {
  const name = cleanAppName(args.name);
  if (!name) throw new Error('Which app? Its name is needed.');
  const { result } = await nativeInvoke<{ opened: boolean; app?: string; ambiguous?: boolean; names?: string[] }>('senses', 'apps', 'open', { name }, { signal, deadlineMs: 15000 });
  return { value: result, evidence: { opened: result.opened === true, ...(result.app ? { app: result.app } : {}), ...(result.ambiguous ? { ambiguous: true } : {}) } };
});
registerCapabilityExecutor(MEDIA_CAPABILITY, async (args, { signal }) => {
  const app = String(args.app ?? ''), action = String(args.action ?? '');
  if (!(MEDIA_APPS as readonly string[]).includes(app) || !(MEDIA_ACTIONS as readonly string[]).includes(action)) throw new Error('She can play, pause, skip or go back in Music, TV or Spotify only.');
  const { result } = await nativeInvoke<{ done: boolean }>('senses', 'media', 'control', { app, action }, { signal, deadlineMs: 15000 });
  return { value: result, evidence: { done: result.done === true, app, action } };
});

registerCapabilityExecutor(TIMER_SET_CAPABILITY, async (args) => {
  const r = await setTimer(Number(args.minutes) * 60, typeof args.label === 'string' ? args.label : null);
  if (!r.ok) throw new Error(r.error);
  return { value: { timer: r.timer }, evidence: { seconds: Math.round((r.timer.endsAt - r.timer.setAt) / 1000), labelled: !!r.timer.label } };
});
registerCapabilityExecutor(TIMER_CANCEL_CAPABILITY, async (args) => {
  const r = await cancelTimer({ ...(typeof args.label === 'string' && args.label ? { label: args.label } : {}) });
  return { value: r, evidence: { cancelled: r.ok } };
});

/** The dispatcher's id and arguments for a command (a shortcut and "how long is left" have their own paths). Pure. */
export function commandCall(cmd: ActCommand): { id: string; args: Record<string, unknown>; asked: string; what: string } {
  if (cmd.kind === 'set_timer') { const w = durationWords(cmd.minutes * 60_000); return { id: TIMER_SET_CAPABILITY, args: { minutes: cmd.minutes, ...(cmd.label ? { label: cmd.label } : {}) }, asked: `Set a timer for ${w}?`, what: `Set ${cmd.label ? `a ${cmd.label} timer` : 'a timer'} for ${w}` }; }
  if (cmd.kind === 'cancel_timer') return { id: TIMER_CANCEL_CAPABILITY, args: { ...(cmd.label ? { label: cmd.label } : {}) }, asked: `Cancel ${cmd.label ? `the ${cmd.label} timer` : 'the timer'}?`, what: `Cancel ${cmd.label ? `the ${cmd.label} timer` : 'the timer'}` };
  if (cmd.kind === 'open_app') return { id: APP_OPEN_CAPABILITY, args: { name: cmd.name }, asked: `Open ${cmd.name}?`, what: `Open ${cmd.name}` };
  const app = MEDIA_NAME[cmd.app], verb = cmd.action === 'next' ? 'Skip to the next one' : cmd.action === 'previous' ? 'Go back to the previous one' : cmd.action === 'play' ? 'Play' : 'Pause';
  return { id: MEDIA_CAPABILITY, args: { app: cmd.app, action: cmd.action }, asked: `${verb} in ${app}?`, what: `${verb} in ${app}` };
}
/** LocAI's line for what happened. Pure. */
export function doneLine(cmd: ActCommand, value: Record<string, unknown> | null): string {
  if (cmd.kind === 'set_timer') { const t = value?.timer as { label?: string; endsAt: number; setAt: number } | undefined; const w = durationWords(t ? t.endsAt - t.setAt : cmd.minutes * 60_000); return t?.label ? `${t.label[0]!.toUpperCase()}${t.label.slice(1)} timer set for ${w}.` : `Timer set for ${w}.`; }
  if (cmd.kind === 'cancel_timer') {
    const r = value as { ok?: boolean; timer?: { label?: string }; error?: string; timers?: Array<{ label?: string }> } | null;
    if (r?.ok) return r.timer?.label ? `Cancelled the ${r.timer.label} timer.` : 'Cancelled the timer.';
    const list = r?.timers ?? [];
    return list.length > 1 ? `Which one: ${list.map(t => t.label || 'the one without a name').join(', or ')}?` : 'No timer is running.';
  }
  if (cmd.kind === 'open_app') {
    if (value?.ambiguous && Array.isArray(value.names) && value.names.length) return `Which one: ${(value.names as string[]).slice(0, 4).join(', or ')}?`;
    return `${String(value?.app ?? cmd.name)} is open.`;
  }
  const app = MEDIA_NAME[cmd.app];
  return cmd.action === 'play' ? `Playing in ${app}.` : cmd.action === 'pause' ? `Paused ${app}.` : cmd.action === 'next' ? `Next one in ${app}.` : `Back one in ${app}.`;
}

/** A pending "Asks first" question, bound to one conversation and one exact command; it lapses after two minutes. v6.8.8.7
 *  s5 (F6): with the commands still to run after it, in his order (each again by its own pill). */
const pending = new Map<string, { cmd: ActCommand; rest: MacCommand[]; expiresAt: number }>();
export const pendingMacCommand = (sessionId: string | undefined, now = Date.now()) => { const p = pending.get(sessionId ?? ''); return p && p.expiresAt > now ? p.cmd : null; };
export function resetMacCommandsForTests(): void { pending.clear(); }

export interface MacCommandDeps { dispatch?: typeof dispatchCapability; snapshot?: typeof dispatchSnapshot; now?: () => number; askShortcut?: typeof askOrRunShortcut }
type Step = { cmd: MacCommand; line: string; outcome: string };
/** LocAI's own marked line (never given to a model as hers or his), for one command or two in his order. */
function say(context: TaiResponderContext, line: string, steps: readonly Step[], by: RequestedBy, notRun: MacCommand | null = null): string {
  const [first, then] = steps;
  const via = by === 'owner-intent' ? 'read on this Mac' : "the deep brain's tool";
  context.onRoute?.({ answeredBy: 'none', host: { kind: 'status', whole: true }, macCommand: { kind: first!.cmd.kind, outcome: first!.outcome, by: by === 'owner-intent' ? 'command-read' : 'deep-brain',
      ...(then ? { then: { kind: then.cmd.kind, outcome: then.outcome } } : {}), ...(notRun ? { notRun: notRun.kind } : {}) },
    reason: steps.length > 1 ? `Two Mac commands (${first!.cmd.kind}, then ${then!.cmd.kind}), ${via}: LocAI ran each through the dispatcher in his order and said what happened.`
      : `A Mac command (${first!.cmd.kind}), ${via}: LocAI ran it through the dispatcher and said what happened.${notRun ? ` The next one (${notRun.kind}) was not run.` : ''}` } as TaiTurnRoute);
  context.onText?.(line);
  return line;
}

/** One command: run it, or say it asks first when its pill says so (`outcome: 'asked'`). Its line is returned, not said. */
async function step(cmd: MacCommand, context: TaiResponderContext, by: RequestedBy, deps: MacCommandDeps, confirmation?: string): Promise<Step> {
  if (cmd.kind === 'shortcut') {
    // F8: one he lets run freely runs now; any other asks on its own Ask-first path.
    const r = await (deps.askShortcut ?? askOrRunShortcut)(cmd.name, cmd.input ?? null, context);
    return { cmd, line: r.line, outcome: r.ran ? 'done' : 'asked' };
  }
  // C1: how long is left: a read of LocAI's own timers, said at once.
  if (cmd.kind === 'time_left') { await readTimers().catch(() => null); return { cmd, line: leftLine(timersNow(), (deps.now ?? Date.now)()), outcome: 'done' }; }
  const call = commandCall(cmd);
  if (!confirmation) {
    const c = (await (deps.snapshot ?? dispatchSnapshot)(call.id).catch(() => null))?.entries.find(e => e.id === call.id);
    if (c && c.readiness === 'ready' && c.enabled && policyNeedsAsk(c.approval.policy)) return { cmd, line: `${call.asked} Say yes, or no.`, outcome: 'asked' };
  }
  const run = await (deps.dispatch ?? dispatchCapability)<Record<string, unknown>>({ id: call.id, args: call.args, requestedBy: by, turnId: context.currentTurnId, sessionId: context.sessionId, signal: context.signal, why: call.what,
    ...(confirmation ? { confirmation } : {}) });
  if (context.signal?.aborted) throw new DOMException('Stopped', 'AbortError');
  if (run.status === 'ran') return { cmd, line: doneLine(cmd, run.result?.value ?? null), outcome: 'done' };
  const why = run.status === 'failed' ? String((run.error as Error | undefined)?.message ?? run.reason) : run.reason;
  return { cmd, line: `${call.what} didn't happen: ${why.replace(/\.$/, '')}.`, outcome: run.status };
}

/** v6.8.8.7 s5 (F6): up to two commands, in his order, each through the dispatcher with its own pill, said in one marked
 *  line. A command that asks first stops there: his yes runs it, then the rest (each by its own pill again). One that did
 *  not happen stops the rest (the next is recorded as not run). `confirmation` is his yes to the first. Never throws but
 *  for Stop. */
export async function runMacCommands(cmds: readonly MacCommand[], context: TaiResponderContext, by: RequestedBy = 'owner-intent', deps: MacCommandDeps = {}, confirmation?: string): Promise<string> {
  const list = cmds.slice(0, 2), steps: Step[] = [], now = deps.now ?? Date.now;
  let notRun: MacCommand | null = null;
  for (let i = 0; i < list.length; i++) {
    const s = await step(list[i]!, context, by, deps, i === 0 ? confirmation : undefined);
    steps.push(s);
    const next = list[i + 1] ?? null;
    if (s.outcome === 'asked') {
      // A Mac ability waits for his yes with what follows it; a shortcut's question is its own (the rest is not run).
      if (s.cmd.kind !== 'shortcut') pending.set(context.sessionId ?? '', { cmd: s.cmd as ActCommand, rest: next ? [next] : [], expiresAt: now() + 120_000 });
      else notRun = next;
      break;
    }
    if (s.outcome !== 'done') { notRun = next; break; }
  }
  return say(context, steps.map(x => x.line).join(' '), steps, by, notRun);
}
/** Run one Mac command, or ask first when its pill says so; returns LocAI's line (already said). Never throws but for Stop. */
export const runMacCommand = (cmd: MacCommand, context: TaiResponderContext, by: RequestedBy = 'owner-intent', deps: MacCommandDeps = {}, confirmation?: string): Promise<string> =>
  runMacCommands([cmd], context, by, deps, confirmation);

/** His answer to her "Asks first" question: yes runs exactly that command once (then the rest, in order); no says so;
 *  anything else goes on. */
export function withMacCommands<T extends TaiResponder>(responder: T, deps: MacCommandDeps = {}): T {
  const wrapped = Object.create(responder) as T;
  const now = deps.now ?? Date.now;
  wrapped.respond = async (text: string, context: TaiResponderContext) => {
    const key = context.sessionId ?? '', ask = pending.get(key);
    if (ask) {
      pending.delete(key);
      if (ask.expiresAt > now()) {
        const call = commandCall(ask.cmd);
        if (confirmsRun(text)) return runMacCommands([ask.cmd, ...ask.rest], context, 'owner-intent', deps, confirmCapabilityRun(call.id, call.args));
        if (declinesRun(text)) return say(context, `Okay, I won't.`, [{ cmd: ask.cmd, line: '', outcome: 'declined' }], 'owner-intent', ask.rest[0] ?? null);
      }
    }
    return responder.respond(text, context);
  };
  return wrapped;
}
