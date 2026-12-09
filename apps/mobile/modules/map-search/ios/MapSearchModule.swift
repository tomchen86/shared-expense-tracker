import ExpoModulesCore
import MapKit

/// Searches Apple Maps for places by name (LEDGER-256.1). It never asks where the phone is
/// (LEDGER-258.1): a search is centred on the place it is given, or on none.
public class MapSearchModule: Module {
  public func definition() -> ModuleDefinition {
    Name("MapSearch")

    // Rejects when the search fails, as with no network, and when Maps finds no place. A place
    // with no address has an empty one.
    AsyncFunction("search") { (text: String, latitude: Double?, longitude: Double?) async throws -> [[String: Any]] in
      let request = MKLocalSearch.Request()
      request.naturalLanguageQuery = text
      request.resultTypes = .pointOfInterest
      if let latitude, let longitude {
        request.region = MKCoordinateRegion(
          center: CLLocationCoordinate2D(latitude: latitude, longitude: longitude),
          latitudinalMeters: 30000,
          longitudinalMeters: 30000
        )
      }
      let response = try await MKLocalSearch(request: request).start()
      return response.mapItems.map { item in
        [
          "name": item.name ?? text,
          "address": item.placemark.title ?? "",
          "latitude": item.placemark.coordinate.latitude,
          "longitude": item.placemark.coordinate.longitude,
        ]
      }
    }
  }
}
