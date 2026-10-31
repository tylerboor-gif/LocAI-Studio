#!/usr/bin/env node
/**
 * LocAI v6.8.6.2 Gate D — scripted Apple-model tool-call bookkeeping (`npm run tai:apple-tools-sim`).
 *
 * Compiles, with any Swift toolchain (macOS or Linux; Foundation only), LocAI Senses' AppleToolCalls.swift (unchanged)
 * and tests/support/apple-tools/scenarios.swift, then prints one JSON line per scenario: declarations bounded, a call
 * emitted and answered, results bounded to 1,500 characters, the per-call deadline, at most 4 calls per turn, typed
 * refusals bound to their session, and abort. Linux simulation; the Foundation Models `Tool` glue is owner-Mac VERIFY.
 * NOT RUN exits 1.
 */
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { findSwiftc, swiftcMissingReason } from './bargein-sim.mjs';

const ROOT = process.cwd();

export function assembleAppleToolsSim(root = ROOT) {
  return {
    'AppleToolCalls.swift': readFileSync(join(root, 'scripts/tai-native/Senses/AppleToolCalls.swift'), 'utf8'),
    'main.swift': 'import Foundation\n' + readFileSync(join(root, 'tests/support/apple-tools/scenarios.swift'), 'utf8'),
  };
}

export function runAppleToolsSim({ root = ROOT, env = process.env } = {}) {
  const tool = findSwiftc(env);
  if (!tool) return { ran: false, reason: swiftcMissingReason(env) };
  const dir = mkdtempSync(join(tmpdir(), 'locai-apple-tools-'));
  try {
    const files = assembleAppleToolsSim(root);
    for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
    const exe = join(dir, 'apple-tools-sim');
    const c = spawnSync(tool.swiftc, ['-swift-version', '5', '-O', '-module-name', 'AppleToolsSim', '-o', exe, ...Object.keys(files).map(f => join(dir, f))], { encoding: 'utf8', timeout: 600000 });
    if (c.status !== 0) return { ran: false, compiled: false, reason: 'Swift compile failed', compiler: tool.version, output: `${c.stdout}${c.stderr}`.slice(-4000) };
    const r = spawnSync(exe, [], { encoding: 'utf8', timeout: 120000 });
    if (r.status !== 0) return { ran: false, compiled: true, reason: `simulation exited ${r.status}`, compiler: tool.version, output: `${r.stdout}${r.stderr}`.slice(-4000) };
    return { ran: true, compiler: tool.version, rows: r.stdout.trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

if (/apple-tools-sim\.mjs$/.test(process.argv[1] ?? '')) {
  const out = runAppleToolsSim();
  if (!out.ran) { console.log(`NOT RUN — ${out.reason}${out.output ? `\n${out.output}` : ''}`); process.exit(1); }
  console.log(`Scripted Apple-model tool-call scenarios (${out.compiler}). Linux simulation; the Tool glue is owner-Mac VERIFY.\n`);
  for (const r of out.rows) console.log(`${String(r.scenario).padEnd(34)} ${r.correct ? 'correct' : 'WRONG  '} ${JSON.stringify(Object.fromEntries(Object.entries(r).filter(([k]) => !['scenario', 'correct'].includes(k))))}`);
  process.exit(out.rows.length && out.rows.every(r => r.correct) ? 0 : 1);
}
