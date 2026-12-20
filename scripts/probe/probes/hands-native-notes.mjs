// ── scripts/probe/probes/hands-native-notes.mjs (v6.8.8.9 session 6, H5) — her hands in Notes itself, no model and no cloud ──
//
// Stage `hands-front`, step `hands-native-notes` (about one minute, one y, no model call, no private-cloud call, $0). The
// Notes-like page of session 5 (hands-front.mjs, step 13) is a page in LocAI's practice Chrome, so nothing was known of Notes
// itself. Here the probe makes a practice note in Notes named as LocAI's (AppleScript, the probe's own act, before her hands
// begin), shows it, and clicks nothing in it; she finds where to type herself (as "Type milk and eggs in notes." asks), types
// one made-up line, and reads it back. The numbers are session 5's H1 numbers (the readiness code, places, the walk's ms, the
// write's AX code and the read-back's reads; hands-front.mjs typingNumbers).
// Her limits hold: Accessibility only, no made-up key or mouse event, his input stops her. She never deletes: deleting the
// practice note is a delete, which keeps its own card, so the probe does not remove it; it names the note for him to delete.
// Notes on his never-touch list: the step is not run (he says so at the question, since that list lives in LocAI's page).
// Nothing of his is read into the receipt: numbers and flags only.
import { execFile } from 'node:child_process';
import { launcher, sleep as wait } from './launcher-client.mjs';
import { senses, typingNumbers } from './hands-front.mjs';

export const NOTES = 'com.apple.Notes';
/** The practice note's name: LocAI's, so he knows it is the probe's (and deletes it). */
export const PRACTICE_NOTE = 'LocAI practice note (probe, made up)';
export const NATIVE_LINE = 'Probe line: typed into a made-up note by her.';
const say = (ctx, t) => { try { (ctx.out ?? process.stdout).write(`${t}\n`); } catch { /* no terminal */ } };
const runCmd = (cmd, args) => new Promise(resolve => execFile(cmd, args, { timeout: 20000 }, (err, stdout) => resolve({ ok: !err, out: String(stdout ?? '') })));
/** The AppleScript that makes and shows the practice note (its body is the note's name only). Pure. */
export const makeNoteScript = (name = PRACTICE_NOTE) => [
  'tell application "Notes"', 'activate', `set n to make new note at folder "Notes" of default account with properties {name:${JSON.stringify(name)}, body:${JSON.stringify(name)}}`, 'show n', 'end tell'];

export async function run(ctx) {
  const sh = ctx.run ?? runCmd, m = {};
  const caps = await launcher(ctx, '/tai/native/capabilities');
  if (caps.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (caps.body?.apps?.senses?.state !== 'ready') return { status: 'not-run', code: 'SENSES_NOT_READY' };
  const av = await senses(ctx, 'hands', 'availability');
  if (!av.ok || av.result?.permission !== 'granted') return { status: 'not-run', code: 'ACCESSIBILITY_NOT_GRANTED' };
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  const yes = String(await ctx.ask(`This check makes a practice note in Notes named "${PRACTICE_NOTE}", shows it and clicks nothing in it; her hands find where to type and type one made-up line, then read it back. She never deletes, so delete that note yourself afterwards. If Notes is on your never-touch list, answer n. Then press y and leave the mouse and keyboard alone until it says it is done (about one minute). Start? (y/n) `) ?? '').trim().toLowerCase();
  if (yes !== 'y' && yes !== 'yes') return { status: 'not-run', code: 'OWNER_SKIPPED_OR_NEVER_TOUCH' };
  const made = await sh('osascript', makeNoteScript().flatMap(l => ['-e', l]));
  m.notesNativeMade = made.ok;
  if (!made.ok) return { status: 'not-run', code: 'NOTES_NOTE_NOT_MADE', metrics: m };
  await wait(2500);
  const t = await senses(ctx, 'hands', 'target', { app: 'Notes', own: { origin: 'http://127.0.0.1:1', title: '' }, neverTouch: [], pausedSeeds: [] });
  const pid = Number(t.result?.pid ?? 0);
  m.notesNativeBound = t.ok && t.result?.bundleId === NOTES;
  // One typing with its own lease (acquire, one insert, release), as hands-front's typeOnce.
  const taskId = `probe-notes-native-${Date.now().toString(36)}`, bind = { purpose: 'app-typing', taskId, taskRevision: 0, target: '', pid, bundleId: NOTES };
  const ga = pid > 0 ? await launcher(ctx, '/tai/native/consent/grant', { capability: 'hands-app-type', purpose: 'app-typing', bind: { operation: 'acquire', ...bind } }) : { ok: false };
  const lease = ga.ok ? await senses(ctx, 'handsExecutor', 'acquire', { ...bind, own: { origin: 'http://127.0.0.1:1', title: '' }, neverTouch: [], pausedSeeds: [] }, { consentRef: ga.body?.consentRef, deadlineMs: 25000 }) : { ok: false, code: 'no-grant' };
  let typed = { ok: false, code: 'no-lease' };
  if (lease.ok) {
    const st = { purpose: 'app-typing', taskId, taskRevision: 0, target: lease.result.target, leaseId: lease.result.leaseId, actionId: `${taskId}:0`, intentRef: `${taskId}:0`, value: NATIVE_LINE };
    const gi = await launcher(ctx, '/tai/native/consent/grant', { capability: 'hands-app-type', purpose: 'app-typing', bind: { operation: 'insert', ...st } });
    typed = gi.ok ? await senses(ctx, 'handsExecutor', 'insert', st, { consentRef: gi.body?.consentRef }) : { ok: false, code: 'no-grant' };
    await senses(ctx, 'handsExecutor', 'release', {});
  }
  const attempt = { lease, typed };
  m.notesNativePlaced = lease.ok === true && (lease.result?.placedCursor === true || lease.result?.role === 'AXTextArea');
  m.notesNativeTyped = typed.ok === true && typed.result?.readBack === true;
  Object.assign(m, typingNumbers('notesNative', attempt));
  /* v6.8.8.9 s7 (H2). Cause (Ty's 12-18 receipt: the step took 242 s): a step's time in the receipt counts the time its
     question waited for his answer, and its own work is bounded apart from that (now 60 s, probe-list.json). The wait for
     him is its own number, so the next receipt says which it was. */
  if (typeof ctx.waitedForTyMs === 'function') m.notesNativeTyWaitMs = Math.round(ctx.waitedForTyMs());
  say(ctx, `The practice note "${PRACTICE_NOTE}" is still in Notes: delete it yourself (she never deletes).`);
  if (!m.notesNativeBound) return { status: 'fail', code: 'NOTES_NOT_BOUND', metrics: m };
  return { status: m.notesNativeTyped ? 'pass' : 'fail', code: m.notesNativeTyped ? 'NOTES_NATIVE_TYPED' : 'NOTES_NATIVE_NOT_TYPED', metrics: m };
}
