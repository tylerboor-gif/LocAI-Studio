// LocAI v6.8.8.10 session 2 (Gate A) — the Desktop Bridge's rules in LocAI Senses, Foundation only.
// The twin of scripts/tai-native/desktop-bridge.mjs (a test holds the two equal: the bounds, the browsers, the secret marks
// and the refusals). Pasted text that looks like a card number, a one-time code or a secret never leaves LocAI Senses.
import Foundation

let DESKTOP_FINDER_MAX_ITEMS = 20
let DESKTOP_CLIPBOARD_MAX_CHARS = 4000
let DESKTOP_SCRIPT_DEADLINE_MS = 5000
let DESKTOP_NAME_MAX_CHARS = 300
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
/// The address as she may be told it: http or https only, at most 2,000 characters, else nil. Pure.
func desktopWebUrl(_ url: String) -> String? {
    let u = url.trimmingCharacters(in: .whitespacesAndNewlines)
    guard u.count <= 2000, desktopMatches("^https?://[^\\s]+$", u, caseless: true) else { return nil }
    return u
}
/// One line, at most DESKTOP_NAME_MAX_CHARS characters. Pure.
func desktopLine(_ s: String) -> String {
    let one = s.components(separatedBy: .controlCharacters).joined(separator: " ").split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
    return String(one.prefix(DESKTOP_NAME_MAX_CHARS))
}
