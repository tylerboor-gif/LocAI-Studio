// LocAI v6.8.8.10 session 2 (Gate A) — module "desktopBridge" in LocAI Senses.app: what "this" is on his Mac, read only.
//
//   finderSelection {} → {running, items: [{path, name}], total, truncated}
//       The front Finder window's selection: POSIX paths and display names only (never a file's contents), at most
//       DESKTOP_FINDER_MAX_ITEMS. Finder not running, or nothing selected: an empty list.
//   browserTab {neverTouch, pausedSeeds} → {browser, bundleId, url, title} | {browser: null, reason}
//       The active tab of the front supported browser (Google Chrome or Safari, the first of them in the WindowServer's
//       front-to-back order of windows, read now). Only an http(s) address and the tab's title: never the page, never its
//       cookies. An app on his never-touch list is refused by name; a private or incognito window is never read.
//   clipboard {} → {text, chars, truncated, kind: "text" | "url"} | {empty: true}
//       The general pasteboard's plain text (or URL), only when a turn asks: never polled, never read at start. At most
//       DESKTOP_CLIPBOARD_MAX_CHARS. Text that looks like a card number, a one-time code or a secret is refused here,
//       SENSITIVE_CLIPBOARD, before anything leaves LocAI Senses; macOS's "always deny" is CLIPBOARD_DENIED.
//
// Each script runs as its own child osascript (Shared/AppleScriptRunner.swift runOsaScript), ended at
// DESKTOP_SCRIPT_DEADLINE_MS; nothing from a caller ever enters a script. macOS asks Ty once per app (Finder, Chrome,
// Safari) the first time (Info.plist's NSAppleEventsUsageDescription). Who may read, and when, is the launcher's consent
// ledger (desktop-finder, desktop-browser, desktop-clipboard: off until he turns each on).
// VERIFY on the owner's Mac: Safari's private window is told apart by its window's Accessibility title ("Private" in it) or
// its toolbar's description; when Accessibility cannot read the front window, Safari is not read (fail closed).
import AppKit
import ApplicationServices
import Foundation

final class DesktopBridgeModule: BrokerModule {
    let id = "desktopBridge"
    let version = "1"
    private var running: OsaRun?

    func manifest() -> [String: Any] {
        ["id": id, "version": version, "operations": ["finderSelection", "browserTab", "clipboard"], "readiness": "ready", "readinessReason": "",
         "permission": ["automation": "asked-on-first-use, once per app (Finder, Google Chrome, Safari)", "clipboard": "macOS may ask once"],
         "osGating": ["minimum": "26.0"], "writes": "none"]
    }
    func shutdown() { running?.end("stopped", graceMs: 500); running = nil }

    func invoke(_ call: BrokerCall) {
        switch call.op {
        case "finderSelection": finder(call)
        case "browserTab": browserTab(call)
        case "clipboard": clipboard(call)
        default: call.fail("unsupported", "desktopBridge has no operation \(call.op).", .invalid)
        }
    }

    /// One script, bounded; the one before it, if still running, is ended first. Main queue.
    private func run(_ call: BrokerCall, _ source: String, _ done: @escaping (OsaOutcome) -> Void) {
        running?.end("stopped", graceMs: 500)
        var mine: OsaRun?
        mine = runOsaScript(source, deadlineMs: DESKTOP_SCRIPT_DEADLINE_MS, graceMs: 500) { [weak self] o in
            if let self, let m = mine, self.running === m { self.running = nil }
            done(o)
        }
        running = mine
        call.onCancel = { mine?.end("stopped", graceMs: 500) }
    }
    private func failed(_ call: BrokerCall, _ o: OsaOutcome, _ app: String) {
        if o.automationRefused { call.fail("AUTOMATION_DENIED", "macOS has not let LocAI Senses read \(app). Allow it in System Settings › Privacy & Security › Automation.", .denied); return }
        if o.timedOut || o.eventTimedOut { call.fail("TIMEOUT", "\(app) did not answer in time.", .deadline); return }
        if o.stopped { call.fail("STOPPED", "The read was stopped.", .cancelled); return }
        call.fail("READ_FAILED", "\(app) could not be read\(o.errorNumber.map { " (\($0))" } ?? "").", .error)
    }

    // ── Finder ──
    static let finderScript = """
    if application id "com.apple.finder" is not running then return "not-running"
    tell application id "com.apple.finder"
      with timeout of 4 seconds
        set sel to selection
        set total to count of sel
        set out to {"count:" & total}
        set n to 0
        repeat with x in sel
          set n to n + 1
          if n > \(DESKTOP_FINDER_MAX_ITEMS) then exit repeat
          try
            set end of out to (POSIX path of (x as alias)) & tab & (name of x)
          end try
        end repeat
        set AppleScript's text item delimiters to linefeed
        return out as text
      end timeout
    end tell
    """
    private func finder(_ call: BrokerCall) {
        run(call, DesktopBridgeModule.finderScript) { [weak self] o in
            guard let self else { return }
            if o.failure != nil || o.errorNumber != nil || o.timedOut || o.stopped { self.failed(call, o, "Finder"); return }
            if o.text == "not-running" { call.finish(["running": false, "items": [] as [Any], "total": 0, "truncated": false]); return }
            let lines = o.text.components(separatedBy: "\n")
            let total = Int(lines.first?.replacingOccurrences(of: "count:", with: "") ?? "") ?? 0
            let items: [[String: Any]] = lines.dropFirst().prefix(DESKTOP_FINDER_MAX_ITEMS).compactMap { line in
                let parts = line.components(separatedBy: "\t")
                guard parts.count >= 2, parts[0].hasPrefix("/") else { return nil }
                return ["path": String(parts[0].prefix(1024)), "name": desktopLine(parts[1])]
            }
            call.finish(["running": true, "items": items, "total": total, "truncated": total > items.count])
        }
    }

    // ── the browser ──
    static func tabScript(_ bundleId: String) -> String {
        if bundleId == "com.google.Chrome" {
            return """
            tell application id "com.google.Chrome"
              with timeout of 4 seconds
                if (count of windows) is 0 then return "no-window"
                set w to front window
                if mode of w is "incognito" then return "private"
                set t to active tab of w
                return "ok" & linefeed & (URL of t) & linefeed & (title of t)
              end timeout
            end tell
            """
        }
        return """
        tell application id "com.apple.Safari"
          with timeout of 4 seconds
            if (count of windows) is 0 then return "no-window"
            set t to current tab of front window
            return "ok" & linefeed & (URL of t) & linefeed & (name of t)
          end timeout
        end tell
        """
    }
    /// The front supported browser now: the first window, front to back, whose owner is Chrome or Safari.
    private func frontBrowser() -> HandsAppTarget? {
        for w in handsLiveWindows() {
            guard let app = handsLiveApp(w.pid) else { continue }
            if DESKTOP_BROWSERS[app.target.bundleId] != nil { return app.target }
        }
        return nil
    }
    /// VERIFY (Safari): whether Safari's front window is a private one, by its Accessibility title or its toolbar's
    /// descriptions. Nil when Accessibility cannot read it (then Safari is not read).
    private func safariPrivate(_ pid: pid_t) -> Bool? {
        let app = AXUIElementCreateApplication(pid)
        AXUIElementSetMessagingTimeout(app, 1.0)
        var w: CFTypeRef?
        guard AXUIElementCopyAttributeValue(app, kAXFocusedWindowAttribute as CFString, &w) == .success || AXUIElementCopyAttributeValue(app, kAXMainWindowAttribute as CFString, &w) == .success,
              let win = w, CFGetTypeID(win) == AXUIElementGetTypeID() else { return nil }
        let window = unsafeBitCast(win, to: AXUIElement.self)
        func text(_ e: AXUIElement, _ attr: String) -> String { var v: CFTypeRef?; return AXUIElementCopyAttributeValue(e, attr as CFString, &v) == .success ? (v as? String ?? "") : "" }
        if text(window, kAXTitleAttribute).range(of: "private", options: .caseInsensitive) != nil { return true }
        var kids: CFTypeRef?
        if AXUIElementCopyAttributeValue(window, kAXChildrenAttribute as CFString, &kids) == .success, let list = kids as? [AXUIElement] {
            for k in list.prefix(40) {
                let d = text(k, kAXDescriptionAttribute) + " " + text(k, kAXTitleAttribute)
                if d.range(of: "private browsing", options: .caseInsensitive) != nil { return true }
            }
        }
        return false
    }
    private func browserTab(_ call: BrokerCall) {
        let added = handsStrings(call.args["neverTouch"]), paused = handsStrings(call.args["pausedSeeds"])
        DispatchQueue.global(qos: .userInitiated).async {
            let target = self.frontBrowser()
            let privateSafari = target.map { $0.bundleId == "com.apple.Safari" ? self.safariPrivate($0.pid) : false } ?? false
            DispatchQueue.main.async {
                guard let target else { call.finish(["browser": NSNull(), "reason": "no-browser"]); return }
                let name = DESKTOP_BROWSERS[target.bundleId] ?? target.name
                if handsNeverTouch(bundleId: target.bundleId, added: added, pausedSeeds: paused) { call.fail("NEVER_TOUCH", "\(name) is on your never-touch list, so TIA does not read it.", .refused); return }
                if privateSafari != false { call.finish(["browser": name, "bundleId": target.bundleId, "private": true, "reason": privateSafari == nil ? "window-unreadable" : "private"]); return }
                self.run(call, DesktopBridgeModule.tabScript(target.bundleId)) { [weak self] o in
                    guard let self else { return }
                    if o.failure != nil || o.errorNumber != nil || o.timedOut || o.stopped { self.failed(call, o, name); return }
                    let lines = o.text.components(separatedBy: "\n")
                    if lines.first == "private" { call.finish(["browser": name, "bundleId": target.bundleId, "private": true, "reason": "private"]); return }
                    if lines.first != "ok" { call.finish(["browser": name, "bundleId": target.bundleId, "reason": "no-window"]); return }
                    let url = lines.count > 1 ? desktopWebUrl(lines[1]) : nil
                    let title = lines.count > 2 ? desktopLine(lines[2...].joined(separator: " ")) : ""
                    guard let url else { call.finish(["browser": name, "bundleId": target.bundleId, "reason": "not-a-web-page"]); return }
                    call.finish(["browser": name, "bundleId": target.bundleId, "url": url, "title": title])
                }
            }
        }
    }

    // ── the clipboard: read only now, never polled ──
    private func clipboard(_ call: BrokerCall) {
        if desktopPasteboardDenied() == true { call.fail("CLIPBOARD_DENIED", "macOS is set never to let LocAI Senses read the clipboard.", .denied); return }
        let pb = NSPasteboard.general
        var kind = "text"
        var text = pb.string(forType: .string)
        if text == nil, let u = pb.string(forType: .URL) { text = u; kind = "url" }
        guard let raw = text, !raw.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { call.finish(["empty": true]); return }
        // Checked whole, before the cut, so a secret past the cut is refused too.
        if let why = desktopClipboardRefusal(raw) { call.fail("SENSITIVE_CLIPBOARD", "The clipboard holds what looks like \(why == "secret" ? "a password or a key" : why == "card-number" ? "a card number" : "a one-time code"), so TIA does not read it.", .guardrail, details: ["why": why]); return }
        let cut = String(raw.prefix(DESKTOP_CLIPBOARD_MAX_CHARS))
        call.finish(["text": cut, "chars": raw.count, "truncated": raw.count > cut.count, "kind": kind])
    }
}
