// LocAI v6.8.8.10 session 2 (Gate A) — the Desktop Bridge's rules in LocAI Senses, Foundation only.
// The twin of scripts/tai-native/desktop-bridge.mjs (a test holds the two equal: the bounds, the browsers, the secret marks
// and the refusals). Pasted text that looks like a card number, a one-time code or a secret never leaves LocAI Senses.
import Foundation

let DESKTOP_FINDER_MAX_ITEMS = 20
let DESKTOP_CLIPBOARD_MAX_CHARS = 4000
let DESKTOP_SCRIPT_DEADLINE_MS = 5000
let DESKTOP_NAME_MAX_CHARS = 300
// v6.8.8.11 s2 (Gate C): an app that has not yet answered this build may be waiting on macOS's own Automation question, so its
// script gets the first-grant budget; one that has keeps the live one (4 s an event, 5 s in all).
let DESKTOP_EVENT_TIMEOUT_S = 4
let DESKTOP_FIRST_GRANT_EVENT_TIMEOUT_S = 28
let DESKTOP_FIRST_GRANT_SCRIPT_DEADLINE_MS = 30000
let DESKTOP_FINDER_ID = "com.apple.finder"
/// The browsers whose active tab may be read, by bundle id.
let DESKTOP_BROWSERS: [String: String] = ["com.google.Chrome": "Google Chrome", "com.apple.Safari": "Safari"]
/// Marks of a secret in pasted text (pattern, case-insensitive), as desktop-bridge.mjs DESKTOP_SECRET_PATTERNS.
let DESKTOP_SECRET_PATTERNS: [(String, Bool)] = [
    ("(?:^|[^A-Za-z0-9_-])sk-(?:live_|test_|proj-|ant-)?[A-Za-z0-9_-]{16,}", false),
    ("(?:^|[^A-Za-z0-9_])(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}", false),
    ("github_pat_[A-Za-z0-9_]{20,}", false),
    ("xox[abprs]-[A-Za-z0-9-]{10,}", false),
    ("(?:^|[^A-Za-z0-9])AKIA[0-9A-Z]{16}(?:[^A-Za-z0-9]|$)", false),
    ("AIza[0-9A-Za-z_-]{35}", false),
    ("-----BEGIN [A-Z ]*PRIVATE KEY-----", false),
    ("\\b(?:password|passwd|passcode|secret|api[_ -]?key|access[_ -]?token)\\s*[:=]\\s*\\S{4,}", true),
]
private func desktopMatches(_ pattern: String, _ text: String, caseless: Bool = false) -> Bool {
    guard let re = try? NSRegularExpression(pattern: pattern, options: caseless ? [.caseInsensitive] : []) else { return false }
    return re.firstMatch(in: text, options: [], range: NSRange(text.startIndex..., in: text)) != nil
}
/// Why pasted text never leaves LocAI Senses, or nil: a card number, a one-time code (the text alone four to eight digits,
/// or a short text holding one with a word that names it a code) or a secret's mark. Pure.
func desktopClipboardRefusal(_ text: String) -> String? {
    let hands = handsTypingRefusal(text)
    if hands == "card-number" || hands == "one-time-code" { return hands }
    let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
    if trimmed.count <= 80 && desktopMatches("\\b(?:code|otp|passcode|verification|pin)\\b", text, caseless: true) && desktopMatches("(?:^|\\D)\\d{4,8}(?:\\D|$)", text) { return "one-time-code" }
    if DESKTOP_SECRET_PATTERNS.contains(where: { desktopMatches($0.0, text, caseless: $0.1) }) { return "secret" }
    return nil
}
/// The budget of one script to `app`: `first` when it has not answered this build yet, or he asked to test it. Pure.
func desktopReadBudget(_ app: String, confirmed: [String], firstGrant: Bool) -> (first: Bool, eventSeconds: Int, deadlineMs: Int) {
    let first = firstGrant || !confirmed.contains(app)
    return first ? (true, DESKTOP_FIRST_GRANT_EVENT_TIMEOUT_S, DESKTOP_FIRST_GRANT_SCRIPT_DEADLINE_MS) : (false, DESKTOP_EVENT_TIMEOUT_S, DESKTOP_SCRIPT_DEADLINE_MS)
}
/// The apps confirmed after one script. Added when the app itself answered, even with an error of its own; taken out when
/// macOS refused (-1743, -1744); left alone when nothing is known (ended, no answer in time, not running). Pure.
func desktopConfirmedAfter(_ confirmed: [String], app: String, answered: Bool, errorNumber: Int?) -> [String] {
    let rest = confirmed.filter { $0 != app }.sorted()
    if errorNumber == -1743 || errorNumber == -1744 { return rest }
    let told = errorNumber.map { ![-1712, -600, 0].contains($0) } ?? answered
    return told ? (rest + [app]).sorted() : confirmed.sorted()
}
/// The address as she may be told it: http or https only, at most 2,000 characters, else nil. Pure.
func desktopWebUrl(_ url: String) -> String? {
    let u = url.trimmingCharacters(in: .whitespacesAndNewlines)
    guard u.count <= 2000, desktopMatches("^https?://[^\\s]+$", u, caseless: true) else { return nil }
    return u
}
/// v6.8.8.13 s1 (A2): at most this many windows are looked through for the page behind LocAI's own.
let DESKTOP_WINDOWS_MAX = 20
let DESKTOP_OWN_TAB_REASON = "locai-tab"
/// Whether an address is LocAI's own page: this Mac by its loopback names, on the port LocAI is open at (`port`, from the page
/// that asks; "" when nobody says, and then any port). Another page of his own on this Mac is a page like any other. Pure.
func desktopIsOwnTab(_ url: String, port: String = "") -> Bool {
    let u = url.trimmingCharacters(in: .whitespacesAndNewlines)
    let digits = port.utf8.allSatisfy { $0 >= 48 && $0 <= 57 } ? port : ""
    return desktopMatches("^https?://(?:localhost|127\\.0\\.0\\.1|\\[::1\\])\(digits.isEmpty ? "(?::\\d+)?" : ":\(digits)")(?:[/?#]|$)", u, caseless: true)
}
/// The first real web page of the windows' active tabs (an address, a tab character and a title a line, front to back),
/// LocAI's own passed over; nil when there is none. Pure.
func desktopNextPage(_ lines: String, port: String = "") -> (url: String, title: String)? {
    for line in lines.components(separatedBy: "\n") {
        let parts = line.components(separatedBy: "\t")
        guard let url = desktopWebUrl(parts[0]), !desktopIsOwnTab(url, port: port) else { continue }
        return (url, desktopLine(parts.dropFirst().joined(separator: " ")))
    }
    return nil
}
/// One line, at most DESKTOP_NAME_MAX_CHARS characters. Pure.
func desktopLine(_ s: String) -> String {
    let one = s.components(separatedBy: .controlCharacters).joined(separator: " ").split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
    return String(one.prefix(DESKTOP_NAME_MAX_CHARS))
}
