// v6.8.7.3 D4 probe (stage pickup-a): a "Say" automation firing with no conversation open — Ty hears it and presses Enter.
//
// What it does, on the owner's Mac, against the running LocAI:
//  1. Checks LocAI is running and its trigger store knows "Say" (a launcher from before v6.8.7.3 refuses it).
//  2. Checks no TAI conversation holds LocAI Voice (if one does, asks Ty to end it and press Enter).
//  3. Saves a probe-owned automation that says one FIXED sentence (never the owner's words) at the next whole minute,
//     today only, with no other delivery, and turns it on. The real scheduler fires it; the LocAI window speaks it.
//  4. Asks Ty to press Enter when he hears it (n if nothing by two minutes), while it watches the run's record.
//  5. Deletes the probe automation whatever happened.
// Receipt (house rule 1): booleans, durations and codes only. No text, no voice name, no times of day.
import { launcher, sleep as realSleep } from './launcher-client.mjs';

export const SENTENCE = 'This is TIA. Your automation check worked.';
export const PROBE_NAME = 'Probe: Say check';
const pad = (n) => String(n).padStart(2, '0');
/** The next whole minute at least `leadMs` away (local time), as HH:MM, its weekday and its time in ms. */
export function nextMinute(now, leadMs = 25_000) {
  const d = new Date(now + leadMs); d.setSeconds(0, 0); d.setMinutes(d.getMinutes() + 1);
  return { time: `${pad(d.getHours())}:${pad(d.getMinutes())}`, day: d.getDay(), at: d.getTime() };
}
/** The run's outcome as a code (its summary text never leaves the Mac). */
export function runCode(run) {
  if (!run) return 'NO_RUN_RECORDED';
  if (run.status === 'done') return /^Said aloud/.test(run.summary ?? '') ? 'SPOKEN' : 'SPOKEN_UNCONFIRMED';
  if (run.status === 'missed') return 'MISSED_NO_WINDOW';
  if (run.status === 'held-quiet') return 'HELD_QUIET';
  if (run.status === 'stopped') return 'STOPPED';
  if (run.status === 'failed') return /voice wasn’t ready/.test(run.summary ?? '') ? 'NOT_SAID_VOICE_NOT_READY' : /LocAI Voice wasn’t available/.test(run.summary ?? '') ? 'NOT_SAID_VOICE_UNAVAILABLE' : 'NOT_SAID';
  return `RUN_${String(run.status ?? 'unknown').toUpperCase().replace(/[^A-Z]/g, '_')}`;
}

export async function run(ctx) {
  const sleep = ctx.sleep ?? realSleep, now = ctx.now ?? (() => Date.now());
  const metrics = { conversationOpen: false, saved: false, fired: false, ownerHeard: null };
  const view = await launcher(ctx, '/tai/triggers');
  if (view.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING', metrics };
  if (!view.ok) return { status: 'fail', code: `TRIGGERS_HTTP_${view.status || 'ERROR'}`, metrics };
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED', metrics };
  let st = await launcher(ctx, '/tai/speech/status');
  metrics.conversationOpen = st.body?.subscribed === true;
  if (metrics.conversationOpen) {
    await ctx.ask('A TIA conversation is open. End it (Stop session), keep the LocAI window open, then press Enter:');
    st = await launcher(ctx, '/tai/speech/status');
    if (st.body?.subscribed === true) return { status: 'not-run', code: 'CONVERSATION_STILL_OPEN', metrics };
  }
  const when = nextMinute(now());
  const saved = await launcher(ctx, '/tai/triggers/save', { name: PROBE_NAME, kind: 'schedule', schedule: { time: when.time, days: [when.day] }, action: { kind: 'say', text: SENTENCE }, delivery: { mac: false, remote: false, nextConversation: false }, allowEgress: false, standing: [], madeFor: 'test' });   // v6.8.8.8 s5 (Z3): never due in his conversation
  if (!saved.ok) return { status: 'fail', code: saved.status === 422 ? 'LAUNCHER_REFUSED_SAY_RESTART_LOCAI' : `SAVE_HTTP_${saved.status || 'ERROR'}`, metrics };
  const trigger = (saved.body?.triggers ?? []).find(t => t.name === PROBE_NAME && t.action?.kind === 'say');
  if (!trigger) return { status: 'fail', code: 'SAVED_TRIGGER_NOT_LISTED', metrics };
  metrics.saved = true;
  try {
    const on = await launcher(ctx, '/tai/triggers/enable', { id: trigger.id, enabled: true });
    if (!on.ok) return { status: 'fail', code: `ENABLE_HTTP_${on.status || 'ERROR'}`, metrics };
    // Watch the run's record while Ty listens.
    let record = null, done = false;
    const watch = (async () => {
      const until = when.at + 150_000;
      while (!done && now() < until) {
        const v = await launcher(ctx, '/tai/triggers');
        const r = (v.body?.runs ?? []).find(x => x.triggerId === trigger.id);
        if (r) { record = r; if (!['queued', 'running'].includes(r.status)) return; }
        await sleep(1000);
      }
    })();
    const answer = String(await ctx.ask([
      'Say automation check (pickup-a).',
      `In about ${Math.max(1, Math.round((when.at - now()) / 1000))} seconds TIA should say: "${SENTENCE}"`,
      'Keep the LocAI window open; no conversation needed. Press Enter when you hear it, or type n if nothing by two minutes (s to skip):',
    ].join('\n')) ?? '').trim().toLowerCase();
    const heard = (x) => x === '' || x === 'y' || x === 'yes' ? true : x === 'n' || x === 'no' ? false : null;
    metrics.ownerHeard = heard(answer);
    // Checkpoint A receipt (9ea94cd6): "heard" came 12 s after the question, before the sentence was due, so no run
    // existed yet and the step failed HEARD_BUT_NO_RUN_RECORDED. An answer before the due time is not an observation:
    // say so and ask once more.
    const runNow = async () => ((await launcher(ctx, '/tai/triggers')).body?.runs ?? []).find(x => x.triggerId === trigger.id) ?? null;
    if (metrics.ownerHeard === true && now() < when.at && !(record ??= await runNow())) {
      metrics.answeredBeforeDue = true;
      const again = String(await ctx.ask(`That was before it was due (about ${Math.max(1, Math.round((when.at - now()) / 1000))} seconds to go). Wait for TIA's voice, then press Enter (n if nothing by two minutes, s to skip):`) ?? '').trim().toLowerCase();
      metrics.ownerHeard = heard(again);
      if (metrics.ownerHeard === true && now() < when.at && !(record ??= await runNow())) { done = true; await watch; return { status: 'not-run', code: 'ANSWERED_BEFORE_IT_WAS_DUE', metrics }; }
    }
    if (metrics.ownerHeard !== null) { const settleBy = now() + 20_000; while (now() < settleBy && (!record || ['queued', 'running'].includes(record.status))) await sleep(500); }
    done = true; await watch;
    metrics.fired = !!record;
    const code = runCode(record);
    metrics.runCode = code;
    if (record && typeof record.scheduledFor === 'number' && typeof record.claimedAt === 'number') metrics.pickupDelayMs = Math.max(0, record.claimedAt - record.scheduledFor);
    if (record && typeof record.claimedAt === 'number' && typeof record.finishedAt === 'number') metrics.sayMs = Math.max(0, record.finishedAt - record.claimedAt);
    if (metrics.ownerHeard === null) return { status: 'not-run', code: 'OWNER_SKIPPED', metrics };
    if (metrics.ownerHeard && code === 'SPOKEN') return { status: 'pass', code: 'OWNER_HEARD_SAY', metrics };
    if (metrics.ownerHeard) return { status: 'fail', code: `HEARD_BUT_${code}`, metrics };
    return { status: 'fail', code: code === 'SPOKEN' ? 'RECORDED_SPOKEN_OWNER_HEARD_NOTHING' : code, metrics };
  } finally {
    await launcher(ctx, '/tai/triggers/delete', { id: trigger.id });
  }
}
