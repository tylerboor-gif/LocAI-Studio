// LocAI v6.8.8.7 session 4 (Gate H2) — module "media" in LocAI Senses.app: play, pause, next and previous in Music, TV and
// Spotify, through each app's own scripting, run by the one runner (Shared/AppleScriptRunner.swift, also Mail's).
//
//   control {app: "music" | "tv" | "spotify", action: "play" | "pause" | "next" | "previous"} → {done: true, app, action}
//
// Nothing else in those apps: no search, no playlists, no volume, no library. The four scripts are written here, one line
// each; no part of a script comes from a caller or a model. macOS asks Ty once per app the first time (Info.plist's
// NSAppleEventsUsageDescription says what she does in each). Who may do this, and whether she asks first, is LocAI's
// governed dispatcher's decision.
import Foundation

/// The apps and their scripting names.
let MEDIA_APPS: [String: String] = ["music": "Music", "tv": "TV", "spotify": "Spotify"]
/// The four verbs, as each app's scripting spells them.
let MEDIA_VERBS: [String: String] = ["play": "play", "pause": "pause", "next": "next track", "previous": "previous track"]

/// The one script for an app and an action, or nil. Pure.
func mediaScript(app: String, action: String) -> String? {
    guard let name = MEDIA_APPS[app], let verb = MEDIA_VERBS[action] else { return nil }
    return "tell application \(appleScriptLiteral(name)) to \(verb)"
}

final class MediaModule: BrokerModule {
    let id = "media"
    let version = "1"
    private let queue = DispatchQueue(label: "locai.senses.media", qos: .userInitiated)

    func manifest() -> [String: Any] {
        ["id": id, "version": version, "operations": ["control"], "apps": Array(MEDIA_APPS.keys).sorted(), "actions": Array(MEDIA_VERBS.keys).sorted(),
         "readiness": "ready", "readinessReason": "", "permission": ["automation": "asked-on-first-use, once per app"], "osGating": ["minimum": "26.0"], "writes": "play-pause-next-previous-only"]
    }
    func shutdown() {}

    func invoke(_ call: BrokerCall) {
        guard call.op == "control" else { call.fail("unknown-op", "media has no operation \(call.op).", .invalid); return }
        let app = (call.args["app"] as? String ?? "").lowercased(), action = (call.args["action"] as? String ?? "").lowercased()
        guard let source = mediaScript(app: app, action: action), let name = MEDIA_APPS[app] else {
            call.fail("invalid", "She can play, pause, skip or go back in Music, TV or Spotify only.", .invalid); return
        }
        // Scripts can take a moment (an app starting): off the main thread, the answer back on it, as Mail's reads.
        queue.async {
            let r = runAppleScript(source)
            DispatchQueue.main.async {
                if r.failure != nil { call.fail("script", "LocAI could not prepare that for \(name).", .error); return }
                if r.automationRefused { call.fail("permission", "macOS has not allowed LocAI Senses to control \(name). Allow it in System Settings › Privacy & Security › Automation › LocAI Senses › \(name).", .denied); return }
                if let n = r.errorNumber { call.fail("media-error", "\(name) could not do that (\(n)).", .error); return }
                call.finish(["done": true, "app": app, "action": action], receiptExtra: ["count": 1])
            }
        }
    }
}
