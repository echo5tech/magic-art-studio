import SwiftUI
import Capacitor

@main
struct CapacitorApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var appDelegate

    var body: some Scene {
        WindowGroup {
            CapacitorView()
                // Only the container: the web view must still make room for the
                // keyboard, or it covers the text tool
                .ignoresSafeArea(.container)
                // A stroke that starts at an edge should draw, not swipe the
                // app away; the system still wins on a second swipe
                .defersSystemGestures(on: .all)
                .onOpenURL { url in
                    SceneDelegateProxy.shared.handle(openURL: url)
                }
                .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { activity in
                    SceneDelegateProxy.shared.handle(userActivity: activity)
                }
        }
    }
}
