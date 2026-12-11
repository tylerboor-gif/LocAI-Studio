// LocAI v6.8.8.7 session 4 (Gate H2) — module "media" in LocAI Senses.app: play, pause, next and previous in Music, TV and
// Spotify, through each app's own scripting, run by the one runner (Shared/AppleScriptRunner.swift, also Mail's).
//
//   control {app: "music" | "tv" | "spotify", action: "play" | "pause" | "next" | "previous"} → {done: true, app, action}
//   v6.8.8.8 session 3 (Gate C2): something he names, from his library.
//   play {app: "music" | "spotify", what, kind: "artist" | "album" | "song" | "playlist" | "unsure"}
//        → {played: true, title, artist}  (Music played it from his library)
//        | {played: false, searched: true} (not in his library, or Spotify: the app's own search for it was opened)
//
// Nothing else in those apps: no volume, no edits to his library or playlists. The scripts are written here; the only part
// that comes from a caller is what he named to play, and it enters a script only as a quoted text literal
// (appleScriptLiteral), at most 120 characters on one line, to find it in his library. macOS asks Ty once per app the
// first time (Info.plist's NSAppleEventsUsageDescription says what she does in each). Who may do this, and whether she asks first, is LocAI's
// governed dispatcher's decision.
import AppKit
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

/// C2: what he named to play, as it may be searched for: one line, at most 120 characters, else nil. Pure.
func playTerm(_ s: String) -> String? {
    let t = s.components(separatedBy: .controlCharacters).joined(separator: " ").split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
    return t.isEmpty || t.count > 120 ? nil : t
}
/// C2: Music's search, limited to what he named (artists, albums, songs), or all. Pure.
let MUSIC_ONLY: [String: String] = ["artist": " only artists", "album": " only albums", "song": " only songs"]
/// C2: the one script that plays `term` from his Music library: a playlist by its name first (for a playlist, or unsure),
/// then the library's own search; it returns the track's name and artist, or "" when nothing was found. Pure.
func musicPlayScript(term: String, kind: String) -> String {
    let t = appleScriptLiteral(term), only = MUSIC_ONLY[kind] ?? ""
    let playlist = kind == "playlist" || kind == "unsure"
        ? "set ps to (every user playlist whose name is \(t))\n  if ps is not {} then\n    play item 1 of ps\n    return \"playlist\" & tab & (name of item 1 of ps) & tab & \"\"\n  end if\n  " : ""
    return "tell application \"Music\"\n  \(playlist)set found to (search library playlist 1 for \(t)\(only))\n  if found is {} then return \"\"\n  play item 1 of found\n  return \"track\" & tab & (name of item 1 of found) & tab & (artist of item 1 of found)\nend tell"
}
/// C2: the app's own search page for `term`, opened by macOS as a link is. Pure.
func playSearchURL(app: String, term: String) -> URL? {
    guard let q = term.addingPercentEncoding(withAllowedCharacters: .alphanumerics) else { return nil }
    return app == "spotify" ? URL(string: "spotify:search:\(q)") : URL(string: "music://music.apple.com/search?term=\(q)")
}

final class MediaModule: BrokerModule {
    let id = "media"
    let version = "1"
    private let queue = DispatchQueue(label: "locai.senses.media", qos: .userInitiated)

    func manifest() -> [String: Any] {
        ["id": id, "version": version, "operations": ["control", "play"], "apps": Array(MEDIA_APPS.keys).sorted(), "actions": Array(MEDIA_VERBS.keys).sorted(),
         "readiness": "ready", "readinessReason": "", "permission": ["automation": "asked-on-first-use, once per app"], "osGating": ["minimum": "26.0"], "writes": "play-pause-next-previous-and-play-something-named-only"]
    }
    func shutdown() {}

    func invoke(_ call: BrokerCall) {
        if call.op == "play" { play(call); return }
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

    /// C2: something he named. Music: from his library by its own scripting, else its search; Spotify: its search.
    private func play(_ call: BrokerCall) {
        let app = (call.args["app"] as? String ?? "").lowercased(), kind = (call.args["kind"] as? String ?? "unsure").lowercased()
        guard app == "music" || app == "spotify", let term = playTerm(call.args["what"] as? String ?? ""), ["artist", "album", "song", "playlist", "unsure"].contains(kind) else {
            call.fail("invalid", "She can play something you name in Music or Spotify only.", .invalid); return
        }
        let name = MEDIA_APPS[app] ?? app
        let search = {
            guard let url = playSearchURL(app: app, term: term) else { call.fail("invalid", "That could not be searched for.", .invalid); return }
            NSWorkspace.shared.open(url, configuration: NSWorkspace.OpenConfiguration()) { _, error in
                DispatchQueue.main.async {
                    if let error { call.fail("open-failed", "\(name)'s search did not open: \(error.localizedDescription)", .error); return }
                    call.finish(["played": false, "searched": true, "app": app], receiptExtra: ["count": 0])
                }
            }
        }
        if app == "spotify" { search(); return }
        queue.async {
            let r = runAppleScript(musicPlayScript(term: term, kind: kind))
            DispatchQueue.main.async {
                if r.failure != nil { call.fail("script", "LocAI could not prepare that for \(name).", .error); return }
                if r.automationRefused { call.fail("permission", "macOS has not allowed LocAI Senses to control \(name). Allow it in System Settings › Privacy & Security › Automation › LocAI Senses › \(name).", .denied); return }
                if let n = r.errorNumber { call.fail("media-error", "\(name) could not do that (\(n)).", .error); return }
                let parts = (r.descriptor?.stringValue ?? "").components(separatedBy: "\t")
                guard parts.count >= 2, !parts[1].isEmpty else { search(); return }   // not in his library: its search
                call.finish(["played": true, "app": app, "title": parts[1], "artist": parts.count > 2 ? parts[2] : ""], receiptExtra: ["count": 1])
            }
        }
    }
}
