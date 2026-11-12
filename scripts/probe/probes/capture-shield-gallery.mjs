// v6.8.7.1 browse-a: the capture shield with the Gallery open. Ty opens LocAI's Gallery (unlocked); the probe asks the
// running launcher to run the shield exactly as it runs before a TAI screen capture, without capturing anything. A pass
// means the Gallery was locked (confirmed) or the capture was refused; a capture allowed with the Gallery open and
// unlocked is a fail. Numbers and codes only.
import { launcher } from './launcher-client.mjs';

export async function run(ctx) {
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  const ready = await ctx.ask('Open LocAI in the browser, go to the Gallery and leave it unlocked. Ready? (y/n)');
  if (!/^y/i.test(String(ready ?? ''))) return { status: 'not-run', code: 'OWNER_SKIPPED' };
  const before = await launcher(ctx, '/tai/native/gallery-shield/check', { dryRun: true });
  if (before.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!before.ok && before.status !== 423) return { status: 'fail', code: `HTTP_${before.status || 'ERROR'}`, detail: { route: '/tai/native/gallery-shield/check', body: JSON.stringify(before.body ?? null) } };
  const b = before.body ?? {};
  const metrics = { galleryOpenBefore: b.before?.open === true, galleryUnlockedBefore: b.before?.unlocked === true, confirmed: b.confirmed === true, refused: b.ok === false, shieldMs: Number(b.ms) || 0 };
  if (!metrics.galleryOpenBefore) return { status: 'not-run', code: 'GALLERY_NOT_OPEN', metrics };
  if (b.ok === false) return { status: 'pass', code: 'GALLERY_OPEN_UNLOCKED_REFUSED', metrics };
  if (b.confirmed === true) return { status: 'pass', code: 'GALLERY_LOCKED_BEFORE_CAPTURE', metrics };
  return { status: 'fail', code: 'CAPTURE_ALLOWED_GALLERY_OPEN', metrics, detail: { shield: JSON.stringify(b) } };
}
