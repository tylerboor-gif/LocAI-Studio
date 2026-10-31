#!/usr/bin/env node
/**
 * LocAI v6.8.6.1 Gate A — scripted scribe-mode scenarios (`npm run tai:scribe-sim`).
 *
 * Compiles, with any Swift toolchain (macOS or Linux; Foundation only), LocAI Voice's ScribeEngine
 * (scripts/tai-native/Voice/Scribe.swift, unchanged), AmbientEngine (Ambient.swift, unchanged, for its wake parsing),
 * words() extracted from Voice/VoiceModule.swift and tests/support/voice-scribe/scenarios.swift, then prints one JSON line
 * per scenario. Scripted recognizer results and input levels: not acoustic evidence. NOT RUN exits 1.
 */
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { findSwiftc, swiftcMissingReason } from './bargein-sim.mjs';
import { extractWords } from './ambient-sim.mjs';

const ROOT = process.cwd();

export function assembleScribeSim(root = ROOT) {
  return {
    'main.swift': ['import Foundation', extractWords(root), readFileSync(join(root, 'tests/support/voice-scribe/scenarios.swift'), 'utf8')].join('\n'),
    'Ambient.swift': 'import Foundation\n' + readFileSync(join(root, 'scripts/tai-native/Voice/Ambient.swift'), 'utf8'),
    'Scribe.swift': 'import Foundation\n' + readFileSync(join(root, 'scripts/tai-native/Voice/Scribe.swift'), 'utf8'),
  };
}

export function runScribeSim({ root = ROOT, env = process.env } = {}) {
  const tool = findSwiftc(env);
  if (!tool) return { ran: false, reason: swiftcMissingReason(env) };
  const dir = mkdtempSync(join(tmpdir(), 'locai-scribe-'));
  try {
    const files = assembleScribeSim(root);
    for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
    const exe = join(dir, 'scribe-sim');
    const c = spawnSync(tool.swiftc, ['-swift-version', '5', '-O', '-module-name', 'ScribeSim', '-o', exe, ...Object.keys(files).map(f => join(dir, f))], { encoding: 'utf8', timeout: 600000 });
    if (c.status !== 0) return { ran: false, compiled: false, reason: 'Swift compile failed', compiler: tool.version, output: `${c.stdout}${c.stderr}`.slice(-4000) };
    const r = spawnSync(exe, [], { encoding: 'utf8', timeout: 120000 });
    if (r.status !== 0) return { ran: false, compiled: true, reason: `simulation exited ${r.status}`, compiler: tool.version, output: `${r.stdout}${r.stderr}`.slice(-4000) };
    return { ran: true, compiler: tool.version, rows: r.stdout.trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

if (/scribe-sim\.mjs$/.test(process.argv[1] ?? '')) {
  const out = runScribeSim();
  if (!out.ran) { console.log(`NOT RUN — ${out.reason}${out.output ? `\n${out.output}` : ''}`); process.exit(1); }
  console.log(`Scripted scribe-mode scenarios (${out.compiler}). Linux simulation; not acoustic evidence.\n`);
  for (const r of out.rows) console.log(`${String(r.scenario).padEnd(34)} ${r.correct ? 'correct' : 'WRONG  '} ${JSON.stringify(Object.fromEntries(Object.entries(r).filter(([k]) => !['scenario', 'correct', 'violations'].includes(k))))}${r.violations?.length ? ` VIOLATIONS ${r.violations.join(' ')}` : ''}`);
  process.exit(out.rows.length && out.rows.every(r => r.correct) ? 0 : 1);
}
