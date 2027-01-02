import Foundation

/// TIA Link's contract, as this app needs it. The contract itself is contracts/tia-link/schema.json and words.json; ContractTests reads both and fails when a number or a word here
/// is not what they say.
public enum Link {
  public static let version = 1, path = "/link/v1", pairPath = "/link/v1/pair", subprotocol = "tia-link.v1"
  public static let maxText = 4000, maxMessageBytes = 262_144
  public struct Times: Sendable {
    public var pingEvery = 15.0, pongWithin = 5.0, handshake = 10.0, answer = 90.0, backFirst = 0.5, backMost = 30.0
    public init() {}
  }
  public enum Close { public static let protocolError = 4000, auth = 4001, handshake = 4002, zeroEgress = 4003, revoked = 4004, off = 4005, silent = 4006, rate = 4007, replaced = 4008, closing = 1001 }
  public static let closeReasons: [Int: String] = [4000: "protocol", 4001: "auth", 4002: "handshake", 4003: "zero-egress", 4004: "revoked", 4005: "off", 4006: "silent", 4007: "rate", 4008: "replaced", 1001: "closing"]

  // The exact text each signature covers. The first line keeps a signature given for one thing from standing for another.
  public static func proofText(nonce: String, device: String, epoch: String) -> String { "tia-link/v1/proof\n\(device)\n\(epoch)\n\(nonce)" }
  public static func approveText(digest: String, device: String) -> String { "tia-link/v1/approve\n\(device)\n\(digest)" }
  public static func sealText(deviceKey: String, nonce: String) -> String { "tia-link/v1/seal\n\(deviceKey)\n\(nonce)" }
  public static func pairText(code: String, homeKey: String, deviceKey: String, homeNonce: String, deviceNonce: String) -> String { "tia-link/v1/pair\n\(code)\n\(homeKey)\n\(deviceKey)\n\(homeNonce)\n\(deviceNonce)" }

  /// The three words both screens show: from the first three bytes of a hash of everything either side sent.
  public static func pairingWords(code: String, homeKey: String, deviceKey: String, homeNonce: String, deviceNonce: String) -> [String] {
    sha256(pairText(code: code, homeKey: homeKey, deviceKey: deviceKey, homeNonce: homeNonce, deviceNonce: deviceNonce)).prefix(3).map { words[Int($0)] }
  }
  public static let words: [String] = """
    acorn album amber anchor apple apron arrow aspen atlas attic autumn axle bacon badge baker balcony
    bamboo banjo barn basil basket beach beacon beaver bench berry bicycle birch biscuit blanket blossom bonnet
    bottle boulder bracelet bridge broom bubble bucket buffalo butter button cabin cactus camel camera canal candle
    canoe canyon carpet carrot castle cedar cello cherry chestnut chimney cider cinema circus clover coconut comet
    compass copper coral cotton cradle crayon cricket crown crystal cupboard curtain cushion cypress daisy dancer denim
    desert dolphin domino donkey dragon drawer drum eagle easel eclipse elbow elephant ember emerald engine envelope
    falcon feather fern ferry fiddle finch flamingo flannel flute forest fossil fountain fox galaxy garden garlic
    gazelle ginger giraffe glacier goblet granite grape guitar hammer hammock harbor harvest hazel hedgehog helmet heron
    hickory honey horizon icicle igloo indigo island ivory jacket jaguar jasmine jigsaw jungle kangaroo kayak kettle
    kitten koala ladder lagoon lantern laurel lemon leopard library lilac lion lobster locket lotus magnet mango
    maple marble marigold meadow melon mirror mitten mosaic mountain muffin mustard napkin nectar needle nickel noodle
    nutmeg oasis ocean olive onion opal orbit orchard otter oyster paddle palace panda papaya parrot pebble
    pelican pepper piano picnic pigeon pillow pineapple planet plum pocket pony popcorn poppy postcard potato pottery
    prairie pretzel pumpkin puzzle quartz quilt rabbit raccoon radish rainbow raven ribbon river robin rocket saddle
    saffron salmon sandal satchel scarf seashell shadow shovel silver skylark sparrow spinach squirrel starfish sunset swan
    tadpole teapot thistle thunder tiger timber tomato trumpet tulip tunnel turtle umbrella valley velvet vanilla violin
    """.split(whereSeparator: { $0 == " " || $0 == "\n" }).map(String.init)
}

// MARK: - What an approval says

/// The words an approval shows, made on this phone from the action's own fields. The Mac sends its words too; the phone signs only when they are the same ones
/// (scripts/remote/link-rules.mjs `shownText`).
public enum Approval {
  static let ordinary: [String: String] = [
    "sense.calendar.create": "Add an event to your calendar",
    "tai_calendar_create": "Add an event to your calendar",
    "sense.reminders.create": "Make a reminder",
    "tai_reminder_create": "Make a reminder",
    "mac.app.open": "Open an app on your Mac",
    "mac.media.control": "Control what is playing on your Mac",
    "mac.media.play": "Play music on your Mac",
    "mac.browser.open": "Open a page in your Mac’s browser",
    "files.save-folder": "Save a file in your save folder",
    "files.documents": "Write a new document",
    "tai_document_new_copy": "Write a new document",
    "tai_document_pdf_copy": "Write a new document and a PDF",
    "minutes.project-save": "Save minutes to a Project",
    "minutes.notes-send": "Put minutes in Apple Notes",
    "memory.remember": "Remember something",
    "timer.set": "Set a timer",
    "timer.cancel": "Cancel a timer",
    "mic.choose": "Choose her microphone",
  ]
  private static func hidden(_ v: UInt32) -> Bool {
    switch v {
    case 0...0x1f, 0x7f...0x9f, 0xad, 0x61c, 0x180e, 0x200b...0x200f, 0x2028...0x202e, 0x2060...0x206f, 0xfeff: true
    default: false
    }
  }
  /// A line break in a value cannot pass for another field, and a character that cannot be seen is written out.
  static func plain(_ s: String) -> String {
    var out = "", after = false
    for u in s.unicodeScalars {
      if u == "\n", after { after = false; continue }
      after = u == "\r"
      if u == "\n" || u == "\r" || u.value == 0x2028 || u.value == 0x2029 { out += " ⏎ " } else if hidden(u.value) { let h = String(u.value, radix: 16); out += "\\u" + String(repeating: "0", count: 4 - h.count) + h } else { out.unicodeScalars.append(u) }
    }
    return out
  }
  public static func lines(_ o: JSON) -> [String] {
    o.object.filter { !$0.value.isNull && $0.value != .string("") }.keys.sorted(by: jsOrder).map { k in "\(plain(k)): \(plain(o[k].string ?? o[k].canonical))" }
  }
  public static func title(_ capability: String) -> String { ordinary[capability] ?? "Do “\(plain(capability))”" }
  public static func shownText(_ a: JSON) -> String {
    func part(_ title: String, _ o: JSON) -> [String] { let l = lines(o); return l.isEmpty ? [] : ["\(title):"] + l.map { "  \($0)" } }
    return ([title(a["capabilityId"].string ?? "")] + lines(a["arguments"]) + part("Terms", a["terms"]) + part("Page", a["page"]) + part("Control", a["control"])).joined(separator: "\n")
  }
  /// SHA-256 over the record both sides keep of it.
  public static func digest(_ a: JSON, shown: String, challenge: String) -> String {
    let record: JSON = ["requestId": a["requestId"], "capabilityId": a["capabilityId"], "arguments": a["arguments"].isNull ? [:] : a["arguments"], "terms": a["terms"], "page": a["page"], "control": a["control"], "shown": .string(shown), "challenge": .string(challenge)]
    return hex(sha256(record.canonical))
  }
  /// The same text to the last byte. Swift's own `==` calls two spellings of é the same.
  public static func same(_ a: String, _ b: String) -> Bool { a.utf8.elementsEqual(b.utf8) }
}
