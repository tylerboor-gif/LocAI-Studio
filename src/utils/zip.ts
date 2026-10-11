// Minimal, dependency-free ZIP writer using the "store" method (no compression).
// PNG/JPEG are already compressed, so storing is fine and keeps this tiny + correct.
// Produces a standard .zip that macOS/Windows/Linux all open natively.

const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(buf: Uint8Array): number {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

interface ZipEntry { name: string; data: Uint8Array; }

// Build a ZIP archive Blob from a list of {name, data} entries.
/* v5.5.0.3 — ZIP32 LIMITS ARE ENFORCED, NOT ASSUMED. The entry count is a
   uint16 and every offset is a uint32. Past 65,535 files or 4 GB this writer
   used to emit a zip that opens as garbage — the worst failure for a backup.
   archiveExport keeps parts under 700 MB, but a bloated part-1 (appstate.json
   duplicating media, v5.5.0.2) showed the cap is only honest if it is checked
   where the bytes are written. */
export const ZIP32_MAX_ENTRIES = 65535;
export const ZIP32_MAX_BYTES = 0xFFFFFFFF;

export function createZip(entries: ZipEntry[]): Blob {
  if (entries.length > ZIP32_MAX_ENTRIES) {
    throw new Error(`Too many files for one zip (${entries.length} > ${ZIP32_MAX_ENTRIES}). Export in smaller parts.`);
  }
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = enc.encode(entry.name);
    const crc = crc32(entry.data);
    const size = entry.data.length;

    // Local file header (30 bytes + name)
    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);   // local file header signature
    lv.setUint16(4, 20, true);           // version needed
    lv.setUint16(6, 0, true);            // flags
    lv.setUint16(8, 0, true);            // compression method: 0 = store
    lv.setUint16(10, 0, true);           // mod time
    lv.setUint16(12, 0, true);           // mod date
    lv.setUint32(14, crc, true);         // crc-32
    lv.setUint32(18, size, true);        // compressed size
    lv.setUint32(22, size, true);        // uncompressed size
    lv.setUint16(26, nameBytes.length, true); // file name length
    lv.setUint16(28, 0, true);           // extra field length
    local.set(nameBytes, 30);

    chunks.push(local, entry.data);

    // Central directory header (46 bytes + name)
    const cen = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cen.buffer);
    cv.setUint32(0, 0x02014b50, true);   // central dir signature
    cv.setUint16(4, 20, true);           // version made by
    cv.setUint16(6, 20, true);           // version needed
    cv.setUint16(8, 0, true);            // flags
    cv.setUint16(10, 0, true);           // compression
    cv.setUint16(12, 0, true);           // mod time
    cv.setUint16(14, 0, true);           // mod date
    cv.setUint32(16, crc, true);         // crc-32
    cv.setUint32(20, size, true);        // compressed size
    cv.setUint32(24, size, true);        // uncompressed size
    cv.setUint16(28, nameBytes.length, true); // name length
    cv.setUint16(30, 0, true);           // extra length
    cv.setUint16(32, 0, true);           // comment length
    cv.setUint16(34, 0, true);           // disk number
    cv.setUint16(36, 0, true);           // internal attrs
    cv.setUint32(38, 0, true);           // external attrs
    cv.setUint32(42, offset, true);      // offset of local header
    cen.set(nameBytes, 46);
    central.push(cen);

    offset += local.length + entry.data.length;
    if (offset > ZIP32_MAX_BYTES) {
      throw new Error(`Zip would exceed 4 GB at "${entry.name}". Export in smaller parts.`);
    }
  }

  const centralSize = central.reduce((n, c) => n + c.length, 0);
  const centralOffset = offset;

  // End of central directory record (22 bytes)
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);      // EOCD signature
  ev.setUint16(4, 0, true);               // disk number
  ev.setUint16(6, 0, true);               // disk with central dir
  ev.setUint16(8, entries.length, true);  // entries on this disk
  ev.setUint16(10, entries.length, true); // total entries
  ev.setUint32(12, centralSize, true);    // central dir size
  ev.setUint32(16, centralOffset, true);  // central dir offset
  ev.setUint16(20, 0, true);              // comment length

  return new Blob([...chunks, ...central, end], { type: 'application/zip' });
}

