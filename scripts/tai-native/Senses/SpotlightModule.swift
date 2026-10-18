// LocAI v6.8.5 M6 — module "spotlight" in LocAI Senses.app: metadata search (names and details, never contents) over
// folders the owner chose. The launcher's consent ledger holds the chosen folders; this module refuses any scope that
// is not an existing folder. NSMetadataQuery needs a running run loop and the broker parks main in dispatchMain(), so
// each query runs on its own thread with its own run loop, bounded by the call's deadline.

import Foundation

/// VERIFY: NSMetadataQuery searchScopes with folder URLs, kMDItemDisplayName predicate, gathering-finished notification.
final class MetadataSearch: @unchecked Sendable {
    func run(name: String, scopes: [URL], limit: Int, timeout: TimeInterval, done: @escaping ([[String: Any]], Bool) -> Void) {
        let thread = Thread {
            let q = NSMetadataQuery()
            q.searchScopes = scopes
            q.predicate = NSPredicate(format: "%K LIKE[cd] %@", NSMetadataItemDisplayNameKey, "*\(name)*")
            var finished = false
            let obs = NotificationCenter.default.addObserver(forName: .NSMetadataQueryDidFinishGathering, object: q, queue: nil) { _ in finished = true }
            q.start()
            let until = Date().addingTimeInterval(timeout)
            while !finished && Date() < until { _ = RunLoop.current.run(mode: .default, before: Date().addingTimeInterval(0.05)) }
            q.stop()
            NotificationCenter.default.removeObserver(obs)
            var rows: [[String: Any]] = []
            for i in 0..<min(q.resultCount, limit) {
                guard let item = q.result(at: i) as? NSMetadataItem, let path = item.value(forAttribute: NSMetadataItemPathKey) as? String else { continue }
                var row: [String: Any] = ["path": path, "name": item.value(forAttribute: NSMetadataItemFSNameKey) as? String ?? (path as NSString).lastPathComponent]
                if let size = item.value(forAttribute: NSMetadataItemFSSizeKey) as? NSNumber { row["size"] = size.intValue }
                if let m = item.value(forAttribute: NSMetadataItemFSContentChangeDateKey) as? Date { row["modified"] = ISO8601DateFormatter().string(from: m) }
                if let t = item.value(forAttribute: NSMetadataItemContentTypeKey) as? String { row["contentType"] = t }
                rows.append(row)
            }
            let complete = finished
            DispatchQueue.main.async { done(rows, complete) }
        }
        thread.start()
    }
}

final class SpotlightModule: BrokerModule {
    let id = "spotlight"
    let version = "1"
    func manifest() -> [String: Any] {
        ["id": id, "version": version, "operations": ["search"], "readiness": "ready", "readinessReason": "",
         "permission": "not-required", "reads": "names-and-metadata-only", "osGating": ["minimum": "26.0"]]
    }
    func invoke(_ call: BrokerCall) {
        guard call.op == "search" else { call.fail("unknown-op", "spotlight has no operation \(call.op).", .invalid); return }
        guard let name = call.args["query"] as? String, !name.trimmingCharacters(in: .whitespaces).isEmpty, name.count <= 200 else { call.fail("invalid", "search needs a name to look for.", .invalid); return }
        guard let raw = call.args["scopes"] as? [String], !raw.isEmpty, raw.count <= 20 else { call.fail("scopes", "search needs the owner's chosen folders.", .refused); return }
        var isDir: ObjCBool = false
        let scopes = raw.map { URL(fileURLWithPath: $0).standardizedFileURL }
        guard scopes.allSatisfy({ FileManager.default.fileExists(atPath: $0.path, isDirectory: &isDir) && isDir.boolValue }) else { call.fail("scopes", "Every search scope must be an existing folder.", .refused); return }
        let limit = max(1, min((call.args["limit"] as? Int) ?? 25, 200))
        let timeout = max(0.5, min((call.deadlineMs - brokerNowMs()) / 1000 - 0.2, 20))
        MetadataSearch().run(name: name, scopes: scopes, limit: limit, timeout: timeout) { rows, complete in
            // Results are kept inside the chosen folders even if the index reports more.
            let inside = rows.filter { r in let p = (r["path"] as? String) ?? ""; return scopes.contains { p == $0.path || p.hasPrefix($0.path + "/") } }
            // Gate C: Spotlight does not index inside folders whose names begin with a dot; say so instead of "not found".
            let hidden = scopes.filter { $0.pathComponents.contains { $0.hasPrefix(".") && $0 != "." && $0 != ".." } }.count
            call.finish(["results": inside, "complete": complete, "hiddenScopes": hidden], receiptExtra: ["count": inside.count, "scopes": scopes.count])
        }
    }
    func shutdown() {}
}
