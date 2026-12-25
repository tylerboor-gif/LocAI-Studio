// LocAI v6.8.8.7 session 4 (Gate H2) — module "media" in LocAI Senses.app: play, pause, next and previous in Music, TV and
// Spotify, through each app's own scripting, run by the one runner (Shared/AppleScriptRunner.swift, also Mail's).
//
//   control {app: "music" | "tv" | "spotify", action: "play" | "pause" | "next" | "previous"} → {done: true, app, action}
//   v6.8.8.8 session 3 (Gate C2): something he names, from his library.
//   play {app: "music" | "spotify", what, kind: "artist" | "album" | "song" | "playlist" | "unsure"}
//        → {played: true, title, artist, state: "playing"}  (Music is playing what it found in his library)
//        | {played: false, found: true, title, artist, state, cloudStatus?} (v6.8.8.8 s6, T2: found, and it did not start)
//        | {played: false, searched: true} (not in his library, or Spotify: the app's own search for it was opened)
//   v6.8.8.8 session 9 (Y3, Y5): library {has?: name, top?: true} → {compiled, readable, names, has?, top?} (MusicLibrary.swift).
//   v6.8.8.8 session 9A (C1 to C3): library {anyOf: [names]} → {…, match}; `has` adds `canonical`; play {…, library: true}
//   asks Music for the library's own spelling and answers {…, name, matchedBy: "exact" | "near" | "none"}.
//   v6.8.8.8 session 6 (T2). Cause (Ty's conversation of 12-11: "Playing …" recorded done and nothing played, the track not
//   authorised on this Mac): play asked Music to play item 1 and returned its name without reading what Music then did. Now
//   after `play` the script waits up to three seconds for Music to say it is playing, then reads the player's state and
//   whether the current track (or playlist) is the one it asked for; it is "played" only then. A `control` play reads the
//   player's state the same way ({done: false, state} when it did not start).
//
//   v6.8.8.8 session 8 (X1). Cause (Ty's first spoken run, 12-12, export tai-mxkzt9t4-lno0rp): two plays whose library match
//   was an album not on this Mac (and read as a song) each held this module's one serial queue for Music's 120-second Apple
//   Event timeout, inside an NSAppleScript that cannot be cancelled; the page said "it timed out" and the third play, queued
//   behind both, started minutes later during another turn. Now every script here runs as its own child osascript
//   (Shared/AppleScriptRunner.swift runOsaScript): each Apple Event bounded by `with timeout of MEDIA_EVENT_TIMEOUT_SECONDS`,
//   the child ended at MEDIA_SCRIPT_DEADLINE_MS (scripts/tai-native/media-limits.mjs, held equal by a test). No queue: a newer
//   media command ends a play still running ("superseded"), so nothing he asked for earlier starts late and nothing waits
//   behind it; Stop or the page's deadline ends it too. A play that ran out of time opens Music's search for it, as a name
//   not in his library does, and says `timedOut`. A typed search (only songs, artists or albums) that finds nothing searches
//   the whole library once before Music's search page (an artist read as a song still matches).
//   play → … | {played: false, searched: true, timedOut: true} (it did not start in time; Music's search was opened)
//   v6.8.8.13 s1: play {…, search: false} → … | {played: false, searched: false, notLookedUp: true, timedOut} (his library only)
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

/// C2: what he named to play, as it may be searched for: one line, at most 120 characters, else nil. Pure.
func playTerm(_ s: String) -> String? {
    let t = s.components(separatedBy: .controlCharacters).joined(separator: " ").split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
    return t.isEmpty || t.count > 120 ? nil : t
}
/// X1: the bound on one media script (scripts/tai-native/media-limits.mjs MEDIA_SCRIPT_LIMITS; a test holds them equal).
let MEDIA_EVENT_TIMEOUT_SECONDS = 8
let MEDIA_SCRIPT_DEADLINE_MS = 10_000
let MEDIA_KILL_GRACE_MS = 1_000
/// s10Z (F4): the bound on starting an app that was not running at the call (media-limits.mjs MEDIA_LAUNCH_LIMITS, held equal).
let MEDIA_LAUNCH_EVENT_TIMEOUT_SECONDS = 12
let MEDIA_LAUNCH_DEADLINE_MS = 14_000
/// s10Z (F4): the apps by bundle id, to see whether one is running before a play (the process table, as her hands read it).
let MEDIA_APP_BUNDLES: [String: String] = ["music": "com.apple.Music", "tv": "com.apple.TV", "spotify": "com.spotify.client"]
/// v6.8.8.13 s1 (A3): the budget of the first script to an app that has not answered this build yet: macOS may be asking Ty
/// (media-limits.mjs MEDIA_FIRST_GRANT_LIMITS has the cause; a test holds these equal).
let MEDIA_FIRST_GRANT_EVENT_TIMEOUT_SECONDS = 30
let MEDIA_FIRST_GRANT_DEADLINE_MS = 32_000
struct MediaBudget: Equatable { let first: Bool; let eventSeconds: Int; let deadlineMs: Int }
/// The budget of one script to `app` ("music", "tv", "spotify"): the first-grant one until it has answered this build. Pure.
func mediaBudget(_ app: String, confirmed: [String], launch: Bool = false) -> MediaBudget {
    guard let bundle = MEDIA_APP_BUNDLES[app], confirmed.contains(bundle) else { return MediaBudget(first: true, eventSeconds: MEDIA_FIRST_GRANT_EVENT_TIMEOUT_SECONDS, deadlineMs: MEDIA_FIRST_GRANT_DEADLINE_MS) }
    return launch ? MediaBudget(first: false, eventSeconds: MEDIA_LAUNCH_EVENT_TIMEOUT_SECONDS, deadlineMs: MEDIA_LAUNCH_DEADLINE_MS)
        : MediaBudget(first: false, eventSeconds: MEDIA_EVENT_TIMEOUT_SECONDS, deadlineMs: MEDIA_SCRIPT_DEADLINE_MS)
}
/// What he is told when macOS's question was not answered in time (media-limits.mjs mediaPendingLine). Pure.
func mediaPendingLine(_ name: String) -> String { "macOS may be asking whether LocAI Senses may control \(name). Choose Allow there, or allow it in System Settings › Privacy & Security › Automation › LocAI Senses, then ask again." }
/// s10Z (F4): the script that starts an app and waits until it answers (Music: until its library answers), bounded on its
/// own. Pure.
func mediaLaunchScript(app: String, seconds: Int) -> String {
    let ready = app == "Music" ? "get name of library playlist 1" : "get name"
    return "tell application \(appleScriptLiteral(app))\n  with timeout of \(seconds) seconds\n  launch\n  \(ready)\n  end timeout\nend tell"
}
/// X1: a script's body inside `with timeout`, so no one Apple Event to the app waits longer than the bound. Pure.
func boundedScript(app: String, seconds: Int, body: String) -> String {
    "tell application \(appleScriptLiteral(app))\n  with timeout of \(seconds) seconds\n  \(body)\n  end timeout\nend tell"
}
/// C2: Music's search, limited to what he named (artists, albums, songs), or all. Pure.
let MUSIC_ONLY: [String: String] = ["artist": " only artists", "album": " only albums", "song": " only songs"]
/// T2: wait up to three seconds for the app to say it is playing (an app that was closed takes a moment). Pure text.
/// v6.8.8.9 s6 (M1): an app this play started waits to the end of the play's Apple Event bound (media-limits.mjs
/// MEDIA_PLAYING_WAIT; a test holds these equal).
let MEDIA_PLAYING_WAIT_USUAL_SECONDS = 3
let MEDIA_PLAYING_WAIT_AFTER_LAUNCH_SECONDS = 7
func playingWait(seconds: Int) -> String { "repeat \(max(1, seconds * 5)) times\n    if player state is playing then exit repeat\n    delay 0.2\n  end repeat" }
/// v6.8.8.9 s7 (H4). Cause (Ty's 12-18 play with Music closed: found, state "paused", wait 7 s): Music took the track and not
/// the play, and `play want` was sent once. While the player is paused or stopped on what was asked for (`onWanted`, an
/// AppleScript condition), `play` is sent again, at most once a second (every fifth read 0.2 s apart), to the end of the
/// bound; `sent` counts every play sent, the first included. Pure text.
func playingWaitAgain(seconds: Int, onWanted: String) -> String {
    "set sent to 1\n  set k to 0\n  repeat \(max(1, seconds * 5)) times\n    if player state is playing then exit repeat\n    set k to k + 1\n    if k mod 5 is 0 and (player state is paused or player state is stopped) then\n      set again to false\n      try\n        if \(onWanted) then set again to true\n      end try\n      if again then\n        play\n        set sent to sent + 1\n      end if\n    end if\n    delay 0.2\n  end repeat"
}
let PLAYING_WAIT = playingWait(seconds: MEDIA_PLAYING_WAIT_USUAL_SECONDS)
/// C2: the one script that plays `term` from his Music library: a playlist by its name first (for a playlist, or unsure),
/// then the library's own search. T2: then it reads what Music did. It returns, tab-separated, the kind, the name, the
/// artist, the player's state, whether the current track (or playlist) is the one it asked for ("1" or "0"), and the track's
/// cloud status (Music's own word for a track it cannot play, if any); or "" when nothing was found. Pure.
func musicPlayScript(term: String, kind: String, seconds: Int, waitSeconds: Int = MEDIA_PLAYING_WAIT_USUAL_SECONDS) -> String {
    let t = appleScriptLiteral(term), only = MUSIC_ONLY[kind] ?? ""
    // M1: longer when this play started Music. s7 (H4): a play that lands paused on what was asked for is sent again.
    let PLAYLIST_WAIT = playingWaitAgain(seconds: waitSeconds, onWanted: "(name of current playlist) is (name of want)")
    let TRACK_WAIT = playingWaitAgain(seconds: waitSeconds, onWanted: "(persistent ID of current track) is (persistent ID of want)")
    let playlist = kind == "playlist" || kind == "unsure"
        ? "set ps to (every user playlist whose name is \(t))\n  if ps is not {} then\n    set want to item 1 of ps\n    play want\n    \(PLAYLIST_WAIT)\n    set same to \"0\"\n    try\n      if (name of current playlist) is (name of want) then set same to \"1\"\n    end try\n    return \"playlist\" & tab & (name of want) & tab & \"\" & tab & (player state as text) & tab & same & tab & \"\" & tab & sent\n  end if\n  " : ""
    // X1: a typed search that finds nothing searches the whole library once (an artist read as a song still matches).
    let wider = only.isEmpty ? "" : "if found is {} then set found to (search library playlist 1 for \(t))\n  "
    return boundedScript(app: "Music", seconds: seconds, body: "\(playlist)set found to (search library playlist 1 for \(t)\(only))\n  \(wider)if found is {} then return \"\"\n  set want to item 1 of found\n  play want\n  \(TRACK_WAIT)\n  set same to \"0\"\n  try\n    if (persistent ID of current track) is (persistent ID of want) then set same to \"1\"\n  end try\n  set cs to \"\"\n  try\n    set cs to (cloud status of want as text)\n  end try\n  return \"track\" & tab & (name of want) & tab & (artist of want) & tab & (player state as text) & tab & same & tab & cs & tab & sent")
}
/// T2: a control's script; for play, it then waits for the app to say it is playing and returns the player's state. Pure.
func mediaControlScript(app: String, action: String, seconds: Int) -> String? {
    guard let name = MEDIA_APPS[app], let verb = MEDIA_VERBS[action] else { return nil }
    if action != "play" { return boundedScript(app: name, seconds: seconds, body: verb) }
    return boundedScript(app: name, seconds: seconds, body: "play\n  \(PLAYING_WAIT)\n  return (player state as text)")
}
/// T2: what a play script returned, read: whether it is playing what was asked for. Pure.
func playOutcome(_ parts: [String]) -> (playing: Bool, state: String, cloudStatus: String, sent: Int) {
    let state = parts.count > 3 ? parts[3] : "", same = parts.count > 4 && parts[4] == "1"
    return (state == "playing" && same, state, parts.count > 5 ? parts[5] : "", parts.count > 6 ? max(1, Int(parts[6].trimmingCharacters(in: .whitespacesAndNewlines)) ?? 1) : 1)   // s7 (H4): plays sent
}
/// C2: the app's own search page for `term`, opened by macOS as a link is. Pure.
func playSearchURL(app: String, term: String) -> URL? {
    guard let q = term.addingPercentEncoding(withAllowedCharacters: .alphanumerics) else { return nil }
    return app == "spotify" ? URL(string: "spotify:search:\(q)") : URL(string: "music://music.apple.com/search?term=\(q)")
}

final class MediaModule: BrokerModule {
    let id = "media"
    let version = "1"
    /// X1: the media script now running (main queue), ended by the next media command so nothing he asked for earlier
    /// starts late and nothing waits behind it.
    private var running: OsaRun?
    /// A3: which of the three apps have answered this build of LocAI Senses (AutomationGrants.swift).
    private let grants = AutomationGrants(file: "media-automation.json", apps: Set(MEDIA_APP_BUNDLES.values))

    func manifest() -> [String: Any] {
        ["id": id, "version": version, "operations": ["control", "play", "library", "state"], "apps": Array(MEDIA_APPS.keys).sorted(), "actions": Array(MEDIA_VERBS.keys).sorted(),
         "readiness": "ready", "readinessReason": "", "permission": ["automation": "asked-on-first-use, once per app"], "osGating": ["minimum": "26.0"], "writes": "play-pause-next-previous-and-play-something-named-only"]
    }
    func shutdown() { running?.end("stopped", graceMs: MEDIA_KILL_GRACE_MS); running = nil }

    /// X1: run one media script as its own child, bounded; the one before it, if still running, is ended first. Main queue.
    /// A3: `source` is given its budget's event bound; `asked`: whether this answer came from the app itself; `done` is told
    /// whether the budget was the first-grant one.
    private func run(_ call: BrokerCall, app: String, launch: Bool = false, asked: @escaping (OsaOutcome) -> Bool = { _ in true }, _ source: (Int) -> String, _ done: @escaping (OsaOutcome, Bool) -> Void) {
        let budget = mediaBudget(app, confirmed: grants.confirmed, launch: launch)
        running?.end("stopped", graceMs: MEDIA_KILL_GRACE_MS)
        var mine: OsaRun?
        mine = runOsaScript(source(budget.eventSeconds), deadlineMs: budget.deadlineMs, graceMs: MEDIA_KILL_GRACE_MS) { [weak self] o in
            if let self {
                if let m = mine, self.running === m { self.running = nil }
                if let bundle = MEDIA_APP_BUNDLES[app] { self.grants.note(bundle, o, asked: asked(o)) }
            }
            done(o, budget.first)
        }
        running = mine
        call.onCancel = { mine?.end("stopped", graceMs: MEDIA_KILL_GRACE_MS) }
    }
    /// s10Z (F4): when the app was not running at the call, start it and wait until it answers, within its own bound
    /// (MEDIA_LAUNCH_DEADLINE_MS); then `then` runs with the play's own clock. `launched` is how long it took (-1: it was
    /// running). Out of time, `then` is not run and `late` is (the play did not start). Main queue.
    private func ready(_ call: BrokerCall, app: String, _ late: @escaping () -> Void, then: @escaping (Int) -> Void) {
        guard let bundle = MEDIA_APP_BUNDLES[app], let name = MEDIA_APPS[app] else { then(-1); return }
        DispatchQueue.global(qos: .userInitiated).async {
            let up = handsRunningApps().contains { $0.target.bundleId == bundle }
            DispatchQueue.main.async {
                if up { then(-1); return }
                let started = brokerNowMs()
                self.run(call, app: app, launch: true, { mediaLaunchScript(app: name, seconds: $0) }) { r, first in
                    if self.answered(call, r, name, first: first) { return }
                    if r.timedOut || r.eventTimedOut { late(); return }
                    then(Int(brokerNowMs() - started))
                }
            }
        }
    }
    /// X1: what every media script's outcome means before its own reading; true when the call is answered here.
    /// A3: out of time on an app's first script this build: macOS may still be asking him, so that is what is said.
    private func answered(_ call: BrokerCall, _ r: OsaOutcome, _ name: String, first: Bool) -> Bool {
        if r.failure != nil { call.fail("script", "LocAI could not run that for \(name).", .error); return true }
        if r.stopped { call.fail("superseded", "A newer command to \(name) took its place.", .cancelled); return true }
        if r.automationRefused { call.fail("permission", "macOS has not allowed LocAI Senses to control \(name). Allow it in System Settings › Privacy & Security › Automation › LocAI Senses › \(name).", .denied); return true }
        if first && (r.timedOut || r.eventTimedOut) { call.fail("AUTOMATION_PENDING", mediaPendingLine(name), .denied); return true }
        return false
    }

    func invoke(_ call: BrokerCall) {
        if call.op == "play" { play(call); return }
        if call.op == "library" { library(call); return }
        if call.op == "state" { state(call); return }
        guard call.op == "control" else { call.fail("unknown-op", "media has no operation \(call.op).", .invalid); return }
        let app = (call.args["app"] as? String ?? "").lowercased(), action = (call.args["action"] as? String ?? "").lowercased()
        guard let name = MEDIA_APPS[app], MEDIA_VERBS[action] != nil else {
            call.fail("invalid", "She can play, pause, skip or go back in Music, TV or Spotify only.", .invalid); return
        }
        // s10Z (F4): a play press in an app that was not running starts it first, then the press runs on its own clock.
        let press = { (launchedMs: Int) in self.run(call, app: app, { mediaControlScript(app: app, action: action, seconds: $0) ?? "" }) { r, first in
            if self.answered(call, r, name, first: first) { return }
            // X1: out of time: a play press did not start; any other press did not happen.
            if r.timedOut || r.eventTimedOut {
                if action == "play" { call.finish(["done": false, "app": app, "action": action, "state": "", "timedOut": true], receiptExtra: ["count": 0]); return }
                call.fail("media-timeout", "\(name) did not answer in time.", .error); return
            }
            if let n = r.errorNumber { call.fail("media-error", "\(name) could not do that (\(n)).", .error); return }
            // T2: a play is done only when the app says it is playing.
            if action == "play" {
                let state = r.text
                call.finish(["done": state == "playing", "app": app, "action": action, "state": state, "launchedMs": launchedMs], receiptExtra: ["count": state == "playing" ? 1 : 0]); return
            }
            call.finish(["done": true, "app": app, "action": action], receiptExtra: ["count": 1])
        } }
        if action == "play" { ready(call, app: app, { call.finish(["done": false, "app": app, "action": action, "state": "", "timedOut": true, "launchTimedOut": true], receiptExtra: ["count": 0]) }, then: press) }
        else { press(-1) }
    }

    /// v6.8.8.8 s9 (Y3, Y5): his Music library, read-only (MusicLibrary.swift): whether a name is his (`has`), and the top
    /// names for the words to expect (`top`). The page asks only when his pill is on. Counts only in the receipt.
    /// v6.8.8.9 s6 (M1b): what the player is doing now: read only, and never starting the app (an app not running answers
    /// `running: false`). Used to close a play whose turn ended while it ran with its real outcome. Main queue.
    private func state(_ call: BrokerCall) {
        let app = (call.args["app"] as? String ?? "").lowercased()
        guard let name = MEDIA_APPS[app], app != "tv" else { call.fail("invalid", "She can read the player of Music or Spotify only.", .invalid); return }
        let source = { (seconds: Int) in "if application \(appleScriptLiteral(name)) is running then\n  tell application \(appleScriptLiteral(name))\n    with timeout of \(seconds) seconds\n      set t to \"\"\n      set a to \"\"\n      try\n        set t to name of current track\n        set a to artist of current track\n      end try\n      return \"1\" & tab & (player state as text) & tab & t & tab & a\n    end timeout\n  end tell\nend if\nreturn \"0\"" }
        // "0" is this script's own look, before the app is asked anything: it says nothing about the permission.
        run(call, app: app, asked: { $0.text != "0" }, source) { r, first in
            if self.answered(call, r, name, first: first) { return }
            if r.timedOut || r.eventTimedOut { call.fail("media-timeout", "\(name) did not answer in time.", .error); return }
            let p = r.text.trimmingCharacters(in: .whitespacesAndNewlines).components(separatedBy: "\t")
            call.finish(["app": app, "running": p.first == "1", "state": p.count > 1 ? p[1] : "", "title": p.count > 2 ? p[2] : "", "artist": p.count > 3 ? p[3] : ""], receiptExtra: ["count": 0])
        }
    }
    private func library(_ call: BrokerCall) {
        let has = (call.args["has"] as? String).map { String($0.prefix(120)) }, top = (call.args["top"] as? Bool) == true
        // s9A (C2): the first of several candidates (his sentence's runs of words) that is in his library.
        let anyOf: [String]? = (call.args["anyOf"] as? [Any]).map { given in given.compactMap { item in item as? String }.prefix(LIBRARY_ANY_OF_MAX).map { name in String(name.prefix(120)) } }
        DispatchQueue.global(qos: .userInitiated).async {
            let out = musicLibraryAnswer(has: has, anyOf: anyOf, top: top)
            DispatchQueue.main.async { call.finish(out, receiptExtra: ["count": (out["names"] as? Int) ?? 0]) }
        }
    }

    /// C2: something he named. Music: from his library by its own scripting, else its search; Spotify: its search.
    /// s9A (C1, C3): with `library: true` (his pill "Use my Music library's names" is on), Music is asked for the library's
    /// own spelling of the name (exact by nameFold, else the one near name), never his recognizer's commas; the answer
    /// says which (`name`, `matchedBy`), so her line names what played.
    private func play(_ call: BrokerCall) {
        let app = (call.args["app"] as? String ?? "").lowercased(), kind = (call.args["kind"] as? String ?? "unsure").lowercased()
        guard app == "music" || app == "spotify", let said = playTerm(call.args["what"] as? String ?? ""), ["artist", "album", "song", "playlist", "unsure"].contains(kind) else {
            call.fail("invalid", "She can play something you name in Music or Spotify only.", .invalid); return
        }
        guard app == "music", (call.args["library"] as? Bool) == true else { playNamed(call, app: app, kind: kind, term: said, matchedBy: nil); return }
        DispatchQueue.global(qos: .userInitiated).async {
            let resolved = musicPlayName(said)
            DispatchQueue.main.async { self.playNamed(call, app: app, kind: kind, term: playTerm(resolved.name) ?? said, matchedBy: resolved.matchedBy) }
        }
    }
    private func playNamed(_ call: BrokerCall, app: String, kind: String, term: String, matchedBy: String?) {
        let name = MEDIA_APPS[app] ?? app
        let named: [String: Any] = matchedBy.map { m -> [String: Any] in ["name": term, "matchedBy": m] } ?? [:]
        let tag: ([String: Any]) -> [String: Any] = { fields in fields.merging(named) { kept, _ in kept } }
        // v6.8.8.13 s1 (Gate 0.3): with `search: false` (Zero-egress is on) nothing is looked up online: his library only.
        let mayLookUp = (call.args["search"] as? Bool) != false
        let search = { (timedOut: Bool) in
            guard mayLookUp else {
                call.finish(tag(["played": false, "searched": false, "notLookedUp": true, "timedOut": timedOut, "app": app]), receiptExtra: ["count": 0]); return
            }
            guard let url = playSearchURL(app: app, term: term) else { call.fail("invalid", "That could not be searched for.", .invalid); return }
            NSWorkspace.shared.open(url, configuration: NSWorkspace.OpenConfiguration()) { _, error in
                DispatchQueue.main.async {
                    if let error { call.fail("open-failed", "\(name)'s search did not open: \(error.localizedDescription)", .error); return }
                    var out = tag(["played": false, "searched": true, "app": app])
                    if timedOut { out["timedOut"] = true }
                    call.finish(out, receiptExtra: ["count": 0])
                }
            }
        }
        if app == "spotify" { running?.end("stopped", graceMs: MEDIA_KILL_GRACE_MS); search(false); return }
        // s10Z (F4): Music not running at the call is started and answered first (its own bound); the play's clock starts then.
        ready(call, app: app, { search(true) }) { launchedMs in
        let launched: [String: Any] = launchedMs >= 0 ? ["launchedMs": launchedMs] : [:]
        // M1: the play's own numbers: how long Music took to start (when this play started it) and the wait for "playing".
        let waitSeconds = launchedMs >= 0 ? MEDIA_PLAYING_WAIT_AFTER_LAUNCH_SECONDS : MEDIA_PLAYING_WAIT_USUAL_SECONDS
        let tagged: ([String: Any]) -> [String: Any] = { fields in tag(fields).merging(launched) { kept, _ in kept }.merging(["playingWaitSeconds": waitSeconds]) { kept, _ in kept } }
        self.run(call, app: app, { musicPlayScript(term: term, kind: kind, seconds: $0, waitSeconds: waitSeconds) }) { r, first in
            if self.answered(call, r, name, first: first) { return }
            // X1: it did not start within the bound (a match not on this Mac, or Music not answering): its search, at once.
            if r.timedOut || r.eventTimedOut { search(true); return }
            if let n = r.errorNumber { call.fail("media-error", "\(name) could not do that (\(n)).", .error); return }
            let parts = r.text.components(separatedBy: "\t")
            guard parts.count >= 2, !parts[1].isEmpty else { search(false); return }   // not in his library: its search
            // T2: found; played only when Music is playing it.
            let o = playOutcome(parts), artist = parts.count > 2 ? parts[2] : ""
            if o.playing { call.finish(tagged(["played": true, "app": app, "title": parts[1], "artist": artist, "state": o.state, "playSent": o.sent]), receiptExtra: ["count": 1]); return }
            var out = tagged(["played": false, "found": true, "app": app, "title": parts[1], "artist": artist, "state": o.state, "playSent": o.sent])
            if !o.cloudStatus.isEmpty { out["cloudStatus"] = o.cloudStatus }
            call.finish(out, receiptExtra: ["count": 0])
        }
        }
    }
}
