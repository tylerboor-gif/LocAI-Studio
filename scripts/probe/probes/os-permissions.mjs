// Probe (os-check): the state of each macOS permission LocAI uses, read from the running apps' own manifests (no prompt, nothing
// is requested or changed). After an OS upgrade macOS can reset some of them: the diff against the earlier run shows which.
// States are numbers so a receipt can carry them: 0 unknown · 1 not asked · 2 granted · 3 denied · 4 restricted · 5 write only
// · 6 limited · 7 asked on first use (Automation has no "ask" API: macOS asks when Mail is first scripted).
import { launcher } from './launcher-client.mjs';

export const PERMISSION_STATE = Object.freeze({ unknown: 0, 'not-requested': 1, 'not-determined': 1, granted: 2, authorized: 2, denied: 3, restricted: 4, 'write-only': 5, limited: 6, 'asked-on-first-use': 7 });
const KEYS = [['microphone', 'mic'], ['camera', 'camera'], ['screen', 'screen'], ['calendar', 'calendar'], ['reminders', 'reminders'], ['contacts', 'contacts'], ['automation', 'automation']];

export function permissionStates(caps) {
  const found = {};
  for (const app of Object.values(caps?.apps ?? {})) for (const m of app?.modules ?? []) {
    const p = m?.permission;
    if (p && typeof p === 'object') for (const [k] of KEYS) if (typeof p[k] === 'string' && !(k in found)) found[k] = String(p[k]);
  }
  return found;
}

export async function run(ctx) {
  const caps = await launcher(ctx, '/tai/native/capabilities?ensure=1&fresh=1', undefined, 90_000);
  if (caps.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!caps.ok) return { status: 'fail', code: `HTTP_${caps.status || 'ERROR'}` };
  const found = permissionStates(caps.body), metrics = {};
  let granted = 0, needsAttention = 0;
  for (const [k, short] of KEYS) {
    const state = PERMISSION_STATE[found[k] ?? 'unknown'] ?? 0;
    metrics[`${short}State`] = state;
    if (state === 2 || state === 6 || state === 5) granted++; else if (state === 3 || state === 4 || state === 1) needsAttention++;
  }
  metrics.permissionsGranted = granted; metrics.permissionsNeedAttention = needsAttention;
  const apps = Object.values(caps.body?.apps ?? {});
  if (!apps.length || apps.some(a => a?.state !== 'ready')) return { status: 'fail', code: 'NATIVE_APPS_NOT_READY', metrics };
  return { status: 'pass', code: 'OK', metrics };
}
