import BackgroundTasks
import TIAKit
import UIKit
import UserNotifications

/// Without a paid Apple account no server may wake this app, so iOS does it when it likes (now and then, not at once). It asks the Mac what waits, and says only that something does.
@MainActor enum Notices {
  static let task = "\(Bundle.main.bundleIdentifier ?? "tia").look"
  static var on: Bool { get { UserDefaults.standard.bool(forKey: "notices") } set { UserDefaults.standard.set(newValue, forKey: "notices") } }
  static func turn(_ want: Bool) async -> Bool {
    if want { on = (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])) == true } else { on = false; BGTaskScheduler.shared.cancelAllTaskRequests(); try? await UNUserNotificationCenter.current().setBadgeCount(0) }
    if on { next() }; return on
  }
  static func next() { guard on else { return }; let r = BGAppRefreshTaskRequest(identifier: task); r.earliestBeginDate = Date(timeIntervalSinceNow: 15 * 60); try? BGTaskScheduler.shared.submit(r) }
  /// What he has already seen, or been told of.
  static func seen(_ s: HerState) { UserDefaults.standard.set(ids(s), forKey: "seen"); if on { UNUserNotificationCenter.current().setBadgeCount(0) } }
  private static func ids(_ s: HerState) -> [String] { s.approvals.map { "a:\($0.requestId)" } + s.needs.map { "n:\($0.id)" } + s.notices.map { "t:\($0.id)" } }
  static func look() async {
    // The app's own line, never a second one: the Mac gives a phone one, and would end a talk on the first.
    next(); guard on, let h = App.shared.home, App.shared.talking.phase == .off else { return }; h.wake()
    let until = Date(timeIntervalSinceNow: 20); while Date() < until, !Task.isCancelled, !(h.ready && h.state.epoch != nil) { try? await Task.sleep(for: .milliseconds(200)) }
    guard h.ready else { return }; try? await Task.sleep(for: .seconds(1))
    let old = Set(UserDefaults.standard.stringArray(forKey: "seen") ?? []), fresh = ids(h.state).filter { !old.contains($0) }; guard !fresh.isEmpty else { return }
    UserDefaults.standard.set(ids(h.state), forKey: "seen")
    let asks = fresh.filter { !$0.hasPrefix("t:") }.count, c = UNMutableNotificationContent()
    c.title = "TIA"; c.body = asks > 0 ? (asks == 1 ? "One thing needs you, boss." : "\(asks) things need you, boss.") : "I have something to tell you."; c.sound = .default; c.badge = NSNumber(value: h.state.waits.decisions.count)
    try? await UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: "look", content: c, trigger: nil))
  }
}
