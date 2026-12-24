// LocAI v6.8.8.13 session 1 (A1) — module "vault" in LocAI Vault.app: Ty's provider keys, kept in his Mac's Keychain and used here, so no
// page, no launcher and no log ever holds one again.
//
//   status {} → {signingMode, providers: {<id>: {configured, last4}}}         never a key
//   set {provider, key} → {provider, configured: true, last4}                 the key arrives on the private pipe only
//   delete {provider} → {provider, configured: false}
//   proxy {provider, method, url, headers?, bodyBase64?, stream?} → {status, headers, bodyBase64, bytes}
//       with stream: true, pieces come first: {status, headers}, then {bodyBase64}…, and the result is {status, headers, bytes}
//
// The rules are VaultRules.swift's (the twin of scripts/tai-native/vault-rules.mjs), the call is VaultNet.swift's, the Keychain is
// VaultKeychain.swift's. It holds no macOS permission: no microphone, camera, screen, Accessibility or Automation.
//
// Honest limit: nobody can join a running LocAI Vault (it has no socket and no port, only the pipe its launcher holds), but a program
// running as Ty could start one of its own and have it make a call to a provider. It could not read a key.
import Foundation

final class VaultModule: BrokerModule {
    let id = "vault"
    let version = "1"
    private let store: VaultStore
    private let net: VaultNet
    private let signing: () -> String
    private lazy var desk = VaultDesk(store: store, signingMode: signing())
    /// LocAI Vault.app gives it the Keychain; scripts/tai-native/vault-sim.mjs a store in memory.
    init(store: VaultStore, net: VaultNet, signing: @escaping () -> String) { self.store = store; self.net = net; self.signing = signing }

    func manifest() -> [String: Any] {
        ["id": id, "version": version, "operations": ["status", "set", "delete", "proxy"], "providers": VAULT_PROVIDER_IDS, "readiness": "ready", "readinessReason": "",
         "permission": "not-required", "osGating": ["minimum": "26.0"], "maxBodyBytes": VAULT_MAX_BODY_BYTES]
    }
    func shutdown() { net.shutdown() }

    func invoke(_ call: BrokerCall) {
        switch call.op {
        case "status": call.finish(desk.status())
        case "set": answer(call, desk.set(call.args))
        case "delete": answer(call, desk.delete(call.args))
        case "proxy": proxy(call)
        default: call.fail("unknown-op", "vault has no operation \(call.op).", .invalid)
        }
    }
    private func answer(_ call: BrokerCall, _ r: Result<[String: Any], VaultProblem>) {
        switch r { case .success(let out): call.finish(out); case .failure(let p): refuse(call, p) }
    }
    private func refuse(_ call: BrokerCall, _ p: VaultProblem, detail: Int = 0) {
        let cls: BrokerResultClass = p.code == "network" || p.code == "keychain" ? .error : p.code == "no-key" ? .unavailable : .refused
        call.fail(p.code, VAULT_PROBLEMS[p.code] ?? "LocAI Vault refused that.", cls, details: detail == 0 ? [:] : ["code": detail])
    }
    private func proxy(_ call: BrokerCall) {
        let plan: VaultCallPlan
        switch vaultProxyRequest(call.args) { case .failure(let p): refuse(call, p); return; case .success(let r): plan = r }
        let key: String
        switch store.key(plan.provider) { case .failure(let p): refuse(call, p); return; case .success(let k): key = k }
        let facts: [String: Any] = ["provider": plan.provider, "host": plan.host]
        let end = net.start(plan, key: key, sink: VaultSink(
            head: { status, headers in if plan.stream { call.chunk(["status": status, "headers": headers]) } },
            data: { piece in call.chunk(["bodyBase64": piece.base64EncodedString()]) },
            done: { status, headers, body, bytes in
                var out: [String: Any] = ["status": status, "headers": headers, "bytes": bytes]
                if let body { out["bodyBase64"] = body.base64EncodedString() }
                call.finish(out, receiptExtra: facts.merging(["status": status, "bytes": bytes]) { a, _ in a })
            },
            failed: { [weak self] p, detail in self?.refuse(call, p, detail: detail) }))
        call.onCancel = end
    }
}
