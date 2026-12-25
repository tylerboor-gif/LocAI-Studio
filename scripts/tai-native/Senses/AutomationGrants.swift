// LocAI v6.8.8.13 session 1 (A3) — which apps have answered this build of LocAI Senses, kept once for every module that
// sends Apple Events (the Desktop Bridge since v6.8.8.11 s2, now Media too).
//
// macOS asks Ty once per app, the first time LocAI Senses sends it an Apple Event, and may ask again after a rebuild. A
// script that is ended before he can press Allow reads as an app that did not answer. So an app that has not answered this
// build yet gets the first-grant budget, and one that has keeps the ordinary one. Kept in LocAI Senses' own folder, one file a
// module, readable by Ty only: the build it is for and the bundle ids that answered, nothing else.
import Foundation

final class AutomationGrants {
    private let file: String
    private let known: Set<String>
    private(set) lazy var confirmed: [String] = load()

    /// `file`: its name in LocAI Senses' folder. `apps`: the only bundle ids it may hold.
    init(file: String, apps: Set<String>) { self.file = file; self.known = apps }

    private var url: URL? {
        guard let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first else { return nil }
        return base.appendingPathComponent("LocAI Senses", isDirectory: true).appendingPathComponent(file)
    }
    /// This build of LocAI Senses: its executable's size and the moment it was written (both change with every build).
    static var buildMark: String {
        guard let path = Bundle.main.executablePath, let a = try? FileManager.default.attributesOfItem(atPath: path) else { return "" }
        let at = (a[.modificationDate] as? Date)?.timeIntervalSince1970 ?? 0, size = (a[.size] as? NSNumber)?.intValue ?? 0
        return at > 0 && size > 0 ? "\(size)-\(Int(at))" : ""
    }
    private func load() -> [String] {
        let mark = AutomationGrants.buildMark
        guard !mark.isEmpty, let f = url, let data = try? Data(contentsOf: f), let o = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              o["build"] as? String == mark, let apps = o["apps"] as? [String] else { return [] }
        return apps.filter { known.contains($0) }.sorted()
    }
    /// What one script's outcome says about `app` (desktopConfirmedAfter). `asked`: the answer came from the app itself.
    func note(_ app: String, _ o: OsaOutcome, asked: Bool) {
        let finished = o.failure == nil && !o.timedOut && !o.stopped
        let next = desktopConfirmedAfter(confirmed, app: app, answered: finished && asked, errorNumber: finished ? o.errorNumber : nil)
        guard known.contains(app), next != confirmed.sorted() else { return }
        confirmed = next
        let mark = AutomationGrants.buildMark
        guard !mark.isEmpty, let f = url, let data = try? JSONSerialization.data(withJSONObject: ["build": mark, "apps": next] as [String: Any], options: [.sortedKeys]) else { return }
        try? FileManager.default.createDirectory(at: f.deletingLastPathComponent(), withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        _ = FileManager.default.createFile(atPath: f.path, contents: data, attributes: [.posixPermissions: 0o600])
    }
}
