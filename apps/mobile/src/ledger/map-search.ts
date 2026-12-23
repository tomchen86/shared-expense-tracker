import { requireOptionalNativeModule } from 'expo';

/**
 * A place that a search of Apple Maps found, as the map names it: the Store sheet lists it
 * without the characters no event's text may hold (LEDGER-255.2).
 */
export interface MapPlace {
  name: string;
  address: string | null;
  latitude: number;
  longitude: number;
  /**
   * The short address the map gives for the place, on iOS 26 and later only (LEDGER-483.1):
   * missing or empty when it gives none.
   */
  shortAddress?: string;
  /**
   * What the map gives for the place's number, road and locality, before iOS 26 only, for
   * the short address built from them (LEDGER-484.1): each missing or empty when it gives none.
   */
  placemark?: { number?: string; road?: string; locality?: string };
}

/** Where a search of the map is centred (LEDGER-256.2). */
export interface MapCenter {
  latitude: number;
  longitude: number;
}

/**
 * Searches Apple Maps for places that match `text`, around `center` when one is given, without
 * the phone's location (LEDGER-256.2, LEDGER-258.1): an area `meters` across and down, or the
 * module's usual one. Rejects when the search fails, as it does with no network (LEDGER-257.1).
 * The app lists at most the first 6 places it resolves with. The acceptance tests stand in for
 * this file (map-stand-in).
 */
export async function searchMapPlaces(
  text: string,
  center?: MapCenter,
  meters?: number,
): Promise<MapPlace[]> {
  if (!native) throw new Error('This phone cannot search the map');
  const places = await native.search(
    text,
    center?.latitude,
    center?.longitude,
    meters,
  );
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
    meters?: number,
  ): Promise<(MapPlace & { address: string })[]>;
  draw(
    latitude: number,
    longitude: number,
    meters: number,
    width: number,
    height: number,
    dark: boolean,
  ): Promise<string>;
  /** Missing from a build whose native module is older than this JavaScript. */
  canShowPlaces?(): boolean;
  /** Missing from such a build too. */
  hasNetwork?(): Promise<boolean>;
  showPlace(latitude: number, longitude: number): Promise<void>;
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
 * Rejects when the map cannot be drawn, as with no network, or when what Apple Maps gives
 * is a picture with no map in it (LEDGER-268.1, LEDGER-272.2).
 */
export async function drawMap(picture: MapPicture): Promise<string> {
  if (!native) throw new Error('This phone cannot draw the map');
  const { latitude, longitude, meters, width, height, dark } = picture;
  return native.draw(latitude, longitude, meters, width, height, dark);
}

/**
 * Whether the phone has a network now: false when iOS reports no connection the app can use,
 * neither Wi-Fi nor cellular data, as in airplane mode with Wi-Fi off; true on a connection
 * that reaches nothing (LEDGER-418.1). It may fail, or not answer for a long time: LEDGER-419.1
 * says what the app does then. The acceptance tests stand in for it (map-stand-in).
 * A build whose native module cannot say answers true, as an app that never asked.
 */
export const hasNetwork = async (): Promise<boolean> =>
  (await native?.hasNetwork?.()) ?? true;

/** Whether this phone can show Apple Maps' card of a place over the app: iOS 18 and later (LEDGER-269.3). */
export const canShowMapPlaces = (): boolean =>
  native?.canShowPlaces?.() ?? false;

/**
 * Shows Apple Maps' card of `place`, a place the last searchMapPlaces found, over the app, and
 * resolves once it shows. Rejects when it cannot be shown (LEDGER-264.5).
 */
export async function showMapPlace({
  latitude,
  longitude,
}: MapPlace): Promise<void> {
  if (!native) throw new Error('This phone cannot show a place');
  await native.showPlace(latitude, longitude);
}
