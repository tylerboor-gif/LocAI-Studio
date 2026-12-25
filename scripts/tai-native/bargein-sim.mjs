#!/usr/bin/env node
/**
 * LocAI v6.8.5 Gate B — scripted barge-in reproduction (`npm run tai:bargein-sim`).
 * v6.8.8.5 Gate 0: sandbox CI runs it (and the ambient, voice-input and shortcuts simulations) as its own named check,
 * `ci-native-bargein`, on every push that changes scripts/tai-native/ (scripts/probe/probes/ci-native-sim.mjs).
 *
 * Compiles, with any Swift toolchain (macOS or Linux; Foundation only):
 *   1. the shared R2-POLICY block,
 *   2. the v6.8.3 Listener's turn and barge-in members, extracted at run time from scripts/tai-speech/TaiSpeechHelper.swift
 *      (the LOCAI_TAI_VOICE_PATH=legacy helper) with only the substitutions listed in LEGACY_SUBSTITUTIONS,
 *   3. LocAI Voice's VoiceTurnEngine (scripts/tai-native/Voice/BargeIn.swift),
 *   4. LocAI Voice's level meter (scripts/tai-native/Voice/SignalMeter.swift; v6.8.5 voice closure),
 *   5. tests/support/voice-bargein/{harness,scenarios}.swift,
 *   6. LocAI Voice's ambient engine (scripts/tai-native/Voice/Ambient.swift; v6.8.8 Gate A2: her TIA spellings),
 * then prints one JSON line per scenario and listener. Scripted inputs only: not acoustic evidence and not the owner's
 * Mac comparison of the two speech paths.
 */
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = process.cwd();   // run from the LocAI folder (npm run tai:bargein-sim); tests bundle this file elsewhere

/** Exact text replacements applied to the extracted legacy members; each must match exactly once. */
export const LEGACY_SUBSTITUTIONS = [
  ['    var turnTimer: DispatchWorkItem?', '    var turnTimer: SimWork?', 'main-queue timer → virtual scheduler'],
  ['        let t = DispatchWorkItem { [weak self] in self?.closeTurn() }', '        let t = SimWork { [weak self] in self?.closeTurn() }', 'main-queue timer → virtual scheduler'],
  ['        DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(isFinal ? 900 : 1600), execute: t)', '        simAfter(isFinal ? 900 : 1600, t)', 'main-queue timer → virtual scheduler'],
  ['    weak var speaker: Speaker?', '    var speaker: SimSpeaker?', 'AVSpeechSynthesizer speaker → scripted speaker'],
];

const between = (s, from, to) => {
  const a = s.indexOf(from), b = s.indexOf(to, a + 1);
  if (a < 0 || b < 0) throw new Error(`legacy extraction marker missing: ${a < 0 ? from : to}`);
  return s.slice(a, b);
};

/** The legacy Listener's turn/barge-in members as a standalone class (no AVFoundation members). */
export function extractLegacyListener(root = ROOT) {
  const src = readFileSync(join(root, 'scripts/tai-speech/TaiSpeechHelper.swift'), 'utf8');
  const listener = between(src, 'final class Listener', '\n// ── command loop');
  let members = between(listener, '    // turn assembly', '    func start(localeId') + between(listener, '    func onEnergy(', '    func stop(reason');
  for (const [from, to] of LEGACY_SUBSTITUTIONS) {
    const n = members.split(from).length - 1;
    if (n !== 1) throw new Error(`legacy substitution matched ${n} times: ${from.trim()}`);
    members = members.replace(from, to);
  }
  if (/AVAudio|SpeechAnalyzer|SpeechTranscriber|DispatchQueue\.main\.asyncAfter/.test(members)) throw new Error('legacy extraction still references platform APIs');
  return `/// Extracted from scripts/tai-speech/TaiSpeechHelper.swift (Listener) by scripts/tai-native/bargein-sim.mjs.\nfinal class LegacyListener {\n${members}}\n`;
}

export function assembleSim(root = ROOT) {
  const policySrc = readFileSync(join(root, 'scripts/tai-speech/TaiSpeechHelper.swift'), 'utf8');
  const policy = between(policySrc, '// R2-POLICY-BEGIN', '// R2-POLICY-END') + '// R2-POLICY-END\n';
  const harness = readFileSync(join(root, 'tests/support/voice-bargein/harness.swift'), 'utf8').replace('// LEGACY-LISTENER (inserted by the driver)', extractLegacyListener(root));
  return {
    'main.swift': ['import Foundation', policy, harness, readFileSync(join(root, 'tests/support/voice-bargein/scenarios.swift'), 'utf8')].join('\n'),
    'BargeIn.swift': 'import Foundation\n' + readFileSync(join(root, 'scripts/tai-native/Voice/BargeIn.swift'), 'utf8'),
    'SignalMeter.swift': readFileSync(join(root, 'scripts/tai-native/Voice/SignalMeter.swift'), 'utf8'),
    // v6.8.8 Gate A2 (item 9): VoiceTurnEngine.addressNames takes her TIA spellings from AmbientEngine.tiaSpellings, so
    // the engine is compiled with Ambient.swift, as in LocAI Voice (words() comes from the R2 policy in main.swift).
    'Ambient.swift': 'import Foundation\n' + readFileSync(join(root, 'scripts/tai-native/Voice/Ambient.swift'), 'utf8'),
  };
}

export function findSwiftc(env = process.env) {
  const candidates = [env.LOCAI_SWIFTC, 'swiftc'].filter(Boolean);
  for (const c of candidates) { const r = spawnSync(c, ['--version'], { encoding: 'utf8' }); if (r.status === 0) return { swiftc: c, version: (r.stdout || r.stderr).split('\n')[0] }; }
  return null;
}

/** Why a Swift simulation did not run: names what is missing, so a NOT RUN says what to install or set. */
export function swiftcMissingReason(env = process.env) {
  return `Swift toolchain missing: ${env.LOCAI_SWIFTC ? `LOCAI_SWIFTC=${env.LOCAI_SWIFTC} does not run` : 'LOCAI_SWIFTC not set'}, and no swiftc on PATH`;
}

/** Compile and run. Returns { ran:false, reason } without a toolchain; never reports a pass it did not observe. */
export function runSim({ root = ROOT, env = process.env } = {}) {
  const tool = findSwiftc(env);
  if (!tool) return { ran: false, reason: swiftcMissingReason(env) };
  const dir = mkdtempSync(join(tmpdir(), 'locai-bargein-'));
  try {
    const files = assembleSim(root);
    for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
    const exe = join(dir, 'bargein-sim');
    const c = spawnSync(tool.swiftc, ['-swift-version', '5', '-O', '-module-name', 'BargeInSim', '-o', exe, join(dir, 'main.swift'), join(dir, 'BargeIn.swift'), join(dir, 'SignalMeter.swift'), join(dir, 'Ambient.swift')], { encoding: 'utf8', timeout: 600000 });
    if (c.status !== 0) return { ran: false, compiled: false, reason: 'Swift compile failed', compiler: tool.version, output: `${c.stdout}${c.stderr}`.slice(-4000) };
    const r = spawnSync(exe, [], { encoding: 'utf8', timeout: 120000 });
    if (r.status !== 0) return { ran: false, compiled: true, reason: `simulation exited ${r.status}`, compiler: tool.version, output: `${r.stdout}${r.stderr}`.slice(-4000) };
    const lines = r.stdout.trim().split('\n').filter(Boolean).map(l => JSON.parse(l));
    return { ran: true, compiler: tool.version, rows: lines.filter(l => !l.spec && !l.meter && !l.yieldScenario && !l.interruptionWords && !l.turnBoundaryScenario && !l.reReportedScenario && !l.turnTakingScenario && !l.selfEchoScenario && !l.selfEchoParity), selfEcho: lines.filter(l => l.selfEchoScenario), selfEchoParity: lines.find(l => l.selfEchoParity)?.selfEchoParity ?? null, turnBoundaries: lines.filter(l => l.turnBoundaryScenario), reReported: lines.filter(l => l.reReportedScenario), turnTaking: lines.filter(l => l.turnTakingScenario), spec: lines.find(l => l.spec) ?? null, meter: lines.find(l => l.meter)?.meter ?? null, yields: lines.filter(l => l.yieldScenario), interruptionWords: lines.find(l => l.interruptionWords)?.interruptionWords ?? null };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

if (/bargein-sim\.mjs$/.test(process.argv[1] ?? '')) {
  const out = runSim();
  if (!out.ran) { console.log(`NOT RUN — ${out.reason}${out.output ? `\n${out.output}` : ''}`); process.exit(1); }
  console.log(`Scripted barge-in reproduction (${out.compiler}). Not acoustic evidence; not the owner's Mac comparison.\n`);
  const pad = (s, n) => String(s).padEnd(n);
  console.log(`${pad('scenario', 44)} ${pad('legacy v6.8.3 listener', 26)} ${pad('engine, channel-0 gate', 26)} LocAI Voice turn engine (aligned gate)`);
  const by = new Map();
  for (const row of out.rows) by.set(row.scenario, { ...(by.get(row.scenario) ?? {}), [row.listener]: row });
  const cell = (r) => (r ? `${r.correct ? 'correct' : 'WRONG  '} barge ${r.bargeIns} finals ${r.finals}` : 'n/a (no tuning)');
  for (const [id, r] of by) console.log(`${pad(id, 44)} ${pad(cell(r['legacy-v6.8.3-listener']), 26)} ${pad(cell(r['engine-channel0-measurement']), 26)} ${cell(r['voice-turn-engine'])}${r['voice-turn-engine'].knownLimit ? '  (known limit)' : ''}`);
  console.log('\nv6.8.5.2 conversational interruption (LocAI Voice turn engine only):');
  for (const y of out.yields) console.log(`${pad(y.yieldScenario, 44)} ${y.correct ? 'correct' : 'WRONG  '} policy ${y.policy} · yields ${y.yields} ${JSON.stringify(y.yieldOutcomes)} · barge ${y.bargeIns} · finals ${y.finals} · sentences ${y.sentencesSpoken}/${y.sentences}`);
  console.log('\nv6.8.8.13 her own voice in a long reply (LocAI Voice turn engine only):');
  for (const r of out.selfEcho) console.log(`${pad(r.selfEchoScenario, 44)} ${r.correct ? 'correct' : 'WRONG  '} policy ${r.policy} · yields ${r.yields} · barge ${r.bargeIns} · finals ${r.finals.length} · sentences ${r.sentencesSpoken}/${r.sentences}`);
}
