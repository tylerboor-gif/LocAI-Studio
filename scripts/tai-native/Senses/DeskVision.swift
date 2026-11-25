// LocAI v6.8.7.3 Desk Lab rework (D2, D3, D9) — the parts of desk memory that need the camera's picture and Vision.
// DeskMemory.swift decides, from brightness grids alone, that something appeared, was removed or changed. This file:
//   • makes that brightness grid from a camera frame (`deskBrightness`);
//   • asks Apple's foreground instance mask about ONE small part of the picture — the changed region, or the spot Ty is
//     pointing at — and says whether an instance agrees with the region (`deskFindObject`), never the whole desk;
//   • cuts the object's picture out at rest, with no hand on it, and holds it in memory for the Desk Lab's lift
//     (`DeskPictures`): ObjectLiftModule hands it to the page when a copy is wanted;
//   • cuts a closer view of a held object out of the part of the picture around the holding hand (`deskFindSide`, D5).
// Memory only. Nothing is written to disk here and nothing goes to a model.
import AppKit
import CoreImage
import Foundation
import Vision

/// The object pictures of the running Desk Lab, by the id desk memory gave each. Forgotten when the run ends.
final class DeskPictures: @unchecked Sendable {
    static let shared = DeskPictures()
    /// v6.8.8.1 Gate A: an at-rest picture also keeps the frame around it (`context`, an own copy at most
    /// SCAN_CONTEXT_MAX_SIDE, no hand on it) and where the cut-out and that copy sat in the frame (pixels), so a scan can be
    /// given "the object's box from the frame" with its outline as the mask. Only the newest SCAN_CONTEXTS_KEPT keep it.
    struct Picture { let png: Data; let width: Int; let height: Int; let box: [String: Double]; let stillWidth: Int; let stillHeight: Int
        var context: CGImage? = nil; var contextRect = CGRect.null; var pictureRect = CGRect.null }
    private let lock = NSLock()
    private var pictures: [Int: Picture] = [:]
    private var order: [Int] = []
    func put(_ id: Int, _ p: Picture) {
        lock.lock(); defer { lock.unlock() }
        pictures[id] = p; order.removeAll { $0 == id }; order.append(id)
        while order.count > 24 { pictures[order.removeFirst()] = nil }
        for old in order.dropLast(SCAN_CONTEXTS_KEPT) where pictures[old]?.context != nil { pictures[old]?.context = nil }
    }
    func get(_ id: Int) -> Picture? { lock.lock(); defer { lock.unlock() }; return pictures[id] }
    func clear() { lock.lock(); defer { lock.unlock() }; pictures = [:]; order = [] }
}

/// The frame as a brightness grid `width` x `height`, row 0 at the top. Nil when the frame can't be read.
func deskBrightness(_ buffer: CVPixelBuffer, width: Int, height: Int, context: CIContext) -> [UInt8]? {
    let ci = CIImage(cvPixelBuffer: buffer)
    guard ci.extent.width > 0, ci.extent.height > 0, width > 0, height > 0 else { return nil }
    let sx = CGFloat(width) / ci.extent.width, sy = CGFloat(height) / ci.extent.height
    // Lanczos averages the pixels it shrinks, so sensor noise and fine texture don't alias into false edges.
    let small = ci.applyingFilter("CILanczosScaleTransform", parameters: [kCIInputScaleKey: sy, kCIInputAspectRatioKey: sx / sy])
    guard let image = context.createCGImage(small, from: CGRect(x: 0, y: 0, width: width, height: height)) else { return nil }
    return deskGray(image, width: width, height: height)
}
/// A picture drawn into an 8-bit gray bitmap of the given size (row 0 is the top row).
func deskGray(_ image: CGImage, width: Int, height: Int) -> [UInt8]? {
    guard let ctx = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: width, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue) else { return nil }
    ctx.interpolationQuality = .medium
    ctx.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
    guard let data = ctx.data else { return nil }
    let rowBytes = ctx.bytesPerRow, bytes = data.assumingMemoryBound(to: UInt8.self)
    var out = [UInt8](repeating: 0, count: width * height)
    for y in 0..<height { for x in 0..<width { out[y * width + x] = bytes[y * rowBytes + x] } }
    return out
}

/// A picture no larger than `maxSide` on its longer side (drawn upright).
func deskScaled(_ image: CGImage, maxSide: Int) -> CGImage {
    let longest = max(image.width, image.height)
    guard longest > maxSide, maxSide > 0 else { return image }
    let s = Double(maxSide) / Double(longest), w = max(8, Int(Double(image.width) * s)), h = max(8, Int(Double(image.height) * s))
    guard let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return image }
    ctx.interpolationQuality = .high
    ctx.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
    return ctx.makeImage() ?? image
}
/// PNG bytes small enough for the local model's single-use slot.
func deskPNG(_ image: CGImage) -> (data: Data, width: Int, height: Int)? {
    var side = 1600
    while side >= 200 {
        let scaled = deskScaled(image, maxSide: side)
        if let png = encodeLiftPNG(scaled), png.count <= LIFT_MAX_PNG_BYTES { return (png, scaled.width, scaled.height) }
        side = side * 3 / 4
    }
    return nil
}

/// What was asked of one part of the picture.
enum DeskAsk {
    /// The changed region's outline, in pixels of the whole picture: does an instance agree with it?
    case region([DeskPoint])
    /// The spot Ty points at, in pixels of the whole picture; `avoid` is his wrist (an instance under it is his hand).
    case point(DeskPoint, avoid: DeskPoint?)
}
struct DeskFound {
    var found = false
    var reason = ""                 // when not found: "nothing-there", "too-big", "your-hand", "vision-failed"
    var fromInstance = false        // the outline and the picture follow Apple's instance (it agreed, or it was pointed at)
    var instances = 0
    var inside = 0.0, cover = 0.0, score = 0.0
    var outline: [DeskPoint] = []   // in pixels of the whole picture
    var x0 = 0.0, y0 = 0.0, x1 = 0.0, y1 = 0.0
    var picture: CGImage? = nil
    var pictureRect = CGRect.null   // v6.8.8.1: where `picture` sits in the whole picture (pixels)
    var labels: [UInt8] = []; var labelsWidth = 0; var labelsHeight = 0   // for a debug snapshot only
}

/// Look at `crop` (pixels, top-left origin) of `image` with Apple's foreground instance mask.
///  region: the instance that best overlaps the region is used when `score` ≥ 0.5 (its edge and its picture); otherwise
///          the picture is the region itself, cut along its outline. Always found.
///  point:  the instance at or beside the point. One that fills the crop, or more than half of `workAreaPixels`, is
///          refused: that is the desk or the keyboard tray, not something to pick out.
func deskFindObject(in image: CGImage, crop: CGRect, ask: DeskAsk, workAreaPixels: Double) -> DeskFound {
    var out = DeskFound()
    let bounds = CGRect(x: 0, y: 0, width: image.width, height: image.height)
    let area = crop.integral.intersection(bounds)
    guard area.width >= 16, area.height >= 16, let part = image.cropping(to: area) else { out.reason = "vision-failed"; return out }
    let request = VNGenerateForegroundInstanceMaskRequest()
    let handler = VNImageRequestHandler(cgImage: part, orientation: .up, options: [:])
    var labels: [UInt8] = [], gw = 0, gh = 0
    var seen: VNInstanceMaskObservation? = nil
    do { try handler.perform([request]); seen = request.results?.first } catch { seen = nil }
    let observation = seen
    if let observation = observation {
        let buffer = observation.instanceMask
        CVPixelBufferLockBaseAddress(buffer, .readOnly)
        gw = CVPixelBufferGetWidth(buffer); gh = CVPixelBufferGetHeight(buffer)
        let rowBytes = CVPixelBufferGetBytesPerRow(buffer)
        if let base = CVPixelBufferGetBaseAddress(buffer), gw > 0, gh > 0 {
            let bytes = base.assumingMemoryBound(to: UInt8.self)
            labels = [UInt8](repeating: 0, count: gw * gh)
            for y in 0..<gh { for x in 0..<gw { labels[y * gw + x] = bytes[y * rowBytes + x] } }
        }
        CVPixelBufferUnlockBaseAddress(buffer, .readOnly)
        out.instances = observation.allInstances.count
    }
    out.labels = labels; out.labelsWidth = gw; out.labelsHeight = gh
    let sx = gw > 0 ? Double(gw) / Double(area.width) : 1, sy = gh > 0 ? Double(gh) / Double(area.height) : 1
    func toGrid(_ p: DeskPoint) -> DeskPoint { DeskPoint(x: (p.x - Double(area.minX)) * sx, y: (p.y - Double(area.minY)) * sy) }
    func toImage(_ p: DeskPoint) -> DeskPoint { DeskPoint(x: p.x / sx + Double(area.minX), y: p.y / sy + Double(area.minY)) }

    var chosen = 0
    var regionHull: [DeskPoint] = []
    switch ask {
    case .region(let hull):
        regionHull = hull
        if !labels.isEmpty {
            let a = deskAgreement(labels: labels, width: gw, height: gh, hull: hull.map(toGrid))
            out.inside = a.inside; out.cover = a.cover; out.score = a.score
            if a.score >= 0.5 { chosen = a.instance }
        }
    case .point(let p, let avoid):
        guard !labels.isEmpty else { out.reason = "vision-failed"; return out }
        let g = toGrid(p)
        chosen = deskInstanceAt(labels: labels, width: gw, height: gh, px: g.x, py: g.y, radius: Double(max(gw, gh)) * 0.05)
        guard chosen != 0 else { out.reason = "nothing-there"; return out }
        if let w = avoid {
            let q = toGrid(w), qx = Int(q.x), qy = Int(q.y)
            if qx >= 0 && qy >= 0 && qx < gw && qy < gh && Int(labels[qy * gw + qx]) == chosen { out.reason = "your-hand"; return out }
        }
    }

    if chosen != 0, let observation = observation {
        let shape = deskInstanceShape(labels: labels, width: gw, height: gh, instance: chosen)
        let fills = shape.x0 <= 0 && shape.y0 <= 0 && shape.x1 >= gw && shape.y1 >= gh
        let pixels = Double(shape.count) / (sx * sy)
        if fills || (workAreaPixels > 0 && pixels >= workAreaPixels * 0.5) {
            if case .point = ask { out.reason = "too-big"; return out }
            chosen = 0
        } else if let cut = try? observation.generateMaskedImage(ofInstances: IndexSet(integer: chosen), from: handler, croppedToInstancesExtent: false) {
            let ci = CIImage(cvPixelBuffer: cut)
            if let full = CIContext().createCGImage(ci, from: ci.extent) {
                let fx = Double(full.width) / Double(gw), fy = Double(full.height) / Double(gh)
                let box = CGRect(x: Double(shape.x0) * fx, y: Double(shape.y0) * fy, width: Double(shape.x1 - shape.x0) * fx, height: Double(shape.y1 - shape.y0) * fy).integral.intersection(CGRect(x: 0, y: 0, width: full.width, height: full.height))
                if box.width >= 8, box.height >= 8, let picture = full.cropping(to: box) {
                    out.found = true; out.fromInstance = true; out.picture = picture
                    let k = Double(area.width) / Double(full.width), l = Double(area.height) / Double(full.height)
                    out.pictureRect = CGRect(x: Double(area.minX) + Double(box.minX) * k, y: Double(area.minY) + Double(box.minY) * l, width: Double(box.width) * k, height: Double(box.height) * l)
                    out.outline = shape.hull.map(toImage)
                    let a = toImage(DeskPoint(x: Double(shape.x0), y: Double(shape.y0))), b = toImage(DeskPoint(x: Double(shape.x1), y: Double(shape.y1)))
                    out.x0 = a.x; out.y0 = a.y; out.x1 = b.x; out.y1 = b.y
                    return out
                }
            }
            chosen = 0
        } else { chosen = 0 }
    }
    if case .point = ask { out.reason = "vision-failed"; return out }

    // No instance agrees with the region: the picture is the region itself, cut along its outline (a little widened).
    guard regionHull.count >= 3 else { out.reason = "nothing-there"; return out }
    var cx = 0.0, cy = 0.0
    for p in regionHull { cx += p.x; cy += p.y }
    cx /= Double(regionHull.count); cy /= Double(regionHull.count)
    let wide = regionHull.map { DeskPoint(x: cx + ($0.x - cx) * 1.08, y: cy + ($0.y - cy) * 1.08) }
    var x0 = Double.infinity, y0 = Double.infinity, x1 = -Double.infinity, y1 = -Double.infinity
    for p in wide { x0 = min(x0, p.x); y0 = min(y0, p.y); x1 = max(x1, p.x); y1 = max(y1, p.y) }
    let box = CGRect(x: x0, y: y0, width: x1 - x0, height: y1 - y0).integral.intersection(bounds)
    guard box.width >= 8, box.height >= 8, let piece = image.cropping(to: box) else { out.reason = "nothing-there"; return out }
    let ow = Int(box.width), oh = Int(box.height)
    guard let ctx = CGContext(data: nil, width: ow, height: oh, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { out.reason = "vision-failed"; return out }
    // CoreGraphics draws from the bottom-left; the outline is top-left.
    ctx.translateBy(x: 0, y: CGFloat(oh)); ctx.scaleBy(x: 1, y: -1)
    ctx.beginPath()
    for (i, p) in wide.enumerated() {
        let q = CGPoint(x: p.x - Double(box.minX), y: p.y - Double(box.minY))
        if i == 0 { ctx.move(to: q) } else { ctx.addLine(to: q) }
    }
    ctx.closePath(); ctx.clip()
    ctx.translateBy(x: 0, y: CGFloat(oh)); ctx.scaleBy(x: 1, y: -1)
    ctx.draw(piece, in: CGRect(x: 0, y: 0, width: ow, height: oh))
    guard let picture = ctx.makeImage() else { out.reason = "vision-failed"; return out }
    out.found = true; out.fromInstance = false; out.picture = picture; out.outline = regionHull; out.pictureRect = box
    out.x0 = Double(box.minX); out.y0 = Double(box.minY); out.x1 = Double(box.maxX); out.y1 = Double(box.maxY)
    return out
}

/// v6.8.8.1 Gate A: the frame around a cut-out that a scan may be given: the cut-out's box widened by SCAN_CONTEXT_MARGIN of
/// its longer side on every side, inside the frame, copied into its own bitmap (a crop would keep the whole frame alive)
/// at most SCAN_CONTEXT_MAX_SIDE on its longer side. Nil when the box is too small or the copy fails.
let SCAN_CONTEXT_MARGIN = 0.25, SCAN_CONTEXT_MAX_SIDE = 1024, SCAN_CONTEXTS_KEPT = 8
func deskScanContext(_ frame: CGImage, pictureRect: CGRect) -> (image: CGImage, rect: CGRect)? {
    guard !pictureRect.isNull, pictureRect.width >= 8, pictureRect.height >= 8 else { return nil }
    let m = max(pictureRect.width, pictureRect.height) * SCAN_CONTEXT_MARGIN
    let rect = pictureRect.insetBy(dx: -m, dy: -m).integral.intersection(CGRect(x: 0, y: 0, width: frame.width, height: frame.height))
    guard rect.width >= 8, rect.height >= 8, let piece = frame.cropping(to: rect) else { return nil }
    let scale = min(1, Double(SCAN_CONTEXT_MAX_SIDE) / Double(max(rect.width, rect.height)))
    let w = max(1, Int((Double(rect.width) * scale).rounded())), h = max(1, Int((Double(rect.height) * scale).rounded()))
    guard let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { return nil }
    ctx.interpolationQuality = .high
    ctx.draw(piece, in: CGRect(x: 0, y: 0, width: w, height: h))
    return ctx.makeImage().map { ($0, rect) }
}

/// What the page is told about a found object (0–1 of the picture, top-left origin), and its picture put in the store.
/// `frame` (v6.8.8.1): the whole picture it was found in, for the scan's context copy; the at-rest finds pass it.
func deskObjectInfo(id: Int, found: DeskFound, imageWidth W: Int, imageHeight H: Int, frame: CGImage? = nil) -> [String: Any] {
    func r4(_ x: Double) -> Double { (x * 10000).rounded() / 10000 }
    var info: [String: Any] = ["id": id, "found": found.found, "fromInstance": found.fromInstance, "instances": found.instances,
                               "inside": r4(found.inside), "cover": r4(found.cover), "score": r4(found.score), "picture": false]
    if !found.reason.isEmpty { info["reason"] = found.reason }
    guard found.found, W > 0, H > 0 else { return info }
    let box: [String: Double] = ["x": r4(found.x0 / Double(W)), "y": r4(found.y0 / Double(H)), "w": r4((found.x1 - found.x0) / Double(W)), "h": r4((found.y1 - found.y0) / Double(H))]
    info["box"] = box
    info["outline"] = found.outline.map { [r4($0.x / Double(W)), r4($0.y / Double(H))] }
    if let picture = found.picture, let png = deskPNG(picture) {
        var stored = DeskPictures.Picture(png: png.data, width: png.width, height: png.height, box: box, stillWidth: W, stillHeight: H)
        if let frame = frame, let c = deskScanContext(frame, pictureRect: found.pictureRect) { stored.context = c.image; stored.contextRect = c.rect; stored.pictureRect = found.pictureRect }
        DeskPictures.shared.put(id, stored)
        info["picture"] = true; info["width"] = png.width; info["height"] = png.height; info["bytes"] = png.data.count
    }
    return info
}

/// More sides (D5, Desk Checkpoint 2): what is in the holding hand, looked for in `crop` (pixels, top-left origin) of
/// `image` with Apple's foreground instance mask, on that part only. deskSideCut (DeskMemory.swift) keeps the instances
/// that reach into the grip without the hand's own pixels, sized against the object at rest (`restArea`, grid pixels;
/// `gridPerPixel`: grid pixels per picture pixel). The picture is that part with everything not kept made transparent,
/// cut to the kept box. No picture when nothing fits: a failed view adds nothing, and `reason` says why ("crop-too-small":
/// the part around the hand is under 16 pixels, or the kept box under 8; "no-mask": Vision returned no instance mask;
/// otherwise deskSideCut's reason) with `ratio` (kept area / area at rest, -1 when unknown). Memory only.
/// v6.8.8 D1, guided capture: a view is also refused when it is "mostly-hand", "blurry", "too-small" (its box's short
/// side under DESK_CAPTURE_SIDE_MIN picture pixels) or "same-view" (too like the last kept view: `last`, `lastAspect`;
/// none when `last` is empty). `sign`, `aspect`: the kept view's signature and its box's width / height; `sharp`,
/// `handShare`, `difference` (-1 when not reached): the numbers the gates read. Thresholds in DeskMemory.swift.
/// `palms`, `behind` (v6.8.8 D1 correction): the kept area in square palm lengths and deskSideCut's `behindShare` (-1 when the cut was not reached).
/// v6.8.8 D2: `new…` are deskSideCut's numbers for what was new at the hand (DESK_NEW_TOL); defaults when the cut was not reached.
struct DeskSideFound { var picture: CGImage? = nil; var reason = ""; var ratio = -1.0; var sign: [UInt8] = []; var aspect = 0.0; var sharp = -1.0; var handShare = -1.0; var difference = -1.0; var palms = -1.0; var behind = -1.0; /** v6.8.8 D1R: the hand holds something that is not hand (the cut found it and it is not mostly hand) */ var held = false
    var newPicture = false; var newTrusted = false; var newGuard = -1.0; var newShares: [Double] = []; var newRefused = 0; var newFallback = false }
/// `palm` (v6.8.8 D1): the holding hand's palm length at the try, grid pixels; see deskSideCut.
/// `empty` (v6.8.8 D2): the last picture of the camera with no hand in it (same size as `image`), or nil; the same part
/// of it, in gray at the label grid's size, is what deskSideCut compares the crop with. It never leaves memory.
func deskFindSide(in image: CGImage, crop: CGRect, zones: [DeskZone], restArea: Double, gridPerPixel: Double, palm: Double = 0, last: [UInt8] = [], lastAspect: Double = 0, empty: CGImage? = nil) -> DeskSideFound {
    let bounds = CGRect(x: 0, y: 0, width: image.width, height: image.height)
    let area = crop.integral.intersection(bounds)
    guard area.width >= 16, area.height >= 16, let part = image.cropping(to: area) else { return DeskSideFound(picture: nil, reason: "crop-too-small", ratio: -1) }
    let request = VNGenerateForegroundInstanceMaskRequest()
    let handler = VNImageRequestHandler(cgImage: part, orientation: .up, options: [:])
    var seen: VNInstanceMaskObservation? = nil
    do { try handler.perform([request]); seen = request.results?.first } catch { seen = nil }
    guard let observation = seen else { return DeskSideFound(picture: nil, reason: "no-mask", ratio: -1) }
    let buffer = observation.instanceMask
    var labels: [UInt8] = [], gw = 0, gh = 0
    CVPixelBufferLockBaseAddress(buffer, .readOnly)
    gw = CVPixelBufferGetWidth(buffer); gh = CVPixelBufferGetHeight(buffer)
    let rowBytes = CVPixelBufferGetBytesPerRow(buffer)
    if let base = CVPixelBufferGetBaseAddress(buffer), gw > 0, gh > 0 {
        let bytes = base.assumingMemoryBound(to: UInt8.self)
        labels = [UInt8](repeating: 0, count: gw * gh)
        for y in 0..<gh { for x in 0..<gw { labels[y * gw + x] = bytes[y * rowBytes + x] } }
    }
    CVPixelBufferUnlockBaseAddress(buffer, .readOnly)
    guard gw > 0, gh > 0, !labels.isEmpty else { return DeskSideFound(picture: nil, reason: "no-mask", ratio: -1) }
    // the hand capsules in label pixels
    let sx = Double(gw) / Double(area.width), sy = Double(gh) / Double(area.height), s = (sx + sy) / 2
    let ox = Double(area.minX), oy = Double(area.minY)
    let inLabels = zones.map { DeskZone(ax: ($0.ax - ox) * sx, ay: ($0.ay - oy) * sy, bx: ($0.bx - ox) * sx, by: ($0.by - oy) * sy, r: $0.r * s, forearm: $0.forearm) }
    // v6.8.8 D2: the part in gray at the labels' size, and the same part of the picture with no hand (when its size matches)
    let gray = deskGray(part, width: gw, height: gh)
    var before: [UInt8]? = nil
    if palm > 0, let e = empty, e.width == image.width, e.height == image.height, let ePart = e.cropping(to: area) { before = deskGray(ePart, width: gw, height: gh) }
    let cut = deskSideCut(labels: labels, width: gw, height: gh, zones: inLabels, restArea: restArea, gridPerLabel: gridPerPixel / s, palm: palm, gray: gray, empty: before)
    // every answer from here on carries the cut's numbers (failures included)
    var view = DeskSideFound(picture: nil, reason: "", ratio: cut.ratio, handShare: cut.handShare, palms: cut.palms, behind: cut.behindShare)
    view.newPicture = cut.newPicture; view.newTrusted = cut.newTrusted; view.newGuard = cut.newGuard; view.newShares = cut.newShares; view.newRefused = cut.newRefused; view.newFallback = cut.newFallback
    // (`held` stays false on these, as before: a picture that could not be cut or drawn says nothing about the hand)
    func refused(_ why: String) -> DeskSideFound { var v = view; v.reason = why; v.held = false; v.sharp = -1; return v }
    guard cut.found else { return refused(cut.reason.isEmpty ? "no-mask" : cut.reason) }
    // v6.8.8 D1: mostly not hand, then sharp enough (the part in gray at the labels' size, over the kept pixels)
    if cut.handShare > DESK_CAPTURE_HAND_MAX { view.reason = "mostly-hand"; return view }
    view.held = true   // from here on a view may still not be kept (blurred, small, the same as the last), but something is held
    view.sharp = gray.map { deskSharpness(gray: $0, keep: cut.keep, width: gw, height: gh) } ?? 0
    if view.sharp < DESK_CAPTURE_SHARP_MIN { view.reason = "blurry"; return view }
    // The part, every pixel not kept made transparent (row 0 of the bitmap is the top row, as in deskGray).
    let pw = part.width, ph = part.height
    // (a bitmap that cannot be drawn is counted as no mask: there is nothing to cut the view from)
    guard pw > 0, ph > 0, let ctx = CGContext(data: nil, width: pw, height: ph, bitsPerComponent: 8, bytesPerRow: pw * 4, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return refused("no-mask") }
    ctx.draw(part, in: CGRect(x: 0, y: 0, width: pw, height: ph))
    guard let data = ctx.data else { return refused("no-mask") }
    let px = data.assumingMemoryBound(to: UInt8.self), rb = ctx.bytesPerRow
    for y in 0..<ph {
        let ly = min(gh - 1, y * gh / ph)
        for x in 0..<pw {
            let lx = min(gw - 1, x * gw / pw)
            if cut.keep[ly * gw + lx] == 0 { let o = y * rb + x * 4; px[o] = 0; px[o + 1] = 0; px[o + 2] = 0; px[o + 3] = 0 }
        }
    }
    guard let masked = ctx.makeImage() else { return refused("no-mask") }
    let fx = Double(pw) / Double(gw), fy = Double(ph) / Double(gh)
    let box = CGRect(x: Double(cut.x0) * fx, y: Double(cut.y0) * fy, width: Double(cut.x1 - cut.x0) * fx, height: Double(cut.y1 - cut.y0) * fy).integral.intersection(CGRect(x: 0, y: 0, width: pw, height: ph))
    guard box.width >= 8, box.height >= 8 else { return refused("crop-too-small") }
    guard let cropped = masked.cropping(to: box) else { return refused("crop-too-small") }
    // v6.8.8 D1: big enough, then different enough from the last kept view
    if Double(min(box.width, box.height)) < DESK_CAPTURE_SIDE_MIN { view.reason = "too-small"; return view }
    view.sign = deskGray(cropped, width: DESK_CAPTURE_SIGN, height: DESK_CAPTURE_SIGN) ?? []
    view.aspect = Double(box.width) / Double(box.height)
    if !last.isEmpty {
        view.difference = deskViewDifference(view.sign, last, aspectA: view.aspect, aspectB: lastAspect)
        if view.difference < DESK_CAPTURE_DIFF_MIN { view.reason = "same-view"; return view }
    }
    view.picture = cropped
    return view
}

// ── v6.8.8 D0: measuring the held-object cut-out (only with the Desk Lab's measuring switch on) ──
// Nothing here decides anything the Desk Lab shows, and nothing is kept: every picture, crop and mask stays in memory
// for the one call and the result is numbers and reason codes only.

/// Apple's foreground instance labels for `image`, at the mask's own size (0 = background). nil: Vision gave no mask.
func deskInstanceLabels(_ image: CGImage) -> (labels: [UInt8], width: Int, height: Int)? {
    let request = VNGenerateForegroundInstanceMaskRequest()
    let handler = VNImageRequestHandler(cgImage: image, orientation: .up, options: [:])
    guard (try? handler.perform([request])) != nil, let observation = request.results?.first else { return nil }
    let buffer = observation.instanceMask
    CVPixelBufferLockBaseAddress(buffer, .readOnly)
    defer { CVPixelBufferUnlockBaseAddress(buffer, .readOnly) }
    let w = CVPixelBufferGetWidth(buffer), h = CVPixelBufferGetHeight(buffer), rowBytes = CVPixelBufferGetBytesPerRow(buffer)
    guard w > 0, h > 0, let base = CVPixelBufferGetBaseAddress(buffer) else { return nil }
    let bytes = base.assumingMemoryBound(to: UInt8.self)
    var labels = [UInt8](repeating: 0, count: w * h)
    for y in 0..<h { for x in 0..<w { labels[y * w + x] = bytes[y * rowBytes + x] } }
    return (labels, w, h)
}

/// Apple's person mask for `image` (1 = a person's pixel, at the mask's own size). nil: Vision gave none.
func deskPersonMask(_ image: CGImage) -> (mask: [UInt8], width: Int, height: Int)? {
    let request = VNGeneratePersonSegmentationRequest()
    request.qualityLevel = .balanced
    request.outputPixelFormat = kCVPixelFormatType_OneComponent8
    let handler = VNImageRequestHandler(cgImage: image, orientation: .up, options: [:])
    guard (try? handler.perform([request])) != nil, let observation = request.results?.first else { return nil }
    let buffer = observation.pixelBuffer
    CVPixelBufferLockBaseAddress(buffer, .readOnly)
    defer { CVPixelBufferUnlockBaseAddress(buffer, .readOnly) }
    let w = CVPixelBufferGetWidth(buffer), h = CVPixelBufferGetHeight(buffer), rowBytes = CVPixelBufferGetBytesPerRow(buffer)
    guard w > 0, h > 0, let base = CVPixelBufferGetBaseAddress(buffer) else { return nil }
    let bytes = base.assumingMemoryBound(to: UInt8.self)
    var mask = [UInt8](repeating: 0, count: w * h)
    for y in 0..<h { for x in 0..<w { mask[y * w + x] = bytes[y * rowBytes + x] >= 128 ? 1 : 0 } }
    return (mask, w, h)
}

/// One try at a closer view, measured four ways (deskSideMeasure in DeskMemory.swift for each):
///   cropCaps     today's way (deskFindSide): Apple's foreground mask on the crop around the hand, the hand taken away by
///                its capsules;
///   cropPerson   the same crop, the hand taken away by Apple's person mask;
///   frameCaps    the whole frame in place of the crop, the capsules;
///   framePerson  the whole frame and the person mask (the "second way" of the D0 plan).
/// The grip (what is "in the hand") is always the capsules widened. `crop`, `zones` (picture pixels), `restArea` and
/// `gridPerPixel` are what deskFindSide is given. Returns numbers and reason codes only: `<way>Why` ("kept", a
/// DeskSideCut reason, "no-mask", "crop-too-small", or "no-person" when Apple gave no person mask) and `<way>Ratio`;
/// `cropShare` (crop area / frame area), `cropInstances` / `frameInstances`, `cropGrip` / `frameGrip`, `cropSpanning` /
/// `frameSpanning` (-1 when that mask was not made), `largestHandShare` (crop), `personOnHand` (the share of the hand
/// capsules' pixels the person mask covers; -1 without a person mask), `ms`.
/// v6.8.8 D1: a fifth way, `cropPalm` = the cut the Desk Lab uses now (deskSideCut with `palm`: size in square palm
/// lengths of the holding hand, the desk rule after the hand is taken away); cropCaps stays the old cut, so one receipt
/// shows old against new on the same tries. `palm`: the palm at the try, grid pixels (0: cropPalm says what cropCaps
/// says). `cropPalmRatio`: the kept area in square palm lengths. `cropSurface`: instances in the grip the new desk rule
/// skips. `lift` (deskLift; 0 or less: the palm at the desk was not known, reported -1): measured only, it decides
/// nothing. `cropSpanShare`: deskSideMeasure's spanShare on the crop.
func deskMeasureSide(in image: CGImage, crop: CGRect, zones: [DeskZone], restArea: Double, gridPerPixel: Double, lift: Double = 0, palm: Double = 0) -> [String: Any] {
    let started = Date().timeIntervalSince1970 * 1000
    let W = image.width, H = image.height, frame = CGRect(x: 0, y: 0, width: W, height: H)
    let area = crop.integral.intersection(frame)
    var out: [String: Any] = ["cropShare": area.isNull || W * H == 0 ? 0 : deskRound4(Double(area.width * area.height) / Double(W * H)),
                              "cropInstances": -1, "frameInstances": -1, "cropGrip": -1, "frameGrip": -1, "cropSpanning": -1, "frameSpanning": -1,
                              "largestHandShare": -1.0, "personOnHand": -1.0, "cropSpanShare": -1.0, "cropSurface": -1,
                              "lift": lift > 0 ? (lift * 100).rounded() / 100 : -1.0]
    func put(_ way: String, _ m: DeskSideMeasure) { out["\(way)Why"] = m.kept ? "kept" : m.reason; out["\(way)Ratio"] = m.ratio }
    func miss(_ way: String, _ why: String) { out["\(way)Why"] = why; out["\(way)Ratio"] = -1.0 }
    let person = deskPersonMask(image)
    // The person mask sampled on a grid of lw × lh pixels laid over the picture from (ox, oy), sx × sy grid pixels per picture pixel.
    func handMask(_ lw: Int, _ lh: Int, ox: Double, oy: Double, sx: Double, sy: Double) -> [UInt8]? {
        guard let p = person, W > 0, H > 0 else { return nil }
        var m = [UInt8](repeating: 0, count: lw * lh)
        for y in 0..<lh {
            let py = min(p.height - 1, max(0, Int((oy + (Double(y) + 0.5) / sy) * Double(p.height) / Double(H))))
            for x in 0..<lw {
                let px = min(p.width - 1, max(0, Int((ox + (Double(x) + 0.5) / sx) * Double(p.width) / Double(W))))
                m[y * lw + x] = p.mask[py * p.width + px]
            }
        }
        return m
    }
    if let p = person, W > 0, H > 0 {
        // of the capsules' pixels (on the person mask's own grid), the share the person mask covers
        let fx = Double(p.width) / Double(W), fy = Double(p.height) / Double(H), f = (fx + fy) / 2
        let z = zones.map { DeskZone(ax: $0.ax * fx, ay: $0.ay * fy, bx: $0.bx * fx, by: $0.by * fy, r: $0.r * f, forearm: $0.forearm) }
        var caps = 0, covered = 0
        for y in 0..<p.height { for x in 0..<p.width {
            let px = Double(x) + 0.5, py = Double(y) + 0.5
            var hand = false
            for c in z {
                let dx = c.bx - c.ax, dy = c.by - c.ay, len2 = dx * dx + dy * dy, qx = px - c.ax, qy = py - c.ay
                let t = len2 > 0 ? max(0, min(1, (qx * dx + qy * dy) / len2)) : 0
                let ex = qx - t * dx, ey = qy - t * dy
                if ex * ex + ey * ey <= c.r * c.r { hand = true; break }
            }
            if hand { caps += 1; if p.mask[y * p.width + x] != 0 { covered += 1 } }
        } }
        out["personOnHand"] = caps > 0 ? (Double(covered) / Double(caps) * 100).rounded() / 100 : -1.0
    }
    // One grid (the crop, or the whole frame) cut both ways; returns the capsule way's counts.
    func cut(_ part: CGImage, _ at: CGRect, _ caps: String, _ byPerson: String, _ byPalm: String? = nil) -> DeskSideMeasure? {
        guard let l = deskInstanceLabels(part) else { miss(caps, "no-mask"); miss(byPerson, "no-mask"); if let p = byPalm { miss(p, "no-mask") }; return nil }
        let sx = Double(l.width) / Double(at.width), sy = Double(l.height) / Double(at.height), s = (sx + sy) / 2
        let ox = Double(at.minX), oy = Double(at.minY)
        let z = zones.map { DeskZone(ax: ($0.ax - ox) * sx, ay: ($0.ay - oy) * sy, bx: ($0.bx - ox) * sx, by: ($0.by - oy) * sy, r: $0.r * s, forearm: $0.forearm) }
        let m = deskSideMeasure(labels: l.labels, width: l.width, height: l.height, zones: z, restArea: restArea, gridPerLabel: gridPerPixel / s, handMask: nil)
        put(caps, m)
        if let p = byPalm {
            let q = deskSideMeasure(labels: l.labels, width: l.width, height: l.height, zones: z, restArea: restArea, gridPerLabel: gridPerPixel / s, handMask: nil, palm: palm)
            out["\(p)Why"] = q.kept ? "kept" : q.reason
            out["\(p)Ratio"] = palm > 0 ? q.palms : q.ratio
            out["cropSurface"] = q.surface
        }
        if let hm = handMask(l.width, l.height, ox: ox, oy: oy, sx: sx, sy: sy) {
            put(byPerson, deskSideMeasure(labels: l.labels, width: l.width, height: l.height, zones: z, restArea: restArea, gridPerLabel: gridPerPixel / s, handMask: hm))
        } else { miss(byPerson, "no-person") }
        return m
    }
    if !area.isNull, area.width >= 16, area.height >= 16, let part = image.cropping(to: area) {
        if let m = cut(part, area, "cropCaps", "cropPerson", "cropPalm") {
            out["cropInstances"] = m.instances; out["cropGrip"] = m.grip; out["cropSpanning"] = m.spanning; out["largestHandShare"] = m.largestHandShare
            out["cropSpanShare"] = m.spanShare
        }
    } else { miss("cropCaps", "crop-too-small"); miss("cropPerson", "crop-too-small"); miss("cropPalm", "crop-too-small") }
    if W > 0, H > 0, let m = cut(image, frame, "frameCaps", "framePerson") {
        out["frameInstances"] = m.instances; out["frameGrip"] = m.grip; out["frameSpanning"] = m.spanning
    }
    out["ms"] = Int(Date().timeIntervalSince1970 * 1000 - started)
    return out
}
