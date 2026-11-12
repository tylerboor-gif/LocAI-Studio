// ── scripts/tai-store/gallery-pin.mjs (v6.8.7.1 D6) — the Gallery PIN record, on this Mac only ──
//
// A privacy screen, not encryption. The app derives a salted PBKDF2-SHA-256 hash with WebCrypto and the launcher only
// keeps that record (`.locai/tai/preferences/gallery-pin.json`, git-ignored). The PIN itself never reaches the
// launcher or the disk. `npm run gallery:reset-pin` at the Mac removes the record (forgotten PIN).
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';

export const GALLERY_PIN_SCHEMA = 'locai-gallery-pin/1';
export const galleryPinFileFor = (selfRoot) => join(selfRoot, '.locai', 'tai', 'preferences', 'gallery-pin.json');
const B64 = /^[A-Za-z0-9+/]{16,200}={0,2}$/;

/** A well-formed record or null. Only the salt, hash and iteration count are accepted. */
export function validPinRecord(r) {
  if (!r || typeof r !== 'object') return null;
  const { salt, hash, iterations } = r;
  if (typeof salt !== 'string' || !B64.test(salt) || typeof hash !== 'string' || !B64.test(hash)) return null;
  if (!Number.isInteger(iterations) || iterations < 100_000 || iterations > 5_000_000) return null;
  return { salt, hash, iterations };
}

export function createGalleryPinStore({ file, now = () => Date.now() }) {
  return {
    load() {
      if (!existsSync(file)) return { configured: false };
      try { const doc = JSON.parse(readFileSync(file, 'utf8')); const rec = doc?.schema === GALLERY_PIN_SCHEMA ? validPinRecord(doc) : null; return rec ? { configured: true, ...rec, setAt: Number(doc.setAt) || null } : { configured: false, unreadable: true }; }
      catch { return { configured: false, unreadable: true }; }
    },
    save(record) {
      const rec = validPinRecord(record);
      if (!rec) return { ok: false, error: 'The PIN record must be a salted PBKDF2 hash from the app.' };
      mkdirSync(join(file, '..'), { recursive: true, mode: 0o700 });
      const tmp = `${file}.tmp`;
      writeFileSync(tmp, JSON.stringify({ schema: GALLERY_PIN_SCHEMA, ...rec, setAt: now() }, null, 1), { mode: 0o600 });
      renameSync(tmp, file);
      return { ok: true };
    },
    clear() { rmSync(file, { force: true }); return { ok: true }; },
  };
}
