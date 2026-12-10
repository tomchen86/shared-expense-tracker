import ExpoModulesCore
import MapKit
import Network

/// Apple Maps for the app: searches for places by name (LEDGER-256.2), draws the small map of a
/// store (LEDGER-267.1) and shows Maps' card of a place (LEDGER-269.2). It never asks where the
/// phone is (LEDGER-258.1): a search is centred on the place it is given, or on none.
public class MapSearchModule: Module {
  /// The places the last search found: a card shows one of them, as Maps found it, so that it
  /// has the place's hours and phone, which a place made from a name and a point lacks.
  private var found: [MKMapItem] = []
  /// Closes a card when the person is done with it; the card holds it only weakly.
  private var cardCloser: NSObject?

  public func definition() -> ModuleDefinition {
    Name("MapSearch")

    // Rejects when the search fails, as with no network, and when Maps finds no place. A place
    // with no address has an empty one. `meters`: the area around the centre, across and down.
    AsyncFunction("search") {
      (text: String, latitude: Double?, longitude: Double?, meters: Double?) async throws -> [[String: Any]] in
      let request = MKLocalSearch.Request()
      request.naturalLanguageQuery = text
      request.resultTypes = .pointOfInterest
      if let latitude, let longitude {
        request.region = MKCoordinateRegion(
          center: CLLocationCoordinate2D(latitude: latitude, longitude: longitude),
          latitudinalMeters: meters ?? 30000,
          longitudinalMeters: meters ?? 30000
        )
      }
      let items = try await MKLocalSearch(request: request).start().mapItems
      await MainActor.run { self.found = items }
      return items.map { item in
        [
          "name": item.name ?? text,
          "address": item.placemark.title ?? "",
          "latitude": item.placemark.coordinate.latitude,
          "longitude": item.placemark.coordinate.longitude,
        ]
      }
    }

    // A picture of the map around a point, with a pin on it, as Wallet shows where a payment was
    // made: a data URL, kept nowhere. Rejects with no network: the snapshotter would draw an
    // empty map then (LEDGER-268.1).
    // ponytail: a network that is up but reaches nothing still draws an empty map; tell an empty
    // picture from a drawn one if LEDGER-272.1's hand check shows it.
    AsyncFunction("draw") {
      (latitude: Double, longitude: Double, meters: Double, width: Double, height: Double, dark: Bool)
        async throws -> String in
      guard await isOnline() else { throw MapError.offline }
      let scale = await UIScreen.main.scale
      let center = CLLocationCoordinate2D(latitude: latitude, longitude: longitude)
      let options = MKMapSnapshotter.Options()
      options.region = MKCoordinateRegion(center: center, latitudinalMeters: meters, longitudinalMeters: meters)
      options.size = CGSize(width: width, height: height)
      options.traitCollection = UITraitCollection(traitsFrom: [
        UITraitCollection(userInterfaceStyle: dark ? .dark : .light),
        UITraitCollection(displayScale: scale),
      ])
      let snapshot = try await MKMapSnapshotter(options: options).start()
      let pin = UIImage(
        systemName: "mappin.circle.fill",
        withConfiguration: UIImage.SymbolConfiguration(pointSize: 30)
          .applying(UIImage.SymbolConfiguration(paletteColors: [.white, .systemRed])))
      let picture = UIGraphicsImageRenderer(size: options.size).image { _ in
        snapshot.image.draw(at: .zero)
        guard let pin else { return }
        let point = snapshot.point(for: center)
        pin.draw(at: CGPoint(x: point.x - pin.size.width / 2, y: point.y - pin.size.height / 2))
      }
      guard let data = picture.jpegData(compressionQuality: 0.8) else { throw MapError.notDrawn }
      return "data:image/jpeg;base64," + data.base64EncodedString()
    }

    // Maps' card of a place over the app needs iOS 18.
    Function("canShowPlaces") { () -> Bool in
      if #available(iOS 18.0, *) { return true }
      return false
    }

    // Shows Maps' card of the place at this point that the last search found, and resolves once it
    // shows. Rejects when it cannot: before iOS 18, with no such place, or nothing free to show it on.
    AsyncFunction("showPlace") { (latitude: Double, longitude: Double) async throws in
      guard #available(iOS 18.0, *) else { throw MapError.noCards }
      try await self.showPlace(latitude: latitude, longitude: longitude)
    }
  }

  @available(iOS 18.0, *)
  @MainActor
  private func showPlace(latitude: Double, longitude: Double) async throws {
    guard
      let item = found.first(where: {
        $0.placemark.coordinate.latitude == latitude && $0.placemark.coordinate.longitude == longitude
      }),
      let presenter = appContext?.utilities?.currentViewController()
    else { throw MapError.noPlace }
    // UIKit refuses a card while something over the app is still coming or going, as Edit Expense
    // sliding away, and then never calls back: the store would stay faded (LEDGER-270.2). Reject
    // first, so the app opens Maps instead (LEDGER-264.4).
    guard presenter.presentedViewController == nil, !presenter.isBeingPresented else {
      throw MapError.noPlace
    }
    // The place is given when the card is made: a card given its place later goes on saying it
    // is loading (iOS 26.5).
    let card = MKMapItemDetailViewController(mapItem: item, displaysMap: true)
    let closer = CardCloser()
    card.delegate = closer
    cardCloser = closer
    await withCheckedContinuation { (shown: CheckedContinuation<Void, Never>) in
      presenter.present(card, animated: true) { shown.resume() }
    }
  }
}

private enum MapError: Error {
  case offline, notDrawn, noCards, noPlace
}

/// Whether the phone has a network now.
private func isOnline() async -> Bool {
  await withCheckedContinuation { (online: CheckedContinuation<Bool, Never>) in
    let monitor = NWPathMonitor()
    monitor.pathUpdateHandler = { path in
      monitor.pathUpdateHandler = nil
      monitor.cancel()
      online.resume(returning: path.status == .satisfied)
    }
    // Serial: the handler is not called again once it has removed itself.
    monitor.start(queue: DispatchQueue(label: "map-search.network"))
  }
}

@available(iOS 18.0, *)
private final class CardCloser: NSObject, MKMapItemDetailViewControllerDelegate {
  func mapItemDetailViewControllerDidFinish(_ detailViewController: MKMapItemDetailViewController) {
    detailViewController.dismiss(animated: true)
  }
}
