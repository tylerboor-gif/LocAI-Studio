// LocAI v6.8.8.8 session 5 (Gate F, F7) — a tools session that must call a tool once, then may not call another round.
//
// The `gated` command read asks Apple's on-device model a yes or no first (is Ty asking TIA to do one of her commands now?),
// and only on yes opens a session with the command tools. Asked the plain way, the model may answer in words instead of
// calling a tool. Apple's tool-calling mode `.required` (macOS 27) makes it call one; Apple's guidance for that mode is to
// end the session after its calls, because a session that must always call a tool can never finish its turn. So the
// profile is required until the first batch of calls is made, then disallowed: a two-command sentence makes both calls in
// its one batch, and the model then answers in words and the turn ends (no loop). TypeScript closes the session after the
// reply (scripts/probe/probes/replay-commands-lib.mjs `toolsAsk`).
//
// Spellings not yet proven on Ty's SDK: the tool-calling mode modifier on a Profile (`.toolCallingMode(_:)`, with
// `.required` and `.disallowed`) and a non-throwing `.onToolCall`. So, as Senses/AppleTurnProfiles.swift, this file depends
// on nothing else in LocAI Senses and is typechecked by itself first (scripts/tai-native/build.mjs requiredToolsFlags);
// only if it compiles is `-D LOCAI_REQUIRED_TOOLS` passed. A wrong spelling can never stop LocAI Senses building: `open`
// then answers toolMode "not-compiled", the session runs in the default mode, and the probe's receipt says so
// (`cmdGatedRequired` 0), so the run is never read as a measure of the required mode.

import Foundation
import FoundationModels

/// Whether a batch of calls has been made in this session (then no further round may call a tool).
final class AppleRequiredToolState: @unchecked Sendable {
    private let lock = NSLock()
    private var called = false
    let instructions: String
    init(instructions: String) { self.instructions = instructions }
    var hasCalled: Bool { lock.lock(); defer { lock.unlock() }; return called }
    func noteCall() { lock.lock(); called = true; lock.unlock() }
}

/// Whether this build of LocAI Senses carries the required mode (the file typechecked on this Mac's SDK) and the OS runs it.
func appleRequiredToolsCompiled() -> Bool {
#if LOCAI_SDK_27 && LOCAI_REQUIRED_TOOLS
    if #available(macOS 27.0, *) { return true }
#endif
    return false
}

#if LOCAI_SDK_27 && LOCAI_REQUIRED_TOOLS
@available(macOS 27.0, *)
struct AppleRequiredToolProfile<T: Tool>: LanguageModelSession.DynamicProfile {
    let state: AppleRequiredToolState
    let tools: [T]
    var body: some LanguageModelSession.DynamicProfile {
        LanguageModelSession.Profile {
            Instructions(state.instructions)
            if tools.count > 0 { tools[0] }
            if tools.count > 1 { tools[1] }
            if tools.count > 2 { tools[2] }
            if tools.count > 3 { tools[3] }
            if tools.count > 4 { tools[4] }
            if tools.count > 5 { tools[5] }
            if tools.count > 6 { tools[6] }
            if tools.count > 7 { tools[7] }
        }
        .toolCallingMode(state.hasCalled ? .disallowed : .required)
        .onToolCall { _ in
            state.noteCall()
        }
    }
}
#endif

/// One session that must make its first batch of tool calls, or nil when this build does not carry the required mode.
func appleRequiredToolSession<T: Tool>(_ state: AppleRequiredToolState, tools: [T]) -> LanguageModelSession? {
#if LOCAI_SDK_27 && LOCAI_REQUIRED_TOOLS
    if #available(macOS 27.0, *) { return LanguageModelSession(profile: AppleRequiredToolProfile(state: state, tools: tools)) }
#endif
    return nil
}
