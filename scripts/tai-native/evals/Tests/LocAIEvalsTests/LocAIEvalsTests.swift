// LocAI v6.8.7.2 D5 — one test per skill. The launcher runs one with `swift test --filter LocAIEvalsTests.<name>`, with
// the skill, subject and size in the environment; a bare `swift test` (no LOCAI_EVALS_SKILL) runs nothing and passes.
// Engine: "apple-evaluations" where Apple's Evaluations framework can be imported (Xcode) and this Mac runs macOS 27
// (AppleEvaluation.swift); otherwise LocAI's own checker, "locai-checker". The result file always says which scored it.
import Testing
import Foundation
import LocAIEvalsCore
#if canImport(Evaluations)
#warning("LOCAI_EVALUATIONS_IMPORTED")   // read by the evals-package-build probe: the compiler could see Apple's Evaluations
#endif

let JUDGED: Set<String> = Set(JUDGE_DIMENSIONS.keys)

func check(_ id: String) async throws {
    let c = EvalConfig.fromEnvironment()
    guard c.wants(id) else { return }
    let judge: String? = JUDGED.contains(id) ? "apple-on-device" : nil
    #if canImport(Evaluations)
    if #available(macOS 27.0, *) {
        let r = try await runWithAppleEvaluations(c)
        try Report.write(c, rows: r.rows, engine: "apple-evaluations", judge: judge, metrics: r.metrics)
        return
    }
    #endif
    let r = try await runSkill(c)
    try Report.write(c, rows: r.rows, engine: "locai-checker", judge: judge, metrics: r.metrics)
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
