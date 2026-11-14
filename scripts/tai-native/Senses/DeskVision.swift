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
    struct Picture { let png: Data; let width: Int; let height: Int; let box: [String: Double]; let stillWidth: Int; let stillHeight: Int }
    private let lock = NSLock()
    private var pictures: [Int: Picture] = [:]
    private var order: [Int] = []
    func put(_ id: Int, _ p: Picture) {
        lock.lock(); defer { lock.unlock() }
        pictures[id] = p; order.removeAll { $0 == id }; order.append(id)
        while order.count > 24 { pictures[order.removeFirst()] = nil }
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
    out.found = true; out.fromInstance = false; out.picture = picture; out.outline = regionHull
    out.x0 = Double(box.minX); out.y0 = Double(box.minY); out.x1 = Double(box.maxX); out.y1 = Double(box.maxY)
    return out
}

/// What the page is told about a found object (0–1 of the picture, top-left origin), and its picture put in the store.
func deskObjectInfo(id: Int, found: DeskFound, imageWidth W: Int, imageHeight H: Int) -> [String: Any] {
    func r4(_ x: Double) -> Double { (x * 10000).rounded() / 10000 }
    var info: [String: Any] = ["id": id, "found": found.found, "fromInstance": found.fromInstance, "instances": found.instances,
                               "inside": r4(found.inside), "cover": r4(found.cover), "score": r4(found.score), "picture": false]
    if !found.reason.isEmpty { info["reason"] = found.reason }
    guard found.found, W > 0, H > 0 else { return info }
    let box: [String: Double] = ["x": r4(found.x0 / Double(W)), "y": r4(found.y0 / Double(H)), "w": r4((found.x1 - found.x0) / Double(W)), "h": r4((found.y1 - found.y0) / Double(H))]
    info["box"] = box
    info["outline"] = found.outline.map { [r4($0.x / Double(W)), r4($0.y / Double(H))] }
    if let picture = found.picture, let png = deskPNG(picture) {
        DeskPictures.shared.put(id, DeskPictures.Picture(png: png.data, width: png.width, height: png.height, box: box, stillWidth: W, stillHeight: H))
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
struct DeskSideFound { var picture: CGImage? = nil; var reason = ""; var ratio = -1.0 }
func deskFindSide(in image: CGImage, crop: CGRect, zones: [DeskZone], restArea: Double, gridPerPixel: Double) -> DeskSideFound {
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
    let inLabels = zones.map { DeskZone(ax: ($0.ax - ox) * sx, ay: ($0.ay - oy) * sy, bx: ($0.bx - ox) * sx, by: ($0.by - oy) * sy, r: $0.r * s) }
    let cut = deskSideCut(labels: labels, width: gw, height: gh, zones: inLabels, restArea: restArea, gridPerLabel: gridPerPixel / s)
    guard cut.found else { return DeskSideFound(picture: nil, reason: cut.reason.isEmpty ? "no-mask" : cut.reason, ratio: cut.ratio) }
    // The part, every pixel not kept made transparent (row 0 of the bitmap is the top row, as in deskGray).
    let pw = part.width, ph = part.height
    // (a bitmap that cannot be drawn is counted as no mask: there is nothing to cut the view from)
    guard pw > 0, ph > 0, let ctx = CGContext(data: nil, width: pw, height: ph, bitsPerComponent: 8, bytesPerRow: pw * 4, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return DeskSideFound(picture: nil, reason: "no-mask", ratio: cut.ratio) }
    ctx.draw(part, in: CGRect(x: 0, y: 0, width: pw, height: ph))
    guard let data = ctx.data else { return DeskSideFound(picture: nil, reason: "no-mask", ratio: cut.ratio) }
    let px = data.assumingMemoryBound(to: UInt8.self), rb = ctx.bytesPerRow
    for y in 0..<ph {
        let ly = min(gh - 1, y * gh / ph)
        for x in 0..<pw {
            let lx = min(gw - 1, x * gw / pw)
            if cut.keep[ly * gw + lx] == 0 { let o = y * rb + x * 4; px[o] = 0; px[o + 1] = 0; px[o + 2] = 0; px[o + 3] = 0 }
        }
    }
    guard let masked = ctx.makeImage() else { return DeskSideFound(picture: nil, reason: "no-mask", ratio: cut.ratio) }
    let fx = Double(pw) / Double(gw), fy = Double(ph) / Double(gh)
    let box = CGRect(x: Double(cut.x0) * fx, y: Double(cut.y0) * fy, width: Double(cut.x1 - cut.x0) * fx, height: Double(cut.y1 - cut.y0) * fy).integral.intersection(CGRect(x: 0, y: 0, width: pw, height: ph))
    guard box.width >= 8, box.height >= 8 else { return DeskSideFound(picture: nil, reason: "crop-too-small", ratio: cut.ratio) }
    guard let cropped = masked.cropping(to: box) else { return DeskSideFound(picture: nil, reason: "crop-too-small", ratio: cut.ratio) }
    return DeskSideFound(picture: cropped, reason: "", ratio: cut.ratio)
}
