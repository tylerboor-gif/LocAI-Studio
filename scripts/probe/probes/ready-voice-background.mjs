// Probe (v6.8.6.6 ready-a, Gate 1a step 4): a reply while the Shelf is being read. The probe re-scans the owner's
// existing Shelf folders on the launcher (a read-only walk, the same one indexing uses) in a loop while it speaks a fixed
// sentence in the app's selected voice. No Shelf folder → NOT_EXERCISED. Numbers only; nothing is added or changed.
import { launcher } from './launcher-client.mjs';
import { selectedVoice, speak, stepMetrics, judge, STEP_TEXT, runReplyId } from './ready-voice-lib.mjs';

export async function run(ctx) {
  const v = await selectedVoice(ctx);
  if (v.notRun) return v.notRun;
  if (!v.isPocket) return { status: 'fail', code: 'APP_VOICE_NOT_POCKET' };
  const st = await launcher(ctx, '/tai/shelf/status');
  const folders = (st.body?.folders ?? []).filter(x => x.state !== 'revoked' && x.id);
  if (!folders.length) return { status: 'not-run', code: 'NO_SHELF_FOLDER' };
  let scanning = true, scans = 0;
  const load = (async () => { while (scanning) { for (const fo of folders) { if (!scanning) break; await launcher(ctx, '/tai/shelf/scan', { id: fo.id }, 60_000); scans++; } } })();
  const s = await speak(ctx, { voiceId: v.voiceId, text: STEP_TEXT.background, replyId: runReplyId('ready-a-4') });
  scanning = false; await load;
  const j = judge('background', { rec: s.rec, exercised: scans > 0 });
  return { status: j.status, code: j.status === 'pass' ? 'OK' : `S4_${j.code}`, metrics: { s4ShelfScansDuring: scans, ...stepMetrics('s4', v.voiceId, s.rec) } };
}
