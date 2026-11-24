// LocAI v6.8.8.1 Gate A — LocAI Shape.app entry point (bundle id local.locai.shape).
// A one-shot runner: the LocAI launcher starts it for one scan and it exits when done, so SHARP's ~5 GB is freed at once.
// It is never resident, never inside LocAI Senses next to Qwen, and holds no macOS privacy permissions.
//
//   LocAIShape --job <job.json>     the job file sits in the launcher's 0700 exchange directory (never in arguments):
//     { picture, mask?, background?: [r,g,b], focalPx?, decimate, model, cache, modelKey, out, lock, computeUnits? }
//
// It writes `out` as `out.partial` first and renames it only when whole, so a cancel (the launcher kills the process)
// never leaves a partial .ply under the real name. One scan at a time: `lock` is held with flock while it runs.
// It prints exactly one JSON line on stdout: ok, the timings, peak memory, Gaussian counts (before, in the mask, trimmed as
// behind the seen surface, after), bytes and the focal length.
import CoreGraphics
import Foundation

let shapeStarted = Date()
func shapeMs(since t: Date) -> Int { Int((Date().timeIntervalSince(t) * 1000).rounded()) }
func shapeSay(_ object: [String: Any]) {
    if let data = try? JSONSerialization.data(withJSONObject: object, options: [.sortedKeys]), let line = String(data: data, encoding: .utf8) { print(line) }
    fflush(stdout)
}
func shapeFail(_ code: String, _ message: String) -> Never {
    let peaks = shapeMemoryPeaks()
    shapeSay(["ok": false, "code": code, "message": message, "wallMs": shapeMs(since: shapeStarted), "peakFootprintBytes": peaks.footprint, "peakResidentBytes": peaks.resident])
    exit(code == "busy" ? 75 : 1)
}

let args = CommandLine.arguments
guard let jobAt = args.firstIndex(of: "--job"), jobAt + 1 < args.count else { shapeFail("bad-job", "LocAI Shape is started by the LocAI launcher, not directly.") }
guard let jobData = FileManager.default.contents(atPath: args[jobAt + 1]),
      let job = (try? JSONSerialization.jsonObject(with: jobData)) as? [String: Any] else { shapeFail("bad-job", "The job could not be read.") }
func text(_ key: String) -> String? { (job[key] as? String).flatMap { $0.isEmpty ? nil : $0 } }
guard let picturePath = text("picture"), let modelPath = text("model"), let cacheDir = text("cache"), let outPath = text("out"), outPath.hasSuffix(".ply"),
      let lockPath = text("lock") else { shapeFail("bad-job", "The job is missing a path.") }
let decimate = (job["decimate"] as? NSNumber)?.doubleValue ?? 1
let modelKey = text("modelKey") ?? "unkeyed"
let background = ((job["background"] as? [NSNumber])?.map { UInt8(clamping: $0.intValue) }).flatMap { $0.count == 3 ? $0 : nil } ?? SHAPE_NEUTRAL_GREY

// One scan at a time, even across two launchers: the lock is released by the system when this process ends.
let outDir = (outPath as NSString).deletingLastPathComponent
try? FileManager.default.createDirectory(atPath: outDir, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
let lockFd = open(lockPath, O_CREAT | O_RDWR, 0o600)
guard lockFd >= 0, flock(lockFd, LOCK_EX | LOCK_NB) == 0 else { shapeFail("busy", "Another scan is running.") }
let partialPath = outPath + ".partial"
unlink(partialPath)

let picture: CGImage
do { picture = try shapeLoadPicture(picturePath) } catch let f as ShapeFailure { shapeFail(f.code, f.message) } catch { shapeFail("bad-picture", "The picture could not be read.") }
let width = picture.width, height = picture.height
let focalGiven = (job["focalPx"] as? NSNumber)?.doubleValue
let focalPx = focalGiven.flatMap { $0 > 0 ? $0 : nil } ?? shapeFocalFromMM(width: width, height: height)
let focalSource = focalGiven.flatMap { $0 > 0 ? $0 : nil } != nil ? "given" : "default-30mm"

do {
    let loadStarted = Date()
    let compiled = try await shapeCompiledModel(package: modelPath, cacheDir: cacheDir, key: modelKey)
    let input = try shapeInputArray(picture, background: background)
    let loadMs = shapeMs(since: loadStarted)
    let predictStarted = Date()
    let g = try shapePredict(modelURL: compiled.url, input: input, disparity: shapeDisparityFactor(focalPx: focalPx, width: width), computeUnits: text("computeUnits") ?? "all")
    let predictMs = shapeMs(since: predictStarted)
    let postStarted = Date()
    var keep = Array(0..<g.count)
    var maskWidth = 0, maskHeight = 0
    if let maskPath = text("mask") {
        let m = try shapeLoadMask(maskPath)
        keep = shapeMaskKeep(g, mask: m.bytes, maskW: m.width, maskH: m.height)
        maskWidth = m.width; maskHeight = m.height
    }
    let kept = keep.count
    guard kept > 0 else { throw ShapeFailure(code: "nothing-kept", message: "No part of the scene fell inside the object's outline.") }
    // v6.8.8.1 re-check: only the surface the camera saw (ShapeMath shapeFrontSurface); what lies behind it is trimmed
    let front = shapeFrontSurface(g, among: keep)
    guard !front.isEmpty else { throw ShapeFailure(code: "nothing-kept", message: "No part of the scene fell inside the object's outline.") }
    let chosen = shapeDecimate(g, among: front, keepRatio: decimate)
    let metric = shapeUnproject(g, indices: chosen, sx: Double(width) / (2 * focalPx), sy: Double(height) / (2 * focalPx))
    let ply = shapePLY(metric, focalPx: focalPx, width: width, height: height)
    let postMs = shapeMs(since: postStarted)
    guard FileManager.default.createFile(atPath: partialPath, contents: ply, attributes: [.posixPermissions: 0o600]) else { throw ShapeFailure(code: "write-failed", message: "The 3D copy could not be saved.") }
    guard rename(partialPath, outPath) == 0 else { unlink(partialPath); throw ShapeFailure(code: "write-failed", message: "The 3D copy could not be saved.") }
    let peaks = shapeMemoryPeaks()
    shapeSay(["ok": true, "ms": predictMs, "loadMs": loadMs, "postMs": postMs, "wallMs": shapeMs(since: shapeStarted), "compiledNow": compiled.compiledNow,
              "peakFootprintBytes": peaks.footprint, "peakResidentBytes": peaks.resident,
              "gaussiansBefore": g.count, "gaussiansInMask": kept, "gaussiansTrimmed": kept - front.count, "gaussiansAfter": metric.count, "bytes": ply.count,
              "focalPx": (focalPx * 100).rounded() / 100, "focalSource": focalSource, "disparityFactor": Double(shapeDisparityFactor(focalPx: focalPx, width: width)),
              "inputWidth": width, "inputHeight": height, "maskWidth": maskWidth, "maskHeight": maskHeight, "decimate": decimate])
    exit(0)
} catch let f as ShapeFailure {
    unlink(partialPath); shapeFail(f.code, f.message)
} catch {
    unlink(partialPath); shapeFail("runner-failed", error.localizedDescription)
}
