// v6.8.5.1 #57 — TAI's saved look in the launcher's versioned file (`.locai/tai/preferences/appearance.json`), the same
// pattern as the voice calibration: written only on Save, atomically, previous save kept, one step back possible. Reading
// is forgiving across versions (unknown or wrong-typed values dropped and named, numbers clamped, the rest kept); a file
// in an unknown schema is left untouched. The launcher's ranges equal the companion's own control ranges. Real files in
// a temporary folder; the launcher routes run on loopback.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createAppearanceStore, sanitizeAppearance, APPEARANCE_LIMITS, APPEARANCE_QUALITY, APPEARANCE_SCHEMA } from '../../scripts/tai-store/appearance.mjs';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { HORIZON_DEFAULTS, TAI_APPEARANCE_LIMITS, sanitizeTaiAppearance, type TaiAppearance } from '../../src/components/tai/horizon/horizonBus';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const look: TaiAppearance = { quality: 'balanced', volatility: 0.8, calm: true, horizon: { ...HORIZON_DEFAULTS, intensity: 1.3, blackPoint: 0.2, restFps: 30, ring: 0.4, size: 1.2 } };

proves({ claim: ['v6851.saved_appearance'], id: 'v6851.e.launcher_and_companion_agree_on_the_ranges', evidence: 'production-behavior', sourceRef: 'scripts/tai-store/appearance.mjs APPEARANCE_LIMITS ≡ horizonBus TAI_APPEARANCE_LIMITS; both sanitizers' }, () => {
  assert.deepEqual(JSON.parse(JSON.stringify(APPEARANCE_LIMITS)), JSON.parse(JSON.stringify(TAI_APPEARANCE_LIMITS)));
  assert.deepEqual(APPEARANCE_QUALITY, ['auto', 'high', 'balanced', 'low']);
  assert.deepEqual(Object.keys(HORIZON_DEFAULTS).sort(), [...Object.keys(TAI_APPEARANCE_LIMITS.horizon), 'enabled', 'restFps'].sort(), 'every horizon setting is saved and validated');
  const odd = { quality: 'ultra', volatility: 7, calm: 'yes', horizon: { intensity: -3, size: 9, restFps: 45, sparkle: 1 }, mode: 'minimized' };
  const launcher = sanitizeAppearance(odd);
  assert.deepEqual(launcher.appearance, { volatility: 1, horizon: { intensity: 0, size: 1.3 } });
  assert.deepEqual(launcher.dropped.sort(), ['calm', 'horizon.restFps', 'horizon.sparkle', 'mode', 'quality'].sort());
  const applied = sanitizeTaiAppearance(odd, look);
  assert.equal(applied.quality, 'balanced', 'an unknown value keeps the current one'); assert.equal(applied.volatility, 1); assert.equal(applied.horizon.size, 1.3); assert.equal(applied.horizon.restFps, 30);
});

await provesAsync({ claim: ['v6851.saved_appearance'], id: 'v6851.e.store_saves_versioned_keeps_previous_and_reads_forgivingly', evidence: ['production-behavior'], sourceRef: 'createAppearanceStore load/save/restorePrevious on real files' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'locai-appearance-')); let t = 1000;
  const store = createAppearanceStore({ dir, now: () => ++t });
  assert.deepEqual(store.load(), { schema: APPEARANCE_SCHEMA, source: 'none', hasPrevious: false });
  const first = store.save(look, { appVersion: '6.8.5.1' });
  assert.equal(first.ok, true); assert.equal(first.source, 'saved'); assert.deepEqual(first.appearance, look); assert.equal(first.appVersion, '6.8.5.1');
  const doc = JSON.parse(readFileSync(join(dir, 'appearance.json'), 'utf8'));
  assert.equal(doc.schema, APPEARANCE_SCHEMA); assert.deepEqual(Object.keys(doc.appearance).sort(), ['calm', 'horizon', 'quality', 'volatility'], 'the look only: no mode, session or adaptive state');
  const second = store.save({ ...look, quality: 'high' });
  assert.equal(second.hasPrevious, true); assert.equal(second.appearance?.quality, 'high');
  assert.deepEqual(readdirSync(dir).sort(), ['appearance.json', 'appearance.previous.json'], 'no temporary file left behind');
  const back = store.restorePrevious();
  assert.equal(back.ok, true); assert.equal(back.appearance?.quality, 'balanced', 'one step back');
  assert.equal(store.restorePrevious().appearance?.quality, 'high', 'and restoring again undoes it');
  // Refusals change nothing.
  const before = readFileSync(join(dir, 'appearance.json'), 'utf8');
  assert.equal(store.save({ quality: 'ultra' }).ok, false); assert.equal(store.save({ ...look, sparkle: 1 }).ok, false, 'an unknown field is refused on save (this build wrote it)');
  assert.equal(readFileSync(join(dir, 'appearance.json'), 'utf8'), before);
  // A later version's file: extra and changed fields are dropped and named; everything recognised survives.
  writeFileSync(join(dir, 'appearance.json'), JSON.stringify({ schema: APPEARANCE_SCHEMA, savedAt: 5, appVersion: '6.9.0', appearance: { ...look, horizon: { ...look.horizon, aurora: 0.5, ring: 9 }, palette: 'teal' } }));
  const future = store.load();
  assert.equal(future.source, 'saved'); assert.deepEqual(future.dropped, ['horizon.aurora', 'palette']); assert.equal(future.appearance?.horizon.ring, 1.5, 'clamped'); assert.equal(future.appearance?.quality, 'balanced');
  // An unknown schema is kept untouched and reported.
  const foreign = JSON.stringify({ schema: 'locai-tai-appearance/2', appearance: {} });
  writeFileSync(join(dir, 'appearance.json'), foreign);
  const unreadable = store.load();
  assert.equal(unreadable.source, 'unreadable'); assert.match(unreadable.note!, /kept unchanged/); assert.equal(readFileSync(join(dir, 'appearance.json'), 'utf8'), foreign);
  const lonely = createAppearanceStore({ dir: mkdtempSync(join(tmpdir(), 'locai-appearance-')) });
  assert.equal(lonely.restorePrevious().ok, false);
});

await provesAsync({ claim: ['v6851.saved_appearance'], id: 'v6851.e.launcher_routes_save_and_read_the_file', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'createTaiServices.handle GET/POST /tai/preferences/appearance (guarded) → createAppearanceStore' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'locai-appearance-routes-'));
  const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => ({ LOCAI_TAI_NATIVE_FIXTURE: '1', LOCAI_TAI_PREFERENCES_DIR: dir } as Record<string, string>)[k], platform: 'linux' });
  const server = createServer(async (req, res) => { const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(new URL(req.url || '/', 'http://127.0.0.1'), req, json, res))) json(404, {}); });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}/tai/preferences/appearance`, headers = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
  try {
    assert.equal((await (await fetch(base, { headers })).json()).source, 'none');
    const saved = await fetch(base, { method: 'POST', headers, body: JSON.stringify({ action: 'save', appearance: look, appVersion: '6.8.5.1' }) });
    assert.equal(saved.status, 200); assert.equal((await saved.json()).appearance.quality, 'balanced');
    assert.ok(existsSync(join(dir, 'appearance.json')));
    const bad = await fetch(base, { method: 'POST', headers, body: JSON.stringify({ action: 'save', appearance: { quality: 'ultra' } }) });
    assert.equal(bad.status, 422); assert.match((await bad.json()).error, /Nothing to save|unrecognised/);
    assert.equal((await fetch(base, { method: 'POST', headers, body: JSON.stringify({ action: 'restore-previous' }) })).status, 409, 'no previous save yet');
    assert.equal((await fetch(base, { method: 'POST', body: JSON.stringify({ action: 'save', appearance: look }) })).status >= 400, true, 'an unidentified client is refused');
  } finally { await tai.native.shutdown(); await new Promise<void>(r => server.close(() => r())); }
});

finishEvidenceSuite('v6.8.5.1 #57 — saved appearance store and launcher routes (real files, loopback)');
