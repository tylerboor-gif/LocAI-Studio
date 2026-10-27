// LocAI v6.8.6 Gate E — Core Audio glue for LocAI Voice's microphone picker and echo-cancellation test.
// Small VERIFY adapters (in the AppleModelModule.swift pattern): every Apple call is in one function here, so a compile
// error on the owner's Mac is a one-function fix. The decisions around them are in InputChoice.swift (Linux-simulated).
//
// VERIFY on macOS 26.5.2:
//   · kAudioHardwarePropertyDevices / kAudioDevicePropertyStreamConfiguration (input scope) / kAudioDevicePropertyDeviceUID /
//     kAudioObjectPropertyName / kAudioDevicePropertyTransportType enumerate inputs, including the iPhone microphone
//     exposed through Continuity;
//   · kAudioOutputUnitProperty_CurrentDevice on AVAudioEngine.inputNode.audioUnit selects TAI's input without touching
//     the system default input (kAudioHardwarePropertyDefaultInputDevice is only READ here);
//   · AVAudioInputNode.setVoiceProcessingEnabled(true) before engine.start(); the tap format is read AFTER enabling.

import Foundation
import CoreAudio
import AudioToolbox
import AVFoundation

private func globalAddress(_ sel: AudioObjectPropertySelector, _ scope: AudioObjectPropertyScope = kAudioObjectPropertyScopeGlobal) -> AudioObjectPropertyAddress {
    AudioObjectPropertyAddress(mSelector: sel, mScope: scope, mElement: kAudioObjectPropertyElementMain)
}

private func caString(_ id: AudioObjectID, _ sel: AudioObjectPropertySelector) -> String? {
    var addr = globalAddress(sel)
    var value: Unmanaged<CFString>?
    var size = UInt32(MemoryLayout<Unmanaged<CFString>?>.size)
    guard AudioObjectGetPropertyData(id, &addr, 0, nil, &size, &value) == noErr, let v = value?.takeRetainedValue() else { return nil }
    return v as String
}

private func caUInt32(_ id: AudioObjectID, _ sel: AudioObjectPropertySelector) -> UInt32? {
    var addr = globalAddress(sel)
    var value: UInt32 = 0
    var size = UInt32(MemoryLayout<UInt32>.size)
    return AudioObjectGetPropertyData(id, &addr, 0, nil, &size, &value) == noErr ? value : nil
}

private func inputChannels(_ id: AudioDeviceID) -> Int {
    var addr = globalAddress(kAudioDevicePropertyStreamConfiguration, kAudioDevicePropertyScopeInput)
    var size: UInt32 = 0
    guard AudioObjectGetPropertyDataSize(id, &addr, 0, nil, &size) == noErr, size > 0 else { return 0 }
    let raw = UnsafeMutableRawPointer.allocate(byteCount: Int(size), alignment: MemoryLayout<AudioBufferList>.alignment)
    defer { raw.deallocate() }
    guard AudioObjectGetPropertyData(id, &addr, 0, nil, &size, raw) == noErr else { return 0 }
    let list = UnsafeMutableAudioBufferListPointer(raw.assumingMemoryBound(to: AudioBufferList.self))
    return list.reduce(0) { $0 + Int($1.mNumberChannels) }
}

/// The system's current default input (read only; LocAI never sets it).
func systemDefaultInputID() -> AudioDeviceID? {
    var addr = globalAddress(kAudioHardwarePropertyDefaultInputDevice)
    var id = AudioDeviceID(0)
    var size = UInt32(MemoryLayout<AudioDeviceID>.size)
    guard AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &addr, 0, nil, &size, &id) == noErr, id != 0 else { return nil }
    return id
}
func systemDefaultInputUID() -> String? { systemDefaultInputID().flatMap { caString($0, kAudioDevicePropertyDeviceUID) } }

/// Every device with input channels, with Core Audio ids (for selection) and the picker's facts.
func audioInputDevices() -> [(id: AudioDeviceID, info: AudioInputInfo)] {
    var addr = globalAddress(kAudioHardwarePropertyDevices)
    var size: UInt32 = 0
    guard AudioObjectGetPropertyDataSize(AudioObjectID(kAudioObjectSystemObject), &addr, 0, nil, &size) == noErr, size > 0 else { return [] }
    var ids = [AudioDeviceID](repeating: 0, count: Int(size) / MemoryLayout<AudioDeviceID>.size)
    guard AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &addr, 0, nil, &size, &ids) == noErr else { return [] }
    let def = systemDefaultInputID()
    return ids.compactMap { id -> (id: AudioDeviceID, info: AudioInputInfo)? in
        let ch = inputChannels(id)
        guard ch > 0, let uid = caString(id, kAudioDevicePropertyDeviceUID) else { return nil }
        let name = caString(id, kAudioObjectPropertyName) ?? uid
        return (id, AudioInputInfo(uid: uid, name: name, transport: fourCC(caUInt32(id, kAudioDevicePropertyTransportType) ?? 0), isDefault: id == def, channels: ch))
    }
}

/// Point THIS engine's input at one device (TAI's capture only). Returns nil on success, or the OSStatus as text.
func selectEngineInput(_ engine: AVAudioEngine, uid: String) -> String? {
    guard let dev = audioInputDevices().first(where: { $0.info.uid == uid })?.id else { return "not-available" }
    guard let au = engine.inputNode.audioUnit else { return "no-input-unit" }
    var d = dev
    let st = AudioUnitSetProperty(au, kAudioOutputUnitProperty_CurrentDevice, kAudioUnitScope_Global, 0, &d, UInt32(MemoryLayout<AudioDeviceID>.size))
    return st == noErr ? nil : "OSStatus \(st)"
}

/// The device the engine's input unit is actually using now (after voice processing may have replaced it).
func engineInputUID(_ engine: AVAudioEngine) -> String? {
    guard let au = engine.inputNode.audioUnit else { return nil }
    var d = AudioDeviceID(0)
    var size = UInt32(MemoryLayout<AudioDeviceID>.size)
    guard AudioUnitGetProperty(au, kAudioOutputUnitProperty_CurrentDevice, kAudioUnitScope_Global, 0, &d, &size) == noErr, d != 0 else { return nil }
    return caString(d, kAudioDevicePropertyDeviceUID)
}

/// Apple voice processing (echo cancellation) on the input node. Must run before engine.start(). Returns an error text.
func setVoiceProcessing(_ engine: AVAudioEngine, _ on: Bool) -> String? {
    do { try engine.inputNode.setVoiceProcessingEnabled(on); return nil } catch { return "\(error)" }
}

/// Owner-Mac round 5: after an explicit device switch the input node can keep the previous device's rate on its
/// output (client) side — the owner's iPhone ran at 48 kHz while the node still said 44.1 kHz, and the tap never fired,
/// because an input node does not resample. Set the input unit's client stream format (output scope, input element 1)
/// to the hardware's own rate, keeping the node's channel count and sample layout. Returns nil on success.
/// VERIFY on the owner's Mac: kAudioUnitProperty_StreamFormat on AUHAL output scope element 1 for a Continuity input.
func alignInputClientRate(_ engine: AVAudioEngine) -> String? {
    let node = engine.inputNode
    guard let au = node.audioUnit else { return "no-input-unit" }
    let hw = node.inputFormat(forBus: 0)
    guard hw.sampleRate > 0, hw.channelCount > 0 else { return "no-hardware-format" }
    var asbd = node.outputFormat(forBus: 0).streamDescription.pointee
    guard asbd.mSampleRate != hw.sampleRate else { return nil }
    asbd.mSampleRate = hw.sampleRate
    if asbd.mChannelsPerFrame == 0 { return "no-channel-layout" }
    if asbd.mChannelsPerFrame > hw.channelCount {
        // Never ask for more channels than the device has (a stereo stale format on a mono iPhone microphone).
        let interleaved = asbd.mFormatFlags & kAudioFormatFlagIsNonInterleaved == 0
        let bytesPerSample = interleaved ? asbd.mBytesPerFrame / max(1, asbd.mChannelsPerFrame) : asbd.mBytesPerFrame
        asbd.mChannelsPerFrame = hw.channelCount
        if interleaved { asbd.mBytesPerFrame = bytesPerSample * hw.channelCount; asbd.mBytesPerPacket = asbd.mBytesPerFrame * max(1, asbd.mFramesPerPacket) }
    }
    let st = AudioUnitSetProperty(au, kAudioUnitProperty_StreamFormat, kAudioUnitScope_Output, 1, &asbd, UInt32(MemoryLayout<AudioStreamBasicDescription>.size))
    return st == noErr ? nil : "OSStatus \(st)"
}
