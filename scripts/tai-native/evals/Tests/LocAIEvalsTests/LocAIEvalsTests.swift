// LocAI v6.8.7.2 D5 — one test per skill. The launcher runs one with `swift test --filter LocAIEvalsTests.<name>`, with
// the skill, subject and size in the environment; a bare `swift test` (no LOCAI_EVALS_SKILL) runs nothing and passes.
// Engine label: "locai-checker" until the Evaluations conformance (coded against the sandbox Mac's SDK dump) lands;
// the result file always says which engine scored it.
import Testing
import Foundation
import LocAIEvalsCore
#if canImport(Evaluations)
#warning("LOCAI_EVALUATIONS_IMPORTED")   // read by the evals-package-build probe: the compiler could see Apple's Evaluations
#endif

let ENGINE = "locai-checker"
let JUDGED: Set<String> = ["fast-lane-quality", "web-faithfulness"]

func check(_ id: String) async throws {
    let c = EvalConfig.fromEnvironment()
    guard c.wants(id) else { return }
    let r = try await runSkill(c)
    try Report.write(c, rows: r.rows, engine: ENGINE, judge: JUDGED.contains(id) ? "apple-on-device" : nil, metrics: r.metrics)
}

@Suite(.serialized) struct LocAIEvalsTests {
    @Test func routingAccuracy() async throws { try await check("routing-accuracy") }
    @Test func typedOutput() async throws { try await check("typed-output") }
    @Test func fastLaneQuality() async throws { try await check("fast-lane-quality") }
    @Test func latency() async throws { try await check("latency") }
    @Test func context() async throws { try await check("context") }
    @Test func falseRefusals() async throws { try await check("guardrail-false-refusals") }
    @Test func toolUse() async throws { try await check("tool-use") }
    @Test func webFaithfulness() async throws { try await check("web-faithfulness") }
    @Test func resourceCost() async throws { try await check("resource-cost") }
}
