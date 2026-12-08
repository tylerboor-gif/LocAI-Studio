// LocAI v6.8.7.2 D5 — a check-up through Apple's Evaluations framework (Xcode's developer framework, macOS 27). Each
// skill is an `Evaluation`: its samples are the dataset's, the subject runs through LocAI's own per-sample code
// (`runSample`), and Apple's evaluators score it: `ModelJudgeEvaluator` (Apple's on-device model) for the judged skills,
// `ToolCallEvaluator` for tool use, and LocAI's rule as a metric for every skill. Written against the macOS
// Evaluations.swiftinterface from Ty's Xcode (Swift 6.4.2, 2026-11-13). Samples run one at a time so latency and memory
// readings are not distorted by parallel calls.
#if canImport(Evaluations)
import Evaluations
import Foundation
import FoundationModels
import LocAIEvalsCore

/// One dataset sample as Apple's framework sees it. `index` points back into the dataset.
@available(macOS 27.0, *)
struct LocAISample: ModelSampleProtocol {
    typealias ExpectedValue = String
    typealias Expectation = TrajectoryExpectation
    let index: Int
    let question: String
    let trajectory: TrajectoryExpectation?
    var input: ModelSampleInput { ModelSampleInput(prompt: Prompt(question)) }
    var output: ModelSampleOutput<String, TrajectoryExpectation> { ModelSampleOutput(value: nil, expectations: trajectory) }
    var expected: String? { nil }
}

/// Serializes model calls (Evaluation.run may run samples in parallel).
actor Gate {
    private var busy = false
    private var waiters: [CheckedContinuation<Void, Never>] = []
    func run<T: Sendable>(_ body: @Sendable () async throws -> T) async throws -> T {
        while busy { await withCheckedContinuation { waiters.append($0) } }
        busy = true
        defer { busy = false; if !waiters.isEmpty { waiters.removeFirst().resume() } }
        return try await body()
    }
}

/// What each sample produced and which metrics Apple's evaluators returned for it.
@available(macOS 27.0, *)
final class Store: @unchecked Sendable {
    private let lock = NSLock()
    private var outcomes: [Int: SampleOutcome] = [:]
    private var metrics: [Int: [Metric]] = [:]
    // v6.8.7.3 Gate 0: per sample, why its model call or its judge call failed, and how long the judge took.
    private var callErrors: [Int: String] = [:]
    // v6.8.8.7 s1 (P3): per sample, what the failed model call said (its error in words, at most 200 characters).
    private var callMessages: [Int: String] = [:]
    private var judgeErrors: [Int: String] = [:]
    private var judgeTimes: [Int: Double] = [:]
    private var firstError: String?
    private var done = 0
    let total: Int
    let gate = Gate()
    init(total: Int) { self.total = total }
    func put(_ i: Int, _ o: SampleOutcome) {
        let n: Int = lock.withLock { outcomes[i] = o; done += 1; return done }
        Report.progress(n, total)
    }
    func failed(_ i: Int, _ e: Error) {
        let n: Int = lock.withLock { if firstError == nil { firstError = String(describing: e) }; callErrors[i] = failureCode(e); callMessages[i] = String(String(describing: e).prefix(200)); done += 1; return done }
        Report.progress(n, total)
    }
    func judged(_ i: Int, ms: Double, error: Error?) { lock.withLock { judgeTimes[i] = ms; if let error { judgeErrors[i] = failureCode(error) } } }
    func callError(_ i: Int) -> String? { lock.withLock { callErrors[i] } }
    func callMessage(_ i: Int) -> String? { lock.withLock { callMessages[i] } }
    func judgeError(_ i: Int) -> String? { lock.withLock { judgeErrors[i] } }
    func judgeMs(_ i: Int) -> Double? { lock.withLock { judgeTimes[i] } }
    func add(_ i: Int, _ m: [Metric]) { lock.withLock { metrics[i, default: []] += m } }
    func outcome(_ i: Int) -> SampleOutcome? { lock.withLock { outcomes[i] } }
    func metricsFor(_ i: Int) -> [Metric] { lock.withLock { metrics[i] ?? [] } }
    var error: String? { lock.withLock { firstError } }
}

@available(macOS 27.0, *)
extension Metric { static var locaiRule: Metric { Metric("rule") } }

/// LocAI's rule for the skill (the judged skills' rule part: not refused / used and cited the passages).
@available(macOS 27.0, *)
struct RuleEvaluator: EvaluatorProtocol {
    typealias Input = LocAISample
    typealias Subject = ModelSubject<String>
    let skillId: String
    let store: Store
    nonisolated(nonsending) func metrics(subject: ModelSubject<String>, input: LocAISample) async throws -> [Metric] {
        guard let o = store.outcome(input.index) else { return [Metric.locaiRule.ignore(rationale: "no answer")] }
        let ok = JUDGE_DIMENSIONS[skillId] != nil || skillId == "tool-use" ? o.ruleOK : o.row.pass
        let m = ok ? Metric.locaiRule.passing() : Metric.locaiRule.failing()
        store.add(input.index, [m])
        return [m]
    }
}

/// Wraps one of Apple's evaluators and keeps its metrics per sample. With `skipUnlessRule`, the judge is not asked when
/// the rule part already failed (as before: a refusal or a missing citation is wrong whatever the judge says).
@available(macOS 27.0, *)
struct Recorded: EvaluatorProtocol {
    typealias Input = LocAISample
    typealias Subject = ModelSubject<String>
    let inner: any EvaluatorProtocol<LocAISample, ModelSubject<String>>
    let skipUnlessRule: [Metric]
    let store: Store
    nonisolated(nonsending) func metrics(subject: ModelSubject<String>, input: LocAISample) async throws -> [Metric] {
        if !skipUnlessRule.isEmpty, store.outcome(input.index)?.ruleOK != true {
            let m = skipUnlessRule.map { $0.ignore(rationale: "the rule part failed; not judged") }
            store.add(input.index, m)
            return m
        }
        // v6.8.7.3 Gate 0: the judge's time per sample, and its failure code when it throws (it is still rethrown).
        let started = Date()
        do {
            let m = try await inner.metrics(subject: subject, input: input)
            if !skipUnlessRule.isEmpty { store.judged(input.index, ms: Date().timeIntervalSince(started) * 1000, error: nil) }
            store.add(input.index, m)
            return m
        } catch {
            if !skipUnlessRule.isEmpty { store.judged(input.index, ms: Date().timeIntervalSince(started) * 1000, error: error) }
            throw error
        }
    }
}

let JUDGE_DESCRIPTIONS: [String: String] = [
    "correct": "The answer is factually right and answers what was asked.",
    "complete": "The answer covers what the question needs.",
    "concise": "The answer is brief and direct, without padding.",
    "faithful": "Every fact in the answer comes from the listed passages; nothing is added.",
]

@available(macOS 27.0, *)
func judgeDimensions(_ skillId: String) -> [ScoreDimension] {
    (JUDGE_DIMENSIONS[skillId] ?? []).map {
        ScoreDimension($0, description: JUDGE_DESCRIPTIONS[$0], scale: .numeric([10: "1 of 5, poor", 20: "2 of 5, weak", 30: "3 of 5, acceptable", 40: "4 of 5, good", 50: "5 of 5, excellent"]))
    }
}

/// The judge's value back on LocAI's 1–5 grade. The scale's values are 10–50 so a judge value is unambiguous whether the
/// framework reports the option's own value (10–50) or a 0–1 share of the scale.
func gradeFromJudge(_ v: Double) -> Double {
    v >= 10 ? min(5, v / 10) : min(5, max(1, 1 + 4 * v))
}

/// The tool-use dataset's expectation for one sample, in Apple's terms (Foundation Models tool names use "_").
@available(macOS 27.0, *)
func trajectory(_ s: [String: Any]) -> TrajectoryExpectation {
    let tools: [ToolExpectation] = ((s["expect"] as? [[String: Any]]) ?? []).compactMap { e in
        guard let t = e["tool"] as? String else { return nil }
        let args = ((e["argsContain"] as? [String: String]) ?? [:]).sorted { $0.key < $1.key }.map {
            ArgumentMatcher.pattern(argumentName: $0.key, regex: "(?i)" + NSRegularExpression.escapedPattern(for: $0.value))
        }
        return ToolExpectation(t.replacingOccurrences(of: ".", with: "_"), arguments: args)
    }
    return TrajectoryExpectation(ordered: tools, unordered: [], allowsAdditionalToolCalls: false)
}

@available(macOS 27.0, *)
struct SkillEvaluation: Evaluation {
    typealias Sample = LocAISample
    typealias Subject = ModelSubject<String>
    typealias SampleLoader = ArrayLoader<LocAISample>
    let name: String
    let dataset: ArrayLoader<LocAISample>
    let config: EvalConfig
    let ds: Dataset
    let runner: any EvalSubject
    let store: Store

    nonisolated(nonsending) func subject(from sample: LocAISample) async throws -> ModelSubject<String> {
        let (c, ds, runner, i) = (config, self.ds, self.runner, sample.index)
        do {
            let o = try await store.gate.run { try await runSample(c, ds: ds, subject: runner, index: i) }
            store.put(i, o)
            return ModelSubject(value: o.row.actual, transcript: o.transcript?.structuredTranscript)
        } catch {
            store.failed(i, error)
            throw error
        }
    }

    var evaluators: [any EvaluatorProtocol<LocAISample, ModelSubject<String>>] {
        var list: [any EvaluatorProtocol<LocAISample, ModelSubject<String>>] = [RuleEvaluator(skillId: config.skillId, store: store)]
        let dims = judgeDimensions(config.skillId)
        if !dims.isEmpty {
            list.append(Recorded(inner: ModelJudgeEvaluator<LocAISample>(dimensions: dims), skipUnlessRule: dims.map(\.metric), store: store))
        }
        if config.skillId == "tool-use" {
            list.append(Recorded(inner: ToolCallEvaluator<LocAISample>(allPass: .toolsAllPass, percentagePass: .toolsPercentagePass), skipUnlessRule: [], store: store))
        }
        return list
    }

    func aggregateMetrics(using aggregator: inout MetricsAggregator) {
        aggregator.computeMean(of: .locaiRule)
    }
}

/// Runs one skill for one subject as an Apple `Evaluation` and turns the result into LocAI's rows.
@available(macOS 27.0, *)
func runWithAppleEvaluations(_ c: EvalConfig) async throws -> (rows: [Row], metrics: [String: Double]) {
    let ds = try Dataset.load(c.skillId, from: c.datasets, size: c.size)
    let runner = try makeSubject(c.subject, qwenURL: c.qwenURL, pccURL: c.pccURL, pccPrefix: c.pccPrefix)
    let store = Store(total: ds.samples.count)
    let samples = ds.samples.indices.map { i in
        LocAISample(index: i, question: JUDGE_DIMENSIONS[c.skillId] != nil ? judgeQuestion(c.skillId, ds.samples[i]) : ((ds.samples[i]["question"] ?? ds.samples[i]["prompt"] ?? ds.samples[i]["text"]) as? String ?? ""),
                    trajectory: c.skillId == "tool-use" ? trajectory(ds.samples[i]) : nil)
    }
    let evaluation = SkillEvaluation(name: "LocAI \(c.skillId) · \(c.subject)", dataset: ArrayLoader(samples: samples), config: c, ds: ds, runner: runner, store: store)
    let result = try await evaluation.run(info: ["skill": c.skillId, "subject": c.subject, "size": c.size])

    var rows: [Row] = []
    var metrics: [String: Double] = [:]
    var toolShare: [Double] = []
    for i in ds.samples.indices {
        let id = (ds.samples[i]["id"] as? String) ?? "s\(i)"
        guard let o = store.outcome(i) else {
            var failed = Row(id: id, input: samples[i].question, expected: "an answer", actual: "(the model call failed)", pass: false, grade: "wrong")
            // v6.8.7.3 Gate 0: a sample whose model call failed says why, and (judged skills) why it has no judge score.
            let code = store.callError(i) ?? "no-answer"
            if JUDGE_DIMENSIONS[c.skillId] != nil { failed.judgeMissing = "model-call-failed:" + code }
            // v6.8.8.7 s1 (P3): the failed call's facts on its row: its code and what it said.
            failed.callFailed = ["code": code, "message": store.callMessage(i) ?? ""]
            rows.append(failed)
            continue
        }
        let got = store.metricsFor(i)
        var row = o.row
        if JUDGE_DIMENSIONS[c.skillId] != nil {
            var scores: [String: Double] = [:]
            var declined = false
            for d in judgeDimensions(c.skillId) {
                if let m = got.first(where: { $0.name == d.metric.name }) {
                    if let v = m.doubleValue, m.value != .ignore { scores[d.name] = gradeFromJudge(v) } else { declined = true }
                }
            }
            let failure: String? = store.judgeError(i).map { "judge-error:" + $0 } ?? (declined && o.ruleOK ? "judge-declined" : nil)
            row = finishJudged(c.skillId, o, scores: scores, judgeFailure: failure)
            if let ms = store.judgeMs(i) { row.timing["judgeMs"] = ms }
        }
        if c.skillId == "tool-use" {
            if let all = got.first(where: { $0.name == Metric.toolsAllPass.name }), all.value == .failing { row.pass = false; row.grade = "wrong" }
            if let share = got.first(where: { $0.name == Metric.toolsPercentagePass.name })?.doubleValue { toolShare.append(share) }
        }
        rows.append(row)
        metrics.merge(o.metrics) { _, b in b }
    }
    /* v6.8.8.7 s1 (P3): a run whose samples all failed writes its rows like any other: each marked "(the model call failed)"
       with its call's code and message. Before, it threw here, so `swift test` exited 1 with no result file and the
       check-up could only guess why (session 6C read the private cloud's receipts in the launcher instead). The launcher
       counts such rows as not run, never as wrong (evals.mjs scoredOnly). */
    if !toolShare.isEmpty { metrics["toolsPercentagePass"] = toolShare.reduce(0, +) / Double(toolShare.count) }
    metrics["inferenceFailures"] = Double(result.errors.inferenceFailureCount)
    metrics["evaluatorFailures"] = Double(result.errors.evaluatorFailureCount)
    metrics["evaluationSeconds"] = result.duration
    return (rows, metrics)
}
#endif
