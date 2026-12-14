// LocAI v6.8.8.7 session 4 (Gate H1) — module "apps" in LocAI Senses.app: open an app on this Mac by its name.
//
//   open  {name}   → {opened: true, app: "Music", path} | fails not-found / ambiguous (with up to 5 names) / open-failed
//   find  {name}   → {matches: [{name, path, bundleId}]}   (what `open` would choose; opens nothing; s9 H2.4: its bundle id)
//   v6.8.8.8 session 3 (Gate C3): a page or a search in his browser.
//   openURL  {url, browser?}  → {opened: true, browser: "Safari"}   (http or https only; his default browser, or the one he
//                               named when it is on this Mac: fails not-found otherwise; nothing else is ever opened)
//   browsers {}               → {browsers: [{name, path}], default: "Safari"}   (the apps macOS says can open a web address)
//
// She opens; she never quits, hides or closes an app (there is no such operation). Who may open what, and whether she asks
// first, is decided in LocAI's governed dispatcher (TypeScript), never here or by a model. An app is found by its name in
// the folders where apps live (/Applications, /Applications/Utilities, /System/Applications and its Utilities,
// ~/Applications): an exact name first (case and ".app" ignored), else one app whose name starts with it (s9A C1: both by
// the one name rule, nameFold, so spaces and punctuation he did or did not say do not matter). NSWorkspace opens
// it as a click in the Dock would. Pattern: ShortcutsModule.swift (a thin module, the work in one place).
import AppKit
import Foundation

/// The folders searched, in order.
let APP_FOLDERS: [String] = ["/Applications", "/Applications/Utilities", "/System/Applications", "/System/Applications/Utilities", NSHomeDirectory() + "/Applications"]
let APP_NAME_MAX = 80

/// An app's name as asked, cleaned: trimmed, ".app" dropped, lower-cased. Pure.
func appKey(_ s: String) -> String {
    var t = s.trimmingCharacters(in: .whitespacesAndNewlines)
    if t.lowercased().hasSuffix(".app") { t = String(t.dropLast(4)) }
    return t.lowercased()
}

/// The installed apps (name, path), first folder wins on a repeated name.
func installedApps(folders: [String] = APP_FOLDERS) -> [(name: String, path: String)] {
    var seen = Set<String>(), out: [(String, String)] = []
    for f in folders {
        guard let items = try? FileManager.default.contentsOfDirectory(atPath: f) else { continue }
        for i in items.sorted() where i.hasSuffix(".app") {
            let name = String(i.dropLast(4))
            if seen.insert(name.lowercased()).inserted { out.append((name, f + "/" + i)) }
        }
    }
    return out
}

/// What `name` names among `apps`: an exact match, else the apps whose name starts with it. v6.8.8.8 s9A (C1): both by
/// the one name rule (MusicLibrary.swift nameFold), so "text edit" is TextEdit and "app store" is App Store. Pure.
func appMatches(_ name: String, in apps: [(name: String, path: String)]) -> [(name: String, path: String)] {
    let k = nameFold(appKey(name))
    guard !k.isEmpty else { return [] }
    let folded = apps.map { (app: $0, fold: nameFold($0.name)) }
    if let exact = folded.first(where: { $0.fold == k }) { return [exact.app] }
    return folded.filter { $0.fold.hasPrefix(k) }.map { $0.app }
}

/// v6.8.8.8 s3 (C3): a web address she may open: http or https with a host, nothing else (never a file, script or other
/// scheme). Pure.
func webAddress(_ s: String) -> URL? {
    guard s.count <= 2000, let u = URL(string: s), let scheme = u.scheme?.lowercased(), scheme == "http" || scheme == "https",
          let host = u.host, !host.isEmpty, u.user == nil, u.password == nil else { return nil }
    return u
}
/// The browsers on this Mac: the apps macOS says can open a web address (name, path), each once.
func installedBrowsers() -> [(name: String, path: String)] {
    guard let probe = URL(string: "https://example.com") else { return [] }
    var seen = Set<String>(), out: [(String, String)] = []
    for u in NSWorkspace.shared.urlsForApplications(toOpen: probe) {
        let name = u.deletingPathExtension().lastPathComponent
        if seen.insert(name.lowercased()).inserted { out.append((name, u.path)) }
    }
    return out
}
/// The browser `name` names: an exact name, else the one whose name starts with it, else the one whose name has it (so
/// "Chrome" is Google Chrome). Pure.
func browserMatch(_ name: String, in browsers: [(name: String, path: String)]) -> (name: String, path: String)? {
    let k = appKey(name)
    guard !k.isEmpty else { return nil }
    if let exact = browsers.first(where: { $0.name.lowercased() == k }) { return exact }
    let starts = browsers.filter { $0.name.lowercased().hasPrefix(k) }
    if starts.count == 1 { return starts[0] }
    let has = browsers.filter { $0.name.lowercased().contains(k) }
    return has.count == 1 ? has[0] : nil
}

final class AppsModule: BrokerModule {
    let id = "apps"
    let version = "1"

    func manifest() -> [String: Any] {
        ["id": id, "version": version, "operations": ["open", "find", "openURL", "browsers"], "readiness": "ready", "readinessReason": "",
         "permission": [:] as [String: Any], "osGating": ["minimum": "26.0"], "writes": "opens-an-app-or-a-web-address-only (never quits, hides or closes one)"]
    }
    func shutdown() {}

    func invoke(_ call: BrokerCall) {
        if call.op == "browsers" {
            let list = installedBrowsers(), def = URL(string: "https://example.com").flatMap { NSWorkspace.shared.urlForApplication(toOpen: $0) }?.deletingPathExtension().lastPathComponent ?? ""
            call.finish(["browsers": list.prefix(12).map { ["name": $0.name, "path": $0.path] }, "default": def], receiptExtra: ["count": list.count]); return
        }
        if call.op == "openURL" { openURL(call); return }
        guard let name = call.args["name"] as? String, !appKey(name).isEmpty, name.count <= APP_NAME_MAX, !name.contains("/") else {
            call.fail("invalid", "Which app? Its name is needed.", .invalid); return
        }
        let found = appMatches(name, in: installedApps())
        switch call.op {
        case "find":
            // v6.8.8.8 s9 (H2.4): with each app's bundle id, so his never-touch list holds the app itself, never a window's title.
            call.finish(["matches": found.prefix(5).map { ["name": $0.name, "path": $0.path, "bundleId": Bundle(path: $0.path)?.bundleIdentifier ?? ""] }], receiptExtra: ["count": found.count])
        case "open":
            guard !found.isEmpty else { call.fail("not-found", "There is no app named \(name) on this Mac.", .unavailable); return }
            guard found.count == 1, let app = found.first else {
                call.finish(["opened": false, "ambiguous": true, "names": found.prefix(5).map { $0.name }], receiptExtra: ["count": found.count]); return
            }
            let config = NSWorkspace.OpenConfiguration()
            config.activates = true
            NSWorkspace.shared.openApplication(at: URL(fileURLWithPath: app.path), configuration: config) { running, error in
                DispatchQueue.main.async {
                    if let error { call.fail("open-failed", "\(app.name) did not open: \(error.localizedDescription)", .error); return }
                    call.finish(["opened": true, "app": app.name, "path": app.path, "running": running != nil], receiptExtra: ["count": 1])
                }
            }
        default:
            call.fail("unknown-op", "apps has no operation \(call.op).", .invalid)
        }
    }

    /// C3: open a web address in his default browser, or the one he named when it is on this Mac.
    private func openURL(_ call: BrokerCall) {
        guard let url = webAddress(call.args["url"] as? String ?? "") else { call.fail("invalid", "She opens web addresses (http or https) only.", .invalid); return }
        let named = (call.args["browser"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let config = NSWorkspace.OpenConfiguration()
        config.activates = true
        if named.isEmpty {
            let def = NSWorkspace.shared.urlForApplication(toOpen: url)?.deletingPathExtension().lastPathComponent ?? "your browser"
            NSWorkspace.shared.open(url, configuration: config) { _, error in
                DispatchQueue.main.async {
                    if let error { call.fail("open-failed", "The page did not open: \(error.localizedDescription)", .error); return }
                    call.finish(["opened": true, "browser": def], receiptExtra: ["count": 1])
                }
            }
            return
        }
        guard named.count <= APP_NAME_MAX, !named.contains("/"), let b = browserMatch(named, in: installedBrowsers()) else {
            call.fail("not-found", "\(named) is not a browser on this Mac.", .unavailable); return
        }
        NSWorkspace.shared.open([url], withApplicationAt: URL(fileURLWithPath: b.path), configuration: config) { _, error in
            DispatchQueue.main.async {
                if let error { call.fail("open-failed", "\(b.name) did not open the page: \(error.localizedDescription)", .error); return }
                call.finish(["opened": true, "browser": b.name], receiptExtra: ["count": 1])
            }
        }
    }
}
