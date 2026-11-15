// v6.8.7.3 Gate 6 (pickup-b, D8): keeping an object, through the running launcher's /tai/objects routes.
//
// Works only with its own probe-marked object (name starts with `locai-probe-object-`, a 1×1 fixture PNG) and removes
// it; the owner's kept objects are never read beyond a count, changed or reported. The receipt carries counts,
// true/false and codes only, never a name, a note or a picture.
//
// Steps, each with its own failing code:
//   1. kept       POST /tai/objects/keep (the fixture PNG). KEEP_HTTP_… · NO_ID
//   2. refused    non-PNG bytes are refused with `not-png`. NON_PNG_ACCEPTED
//   3. listed     it is in /tai/objects/list. NOT_LISTED
//   4. recalled   /tai/objects/find by its name returns it. NOT_FOUND · FOUND_ANOTHER
//   5. same bytes /tai/objects/get returns the fixture byte for byte. IMAGE_CHANGED
//   6. deleted    /tai/objects/delete removes it; its folder is gone on disk. NOT_DELETED · FILES_LEFT
//   Cleanup       every probe-marked object is removed; the owner's count is unchanged. LEFT_BEHIND · OWNER_COUNT_CHANGED
// Start LocAI first: without it the probe is NOT RUN (LOCAI_NOT_RUNNING), never PASS.
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { launcher } from './launcher-client.mjs';

export const PROBE_PREFIX = 'locai-probe-object-';
/** A 1×1 PNG. */
export const FIXTURE_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const NOT_PNG = Buffer.from('this is not a picture of anything').toString('base64');
export const isProbeObject = (o) => typeof o?.name === 'string' && o.name.startsWith(PROBE_PREFIX);
const code = (prefix, r) => `${prefix}_HTTP_${r.status || (r.timeout ? 'TIMEOUT' : 'ERROR')}`;

async function listAll(ctx) { const r = await launcher(ctx, '/tai/objects/list'); return r.ok && Array.isArray(r.body.objects) ? r.body.objects : null; }
/** Remove every probe-marked object; how many are left after (null when the list could not be read). */
export async function cleanUp(ctx) {
  const all = await listAll(ctx);
  if (!all) return { removed: 0, leftBehind: null };
  let removed = 0;
  for (const o of all.filter(isProbeObject)) { const r = await launcher(ctx, '/tai/objects/delete', { id: o.id }); if (r.ok && r.body.removed) removed++; }
  const after = await listAll(ctx);
  return { removed, leftBehind: after ? after.filter(isProbeObject).length : null };
}

export async function run(ctx) {
  const st = await launcher(ctx, '/tai/objects/status');
  if (st.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (st.status === 404) return { status: 'fail', code: 'OBJECTS_ROUTE_MISSING' };
  if (!st.ok) return { status: 'fail', code: code('STATUS', st) };
  const dir = typeof st.body.path === 'string' && isAbsolute(st.body.path) ? st.body.path : null;

  const leftover = await cleanUp(ctx).catch(() => ({ removed: 0 }));
  const ownerBefore = ((await listAll(ctx)) ?? []).filter((o) => !isProbeObject(o)).length;
  const name = `${PROBE_PREFIX}${ctx.nonce ?? randomBytes(6).toString('hex')} brass capo`;
  const metrics = { leftoverAtStart: leftover.removed ?? 0, kept: false, nonPngRefused: false, listed: false, recalled: false, sameBytes: false, deleted: false, filesGone: false, filesCheckedOnDisk: false, ownerCountUnchanged: false, leftBehind: -1, keepMs: 0 };
  let out = null, id = null;
  try {
    const t0 = Date.now();
    const k = await launcher(ctx, '/tai/objects/keep', { name, notes: 'A probe fixture, removed straight after.', front: FIXTURE_PNG });
    metrics.keepMs = Date.now() - t0;
    if (!k.ok) { out = { status: 'fail', code: code('KEEP', k) }; return out; }
    id = k.body.object?.id;
    if (typeof id !== 'string') { out = { status: 'fail', code: 'NO_ID' }; return out; }
    metrics.kept = true;

    const bad = await launcher(ctx, '/tai/objects/keep', { name: `${PROBE_PREFIX}not-a-png`, front: NOT_PNG });
    metrics.nonPngRefused = bad.status === 422 && bad.body.code === 'not-png';
    if (!metrics.nonPngRefused) { out = { status: 'fail', code: 'NON_PNG_ACCEPTED' }; return out; }

    metrics.listed = ((await listAll(ctx)) ?? []).some((o) => o.id === id);
    if (!metrics.listed) { out = { status: 'fail', code: 'NOT_LISTED' }; return out; }

    const f = await launcher(ctx, '/tai/objects/find', { query: `my ${name}` });
    if (!f.ok) { out = { status: 'fail', code: code('FIND', f) }; return out; }
    if (!f.body.found) { out = { status: 'fail', code: 'NOT_FOUND' }; return out; }
    metrics.recalled = f.body.object?.id === id;
    if (!metrics.recalled) { out = { status: 'fail', code: 'FOUND_ANOTHER' }; return out; }

    const g = await launcher(ctx, '/tai/objects/get', { id });
    metrics.sameBytes = g.ok && g.body.front === FIXTURE_PNG && g.body.back === null;
    if (!metrics.sameBytes) { out = { status: 'fail', code: g.ok ? 'IMAGE_CHANGED' : code('GET', g) }; return out; }

    const d = await launcher(ctx, '/tai/objects/delete', { id });
    metrics.deleted = d.ok && d.body.removed === true && d.body.filesLeft === 0;
    if (!metrics.deleted) { out = { status: 'fail', code: d.ok ? 'NOT_DELETED' : code('DELETE', d) }; return out; }
    const after = await launcher(ctx, '/tai/objects/get', { id });
    const stillListed = ((await listAll(ctx)) ?? [{ id }]).some((o) => o.id === id);
    metrics.filesCheckedOnDisk = !!dir && existsSync(dir);
    metrics.filesGone = after.status === 404 && !stillListed && (!metrics.filesCheckedOnDisk || !existsSync(join(dir, id)));
    if (!metrics.filesGone) { out = { status: 'fail', code: 'FILES_LEFT' }; return out; }
    out = { status: 'pass', code: 'OBJECT_KEPT_RECALLED_DELETED' };
    return out;
  } finally {
    const c = await cleanUp(ctx).catch(() => ({ leftBehind: null }));
    metrics.leftBehind = c.leftBehind ?? -1;
    const ownerAfter = ((await listAll(ctx).catch(() => null)) ?? null);
    metrics.ownerCountUnchanged = ownerAfter !== null && ownerAfter.filter((o) => !isProbeObject(o)).length === ownerBefore;
    if (out) {
      out.metrics = metrics;
      if (out.status === 'pass' && c.leftBehind !== 0) { out.status = 'fail'; out.code = 'LEFT_BEHIND'; }
      else if (out.status === 'pass' && !metrics.ownerCountUnchanged) { out.status = 'fail'; out.code = 'OWNER_COUNT_CHANGED'; }
    }
  }
}
