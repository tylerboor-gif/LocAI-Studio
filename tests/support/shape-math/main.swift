// v6.8.8.1 Gate A — runs Shape/ShapeMath.swift on fixed inputs and prints one line of numbers per case. The test
// (tests/live-session/v6881-shape-math.ts) holds the same inputs, computes the expected numbers itself and compares.
// Usage: sm <path for the PLY this writes>
import Foundation

func f9(_ v: Float) -> String { String(format: "%.9g", Double(v)) }
func d9(_ v: Double) -> String { String(format: "%.12g", v) }

// Four Gaussians (means, scales, quaternions w x y z, linear colours, opacities).
var g = ShapeGaussians()
g.means = [0.2, -0.1, 2, -0.4, 0.3, 3, 0.5, 0.25, 1.5, 0.1, 0.2, 2.5]
g.scales = [0.1, 0.1, 0.1, 0.3, 0.1, 0.05, 0.2, 0.2, 0.04, 0.25, 0.125, 0.0625]
g.quats = [1, 0, 0, 0, 0.907673, 0.243210, -0.088521, 0.330366, 0.830578, -0.146453, 0.529137, 0.093301, -0.907673, -0.243210, 0.088521, -0.330366]
g.colors = [0.1, 0.5, 0.9, 0.9, 0.2, 0.4, 0.3, 0.3, 0.3, 0.6, 0.7, 0.05]
g.opacities = [0.3, 0.8, 0.55, 0.9]

// U <call> <k>: mean(3) scale(3) quat(4) colour(3) opacity, for each Gaussian a call returned
let calls: [([Int], Double, Double)] = [([0], 1.3, 1.3), ([1], 0.8, 0.6), ([2, 3], 1.5, 0.7), ([3, 1], 1.0, 1.0)]
for (n, c) in calls.enumerated() {
    let o = shapeUnproject(g, indices: c.0, sx: c.1, sy: c.2)
    for k in 0..<o.count {
        var nums: [String] = []
        for j in 0..<3 { nums.append(f9(o.means[k * 3 + j])) }
        for j in 0..<3 { nums.append(f9(o.scales[k * 3 + j])) }
        for j in 0..<4 { nums.append(f9(o.quats[k * 4 + j])) }
        for j in 0..<3 { nums.append(f9(o.colors[k * 3 + j])) }
        nums.append(f9(o.opacities[k]))
        print("U \(n) \(k) \(nums.joined(separator: " "))")
    }
}

// K: a 4 x 4 mask, the right half kept; points over the picture (x y z), and the indices kept
var m = ShapeGaussians()
let pts: [(Float, Float, Float)] = [
    (1.5, -0.5, 2), (-1.5, -1.5, 2), (0, 0, 2), (-0.5, 0, 2), (1.5, 0, 0), (1.5, 0, -1), (3, 0, 2), (-3, 0, 2), (1.5, 2, 2), (1.5, -2.5, 2),
    (1.5, 1.5, 2), (0.5, 1.75, 2), (1.5, -1.9, 2), (0.25, 0.25, 1), (-0.25, 0.25, 1), (0.5, 0.5, 0.5), (1, 1, 1), (2, 0, 2), (-0.5, -0.5, 2), (0.5, -0.5, 2),
]
for p in pts { m.means += [p.0, p.1, p.2]; m.scales += [1, 1, 1]; m.quats += [1, 0, 0, 0]; m.colors += [0, 0, 0]; m.opacities.append(1) }
var mask = [UInt8](repeating: 0, count: 16)
for y in 0..<4 { for x in 2..<4 { mask[y * 4 + x] = 255 } }
print("K \(shapeMaskKeep(m, mask: mask, maskW: 4, maskH: 4).map { String($0) }.joined(separator: " "))")
mask[5] = 128; mask[6] = 127   // 128 keeps, 127 does not
print("K2 \(shapeMaskKeep(m, mask: mask, maskW: 4, maskH: 4).map { String($0) }.joined(separator: " "))")
print("K3 \(shapeMaskKeep(m, mask: [255], maskW: 4, maskH: 4).count)")   // a mask of the wrong size keeps nothing

// D: decimation (scores s0 s1 s2 opacity, all exact in Float)
var d = ShapeGaussians()
let scoreTable: [(Float, Float)] = [(1, 0.5), (2, 0.25), (0.5, 1), (4, 1), (1, 1), (2, 0.5), (0.25, 0.75), (8, 0.125), (1, 0.25), (2, 2)]
for (s, o) in scoreTable { d.means += [0, 0, 1]; d.scales += [s, 1, 1]; d.quats += [1, 0, 0, 0]; d.colors += [0, 0, 0]; d.opacities.append(o) }
let all = Array(0..<10)
for (among, ratio) in [(all, 0.3), (all, 0.04), (all, 1.0), (all, 1.5), (all, 0.5), ([1, 3, 4, 6, 7, 8, 9], 0.5), ([], 0.5), (all, 0.0)] as [([Int], Double)] {
    print("D \(shapeDecimate(d, among: among, keepRatio: ratio).map { String($0) }.joined(separator: " "))")
}

// Q F B: quantiles and the camera numbers
print("Q \([0.0, 0.1, 0.25, 0.5, 0.9, 1.0].map { f9(shapeQuantile([1, 2, 4, 8], $0)) }.joined(separator: " ")) \(f9(shapeQuantile([5], 0.9))) \(f9(shapeQuantile([], 0.5)))")
print("F \(d9(shapeFocalFromMM(width: 36, height: 24, mm: 30))) \(d9(shapeFocalFromMM(width: 4032, height: 3024))) \(d9(shapeFocalFromFOV(frameWidth: 1920, fovDeg: 90))) \(d9(shapeFocalFromFOV(frameWidth: 1000, fovDeg: 60)))")
print("B \(f9(shapeDisparityFactor(focalPx: 960, width: 1920))) \(f9(shapeDisparityFactor(focalPx: 1000, width: 640)))")

// T: the front surface on a 4 x 4 grid (cell = Int((x/z+1)*2) across and down); indices kept, in `among`'s order
var fs = ShapeGaussians()
let fsPts: [(Float, Float, Float)] = [
    (-0.75, -0.75, 1), (-0.765, -0.765, 1.02), (-0.7875, -0.7875, 1.05),   // 0 1 2: one cell, three depths
    (0.5, 0.5, 2), (0.75, 0.25, 1),                                         // 3: far, next to 4 (nearer, one cell over)
    (-3.75, 3.75, 5),                                                       // 5: far, but nothing nearer within a cell
    (0, 0, 0), (0, 0, -1),                                                  // 6 7: at and behind the camera
    (3, 0, 1), (1, 0, 1),                                                   // 8 9: outside the grid (u = 8 and u = 4)
]
for p in fsPts { fs.means += [p.0, p.1, p.2]; fs.scales += [1, 1, 1]; fs.quats += [1, 0, 0, 0]; fs.colors += [0, 0, 0]; fs.opacities.append(1) }
func line(_ tag: String, _ v: [Int]) { print(([tag] + v.map { String($0) }).joined(separator: " ")) }
line("T", shapeFrontSurface(fs, among: all, grid: 4))
line("T2", shapeFrontSurface(fs, among: all, grid: 4, tolerance: 0.1))
line("T3", shapeFrontSurface(fs, among: all, grid: 4, tolerance: 0))
line("T4", shapeFrontSurface(fs, among: all, grid: 4, tolerance: 1.5))
line("T5", shapeFrontSurface(fs, among: [4, 2, 5, 3, 1, 8], grid: 4))
line("T6", shapeFrontSurface(fs, among: [], grid: 4))

// P: a PLY of three Gaussians (the third behind the camera) written to the path on the command line
var p = ShapeGaussians()
p.means = [0.25, -0.5, 2, -1, 0.75, 4, 0.5, 0.5, 0]
p.scales = [0.1, 0.2, 0.05, 0.3, 0.3, 0.3, 0.01, 0.02, 0.04]
p.quats = [1, 0, 0, 0, 0.907673, 0.243210, -0.088521, 0.330366, 1, 0, 0, 0]
p.colors = [0.2, 0.5, 0.9, 0, 1, 0.001, 0.4, 0.4, 0.4]
p.opacities = [0.7, 0.2, 0.5]
if CommandLine.arguments.count > 1 {
    let data = shapePLY(p, focalPx: 1000.5, width: 640, height: 480)
    try! data.write(to: URL(fileURLWithPath: CommandLine.arguments[1]))
    print("P \(data.count)")
}
