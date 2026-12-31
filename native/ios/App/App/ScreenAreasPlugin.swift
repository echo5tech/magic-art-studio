import Capacitor
import UIKit

/// Tells the page which parts of the screen iOS covers: the clock, the camera
/// and what grows out of it. CSS safe areas say only how wide such an edge is,
/// and on an iPhone Duo most of that edge is free for an app's tools.
///
/// JavaScript: `taken()` gives `{ areas: [{ x, y, width, height }] }` in points of
/// the web view, which are CSS pixels. The window gets `takenareaschange` when
/// they change.
@objc(ScreenAreasPlugin)
final class ScreenAreasPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "ScreenAreasPlugin"
    let jsName = "ScreenAreas"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "taken", returnType: CAPPluginReturnPromise)
    ]

    override func load() {
        (bridge?.webView as? ArtWebView)?.onTakenAreasChange = { [weak self] in
            self?.bridge?.triggerWindowJSEvent(eventName: "takenareaschange")
        }
    }

    @objc func taken(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [self] in
            let areas = (bridge?.webView as? ArtWebView)?.tellTakenAreas() ?? []
            call.resolve(["areas": areas.map { area in
                ["x": area.minX, "y": area.minY, "width": area.width, "height": area.height].mapValues(Double.init)
            }])
        }
    }
}
