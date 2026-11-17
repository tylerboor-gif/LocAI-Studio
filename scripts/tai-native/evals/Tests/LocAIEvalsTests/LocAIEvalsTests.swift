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

/// The engine a check-up on this Mac will use, decided the same way `check` decides it.
func engineName() -> String {
    #if canImport(Evaluations)
    if #available(macOS 27.0, *) { return "apple-evaluations" }
    return "locai-checker (macOS older than 27)"
    #else
    return "locai-checker (Evaluations not visible to the compiler)"
    #endif
}

func check(_ id: String) async throws {
    let c = EvalConfig.fromEnvironment()
    guard c.wants(id) else { return }
    Report.started()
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
    /// The evals-package-build probe asks which engine is used (no model call): LOCAI_EVALS_ENGINE_OUT names the file.
    @Test func engineCheck() throws {
        guard let out = ProcessInfo.processInfo.environment["LOCAI_EVALS_ENGINE_OUT"] else { return }
        try engineName().write(toFile: out, atomically: true, encoding: .utf8)
    }
    @Test func routingAccuracy() async throws { try await check("routing-accuracy") }
    @Test func typedOutput() async throws { try await check("typed-output") }
    @Test func fastLaneQuality() async throws { try await check("fast-lane-quality") }
    @Test func latency() async throws { try await check("latency") }
    @Test func context() async throws { try await check("context") }
    @Test func falseRefusals() async throws { try await check("guardrail-false-refusals") }
    @Test func toolUse() async throws { try await check("tool-use") }
    @Test func webFaithfulness() async throws { try await check("web-faithfulness") }
    @Test func resourceCost() async throws { try await check("resource-cost") }
    // v6.8.7.3 D1. (The two memory skills run in the launcher, through the production noticer: memory-evals.mjs.)
    @Test func carriesConversation() async throws { try await check("carries-conversation") }
    // v6.8.7.4 D3.
    @Test func picksUpWhereLeftOff() async throws { try await check("picks-up-where-left-off") }
}
