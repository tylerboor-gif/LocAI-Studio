// LocAI v6.8.6.2 Gate D — Apple-model tool calls: the model asks, LocAI's dispatcher answers.
//
// Foundation only (compiled and run on Linux by scripts/tai-native/apple-tools-sim.mjs). Approvals and consent live on the
// TypeScript side, so a tool never executes inside Swift. A tool's `call` (AppleModelModule.swift, VERIFY adapter) asks
// this broker, which emits one `stream` chunk { type: "toolCall", callId, name, arguments } on the active `respond` call
// and AWAITS the answer that TypeScript sends with the `toolResult` op. Bounds: at most 8 tools per session, descriptions
// ≤ 200 characters, at most 4 calls per turn, each result ≤ 1,500 characters (the 4K context is shared), and a per-call
// deadline (default 10 s) after which the model receives a typed "unavailable" result. Ending the turn (finish, failure
// or cancel) resolves every pending call as cancelled, so nothing waits forever.

import Foundation

/// v6.8.8.8 s6 (D6): `optional`, the field's own mark (default: required), as `decide`'s fields carry theirs (AppleField).
/// Before, every tool argument was optional, so through a tool the model could leave out what `decide` must fill in.
struct AppleToolField { let name: String; let kind: String; let description: String; let choices: [String]; var optional: Bool = false }
struct AppleToolDecl { let name: String; let description: String; let fields: [AppleToolField] }

enum AppleToolLimits {
    static let maxTools = 8
    static let maxDescriptionChars = 200
    static let maxFields = 8
    static let maxResultChars = 1500
    static let maxCallsPerTurn = 4
    static let defaultDeadlineMs = 10_000
    static let minDeadlineMs = 500
    static let maxDeadlineMs = 30_000
}

/// Validate the tool declarations sent with `open`. nil → no tools. Anything malformed is refused, never trimmed.
func appleToolDecls(_ raw: Any?) -> (decls: [AppleToolDecl], problem: String?) {
    guard let raw = raw, !(raw is NSNull) else { return ([], nil) }
    guard let list = raw as? [[String: Any]] else { return ([], "tools must be a list.") }
    if list.count > AppleToolLimits.maxTools { return ([], "At most \(AppleToolLimits.maxTools) tools.") }
    var out: [AppleToolDecl] = [], seen = Set<String>()
    for t in list {
        guard let name = t["name"] as? String, appleToolNameOK(name), !seen.contains(name) else { return ([], "Every tool needs a unique snake_case name.") }
        guard let description = t["description"] as? String, !description.isEmpty, description.count <= AppleToolLimits.maxDescriptionChars else {
            return ([], "Tool \(name): a description of 1–\(AppleToolLimits.maxDescriptionChars) characters.")
        }
        let rawFields = (t["fields"] as? [[String: Any]]) ?? []
        if rawFields.count > AppleToolLimits.maxFields { return ([], "Tool \(name): at most \(AppleToolLimits.maxFields) arguments.") }
        var fields: [AppleToolField] = []
        for f in rawFields {
            guard let n = f["name"] as? String, appleToolNameOK(n), let k = f["kind"] as? String, ["string", "enum", "boolean"].contains(k) else { return ([], "Tool \(name): every argument needs a name and kind.") }
            let choices = (f["choices"] as? [String]) ?? []
            if k == "enum" && choices.isEmpty { return ([], "Tool \(name): enum argument \(n) needs choices.") }
            if let o = f["optional"], !(o is NSNull), !(o is Bool) { return ([], "Tool \(name): optional on argument \(n) must be true or false.") }
            fields.append(AppleToolField(name: n, kind: k, description: String(((f["description"] as? String) ?? "").prefix(200)), choices: choices, optional: (f["optional"] as? Bool) ?? false))
        }
        seen.insert(name)
        out.append(AppleToolDecl(name: name, description: description, fields: fields))
    }
    return (out, nil)
}

func appleToolNameOK(_ s: String) -> Bool {
    guard let first = s.unicodeScalars.first, s.count <= 64, CharacterSet.lowercaseLetters.contains(first) else { return false }
    return s.unicodeScalars.allSatisfy { CharacterSet.lowercaseLetters.contains($0) || CharacterSet.decimalDigits.contains($0) || $0 == "_" } && s.unicodeScalars.allSatisfy { $0.isASCII }
}

/// A result the model reads, bounded. Longer text ends in "…".
func appleToolBound(_ s: String, limit: Int = AppleToolLimits.maxResultChars) -> String {
    s.count <= limit ? s : String(s.prefix(limit - 1)) + "…"
}

/// The typed results the model receives when no real result arrives.
enum AppleToolTyped {
    static func unavailable(_ reason: String) -> String { "{\"status\":\"unavailable\",\"reason\":\"\(jsonEscape(reason))\"}" }
    static func refused(_ reason: String) -> String { "{\"status\":\"refused\",\"reason\":\"\(jsonEscape(reason))\"}" }
    static let cancelled = "{\"status\":\"cancelled\"}"
    static let limit = "{\"status\":\"unavailable\",\"reason\":\"This turn already used its \(AppleToolLimits.maxCallsPerTurn) tool calls. Answer with what you have.\"}"
    static func jsonEscape(_ s: String) -> String {
        var o = ""
        for c in s.unicodeScalars { switch c { case "\"": o += "\\\""; case "\\": o += "\\\\"; case "\n": o += "\\n"; default: if c.value < 0x20 { o += " " } else { o.unicodeScalars.append(c) } } }
        return o
    }
}

/// Call bookkeeping shared by every Apple session. Thread-safe (a lock; continuations resumed exactly once).
final class AppleToolBroker: @unchecked Sendable {
    private struct Pending { let session: String; let continuation: CheckedContinuation<String, Never>; var timer: Task<Void, Never>? }
    private let lock = NSLock()
    private var pending: [String: Pending] = [:]
    private var callsThisTurn: [String: Int] = [:]
    private var deadlines: [String: Int] = [:]
    private var seq = 0

    /// The per-call deadline for one session (bounded; default 10 s).
    func setDeadline(session: String, ms: Int?) {
        lock.lock(); defer { lock.unlock() }
        deadlines[session] = max(AppleToolLimits.minDeadlineMs, min(ms ?? AppleToolLimits.defaultDeadlineMs, AppleToolLimits.maxDeadlineMs))
    }
    func beginTurn(_ session: String) { lock.lock(); callsThisTurn[session] = 0; lock.unlock() }
    /// Resolve every pending call of this session as cancelled (turn finished, failed or was cancelled).
    func endTurn(_ session: String) {
        lock.lock()
        let ids = pending.filter { $0.value.session == session }.map { $0.key }
        var gone: [Pending] = []
        for id in ids { if let p = pending.removeValue(forKey: id) { gone.append(p) } }
        callsThisTurn[session] = nil
        lock.unlock()
        for p in gone { p.timer?.cancel(); p.continuation.resume(returning: AppleToolTyped.cancelled) }
    }
    func forget(_ session: String) { endTurn(session); lock.lock(); deadlines[session] = nil; lock.unlock() }
    var pendingCount: Int { lock.lock(); defer { lock.unlock() }; return pending.count }

    /// One tool call from the model. `emit` sends the toolCall chunk; the returned text is what the model reads.
    func call(session: String, name: String, arguments: Any, emit: @escaping (String, [String: Any]) -> Void) async -> String {
        lock.lock()
        let used = callsThisTurn[session] ?? 0
        if used >= AppleToolLimits.maxCallsPerTurn { lock.unlock(); return AppleToolTyped.limit }
        callsThisTurn[session] = used + 1
        seq += 1
        let callId = "tc-\(seq)"
        let deadline = deadlines[session] ?? AppleToolLimits.defaultDeadlineMs
        lock.unlock()
        return await withCheckedContinuation { (continuation: CheckedContinuation<String, Never>) in
            lock.lock(); pending[callId] = Pending(session: session, continuation: continuation, timer: nil); lock.unlock()
            let timer = Task { [weak self] in
                try? await Task.sleep(nanoseconds: UInt64(deadline) * 1_000_000)
                if Task.isCancelled { return }
                _ = self?.resolve(session: session, callId: callId, result: nil, error: "deadline")
            }
            lock.lock()
            if pending[callId] != nil { pending[callId]!.timer = timer } else { timer.cancel() }
            lock.unlock()
            emit(callId, ["type": "toolCall", "callId": callId, "name": name, "arguments": arguments])
        }
    }

    /// TypeScript's answer (`toolResult`). false: unknown, already answered, or another session's call.
    @discardableResult
    func resolve(session: String, callId: String, result: String?, error: String?) -> Bool {
        lock.lock()
        guard let p = pending[callId], p.session == session else { lock.unlock(); return false }
        pending[callId] = nil
        lock.unlock()
        p.timer?.cancel()
        let text: String
        if let r = result { text = appleToolBound(r) }
        else if error == "deadline" { text = AppleToolTyped.unavailable("The tool did not answer in time.") }
        else { text = AppleToolTyped.refused(String((error ?? "The tool could not run.").prefix(300))) }
        p.continuation.resume(returning: text)
        return true
    }
}
