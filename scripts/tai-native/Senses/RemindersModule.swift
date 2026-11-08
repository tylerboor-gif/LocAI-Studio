// LocAI v6.8.6.4 Gate 7 — module "reminders" in LocAI Senses.app: read the owner's reminders (EventKit), READ ONLY.
// Nothing is created, completed, edited or deleted: this module has no write call at all (house rule 6).
//   requestAccess  macOS's Reminders prompt (from an owner click)
//   lists          the reminder lists (id, name, open count): what exists, never an item
//   read           open reminders, all lists by default minus the lists the owner left out (the launcher adds those from
//                  its consent ledger, whatever the caller asked). scope: all | overdue | today. Counts in the receipt.
// Reminder details go to LocAI on this Mac; receipts carry counts only.
import EventKit
import Foundation

/// VERIFY (macOS 26): authorizationStatus(for: .reminder) states and requestFullAccessToReminders().
func remindersPermission() -> String {
    switch EKEventStore.authorizationStatus(for: .reminder) {
    case .fullAccess: return "granted"
    case .writeOnly: return "write-only"
    case .notDetermined: return "not-requested"
    case .denied, .restricted: return "denied"
    @unknown default: return "unknown"
    }
}

final class RemindersModule: BrokerModule {
    let id = "reminders"
    let version = "1"
    private lazy var store = EKEventStore()
    private let iso = ISO8601DateFormatter()

    func manifest() -> [String: Any] {
        ["id": id, "version": version, "operations": ["requestAccess", "lists", "read"], "readiness": "ready", "readinessReason": "",
         "permission": ["reminders": remindersPermission()], "osGating": ["minimum": "26.0"], "writes": "none"]
    }

    private func fetchOpen(_ lists: [EKCalendar], _ done: @escaping ([EKReminder]) -> Void) {
        let predicate = store.predicateForIncompleteReminders(withDueDateStarting: nil, ending: nil, calendars: lists)
        store.fetchReminders(matching: predicate) { found in done(found ?? []) }
    }

    func shutdown() {}   // nothing held between calls

    func invoke(_ call: BrokerCall) {
        switch call.op {
        case "requestAccess":
            Task { @MainActor in
                let ok = remindersPermission() == "granted" ? true : ((try? await store.requestFullAccessToReminders()) ?? false)
                call.finish(["permission": ok ? "granted" : remindersPermission()])
            }
        case "lists":
            guard remindersPermission() == "granted" else { call.fail("permission", "Reminders access is \(remindersPermission()) for LocAI Senses.", .denied); return }
            let lists = store.calendars(for: .reminder)
            fetchOpen(lists) { open in
                var counts: [String: Int] = [:]
                for r in open { counts[r.calendar?.calendarIdentifier ?? "", default: 0] += 1 }
                let rows: [[String: Any]] = lists.map { ["id": $0.calendarIdentifier, "name": $0.title, "open": counts[$0.calendarIdentifier] ?? 0] }
                DispatchQueue.main.async { call.finish(["lists": rows], receiptExtra: ["count": rows.count]) }
            }
        case "read":
            guard remindersPermission() == "granted" else { call.fail("permission", "Reminders access is \(remindersPermission()) for LocAI Senses.", .denied); return }
            let scope = (call.args["scope"] as? String).flatMap { ["all", "overdue", "today"].contains($0) ? $0 : nil } ?? "all"
            let limit = max(1, min((call.args["limit"] as? Int) ?? 30, 100))
            let excluded = Set((call.args["excludeLists"] as? [String]) ?? [])
            let lists = store.calendars(for: .reminder).filter { !excluded.contains($0.calendarIdentifier) }
            if lists.isEmpty { call.finish(["items": [] as [[String: Any]], "scope": scope, "counts": ["open": 0, "overdue": 0, "today": 0], "lists": 0], receiptExtra: ["count": 0]); return }
            let cal = Calendar.current, now = Date()
            let startOfToday = cal.startOfDay(for: now), startOfTomorrow = cal.date(byAdding: .day, value: 1, to: startOfToday) ?? now
            fetchOpen(lists) { [iso] open in
                func due(_ r: EKReminder) -> Date? { r.dueDateComponents.flatMap { cal.date(from: $0) } }
                // A due date without a time (all-day) is overdue only once its day has passed.
                func isOverdue(_ r: EKReminder) -> Bool { guard let d = due(r) else { return false }; return r.dueDateComponents?.hour == nil ? d < startOfToday : d < now }
                func isToday(_ r: EKReminder) -> Bool { guard let d = due(r) else { return false }; return d >= startOfToday && d < startOfTomorrow }
                let picked = open.filter { scope == "all" || (scope == "overdue" ? isOverdue($0) : isToday($0)) }
                    .sorted { (due($0) ?? .distantFuture) < (due($1) ?? .distantFuture) }
                let items: [[String: Any]] = picked.prefix(limit).map { r in
                    var row: [String: Any] = ["title": r.title ?? "", "list": r.calendar?.title ?? "", "listId": r.calendar?.calendarIdentifier ?? "",
                                              "priority": r.priority, "overdue": isOverdue(r), "today": isToday(r), "allDay": r.dueDateComponents != nil && r.dueDateComponents?.hour == nil]
                    if let d = due(r) { row["due"] = iso.string(from: d) }
                    return row
                }
                let counts: [String: Any] = ["open": open.count, "overdue": open.filter(isOverdue).count, "today": open.filter(isToday).count]
                DispatchQueue.main.async { call.finish(["items": items, "scope": scope, "counts": counts, "lists": lists.count, "truncated": picked.count > items.count], receiptExtra: ["count": items.count]) }
            }
        default:
            call.fail("unsupported", "reminders has no operation \(call.op). It reads only.", .invalid)
        }
    }
}
