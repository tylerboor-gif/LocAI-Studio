// LocAI v6.8.8.8 session 8 (Gate V5) — the words LocAI Voice's recognizer should expect.
//
// Ty, 12-12: "Dance Gavin Dance" was heard as "dance cabin danceance" and "dance, gabin, dance" before it was heard right.
// Nothing under scripts/tai-native gave the recognizer any expected words. Now, when a live capture starts, LocAI Voice
// gives its SpeechAnalyzer the names he is likely to say, from this Mac only: his approved shortcuts (sent by the page with
// the start), his apps (the names of the .app bundles in the Applications folders, read here) and, only when his pill
// "Use my Music library's names" is on, the playlists, artists and albums in his Music library. v6.8.8.8 s9 (Y5): LocAI
// Senses reads the library (Senses/MusicLibrary.swift) so macOS asks once, for one app; the page passes its top names on
// with the start. The names never leave this Mac: what LocAI Voice reports is how many were given, per source.
//
// The spelling of Apple's recognizer vocabulary API (`AnalysisContext`, its `contextualStrings` and
// `SpeechAnalyzer.setContext`) is not proven on Ty's SDK. This file depends on nothing else in LocAI Voice, so it is
// typechecked by itself first (scripts/tai-native/build.mjs speechVocabularyFlags); only if it compiles is
// `-D LOCAI_SPEECH_VOCABULARY` passed. A wrong spelling can never stop LocAI Voice building: the names are then not given
// and the report says "not-compiled".

import Foundation
import Speech

/// Whether this build of LocAI Voice gives the recognizer expected words.
func speechVocabularyCompiled() -> Bool {
#if LOCAI_SPEECH_VOCABULARY
    return true
#else
    return false
#endif
}

/// How many names of each source at most, and in all (a short list: the recognizer is biased toward these, never told them).
struct VocabularyLimits {
    static let shortcuts = 30, apps = 60, playlists = 20, artists = 40, albums = 20, total = 150, chars = 60
}

/// What the page asked for with the start: his approved shortcuts' names and, when his pill is on, his Music library's
/// top names (read by LocAI Senses; s9 Y5).
struct VocabularyAsk {
    var shortcuts: [String] = []
    var playlists: [String] = [], artists: [String] = [], albums: [String] = []
    /// s9 (Y4): whether the page had his Mac-side preferences loaded when it read his shortcuts (nil: not said).
    var loaded: Bool? = nil
    /// s9A (E4): how many of his shortcuts each of the page's filters left out (counts only, never a name), so the voice
    /// log says why so few or none reached the recognizer: listed, noApproval, missing, off, reserved, takesFile, offered.
    var leftOut: [String: Int] = [:]
    static let leftOutKeys: Set<String> = ["listed", "noApproval", "missing", "off", "reserved", "takesFile", "offered"]
    var music: Bool { !(playlists.isEmpty && artists.isEmpty && albums.isEmpty) }
    /// The start command's `vocabulary` field ({shortcuts, playlists, artists, albums: [String]}); anything else is ignored.
    static func from(_ v: Any?) -> VocabularyAsk {
        guard let o = v as? [String: Any] else { return VocabularyAsk() }
        let list = { (key: String, limit: Int) in Array(((o[key] as? [Any]) ?? []).compactMap { $0 as? String }.prefix(limit)) }
        var leftOut: [String: Int] = [:]
        for (key, value) in (o["leftOut"] as? [String: Any]) ?? [:] where VocabularyAsk.leftOutKeys.contains(key) {
            if let n = value as? Int, n >= 0 { leftOut[key] = min(n, 10_000) }
        }
        return VocabularyAsk(shortcuts: list("shortcuts", VocabularyLimits.shortcuts), playlists: list("playlists", VocabularyLimits.playlists),
                             artists: list("artists", VocabularyLimits.artists), albums: list("albums", VocabularyLimits.albums), loaded: o["loaded"] as? Bool, leftOut: leftOut)
    }
}

/// One name as the recognizer is given it: one line, trimmed, at most VocabularyLimits.chars characters; nil when empty
/// or with no letter.
func vocabularyName(_ raw: String) -> String? {
    let one = raw.replacingOccurrences(of: "\n", with: " ").replacingOccurrences(of: "\t", with: " ")
        .split(separator: " ", omittingEmptySubsequences: true).joined(separator: " ")
    guard !one.isEmpty, one.count <= VocabularyLimits.chars, one.unicodeScalars.contains(where: { CharacterSet.letters.contains($0) }) else { return nil }
    return one
}

/// The names to give, in order (shortcuts, apps, playlists, artists, albums), each source to its limit, no name twice
/// (whatever its capitals), at most VocabularyLimits.total in all; and how many each source gave. Pure.
func speechVocabulary(shortcuts: [String], apps: [String], playlists: [String], artists: [String], albums: [String]) -> (names: [String], counts: [String: Int]) {
    var seen = Set<String>(), names: [String] = [], counts: [String: Int] = [:]
    let sources: [(String, [String], Int)] = [("shortcuts", shortcuts, VocabularyLimits.shortcuts), ("apps", apps, VocabularyLimits.apps),
                                             ("playlists", playlists, VocabularyLimits.playlists), ("artists", artists, VocabularyLimits.artists),
                                             ("albums", albums, VocabularyLimits.albums)]
    for (source, list, limit) in sources {
        var n = 0
        for raw in list where n < limit && names.count < VocabularyLimits.total {
            guard let name = vocabularyName(raw), seen.insert(name.lowercased()).inserted else { continue }
            names.append(name); n += 1
        }
        counts[source] = n
    }
    return (names, counts)
}

/// The names of the apps on this Mac: the .app bundles in /Applications (and its Utilities), ~/Applications and
/// /System/Applications (and its Utilities), his own folders first, sorted within each. A folder listing only: nothing
/// is opened or launched, and macOS asks no permission for it.
func applicationNames(fileManager: FileManager = .default, home: String = NSHomeDirectory()) -> [String] {
    let folders = ["/Applications", "\(home)/Applications", "/Applications/Utilities", "/System/Applications", "/System/Applications/Utilities"]
    var out: [String] = []
    for folder in folders {
        let entries = (try? fileManager.contentsOfDirectory(atPath: folder)) ?? []
        out += entries.filter { $0.hasSuffix(".app") && !$0.hasPrefix(".") }.map { String($0.dropLast(4)) }.sorted()
    }
    return out
}

/// The app names, read once per run of LocAI Voice (a folder listing; apps change rarely).
private let appNamesLock = NSLock()
private var appNamesKept: [String]? = nil
func cachedApplicationNames() -> [String] {
    appNamesLock.lock(); defer { appNamesLock.unlock() }
    if let kept = appNamesKept { return kept }
    let names = applicationNames(); appNamesKept = names
    return names
}

/// Give the analyzer these names as words to expect. Returns how many were given (0 when there were none, or this build
/// cannot) and a code when it could not: "not-compiled" (the API's spelling did not typecheck on this SDK) or
/// "set-context-failed".
func giveSpeechVocabulary(_ analyzer: SpeechAnalyzer, names: [String]) async -> (given: Int, error: String?) {
    guard !names.isEmpty else { return (0, nil) }
#if LOCAI_SPEECH_VOCABULARY
    var context = AnalysisContext()   // var: whether it is a class or a struct on his SDK
    context.contextualStrings = [AnalysisContext.ContextualStringsTag.general: names]
    do {
        try await analyzer.setContext(context)
        return (names.count, nil)
    } catch {
        return (0, "set-context-failed")
    }
#else
    return (0, "not-compiled")
#endif
}
