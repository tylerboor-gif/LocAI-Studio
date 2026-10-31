#!/usr/bin/env node
/**
 * LocAI v6.8.6.1 Gate F — scripted generated-speech bookkeeping scenarios (`npm run tai:playback-sim`).
 *
 * Compiles, with any Swift toolchain (Foundation only), LocAI Voice's GeneratedPlayback.swift (unchanged) with
 * tests/support/voice-playback/scenarios.swift, then prints one JSON line per scenario. Sample counts, not audio: not
 * acoustic evidence. NOT RUN exits 1.
 */
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { findSwiftc, swiftcMissingReason } from './bargein-sim.mjs';

const ROOT = process.cwd();
export function runPlaybackSim({ root = ROOT, env = process.env } = {}) {
  const tool = findSwiftc(env);
  if (!tool) return { ran: false, reason: swiftcMissingReason(env) };
  const dir = mkdtempSync(join(tmpdir(), 'locai-playback-'));
  try {
    writeFileSync(join(dir, 'main.swift'), 'import Foundation\n' + readFileSync(join(root, 'tests/support/voice-playback/scenarios.swift'), 'utf8'));
    writeFileSync(join(dir, 'GeneratedPlayback.swift'), 'import Foundation\n' + readFileSync(join(root, 'scripts/tai-native/Voice/GeneratedPlayback.swift'), 'utf8'));
    const exe = join(dir, 'playback-sim');
    const c = spawnSync(tool.swiftc, ['-swift-version', '5', '-O', '-module-name', 'PlaybackSim', '-o', exe, join(dir, 'main.swift'), join(dir, 'GeneratedPlayback.swift')], { encoding: 'utf8', timeout: 600000 });
    if (c.status !== 0) return { ran: false, compiled: false, reason: 'Swift compile failed', compiler: tool.version, output: `${c.stdout}${c.stderr}`.slice(-4000) };
    const r = spawnSync(exe, [], { encoding: 'utf8', timeout: 60000 });
    if (r.status !== 0) return { ran: false, compiled: true, reason: `simulation exited ${r.status}`, compiler: tool.version, output: `${r.stdout}${r.stderr}`.slice(-4000) };
    return { ran: true, compiler: tool.version, rows: r.stdout.trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
if (/playback-sim\.mjs$/.test(process.argv[1] ?? '')) {
  const out = runPlaybackSim();
  if (!out.ran) { console.log(`NOT RUN — ${out.reason}${out.output ? `\n${out.output}` : ''}`); process.exit(1); }
  console.log(`Scripted generated-speech bookkeeping (${out.compiler}). Linux simulation; not acoustic evidence.\n`);
  for (const r of out.rows) console.log(`${String(r.scenario).padEnd(36)} ${r.correct ? 'correct' : 'WRONG  '} ${JSON.stringify(Object.fromEntries(Object.entries(r).filter(([k]) => k !== 'scenario' && k !== 'correct')))}`);
  process.exit(out.rows.length && out.rows.every(r => r.correct) ? 0 : 1);
}
