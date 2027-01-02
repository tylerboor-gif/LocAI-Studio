import CryptoKit
import Foundation
import LocalAuthentication
import Security
import TIAKit

/// This iPhone, as Home knows it. The private half of its key is made in the Secure Enclave and cannot be read out of it, by this app either.
struct PhoneKey: DeviceKey {
  private enum Half: @unchecked Sendable { case enclave(SecureEnclave.P256.Signing.PrivateKey), software(P256.Signing.PrivateKey) }
  private let half: Half
  /// The simulator has no Enclave. A real iPhone without one gets no key at all.
  static func make() throws -> PhoneKey {
    if SecureEnclave.isAvailable { 
      // Usable from the first unlock after a restart, so the line can come back while the phone is in a pocket.
      guard let may = SecAccessControlCreateWithFlags(nil, kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly, .privateKeyUsage, nil) else { throw PairError(message: "This iPhone could not make its key.", kind: .refused) }
      return PhoneKey(half: .enclave(try SecureEnclave.P256.Signing.PrivateKey(accessControl: may)))
    }
    #if targetEnvironment(simulator)
    return PhoneKey(half: .software(P256.Signing.PrivateKey()))
    #else
    throw PairError(message: "This iPhone has no Secure Enclave, so TIA cannot make a key that is safe here.", kind: .refused)
    #endif
  }
  private init(half: Half) { self.half = half }
  init?(kept: Data) {
    guard let kind = kept.first else { return nil }; let rest = kept.dropFirst()
    if kind == 1, let k = try? SecureEnclave.P256.Signing.PrivateKey(dataRepresentation: Data(rest)) { half = .enclave(k); return }
    #if targetEnvironment(simulator)
    if kind == 2, let k = try? P256.Signing.PrivateKey(rawRepresentation: Data(rest)) { half = .software(k); return }
    #endif
    return nil
  }
  /// For the Enclave this is a sealed handle that only this iPhone's Enclave can open, not the key.
  var kept: Data { switch half { case .enclave(let k): Data([1]) + k.dataRepresentation; case .software(let k): Data([2]) + k.rawRepresentation } }
  var publicRaw: [UInt8] { switch half { case .enclave(let k): Array(k.publicKey.x963Representation); case .software(let k): Array(k.publicKey.x963Representation) } }
  func sign(_ text: String) async -> [UInt8]? {
    let d = Data(text.utf8)
    switch half { case .enclave(let k): return (try? k.signature(for: d)).map { Array($0.rawRepresentation) }; case .software(let k): return (try? k.signature(for: d)).map { Array($0.rawRepresentation) } }
  }
}

/// What is kept of the pairing, in the Keychain: for this device only, never in a backup or in iCloud.
struct Paired: Codable, Equatable { var id: String, home: HomeAddress, name: String, key: Data }
enum Keep {
  private static let base: [CFString: Any] = [kSecClass: kSecClassGenericPassword, kSecAttrService: "tia.paired", kSecAttrAccount: "me"]
  static func load() -> Paired? {
    var q = base; q[kSecReturnData] = true; var out: CFTypeRef?
    guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let d = out as? Data else { return nil }; return try? JSONDecoder().decode(Paired.self, from: d)
  }
  static func save(_ p: Paired) throws {
    wipe(); var q = base; q[kSecValueData] = try JSONEncoder().encode(p); q[kSecAttrAccessible] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
    let s = SecItemAdd(q as CFDictionary, nil); guard s == errSecSuccess else { throw PairError(message: "This iPhone could not keep its key (\(s)).", kind: .refused) }
  }
  static func wipe() { SecItemDelete(base as CFDictionary) }
}

/// Face ID, or the passcode, before a yes leaves this phone. Nil: it was him.
@MainActor func notHim(_ why: String) async -> String? {
  #if targetEnvironment(simulator)
  return nil   // no face and no passcode here
  #else
  let c = LAContext(); var e: NSError?
  guard c.canEvaluatePolicy(.deviceOwnerAuthentication, error: &e) else { return "Set a passcode on this iPhone first: without one, anyone holding it could say yes for you." }
  do { return try await c.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: why) ? nil : "Not approved." } catch { return "Face ID did not say it was you, so nothing was approved." }
  #endif
}
