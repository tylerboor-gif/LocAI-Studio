#!/usr/bin/env node
/**
 * LocAI v6.8.7 R3 — compiles scripts/tai-native/Senses/HandsRules.swift (Foundation only) with
 * tests/support/hands-rules/main.swift and runs it: owner-input polling, window matching and practice-Chrome rules.
 * Runs on Linux (quick lane, with swiftc) and on the hosted macOS native preflight (check: hands-rules-sim).
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { findSwiftc, swiftcMissingReason } from './bargein-sim.mjs';

export function runHandsRulesSim({ root = process.cwd(), env = process.env } = {}) {
  const tool = findSwiftc(env);
  if (!tool) return { ran: false, notRun: true, reason: swiftcMissingReason(env) };
  const dir = mkdtempSync(join(tmpdir(), 'locai-hands-rules-'));
  try {
    const exe = join(dir, 'hands-rules-sim');
    const c = spawnSync(tool.swiftc, ['-swift-version', '5', '-o', exe, join(root, 'tests/support/hands-rules/main.swift'), join(root, 'scripts/tai-native/Senses/HandsRules.swift')], { encoding: 'utf8', timeout: 600000 });
    if (c.status !== 0) return { ran: false, compiled: false, compiler: tool.version, output: `${c.stdout}${c.stderr}`.slice(-4000) };
    const r = spawnSync(exe, [], { encoding: 'utf8', timeout: 60000 });
    return { ran: true, compiler: tool.version, ok: r.status === 0 && r.stdout.trim() === 'OK', output: `${r.stdout}${r.stderr}`.trim().slice(-4000) };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
if (/hands-rules-sim\.mjs$/.test(process.argv[1] ?? '')) {
  const out = runHandsRulesSim();
  if (out.notRun) { console.log(`NOT RUN — ${out.reason}`); process.exit(1); }
  if (!out.ran) { console.log(`FAIL — Swift compile failed (${out.compiler})\n${out.output}`); process.exit(1); }
  console.log(`${out.ok ? 'PASS' : 'FAIL'} — hands rules (${out.compiler})\n${out.output}`); process.exit(out.ok ? 0 : 1);
}
