// Probe (os-check): the state of Remote access (LocAI's own switch, paired-device count) and whether Tailscale is running.
// Read only: it never turns Remote access on, never pairs, and prints no address, name or login.
import { launcher } from './launcher-client.mjs';

export async function run(ctx) {
  const r = await launcher(ctx, '/tai/remote/state');
  if (r.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!r.ok) return { status: 'fail', code: `HTTP_${r.status || 'ERROR'}` };
  const exec = ctx.exec ?? (() => ({ status: 1, stdout: '' }));
  let tailscaleFound = false, tailscaleRunning = false;
  for (const bin of ['tailscale', '/Applications/Tailscale.app/Contents/MacOS/Tailscale']) {
    const s = exec(bin, ['status', '--json']);
    if (s?.status === 0 || s?.stdout) { tailscaleFound = true; try { tailscaleRunning = JSON.parse(String(s.stdout)).BackendState === 'Running'; } catch { /* not JSON */ } break; }
  }
  const b = r.body ?? {};
  const metrics = { remoteEnabled: b.enabled === true, remoteListening: b.listening === true, remoteDevices: Array.isArray(b.devices) ? b.devices.length : 0, remoteRelayOnline: b.relayOnline === true, remoteLoadError: !!b.loadError, tailscaleFound, tailscaleRunning };
  // Remote access on while Tailscale is not running is the state to notice after an upgrade (the login can need redoing).
  if (metrics.remoteEnabled && tailscaleFound && !tailscaleRunning) return { status: 'fail', code: 'REMOTE_ON_TAILSCALE_NOT_RUNNING', metrics };
  return { status: 'pass', code: metrics.remoteEnabled ? 'ON' : 'OFF', metrics };
}
