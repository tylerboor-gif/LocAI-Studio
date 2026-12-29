import ImageIO
import TIAKit
import UIKit
import UniformTypeIdentifiers

/// Pictures in and out, off the main thread.
enum Pictures {
  /// What a model reads, and what stays crisp in the Gallery (src/pocket/camera.ts).
  static let forHer = 1600, forGallery = 3072, most = 6 * 1024 * 1024
  /// Drawn again, smaller, and without where or with what it was taken.
  nonisolated static func ready(_ d: Data, longest: Int = forHer) async -> ReadyPicture? {
    await Task.detached(priority: .userInitiated) {
      guard let s = CGImageSourceCreateWithData(d as CFData, nil), let i = CGImageSourceCreateThumbnailAtIndex(s, 0, [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceCreateThumbnailWithTransform: true, kCGImageSourceThumbnailMaxPixelSize: longest] as CFDictionary) else { return nil }
      for q in [0.9, 0.75, 0.6] {
        let out = NSMutableData(); guard let to = CGImageDestinationCreateWithData(out, UTType.jpeg.identifier as CFString, 1, nil) else { return nil }
        CGImageDestinationAddImage(to, i, [kCGImageDestinationLossyCompressionQuality: q] as CFDictionary)
        if CGImageDestinationFinalize(to), let clean = withoutNotes(jpeg: out as Data), clean.count <= most { return ReadyPicture(data: clean, width: i.width, height: i.height) }
      }
      return nil
    }.value
  }
  nonisolated static func shown(_ d: Data, longest: Int = 2400) async -> UIImage? {
    await Task.detached(priority: .userInitiated) {
      guard let s = CGImageSourceCreateWithData(d as CFData, nil), let i = CGImageSourceCreateThumbnailAtIndex(s, 0, [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceCreateThumbnailWithTransform: true, kCGImageSourceShouldCacheImmediately: true, kCGImageSourceThumbnailMaxPixelSize: longest] as CFDictionary) else { return nil }
      return UIImage(cgImage: i)
    }.value
  }
  /// A file to look at or share, in a folder of its own and by a name that cannot leave it. Nil: it was not written.
  nonisolated static func keep(_ d: Data, as name: String) -> URL? {
    let safe = name.split(whereSeparator: { "/:\\".contains($0) }).last.map(String.init) ?? "", dir = open.appending(path: UUID().uuidString), u = dir.appending(path: safe.isEmpty || safe.hasPrefix(".") ? "file" : safe)
    do { try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true); try d.write(to: u, options: [.atomic, .completeFileProtection]); return u } catch { return nil }
  }
  nonisolated static func drop(_ u: URL?) { if let u { try? FileManager.default.removeItem(at: u.deletingLastPathComponent()) } }
  nonisolated private static var open: URL { URL.temporaryDirectory.appending(path: "open") }
  /// What was left when the app was ended with something open.
  static func sweep() { try? FileManager.default.removeItem(at: open) }
  private static let cache: NSCache<NSString, UIImage> = { let c = NSCache<NSString, UIImage>(); c.countLimit = 600; return c }()
  /// A small one, as the Mac sends it inside a message (`data:image/…;base64,…`).
  static func small(_ uri: String?) async -> UIImage? {
    guard let uri, let comma = uri.firstIndex(of: ","), uri.hasPrefix("data:image/") else { return nil }
    if let i = cache.object(forKey: uri as NSString) { return i }
    guard let d = Data(base64Encoded: String(uri[uri.index(after: comma)...])), let i = await shown(d, longest: 700) else { return nil }
    cache.setObject(i, forKey: uri as NSString); return i
  }
}
