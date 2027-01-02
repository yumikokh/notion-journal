import CoreImage
import CoreImage.CIFilterBuiltins
import ExpoModulesCore
import UIKit

/// Brightens a photo and changes its colors, which `expo-image-manipulator`
/// cannot. Photos go in and out as shared references, so a preview never
/// has to be written to a file and read back.
public final class PhotoLookModule: Module {
  public func definition() -> ModuleDefinition {
    Name("PhotoLook")

    AsyncFunction("apply") { (photo: SharedRef<UIImage>, look: PhotoLook) throws -> PhotoRef in
      PhotoRef(try Darkroom.develop(photo.ref, look))
    }
  }
}

/// What each value means is written in `src/lib/photo-look.ts`.
struct PhotoLook: Record {
  @Field var light: Double = 0
  @Field var contrast: Double = 1
  @Field var saturation: Double = 1
  @Field var warmth: Double = 0
  @Field var fade: Double = 0
}

final class PhotoRef: SharedRef<UIImage> {
  /// What `expo-image` and `expo-image-manipulator` tell a photo by.
  override var nativeRefType: String { "image" }

  override func getAdditionalMemoryPressure() -> Int {
    guard let image = ref.cgImage else { return 0 }
    return image.bytesPerRow * image.height
  }
}

private final class UnreadablePhotoException: Exception, @unchecked Sendable {
  override var reason: String { "The photo could not be read or drawn" }
}

private enum Darkroom {
  /// Worked on as the eye sees it, not in linear light: there, contrast would
  /// darken a photo and a warmer tone would shift the shadows the most.
  /// P3 holds all that an iPhone takes.
  static let colors = CGColorSpace(name: CGColorSpace.displayP3)!
  static let context = CIContext(options: [.workingColorSpace: colors])

  static func develop(_ photo: UIImage, _ look: PhotoLook) throws -> UIImage {
    guard let original = photo.cgImage else { throw UnreadablePhotoException() }
    let upright = CIImage(cgImage: original)
      .oriented(CGImagePropertyOrientation(photo.imageOrientation))

    let color = CIFilter.colorControls()
    color.inputImage = upright
    color.saturation = Float(look.saturation)
    color.contrast = Float(look.contrast)

    // A curve instead of an addition: black and white stay where they are,
    // so a bright sky does not burn out.
    let light = CIFilter.gammaAdjust()
    light.inputImage = color.outputImage
    light.power = Float(pow(2, -look.light))

    let tone = CIFilter.colorMatrix()
    tone.inputImage = light.outputImage
    let range = 1 - look.fade
    tone.rVector = CIVector(x: range * (1 + look.warmth), y: 0, z: 0, w: 0)
    tone.gVector = CIVector(x: 0, y: range, z: 0, w: 0)
    tone.bVector = CIVector(x: 0, y: 0, z: range * (1 - look.warmth), w: 0)
    tone.biasVector = CIVector(x: look.fade, y: look.fade, z: look.fade, w: 0)

    let isWide = original.colorSpace?.isWideGamutRGB ?? false
    guard
      let output = tone.outputImage,
      let image = context.createCGImage(
        output,
        from: upright.extent,
        format: .RGBA8,
        colorSpace: isWide ? colors : CGColorSpace(name: CGColorSpace.sRGB)!
      )
    else { throw UnreadablePhotoException() }
    return UIImage(cgImage: image)
  }
}

private extension CGImagePropertyOrientation {
  init(_ orientation: UIImage.Orientation) {
    switch orientation {
    case .up: self = .up
    case .upMirrored: self = .upMirrored
    case .down: self = .down
    case .downMirrored: self = .downMirrored
    case .left: self = .left
    case .leftMirrored: self = .leftMirrored
    case .right: self = .right
    case .rightMirrored: self = .rightMirrored
    @unknown default: self = .up
    }
  }
}
