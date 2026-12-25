import { useMessages } from '../ui/i18n/provider';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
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
import { SymbolView } from 'expo-symbols';
import { cleanSyncText } from '@shared-expense/domain';
import { hasAppleMaps } from '../ui/apple-maps';
import { GroupedSection } from '../ui/grouped-section';
import { MenuField } from '../ui/menu-field';
import { Sheet } from '../ui/sheet';
import { fontSizes } from '../ui/sizes';
import { useThemeColors } from '../ui/theme';
import { useKeyboardOnOpen } from '../ui/use-keyboard-on-open';
import { sameStore, type RecentStores, type Store } from './expenses';
import {
  canShowMapPlaces,
  drawMap,
  hasNetwork,
  searchMapPlaces,
  showMapPlace,
  type MapPlace,
} from './map-search';
import type { ExpenseFormEditor } from './use-expense-form';

// An expense's store on the form and on the details (LEDGER-252.2, LEDGER-273.1). The same
// row and sheets on both platforms; only iOS searches the map (LEDGER-275.1), and each
// platform has its own card and map link (LEDGER-263.2, LEDGER-276.1).

/** The option that is no store: no store's option has this ID. */
const NONE = 'none';

/**
 * A store's option in the Store menu: two stores have one ID only when they are the same
 * store (LEDGER-261.1), so branches of one name are options of their own.
 */
const optionId = ({ name, address, latitude, longitude }: Store) =>
  JSON.stringify([name, address, latitude, longitude]);

/** What tells a store from others of its name: its short address, or its address without one (LEDGER-480.1). */
const branchText = ({ shortAddress, address }: Store) =>
  shortAddress ?? address;

/**
 * The text under the name of `store` in a Store menu of the stores `listed`: none, unless
 * another of them has its name letter for letter (LEDGER-253.7). Where that one would show
 * the same text, as two branches in one building do, each shows its address (LEDGER-481.1).
 */
function menuDetail(store: Store, listed: Store[]) {
  const others = listed.filter(
    (other) => other !== store && other.name === store.name,
  );
  if (others.length === 0) return undefined;
  const text = branchText(store);
  const shared = others.some((other) => branchText(other) === text);
  return (shared ? store.address : text) ?? undefined;
}

/**
 * The form's Store row (LEDGER-252.2, LEDGER-273.1): a menu of the stores used recently, No
 * Store, and Search Stores…, which the form answers with the Store sheet (LEDGER-253.7).
 * Only the option that is the form's store is marked. The menu is a system menu on iOS and
 * a sheet on Android (LEDGER-274.6). While it is open, it keeps the stores it opened with
 * (LEDGER-590.1).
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
  const t = useMessages();

  const colors = useThemeColors();
  // The recent stores the open menu lists, whatever a sync brings meanwhile.
  const [held, setHeld] = useState<Store[]>();
  const release = () => setHeld(undefined);
  const recent = (held ?? stores).slice(0, 8);
  const listed = [
    ...(store && !recent.some((item) => sameStore(item, store)) ? [store] : []),
    ...recent,
  ];
  return (
    <>
      <MenuField
        title={t('ledger.store')}
        label={t('ledger.store')}
        value={store?.name ?? t('ledger.none')}
        disabled={saving}
        options={[
          ...listed.map((item) => ({
            id: optionId(item),
            name: item.name,
            detail: menuDetail(item, listed),
          })),
          ...(store ? [{ id: NONE, name: t('ledger.noStore') }] : []),
        ]}
        selected={store ? [optionId(store)] : []}
        onOpen={() => setHeld(stores)}
        onClose={release}
        onSelect={(id) => {
          release();
          // The marked option is the store on the form, which stays as it is: the menu may
          // list it with another short address, or with none (LEDGER-486.1).
          if (store && optionId(store) === id) return;
          // An option that is not listed any more, as one a screen reader presses while a sync
          // takes it out, chooses nothing.
          if (id === NONE) chooseStore(undefined);
          for (const item of listed)
            if (optionId(item) === id) chooseStore(item);
        }}
        action={{
          label: t('ledger.searchStores'),
          onPress: () => {
            release();
            onSearch();
          },
        }}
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

/** A text the map gives, or none, without what no event's text may hold, a line feed and a tab too. */
const mapText = (text?: string | null) => cleanSyncText(text ?? '');

/**
 * The short address built from the parts the map gives before iOS 26, or an empty text when
 * it gives no road (LEDGER-484.1). The script the road is written in decides the order:
 * 板橋區 新站路28號, or 60 Elizabeth St, Melbourne.
 */
function builtShortAddress(placemark: NonNullable<MapPlace['placemark']>) {
  const number = mapText(placemark.number);
  const road = mapText(placemark.road);
  const locality = mapText(placemark.locality);
  if (!road) return '';
  if (/\p{Script=Han}/u.test(road))
    return (locality && `${locality} `) + road + number;
  return (number && `${number} `) + road + (locality && `, ${locality}`);
}

/**
 * A place the map found for `searched` as the sheet lists and chooses it (LEDGER-255.2):
 * a name that leaves nothing but spaces is the text searched for, as the module names a
 * place that has no name, and an address that leaves nothing is none. With an address it has
 * the short one the map gives, or the one built before iOS 26, unless that leaves nothing
 * (LEDGER-483.1).
 */
function listedPlace(place: MapPlace, searched: string): Store {
  const name = mapText(place.name);
  const address = mapText(place.address) || null;
  const shortAddress =
    address &&
    (place.placemark
      ? builtShortAddress(place.placemark)
      : mapText(place.shortAddress));
  return {
    name: name.trim() ? name : searched,
    address,
    latitude: place.latitude,
    longitude: place.longitude,
    ...(shortAddress && { shortAddress }),
  };
}

/**
 * The Store sheet (LEDGER-254.2 to LEDGER-257.1): the stores used recently, and for a text
 * typed, or the one it opens with (LEDGER-663.1), those it names, what Apple Maps finds for it
 * on iOS (LEDGER-275.1), and the text itself as a store. On iOS it has one height, the full
 * available one, whatever it lists (LEDGER-420.1). It keeps the recent stores it opened with:
 * only the center of the next search follows a sync (LEDGER-590.1).
 */
export function StoreSheet({
  text,
  recent,
  onPick,
  onCancel,
}: {
  /** What its field has at first. */
  text: string;
  recent: RecentStores;
  onPick: (store: Store) => void;
  onCancel: () => void;
}) {
  const t = useMessages();

  const colors = useThemeColors();
  const field = useRef<ComponentRef<typeof TextInput>>(null);
  useKeyboardOnOpen(field);
  const [typed, setTyped] = useState(text);
  const [places, setPlaces] = useState<Store[]>([]);
  const query = typed.trim();
  const [stores] = useState(recent.stores);
  const center = useRef(recent.center);
  useEffect(() => {
    center.current = recent.center;
  }, [recent.center]);

  // One search once the field's text has stood for 0.35 seconds, spaces at its ends included
  // (LEDGER-256.2). An answer is listed only while the text is the one it was sent for; a
  // failure lists none, and says nothing (LEDGER-257.1). Android searches nothing: what is
  // typed stays on the phone (LEDGER-275.1).
  useEffect(() => {
    const text = typed.trim();
    if (!hasAppleMaps || characters(text) < 2) return;
    let current = true;
    const timer = setTimeout(() => {
      searchMapPlaces(text, center.current).then(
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
  }, [typed]);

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
          store.address
            ? title + t('common.speechSeparator') + store.address
            : title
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
      fullHeight
      title={t('ledger.store')}
      onClose={onCancel}
      cancel={{ label: t('common.cancel'), onPress: onCancel }}
      confirm={{
        label: t('common.done'),
        disabled: query === '',
        onPress: () => onPick(named(query)),
      }}
    >
      <GroupedSection>
        <TextInput
          ref={field}
          accessibilityLabel={t('ledger.searchStoresAction')}
          autoCorrect={false}
          autoFocus
          clearButtonMode="while-editing"
          placeholder={t('ledger.searchStoresAction')}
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
          {useTyped &&
            row('typed', t('ledger.useStore', { query }), named(query))}
        </GroupedSection>
      )}
    </Sheet>
  );
}

/** The Apple Maps address that shows the store: at its location, or by its name (LEDGER-264.5). */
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

/** The place Maps found nearest `store`, if one is within 150 metres of it (LEDGER-269.3). */
function nearestPlace(store: Located, found: MapPlace[]) {
  let nearest: { place: MapPlace; away: number } | undefined;
  for (const place of found) {
    const away = metersBetween(store, place);
    if (away <= 150 && (!nearest || away < nearest.away))
      nearest = { place, away };
  }
  return nearest?.place;
}

/** How long a press waits for the search for the card, the check for a network included (LEDGER-419.1). */
const SEARCH_LIMIT = 3000;

/**
 * Opens `store` from the details: Apple Maps' card of the place nearest it, over the app, or
 * the Maps app where no card shows (LEDGER-264.5, LEDGER-269.3). `busy` is true while the card
 * is on its way, and a press then does nothing (LEDGER-270.3).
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
  // The store the details show now: a search for another one opens nothing (LEDGER-269.3).
  const now = useRef(store);
  useEffect(() => {
    now.current = store;
  }, [store]);

  async function openStore() {
    if (opening.current) return;
    if (!located(store) || !canShowMapPlaces()) return open(mapsUrl(store));
    opening.current = true;
    setBusy(true);
    // 3 seconds from the press, for the check and the search together. Once they are over
    // nothing below waits for either, so what one answers later reaches nothing: no card, no
    // second Maps, and no change to a later press (LEDGER-419.1).
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<'late'>((resolve) => {
      timer = setTimeout(() => resolve('late'), SEARCH_LIMIT);
    });
    try {
      const { name, latitude, longitude } = store;
      // With no network nothing is searched (LEDGER-418.1). A check that fails says nothing
      // of the network: the search, and its limit, decide.
      const online = await Promise.race([hasNetwork().catch(() => true), late]);
      const found =
        online === true
          ? await Promise.race([
              searchMapPlaces(name, { latitude, longitude }, 500).catch(
                () => [],
              ),
              late,
            ])
          : [];
      if (!onTop.current || !sameStore(now.current, store)) return;
      // The card may take as long as it takes to show: the limit is the search's.
      const place = found === 'late' ? undefined : nearestPlace(store, found);
      const shown =
        !!place &&
        (await showMapPlace(place).then(
          () => true,
          () => false,
        ));
      if (!shown) open(mapsUrl(store));
    } finally {
      clearTimeout(timer);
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
  const t = useMessages();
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
      accessibilityLabel={
        address
          ? t('ledger.mapAddress', { name, address })
          : t('ledger.map', { name })
      }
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
 * The store on an expense's details on iOS: its small map when it has a location, and a row
 * as Settings draws one that shows a value, Store with the name and a chevron in gray, the
 * whole row a press away from the store's card in Maps; the address, under it, is not
 * (LEDGER-263.2, LEDGER-267.1, LEDGER-269.3).
 */
function IosCard({ store }: { store: Store }) {
  const t = useMessages();

  const colors = useThemeColors();
  const [busy, openStore] = useOpenStore(store);
  const press = () => void openStore();
  return (
    <GroupedSection style={styles.card}>
      {located(store) && <StoreMap store={store} busy={busy} onPress={press} />}
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={t('ledger.openMap', { name: store.name })}
        accessibilityState={{ disabled: busy }}
        disabled={busy}
        onPress={press}
        style={({ pressed }) => [
          styles.cardRow,
          (pressed || busy) && styles.pressed,
        ]}
      >
        <Text style={[styles.body, { color: colors.text }]}>
          {t('ledger.store')}
        </Text>
        <View style={styles.value}>
          <Text
            numberOfLines={1}
            style={[styles.body, styles.name, { color: colors.textMuted }]}
          >
            {store.name}
          </Text>
          <SymbolView
            name="chevron.right"
            size={13}
            tintColor={colors.textMuted}
          />
        </View>
      </Pressable>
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
  const t = useMessages();

  const colors = useThemeColors();
  return (
    <GroupedSection style={styles.card}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={t('ledger.openMap', { name: store.name })}
        android_ripple={{ color: colors.pressedSurface }}
        onPress={() => open(geoUrl(store))}
        style={styles.androidCard}
      >
        <Text style={[styles.detail, { color: colors.textMuted }]}>
          {t('ledger.store')}
        </Text>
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
  value: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { flexShrink: 1 },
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
