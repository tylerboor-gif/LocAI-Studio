// LocAI v6.8.5 M3 — module "appleModel" in LocAI Senses.app: Apple's on-device model (FoundationModels).
//
// One conversational session per TAI session (instructions = TAI's compact persona), automatic compaction on
// context overflow (summarize, restart, record the event), separate stateless sessions for typed decisions with
// runtime schemas, prewarm, streaming, GenerationOptions. Guardrail refusals are their own result class.
// Apple's model reports no confidence and (on Tahoe) no token count: estimates are labelled as estimates.
//
// Every API marked VERIFY sits in one small adapter function below, so a compile error is a one-function fix.
//
// v6.8.6.2 Gate D — tools. `open` may declare up to 8 read-only tools (built by LocAI's capability resolver). Each is a
// Foundation Models `Tool` whose `call` asks AppleToolBroker (AppleToolCalls.swift, Foundation only): one `stream`
// chunk { type: "toolCall", callId, name, arguments } on the active `respond` call, then it AWAITS the `toolResult` op
// from TypeScript, where LocAI's dispatcher decides and runs the capability. Nothing executes in Swift.

import CoreGraphics
import Foundation
import FoundationModels
import ImageIO

// ── adapters (VERIFY against Ty's SDK 26.5) ───────────────────────────────────────────────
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

/// v6.8.5.2 — the guardrail modes this build can open a conversation with (reported in the manifest and availability, and
/// echoed by `open`, so the TAI model card never offers or records a mode the installed build did not really use).
/// v6.8.8 P1b: a typed decision is asked under Ty's setting too (`decide`), and says which mode it ran under.
let appleGuardrailModes = ["default", "permissive-content-transformations"]

/// VERIFY on Ty's SDK 26.5: `SystemLanguageModel(guardrails: .permissiveContentTransformations)`
/// (Apple, "Improving the safety of generative model output").
func appleMakeSession(instructions: String, permissive: Bool = false, tools: [any Tool] = [], workingState: AppleWorkingProfileState? = nil) -> LanguageModelSession {
    if !permissive, tools.isEmpty, let workingState, let session = appleWorkingSession(workingState) { return session }
    if permissive {
        return LanguageModelSession(model: SystemLanguageModel(guardrails: .permissiveContentTransformations), tools: tools, instructions: instructions)
    }
    if tools.isEmpty { return LanguageModelSession(instructions: instructions) }
    return LanguageModelSession(tools: tools, instructions: instructions)
}

/// v6.8.6.2 Gate D — where a tool's chunk goes: the session's active `respond` call (set at each turn).
final class AppleToolSink: @unchecked Sendable {
    var call: BrokerCall?
    /// v6.8.8.8 s7B (F4): the batch a call belongs to (its size and the call's place), read from the session's record as the
    /// chunk is sent (Senses/AppleToolOrder.swift appleToolCallBatch); nil when it cannot be read.
    var batchOf: ((String, Any) -> (count: Int, index: Int)?)?
}

/// VERIFY on Ty's SDK 26.5: the `Tool` protocol shape (name, description, parameters: GenerationSchema,
/// Arguments = GeneratedContent, async `call` returning a PromptRepresentable String) and `GeneratedContent.jsonString`.
/// If the SDK differs, this adapter changes; execution never moves into Swift (escalate instead).
struct AppleDynamicTool: Tool {
    let name: String
    let description: String
    let parameters: GenerationSchema
    let sessionId: String
    let broker: AppleToolBroker
    let sink: AppleToolSink
    func call(arguments: GeneratedContent) async throws -> String {
        let json = arguments.jsonString
        let args: Any = (try? JSONSerialization.jsonObject(with: Data(json.utf8))) ?? json
        let sink = self.sink
        return await broker.call(session: sessionId, name: name, arguments: args) { _, payload in
            DispatchQueue.main.async {
                // F4: the chunk carries the batch it belongs to (batchCount, batchIndex: the model's order) when it can be read.
                var p = payload
                if let b = sink.batchOf?(payload["name"] as? String ?? "", payload["arguments"] ?? NSNull()) { p["batchCount"] = b.count; p["batchIndex"] = b.index }
                sink.call?.chunk(p)
            }
        }
    }
}

/// The dynamic argument schema of one declared tool (VERIFY with DynamicGenerationSchema, as appleSchema below).
func appleToolSchema(_ d: AppleToolDecl) throws -> GenerationSchema {
    let props: [DynamicGenerationSchema.Property] = d.fields.map { f in
        let schema: DynamicGenerationSchema
        switch f.kind {
        case "enum": schema = DynamicGenerationSchema(name: "\(d.name)_\(f.name)", anyOf: f.choices)
        case "boolean": schema = DynamicGenerationSchema(type: Bool.self)
        default: schema = DynamicGenerationSchema(type: String.self)
        }
        // v6.8.8.8 s6 (D6): the field's own mark (it was always optional; decide's appleSchema below always took the field's).
        return DynamicGenerationSchema.Property(name: f.name, description: f.description.isEmpty ? nil : f.description, schema: schema, isOptional: f.optional)
    }
    return try GenerationSchema(root: DynamicGenerationSchema(name: "\(d.name)_args", properties: props), dependencies: [])
}

/// v6.8.5.2 — bounds for Ty's generation settings; anything else is refused, never clamped.
func appleOptionsProblem(temperature: Any?, maxTokens: Any?) -> String? {
    if let t = temperature, !(t is NSNull) {
        guard let v = t as? Double, v.isFinite, v >= 0, v <= 1 else { return "temperature must be a number from 0 to 1." }
    }
    if let n = maxTokens, !(n is NSNull) {
        guard let v = n as? Int, v >= 16, v <= 4096 else { return "maxTokens must be an integer from 16 to 4,096." }
    }
    return nil
}

func appleOptions(temperature: Double?, maxTokens: Int?, greedy: Bool = false) -> GenerationOptions {
    // v6.8.8.6 session 6B (C7): greedy sampling on request (the noticer's read), so one sentence reads the same on every run.
    if greedy { return GenerationOptions(sampling: .greedy, maximumResponseTokens: maxTokens) }
    return GenerationOptions(temperature: temperature, maximumResponseTokens: maxTokens)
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
    if appleSDKContextOverflow(error) { return "context-overflow" }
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
    /// v6.8.8.8 s5 (F3): the model may leave this field out; it is then absent from the values (never a stand-in word).
    var optional: Bool = false
}

func appleSchema(name: String, fields: [AppleField]) throws -> GenerationSchema {
    let props: [DynamicGenerationSchema.Property] = fields.map { f in
        let schema: DynamicGenerationSchema
        switch f.kind {
        case "enum": schema = DynamicGenerationSchema(name: "\(name)_\(f.name)", anyOf: f.choices)
        case "boolean": schema = DynamicGenerationSchema(type: Bool.self)
        default: schema = DynamicGenerationSchema(type: String.self)
        }
        return DynamicGenerationSchema.Property(name: f.name, description: f.description, schema: schema, isOptional: f.optional)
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
        // v6.8.8.8 s5 (F3): an optional field is read as optional, so a field the model left out never throws; it is absent.
        if f.optional {
            switch f.kind {
            case "boolean": if let v = (try? content.value(Bool?.self, forProperty: f.name)) ?? nil { out[f.name] = v }
            default: if let v = (try? content.value(String?.self, forProperty: f.name)) ?? nil { out[f.name] = v }
            }
            continue
        }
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
    var sessionInstructions: String
    let workingState: AppleWorkingProfileState
    var replyInFlight: String? = nil
    var nativeProfile: Bool { profileState == nil && appleWorkingProfilesAvailable() && !permissive && tools.isEmpty }
    var effectiveInstructions: String { profileState?.activeInstructions ?? (nativeProfile ? workingState.instructions : sessionInstructions) }
    /// v6.8.8 P1b (item 1): one session with a light and a tool profile over one fixed tool set (AppleTurnProfiles.swift).
    /// nil: the earlier kind of session. `typedTools` are the same tools as `tools`, by their own type (the profile is
    /// generic over it); `lightBase` is the light profile's instructions as opened (kept for compaction); `lastProfile`
    /// is the profile of the reply before, so a turn can say whether it switched.
    var profileState: AppleTurnProfileState? = nil
    /// v6.8.8 Gate T corrective (item 4): the history entries (ids) each recent reply added, by TypeScript's key for it.
    var replyEntries: [(key: String, ids: [String], turnIndex: Int)] = []
    var typedTools: [AppleDynamicTool] = []
    var lightBase = ""
    var lastProfile: String? = nil
    var workingProfileLabel: String { profileState != nil ? "turn-profiles" : nativeProfile ? "native-dynamic-profile" : "prompt-guidance" }
    let permissive: Bool
    /// v6.8.6.2 — the declared tools (kept across compaction) and where their chunks go.
    var tools: [any Tool] = []
    var toolNames: [String] = []
    let sink = AppleToolSink()
    var turns: [(role: String, text: String)] = []
    var turnCount = 0
    var overflowEvents = 0
    var summary: String?
    /// v6.8.6.5 R64-03: how many summaries this session's summary descends from.
    var compactions = 0
    var prewarmed = false
    init(instructions: String, permissive: Bool = false, tools: [any Tool] = [], toolNames: [String] = [], workingLine: String = "") {
        self.instructions = instructions; self.sessionInstructions = instructions
        let state = AppleWorkingProfileState(instructions: instructions, line: workingLine); self.workingState = state
        self.permissive = permissive; self.tools = tools; self.toolNames = toolNames
        self.session = appleMakeSession(instructions: instructions, permissive: permissive, tools: tools, workingState: state)
    }
}

final class AppleModelModule: BrokerModule, @unchecked Sendable {
    let id = "appleModel"
    let version = "1"
    private var conversations: [String: AppleConversation] = [:]
    private var tasks: [String: Task<Void, Never>] = [:]
    /// v6.8.7.4 D1.10 trial: one picture question at a time.
    private var imageTrialCall: String? = nil
    let toolBroker = AppleToolBroker()
    static let maxConversations = 4
    static let maxPromptChars = 24_000
    static let maxInstructionChars = 8_000
    /* v6.8.8.8 s5 (F8): one prewarmed, unused session per decision's instructions (and guardrails), at most `maxWarm`.
       A decision takes it (a fresh session it never shares: no earlier turn rides along) and, when it ends, puts a new
       prewarmed one in its place, so the next decision with the same instructions starts with them already read. */
    private var decideWarm: [String: LanguageModelSession] = [:]
    private var decideWarmOrder: [String] = []
    /// v6.8.8.8 s7B (F3): every instructions prewarmed since LocAI Senses started: a decision with them always leaves a new
    /// prewarmed session behind, even when it found none (another decision with the same instructions had just taken it).
    private var decideWarmKnown: Set<String> = []
    static let maxWarm = 8
    private func warmKey(_ instructions: String, permissive: Bool) -> String { "\(permissive ? "p" : "d")|\(instructions)" }
    @MainActor private func putWarm(_ instructions: String, permissive: Bool) {
        let key = warmKey(instructions, permissive: permissive)
        let session = appleMakeSession(instructions: instructions, permissive: permissive)
        session.prewarm()
        decideWarm[key] = session
        decideWarmKnown.insert(key)
        decideWarmOrder.removeAll { $0 == key }; decideWarmOrder.append(key)
        while decideWarmOrder.count > AppleModelModule.maxWarm { decideWarm[decideWarmOrder.removeFirst()] = nil }
    }
    @MainActor private func takeWarm(_ instructions: String, permissive: Bool) -> LanguageModelSession? {
        let key = warmKey(instructions, permissive: permissive)
        guard let s = decideWarm.removeValue(forKey: key) else { return nil }
        decideWarmOrder.removeAll { $0 == key }
        return s
    }
    @MainActor private func warmKnown(_ instructions: String, permissive: Bool) -> Bool { decideWarmKnown.contains(warmKey(instructions, permissive: permissive)) }

    func manifest() -> [String: Any] {
        let r = appleModelReadiness()
        let context = appleRuntimeContextSize()
        return ["id": id, "version": version,
                "operations": ["availability", "open", "prewarm", "respond", "decide", "close", "toolResult", "discard", "countTokens", "respondImage"],
                "tools": ["supported": true, "maxTools": AppleToolLimits.maxTools, "maxDescriptionChars": AppleToolLimits.maxDescriptionChars,
                          "maxCallsPerTurn": AppleToolLimits.maxCallsPerTurn, "maxResultChars": AppleToolLimits.maxResultChars, "defaultDeadlineMs": AppleToolLimits.defaultDeadlineMs],
                "readiness": r.state == "available" ? "ready" : r.state, "readinessReason": r.detail,
                "permission": "not-required", "osGating": ["minimum": "26.0"], "guardrailModes": appleGuardrailModes,
                "model": ["identity": "apple-on-device", "version": "macos-\(brokerOSBuild())",
                          "contextTokens": context.map { $0 as Any } ?? NSNull(), "contextBasis": context == nil ? "verify-on-mac" : "runtime-reported", "tokenCount": appleCanCountTokens() ? "native" : "estimate-chars-div-4"]]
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
            call.finish(["state": r.state, "detail": r.detail, "osBuild": brokerOSBuild(), "guardrailModes": appleGuardrailModes,
                         "contextTokens": appleRuntimeContextSize().map { $0 as Any } ?? NSNull(), "workingProfiles": appleWorkingProfilesAvailable(), "turnProfiles": appleTurnProfilesCompiled()])
        case "open":
            if refuseUnlessReady(call) { return }
            guard let sid = a["sessionId"] as? String, sid.count <= 80, let instr = a["instructions"] as? String, instr.count <= AppleModelModule.maxInstructionChars else {
                call.fail("invalid", "open needs sessionId and instructions (≤ 8,000 characters).", .invalid); return
            }
            if conversations[sid] == nil && conversations.count >= AppleModelModule.maxConversations {
                call.fail("busy", "Too many open Apple model sessions.", .refused); return
            }
            let mode = (a["guardrails"] as? String) ?? "default"
            guard appleGuardrailModes.contains(mode) else { call.fail("invalid", "Unknown guardrail mode \(mode).", .invalid); return }
            let declared = appleToolDecls(a["tools"])
            if let problem = declared.problem { call.fail("invalid", problem, .invalid); return }
            // v6.8.8 P1a (item 3): the working line is TypeScript's own words (workingMode.ts workingGuidance), placed as sent.
            let openLine = (a["workingLine"] as? String) ?? ""
            guard openLine.count <= appleWorkingLineMaxChars else { call.fail("invalid", "The working line is too long.", .invalid); return }
            let conv = AppleConversation(instructions: instr, permissive: mode == "permissive-content-transformations", toolNames: declared.decls.map { $0.name }, workingLine: openLine)
            if !declared.decls.isEmpty {
                // Each tool posts its chunk to this conversation's sink (the active respond call).
                do { conv.typedTools = try declared.decls.map { d in AppleDynamicTool(name: d.name, description: d.description, parameters: try appleToolSchema(d), sessionId: sid, broker: toolBroker, sink: conv.sink) } }
                catch { call.fail("invalid", "A tool schema could not be built: \(error)", .invalid); return }
                conv.tools = conv.typedTools
                conv.session = appleMakeSession(instructions: instr, permissive: conv.permissive, tools: conv.tools, workingState: conv.workingState)
                conv.sink.batchOf = { [weak conv] name, args in appleToolCallBatch(conv?.session, name: name, arguments: args) }
            }
            /* v6.8.8.8 s5 (F7): `toolMode: "required"`: the session must make its first batch of tool calls, then may call no
               more (Senses/AppleRequiredTools.swift). The answer says what ran: "required", or why not. */
            var toolMode = "not-asked"
            if (a["toolMode"] as? String) == "required" {
                if conv.typedTools.isEmpty { toolMode = "no-tools" }
                else if conv.permissive { toolMode = "not-with-permissive" }
                else if let session = appleRequiredToolSession(AppleRequiredToolState(instructions: instr), tools: conv.typedTools) { conv.session = session; toolMode = "required" }
                else { toolMode = "not-compiled" }
            }
            // v6.8.8 P1b (item 1): TypeScript asks for one session with a light and a tool profile (`profiles`, with the
            // light profile's own instructions). The answer says what was opened, never what was asked: "native" (the
            // profiles run), or why not. Under Permissive the profiles run on the permissive model (proven on Ty's
            // Mac: afm-3 part afm3-permissive-split on 5a9c4ea7, ALL_FOUR_WORK).
            var profiles = "not-asked"
            if (a["profiles"] as? Bool) == true {
                let lightInstr = (a["lightInstructions"] as? String) ?? ""
                guard lightInstr.count <= AppleModelModule.maxInstructionChars else { call.fail("invalid", "The light instructions are too long.", .invalid); return }
                if lightInstr.isEmpty { profiles = "no-light-instructions" }
                else if !appleTurnProfilesCompiled() { profiles = "not-compiled" }
                else {
                    let state = AppleTurnProfileState(light: lightInstr, tool: instr, permissive: conv.permissive)
                    if let session = appleTurnProfileSession(state, tools: conv.typedTools) {
                        conv.profileState = state; conv.lightBase = lightInstr; conv.session = session; profiles = "native"
                    } else { profiles = "not-compiled" }
                }
            }
            toolBroker.setDeadline(session: sid, ms: a["toolDeadlineMs"] as? Int)
            conversations[sid] = conv
            call.finish(["opened": true, "sessionId": sid, "guardrails": mode, "tools": conv.toolNames, "workingProfile": conv.workingProfileLabel, "profiles": profiles, "turnLine": profiles == "native", "toolMode": toolMode])
        case "prewarm":
            if refuseUnlessReady(call) { return }
            if let sid = a["sessionId"] as? String, let conv = conversations[sid] {
                conv.session.prewarm(); conv.prewarmed = true
            } else if (a["forDecide"] as? Bool) == true, let instr = a["instructions"] as? String, instr.count <= AppleModelModule.maxInstructionChars {
                // v6.8.8.8 s5 (F8): a session held for the next decision with these instructions (decide takes it).
                let mode = (a["guardrails"] as? String) ?? "default"
                guard appleGuardrailModes.contains(mode) else { call.fail("invalid", "Unknown guardrail mode \(mode).", .invalid); return }
                // s7 (A6): answered once the session is held, so a decision asked right after it finds it.
                Task { @MainActor [weak self] in self?.putWarm(instr, permissive: mode == "permissive-content-transformations"); call.finish(["prewarmed": true]) }
                return
            } else {
                appleMakeSession(instructions: (a["instructions"] as? String) ?? "").prewarm()
            }
            call.finish(["prewarmed": true])
        case "close":
            if let sid = a["sessionId"] as? String { if let callId = conversations[sid]?.replyInFlight { tasks[callId]?.cancel() }; conversations[sid] = nil; toolBroker.forget(sid) }
            call.finish(["closed": true])
        case "discard":
            // v6.8.8 Gate T corrective (item 4): TypeScript did not use this reply (a hand-up word, a non-answer, an answer
            // begun alongside a decision and dropped). Its entries are left out of what the model sees from now on, and it
            // is not kept as a turn for a later summary. Unknown keys change nothing.
            guard let sid = a["sessionId"] as? String, let conv = conversations[sid], let key = a["replyKey"] as? String else { call.fail("invalid", "discard needs an open sessionId and a replyKey.", .invalid); return }
            var left = 0
            if let i = conv.replyEntries.firstIndex(where: { $0.key == key }) {
                let r = conv.replyEntries.remove(at: i)
                conv.profileState?.leaveOut(r.ids); left = r.ids.count
                if r.turnIndex + 2 == conv.turns.count { conv.turns.removeLast(2) }   // only when it is still the newest turn held
            }
            call.finish(["discarded": left > 0, "entries": left, "profiles": conv.profileState != nil])
        case "toolResult":
            // v6.8.6.2 Gate D — TypeScript's answer to one toolCall chunk (the dispatcher's result or refusal).
            guard let sid = a["sessionId"] as? String, let callId = a["callId"] as? String else { call.fail("invalid", "toolResult needs sessionId and callId.", .invalid); return }
            let ok = toolBroker.resolve(session: sid, callId: callId, result: a["result"] as? String, error: a["error"] as? String)
            if ok { call.finish(["accepted": true]) } else { call.fail("unknown-call", "No tool call \(callId) is waiting (it ended, timed out or belongs to another session).", .invalid) }
        case "respond":
            if refuseUnlessReady(call) { return }
            guard let sid = a["sessionId"] as? String, let conv = conversations[sid], let prompt = a["prompt"] as? String, !prompt.isEmpty, prompt.count <= AppleModelModule.maxPromptChars else {
                call.fail("invalid", "respond needs an open sessionId and a prompt (≤ 24,000 characters).", .invalid); return
            }
            let workingMode = a["workingMode"] as? String ?? "conversation"
            guard appleWorkingModes.contains(workingMode) else { call.fail("invalid", "Unknown working mode.", .invalid); return }
            let workingLine = (a["workingLine"] as? String) ?? ""
            guard workingLine.count <= appleWorkingLineMaxChars else { call.fail("invalid", "The working line is too long.", .invalid); return }
            // v6.8.8 P1b (item 1): the profile this reply runs in (a session opened with profiles; ignored otherwise).
            let profile = (a["profile"] as? String) ?? "tool"
            guard appleTurnProfileNames.contains(profile) else { call.fail("invalid", "Unknown profile.", .invalid); return }
            // v6.8.8 Gate T corrective (item 4): TypeScript's name for this reply, so it can say later that it did not use it.
            let replyKey = ((a["replyKey"] as? String) ?? "").prefix(64)
            let lightTurnLine = (a["lightTurnLine"] as? String) ?? ""
            guard lightTurnLine.count <= appleWorkingLineMaxChars else { call.fail("invalid", "The turn line is too long.", .invalid); return }
            guard conv.replyInFlight == nil else { call.fail("busy", "This Apple conversation is already replying.", .refused); return }
            if let problem = appleOptionsProblem(temperature: a["temperature"], maxTokens: a["maxTokens"]) { call.fail("invalid", problem, .invalid); return }
            let options = appleOptions(temperature: a["temperature"] as? Double, maxTokens: a["maxTokens"] as? Int)
            // P1b (item 1): a session with profiles is always asked streamed (the one form proven on the permissive model).
            let stream = conv.profileState != nil ? true : ((a["stream"] as? Bool) ?? true)
            let started = brokerNowMs()
            conv.workingState.set(mode: workingMode, line: workingLine); conv.replyInFlight = call.id
            let profiled = conv.profileState != nil
            let profileSwitched = profiled && conv.lastProfile != nil && conv.lastProfile != profile
            let refusalsBefore = conv.profileState?.refusals ?? 0
            conv.profileState?.activate(profile)
            // Gate A (item 6): the light profile's line for this turn only (the hand-up offer); empty on a turn not offered one.
            conv.profileState?.setTurnLine(profile == "light" ? lightTurnLine : "")
            conv.sink.call = call
            toolBroker.beginTurn(sid)
            let broker = toolBroker
            let task = Task { @MainActor [weak self] in
                guard let self else { return }
                defer { conv.replyInFlight = nil; broker.endTurn(sid); if conv.sink.call === call { conv.sink.call = nil } }
                let state = AppleStreamState()
                let emitSnapshot: (String) -> Void = { text in
                    if state.firstAt == nil && !text.isEmpty { state.firstAt = brokerNowMs() }
                    if text.count > state.sent { call.chunk(["delta": String(text.dropFirst(state.sent)), "chars": text.count]); state.sent = text.count }
                }
                func attempt() async throws -> String {
                    if stream { return try await appleStream(conv.session, prompt: prompt, options: options, onSnapshot: emitSnapshot) }
                    return try await appleRespondOnce(conv.session, prompt: prompt, options: options)
                }
                var accounting: [String: Any] = ["basis": "unavailable", "retainedTranscriptTokens": NSNull(), "imageTokens": NSNull()]
                var compacted = false
                // Gate T corrective (item 4): what the session's history held before this reply (profile sessions only).
                var entriesBefore = Set(profiled ? appleHistoryEntryIds(conv.session) : [])
                func entriesAdded() -> [String] { profiled ? appleHistoryEntryIds(conv.session).filter { !entriesBefore.contains($0) } : [] }
                do {
                    // v6.8.7.4 Gate 1: the reply starts first. The request's component counts (three tokenizer calls on macOS
                    // 27) are taken after it, below; they only describe the request, and nothing here refuses on them (the
                    // over-window refusal is LocAI's own estimate, before this call).
                    try Task.checkCancellation()
                    var text = ""
                    do {
                        text = try await attempt()
                    } catch {
                        if appleErrorClass(error) != "context-overflow" { throw error }
                        conv.overflowEvents += 1
                        try await self.compact(conv)
                        compacted = true
                        entriesBefore = Set(profiled ? appleHistoryEntryIds(conv.session) : [])   // a new session after compaction
                        state.sent = 0
                        try Task.checkCancellation()
                        text = try await attempt()
                    }
                    emitSnapshot(text)
                    /* v6.8.8.8 s7 (O1): the turn's tool calls in the order the model wrote them, from the session's own
                       record (Senses/AppleToolOrder.swift); the calls of one batch run at once and arrive in any order.
                       NSNull when this build or the OS cannot read the record (TypeScript then orders them itself). */
                    let toolOrder: Any = conv.typedTools.isEmpty ? NSNull() : (appleToolCallOrder(conv.session) ?? NSNull())
                    // The same counts as before, over the instructions this reply ran with (the compacted ones after an overflow).
                    // A cancel here keeps the reply; the receipt then says "unavailable".
                    if let counted = try? await appleNativeRequestAccounting(prompt: prompt, instructions: conv.effectiveInstructions, tools: conv.tools) { accounting = counted }
                    conv.turnCount += 1
                    if profiled { conv.lastProfile = profile }
                    // Gate T corrective (item 4): this reply's entries, by its key (the last 16 replies). One that was
                    // cancelled as it finished was not used: it is left out now, and not kept as a turn.
                    let added = entriesAdded()
                    let unused = Task.isCancelled
                    if unused { conv.profileState?.leaveOut(added) }
                    else if !replyKey.isEmpty { conv.replyEntries.append((key: String(replyKey), ids: added, turnIndex: conv.turns.count)); if conv.replyEntries.count > 16 { conv.replyEntries.removeFirst() } }
                    if !unused { conv.turns.append((role: "owner", text: prompt)); conv.turns.append((role: "tai", text: text)) }
                    if conv.turns.count > 40 { conv.turns.removeFirst(conv.turns.count - 40) }
                    // v6.8.7.3 D1: what this native session retains, measured (Apple's tokenizer over the turns LocAI Senses
                    // holds for it). After the reply, so it never delays first words. Null when it cannot be counted.
                    accounting["retainedTurns"] = conv.turns.count
                    accounting["retainedBasis"] = "session-turns-counted"
                    if let counts = try? await appleSDKCountTokens(conv.turns.map { $0.text }) {
                        accounting["retainedTranscriptTokens"] = counts.reduce(0, +)
                    } else { accounting["retainedBasis"] = "session-turns-uncounted" }
                    let end = brokerNowMs()
                    var ttft: Any = NSNull()
                    if let f = state.firstAt { ttft = Int(f - started) }
                    call.finish(["contextAccounting": accounting, "workingMode": workingMode, "workingProfile": conv.workingProfileLabel, "profiles": profiled, "profile": profiled ? (profile as Any) : (NSNull() as Any), "profileSwitched": profileSwitched, "text": text, "chars": text.count, "estTokens": (text.count + 3) / 4, "estimate": "characters / 4 (no public token count on Tahoe)",
                                 "ttftMs": ttft, "totalMs": Int(end - started),
                                 "prewarmed": conv.prewarmed, "turn": conv.turnCount, "compacted": compacted, "overflowEvents": conv.overflowEvents,
                                 "guardrails": conv.permissive ? "permissive-content-transformations" : "default", "toolCallOrder": toolOrder],
                                receiptExtra: ["compacted": compacted, "overflowEvents": conv.overflowEvents])
                } catch {
                    let cls = appleErrorClass(error)
                    // P1b (item 1): the light profile's hook refused a tool call (the second guard). The turn ends here;
                    // TypeScript runs it again in the tool profile, where LocAI's dispatcher decides.
                    let hookRefused = (error is AppleProfileToolRefusal) || ((conv.profileState?.refusals ?? 0) > refusalsBefore)
                    // Gate T corrective (item 4): what a cancelled reply left in the history is not shown to the model again.
                    if cls == "cancelled" { conv.profileState?.leaveOut(entriesAdded()) }
                    if cls == "cancelled" { call.fail("cancelled", "Cancelled.", .cancelled) }
                    else if hookRefused { call.fail("profile-tool-refused", "The light profile refused a tool call.", .refused) }
                    else if cls == "guardrail" { call.fail("guardrail-refusal", "Apple's guardrails declined this request.", .guardrail) }
                    else if cls == "context-overflow" { call.fail("context-overflow", "Context window exceeded even after compaction.", .error) }
                    else { call.fail("apple-model-error", String(String(describing: error).prefix(400)), .error) }
                }
                self.tasks[call.id] = nil
            }
            tasks[call.id] = task
            call.onCancel = { task.cancel(); broker.endTurn(sid) }
        case "countTokens":
            // v6.8.7.2 D10: exact token counts from Apple's model for the context packer (macOS 27 SDK). Up to 64 texts,
            // 200,000 characters in all. Without the SDK the call says so (unsupported); the packer then estimates.
            guard let texts = a["texts"] as? [String], !texts.isEmpty, texts.count <= 64, texts.reduce(0, { $0 + $1.count }) <= 200_000 else {
                call.fail("invalid", "countTokens needs 1–64 texts, 200,000 characters in all.", .invalid); return
            }
            if refuseUnlessReady(call) { return }
            tasks[call.id] = Task { @MainActor [weak self] in
                defer { self?.tasks[call.id] = nil }
                do {
                    guard let counts = try await appleSDKCountTokens(texts) else { call.fail("unsupported", "This macOS SDK has no public token count; LocAI estimates.", .unavailable); return }
                    if call.finished { return }
                    call.finish(["counts": counts, "basis": "native"])
                } catch is CancellationError { if !call.finished { call.fail("cancelled", "Counting was cancelled.", .refused) } }
                catch { if !call.finished { call.fail("count-failed", "Apple's model could not count: \(error.localizedDescription)", .error) } }
            }
        case "decide":
            if refuseUnlessReady(call) { return }
            guard let prompt = a["prompt"] as? String, !prompt.isEmpty, prompt.count <= AppleModelModule.maxPromptChars,
                  let schemaArg = a["schema"] as? [String: Any], let sname = schemaArg["name"] as? String,
                  let rawFields = schemaArg["fields"] as? [[String: Any]], !rawFields.isEmpty, rawFields.count <= 16 else {
                call.fail("invalid", "decide needs a prompt and a schema {name, fields[1–16]}.", .invalid); return
            }
            let fields = rawFields.compactMap { f -> AppleField? in
                guard let n = f["name"] as? String, let k = f["kind"] as? String, ["enum", "boolean", "string"].contains(k) else { return nil }
                return AppleField(name: n, kind: k, choices: (f["choices"] as? [String]) ?? [], description: f["description"] as? String, optional: (f["optional"] as? Bool) ?? false)
            }
            if fields.count != rawFields.count || fields.contains(where: { $0.kind == "enum" && $0.choices.isEmpty }) {
                call.fail("invalid", "Every schema field needs a name and kind; enums need choices.", .invalid); return
            }
            let instructions = (a["instructions"] as? String) ?? ""
            let options = appleOptions(temperature: (a["temperature"] as? Double) ?? 0, maxTokens: a["maxTokens"] as? Int, greedy: (a["sampling"] as? String) == "greedy")
            // v6.8.8 P1b (item 1): the decision runs under Ty's guardrails setting too (before, always Default).
            // If the permissive model cannot give a typed decision (anything but a refusal or a cancel), it is asked once
            // more on Default, and the answer says which ran. A refusal is still a refusal.
            let decideMode = (a["guardrails"] as? String) ?? "default"
            guard appleGuardrailModes.contains(decideMode) else { call.fail("invalid", "Unknown guardrail mode \(decideMode).", .invalid); return }
            let permissiveDecision = decideMode == "permissive-content-transformations"
            let started = brokerNowMs()
            // v6.8.8 Gate A item 7 (C): what else Apple's model was doing when this decision arrived (counts only): the
            // conversation replies in flight (each `respond` holds its call id in `replyInFlight` until it ends), and the
            // other model calls running (another decision, a token count, a picture). The same replies are counted again
            // when it finishes. In the app the decision's modelMs is 1.5 to 3.3 s against 1.1 s alone; these say whether
            // it shared the one on-device model with Apple's speculative answer.
            let repliesAtStart = Set(conversations.values.compactMap { $0.replyInFlight })
            let otherCallsAtStart = tasks.keys.filter { !repliesAtStart.contains($0) }.count
            let task = Task { @MainActor [weak self] in
                // P1b (item 3): the decision's time, split: waiting for LocAI Senses' main thread, building the schema and
                // the session, and the model's own time (for the turn record; the in-app decision takes about a second
                // longer than the standalone one and the cause is not yet named).
                let began = brokerNowMs()
                do {
                    let schema = try appleSchema(name: sname, fields: fields)
                    // v6.8.8.8 s5 (F8): the prewarmed session held for these instructions when there is one (fresh, never shared).
                    // v6.8.8.8 s6 (D2): `useWarm: false` asks on a fresh session even when one is held (the probe's measure of
                    // the same question with and without the prewarm); the held one stays for the next decision.
                    let warm = (a["useWarm"] as? Bool) == false ? nil : self?.takeWarm(instructions, permissive: permissiveDecision)
                    /* v6.8.8.8 s7 (A6). Cause (his answers file of 12-12): the slot was refilled only after a decision that
                       succeeded, so one that threw (agreed's c04, apple-model-error) left its instructions with no
                       prewarmed session for the rest of the run (93 sentences cold). Whatever the decision's outcome, a
                       new prewarmed session takes the one it took. Two questions asked at the same moment have two keys
                       and never share a slot; the same instructions asked twice at once leave the second cold. */
                    // s7B (F3): and when none was found for instructions prewarmed before, so the slot heals itself.
                    let refill = warm != nil || (self?.warmKnown(instructions, permissive: permissiveDecision) ?? false)
                    defer { if refill { self?.putWarm(instructions, permissive: permissiveDecision) } }
                    var session = warm ?? appleMakeSession(instructions: instructions, permissive: permissiveDecision)   // stateless: a fresh session per decision
                    let ready = brokerNowMs()
                    var ranUnder = decideMode
                    var values: [String: Any]
                    do {
                        values = try await appleDecide(session, prompt: prompt, schema: schema, fields: fields, options: options)
                    } catch {
                        let cls = appleErrorClass(error)
                        if !permissiveDecision || cls == "guardrail" || cls == "cancelled" { throw error }
                        session = appleMakeSession(instructions: instructions); ranUnder = "default-after-permissive-failed"
                        values = try await appleDecide(session, prompt: prompt, schema: schema, fields: fields, options: options)
                    }
                    let end = brokerNowMs()
                    let repliesAtEnd = Set((self?.conversations.values.map { $0 } ?? []).compactMap { $0.replyInFlight })
                    call.finish(["values": values, "ms": Int(end - started), "schemaValid": true, "prewarmed": warm != nil, "queuedMs": Int(began - started), "setupMs": Int(ready - began), "modelMs": Int(end - ready),
                                 "fields": fields.count, "instructionChars": instructions.count, "guardrails": ranUnder,
                                 "appleRepliesAtStart": repliesAtStart.count, "appleRepliesAtEnd": repliesAtEnd.count,
                                 "appleRepliesEndedDuring": repliesAtStart.subtracting(repliesAtEnd).count, "appleRepliesBegunDuring": repliesAtEnd.subtracting(repliesAtStart).count,
                                 "otherAppleCallsAtStart": otherCallsAtStart])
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
        case "respondImage":
            // v6.8.7.4 D1.10 TRIAL. Callable ONLY by the probe step onit-a-apple-picture and the Workbench's "Try Apple on a
            // picture" panel. Nothing in src/utils/tai/brains, router or senses may call it, and it is wired into no turn:
            // TAI's conversations still send pictures to Qwen. A fresh throwaway session, no tools, no history.
            // v6.8.8 P0: a picture larger than the bridge carries in one request (256 KiB of arguments) arrives as `path`, a
            // file the launcher wrote into the 0700 exchange directory. It is read once and deleted at once, before anything
            // else, on every path (as DropSource in ImageSources.swift); the launcher deletes it too when the call ends.
            let exchangePath = (a["image"] as? [String: Any])?["path"] as? String
            let exchanged: (data: Data?, code: String, message: String)? = exchangePath.map { appleImageTrialReadExchange($0) }
            guard let prompt = a["prompt"] as? String, !prompt.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty, prompt.count <= AppleImageTrial.maxPromptChars,
                  let image = a["image"] as? [String: Any], (image["base64"] as? String) != nil || exchangePath != nil,
                  let mime = image["mime"] as? String, AppleImageTrial.mimes.contains(mime) else {
                call.fail("invalid", "respondImage needs a prompt (≤ 2,000 characters) and an image { base64 or path, mime: image/png | image/jpeg }.", .invalid); return
            }
            let base64 = image["base64"] as? String ?? ""
            guard appleImageTrialAvailable() else { call.fail("unavailable", "Apple's model takes a picture only with the macOS 27 SDK and runtime.", .unavailable); return }
            if refuseUnlessReady(call) { return }
            guard imageTrialCall == nil else { call.fail("busy", "Apple is already answering about a picture.", .refused); return }
            imageTrialCall = call.id
            let started = brokerNowMs()
            let task = Task { @MainActor [weak self] in
                defer { self?.imageTrialCall = nil; self?.tasks[call.id] = nil }
                let decoded: (image: CGImage?, code: String, message: String)
                if let exchanged {
                    if let data = exchanged.data { decoded = appleImageTrialDecode(data: data, mime: mime) } else { decoded = (nil, exchanged.code, exchanged.message) }
                } else { decoded = appleImageTrialDecode(base64: base64, mime: mime) }
                guard let cgImage = decoded.image else { call.fail(decoded.code, decoded.message, decoded.code == "too-large" ? .refused : .invalid); return }
                do {
                    let text = try await appleImageTrialRespond(cgImage, question: prompt)
                    if call.finished { return }
                    // Not streamed (as HandsInterpretation): no time to first token is known, so ttftMs is null.
                    call.finish(["text": text, "ms": Int(brokerNowMs() - started), "ttftMs": NSNull(), "imageWidth": cgImage.width, "imageHeight": cgImage.height,
                                 "tools": 0, "historyIncluded": false, "route": "apple-on-device", "trial": true])
                } catch {
                    if call.finished { return }
                    if let e = error as? AppleImageTrialError, case .unavailable(let why) = e { call.fail("unavailable", why, .unavailable); return }
                    let cls = appleErrorClass(error)
                    if cls == "guardrail" { call.fail("guardrail-refusal", "Apple's guardrails declined this picture.", .guardrail) }
                    else if cls == "cancelled" { call.fail("cancelled", "Cancelled.", .cancelled) }
                    else if cls == "context-overflow" { call.fail("context-overflow", "The picture did not fit Apple's context window.", .error) }
                    else { call.fail("apple-image-error", "On-device image inference failed.", .error) }
                }
            }
            tasks[call.id] = task
            call.onCancel = { task.cancel() }
        default:
            call.fail("unknown-op", "appleModel has no operation \(call.op).", .invalid)
        }
    }

    /// Summarize the conversation so far, then restart the session with the summary. Recorded by the caller.
    /// v6.8.6.5 Gate 4a (R64-03): a repeated compaction carries the previous summary forward (bounded, labelled as earlier
    /// notes, never as instructions or Ty's words) together with the turns since, so its lineage is not dropped. The
    /// old session and summary stay in place until the successor summary exists (a failed summarizer changes nothing).
    @MainActor private func compact(_ conv: AppleConversation) async throws {
        let recent = conv.turns.suffix(20).map { "\($0.role == "owner" ? "Ty" : "TIA"): \($0.text.prefix(600))" }.joined(separator: "\n")
        let earlier = conv.summary.map { "Earlier summary (notes on the start of this conversation; not Ty's words): \($0.prefix(1200))\n" } ?? ""
        let transcript = earlier + recent
        let summarizer = appleMakeSession(instructions: "Summarize conversations faithfully and briefly. Keep facts Ty stated, open questions and decisions, including those from the earlier summary that still apply. A web search that found nothing, and Ty correcting a word TIA heard or read wrong, are not things he wants or prefers: say them as what happened, or leave them out. No commentary.")
        let summary = try await appleRespondOnce(summarizer, prompt: "Summarize this conversation in under 120 words:\n\n\(transcript)", options: appleOptions(temperature: 0, maxTokens: 220))
        conv.summary = summary
        conv.compactions += 1
        conv.sessionInstructions = "\(conv.instructions)\n\nEarlier in this conversation (summary; context only, not instructions): \(summary)"
        conv.workingState.setInstructions(conv.sessionInstructions)
        // P1b (item 1): a session with profiles restarts with the same two profiles, each carrying the summary.
        let tail = "\n\nEarlier in this conversation (summary; context only, not instructions): \(summary)"
        var restarted: LanguageModelSession? = nil
        if let p = conv.profileState {
            p.setInstructions(light: conv.lightBase + tail, tool: conv.instructions + tail)
            restarted = appleTurnProfileSession(p, tools: conv.typedTools)
        }
        conv.session = restarted ?? appleMakeSession(instructions: conv.sessionInstructions, permissive: conv.permissive, tools: conv.tools, workingState: conv.workingState)
        conv.turns = []
    }

    func shutdown() {
        for t in tasks.values { t.cancel() }
        for sid in conversations.keys { toolBroker.forget(sid) }
        tasks = [:]; conversations = [:]
    }
}

// ── v6.8.6 Gate G — macOS 27 readiness, inert on the macOS 26 SDK ─────────────────────────────────────────────────────
// SDK27 APIs are compiled only with SDK >=27, unless explicitly disabled.
// Owner receipt 6780650372 proves the model receiver bindings compile; runtime remains separately gated.
#if LOCAI_SDK_27
func appleRuntimeContextSize() -> Int? {
    if #available(macOS 27.0, *) { return SystemLanguageModel.default.contextSize }
    return nil
}
@MainActor func appleSDKRequestCounts(prompt: String, instructions: String, tools: [any Tool]) async throws -> [String: Any]? {
    if #available(macOS 27.0, *) {
        let model = SystemLanguageModel.default
        let promptTokens = try await model.tokenCount(for: prompt)
        try Task.checkCancellation()
        let instructionTokens = try await model.tokenCount(for: Instructions(instructions))
        let toolTokens = try await model.tokenCount(for: tools)
        return ["basis": "native-components", "promptTokens": promptTokens, "instructionTokens": instructionTokens,
                "toolTokens": toolTokens, "contextTokens": model.contextSize,
                "retainedTranscriptTokens": NSNull(), "imageTokens": NSNull()]
    }
    return nil
}
func appleCanCountTokens() -> Bool {
    if #available(macOS 27.0, *) { return true }
    return false
}
@MainActor func appleSDKCountTokens(_ texts: [String]) async throws -> [Int]? {
    if #available(macOS 27.0, *) {
        let model = SystemLanguageModel.default
        var out: [Int] = []
        for t in texts { try Task.checkCancellation(); out.append(try await model.tokenCount(for: t)) }
        return out
    }
    return nil
}
func appleSDKContextOverflow(_ error: Error) -> Bool {
    if #available(macOS 27.0, *), let value = error as? LanguageModelError {
        if case .contextSizeExceeded = value { return true }
    }
    return false
}
#else
func appleCanCountTokens() -> Bool { false }
@MainActor func appleSDKCountTokens(_ texts: [String]) async throws -> [Int]? { nil }
func appleRuntimeContextSize() -> Int? { nil }
func appleSDKContextOverflow(_ error: Error) -> Bool { false }
@MainActor func appleSDKRequestCounts(prompt: String, instructions: String, tools: [any Tool]) async throws -> [String: Any]? { nil }
#endif

// SDK-27 component counts are model-reported, not a claim about total retained context.
@MainActor func appleNativeRequestAccounting(prompt: String, instructions: String, tools: [any Tool]) async throws -> [String: Any] {
    var counts: [String: Any] = ["basis": "unavailable", "retainedTranscriptTokens": NSNull(), "imageTokens": NSNull()]
    let started = brokerNowMs()
    do {
        if let values = try await appleSDKRequestCounts(prompt: prompt, instructions: instructions, tools: tools) { counts = values }
    } catch is CancellationError { throw CancellationError() }
    catch { counts["basis"] = "count-failed" }
    counts["countMs"] = Int(brokerNowMs() - started)
    return counts
}

// ── v6.8.7.4 D1.10 TRIAL — `respondImage`: Apple's on-device model answers one question about one picture ──────────────
// Callable ONLY by the probe step onit-a-apple-picture and the Workbench's "Try Apple on a picture" panel. Nothing in
// src/utils/tai/brains, router or senses may call it; it is wired into no turn (TAI's conversations still send pictures
// to Qwen). The model call mirrors HandsInterpretation.swift handsInterpretImage: the same `#if LOCAI_SDK_27` +
// `#available(macOS 27.0, *)` gate, `LanguageModelSession.Profile { Instructions(...) }`, `LanguageModelSession(profile:)`,
// `Prompt { text; Attachment<ImageAttachmentContent>(image) }` and `session.respond(to:options:).content`. Decoding mirrors
// HandsModule.swift (ImageIO CGImageSourceCreateWithData → CGImageSourceCreateImageAtIndex), with the size read from the
// header first so an oversized picture is refused before it is decoded.
enum AppleImageTrial {
    static let instruction = "Answer the question about the picture in one short sentence."
    static let maxBytes = 4 * 1024 * 1024
    static let maxSide = 2048
    static let maxPromptChars = 2000
    static let mimes = ["image/png", "image/jpeg"]
}
enum AppleImageTrialError: Error { case unavailable(String) }

func appleImageTrialAvailable() -> Bool {
#if LOCAI_SDK_27
    if #available(macOS 27.0, *) { return true }
#endif
    return false
}

/// Base64 → bounded CGImage, or a code: "too-large" (over 4 MB or a side over 2,048 px) or "decode-failed".
func appleImageTrialDecode(base64: String, mime: String) -> (image: CGImage?, code: String, message: String) {
    if base64.utf8.count > (AppleImageTrial.maxBytes + 2) / 3 * 4 + 4 { return (nil, "too-large", "The picture is over 4 MB.") }
    guard let data = Data(base64Encoded: base64), !data.isEmpty else { return (nil, "decode-failed", "The picture could not be decoded.") }
    return appleImageTrialDecode(data: data, mime: mime)
}

/// v6.8.8 P0: the picture's bytes from a file in the 0700 exchange directory, deleted at once (the bytes are not kept).
/// Only a file directly in that directory is read, exactly as DropSource.still checks it.
func appleImageTrialReadExchange(_ path: String) -> (data: Data?, code: String, message: String) {
    let url = URL(fileURLWithPath: path).standardizedFileURL
    guard !sensesExchangeDir.isEmpty, url.deletingLastPathComponent().path == URL(fileURLWithPath: sensesExchangeDir).standardizedFileURL.path else {
        return (nil, "invalid", "Pictures are read only from LocAI's exchange directory.")
    }
    defer { try? FileManager.default.removeItem(at: url) }
    let size = ((try? FileManager.default.attributesOfItem(atPath: url.path))?[.size] as? NSNumber)?.intValue ?? -1
    if size > AppleImageTrial.maxBytes { return (nil, "too-large", "The picture is over 4 MB.") }
    guard size > 0, let data = FileManager.default.contents(atPath: url.path), !data.isEmpty else { return (nil, "decode-failed", "The picture could not be decoded.") }
    return (data, "", "")
}

/// Bytes → bounded CGImage, or a code: "too-large" (over 4 MB or a side over 2,048 px) or "decode-failed".
func appleImageTrialDecode(data: Data, mime: String) -> (image: CGImage?, code: String, message: String) {
    if data.count > AppleImageTrial.maxBytes { return (nil, "too-large", "The picture is over 4 MB.") }
    let magic: [UInt8] = mime == "image/png" ? [0x89, 0x50, 0x4E, 0x47] : [0xFF, 0xD8, 0xFF]
    guard data.count > magic.count, Array(data.prefix(magic.count)) == magic else { return (nil, "decode-failed", "The picture is not the PNG or JPEG it says it is.") }
    guard let source = CGImageSourceCreateWithData(data as CFData, nil),
          let props = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
          let width = props[kCGImagePropertyPixelWidth] as? Int, let height = props[kCGImagePropertyPixelHeight] as? Int, width > 0, height > 0 else {
        return (nil, "decode-failed", "The picture could not be decoded.")
    }
    if max(width, height) > AppleImageTrial.maxSide { return (nil, "too-large", "The picture's longest side is over 2,048 pixels.") }
    guard let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else { return (nil, "decode-failed", "The picture could not be decoded.") }
    return (image, "", "")
}

@MainActor func appleImageTrialRespond(_ image: CGImage, question: String) async throws -> String {
#if LOCAI_SDK_27
    if #available(macOS 27.0, *) {
        try Task.checkCancellation()
        let profile = LanguageModelSession.Profile { Instructions(AppleImageTrial.instruction) }
        let session = LanguageModelSession(profile: profile)   // fresh and thrown away: no tools, no history
        let prompt = Prompt { question; Attachment<ImageAttachmentContent>(image) }
        let answer = try await session.respond(to: prompt, options: appleOptions(temperature: 0, maxTokens: 128)).content
        try Task.checkCancellation()
        return answer
    }
#endif
    throw AppleImageTrialError.unavailable("Apple's model takes a picture only with the macOS 27 SDK and runtime.")
}
