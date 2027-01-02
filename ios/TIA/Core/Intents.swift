import AppIntents
import TIAKit

/// "Ask TIA …" from Siri, the Action button, Spotlight or a Shortcut. The answer is her Mac's; without the Mac it says so, and answers nothing in her name.
struct AskTIA: AppIntent {
  static let title: LocalizedStringResource = "Ask TIA"
  static let description = IntentDescription("Asks TIA at your Mac, and gives you her answer.")
  static let authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication   // her answers are his, not whoever holds the phone's
  @Parameter(title: "Question", requestValueDialog: "What shall I ask her?") var question: String
  static var parameterSummary: some ParameterSummary { Summary("Ask TIA \(\.$question)") }
  @MainActor func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
    let app = App.shared; guard app.paired != nil, let h = app.home else { return .result(value: "", dialog: "TIA is not paired with your Mac yet. Open her first.") }
    h.wake(); @MainActor func wait(_ s: Double, _ f: @MainActor () -> Bool) async { let end = Date(timeIntervalSinceNow: s); while Date() < end, !f() { try? await Task.sleep(for: .milliseconds(150)) } }
    await wait(8) { h.ready }; guard h.ready else { return .result(value: "", dialog: "I can’t reach your Mac from here, boss.") }
    let a = await h.say(question); guard a.ok, let asked = a.result["turn"].string else { return .result(value: "", dialog: "\(a.reason ?? "Your Mac did not take it.")") }
    @MainActor func reply() -> Turn? { h.replyOf(asked).flatMap { id in h.state.turns.first { $0.responseId == id } } }
    await wait(18) { reply()?.done == true || !h.state.approvals.isEmpty && reply()?.text.isEmpty == false }
    guard let r = reply(), r.done, !r.text.isEmpty else { return .result(value: "", dialog: "I’m still on it. The answer will be in our conversation.") }
    return .result(value: r.text, dialog: "\(r.text)")
  }
}
struct TalkToTIA: AppIntent {
  static let title: LocalizedStringResource = "Talk to TIA"
  static let description = IntentDescription("Opens TIA, listening.")
  static let supportedModes: IntentModes = .foreground(.immediate)
  @MainActor func perform() async throws -> some IntentResult {
    let app = App.shared; app.home?.wake(); for _ in 0..<40 where !app.ready { try? await Task.sleep(for: .milliseconds(150)) }
    if app.ready { app.startTalk() } else { app.place = .tia; app.face = .thread }; return .result()
  }
}
struct TIAShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(intent: AskTIA(), phrases: ["Ask \(.applicationName)", "Ask \(.applicationName) something"], shortTitle: "Ask TIA", systemImageName: "text.bubble")
    AppShortcut(intent: TalkToTIA(), phrases: ["Talk to \(.applicationName)"], shortTitle: "Talk to TIA", systemImageName: "waveform")
  }
}
