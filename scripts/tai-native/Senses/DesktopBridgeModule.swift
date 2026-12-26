// LocAI v6.8.8.10 session 2 (Gate A) — module "desktopBridge" in LocAI Senses.app: what "this" is on his Mac, read only.
//
//   finderSelection {} → {running, items: [{path, name}], total, truncated}
//       The front Finder window's selection: POSIX paths and display names only (never a file's contents), at most
//       DESKTOP_FINDER_MAX_ITEMS. Finder not running, or nothing selected: an empty list.
//   browserTab {neverTouch, pausedSeeds, ownPort?} → {browser, bundleId, url, title} | {browser: null, reason}
//       The active tab of the front supported browser (Google Chrome or Safari, the first of them in the WindowServer's
//       front-to-back order of windows, read now). Only an http(s) address and the tab's title: never the page, never its
//       cookies. An app on his never-touch list is refused by name; a private or incognito window is never read. LocAI's own page
//       (on this Mac's loopback address) is never the answer (v6.8.8.13 s1, A2). v6.9 S1 (A2): when Chrome's front window shows no
//       page he could mean (LocAI's own, a minimized or a utility window, a page that is not on the web), its other windows and
//       tabs are looked through, and the answer says where its page was: {…, url, title, reason: "next-window" | "other-tab" |
//       "minimized-window", others, behindLocAI?}. With none: {browser, bundleId, reason: "locai-tab" | "not-a-web-page"}.
//   clipboard {} → {text, chars, truncated, kind: "text" | "url"} | {empty: true}
//       The general pasteboard's plain text (or URL), only when a turn asks: never polled, never read at start. At most
//       DESKTOP_CLIPBOARD_MAX_CHARS. Text that looks like a card number, a one-time code or a secret is refused here,
//       SENSITIVE_CLIPBOARD, before anything leaves LocAI Senses; macOS's "always deny" is CLIPBOARD_DENIED.
//
//   finderSelection {firstGrant: true} and browserTab {firstGrant: true, browser: <bundle id>} → {app, bundleId, automation}
//       His "Test permission" (v6.8.8.11 s2, Gate C): asks that app only how many windows it has, so macOS asks its question in
//       Settings and not in the middle of a conversation. It reads no selection, no tab and no title. `automation`: "answered",
//       or "not-running" (nothing was asked; an app is never opened for this).
//
// Each script runs as its own child osascript (Shared/AppleScriptRunner.swift runOsaScript), ended at its budget's deadline
// (DesktopBridgeRules.swift desktopReadBudget: 5 s, or 30 s for an app that has not answered this build yet, because macOS may be
// asking him); nothing from a caller ever enters a script. macOS asks Ty once per app (Finder, Chrome, Safari) the first time
// (Info.plist's NSAppleEventsUsageDescription). Which apps have answered is kept per build, in LocAI Senses' own folder. Who may read, and when, is the launcher's consent
// ledger (desktop-finder, desktop-browser, desktop-clipboard: off until he turns each on).
// VERIFY on the owner's Mac: Safari's private window is told apart by its window's Accessibility title ("Private" in it) or
// its toolbar's description; when Accessibility cannot read the front window, Safari is not read (fail closed).
import AppKit
import ApplicationServices
import Foundation

final class DesktopBridgeModule: BrokerModule {
    let id = "desktopBridge"
    let version = "1"
    /// One script per app: a read of Safari never ends one of Finder whose question is still on his screen.
    private var running: [String: OsaRun] = [:]
    /// Which apps have answered this build (v6.8.8.11 s2, Gate C; AutomationGrants.swift since v6.8.8.13).
    private let grants = AutomationGrants(file: "desktop-automation.json", apps: Set(DESKTOP_BROWSERS.keys).union([DESKTOP_FINDER_ID]))

    func manifest() -> [String: Any] {
        ["id": id, "version": version, "operations": ["finderSelection", "browserTab", "clipboard"], "readiness": "ready", "readinessReason": "",
         "permission": ["automation": "asked-on-first-use, once per app (Finder, Google Chrome, Safari)", "clipboard": "macOS may ask once"],
         "osGating": ["minimum": "26.0"], "writes": "none"]
    }
    func shutdown() { for r in running.values { r.end("stopped", graceMs: 500) }; running = [:] }

    func invoke(_ call: BrokerCall) {
        switch call.op {
        case "finderSelection": finder(call)
        case "browserTab": browserTab(call)
        case "clipboard": clipboard(call)
        default: call.fail("unsupported", "desktopBridge has no operation \(call.op).", .invalid)
        }
    }

    private func wantsTest(_ call: BrokerCall) -> Bool { call.args["firstGrant"] as? Bool == true }
    /// One script to one app, bounded by that app's budget; the one before it to the same app, if still running, is ended
    /// first. `asked`: whether this answer came from the app itself. `done` is told whether the budget was the first-grant one.
    /// Main queue.
    private func run(_ call: BrokerCall, app: String, _ source: (Int) -> String, asked: @escaping (OsaOutcome) -> Bool = { _ in true }, _ done: @escaping (OsaOutcome, Bool) -> Void) {
        let budget = desktopReadBudget(app, confirmed: grants.confirmed, firstGrant: wantsTest(call))
        running[app]?.end("stopped", graceMs: 500)
        var mine: OsaRun?
        mine = runOsaScript(source(budget.eventSeconds), deadlineMs: budget.deadlineMs, graceMs: 500) { [weak self] o in
            if let self {
                if let m = mine, self.running[app] === m { self.running[app] = nil }
                self.grants.note(app, o, asked: asked(o))
            }
            done(o, budget.first)
        }
        running[app] = mine
        call.onCancel = { mine?.end("stopped", graceMs: 500) }
    }
    private func failed(_ call: BrokerCall, _ o: OsaOutcome, _ app: String, first: Bool) {
        if o.automationRefused { call.fail("AUTOMATION_DENIED", "macOS has not let LocAI Senses read \(app). Allow it in System Settings › Privacy & Security › Automation.", .denied); return }
        // Nobody answered macOS's question (or the app itself is slow on its first ask): said as what he can do about it.
        if first && (o.timedOut || o.eventTimedOut) { call.fail("AUTOMATION_PENDING", "macOS may be asking whether LocAI Senses may control \(app). Choose Allow there, then ask again, or press Test permission in Abilities › Permissions & Sources.", .denied); return }
        if o.timedOut || o.eventTimedOut { call.fail("TIMEOUT", "\(app) did not answer in time.", .deadline); return }
        if o.stopped { call.fail("STOPPED", "The read was stopped.", .cancelled); return }
        call.fail("READ_FAILED", "\(app) could not be read\(o.errorNumber.map { " (\($0))" } ?? "").", .error)
    }

    // ── Test permission ──
    /// How many windows the app has: enough for macOS to ask its question, and nothing of his is read.
    static func testScript(_ bundleId: String, seconds: Int) -> String {
        let count = "\n  with timeout of \(seconds) seconds\n    return \"windows:\" & (count of windows)\n  end timeout\nend tell"
        switch bundleId {
        case "com.google.Chrome": return "tell application id \"com.google.Chrome\"" + count
        case "com.apple.Safari": return "tell application id \"com.apple.Safari\"" + count
        default: return "tell application id \"com.apple.finder\"" + count
        }
    }
    private func test(_ call: BrokerCall, bundleId: String, name: String) {
        // `tell` would open an app that is not running: it is said, never opened. Read from the process table now
        // (handsRunningApps): macOS's own list of running apps goes stale in a process with no run loop, as this one is.
        DispatchQueue.global(qos: .userInitiated).async {
            let open = handsRunningApps().contains { $0.target.bundleId == bundleId }
            DispatchQueue.main.async {
                guard !call.finished else { return }
                guard open else { call.finish(["app": name, "bundleId": bundleId, "automation": "not-running"]); return }
                self.run(call, app: bundleId, { DesktopBridgeModule.testScript(bundleId, seconds: $0) }) { [weak self] o, first in
                    guard let self else { return }
                    if o.failure != nil || o.timedOut || o.stopped || o.automationRefused || o.eventTimedOut { self.failed(call, o, name, first: first); return }
                    // -600: it was closed in between, so it was not asked. Any other error is the app's own answer: macOS let the question through.
                    call.finish(["app": name, "bundleId": bundleId, "automation": o.errorNumber == -600 ? "not-running" : "answered"])
                }
            }
        }
    }

    // ── Finder ──
    static func finderScript(seconds: Int) -> String { """
    if application id "com.apple.finder" is not running then return "not-running"
    tell application id "com.apple.finder"
      with timeout of \(seconds) seconds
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
    """ }
    private func finder(_ call: BrokerCall) {
        if wantsTest(call) { test(call, bundleId: DESKTOP_FINDER_ID, name: "Finder"); return }
        // "not-running" is this script's own look, before Finder is asked anything: it says nothing about the permission.
        run(call, app: DESKTOP_FINDER_ID, { DesktopBridgeModule.finderScript(seconds: $0) }, asked: { $0.text != "not-running" }) { [weak self] o, first in
            guard let self else { return }
            if o.failure != nil || o.errorNumber != nil || o.timedOut || o.stopped { self.failed(call, o, "Finder", first: first); return }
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
    static func tabScript(_ bundleId: String, seconds: Int) -> String {
        if bundleId == "com.google.Chrome" {
            return """
            tell application id "com.google.Chrome"
              with timeout of \(seconds) seconds
                if (count of windows) is 0 then return "no-window"
                repeat with k from 1 to (count of windows)
                  if k > \(DESKTOP_WINDOWS_MAX) then exit repeat
                  set isMinimized to false
                  try
                    set isMinimized to minimized of window k
                  end try
                  if isMinimized is not true then
                    set w to window k
                    if mode of w is "incognito" then return "private"
                    try
                      set t to active tab of w
                      return "ok" & linefeed & (URL of t) & linefeed & (title of t)
                    end try
                    return "no-page"
                  end if
                end repeat
                return "no-page"
              end timeout
            end tell
            """
        }
        return """
        tell application id "com.apple.Safari"
          with timeout of \(seconds) seconds
            if (count of windows) is 0 then return "no-window"
            set t to current tab of front window
            return "ok" & linefeed & (URL of t) & linefeed & (name of t)
          end timeout
        end tell
        """
    }
    /// Chrome's windows front to back, incognito ones left out (looked at before any address is), and in each the active tab and
    /// the ones beside it; of a minimized window, its active tab only. Asked only when the window in front shows no page he
    /// could mean. One tab a line, as desktopFindPage reads it (`character id 9`: in Chrome's own words `tab` is a browser tab).
    /// A window that has no tabs is passed over.
    static func windowsScript(seconds: Int) -> String { """
    tell application id "com.google.Chrome"
      with timeout of \(seconds) seconds
        set out to {}
        set sep to (character id 9)
        repeat with k from 1 to (count of windows)
          if k > \(DESKTOP_WINDOWS_MAX) then exit repeat
          try
            set w to window k
            if mode of w is not "incognito" then
              set isMinimized to false
              try
                set isMinimized to minimized of w
              end try
              if isMinimized is true then
                set t to active tab of w
                set end of out to ("" & k) & sep & "1" & sep & "0" & sep & (URL of t) & sep & (title of t)
              else
                set activeAt to active tab index of w
                set pageAddresses to URL of tabs of w
                set pageTitles to title of tabs of w
                repeat with i from 1 to (count of pageAddresses)
                  set stepsAway to i - activeAt
                  if stepsAway >= -\(DESKTOP_TABS_EACH_SIDE) and stepsAway <= \(DESKTOP_TABS_EACH_SIDE) then
                    set end of out to ("" & k) & sep & "0" & sep & stepsAway & sep & (item i of pageAddresses) & sep & (item i of pageTitles)
                  end if
                end repeat
              end if
            end if
          end try
        end repeat
        set AppleScript's text item delimiters to linefeed
        return out as text
      end timeout
    end tell
    """ }
    /// The window in front shows no page he could mean. `own`: it shows LocAI's own page (he is talking to her in it). The nearest
    /// real page of Chrome's other windows and tabs is the answer, with where it was found; with none, why there is none. Safari
    /// cannot say which of its other windows are private, so none of them is read.
    private func pageElsewhere(_ call: BrokerCall, _ bundleId: String, _ name: String, port: String, own: Bool) {
        let none: [String: Any] = ["browser": name, "bundleId": bundleId, "reason": own ? DESKTOP_OWN_TAB_REASON : "not-a-web-page"]
        guard bundleId == "com.google.Chrome" else { call.finish(none); return }
        run(call, app: bundleId, { DesktopBridgeModule.windowsScript(seconds: $0) }) { [weak self] o, first in
            guard let self else { return }
            if o.failure != nil || o.errorNumber != nil || o.timedOut || o.stopped {
                // The window in front was read and holds no web page: that stays true when the others cannot be looked through.
                if own || o.automationRefused || o.stopped { self.failed(call, o, name, first: first) } else { call.finish(none) }
                return
            }
            guard let page = desktopFindPage(o.text, port: port) else { call.finish(none); return }
            var found: [String: Any] = ["browser": name, "bundleId": bundleId, "url": page.url, "title": page.title, "reason": page.reason, "others": page.others]
            if own { found["behindLocAI"] = true }
            call.finish(found)
        }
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
        let port = String((call.args["ownPort"] as? String ?? "").prefix(5))   // A2: the port LocAI is open at
        if wantsTest(call) {
            guard let id = call.args["browser"] as? String, let name = DESKTOP_BROWSERS[id] else { call.fail("invalid", "browser must be Google Chrome or Safari.", .invalid); return }
            if handsNeverTouch(bundleId: id, added: added, pausedSeeds: paused) { call.fail("NEVER_TOUCH", "\(name) is on your never-touch list, so TIA does not read it.", .refused); return }
            test(call, bundleId: id, name: name); return
        }
        DispatchQueue.global(qos: .userInitiated).async {
            let target = self.frontBrowser()
            let privateSafari = target.map { $0.bundleId == "com.apple.Safari" ? self.safariPrivate($0.pid) : false } ?? false
            DispatchQueue.main.async {
                guard !call.finished else { return }   // he stopped it while the windows were looked at: no script starts for nobody
                guard let target else { call.finish(["browser": NSNull(), "reason": "no-browser"]); return }
                let name = DESKTOP_BROWSERS[target.bundleId] ?? target.name
                if handsNeverTouch(bundleId: target.bundleId, added: added, pausedSeeds: paused) { call.fail("NEVER_TOUCH", "\(name) is on your never-touch list, so TIA does not read it.", .refused); return }
                if privateSafari != false { call.finish(["browser": name, "bundleId": target.bundleId, "private": true, "reason": privateSafari == nil ? "window-unreadable" : "private"]); return }
                self.run(call, app: target.bundleId, { DesktopBridgeModule.tabScript(target.bundleId, seconds: $0) }) { [weak self] o, first in
                    guard let self else { return }
                    if o.failure != nil || o.errorNumber != nil || o.timedOut || o.stopped { self.failed(call, o, name, first: first); return }
                    let lines = o.text.components(separatedBy: "\n")
                    if lines.first == "private" { call.finish(["browser": name, "bundleId": target.bundleId, "private": true, "reason": "private"]); return }
                    if lines.first == "no-page" { self.pageElsewhere(call, target.bundleId, name, port: port, own: false); return }
                    if lines.first != "ok" { call.finish(["browser": name, "bundleId": target.bundleId, "reason": "no-window"]); return }
                    let url = lines.count > 1 ? desktopWebUrl(lines[1]) : nil
                    guard let url, !desktopIsOwnTab(url, port: port) else { self.pageElsewhere(call, target.bundleId, name, port: port, own: url != nil); return }
                    let title = lines.count > 2 ? desktopLine(lines[2...].joined(separator: " ")) : ""
                    let tab: [String: Any] = ["browser": name, "bundleId": target.bundleId, "url": url, "title": title]
                    guard target.bundleId == "com.apple.Safari" else { call.finish(tab); return }
                    // Safari's script cannot ask whether its window is private, and it may have waited half a minute on macOS's question:
                    // the window in front is looked at again, and what was read is dropped unless it is plainly not a private one.
                    DispatchQueue.global(qos: .userInitiated).async {
                        let nowPrivate = self.safariPrivate(target.pid)
                        DispatchQueue.main.async {
                            guard !call.finished else { return }
                            if nowPrivate == false { call.finish(tab); return }
                            call.finish(["browser": name, "bundleId": target.bundleId, "private": true, "reason": nowPrivate == nil ? "window-unreadable" : "private"])
                        }
                    }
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
