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
    }
}

/// Selected text would offer Look Up, Search Web and Share. They lead out of the
/// app without the grown-ups check, so the menu keeps only editing.
final class ArtWebView: WKWebView {
    override func buildMenu(with builder: any UIMenuBuilder) {
        super.buildMenu(with: builder)
        builder.remove(menu: .lookup)
        builder.remove(menu: .share)
    }
}
