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
// and `arguments.jsonString`. So this file depends on nothing else in LocAI Senses and
// is typechecked by itself first (scripts/tai-native/build.mjs toolOrderFlags); only if it compiles is `-D LOCAI_TOOL_ORDER`
// passed. A wrong spelling can never stop LocAI Senses building: the answer then carries no order (NSNull), and TypeScript
// orders the calls by where each command's own words come in his sentence, or does only the first.
//
// v6.8.8.8 session 7B: the batch reading of Gate F (F4: each call's batch, read as its chunk was sent) is gone with the
// first-batch forms (Gate L, rule 19); the live read (`simple`) reads the whole reply and keeps the model's order here.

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

