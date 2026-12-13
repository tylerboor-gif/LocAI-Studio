// LocAI v6.8.8.8 session 8 (Gate V5) — the words LocAI Voice's recognizer should expect.
//
// Ty, 12-12: "Dance Gavin Dance" was heard as "dance cabin danceance" and "dance, gabin, dance" before it was heard right.
// Nothing under scripts/tai-native gave the recognizer any expected words. Now, when a live capture starts, LocAI Voice
// gives its SpeechAnalyzer the names he is likely to say, from this Mac only: his approved shortcuts (sent by the page with
// the start), his apps (the names of the .app bundles in the Applications folders, read here) and, only when he has said
// yes, the playlists, artists and albums in his Music library (MusicLibraryNames.swift, Apple's read-only iTunesLibrary).
// The names never leave LocAI Voice: what it reports is how many were given, per source, and a code when none could be.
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

/// What the page asked for with the start: his approved shortcuts' names, and whether he said yes to his Music library.
struct VocabularyAsk {
    var shortcuts: [String] = []
    var music = false
    /// The start command's `vocabulary` field ({shortcuts: [String], music: Bool}); anything else is ignored.
    static func from(_ v: Any?) -> VocabularyAsk {
        guard let o = v as? [String: Any] else { return VocabularyAsk() }
        let names = ((o["shortcuts"] as? [Any]) ?? []).compactMap { $0 as? String }
        return VocabularyAsk(shortcuts: Array(names.prefix(VocabularyLimits.shortcuts)), music: (o["music"] as? Bool) == true)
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
