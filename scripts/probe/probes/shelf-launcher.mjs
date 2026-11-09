// Probe (v6.8.6.5 Gate 6, stage knowing-b): the running LocAI answers the Shelf routes. Posts counts and a code only: how
// many Shelf folders, how many active, paused and not available. Never a folder name, path or file name.
import { launcher } from './launcher-client.mjs';

export async function run(ctx) {
  const s = await launcher(ctx, '/tai/shelf/status');
  if (s.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!s.ok) return { status: 'fail', code: s.status ? `SHELF_HTTP_${s.status}` : 'SHELF_UNREACHABLE' };
  if (s.body?.policyRevision !== 'shelf@1' || !Array.isArray(s.body.folders)) return { status: 'fail', code: 'SHELF_SHAPE' };
  if (s.body.loadError) return { status: 'fail', code: 'SHELF_STATE_UNREADABLE' };
  const f = s.body.folders;
  const metrics = { folders: f.length, active: f.filter(x => x.state === 'active').length, paused: f.filter(x => x.state === 'paused').length, unavailable: f.filter(x => x.availability !== 'online').length };
  // A refused location must stay refused on the owner's Mac (the home folder itself), without saving anything.
  const home = await launcher(ctx, '/tai/shelf/preview', { path: '~' });
  if (home.ok || home.body?.reason !== 'refused-location') return { status: 'fail', code: 'HOME_NOT_REFUSED', metrics };
  return { status: 'pass', code: f.length ? 'OK' : 'OK_NO_FOLDERS_YET', metrics };
}
