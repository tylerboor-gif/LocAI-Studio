// LocAI v6.8.7.3 Desk Lab rework (D11) — the work area as TAI sees it.
// One picture of the desk now, cropped to the marked work area, with each outlined object's number drawn beside it in a
// small black tag, so the model that looks can answer by number ("number 2") and LocAI can outline that object.
// Memory only: the picture is held with the run's object pictures (DeskPictures) until the run ends, and reaches the
// on-device model only through the launcher's look path. Nothing is written to disk here and nothing goes to a model.
import AppKit
import CoreGraphics
import CoreText
import Foundation

/// `corners`: the work area, 0–1 of the picture (empty: the whole picture). `tags`: each object's number and where its
/// tag goes (the middle of its box's top edge), 0–1 of the picture, top-left origin.
func deskLookPicture(_ image: CGImage, corners: [DeskPoint], tags: [(n: Int, x: Double, y: Double)]) -> (data: Data, width: Int, height: Int, box: [String: Double])? {
    let W = Double(image.width), H = Double(image.height)
    guard W > 0, H > 0 else { return nil }
    var x0 = 0.0, y0 = 0.0, x1 = 1.0, y1 = 1.0
    if corners.count == 4 {
        let xs = corners.map { $0.x }, ys = corners.map { $0.y }
        x0 = max(0, (xs.min() ?? 0) - 0.04); x1 = min(1, (xs.max() ?? 1) + 0.04)
        y0 = max(0, (ys.min() ?? 0) - 0.06); y1 = min(1, (ys.max() ?? 1) + 0.04)
    }
    let crop = CGRect(x: (x0 * W).rounded(.down), y: (y0 * H).rounded(.down), width: ((x1 - x0) * W).rounded(.down), height: ((y1 - y0) * H).rounded(.down))
    guard crop.width >= 16, crop.height >= 16, let part = image.cropping(to: crop) else { return nil }
    let scale = min(1.0, 1280.0 / Double(max(part.width, part.height)))
    let w = max(16, Int(Double(part.width) * scale)), h = max(16, Int(Double(part.height) * scale))
    guard let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return nil }
    ctx.interpolationQuality = .high
    ctx.draw(part, in: CGRect(x: 0, y: 0, width: w, height: h))
    let size = max(18.0, Double(h) * 0.045)
    let font = CTFontCreateWithName("Helvetica-Bold" as CFString, CGFloat(size), nil)
    let white = CGColor(red: 1, green: 1, blue: 1, alpha: 1)
    for t in tags {
        // The tag's place in this picture (top-left origin); the context draws from the bottom left.
        let px = (t.x - x0) / (x1 - x0) * Double(w), py = (t.y - y0) / (y1 - y0) * Double(h)
        guard px >= 0, px <= Double(w), py >= 0, py <= Double(h) else { continue }
        let attributes: [NSAttributedString.Key: Any] = [NSAttributedString.Key(kCTFontAttributeName as String): font, NSAttributedString.Key(kCTForegroundColorAttributeName as String): white]
        let line = CTLineCreateWithAttributedString(NSAttributedString(string: String(t.n), attributes: attributes))
        var ascent: CGFloat = 0, descent: CGFloat = 0, leading: CGFloat = 0
        let tw = CGFloat(CTLineGetTypographicBounds(line, &ascent, &descent, &leading)), pad = CGFloat(size * 0.3)
        let bw = tw + pad * 2, bh = ascent + descent + pad
        let bx = min(max(0, CGFloat(px) - bw / 2), max(0, CGFloat(w) - bw))
        let top = min(max(bh, CGFloat(py)), CGFloat(h))   // the tag sits just above the object
        let rect = CGRect(x: bx, y: CGFloat(h) - top, width: bw, height: bh)
        ctx.setFillColor(CGColor(red: 0, green: 0, blue: 0, alpha: 0.85)); ctx.fill(rect)
        ctx.setStrokeColor(white); ctx.setLineWidth(max(1, CGFloat(size * 0.08))); ctx.stroke(rect)
        ctx.textPosition = CGPoint(x: bx + pad, y: rect.minY + descent + pad / 2)
        CTLineDraw(line, ctx)
    }
    guard let out = ctx.makeImage(), let png = deskPNG(out) else { return nil }
    return (png.data, png.width, png.height, ["x": x0, "y": y0, "w": x1 - x0, "h": y1 - y0])
}
