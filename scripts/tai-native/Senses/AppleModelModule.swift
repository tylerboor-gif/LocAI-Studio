// LocAI v6.8.5 M3 — module "appleModel" in LocAI Senses.app: Apple's on-device model (FoundationModels).
//
// One conversational session per TAI session (instructions = TAI's compact persona), automatic compaction on
// context overflow (summarize, restart, record the event), separate stateless sessions for typed decisions with
// runtime schemas, prewarm, streaming, GenerationOptions. Guardrail refusals are their own result class.
// Apple's model reports no confidence and (on Tahoe) no token count: estimates are labelled as estimates.
//
// Every API marked VERIFY sits in one small adapter function below, so a compile error is a one-function fix.

import Foundation
import FoundationModels

// ── adapters (VERIFY against the owner's SDK 26.5) ───────────────────────────────────────────────
/// Readiness, mapped to LocAI's exact states. Never guessed: an unrecognised state is reported as "unknown".
func appleModelReadiness() -> (state: String, detail: String) {
    switch SystemLanguageModel.default.availability {
    case .available:
        return ("available", "Apple's on-device model is ready.")
    case .unavailable(let reason):
        switch reason {
        case .deviceNotEligible: return ("device-not-eligible", "This Mac is not eligible for Apple Intelligence.")
        case .appleIntelligenceNotEnabled: return ("apple-intelligence-off", "Apple Intelligence is turned off in System Settings.")
        case .modelNotReady: return ("model-not-ready", "Apple's model is still downloading or preparing.")
        @unknown default: return ("unknown", "macOS reported an unavailability reason LocAI does not recognise: \(reason)")
        }
    }
}

func appleMakeSession(instructions: String) -> LanguageModelSession {
    LanguageModelSession(instructions: instructions)
}

func appleOptions(temperature: Double?, maxTokens: Int?) -> GenerationOptions {
    GenerationOptions(temperature: temperature, maximumResponseTokens: maxTokens)
}

/// Stream a reply, calling `onSnapshot` (on the main actor) with the cumulative text so far. Returns the final text.
@MainActor func appleStream(_ session: LanguageModelSession, prompt: String, options: GenerationOptions, onSnapshot: (String) -> Void) async throws -> String {
    var last = ""
    for try await snapshot in session.streamResponse(to: prompt, options: options) {
        last = snapshot.content
        onSnapshot(last)
    }
    return last
}

@MainActor func appleRespondOnce(_ session: LanguageModelSession, prompt: String, options: GenerationOptions) async throws -> String {
    try await session.respond(to: prompt, options: options).content
}

/// Error class for receipts: overflow, guardrail refusal, or other.
func appleErrorClass(_ error: Error) -> String {
    if let e = error as? LanguageModelSession.GenerationError {
        switch e {
        case .exceededContextWindowSize: return "context-overflow"
        case .guardrailViolation: return "guardrail"
        default: break
        }
        if String(describing: e).lowercased().contains("refusal") { return "guardrail" }
    }
    if error is CancellationError { return "cancelled" }
    return "error"
}

/// Field of a typed decision schema, as LocAI describes it.
struct AppleField {
    let name: String
    let kind: String          // "enum" | "boolean" | "string"
    let choices: [String]
    let description: String?
}

func appleSchema(name: String, fields: [AppleField]) throws -> GenerationSchema {
    let props: [DynamicGenerationSchema.Property] = fields.map { f in
        let schema: DynamicGenerationSchema
        switch f.kind {
        case "enum": schema = DynamicGenerationSchema(name: "\(name)_\(f.name)", anyOf: f.choices)
        case "boolean": schema = DynamicGenerationSchema(type: Bool.self)
        default: schema = DynamicGenerationSchema(type: String.self)
        }
        return DynamicGenerationSchema.Property(name: f.name, description: f.description, schema: schema)
    }
    let root = DynamicGenerationSchema(name: name, properties: props)
    return try GenerationSchema(root: root, dependencies: [])
}

/// Typed decision: returns each field's value as a JSON-safe value.
@MainActor func appleDecide(_ session: LanguageModelSession, prompt: String, schema: GenerationSchema, fields: [AppleField], options: GenerationOptions) async throws -> [String: Any] {
    let response = try await session.respond(to: prompt, schema: schema, includeSchemaInPrompt: true, options: options)
    let content = response.content
    var out: [String: Any] = [:]
    for f in fields {
        switch f.kind {
        case "boolean": out[f.name] = try content.value(Bool.self, forProperty: f.name)
        default: out[f.name] = try content.value(String.self, forProperty: f.name)
        }
    }
    return out
}

// ── module ────────────────────────────────────────────────────────────────────────────────────────
/// Main-actor state of one streaming reply.
final class AppleStreamState { var firstAt: Double? = nil; var sent = 0 }

final class AppleConversation {
    var session: LanguageModelSession
    let instructions: String
    var turns: [(role: String, text: String)] = []
    var turnCount = 0
    var overflowEvents = 0
    var summary: String?
    var prewarmed = false
    init(instructions: String) { self.instructions = instructions; self.session = appleMakeSession(instructions: instructions) }
}

final class AppleModelModule: BrokerModule, @unchecked Sendable {
    let id = "appleModel"
    let version = "1"
    private var conversations: [String: AppleConversation] = [:]
    private var tasks: [String: Task<Void, Never>] = [:]
    static let maxConversations = 4
    static let maxPromptChars = 24_000
    static let maxInstructionChars = 8_000

    func manifest() -> [String: Any] {
        let r = appleModelReadiness()
        return ["id": id, "version": version,
                "operations": ["availability", "open", "prewarm", "respond", "decide", "close"],
                "readiness": r.state == "available" ? "ready" : r.state, "readinessReason": r.detail,
                "permission": "not-required", "osGating": ["minimum": "26.0"],
                "model": ["identity": "apple-on-device", "version": "macos-\(brokerOSBuild())",
                          "contextTokens": NSNull(), "contextBasis": "verify-on-mac", "tokenCount": "estimate-chars-div-4"]]
    }

    private func refuseUnlessReady(_ call: BrokerCall) -> Bool {
        let r = appleModelReadiness()
        if r.state == "available" { return false }
        call.fail("unavailable", "\(r.state): \(r.detail)", .unavailable)
        return true
    }

    func invoke(_ call: BrokerCall) {
        let a = call.args
        switch call.op {
        case "availability":
            let r = appleModelReadiness()
            call.finish(["state": r.state, "detail": r.detail, "osBuild": brokerOSBuild()])
        case "open":
            if refuseUnlessReady(call) { return }
            guard let sid = a["sessionId"] as? String, sid.count <= 80, let instr = a["instructions"] as? String, instr.count <= AppleModelModule.maxInstructionChars else {
                call.fail("invalid", "open needs sessionId and instructions (≤ 8,000 characters).", .invalid); return
            }
            if conversations[sid] == nil && conversations.count >= AppleModelModule.maxConversations {
                call.fail("busy", "Too many open Apple model sessions.", .refused); return
            }
            conversations[sid] = AppleConversation(instructions: instr)
            call.finish(["opened": true, "sessionId": sid])
        case "prewarm":
            if refuseUnlessReady(call) { return }
            if let sid = a["sessionId"] as? String, let conv = conversations[sid] {
                conv.session.prewarm(); conv.prewarmed = true
            } else {
                appleMakeSession(instructions: (a["instructions"] as? String) ?? "").prewarm()
            }
            call.finish(["prewarmed": true])
        case "close":
            if let sid = a["sessionId"] as? String { conversations[sid] = nil }
            call.finish(["closed": true])
        case "respond":
            if refuseUnlessReady(call) { return }
            guard let sid = a["sessionId"] as? String, let conv = conversations[sid], let prompt = a["prompt"] as? String, !prompt.isEmpty, prompt.count <= AppleModelModule.maxPromptChars else {
                call.fail("invalid", "respond needs an open sessionId and a prompt (≤ 24,000 characters).", .invalid); return
            }
            let options = appleOptions(temperature: a["temperature"] as? Double, maxTokens: a["maxTokens"] as? Int)
            let stream = (a["stream"] as? Bool) ?? true
            let started = brokerNowMs()
            let task = Task { @MainActor [weak self] in
                guard let self else { return }
                let state = AppleStreamState()
                let emitSnapshot: (String) -> Void = { text in
                    if state.firstAt == nil && !text.isEmpty { state.firstAt = brokerNowMs() }
                    if text.count > state.sent { call.chunk(["delta": String(text.dropFirst(state.sent)), "chars": text.count]); state.sent = text.count }
                }
                func attempt() async throws -> String {
                    if stream { return try await appleStream(conv.session, prompt: prompt, options: options, onSnapshot: emitSnapshot) }
                    return try await appleRespondOnce(conv.session, prompt: prompt, options: options)
                }
                var compacted = false
                do {
                    var text = ""
                    do {
                        text = try await attempt()
                    } catch {
                        if appleErrorClass(error) != "context-overflow" { throw error }
                        conv.overflowEvents += 1
                        try await self.compact(conv)
                        compacted = true
                        state.sent = 0
                        text = try await attempt()
                    }
                    emitSnapshot(text)
                    conv.turnCount += 1
                    conv.turns.append((role: "owner", text: prompt)); conv.turns.append((role: "tai", text: text))
                    if conv.turns.count > 40 { conv.turns.removeFirst(conv.turns.count - 40) }
                    let end = brokerNowMs()
                    var ttft: Any = NSNull()
                    if let f = state.firstAt { ttft = Int(f - started) }
                    call.finish(["text": text, "chars": text.count, "estTokens": (text.count + 3) / 4, "estimate": "characters / 4 (no public token count on Tahoe)",
                                 "ttftMs": ttft, "totalMs": Int(end - started),
                                 "prewarmed": conv.prewarmed, "turn": conv.turnCount, "compacted": compacted, "overflowEvents": conv.overflowEvents],
                                receiptExtra: ["compacted": compacted, "overflowEvents": conv.overflowEvents])
                } catch {
                    let cls = appleErrorClass(error)
                    if cls == "guardrail" { call.fail("guardrail-refusal", "Apple's guardrails declined this request.", .guardrail) }
                    else if cls == "cancelled" { call.fail("cancelled", "Cancelled.", .cancelled) }
                    else if cls == "context-overflow" { call.fail("context-overflow", "Context window exceeded even after compaction.", .error) }
                    else { call.fail("apple-model-error", String(String(describing: error).prefix(400)), .error) }
                }
                self.tasks[call.id] = nil
            }
            tasks[call.id] = task
            call.onCancel = { task.cancel() }
        case "decide":
            if refuseUnlessReady(call) { return }
            guard let prompt = a["prompt"] as? String, !prompt.isEmpty, prompt.count <= AppleModelModule.maxPromptChars,
                  let schemaArg = a["schema"] as? [String: Any], let sname = schemaArg["name"] as? String,
                  let rawFields = schemaArg["fields"] as? [[String: Any]], !rawFields.isEmpty, rawFields.count <= 16 else {
                call.fail("invalid", "decide needs a prompt and a schema {name, fields[1–16]}.", .invalid); return
            }
            let fields = rawFields.compactMap { f -> AppleField? in
                guard let n = f["name"] as? String, let k = f["kind"] as? String, ["enum", "boolean", "string"].contains(k) else { return nil }
                return AppleField(name: n, kind: k, choices: (f["choices"] as? [String]) ?? [], description: f["description"] as? String)
            }
            if fields.count != rawFields.count || fields.contains(where: { $0.kind == "enum" && $0.choices.isEmpty }) {
                call.fail("invalid", "Every schema field needs a name and kind; enums need choices.", .invalid); return
            }
            let instructions = (a["instructions"] as? String) ?? ""
            let options = appleOptions(temperature: (a["temperature"] as? Double) ?? 0, maxTokens: a["maxTokens"] as? Int)
            let started = brokerNowMs()
            let task = Task { @MainActor [weak self] in
                do {
                    let schema = try appleSchema(name: sname, fields: fields)
                    let session = appleMakeSession(instructions: instructions)   // stateless: a fresh session per decision
                    let values = try await appleDecide(session, prompt: prompt, schema: schema, fields: fields, options: options)
                    call.finish(["values": values, "ms": Int(brokerNowMs() - started), "schemaValid": true])
                } catch {
                    let cls = appleErrorClass(error)
                    if cls == "guardrail" { call.fail("guardrail-refusal", "Apple's guardrails declined this decision.", .guardrail) }
                    else if cls == "cancelled" { call.fail("cancelled", "Cancelled.", .cancelled) }
                    else { call.fail("apple-model-error", String(String(describing: error).prefix(400)), .error) }
                }
                self?.tasks[call.id] = nil
            }
            tasks[call.id] = task
            call.onCancel = { task.cancel() }
        default:
            call.fail("unknown-op", "appleModel has no operation \(call.op).", .invalid)
        }
    }

    /// Summarize the conversation so far, then restart the session with the summary. Recorded by the caller.
    @MainActor private func compact(_ conv: AppleConversation) async throws {
        let transcript = conv.turns.suffix(20).map { "\($0.role == "owner" ? "Owner" : "TAI"): \($0.text.prefix(600))" }.joined(separator: "\n")
        let summarizer = appleMakeSession(instructions: "Summarize conversations faithfully and briefly. Keep facts the owner stated, open questions and decisions. No commentary.")
        let summary = try await appleRespondOnce(summarizer, prompt: "Summarize this conversation in under 120 words:\n\n\(transcript)", options: appleOptions(temperature: 0, maxTokens: 220))
        conv.summary = summary
        conv.session = appleMakeSession(instructions: "\(conv.instructions)\n\nEarlier in this conversation (summary): \(summary)")
        conv.turns = []
    }

    func shutdown() {
        for t in tasks.values { t.cancel() }
        tasks = [:]; conversations = [:]
    }
}
