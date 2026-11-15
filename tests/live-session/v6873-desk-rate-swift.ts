// v6.8.7.3 D6 (Gate 4) — LocAI Senses' adaptive analysis rate (scripts/tai-native/Senses/AnalysisRate.swift, Foundation
// only) compiled with a small driver and run on the same scripted timelines as the fixture twin's mirror
// (scripts/tai-native/analysis-rate.mjs): the same frames are analysed at the same rates. Needs swiftc (NOT RUN without).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { findSwiftc, swiftcMissingReason } from '../../scripts/tai-native/bargein-sim.mjs';
import { simulate } from '../../scripts/tai-native/analysis-rate.mjs';
import { provesRan, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never };
type Row = { t: number; fps: number };
/** Scenarios: name → hands at time t (ms). The driver below spells out the same ones. */
const SCENARIOS: Record<string, { frameMs: number; durationMs: number; maxFps: number; hands: (t: number) => number }> = {
  idle: { frameMs: 1000 / 30, durationMs: 3000, maxFps: 15, hands: () => 0 },
  hand: { frameMs: 1000 / 30, durationMs: 3000, maxFps: 15, hands: () => 1 },
  visit: { frameMs: 1000 / 30, durationMs: 5000, maxFps: 15, hands: t => (t >= 1000 && t < 2000 ? 1 : 0) },
  blink: { frameMs: 1000 / 30, durationMs: 3000, maxFps: 15, hands: t => (t >= 500 && !(t >= 1500 && t < 1900) ? 1 : 0) },
  slow60: { frameMs: 1000 / 60, durationMs: 2000, maxFps: 10, hands: t => (t >= 400 ? 2 : 0) },
};
const DRIVER = `
import Foundation
func simulate(frameMs: Double, durationMs: Double, maxFps: Double, hands: (Double) -> Int) -> [[Double]] {
    var rate = AnalysisRate(maxFps: maxFps), out: [[Double]] = [], i = 0.0
    while i * frameMs <= durationMs {
        let t = (i * frameMs * 1000).rounded() / 1000
        i += 1
        if !rate.admit(t) { continue }
        out.append([t, rate.observe(hands: hands(t), nowMs: t)])
    }
    return out
}
let scenarios: [(String, Double, Double, Double, (Double) -> Int)] = [
    ("idle", 1000.0 / 30, 3000, 15, { _ in 0 }),
    ("hand", 1000.0 / 30, 3000, 15, { _ in 1 }),
    ("visit", 1000.0 / 30, 5000, 15, { t in t >= 1000 && t < 2000 ? 1 : 0 }),
    ("blink", 1000.0 / 30, 3000, 15, { t in t >= 500 && !(t >= 1500 && t < 1900) ? 1 : 0 }),
    ("slow60", 1000.0 / 60, 2000, 10, { t in t >= 400 ? 2 : 0 }),
]
var result: [String: [[Double]]] = [:]
for (name, frameMs, durationMs, maxFps, hands) in scenarios { result[name] = simulate(frameMs: frameMs, durationMs: durationMs, maxFps: maxFps, hands: hands) }
let data = try! JSONSerialization.data(withJSONObject: result, options: [.sortedKeys])
print(String(data: data, encoding: .utf8)!)
`;

function runSwift(): { ran: boolean; reason?: string; out?: Record<string, number[][]> } {
  const tool = findSwiftc();
  if (!tool) return { ran: false, reason: swiftcMissingReason() };
  const dir = mkdtempSync(join(tmpdir(), 'locai-desk-rate-'));
  try {
    writeFileSync(join(dir, 'AnalysisRate.swift'), readFileSync('scripts/tai-native/Senses/AnalysisRate.swift', 'utf8'));
    writeFileSync(join(dir, 'main.swift'), DRIVER);
    const exe = join(dir, 'desk-rate');
    const c = spawnSync(tool.swiftc, ['-swift-version', '5', '-O', '-module-name', 'DeskRateSim', '-o', exe, join(dir, 'main.swift'), join(dir, 'AnalysisRate.swift')], { encoding: 'utf8', timeout: 600000 });
    if (c.status !== 0) return { ran: false, reason: `Swift compile failed: ${`${c.stdout}${c.stderr}`.slice(-800)}` };
    const r = spawnSync(exe, [], { encoding: 'utf8', timeout: 60000 });
    if (r.status !== 0) return { ran: false, reason: `simulation exited ${r.status}` };
    return { ran: true, out: JSON.parse(r.stdout.trim()) };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

const sim = runSwift();
provesRan({ ...C, id: 'v6873.desk.swift_rate_matches_twin', evidence: 'production-behavior', sourceRef: 'Senses/AnalysisRate.swift (compiled) vs scripts/tai-native/analysis-rate.mjs' }, sim.ran, sim.reason, () => {
  for (const [name, s] of Object.entries(SCENARIOS)) {
    const js: Row[] = simulate(s), swift = (sim.out![name] ?? []).map(([t, fps]) => ({ t, fps }));
    assert.equal(swift.length, js.length, `${name}: same number of analysed frames`);
    swift.forEach((row, i) => { assert.ok(Math.abs(row.t - js[i].t) < 0.01, `${name} #${i}: same frame`); assert.equal(row.fps, js[i].fps, `${name} #${i}: same rate`); });
  }
});

finishEvidenceSuite();
