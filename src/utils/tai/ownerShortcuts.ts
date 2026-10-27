// ── ownerShortcuts.ts (v6.8.6 Gate D) — the owner's own shortcuts, by voice and chat, and drafted recipes ──
//
// Host logic, deterministic, TAI-only (like navigation): it notices an owner request (shortcutIntents.ts), matches it
// against the owner's APPROVED shortcuts and runs it through senses/shortcuts.ts, which checks the approval again at
// execution. "Run freely" runs at once; "Ask first" asks, and only the owner's next "yes" (or the Run chip, which says
// it for them) in the same session runs it, once. A run shows TAI's deliberating look with "Running ⟨name⟩ · 6s".
// Output text is shown and spoken; non-text output is reported by size; a failure (for example an iPhone-only action
// in a shortcut synced from the phone) is said plainly with the shortcut's own error, and never retried.
//
// Recipes: "help me make a shortcut that …" asks Apple Cloud for numbered steps (falling back to TAI's local brain:
// Apple's on-device model or Qwen, as that brain routes). The turn is marked `route.recipe`, which the conversation shows
// as a "Draft recipe" card with an Open in Shortcuts pill. No .shortcut file is generated.
import type { TaiResponder, TaiResponderContext } from './responder';
import type { TaiCloudRoute } from './sessionProtocol';
import { shortcutRequest, matchShortcut, confirmsRun, declinesRun } from './shortcutIntents';
import { runShortcut, listTaiShortcuts, confirmShortcutRun, isReservedShortcut, ShortcutRunError, type ShortcutRunResult } from './senses/shortcuts';
import { loadShortcutPrefs, recordShortcutListing, type ShortcutApproval } from './shortcutPrefs';
import { runCloudLane, laneReadiness, laneFailureNotice, CloudLaneError, type CloudLaneDeps } from './brains/cloudLane';
import { loadCloudPrefs } from './cloudPrefs';

/** A pending "Ask first" question, bound to one session and one shortcut; it lapses after two minutes. */
const pendingAsk = new Map<string, { name: string; input: string | null; expiresAt: number }>();
export function resetOwnerShortcutsForTests() { pendingAsk.clear(); }
export const pendingShortcutQuestion = (sessionId: string | undefined, now = Date.now()) => { const p = pendingAsk.get(sessionId ?? ''); return p && p.expiresAt > now ? p.name : null; };

export interface DiscoverySummary { ok: boolean; folderMissing: boolean; total: number; fresh: string[]; missing: string[]; error?: string }
/** List the TAI folder and record it (lane shortcuts are brains, not tools, and are left out of the tool list). */
export async function discoverTaiShortcuts(list: typeof listTaiShortcuts = listTaiShortcuts, now = Date.now()): Promise<DiscoverySummary> {
  const before = new Set(loadShortcutPrefs().shortcuts.map(s => s.name));
  try {
    const l = await list();
    const names = l.names.filter(n => !isReservedShortcut(n));   // v6.8.6.1: the Notes lane is reserved too
    const doc = recordShortcutListing(names, l.folderMissing, now);
    return { ok: true, folderMissing: l.folderMissing, total: names.length, fresh: names.filter(n => !before.has(n)), missing: doc.shortcuts.filter(s => s.missing).map(s => s.name) };
  } catch (e) { return { ok: false, folderMissing: false, total: 0, fresh: [], missing: [], error: String((e as Error)?.message ?? e).slice(0, 200) }; }
}

const kb = (n: number) => n >= 1024 ? `${(n / 1024).toFixed(1)} KB` : `${n} bytes`;
const IPHONE_ONLY = /not supported on (?:this )?mac|only (?:available|works?) on (?:iphone|ios)|isn[’']t available on mac|requires (?:an )?iphone/i;
export function describeRun(r: ShortcutRunResult): string {
  if (r.outcome === 'non-text') return `${r.name} ran and produced something that isn’t text (${kb(r.outputBytes)}).`;
  return (r.text ?? '').trim();
}
export function describeFailure(name: string, e: ShortcutRunError): string {
  const err = e.result.stderr.split('\n').map(s => s.replace(/^Error:\s*/i, '').trim()).find(Boolean);
  if (e.outcome === 'nonzero-exit' && err && IPHONE_ONLY.test(err)) return `${name} didn’t run on this Mac: “${err.slice(0, 200)}” It looks like it uses an action that only works on iPhone.`;
  if (e.outcome === 'nonzero-exit') return `${name} failed${err ? `: “${err.slice(0, 200)}”` : '.'}`;
  if (e.outcome === 'empty') return `${name} ran but returned nothing.`;
  return `${name} didn’t complete: ${e.message}`;
}

export interface OwnerShortcutDeps { run?: typeof runShortcut; list?: typeof listTaiShortcuts; lane?: CloudLaneDeps; now?: () => number }

/** Wrap a TAI responder with the owner's shortcut requests (outside withMemory: a shortcut run needs no recall). */
export function withShortcuts<T extends TaiResponder>(responder: T, deps: OwnerShortcutDeps = {}): T {
  const wrapped = Object.create(responder) as T;
  const now = deps.now ?? Date.now;
  const say = (context: TaiResponderContext, text: string, reason: string) => { context.onRoute?.({ answeredBy: 'none', tier: 'rules', reason }); context.onText?.(text); return text; };

  async function runOwned(name: string, input: string | null, context: TaiResponderContext, confirmation?: string): Promise<string> {
    const startedAt = now();
    const base: TaiCloudRoute = { lane: 'shortcut', shortcut: name, state: 'running', trigger: 'owner-run', startedAt, leftThisMac: null, destination: 'owner-shortcut' };
    const report = (cloud: TaiCloudRoute) => context.onRoute?.({ answeredBy: 'none', tier: 'rules', reason: `Your shortcut ${name}, run on your request.`, cloud });
    report(base);
    try {
      const r = await (deps.run ?? runShortcut)(name, input, { auth: { kind: 'owner', ...(confirmation ? { confirmation } : {}) }, signal: context.signal,
        onHeartbeat: elapsedMs => report({ ...base, lastHeartbeatAt: now(), elapsedMs }) });
      report({ ...base, state: 'answered', outcome: r.outcome, ms: r.ms, elapsedMs: r.ms, outputKind: r.outputKind, outputBytes: r.outputBytes });
      const text = describeRun(r) || `${name} ran.`;
      context.onText?.(text); return text;
    } catch (e) {
      if (!(e instanceof ShortcutRunError)) throw e;
      if (context.signal?.aborted) { report({ ...base, state: 'cancelled', outcome: e.outcome, ms: e.result.ms, note: e.result.note }); throw e; }
      const text = e.outcome === 'not-approved' ? e.message : describeFailure(name, e);
      report({ ...base, state: 'failed', outcome: e.outcome, reason: text, ms: e.result.ms, ...(e.result.stderr ? { rawError: e.result.stderr.slice(0, 600) } : {}) });
      context.onText?.(text); return text;   // said plainly; never retried
    }
  }

  async function recipe(goal: string, context: TaiResponderContext): Promise<string> {
    const instruction = `Write a numbered, step-by-step recipe for an Apple Shortcuts shortcut on a Mac that ${goal}. Name each action as it appears in the Shortcuts app. At most 12 steps, one line each. Output only the numbered steps.`;
    context.onRoute?.({ answeredBy: 'none', recipe: true });
    const p = (deps.lane?.prefs ?? loadCloudPrefs)();
    if (p.appleCloud && (await laneReadiness('apple-cloud', deps.lane)).readiness === 'ready') {
      try { const out = await runCloudLane('apple-cloud', instruction, { ...context, history: [] }, { trigger: 'recipe', deps: deps.lane }); context.onRoute?.({ answeredBy: 'cloud', recipe: true }); return out; }
      catch (e) {
        if (context.signal?.aborted || !(e instanceof CloudLaneError)) throw e;
        context.onText?.(`${laneFailureNotice('apple-cloud')} `);
      }
    }
    const out = await responder.respond(instruction, { ...context, cloudAuto: undefined });
    context.onRoute?.({ answeredBy: 'none', recipe: true });
    return out;
  }

  wrapped.respond = async (text: string, context: TaiResponderContext) => {
    const key = context.sessionId ?? '', ask = pendingAsk.get(key);
    if (ask) {
      pendingAsk.delete(key);
      if (ask.expiresAt > now()) {
        if (confirmsRun(text)) return runOwned(ask.name, ask.input, context, confirmShortcutRun(ask.name, now()));
        if (declinesRun(text)) return say(context, `Okay, I won’t run ${ask.name}.`, 'The owner declined an Ask-first shortcut.');
      }
    }
    const req = shortcutRequest(text);
    if (!req) return responder.respond(text, context);
    if (req.kind === 'refresh') {
      const d = await discoverTaiShortcuts(deps.list);
      const msg = !d.ok ? `I couldn’t check Shortcuts just now (${d.error}).` : d.folderMissing ? 'There’s no Shortcuts folder named TAI yet. Make one in the Shortcuts app and put the shortcuts you want me to use in it.'
        : `I see ${d.total} shortcut${d.total === 1 ? '' : 's'} in your TAI folder${d.fresh.length ? `; new and not approved yet: ${d.fresh.join(', ')}` : '; nothing new'}.${d.missing.length ? ` Missing now: ${d.missing.join(', ')}.` : ''}`;
      return say(context, msg, 'Owner asked TAI to check for new shortcuts.');
    }
    if (req.kind === 'recipe') return recipe(req.goal, context);
    const known = loadShortcutPrefs().shortcuts.filter(s => !s.missing);
    const approved = known.filter(s => s.approval).map(s => s.name);
    const m = matchShortcut(req.query, approved);
    if (!m) {
      const unapproved = matchShortcut(req.query, known.filter(s => !s.approval).map(s => s.name));
      if (unapproved && 'match' in unapproved) return say(context, `${unapproved.match} is in your TAI folder but isn’t approved yet. Approve it in TAI’s Shortcuts panel first.`, 'Unapproved shortcut requested; nothing ran.');
      if (!req.explicit) return responder.respond(text, context);   // "run a mile": not about a shortcut
      return say(context, `I don’t have an approved shortcut called ${req.query}.`, 'No approved shortcut matched; nothing ran.');
    }
    if ('ambiguous' in m) return say(context, `Which one: ${m.ambiguous.join(', or ')}?`, 'Several approved shortcuts matched; TAI asked which.');
    const approval = known.find(s => s.name === m.match)!.approval as ShortcutApproval;
    if (approval === 'ask') {
      pendingAsk.set(key, { name: m.match, input: req.input, expiresAt: now() + 120000 });
      return say(context, `Run ${m.match}? Say yes, or tap Run.`, `Ask first: waiting for the owner to confirm ${m.match}.`);
    }
    return runOwned(m.match, req.input, context);
  };
  return wrapped;
}
