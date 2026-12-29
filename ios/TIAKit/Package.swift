// swift-tools-version: 6.0
// TIA's rules on the iPhone, with no screen in them: everything here is plain Swift, so it is tested on a Mac or on Linux without a simulator.
import PackageDescription

// Signing is CryptoKit's on every Apple machine. Only the tests sign on Linux, with Apple's own open copy of it.
#if os(Linux)
let crypto: [Package.Dependency] = [.package(url: "https://github.com/apple/swift-crypto.git", from: "3.0.0")], signs: [Target.Dependency] = [.product(name: "Crypto", package: "swift-crypto")]
#else
let crypto: [Package.Dependency] = [], signs: [Target.Dependency] = []
#endif

let package = Package(
  name: "TIAKit",
  platforms: [.iOS("26.0"), .macOS("15.0")],
  products: [.library(name: "TIAKit", targets: ["TIAKit"])],
  dependencies: crypto,
  targets: [
    .target(name: "TIAKit"),
    .testTarget(name: "TIAKitTests", dependencies: ["TIAKit"] + signs),
  ]
)
