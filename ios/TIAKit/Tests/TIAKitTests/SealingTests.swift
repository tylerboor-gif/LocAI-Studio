import Foundation
import Testing
@testable import TIAKit
#if canImport(WebKit)
import WebKit
#endif

@Suite struct SealingTests {
  @Test func eachKindOfAddressHasItsRule() throws {
    let all = try #require(try JSONSerialization.jsonObject(with: Data(Sealing.rules.utf8)) as? [[String: Any]]); #expect(all.count == 4)
    for r in all { let f = try #require((r["trigger"] as? [String: String])?["url-filter"]); #expect(!f.contains("|")); #expect((r["action"] as? [String: String])?["type"] == "block") }
  }
  #if canImport(WebKit)
  /// Apple's own engine takes them. It once did not, and a finished page stayed black.
  @MainActor @Test func webkitTakesTheRules() async throws {
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent("tia-rules-\(UUID().uuidString)"); try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true); defer { try? FileManager.default.removeItem(at: dir) }
    let store = try #require(WKContentRuleListStore(url: dir))
    let said: String = await withCheckedContinuation { c in store.compileContentRuleList(forIdentifier: "sealed", encodedContentRuleList: Sealing.rules) { l, e in c.resume(returning: l == nil ? String(describing: e) : "taken") } }
    #expect(said == "taken")
  }
  #endif
}
