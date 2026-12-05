// LocAI v6.8.8.6 Gate V (V3) — module "notify" in LocAI Senses.app, PROBE ONLY (notify-0): can a LocAI app with no paid
// Apple developer account ask for notification permission and post one local notification?
// Why Senses: it is the LocAI app that already asks macOS for permissions (Calendars, Reminders, Contacts, the camera),
// it has a bundle id (local.locai.senses) and runs whenever LocAI does; Voice runs only during a conversation and its
// prompts belong to the microphone. Signed with LocAI's own free identity or ad hoc (build.mjs), never Developer ID.
// Fixed text only: nothing of Ty's is put in the notification, and nothing calls this but the notify-0 probe (no TIA
// capability is declared for it). "Posted" means macOS accepted the request (add() returned no error), not that a banner
// was shown: Focus or the app's notification style can hide it, so the probe asks Ty.
// VERIFY on the owner's Mac (macOS 26): first post asks for permission once; Allow → a banner from "LocAI Senses".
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

/// Shows the banner even when LocAI Senses counts as the active app (it never has a window, but macOS decides).
final class NotifyPresenter: NSObject, UNUserNotificationCenterDelegate {
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([.banner, .list])
    }
}

final class NotifyModule: BrokerModule {
    let id = "notify"
    let version = "1"
    private let presenter = NotifyPresenter()

    func manifest() -> [String: Any] {
        ["id": id, "version": version, "operations": ["status", "post"], "readiness": "ready", "readinessReason": "",
         "permission": [:] as [String: Any], "osGating": ["minimum": "26.0"], "writes": "none", "probeOnly": true]
    }

    func shutdown() {}

    private func status(_ done: @escaping (String) -> Void) {
        UNUserNotificationCenter.current().getNotificationSettings { s in done(notifyPermissionName(s.authorizationStatus)) }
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
        default:
            call.fail("unsupported", "notify has no operation \(call.op).", .invalid)
        }
    }
}
