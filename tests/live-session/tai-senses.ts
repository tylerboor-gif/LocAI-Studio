// v6.8.5 M6 — TAI's native senses against the fixture twins, through the real launcher routes and consent ledger.
// Each sense refuses without consent; receipts are written; calendar writes need a confirmed preview; Spotlight stays
// in its scopes; screen capture needs consent each time; image sources share one contract and the fixture camera feeds
// the same Vision path; TAI's camera policy is false in Swift, TypeScript and the twin and blocks every path but the
// owner's Acceptance smoke; the hybrid reads the calendar only when armed. $0: no provider, loopback only.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { spawnSync } from 'node:child_process';
import { findSwiftc, swiftcMissingReason } from '../../scripts/tai-native/bargein-sim.mjs';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { createConsentLedger, capabilityFor, calendarBinding } from '../../scripts/tai-native/consent.mjs';
import { FIXTURE_TAI_CAMERA_USE } from '../../scripts/tai-native/fixture-senses.mjs';
import { setNativeTransportForTests, nativeInvoke, nativeConsent, nativeConsentArm, nativeConsentDisarm, nativeConsentGrant, nativeReceipts, NativeCallError } from '../../src/utils/tai/nativeClient';
import { imageSources, readDroppedImageText, captureScreenText, recognizeFixtureImage } from '../../src/utils/tai/senses/vision';
import { previewEvent, createConfirmedEvent, requestCalendarAccess, upcomingEvents } from '../../src/utils/tai/senses/calendar';
import { spotlightSearch } from '../../src/utils/tai/senses/spotlight';
import { senseStates } from '../../src/utils/tai/senses/capabilities';
import { createSenseContext } from '../../src/utils/tai/senses/senseContext';
import { TAI_CAMERA_USE } from '../../src/utils/tai/cameraPolicy';
import { capabilityFacts, CAPABILITY_SENTENCES, IMAGE_SOURCE_CONTRACT_VERSION } from '../../src/utils/tai/contracts';
import { BRAIN_MANIFESTS } from '../../src/utils/tai/brains/manifests';
import { INTENTS } from '../../src/utils/tai/router/intents';
import { TRANSPORT_ORDER, TRANSPORT_LABEL } from '../../src/utils/tai/host';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { createAppleBrain } from '../../src/utils/tai/brains/appleBrain';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnRoute } from '../../src/utils/tai/sessionProtocol';
import { checksForLoop, runCheck, buildAcceptanceReport } from '../../src/utils/tai/acceptance';
import { nextFullHour, smokeCalendarPreview } from '../../src/utils/tai/senses/smoke';
import { provesAsync, proves, notRun, finishEvidenceSuite } from '../support/evidence';

async function launcher(extra: Record<string, string> = {}) {
  const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => ({ LOCAI_TAI_NATIVE_FIXTURE: '1', ...extra } as Record<string, string>)[k], platform: 'linux' });
  const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(url, req, json, res))) json(404, {}); });
  // v6.8.6.4 corrective: the Swift compiles in this file block the event loop for ~40 s on a cold runner (spawnSync). The server's default 5 s
  // idle-socket expiry then fires while the client still holds that pooled connection, and the next request fails with "fetch failed"
  // (reproduced by blocking the loop for 20 s before v685.m6.screen_capture_needs_consent_each_time). Idle sockets in this fixture never expire.
  server.keepAliveTimeout = 0;
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
  const port = (server.address() as { port: number }).port;
  setNativeTransportForTests(((input: string, init?: RequestInit) => fetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch);
  return { tai, close: async () => { setNativeTransportForTests(null); await tai.native.shutdown(); await new Promise<void>(r => server.close(() => r())); } };
}
const refusal = async (p: Promise<unknown>): Promise<NativeCallError> => { try { await p; } catch (e) { if (e instanceof NativeCallError) return e; throw e; } throw new Error('expected a refusal'); };
const pngWithText = (t: string) => `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.from(`LOCAI-TEXT:${t}`)]).toString('base64')}`;

const L = await launcher();
try {
  await provesAsync({ claim: ['v685.senses_consent'], id: 'v685.m6.each_sense_refuses_without_consent', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'senses/*.ts → /tai/native/invoke → consent.authorize → (refused before any app call) | supervisor → fixture-senses' }, async () => {
    // Language is armed by default (text TAI already has); turned off it is refused.
    await nativeInvoke('senses', 'language', 'identify', { text: 'Bonjour merci' });
    await nativeConsentDisarm('language');
    assert.match((await refusal(nativeInvoke('senses', 'language', 'identify', { text: 'hello there' }))).message, /is off/);
    await nativeConsentArm('language');
    assert.match((await refusal(nativeInvoke('senses', 'calendar', 'upcoming', {}))).message, /Read upcoming calendar events is off/);
    assert.match((await refusal(nativeInvoke('senses', 'calendar', 'create', { title: 'x', start: new Date().toISOString(), end: new Date(Date.now() + 1e6).toISOString() }))).message, /go-ahead each time/);
    assert.match((await refusal(nativeInvoke('senses', 'spotlight', 'search', { query: 'mix', scopes: ['/'] }))).message, /is off/);
    assert.match((await refusal(nativeInvoke('senses', 'vision', 'recognizeText', { source: 'screen', target: 'display-1' }))).message, /go-ahead each time/);
    assert.match((await refusal(nativeInvoke('senses', 'vision', 'recognizeText', { source: 'drop', path: '/tmp/x.png' }))).message, /go-ahead each time/);
    assert.match((await refusal(nativeInvoke('senses', 'vision', 'recognizeText', { source: 'elsewhere' }))).message, /Unknown image source/);
    // A refused call never reached the app: no receipt for it.
    const r = (await nativeReceipts()).receipts;
    assert.ok(!r.some(x => x.module === 'calendar' && x.op === 'upcoming'), 'refusals happen before the app');
    assert.ok(r.some(x => x.module === 'language' && x.op === 'identify' && x.resultClass === 'ok'), 'an allowed call leaves a receipt');
    // The ledger log holds decisions with counts and hashes only.
    const log = (await nativeConsent()).log;
    assert.ok(log.some(e => e.action === 'refuse' && e.capability === 'calendar-read' && e.reason === 'not-armed'));
    assert.ok(log.every(e => Object.keys(e).every(k => ['at', 'action', 'capability', 'consentRef', 'reason', 'expiresAt', 'scopes', 'scopesHash', 'purpose', 'op', 'module'].includes(k))), 'no content in the ledger');
  });

  await provesAsync({ claim: ['v685.senses_consent', 'v685.calendar'], id: 'v685.m6.calendar_writes_need_preview_and_confirm', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'calendar.previewEvent → createConfirmedEvent → consent.grant(bind) → authorize(binding) → fixture calendar.create; upcoming needs calendar-read armed' }, async () => {
    assert.equal(await requestCalendarAccess(), 'granted');
    await nativeConsentArm('calendar-read', { minutes: 5 });
    const before = (await upcomingEvents({ days: 14 })).events.length;
    const preview = previewEvent({ title: 'LocAI smoke test', start: new Date(Date.now() + 3600000), end: new Date(Date.now() + 5400000) });
    // A grant for one event cannot create another.
    const g = await nativeConsentGrant('calendar-create', { bind: { title: preview.title, start: preview.start, end: preview.end, notes: '' } });
    assert.match((await refusal(nativeInvoke('senses', 'calendar', 'create', { title: 'Something else', start: preview.start, end: preview.end, notes: '' }, { consentRef: g.consentRef }))).message, /differs from the preview/);
    assert.match((await refusal(nativeConsentGrant('calendar-create'))).message, /confirmed preview/, 'no grant without a preview');
    assert.equal((await createConfirmedEvent(preview)).created, true);
    assert.equal((await upcomingEvents({ days: 14 })).events.length, before + 1);
    // A grant is single-use.
    const once = await nativeConsentGrant('calendar-create', { bind: { title: preview.title, start: preview.start, end: preview.end, notes: '' } });
    await nativeInvoke('senses', 'calendar', 'create', { title: preview.title, start: preview.start, end: preview.end, notes: '' }, { consentRef: once.consentRef });
    assert.match((await refusal(nativeInvoke('senses', 'calendar', 'create', { title: preview.title, start: preview.start, end: preview.end, notes: '' }, { consentRef: once.consentRef }))).message, /go-ahead each time/);
    assert.throws(() => previewEvent({ title: 'x', start: new Date(2), end: new Date(1) }), /start before its end/);
    assert.equal(calendarBinding({ title: 'a', start: 's', end: 'e' }), calendarBinding({ title: 'a', start: 's', end: 'e', notes: '' }));
    await nativeConsentDisarm('calendar-read');
  });

  await provesAsync({ claim: ['v685.senses_consent', 'v685.spotlight'], id: 'v685.m6.spotlight_stays_in_its_scopes', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'spotlightSearch → consent.authorize (normalised scopes) → fixture spotlight (names and metadata only)' }, async () => {
    const root = mkdtempSync(join(tmpdir(), 'locai-spot-'));
    const mine = join(root, 'projects'), other = join(root, 'private');
    mkdirSync(mine); mkdirSync(other);
    writeFileSync(join(mine, 'final-mix-v3.wav'), 'x'); writeFileSync(join(other, 'final-mix-secret.wav'), 'y');
    await nativeConsentArm('spotlight', { scopes: [mine] });
    const r = await spotlightSearch('final-mix');
    assert.deepEqual(r.results.map(x => x.name), ['final-mix-v3.wav']);
    assert.ok(typeof r.results[0].size === 'number' && r.results[0].modified, 'metadata, never contents');
    assert.ok(!('text' in r.results[0]) && !('content' in r.results[0]));
    assert.match((await refusal(spotlightSearch('final-mix', { scopes: [other] }))).message, /not one you chose/);
    assert.match((await refusal(spotlightSearch('final-mix', { scopes: [`${mine}/../private`] }))).message, /not one you chose/, 'a ../ escape is normalised and refused');
    assert.match((await refusal(nativeConsentArm('spotlight', {}))).message, /Choose at least one folder/);
    // LocAI's own smoke folder needs no consent (no owner content); a path that only starts like it does.
    await nativeConsentDisarm('spotlight');
    const smoke = await (await import('../../src/utils/tai/senses/smoke')).smokeSpotlight();
    assert.equal(smoke.status, 'pass', smoke.detail);
    const smokeDir = join(process.cwd(), 'locai-spotlight-smoke');
    assert.match((await refusal(spotlightSearch('x', { scopes: [`${smokeDir}/../../..`] }))).message, /is off/);
    // Gate C: the smoke folder is visible (Spotlight indexes nothing inside a dot-folder, so the plan's .locai/native/smoke
    // could never be found); a hidden scope says so instead of a bare "not found".
    assert.ok(!smokeDir.split('/').some(c => c.startsWith('.')), 'the smoke folder is not hidden');
    assert.equal(smoke.metrics.hiddenScopes, 0);
    const hidden = join(root, '.hidden-projects'); mkdirSync(hidden); writeFileSync(join(hidden, 'final-mix-v4.wav'), 'z');
    await nativeConsentArm('spotlight', { scopes: [hidden] });
    const h = await spotlightSearch('final-mix');
    assert.deepEqual(h.results, []); assert.equal(h.hiddenScopes, 1);
    await nativeConsentDisarm('spotlight');
  });

  proves({ claim: ['v685.calendar'], id: 'v685.gate_c.calendar_preview_starts_at_the_next_full_hour', evidence: 'production-behavior', sourceRef: 'senses/smoke.ts nextFullHour → smokeCalendarPreview (local time)' }, () => {
    const at = (h: number, m: number) => new Date(2026, 9, 17, h, m, 0, 0).getTime();
    assert.equal(nextFullHour(at(22, 20)).getTime(), at(23, 0), '22:20 → 23:00 (loop C showed the hour after that)');
    assert.equal(nextFullHour(at(22, 0)).getTime(), at(23, 0), 'exactly on the hour → the next one');
    assert.equal(nextFullHour(at(22, 59)).getTime(), at(23, 0));
    assert.equal(nextFullHour(at(23, 40)).getTime(), new Date(2026, 9, 18, 0, 0).getTime(), 'across midnight');
    const p = smokeCalendarPreview(at(22, 20)).view!.preview!;
    assert.equal(Date.parse(p.start), at(23, 0)); assert.equal(Date.parse(p.end) - Date.parse(p.start), 30 * 60000);
  });

  // Gate D: confirmed creates failed on the Mac ("create needs a title and a start before its end (ISO 8601)"): the
  // browser sends Date.toISOString() (milliseconds) and LocAI Senses parsed with a whole-seconds ISO8601DateFormatter.
  {
    const preview = previewEvent({ title: 'LocAI smoke test', start: nextFullHour(Date.now()), end: new Date(nextFullHour(Date.now()).getTime() + 30 * 60000) });
    const samples = [preview.start, preview.end, new Date(2026, 9, 18, 11).toISOString(), '2026-10-18T11:00:00Z', '2026-10-18T11:00:00-05:00', '2026-10-18T11:00:00.5+01:00', 'not a date', '2026-13-40T99:00:00Z'];
    proves({ claim: ['v685.calendar'], id: 'v685.gate_d.preview_sends_milliseconds', evidence: 'production-behavior', sourceRef: 'senses/calendar.ts previewEvent → start/end as Date.toISOString()' }, () => {
      assert.match(preview.start, /\.\d{3}Z$/, 'what the owner\'s confirmed create sends'); assert.match(preview.end, /\.\d{3}Z$/);
    });
    const tool = findSwiftc();
    if (!tool) notRun({ claim: ['v685.calendar'], id: 'v685.gate_d.senses_parses_browser_iso_dates', evidence: 'artifact', sourceRef: 'Senses/ISODate.swift parseISODate' }, swiftcMissingReason());
    else {
      const dir = mkdtempSync(join(tmpdir(), 'locai-isodate-'));
      writeFileSync(join(dir, 'main.swift'), `import Foundation\nfor s in ${JSON.stringify(samples)} { if let d = parseISODate(s) { print(Int(d.timeIntervalSince1970 * 1000)) } else { print("nil") } }\n`);
      writeFileSync(join(dir, 'ISODate.swift'), readFileSync(join(process.cwd(), 'scripts/tai-native/Senses/ISODate.swift'), 'utf8'));
      const c = spawnSync(tool.swiftc, ['-swift-version', '5', '-o', join(dir, 'isodate'), join(dir, 'main.swift'), join(dir, 'ISODate.swift')], { encoding: 'utf8', timeout: 600000 });
      proves({ claim: ['v685.calendar'], id: 'v685.gate_d.senses_parses_browser_iso_dates', evidence: 'artifact', sourceRef: `Senses/ISODate.swift parseISODate compiled with ${tool.version}`, detail: 'the parser LocAI Senses uses for calendar create; EventKit not involved' }, () => {
        assert.equal(c.status, 0, `${c.stdout}${c.stderr}`);
        const out = spawnSync(join(dir, 'isodate'), [], { encoding: 'utf8' }).stdout.trim().split('\n');
        assert.deepEqual(out.slice(0, 6).map(Number), samples.slice(0, 6).map(x => Date.parse(x)), 'milliseconds, whole seconds and offsets all parse to the same instant as the browser');
        assert.deepEqual(out.slice(6), ['nil', 'nil'], 'garbage is still refused');
      });
    }
  }

  // Gate D: ordinary interface text on a 6880×2880 capture read 0 lines (oversized text read 2): whole-image pass kept,
  // plus overlapping full-resolution tiles, merged. The tile plan and the merge are Foundation-only and run here.
  {
    const tool = findSwiftc();
    if (!tool) notRun({ claim: ['v685.vision_sources'], id: 'v685.gate_d.vision_tiles_plan_and_merge', evidence: 'artifact', sourceRef: 'Senses/VisionTiles.swift planTiles/mergeTileLines' }, swiftcMissingReason());
    else {
      const dir = mkdtempSync(join(tmpdir(), 'locai-vision-tiles-'));
      const c = spawnSync(tool.swiftc, ['-swift-version', '5', '-o', join(dir, 'vt'), join(process.cwd(), 'tests/support/vision-tiles/main.swift'), join(process.cwd(), 'scripts/tai-native/Senses/VisionTiles.swift')], { encoding: 'utf8', timeout: 600000 });
      proves({ claim: ['v685.vision_sources'], id: 'v685.gate_d.vision_tiles_plan_and_merge', evidence: 'artifact', sourceRef: `Senses/VisionTiles.swift planTiles/mergeTileLines compiled with ${tool.version}`, detail: 'tile geometry and merge rules; Vision itself runs only on the Mac' }, () => {
        assert.equal(c.status, 0, `${c.stdout}${c.stderr}`);
        const out = spawnSync(join(dir, 'vt'), [], { encoding: 'utf8' }).stdout.trim();
        assert.match(out, /^OK 10 tiles$/, out);   // 6880×2880 → 10 tiles; full coverage; every 300 px line whole in a tile; the large-text line kept
      });
    }
  }

  // v6.8.8 M2b: recall's shared-word check reads Apple's tagger. Its content words (nouns, names, adjectives as lemmas)
  // are compiled and run here on the leak sentences of 5a9c4ea7: the hand stop list let "can", "about", "know", "there",
  // "would", "like" and "get" count; the tagger never keeps a verb, pronoun, determiner, preposition, adverb or particle.
  {
    const tool = findSwiftc();
    if (!tool) notRun({ claim: ['v688.m2b.the_tagger_decides_related'], id: 'v688.m2b.apples_tagger_keeps_nouns_names_and_adjectives', evidence: 'artifact', sourceRef: 'Senses/LanguageModule.swift nlContentWords' }, swiftcMissingReason());
    else {
      const dir = mkdtempSync(join(tmpdir(), 'locai-content-words-'));
      const src = readFileSync(join(process.cwd(), 'scripts/tai-native/Senses/LanguageModule.swift'), 'utf8');
      const fn = src.slice(src.indexOf('// BEGIN nlContentWords'), src.indexOf('// END nlContentWords'));
      const SENTENCES = ['Can you tell me about the weather?', 'What do you know about my monitors?', 'Is there anything on tonight?', 'Would you like to hear a joke?', 'Can I get a recipe?', 'My studio monitors are Mackie Thump Pro XLs', 'I flew to Nashville last week.'];
      writeFileSync(join(dir, 'main.swift'), `import Foundation\nimport NaturalLanguage\n${fn}\nfor s in ${JSON.stringify(SENTENCES)} { print(nlContentWords(s, .english).joined(separator: "|")) }\n`);
      const c = spawnSync(tool.swiftc, ['-swift-version', '5', '-o', join(dir, 'cw'), join(dir, 'main.swift')], { encoding: 'utf8', timeout: 600000 });
      // All seven outputs are collected before anything is asserted, and every message and the PASS line carry all seven,
      // so a CI log shows what the real tagger returned for each sentence whether the check passes or fails.
      const out = c.status === 0 ? spawnSync(join(dir, 'cw'), [], { encoding: 'utf8' }).stdout.split('\n').slice(0, SENTENCES.length).map(l => l.split('|').filter(Boolean)) : [];
      const seen = SENTENCES.map((x, i) => `${x} → ${(out[i] ?? []).join(', ') || '(none)'}`).join(' | ');
      proves({ claim: ['v688.m2b.the_tagger_decides_related'], id: 'v688.m2b.apples_tagger_keeps_nouns_names_and_adjectives', evidence: 'artifact', sourceRef: `Senses/LanguageModule.swift nlContentWords compiled with ${tool.version}: ${seen}` }, () => {
        assert.equal(c.status, 0, `${c.stdout}${c.stderr}`);
        // Corrected expectation, from a measured fact (sandbox CI run 44956741592 on 3b72b8ff): Apple's NLTagger
        // (.lexicalClass) labels "anything" a noun ("Is there anything on tonight?" → anything, tonight). Planner's
        // ruling: Apple's labelling of indefinite words (anything, something, everything, nothing) is accepted, and LocAI
        // keeps no list to drop them. So "anything" is not in `never`; every other entry stays. Not a weakened test.
        const never = ['can', 'you', 'tell', 'me', 'about', 'the', 'what', 'do', 'know', 'my', 'is', 'there', 'on', 'would', 'like', 'to', 'hear', 'a', 'i', 'get', 'are'];
        assert.equal(out.length, SENTENCES.length, seen);
        assert.deepEqual(out.map((ws, i) => ws.filter(w => never.includes(w)).map(w => `${i + 1}:${w}`)).flat(), [], seen);
        assert.ok(out[0]!.includes('weather') && out[1]!.includes('monitor') && out[3]!.includes('joke') && out[4]!.includes('recipe'), seen);
        assert.ok(out[5]!.includes('studio') && out[5]!.includes('monitor'), seen);
        assert.ok(out[6]!.includes('nashville'), seen);
      });
    }
  }

  await provesAsync({ claim: ['v685.senses_consent', 'v685.vision_sources'], id: 'v685.m6.screen_capture_needs_consent_each_time', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'captureScreenText → consent.grant(screen-capture) → authorize → vision.recognizeText(source screen); grant consumed on use' }, async () => {
    const r = await captureScreenText('window-42');
    assert.match(r.text, /Build succeeded/); assert.equal(r.kept, false);
    const g = await nativeConsentGrant('screen-capture');
    await nativeInvoke('senses', 'vision', 'recognizeText', { source: 'screen', target: 'display-1' }, { consentRef: g.consentRef });
    assert.match((await refusal(nativeInvoke('senses', 'vision', 'recognizeText', { source: 'screen', target: 'display-1' }, { consentRef: g.consentRef }))).message, /go-ahead each time/, 'one grant, one capture');
    assert.match((await refusal(nativeConsentArm('screen-capture'))).message, /asked each time/, 'screen capture cannot be switched on for a while');
    const receipt = (await nativeReceipts()).receipts.filter(x => x.module === 'vision').at(-1)!;
    assert.equal(receipt.consentRef, g.consentRef, 'the receipt names the consent it used');
  });

  await provesAsync({ claim: ['v685.vision_sources'], id: 'v685.m6.image_sources_share_one_contract', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'imageSources() → imageSource.list; readDroppedImageText → /tai/native/exchange (0700) → vision.recognizeText(source drop) → file deleted; fixture image; camera via the same op' }, async () => {
    const { sources, taiCameraUse } = await imageSources();
    assert.equal(taiCameraUse, false);
    // v6.8.5.1: the camera's consent became owner-initiated-only (the smoke or the owner's Look click; still never TAI).
    assert.deepEqual(sources.map(s => [s.id, s.kind, s.consent]), [['drop', 'drop', 'owner-provided'], ['screen', 'screen', 'each-capture'], ['camera', 'camera', 'owner-initiated-only']]);
    assert.ok(sources.every(s => s.contract === IMAGE_SOURCE_CONTRACT_VERSION && typeof s.readiness === 'string'));
    assert.equal(sources.find(s => s.id === 'camera')!.readiness, 'built-not-enabled');
    const dropped = await readDroppedImageText(pngWithText('Session at 7pm'));
    assert.equal(dropped.text, 'Session at 7pm'); assert.equal(dropped.source, 'drop'); assert.equal(dropped.kept, false);
    const exchange = await L.tai.native.supervisor.exchangeDir();
    assert.deepEqual(readdirSync(exchange), [], 'the dropped bytes were deleted when read');
    assert.equal((await recognizeFixtureImage()).text, 'LOCAI VISION SMOKE');
    await assert.rejects(readDroppedImageText('data:text/plain;base64,aGk='), /PNG, JPEG or WebP/);
    // A path outside the exchange directory is refused by the source itself, even with a grant.
    const outside = join(mkdtempSync(join(tmpdir(), 'locai-out-')), 'a.png'); writeFileSync(outside, 'LOCAI-TEXT:nope');
    const g = await nativeConsentGrant('vision-text');
    assert.match((await refusal(nativeInvoke('senses', 'vision', 'recognizeText', { source: 'drop', path: outside }, { consentRef: g.consentRef }))).message, /exchange directory/);
    assert.ok(existsSync(outside), 'a file outside the exchange directory is not touched');
  });

  await provesAsync({ claim: ['v685.camera_policy'], id: 'v685.m6.camera_policy_blocks_every_path_but_the_owner_smoke', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'cameraPolicy.ts + ImageSources.swift TAI_CAMERA_USE + fixture twin; launcher consent (grant purpose owner-smoke, purpose from grant); Senses refuses without the purpose; Acceptance camera-source check' }, async () => {
    assert.equal(TAI_CAMERA_USE, false); assert.equal(FIXTURE_TAI_CAMERA_USE, false);
    // No caller reaches the camera without the owner's smoke grant; a caller-supplied purpose is not enough.
    assert.match((await refusal(nativeInvoke('senses', 'vision', 'recognizeText', { source: 'camera', purpose: 'owner-smoke' }))).message, /cannot use the camera/);
    assert.match((await refusal(nativeConsentGrant('camera-smoke', { purpose: 'tai' }))).message, /purpose must be owner-smoke/);
    assert.match((await refusal(nativeConsentGrant('camera-smoke'))).message, /purpose must be owner-smoke/);
    assert.match((await refusal(nativeConsentArm('camera-smoke'))).message, /asked each time/);
    // Even past the launcher, LocAI Senses itself refuses a still that is not the owner's smoke.
    await assert.rejects(L.tai.native.supervisor.invoke('senses', 'vision', 'recognizeText', { source: 'camera' }), /cannot use the camera/);
    // The launcher takes the purpose from the grant, not the caller.
    const ledger = createConsentLedger({ selfRoot: process.cwd(), write: false });
    const g = ledger.grant('camera-smoke', { purpose: 'owner-smoke' }) as { consentRef: string };
    const a = ledger.authorize('vision', 'recognizeText', { source: 'camera', purpose: 'pretend' }, g.consentRef, { taiCameraUse: false }) as { ok: boolean; args: Record<string, unknown> };
    assert.equal(a.ok, true); assert.equal(a.args.purpose, 'owner-smoke');
    assert.equal(ledger.authorize('vision', 'recognizeText', { source: 'camera' }, ledger.grant('camera-smoke', { purpose: 'owner-smoke' }).consentRef, { taiCameraUse: undefined as unknown as boolean }).ok, false, 'unknown camera policy keeps the camera off');
    // No brain, router, persona fact, selector option or setting names the camera.
    assert.ok(Object.values(BRAIN_MANIFESTS).every(b => b.imageInput === false), 'no v6.8.5 brain takes image input');
    assert.ok(!Object.keys(CAPABILITY_SENTENCES).some(k => /camera/.test(k)), 'no persona fact for the camera');
    assert.equal(capabilityFacts([{ contract: 1, id: 'camera', app: 'senses', version: '1', readiness: 'ready', permission: 'granted', consent: 'allowed', policyBlocked: 'v6.8.5' }]).length, 0);
    assert.ok(!INTENTS.some(i => /camera|photo|see/i.test(i.id)), 'no router intent reaches the camera');
    assert.ok(!TRANSPORT_ORDER.some(m => /camera/i.test(m) || /camera/i.test(TRANSPORT_LABEL[m] ?? '')), 'no selector option');
    const camera = (await senseStates()).find(s => s.id === 'camera')!;
    assert.ok(camera.policyBlocked, 'the camera card shows built, not enabled for TAI');
    // The only camera capture: the owner's Acceptance smoke, through the same Vision path as every source.
    const check = checksForLoop('C').find(c => c.id === 'camera-source')!;
    assert.equal(check.manual, 'Camera smoke', 'runs only from its own button, never from "run this loop\'s checks"');
    const rec = await runCheck(check);
    assert.equal(rec.status, 'needs-owner', rec.detail); assert.equal(rec.metrics?.taiSideRefused, true); assert.equal(rec.metrics?.kept, false);
    const v = (await nativeReceipts()).receipts.filter(x => x.module === 'vision').at(-1)!;
    assert.equal(v.resultClass, 'ok'); assert.ok(v.consentRef?.startsWith('consent-camera-smoke-'), 'the fixture camera fed the same Vision path, under the smoke grant');
    const cams = (await nativeInvoke<{ counters: { cameraStills: number } }>('senses', 'imageSource', 'cameras')).result;
    assert.equal(cams.counters.cameraStills, 1, 'exactly one still, from the smoke');
  });

  proves({ claim: ['v685.camera_policy'], id: 'v685.m6.camera_policy_agrees_in_swift_typescript_and_twin', evidence: 'artifact', sourceRef: 'TAI_CAMERA_USE in ImageSources.swift, cameraPolicy.ts and fixture-senses.mjs; camera requested from src/ only by acceptance.ts (smoke) and, from v6.8.5.1, senses/look.ts (owner Look)' }, () => {
    const swift = readFileSync('scripts/tai-native/Senses/ImageSources.swift', 'utf8');
    assert.equal(/^let TAI_CAMERA_USE = (true|false)$/m.exec(swift)?.[1], String(TAI_CAMERA_USE));
    assert.match(swift, /guard TAI_CAMERA_USE else \{ throw ImageSourceError\.refused/, 'frames() refuses');
    // A camera request is a `source: 'camera'` value (not a type) or a camera grant. v6.8.5.1 adds exactly one requester.
    const reach = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(d => d.isDirectory() ? reach(join(dir, d.name)) : /\.(ts|tsx)$/.test(d.name) && /source: 'camera'(?!\s*\|)|nativeConsentGrant\('camera-(?:smoke|look)'/.test(readFileSync(join(dir, d.name), 'utf8')) ? [join(dir, d.name)] : []);
    /* v6.8.6: lookDirect.ts (the owner's spoken Look choosing an iPhone camera, Gate F) captures through look.ts
       captureLook, so the camera-look consent grant still gates it. */
    assert.deepEqual(reach('src').sort(), ['src/utils/tai/acceptance.ts', 'src/utils/tai/host.ts', 'src/utils/tai/senses/look.ts', 'src/utils/tai/senses/lookDirect.ts'], 'only the Acceptance smoke and the owner\'s Look request a camera capture (v6.8.8.10 s3 Gate C1, Rule 19: host.ts asks the same direct look, with its per-use camera grant, when he asks Gemini Live 1 to look)');
    for (const f of ['src/utils/tai/senses/lookDirect.ts']) assert.doesNotMatch(readFileSync(f, 'utf8'), /nativeConsentGrant|nativeLook\(/, `${f} captures only through look.ts`);
    assert.match(swift, /let CAMERA_LOOK_PURPOSE = "owner-look"/); assert.match(swift, /purpose == CAMERA_SMOKE_PURPOSE \|\| purpose == CAMERA_LOOK_PURPOSE/);
  });

  await provesAsync({ claim: ['v685.calendar', 'v685.persona_single'], id: 'v685.m6.hybrid_reads_calendar_only_when_armed', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'hybridBrain.senseTurn → senseContext (nativeConsent, nativeCapabilities, upcomingEvents) → Qwen context and persona facts; route record counts' }, async () => {
    const seen: TaiResponderContext[] = [];
    const qwen: TaiResponder = { source: 'qwen-local', label: 'Qwen (test)', streaming: false, model: { requested: 'q', resolved: 'q' }, async respond(_t, c) { seen.push(c); return 'ok'; } };
    const routes: TaiTurnRoute[] = [];
    const hybrid = createHybridBrain({ qwen, apple: createAppleBrain({ sessionPrefix: 'senses' }), senses: createSenseContext(), route: async () => ({ decisionId: 'd', answer: 'qwen', tier: 'rules', reason: 't', intent: 'calendar' }) });
    const offReply = await hybrid.respond("what's on my calendar tomorrow?", { turnIndex: 1, onRoute: r => routes.push(r) });
    // v6.8.6.2 Gate S R3 (PROGRESS R-12; was R-05): off, LocAI answers a calendar question itself: no model runs, so no
    // event can come from memory or history (the owner's Round 3), and no calendar ability is claimed.
    assert.equal(seen.length, 0, 'off: Qwen is not asked'); assert.match(offReply, /^I can’t check your calendar right now, so I can’t tell you what’s on it\. /);
    assert.equal(routes.at(-1)?.answeredBy, 'none');
    await nativeConsentArm('calendar-read', { minutes: 5 });
    // v6.8.6.2 (PROGRESS R-03): a calendar read now covers the days the owner names ("tomorrow" is one day); with no day
    // named it is the v6.8.5 window (today and the next 6 days), which this check keeps. Named days: v6862-dispatch.ts.
    await hybrid.respond("what's coming up on my calendar?", { turnIndex: 2, onRoute: r => routes.push(r) });
    // v6.8.6.3 Gate B (PROGRESS R-06): a calendar question LocAI recognizes is read by the host first; the read reaches the
    // brain as `hostRead` (the exact days read, with how to use them) instead of a history turn. Apple is not ready here,
    // so Qwen answers from that read.
    assert.ok(/Mix review with Sam/.test(seen[0].hostRead ?? ''), 'the events reach Qwen as the host read');
    assert.ok(!(seen[0].history ?? []).some(t => t.id === 'sense-calendar'), 'not twice');
    assert.equal(routes.find(r => r.read)?.read, 'host-first');
    const sense = routes.find(r => r.senses)?.senses?.[0];
    assert.equal(sense?.kind, 'calendar'); assert.ok((sense?.count ?? 0) >= 1); assert.ok(!JSON.stringify(routes).includes('Mix review'), 'the route record keeps counts only');
    const hybridNotCal = createHybridBrain({ qwen, apple: createAppleBrain({ sessionPrefix: 'senses2' }), senses: createSenseContext(), route: async () => ({ decisionId: 'd2', answer: 'qwen', tier: 'rules', reason: 't', intent: 'math' }) });
    await hybridNotCal.respond('what is 2 plus 2', { turnIndex: 3 });
    assert.deepEqual(seen[1].capabilities?.map(f => f.id), ['calendar-read'], 'the fact holds while armed'); assert.ok(!(seen[1].history ?? []).some(t => t.id === 'sense-calendar'), 'events only on calendar turns');
    await nativeConsentDisarm('calendar-read');
  });

  await provesAsync({ claim: ['v685.acceptance_report', 'v685.vision_sources', 'v685.calendar', 'v685.spotlight'], id: 'v685.m6.loop_c_sense_checks', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'acceptance.ts loop C sense checks → senses/smoke.ts → launcher → fixture twins; report without personal content' }, async () => {
    const ids = checksForLoop('C').map(c => c.id);
    for (const id of ['vision-text', 'screen-capture', 'camera-source', 'natural-language', 'calendar-read', 'calendar-create', 'spotlight']) assert.ok(ids.includes(id), id);
    const run = async (id: string) => runCheck(checksForLoop('C').find(c => c.id === id)!);
    assert.equal((await run('vision-text')).status, 'pass');
    assert.equal((await run('natural-language')).status, 'pass');
    assert.equal((await run('spotlight')).status, 'pass');
    const off = await run('calendar-read'); assert.equal(off.status, 'needs-owner'); assert.match(off.detail, /^Not checked/); assert.equal(off.ownerQuestion, undefined);
    await nativeConsentArm('calendar-read', { minutes: 5 });
    const cal = await run('calendar-read'); assert.equal(cal.status, 'needs-owner'); assert.ok((cal.view?.events?.length ?? 0) > 0, 'events shown on screen');
    const create = await run('calendar-create'); assert.equal(create.status, 'needs-owner'); assert.equal(create.metrics?.written, false);
    const screen = await run('screen-capture'); assert.equal(screen.metrics?.kept, false);
    const report = JSON.stringify(buildAcceptanceReport([cal, create, screen], null));
    assert.ok(!/Mix review|Vocal session|Invoice day|Room B|Fixture display text/.test(report), 'no calendar titles or screen text in the report (the fixed smoke title belongs to LocAI)');
    assert.equal(JSON.parse(report).checks[0].metrics.count, cal.metrics?.count);
    await nativeConsentDisarm('calendar-read');
  });
} finally { await L.close(); }

proves({ claim: ['v685.senses_consent'], id: 'v685.m6.consent_expiry_and_auto_disarm', evidence: 'production-behavior', sourceRef: 'createConsentLedger: standing expiry (minutes, end of day), per-use two-minute expiry, disarmAll when LocAI closes, unknown operations refused' }, () => {
  let t = new Date(2026, 9, 17, 22, 0, 0).getTime();
  const ledger = createConsentLedger({ selfRoot: process.cwd(), now: () => t, write: false });
  assert.equal(ledger.authorize('calendar', 'upcoming', {}, null).ok, false);
  ledger.arm('calendar-read', { minutes: 1 });
  assert.equal(ledger.authorize('calendar', 'upcoming', {}, null).ok, true);
  t += 61000;
  assert.equal(ledger.authorize('calendar', 'upcoming', {}, null).ok, false, 'expired after its minutes');
  assert.ok(ledger.log().some(e => e.action === 'expire' && e.capability === 'calendar-read'));
  const r = ledger.arm('calendar-read') as { expiresAt: number };
  assert.equal(new Date(r.expiresAt).getDate(), 17, 'default: until the end of today'); assert.equal(new Date(r.expiresAt).getHours(), 23);
  t = new Date(2026, 9, 18, 0, 0, 1).getTime();
  assert.equal(ledger.authorize('calendar', 'upcoming', {}, null).ok, false, 'off at the end of the day');
  const g = ledger.grant('screen-capture') as { consentRef: string };
  t += 121000;
  assert.match(String((ledger.authorize('vision', 'recognizeText', { source: 'screen' }, g.consentRef) as { error: string }).error), /expired/);
  ledger.arm('calendar-read'); ledger.disarmAll();
  assert.equal(ledger.authorize('calendar', 'upcoming', {}, null).ok, false, 'LocAI closing disarms everything');
  assert.equal(ledger.authorize('language', 'embed', { sentences: ['a'] }, null).ok, false, 'even the default-on language sense');
  assert.deepEqual(capabilityFor('calendar', 'delete', {}), { refuse: 'calendar has no governed operation delete.' }, 'no edits or deletes');
  assert.equal(capabilityFor('appleModel', 'respond', {}), null);
});

finishEvidenceSuite('v6.8.5 M6 senses: consent ledger, Vision and image sources, camera policy, NaturalLanguage, Calendar, Spotlight');
