// The little of Apple's Darwin that Shared/BrokerCore.swift uses, for Linux only: scripts/tai-native/vault-sim.mjs compiles this as a module
// named Darwin so the very BrokerCore.swift of the Mac apps runs in LocAI Vault's simulation. Readings of the Mac answer "unknown".
@_exported import Glibc
import Foundation

public typealias natural_t = UInt32
public typealias integer_t = Int32
public typealias kern_return_t = Int32
public typealias mach_msg_type_number_t = UInt32
public typealias task_flavor_t = UInt32
public struct mach_task_basic_info { public var resident_size: UInt64 = 0; public init() {} }
public let KERN_SUCCESS: Int32 = 0
public let mach_task_self_: UInt32 = 0
public let MACH_TASK_BASIC_INFO: Int32 = 20
public func task_info(_ task: UInt32, _ flavor: task_flavor_t, _ info: UnsafeMutablePointer<integer_t>?, _ count: UnsafeMutablePointer<mach_msg_type_number_t>?) -> kern_return_t { -1 }
public func sysctlbyname(_ name: String, _ old: UnsafeMutableRawPointer?, _ oldLen: UnsafeMutablePointer<Int>?, _ new: UnsafeMutableRawPointer?, _ newLen: Int) -> Int32 { -1 }
public let SOCK_STREAM: Int32 = 1
public let SO_NOSIGPIPE: Int32 = 0x1022
extension sockaddr_un { public var sun_len: UInt8 { get { 0 } set {} } }
extension ProcessInfo {
    public enum ThermalState { case nominal, fair, serious, critical }
    public var thermalState: ThermalState { .nominal }
    public var isLowPowerModeEnabled: Bool { false }
}
