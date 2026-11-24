// LocAI v6.8.8.1 Gate A — LocAI Shape's arithmetic (Foundation only, so a Swift test compiles it with no Core ML).
//
// What SHARP's Core ML model returns, and what this file does with it. Every convention here follows Apple's own
// pipeline (ml-sharp, src/sharp/cli/predict.py predict_image, src/sharp/utils/gaussians.py unproject_gaussians and
// save_ply), not the community runner sharp.swift, which carries no licence and was read only for the model's
// input and output names:
//   - The model sees the picture stretched to 1536 × 1536, values 0…1, with disparity_factor = focal px / width.
//   - It returns Gaussians in its "NDC" space. Apple then unprojects them to metres with the inverse of
//     ndc_matrix · intrinsics, which for a centred camera is the diagonal scale (width / 2f, height / 2f, 1). The
//     covariances are scaled the same way and decomposed again, so a turned copy keeps its true proportions.
//     (sharp.swift writes the NDC values as they come, so its files are stretched in x and y against depth.)
//   - save_ply's layout: vertex x y z f_dc_0..2 opacity scale_0..2 rot_0..3 (all float), then extrinsic (16),
//     intrinsic (9), image_size (2), frame (2), disparity (2: the 10th and 90th percentile of 1 / z), color_space
//     (0 = sRGB) and version (1 5 0). Colours are written as sRGB in degree-0 spherical harmonics, opacity as a
//     logit, scales as logarithms. Quaternions are w x y z.
import Foundation

/// SHARP's fixed input size (the converted model's only shape).
let SHAPE_INPUT_SIDE = 1536
/// Apple's default when a picture carries no focal length: 30 mm on 35 mm film (ml-sharp io.load_rgb).
let SHAPE_DEFAULT_FOCAL_MM = 30.0
/// Below this a Gaussian's projected point must not fall (z in metres); behind or at the camera is never kept.
let SHAPE_MIN_Z: Float = 1e-6

/// Gaussians in flat arrays: means and scales 3 per Gaussian, quaternions 4 (w x y z), colours 3 (linear RGB 0…1),
/// opacities 1 (0…1). Scales are standard deviations (Apple's "singular values"), not logarithms.
struct ShapeGaussians {
    var means: [Float] = []
    var scales: [Float] = []
    var quats: [Float] = []
    var colors: [Float] = []
    var opacities: [Float] = []
    var count: Int { opacities.count }
}

/// Focal length in pixels for a picture `width` × `height` taken at `mm` on 35 mm film (ml-sharp convert_focallength).
func shapeFocalFromMM(width: Int, height: Int, mm: Double = SHAPE_DEFAULT_FOCAL_MM) -> Double {
    mm * (Double(width * width + height * height)).squareRoot() / (36.0 * 36.0 + 24.0 * 24.0).squareRoot()
}

/// Focal length in pixels of a camera whose horizontal field of view is `fovDeg` over `frameWidth` pixels.
func shapeFocalFromFOV(frameWidth: Int, fovDeg: Double) -> Double {
    (Double(frameWidth) / 2) / tan(fovDeg * .pi / 360)
}

/// The model's second input: focal length over the picture's own width (ml-sharp predict_image).
func shapeDisparityFactor(focalPx: Double, width: Int) -> Float { Float(focalPx / Double(width)) }

/// Indices of the Gaussians whose centre projects inside the mask. `mask` is `maskW` × `maskH` bytes over the input
/// picture (row 0 at the top); a byte of 128 or more keeps. The projection is the model's NDC divided by depth:
/// u = (x / z + 1) · W / 2, v = (y / z + 1) · H / 2 (OpenCV: x right, y down, z forward).
func shapeMaskKeep(_ g: ShapeGaussians, mask: [UInt8], maskW: Int, maskH: Int) -> [Int] {
    guard maskW > 0, maskH > 0, mask.count == maskW * maskH else { return [] }
    var keep: [Int] = []
    keep.reserveCapacity(g.count / 4)
    for i in 0..<g.count {
        let z = g.means[i * 3 + 2]
        if !(z > SHAPE_MIN_Z) { continue }
        let u = (g.means[i * 3] / z + 1) * Float(maskW) / 2, v = (g.means[i * 3 + 1] / z + 1) * Float(maskH) / 2
        if !(u >= 0 && v >= 0 && u < Float(maskW) && v < Float(maskH)) { continue }
        if mask[Int(v) * maskW + Int(u)] >= 128 { keep.append(i) }
    }
    return keep
}

/// v6.8.8.1 re-check (Ty, 11-24: "the white spray that trails off the copy"). SHARP returns two Gaussians for each cell of
/// a 768 × 768 grid over the picture (1,179,648 in all): the surface the camera saw, and a guess at what lies behind it.
/// Inside the object's outline that second guess is the desk under the object; along the outline, pixels that are part
/// object and part desk get depths between the two. The mask keeps both (it only asks where a Gaussian projects), and a
/// turned copy shows them as a pale spray trailing back from its edges. The rule: a Gaussian stays only when it is within
/// `tolerance` of its own depth of the nearest surface the camera saw there — the closest Gaussian among those kept in
/// its own grid cell and the eight around it. Everything behind that surface goes. Returned in `among`'s order.
let SHAPE_GRID_SIDE = 768
let SHAPE_FRONT_TOLERANCE: Float = 0.03
func shapeFrontSurface(_ g: ShapeGaussians, among: [Int], grid: Int = SHAPE_GRID_SIDE, tolerance: Float = SHAPE_FRONT_TOLERANCE) -> [Int] {
    guard grid > 0, !among.isEmpty else { return among }
    var nearest = [Float](repeating: .infinity, count: grid * grid)
    var cells = [Int](repeating: -1, count: among.count)
    for (k, i) in among.enumerated() {
        let z = g.means[i * 3 + 2]
        if !(z > SHAPE_MIN_Z) { continue }
        let u = (g.means[i * 3] / z + 1) * Float(grid) / 2, v = (g.means[i * 3 + 1] / z + 1) * Float(grid) / 2
        if !(u >= 0 && v >= 0 && u < Float(grid) && v < Float(grid)) { continue }
        let c = Int(v) * grid + Int(u)
        cells[k] = c
        if z < nearest[c] { nearest[c] = z }
    }
    var keep: [Int] = []
    keep.reserveCapacity(among.count)
    for (k, i) in among.enumerated() {
        let c = cells[k]
        if c < 0 { continue }
        let cx = c % grid, cy = c / grid
        var front = Float.infinity
        for dy in -1...1 { for dx in -1...1 {
            let x = cx + dx, y = cy + dy
            if x >= 0 && y >= 0 && x < grid && y < grid { front = min(front, nearest[y * grid + x]) }
        } }
        if g.means[i * 3 + 2] <= front * (1 + tolerance) { keep.append(i) }
    }
    return keep
}

/// Keeps the `keepRatio` share of `among` (at least one) with the largest s0·s1·s2·opacity, as the community runner's
/// decimation does; ties go to the lower index. Returned in ascending index order. A ratio of 1 or more keeps all.
func shapeDecimate(_ g: ShapeGaussians, among: [Int], keepRatio: Double) -> [Int] {
    if keepRatio >= 1 || among.isEmpty { return among }
    let keepCount = max(1, Int((Double(among.count) * max(0, keepRatio)).rounded()))
    var scored = among.map { i -> (Int, Float) in (i, g.scales[i * 3] * g.scales[i * 3 + 1] * g.scales[i * 3 + 2] * g.opacities[i]) }
    scored.sort { $0.1 != $1.1 ? $0.1 > $1.1 : $0.0 < $1.0 }
    return scored.prefix(keepCount).map { $0.0 }.sorted()
}

/// Rotation matrix (row-major, 9) of the unit quaternion w x y z.
func shapeQuatToMatrix(_ w: Double, _ x: Double, _ y: Double, _ z: Double) -> [Double] {
    let n = (w * w + x * x + y * y + z * z).squareRoot()
    let (a, b, c, d) = n > 0 ? (w / n, x / n, y / n, z / n) : (1, 0, 0, 0)
    return [1 - 2 * (c * c + d * d), 2 * (b * c - a * d), 2 * (b * d + a * c),
            2 * (b * c + a * d), 1 - 2 * (b * b + d * d), 2 * (c * d - a * b),
            2 * (b * d - a * c), 2 * (c * d + a * b), 1 - 2 * (b * b + c * c)]
}

/// Unit quaternion w x y z of a rotation matrix (row-major, 9; determinant +1), sign chosen so w ≥ 0.
func shapeMatrixToQuat(_ m: [Double]) -> (Double, Double, Double, Double) {
    let t = m[0] + m[4] + m[8]
    var q: (Double, Double, Double, Double)
    if t > 0 {
        let s = (t + 1).squareRoot() * 2
        q = (s / 4, (m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s)
    } else if m[0] > m[4] && m[0] > m[8] {
        let s = (1 + m[0] - m[4] - m[8]).squareRoot() * 2
        q = ((m[7] - m[5]) / s, s / 4, (m[1] + m[3]) / s, (m[2] + m[6]) / s)
    } else if m[4] > m[8] {
        let s = (1 + m[4] - m[0] - m[8]).squareRoot() * 2
        q = ((m[2] - m[6]) / s, (m[1] + m[3]) / s, s / 4, (m[5] + m[7]) / s)
    } else {
        let s = (1 + m[8] - m[0] - m[4]).squareRoot() * 2
        q = ((m[3] - m[1]) / s, (m[2] + m[6]) / s, (m[5] + m[7]) / s, s / 4)
    }
    let n = (q.0 * q.0 + q.1 * q.1 + q.2 * q.2 + q.3 * q.3).squareRoot()
    q = (q.0 / n, q.1 / n, q.2 / n, q.3 / n)
    return q.0 < 0 ? (-q.0, -q.1, -q.2, -q.3) : q
}

/// Eigen-decomposition of a symmetric 3 × 3 matrix (row-major) by cyclic Jacobi rotations.
/// Returns the eigenvalues and the eigenvectors as the columns of a rotation (determinant +1).
func shapeSymEigen3(_ s: [Double]) -> (values: [Double], vectors: [Double]) {
    var a = s, v: [Double] = [1, 0, 0, 0, 1, 0, 0, 0, 1]
    for _ in 0..<24 {
        let off = a[1] * a[1] + a[2] * a[2] + a[5] * a[5]
        if off < 1e-30 * max(1e-300, a[0] * a[0] + a[4] * a[4] + a[8] * a[8]) { break }
        for (p, q) in [(0, 1), (0, 2), (1, 2)] {
            let apq = a[p * 3 + q]
            if apq == 0 { continue }
            let theta = (a[q * 3 + q] - a[p * 3 + p]) / (2 * apq)
            let t = (theta >= 0 ? 1.0 : -1.0) / (abs(theta) + (theta * theta + 1).squareRoot())
            let c = 1 / (t * t + 1).squareRoot(), sn = t * c
            for k in 0..<3 {   // A ← Jᵀ A J
                let akp = a[k * 3 + p], akq = a[k * 3 + q]
                a[k * 3 + p] = c * akp - sn * akq; a[k * 3 + q] = sn * akp + c * akq
            }
            for k in 0..<3 {
                let apk = a[p * 3 + k], aqk = a[q * 3 + k]
                a[p * 3 + k] = c * apk - sn * aqk; a[q * 3 + k] = sn * apk + c * aqk
            }
            for k in 0..<3 {   // V ← V J
                let vkp = v[k * 3 + p], vkq = v[k * 3 + q]
                v[k * 3 + p] = c * vkp - sn * vkq; v[k * 3 + q] = sn * vkp + c * vkq
            }
        }
    }
    let det = v[0] * (v[4] * v[8] - v[5] * v[7]) - v[1] * (v[3] * v[8] - v[5] * v[6]) + v[2] * (v[3] * v[7] - v[4] * v[6])
    if det < 0 { v[2] = -v[2]; v[5] = -v[5]; v[8] = -v[8] }   // a reflection: flip the last column (as Apple does)
    return ([a[0], a[4], a[8]], v)
}

/// Apple's unprojection for a centred camera: each mean is scaled by (sx, sy, 1) and each covariance R S² Rᵀ becomes
/// D R S² Rᵀ D with D = diag(sx, sy, 1), decomposed again into scales and a rotation. Colours and opacities are kept.
/// sx = width / (2 · focal px), sy = height / (2 · focal px), for the picture the model was given (before the stretch).
func shapeUnproject(_ g: ShapeGaussians, indices: [Int], sx: Double, sy: Double) -> ShapeGaussians {
    var out = ShapeGaussians()
    out.means.reserveCapacity(indices.count * 3); out.scales.reserveCapacity(indices.count * 3)
    out.quats.reserveCapacity(indices.count * 4); out.colors.reserveCapacity(indices.count * 3)
    out.opacities.reserveCapacity(indices.count)
    let d = [sx, sy, 1.0]
    for i in indices {
        out.means += [Float(Double(g.means[i * 3]) * sx), Float(Double(g.means[i * 3 + 1]) * sy), g.means[i * 3 + 2]]
        let r = shapeQuatToMatrix(Double(g.quats[i * 4]), Double(g.quats[i * 4 + 1]), Double(g.quats[i * 4 + 2]), Double(g.quats[i * 4 + 3]))
        let s2 = (0..<3).map { Double(g.scales[i * 3 + $0]) * Double(g.scales[i * 3 + $0]) }
        var cov = [Double](repeating: 0, count: 9)
        for row in 0..<3 { for col in row..<3 {
            var sum = 0.0
            for k in 0..<3 { sum += r[row * 3 + k] * s2[k] * r[col * 3 + k] }
            let value = d[row] * sum * d[col]
            cov[row * 3 + col] = value; cov[col * 3 + row] = value
        } }
        let (values, vectors) = shapeSymEigen3(cov)
        out.scales += values.map { Float(max(0, $0).squareRoot()) }
        let q = shapeMatrixToQuat(vectors)
        out.quats += [Float(q.0), Float(q.1), Float(q.2), Float(q.3)]
        out.colors += [g.colors[i * 3], g.colors[i * 3 + 1], g.colors[i * 3 + 2]]
        out.opacities.append(g.opacities[i])
    }
    return out
}

/// Linear RGB to sRGB (the Metal specification's curve, as ml-sharp's linearRGB2sRGB), clamped to 0…1 first.
func shapeLinearToSRGB(_ v: Float) -> Float {
    let x = min(max(v, 0), 1)
    return x <= 0.0031308 ? x * 12.92 : 1.055 * powf(x, 1 / 2.4) - 0.055
}

/// The q-th quantile of `values` with linear interpolation between neighbours (torch.quantile's default).
func shapeQuantile(_ sorted: [Float], _ q: Double) -> Float {
    if sorted.isEmpty { return 0 }
    let pos = q * Double(sorted.count - 1), lo = Int(pos.rounded(.down)), hi = min(lo + 1, sorted.count - 1)
    return Float(Double(sorted[lo]) + (Double(sorted[hi]) - Double(sorted[lo])) * (pos - Double(lo)))
}

/// A binary little-endian PLY in ml-sharp's save_ply layout. `focalPx`, `width` and `height` describe the picture the
/// model was given (the intrinsic and image_size elements).
func shapePLY(_ g: ShapeGaussians, focalPx: Double, width: Int, height: Int) -> Data {
    var header = "ply\nformat binary_little_endian 1.0\nelement vertex \(g.count)\n"
    for p in ["x", "y", "z", "f_dc_0", "f_dc_1", "f_dc_2", "opacity", "scale_0", "scale_1", "scale_2", "rot_0", "rot_1", "rot_2", "rot_3"] { header += "property float \(p)\n" }
    header += "element extrinsic 16\nproperty float extrinsic\nelement intrinsic 9\nproperty float intrinsic\n"
    header += "element image_size 2\nproperty uint image_size\nelement frame 2\nproperty int frame\n"
    header += "element disparity 2\nproperty float disparity\nelement color_space 1\nproperty uchar color_space\n"
    header += "element version 3\nproperty uchar version\nend_header\n"
    var floats = [Float](); floats.reserveCapacity(g.count * 14 + 27)
    let shC0 = (1.0 / (4.0 * Float.pi)).squareRoot()
    for i in 0..<g.count {
        floats += [g.means[i * 3], g.means[i * 3 + 1], g.means[i * 3 + 2]]
        for k in 0..<3 { floats.append((shapeLinearToSRGB(g.colors[i * 3 + k]) - 0.5) / shC0) }
        let o = min(max(g.opacities[i], 1e-6), 1 - 1e-6)
        floats.append(logf(o / (1 - o)))
        for k in 0..<3 { floats.append(logf(max(g.scales[i * 3 + k], 1e-10))) }
        for k in 0..<4 { floats.append(g.quats[i * 4 + k]) }
    }
    floats += [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
    floats += [Float(focalPx), 0, Float(width) / 2, 0, Float(focalPx), Float(height) / 2, 0, 0, 1]
    var data = Data(header.utf8)
    data.reserveCapacity(data.count + floats.count * 4 + 32)
    floats.withUnsafeBytes { data.append(contentsOf: $0) }   // every Mac (and Linux test host) is little-endian
    for u in [UInt32(width), UInt32(height)] { var le = u.littleEndian; withUnsafeBytes(of: &le) { data.append(contentsOf: $0) } }
    for n in [Int32(1), Int32(g.count)] { var le = n.littleEndian; withUnsafeBytes(of: &le) { data.append(contentsOf: $0) } }
    var disparities = [Float](); disparities.reserveCapacity(g.count)
    for i in 0..<g.count where g.means[i * 3 + 2] > SHAPE_MIN_Z { disparities.append(1 / g.means[i * 3 + 2]) }
    disparities.sort()
    for f in [shapeQuantile(disparities, 0.1), shapeQuantile(disparities, 0.9)] { var le = f.bitPattern.littleEndian; withUnsafeBytes(of: &le) { data.append(contentsOf: $0) } }
    data.append(contentsOf: [0, 1, 5, 0] as [UInt8])   // color_space sRGB, then version 1.5.0
    return data
}
