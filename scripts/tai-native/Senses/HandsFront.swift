// LocAI v6.8.8.8 session 9 (Gates H1 and H2) — her hands in the app he means: the window in front (or the front window of a
// running app he names), read by Accessibility, and text typed at its insertion point by Accessibility's own insertion.
//
// Safety, in every path here (proven in tests, not stated): Accessibility only, never a made-up key press, mouse move or
// click, and no coordinate fallback; a secure field, or one whose names make it sensitive (HandsRules.swift
// handsSensitiveIdentity), is never read, focused or typed into, and a window holding one is not typed in; an app on his
// never-touch list (handsNeverTouch: the seeds and his own, by bundle id) is neither read nor touched; nothing is kept: the
// text read is handed to the page for this turn, and no pixels are kept.
import AppKit
import ApplicationServices
import Foundation
import ImageIO

/// The app she reads or types in.
struct HandsAppTarget { let pid: pid_t; let bundleId: String; let name: String }

/// H1.1, H2.1: the app in front, or the running app he named (its own name, then a name that holds his word). Nil when
/// none, or the name is LocAI's own app.
@MainActor func handsAppTarget(named raw: String?) -> HandsAppTarget? {
    let wanted = (raw ?? "").trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    let mine = ProcessInfo.processInfo.processIdentifier
    let pick: NSRunningApplication?
    if wanted.isEmpty { pick = NSWorkspace.shared.frontmostApplication }
    else {
        let apps = NSWorkspace.shared.runningApplications.filter { $0.activationPolicy == .regular }
        pick = apps.first { ($0.localizedName ?? "").lowercased() == wanted } ?? apps.first { ($0.localizedName ?? "").lowercased().contains(wanted) }
    }
    guard let app = pick, app.processIdentifier != mine, let bundle = app.bundleIdentifier else { return nil }
    return HandsAppTarget(pid: app.processIdentifier, bundleId: bundle, name: app.localizedName ?? bundle)
}
/// The app's front window: its focused window, else its main window, else its first.
func handsFrontWindow(_ target: HandsAppTarget) -> AXUIElement? {
    let app = AXUIElementCreateApplication(target.pid)
    AXUIElementSetMessagingTimeout(app, 1.0)
    for name in [kAXFocusedWindowAttribute, kAXMainWindowAttribute] {
        if let w = handsAX(app, name), CFGetTypeID(w) == AXUIElementGetTypeID() { return unsafeBitCast(w, to: AXUIElement.self) }
    }
    return (handsAX(app, kAXWindowsAttribute) as? [AXUIElement])?.first
}
/// What a read of one window found: its visible text (bounded), whether a sensitive field's subtree was left out, and
/// whether the walk stopped at its bound.
struct HandsWindowText { var lines: [String] = []; var chars = 0; var sensitive = false; var truncated = false; var visited = 0 }
let handsTextRoles: Set<String> = ["AXStaticText", "AXTextArea", "AXTextField", "AXHeading", "AXLink", "AXCell", "AXMenuButton", "AXButton"]
/// H1.2: walk one window's Accessibility tree for its visible text (an element outside the window's frame is not visible).
/// A sensitive field's whole subtree is left out (the same rule as HandsModule's walk). At most 1,500 elements, depth 24,
/// 1.5 s; the text is cut at handsReadMaxChars.
func handsWindowText(_ window: AXUIElement) -> HandsWindowText {
    var out = HandsWindowText(), last = ""
    let frame = handsRect(window), started = brokerNowMs()
    func walk(_ e: AXUIElement, _ depth: Int) {
        guard depth < 24, out.visited < 1_500, brokerNowMs() - started < 1_500 else { out.truncated = true; return }
        out.visited += 1
        let role = handsText(e, kAXRoleAttribute), subrole = handsText(e, kAXSubroleAttribute)
        let identity = handsLabel(e) + " " + handsText(e, kAXDescriptionAttribute) + " " + handsText(e, "AXPlaceholderValue") + " " + subrole
        if subrole == "AXSecureTextField" || handsSensitiveIdentity(identity) { out.sensitive = true; return }
        if let r = handsRect(e), let f = frame, r.width > 0, r.height > 0, !f.intersects(r) { return }
        if handsTextRoles.contains(role) {
            let value = (handsAX(e, kAXValueAttribute) as? String) ?? ""
            let text = !value.isEmpty ? value : role == "AXStaticText" ? "" : handsLabel(e)
            let one = text.trimmingCharacters(in: .whitespacesAndNewlines)
            if !one.isEmpty && one != last && out.chars < handsReadMaxChars {
                let room = handsReadMaxChars - out.chars, piece = String(one.prefix(room))
                out.lines.append(piece); out.chars += piece.count + 1; last = one
                if piece.count < one.count { out.truncated = true }
            }
        }
        for child in (handsAX(e, kAXChildrenAttribute) as? [AXUIElement] ?? []).prefix(500) { walk(child, depth + 1) }
    }
    walk(window, 0)
    return out
}
/// Chrome builds a page's tree only when a client asks (as HandsModule.readTree): ask, and wait for its web area (1 s).
func handsAskForTree(_ target: HandsAppTarget, _ window: AXUIElement) async {
    guard target.bundleId == handsChromeBundle else { return }
    _ = AXUIElementSetAttributeValue(AXUIElementCreateApplication(target.pid), "AXManualAccessibility" as CFString, kCFBooleanTrue)
    let started = brokerNowMs()
    func hasWebArea(_ e: AXUIElement, _ depth: Int) -> Bool {
        if depth > 12 { return false }
        if handsText(e, kAXRoleAttribute) == "AXWebArea" { return true }
        return (handsAX(e, kAXChildrenAttribute) as? [AXUIElement] ?? []).prefix(60).contains { hasWebArea($0, depth + 1) }
    }
    while !hasWebArea(window, 0), brokerNowMs() - started < 1_000 { try? await Task.sleep(nanoseconds: 100_000_000) }
}

/// H2.2: the focused text area or text field of the app, when it is one she may type in: not secure, not sensitive by its
/// names, and offering Accessibility's own insertion at the selection (kAXSelectedTextAttribute settable). Else why not.
func handsTypingField(_ target: HandsAppTarget) -> (field: AXUIElement?, role: String, why: String?) {
    let app = AXUIElementCreateApplication(target.pid)
    guard let f = handsAX(app, kAXFocusedUIElementAttribute), CFGetTypeID(f) == AXUIElementGetTypeID() else { return (nil, "", "no-focused-field") }
    let field = unsafeBitCast(f, to: AXUIElement.self)
    let role = handsText(field, kAXRoleAttribute), subrole = handsText(field, kAXSubroleAttribute)
    if subrole == "AXSecureTextField" || handsSensitiveIdentity(handsLabel(field) + " " + handsText(field, kAXDescriptionAttribute) + " " + handsText(field, "AXPlaceholderValue") + " " + subrole) { return (nil, role, "sensitive-field") }
    guard role == "AXTextArea" || role == "AXTextField" else { return (nil, role, "not-a-text-field") }
    var settable = DarwinBoolean(false)
    guard AXUIElementIsAttributeSettable(field, kAXSelectedTextAttribute as CFString, &settable) == .success, settable.boolValue else { return (nil, role, "no-insertion") }
    return (field, role, nil)
}
/// H2.2: insert `text` at the field's insertion point by Accessibility's own insertion (kAXSelectedTextAttribute), never
/// replacing what is there: a selection is first collapsed to its end. Then the field is read back: `readBack` only when
/// its value now holds the text. One Accessibility write; no key or mouse event.
func handsInsert(_ field: AXUIElement, _ text: String) -> (code: AXError, readBack: Bool) {
    let before = (handsAX(field, kAXValueAttribute) as? String) ?? ""
    if let r = handsAX(field, kAXSelectedTextRangeAttribute), CFGetTypeID(r) == AXValueGetTypeID() {
        var range = CFRange(location: 0, length: 0)
        if AXValueGetValue(unsafeBitCast(r, to: AXValue.self), .cfRange, &range), range.length > 0 {
            var end = CFRange(location: range.location + range.length, length: 0)
            if let v = AXValueCreate(.cfRange, &end) { _ = AXUIElementSetAttributeValue(field, kAXSelectedTextRangeAttribute as CFString, v) }
        }
    }
    let code = AXUIElementSetAttributeValue(field, kAXSelectedTextAttribute as CFString, text as CFString)
    let after = (handsAX(field, kAXValueAttribute) as? String) ?? ""
    return (code, code == .success && after.contains(text) && after.count >= before.count + text.count)
}

/// H1: hands.readFront {app?, neverTouch: [bundle ids]} → {app, bundleId, chars, text, truncated, sensitiveOmitted,
/// pictureRead, pictureWhy}. The picture (on-device text reading of the window's pixels, never kept) is read only when the
/// tree gave little text, no sensitive field was found and macOS allows Screen Recording; otherwise `pictureWhy` says why.
@MainActor func handsReadFront(_ call: BrokerCall) async {
    guard AXIsProcessTrusted() else { call.fail("accessibility", "macOS has not allowed LocAI Senses Accessibility: System Settings › Privacy & Security › Accessibility › LocAI Senses.", .denied); return }
    let added = ((call.args["neverTouch"] as? [Any]) ?? []).compactMap { $0 as? String }.prefix(100).map { String($0.prefix(200)) }
    guard let target = handsAppTarget(named: (call.args["app"] as? String).map { String($0.prefix(80)) }) else { call.fail("no-app", "No app by that name is running, or none is in front.", .refused); return }
    if handsNeverTouch(bundleId: target.bundleId, added: Array(added)) { call.fail("never-touch", "\(target.name) is on your never-touch list, so she does not read it.", .refused); return }
    guard let window = handsFrontWindow(target) else { call.fail("no-window", "\(target.name) has no window open.", .refused); return }
    await handsAskForTree(target, window)
    var read = handsWindowText(window)
    var pictureRead = false, pictureWhy = read.chars >= 200 ? "not-needed" : read.sensitive ? "sensitive" : screenPermission() == "granted" ? "" : "screen-recording"
    if pictureWhy.isEmpty {
        var wid: CGWindowID = 0
        if _AXUIElementGetWindow(window, &wid) == .success, let shot = try? await screenCapture(target: "window-\(wid)"),
           let encoded = encodeLookJPEG(shot.image), let source = CGImageSourceCreateWithData(encoded.data as CFData, nil),
           let bounded = CGImageSourceCreateImageAtIndex(source, 0, nil), let seen = try? await Task.detached(operation: { try recognizeScreenText(bounded) }).value {
            for line in seen.lines.prefix(200) where read.chars < handsReadMaxChars {
                let piece = String(line.text.prefix(handsReadMaxChars - read.chars)); read.lines.append(piece); read.chars += piece.count + 1
            }
            pictureRead = true; pictureWhy = "read"
        } else { pictureWhy = "failed" }
    }
    let text = read.lines.joined(separator: "\n")
    call.finish(["app": target.name, "bundleId": target.bundleId, "chars": text.count, "text": text, "truncated": read.truncated, "sensitiveOmitted": read.sensitive,
                 "pictureRead": pictureRead, "pictureWhy": pictureWhy, "pixelsRetained": false, "sourceDataTrusted": false],
                receiptExtra: ["capability": "hands.readFront", "chars": text.count, "sensitiveOmitted": read.sensitive, "pictureRead": pictureRead])
}
