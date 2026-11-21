// Host-selected working guidance. It never owns permissions, tools, egress or durable task truth.
// v6.8.8 P1a (item 3): one source for the working line. TypeScript owns every word (src/utils/tai/workingMode.ts
// workingGuidance) and sends the line itself on open and on respond (`workingLine`); Swift places it after the session's
// instructions and adds nothing. Cause: Swift kept its own goals table, which drifted from TypeScript's (it still said
// "General web research and unrestricted navigation are unavailable." and closed with "Permissions, tools, egress and
// communication style are unchanged.", both removed from TypeScript's line in v6.8.7.4 D2).
// The mode names stay for the record (the respond result carries `workingMode`), never for wording.
import Foundation
import FoundationModels
let appleWorkingModes = ["conversation", "research", "planning", "inspection", "execution", "verification"]
/// The longest working line LocAI Senses accepts (TypeScript's lines are under 200 characters).
let appleWorkingLineMaxChars = 600
final class AppleWorkingProfileState: @unchecked Sendable {
    private let lock = NSLock()
    private var base: String
    private var mode = "conversation"
    private var line: String
    init(instructions: String, line: String = "") { base = instructions; self.line = line }
    func set(mode value: String, line text: String) { lock.lock(); mode = value; line = text; lock.unlock() }
    func setInstructions(_ value: String) { lock.lock(); base = value; lock.unlock() }
    var currentMode: String { lock.lock(); defer { lock.unlock() }; return mode }
    var instructions: String {
        lock.lock(); defer { lock.unlock() }
        return line.isEmpty ? base : base + "\n\n" + line
    }
}
func appleWorkingProfilesAvailable() -> Bool {
#if LOCAI_SDK_27
    if #available(macOS 27.0, *) { return true }
#endif
    return false
}
func appleWorkingSession(_ state: AppleWorkingProfileState) -> LanguageModelSession? {
#if LOCAI_SDK_27
    if #available(macOS 27.0, *) { return LanguageModelSession(profile: AppleHostWorkingProfile(state: state)) }
#endif
    return nil
}
#if LOCAI_SDK_27
@available(macOS 27.0, *)
struct AppleHostWorkingProfile: LanguageModelSession.DynamicProfile {
    let state: AppleWorkingProfileState
    var body: some LanguageModelSession.DynamicProfile {
        LanguageModelSession.Profile { Instructions(state.instructions) }
    }
}
#endif
