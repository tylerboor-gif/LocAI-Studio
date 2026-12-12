// LocAI v6.8.8.8 session 7 (Gate O, O1) — a turn's tool calls in the order the model wrote them.
//
// The command read's reader (router/commandRead.ts) asks Apple's on-device model with the commands as its own tools. When
// Ty asks for two things in one sentence, the model writes both calls in one batch, and Apple runs a batch's calls at once:
// each tool's `call` reaches AppleToolBroker on its own task, so the toolCall chunks arrive 0 to 1 ms apart in either order
// (his answers file of 12-12: both commands right and reversed on 7 of 12). The session's own record of the turn
// (`LanguageModelSession.transcript`, its `.toolCalls` entries) keeps the order the model wrote them. `respond` sends that
// list with its answer (`toolCallOrder`), and TypeScript puts the calls in that order.
//
// Spellings not yet proven on Ty's SDK: iterating `session.transcript`, `Transcript.Entry.toolCalls`, a call's `toolName`
// and `arguments.jsonString`. So, as Senses/AppleRequiredTools.swift, this file depends on nothing else in LocAI Senses and
// is typechecked by itself first (scripts/tai-native/build.mjs toolOrderFlags); only if it compiles is `-D LOCAI_TOOL_ORDER`
// passed. A wrong spelling can never stop LocAI Senses building: the answer then carries no order (NSNull), and TypeScript
// orders the calls by where each command's own words come in his sentence, or does only the first.
//
// v6.8.8.8 session 7B (Gate F, F4): the batch a call belongs to, as each toolCall chunk is sent. The model writes a batch of
// calls, then waits for all their answers before it writes again. The read that ends at the first batch must know when it
// holds the whole batch: `appleToolCallBatch` reads the session's record as the call arrives (its last `.toolCalls` entry
// after the last prompt), finds the call in it by name and arguments, and gives the batch's size and the call's place in it
// (the model's order). nil when this build or the OS cannot read the record, or the record does not yet hold the call:
// TypeScript then keeps the whole read's way (every call answered, the reply waited for).

import Foundation
import FoundationModels

/// Whether this build of LocAI Senses reads the model's order of a turn's tool calls.
func appleToolCallOrderCompiled() -> Bool {
#if LOCAI_TOOL_ORDER
    return true
#else
    return false
#endif
}

/// The tool calls of the session's last turn (after its last prompt), in the order the model wrote them: name and arguments.
/// nil when this build or the OS cannot read the session's record.
func appleToolCallOrder(_ session: LanguageModelSession) -> [[String: Any]]? {
#if LOCAI_TOOL_ORDER
    if #available(macOS 26.0, *) {
        var out: [[String: Any]] = []
        for entry in session.transcript {
            switch entry {
            case .prompt: out.removeAll()
            case .toolCalls(let calls):
                for call in calls {
                    let json = call.arguments.jsonString
                    let args: Any = (try? JSONSerialization.jsonObject(with: Data(json.utf8))) ?? json
                    out.append(["name": call.toolName, "arguments": args])
                }
            default: break
            }
        }
        return out
    }
#endif
    return nil
}

/// A JSON value as one text with its keys sorted, so two arguments are compared as values (a text is parsed first).
func appleCanonicalJSON(_ value: Any) -> String {
    var v = value
    if let text = value as? String, let parsed = try? JSONSerialization.jsonObject(with: Data(text.utf8), options: [.fragmentsAllowed]) { v = parsed }
    if let data = try? JSONSerialization.data(withJSONObject: v, options: [.sortedKeys, .fragmentsAllowed]), let text = String(data: data, encoding: .utf8) { return text }
    return String(describing: v)
}

/// F4: the batch a tool call belongs to: how many calls the model wrote in it and this call's place among them, read from
/// the session's last `.toolCalls` entry after its last prompt. nil when it cannot be read or the call is not in it.
func appleToolCallBatch(_ session: LanguageModelSession?, name: String, arguments: Any) -> (count: Int, index: Int)? {
#if LOCAI_TOOL_ORDER
    guard let session else { return nil }
    if #available(macOS 26.0, *) {
        var last: [(name: String, args: String)]? = nil
        for entry in session.transcript {
            switch entry {
            case .prompt: last = nil
            case .toolCalls(let calls): last = calls.map { (name: $0.toolName, args: appleCanonicalJSON($0.arguments.jsonString)) }
            default: break
            }
        }
        guard let batch = last, !batch.isEmpty else { return nil }
        let want = appleCanonicalJSON(arguments)
        guard let i = batch.firstIndex(where: { $0.name == name && $0.args == want }) else { return nil }
        return (count: batch.count, index: i)
    }
#endif
    return nil
}
