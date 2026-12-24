#!/usr/bin/env node
// ── scripts/tai-native/vault-proof.mjs (v6.8.8.13 session 3) — what macOS asks when LocAI Vault has been rebuilt ──
//
//   node scripts/tai-native/vault-proof.mjs
//
// For Ty's Mac, before a real key is moved. It saves a made-up key in the Keychain, builds LocAI Vault again as a changed one would be,
// has the new build use that key, and removes it. Whether macOS asks for the login password in between is the answer; the script says
// what LocAI Vault was told, and Ty sees what macOS showed. About a minute.
//
// "As a changed one would be": building the same sources gives the very same program, which macOS knows, and that would prove nothing. So
// the rebuild carries a few extra bytes in a section of its own (`-sectcreate`), and the two builds' code hashes are compared. At the end
// the ordinary build is made again, so what is left is LocAI Vault as it was.
// To use a key LocAI Vault has to read it, and it reads one only to make a call: the made-up key goes to xAI's or another provider's own
// address once, which refuses it. Nothing is billed; no key of Ty's is read, sent or changed.
import { randomBytes } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildNative, outDirFor } from './build.mjs';
import { createVaultClient } from './vault-client.mjs';
import { VAULT_PROVIDERS } from './vault-rules.mjs';

/** Extra arguments that make the same sources a different program. Pure. */
export const changedBuildArgs = (file) => ['-Xlinker', '-sectcreate', '-Xlinker', '__TEXT', '-Xlinker', '__locai_proof', '-Xlinker', file];
/** `run` as build.mjs takes it, with those arguments added to the one compile that makes the program. */
export const changingRun = (run, file) => (cmd, args, opts) => run(cmd, cmd === 'swiftc' && args.includes('-o') ? [...changedBuildArgs(file), ...args] : args, opts);
/** What the second build could do with a key the first one saved, in words. Pure. */
export function verdict({ code, ms }) {
  if (code === 'used') return ms > 4000 ? 'The new build used the key. It took a while, so macOS probably asked you first.' : 'The new build used the key, at once.';
  if (code === 'keychain') return 'macOS did not let the new build use the key.';
  if (code === 'network') return 'The new build read the key; the provider could not be reached to show it. That is still a yes from macOS.';
  return `LocAI Vault did not get that far (${code}).`;
}
const run = (cmd, args, opts = {}) => new Promise((r) => { execFile(cmd, args, { timeout: opts.timeout ?? 300000, maxBuffer: 8 << 20, env: { PATH: process.env.PATH, HOME: process.env.HOME }, cwd: opts.cwd }, (err, stdout, stderr) => r({ code: err ? (typeof err.code === 'number' ? err.code : 1) : 0, stdout: String(stdout ?? ''), stderr: String(stderr ?? ''), error: err && typeof err.code !== 'number' ? String(err.message) : null })); });
const hashOf = (built) => (built?.codesignDetails ?? []).map((l) => /^CDHash=(\S+)/.exec(l)?.[1]).find(Boolean) ?? null;

export async function proveRebuild({ selfRoot, say = console.log, build = buildNative, client = createVaultClient, runImpl = run, platform = process.platform }) {
  if (platform !== 'darwin') { say('This runs on the Mac.'); return { ran: false }; }
  const vaults = [], open = () => { const v = client({ selfRoot }); vaults.push(v); return v; };
  const close = async () => { for (const v of vaults.splice(0)) await v.stop().catch(() => {}); };
  const made = async (how, r) => { const b = (await build({ selfRoot, force: true, apps: ['vault'], run: r })); if (!b.ok) throw new Error(`LocAI Vault did not build (${how}): ${b.apps?.vault?.error ?? b.reason}`); return b; };
  const dir = mkdtempSync(join(tmpdir(), 'locai-vault-proof-')), key = `made-up-${randomBytes(12).toString('hex')}`;
  let slot = null, changed = false;
  /* build.mjs writes its report for the apps it was asked for; the other apps' part of it (which spellings compiled) is put back after. */
  const report = join(outDirFor(selfRoot), 'report.json'); let before = null; try { before = readFileSync(report); } catch { /* none yet */ }
  try {
    say('1 of 4  Building LocAI Vault.');
    const first = await made('first', runImpl), v1 = open(), s = await v1.status();
    slot = Object.keys(VAULT_PROVIDERS).reverse().find((id) => id !== 'alibaba' && s.providers[id]?.configured === false) ?? null;
    if (!slot) { say('Every provider already has a key in the Keychain, so there is no free place for a made-up one. Nothing was done.'); return { ran: false }; }
    say(`        Signed: ${first.toolchain?.signing?.identity ?? s.signingMode}.`);
    say('2 of 4  Saving a made-up key in your Keychain.');
    await v1.set(slot, key); await close();
    say('3 of 4  Building it again, changed by a few bytes, and having the new one use that key.');
    say('        If macOS asks for your password now, that is what this is for. Choose “Always Allow”.');
    writeFileSync(join(dir, 'proof'), randomBytes(32)); changed = true;
    const second = await made('changed', changingRun(runImpl, join(dir, 'proof'))), v2 = open(), host = VAULT_PROVIDERS[slot].hosts[0], at = Date.now();
    let code; try { await v2.proxy({ provider: slot, url: `https://${host}/v1/models` }, { deadlineMs: 180_000 }); code = 'used'; } catch (e) { code = String(e?.code ?? 'error'); }
    const ms = Date.now() - at, a = hashOf(first.apps.vault), b = hashOf(second.apps.vault), different = a && b ? a !== b : null;
    say(`        ${verdict({ code, ms })} (${(ms / 1000).toFixed(1)} s)`);
    if (different === false) say('        But both builds have the same code hash, so this proves nothing. Tell me.');
    return { ran: true, code, ms, different, selfSigned: s.signingMode === 'self-signed' };
  } finally {
    say('4 of 4  Removing the made-up key and putting the ordinary build back.');
    try {
      if (slot) { const v = open(); await v.remove(slot); say((await v.status()).providers[slot]?.configured ? `        The made-up key is still there: open Keychain Access and delete “LocAI ${slot} key”.` : '        The made-up key is gone.'); }
    } catch (e) { say(`        The made-up key could not be removed (${e?.code ?? e?.message}): open Keychain Access and delete “LocAI ${slot} key”.`); }
    await close();
    if (changed) { try { await made('ordinary', runImpl); } catch (e) { say(`        ${e.message} It is built again when LocAI next starts.`); } }
    if (before) { try { writeFileSync(report, before); } catch { /* the next build writes it */ } }
    rmSync(dir, { recursive: true, force: true });
  }
}
if (process.argv[1] && /[\\/]vault-proof\.mjs$/.test(process.argv[1])) {
  const r = await proveRebuild({ selfRoot: join(dirname(fileURLToPath(import.meta.url)), '..', '..') }).catch((e) => { console.error(e.message); return { ran: false }; });
  if (r.ran) console.log(r.code === 'used' || r.code === 'network'
    ? '\nDone. If macOS asked for your password, it will ask once for each key after an update that changes LocAI Vault, and at no other time. If it did not ask, it will not.'
    : '\nDone. Do not move your real keys yet: tell me what macOS showed.');
  process.exit(r.ran && ['used', 'network'].includes(r.code) ? 0 : 1);
}
