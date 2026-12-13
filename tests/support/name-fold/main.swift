// LocAI v6.8.8.8 session 9A (C1, C3): runs Senses/MusicLibrary.swift's nameFold and libraryNear (compiled WITHOUT
// LOCAI_MUSIC_LIBRARY, so Foundation only) on what tests/live-session/v6888-s9a-name-fold-native.ts sends on stdin as
// {"names": [...], "library": [...], "queries": [...]} and prints {"folds": [...], "near": [...]} for the test to compare
// with the JS (scripts/tai-native/music-library.mjs). The keys are built as musicLibraryNames builds them: the first name seen keeps its fold.
import Foundation

let input = FileHandle.standardInput.readDataToEndOfFile()
guard let obj = try? JSONSerialization.jsonObject(with: input) as? [String: Any],
      let names = obj["names"] as? [String], let library = obj["library"] as? [String], let queries = obj["queries"] as? [String] else {
    print("BAD INPUT"); exit(2)
}
var keys: [String: String] = [:]
for n in library { let k = nameFold(n); if !k.isEmpty && keys[k] == nil { keys[k] = n } }
let folds: [String] = names.map { nameFold($0) }
let near: [Any] = queries.map { q -> Any in if let r = libraryNear(keys, q) { return r } else { return NSNull() } }
let out = try JSONSerialization.data(withJSONObject: ["folds": folds, "near": near])
print(String(data: out, encoding: .utf8)!)
