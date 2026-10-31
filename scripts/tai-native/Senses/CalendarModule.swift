// LocAI v6.8.5 M6 — module "calendar" in LocAI Senses.app: read upcoming events (EventKit); create one event only
// after the owner confirmed a preview card (the launcher's consent ledger issues a single-use grant bound to exactly
// those fields). No edits. Event details go to LocAI on this Mac; receipts carry counts only.
// v6.8.6.2: `upcoming` takes an optional start/end range (at most 90 days; without one, the v6.8.5 "next N days");
// `create` returns the new event's id; `deleteCreated` removes one event THIS app created since it started (the undo of
// TAI's own create), behind a per-use grant bound to that id. Any other event is refused.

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
    let version = "2"
    private lazy var store = EKEventStore()
    private let iso = ISO8601DateFormatter()
    /// Ids of events this app created (the only ones `deleteCreated` may remove).
    private var createdIds = Set<String>()
    static let maxRangeDays = 90.0

    func manifest() -> [String: Any] {
        ["id": id, "version": version, "operations": ["requestAccess", "upcoming", "create", "deleteCreated"], "readiness": "ready", "readinessReason": "",
         "permission": ["calendar": calendarPermission()], "osGating": ["minimum": "26.0"], "writes": "create-only-after-preview; delete-only-own-created-after-confirm"]
    }

    func invoke(_ call: BrokerCall) {
        switch call.op {
        case "requestAccess":
            Task { @MainActor in
                let ok = calendarPermission() == "granted" ? true : await calendarRequestFullAccess(store)
                call.finish(["permission": ok ? "granted" : calendarPermission()])
            }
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
            let events = store.events(matching: store.predicateForEvents(withStart: start, end: end, calendars: nil)).sorted { $0.startDate < $1.startDate }.prefix(limit)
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
                if !eventId.isEmpty { createdIds.insert(eventId) }
                call.finish(["created": true, "calendar": event.calendar?.title ?? "", "eventId": eventId], receiptExtra: ["count": 1])
            }
            catch { call.fail("save-failed", "The event could not be saved: \(error)", .error) }
        case "deleteCreated":
            guard calendarPermission() == "granted" else { call.fail("permission", "Calendar access is \(calendarPermission()) for LocAI Senses.", .denied); return }
            guard call.args["consentRef"] is String else { call.fail("consent", "Deleting an event needs the owner's confirmation.", .refused); return }
            guard let eventId = call.args["eventId"] as? String, createdIds.contains(eventId) else {
                call.fail("not-found", "That event is not one TAI created since LocAI Senses started, or it is already gone.", .invalid); return
            }
            guard let event = store.event(withIdentifier: eventId) else { createdIds.remove(eventId); call.fail("not-found", "That event is already gone.", .invalid); return }
            do { try store.remove(event, span: .thisEvent); createdIds.remove(eventId); call.finish(["deleted": true], receiptExtra: ["count": 1]) }
            catch { call.fail("delete-failed", "The event could not be deleted: \(error)", .error) }
        default: call.fail("unknown-op", "calendar has no operation \(call.op).", .invalid)
        }
    }
    func shutdown() {}
}
