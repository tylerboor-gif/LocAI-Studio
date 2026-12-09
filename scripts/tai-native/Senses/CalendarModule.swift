// LocAI v6.8.5 M6 — module "calendar" in LocAI Senses.app: read upcoming events (EventKit); create one event only
// after the owner confirmed a preview card (the launcher's consent ledger issues a single-use grant bound to exactly
// those fields). No edits. Event details go to LocAI on this Mac; receipts carry counts only.
// v6.8.6.2: `upcoming` takes an optional start/end range (at most 90 days; without one, the v6.8.5 "next N days");
// `create` returns the new event's id; `deleteCreated` removes one event THIS app created since it started (the undo of
// TAI's own create), behind a per-use grant bound to that id. Any other event is refused.
// Gate S R1 (CAL-01): the ids of events this app created are kept in a 0600 file in LocAI Senses' Application Support
// folder (ids and times only, no titles), so the undo still recognises TAI's own event after LocAI Senses restarts. The
// file grants nothing by itself: a delete still needs the owner's per-use grant for that one id, and only ids this app
// wrote are ever in it. `createdStatus` reports whether those events still exist (an external deletion is seen), with
// their saved start/end, and the default calendar's name for the preview card. It reads no other event.
// v6.8.6.4 Gate 4 (#96): the ledger also keeps each event's stable item id (and external id once synced), so an event
// whose eventIdentifier changed after sync is still recognised as TAI's own; see `ownedId(for:)`.
// v6.8.8.7 s4 (Gate H4): `calendars` lists the Mac's calendars (id, name, account); `upcoming` never reads a calendar Ty
// turned off: the launcher's consent ledger adds his left-out calendars to every read as `excludeLists` (as it does for
// Reminders' lists), whatever the caller asked.

import EventKit
import Foundation

/// VERIFY (macOS 26): authorizationStatus(for:) states including .fullAccess / .writeOnly, and requestFullAccessToEvents().
func calendarPermission() -> String {
    switch EKEventStore.authorizationStatus(for: .event) {
    case .fullAccess: return "granted"
    case .writeOnly: return "write-only"
    case .notDetermined: return "not-requested"
    case .denied, .restricted: return "denied"
    @unknown default: return "unknown"
    }
}
func calendarRequestFullAccess(_ store: EKEventStore) async -> Bool { (try? await store.requestFullAccessToEvents()) ?? false }

final class CalendarModule: BrokerModule {
    let id = "calendar"
    let version = "3"
    private lazy var store = EKEventStore()
    private let iso = ISO8601DateFormatter()
    /// Ids of events this app created (the only ones `deleteCreated` may remove), persisted across restarts.
    private lazy var created: [String: [String: String]] = CalendarModule.loadCreated()
    static let maxCreatedKept = 200
    static var createdFile: URL? {
        guard let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first else { return nil }
        return base.appendingPathComponent("LocAI Senses", isDirectory: true).appendingPathComponent("calendar-created.json")
    }
    static func loadCreated() -> [String: [String: String]] {
        guard let f = createdFile, let data = try? Data(contentsOf: f), let obj = try? JSONSerialization.jsonObject(with: data) as? [String: [String: String]] else { return [:] }
        return obj
    }
    private func saveCreated() {
        guard let f = CalendarModule.createdFile else { return }
        if created.count > CalendarModule.maxCreatedKept {   // oldest first out
            for k in created.sorted(by: { ($0.value["createdAt"] ?? "") < ($1.value["createdAt"] ?? "") }).prefix(created.count - CalendarModule.maxCreatedKept).map({ $0.key }) { created.removeValue(forKey: k) }
        }
        try? FileManager.default.createDirectory(at: f.deletingLastPathComponent(), withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        guard let data = try? JSONSerialization.data(withJSONObject: created, options: [.sortedKeys]) else { return }
        if FileManager.default.createFile(atPath: f.path, contents: data, attributes: [.posixPermissions: 0o600]) == false { try? data.write(to: f, options: .atomic) }
    }
    static let maxRangeDays = 90.0

    /// v6.8.6.4 Gate 4 (#96): EventKit can give an event a new `eventIdentifier` after it syncs (iCloud/CalDAV), so an
    /// event TAI created in an earlier session can come back under a different id and was refused as "not one TAI
    /// created". Ownership still comes only from this app's own ledger: an id not in it is accepted only when it resolves
    /// to an event whose stable item id (or external id) equals a ledger entry's AND whose start equals the start TAI
    /// saved. The ledger is then re-keyed to the current id. Nothing else is ever matched (no titles, no guesses).
    private func ownedId(for asked: String) -> String? {
        refreshLedgerIds()
        if created[asked] != nil { return asked }
        guard let event = store.event(withIdentifier: asked) else { return nil }
        let item = event.calendarItemIdentifier, ext = event.calendarItemExternalIdentifier ?? ""
        let start = iso.string(from: event.startDate)
        guard let match = created.first(where: { entry in
            let row = entry.value
            let sameItem = (row["itemId"] ?? "") == item && !item.isEmpty
            let sameExternal = !ext.isEmpty && (row["externalId"] ?? "") == ext
            return (sameItem || sameExternal) && row["start"] == start
        }) else { return nil }
        var row = match.value; row["rekeyedFrom"] = match.key
        if !ext.isEmpty { row["externalId"] = ext }
        created.removeValue(forKey: match.key); created[asked] = row; saveCreated()
        return asked
    }
    /// Fill in stable ids for ledger rows written before v6.8.6.4, while their original id still resolves.
    private func refreshLedgerIds() {
        var changed = false
        for (id, row) in created where row["itemId"] == nil || row["externalId"] == nil {
            guard let e = store.event(withIdentifier: id) else { continue }
            var r = row
            if r["itemId"] == nil { r["itemId"] = e.calendarItemIdentifier; changed = true }
            if r["externalId"] == nil, let ext = e.calendarItemExternalIdentifier, !ext.isEmpty { r["externalId"] = ext; changed = true }
            created[id] = r
        }
        if changed { saveCreated() }
    }

    func manifest() -> [String: Any] {
        ["id": id, "version": version, "operations": ["requestAccess", "calendars", "upcoming", "create", "deleteCreated", "createdStatus"], "readiness": "ready", "readinessReason": "",
         "permission": ["calendar": calendarPermission()], "osGating": ["minimum": "26.0"], "writes": "create-only-after-preview; delete-only-own-created-after-confirm"]
    }

    func invoke(_ call: BrokerCall) {
        switch call.op {
        case "requestAccess":
            Task { @MainActor in
                let ok = calendarPermission() == "granted" ? true : await calendarRequestFullAccess(store)
                call.finish(["permission": ok ? "granted" : calendarPermission()])
            }
        case "calendars":
            guard calendarPermission() == "granted" else { call.fail("permission", "Calendar access is \(calendarPermission()) for LocAI Senses.", .denied); return }
            let rows: [[String: Any]] = store.calendars(for: .event).sorted { ($0.source?.title ?? "", $0.title) < ($1.source?.title ?? "", $1.title) }
                .map { ["id": $0.calendarIdentifier, "name": $0.title, "account": $0.source?.title ?? ""] }
            call.finish(["calendars": rows], receiptExtra: ["count": rows.count])
        case "upcoming":
            guard calendarPermission() == "granted" else { call.fail("permission", "Calendar access is \(calendarPermission()) for LocAI Senses.", .denied); return }
            let days = max(1, min((call.args["days"] as? Int) ?? 7, 31)), limit = max(1, min((call.args["limit"] as? Int) ?? 10, 50))
            var start = Date(), end = start.addingTimeInterval(Double(days) * 86400)
            var ranged = false
            if call.args["start"] != nil || call.args["end"] != nil {
                guard let s = (call.args["start"] as? String).flatMap(parseISODate), let e = (call.args["end"] as? String).flatMap(parseISODate), e > s,
                      e.timeIntervalSince(s) <= CalendarModule.maxRangeDays * 86400 else {
                    call.fail("invalid", "upcoming needs a start before its end, at most 90 days apart (ISO 8601).", .invalid); return
                }
                start = s; end = e; ranged = true
            }
            // H4: the calendars he turned off are never read (the ledger adds them, whoever called).
            let excluded = Set((call.args["excludeLists"] as? [String]) ?? [])
            let calendars = store.calendars(for: .event).filter { !excluded.contains($0.calendarIdentifier) }
            if calendars.isEmpty { call.finish(["events": [] as [[String: Any]], "calendars": 0], receiptExtra: ["count": 0]); return }
            let events = store.events(matching: store.predicateForEvents(withStart: start, end: end, calendars: excluded.isEmpty ? nil : calendars)).sorted { $0.startDate < $1.startDate }.prefix(limit)
            var out: [String: Any] = ["events": events.map { e in ["title": e.title ?? "", "start": iso.string(from: e.startDate), "end": iso.string(from: e.endDate),
                                                                    "allDay": e.isAllDay, "calendar": e.calendar?.title ?? "", "location": e.location ?? "", "eventId": e.eventIdentifier ?? ""] }]
            if ranged { out["start"] = iso.string(from: start); out["end"] = iso.string(from: end) } else { out["days"] = days }
            call.finish(out, receiptExtra: ["count": events.count])
        case "create":
            guard calendarPermission() == "granted" || calendarPermission() == "write-only" else { call.fail("permission", "Calendar access is \(calendarPermission()) for LocAI Senses.", .denied); return }
            guard call.args["consentRef"] is String else { call.fail("consent", "Creating an event needs the owner's confirmation.", .refused); return }
            guard let title = call.args["title"] as? String, !title.isEmpty, title.count <= 200,
                  let s = (call.args["start"] as? String).flatMap(parseISODate), let e = (call.args["end"] as? String).flatMap(parseISODate), e > s else {   // Gate D: milliseconds accepted
                call.fail("invalid", "create needs a title and a start before its end (ISO 8601).", .invalid); return
            }
            let event = EKEvent(eventStore: store)
            event.title = title; event.startDate = s; event.endDate = e
            if let notes = call.args["notes"] as? String, notes.count <= 2000 { event.notes = notes }
            event.calendar = store.defaultCalendarForNewEvents
            do {
                try store.save(event, span: .thisEvent)
                let eventId = event.eventIdentifier ?? ""
                let savedStart = iso.string(from: event.startDate), savedEnd = iso.string(from: event.endDate)
                if !eventId.isEmpty {
                    var row = ["start": savedStart, "end": savedEnd, "createdAt": iso.string(from: Date()), "itemId": event.calendarItemIdentifier]
                    if let ext = event.calendarItemExternalIdentifier, !ext.isEmpty { row["externalId"] = ext }
                    created[eventId] = row; saveCreated()
                }
                call.finish(["created": true, "calendar": event.calendar?.title ?? "", "eventId": eventId, "start": savedStart, "end": savedEnd,
                             "timeZone": (event.timeZone ?? TimeZone.current).identifier], receiptExtra: ["count": 1])
            }
            catch { call.fail("save-failed", "The event could not be saved: \(error)", .error) }
        case "deleteCreated":
            guard calendarPermission() == "granted" else { call.fail("permission", "Calendar access is \(calendarPermission()) for LocAI Senses.", .denied); return }
            guard call.args["consentRef"] is String else { call.fail("consent", "Deleting an event needs the owner's confirmation.", .refused); return }
            guard let asked = call.args["eventId"] as? String, !asked.isEmpty, let eventId = ownedId(for: asked) else {
                call.fail("not-found", "That event is not one TIA created, so it was not touched.", .invalid); return
            }
            // TAI's own event, already removed elsewhere (in Calendar, on another device): nothing to delete, said plainly.
            guard let event = store.event(withIdentifier: eventId) else { created.removeValue(forKey: eventId); saveCreated(); call.finish(["deleted": false, "alreadyGone": true], receiptExtra: ["count": 0]); return }
            do { try store.remove(event, span: .thisEvent); created.removeValue(forKey: eventId); saveCreated(); call.finish(["deleted": true, "stillThere": store.event(withIdentifier: eventId) != nil], receiptExtra: ["count": 1]) }
            catch { call.fail("delete-failed", "The event could not be deleted: \(error)", .error) }
        case "createdStatus":
            // Only events this app created (ids from the file); an id that is not ours is reported as not ours, unread.
            guard calendarPermission() == "granted" else { call.fail("permission", "Calendar access is \(calendarPermission()) for LocAI Senses.", .denied); return }
            let asked = (call.args["eventIds"] as? [String]).map { Array($0.prefix(50)) } ?? Array(created.keys)
            let rows: [[String: Any]] = asked.map { askedId in
                guard let id = ownedId(for: askedId), let saved = created[id] else { return ["eventId": askedId, "ours": false] }
                guard let e = store.event(withIdentifier: id) else { return ["eventId": id, "ours": true, "exists": false, "savedStart": saved["start"] ?? "", "savedEnd": saved["end"] ?? ""] }
                return ["eventId": id, "ours": true, "exists": true, "start": iso.string(from: e.startDate), "end": iso.string(from: e.endDate), "savedStart": saved["start"] ?? "", "savedEnd": saved["end"] ?? "",
                        "timeZone": (e.timeZone ?? TimeZone.current).identifier]
            }
            call.finish(["events": rows, "defaultCalendar": store.defaultCalendarForNewEvents?.title ?? "", "timeZone": TimeZone.current.identifier], receiptExtra: ["count": rows.count])
        default: call.fail("unknown-op", "calendar has no operation \(call.op).", .invalid)
        }
    }
    func shutdown() {}
}
