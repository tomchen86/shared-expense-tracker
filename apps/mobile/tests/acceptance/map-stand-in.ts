import type {
  MapCenter,
  MapPicture,
  MapPlace,
} from '../../src/ledger/map-search';

// What the acceptance tests put in the place of ledger/map-search, the one file through which
// the app reaches Apple Maps (ADR-0059). A test file stands in for it with
//
//   jest.mock('../../src/ledger/map-search', () => jest.requireActual('./map-stand-in'));
//
// and ledger-store-app says how the map answers and reads what the app asked of it. Each call
// is recorded and answered as set: a search with the places set for its text, none unless set;
// a picture drawn, a card shown; or each failed, or held until the test answers it. The phone
// can show the cards of places and has a network unless a test says otherwise; each time the
// app asks whether it has one is counted, and answered at once, with a failure, or held until
// the test answers it.

export type Held = 'held';

interface Pending<T> {
  resolve: (value: T) => void;
  reject: (error: Error) => void;
}

export interface Search extends Pending<MapPlace[]> {
  text: string;
  center: MapCenter | undefined;
  /** The search covers this many metres across and down around `center`; none: the app's usual area. */
  meters: number | undefined;
}

export interface Drawing extends Pending<string> {
  picture: MapPicture;
}

export interface Showing extends Pending<void> {
  place: MapPlace;
}

export const map = {
  searches: [] as Search[],
  answers: new Map<string, MapPlace[] | Error | Held>(),
  otherwise: [] as MapPlace[] | Error | Held,
  drawings: [] as Drawing[],
  draws: 'drawn' as 'drawn' | Error | Held,
  showings: [] as Showing[],
  shows: 'shown' as 'shown' | Error | Held,
  showsPlaces: true,
  online: true,
  checks: 'answered' as 'answered' | Error | Held,
  networkChecks: 0,
  heldChecks: [] as Pending<boolean>[],
};

export function resetMapStandIn() {
  map.searches = [];
  map.answers = new Map();
  map.otherwise = [];
  map.drawings = [];
  map.draws = 'drawn';
  map.showings = [];
  map.shows = 'shown';
  map.showsPlaces = true;
  map.online = true;
  map.checks = 'answered';
  map.networkChecks = 0;
  map.heldChecks = [];
}

/** The URI of the picture the stand-in draws for `picture`. */
export const pictureUri = ({ latitude, longitude, dark }: MapPicture) =>
  `file:///maps/${latitude},${longitude}-${dark ? 'dark' : 'light'}.jpg`;

export function searchMapPlaces(
  text: string,
  center?: MapCenter,
  meters?: number,
): Promise<MapPlace[]> {
  return new Promise((resolve, reject) => {
    map.searches.push({ text, center, meters, resolve, reject });
    const answer = map.answers.get(text) ?? map.otherwise;
    if (answer === 'held') return;
    if (answer instanceof Error) reject(answer);
    else resolve(answer);
  });
}

export function drawMap(picture: MapPicture): Promise<string> {
  return new Promise((resolve, reject) => {
    map.drawings.push({ picture, resolve, reject });
    if (map.draws === 'held') return;
    if (map.draws instanceof Error) reject(map.draws);
    else resolve(pictureUri(picture));
  });
}

export const canShowMapPlaces = () => map.showsPlaces;

export function hasNetwork(): Promise<boolean> {
  map.networkChecks += 1;
  if (map.checks === 'answered') return Promise.resolve(map.online);
  if (map.checks instanceof Error) return Promise.reject(map.checks);
  return new Promise((resolve, reject) => {
    map.heldChecks.push({ resolve, reject });
  });
}

export function showMapPlace(place: MapPlace): Promise<void> {
  return new Promise((resolve, reject) => {
    map.showings.push({ place, resolve, reject });
    if (map.shows === 'held') return;
    if (map.shows instanceof Error) reject(map.shows);
    else resolve();
  });
}
