// swift-tools-version: 6.0
// TIA's rules on the iPhone, with no screen in them: everything here is plain Swift, so it is tested on a Mac or on Linux without a simulator.
import PackageDescription

let package = Package(
  name: "TIAKit",
  platforms: [.iOS("26.0"), .macOS("15.0")],
  products: [.library(name: "TIAKit", targets: ["TIAKit"])],
  targets: [
    .target(name: "TIAKit"),
    .testTarget(name: "TIAKitTests", dependencies: ["TIAKit"]),
  ]
)
