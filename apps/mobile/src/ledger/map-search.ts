import { requireOptionalNativeModule } from 'expo';

/** A place that a search of Apple Maps found (LEDGER-255.1). */
export interface MapPlace {
  name: string;
  address: string | null;
  latitude: number;
  longitude: number;
}

/** Where a search of the map is centred (LEDGER-256.2). */
export interface MapCenter {
  latitude: number;
  longitude: number;
}

/**
 * Searches Apple Maps for places that match `text`, around `center` when one is given, without
 * the phone's location (LEDGER-256.2, LEDGER-258.1). Rejects when the search fails, as it does
 * with no network (LEDGER-257.1). The app lists at most the first 6 places it resolves with.
 * The acceptance tests stand in for this module.
 */
export async function searchMapPlaces(
  text: string,
  center?: MapCenter,
): Promise<MapPlace[]> {
  if (!native) throw new Error('This phone cannot search the map');
  const places = await native.search(text, center?.latitude, center?.longitude);
  return places.map((place) => ({ ...place, address: place.address || null }));
}

/**
 * The app's own module, modules/map-search, which asks MapKit on iOS. Null where it is not
 * built in: on Android and in Jest. A place it found with no address has an empty one.
 */
const native = requireOptionalNativeModule<{
  search(
    text: string,
    latitude?: number,
    longitude?: number,
  ): Promise<(MapPlace & { address: string })[]>;
}>('MapSearch');
