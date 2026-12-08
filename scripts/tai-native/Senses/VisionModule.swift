// LocAI v6.8.5 M6 — module "vision" in LocAI Senses.app: text recognition (Vision).
//
// Vision consumes only the image-source layer (ImageSources.swift): it asks a source for one still, recognises text in
// memory and returns lines with their confidence. It never knows where the pixels came from and never writes them.
// A fixture image ("fixture") lets the smoke run on any Mac without the owner's content.

import CoreGraphics
import CoreText
import Foundation
import Vision

/// VERIFY (SDK 26.5): VNRecognizeTextRequest / VNImageRequestHandler (available since macOS 10.15; the newer
/// RecognizeTextRequest is not needed for this).
/// v6.8.5 Gate C: Vision's default minimumTextHeight is 1/32 of the image height, so on a whole-display capture
/// ordinary interface text (about 1/100 of the height) is skipped: loop C read 0 lines from a screen capture. Screen
/// captures pass a much smaller floor.
func recognizeTextLines(_ image: CGImage, fast: Bool, minimumTextHeight: Float? = nil) throws -> [(text: String, confidence: Float)] {
    try recognizeTextBoxes(image, fast: fast, minimumTextHeight: minimumTextHeight).map { ($0.text, $0.confidence) }
}
/// Lines with their boxes in image pixels (origin top-left), offset by `origin` when the image is a tile of a larger one.
func recognizeTextBoxes(_ image: CGImage, fast: Bool, minimumTextHeight: Float? = nil, origin: (x: Int, y: Int) = (0, 0)) throws -> [TileLine] {
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = fast ? .fast : .accurate
    request.usesLanguageCorrection = !fast
    if let m = minimumTextHeight { request.minimumTextHeight = m }
    try VNImageRequestHandler(cgImage: image, options: [:]).perform([request])
    let w = Double(image.width), h = Double(image.height)
    return (request.results ?? []).compactMap { obs in
        guard let top = obs.topCandidates(1).first else { return nil }
        let b = obs.boundingBox   // normalized, origin bottom-left
        return TileLine(text: top.string, confidence: top.confidence, x: Double(origin.x) + Double(b.minX) * w, y: Double(origin.y) + (1 - Double(b.maxY)) * h, w: Double(b.width) * w, h: Double(b.height) * h)
    }
}
/// v6.8.5 Gate D: a large screen capture is read whole (large text) and in overlapping full-resolution tiles (ordinary
/// interface text), then merged (VisionTiles.swift). Tiles are cropped in memory and never written.
let TILE_MINIMUM_TEXT_HEIGHT: Float = 1.0 / 150.0   // about 12 px on an 1,800 px tile
func recognizeScreenText(_ image: CGImage) throws -> (lines: [TileLine], tiles: Int) {
    let whole = try recognizeTextBoxes(image, fast: false, minimumTextHeight: SCREEN_MINIMUM_TEXT_HEIGHT)
    let plan = planTiles(width: image.width, height: image.height)
    guard !plan.isEmpty else { return (whole, 0) }
    var all = whole
    for t in plan {
        guard let crop = image.cropping(to: CGRect(x: t.x, y: t.y, width: t.w, height: t.h)) else { continue }
        all += try recognizeTextBoxes(crop, fast: false, minimumTextHeight: TILE_MINIMUM_TEXT_HEIGHT, origin: (t.x, t.y))
    }
    return (mergeTileLines(all), plan.count)
}

/// Two scalars describing how blank an image is (mean grey level and spread, 0–255, of a 64×36 grey thumbnail). No
/// pixels or text leave this function. A spread near 0 means a uniform image (for example a capture taken before
/// macOS let LocAI Senses see other apps' windows).
func imageBlankness(_ image: CGImage) -> [String: Int] {
    let w = 64, h = 36
    var px = [UInt8](repeating: 0, count: w * h)
    let drawn: Bool = px.withUnsafeMutableBytes { buf in
        guard let ctx = CGContext(data: buf.baseAddress, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue) else { return false }
        ctx.interpolationQuality = .medium
        ctx.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
        return true
    }
    guard drawn else { return [:] }
    let n = Double(px.count), mean = px.reduce(0.0) { $0 + Double($1) } / n
    let spread = (px.reduce(0.0) { $0 + (Double($1) - mean) * (Double($1) - mean) } / n).squareRoot()
    return ["meanLuminance": Int(mean.rounded()), "luminanceSpread": Int(spread.rounded())]
}
/// v6.8.5.3 Gate E corrective — the box holding non-black content, in per mille of the frame (x0, y0 top-left; x1, y1
/// exclusive). A correctly framed capture spans ~0…1000 on both axes; the owner-Mac bug showed ~0…500. Scalars only.
func imageContentBounds(_ image: CGImage, threshold: UInt8 = 10) -> [String: Int] {
    let w = 128, h = 72
    var px = [UInt8](repeating: 0, count: w * h)
    let drawn: Bool = px.withUnsafeMutableBytes { buf in
        guard let ctx = CGContext(data: buf.baseAddress, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue) else { return false }
        ctx.interpolationQuality = .low
        ctx.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
        return true
    }
    guard drawn else { return [:] }
    var x0 = w, y0 = h, x1 = -1, y1 = -1
    for y in 0..<h { for x in 0..<w where px[y * w + x] > threshold { x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y) } }
    if x1 < 0 { return ["contentX0": 0, "contentY0": 0, "contentX1": 0, "contentY1": 0] }
    // The bitmap context's row 0 is the image's top row (CGContext memory is top-down for this draw).
    return ["contentX0": x0 * 1000 / w, "contentY0": y0 * 1000 / h, "contentX1": (x1 + 1) * 1000 / w, "contentY1": (y1 + 1) * 1000 / h]
}
let SCREEN_MINIMUM_TEXT_HEIGHT: Float = 1.0 / 240.0   // about 9 px on a 2160 px tall capture

/// A small, deterministic test image drawn in memory: dark text on white.
func visionFixtureImage() -> CGImage? {
    let w = 640, h = 160
    guard let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return nil }
    ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1)); ctx.fill(CGRect(x: 0, y: 0, width: w, height: h))
    let text = "LOCAI VISION SMOKE" as CFString
    let font = CTFontCreateWithName("Helvetica-Bold" as CFString, 56, nil)
    let attrs = [kCTFontAttributeName: font, kCTForegroundColorAttributeName: CGColor(red: 0, green: 0, blue: 0, alpha: 1)] as CFDictionary
    let line = CTLineCreateWithAttributedString(CFAttributedStringCreate(nil, text, attrs))
    ctx.textPosition = CGPoint(x: 24, y: 56)
    CTLineDraw(line, ctx)
    return ctx.makeImage()
}

final class VisionModule: BrokerModule {
    let id = "vision"
    let version = "2"   // v6.8.8.6 session 5A (F3): recognizeTable beside recognizeText
    func manifest() -> [String: Any] {
        ["id": id, "version": version, "operations": ["recognizeText", "recognizeTable"], "tables": visionTablesCompiled() ? "compiled" : "not-compiled", "readiness": "ready", "readinessReason": "",
         "permission": "not-required", "consumes": "image-source/1", "osGating": ["minimum": "26.0"]]
    }
    func invoke(_ call: BrokerCall) {
        guard call.op == "recognizeText" || call.op == "recognizeTable" else { call.fail("unknown-op", "vision has no operation \(call.op).", .invalid); return }
        // F3: the table reader is asked before any image is taken, so a build without it captures nothing.
        if call.op == "recognizeTable" && !visionTablesCompiled() { call.fail("tables-not-compiled", "This build of LocAI Senses has no table reader (its spellings did not typecheck on this SDK).", .unavailable); return }
        let sourceId = call.args["source"] as? String ?? ""
        let fast = (call.args["fast"] as? Bool) == true
        Task { @MainActor in
            let started = Date()
            do {
                let image: CGImage
                if sourceId == "fixture" {
                    guard let f = visionFixtureImage() else { call.fail("fixture", "The fixture image could not be drawn.", .error); return }
                    image = f
                } else {
                    guard let source = imageSource(sourceId) else { call.fail("unknown-source", "No image source \(sourceId).", .invalid); return }
                    image = try await source.still(call.args)
                }
                let captureMs = Int(Date().timeIntervalSince(started) * 1000)
                if call.op == "recognizeTable" {
                    let tables = try await visionReadTables(image)
                    call.finish(["tables": tables.map { ["rows": $0] }, "source": sourceId, "width": image.width, "height": image.height, "captureMs": captureMs,
                                 "recognizeMs": Int(Date().timeIntervalSince(started) * 1000) - captureMs, "kept": false],
                                receiptExtra: ["tableCount": tables.count, "source": sourceId])
                    return
                }
                let minHeight: Float? = sourceId == "screen" ? SCREEN_MINIMUM_TEXT_HEIGHT : nil
                var tiles = 0
                let lines: [(text: String, confidence: Float)]
                if sourceId == "screen" { let r = try recognizeScreenText(image); tiles = r.tiles; lines = r.lines.map { ($0.text, $0.confidence) } }
                else { lines = try recognizeTextLines(image, fast: fast, minimumTextHeight: minHeight) }
                let text = lines.map { $0.text }.joined(separator: "\n")
                var out: [String: Any] = ["lines": lines.map { ["text": $0.text, "confidence": Double($0.confidence)] }, "text": String(text.prefix(20000)),
                             "source": sourceId, "width": image.width, "height": image.height, "captureMs": captureMs,
                             "recognizeMs": Int(Date().timeIntervalSince(started) * 1000) - captureMs, "kept": false]
                if let m = minHeight { out["minimumTextHeight"] = Double(m) }
                if sourceId == "screen" { for (k, v) in imageBlankness(image) { out[k] = v }; out["tiles"] = tiles }
                call.finish(out,
                            receiptExtra: ["lineCount": lines.count, "source": sourceId])
            } catch ImageSourceError.refused(let why) { call.fail("refused", why, .refused)
            } catch ImageSourceError.unavailable(let why) { call.fail("unavailable", why, .unavailable)
            } catch ImageSourceError.invalid(let why) { call.fail("invalid", why, .invalid)
            } catch { call.fail("vision-error", "Text recognition failed: \(error)", .error) }
        }
    }
    func shutdown() {}
}
