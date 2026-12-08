// LocAI v6.8.7.1.3 — WebKit's WebCrypto master key, supplied by LocAI Browser: made at each launch, kept in memory only,
// never stored, so LocAI Browser never touches the owner's login keychain (D2: no personal stores).
//
// Why: a page that saves a CryptoKey (IndexedDB, postMessage) makes WebKit wrap it with a "master key". With no other
// instruction WebKit keeps that key in the login keychain as "<app> WebCrypto Master Key"; on Checkpoint B macOS asked
// Ty for it (browse-b `keychainPrompted: true`, b0ddf101). Apple publishes no API for this; Ty chose option A on
// 2026-11-12: WebKit's private data-store delegate hook `webCryptoMasterKey:` (_WKWebsiteDataStoreDelegate, macOS 15+),
// attached through the private `_delegate` property, with the private navigation-delegate method as a second route.
// If a macOS update removes the hook, `attach` reports it (status `cryptoKeyHook: false`) and browser-sim's WebCrypto
// step fails with WEBCRYPTO_HOOK_MISSING or WEBCRYPTO_KEY_NOT_ASKED: never silently back to the keychain.
import Foundation
import WebKit
import Security
import CryptoKit

final class BrowserCryptoKey: NSObject, @unchecked Sendable {
    static let shared = BrowserCryptoKey()
    /// 16 random bytes, the size WebKit's own default master key has. Lives only in this process's memory.
    let masterKey: Data
    private let lock = NSLock()
    private var requestCount = 0
    /// v6.8.7.2 Gate 0: requests per route. On macOS 27.2.1 `_setDelegate:` is gone (Ty's ci/browse-b on 5ccacf9a:
    /// storesAttached 0, storesMissingHook 1) yet WebKit asked twice; these say which route WebKit used.
    private var storeDelegateRequests = 0
    private var navigationRequests = 0
    private var attachedCount = 0
    private var missingCount = 0

    private override init() {
        var bytes = [UInt8](repeating: 0, count: 16)
        if SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes) != errSecSuccess {
            var g = SystemRandomNumberGenerator()   // also a cryptographically secure generator
            for i in bytes.indices { bytes[i] = UInt8.random(in: 0...255, using: &g) }
        }
        masterKey = Data(bytes)
        super.init()
    }

    /// Whether this WebKit has the data-store delegate hook at all (class check; safe from any thread).
    static var hookAvailable: Bool { WKWebsiteDataStore.instancesRespond(to: NSSelectorFromString("_setDelegate:")) }

    /// Make this object the store's private delegate. False when the hook is missing (reported, never hidden).
    @discardableResult
    func attach(to store: WKWebsiteDataStore) -> Bool {
        let setter = NSSelectorFromString("_setDelegate:")
        guard store.responds(to: setter) else { lock.withLock { missingCount += 1 }; return false }
        store.perform(setter, with: self)   // the property is weak; `shared` keeps this object alive
        lock.withLock { attachedCount += 1 }
        return true
    }

    /// _WKWebsiteDataStoreDelegate (SPI): WebKit asks for the master key. Always this launch's in-memory key.
    @objc(webCryptoMasterKey:)
    func webCryptoMasterKey(_ completionHandler: @escaping (NSData?) -> Void) {
        lock.withLock { requestCount += 1; storeDelegateRequests += 1 }
        completionHandler(masterKey as NSData)
    }

    /// The same answer for WebKit's older route (WKNavigationDelegatePrivate), called by the navigation delegates.
    func answer(_ completionHandler: @escaping (NSData?) -> Void) {
        lock.withLock { requestCount += 1; navigationRequests += 1 }
        completionHandler(masterKey as NSData)
    }

    /// v6.8.7.2 Gate 0: which of WebKit's private selectors exist on this macOS (class checks only; nothing is called).
    static var selectorFacts: [String: Bool] {
        [
            "cryptoSelStoreSetDelegate": WKWebsiteDataStore.instancesRespond(to: NSSelectorFromString("_setDelegate:")),
            "cryptoSelStoreDelegateGetter": WKWebsiteDataStore.instancesRespond(to: NSSelectorFromString("_delegate")),
            "cryptoSelStoreConfiguration": WKWebsiteDataStore.instancesRespond(to: NSSelectorFromString("_configuration")),
            "cryptoSelWebViewNavigationDelegate": WKWebView.instancesRespond(to: NSSelectorFromString("_navigationDelegate")),
        ]
    }

    var facts: [String: Any] {
        lock.withLock {
            var f: [String: Any] = ["cryptoKeyHook": BrowserCryptoKey.hookAvailable, "cryptoKeySource": "in-memory", "cryptoKeyRequests": requestCount,
                                    "cryptoKeyRequestsStoreDelegate": storeDelegateRequests, "cryptoKeyRequestsNavigation": navigationRequests,
                                    "cryptoKeyStoresAttached": attachedCount, "cryptoKeyStoresMissingHook": missingCount]
            for (k, v) in BrowserCryptoKey.selectorFacts { f[k] = v }
            return f
        }
    }
}

/// A new non-persistent data store for LocAI Browser, with the in-memory WebCrypto master key attached.
func browserNewDataStore() -> WKWebsiteDataStore {
    let store = WKWebsiteDataStore.nonPersistent()
    BrowserCryptoKey.shared.attach(to: store)
    return store
}

/// v6.8.8.6 session 6 (H5): her browser's kept data store for one site Ty asked her to keep him signed in to. Off for
/// every site unless he turned it on; one store per site origin (its identifier is derived from the origin), so a
/// sign-in on one site is never seen by another, and nothing of Ty's own browsers is used. He signs in himself in her
/// window; she never sees or types a password. The same in-memory WebCrypto master key is attached (no keychain).
func browserSiteDataStore(_ origin: String) -> WKWebsiteDataStore {
    let d = Array(SHA256.hash(data: Data(("locai-keep-signed-in:" + origin).utf8)))
    let id = UUID(uuid: (d[0], d[1], d[2], d[3], d[4], d[5], d[6], d[7], d[8], d[9], d[10], d[11], d[12], d[13], d[14], d[15]))
    let store = WKWebsiteDataStore(forIdentifier: id)
    BrowserCryptoKey.shared.attach(to: store)
    return store
}
