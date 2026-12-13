// LocAI v6.8.8.8 session 9 (Gates Y3, Y5) — his Music library, read-only, in LocAI Senses: is a name his, and the names
// the recognizer should expect. Moved here from LocAI Voice (session 8's Voice/MusicLibraryNames.swift) so one app reads
// the library and macOS asks him once ("Media & Apple Music", LocAI Senses' Info.plist NSAppleMusicUsageDescription).
//
// Read in-process with Apple's read-only iTunesLibrary framework (`ITLibrary`), never through Music.app or AppleScript
// (which launches Music.app and can hang: Gate X1). Nothing is played, changed or written. The page asks only when his
// Abilities pill "Use my Music library's names" is on; until then this file is never touched and macOS asks nothing.
//
//   media.library {}            → {compiled, readable, names: count, top: {playlists, artists, albums}} (the top names for
//                                  the words LocAI Voice should expect; the page hands them to LocAI Voice's start)
//   media.library {has: "name"} → {compiled, readable, names: count, has: Bool, canonical?}   (Y3: a play on this Mac is of a
//                                  name he has: an artist, an album, a song or a playlist of the WHOLE library, compared by
//                                  nameFold (s9A C1); `canonical` is the library's own spelling)
//   media.library {anyOf: [names]} → {…, match: {index, canonical} | null}   (s9A C2: the first of them that is his)
//
// The framework's spellings are not proven on Ty's SDK. This file depends on nothing else in LocAI Senses, so it is
// typechecked by itself first (scripts/tai-native/build.mjs musicLibraryFlags); only if it compiles is
// `-D LOCAI_MUSIC_LIBRARY` passed (and only then is the framework imported). A wrong spelling can never stop LocAI Senses
// building: the library then reads as "not-compiled" and the page leaves plays to the deep brain.

import Foundation
#if LOCAI_MUSIC_LIBRARY
import iTunesLibrary
#endif

/// Whether this build of LocAI Senses can read his Music library.
func musicLibraryCompiled() -> Bool {
#if LOCAI_MUSIC_LIBRARY
    return true
#else
    return false
#endif
}

/// v6.8.8.8 s9A (C1): the one rule for a name he said against a name LocAI holds (an app, a name in his Music library):
/// letters and digits of any script, case and accents folded, "&" as "and", apostrophes dropped, a leading "the" dropped
/// when more words follow, and spaces and punctuation ignored ("text edit" is "textedit", "dance, Gavin dance." is
/// "dancegavindance"). Step for step the same as scripts/tai-native/music-library.mjs nameFold (NFKD, marks out, lower
/// case, "&", apostrophes, split on what is not a letter or a digit), held equal on its NAME_FOLD_CASES by a test that
/// compiles this file on the CI Mac. The app finder (AppsModule.swift), the library and the play use it. Pure.
func nameWords(_ raw: String) -> [String] {
    var unmarked = String.UnicodeScalarView()
    for u in raw.decomposedStringWithCompatibilityMapping.unicodeScalars {
        switch u.properties.generalCategory {
        case .nonspacingMark, .spacingMark, .enclosingMark: continue
        default: unmarked.append(u)
        }
    }
    let lowered = String(unmarked).lowercased().replacingOccurrences(of: "&", with: " and ")
    var words: [String] = [], word = String.UnicodeScalarView()
    for u in lowered.unicodeScalars {
        if u == "'" || u == "\u{2019}" { continue }
        switch u.properties.generalCategory {
        case .uppercaseLetter, .lowercaseLetter, .titlecaseLetter, .modifierLetter, .otherLetter, .decimalNumber, .letterNumber, .otherNumber:
            word.append(u)
        default:
            if !word.isEmpty { words.append(String(word)); word = String.UnicodeScalarView() }
        }
    }
    if !word.isEmpty { words.append(String(word)) }
    if words.count > 1 && words[0] == "the" { words.removeFirst() }
    return words
}
func nameFold(_ raw: String) -> String { nameWords(raw).joined() }

/// C3: how far a name may be from a library name, by the shorter folded length: never for 4 letters or fewer, 1 from 5,
/// 2 from 9 (music-library.mjs nearAllowance). Pure.
func nearAllowance(_ len: Int) -> Int { len >= 9 ? 2 : len >= 5 ? 1 : 0 }
/// Edit distance over UTF-16 units (as the JavaScript twin's string indexes), stopping early above `cap`. Pure.
func editDistance(_ a: String, _ b: String, cap: Int) -> Int {
    let x = Array(a.utf16), y = Array(b.utf16)
    if abs(x.count - y.count) > cap { return cap + 1 }
    var prev = Array(0...y.count)
    if x.isEmpty { return y.count }
    for i in 1...x.count {
        var cur = [i] + Array(repeating: 0, count: y.count), best = i
        if !y.isEmpty {
            for j in 1...y.count { cur[j] = min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x[i - 1] == y[j - 1] ? 0 : 1)); best = min(best, cur[j]) }
        }
        if best > cap { return cap + 1 }
        prev = cur
    }
    return prev[y.count]
}
/// C3: the one library name nearest to `name`, within nearAllowance; nil on a tie, on none, or when it is exact (that is
/// the map's own lookup). `keys`: fold → the library's own spelling. Pure.
func libraryNear(_ keys: [String: String], _ name: String) -> String? {
    let k = nameFold(name)
    guard !k.isEmpty else { return nil }
    var best = Int.max, hit: String? = nil, tie = false
    let kLen = k.utf16.count
    for (fold, canonical) in keys {
        let cap = nearAllowance(min(kLen, fold.utf16.count))
        if cap == 0 { continue }
        let d = editDistance(k, fold, cap: cap)
        if d == 0 { return nil }
        if d > cap { continue }
        if d < best { best = d; hit = canonical; tie = false } else if d == best { tie = true }
    }
    return tie ? nil : hit
}

/// The names in his Music library: his playlists (regular and smart, as listed), then artists and albums, the ones he
/// plays most first; `keys`, every playlist, artist, album and song of the whole library by nameFold, each to its own
/// spelling (the first one seen: playlists, then artists, albums, songs), so Music is asked for the library's own name,
/// never his recognizer's commas (s9A C1).
/// `error`: "not-compiled" or "library-unreadable" (macOS refused, or there is no library).
struct MusicNames { var playlists: [String] = []; var artists: [String] = []; var albums: [String] = []; var keys: [String: String] = [:]; var error: String? = nil }

/// The top names given for the words to expect (the page passes them on to LocAI Voice's start).
struct MusicTopLimits { static let playlists = 20, artists = 40, albums = 20 }

/// Names most played first (ties by name), from per-name play counts. Pure.
func mostPlayedFirst(_ plays: [String: Int], limit: Int) -> [String] {
    Array(plays.sorted { $0.value != $1.value ? $0.value > $1.value : $0.key < $1.key }.prefix(limit).map { $0.key })
}

func musicLibraryNames() -> MusicNames {
#if LOCAI_MUSIC_LIBRARY
    guard let library = try? ITLibrary(apiVersion: "1.0") else { return MusicNames(error: "library-unreadable") }
    var artistPlays: [String: Int] = [:], albumPlays: [String: Int] = [:], titles: [String] = []
    for item in library.allMediaItems where item.mediaKind == .kindSong {
        let plays = max(1, item.playCount)
        if !item.title.isEmpty { titles.append(item.title) }
        if let artist = (item.artist as ITLibArtist?)?.name, !artist.isEmpty { artistPlays[artist, default: 0] += plays }
        if let album = (item.album as ITLibAlbum?)?.title, !album.isEmpty { albumPlays[album, default: 0] += plays }
    }
    let playlists = library.allPlaylists
        .filter { $0.distinguishedKind == .kindNone && ($0.kind == .regular || $0.kind == .smart) }
        .map { $0.name }.filter { !$0.isEmpty }
    var keys: [String: String] = [:]
    for name in playlists + artistPlays.keys.sorted() + albumPlays.keys.sorted() + titles {
        let k = nameFold(name)
        if !k.isEmpty && keys[k] == nil { keys[k] = name }
    }
    return MusicNames(playlists: Array(playlists.prefix(MusicTopLimits.playlists)), artists: mostPlayedFirst(artistPlays, limit: MusicTopLimits.artists),
                      albums: mostPlayedFirst(albumPlays, limit: MusicTopLimits.albums), keys: keys, error: nil)
#else
    return MusicNames(error: "not-compiled")
#endif
}

/// The library, read once per run of LocAI Senses after his yes (it is large and changes rarely); a failed read is tried
/// again at the next ask.
private let musicNamesLock = NSLock()
private var musicNamesKept: MusicNames? = nil
func cachedMusicLibraryNames() -> MusicNames {
    musicNamesLock.lock(); defer { musicNamesLock.unlock() }
    if let kept = musicNamesKept { return kept }
    let names = musicLibraryNames()
    if names.error == nil { musicNamesKept = names }
    return names
}

/// C2: at most this many candidates in one anyOf (music-library.mjs LIBRARY_ANY_OF_MAX).
let LIBRARY_ANY_OF_MAX = 64
/// media.library's answer: counts and, when asked, whether a name is his (with the library's own spelling), the first of
/// several candidates that is his (C2), or the top names. Never a name of the library in the receipt. Off the main queue.
func musicLibraryAnswer(has: String?, anyOf: [String]?, top: Bool) -> [String: Any] {
    let lib = cachedMusicLibraryNames()
    var out: [String: Any] = ["compiled": musicLibraryCompiled(), "readable": lib.error == nil, "names": lib.keys.count]
    if let e = lib.error { out["error"] = e }
    if let has, lib.error == nil {
        let k = nameFold(has), canonical = k.isEmpty ? nil : lib.keys[k]
        out["has"] = canonical != nil
        if let canonical { out["canonical"] = canonical }
    }
    if let anyOf, lib.error == nil {
        var match: Any = NSNull()
        for (i, c) in anyOf.prefix(LIBRARY_ANY_OF_MAX).enumerated() {
            let k = nameFold(String(c.prefix(120)))
            if !k.isEmpty, let canonical = lib.keys[k] { match = ["index": i, "canonical": canonical] as [String: Any]; break }
        }
        out["match"] = match
    }
    if top && lib.error == nil { out["top"] = ["playlists": lib.playlists, "artists": lib.artists, "albums": lib.albums] }
    return out
}
/// C1, C3: what a play of `term` asks Music for, when his library pill is on: the library's own spelling of the same name
/// (exact by the fold), else the one near name (C3), else the term as he said it (Music's search, as before).
func musicPlayName(_ term: String) -> (name: String, matchedBy: String) {
    let lib = cachedMusicLibraryNames()
    guard lib.error == nil else { return (term, "none") }
    if let exact = lib.keys[nameFold(term)] { return (exact, "exact") }
    if let near = libraryNear(lib.keys, term) { return (near, "near") }
    return (term, "none")
}
