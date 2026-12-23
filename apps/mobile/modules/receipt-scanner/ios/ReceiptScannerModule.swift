import AVFoundation
import ExpoModulesCore
import PDFKit
import PhotosUI
import VisionKit

/// What iOS offers for scanning a receipt, a step at a time (ADR-0084). What each step gives is in
/// apps/mobile/src/ledger/receipt-scanner.ts, and every rule about a scan in scan-receipt.ts there.
/// All that is decided here is which photo or file cannot be opened, and which of several pictures
/// in one is the page (LEDGER-548.3).
public class ReceiptScannerModule: Module {
  /// What the user chose last. Read and written on the main thread.
  private var receipt: Receipt?

  public func definition() -> ModuleDefinition {
    Name("ReceiptScanner")

    // Asks the user only when nobody has decided yet.
    AsyncFunction("askForCamera") { () async -> Bool in
      await AVCaptureDevice.requestAccess(for: .video)
    }

    AsyncFunction("choose") { (source: ReceiptSource, limit: Int, promise: Promise) in
      guard let presenter = self.appContext?.utilities?.currentViewController() else {
        throw ReceiptError.cannotOpen
      }
      let picking = Picking { chosen in
        do {
          self.receipt = try chosen.get() ?? self.receipt
          promise.resolve(try chosen.get()?.pageCount)
        } catch {
          promise.reject(error)
        }
      }
      picking.present(source, limit: limit, over: presenter)
    }.runOnQueue(.main)

    AsyncFunction("open") { (number: Int) async throws -> [String: Any] in
      let page = try await self.chosen().open(number)
      return [
        "width": Double(page.size.width), "height": Double(page.size.height), "ownText": page.ownText,
      ]
    }

    AsyncFunction("recognize") {
      (number: Int, part: PagePart, turns: Int, languages: [String]) async throws -> [[String: Any]] in
      try await self.chosen().recognize(number, in: part.place, turns: turns, languages: languages)
    }

    AsyncFunction("findCodes") { (number: Int, part: PagePart) async throws -> [Data] in
      try await self.chosen().codes(number, in: part.place)
    }

    // Each character by itself, as Windows has it, which knows some more than Apple's Big5 does, `碁` and
    // `粧` among them. Hong Kong's has kana too, but reads some signs otherwise, `·` among them. Behind some
    // characters Apple puts a private one, U+F870 to U+F87F, that only says which of two pairs of bytes it was.
    Function("textOfBig5") { (bytes: Data) -> String? in
      var text = ""
      var rest = bytes
      while let first = rest.first {
        let character = rest.prefix(first < 0x80 ? 1 : 2)
        let read = [CFStringEncodings.dosChineseTrad, .big5_HKSCS_1999].lazy.compactMap { known in
          let encoding = CFStringConvertEncodingToNSStringEncoding(CFStringEncoding(known.rawValue))
          return String(data: character, encoding: .init(rawValue: encoding))
        }.first
        guard let read else { return nil }
        text.unicodeScalars += read.unicodeScalars.filter { !(0xF870...0xF87F).contains($0.value) }
        rest = rest.dropFirst(character.count)
      }
      return text
    }

    AsyncFunction("giveBack") { () throws in
      MainActor.assumeIsolated { self.receipt?.giveBack() }
      self.receipt = nil
      try ChosenFile.removeAll()
    }.runOnQueue(.main)
  }

  private func chosen() async throws -> Receipt {
    guard let receipt = await MainActor.run(body: { self.receipt }) else { throw ReceiptError.noSuchPage }
    return receipt
  }
}

private enum ReceiptSource: String, Enumerable {
  case camera, photos, files
}

private struct PagePart: Record {
  @Field var x = 0.0
  @Field var y = 0.0
  @Field var width = 0.0
  @Field var height = 0.0

  var place: CGRect { CGRect(x: x, y: y, width: width, height: height) }
}

/// One page at a time, off the main thread and off the queue that Expo's modules share.
private let reading = DispatchQueue(
  label: "receipt-scanner.reading", qos: .userInitiated, autoreleaseFrequency: .workItem)
/// A chosen file is opened here, so that its picker does not wait for the text of an earlier
/// receipt: the first recognition after an install can take a minute.
private let choosing = DispatchQueue(
  label: "receipt-scanner.choosing", qos: .userInitiated, autoreleaseFrequency: .workItem)

private func whileReading<Value>(_ work: @escaping () throws -> Value) async throws -> Value {
  try await withCheckedThrowingContinuation { done in
    reading.async { done.resume(with: Result(catching: work)) }
  }
}

/// What the user chose, and the page of it that was opened last.
@MainActor
private final class Receipt {
  enum Source {
    case scan(VNDocumentCameraScan)
    case photos([NSItemProvider])
    case pdf(PDFDocument)
    case picture(ReceiptPage)
  }

  /// Never changes, and only one step at a time uses it.
  nonisolated(unsafe) private let source: Source
  /// Only one, because an open photo takes up to 200 MB.
  private var opened: (number: Int, page: ReceiptPage)?
  private var isGivenBack = false

  nonisolated init(_ source: Source) {
    self.source = source
  }

  nonisolated var pageCount: Int {
    switch source {
    case .scan(let scan): return scan.pageCount
    case .photos(let photos): return photos.count
    case .pdf(let document): return document.pageCount
    case .picture: return 1
    }
  }

  func open(_ number: Int) async throws -> ReceiptPage {
    guard (0..<pageCount).contains(number) else { throw ReceiptError.noSuchPage }
    if let opened, opened.number == number { return opened.page }
    // Before the next one is loaded: a photo that is still in iCloud can take long.
    opened = nil
    let load: () -> ReceiptPage?
    switch source {
    case .scan(let scan): load = { ReceiptPage(scan.imageOfPage(at: number)) }
    case .photos(let photos):
      let photo = try await data(of: photos[number])
      load = { mainPicture(of: photo) }
    case .pdf(let document): load = { openedPage(of: document, at: number) }
    case .picture(let page): load = { page }
    }
    guard !isGivenBack else { throw ReceiptError.noSuchPage }
    let page = try await whileReading {
      guard let page = load() else { throw ReceiptError.cannotOpen }
      return page
    }
    guard !isGivenBack else { throw ReceiptError.noSuchPage }
    opened = (number, page)
    return page
  }

  func recognize(
    _ number: Int, in part: CGRect, turns: Int, languages: [String]
  ) async throws -> [[String: Any]] {
    guard let opened, opened.number == number else { throw ReceiptError.noSuchPage }
    return try await whileReading {
      try opened.page.recognize(in: part, turns: turns, languages: languages)
    }
  }

  func codes(_ number: Int, in part: CGRect) async throws -> [Data] {
    guard let opened, opened.number == number else { throw ReceiptError.noSuchPage }
    return try await whileReading { try opened.page.codes(in: part) }
  }

  /// Lets go of the page, and neither opens nor keeps another. Only a step that is at work ends
  /// with the page it has.
  func giveBack() {
    isGivenBack = true
    opened = nil
  }
}

/// A photo's own file, in memory: nothing of it is written to the phone.
private func data(of photo: NSItemProvider) async throws -> Data {
  try await withCheckedThrowingContinuation { done in
    _ = photo.loadDataRepresentation(forTypeIdentifier: UTType.image.identifier) { data, _ in
      done.resume(with: data.map { .success($0) } ?? .failure(ReceiptError.cannotOpen))
    }
  }
}

extension ReceiptPage {
  /// A page that the document camera scanned.
  fileprivate init?(_ scanned: UIImage) {
    guard let picture = scanned.cgImage else { return nil }
    self.init(picture: picture, mark: CGImagePropertyOrientation(scanned.imageOrientation))
  }
}

extension CGImagePropertyOrientation {
  fileprivate init(_ orientation: UIImage.Orientation) {
    switch orientation {
    case .down: self = .down
    case .left: self = .left
    case .right: self = .right
    case .upMirrored: self = .upMirrored
    case .downMirrored: self = .downMirrored
    case .leftMirrored: self = .leftMirrored
    case .rightMirrored: self = .rightMirrored
    default: self = .up
    }
  }
}

/// The copy of a file that the system's file picker gave the app, never the user's own file.
private enum ChosenFile {
  /// Holds these copies and nothing else, so that one which the app left behind when it was ended
  /// is found again.
  private static let folder = FileManager.default.temporaryDirectory
    .appendingPathComponent("ReceiptScanner", isDirectory: true)

  /// Moves the picker's copy to `folder`, under a name that says nothing. A copy that cannot be
  /// moved is deleted: nobody would look for it where the system put it.
  static func keep(_ copy: URL) throws -> URL {
    let kept = folder.appendingPathComponent(UUID().uuidString)
    do {
      try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
      try FileManager.default.moveItem(at: copy, to: kept)
    } catch {
      try? FileManager.default.removeItem(at: copy)
      throw error
    }
    return kept
  }

  static func removeAll() throws {
    guard FileManager.default.fileExists(atPath: folder.path) else { return }
    try FileManager.default.removeItem(at: folder)
  }

  /// A PDF or a picture; nil when it is neither, or cannot be opened.
  static func open(_ file: URL) -> Receipt? {
    if let document = PDFDocument(url: file) {
      // Locked, it still has its pages, and would even draw them, empty.
      return document.isLocked || document.pageCount == 0 ? nil : Receipt(.pdf(document))
    }
    return (try? Data(contentsOf: file)).flatMap(mainPicture).map { Receipt(.picture($0)) }
  }
}

/// Shows one of the system's pickers and answers for it exactly once, when it has closed: a picker
/// that never answered would stand in the way of every later scan (LEDGER-551.1). The picker alone
/// holds this object, so when it goes in a way that nobody reports, the answer is that nothing was
/// chosen.
private final class Picking: NSObject, UIAdaptivePresentationControllerDelegate,
  VNDocumentCameraViewControllerDelegate, PHPickerViewControllerDelegate, UIDocumentPickerDelegate
{
  typealias Chosen = Result<Receipt?, Error>
  /// What to answer when the picker goes now: that it could not open, until it does.
  private var chosen = Chosen.failure(ReceiptError.cannotOpen)
  private var answer: ((Chosen) -> Void)?
  private static var held = 0

  init(answer: @escaping (Chosen) -> Void) {
    self.answer = answer
  }

  deinit {
    finish()
  }

  private func finish() {
    let answer = answer
    self.answer = nil
    answer?(chosen)
  }

  private func close(_ picker: UIViewController, _ chosen: Chosen) {
    self.chosen = chosen
    picker.dismiss(animated: true) { self.finish() }
  }

  /// Nil on a phone without a document camera.
  private func picker(for source: ReceiptSource, limit: Int) -> UIViewController? {
    switch source {
    case .camera:
      guard VNDocumentCameraViewController.isSupported else { return nil }
      let camera = VNDocumentCameraViewController()
      camera.delegate = self
      return camera
    case .photos:
      var configuration = PHPickerConfiguration()
      configuration.filter = .images
      configuration.selectionLimit = limit
      configuration.selection = .ordered
      // The photo as it is, not a copy converted for the app.
      configuration.preferredAssetRepresentationMode = .current
      let picker = PHPickerViewController(configuration: configuration)
      picker.delegate = self
      return picker
    case .files:
      let picker = UIDocumentPickerViewController(forOpeningContentTypes: [.pdf, .image], asCopy: true)
      picker.delegate = self
      return picker
    }
  }

  func present(_ source: ReceiptSource, limit: Int, over presenter: UIViewController) {
    guard let picker = picker(for: source, limit: limit) else { return finish() }
    objc_setAssociatedObject(picker, &Picking.held, self, .OBJC_ASSOCIATION_RETAIN)
    picker.presentationController?.delegate = self
    presenter.present(picker, animated: true)
  }

  /// Comes late while another screen is coming or going, and never when UIKit refuses the picker,
  /// which it does without a word to the app.
  func presentationController(
    _ presentationController: UIPresentationController,
    willPresentWithAdaptiveStyle style: UIModalPresentationStyle,
    transitionCoordinator: UIViewControllerTransitionCoordinator?
  ) {
    chosen = .success(nil)
  }

  func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {
    finish()
  }

  func documentCameraViewController(
    _ controller: VNDocumentCameraViewController, didFinishWith scan: VNDocumentCameraScan
  ) {
    close(controller, .success(Receipt(.scan(scan))))
  }

  func documentCameraViewControllerDidCancel(_ controller: VNDocumentCameraViewController) {
    close(controller, .success(nil))
  }

  func documentCameraViewController(
    _ controller: VNDocumentCameraViewController, didFailWithError error: Error
  ) {
    close(controller, .failure(ReceiptError.cannotOpen))
  }

  func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
    close(picker, .success(results.isEmpty ? nil : Receipt(.photos(results.map(\.itemProvider)))))
  }

  func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
    guard let copy = urls.first else { return close(controller, .success(nil)) }
    let file = Result { try ChosenFile.keep(copy) }
    chosen = .failure(ReceiptError.cannotOpen)
    choosing.async {
      let receipt = (try? file.get()).flatMap(ChosenFile.open)
      DispatchQueue.main.async {
        self.close(controller, receipt.map { .success($0) } ?? .failure(ReceiptError.cannotOpen))
      }
    }
  }

  func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
    close(controller, .success(nil))
  }
}
