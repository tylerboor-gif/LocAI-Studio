// LocAI v6.8.8 P1b (item 1) — one Apple session per conversation, with profiles (Apple's Dynamic Profiles, macOS 27).
//
// One native session whose DynamicProfile has two profiles over ONE fixed tool set:
//   · light — the light instructions, the tools declared but every call refused in onToolCall, and a short view of the
//     history (historyTransform; the stored history stays whole);
//   · tool  — the tool instructions and the same tools; LocAI's dispatcher (TypeScript, capabilities/dispatch.ts) still
//     decides and runs every call. The hook in the light profile is a second guard behind it, never a second way to act.
// TypeScript names the active profile on each `respond`; the working line stays in the prompt.
//
// Measured on Ty's Mac (afm-3 on d41f15ae, TAI's real size): switching profiles cost nothing (812 ms against 884 ms
// staying), a line changed inside the instructions cost +572 ms, and one session against two cost light 513 ms against
// 530 ms and tool 1,139 ms against 960 ms, with a turn-1 fact recalled both ways. So the profiles hold fixed instructions.
//
// Permissive guardrails (Ty's setting). afm-3 part afm3-permissive-split on 5a9c4ea7 (issue #101, comment 7069828970):
// ALL_FOUR_WORK. A profile set to the permissive model answered with no tools (first word 2,228 ms, the run's cold
// start) and with a tool (970 ms; a tool ask 648 ms, the tool called twice). So both profiles carry .model(state.model):
// the permissive model under Ty's setting, the default one otherwise. The earlier hang (afm3-permissive-profile on
// d41f15ae, 90 s) is not explained by that receipt. That program differed in two ways from the one that passed: it
// asked without streaming, and it built a new model value for each profile. So here ONE model value is held per
// conversation and a profile session is always asked streamed (AppleModelModule.swift respond); TypeScript also bounds
// the first word and falls back to the two sessions (appleBrain.ts PROFILE_FIRST_WORD_MS).
//
// Spellings. Proven on Ty's SDK by afm-2 and afm-3: DynamicProfile with if/else, LanguageModelSession(profile:), a Tool
// inside Profile { Instructions; tool }, .model(_:) with the default and the permissive model, .onToolCall throwing,
// .historyTransform returning Array(history.suffix(n)), and a plain `if` around a tool in a dynamic-instructions body
// (afm3-permissive-split, dynamicTool). Not yet proven there: that `if` inside a Profile's own builder (the same builder
// by Apple's reference), needed because a session declares zero to eight tools; `case .prompt` over the history's
// entries; and these modifiers together. So this file is typechecked by itself before LocAI Senses is compiled (scripts/tai-native/build.mjs
// turnProfileFlags), and only then is -D LOCAI_TURN_PROFILES passed. A wrong spelling can never stop LocAI Senses
// building: `open` then answers profiles "not-compiled", and TypeScript keeps the two sessions and says so on each turn.
//
// v6.8.8 Gate T corrective (item 4) — replies LocAI did not use are left out of what the model sees.
// Cause: "thanks" was answered aloud with the hand-up word. One session keeps every reply: the hand-up words, and the
// answers begun alongside a routing decision and then dropped. The light profile showed the model the last eight entries
// of that history, so a turn with no hand-up line in its prompt still had the word in front of it. TypeScript now names
// each reply (`replyKey`) and says which ones it did not use (`discard`); a reply cancelled while it was written is noted
// here too. Both profiles' historyTransform leave those entries out (by the entry's id). The stored history is not
// changed. New spellings, not yet proven on Ty's SDK: `session.transcript`, an entry's `id`, and historyTransform on
// the tool profile. If one is wrong this file does not typecheck and the profiles do not run (see below): the turn
// record then says "not-compiled".
//
// v6.8.8 Gate A (item 6) — the hand-up offer is a line of the light profile's instructions for that turn, not of the prompt.
// Cause: "thanks" was still answered with the hand-up word after the corrective above. The replies were gone from the
// history, but the offer itself ("… reply with only PASS_TO_QWEN …") was written into every ordinary turn's prompt, and
// prompts are history: a turn that was not offered a hand-up still read the offer in the turns before it. The state now
// holds the turn's line and the light profile's Instructions carry it (plain String work; no new framework spelling).
//
// This file depends on nothing else in LocAI Senses (so it typechecks alone); the profile is generic over the tool type.

import Foundation
import FoundationModels

let appleTurnProfileNames = ["light", "tool"]
/// What the light profile sees of the history: the last four turns (eight entries), as measured.
let appleLightHistoryEntries = 8

/// Thrown by the light profile's tool-call hook. The turn ends; TypeScript runs it again in the tool profile.
struct AppleProfileToolRefusal: Error {}

/// The state the profiles read before every request. Thread-safe; set on the main actor before each `respond`.
final class AppleTurnProfileState: @unchecked Sendable {
    private let lock = NSLock()
    private var name = "tool"
    private var light: String
    private var tool: String
    private var refused = 0
    private var left = Set<String>()
    /// The model both profiles run on: one value, made once (permissive content transformations, or the default model).
    let model: SystemLanguageModel
    let permissive: Bool
    init(light: String, tool: String, permissive: Bool) {
        self.light = light; self.tool = tool; self.permissive = permissive
        model = permissive ? SystemLanguageModel(guardrails: .permissiveContentTransformations) : SystemLanguageModel.default
    }
    var active: String { lock.lock(); defer { lock.unlock() }; return name }
    func activate(_ value: String) { lock.lock(); name = value; lock.unlock() }
    /// v6.8.8 Gate A (item 6): the light profile's line for this turn only (the hand-up offer), placed after its fixed
    /// instructions. It is not part of the prompt, so it is never stored in the history a later turn sees.
    private var turnLine = ""
    func setTurnLine(_ line: String) { lock.lock(); turnLine = line; lock.unlock() }
    var lightInstructions: String { lock.lock(); defer { lock.unlock() }; return turnLine.isEmpty ? light : light + "\n\n" + turnLine }
    var toolInstructions: String { lock.lock(); defer { lock.unlock() }; return tool }
    /// The instructions of the profile that is active now (for the request's token counts).
    var activeInstructions: String { lock.lock(); defer { lock.unlock() }; return name == "light" ? (turnLine.isEmpty ? light : light + "\n\n" + turnLine) : tool }
    func setInstructions(light l: String, tool t: String) { lock.lock(); light = l; tool = t; lock.unlock() }
    func noteRefusal() { lock.lock(); refused += 1; lock.unlock() }
    /// Gate T corrective (item 4): history entries (by id) of replies LocAI did not use. Bounded; ids are never reused.
    func leaveOut(_ ids: [String]) { lock.lock(); if left.count > 4000 { left.removeAll() }; left.formUnion(ids); lock.unlock() }
    func isLeftOut(_ id: String) -> Bool { lock.lock(); defer { lock.unlock() }; return left.contains(id) }
    var leftOutCount: Int { lock.lock(); defer { lock.unlock() }; return left.count }
    var refusals: Int { lock.lock(); defer { lock.unlock() }; return refused }
}

/// Whether this build of LocAI Senses carries the profiles (the file typechecked on this Mac's SDK) and the OS runs them.
func appleTurnProfilesCompiled() -> Bool {
#if LOCAI_TURN_PROFILES
    if #available(macOS 27.0, *) { return true }
#endif
    return false
}

#if LOCAI_TURN_PROFILES
/// The light profile's view of the history: the last `keep` entries, opened on an owner prompt (never on a reply, a tool
/// call or a tool result whose prompt was cut off). The stored history is not changed.
@available(macOS 27.0, *)
func appleLightHistory<C: Collection>(_ history: C, keep: Int, state: AppleTurnProfileState) -> [Transcript.Entry] where C.Element == Transcript.Entry {
    var view = Array(appleUsedHistory(history, state: state).suffix(keep))
    while let first = view.first {
        if case .prompt = first { break }
        view.removeFirst()
    }
    return view
}

/// Gate T corrective (item 4): the history without the entries of replies LocAI did not use.
@available(macOS 27.0, *)
func appleUsedHistory<C: Collection>(_ history: C, state: AppleTurnProfileState) -> [Transcript.Entry] where C.Element == Transcript.Entry {
    if state.leftOutCount == 0 { return Array(history) }
    return history.filter { !state.isLeftOut($0.id) }
}

@available(macOS 27.0, *)
struct AppleTurnProfiles<T: Tool>: LanguageModelSession.DynamicProfile {
    let state: AppleTurnProfileState
    let tools: [T]
    var body: some LanguageModelSession.DynamicProfile {
        if state.active == "light" {
            LanguageModelSession.Profile {
                Instructions(state.lightInstructions)
                if tools.count > 0 { tools[0] }
                if tools.count > 1 { tools[1] }
                if tools.count > 2 { tools[2] }
                if tools.count > 3 { tools[3] }
                if tools.count > 4 { tools[4] }
                if tools.count > 5 { tools[5] }
                if tools.count > 6 { tools[6] }
                if tools.count > 7 { tools[7] }
            }
            .model(state.model)
            .historyTransform { history in
                return appleLightHistory(history, keep: appleLightHistoryEntries, state: state)
            }
            .onToolCall { _ in
                state.noteRefusal()
                throw AppleProfileToolRefusal()
            }
        } else {
            LanguageModelSession.Profile {
                Instructions(state.toolInstructions)
                if tools.count > 0 { tools[0] }
                if tools.count > 1 { tools[1] }
                if tools.count > 2 { tools[2] }
                if tools.count > 3 { tools[3] }
                if tools.count > 4 { tools[4] }
                if tools.count > 5 { tools[5] }
                if tools.count > 6 { tools[6] }
                if tools.count > 7 { tools[7] }
            }
            .model(state.model)
            .historyTransform { history in
                return appleUsedHistory(history, state: state)
            }
        }
    }
}
#endif

/// Gate T corrective (item 4): the ids of the entries a session's history holds now, oldest first. Empty when this build
/// does not carry the profiles (then nothing is ever left out, as before).
func appleHistoryEntryIds(_ session: LanguageModelSession) -> [String] {
#if LOCAI_TURN_PROFILES
    if #available(macOS 27.0, *) { return session.transcript.map { $0.id } }
#endif
    return []
}

/// One session with the two profiles, or nil when this build does not carry them.
func appleTurnProfileSession<T: Tool>(_ state: AppleTurnProfileState, tools: [T]) -> LanguageModelSession? {
#if LOCAI_TURN_PROFILES
    if #available(macOS 27.0, *) { return LanguageModelSession(profile: AppleTurnProfiles(state: state, tools: tools)) }
#endif
    return nil
}
