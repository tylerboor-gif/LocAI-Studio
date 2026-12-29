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
  /// A finished page works things out by itself, inside both policies and the rules. When it does not, each wall is taken away in turn, so that the report says which one it was.
  @MainActor @Test(.timeLimit(.minutes(1))) func aFinishedPageWorks() async throws {
    let page = Data("<!doctype html><meta charset=utf-8><body style='background:#10162c'><p>Bill 48</p><p id=t></p><script>document.getElementById('t').textContent='20% is $'+(48*.2).toFixed(2)</script>".utf8)
    let mac = "sandbox allow-scripts allow-forms; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-src 'none'; child-src 'none'; worker-src 'none'; object-src 'none'; webrtc 'block'; require-trusted-types-for 'script'; trusted-types default"
    let all = Sealing.headers(mac)
    try await Self.works(page, all, "20% is $9.60")
  }
  @MainActor static func shown(_ page: Data, _ h: [String: String], _ rules: String?, _ words: String) async -> (String, [String]) {
    let w = SealedWeb(page, headers: h, rules: rules) { _ in }; var text = ""
    for _ in 0..<32 { try? await Task.sleep(for: .milliseconds(250)); text = (try? await w.view.evaluateJavaScript("document.body ? document.body.innerText : ''")) as? String ?? ""; if text.contains(words) { break } }
    return (text, w.steps)
  }
  @MainActor static func works(_ page: Data, _ all: [String: String], _ words: String) async throws {
    let it = await shown(page, all, Sealing.rules, words); #expect(it.0.contains(words), "\(it)"); if it.0.contains(words) { return }
    var bare = all; bare["Content-Security-Policy"] = nil
    for (name, h, r) in [("without the rules", all, nil), ("only the phone's policy", Sealing.headers(nil), Sealing.rules), ("no policy", bare, Sealing.rules), ("nothing round it", bare, nil)] as [(String, [String: String], String?)] { let x = await shown(page, h, r, words); print("error: \(name):", x) }
  }
  #endif
}
