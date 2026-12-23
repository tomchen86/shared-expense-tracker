import CoreImage
import ImageIO
import PDFKit
import UniformTypeIdentifiers
import Vision

/// Why a step failed. It never says what the system said, which can quote the receipt or the name
/// of its file (LEDGER-552.2).
enum ReceiptError: Error {
  case cannotOpen, noSuchPage, notRecognized
}

/// A page as it is held while its text is read.
struct ReceiptPage {
  let picture: CGImage
  /// How the picture has to be turned to stand as it is shown: a photo's own mark.
  var mark = CGImagePropertyOrientation.up
  /// The text a PDF's page holds itself.
  var ownText: [[String: Any]] = []

  /// The page's size as it is shown.
  var size: CGSize {
    mark.liesOnItsSide
      ? CGSize(width: picture.height, height: picture.width)
      : CGSize(width: picture.width, height: picture.height)
  }

  /// The text in a part of the page once it has been given a number of quarter turns to the right.
  /// Vision counts the part and the corners on the picture so turned, the corners within the part.
  func recognize(in part: CGRect, turns: Int, languages: [String]) throws -> [[String: Any]] {
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.usesLanguageCorrection = true
    request.recognitionLanguages = languages
    // Vision refuses a part that a rounding error puts outside the page.
    request.regionOfInterest = part.intersection(CGRect(x: 0, y: 0, width: 1, height: 1))
    let orientation = (0..<turns).reduce(mark) { turned, _ in turned.turnedRight }
    do {
      try VNImageRequestHandler(cgImage: picture, orientation: orientation).perform([request])
    } catch {
      throw ReceiptError.notRecognized
    }
    guard let found = request.results else { throw ReceiptError.notRecognized }
    return found.compactMap { line in
      line.topCandidates(1).first.map {
        scannedLine($0.string, line.topLeft, line.topRight, line.bottomRight, line.bottomLeft)
      }
    }
  }

  /// What is in each QR code in a part of the page. Core Image finds them whichever way they are
  /// turned, and counts from the bottom left too.
  func codes(in part: CGRect) throws -> [Data] {
    let place = CGRect(
      x: part.minX * size.width, y: part.minY * size.height,
      width: part.width * size.width, height: part.height * size.height)
    guard
      let detector = CIDetector(
        ofType: CIDetectorTypeQRCode, context: nil,
        options: [CIDetectorAccuracy: CIDetectorAccuracyHigh])
    else { throw ReceiptError.notRecognized }
    return try detector.features(in: CIImage(cgImage: picture).oriented(mark).cropped(to: place)).map {
      guard let bytes = try? ($0 as? CIQRCodeFeature)?.symbolDescriptor?.bytes() else {
        throw ReceiptError.notRecognized
      }
      return bytes
    }
  }
}

extension CGImagePropertyOrientation {
  var liesOnItsSide: Bool {
    switch self {
    case .left, .leftMirrored, .right, .rightMirrored: return true
    default: return false
    }
  }

  /// The mark of the same picture once it is shown a quarter turn further to the right.
  var turnedRight: CGImagePropertyOrientation {
    switch self {
    case .up: return .right
    case .right: return .down
    case .down: return .left
    case .left: return .up
    case .upMirrored: return .rightMirrored
    case .rightMirrored: return .downMirrored
    case .downMirrored: return .leftMirrored
    case .leftMirrored: return .upMirrored
    }
  }
}

/// A line as `ScannedLine` in receipt-scanner.ts has it. The numbers are typed: a bare 0 in a
/// dictionary of any values would be an Int.
private func scannedLine(
  _ text: String, _ topLeft: CGPoint, _ topRight: CGPoint, _ bottomRight: CGPoint, _ bottomLeft: CGPoint
) -> [String: Any] {
  func corner(_ point: CGPoint) -> [String: Double] { ["x": Double(point.x), "y": Double(point.y)] }
  return [
    "text": text,
    "topLeft": corner(topLeft),
    "topRight": corner(topRight),
    "bottomRight": corner(bottomRight),
    "bottomLeft": corner(bottomLeft),
  ]
}

/// The picture in a photo or a file: the one that the file names as its main one (LEDGER-548.2).
/// Nil when it cannot be opened: it is no picture, it is damaged, or it is a TIFF of several pages.
func mainPicture(of file: Data) -> ReceiptPage? {
  guard
    let source = CGImageSourceCreateWithData(file as CFData, nil),
    let type = (CGImageSourceGetType(source) as String?).flatMap({ UTType($0) }),
    // ImageIO opens a PDF too, without its password or its text.
    type != .pdf,
    type != .tiff || CGImageSourceGetCount(source) == 1,
    !isCutShort(file, type)
  else { return nil }
  let main = CGImageSourceGetPrimaryImageIndex(source)
  guard
    // Decoded once, here, and not again for each part.
    let image = CGImageSourceCreateImageAtIndex(
      source, main, [kCGImageSourceShouldCache: false] as CFDictionary),
    // Nil when the system's decoder fails, which the image itself does not say.
    let pixels = image.dataProvider?.data,
    let provider = CGDataProvider(data: pixels),
    let space = image.colorSpace,
    let picture = CGImage(
      width: image.width, height: image.height, bitsPerComponent: image.bitsPerComponent,
      bitsPerPixel: image.bitsPerPixel, bytesPerRow: image.bytesPerRow, space: space,
      bitmapInfo: image.bitmapInfo, provider: provider, decode: image.decode,
      shouldInterpolate: false, intent: image.renderingIntent)
  else { return nil }
  let properties = CGImageSourceCopyPropertiesAtIndex(source, main, nil) as? [CFString: Any]
  let mark = (properties?[kCGImagePropertyOrientation] as? UInt32)
    .flatMap(CGImagePropertyOrientation.init(rawValue:))
  // Vision sees nothing of black print on a clear ground.
  guard let shown = picture.isOpaque ? picture : onWhite(picture.width, picture.height, draw: { context in
    context.draw(picture, in: CGRect(x: 0, y: 0, width: picture.width, height: picture.height))
  }) else { return nil }
  return ReceiptPage(picture: shown, mark: mark ?? .up)
}

extension CGImage {
  fileprivate var isOpaque: Bool {
    switch alphaInfo {
    case .none, .noneSkipFirst, .noneSkipLast: return true
    default: return false
    }
  }
}

private func onWhite(_ width: Int, _ height: Int, draw: (CGContext) -> Void) -> CGImage? {
  guard
    let context = CGContext(
      data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
      space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
  else { return nil }
  context.setFillColor(red: 1, green: 1, blue: 1, alpha: 1)
  context.fill(CGRect(x: 0, y: 0, width: width, height: height))
  draw(context)
  return context.makeImage()
}

/// Whether the end of a JPEG or a PNG is missing. ImageIO opens such a file without a word and
/// fills the rest of the picture with one color, so half a receipt would look like a whole one.
private func isCutShort(_ file: Data, _ type: UTType) -> Bool {
  switch type {
  case .png:
    // With the length that it always has, 0: a comment in the picture can hold the word too.
    return file.range(of: Data([0, 0, 0, 0]) + Data("IEND".utf8), options: .backwards) == nil
  case .jpeg:
    // Past what stands before the picture itself, where a small copy of it has an end of its own.
    var at = file.startIndex + 2
    while at + 4 <= file.endIndex, file[at] == 0xFF, file[at + 1] != 0xDA {
      at += file[at + 1] == 0xFF ? 1 : 2 + Int(file[at + 2]) << 8 + Int(file[at + 3])
    }
    return at >= file.endIndex || file[at...].range(of: Data([0xFF, 0xD9])) == nil
  default:
    return false
  }
}

/// A page of a PDF as it is shown, turned and cut to its crop box, with the text it holds itself.
func openedPage(of document: PDFDocument, at number: Int) -> ReceiptPage? {
  guard let page = document.page(at: number) else { return nil }
  let box = page.bounds(for: .cropBox)
  // From the page as it was written, where PDFKit says the text stands, to the page as it is shown.
  let shown = page.transform(for: .cropBox)
  let size = box.applying(shown).size
  guard size.width > 0, size.height > 0 else { return nil }
  // As sharp as print, and no larger than a photo: some apps make a point of every pixel.
  let scale = min(300 / 72, (12_000_000 / (size.width * size.height)).squareRoot())
  let (width, height) = (Int((size.width * scale).rounded()), Int((size.height * scale).rounded()))
  let picture = onWhite(width, height) { context in
    context.scaleBy(x: CGFloat(width) / size.width, y: CGFloat(height) / size.height)
    page.draw(with: .cropBox, to: context)
  }
  guard let picture else { return nil }
  let ownText = (page.selection(for: box)?.selectionsByLine() ?? []).map { line in
    let place = line.bounds(for: page).applying(shown)
    let (left, right) = (place.minX / size.width, place.maxX / size.width)
    let (bottom, top) = (place.minY / size.height, place.maxY / size.height)
    return scannedLine(
      (line.string ?? "").trimmingCharacters(in: .whitespacesAndNewlines),
      CGPoint(x: left, y: top), CGPoint(x: right, y: top),
      CGPoint(x: right, y: bottom), CGPoint(x: left, y: bottom))
  }
  return ReceiptPage(picture: picture, ownText: ownText)
}
