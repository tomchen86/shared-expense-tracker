/** A place that a search of Apple Maps found (LEDGER-254.1). */
export interface MapPlace {
  name: string;
  address: string | null;
  latitude: number;
  longitude: number;
}

/** Where a search of the map is centred (LEDGER-255.1). */
export interface MapCenter {
  latitude: number;
  longitude: number;
}

/**
 * Searches Apple Maps for places that match `text`, around `center` when one is given, without
 * the phone's location (LEDGER-255.1, LEDGER-257.1). Rejects when the search fails, as it does
 * with no network (LEDGER-256.1). The acceptance tests stand in for this module.
 */
export async function searchMapPlaces(
  text: string,
  center?: MapCenter,
): Promise<MapPlace[]> {
  void text;
  void center;
  throw new Error('Searching the map is not built yet');
}
