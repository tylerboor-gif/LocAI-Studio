// LocAI v6.8.8.6 Gate V (V3) — module "notify" in LocAI Senses.app, PROBE ONLY (notify-0): can a LocAI app with no paid
// Apple developer account ask for notification permission and post one local notification?
// Why Senses: it is the LocAI app that already asks macOS for permissions (Calendars, Reminders, Contacts, the camera),
// it has a bundle id (local.locai.senses) and runs whenever LocAI does; Voice runs only during a conversation and its
// prompts belong to the microphone. Signed with LocAI's own free identity or ad hoc (build.mjs), never Developer ID.
// Fixed text only: nothing of Ty's is put in the notification, and nothing calls this but the notify-0 probe (no TIA
// capability is declared for it). "Posted" means macOS accepted the request (add() returned no error), not that a banner
// was shown: Focus or the app's notification style can hide it, so the probe asks Ty.
// VERIFY on the owner's Mac (macOS 26): first post asks for permission once; Allow → a banner from "LocAI Senses".
//
// v6.8.8.6 session 2 (Gate B2; notify-0 PASSED on Ty's Mac, 12-05, NOTIFY_POSTED_AND_SHOWN): TIA's notifications.
//   · `show` {id, body, at?}: one line from TIA, now or at an ISO time (a calendar trigger, so it fires with the page
//     closed), under the id `locai-tia-<id>`; the same id replaces the earlier one (an event that moved).
//   · `cancel` {id}: removes a pending or delivered one by id (an event that was deleted).
//   · `status` also names the permission for Readiness; the manifest carries the last one read.
// What reaches `show` is decided by the page: the speak-up setting, quiet hours, and never Mail text (notificationText).
// The title is always "TIA"; the body is clipped to 200 characters. `post` (the probe's fixed text) is unchanged.
// v6.8.8.6 session 3 (Gate N): clicking one opens Today. The delegate is set when the module starts (not only at the first
// show), so a click on a notification posted before this run is still heard. On a click (the default action) Senses
// sends the launcher an unsolicited broker event {kind: "clicked", id}; the launcher brings LocAI's page forward on Today,
// or opens LocAI at Today when no page is open (scripts/tai-standing/notifyClicks.mjs). Senses itself shows nothing.
//   · `pending` lists TIA's notifications still waiting to fire (their ids and times), so the page can withdraw one whose
//     event was deleted or moved, also after a reload (dueClock reconcile). Ids only; never the text.
import Foundation
import UserNotifications

/// The notification permission in the words the probe records. Pure.
func notifyPermissionName(_ s: UNAuthorizationStatus) -> String {
    switch s {
    case .notDetermined: return "not-determined"
    case .denied: return "denied"
    case .authorized: return "granted"
    case .provisional: return "provisional"
    case .ephemeral: return "ephemeral"
    @unknown default: return "unknown"
    }
}

/// Where Senses sends an unsolicited event to the launcher (set in main.swift: the runtime's `event`).
var sensesEventSink: ((String, [String: Any]) -> Void)?

/// TIA's id back from the notification's identifier (`locai-tia-<id>`). Nil for any other notification. Pure.
func tiaIdOfNotification(_ identifier: String) -> String? {
    guard identifier.hasPrefix("locai-tia-") else { return nil }
    let id = String(identifier.dropFirst("locai-tia-".count))
    return id.isEmpty ? nil : id
}

/// Shows the banner even when LocAI Senses counts as the active app (it never has a window, but macOS decides), and
/// tells the launcher when Ty clicks one of TIA's (Gate N).
final class NotifyPresenter: NSObject, UNUserNotificationCenterDelegate {
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([.banner, .list])
    }
    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                                withCompletionHandler completionHandler: @escaping () -> Void) {
        let identifier = response.notification.request.identifier
        let action = response.actionIdentifier == UNNotificationDefaultActionIdentifier ? "open" : response.actionIdentifier == UNNotificationDismissActionIdentifier ? "dismiss" : "other"
        if let id = tiaIdOfNotification(identifier), action == "open" {
            DispatchQueue.main.async { sensesEventSink?("notify", ["kind": "clicked", "id": id, "at": brokerNowMs()]) }
        }
        completionHandler()
    }
}

/// TIA's own id for a notification (letters, digits, dot, colon, dash; at most 120). Nil when unusable. Pure.
func tiaNotificationId(_ raw: Any?) -> String? {
    guard let r = raw as? String, !r.isEmpty, r.count <= 120,
          r.unicodeScalars.allSatisfy({ CharacterSet.alphanumerics.contains($0) || ".:-_".unicodeScalars.contains($0) }) else { return nil }
    return "locai-tia-\(r)"
}

final class NotifyModule: BrokerModule {
    let id = "notify"
    let version = "3"
    private let presenter = NotifyPresenter()
    private var lastPermission = "unknown"

    init() {
        UNUserNotificationCenter.current().delegate = presenter   // Gate N: heard from the start, so a click is never lost
        status { _ in }
    }

    func manifest() -> [String: Any] {
        ["id": id, "version": version, "operations": ["status", "post", "show", "cancel", "pending"], "readiness": "ready", "readinessReason": "",
         "permission": ["notifications": lastPermission] as [String: Any], "osGating": ["minimum": "26.0"], "writes": "notifications", "probeOnly": false]
    }

    func shutdown() {}

    private func status(_ done: @escaping (String) -> Void) {
        UNUserNotificationCenter.current().getNotificationSettings { s in
            let name = notifyPermissionName(s.authorizationStatus)
            DispatchQueue.main.async { self.lastPermission = name }
            done(name)
        }
    }

    /// Ask once when not yet asked; true when TIA may post.
    private func allowed(_ done: @escaping (Bool, String) -> Void) {
        status { p in
            if p == "granted" || p == "provisional" || p == "ephemeral" { done(true, p); return }
            if p != "not-determined" { done(false, p); return }
            UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { granted, _ in self.status { after in done(granted || after == "granted", after) } }
        }
    }

    func invoke(_ call: BrokerCall) {
        switch call.op {
        case "status":
            status { p in DispatchQueue.main.async { call.finish(["permission": p]) } }
        case "post":
            let center = UNUserNotificationCenter.current()
            center.delegate = presenter
            status { before in
                center.requestAuthorization(options: [.alert, .sound]) { granted, askError in
                    let askCode = (askError as NSError?)?.code
                    self.status { after in
                        guard granted || after == "granted" || after == "provisional" else {
                            var out: [String: Any] = ["before": before, "granted": false, "after": after, "posted": false]
                            if let c = askCode { out["askError"] = c }
                            DispatchQueue.main.async { call.finish(out) }
                            return
                        }
                        let content = UNMutableNotificationContent()
                        content.title = "LocAI notification check"
                        content.body = "The notify-0 probe posted this. Nothing to do."
                        let req = UNNotificationRequest(identifier: "locai-notify-0-\(Int(brokerNowMs()))", content: content, trigger: nil)
                        center.add(req) { postError in
                            var out: [String: Any] = ["before": before, "granted": granted, "after": after, "posted": postError == nil]
                            if let c = askCode { out["askError"] = c }
                            if let e = postError as NSError? { out["postError"] = e.code }
                            DispatchQueue.main.async { call.finish(out) }
                        }
                    }
                }
            }
        case "show":
            guard let nid = tiaNotificationId(call.args["id"]) else { call.fail("invalid", "A notification needs an id.", .invalid); return }
            let body = String(((call.args["body"] as? String) ?? "").prefix(200)).trimmingCharacters(in: .whitespacesAndNewlines)
            guard !body.isEmpty else { call.fail("invalid", "A notification needs a line to show.", .invalid); return }
            var when: Date? = nil
            if let at = call.args["at"] as? String {
                guard let d = parseISODate(at) else { call.fail("invalid", "The time is not an ISO date.", .invalid); return }
                when = d
            }
            let center = UNUserNotificationCenter.current()
            center.delegate = presenter
            allowed { ok, permission in
                guard ok else { DispatchQueue.main.async { call.finish(["shown": false, "scheduled": false, "permission": permission]) }; return }
                let content = UNMutableNotificationContent()
                content.title = "TIA"
                content.body = body
                var trigger: UNNotificationTrigger? = nil
                if let when, when.timeIntervalSinceNow > 1 {
                    let parts = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute, .second], from: when)
                    trigger = UNCalendarNotificationTrigger(dateMatching: parts, repeats: false)
                }
                center.removePendingNotificationRequests(withIdentifiers: [nid])
                center.add(UNNotificationRequest(identifier: nid, content: content, trigger: trigger)) { err in
                    var out: [String: Any] = ["shown": err == nil && trigger == nil, "scheduled": err == nil && trigger != nil, "permission": permission, "id": nid]
                    if let e = err as NSError? { out["postError"] = e.code }
                    DispatchQueue.main.async { call.finish(out) }
                }
            }
        case "cancel":
            guard let nid = tiaNotificationId(call.args["id"]) else { call.fail("invalid", "Which notification? It needs an id.", .invalid); return }
            let center = UNUserNotificationCenter.current()
            center.removePendingNotificationRequests(withIdentifiers: [nid])
            center.removeDeliveredNotifications(withIdentifiers: [nid])
            call.finish(["cancelled": true, "id": nid])
        case "pending":
            // Gate N: TIA's notifications still waiting to fire, ids and times only (the page reconciles them with its read).
            UNUserNotificationCenter.current().getPendingNotificationRequests { reqs in
                let items: [[String: Any]] = reqs.compactMap { r in
                    guard let id = tiaIdOfNotification(r.identifier) else { return nil }
                    var item: [String: Any] = ["id": id]
                    if let t = r.trigger as? UNCalendarNotificationTrigger, let d = t.nextTriggerDate() { item["at"] = ISO8601DateFormatter().string(from: d) }
                    return item
                }
                DispatchQueue.main.async { call.finish(["items": items]) }
            }
        default:
            call.fail("unsupported", "notify has no operation \(call.op).", .invalid)
        }
    }
}
