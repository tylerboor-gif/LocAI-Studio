// LocAI v6.8.5 M6 — module "spotlight" in LocAI Senses.app: metadata search (names and details, never contents) over
// folders the owner chose. The launcher's consent ledger holds the chosen folders; this module refuses any scope that
// is not an existing folder. NSMetadataQuery needs a running run loop and the broker parks main in dispatchMain(), so
// each query runs on its own thread with its own run loop, bounded by the call's deadline.

import Foundation

/// v6.8.8.6 session 5A (Gate F3): the search's filters, beside the name. A file changed on or after / before a date
/// (kMDItemFSContentChangeDate), of one of a few content types (kMDItemContentTypeTree, so "public.image" takes every
/// image) and carrying one of a few Finder tags (kMDItemUserTags). All of them inside the owner's chosen folders, as before.
struct SpotlightFilters {
    var modifiedAfter: Date?
    var modifiedBefore: Date?
    var types: [String] = []
    var tags: [String] = []
    var isEmpty: Bool { modifiedAfter == nil && modifiedBefore == nil && types.isEmpty && tags.isEmpty }
    /// The filters in a call's args, or the reason they are not usable.
    static func from(_ args: [String: Any]) -> (SpotlightFilters?, String?) {
        var f = SpotlightFilters()
        let iso = ISO8601DateFormatter(), isoFrac = ISO8601DateFormatter()
        isoFrac.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        func date(_ key: String) -> (Date?, Bool) {
            guard let v = args[key] else { return (nil, true) }
            guard let s = v as? String, let d = iso.date(from: s) ?? isoFrac.date(from: s) else { return (nil, false) }
            return (d, true)
        }
        let (after, okA) = date("modifiedAfter"), (before, okB) = date("modifiedBefore")
        guard okA, okB else { return (nil, "modifiedAfter and modifiedBefore are ISO dates.") }
        f.modifiedAfter = after; f.modifiedBefore = before
        if let a = f.modifiedAfter, let b = f.modifiedBefore, b < a { return (nil, "modifiedBefore is before modifiedAfter.") }
        let typeOk = { (t: String) in !t.isEmpty && t.count <= 80 && t.unicodeScalars.allSatisfy { CharacterSet.alphanumerics.contains($0) || $0 == "." || $0 == "-" } }
        if let v = args["types"] { guard let t = v as? [String], t.count <= 8, t.allSatisfy(typeOk) else { return (nil, "types are up to 8 content types, like public.pdf.") }; f.types = t }
        if let v = args["tags"] { guard let t = v as? [String], t.count <= 8, t.allSatisfy({ !$0.isEmpty && $0.count <= 60 && !$0.unicodeScalars.contains { CharacterSet.controlCharacters.contains($0) } }) else { return (nil, "tags are up to 8 Finder tag names.") }; f.tags = t }
        return (f, nil)
    }
    /// The query's predicate: the name (when given) and every filter given.
    func predicate(name: String) -> NSPredicate {
        var parts: [NSPredicate] = []
        if !name.isEmpty { parts.append(NSPredicate(format: "%K LIKE[cd] %@", NSMetadataItemDisplayNameKey, "*\(name)*")) }
        if let a = modifiedAfter { parts.append(NSPredicate(format: "%K >= %@", NSMetadataItemFSContentChangeDateKey, a as NSDate)) }
        if let b = modifiedBefore { parts.append(NSPredicate(format: "%K <= %@", NSMetadataItemFSContentChangeDateKey, b as NSDate)) }
        if !types.isEmpty { parts.append(NSCompoundPredicate(orPredicateWithSubpredicates: types.map { NSPredicate(format: "%K == %@", "kMDItemContentTypeTree", $0) })) }
        if !tags.isEmpty { parts.append(NSCompoundPredicate(orPredicateWithSubpredicates: tags.map { NSPredicate(format: "%K == %@", "kMDItemUserTags", $0) })) }
        return parts.count == 1 ? parts[0] : NSCompoundPredicate(andPredicateWithSubpredicates: parts)
    }
}

/// VERIFY: NSMetadataQuery searchScopes with folder URLs, kMDItemDisplayName predicate, gathering-finished notification.
final class MetadataSearch: @unchecked Sendable {
    func run(name: String, filters: SpotlightFilters = SpotlightFilters(), scopes: [URL], limit: Int, timeout: TimeInterval, done: @escaping ([[String: Any]], Bool) -> Void) {
        let thread = Thread {
            let q = NSMetadataQuery()
            q.searchScopes = scopes
            q.predicate = filters.predicate(name: name)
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
                if let tags = item.value(forAttribute: "kMDItemUserTags") as? [String], !tags.isEmpty { row["tags"] = Array(tags.prefix(8)) }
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
    let version = "2"   // v6.8.8.6 session 5A (F3): date, type and tag filters
    func manifest() -> [String: Any] {
        ["id": id, "version": version, "operations": ["search"], "filters": ["modifiedAfter", "modifiedBefore", "types", "tags"], "readiness": "ready", "readinessReason": "",
         "permission": "not-required", "reads": "names-and-metadata-only", "osGating": ["minimum": "26.0"]]
    }
    func invoke(_ call: BrokerCall) {
        guard call.op == "search" else { call.fail("unknown-op", "spotlight has no operation \(call.op).", .invalid); return }
        let (parsed, why) = SpotlightFilters.from(call.args)
        guard let filters = parsed else { call.fail("invalid", why ?? "The filters are not usable.", .invalid); return }
        // A name is needed unless a filter narrows the search (F3): "PDFs changed this week" names no file.
        let name = ((call.args["query"] as? String) ?? "").trimmingCharacters(in: .whitespaces)
        guard name.count <= 200, !name.isEmpty || !filters.isEmpty else { call.fail("invalid", "search needs a name to look for, or a filter.", .invalid); return }
        guard let raw = call.args["scopes"] as? [String], !raw.isEmpty, raw.count <= 20 else { call.fail("scopes", "search needs the owner's chosen folders.", .refused); return }
        var isDir: ObjCBool = false
        let scopes = raw.map { URL(fileURLWithPath: $0).standardizedFileURL }
        guard scopes.allSatisfy({ FileManager.default.fileExists(atPath: $0.path, isDirectory: &isDir) && isDir.boolValue }) else { call.fail("scopes", "Every search scope must be an existing folder.", .refused); return }
        let limit = max(1, min((call.args["limit"] as? Int) ?? 25, 200))
        let timeout = max(0.5, min((call.deadlineMs - brokerNowMs()) / 1000 - 0.2, 20))
        MetadataSearch().run(name: name, filters: filters, scopes: scopes, limit: limit, timeout: timeout) { rows, complete in
            // Results are kept inside the chosen folders even if the index reports more.
            let inside = rows.filter { r in let p = (r["path"] as? String) ?? ""; return scopes.contains { p == $0.path || p.hasPrefix($0.path + "/") } }
            // Gate C: Spotlight does not index inside folders whose names begin with a dot; say so instead of "not found".
            let hidden = scopes.filter { $0.pathComponents.contains { $0.hasPrefix(".") && $0 != "." && $0 != ".." } }.count
            call.finish(["results": inside, "complete": complete, "hiddenScopes": hidden], receiptExtra: ["count": inside.count, "scopes": scopes.count])
        }
    }
    func shutdown() {}
}
