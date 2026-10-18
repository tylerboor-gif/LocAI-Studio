// LocAI v6.8.5 Gate D — tiled text recognition for large screen captures. Foundation only (compiled off the Mac by
// tests/support/vision-tiles/).
//
// Owner loop C re-check: a 6880×2880 capture of oversized text was read (2 lines, 377 ms), but captures of ordinary
// interface text read 0 lines although the image had content. Vision analyses a large image at a reduced internal
// resolution, so small text is lost while very large text survives. LocAI Senses keeps the whole-image pass (which
// read the large text) and, for large captures, also reads overlapping tiles at full resolution, then merges.

/// One recognized line in image pixels (origin top-left).
struct TileLine { var text: String; var confidence: Float; var x: Double; var y: Double; var w: Double; var h: Double }

/// Tiles (pixel rects, origin top-left) covering a width × height image: at most `maxSide` per side, neighbours
/// overlapping by `overlapPx`, so a line of ordinary interface text (up to about that wide) is whole in at least one
/// tile. Images up to 1.5 × maxSide need no tiles.
func planTiles(width: Int, height: Int, maxSide: Int = 1800, overlapPx: Int = 480) -> [(x: Int, y: Int, w: Int, h: Int)] {
    guard width > 0, height > 0, max(width, height) > maxSide * 3 / 2 else { return [] }
    func spans(_ total: Int) -> [(Int, Int)] {
        if total <= maxSide { return [(0, total)] }
        let step = maxSide - overlapPx, n = Int((Double(total - overlapPx) / Double(step)).rounded(.up))
        return (0..<n).map { i in let start = min(i * step, total - maxSide); return (start, maxSide) }
    }
    return spans(height).flatMap { y in spans(width).map { x in (x: x.0, y: y.0, w: x.1, h: y.1) } }
}

/// Merges lines from the whole-image pass and the tiles: a line whose box overlaps another's and whose text is the
/// same or contained in the other's is a duplicate (the longer, then the more confident, is kept). Top to bottom.
func mergeTileLines(_ lines: [TileLine]) -> [TileLine] {
    func overlaps(_ a: TileLine, _ b: TileLine) -> Bool {
        let ix = min(a.x + a.w, b.x + b.w) - max(a.x, b.x), iy = min(a.y + a.h, b.y + b.h) - max(a.y, b.y)
        return ix > 0 && iy > 0 && ix * iy >= 0.3 * min(a.w * a.h, b.w * b.h)
    }
    func norm(_ s: String) -> String { s.lowercased().split(whereSeparator: { $0 == " " }).joined(separator: " ") }
    var kept: [TileLine] = []
    for l in lines.sorted(by: { (norm($0.text).count, $0.confidence) > (norm($1.text).count, $1.confidence) }) {
        let t = norm(l.text)
        if t.isEmpty || kept.contains(where: { overlaps($0, l) && norm($0.text).contains(t) }) { continue }
        kept.append(l)
    }
    return kept.sorted { abs($0.y - $1.y) > min($0.h, $1.h) / 2 ? $0.y < $1.y : $0.x < $1.x }
}
