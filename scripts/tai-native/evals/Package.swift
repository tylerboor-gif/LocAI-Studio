// swift-tools-version:6.0
// LocAI v6.8.7.2 D5 — TAI's check-ups. The launcher runs one skill at a time with `swift test --filter`; the test writes
// its result to LOCAI_EVALS_OUT. Apple's Evaluations framework (macOS 27 SDK) is used where it can be imported; the
// core below (subjects, datasets, rule scoring) builds on any macOS 26+ SDK so the sandbox Mac always compiles it.
import PackageDescription
let package = Package(
    name: "LocAIEvals",
    platforms: [.macOS("26.0")],
    targets: [
        .target(name: "LocAIEvalsCore", path: "Sources/LocAIEvalsCore"),
        .testTarget(name: "LocAIEvalsTests", dependencies: ["LocAIEvalsCore"], path: "Tests/LocAIEvalsTests"),
    ]
)
