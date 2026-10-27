#!/usr/bin/env node
/**
 * LocAI v6.8.5 M9 — scripted ambient-listening scenarios (`npm run tai:ambient-sim`).
 *
 * Compiles, with any Swift toolchain (macOS or Linux; Foundation only), LocAI Voice's AmbientEngine
 * (scripts/tai-native/Voice/Ambient.swift, unchanged), words() extracted from Voice/VoiceModule.swift and
 * tests/support/voice-ambient/scenarios.swift, then prints one JSON line per scenario. Scripted recognizer results and
 * sound-classifier windows: not acoustic evidence, not SpeechTranscriber's real spellings, not SoundAnalysis labels.
 */
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { findSwiftc, swiftcMissingReason } from './bargein-sim.mjs';

const ROOT = process.cwd();   // run from the LocAI folder; tests bundle this file elsewhere

/** words() exactly as LocAI Voice defines it. */
export function extractWords(root = ROOT) {
  const src = readFileSync(join(root, 'scripts/tai-native/Voice/VoiceModule.swift'), 'utf8');
  const a = src.indexOf('func words(_ s: String) -> [String] {'), b = src.indexOf('\n}\n', a);
  if (a < 0 || b < 0) throw new Error('words() not found in VoiceModule.swift');
  return src.slice(a, b + 3);
}

export function assembleAmbientSim(root = ROOT) {
  return { 'main.swift': ['import Foundation', extractWords(root), readFileSync(join(root, 'tests/support/voice-ambient/scenarios.swift'), 'utf8')].join('\n'),
    'Ambient.swift': 'import Foundation\n' + readFileSync(join(root, 'scripts/tai-native/Voice/Ambient.swift'), 'utf8') };
}

export function runAmbientSim({ root = ROOT, env = process.env } = {}) {
  const tool = findSwiftc(env);
  if (!tool) return { ran: false, reason: swiftcMissingReason(env) };
  const dir = mkdtempSync(join(tmpdir(), 'locai-ambient-'));
  try {
    for (const [name, text] of Object.entries(assembleAmbientSim(root))) writeFileSync(join(dir, name), text);
    const exe = join(dir, 'ambient-sim');
    const c = spawnSync(tool.swiftc, ['-swift-version', '5', '-O', '-module-name', 'AmbientSim', '-o', exe, join(dir, 'main.swift'), join(dir, 'Ambient.swift')], { encoding: 'utf8', timeout: 600000 });
    if (c.status !== 0) return { ran: false, compiled: false, reason: 'Swift compile failed', compiler: tool.version, output: `${c.stdout}${c.stderr}`.slice(-4000) };
    const r = spawnSync(exe, [], { encoding: 'utf8', timeout: 120000 });
    if (r.status !== 0) return { ran: false, compiled: true, reason: `simulation exited ${r.status}`, compiler: tool.version, output: `${r.stdout}${r.stderr}`.slice(-4000) };
    return { ran: true, compiler: tool.version, rows: r.stdout.trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

if (/ambient-sim\.mjs$/.test(process.argv[1] ?? '')) {
  const out = runAmbientSim();
  if (!out.ran) { console.log(`NOT RUN — ${out.reason}${out.output ? `\n${out.output}` : ''}`); process.exit(1); }
  console.log(`Scripted ambient-listening scenarios (${out.compiler}). Not acoustic evidence.\n`);
  for (const r of out.rows) console.log(`${String(r.scenario).padEnd(40)} ${r.correct ? 'correct' : 'WRONG  '} finals ${JSON.stringify(r.finals)} counters ${JSON.stringify(r.counters)}${r.leaked.length ? ` LEAKED ${r.leaked.join(' ')}` : ''}${r.caught ? ` CAUGHT ${r.caught.join(' ')}` : ''}`);
  process.exit(out.rows.every(r => r.correct) ? 0 : 1);
}
