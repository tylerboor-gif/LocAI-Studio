import OSLog
import SwiftUI
import TIAKit

enum Place: String, CaseIterable { case tia, today, make, library }
enum Face { case now, thread, talk }
enum Sheet: Identifiable, Equatable {
  case approval(String), settings, camera, source, review(String), page(Review), file(FileRow), resultFile(Review, String), picture(Shot), addPicture
  var id: String { switch self { case .approval(let i): "a\(i)"; case .settings: "settings"; case .camera: "camera"; case .source: "source"; case .review(let i): "r\(i)"; case .page(let r): "p\(r.id)"; case .file(let f): "f\(f.id)"; case .resultFile(let r, let n): "o\(r.id)\(n)"; case .picture(let s): "g\(s.id)"; case .addPicture: "add" } }
}
struct FileRow: Identifiable, Equatable { var id: String, name: String, folder: String, size: Int, at: Double, kind: String, inside: Bool }
struct Shot: Identifiable, Equatable { var id: String; var ratio: Double; var seconds: Double?; var at = 0.0; var prompt: String?; var label: String?; var thumb: String? }
/// One turn with the phone's own model, or a message that waits for home.
struct OwnTurn: Identifiable, Equatable { var id = UUID().uuidString; var mine: Bool; var text: String; var at = nowMs(); var done = true; var failed = false }
struct Waiting: Codable, Identifiable, Equatable { var id = UUID().uuidString; var text: String }

/// The whole app's state. Her mind is on the Mac; this holds the line to it, what it told, and what he is looking at.
@MainActor @Observable final class App {
  static let version = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "1"
  static let shared = App()

  private(set) var paired: Paired?; private(set) var her = HerState(); private(set) var line = LineWords(pill: "Connecting…", tone: .wait, why: nil); private(set) var ready = false; private(set) var spend: Spend?; private(set) var talking = TalkState(); private(set) var decisions: [Decision] = []; private(set) var finished: [Decision] = []
  var place = Place.tia { didSet { if place != oldValue { typing = false; film.quiet(); sit() } } }
  var face = Face.now { didSet { if face != oldValue { typing = false; film.quiet() }; sit() } }
  var sheet: Sheet? { didSet { if sheet != nil { film.quiet() } } }
  var toast: String?; var typing = false; var own: [OwnTurn] = []
  var waiting: [Waiting] = [] { didSet { keepWaiting() } }
  let make = Making(), wall = Wall(), film = FirstLightShow()
  @ObservationIgnored private(set) var home: Home?
  @ObservationIgnored private(set) var wire: HomeWire?
  @ObservationIgnored private(set) var talk: Talk?
  @ObservationIgnored let body = BodyEngine()
  @ObservationIgnored private let alone = OnHerOwn()
  @ObservationIgnored private var ownTask: Task<Void, Never>?; @ObservationIgnored private var toastTask: Task<Void, Never>?; @ObservationIgnored private var sending = false

  // how it looks here, kept on this phone
  var sky = UserDefaults.standard.string(forKey: "sky") ?? "auto" { didSet { UserDefaults.standard.set(sky, forKey: "sky") } }
  var calm = UserDefaults.standard.bool(forKey: "calm") { didSet { UserDefaults.standard.set(calm, forKey: "calm"); body.calm = calm } }
  var keepTalking = UserDefaults.standard.bool(forKey: "keepTalking") { didSet { UserDefaults.standard.set(keepTalking, forKey: "keepTalking") } }
  /// Dollars for one send. Nil: he turned it off. Until he sets it, it is the amount LocAI starts with.
  var hardStop: Double? { get { hardStopKept < 0 ? nil : hardStopKept > 0 ? hardStopKept : her.composer?.hardStop ?? 1 } set { hardStopKept = newValue ?? -1 } }
  private var hardStopKept = UserDefaults.standard.double(forKey: "hardStop") { didSet { UserDefaults.standard.set(hardStopKept, forKey: "hardStop") } }

  private init() {
    #if DEBUG && targetEnvironment(simulator)
    if CommandLine.arguments.contains("-fresh") { Keep.wipe(); try? FileManager.default.removeItem(at: Self.waitingFile); for k in ["sky", "calm", "hardStop", "keepTalking", "notices", "seen", "first-light", "make"] { UserDefaults.standard.removeObject(forKey: k) }; sky = UserDefaults.standard.string(forKey: "sky") ?? "auto"; calm = false; keepTalking = false; hardStopKept = 0 }
    #endif
    Opened.mark("begun"); body.calm = calm; make.app = self; wall.app = self; readWaiting(); Pictures.sweep()
    if let p = Keep.load() { open(p) }
    sit()
  }
  // MARK: the line
  func open(_ p: Paired) {
    guard let key = PhoneKey(kept: p.key) else { paired = nil; return }
    let w = HomeWire(p.home), h = Home(device: p.id, version: Self.version, key: key, http: w, socket: { w.line() }), t = Talk(home: h, sound: { Ears() })
    paired = p; wire = w; home = h; talk = t
    h.onChange = { [weak self] in self?.look() }; h.onVoice = { [weak t] in t?.voice($0) }
    h.onEvent = { [weak self, weak t] e in t?.event(e); if ["turn.user", "approval.asked", "response.completed"].contains(e.type) { self?.body.ripple() } }
    t.onChange = { [weak self] in self?.talked() }
    h.start(); look(); sit()
  }
  private func look() {
    guard let h = home else { return }
    let was = ready; her = h.state; line = h.words; ready = h.ready; spend = h.spend; (decisions, finished) = her.waits; wear()
    if film.playing, !her.approvals.isEmpty { film.skip() }
    if ready { Opened.mark("home") }
    if was, !ready { talk?.broke() }
    if ready, UIApplication.shared.applicationState == .active { Notices.seen(her) }
    if ready, !waiting.isEmpty { bringHome() }
    if !ready, was { alone.warm() }
  }
  private func talked() { guard let t = talk else { return }; talking = t.s; body.set(hot: talking.open); body.set(level: talking.level); wear() }
  private func wear() {
    let l: Look = switch talking.phase { case .listening: .listening; case .thinking, .asking: .processing; case .speaking: .speaking; default: ownTask != nil ? .processing : her.look(ready: ready, waiting: waitingCount > 0) }
    body.wear(l)
  }
  private func sit() {
    guard paired != nil else { body.sit(.pair); return }
    switch place { case .tia: switch face { case .now: body.sit(.now); case .thread: body.sit(.thread); case .talk: body.sit(.talk) }; case .today, .library: body.sit(.list); case .make: body.sit(.world) }
  }
  func active(_ on: Bool) {
    if on { readWaiting(); if paired != nil, talking.phase == .off, sheet == nil, face == .now, FirstLightShow.due(calm: calm) { playFilm(asked: false) }; home?.wake(); talk?.back(); home?.tell("here", ["visible": true]); if ready { Notices.seen(her) } } else { film.quiet(); home?.tell("here", ["visible": false]); talk?.away(keepGoing: keepTalking); Notices.next() }
  }
  /// First Light, as v6.9 made it for the web app: once a day by itself, over whatever the line is doing.
  func playFilm(asked: Bool) {
    guard let w = wire else { return }; talk?.end(); sheet = nil; place = .tia; face = .now
    film.play(body: body, asked: asked, home: { [weak self] in guard let s = self else { return .away }; return s.ready ? .ready : s.line.tone == .shut ? .shut : s.line.pill == "On her own" ? .away : .waiting },
      fetch: { p in let r = await w.request("GET", p, type: nil, body: nil); return r?.status == 200 ? r?.data : nil })
  }
  func say(toast s: String) { toast = s; toastTask?.cancel(); toastTask = Task { try? await Task.sleep(for: .seconds(4)); if !Task.isCancelled { toast = nil } } }

  // MARK: pairing
  func finish(_ p: PendingPair, address: HomeAddress, name: String, key: PhoneKey) throws {
    let me = Paired(id: p.id, home: address, name: name, key: key.kept); try Keep.save(me); face = .now; place = .tia; open(me)   // as in v6.9, the film does not play right after pairing: the day stays unused
  }
  /// Home is told while the line is there; the key goes either way.
  func unpair() async -> Bool {
    var told = false; if let h = home, ready, let id = paired?.id {
      told = await withTaskGroup(of: Bool.self) { g in g.addTask { await h.send("control.set", ["control": .string("device:\(id)"), "value": false]).ok }; g.addTask { try? await Task.sleep(for: .seconds(4)); return false }; let first = await g.next() ?? false; h.stop(); g.cancelAll(); return first }
    }
    film.quiet(); talk?.end(); home?.stop(); home = nil; talk = nil; wire = nil; Keep.wipe(); paired = nil; her = HerState(); own = []; waiting = []; ready = false; make.clear(); wall.clear(); sheet = nil; face = .now; place = .tia; sit(); return told
  }

  // MARK: her
  /// What waits for his decision and is not a card of hers.
  var elsewhere: [Decision] { decisions.filter { $0.cardId == nil } }
  var waitingCount: Int { decisions.count }
  func result(_ d: Decision) -> Review? { let mine = her.reviews.filter { r in r.jobId == d.target && d.needs.contains { $0.kind == "hub-finished" } }; return mine.first(where: \.canAccept) ?? mine.first }

  func send(_ text: String) {
    let t = text.trimmingCharacters(in: .whitespacesAndNewlines); guard !t.isEmpty else { return }
    guard t.utf16.count <= TIAKit.Link.maxText else { say(toast: "That is too long for one message: \(t.utf16.count) letters, and \(TIAKit.Link.maxText) fit."); return }
    body.ripple()
    if ready { Task { await home?.say(t) } } else if OnHerOwn.ready == .yes { askAlone(t) } else { waiting.append(Waiting(text: t)) }
  }
  private func askAlone(_ t: String) {
    ownTask?.cancel(); own.append(OwnTurn(mine: true, text: t)); let id = UUID().uuidString; own.append(OwnTurn(id: id, mine: false, text: "", done: false))
    ownTask = Task {
      @MainActor func put(_ f: (inout OwnTurn) -> Void) { if let i = own.firstIndex(where: { $0.id == id }) { f(&own[i]) } }
      do { try await alone.answer(t) { s in put { $0.text = s } }; put { $0.done = true } } catch is CancellationError { put { $0.done = true } } catch { put { $0.text = error.localizedDescription; $0.done = true; $0.failed = true } }
      ownTask = nil; wear()
    }
    wear()
  }
  /// The same question, for her real mind, as soon as the line is there.
  func askAtHome(_ t: OwnTurn) { guard let i = own.firstIndex(of: t), let q = own[..<i].last(where: \.mine) else { return }; if ready { Task { await home?.say(q.text) } } else { waiting.append(Waiting(text: q.text)) }; say(toast: ready ? "Asked at home." : "She gets it when she is home.") }
  private func bringHome() {
    guard !sending else { return }; sending = true
    Task { defer { sending = false }; while ready, let w = waiting.first { let a = await home?.say(w.text); if a?.ok == true || ready { waiting.removeAll { $0.id == w.id } } else { home?.state.sending.filter { $0.text == w.text && $0.state == .failed }.forEach { home?.drop($0.id) }; break } } }   // one that Home refused stands in the conversation and says why; one the line lost goes on waiting
  }
  private static let waitingFile = URL.applicationSupportDirectory.appending(path: "waiting.json")
  @ObservationIgnored private var readOnce = false
  /// While the phone is locked the file cannot be read; it is tried again when he opens the app, before anything is written over it.
  private func readWaiting() {
    guard !readOnce else { return }; if !FileManager.default.fileExists(atPath: Self.waitingFile.path()) { readOnce = true; return }
    guard let d = try? Data(contentsOf: Self.waitingFile) else { return }; readOnce = true; if let w = try? JSONDecoder().decode([Waiting].self, from: d) { waiting = w + waiting }
  }
  private func keepWaiting() {
    readWaiting(); guard readOnce else { return }
    if waiting.isEmpty { try? FileManager.default.removeItem(at: Self.waitingFile); return }
    try? FileManager.default.createDirectory(at: .applicationSupportDirectory, withIntermediateDirectories: true); try? JSONEncoder().encode(waiting).write(to: Self.waitingFile, options: [.atomic, .completeFileProtection])
  }
  func stopReply() {
    if let t = ownTask { t.cancel(); return }
    guard let h = home else { return }
    let body: JSON? = her.liveReply?.responseId.map { ["responseId": .string($0)] } ?? her.sending.last { $0.state == .sent }.map { m in m.asked.map { ["asked": .string($0)] } ?? ["say": .string(m.id)] }
    if let body { Task { let a = await h.send("stop", body); if !a.ok { say(toast: a.reason ?? "That could not be stopped.") } } }
  }
  var busy: Bool { ownTask != nil || her.liveReply != nil || her.sending.contains { $0.state == .sent } }
  func startTalk(take: Bool = false) { film.quiet(); place = .tia; face = .talk; Task { await talk?.start(take: take) } }
  func endTalk(to f: Face = .now) { talk?.end(); face = f }
  /// Something asked of the Mac: true when it did it. A no is said in its own words.
  @discardableResult func ask(_ type: String, _ body: JSON, done: String? = nil) async -> Bool {
    guard let a = await home?.send(type, body) else { return false }; if a.ok { if let done { say(toast: done) } } else { say(toast: a.reason ?? "Your Mac did not do that.") }; return a.ok
  }
}

/// How fast it opens, from the moment iOS starts it: written once each to this phone's own log, times only.
@MainActor enum Opened {
  private static var said = Set<String>(), log = Logger(subsystem: "tia.opened", category: "open")
  nonisolated static func tell(_ s: String) { Logger(subsystem: "tia.opened", category: "open").error("\(s, privacy: .public)") }
  static func mark(_ what: String) {
    guard said.insert(what).inserted else { return }; var i = kinfo_proc(), n = MemoryLayout<kinfo_proc>.stride, q = [CTL_KERN, KERN_PROC, KERN_PROC_PID, getpid()]
    guard sysctl(&q, 4, &i, &n, nil, 0) == 0 else { return }; let t = i.kp_proc.p_starttime, ms = Int(Date().timeIntervalSince1970 * 1000 - Double(t.tv_sec) * 1000 - Double(t.tv_usec) / 1000)
    log.notice("\(what, privacy: .public) \(ms) ms")
  }
}

@main struct TIAApp: SwiftUI.App {
  @Environment(\.scenePhase) private var phase
  var body: some Scene {
    WindowGroup { Root().environment(App.shared) }
      .onChange(of: phase) { _, p in if p != .inactive { App.shared.active(p == .active) } }
      .backgroundTask(.appRefresh("\(Bundle.main.bundleIdentifier ?? "tia").look")) { await Notices.look() }
  }
}
