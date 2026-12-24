import Capacitor
import ImageIO
import PhotosUI
import UniformTypeIdentifiers

/// Lets a grown-up choose one picture from the photo library.
///
/// The system picker runs outside the app: it needs no permission, and the app
/// sees only the chosen picture. It never offers the camera, unlike the web
/// file input, and unlike @capacitor/camera it brings no camera code into the
/// app and asks for no access to the whole library.
///
/// JavaScript: `pick()` gives `{ cancelled: true }` or `{ data, mimeType }`,
/// with `data` in base64.
@objc(PhotoPickerPlugin)
final class PhotoPickerPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "PhotoPickerPlugin"
    let jsName = "PhotoPicker"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "pick", returnType: CAPPluginReturnPromise)
    ]

    /// Longer than the paper on any iPad, and small enough to cross the bridge
    private static let maxPixels = 3072

    /// Main thread only. Cleared as soon as the picker is answered.
    private var pending: CAPPluginCall?

    @objc func pick(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [self] in
            guard pending == nil else {
                call.reject("The photo picker is already open")
                return
            }
            guard let presenter = bridge?.viewController, presenter.presentedViewController == nil else {
                call.reject("The photo picker cannot open now")
                return
            }
            var configuration = PHPickerConfiguration()
            configuration.filter = .images
            configuration.selectionLimit = 1
            let picker = PHPickerViewController(configuration: configuration)
            picker.delegate = self
            picker.presentationController?.delegate = self
            pending = call
            presenter.present(picker, animated: true)
        }
    }

    /// Scales down and re-encodes. This also drops the photo's metadata, such
    /// as where it was taken.
    private static func encode(_ url: URL) -> (data: Data, type: UTType)? {
        guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
              let image = CGImageSourceCreateThumbnailAtIndex(source, 0, [
                kCGImageSourceCreateThumbnailFromImageAlways: true,
                kCGImageSourceCreateThumbnailWithTransform: true,
                kCGImageSourceThumbnailMaxPixelSize: maxPixels
              ] as CFDictionary)
        else { return nil }
        let opaque: [CGImageAlphaInfo] = [.none, .noneSkipFirst, .noneSkipLast]
        let type: UTType = opaque.contains(image.alphaInfo) ? .jpeg : .png
        let data = NSMutableData()
        guard let destination = CGImageDestinationCreateWithData(data, type.identifier as CFString, 1, nil) else { return nil }
        CGImageDestinationAddImage(destination, image, [kCGImageDestinationLossyCompressionQuality: 0.9] as CFDictionary)
        return CGImageDestinationFinalize(destination) ? (data as Data, type) : nil
    }
}

extension PhotoPickerPlugin: PHPickerViewControllerDelegate {
    func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
        picker.dismiss(animated: true)
        guard let call = pending else { return }
        pending = nil
        guard let provider = results.first?.itemProvider else {
            call.resolve(["cancelled": true])
            return
        }
        provider.loadFileRepresentation(forTypeIdentifier: UTType.image.identifier) { url, error in
            // The file is deleted when this closure returns
            guard let url, let photo = Self.encode(url) else {
                call.reject("The photo could not be read", nil, error)
                return
            }
            call.resolve([
                "data": photo.data.base64EncodedString(),
                "mimeType": photo.type.preferredMIMEType ?? "image/jpeg"
            ])
        }
    }
}

extension PhotoPickerPlugin: UIAdaptivePresentationControllerDelegate {
    /// Swiped away without an answer from the picker
    func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {
        pending?.resolve(["cancelled": true])
        pending = nil
    }
}
