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

print(failures.isEmpty ? "OK" : failures.joined(separator: "\n"))
