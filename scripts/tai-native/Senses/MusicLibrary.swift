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
//   media.library {has: "name"} → {compiled, readable, names: count, has: Bool}   (Y3: a play on this Mac is of a name he has:
//                                  an artist, an album, a song or a playlist of the WHOLE library, compared by musicLibraryKey)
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

/// Y3: a name as it is compared with his library: lower case, accents folded, "&" as "and", a leading "the" dropped, and
/// only letters and digits, one space between words. Held equal to scripts/tai-native/music-library.mjs musicLibraryKey
/// (the stand-in's), on the cases in scripts/tai-native/music-library-keys.json. Pure.
func musicLibraryKey(_ raw: String) -> String {
    let folded = raw.folding(options: [.diacriticInsensitive, .caseInsensitive, .widthInsensitive], locale: Locale(identifier: "en_US_POSIX")).lowercased()
        .replacingOccurrences(of: "&", with: " and ")
    var words: [String] = [], word = ""
    for scalar in folded.unicodeScalars {
        if CharacterSet.alphanumerics.contains(scalar) && scalar.isASCII { word.unicodeScalars.append(scalar) }
        else if scalar == "'" || scalar == "\u{2019}" { continue }
        else if !word.isEmpty { words.append(word); word = "" }
    }
    if !word.isEmpty { words.append(word) }
    if words.count > 1 && words[0] == "the" { words.removeFirst() }
    return words.joined(separator: " ")
}

/// The names in his Music library: his playlists (regular and smart, as listed), then artists and albums, the ones he
/// plays most first; `keys`, every artist, album, song and playlist of the whole library as musicLibraryKey gives them.
/// `error`: "not-compiled" or "library-unreadable" (macOS refused, or there is no library).
struct MusicNames { var playlists: [String] = []; var artists: [String] = []; var albums: [String] = []; var keys = Set<String>(); var error: String? = nil }

/// The top names given for the words to expect (the page passes them on to LocAI Voice's start).
struct MusicTopLimits { static let playlists = 20, artists = 40, albums = 20 }

/// Names most played first (ties by name), from per-name play counts. Pure.
func mostPlayedFirst(_ plays: [String: Int], limit: Int) -> [String] {
    Array(plays.sorted { $0.value != $1.value ? $0.value > $1.value : $0.key < $1.key }.prefix(limit).map { $0.key })
}

func musicLibraryNames() -> MusicNames {
#if LOCAI_MUSIC_LIBRARY
    guard let library = try? ITLibrary(apiVersion: "1.0") else { return MusicNames(error: "library-unreadable") }
    var artistPlays: [String: Int] = [:], albumPlays: [String: Int] = [:], keys = Set<String>()
    for item in library.allMediaItems where item.mediaKind == .kindSong {
        let plays = max(1, item.playCount)
        let title = item.title
        if !title.isEmpty { keys.insert(musicLibraryKey(title)) }
        if let artist = (item.artist as ITLibArtist?)?.name, !artist.isEmpty { artistPlays[artist, default: 0] += plays; keys.insert(musicLibraryKey(artist)) }
        if let album = (item.album as ITLibAlbum?)?.title, !album.isEmpty { albumPlays[album, default: 0] += plays; keys.insert(musicLibraryKey(album)) }
    }
    let playlists = library.allPlaylists
        .filter { $0.distinguishedKind == .kindNone && ($0.kind == .regular || $0.kind == .smart) }
        .map { $0.name }.filter { !$0.isEmpty }
    for p in playlists { keys.insert(musicLibraryKey(p)) }
    keys.remove("")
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

/// media.library's answer: counts and, when asked, whether a name is his, or the top names. Never a name of the library
/// in the receipt. Off the main queue (the library is read in-process).
func musicLibraryAnswer(has: String?, top: Bool) -> [String: Any] {
    let lib = cachedMusicLibraryNames()
    var out: [String: Any] = ["compiled": musicLibraryCompiled(), "readable": lib.error == nil, "names": lib.keys.count]
    if let e = lib.error { out["error"] = e }
    if let has, lib.error == nil { let k = musicLibraryKey(has); out["has"] = !k.isEmpty && lib.keys.contains(k) }
    if top && lib.error == nil { out["top"] = ["playlists": lib.playlists, "artists": lib.artists, "albums": lib.albums] }
    return out
}
