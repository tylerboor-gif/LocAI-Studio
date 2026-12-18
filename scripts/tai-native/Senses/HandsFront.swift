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

// ── v6.8.8.8 session 9A (B1): live state, read fresh at each call ───────────────────────────────────────────────────────
// Cause (Ty's 12-13 run: "No app by that name is running, or none is in front." 22 ms after his yes, 15 s after she had
// opened TextEdit herself): session 9 asked NSWorkspace.shared.runningApplications and .frontmostApplication, which macOS
// refreshes only while the main run loop runs; LocAI Senses parks its main thread in dispatchMain() (BrokerCore.swift), so
// both were as they were when LocAI Senses started. Now nothing here reads NSWorkspace's lists: the windows front to back
// come from the WindowServer (CGWindowListCopyWindowInfo), the running apps from the process table, each app's facts from an
// NSRunningApplication made at the call (it asks LaunchServices then), with the app's own bundle as the fallback, and the
// focused app from Accessibility's system-wide element. None of them needs a Cocoa run loop.

/// LocAI's own apps (LocAI Senses, LocAI Voice, LocAI Browser): never the window she reads or types in.
let handsOwnBundlePrefix = "local.locai."
/// The .app bundle a process runs from (the innermost one), from the process table (its executable's path, the first
/// string of KERN_PROCARGS2, as handsProcessArguments reads; his own processes only). Nil for a process outside an app.
func handsProcessBundlePath(_ pid: pid_t) -> String? {
    var mib: [Int32] = [CTL_KERN, KERN_PROCARGS2, pid], size = 0
    guard sysctl(&mib, 3, nil, &size, nil, 0) == 0, size > MemoryLayout<Int32>.size else { return nil }
    var buffer = [UInt8](repeating: 0, count: size)
    guard sysctl(&mib, 3, &buffer, &size, nil, 0) == 0, size > MemoryLayout<Int32>.size else { return nil }
    var end = MemoryLayout<Int32>.size
    while end < size, buffer[end] != 0 { end += 1 }
    let path = String(decoding: buffer[MemoryLayout<Int32>.size..<end], as: UTF8.self)
    guard let r = path.range(of: ".app/Contents/MacOS/", options: .backwards) else { return nil }
    return String(path[..<r.lowerBound]) + ".app"
}
/// How the app was found (the hands-front probe reports it): "launch-services" (an NSRunningApplication made now) or
/// "process-path" (the app's own bundle, from the process table).
struct HandsLiveApp { let target: HandsAppTarget; let foundBy: String }
/// B1: the app with this pid, read now. Only a regular app (one with windows and a Dock icon) is one she reads or types in;
/// nil for a process that is gone, is not an app, or is LocAI Senses itself.
func handsLiveApp(_ pid: pid_t) -> HandsLiveApp? {
    guard pid > 0, pid != ProcessInfo.processInfo.processIdentifier else { return nil }
    if let app = NSRunningApplication(processIdentifier: pid), let bundle = app.bundleIdentifier, !bundle.isEmpty {
        guard app.activationPolicy == .regular else { return nil }
        return HandsLiveApp(target: HandsAppTarget(pid: pid, bundleId: bundle, name: app.localizedName ?? bundle), foundBy: "launch-services")
    }
    guard kill(pid, 0) == 0, let path = handsProcessBundlePath(pid), let bundle = Bundle(path: path), let id = bundle.bundleIdentifier, !id.isEmpty else { return nil }
    let flag = { (key: String) -> Bool in
        let v = bundle.object(forInfoDictionaryKey: key)
        return (v as? Bool) == true || (v as? String).map { ["1", "yes", "true"].contains($0.lowercased()) } == true || (v as? NSNumber)?.boolValue == true
    }
    guard !flag("LSUIElement"), !flag("LSBackgroundOnly") else { return nil }
    let name = (bundle.object(forInfoDictionaryKey: "CFBundleDisplayName") as? String) ?? (bundle.object(forInfoDictionaryKey: "CFBundleName") as? String) ?? URL(fileURLWithPath: path).deletingPathExtension().lastPathComponent
    return HandsLiveApp(target: HandsAppTarget(pid: pid, bundleId: id, name: name), foundBy: "process-path")
}
/// B1: the regular apps running now, from the process table (his own processes whose executable is inside an .app bundle).
func handsRunningApps() -> [HandsLiveApp] {
    var mib: [Int32] = [CTL_KERN, KERN_PROC, KERN_PROC_UID, Int32(bitPattern: getuid())], size = 0
    guard sysctl(&mib, 4, nil, &size, nil, 0) == 0, size > 0 else { return [] }
    let stride = MemoryLayout<kinfo_proc>.stride
    var procs = [kinfo_proc](repeating: kinfo_proc(), count: size / stride + 32)
    size = procs.count * stride
    guard sysctl(&mib, 4, &procs, &size, nil, 0) == 0 else { return [] }
    var out: [HandsLiveApp] = [], seen = Set<pid_t>()
    for proc in procs.prefix(size / stride) {
        let pid = proc.kp_proc.p_pid
        guard pid > 0, seen.insert(pid).inserted, handsProcessBundlePath(pid) != nil, let app = handsLiveApp(pid) else { continue }
        out.append(app)
    }
    return out
}
/// One window as the WindowServer has it now: its id, its owner and its frame.
struct HandsLiveWindow { let id: CGWindowID; let pid: pid_t; let bounds: CGRect }
/// B1, B2: the windows on screen now, front to back: ordinary windows (layer 0), visible, at least 100 by 60 points.
func handsLiveWindows() -> [HandsLiveWindow] {
    guard let info = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] else { return [] }
    return info.compactMap { w -> HandsLiveWindow? in
        guard (w[kCGWindowLayer as String] as? Int) == 0, let pid = w[kCGWindowOwnerPID as String] as? Int, let id = w[kCGWindowNumber as String] as? Int,
              ((w[kCGWindowAlpha as String] as? Double) ?? 1) > 0, let b = w[kCGWindowBounds as String] as? NSDictionary,
              let rect = CGRect(dictionaryRepresentation: b as CFDictionary), rect.width >= 100, rect.height >= 60 else { return nil }
        return HandsLiveWindow(id: CGWindowID(id), pid: pid_t(pid), bounds: rect)
    }
}
/// B1: the app macOS has in front now, by Accessibility's system-wide element. Nil when it cannot say.
func handsFocusedAppPid() -> pid_t? {
    let system = AXUIElementCreateSystemWide()
    AXUIElementSetMessagingTimeout(system, 0.5)
    guard let a = handsAX(system, kAXFocusedApplicationAttribute), CFGetTypeID(a) == AXUIElementGetTypeID() else { return nil }
    var pid: pid_t = 0
    return AXUIElementGetPid(unsafeBitCast(a, to: AXUIElement.self), &pid) == .success ? pid : nil
}
/// The Accessibility window behind one WindowServer window: by its id, else by its frame (within 2 points).
func handsAXWindow(_ target: HandsAppTarget, _ live: HandsLiveWindow) -> AXUIElement? {
    let app = AXUIElementCreateApplication(target.pid)
    AXUIElementSetMessagingTimeout(app, 1.0)
    let windows = Array(((handsAX(app, kAXWindowsAttribute) as? [AXUIElement]) ?? []).prefix(32))
    for w in windows { var wid: CGWindowID = 0; if _AXUIElementGetWindow(w, &wid) == .success, wid == live.id { return w } }
    return windows.first { w in
        guard let r = handsRect(w) else { return false }
        return abs(r.minX - live.bounds.minX) < 2 && abs(r.minY - live.bounds.minY) < 2 && abs(r.width - live.bounds.width) < 2 && abs(r.height - live.bounds.height) < 2
    }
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

// ── B2, B3: which window is "in front", and a browser's page ──────────────────────────────────────────────────────────
/// The web browsers on this Mac (the apps macOS says can open a web address), by bundle id; read again after a minute.
private let handsBrowserLock = NSLock()
private var handsBrowserKept: (at: Double, ids: Set<String>)? = nil
func handsBrowserBundles() -> Set<String> {
    handsBrowserLock.lock(); defer { handsBrowserLock.unlock() }
    if let kept = handsBrowserKept, brokerNowMs() - kept.at < 60_000 { return kept.ids }
    var ids: Set<String> = [handsChromeBundle, "com.apple.Safari"]
    if let probe = URL(string: "https://example.com") {
        for u in NSWorkspace.shared.urlsForApplications(toOpen: probe) { if let id = Bundle(url: u)?.bundleIdentifier { ids.insert(id) } }
    }
    handsBrowserKept = (brokerNowMs(), ids)
    return ids
}
/// B3: the page's own content in a browser window: the first web area under the window (breadth first, 12 levels, 600
/// elements), so the tab strip and the toolbar around it are left out.
func handsWebArea(_ window: AXUIElement) -> AXUIElement? {
    var level: [AXUIElement] = [window], seen = 0
    for _ in 0..<12 {
        var next: [AXUIElement] = []
        for e in level {
            if handsText(e, kAXRoleAttribute) == "AXWebArea" { return e }
            seen += 1
            if seen > 600 { return nil }
            next.append(contentsOf: ((handsAX(e, kAXChildrenAttribute) as? [AXUIElement]) ?? []).prefix(60))
        }
        if next.isEmpty { return nil }
        level = next
    }
    return nil
}
/// A browser builds a page's tree only when a client asks (as HandsModule.readTree does for Chrome): ask, and wait for its
/// web area (1 s). Returns the web area, or nil.
func handsAskForTree(_ target: HandsAppTarget, _ window: AXUIElement) async -> AXUIElement? {
    _ = AXUIElementSetAttributeValue(AXUIElementCreateApplication(target.pid), "AXManualAccessibility" as CFString, kCFBooleanTrue)
    let started = brokerNowMs()
    while true {
        if let area = handsWebArea(window) { return area }
        if brokerNowMs() - started >= 1_000 { return nil }
        try? await Task.sleep(nanoseconds: 100_000_000)
    }
}
/// B2: LocAI's own page, as the page says it is: its origin (location.origin) and its title (document.title).
struct HandsOwnPage { var origin = ""; var title = "" }
func handsOwnPage(_ args: [String: Any]) -> HandsOwnPage {
    let own = args["own"] as? [String: Any] ?? [:]
    return HandsOwnPage(origin: String((own["origin"] as? String ?? "").prefix(200)), title: String((own["title"] as? String ?? "").prefix(200)))
}
/// B2: whether a browser window shows LocAI's own page: its page's address has LocAI's origin (loopback names alike), or,
/// when the address cannot be read, its title starts with LocAI's page title. Pure but for the reads.
func handsIsOwnPage(_ window: AXUIElement, webArea: AXUIElement?, own: HandsOwnPage) -> Bool {
    if let area = webArea, !own.origin.isEmpty {
        let address = handsDocument(area)
        if !address.isEmpty {
            guard let page = URLComponents(string: address), let mine = URLComponents(string: own.origin), let ph = page.host, let mh = mine.host else { return false }
            let loopback: Set<String> = ["localhost", "127.0.0.1", "::1", "[::1]"]
            let sameHost = ph.lowercased() == mh.lowercased() || (loopback.contains(ph.lowercased()) && loopback.contains(mh.lowercased()))
            return sameHost && page.port == mine.port && page.scheme?.lowercased() == mine.scheme?.lowercased()
        }
    }
    return own.title.count >= 3 && handsText(window, kAXTitleAttribute).hasPrefix(own.title)
}
/// B1, B2: the window she means, or why none. With no app named: the front window on screen that is not LocAI's own (an app
/// of LocAI's, or LocAI's page in a browser), front to back by the WindowServer; she never falls past another app's window.
/// With an app named (by the one name rule, nameFold): that app's own windows front to back, LocAI's page skipped.
enum HandsPick { case window(HandsLiveApp, AXUIElement, skippedOwn: Bool, webArea: AXUIElement?), none(String, String) }
func handsPickWindow(named raw: String?, own: HandsOwnPage) async -> HandsPick {
    let wanted = nameFold(raw ?? ""), browsers = handsBrowserBundles()
    var candidates: [(HandsLiveApp, HandsLiveWindow?)] = []
    if wanted.isEmpty {
        for w in handsLiveWindows() { if let app = handsLiveApp(w.pid) { candidates.append((app, w)) } }
    } else {
        guard let app = handsNamedApp(wanted) else { return .none("no-app", "No app by that name is running.") }
        let mine = handsLiveWindows().filter { $0.pid == app.target.pid }
        candidates = mine.isEmpty ? [(app, nil)] : mine.map { w -> (HandsLiveApp, HandsLiveWindow?) in (app, w) }
    }
    var skippedOwn = false
    for (app, live) in candidates {
        if app.target.bundleId.lowercased().hasPrefix(handsOwnBundlePrefix) { skippedOwn = true; continue }
        let found: AXUIElement?
        if let live { found = handsAXWindow(app.target, live) } else { found = handsFrontWindow(app.target) }
        guard let window = found else { continue }
        var area: AXUIElement? = nil
        if browsers.contains(app.target.bundleId) {
            area = await handsAskForTree(app.target, window)
            if handsIsOwnPage(window, webArea: area, own: own) { skippedOwn = true; continue }
        }
        return .window(app, window, skippedOwn: skippedOwn, webArea: area)
    }
    if skippedOwn { return .none("own-only", "Switch to the window you want me to read.") }
    return wanted.isEmpty ? .none("no-window", "No window is open in front.") : .none("no-window", "\(raw ?? "That app") has no window open.")
}
/// B1: the running app he named, by the one name rule (nameFold): the same name, else one starting with it, else (three
/// letters or more) one holding it. `wanted` is already folded.
func handsNamedApp(_ wanted: String) -> HandsLiveApp? {
    guard !wanted.isEmpty else { return nil }
    let apps = handsRunningApps()
    return apps.first(where: { nameFold($0.target.name) == wanted }) ?? apps.first(where: { nameFold($0.target.name).hasPrefix(wanted) })
        ?? (wanted.count >= 3 ? apps.first(where: { nameFold($0.target.name).contains(wanted) }) : nil)
}
/// s10Z (F1): a press needs no window. Cause (Ty's 12-13 run): "Open text edit, make a new document and type …" opened
/// TextEdit with no window, and the press of "File › New" was refused, "Text Edit has no window open.", because the app was
/// found only through a window (handsPickWindow), though a menu-bar item is found without one (handsMenuItems). The app he
/// named, running with no window open at all (never one of LocAI's own); nil when it has a window (handsPickWindow finds it).
func handsWindowlessApp(named raw: String?) -> HandsLiveApp? {
    guard let app = handsNamedApp(nameFold(raw ?? "")), !app.target.bundleId.lowercased().hasPrefix(handsOwnBundlePrefix),
          handsFrontWindow(app.target) == nil else { return nil }
    return app
}
/// B7: his never-touch list as the page sends it: the apps he added and the seeds he paused or took off.
func handsStrings(_ value: Any?) -> [String] { ((value as? [Any]) ?? []).compactMap { $0 as? String }.prefix(100).map { String($0.prefix(200)) } }

/// What a read of one window found: its visible text (bounded), whether a sensitive field's subtree was left out, and
/// whether the walk stopped at its bound.
struct HandsWindowText { var lines: [String] = []; var chars = 0; var sensitive = false; var truncated = false; var visited = 0 }
let handsTextRoles: Set<String> = ["AXStaticText", "AXTextArea", "AXTextField", "AXHeading", "AXLink", "AXCell", "AXMenuButton", "AXButton"]
/// H1.2: walk one window's Accessibility tree for its visible text (an element outside the window's frame is not visible).
/// A sensitive field's whole subtree is left out (the same rule as HandsModule's walk). At most 1,500 elements, depth 24,
/// 1.5 s; the text is cut at handsReadMaxChars. s9A (B3): the walk can start at a browser page's web area (`root`) with the
/// window's frame (`frameOf`), and can leave one subtree out (`skip`: the page, to count what the tab strip and toolbar hold).
func handsWindowText(_ root: AXUIElement, frameOf: AXUIElement? = nil, skip: AXUIElement? = nil) -> HandsWindowText {
    var out = HandsWindowText(), last = ""
    let frame = handsRect(frameOf ?? root), started = brokerNowMs()
    func walk(_ e: AXUIElement, _ depth: Int) {
        guard depth < 24, out.visited < 1_500, brokerNowMs() - started < 1_500 else { out.truncated = true; return }
        if let skip, CFEqual(e, skip) { return }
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
    walk(root, 0)
    return out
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
/// s10Z (F2): the places in a window where she may put the cursor herself (HandsRules.swift handsTypingPlace: a text area or
/// field, not a search field, not secure or sensitive, enabled, with Accessibility's insertion), visible in the window's frame.
/// In a browser, only inside the page (its web area), never the address bar. Walked as the read walks (1,500 elements, depth
/// 24, 1.5 s; a sensitive field's subtree left out); a place's own subtree is not walked; counting stops past
/// handsTypingPlacesMax. Cause (Ty's 12-13 run, "Type milk and eggs in notes."): handsTypingField took only the element
/// that already had the focus, and in Notes with nothing clicked that was not the note.
/// v6.8.8.9 s5 (H1): what the walk found, as counts: the places, the elements visited, its ms, and whether it was cut short
/// (by its 1,500 elements, or by its 1.5 s: `byTime`). Cause (12-14: "offers no text insertion she can use" recorded nothing,
/// so whether the walk found no place or ran out of time on a Mac under memory pressure could not be told).
/// v6.8.8.9 s7 (H1): `textAreas` counts every text area the walk met (usable or not), so "no document" is decided by the
/// walk: a whole walk (not cut short) that met no text area and found no place. `hasDocument` says there is one.
struct HandsPlacesWalk { var places: [AXUIElement] = []; var visited = 0; var ms = 0; var cutShort = false; var byTime = false; var textAreas = 0
    var hasDocument: Bool { textAreas > 0 || !places.isEmpty }
    var numbers: [String: Any] { ["places": places.count, "visited": visited, "walkMs": ms, "cutShort": cutShort, "byTime": byTime, "textAreas": textAreas] } }
/// v6.8.8.9 s7 (H1). Cause (Ty's 12-18 hands-native-notes: ready `no-document`, places 0, walk 0 ms, with a note showing): the
/// walk went depth first, so a long list (the notes list) used up its 1,500 elements before the note's text was reached, and a
/// quicker look (400 elements) decided "no document" before the walk ran at all. It now goes level by level from the front
/// window (the same bounds: 1,500 elements, depth 24, 1.5 s), so the note's text, a few levels down, is met before the rows'
/// own contents.
func handsTypingPlaces(_ target: HandsAppTarget, _ window: AXUIElement) -> HandsPlacesWalk {
    let root = handsBrowserBundles().contains(target.bundleId) ? (handsWebArea(window) ?? window) : window
    let frame = handsRect(window), started = brokerNowMs()
    var out: [AXUIElement] = [], seen = 0, cut = false, byTime = false, areas = 0
    var level: [AXUIElement] = [root], depth = 0
    walking: while !level.isEmpty && depth < 24 {
        var next: [AXUIElement] = []
        for e in level {
            if brokerNowMs() - started >= 1_500 { cut = true; byTime = true; break walking }
            if seen >= 1_500 { cut = true; break walking }
            if out.count > handsTypingPlacesMax { break walking }
            seen += 1
            let role = handsText(e, kAXRoleAttribute), subrole = handsText(e, kAXSubroleAttribute)
            let identity = handsLabel(e) + " " + handsText(e, kAXDescriptionAttribute) + " " + handsText(e, "AXPlaceholderValue")
            if subrole == "AXSecureTextField" || handsSensitiveIdentity(identity + " " + subrole) { continue }
            if role == "AXTextArea" { areas += 1 }
            if handsTypingPlaceRoles.contains(role) {
                if let r = handsRect(e), r.width > 0, r.height > 0, frame.map({ $0.intersects(r) }) ?? true {
                    var settable = DarwinBoolean(false)
                    let insertable = AXUIElementIsAttributeSettable(e, kAXSelectedTextAttribute as CFString, &settable) == .success && settable.boolValue
                    if handsTypingPlace(role: role, subrole: subrole, identity: identity, enabled: (handsAX(e, kAXEnabledAttribute) as? Bool) ?? true, insertable: insertable) { out.append(e) }
                }
                continue
            }
            next.append(contentsOf: ((handsAX(e, kAXChildrenAttribute) as? [AXUIElement]) ?? []).prefix(500))
        }
        level = next; depth += 1
    }
    return HandsPlacesWalk(places: out, visited: seen, ms: Int(brokerNowMs() - started), cutShort: cut, byTime: byTime, textAreas: areas)
}
/// s10Z (F2): she puts the cursor in the one place herself: Accessibility's focus on it (kAXFocusedAttribute), then the
/// insertion point at the end of its text (kAXSelectedTextRangeAttribute), never a key or mouse event; then up to 0.6 s for
/// the app to report a usable focused field (handsTypingField). Nil when it did not take.
@MainActor func handsPlaceCursor(_ target: HandsAppTarget, _ place: AXUIElement) async -> (field: AXUIElement, role: String)? {
    guard AXUIElementSetAttributeValue(place, kAXFocusedAttribute as CFString, kCFBooleanTrue) == .success else { return nil }
    var end = CFRange(location: ((handsAX(place, kAXValueAttribute) as? String) ?? "").utf16.count, length: 0)
    if let v = AXValueCreate(.cfRange, &end) { _ = AXUIElementSetAttributeValue(place, kAXSelectedTextRangeAttribute as CFString, v) }
    let started = brokerNowMs()
    while true {
        let f = handsTypingField(target)
        if let field = f.field { return (field, f.role) }
        if f.why == "sensitive-field" || brokerNowMs() - started >= 600 { return nil }
        try? await Task.sleep(nanoseconds: 100_000_000)
    }
}
/// H2.2: insert `text` at the field's insertion point by Accessibility's own insertion (kAXSelectedTextAttribute), never
/// replacing what is there: a selection is first collapsed to its end. Then the field is read back: `readBack` only when
/// its value now holds the text (quotes and dashes folded alike). One Accessibility write; no key or mouse event.
func handsInsert(_ field: AXUIElement, _ text: String) -> (code: AXError, readBack: Bool, before: String, at: Int) {
    let before = (handsAX(field, kAXValueAttribute) as? String) ?? ""
    var at = (before as NSString).length   // v6.8.8.9 s6 (H4): the insertion point (UTF-16), the end when the field gives none
    if let r = handsAX(field, kAXSelectedTextRangeAttribute), CFGetTypeID(r) == AXValueGetTypeID() {
        var range = CFRange(location: 0, length: 0)
        if AXValueGetValue(unsafeBitCast(r, to: AXValue.self), .cfRange, &range) {
            at = max(0, min((before as NSString).length, range.location + range.length))
            if range.length > 0 {
                var end = CFRange(location: range.location + range.length, length: 0)
                if let v = AXValueCreate(.cfRange, &end) { _ = AXUIElementSetAttributeValue(field, kAXSelectedTextRangeAttribute as CFString, v) }
            }
        }
    }
    let code = AXUIElementSetAttributeValue(field, kAXSelectedTextAttribute as CFString, text as CFString)
    let after = (handsAX(field, kAXValueAttribute) as? String) ?? ""
    // s9A (B5): TextEdit and Notes turn straight quotes and "--" into curly quotes and dashes as the text goes in; both
    // sides are folded the same way (HandsRules.swift handsReadBackHolds) and the length check stays.
    return (code, code == .success && handsReadBackHolds(before: before, after: after, text: text), before, at)
}
/// v6.8.8.9 s6 (H4). Cause (hands-front of 12-18, ONE_PLACE_NOT_TYPED: the cursor placed, the insertion's code 0, and the
/// read-back never showed the text): a web page's text area in Chrome accepts the insertion and discards it. When the
/// read-back never shows it and the field's value can be set, the whole value is written once through kAXValueAttribute: the
/// text that was there with hers spliced in at the insertion point. Then it is read back. Called at most once per typing
/// step (never a third write); no key or mouse event.
func handsValueSplice(_ field: AXUIElement, before: String, text: String, at: Int) -> (code: AXError, readBack: Bool, settable: Bool) {
    var settable: DarwinBoolean = false
    guard AXUIElementIsAttributeSettable(field, kAXValueAttribute as CFString, &settable) == .success, settable.boolValue else { return (.attributeUnsupported, false, false) }
    let now = (handsAX(field, kAXValueAttribute) as? String) ?? ""
    if handsReadBackHolds(before: before, after: now, text: text) { return (.success, true, true) }   // it took the text after all: no write
    let whole = (before as NSString).replacingCharacters(in: NSRange(location: max(0, min((before as NSString).length, at)), length: 0), with: text)
    let code = AXUIElementSetAttributeValue(field, kAXValueAttribute as CFString, whole as CFString)
    let after = (handsAX(field, kAXValueAttribute) as? String) ?? ""
    return (code, code == .success && handsReadBackHolds(before: before, after: after, text: text), true)
}
/// v6.8.8.9 s5 (H4): a web page's text area reports its new value to Accessibility a moment after the write (Chrome sends
/// the page's change to its Accessibility tree from the page's own process). A read-back that missed is read again, at most
/// `tries` more times 100 ms apart; how many reads it took is reported (`readBackTries`), so a miss names its cause.
@MainActor func handsReadBackLate(_ field: AXUIElement, before: String, text: String, tries: Int = 5) async -> Int? {
    for n in 1...tries {
        try? await Task.sleep(nanoseconds: 100_000_000)
        let after = (handsAX(field, kAXValueAttribute) as? String) ?? ""
        if handsReadBackHolds(before: before, after: after, text: text) { return n + 1 }
    }
    return nil
}

/// H1: hands.readFront {app?, own, neverTouch, pausedSeeds} → {app, bundleId, chars, text, truncated, sensitiveOmitted,
/// pictureRead, pictureWhy, skippedOwn, browser, pageChars, chromeChars, readMaxChars, foundBy}. The picture (on-device text
/// reading of the window's pixels, never kept) is read only when the tree gave little text, no sensitive field was found
/// and macOS allows Screen Recording; otherwise `pictureWhy` says why. s9A: the window is found live (B1); LocAI's own
/// window is passed over and `skippedOwn` says so (B2); an app on his list in front is refused by name, never passed
/// over (B2); in a browser the read is the window's title and the page's web area, never its tabs or toolbar (B3).
@MainActor func handsReadFront(_ call: BrokerCall) async {
    guard AXIsProcessTrusted() else { call.fail("accessibility", "macOS has not allowed LocAI Senses Accessibility: System Settings › Privacy & Security › Accessibility › LocAI Senses.", .denied); return }
    let added = handsStrings(call.args["neverTouch"]), paused = handsStrings(call.args["pausedSeeds"])
    let pick = await handsPickWindow(named: (call.args["app"] as? String).map { String($0.prefix(80)) }, own: handsOwnPage(call.args))
    guard case let .window(found, window, skippedOwn, area) = pick else {
        if case let .none(code, line) = pick { call.fail(code, line, .refused) }
        return
    }
    let target = found.target
    if handsNeverTouch(bundleId: target.bundleId, added: added, pausedSeeds: paused) { call.fail("never-touch", "\(target.name) is on your never-touch list, so she does not read it.", .refused); return }
    var read: HandsWindowText, pageChars = 0, chromeChars = 0
    if let area {
        read = handsWindowText(area, frameOf: window)
        pageChars = read.chars
        chromeChars = handsWindowText(window, skip: area).chars
        let title = String(handsText(window, kAXTitleAttribute).prefix(200))
        if !title.isEmpty && read.chars + title.count < handsReadMaxChars { read.lines.insert(title, at: 0); read.chars += title.count + 1 }
    } else { read = handsWindowText(window) }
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
    // s10 (H3): after the text, the names of the window's enabled buttons (at most handsReadControlsMax = 25, each once; in a
    // browser the page's), so she can say what can be pressed there and name one exactly.
    var controls: [String] = []
    for b in handsWindowButtons(area ?? window, limit: 200) where !controls.contains(b.name) { controls.append(b.name); if controls.count >= handsReadControlsMax { break } }
    call.finish(["app": target.name, "bundleId": target.bundleId, "chars": text.count, "text": text, "controls": controls, "controlsMax": handsReadControlsMax, "truncated": read.truncated, "sensitiveOmitted": read.sensitive,
                 "pictureRead": pictureRead, "pictureWhy": pictureWhy, "pixelsRetained": false, "sourceDataTrusted": false,
                 "skippedOwn": skippedOwn, "browser": area != nil, "pageChars": pageChars, "chromeChars": chromeChars, "readMaxChars": handsReadMaxChars, "foundBy": found.foundBy],
                receiptExtra: ["capability": "hands.readFront", "chars": text.count, "sensitiveOmitted": read.sensitive, "pictureRead": pictureRead, "skippedOwn": skippedOwn, "pageChars": pageChars])
}

// ── B6: the app she types in, in front and ready ──────────────────────────────────────────────────────────────────────
/// H2 (s9A B6): hands.target {app?, own, neverTouch, pausedSeeds} → {pid, bundleId, name, skippedOwn, foundBy}: the app she
/// would type in, found as the read finds its window (live, LocAI's own passed over), so the page can show it on the card
/// and bind the typing to it before he answers. Reads only; never-touch refused by name.
@MainActor func handsTargetFront(_ call: BrokerCall) async {
    guard AXIsProcessTrusted() else { call.fail("accessibility", "macOS has not allowed LocAI Senses Accessibility: System Settings › Privacy & Security › Accessibility › LocAI Senses.", .denied); return }
    let named = (call.args["app"] as? String).map { String($0.prefix(80)) }
    let pick = await handsPickWindow(named: named, own: handsOwnPage(call.args))
    let found: HandsLiveApp, skippedOwn: Bool
    switch pick {
    case let .window(app, _, skipped, _): found = app; skippedOwn = skipped
    case let .none(code, line):
        // s10Z (F1): a press is bound to the app he named even with no window open (its menu bar is pressed).
        guard (call.args["act"] as? String) == "press", code == "no-window", let bare = handsWindowlessApp(named: named) else { call.fail(code, line, .refused); return }
        found = bare; skippedOwn = false
    }
    let target = found.target
    if handsNeverTouch(bundleId: target.bundleId, added: handsStrings(call.args["neverTouch"]), pausedSeeds: handsStrings(call.args["pausedSeeds"])) {
        call.fail("never-touch", "\(target.name) is on your never-touch list, so she does not \((call.args["act"] as? String) == "press" ? "press anything" : "type") in it.", .refused); return
    }
    // s10 (H4): the window's title, for a send or delete card (the app, the window, the control).
    let windowTitle = handsFrontWindow(target).map { String(handsText($0, kAXTitleAttribute).prefix(120)) } ?? ""
    call.finish(["pid": Int(target.pid), "bundleId": target.bundleId, "name": target.name, "window": windowTitle, "skippedOwn": skippedOwn, "foundBy": found.foundBy],
                receiptExtra: ["capability": "hands.target", "skippedOwn": skippedOwn])
}
/// Whether the app's focused field is in a dialog or a sheet (an Open or Save panel): she types in a window's own text.
func handsFieldInDialog(_ target: HandsAppTarget, _ field: AXUIElement) -> Bool {
    let app = AXUIElementCreateApplication(target.pid)
    if let w = handsAX(app, kAXFocusedWindowAttribute), CFGetTypeID(w) == AXUIElementGetTypeID(),
       ["AXDialog", "AXSystemDialog"].contains(handsText(unsafeBitCast(w, to: AXUIElement.self), kAXSubroleAttribute)) { return true }
    var e: AXUIElement = field
    for _ in 0..<30 {
        guard let p = handsAX(e, kAXParentAttribute), CFGetTypeID(p) == AXUIElementGetTypeID() else { return false }
        e = unsafeBitCast(p, to: AXUIElement.self)
        if handsText(e, kAXRoleAttribute) == "AXSheet" { return true }
    }
    return false
}
/// What the readiness wait found: the field she may type in (or why none), whether the app came to the front and how
/// ("already", "activate": NSRunningApplication's activation, "accessibility": the app's AXFrontmost set), and the wait.
struct HandsReady { var field: AXUIElement? = nil; var role = ""; var why: String? = nil; var front = false; var frontBy = "already"; var waitedMs = 0
    /// v6.8.8.9 s7 (H1): the place walk that decided: its numbers go with a refusal, and the executor uses its places.
    var walk: HandsPlacesWalk? = nil }
/// s9A (B6): bring the app forward and wait (bounded) for its focused text area or text field. Clicking "Type it" on
/// LocAI's card brings LocAI's browser window forward; she asks macOS to activate the app (no key or mouse event), then
/// sets the app frontmost by Accessibility if that did not take, and polls every 100 ms up to `waitMs` (2.5 s; 3 s right
/// after she opened it) for its window and a focused text area or field. An app with no document open (TextEdit on its
/// Open panel) or whose focus is in a dialog is said so, and nothing is typed.
/// s10 (H2): `needField` false (a press): the wait ends once the app is in front, and the document and dialog checks are
/// left to the press itself (TextEdit's Open panel is where "New Document" is pressed).
@MainActor func handsBringForward(_ target: HandsAppTarget, waitMs: Double, needField: Bool = true) async -> HandsReady {
    let started = brokerNowMs()
    var ready = HandsReady(), tried = false, lastWalkAt = -1_000.0
    if handsFocusedAppPid() != target.pid {
        ready.frontBy = "activate"
        _ = NSRunningApplication(processIdentifier: target.pid)?.activate()
    }
    while true {
        ready.front = handsFocusedAppPid() == target.pid
        let f = handsTypingField(target)
        if ready.front, f.field != nil || !needField { ready.field = f.field; ready.role = f.role; break }
        let elapsed = brokerNowMs() - started
        if !ready.front && !tried && elapsed >= 400 {
            tried = true; ready.frontBy = "accessibility"
            _ = AXUIElementSetAttributeValue(AXUIElementCreateApplication(target.pid), kAXFrontmostAttribute as CFString, kCFBooleanTrue)
            if let w = handsFrontWindow(target) { _ = AXUIElementSetAttributeValue(w, kAXMainAttribute as CFString, kCFBooleanTrue) }
        }
        if elapsed >= waitMs { ready.field = f.field; ready.role = f.role; ready.why = f.why; break }
        /* v6.8.8.9 s6 (H6). Cause (tai-mxt5exkj-v3qpqu: about 3 s of a command turn's 11 to 13 s was this wait): with the app in
           front showing a window but no document (Finder, TextEdit's Open panel), no field can appear, yet the wait ran to its
           end. Once that has held for the settle time (longer right after an open, while a new window may still come), the
           wait ends, and the readiness below says why. */
        /* v6.8.8.9 s7 (H1): the same finding as the readiness below (the place walk, read at most twice a second): only a whole
           walk that met no text area and no place ends the wait early. */
        if needField, ready.front, f.field == nil, elapsed >= (waitMs >= 3_000 ? 1_500 : 600), brokerNowMs() - lastWalkAt >= 500, let w = handsFrontWindow(target) {
            lastWalkAt = brokerNowMs()
            let walk = handsTypingPlaces(target, w); ready.walk = walk
            if !walk.cutShort && !walk.hasDocument { ready.role = f.role; ready.why = f.why; break }
        }
        try? await Task.sleep(nanoseconds: 100_000_000)
    }
    ready.waitedMs = Int(brokerNowMs() - started)
    if !needField { return ready }
    if ready.why == "sensitive-field" { return ready }
    guard let window = handsFrontWindow(target) else { ready.field = nil; ready.why = "no-window"; return ready }
    let inDialog = ready.field.map { handsFieldInDialog(target, $0) } ?? false
    /* v6.8.8.9 s7 (H1): "no-document" only when the walk finished and met no text area and no place; a walk cut short is
       `walk-out-of-time`, with its numbers. The walk is read afresh here (the window may have changed during the wait). */
    if ready.field == nil || inDialog {
        let walk = handsTypingPlaces(target, window); ready.walk = walk
        if !walk.hasDocument { ready.field = nil; ready.why = walk.cutShort ? "walk-out-of-time" : "no-document"; return ready }
    }
    if inDialog { ready.field = nil; ready.why = "dialog" }
    return ready
}
/// Her line when the app is not ready for text, by the readiness code.
func handsNotReadyLine(_ why: String, _ name: String) -> String {
    switch why {
    case "sensitive-field": return "That field is sensitive, so she will not type there."
    case "no-focused-field": return "Nothing in \(name) is ready for text: click where the text should go."
    case "no-window": return "\(name) has no window open."
    case "no-document": return "\(name) has no document open."   // v6.8.8.9 s6 (H2): she makes one herself first (hands-acts.mjs HANDS_CURABLE_CODES)
    case "dialog": return "\(name) has a dialog open. Close it and ask again."
    // v6.8.8.9 s5 (H3, H5): the walk's own outcome, in one plain clause (scripts/tai-native/hands-acts.mjs handsNotReadyLine)
    case "no-place": return "There was nowhere to type in \(name) that she can use: click where the text should go."
    case "walk-out-of-time": return "I ran out of time looking for where to type in \(name)."
    case "cursor-not-placed": return "\(name) did not take the cursor where she put it: click where the text should go."
    default: return "\(name) does not let her type there: it offers no text insertion she can use."
    }
}

// ── v6.8.8.8 session 10 (H2, H3): what she can press, found by name, and what is in front after ──────────────────────────
/// A control she may press: an enabled button (or radio or pop-up button) in a window, or a menu item; `path` is its menu
/// path ("File › New") or its own name.
struct HandsControl { let element: AXUIElement; let name: String; let role: String; let path: String }
let handsPressRoles: Set<String> = ["AXButton", "AXRadioButton", "AXPopUpButton"]
/// H2, H3: the enabled buttons of a window by their names (an open sheet or panel of the window is in its tree), walked as
/// the read walks it (1,500 elements, depth 24, 1.5 s); a sensitive field's subtree is left out. At most `limit`.
func handsWindowButtons(_ root: AXUIElement, limit: Int = 200) -> [HandsControl] {
    var out: [HandsControl] = [], seen = 0
    let started = brokerNowMs()
    func walk(_ e: AXUIElement, _ depth: Int) {
        guard depth < 24, seen < 1_500, out.count < limit, brokerNowMs() - started < 1_500 else { return }
        seen += 1
        let role = handsText(e, kAXRoleAttribute), subrole = handsText(e, kAXSubroleAttribute)
        if subrole == "AXSecureTextField" || handsSensitiveIdentity(handsLabel(e) + " " + handsText(e, kAXDescriptionAttribute) + " " + subrole) { return }
        if handsPressRoles.contains(role), (handsAX(e, kAXEnabledAttribute) as? Bool) ?? false {
            var name = handsLabel(e)
            if name.isEmpty { name = handsText(e, kAXDescriptionAttribute) }
            name = String(name.trimmingCharacters(in: .whitespacesAndNewlines).prefix(80))
            if !name.isEmpty { out.append(HandsControl(element: e, name: name, role: role, path: name)) }
        }
        for child in ((handsAX(e, kAXChildrenAttribute) as? [AXUIElement]) ?? []).prefix(500) { walk(child, depth + 1) }
    }
    walk(root, 0)
    return out
}
/// H2: the app's enabled menu items, walked from its own menu bar (kAXMenuBarAttribute, not its window), each with its path
/// ("File › New"); three levels, at most 600 items. The Apple menu (the system's: Shut Down, Log Out) is never offered.
func handsMenuItems(_ target: HandsAppTarget) -> [HandsControl] {
    let app = AXUIElementCreateApplication(target.pid)
    AXUIElementSetMessagingTimeout(app, 1.0)
    guard let ref = handsAX(app, kAXMenuBarAttribute), CFGetTypeID(ref) == AXUIElementGetTypeID() else { return [] }
    let bar = unsafeBitCast(ref, to: AXUIElement.self)
    var out: [HandsControl] = []
    func items(_ owner: AXUIElement, _ path: [String], _ depth: Int) {
        guard depth < 4, out.count < 600 else { return }
        for (i, child) in ((handsAX(owner, kAXChildrenAttribute) as? [AXUIElement]) ?? []).prefix(80).enumerated() {
            let role = handsText(child, kAXRoleAttribute)
            if role == "AXMenu" { items(child, path, depth); continue }
            guard role == "AXMenuBarItem" || role == "AXMenuItem" else { continue }
            if role == "AXMenuBarItem" && i == 0 { continue }   // the Apple menu
            let title = handsText(child, kAXTitleAttribute).trimmingCharacters(in: .whitespaces)
            guard !title.isEmpty else { continue }
            let here = path + [title]
            let sub = ((handsAX(child, kAXChildrenAttribute) as? [AXUIElement]) ?? []).contains { handsText($0, kAXRoleAttribute) == "AXMenu" }
            if sub { items(child, here, depth + 1) }
            else if role == "AXMenuItem", (handsAX(child, kAXEnabledAttribute) as? Bool) ?? false {
                out.append(HandsControl(element: child, name: String(title.prefix(80)), role: role, path: here.joined(separator: " \u{203A} ")))
            }
        }
    }
    items(bar, [], 0)
    return out
}
/// H2: the controls whose name is the one he gave, by the one name rule (nameFold; "…" and "..." fold away): a single name is
/// looked for among the window's enabled buttons first, then the menu items whose last item it is; a path ("File › New")
/// is a menu path, matched item by item. `seen`: names near it to say back (at most handsPressNamesMax) when not one matched.
struct HandsControlFind { var matches: [HandsControl] = []; var seen: [String] = [] }
func handsFindControls(_ target: HandsAppTarget, window: AXUIElement?, name: String) -> HandsControlFind {
    let want = handsPathItems(name).map { nameFold($0) }.filter { !$0.isEmpty }
    var find = HandsControlFind()
    guard !want.isEmpty else { return find }
    var buttons: [HandsControl] = []
    if want.count == 1, let window {
        // In a browser, the page's own buttons (its web area), never a tab strip deep enough to hide them.
        buttons = handsWindowButtons(handsBrowserBundles().contains(target.bundleId) ? handsWebArea(window) ?? window : window)
        find.matches = buttons.filter { nameFold($0.name) == want[0] }
        if !find.matches.isEmpty { if find.matches.count > 1 { find.seen = Array(find.matches.map { $0.name }.prefix(handsPressNamesMax)) }; return find }
    }
    let menus = handsMenuItems(target)
    find.matches = menus.filter { m in
        let p = handsPathItems(m.path).map { nameFold($0) }
        return want.count == 1 ? p.last == want[0] : p == want
    }
    if find.matches.count > 1 { find.seen = Array(find.matches.map { $0.path }.prefix(handsPressNamesMax)) }
    else if find.matches.isEmpty {
        let under = want.count > 1 ? menus.filter { handsPathItems($0.path).first.map { nameFold($0) } == want[0] }.map { $0.path } : []
        find.seen = Array((buttons.map { $0.name } + under).prefix(handsPressNamesMax))
    }
    return find
}
/// H2: press one control by Accessibility's own press action (kAXPressAction); a control that does not offer it is not
/// pressed (no coordinate fallback, no made-up mouse or key event).
func handsPressControl(_ c: HandsControl) -> AXError {
    var names: CFArray?
    guard AXUIElementCopyActionNames(c.element, &names) == .success, (names as? [String] ?? []).contains(kAXPressAction) else { return .actionUnsupported }
    return AXUIElementPerformAction(c.element, kAXPressAction as CFString)
}
/// H2: whether a window holds a sensitive field, as her hands check it before they act: in a browser, the page's own web
/// area (its tree asked for), never the whole window with its tab strip, so a large tab bar cannot make the walk incomplete
/// (TREE_TRUNCATED); else the whole window.
@MainActor func handsWindowSafety(_ target: HandsAppTarget, _ window: AXUIElement) async -> HandsWindowText {
    if handsBrowserBundles().contains(target.bundleId), let area = await handsAskForTree(target, window) { return handsWindowText(area, frameOf: window) }
    return handsWindowText(window)
}
/// H6: what is in front after a press: the app's focused window's title, whether a new window or a sheet came, and whether
/// a text area is ready for typing. Polled every 100 ms up to `waitMs` (2.5 s when typing follows in the same chain, so it
/// finds a new document's text area; else 0.6 s), ending as soon as something changed.
struct HandsAfterPress { var title = ""; var newWindow = false; var sheet = false; var textReady = false; var waitedMs = 0 }
func handsWindowState(_ target: HandsAppTarget) -> (count: Int, title: String, sheet: Bool) {
    let app = AXUIElementCreateApplication(target.pid)
    AXUIElementSetMessagingTimeout(app, 1.0)
    let count = ((handsAX(app, kAXWindowsAttribute) as? [AXUIElement]) ?? []).count
    guard let w = handsFrontWindow(target) else { return (count, "", false) }
    let sheet = ((handsAX(w, kAXChildrenAttribute) as? [AXUIElement]) ?? []).contains { handsText($0, kAXRoleAttribute) == "AXSheet" }
    return (count, String(handsText(w, kAXTitleAttribute).prefix(120)), sheet)
}
@MainActor func handsAfterPress(_ target: HandsAppTarget, before: (count: Int, title: String, sheet: Bool), waitMs: Double, forText: Bool) async -> HandsAfterPress {
    let started = brokerNowMs()
    var out = HandsAfterPress()
    while true {
        let now = handsWindowState(target)
        out.title = now.title; out.newWindow = now.count > before.count || (now.title != before.title && !now.title.isEmpty); out.sheet = now.sheet && !before.sheet
        out.textReady = handsTypingField(target).field != nil
        let changed = out.newWindow || out.sheet || now.title != before.title
        if (forText ? changed && out.textReady : changed) || brokerNowMs() - started >= waitMs { break }
        try? await Task.sleep(nanoseconds: 100_000_000)
    }
    out.waitedMs = Int(brokerNowMs() - started)
    return out
}
