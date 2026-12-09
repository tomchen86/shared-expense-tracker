import { useEffect, useState, type ReactNode } from 'react';
import {
  Linking,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { hasAppleMaps } from '../ui/apple-maps';
import { GroupedSection } from '../ui/grouped-section';
import { MenuField } from '../ui/menu-field';
import { Sheet } from '../ui/sheet';
import { fontSizes } from '../ui/sizes';
import { useThemeColors } from '../ui/theme';
import type { RecentStores, Store } from './expenses';
import { searchMapPlaces } from './map-search';
import type { ExpenseFormEditor } from './use-expense-form';

// An expense's store on the form and on the details. Only iOS has it (LEDGER-252.1): on
// Android each of these draws nothing, and a save leaves the store an expense has.

/** No store name: a name has no NUL in it. */
const NONE = '\u0000none';

/**
 * The form's Store row (LEDGER-252.1): a menu of the stores used recently, No Store, and
 * Search Stores…, which the form answers with the Store sheet (LEDGER-253.1).
 */
function Field({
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
    ...(store && !stores.some((item) => item.name === store.name)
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

const named = (name: string): Store => ({
  name,
  address: null,
  latitude: null,
  longitude: null,
});

/**
 * The Store sheet (LEDGER-254.1 to LEDGER-257.1): the stores used recently, and for a text
 * typed, those it names, what Apple Maps finds for it, and the text itself as a store.
 */
function SearchSheet({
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
  // (LEDGER-256.1). An answer is listed only while the text is the one it was sent for; a
  // failure lists none, and says nothing (LEDGER-257.1).
  useEffect(() => {
    const text = typed.trim();
    if (text.length < 2) return;
    let current = true;
    const timer = setTimeout(() => {
      searchMapPlaces(
        text,
        latitude === undefined || longitude === undefined
          ? undefined
          : { latitude, longitude },
      ).then(
        (found) => {
          if (current) setPlaces(found.slice(0, 6));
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
          onChangeText={(text) => {
            setTyped(text);
            // Too short to search for: what the map found for a longer text goes.
            if (text.trim().length < 2) setPlaces([]);
          }}
          // The text the Return came with: on a busy phone the last letters typed have
          // not been drawn yet, as on Members.
          onSubmitEditing={({ nativeEvent }) => {
            const text = nativeEvent.text.trim();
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

/** The Apple Maps address that shows the store: at its location, or by its name (LEDGER-264.1). */
const mapsUrl = ({ name, latitude, longitude }: Store) =>
  `https://maps.apple.com/?q=${encodeURIComponent(name)}${
    latitude === null ? '' : `&ll=${latitude},${longitude}`
  }`;

/** The store on an expense's details, a press away from the Maps app (LEDGER-263.1). */
function Card({ store }: { store?: Store }) {
  const colors = useThemeColors();
  if (!store) return null;
  return (
    <GroupedSection style={styles.card}>
      <View style={styles.cardRow}>
        <Text style={[styles.body, { color: colors.text }]}>Store</Text>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`Open ${store.name} in Maps`}
          hitSlop={8}
          onPress={() =>
            void Linking.openURL(mapsUrl(store)).catch(() => undefined)
          }
          style={({ pressed }) => [styles.link, pressed && styles.pressed]}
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

/** `component` where the phone has Apple Maps, and nothing elsewhere. */
const withAppleMaps = <Props,>(
  component: (props: Props) => ReactNode,
): ((props: Props) => ReactNode) => (hasAppleMaps ? component : () => null);

export const StoreField = withAppleMaps(Field);
export const StoreSheet = withAppleMaps(SearchSheet);
export const StoreCard = withAppleMaps(Card);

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
  pressed: { opacity: 0.7 },
  cardAddress: {
    fontSize: fontSizes.footnote,
    paddingHorizontal: 16,
    paddingBottom: 14,
    marginTop: -8,
  },
});
