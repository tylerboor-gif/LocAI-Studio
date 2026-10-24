// ── scripts/tai-native/fixture-senses.mjs (v6.8.5 M6) — fixture twins of the M6 Senses.app modules ──
//
// imageSource, vision, language, calendar and spotlight, speaking the same operations, arguments, refusals and
// result classes as ImageSources.swift, VisionModule.swift, LanguageModule.swift, CalendarModule.swift and
// SpotlightModule.swift. Deterministic: no camera, screen, Vision, NaturalLanguage, EventKit or Spotlight runs.
// The fixture camera feeds the same Vision path as every other source, so that path is testable off the Mac.
//
// v6.8.5.1: imageSource.look writes one fixture JPEG (fixture-look/*.jpg, no owner content) into the exchange
// directory the way LocAI Senses writes a real capture, and returns its handle.
//
// --behave (tests only): no-camera · calendar-denied · screen-denied · blank-look
import { readFileSync, rmSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomBytes } from 'node:crypto';

/** Mirrors TAI_CAMERA_USE in ImageSources.swift and src/utils/tai/cameraPolicy.ts (a test asserts all three agree). */
export const FIXTURE_TAI_CAMERA_USE = false;
const CAMERA_SMOKE_PURPOSE = 'owner-smoke';
/** v6.8.5.1 — the owner's Look click (Test Lab). Mirrors CAMERA_LOOK_PURPOSE in ImageSources.swift. */
const CAMERA_LOOK_PURPOSE = 'owner-look';
const LOOK_FIXTURES = join(dirname(fileURLToPath(import.meta.url)), 'fixture-look');

export function createSensesTwins({ behave = new Set(), socketPath = '', now = () => Date.now() } = {}) {
  const exchangeDir = socketPath ? join(dirname(socketPath), 'x') : '';
  const camera = behave.has('no-camera') ? [] : [{ id: 'fixture-camera-1', label: 'FaceTime HD Camera (fixture)', kind: 'built-in' }];
  const sources = () => [
    { id: 'drop', kind: 'drop', consent: 'owner-provided', readiness: exchangeDir ? 'ready' : 'unavailable', detail: '' },
    { id: 'screen', kind: 'screen', consent: 'each-capture', readiness: 'ready', detail: '' },
    { id: 'camera', kind: 'camera', consent: 'owner-initiated-only', readiness: camera.length ? 'built-not-enabled' : 'not-applicable', detail: camera.length ? 'Built; TAI cannot use the camera on his own. Only your camera smoke or Look click takes one still.' : 'No camera is connected.' },
  ];
  const screenPermission = behave.has('screen-denied') ? 'not-granted' : 'granted';
  const counters = { cameraStills: 0, cameraFrames: 0, cameraLooks: 0, screenLooks: 0 };

  /** One still, in memory, from a source. Throws { code, message, cls } like the Swift ImageSourceError. */
  function still(id, args) {
    if (id === 'drop') {
      const path = resolve(String(args.path ?? ''));
      if (!exchangeDir || dirname(path) !== resolve(exchangeDir)) throw { code: 'refused', message: "Dropped images are read only from LocAI's exchange directory.", cls: 'refused' };
      let bytes;
      try { bytes = readFileSync(path); } catch { throw { code: 'invalid', message: 'The dropped file is not a readable image.', cls: 'invalid' }; }
      finally { rmSync(path, { force: true }); }   // the bytes are not kept
      const marker = /LOCAI-TEXT:([ -~]{1,200})/.exec(bytes.toString('latin1'));
      return { text: marker ? marker[1] : `fixture image ${createHash('sha256').update(bytes).digest('hex').slice(0, 8)}`, width: 640, height: 480 };
    }
    if (id === 'screen') {
      const target = String(args.target ?? '');
      if (!/^(display|window)-\d+$/.test(target)) throw { code: 'invalid', message: 'Choose a display or window that is on screen now.', cls: 'invalid' };
      if (screenPermission !== 'granted') throw { code: 'unavailable', message: 'Screen Recording is off for LocAI Senses.', cls: 'unavailable' };
      return { text: target.startsWith('window') ? 'Fixture window: Build succeeded' : 'Fixture display text', width: 1920, height: 1080 };
    }
    if (id === 'camera') {
      if (!(FIXTURE_TAI_CAMERA_USE || args.purpose === CAMERA_SMOKE_PURPOSE || args.purpose === CAMERA_LOOK_PURPOSE)) throw { code: 'refused', message: 'TAI cannot use the camera on his own. Only the owner\'s camera smoke or Look click can take one still.', cls: 'refused' };
      if (!camera.length) throw { code: 'unavailable', message: 'No camera is connected.', cls: 'unavailable' };
      counters.cameraStills++;
      return { text: 'Fixture camera still: LOCAI', width: 1280, height: 720 };
    }
    throw { code: 'unknown-source', message: `No image source ${id}.`, cls: 'invalid' };
  }

  const imageSource = {
    manifest: () => ({ id: 'imageSource', version: '1', contract: 'image-source/1', operations: ['list', 'targets', 'cameras', 'look'], readiness: 'ready', readinessReason: '',
      permission: { screen: screenPermission, camera: camera.length ? 'not-requested' : 'not-requested' }, taiCameraUse: FIXTURE_TAI_CAMERA_USE, osGating: { minimum: '26.0' }, sources: sources(), fixture: true }),
    invoke(call) {
      if (call.op === 'list') return call.finish({ sources: sources(), taiCameraUse: FIXTURE_TAI_CAMERA_USE, fixture: true });
      if (call.op === 'targets') return call.finish({ targets: [{ kind: 'display', id: 'display-1', label: 'Display 1', width: 1920, height: 1080 }, { kind: 'window', id: 'window-42', label: 'Logic Pro — Untitled' }], permission: screenPermission, fixture: true });
      if (call.op === 'cameras') return call.finish({ cameras: camera, permission: 'not-requested', taiCameraUse: FIXTURE_TAI_CAMERA_USE, counters: { ...counters }, fixture: true });
      if (call.op === 'look') {
        const id = String(call.args.source ?? '');
        if (id !== 'camera' && id !== 'screen') return call.fail('invalid', 'A look comes from the camera or a screen capture.', 'invalid');
        let img;
        try { img = still(id, call.args); } catch (e) { return call.fail(e.code ?? 'look-error', e.message ?? String(e), e.cls ?? 'error'); }
        if (!exchangeDir) return call.fail('unavailable', 'No exchange directory.', 'unavailable');
        const bytes = readFileSync(join(LOOK_FIXTURES, behave.has('blank-look') ? 'blank.jpg' : `${id}.jpg`));
        const handle = `look-${randomBytes(9).toString('hex')}.jpg`;
        writeFileSync(join(exchangeDir, handle), bytes, { mode: 0o600 });
        counters[id === 'camera' ? 'cameraLooks' : 'screenLooks']++;
        return call.finish({ handle, source: id, width: id === 'camera' ? 320 : 400, height: id === 'camera' ? 240 : 300, bytes: bytes.length, captureMs: 4,
          ...(id === 'camera' ? { cameraStopped: true } : {}), meanLuminance: behave.has('blank-look') ? 12 : 140, luminanceSpread: behave.has('blank-look') ? 0 : 52,
          // The Swift app's geometry scalars (a 1× 400×300 display, fully framed); the twin never claims real ScreenCaptureKit.
          geometry: id === 'screen' ? { targetKind: 'display', contentWidthPt: 400, contentHeightPt: 300, pointPixelScale: 1, outputWidth: 400, outputHeight: 300, reduced: false, imageWidth: 400, imageHeight: 300, encodedWidth: 400, encodedHeight: 300, contentX0: 0, contentY0: 0, contentX1: 1000, contentY1: 1000 }
            : { contentX0: 0, contentY0: 0, contentX1: 1000, contentY1: 1000, encodedWidth: 320, encodedHeight: 240 },
          kept: false, fixture: true });
      }
      call.fail('unknown-op', `imageSource has no operation ${call.op}.`, 'invalid');
    },
    shutdown() {},
  };

  const vision = {
    manifest: () => ({ id: 'vision', version: '1', operations: ['recognizeText'], readiness: 'ready', readinessReason: '', permission: 'not-required', consumes: 'image-source/1', osGating: { minimum: '26.0' }, fixture: true }),
    invoke(call) {
      if (call.op !== 'recognizeText') return call.fail('unknown-op', `vision has no operation ${call.op}.`, 'invalid');
      const id = String(call.args.source ?? '');
      let img;
      try { img = id === 'fixture' ? { text: 'LOCAI VISION SMOKE', width: 640, height: 160 } : still(id, call.args); }
      catch (e) { return call.fail(e.code ?? 'vision-error', e.message ?? String(e), e.cls ?? 'error'); }
      const lines = img.text.split('\n').map(text => ({ text, confidence: 0.98 }));
      call.finish({ lines, text: img.text, source: id, width: img.width, height: img.height, captureMs: 3, recognizeMs: 7, kept: false, ...(id === 'screen' ? { minimumTextHeight: 1 / 240, meanLuminance: 182, luminanceSpread: 41, tiles: 0 } : {}), fixture: true });
    },
    shutdown() {},
  };

  // Deterministic 32-dimension bag-of-words embedding: sentences sharing words are closer, as a real embedding would be.
  const DIM = 32;
  const embed = (s) => {
    const v = new Array(DIM).fill(0);
    for (const w of String(s).toLowerCase().match(/[a-z0-9']+/g) ?? []) { const h = createHash('md5').update(w.replace(/s$/, '')).digest(); v[h[0] % DIM] += 1; v[h[1] % DIM] += 0.5; }
    const n = Math.hypot(...v) || 1; return v.map(x => x / n);
  };
  const LANG_HINTS = [['fr', /\b(le|la|les|bonjour|merci|est|une|des)\b/i], ['es', /\b(el|los|las|hola|gracias|una|está)\b/i], ['de', /\b(der|die|das|und|danke|ist|nicht)\b/i]];
  const language = {
    manifest: () => ({ id: 'language', version: '1', operations: ['embed', 'identify', 'entities'], readiness: 'ready', readinessReason: '', permission: 'not-required', osGating: { minimum: '26.0' }, fixture: true }),
    invoke(call) {
      const a = call.args;
      if (call.op === 'embed') {
        if (!Array.isArray(a.sentences) || !a.sentences.length || a.sentences.length > 64 || !a.sentences.every(s => typeof s === 'string' && s.length <= 2000)) return call.fail('invalid', 'embed needs 1–64 sentences of up to 2,000 characters.', 'invalid');
        return call.finish({ vectors: a.sentences.map(embed), dimension: DIM, model: `apple-nl/sentence/${a.language ?? 'en'}/fixture`, fixture: true });
      }
      if (call.op === 'identify') {
        if (typeof a.text !== 'string' || !a.text || a.text.length > 20000) return call.fail('invalid', 'identify needs 1–20,000 characters.', 'invalid');
        const hit = LANG_HINTS.find(([, re]) => re.test(a.text));
        return call.finish({ language: hit ? hit[0] : 'en', hypotheses: [{ language: hit ? hit[0] : 'en', probability: 0.9 }], fixture: true });
      }
      if (call.op === 'entities') {
        if (typeof a.text !== 'string' || !a.text || a.text.length > 20000) return call.fail('invalid', 'entities needs 1–20,000 characters.', 'invalid');
        const places = new Set(['Ottawa', 'London', 'Paris', 'Toronto', 'Nashville']);
        const out = [...a.text.matchAll(/(?<=\s)[A-Z][a-z]+(?:\s[A-Z][a-z]+)*/g)].map(m => m[0]).filter((w, i, all) => all.indexOf(w) === i).slice(0, 100)
          .map(text => ({ text, kind: places.has(text) ? 'place' : /Studio|Records|Inc|Labs/.test(text) ? 'organization' : 'person' }));
        return call.finish({ entities: out, fixture: true });
      }
      call.fail('unknown-op', `language has no operation ${call.op}.`, 'invalid');
    },
    shutdown() {},
  };

  let calendarPermission = behave.has('calendar-denied') ? 'denied' : 'not-requested';
  const created = [];
  const iso = (ms) => new Date(ms).toISOString();
  const calendar = {
    manifest: () => ({ id: 'calendar', version: '1', operations: ['requestAccess', 'upcoming', 'create'], readiness: 'ready', readinessReason: '', permission: { calendar: calendarPermission }, osGating: { minimum: '26.0' }, writes: 'create-only-after-preview', fixture: true }),
    invoke(call) {
      const a = call.args;
      if (call.op === 'requestAccess') { if (calendarPermission === 'not-requested') calendarPermission = 'granted'; return call.finish({ permission: calendarPermission, fixture: true }); }
      if (call.op === 'upcoming') {
        if (calendarPermission !== 'granted') return call.fail('permission', `Calendar access is ${calendarPermission} for LocAI Senses.`, 'denied');
        const t = Math.floor(now() / 3600000) * 3600000 + 3600000;
        const base = [{ title: 'Mix review with Sam', start: iso(t), end: iso(t + 3600000), allDay: false, calendar: 'Studio', location: 'Room B' },
          { title: 'Vocal session', start: iso(t + 26 * 3600000), end: iso(t + 29 * 3600000), allDay: false, calendar: 'Studio', location: '' },
          { title: 'Invoice day', start: iso(t + 72 * 3600000), end: iso(t + 73 * 3600000), allDay: true, calendar: 'Home', location: '' }, ...created];
        const days = Math.max(1, Math.min(Number(a.days) || 7, 31)), limit = Math.max(1, Math.min(Number(a.limit) || 10, 50));
        return call.finish({ events: base.filter(e => Date.parse(e.start) <= now() + days * 86400000).sort((x, y) => Date.parse(x.start) - Date.parse(y.start)).slice(0, limit), days, fixture: true });
      }
      if (call.op === 'create') {
        if (calendarPermission !== 'granted') return call.fail('permission', `Calendar access is ${calendarPermission} for LocAI Senses.`, 'denied');
        if (typeof a.consentRef !== 'string') return call.fail('consent', "Creating an event needs the owner's confirmation.", 'refused');
        const s = Date.parse(a.start), e = Date.parse(a.end);
        if (typeof a.title !== 'string' || !a.title || a.title.length > 200 || !(e > s)) return call.fail('invalid', 'create needs a title and a start before its end (ISO 8601).', 'invalid');
        created.push({ title: a.title, start: iso(s), end: iso(e), allDay: false, calendar: 'Studio', location: '' });
        return call.finish({ created: true, calendar: 'Studio', fixture: true });
      }
      call.fail('unknown-op', `calendar has no operation ${call.op}.`, 'invalid');
    },
    shutdown() {},
  };

  /** Names and metadata only, never contents, inside existing folders (depth ≤ 6). */
  function walk(root, query, limit, out, depth = 0) {
    if (depth > 6 || out.length >= limit) return;
    let names; try { names = readdirSync(root); } catch { return; }
    for (const n of names) {
      if (out.length >= limit) return;
      if (n.startsWith('.')) continue;   // like Spotlight: nothing inside a dot-folder (or a dot-file) is indexed
      const p = join(root, n); let st; try { st = statSync(p); } catch { continue; }
      if (n.toLowerCase().includes(query)) out.push({ path: p, name: basename(p), size: st.size, modified: st.mtime.toISOString(), contentType: st.isDirectory() ? 'public.folder' : 'public.data' });
      if (st.isDirectory()) walk(p, query, limit, out, depth + 1);
    }
  }
  const spotlight = {
    manifest: () => ({ id: 'spotlight', version: '1', operations: ['search'], readiness: 'ready', readinessReason: '', permission: 'not-required', reads: 'names-and-metadata-only', osGating: { minimum: '26.0' }, fixture: true }),
    invoke(call) {
      if (call.op !== 'search') return call.fail('unknown-op', `spotlight has no operation ${call.op}.`, 'invalid');
      const q = String(call.args.query ?? '').trim().toLowerCase();
      if (!q || q.length > 200) return call.fail('invalid', 'search needs a name to look for.', 'invalid');
      const scopes = call.args.scopes;
      if (!Array.isArray(scopes) || !scopes.length || scopes.length > 20) return call.fail('scopes', "search needs the owner's chosen folders.", 'refused');
      const dirs = scopes.map(s => resolve(String(s)));
      if (!dirs.every(d => { try { return statSync(d).isDirectory(); } catch { return false; } })) return call.fail('scopes', 'Every search scope must be an existing folder.', 'refused');
      const limit = Math.max(1, Math.min(Number(call.args.limit) || 25, 200)), out = [];
      const hidden = dirs.filter(d => d.split('/').some(c => c.startsWith('.') && c !== '.' && c !== '..'));
      for (const d of dirs) if (!hidden.includes(d)) walk(d, q, limit, out);
      call.finish({ results: out.filter(r => dirs.some(d => r.path === d || r.path.startsWith(`${d}/`))), complete: true, hiddenScopes: hidden.length, fixture: true });
    },
    shutdown() {},
  };

  return { imageSource, vision, language, calendar, spotlight };
}
