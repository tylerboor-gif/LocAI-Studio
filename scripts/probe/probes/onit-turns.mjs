// v6.8.7.4 onit-0: the speed check. Ty runs it from Health (thirteen fixed questions, typed through the real
// conversation and spoken aloud); this step reports the five LIGHT turns: end of speech to first sound, where the time
// went between stages, who answered, replies never heard and why. Numbers and codes only.
import { launcher } from './launcher-client.mjs';
import { kindResult, loadScript, setScriptSince } from './onit-lib.mjs';

export const ASK = 'Speed check: in LocAI open Decision Lab → TAI\'s models → Health. On the "Feels fast" card press "Run the speed check" and let TAI answer all thirteen questions out loud (about five minutes; don\'t talk over him). When the card says "Done", answer y here (s to skip).';

export async function run(ctx) {
  const ping = await launcher(ctx, '/tai/telemetry/retention');
  if (ping.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  setScriptSince((ctx.now ?? Date.now)());
  const a = String(await ctx.ask(ASK) ?? '').trim().toLowerCase();
  if (a !== 'y' && a !== 'yes') return { status: 'not-run', code: 'OWNER_SKIPPED' };
  await new Promise((r) => setTimeout(r, ctx.settleMs ?? 4000));   // the last record reaches the store
  return kindResult(ctx, 'light', loadScript(ctx.root).filter((t) => t.kind === 'light').length);
}
