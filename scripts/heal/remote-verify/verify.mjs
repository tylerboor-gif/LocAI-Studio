// ── LocAI remote verify (v6.8.4.3 Gate D2) ─────────────────────────────────
// Runs ONLY inside a provider-hosted environment, from the extracted transfer
// at <workspace>/.locai/remote-verify/verify.mjs. It is shipped beside copies of
// LocAI's own manifest.mjs/common.mjs so the remote fingerprint is computed
// with exactly the launcher's algorithm. It is never executed on the owner's Mac.
//
//   node .locai/remote-verify/verify.mjs install
//   node .locai/remote-verify/verify.mjs checkpoint --out <dir>
//
// `checkpoint` hashes the workspace, runs the declared checks, hashes again,
// and writes ONE archive: checkpoint.json + files/<changed paths>. The launcher
// recomputes the fingerprint after applying the archive and rejects any
// mismatch, so editing files after this command cannot produce a passing receipt.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildManifest, manifestFingerprintEntries } from './manifest.mjs';
import { sha256 } from './common.mjs';

const toolDir = dirname(fileURLToPath(import.meta.url));
const root = resolve(toolDir, '..', '..');
const transfer = JSON.parse(readFileSync(join(toolDir, 'transfer.json'), 'utf8'));
const transferred = rel => !transfer.excludedPrefixes.some(p => rel.startsWith(p)) && !rel.startsWith('.locai/');
const fingerprint = files => sha256(JSON.stringify(manifestFingerprintEntries(files, transferred)));
const tail = s => String(s ?? '').slice(-4000);
const STEP_TIMEOUT_MS = 15 * 60_000;

function run(cmd, args) {
  const started = Date.now();
  const r = spawnSync(cmd, args, { cwd: root, encoding: 'utf8', timeout: STEP_TIMEOUT_MS, maxBuffer: 64 * 1024 * 1024, env: { ...process.env, CI: '1' } });
  return { exitCode: r.status ?? null, ms: Date.now() - started, outputTail: tail(`${r.stdout ?? ''}${r.stderr ?? ''}${r.error ? `\n${r.error.message}` : ''}`) };
}

// ── Minimal stored-ZIP writer (no dependencies) ────────────────────────────
const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xffffffff; for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function zipStore(entries) {
  const locals = [], centrals = []; let offset = 0;
  for (const { name, data } of entries) {
    const n = Buffer.from(name, 'utf8'), crc = crc32(data);
    const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(0, 8);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(n.length, 26);
    const central = Buffer.alloc(46); central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE((3 << 8) | 20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(0x0800, 8);
    central.writeUInt32LE(crc, 16); central.writeUInt32LE(data.length, 20); central.writeUInt32LE(data.length, 24); central.writeUInt16LE(n.length, 28);
    central.writeUInt32LE((0o100644 << 16) >>> 0, 38); central.writeUInt32LE(offset, 42);
    locals.push(local, n, data); centrals.push(central, n);
    offset += local.length + n.length + data.length;
  }
  const cd = Buffer.concat(centrals), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

const [command, ...rest] = process.argv.slice(2);
if (command === 'install') {
  const [cmd, ...args] = transfer.install.command.split(' ');
  const r = run(cmd, args);
  writeFileSync(join(toolDir, 'install.json'), JSON.stringify({ command: transfer.install.command, ...r }, null, 2));
  console.log(`LOCAI_REMOTE_INSTALL ${JSON.stringify({ command: transfer.install.command, exitCode: r.exitCode, ms: r.ms })}`);
  process.exit(r.exitCode === 0 ? 0 : 1);
} else if (command === 'checkpoint') {
  const outIndex = rest.indexOf('--out');
  const out = outIndex >= 0 ? resolve(rest[outIndex + 1] ?? '.') : root;
  if(out===root||(!relative(root,out).startsWith('..')&&!isAbsolute(relative(root,out))))throw new Error('Checkpoint output directory must be outside the verified workspace.');
  const wip=rest.includes('--wip');
  const startedAt = Date.now();
  const preHash = fingerprint(buildManifest(root).files);
  const results = transfer.scripts.map(script => ({ script, ...run('npm', ['run', '--silent', script]) }));
  const after = buildManifest(root).files;
  const postHash = fingerprint(after);
  const changed = Object.keys(after).filter(rel => transferred(rel) && transfer.files[rel] !== after[rel].hash).sort();
  const deleted = Object.keys(transfer.files).filter(rel => !(rel in after)).sort();
  // v6.8.7.5 Gate 6b: nothing outside the transfer was sent, so a file there was written here. The checks ran with it,
  // but LocAI would never receive it; name it so a pack's checkpoint can be refused instead of passing without it.
  const outside = Object.keys(after).filter(rel => !transferred(rel) && !rel.startsWith('.locai/')).sort().slice(0, 200);
  const install = existsSync(join(toolDir, 'install.json')) ? JSON.parse(readFileSync(join(toolDir, 'install.json'), 'utf8')) : null;
  const receipt = { preHash, postHash, results, install: install && { command: install.command, exitCode: install.exitCode, ms: install.ms }, startedAt, endedAt: Date.now() };
  const checkpoint = { schema: 1, jobId:transfer.jobId, wip, gate: transfer.gate, transferId: transfer.transferId, transferFingerprint: transfer.transferFingerprint, changed, deleted, outside, receipt };
  const entries = [{ name: 'checkpoint.json', data: Buffer.from(JSON.stringify(checkpoint, null, 2)) }, ...changed.map(rel => ({ name: `files/${rel}`, data: readFileSync(join(root, rel)) }))];
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, transfer.output), zipStore(entries));
  const passed = preHash === postHash && results.every(r => r.exitCode === 0);
  console.log(`LOCAI_REMOTE_RECEIPT ${JSON.stringify({ gate: transfer.gate, passed, preHash, postHash, changed: changed.length, deleted: deleted.length, results: results.map(r => ({ script: r.script, exitCode: r.exitCode, ms: r.ms })) })}`);
  console.log(passed ? `Checkpoint written: ${join(out, transfer.output)}. Do not edit files now; return this archive.` : 'Checkpoint written with FAILING evidence. Fix and run checkpoint again, or return it so LocAI records the failure.');
  process.exit(passed ? 0 : 1);
} else {
  console.error('Usage: node .locai/remote-verify/verify.mjs install | checkpoint --out <dir>');
  process.exit(2);
}
