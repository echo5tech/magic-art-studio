import SwiftUI
import Capacitor
import WebKit

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        ArtBridgeViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

final class ArtBridgeViewController: CAPBridgeViewController {
    override func webView(with frame: CGRect, configuration: WKWebViewConfiguration) -> WKWebView {
        configuration.writingToolsBehavior = .none
        return ArtWebView(frame: frame, configuration: configuration)
    }

    /// Adds the plugins that live in this app rather than in a package.
    /// `cap sync` only registers packages, so they are added by hand here.
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(PhotoPickerPlugin())
        bridge?.registerPluginInstance(ScreenAreasPlugin())
    }

    /// During a turn iOS can still give the areas of the way the device was held
    /// before, and CSS its edges. So the page always reads both again when it is
    /// done, or it could keep a passing answer and lose the tools beside the camera.
    override func viewWillTransition(to size: CGSize, with coordinator: any UIViewControllerTransitionCoordinator) {
        super.viewWillTransition(to: size, with: coordinator)
        coordinator.animate(alongsideTransition: nil) { [weak self] _ in
            (self?.webView as? ArtWebView)?.onTakenAreasChange?()
        }
    }
}

/// Selected text would offer Look Up, Search Web and Share. They lead out of the
/// app without the grown-ups check, so the menu keeps only editing.
final class ArtWebView: WKWebView {
    var onTakenAreasChange: (() -> Void)?
    private var lastTakenAreas: [CGRect] = []

    /// Camera, Dynamic Island and status bar, in the web view's own coordinates.
    func takenAreas() -> [CGRect] {
        var areas: [CGRect] = []
        if #available(iOS 27.1, *) {
            areas = reservedRegions(kind: .occlusion).map(\.frame)
        }
        if let clock = window?.windowScene?.statusBarManager?.statusBarFrame, !clock.isEmpty {
            areas.append(convert(clock, from: nil))
        }
        return areas.filter { !$0.isNull && !$0.isInfinite }
    }

    // UIKit runs updateConstraints() again when the regions read in it change
    override class var requiresConstraintBasedLayout: Bool { true }

    override func updateConstraints() {
        noteTakenAreas()
        super.updateConstraints()
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        noteTakenAreas()
    }

    func noteTakenAreas() {
        let areas = takenAreas()
        guard areas != lastTakenAreas else { return }
        remember(areas)
        onTakenAreasChange?()
    }

    /// The answer to the page. It is remembered too: asked during a turn, it can be
    /// one that lasts only a moment, and the next reading must count as a change.
    func tellTakenAreas() -> [CGRect] {
        let areas = takenAreas()
        remember(areas)
        return areas
    }

    private func remember(_ areas: [CGRect]) {
        lastTakenAreas = areas
        #if DEBUG
        accessibilityIdentifier = "taken " + areas.map { "\($0)" }.joined(separator: " ")   // for the UI tests
        #endif
    }

    override func buildMenu(with builder: any UIMenuBuilder) {
        super.buildMenu(with: builder)
        builder.remove(menu: .lookup)
        builder.remove(menu: .share)
    }
}
