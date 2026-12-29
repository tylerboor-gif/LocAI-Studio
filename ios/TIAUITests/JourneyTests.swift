import Darwin
import XCTest

/// The app in the simulator, really paired with ios/harness/home.mjs: LocAI's own link, a made-up mind. Each part starts with a Mac that has never seen a phone.
@MainActor final class JourneyTests: XCTestCase {
  private let app = XCUIApplication()
  override func setUp() async throws { continueAfterFailure = false }

  /// A switch of the pretend Mac. By hand over a socket: the test runner may refuse plain http.
  @discardableResult private func turn(_ what: String) throws -> [String: Any] {
    let at = try XCTUnwrap(ProcessInfo.processInfo.environment["TIA_HARNESS"].flatMap(URL.init(string:)), "Start ios/harness/home.mjs, and give its address as TEST_RUNNER_TIA_HARNESS.")
    let fd = socket(AF_INET, SOCK_STREAM, 0); defer { close(fd) }
    var a = sockaddr_in(); a.sin_len = UInt8(MemoryLayout<sockaddr_in>.size); a.sin_family = sa_family_t(AF_INET); a.sin_port = in_port_t(at.port ?? 80).bigEndian; a.sin_addr.s_addr = inet_addr("127.0.0.1")
    var wait = timeval(tv_sec: 20, tv_usec: 0); setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &wait, socklen_t(MemoryLayout<timeval>.size))
    let joined = withUnsafePointer(to: &a) { $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { connect(fd, $0, socklen_t(MemoryLayout<sockaddr_in>.size)) } }; XCTAssertEqual(joined, 0, "The pretend Mac is not there.")
    let q = Array("GET /\(what) HTTP/1.0\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n".utf8); _ = q.withUnsafeBytes { Darwin.send(fd, $0.baseAddress, $0.count, 0) }
    var got = Data(), b = [UInt8](repeating: 0, count: 65536); while true { let n = recv(fd, &b, b.count, 0); if n <= 0 { break }; got.append(contentsOf: b[0..<n]) }
    let cut = try XCTUnwrap(got.range(of: Data("\r\n\r\n".utf8)), "The pretend Mac did not answer \(what)."), o = try XCTUnwrap(JSONSerialization.jsonObject(with: got[cut.upperBound...]) as? [String: Any])
    if let e = o["error"] { XCTFail("\(what): \(e)") }; return o
  }
  private func it(_ id: String) -> XCUIElement { app.descendants(matching: .any).matching(identifier: id).firstMatch }
  private func says(_ words: String) -> XCUIElement { app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS[c] %@", words)).firstMatch }
  @discardableResult private func see(_ e: XCUIElement, _ s: Double = 10, _ what: String = "", line: UInt = #line) -> XCUIElement { if !e.waitForExistence(timeout: s) { shot("missing-\(line)"); XCTFail("Not on the screen: \(what.isEmpty ? e.description : what)", line: line) }; return e }
  private func shot(_ name: String) { let a = XCTAttachment(screenshot: app.screenshot()); a.name = name; a.lifetime = .keepAlways; add(a) }
  /// A moment for a movement to end, so that the picture is not of the middle of it.
  private func still(_ s: Double = 0.9) { Thread.sleep(forTimeInterval: s) }
  private func write(_ text: String, in id: String) { let f = see(it(id)); f.tap(); f.typeText(text) }
  private func closeSheet() { app.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.09)).press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.97))); still() }

  /// First Light has had its day, except where it is what is looked at.
  private static let today: [String] = { let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "yyyy-MM-dd"; return ["-first-light", f.string(from: .now)] }()
  private func pair(pictures: Bool = false) throws {
    let home = try XCTUnwrap(try turn("fresh")["home"] as? String), code = try XCTUnwrap(try turn("code")["code"] as? String)
    app.launchArguments = Self.today + ["-fresh", "-sky", "night"]; app.launch(); see(it("address"), 30); if pictures { still(1.5); shot("01-pair") }
    write(home, in: "address"); write(code + "\n", in: "code"); if !it("words").waitForExistence(timeout: 5), it("pair").exists, it("pair").isEnabled { it("pair").tap() }   // the return key may have sent it already
    let words = see(it("words"), 15); let onPhone = words.label; if pictures { still(); shot("02-three-words") }
    let onMac = try XCTUnwrap(try turn("confirm")["words"] as? [String]); for w in onMac { XCTAssertTrue(onPhone.contains(w), "The Mac shows \(onMac), the phone \(onPhone)") }
    see(it("hello"), 15); let there = expectation(for: NSPredicate(format: "value == 'Home'"), evaluatedWith: it("line")); wait(for: [there], timeout: 15)
  }

  func testTalkingAndApproving() throws {
    try pair(pictures: true); still(3); shot("03-now")
    it("type").tap(); write("What does my afternoon look like?", in: "message"); it("send").tap(); see(says("half past four"), 15); still(1.5); shot("04-conversation")
    it("back").tap(); try turn("card?id=card-ok"); see(it("need")); still(); shot("05-now-one-thing")
    it("need").tap(); see(it("approval-title")); still(); shot("06-approval")
    see(it("hold")).press(forDuration: 1.4); see(it("handled")); still(0.5); shot("07-approved"); let settled = try turn("settled")["settled"] as? [[String: Any]]; XCTAssertEqual(settled?.first?["approved"] as? Bool, true)
    closeSheet(); if it("handled").exists { closeSheet() }
    // One that only the Mac may answer: it can be read here, and there is nothing to hold.
    try turn("card?id=card-send&kind=send"); see(it("dock-today")).tap(); see(it("approval")); still(); shot("08-today")
    it("approval").tap(); see(it("approval-title")); XCTAssertFalse(it("hold").exists); still(); shot("09-only-on-the-mac"); it("decline").tap(); see(it("handled")); closeSheet(); if it("handled").exists { closeSheet() }
    // The Mac has her ears: this phone's microphone stays shut until he says so.
    try turn("listening?on=1"); see(it("dock-tia")).tap(); see(it("talk")).tap(); see(it("take")); still(); shot("10-mac-is-listening")
  }
  func testMaking() throws {
    try pair(); see(it("dock-make")).tap(); see(it("who-xai"), 10); still(); shot("11-make")
    write("Say hello in two short paragraphs", in: "prompt"); it("make-send").tap(); see(says("Here is a plain answer"), 15); still(1.5); shot("12-an-answer")
    it("who-xai").tap(); it("model").tap(); still(); shot("13-models"); let model = app.buttons["Imagine Image 2.0"].firstMatch; if !model.waitForExistence(timeout: 3) || !model.isHittable { app.swipeUp() }; see(model).tap(); still(0.5)
    write("a lighthouse in rain", in: "prompt"); it("make-send").tap(); see(it("made"), 15); still(1.2); shot("14-a-picture")
  }
  func testLibrary() throws {
    try pair(); see(it("dock-library")).tap(); see(it("shot"), 15); still(1.5); shot("15-gallery")
    it("shot").tap(); see(it("whole"), 15); still(); shot("16-picture"); closeSheet(); XCTAssertFalse(it("whole").exists, "The picture did not close")
    app.buttons["Files"].firstMatch.tap(); see(it("file")); still(); shot("17-files"); see(says("Parking options")).tap(); see(says("Central lot"), 15); still(); shot("18-a-file"); app.buttons["Done"].firstMatch.tap(); still()
    app.buttons["Results"].firstMatch.tap(); see(it("result")); shot("19-results"); it("result").tap(); see(it("try")); still(); shot("20-a-result")
    it("try").tap(); if !says("20% is $9.60").waitForExistence(timeout: 12), it("page-again").exists { print("chrome", try turn("state")["chrome"] ?? ""); it("page-again").tap() }; see(says("20% is $9.60"), 20, "what the sealed page works out by itself"); still(); shot("21-sealed-page"); app.buttons["Close"].firstMatch.tap(); still()
    see(it("accept")).tap(); see(it("accepted")); XCTAssertEqual(try turn("settled")["verdicts"] as? Int, 1); shot("22-accepted")
  }
  func testSettingsDayAndAway() throws {
    try pair(); it("line").tap(); still(1.5); shot("23-settings"); closeSheet()
    // Opened again by day: the pairing is kept, and nothing is asked twice.
    app.terminate(); app.launchArguments = Self.today + ["-sky", "day"]; app.launch(); see(it("hello"), 20); let there = expectation(for: NSPredicate(format: "value == 'Home'"), evaluatedWith: it("line")); wait(for: [there], timeout: 15); still(2.5); shot("24-now-by-day")
    see(it("dock-library")).tap(); see(it("shot"), 15); still(1.5); shot("25-gallery-by-day"); it("dock-tia").tap()
    try turn("zero?on=1"); let shut = expectation(for: NSPredicate(format: "value == 'Zero-egress'"), evaluatedWith: it("line")); wait(for: [shut], timeout: 15); still(1.5); shot("26-away")
    it("type").tap(); see(it("alone")); write("Remind me to water the plants", in: "message"); it("send").tap(); still(2); shot("27-away-typing")
  }
}
