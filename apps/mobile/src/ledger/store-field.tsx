import { useEffect, useRef, useState } from 'react';
import {
  Image,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';
import { useIsFocused } from 'expo-router';
import { cleanSyncText } from '@shared-expense/domain';
import { hasAppleMaps } from '../ui/apple-maps';
import { GroupedSection } from '../ui/grouped-section';
import { MenuField } from '../ui/menu-field';
import { Sheet } from '../ui/sheet';
import { fontSizes } from '../ui/sizes';
import { useThemeColors } from '../ui/theme';
import { sameStore, type RecentStores, type Store } from './expenses';
import {
  canShowMapPlaces,
  drawMap,
  searchMapPlaces,
  showMapPlace,
  type MapPlace,
} from './map-search';
import type { ExpenseFormEditor } from './use-expense-form';

// An expense's store on the form and on the details (LEDGER-252.2, LEDGER-273.1). The same
// row and sheets on both platforms; only iOS searches the map (LEDGER-275.1), and each
// platform has its own card and map link (LEDGER-263.1, LEDGER-276.1).

/** No store name: a name has no NUL in it. */
const NONE = '\u0000none';

/**
 * The form's Store row (LEDGER-252.2, LEDGER-273.1): a menu of the stores used recently, No
 * Store, and Search Stores…, which the form answers with the Store sheet (LEDGER-253.3). The
 * menu is a system menu on iOS and a sheet on Android (LEDGER-274.1).
 */
export function StoreField({
  editor: {
    form: { store },
    saving,
    recentStores: { stores },
    chooseStore,
  },
  onSearch,
}: {
  editor: ExpenseFormEditor;
  /** Search Stores… was chosen: the form opens the Store sheet. */
  onSearch: () => void;
}) {
  const colors = useThemeColors();
  const listed = [
    ...(store && !stores.slice(0, 8).some((item) => item.name === store.name)
      ? [store]
      : []),
    ...stores.slice(0, 8),
  ];
  return (
    <>
      <MenuField
        title="Store"
        label="Store"
        value={store?.name ?? 'None'}
        disabled={saving}
        options={[
          ...listed.map(({ name }) => ({ id: name, name })),
          ...(store ? [{ id: NONE, name: 'No Store' }] : []),
        ]}
        selected={store ? [store.name] : []}
        onSelect={(id) => chooseStore(listed.find((item) => item.name === id))}
        action={{ label: 'Search Stores…', onPress: onSearch }}
      />
      {store?.address && (
        <Text
          numberOfLines={2}
          style={[styles.fieldAddress, { color: colors.textMuted }]}
        >
          {store.address}
        </Text>
      )}
    </>
  );
}

/** How many characters `text` has: 𠮷 is one, though JavaScript counts two (LEDGER-256.2). */
const characters = (text: string) => [...text].length;

const named = (name: string): Store => ({
  name,
  address: null,
  latitude: null,
  longitude: null,
});

/**
 * A place the map found for `searched` as the sheet lists and chooses it (LEDGER-255.2):
 * its name and address without what no event's text may hold, a line feed and a tab too.
 * An address that leaves nothing is none, and a name that leaves nothing but spaces is the
 * text searched for, as the module names a place that has no name.
 */
function listedPlace(place: MapPlace, searched: string): Store {
  const name = cleanSyncText(place.name);
  return {
    ...place,
    name: name.trim() ? name : searched,
    address: (place.address && cleanSyncText(place.address)) || null,
  };
}

/**
 * The Store sheet (LEDGER-254.1 to LEDGER-257.1): the stores used recently, and for a text
 * typed, those it names, what Apple Maps finds for it on iOS (LEDGER-275.1), and the text
 * itself as a store.
 */
export function StoreSheet({
  recent: { stores, center },
  onPick,
  onCancel,
}: {
  recent: RecentStores;
  onPick: (store: Store) => void;
  onCancel: () => void;
}) {
  const colors = useThemeColors();
  const [typed, setTyped] = useState('');
  const [places, setPlaces] = useState<Store[]>([]);
  const query = typed.trim();
  const latitude = center?.latitude;
  const longitude = center?.longitude;

  // One search once the field's text has stood for 0.35 seconds, spaces at its ends included
  // (LEDGER-256.2). An answer is listed only while the text is the one it was sent for; a
  // failure lists none, and says nothing (LEDGER-257.1). Android searches nothing: what is
  // typed stays on the phone (LEDGER-275.1).
  useEffect(() => {
    const text = typed.trim();
    if (!hasAppleMaps || characters(text) < 2) return;
    let current = true;
    const timer = setTimeout(() => {
      searchMapPlaces(
        text,
        latitude === undefined || longitude === undefined
          ? undefined
          : { latitude, longitude },
      ).then(
        (found) => {
          if (current)
            setPlaces(
              found.slice(0, 6).map((place) => listedPlace(place, text)),
            );
        },
        () => {
          if (current) setPlaces([]);
        },
      );
    }, 350);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [typed, latitude, longitude]);

  const lower = query.toLowerCase();
  const known = query
    ? stores
        .filter((store) => store.name.toLowerCase().includes(lower))
        .slice(0, 3)
    : stores.slice(0, 12);
  const choices = [...known, ...places];
  const useTyped =
    query !== '' &&
    !choices.some((store) => store.name.toLowerCase() === lower);

  function row(key: string, title: string, store: Store) {
    return (
      <Pressable
        key={key}
        accessibilityRole="button"
        accessibilityLabel={
          store.address ? `${title}, ${store.address}` : title
        }
        onPress={() => onPick(store)}
        style={({ pressed }) => [
          styles.choice,
          { borderBottomColor: colors.separator },
          pressed && { backgroundColor: colors.pressedSurface },
        ]}
      >
        <Text style={[styles.body, { color: colors.text }]}>{title}</Text>
        {store.address && (
          <Text
            numberOfLines={1}
            style={[styles.detail, { color: colors.textMuted }]}
          >
            {store.address}
          </Text>
        )}
      </Pressable>
    );
  }

  return (
    <Sheet
      visible
      title="Store"
      onClose={onCancel}
      cancel={{ label: 'Cancel', onPress: onCancel }}
      confirm={{
        label: 'Done',
        disabled: query === '',
        onPress: () => onPick(named(query)),
      }}
    >
      <GroupedSection>
        <TextInput
          accessibilityLabel="Search stores"
          autoCorrect={false}
          autoFocus
          clearButtonMode="while-editing"
          placeholder="Search stores"
          placeholderTextColor={colors.placeholder}
          returnKeyType="done"
          style={[styles.input, { color: colors.text }]}
          value={typed}
          onChangeText={(pasted) => {
            // Without what no event's text may hold (SHELL-76.1).
            const text = cleanSyncText(pasted);
            setTyped(text);
            // Too short to search for: what the map found for a longer text goes.
            if (characters(text.trim()) < 2) setPlaces([]);
          }}
          // The text the Return came with: on a busy phone the last letters typed have
          // not been drawn yet, as on Members.
          onSubmitEditing={({ nativeEvent }) => {
            const text = cleanSyncText(nativeEvent.text).trim();
            if (text) onPick(named(text));
            else onCancel();
          }}
        />
      </GroupedSection>
      {(choices.length > 0 || useTyped) && (
        <GroupedSection style={styles.choices}>
          {choices.map((store, index) =>
            row(`${index}-${store.name}`, store.name, store),
          )}
          {useTyped && row('typed', `Use “${query}”`, named(query))}
        </GroupedSection>
      )}
    </Sheet>
  );
}

/** The Apple Maps address that shows the store: at its location, or by its name (LEDGER-264.4). */
const mapsUrl = ({ name, latitude, longitude }: Store) =>
  `https://maps.apple.com/?q=${encodeURIComponent(name)}${
    latitude === null ? '' : `&ll=${latitude},${longitude}`
  }`;

/** The `geo:` link the phone's map app opens: at the store's location, or a search for its name (LEDGER-277.1). */
const geoUrl = ({ name, latitude, longitude }: Store) =>
  latitude === null
    ? `geo:0,0?q=${encodeURIComponent(name)}`
    : `geo:${latitude},${longitude}?q=${latitude},${longitude}(${encodeURIComponent(name)})`;

/**
 * Opens `url`; a phone that can't says nothing (LEDGER-277.1). Not canOpenURL first: Android
 * 11 and later answer false for `geo:` unless the manifest lists it.
 */
const open = (url: string) => void Linking.openURL(url).catch(() => undefined);

/** A store with a location: the one kind that has a map and a card. */
type Located = Store & { latitude: number; longitude: number };

const located = (store: Store): store is Located =>
  store.latitude !== null && store.longitude !== null;

/** Metres between two points on the ground (haversine, on a sphere of the Earth's mean radius). */
function metersBetween(one: Located | MapPlace, other: Located | MapPlace) {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const across = Math.sin(radians(other.latitude - one.latitude) / 2) ** 2;
  const along =
    Math.cos(radians(one.latitude)) *
    Math.cos(radians(other.latitude)) *
    Math.sin(radians(other.longitude - one.longitude) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(across + along));
}

/** The place Maps found nearest `store`, if one is within 150 metres of it (LEDGER-269.2). */
function nearestPlace(store: Located, found: MapPlace[]) {
  let nearest: { place: MapPlace; away: number } | undefined;
  for (const place of found) {
    const away = metersBetween(store, place);
    if (away <= 150 && (!nearest || away < nearest.away))
      nearest = { place, away };
  }
  return nearest?.place;
}

/**
 * Opens `store` from the details: Apple Maps' card of the place nearest it, over the app, or
 * the Maps app where no card shows (LEDGER-264.4, LEDGER-269.2). `busy` is true while the card
 * is on its way, and a press then does nothing (LEDGER-270.2).
 */
function useOpenStore(store: Store) {
  const [busy, setBusy] = useState(false);
  const opening = useRef(false);
  // Whether the details are still the screen on top: a search that answers after they are no
  // longer opens nothing.
  const focused = useIsFocused();
  const onTop = useRef(focused);
  useEffect(() => {
    onTop.current = focused;
    return () => {
      onTop.current = false;
    };
  }, [focused]);
  // The store the details show now: a search for another one opens nothing (LEDGER-269.2).
  const now = useRef(store);
  useEffect(() => {
    now.current = store;
  }, [store]);

  async function openStore() {
    if (opening.current) return;
    if (!located(store) || !canShowMapPlaces()) return open(mapsUrl(store));
    opening.current = true;
    setBusy(true);
    try {
      const { name, latitude, longitude } = store;
      const found = await searchMapPlaces(
        name,
        { latitude, longitude },
        500,
      ).catch(() => []);
      if (!onTop.current || !sameStore(now.current, store)) return;
      const place = nearestPlace(store, found);
      const shown =
        !!place &&
        (await showMapPlace(place).then(
          () => true,
          () => false,
        ));
      if (!shown) open(mapsUrl(store));
    } finally {
      opening.current = false;
      setBusy(false);
    }
  }
  return [busy, openStore] as const;
}

const MAP_HEIGHT = 160;

const keyOf = (...drawnFrom: unknown[]) => drawnFrom.join();

/**
 * The small map of a store on its details (LEDGER-267.1): blank until drawn, drawn again for
 * each opening, appearance and width, and gone when it cannot be drawn (LEDGER-268.1).
 */
function StoreMap({
  store,
  busy,
  onPress,
}: {
  store: Located;
  busy: boolean;
  onPress: () => void;
}) {
  const colors = useThemeColors();
  const { name, address, latitude, longitude } = store;
  const dark = useColorScheme() === 'dark';
  const [width, setWidth] = useState<number>();
  // The picture drawn for `key`; null when it could not be drawn.
  const [drawn, setDrawn] = useState<{ key: string; uri: string | null }>();
  // A picture shows only for what it was drawn from; any other is blank until drawn, and an
  // answer for anything else is not taken.
  useEffect(() => {
    if (width === undefined) return;
    const key = keyOf(latitude, longitude, dark, width);
    let current = true;
    drawMap({
      latitude,
      longitude,
      meters: 300,
      width,
      height: MAP_HEIGHT,
      dark,
    }).then(
      (uri) => current && setDrawn({ key, uri }),
      () => current && setDrawn({ key, uri: null }),
    );
    return () => {
      current = false;
    };
  }, [latitude, longitude, dark, width]);
  const picture =
    drawn?.key === keyOf(latitude, longitude, dark, width)
      ? drawn.uri
      : undefined;
  if (picture === null) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Map of ${name}${address ? `, ${address}` : ''}`}
      accessibilityState={{ disabled: busy }}
      disabled={busy}
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      onPress={onPress}
      style={({ pressed }) => [
        styles.map,
        { borderBottomColor: colors.separator },
        (pressed || busy) && styles.pressed,
      ]}
    >
      {picture && (
        <Image
          accessibilityIgnoresInvertColors
          source={{ uri: picture }}
          style={StyleSheet.absoluteFill}
        />
      )}
    </Pressable>
  );
}

/**
 * The store on an expense's details on iOS: its small map when it has a location, and its
 * name, a press away from its card in Maps (LEDGER-263.1, LEDGER-267.1, LEDGER-269.2).
 */
function IosCard({ store }: { store: Store }) {
  const colors = useThemeColors();
  const [busy, openStore] = useOpenStore(store);
  const press = () => void openStore();
  return (
    <GroupedSection style={styles.card}>
      {located(store) && <StoreMap store={store} busy={busy} onPress={press} />}
      <View style={styles.cardRow}>
        <Text style={[styles.body, { color: colors.text }]}>Store</Text>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`Open ${store.name} in Maps`}
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          hitSlop={8}
          onPress={press}
          style={({ pressed }) => [
            styles.link,
            (pressed || busy) && styles.pressed,
          ]}
        >
          <Text
            numberOfLines={1}
            style={[styles.body, { color: colors.accent }]}
          >
            {`${store.name} ›`}
          </Text>
        </Pressable>
      </View>
      {store.address && (
        <Text style={[styles.cardAddress, { color: colors.textMuted }]}>
          {store.address}
        </Text>
      )}
    </GroupedSection>
  );
}

/**
 * The store on an expense's details on Android: Store, the name and the address, the whole
 * card one link to the phone's map app, as Android's own place rows are (LEDGER-276.1).
 */
function AndroidCard({ store }: { store: Store }) {
  const colors = useThemeColors();
  return (
    <GroupedSection style={styles.card}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`Open ${store.name} in Maps`}
        android_ripple={{ color: colors.pressedSurface }}
        onPress={() => open(geoUrl(store))}
        style={styles.androidCard}
      >
        <Text style={[styles.detail, { color: colors.textMuted }]}>Store</Text>
        <Text style={[styles.body, { color: colors.text }]}>{store.name}</Text>
        {store.address && (
          <Text style={[styles.detail, { color: colors.textMuted }]}>
            {store.address}
          </Text>
        )}
      </Pressable>
    </GroupedSection>
  );
}

/** The store's card on the details, or nothing for an expense without one. */
export function StoreCard({ store }: { store?: Store }) {
  if (!store) return null;
  return hasAppleMaps ? (
    <IosCard store={store} />
  ) : (
    <AndroidCard store={store} />
  );
}

const styles = StyleSheet.create({
  body: { fontSize: fontSizes.body },
  detail: { fontSize: fontSizes.footnote },
  fieldAddress: {
    fontSize: fontSizes.footnote,
    paddingHorizontal: 16,
    paddingBottom: 10,
    marginTop: -8,
  },
  input: {
    fontSize: fontSizes.body,
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  choices: { marginTop: 20 },
  choice: {
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
  },
  card: { marginTop: 20 },
  cardRow: {
    minHeight: 54,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  link: { flexShrink: 1 },
  map: { height: MAP_HEIGHT, borderBottomWidth: StyleSheet.hairlineWidth },
  pressed: { opacity: 0.7 },
  androidCard: { minHeight: 54, padding: 16, gap: 2 },
  cardAddress: {
    fontSize: fontSizes.footnote,
    paddingHorizontal: 16,
    paddingBottom: 14,
    marginTop: -8,
  },
});
