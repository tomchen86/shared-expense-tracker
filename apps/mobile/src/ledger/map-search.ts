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

/** What a picture of the map around a place shows, and its size in points (LEDGER-267.1). */
export interface MapPicture {
  latitude: number;
  longitude: number;
  /** The least of the map the picture shows, across and down, in metres. */
  meters: number;
  width: number;
  height: number;
  /** Drawn for the dark appearance. */
  dark: boolean;
}

/**
 * Draws the map around a place, with a pin at the place, and resolves with the picture's URI.
 * Rejects when the map cannot be drawn, as with no network (LEDGER-268.1).
 */
export const drawMap: (picture: MapPicture) => Promise<string> = () =>
  Promise.reject(new Error('This phone cannot draw the map'));

/** Whether this phone can show Apple Maps' card of a place over the app (LEDGER-269.1). */
export const canShowMapPlaces = (): boolean => false;

/**
 * Shows Apple Maps' card of `place`, a place searchMapPlaces found, over the app, and resolves
 * once it shows. Rejects when it cannot be shown (LEDGER-264.2).
 */
export const showMapPlace: (place: MapPlace) => Promise<void> = () =>
  Promise.reject(new Error('This phone cannot show a place'));
