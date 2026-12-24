import UIKit
import XCTest

/// Up to Xcode 27.2, `XCUIDevice.orientation` is remembered but turns nothing on
/// an iPhone Duo simulator. Xcode's own Duo controls send the simulator an event
/// instead, and this sends the same one. It uses private parts of iOS, so it must
/// stay in the tests. Found by Appium: https://github.com/appium/appium-ios/pull/81
///
/// Remove it when the app turns on a Duo simulator without it.
@MainActor
enum DuoTurn {
    static let isDuo = ProcessInfo.processInfo.environment["SIMULATOR_MODEL_IDENTIFIER"] == "iPhone19,4"

    private typealias Serialize = @convention(c) (CFTypeRef, CFOptionFlags) -> Unmanaged<CFData>?
    private typealias CreateEvent = @convention(c) (
        CFAllocator?, UInt64, UInt32, UInt32, UInt32, UnsafePointer<UInt8>?, CFIndex, UInt32
    ) -> Unmanaged<CFTypeRef>?
    private typealias CreateClient = @convention(c) (CFAllocator?) -> Unmanaged<CFTypeRef>?
    private typealias Dispatch = @convention(c) (CFTypeRef, CFTypeRef) -> Void

    /// Turns the folded phone. Unfolded, the same words mean a quarter turn more.
    static func turn(to orientation: UIDeviceOrientation) throws {
        let names: [UIDeviceOrientation: String] = [
            .portrait: "portrait", .landscapeLeft: "landscape-left", .landscapeRight: "landscape-right",
        ]
        let payload: [String: String] = [
            "provider": "com.apple.Virtualization.VirtualMachines",
            "source": "orientation-picker-control",
            "type": "enum",
            "value": try XCTUnwrap(names[orientation], "Not a way a folded Duo turns"),
        ]
        let library = try XCTUnwrap(dlopen("/System/Library/Frameworks/IOKit.framework/IOKit", RTLD_LAZY))
        func function<T>(_ name: String, as type: T.Type) throws -> T {
            unsafeBitCast(try XCTUnwrap(dlsym(library, name), "iOS has no \(name)"), to: type)
        }
        let serialize = try function("IOCFSerialize", as: Serialize.self)
        let createEvent = try function("IOHIDEventCreateVendorDefinedEvent", as: CreateEvent.self)
        let createClient = try function("IOHIDEventSystemClientCreate", as: CreateClient.self)
        let dispatch = try function("IOHIDEventSystemClientDispatchEvent", as: Dispatch.self)

        let data = try XCTUnwrap(serialize(payload as CFDictionary, 1)).takeRetainedValue()
        let event = try XCTUnwrap(createEvent(
            nil, mach_absolute_time(), 0xff61, 0x5b, 0, CFDataGetBytePtr(data), CFDataGetLength(data), 0
        )).takeRetainedValue()
        let client = try XCTUnwrap(createClient(nil)).takeRetainedValue()
        dispatch(client, event)
    }
}
