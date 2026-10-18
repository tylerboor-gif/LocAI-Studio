// LocAI v6.8.5 Gate D — scripted checks of planTiles / mergeTileLines (scripts/tai-native/Senses/VisionTiles.swift).
import Foundation
var failures: [String] = []
func check(_ ok: Bool, _ what: String) { if !ok { failures.append(what) } }

// The owner's display: 6880 × 2880.
let tiles = planTiles(width: 6880, height: 2880)
check(!tiles.isEmpty && tiles.count <= 12, "a 6880×2880 capture is tiled (\(tiles.count) tiles)")
check(tiles.allSatisfy { $0.w <= 1900 && $0.h <= 1900 }, "tiles keep ordinary text near full resolution")
for px in stride(from: 0, to: 6880, by: 40) { for py in stride(from: 0, to: 2880, by: 40) {
    if !tiles.contains(where: { px >= $0.x && px < $0.x + $0.w && py >= $0.y && py < $0.y + $0.h }) { failures.append("uncovered \(px),\(py)") } } }
// Any 300 px wide line of ordinary text lies whole inside at least one tile.
for lx in stride(from: 0, to: 6880 - 300, by: 97) {
    check(tiles.contains { lx >= $0.x && lx + 300 <= $0.x + $0.w }, "a 300 px line at x=\(lx) is whole in some tile")
}
check(planTiles(width: 1920, height: 1080).isEmpty, "an ordinary display needs no tiles")
check(planTiles(width: 640, height: 160).isEmpty, "the bundled smoke image needs no tiles")

// Merge: the large-text line from the whole-image pass survives; tile fragments of it and overlap duplicates go.
let large = TileLine(text: "LOCAI VISION TEST", confidence: 0.98, x: 1200, y: 1000, w: 4400, h: 600)
let merged = mergeTileLines([
    large,
    TileLine(text: "LOCAI VISI", confidence: 0.7, x: 1200, y: 1000, w: 2600, h: 600),            // a tile cut the big line
    TileLine(text: "File  Edit  View", confidence: 0.9, x: 40, y: 10, w: 300, h: 26),
    TileLine(text: "File Edit View", confidence: 0.95, x: 41, y: 11, w: 299, h: 26),            // the same line from an overlapping tile
    TileLine(text: "Untitled 2 — Edited", confidence: 0.9, x: 3000, y: 10, w: 260, h: 26),
])
check(merged.map { $0.text } == ["File Edit View", "Untitled 2 — Edited", "LOCAI VISION TEST"], "merged: \(merged.map { $0.text })")
print(failures.isEmpty ? "OK \(tiles.count) tiles" : "FAIL\n" + failures.prefix(10).joined(separator: "\n"))
