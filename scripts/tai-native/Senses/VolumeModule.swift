// LocAI v6.8.6.6 Gate 3a — module "volume" in LocAI Senses.app: is a folder on a drive attached to this Mac?
// The Shelf (launcher) asks before it previews, adds, scans or reads a folder. macOS itself answers: statfs's MNT_LOCAL
// flag, and the volume's own resource values (local, internal, removable, and a remounting URL, which only network
// volumes have). Metadata only: no file is opened. The launcher refuses anything that is not confirmed local.
// VERIFY on the owner's Mac (macOS 26): the internal APFS volume and an external USB drive answer local; an SMB share
// mounted in Finder answers network (no MNT_LOCAL, volumeIsLocal false, a remounting URL).
import Foundation

final class VolumeModule: BrokerModule {
    let id = "volume"
    let version = "1"

    func manifest() -> [String: Any] {
        ["id": id, "version": version, "operations": ["classify"], "readiness": "ready", "readinessReason": "",
         "permission": [:] as [String: Any], "osGating": ["minimum": "26.0"], "writes": "none"]
    }

    func shutdown() {}

    func invoke(_ call: BrokerCall) {
        guard call.op == "classify" else { call.fail("unsupported", "volume has no operation \(call.op).", .invalid); return }
        guard let path = call.args["path"] as? String, path.hasPrefix("/"), path.count <= 1024, !path.contains("\0") else {
            call.fail("invalid", "A full folder path is needed.", .invalid); return
        }
        var st = statfs()
        guard statfs(path, &st) == 0 else { call.fail("missing", "That folder can't be checked (its drive may be disconnected).", .unavailable); return }
        let mntLocal = (st.f_flags & UInt32(MNT_LOCAL)) != 0
        let format = withUnsafePointer(to: &st.f_fstypename) { $0.withMemoryRebound(to: CChar.self, capacity: Int(MFSTYPENAMELEN)) { String(cString: $0) } }
        let url = URL(fileURLWithPath: path, isDirectory: true)
        let keys: Set<URLResourceKey> = [.volumeIsLocalKey, .volumeIsInternalKey, .volumeIsRemovableKey, .volumeURLForRemountingKey]
        let v = try? url.resourceValues(forKeys: keys)
        let isLocal = v?.volumeIsLocal
        let remount = v?.volumeURLForRemounting
        // Network if macOS says so in any way; local only when every source agrees.
        let network = !mntLocal || isLocal == false || remount != nil
        let local = mntLocal && isLocal == true && remount == nil
        var out: [String: Any] = ["local": local, "network": network, "mntLocal": mntLocal, "format": String(format.prefix(40))]
        if let i = v?.volumeIsInternal { out["internal"] = i }
        if let r = v?.volumeIsRemovable { out["removable"] = r }
        if isLocal == nil { out["resourceValues"] = "unavailable" }
        call.finish(out)
    }
}
