#!/usr/bin/env node
/**
 * LocAI v6.8.6 Gate E — Linux/macOS simulation of LocAI Voice's microphone choice (`npm run tai:voice-input-sim`).
 * Compiles scripts/tai-native/Voice/InputChoice.swift (unchanged, Foundation only) with tests/support/voice-input/
 * scenarios.swift and prints one JSON line per scenario. Decisions only: device enumeration, selection and voice
 * processing are Core Audio calls (AudioInputs.swift) checked on the owner's Mac (Gate S).
 */
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { findSwiftc } from './bargein-sim.mjs';

const ROOT = process.cwd();
export function runVoiceInputSim({ root = ROOT, env = process.env } = {}) {
  const tool = findSwiftc(env);
  if (!tool) return { ran: false, reason: 'No Swift toolchain (set LOCAI_SWIFTC or put swiftc on PATH).' };
  const dir = mkdtempSync(join(tmpdir(), 'locai-voice-input-'));
  try {
    writeFileSync(join(dir, 'main.swift'), 'import Foundation\n' + readFileSync(join(root, 'tests/support/voice-input/scenarios.swift'), 'utf8'));
    writeFileSync(join(dir, 'InputChoice.swift'), readFileSync(join(root, 'scripts/tai-native/Voice/InputChoice.swift'), 'utf8'));
    const exe = join(dir, 'voice-input-sim');
    const c = spawnSync(tool.swiftc, ['-swift-version', '5', '-O', '-module-name', 'VoiceInputSim', '-o', exe, join(dir, 'main.swift'), join(dir, 'InputChoice.swift')], { encoding: 'utf8', timeout: 600000 });
    if (c.status !== 0) return { ran: false, compiled: false, reason: 'Swift compile failed', compiler: tool.version, output: `${c.stdout}${c.stderr}`.slice(-4000) };
    const r = spawnSync(exe, [], { encoding: 'utf8', timeout: 60000 });
    if (r.status !== 0) return { ran: false, compiled: true, reason: `simulation exited ${r.status}`, compiler: tool.version, output: `${r.stdout}${r.stderr}`.slice(-4000) };
    return { ran: true, compiler: tool.version, rows: r.stdout.trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
if (/voice-input-sim\.mjs$/.test(process.argv[1] ?? '')) {
  const out = runVoiceInputSim();
  if (!out.ran) { console.log(`NOT RUN — ${out.reason}${out.output ? `\n${out.output}` : ''}`); process.exit(out.compiled === false ? 1 : 0); }
  for (const r of out.rows) console.log(`${String(r.scenario).padEnd(32)} ${r.correct ? 'correct' : 'WRONG'}`);
  process.exit(out.rows.every(r => r.correct) ? 0 : 1);
}
