// LocAI v6.8.8.7 session 4 (Gate H1) — module "apps" in LocAI Senses.app: open an app on this Mac by its name.
//
//   open  {name}   → {opened: true, app: "Music", path} | fails not-found / ambiguous (with up to 5 names) / open-failed
//   find  {name}   → {matches: [{name, path}]}   (what `open` would choose; opens nothing)
//
// She opens; she never quits, hides or closes an app (there is no such operation). Who may open what, and whether she asks
// first, is decided in LocAI's governed dispatcher (TypeScript), never here or by a model. An app is found by its name in
// the folders where apps live (/Applications, /Applications/Utilities, /System/Applications and its Utilities,
// ~/Applications): an exact name first (case and ".app" ignored), else one app whose name starts with it. NSWorkspace opens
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

/// What `name` names among `apps`: an exact match, else the apps whose name starts with it. Pure.
func appMatches(_ name: String, in apps: [(name: String, path: String)]) -> [(name: String, path: String)] {
    let k = appKey(name)
    guard !k.isEmpty else { return [] }
    if let exact = apps.first(where: { $0.name.lowercased() == k }) { return [exact] }
    return apps.filter { $0.name.lowercased().hasPrefix(k) }
}

final class AppsModule: BrokerModule {
    let id = "apps"
    let version = "1"

    func manifest() -> [String: Any] {
        ["id": id, "version": version, "operations": ["open", "find"], "readiness": "ready", "readinessReason": "",
         "permission": [:] as [String: Any], "osGating": ["minimum": "26.0"], "writes": "opens-an-app-only (never quits, hides or closes one)"]
    }
    func shutdown() {}

    func invoke(_ call: BrokerCall) {
        guard let name = call.args["name"] as? String, !appKey(name).isEmpty, name.count <= APP_NAME_MAX, !name.contains("/") else {
            call.fail("invalid", "Which app? Its name is needed.", .invalid); return
        }
        let found = appMatches(name, in: installedApps())
        switch call.op {
        case "find":
            call.finish(["matches": found.prefix(5).map { ["name": $0.name, "path": $0.path] }], receiptExtra: ["count": found.count])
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
}
