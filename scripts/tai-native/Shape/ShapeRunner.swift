// LocAI v6.8.8.1 Gate A — LocAI Shape's Core ML side: the picture in, SHARP once, the Gaussians out.
// Written for LocAI; the model's interface (input "image" (1, 3, 1536, 1536) float32 0…1 and "disparity_factor" (1,);
// five outputs named below) is from the Core ML package's own card and conversion script (pearsonkyle/Sharp-coreml).
import CoreGraphics
import CoreML
import Foundation
import ImageIO

struct ShapeFailure: Error { let code: String; let message: String }

let SHAPE_OUTPUTS = ["mean_vectors_3d_positions", "singular_values_scales", "quaternions_rotations", "colors_rgb_linear", "opacities_alpha_channel"]
/// The background a cut-out with transparency is set on before SHARP sees it (mid grey, sRGB).
let SHAPE_NEUTRAL_GREY: [UInt8] = [128, 128, 128]

/// Decodes a picture file (PNG, JPEG, HEIC …) with ImageIO.
func shapeLoadPicture(_ path: String) throws -> CGImage {
    guard let source = CGImageSourceCreateWithURL(URL(fileURLWithPath: path) as CFURL, nil),
          let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else { throw ShapeFailure(code: "bad-picture", message: "The picture could not be read.") }
    return image
}

/// One byte per pixel of a mask picture (row 0 at the top): its grey level, or its alpha when it has one.
func shapeLoadMask(_ path: String) throws -> (bytes: [UInt8], width: Int, height: Int) {
    let image = try shapeLoadPicture(path)
    let w = image.width, h = image.height
    var rgba = [UInt8](repeating: 0, count: w * h * 4)
    let drawn: Bool = rgba.withUnsafeMutableBytes { buf in
        guard let ctx = CGContext(data: buf.baseAddress, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return false }
        ctx.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
        return true
    }
    guard drawn else { throw ShapeFailure(code: "bad-picture", message: "The mask could not be read.") }
    let hasAlpha = ![.none, .noneSkipFirst, .noneSkipLast].contains(image.alphaInfo)
    var mask = [UInt8](repeating: 0, count: w * h)
    for i in 0..<(w * h) { mask[i] = hasAlpha ? rgba[i * 4 + 3] : rgba[i * 4] }
    return (mask, w, h)
}

/// The model's image input: the picture stretched to 1536 × 1536 in sRGB, set on `background` first (so a cut-out's
/// transparent part reads as that colour), as float32 0…1 in channel-first order.
func shapeInputArray(_ image: CGImage, background: [UInt8]) throws -> MLMultiArray {
    let side = SHAPE_INPUT_SIDE
    var rgba = [UInt8](repeating: 0, count: side * side * 4)
    let drawn: Bool = rgba.withUnsafeMutableBytes { buf in
        guard let space = CGColorSpace(name: CGColorSpace.sRGB),
              let ctx = CGContext(data: buf.baseAddress, width: side, height: side, bitsPerComponent: 8, bytesPerRow: side * 4, space: space, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return false }
        ctx.setFillColor(red: CGFloat(background[0]) / 255, green: CGFloat(background[1]) / 255, blue: CGFloat(background[2]) / 255, alpha: 1)
        ctx.fill(CGRect(x: 0, y: 0, width: side, height: side))
        ctx.interpolationQuality = .high
        ctx.draw(image, in: CGRect(x: 0, y: 0, width: side, height: side))
        return true
    }
    guard drawn else { throw ShapeFailure(code: "bad-picture", message: "The picture could not be prepared.") }
    let array = try MLMultiArray(shape: [1, 3, NSNumber(value: side), NSNumber(value: side)], dataType: .float32)
    array.withUnsafeMutableBufferPointer(ofType: Float.self) { ptr, strides in
        let cs = strides[1], rs = strides[2], xs = strides[3]
        for y in 0..<side { for x in 0..<side {
            let p = (y * side + x) * 4
            for c in 0..<3 { ptr[c * cs + y * rs + x * xs] = Float(rgba[p + c]) / 255 }
        } }
    }
    return array
}

/// A (1, N, k) or (1, N) output as N·k contiguous floats, whatever its strides and element type.
func shapeFlatten(_ a: MLMultiArray, width k: Int) throws -> [Float] {
    let shape = a.shape.map { $0.intValue }, strides = a.strides.map { $0.intValue }
    guard shape.count >= 2, shape[0] == 1, k == 1 ? (shape.count == 2 || (shape.count == 3 && shape[2] == 1)) : (shape.count == 3 && shape[2] == k) else {
        throw ShapeFailure(code: "runner-failed", message: "The model answered with an unexpected shape \(shape).")
    }
    let n = shape[1], sn = strides[1], sk = shape.count == 3 ? strides[2] : 0
    var out = [Float](repeating: 0, count: n * k)
    switch a.dataType {
    case .float32:
        a.withUnsafeBufferPointer(ofType: Float.self) { p in for i in 0..<n { for j in 0..<k { out[i * k + j] = p[i * sn + j * sk] } } }
    case .double:
        a.withUnsafeBufferPointer(ofType: Double.self) { p in for i in 0..<n { for j in 0..<k { out[i * k + j] = Float(p[i * sn + j * sk]) } } }
    #if arch(arm64)
    case .float16:
        a.withUnsafeBufferPointer(ofType: Float16.self) { p in for i in 0..<n { for j in 0..<k { out[i * k + j] = Float(p[i * sn + j * sk]) } } }
    #endif
    default:
        for i in 0..<n { for j in 0..<k { out[i * k + j] = a[shape.count == 3 ? [0, i, j] as [NSNumber] : [0, i] as [NSNumber]].floatValue } }
    }
    return out
}

/// The compiled model, from the cache when it is there; otherwise compiled once and moved into the cache.
func shapeCompiledModel(package: String, cacheDir: String, key: String) async throws -> (url: URL, compiledNow: Bool) {
    let fm = FileManager.default
    guard fm.fileExists(atPath: package) else { throw ShapeFailure(code: "no-model", message: "SHARP's model is not installed. Run npm run sharp:setup.") }
    let cached = URL(fileURLWithPath: cacheDir).appendingPathComponent("sharp-\(key).mlmodelc")
    if fm.fileExists(atPath: cached.appendingPathComponent("coremldata.bin").path) { return (cached, false) }
    try fm.createDirectory(atPath: cacheDir, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
    let compiled: URL
    do { compiled = try await MLModel.compileModel(at: URL(fileURLWithPath: package)) }
    catch { throw ShapeFailure(code: "model-failed", message: "SHARP's model could not be compiled: \(error.localizedDescription)") }
    try? fm.removeItem(at: cached)
    do { try fm.moveItem(at: compiled, to: cached) } catch { return (compiled, true) }   // used from where it was made
    return (cached, true)
}

/// Peak memory footprint of this process so far (bytes), as the system's ledger counts it, and the peak resident size.
func shapeMemoryPeaks() -> (footprint: Double, resident: Double) {
    var info = task_vm_info_data_t()
    var count = mach_msg_type_number_t(MemoryLayout<task_vm_info_data_t>.size / MemoryLayout<integer_t>.size)
    let kr = withUnsafeMutablePointer(to: &info) { $0.withMemoryRebound(to: integer_t.self, capacity: Int(count)) { task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &count) } }
    var usage = rusage()
    getrusage(RUSAGE_SELF, &usage)
    return (kr == KERN_SUCCESS ? Double(info.ledger_phys_footprint_peak) : -1, Double(usage.ru_maxrss))
}

/// SHARP once: picture and disparity factor in, Gaussians in its NDC space out. `computeUnits`: all, cpuAndGPU,
/// cpuAndNeuralEngine or cpuOnly.
func shapePredict(modelURL: URL, input: MLMultiArray, disparity: Float, computeUnits: String) throws -> ShapeGaussians {
    let config = MLModelConfiguration()
    let units: [String: MLComputeUnits] = ["cpuOnly": .cpuOnly, "cpuAndGPU": .cpuAndGPU, "cpuAndNeuralEngine": .cpuAndNeuralEngine]
    config.computeUnits = units[computeUnits] ?? .all
    let model: MLModel
    do { model = try MLModel(contentsOf: modelURL, configuration: config) }
    catch { throw ShapeFailure(code: "model-failed", message: "SHARP's model could not be loaded: \(error.localizedDescription)") }
    let factor = try MLMultiArray(shape: [1], dataType: .float32)
    factor[0] = NSNumber(value: disparity)
    let features = try MLDictionaryFeatureProvider(dictionary: ["image": MLFeatureValue(multiArray: input), "disparity_factor": MLFeatureValue(multiArray: factor)])
    let output: MLFeatureProvider
    do { output = try model.prediction(from: features) }
    catch { throw ShapeFailure(code: "runner-failed", message: "SHARP did not finish: \(error.localizedDescription)") }
    var arrays: [MLMultiArray] = []
    for name in SHAPE_OUTPUTS {
        guard let a = output.featureValue(for: name)?.multiArrayValue else { throw ShapeFailure(code: "runner-failed", message: "The model's answer has no \(name).") }
        arrays.append(a)
    }
    var g = ShapeGaussians()
    g.means = try shapeFlatten(arrays[0], width: 3); g.scales = try shapeFlatten(arrays[1], width: 3)
    g.quats = try shapeFlatten(arrays[2], width: 4); g.colors = try shapeFlatten(arrays[3], width: 3)
    g.opacities = try shapeFlatten(arrays[4], width: 1)
    let n = g.opacities.count
    guard g.means.count == n * 3, g.scales.count == n * 3, g.quats.count == n * 4, g.colors.count == n * 3 else {
        throw ShapeFailure(code: "runner-failed", message: "The model's five outputs disagree on how many Gaussians there are.")
    }
    return g
}
