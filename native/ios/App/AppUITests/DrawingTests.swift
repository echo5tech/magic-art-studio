import UIKit
import XCTest

/// Runs on an iPhone, an iPad and an iPhone Duo simulator. Folding the Duo needs
/// Xcode 27.3, so that part is only built with the HINGE condition.
///
/// The tests look at pixels, because a canvas has no accessibility elements.
@MainActor
final class DrawingTests: XCTestCase {
    private lazy var app = XCUIApplication()

    override func setUp() async throws {
        continueAfterFailure = false
        try turn(.portrait)
        // The outer display is a phone. The inner one gets its own pictures.
        #if HINGE
        XCUIDevice.shared.hinge?.angle = 0
        #endif
    }

    /// The promise the app makes to a child: the picture is still there.
    func testDrawingIsBackAfterTheAppIsKilled() throws {
        openPaper()
        let blank = try paperPixels()
        attach("1-blank")

        scribble()
        let drawn = try paperPixels()
        attach("2-drawn")
        XCTAssertGreaterThan(blank.difference(from: drawn), 0.03, "Dragging a finger drew nothing")

        // Autosave waits for 1.5 quiet seconds. The label is only a hint that it
        // is done: small screens hide it, so a missing one costs time, not a failure.
        _ = app.staticTexts["Saved on this device"].waitForExistence(timeout: 10)
        app.terminate()
        XCTAssertTrue(app.wait(for: .notRunning, timeout: 20))

        // Nothing is tapped from here on. A child who cannot read must not have
        // to answer a question to get the picture back.
        launchDesk(timeout: 120)
        var difference = 1.0
        let deadline = Date(timeIntervalSinceNow: 30)
        repeat {
            pause(1)
            difference = try paperPixels().difference(from: drawn)
        } while difference > 0.01 && Date() < deadline
        attach("3-after-relaunch")
        XCTAssertLessThanOrEqual(difference, 0.01, "The drawing did not come back by itself")
    }

    /// Pictures of every way the app can be shown, for a person to look at.
    func testEveryDisplayAndOrientation() throws {
        openPaper()
        if try paperPixels().inkShare < 0.02 { scribble() }

        #if HINGE
        if let hinge = XCUIDevice.shared.hinge {
            let poses: [(String, CGFloat)] = [("outer", 0), ("inner", .pi)]
            for (name, angle) in poses {
                hinge.angle = angle
                pause(5)
                app.activate()
                XCTAssertTrue(app.wait(for: .runningForeground, timeout: 60), "The app was lost on the \(name) display")
                attach("duo-\(name)")
            }
            try rotate(.landscapeLeft)
            attach("duo-inner-rotated")
            try rotate(.portrait)
            return
        }
        #endif
        // Both ways: the camera of a folded Duo goes to the bottom or to the top
        for (name, orientation) in [("landscape", UIDeviceOrientation.landscapeLeft), ("landscape-other-way", .landscapeRight)] {
            try rotate(orientation)
            let size = app.windows.firstMatch.frame.size
            attach(name)
            XCTAssertGreaterThan(size.width, size.height, "The app must turn with the device")
        }
        try rotate(.portrait)
        let size = app.windows.firstMatch.frame.size
        attach("portrait-again")
        XCTAssertGreaterThan(size.height, size.width, "The app must turn back")
        assertToolsBesideTheCamera("portrait-again", .portrait)
    }

    /// A folded Duo keeps a column free beside its camera, which is on the right
    /// when it is upright and on either side when it is turned. The tools share
    /// it with the clock, so iOS must let touches there through.
    func testToolsBesideTheClockCanBeTapped() throws {
        try XCTSkipUnless(DuoTurn.isDuo, "Only a folded Duo has this column")
        openPaper()
        // WebKit shows a button that can stay pressed as a switch
        let crayon = app.switches["Crayon"].firstMatch
        let eraser = app.switches["Eraser"].firstMatch
        XCTAssertTrue(crayon.waitForExistence(timeout: 20))
        for (name, orientation) in [("upright", UIDeviceOrientation.portrait), ("side", .landscapeLeft), ("other-side", .landscapeRight),
                                    // Turning back lost the column about every third time
                                    ("upright-2", .portrait), ("side-2", .landscapeLeft), ("upright-3", .portrait)] {
            try rotate(orientation)
            attach("tools-\(name)")
            let window = app.windows.firstMatch.frame
            XCTAssertEqual(window.width > window.height, orientation != .portrait, "\(name): the app did not turn")
            assertToolsBesideTheCamera(name, orientation)
            // Neither opens a panel, which would lie over the tools
            for tool in [eraser, crayon, eraser, crayon] {
                tool.tap()
                let isChosen = XCTNSPredicateExpectation(predicate: NSPredicate(format: "value == '1'"), object: tool)
                // Long, because a busy Duo simulator can take 5 seconds to answer once
                XCTAssertEqual(XCTWaiter().wait(for: [isChosen], timeout: 30), .completed, "\(name): tapping \(tool.label) did nothing")
            }
        }
    }

    /// Stickers stay at hand while a child adds one after another, whichever way
    /// the device is turned. Phones and a Duo have a tray, an iPad a panel.
    func testStickersStayAtHand() throws {
        openPaper()
        // By name only: WebKit gives buttons that can stay pressed, or that also
        // open a menu, a type of their own
        func control(_ label: String) -> XCUIElement {
            app.webViews.descendants(matching: .any).matching(NSPredicate(format: "label == %@", label)).firstMatch
        }
        let stickers = control("Stickers")
        XCTAssertTrue(stickers.waitForExistence(timeout: 20))
        stickers.tap()
        // Animals come first
        let originals = control("Originals")
        XCTAssertTrue(originals.waitForExistence(timeout: 20), "The stickers did not open")
        originals.tap()
        let sun = control("Smiling Sun sticker")
        let dino = control("Friendly Dino sticker")
        let undo = app.buttons["Undo"].firstMatch
        let done = app.buttons["Done with stickers"].firstMatch
        let hasTray = UIDevice.current.userInterfaceIdiom != .pad
        XCTAssertTrue(sun.waitForExistence(timeout: 20), "No stickers to pick")
        for (name, orientation) in [("upright", UIDeviceOrientation.portrait), ("side", .landscapeLeft), ("upright-again", .portrait)] {
            try rotate(orientation)
            for sticker in [sun, dino] {
                XCTAssertTrue(sticker.isHittable, "\(name): \(sticker.label) is out of reach")
                sticker.tap()
                pause(1)
            }
            attach("stickers-\(name)")
            assertToolsBesideTheCamera(name, orientation)
            XCTAssertTrue(undo.isEnabled, "\(name): tapping a sticker added nothing")
            if hasTray { XCTAssertTrue(done.isHittable, "\(name): the tray closed by itself") }
        }
        if hasTray {
            done.tap()
            XCTAssertTrue(app.buttons["Fit canvas"].firstMatch.waitForExistence(timeout: 20), "Done did not bring the desk back")
            attach("stickers-done")
        }
    }

    #if HINGE
    /// Unfolding and folding again in the middle of a sticker picture. The picture,
    /// the page of stickers and the chosen sticker must all still be there.
    func testFoldingKeepsTheStickers() throws {
        guard let hinge = XCUIDevice.shared.hinge else { throw XCTSkip("Only a Duo folds") }
        openPaper()
        func control(_ label: String) -> XCUIElement {
            app.webViews.descendants(matching: .any).matching(NSPredicate(format: "label == %@", label)).firstMatch
        }
        control("Stickers").tap()
        let page = control("Originals")
        XCTAssertTrue(page.waitForExistence(timeout: 20), "The stickers did not open")
        page.tap()
        let sticker = control("Friendly Dino sticker")
        let done = app.buttons["Done with stickers"].firstMatch
        XCTAssertTrue(sticker.waitForExistence(timeout: 20), "No stickers to pick")
        let blank = try paperPixels()
        sticker.tap()
        pause(2)
        attach("fold-1-outer")
        let before = try paperPixels()
        XCTAssertGreaterThan(blank.difference(from: before), 0.01, "Tapping a sticker added nothing")

        func assertStickersAreKept(_ name: String) {
            for (what, element) in [("page", page), ("sticker", sticker)] {
                let isChosen = XCTNSPredicateExpectation(predicate: NSPredicate(format: "value == '1'"), object: element)
                XCTAssertEqual(XCTWaiter().wait(for: [isChosen], timeout: 30), .completed, "\(name): the \(what) is not chosen any more")
                XCTAssertTrue(element.isHittable, "\(name): the \(what) is out of reach")
            }
            // Shown while a sticker on the paper is selected, but not beside a tray.
            // There the comparison below also covers the frame around the sticker.
            if !done.isHittable {
                XCTAssertTrue(control("Bigger sticker").isHittable, "\(name): the sticker on the paper is not selected any more")
            }
        }
        assertStickersAreKept("outer")
        let folded = app.windows.firstMatch.frame.size

        for round in 1...2 {
            hinge.angle = .pi
            pause(5)
            XCTAssertTrue(app.wait(for: .runningForeground, timeout: 60), "The app was lost on the inner display")
            attach("fold-2-inner-\(round)")
            XCTAssertNotEqual(app.windows.firstMatch.frame.size, folded, "The app did not move to the inner display")
            assertStickersAreKept("inner \(round)")
            XCTAssertGreaterThan(try paperPixels().inkShare, 0.005, "The picture is gone on the inner display")

            hinge.angle = 0
            pause(5)
            XCTAssertTrue(app.wait(for: .runningForeground, timeout: 60), "The app was lost on the outer display")
            attach("fold-3-outer-again-\(round)")
            XCTAssertEqual(app.windows.firstMatch.frame.size, folded, "The app did not move back to the outer display")
            assertStickersAreKept("outer again \(round)")
            XCTAssertLessThanOrEqual(try paperPixels().difference(from: before), 0.01, "The picture changed by unfolding and folding")
        }
        XCTAssertTrue(done.isHittable, "The tray closed by itself")
        done.tap()
        XCTAssertTrue(control("Bigger sticker").waitForExistence(timeout: 20), "The sticker on the paper is not selected any more")
    }
    #endif

    /// The name under the icon. Whether iOS shortens it is only in the picture.
    /// Z, because tests run by name and this one must be last: showing the home
    /// screen makes a Duo simulator draw dozens of wallpapers, and an app
    /// launched meanwhile may not start for minutes.
    func testZNameOnTheHomeScreen() throws {
        openPaper()
        if DuoTurn.isDuo {
            // Up to Xcode 27.2 the home button does nothing on a folded Duo
            // simulator. Closing the app shows the home screen for the picture.
            app.terminate()
            pause(5)
            attachScreens("home-screen")
            throw XCTSkip("Only a picture on the Duo: its simulator has no working home button")
        }
        XCUIDevice.shared.press(.home)
        let home = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        let icon = home.icons["Rainbow Attic"].firstMatch
        XCTAssertTrue(icon.waitForExistence(timeout: 20), "No icon with the app's name")
        for _ in 0..<4 where !icon.isHittable {
            home.swipeLeft()
            pause(1)
        }
        attach("home-screen")
        XCTAssertTrue(icon.isHittable, "The icon is not on the home screen")
    }

    // MARK: - Steps

    /// A cold simulator can show the cream launch background for a while
    /// after the web view exists. Fit is on the desk with or without artwork.
    private func launchDesk(timeout: TimeInterval) {
        app.launch()
        guard app.buttons["Fit canvas"].firstMatch.waitForExistence(timeout: timeout) else {
            attachScreens("desk-not-ready")
            XCTFail("The canvas controls never appeared")
            return
        }
        waitForLitScreen()
    }

    private func openPaper() {
        // The first launch on a new simulator can take minutes
        launchDesk(timeout: 300)
        // Empty paper offers three cards that lie where scribble() draws. They
        // are not there when an earlier test has left a drawing.
        let freeDraw = app.buttons.matching(NSPredicate(format: "label CONTAINS 'Free draw'")).firstMatch
        if freeDraw.waitForExistence(timeout: 20) {
            attach("0-first-launch")
            freeDraw.tap()
        }
        pause(4)    // the cards fade and a greeting may cover the paper
    }

    /// Real touches, through the system, on the middle of the paper.
    private func scribble() {
        let web = app.webViews.firstMatch
        let points: [(CGFloat, CGFloat)] = [(0.3, 0.38), (0.7, 0.42), (0.3, 0.48), (0.7, 0.53), (0.35, 0.58)]
        for (from, to) in zip(points, points.dropFirst()) {
            web.coordinate(withNormalizedOffset: CGVector(dx: from.0, dy: from.1))
                .press(forDuration: 0.05, thenDragTo: web.coordinate(withNormalizedOffset: CGVector(dx: to.0, dy: to.1)))
        }
        pause(1)
    }

    private func turn(_ orientation: UIDeviceOrientation) throws {
        XCUIDevice.shared.orientation = orientation
        if DuoTurn.isDuo { try DuoTurn.turn(to: orientation) }
    }

    private func rotate(_ orientation: UIDeviceOrientation) throws {
        try turn(orientation)
        pause(DuoTurn.isDuo ? 5 : 3)
    }

    /// Only a folded Duo has a column beside its camera for the tools.
    private func assertToolsBesideTheCamera(_ name: String, _ orientation: UIDeviceOrientation) {
        guard DuoTurn.isDuo else { return }
        let tool = app.switches["Crayon"].firstMatch.frame
        if orientation == .landscapeLeft {
            XCTAssertLessThan(tool.maxX, 90, "\(name): the tools are not in the column")
        } else {
            XCTAssertGreaterThan(tool.minX, app.windows.firstMatch.frame.width - 90, "\(name): the tools are not in the column")
        }
    }

    private func pause(_ seconds: TimeInterval) {
        RunLoop.current.run(until: Date(timeIntervalSinceNow: seconds))
    }

    // MARK: - Pictures

    /// A new iPhone Duo simulator can give black pictures for a few minutes.
    private func waitForLitScreen() {
        let deadline = Date(timeIntervalSinceNow: 300)
        while Date() < deadline {
            if let pixels = try? paperPixels(), pixels.brightness > 0.2 { return }
            pause(5)
        }
        XCTFail("The screen stayed black")
    }

    /// One picture for each display that is on, and where iOS says its clock and
    /// camera are. The app must be running.
    private func attach(_ name: String) {
        let areas = XCTAttachment(string: "\(app.windows.firstMatch.frame.size) \(app.webViews.firstMatch.identifier)")
        areas.name = "\(name)-areas"
        areas.lifetime = .keepAlways
        add(areas)
        attachScreens(name)
    }

    private func attachScreens(_ name: String) {
        #if HINGE
        // Xcode 27.3 also lists the display of a Duo that is off, and a picture of
        // that one fails the test. Whatever is in front is on the other one.
        let home = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        let attachment = XCTAttachment(screenshot: (app.state == .runningForeground ? app : home).screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
        #else
        let screens = XCUIScreen.screens
        for (index, screen) in screens.enumerated() {
            let attachment = XCTAttachment(screenshot: screen.screenshot())
            attachment.name = screens.count > 1 ? "\(name)-display\(index + 1)" : name
            attachment.lifetime = .keepAlways
            add(attachment)
        }
        #endif
    }

    /// The part of the web view that is paper on every device.
    private func paperPixels() throws -> Pixels {
        let image = try XCTUnwrap(app.webViews.firstMatch.screenshot().image.cgImage)
        let size = CGSize(width: image.width, height: image.height)
        let area = CGRect(x: size.width * 0.25, y: size.height * 0.35, width: size.width * 0.5, height: size.height * 0.26)
        return Pixels(try XCTUnwrap(image.cropping(to: area.integral)))
    }
}

/// A small copy of a picture, so that one moved pixel does not count as a change.
private struct Pixels {
    private static let side = 64
    private var bytes = [UInt8](repeating: 0, count: side * side * 4)

    init(_ image: CGImage) {
        let side = Self.side
        bytes.withUnsafeMutableBytes { buffer in
            let context = CGContext(
                data: buffer.baseAddress, width: side, height: side, bitsPerComponent: 8, bytesPerRow: side * 4,
                space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
            )
            context?.interpolationQuality = .medium
            context?.draw(image, in: CGRect(x: 0, y: 0, width: side, height: side))
        }
    }

    /// The share of the picture that changed colour visibly, from 0 to 1.
    func difference(from other: Pixels) -> Double {
        share { pixel in (0..<3).contains { abs(Int(bytes[pixel + $0]) - Int(other.bytes[pixel + $0])) > 24 } }
    }

    /// The share of the picture that is clearly coloured rather than paper.
    var inkShare: Double {
        share { pixel in
            let channels = bytes[pixel..<(pixel + 3)]
            return channels.max()! - channels.min()! > 40
        }
    }

    var brightness: Double {
        // Opaque black has full alpha. Only the colour channels measure light.
        let total = stride(from: 0, to: bytes.count, by: 4).reduce(0) { sum, i in
            sum + Int(bytes[i]) + Int(bytes[i + 1]) + Int(bytes[i + 2])
        }
        return Double(total) / Double(Self.side * Self.side * 3 * 255)
    }

    private func share(where matches: (Int) -> Bool) -> Double {
        let hits = stride(from: 0, to: bytes.count, by: 4).filter(matches).count
        return Double(hits) / Double(Self.side * Self.side)
    }
}
