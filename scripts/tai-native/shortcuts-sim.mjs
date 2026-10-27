#!/usr/bin/env node
/**
 * LocAI v6.8.6 Gate A — Linux/macOS simulation of LocAI Senses' Shortcuts runner (`npm run tai:shortcuts-sim`).
 *
 * Compiles, with any Swift toolchain (Foundation only; LOCAI_SWIFTC or swiftc on PATH):
 *   1. scripts/tai-native/Senses/ShortcutsRunner.swift, unchanged,
 *   2. tests/support/shortcuts-runner/scenarios.swift as main.swift,
 * then runs it against scripts/tai-native/fixture-shortcuts.mjs as the `shortcuts` executable: real child processes,
 * real signals, real temp files. Prints one JSON line per scenario. Not Apple's `shortcuts` tool and not the owner's
 * Mac: whether Senses.app reaches Private Cloud Compute is checked by the Gate S smoke panel.
 */
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync, chmodSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { findSwiftc } from './bargein-sim.mjs';

const ROOT = process.cwd();   // run from the LocAI folder; tests bundle this file elsewhere
const PRELUDE = 'import Foundation\n#if canImport(Glibc)\nimport Glibc\n#elseif canImport(Darwin)\nimport Darwin\n#endif\n';

export function assembleShortcutsSim(root = ROOT) {
  return {
    'main.swift': PRELUDE + readFileSync(join(root, 'tests/support/shortcuts-runner/scenarios.swift'), 'utf8'),
    'ShortcutsRunner.swift': readFileSync(join(root, 'scripts/tai-native/Senses/ShortcutsRunner.swift'), 'utf8'),
  };
}

/** Compile and run. Returns { ran:false, reason } without a toolchain; never reports a pass it did not observe. */
export function runShortcutsSim({ root = ROOT, env = process.env } = {}) {
  const tool = findSwiftc(env);
  if (!tool) return { ran: false, reason: 'No Swift toolchain (set LOCAI_SWIFTC or put swiftc on PATH).' };
  const dir = mkdtempSync(join(tmpdir(), 'locai-shortcuts-'));
  try {
    for (const [name, text] of Object.entries(assembleShortcutsSim(root))) writeFileSync(join(dir, name), text);
    const exe = join(dir, 'shortcuts-sim');
    const c = spawnSync(tool.swiftc, ['-swift-version', '5', '-O', '-module-name', 'ShortcutsSim', '-o', exe, join(dir, 'main.swift'), join(dir, 'ShortcutsRunner.swift')], { encoding: 'utf8', timeout: 600000 });
    if (c.status !== 0) return { ran: false, compiled: false, reason: 'Swift compile failed', compiler: tool.version, output: `${c.stdout}${c.stderr}`.slice(-4000) };
    const fake = join(dir, 'shortcuts');
    copyFileSync(join(root, 'scripts/tai-native/fixture-shortcuts.mjs'), fake);
    chmodSync(fake, 0o755);
    const exchange = join(dir, 'x');
    mkdirSync(exchange, { mode: 0o700 });
    const r = spawnSync(exe, [fake, exchange], { encoding: 'utf8', timeout: 180000, env: { PATH: `${process.execPath.replace(/\/[^/]+$/, '')}:${env.PATH ?? ''}`, HOME: env.HOME ?? '' } });
    if (r.status !== 0) return { ran: false, compiled: true, reason: `simulation exited ${r.status ?? r.signal}`, compiler: tool.version, output: `${r.stdout}${r.stderr}`.slice(-4000) };
    return { ran: true, compiler: tool.version, rows: r.stdout.trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

if (/shortcuts-sim\.mjs$/.test(process.argv[1] ?? '')) {
  const out = runShortcutsSim();
  if (!out.ran) { console.log(`NOT RUN — ${out.reason}${out.output ? `\n${out.output}` : ''}`); process.exit(out.compiled === false ? 1 : 0); }
  console.log(`Shortcuts runner simulation (${out.compiler}). Real processes against a fake shortcuts command; not Apple's tool.\n`);
  for (const r of out.rows) { const { scenario, correct, leftovers, ...rest } = r; console.log(`${String(scenario).padEnd(36)} ${correct ? 'correct' : 'WRONG  '} ${JSON.stringify(rest)}${leftovers.length ? ` LEFTOVER ${leftovers.join(' ')}` : ''}`); }
  process.exit(out.rows.every(r => r.correct) ? 0 : 1);
}
