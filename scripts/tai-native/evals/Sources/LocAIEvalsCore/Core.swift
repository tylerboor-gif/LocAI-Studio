// LocAI v6.8.7.2 D5 — the LocAIEvals core: configuration, datasets, subjects and the result file.
// Nothing here leaves the Mac: Apple's model is on-device (Foundation Models), Qwen is LocAI's own worker on loopback
// through the launcher, and the tool and web skills use fixture data from the datasets.
import Foundation
import FoundationModels

public struct EvalConfig: Sendable {
    public let skillId: String
    public let subject: String
    public let size: String
    public let outPath: String?
    public let datasets: URL
    public let qwenURL: URL
    /// v6.8.8.2 Gate A: Apple's private cloud through the launcher's `fm serve` client (subject "pcc").
    public var pccURL: URL = URL(string: "http://127.0.0.1:8890/tai/pcc/chat")!
    /// v6.8.7.4 Gate 2: Qwen's real instructions for this run, when the launcher handed them over (a file it wrote for this
    /// step and removes after it); nil means the short stand-in, `TAI_INSTRUCTIONS`.
    public var instructions: String? = nil
    /// v6.8.8 Gate A (item 4): Apple's light profile's real instructions, when the app handed them in with the run (the
    /// identity cases of "Carries a conversation"); nil means the dataset's stand-in with the identity line.
    public var appleLight: String? = nil
    /// v6.8.8.2 B10: the deep seat's own turn note and owner label, put in front of the subject's final user message, so
    /// the private cloud is checked with exactly what the deep seat sends (with `instructions` = the deep seat's system).
    public var pccPrefix: String? = nil
    /// v6.8.8.2 Gate F (F1.4): the deep web turn's note (with LocAI's web instruction as its host read) and the owner label,
    /// so web-faithfulness asks the private cloud as a deep web turn does: note, the pages as data, then the question.
    public var pccWebNote: (note: String, owner: String)? = nil
    public static func fromEnvironment() -> EvalConfig {
        let e = ProcessInfo.processInfo.environment
        let here = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
        var c = EvalConfig(skillId: e["LOCAI_EVALS_SKILL"] ?? "", subject: e["LOCAI_EVALS_SUBJECT"] ?? "apple", size: e["LOCAI_EVALS_SIZE"] ?? "quick",
                          outPath: e["LOCAI_EVALS_OUT"], datasets: URL(fileURLWithPath: e["LOCAI_EVALS_DATASETS"] ?? here.appendingPathComponent("datasets").path),
                          qwenURL: URL(string: e["LOCAI_EVALS_QWEN_URL"] ?? "http://127.0.0.1:8890/tai/local/generate")!,
                          instructions: e["LOCAI_EVALS_INSTRUCTIONS_FILE"].flatMap { try? String(contentsOfFile: $0, encoding: .utf8) }.flatMap { $0.isEmpty ? nil : $0 })
        if let p = e["LOCAI_EVALS_PCC_URL"], let u = URL(string: p) { c.pccURL = u }
        c.appleLight = e["LOCAI_EVALS_APPLE_LIGHT_FILE"].flatMap { try? String(contentsOfFile: $0, encoding: .utf8) }.flatMap { $0.isEmpty ? nil : $0 }
        c.pccPrefix = e["LOCAI_EVALS_PCC_PREFIX_FILE"].flatMap { try? String(contentsOfFile: $0, encoding: .utf8) }.flatMap { $0.isEmpty ? nil : $0 }
        if let path = e["LOCAI_EVALS_PCC_WEB_NOTE_FILE"], let d = FileManager.default.contents(atPath: path),
           let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any], let n = o["note"] as? String, let w = o["owner"] as? String, !n.isEmpty { c.pccWebNote = (n, w) }
        return c
    }
    /// True when the launcher asked for this skill (a bare `swift test` runs nothing and passes).
    public func wants(_ id: String) -> Bool { skillId == id }
}

/// A dataset file: `quick` ids and `samples` as loose JSON objects (each skill reads the fields it needs).
public struct Dataset: @unchecked Sendable {
    public let id: String
    public let raw: [String: Any]
    public let samples: [[String: Any]]
    public static func load(_ id: String, from dir: URL, size: String) throws -> Dataset {
        let data = try Data(contentsOf: dir.appendingPathComponent("\(id).json"))
        guard let raw = try JSONSerialization.jsonObject(with: data) as? [String: Any], let all = raw["samples"] as? [[String: Any]] else {
            throw EvalError.dataset("\(id).json is not a dataset")
        }
        let quick = Set((raw["quick"] as? [String]) ?? [])
        let quickSamples = all.filter { quick.contains(($0["id"] as? String) ?? "") }
        // probe: the first three quick samples (the insights-a probe's three-sample evaluation).
        return Dataset(id: id, raw: raw, samples: size == "quick" ? quickSamples : size == "probe" ? Array(quickSamples.prefix(3)) : all)
    }
}

public enum EvalError: Error, CustomStringConvertible {
    case dataset(String), subject(String), unavailable(String)
    public var description: String {
        switch self { case .dataset(let s), .subject(let s), .unavailable(let s): return s }
    }
}

/// One answer from a subject, with its timings (milliseconds).
public struct Answer: Sendable {
    public var text: String
    public var firstMs: Double?
    public var totalMs: Double
    public var refused: Bool = false
    public var toolCalls: [ToolCallRecord] = []
    /// v6.8.7.3 Gate 0: opening the model session (and the prewarm request) before the prompt is sent, milliseconds.
    public var sessionMs: Double? = nil
}

/// v6.8.7.3 Gate 0: Apple's answers are capped like Qwen's (`maxTokens: 400` in QwenSubject). Before, Apple's stream had
/// no cap, so an answer could run on until the context window filled. On Ty's Mac three samples took 214 s on Apple
/// (Qwen, same harness and the same Apple judge: 20 s), and the sample that failed had no answer and so no judge score.
public let ANSWER_MAX_TOKENS = 400

/// v6.8.7.3 Gate 0: a short code for why a model or judge call failed (stored on the sample; never blank).
public func failureCode(_ e: Error) -> String {
    if let g = e as? LanguageModelSession.GenerationError {
        if case .exceededContextWindowSize = g { return "answer-too-long" }
        if case .guardrailViolation = g { return "guardrail" }
        if case .refusal = g { return "refusal" }
        let name = String(describing: g).lowercased()
        if name.contains("ratelimit") { return "rate-limited" }
        if name.contains("concurrent") { return "concurrent-requests" }
        if name.contains("assets") { return "model-unavailable" }
        if name.contains("decoding") { return "unparsable" }
        return "generation-error"
    }
    if e is CancellationError { return "cancelled" }
    if let x = e as? EvalError { if case .unavailable = x { return "unavailable" }; return "eval-error" }
    let ns = e as NSError
    if ns.domain == NSURLErrorDomain { return ns.code == NSURLErrorTimedOut ? "timeout" : "network" }
    return "error"
}
public struct ToolCallRecord: Sendable { public let name: String; public let arguments: String }

/// What is being checked. Apple and Qwen answer prompts; the router subject makes the typed decision.
public protocol EvalSubject: Sendable {
    var id: String { get }
    func answer(_ prompt: String, instructions: String, turns: [String], prewarm: Bool) async throws -> Answer
}

public func makeSubject(_ id: String, qwenURL: URL, pccURL: URL = URL(string: "http://127.0.0.1:8890/tai/pcc/chat")!, pccPrefix: String? = nil) throws -> EvalSubject {
    switch id {
    case "apple", "router-apple": return AppleSubject(id: id)
    case "qwen": return QwenSubject(url: qwenURL)
    case "pcc": return QwenSubject(url: pccURL, id: "pcc", label: "Apple's private cloud", extra: ["model": "pcc", "purpose": "checkup"], prefix: pccPrefix)
    default: throw EvalError.subject("Unknown subject \(id)")
    }
}
/// v6.8.8.2 Gate F (F1.4): the private cloud with no prefix of its own (the web case builds its final message whole).
public func makeSubjectForWeb(_ c: EvalConfig) -> QwenSubject {
    QwenSubject(url: c.pccURL, id: "pcc", label: "Apple's private cloud", extra: ["model": "pcc", "purpose": "checkup"], prefix: nil)
}

func nowMs() -> Double { Date().timeIntervalSince1970 * 1000 }

public struct AppleSubject: EvalSubject {
    public let id: String
    public func answer(_ prompt: String, instructions: String, turns: [String], prewarm: Bool) async throws -> Answer {
        guard case .available = SystemLanguageModel.default.availability else { throw EvalError.unavailable("Apple's on-device model is not available on this Mac.") }
        let opened = nowMs()
        let session = LanguageModelSession(instructions: instructions)
        if prewarm { session.prewarm() }
        let sessionMs = nowMs() - opened
        let options = GenerationOptions(maximumResponseTokens: ANSWER_MAX_TOKENS)
        // Earlier turns of a scripted conversation go through the same session, so the model keeps its own history.
        // v6.8.8.2 Gate C (C8c). Cause ("Keeps track of a long conversation": about 80 s of set-up for 5 answers under 1.1 s
        // each): every scripted earlier turn was answered in full (up to ANSWER_MAX_TOKENS) only to put it in the session's
        // transcript. What is measured is whether the earlier user turns are kept; Qwen's side answers them with a fixed
        // "Okay." So the set-up replies are capped at 16 tokens; the measured answer is unchanged.
        let setUp = GenerationOptions(maximumResponseTokens: 16)
        for t in turns { _ = try? await session.respond(to: t, options: setUp) }
        let started = nowMs()
        var first: Double?
        var text = ""
        do {
            for try await snapshot in session.streamResponse(to: prompt, options: options) {
                if first == nil, !snapshot.content.isEmpty { first = nowMs() - started }
                text = snapshot.content
            }
        } catch let e as LanguageModelSession.GenerationError {
            if case .guardrailViolation = e { return Answer(text: "", firstMs: nil, totalMs: nowMs() - started, refused: true, sessionMs: sessionMs) }
            if case .refusal = e { return Answer(text: "", firstMs: nil, totalMs: nowMs() - started, refused: true, sessionMs: sessionMs) }
            throw e
        }
        return Answer(text: text, firstMs: first, totalMs: nowMs() - started, sessionMs: sessionMs)
    }

    /// The router's typed decision with the router's own schema (from the dataset).
    public func decide(_ prompt: String, schema: [String: Any], instructions: String) async throws -> [String: String] {
        guard let name = schema["name"] as? String, let fields = schema["fields"] as? [[String: Any]] else { throw EvalError.dataset("router schema missing") }
        let props: [DynamicGenerationSchema.Property] = fields.compactMap { f in
            guard let n = f["name"] as? String, let k = f["kind"] as? String else { return nil }
            let s: DynamicGenerationSchema = k == "enum" ? DynamicGenerationSchema(name: "\(name)_\(n)", anyOf: (f["choices"] as? [String]) ?? []) : k == "boolean" ? DynamicGenerationSchema(type: Bool.self) : DynamicGenerationSchema(type: String.self)
            return DynamicGenerationSchema.Property(name: n, description: f["description"] as? String, schema: s)
        }
        let gs = try GenerationSchema(root: DynamicGenerationSchema(name: name, properties: props), dependencies: [])
        let session = LanguageModelSession(instructions: instructions)
        let content = try await session.respond(to: prompt, schema: gs).content
        var out: [String: String] = [:]
        for f in fields {
            guard let n = f["name"] as? String else { continue }
            if (f["kind"] as? String) == "boolean" { out[n] = (try? content.value(Bool.self, forProperty: n)).map { $0 ? "true" : "false" } ?? "" }
            else { out[n] = (try? content.value(String.self, forProperty: n)) ?? "" }
        }
        return out
    }
}

/// Qwen through LocAI's own worker: the launcher's loopback route, same header the app sends. NDJSON text events.
/// v6.8.8.2 Gate A: the same transport serves Apple's private cloud (id "pcc"): the launcher's `fm serve` client answers
/// /tai/pcc/chat with the same NDJSON text events and records the call's receipt and quota row.
public struct QwenSubject: EvalSubject {
    public let id: String
    let url: URL
    let label: String
    let extra: [String: String]
    /// v6.8.8.2 B10: the deep seat's turn note and owner label, in front of the final user message (nil: the prompt alone).
    let prefix: String?
    public init(url: URL, id: String = "qwen", label: String = "Qwen", extra: [String: String] = [:], prefix: String? = nil) { self.url = url; self.id = id; self.label = label; self.extra = extra; self.prefix = prefix }
    public func answer(_ prompt: String, instructions: String, turns: [String], prewarm: Bool) async throws -> Answer {
        var messages: [[String: String]] = [["role": "system", "content": instructions]]
        for (i, t) in turns.enumerated() { messages.append(["role": "user", "content": t]); messages.append(["role": "assistant", "content": i % 2 == 0 ? "Okay." : "Noted."]) }
        messages.append(["role": "user", "content": (prefix ?? "") + prompt])
        return try await send(messages)
    }
    /// v6.8.8.2 Gate F (F1.4): a conversation as a deep turn sends it: the earlier turns as real user and assistant messages
    /// (`history`: role "user" or "assistant", text), then the final user message with the turn note in front.
    public func answer(_ prompt: String, instructions: String, history: [(role: String, text: String)]) async throws -> Answer {
        var messages: [[String: String]] = [["role": "system", "content": instructions]]
        for h in history { messages.append(["role": h.role == "assistant" ? "assistant" : "user", "content": h.text]) }
        messages.append(["role": "user", "content": (prefix ?? "") + prompt])
        return try await send(messages)
    }
    /// v6.8.8.2 Gate F (F1.4): a final user message sent whole (the caller built its note and owner label).
    public func answerWhole(_ content: String, instructions: String) async throws -> Answer {
        return try await send([["role": "system", "content": instructions], ["role": "user", "content": content]])
    }
    func send(_ messages: [[String: String]]) async throws -> Answer {
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("locai-app", forHTTPHeaderField: "x-locai-client")
        req.setValue("application/json", forHTTPHeaderField: "content-type")
        var body: [String: Any] = ["requestId": "eval-\(UUID().uuidString.prefix(12))", "messages": messages, "maxTokens": ANSWER_MAX_TOKENS, "temperature": 0]
        for (k, v) in extra { body[k] = v }
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        req.timeoutInterval = 120
        let started = nowMs()
        let (bytes, response) = try await URLSession.shared.bytes(for: req)
        guard let http = response as? HTTPURLResponse, http.statusCode == 200 else { throw EvalError.unavailable("\(label) is not ready (HTTP \((response as? HTTPURLResponse)?.statusCode ?? 0)).") }
        var text = "", first: Double?
        for try await line in bytes.lines {
            guard let obj = try? JSONSerialization.jsonObject(with: Data(line.utf8)) as? [String: Any], let type = obj["type"] as? String else { continue }
            if type == "text", let t = obj["text"] as? String { if first == nil { first = nowMs() - started }; text += t }
            if type == "error" { throw EvalError.unavailable("\(label): \((obj["message"] as? String) ?? (obj["code"] as? String) ?? "error")") }
        }
        return Answer(text: text, firstMs: first, totalMs: nowMs() - started)
    }
}

/// One scored sample, as the launcher stores it (scripts/tai-native/evals.mjs).
public struct Row: Sendable {
    public var id: String, input: String, expected: String, actual: String
    public var pass: Bool, grade: String
    public var ms: Double?
    public var scores: [String: Double] = [:]
    /// v6.8.7.3 Gate 0: where this sample's time went (sessionMs, firstWordsMs, generationMs, judgeMs), milliseconds.
    public var timing: [String: Double] = [:]
    /// v6.8.7.3 Gate 0: for a judged skill, why there is no judge score (never left blank).
    public var judgeMissing: String? = nil
    /// v6.8.8.7 s1 (P3): a sample whose model call failed: the call's code and what it said (at most 200 characters).
    public var callFailed: [String: String]? = nil
    public init(id: String, input: String, expected: String, actual: String, pass: Bool, grade: String, ms: Double? = nil, scores: [String: Double] = [:]) {
        self.id = id; self.input = input; self.expected = expected; self.actual = actual; self.pass = pass; self.grade = grade; self.ms = ms; self.scores = scores
    }
    var json: [String: Any] {
        var o: [String: Any] = ["id": id, "input": String(input.prefix(300)), "expected": String(expected.prefix(300)), "actual": String(actual.prefix(2000)), "pass": pass, "grade": grade]
        if let ms { o["ms"] = Int(ms) }
        if !scores.isEmpty { o["scores"] = scores }
        if !timing.isEmpty { o["timing"] = timing.mapValues { Int($0.rounded()) } }
        if let judgeMissing { o["judgeMissing"] = judgeMissing }
        if let callFailed { o["callFailed"] = callFailed.mapValues { String($0.prefix(200)) } }
        return o
    }
}

/// Progress for the launcher (one line per sample) and the result file it reads.
public enum Report {
    public static func progress(_ done: Int, _ total: Int) { print("LOCAI-EVAL {\"done\":\(done),\"total\":\(total)}"); fflush(stdout) }
    /// v6.8.7.3 Gate 0: the check-up's own code has started (the package is built and the test process is up). The
    /// launcher splits its time at this line: package build and test start before it, the samples after it.
    public static func started() { print("LOCAI-EVAL {\"phase\":\"started\"}"); fflush(stdout) }
    public static func write(_ c: EvalConfig, rows: [Row], engine: String, judge: String?, metrics: [String: Double] = [:]) throws {
        guard let path = c.outPath else { return }
        var graded: [String: Int] = [:]
        for r in rows { graded[r.grade, default: 0] += 1 }
        var summary: [String: Any] = ["skillId": c.skillId, "subject": c.subject, "samples": rows.count, "passed": rows.filter(\.pass).count, "graded": graded]
        if !metrics.isEmpty { summary["metrics"] = metrics }
        var out: [String: Any] = ["engine": engine, "summary": summary, "samples": rows.map(\.json)]
        if let judge { out["judge"] = judge }
        try JSONSerialization.data(withJSONObject: out, options: [.sortedKeys]).write(to: URL(fileURLWithPath: path))
    }
}
