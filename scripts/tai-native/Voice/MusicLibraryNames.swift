// LocAI v6.8.8.8 session 8 (Gate V5) — the names in his Music library, read-only, for the words the recognizer should expect.
//
// Read in-process with Apple's read-only iTunesLibrary framework (`ITLibrary`), never through Music.app or AppleScript
// (which launches Music.app and can hang: Gate X1). Nothing is played, changed or written, and nothing leaves LocAI Voice:
// SpeechVocabulary.swift gives the names to the recognizer and reports only how many.
//
// Permission: reading his media library is macOS's "Media & Apple Music" privacy item, and LocAI Voice's Info.plist carries
// its usage string (NSAppleMusicUsageDescription). LocAI Voice reads the library only when the start command says he said
// yes (`vocabulary.music: true`); until then it is never touched and macOS asks nothing.
//
// The framework's spellings are not proven on Ty's SDK. This file depends on nothing else in LocAI Voice, so it is
// typechecked by itself first (scripts/tai-native/build.mjs speechVocabularyFlags); only if it compiles is
// `-D LOCAI_MUSIC_LIBRARY` passed (and only then is the framework imported). A wrong spelling can never stop LocAI Voice
// building: the library then gives no names and the report says "not-compiled".

import Foundation
#if LOCAI_MUSIC_LIBRARY
import iTunesLibrary
#endif

/// Whether this build of LocAI Voice can read his Music library's names.
func musicLibraryCompiled() -> Bool {
#if LOCAI_MUSIC_LIBRARY
    return true
#else
    return false
#endif
}

/// The names in his Music library: his playlists (regular and smart, as listed), then artists and albums, the ones he
/// plays most first. `error`: "not-compiled" or "library-unreadable" (macOS refused, or there is no library).
struct MusicNames { var playlists: [String] = []; var artists: [String] = []; var albums: [String] = []; var error: String? = nil }

/// Names most played first (ties by name), from per-name play counts. Pure.
func mostPlayedFirst(_ plays: [String: Int], limit: Int) -> [String] {
    Array(plays.sorted { $0.value != $1.value ? $0.value > $1.value : $0.key < $1.key }.prefix(limit).map { $0.key })
}

func musicLibraryNames(maxPlaylists: Int, maxArtists: Int, maxAlbums: Int) -> MusicNames {
#if LOCAI_MUSIC_LIBRARY
    guard let library = try? ITLibrary(apiVersion: "1.0") else { return MusicNames(error: "library-unreadable") }
    var artistPlays: [String: Int] = [:], albumPlays: [String: Int] = [:]
    for item in library.allMediaItems where item.mediaKind == .kindSong {
        let plays = max(1, item.playCount)
        if let artist = (item.artist as ITLibArtist?)?.name, !artist.isEmpty { artistPlays[artist, default: 0] += plays }
        if let album = (item.album as ITLibAlbum?)?.title, !album.isEmpty { albumPlays[album, default: 0] += plays }
    }
    let playlists = library.allPlaylists
        .filter { $0.distinguishedKind == .kindNone && ($0.kind == .regular || $0.kind == .smart) }
        .map { $0.name }.filter { !$0.isEmpty }
    return MusicNames(playlists: Array(playlists.prefix(maxPlaylists)), artists: mostPlayedFirst(artistPlays, limit: maxArtists),
                      albums: mostPlayedFirst(albumPlays, limit: maxAlbums), error: nil)
#else
    return MusicNames(error: "not-compiled")
#endif
}

/// The library's names, read once per run of LocAI Voice after his yes (the library is large; it changes rarely).
private let musicNamesLock = NSLock()
private var musicNamesKept: MusicNames? = nil
func cachedMusicLibraryNames(maxPlaylists: Int, maxArtists: Int, maxAlbums: Int) -> MusicNames {
    musicNamesLock.lock(); defer { musicNamesLock.unlock() }
    if let kept = musicNamesKept { return kept }
    let names = musicLibraryNames(maxPlaylists: maxPlaylists, maxArtists: maxArtists, maxAlbums: maxAlbums)
    if names.error == nil { musicNamesKept = names }
    return names
}
