// LocAI v6.8.7 corrective R2 — scripted checks of HandsRules.swift (input polling and window matching).
import Foundation
var failures: [String] = []
func check(_ ok: Bool, _ what: String) { if !ok { failures.append(what) } }

// Input polling. Readings are "seconds since the last HID event" per group, sampled every 50 ms.
var poll = HandsInputPoll()
let first = poll.sample(key: 0.01, pointer: 0.01)
check(!first.key && !first.pointer, "the first reading only establishes a baseline")
// An executor step: TAI's AX calls post no HID events, so both readings keep growing for its whole duration.
var tripped = false
var t = 0.01
for _ in 0..<200 { t += 0.05; let s = poll.sample(key: t, pointer: t); if s.key || s.pointer { tripped = true } }
check(!tripped, "200 ticks spanning executor steps (no HID events) never count as owner input")
check(!poll.sample(key: t, pointer: t).pointer, "an unchanged reading is not input")
let moved = poll.sample(key: t + 0.05, pointer: 0.02)
check(moved.pointer && !moved.key, "a mouse move lowers only the pointer reading")
let typed = poll.sample(key: 0.01, pointer: 0.07)
check(typed.key && !typed.pointer, "a key press lowers only the key reading")

// Window matching.
let sel = HandsFrame(x: 100, y: 50, w: 800, h: 600)
var m = HandsWindowMatch()
m.consider(windowId: 7, selectedId: 42, frame: HandsFrame(x: 0, y: 0, w: 400, h: 300), selectedFrame: sel, title: "Other", selectedTitle: "Page")
m.consider(windowId: 42, selectedId: 42, frame: HandsFrame(x: 110, y: 50, w: 800, h: 600), selectedFrame: sel, title: "Page — Chrome", selectedTitle: "Page")
check(m.method == "window-id", "the CGWindowID matches even when frame and title differ")
var none = HandsWindowMatch()
none.consider(windowId: 7, selectedId: 42, frame: HandsFrame(x: 103, y: 50, w: 800, h: 600), selectedFrame: sel, title: "Page", selectedTitle: "Page")
check(none.method == nil, "a working id call with no id match never falls back to frame and title")
let d = none.diagnostics
check(d["failure"] as? String == "WINDOW_MATCH" && d["axWindows"] as? Int == 1 && d["idMatches"] as? Int == 0 && d["idCallFailed"] as? Bool == false, "diagnostics count windows and id matches")
check(d["minFrameDiffPt"] as? Double == 3, "diagnostics report the smallest frame difference in points")
check(d.values.allSatisfy { $0 is Int || $0 is Double || $0 is Bool || ($0 as? String) == "WINDOW_MATCH" }, "diagnostics carry numbers and the fixed code only")
var fallback = HandsWindowMatch()
fallback.consider(windowId: nil, selectedId: 42, frame: HandsFrame(x: 101, y: 50, w: 800, h: 600), selectedFrame: sel, title: "Page", selectedTitle: "Page")
fallback.consider(windowId: nil, selectedId: 42, frame: HandsFrame(x: 0, y: 0, w: 10, h: 10), selectedFrame: sel, title: "Page", selectedTitle: "Page")
check(fallback.method == "frame-title", "frame and title are used only when the id call failed for every window")
var twins = HandsWindowMatch()
for _ in 0..<2 { twins.consider(windowId: nil, selectedId: 42, frame: sel, selectedFrame: sel, title: "Page", selectedTitle: "Page") }
check(twins.method == nil && twins.diagnostics["frameMatches"] as? Int == 2, "two identical fallback candidates are ambiguous")
var dupId = HandsWindowMatch()
for _ in 0..<2 { dupId.consider(windowId: 42, selectedId: 42, frame: nil, selectedFrame: sel, title: nil, selectedTitle: "Page") }
check(dupId.method == nil, "two windows reporting the same id are ambiguous")
check(HandsWindowMatch().diagnostics["minFrameDiffPt"] as? Double == -1, "no frames read reports -1, not infinity")

// v6.8.7 R3: LocAI's practice Chrome is recognized by its own profile folder, not by title or bundle id.
let practice = handsPracticeChrome(arguments: ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "--user-data-dir=/Users/owner/LocAI-Studio/.locai/hands/chrome-profile", "--force-renderer-accessibility", "--no-first-run"])
check(practice.practiceProfile && practice.launchedWithFlag, "the practice instance is recognized with its accessibility flag")
check(handsPracticeChrome(arguments: ["chrome", "--user-data-dir=/x/.locai/hands/chrome-profile/"]).practiceProfile, "a trailing slash is the same folder")
let own = handsPracticeChrome(arguments: ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "--profile-directory=Default"])
check(!own.practiceProfile && !own.launchedWithFlag, "the owner's own Chrome is not the practice instance")
check(!handsPracticeChrome(arguments: ["chrome", "--user-data-dir=/x/.locai/hands/chrome-profile-other"]).practiceProfile, "a look-alike folder is refused")
check(!handsPracticeChrome(arguments: ["chrome", "--force-renderer-accessibility"]).practiceProfile, "the flag alone is not the practice profile")
// v6.8.7 R3: execution waits for 750 ms without owner input before it starts.
check(!handsQuietEnough(secondsSinceInput: 0.74) && handsQuietEnough(secondsSinceInput: 0.75), "750 ms of no input lets execution start")

// v6.8.8.8 session 9 (Gates H1, H2): the same cases as scripts/tai-native/hands-acts.test.mjs, so both sides are held to them.
check(handsActConsent("read", typing: "ask") == "done" && handsActConsent("open", typing: "free") == "done", "read and open are done when asked")
check(handsActConsent("type", typing: "ask") == "ask" && handsActConsent("type", typing: "free") == "free", "type follows his pill")
check(handsActConsent("type", typing: "anything-else") == "ask", "an unknown pill value never frees her")
check(["buy", "press-purchase", ""].allSatisfy { handsActConsent($0, typing: "free") == "not-offered" && handsActConsent($0, typing: "ask") == "not-offered" }, "buy and an unknown act are not offered")
check(["send", "delete"].allSatisfy { handsActConsent($0, typing: "free") == "card" && handsActConsent($0, typing: "ask") == "card" }, "send and delete are their own card, on either pill")
check(handsActConsent("press", typing: "ask") == "ask" && handsActConsent("press", typing: "free") == "free" && handsActConsent("press", typing: "x") == "ask", "press follows its pill")
check(handsNeverTouchSeeds.allSatisfy { handsNeverTouch(bundleId: $0, added: []) && handsNeverTouch(bundleId: $0.uppercased(), added: []) && handsNeverTouch(bundleId: $0.lowercased(), added: []) }, "the never-touch seeds are refused in any case")
check(!handsNeverTouch(bundleId: "com.apple.TextEdit", added: []) && !handsNeverTouch(bundleId: "", added: [""]) && !handsNeverTouch(bundleId: "Terminal", added: []) && !handsNeverTouch(bundleId: "com.apple.Terminal.extra", added: []), "other apps and empty ids are not never-touch")
check(handsNeverTouch(bundleId: "com.example.Ledger", added: ["com.example.ledger"]) && handsNeverTouch(bundleId: "COM.EXAMPLE.LEDGER", added: ["com.example.Ledger"]) && !handsNeverTouch(bundleId: "com.example.Ledger", added: []), "his added bundle ids join the seeds, in any case")
check(handsNeverTouch(bundleId: "com.apple.Terminal", added: ["com.example.Ledger"]), "the seeds stay whatever his list says")
check(handsSensitiveNames.allSatisfy { handsSensitiveIdentity($0) && handsSensitiveIdentity("Enter your \($0.uppercased()) here") }, "every sensitive name matches in any case")
check(handsSensitiveIdentity("AXSecureTextField") && handsSensitiveIdentity("axsecuretextfield"), "a secure text field is sensitive")
check(!handsSensitiveIdentity("Search") && !handsSensitiveIdentity("Subject") && !handsSensitiveIdentity("Message body") && !handsSensitiveIdentity(""), "ordinary names are not sensitive")
check(handsTypingRefusal("4242424242424242") == "card-number", "a card number is refused")
check(handsTypingRefusal("Pay with 4242 4242 4242 4242 please") == "card-number", "a card number with spaces in a sentence is refused")
check(handsTypingRefusal("my card is 4242-4242-4242-4242, thanks") == "card-number", "a card number with dashes in a sentence is refused")
check(handsTypingRefusal("4 2 4 2 4 2 4 2 4 2 4 2 4 2 4 2") == "card-number", "a card number spaced digit by digit is refused")
check(handsTypingRefusal("first line\n5555-5555-5555-4444 last") == "card-number", "a card number on a later line is refused")
check(handsTypingRefusal("1234567812345678") == nil && handsTypingRefusal("1234 5678 1234 5678") == nil, "a 16-digit run with no Luhn-valid window is not a card")
check(handsTypingRefusal("call me on +44 20 7946 0958 tomorrow") == nil && handsTypingRefusal("(555) 010-9999") == nil, "a phone number is not a card")
check(handsTypingRefusal("Dear Sam, the lemons are in the shed.") == nil && handsTypingRefusal("Order 12345 shipped") == nil, "ordinary text is fine")
check(["1234", "123456", "12345678", " 123456 "].allSatisfy { handsTypingRefusal($0) == "one-time-code" }, "a whole 4 to 8 digit text is a one-time code")
check(handsTypingRefusal("123") == nil && handsTypingRefusal("123456789") == nil, "3 or 9 digits are not a code")
check(handsTypingRefusal("") == "empty" && handsTypingRefusal("   ") == "empty" && handsTypingRefusal("\n\t") == "empty", "empty text is empty")

// v6.8.8.8 session 9A (B5): the same cases as the paused-seed and read-back tests in scripts/tai-native/hands-acts.test.mjs.
check(!handsNeverTouch(bundleId: "com.apple.Terminal", added: [], pausedSeeds: ["com.apple.Terminal"]) && !handsNeverTouch(bundleId: "COM.APPLE.TERMINAL", added: [], pausedSeeds: ["com.apple.terminal"]) && !handsNeverTouch(bundleId: "com.apple.Terminal", added: [], pausedSeeds: ["COM.APPLE.TERMINAL"]), "a paused seed no longer holds, in any case")
check(handsNeverTouch(bundleId: "com.apple.Passwords", added: [], pausedSeeds: ["com.apple.Terminal"]) && handsNeverTouch(bundleId: "com.apple.Terminal", added: [], pausedSeeds: []), "pausing one seed frees only that one")
check(handsNeverTouch(bundleId: "com.example.Ledger", added: ["com.example.Ledger"], pausedSeeds: ["com.example.Ledger"]) && handsNeverTouch(bundleId: "com.apple.Terminal", added: ["com.apple.Terminal"], pausedSeeds: ["com.apple.Terminal"]), "a bundle id he added always holds")
check(!handsNeverTouch(bundleId: "com.example.Ledger", added: [], pausedSeeds: ["com.example.Ledger"]), "a paused id that is not a seed and not added does not hold")
check(handsReadBackFold("a -- b") == "a - b" && handsReadBackFold("a \u{2014} b") == "a - b" && handsReadBackFold("a \u{2013} b \u{2010} c \u{2011} d \u{2012} e \u{2015} f \u{2212} g") == "a - b - c - d - e - f - g", "dashes fold to one hyphen")
check(handsReadBackFold("a --- b") == "a -- b", "three dashes: the first two fold to one, the third stays")
check(handsReadBackFold("\u{201C}hi\u{201D} \u{201E}hi\u{201F} \u{00AB}hi\u{00BB} 5\u{2033}") == "\"hi\" \"hi\" \"hi\" 5\"", "curly and angled double quotes fold to straight")
check(handsReadBackFold("it\u{2019}s \u{2018}no\u{2019} \u{201A}no\u{201B} 5\u{2032}") == "it's 'no' 'no' 5'", "curly single quotes fold to an apostrophe")
check(handsReadBackFold("wait\u{2026}") == "wait..." && handsReadBackFold("plain \"text\" it's - ok...") == "plain \"text\" it's - ok...", "an ellipsis is three dots; straight text is unchanged")
let typedRB = "He said \"hello\" -- it's fine..."
let textEditRB = "He said \u{201C}hello\u{201D} \u{2014} it\u{2019}s fine\u{2026}"
check(handsReadBackHolds(before: "", after: textEditRB, text: typedRB) && handsReadBackHolds(before: "Dear Sam, ", after: "Dear Sam, " + textEditRB, text: typedRB) && handsReadBackHolds(before: "", after: typedRB, text: typedRB), "TextEdit's curly quotes, dash and ellipsis read back as done")
check(handsReadBackHolds(before: "", after: "a \u{2014} b", text: "a -- b") && handsReadBackHolds(before: "", after: "a -- b", text: "a \u{2014} b"), "a dash and \"--\" read back alike")
check(!handsReadBackHolds(before: "", after: "something else", text: "hello") && !handsReadBackHolds(before: "hello", after: "hello", text: "hello") && !handsReadBackHolds(before: "hello there", after: "hello there", text: "hello"), "text not in the field, or a field that did not grow, is refused")
check(!handsReadBackHolds(before: "hello ", after: "hello hell", text: "hello") && !handsReadBackHolds(before: "abcdef", after: "abc hello", text: "hello"), "a field that grew without the text, or shrank, is refused")
check(!handsReadBackHolds(before: "", after: "anything", text: ""), "empty text is refused")
check(handsReadBackHolds(before: "x", after: "xhello", text: "hello") && handsReadBackHolds(before: "", after: "hello", text: "hello"), "growth by exactly its length holds")
check(handsReadBackHolds(before: "", after: "\u{1F600} hi", text: "\u{1F600} hi") && handsReadBackHolds(before: "abc", after: "abc\u{1F600}", text: "\u{1F600}") && !handsReadBackHolds(before: "\u{1F600}", after: "\u{1F600}", text: "\u{1F600}"), "growth is counted in UTF-16 units")

// v6.8.8.8 session 10 (H4): the same cases as scripts/tai-native/hands-acts.test.mjs (control words, category, consent, path).
check(handsControlKinds == ["pay", "send", "delete"] && handsControlSafety["pay"]!.first == "pay" && handsControlSafety["delete"]!.contains("dont save"), "the safety kinds are in order pay, send, delete")
check(handsControlWords("Send") == ["send"] && handsControlWords("Pay Now") == ["pay", "now"] && handsControlWords("Don\u{2019}t Save") == ["dont", "save"], "control words fold case and apostrophes")
check(handsControlWords("Caf\u{00E9} Reply") == ["cafe", "reply"] && handsControlWords("Move to Trash") == ["move", "to", "trash"] && handsControlWords("AC/DC") == ["ac", "dc"] && handsControlWords("").isEmpty, "control words fold accents and split on punctuation")
let categoryCases: [(String, String?)] = [("Send", "send"), ("Pay Now", "pay"), ("Don\u{2019}t Save", "delete"), ("File \u{203A} Move to Trash", "delete"), ("File \u{203A} New", nil), ("New Document", nil), ("Sender", nil), ("Checkout", "pay"), ("Check Out", "pay"), ("Clear History", "delete"), ("Post", "send"), ("Reply All", "send"), ("Empty Trash", "delete"), ("Subscribe", "pay"),
    // s10Z (F7)
    ("Replace", "delete"), ("Overwrite existing", "delete"), ("Reset All", "delete"), ("Sign Out", "delete"), ("Log Out", "delete"), ("File \u{203A} Revert To", "delete"),
    ("File \u{203A} Revert To \u{203A} Last Saved Version", "delete"), ("File \u{203A} Share \u{203A} AirDrop", "send"),
    ("Logo", nil), ("Resettle", nil), ("Replacement", nil), ("Signal Out", nil), ("Out", nil), ("Log In", nil)]
for (name, kind) in categoryCases { check(handsControlCategory(name) == kind, "category of \(name) is \(kind ?? "none")") }
check(["ask", "free", "x"].allSatisfy { handsPressConsent(category: nil, pressing: $0, windowSensitive: true) == "refused" && handsPressConsent(category: "pay", pressing: $0, windowSensitive: true) == "refused" }, "a sensitive window is refused first")
check(["ask", "free"].allSatisfy { handsPressConsent(category: "pay", pressing: $0, windowSensitive: false) == "not-offered" && handsPressConsent(category: "send", pressing: $0, windowSensitive: false) == "card" && handsPressConsent(category: "delete", pressing: $0, windowSensitive: false) == "card" }, "pay is not offered; send and delete are their own card on either pill")
check(handsPressConsent(category: nil, pressing: "ask", windowSensitive: false) == "ask" && handsPressConsent(category: nil, pressing: "free", windowSensitive: false) == "free" && handsPressConsent(category: nil, pressing: "x", windowSensitive: false) == "ask", "any other press follows the pill; an unknown pill asks")
// v6.8.8.10 session 1 (Gate B): his own pills may free sending and deleting, nothing else (the same table as scripts/tai-native/hands-acts.test.mjs).
check(handsRelaxable == ["send", "delete"], "only sending and deleting can be relaxed")
let relaxedCases: [[String]] = [[], ["send"], ["delete"], ["send", "delete"], ["pay"], ["x"]]
let relaxPills: [String] = ["ask", "free", "x"]
let relaxCategories: [String?] = [nil, "pay", "send", "delete"]
check(relaxPills.allSatisfy { pill in relaxedCases.allSatisfy { r in
    relaxCategories.allSatisfy { handsPressConsent(category: $0, pressing: pill, windowSensitive: true, relaxed: r) == "refused" } } }, "a sensitive window is refused whatever relaxed holds")
check(relaxPills.allSatisfy { pill in relaxedCases.allSatisfy { handsPressConsent(category: "pay", pressing: pill, windowSensitive: false, relaxed: $0) == "not-offered" } }, "pay stays not offered whatever relaxed holds")
check(relaxPills.allSatisfy { pill in relaxedCases.allSatisfy { r in handsPressConsent(category: "send", pressing: pill, windowSensitive: false, relaxed: r) == (r.contains("send") ? "free" : "card") } }, "a send is free only when relaxed holds send, else its own card")
check(relaxPills.allSatisfy { pill in relaxedCases.allSatisfy { r in handsPressConsent(category: "delete", pressing: pill, windowSensitive: false, relaxed: r) == (r.contains("delete") ? "free" : "card") } }, "a delete is free only when relaxed holds delete, else its own card")
check(relaxPills.allSatisfy { pill in relaxedCases.allSatisfy { r in handsPressConsent(category: nil, pressing: pill, windowSensitive: false, relaxed: r) == (pill == "free" ? "free" : "ask") } }, "relaxed never changes a plain press")
check(handsPressConsent(category: "send", pressing: "free", windowSensitive: false, relaxed: ["x", "pay"]) == "card" && handsPressConsent(category: "send", pressing: "free", windowSensitive: false) == "card", "an unknown kind frees nothing; relaxed is empty by default")
check(handsPathItems("File \u{203A} New") == ["File", "New"] && handsPathItems("File > New") == ["File", "New"] && handsPathItems("File -> New") == ["File", "New"] && handsPathItems("File / New") == ["File", "New"] && handsPathItems("Format \u{203A} Font \u{203A} Bold") == ["Format", "Font", "Bold"], "menu paths split on every separator")
check(handsPressingDefault == "ask" && handsPressNamesMax == 5 && handsReadControlsMax == 25, "the press bounds are the agreed ones")

// v6.8.8.8 session 10Z (F2, F7): the same cases as scripts/tai-native/hands-acts.test.mjs (typing places, her places line, the delete list).
check(["Replace", "Overwrite existing", "Reset All", "Sign Out", "Log Out", "File \u{203A} Revert To"].allSatisfy { handsControlCategory($0) == "delete" && handsPressConsent(category: handsControlCategory($0), pressing: "free", windowSensitive: false) == "card" && handsPressConsent(category: handsControlCategory($0), pressing: "ask", windowSensitive: false) == "card" }, "replace, overwrite, reset, sign out and log out are a card on either pill")
check(Array(handsControlSafety["delete"]!.suffix(5)) == ["replace", "overwrite", "reset", "sign out", "log out"], "the delete list ends with the five s10Z entries")
check(handsTypingPlaceRoles == ["AXTextArea", "AXTextField"] && handsTypingPlaceSubrolesLeftOut == ["AXSearchField", "AXSecureTextField"] && handsTypingPlacesMax == 9, "the typing place lists and bound are the agreed ones")
check(handsTypingPlace(role: "AXTextArea", subrole: "", identity: "Made-up notes", enabled: true, insertable: true) && handsTypingPlace(role: "AXTextField", subrole: "", identity: "Made-up notes", enabled: true, insertable: true), "a text area or a text field is a place")
check(["AXButton", "AXStaticText", "AXGroup", "", "axtextarea"].allSatisfy { !handsTypingPlace(role: $0, subrole: "", identity: "Made-up notes", enabled: true, insertable: true) }, "no other role is a place")
check(handsTypingPlaceSubrolesLeftOut.allSatisfy { !handsTypingPlace(role: "AXTextField", subrole: $0, identity: "Made-up notes", enabled: true, insertable: true) }, "a search field and a secure field are not places")
check(!handsTypingPlace(role: "AXTextArea", subrole: "", identity: "Made-up notes", enabled: false, insertable: true) && !handsTypingPlace(role: "AXTextArea", subrole: "", identity: "Made-up notes", enabled: true, insertable: false), "a disabled one, or one with no insertion, is not a place")
check(handsTypingPlace(role: "AXTextField", subrole: "AXSomethingElse", identity: "Made-up notes", enabled: true, insertable: true), "another subrole is fine")
check(handsSensitiveNames.allSatisfy { !handsTypingPlace(role: "AXTextArea", subrole: "", identity: "Your \($0.uppercased())", enabled: true, insertable: true) }, "a sensitive name is never a place")
check(handsPlacesLine(count: 2, app: "Notes") == "I found 2 places to type in the Notes window. Click the one you want, then ask again. Nothing was typed.", "her line for two places")
check(handsPlacesLine(count: 9, app: "Notes") == "I found 9 places to type in the Notes window. Click the one you want, then ask again. Nothing was typed.", "nine is counted")
check(handsPlacesLine(count: 10, app: "Notes") == "I found more than 9 places to type in the Notes window. Click the one you want, then ask again. Nothing was typed.", "past nine she says more than 9")

// v6.8.8.9 session 5 (H1): the readiness codes a typing refusal carries, and the failure code that carries them (the same lists as scripts/tai-native/hands-acts.test.mjs).
check(handsReadyCodes == ["no-focused-field", "not-a-text-field", "no-insertion", "no-window", "no-document", "dialog", "sensitive-field", "no-place", "places-many", "walk-out-of-time", "cursor-not-placed"], "the readiness codes are the agreed eleven, in order")
check(Set(handsReadyCodes).count == handsReadyCodes.count, "no readiness code is listed twice")
check(HandsFailure.notReadyForText.rawValue == "NOT_READY_FOR_TEXT" && HandsFailure(rawValue: "NOT_READY_FOR_TEXT") == .notReadyForText, "NOT_READY_FOR_TEXT is a failure code")
check(HandsFailure(rawValue: "CONTROL_AMBIGUOUS") == .controlAmbiguous && HandsFailure(rawValue: "made-up") == nil, "the older codes are still there and an unknown one is not a code")

print(failures.isEmpty ? "OK" : failures.joined(separator: "\n"))
