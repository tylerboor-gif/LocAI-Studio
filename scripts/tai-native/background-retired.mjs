// ── scripts/tai-native/background-retired.mjs (v6.8.6.5 Gate 1b) — Background presence is removed ──
//
// The v6.8.5 background layer (a calendar watch queueing reminders for Test Lab) is replaced by calendar-relative triggers
// (v6.8.6.3 Gate G, src/utils/tai/triggers/). What is left is one read-only route, so the browser can show a one-time
// notice when the owner had Background presence switched on:
//
//   GET /tai/retired/background-presence    {wasOn}   reads `.locai/tai/background/state.json`; never writes or deletes it
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { guardRequest } from '../locai-local-services.mjs';

export const backgroundDirFor = (selfRoot) => join(selfRoot, '.locai', 'tai', 'background');

/** Whether the retired layer's saved state had Background presence on. A missing or unreadable file is "off". */
export function backgroundPresenceWasOn(dir) {
  try { return JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8'))?.alwaysOn === true; } catch { return false; }
}

export function createBackgroundRetiredRoute({ dir }) {
  return {
    handle(url, req, json) {
      if (url.pathname !== '/tai/retired/background-presence') return false;
      const g = guardRequest(req, { mutating: false });
      if (!g.ok) { json(g.code, { error: g.error }); return true; }
      if (req.method !== 'GET') { json(405, { error: 'read only' }); return true; }
      json(200, { wasOn: backgroundPresenceWasOn(dir) });
      return true;
    },
  };
}
