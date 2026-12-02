// Owner Mac only. Secret never touches browser, stdout, argv or environment.
import Foundation
import Security
import AppKit
let service = "LocAI.GitHub.tylerboor-gif.LocAI-Studio"
let account = "owner"
let query: [String:Any] = [kSecClass as String:kSecClassGenericPassword,kSecAttrService as String:service,kSecAttrAccount as String:account]
if CommandLine.arguments.last == "connect" {
 NSApplication.shared.setActivationPolicy(.accessory)
 let alert=NSAlert(); alert.messageText="Connect LocAI to private GitHub repository"; alert.informativeText="Repository: tylerboor-gif/LocAI-Studio. Enter your repository-scoped credential. It stays in macOS Keychain. This does not approve issue writes, job publishing or merges."; alert.addButton(withTitle:"Save in Keychain"); alert.addButton(withTitle:"Cancel")
 let field=NSSecureTextField(frame:NSRect(x:0,y:0,width:360,height:24));alert.accessoryView=field
 NSApplication.shared.activate(ignoringOtherApps:true)
 guard alert.runModal() == .alertFirstButtonReturn, !field.stringValue.isEmpty else {exit(1)}
 let data=Data(field.stringValue.utf8);field.stringValue=""
 let update=SecItemUpdate(query as CFDictionary,[kSecValueData as String:data] as CFDictionary)
 if update == errSecItemNotFound {var add=query;add[kSecValueData as String]=data;add[kSecAttrAccessible as String]=kSecAttrAccessibleWhenUnlockedThisDeviceOnly;guard SecItemAdd(add as CFDictionary,nil)==errSecSuccess else {exit(1)}} else if update != errSecSuccess {exit(1)}
} else if CommandLine.arguments.last == "approve" {
 // Native owner presence is separate from forgeable loopback Origin/capability.
 let data=FileHandle.standardInput.readDataToEndOfFile()
 guard data.count <= 200000, let text=String(data:data,encoding:.utf8) else {exit(1)}
 NSApplication.shared.setActivationPolicy(.accessory)
 let alert=NSAlert();alert.messageText="Approve this exact GitHub issue write?";alert.informativeText="Only approve if YOU initiated this action in LocAI. A contained worker cannot grant consent. Review the exact operation below. This does not authorize publishing, merges or paid calls.";alert.addButton(withTitle:"Approve exact write");alert.addButton(withTitle:"Deny")
 let scroll=NSScrollView(frame:NSRect(x:0,y:0,width:560,height:300));scroll.hasVerticalScroller=true
 let view=NSTextView(frame:scroll.bounds);view.isEditable=false;view.isRichText=false;view.string=text;scroll.documentView=view;alert.accessoryView=scroll
 NSApplication.shared.activate(ignoringOtherApps:true)
 guard alert.runModal() == .alertFirstButtonReturn else {exit(1)}
} else if CommandLine.arguments.last == "approve-publish" {
 // v6.8.8.4 Gate D: the fixed sentence names both job branches (a job with no ticket pushes locai/job-<id>, Gate C).
 // v6.8.4.3 D3 — publishing grants are a separate, explicitly worded native consent.
 let data=FileHandle.standardInput.readDataToEndOfFile()
 guard data.count <= 200000, let text=String(data:data,encoding:.utf8) else {exit(1)}
 NSApplication.shared.setActivationPolicy(.accessory)
 let alert=NSAlert();alert.messageText="Approve this exact LocAI publishing step?";alert.informativeText="Only approve if YOU started this in LocAI. A worker or local script cannot grant consent. LocAI publishes only to its own job branch (locai/job-<id>, or locai/issue-<n>-job-<id> for a ticket) or opens a DRAFT pull request; it never merges, tags, force-pushes or touches main. Review the exact scope below.";alert.addButton(withTitle:"Approve exact step");alert.addButton(withTitle:"Deny")
 let scroll=NSScrollView(frame:NSRect(x:0,y:0,width:560,height:300));scroll.hasVerticalScroller=true
 let view=NSTextView(frame:scroll.bounds);view.isEditable=false;view.isRichText=false;view.string=text;scroll.documentView=view;alert.accessoryView=scroll
 NSApplication.shared.activate(ignoringOtherApps:true)
 guard alert.runModal() == .alertFirstButtonReturn else {exit(1)}
} else if CommandLine.arguments.last == "read" {
 var read=query;read[kSecReturnData as String]=true;read[kSecMatchLimit as String]=kSecMatchLimitOne;var result:CFTypeRef?
 guard SecItemCopyMatching(read as CFDictionary,&result)==errSecSuccess,let data=result as? Data else {exit(1)}
 FileHandle(fileDescriptor:3,closeOnDealloc:true).write(data)
} else {exit(1)}
