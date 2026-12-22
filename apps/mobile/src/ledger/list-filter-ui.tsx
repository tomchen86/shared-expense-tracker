import { message as currentMessage, useMessages } from '../ui/i18n/provider';
import type { Translate } from '../ui/i18n';
import { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SymbolView } from 'expo-symbols';
import { cleanSyncText } from '@shared-expense/domain';
import { FadeText } from '../ui/fade-text';
import {
  AmountCapsule,
  CapsuleButton,
  CapsuleMenu,
} from '../ui/filter-capsules';
import { GroupedSection } from '../ui/grouped-section';
import { MenuField } from '../ui/menu-field';
import { useThemeColors } from '../ui/theme';
import { useFilterNamePrompt } from '../ui/use-filter-name-prompt';
import {
  NO_FILTER,
  filterAmount,
  type ListFilter,
  type SavedFilter,
} from './list-filter';
import type {
  CapsuleFilterState,
  ChangeFilter,
  FilterMenu,
  ListFilterState,
} from './use-list-filter';
import { fontSizes, radii } from '../ui/sizes';

function menuProps(menu: FilterMenu, change: ChangeFilter) {
  return {
    label: menu.label,
    title: menu.label,
    value: menu.value,
    options: menu.options,
    selected: menu.selected,
    multiple: menu.multiple,
    onSelect: (id: string) => change(menu.select(id)),
  };
}

function setAmount(side: 'min' | 'max', text: string) {
  const amount = filterAmount(text);
  return (filter: ListFilter) =>
    filter[side] === amount ? filter : { ...filter, [side]: amount };
}

function menuText(menu: FilterMenu, t: Translate) {
  return menu.field === 'payers' && menu.selected.length === 1
    ? t('filters.paidBy', { name: menu.value })
    : menu.value;
}

function amountText({ min, max }: ListFilter, t: Translate) {
  if (min && max) return `${min} – ${max}`;
  if (min) return t('filters.minAmount', { amount: min });
  if (max) return t('filters.maxAmount', { amount: max });
  return '';
}

export function SavedFilterRows({
  state,
  onApply,
}: {
  state: ListFilterState;
  onApply: (item: SavedFilter) => void;
}) {
  const t = useMessages();

  const colors = useThemeColors();
  if (!state.savedFilters.length) return null;
  function confirmDelete(name: string) {
    Alert.alert(currentMessage('filters.delete', { name }), undefined, [
      { text: currentMessage('common.cancel'), style: 'cancel' },
      {
        text: currentMessage('common.delete'),
        style: 'destructive',
        onPress: () => state.editSaved(name, 'delete'),
      },
    ]);
  }
  return (
    <>
      <Text
        accessibilityRole="header"
        style={[styles.heading, { color: colors.textMuted }]}
      >
        {t('filters.savedHeading')}
      </Text>
      <GroupedSection style={styles.savedSection}>
        {state.savedFilters.map((item) => {
          const { name } = item;
          const selected = state.selectedNames.has(name);
          return (
            <View key={name} style={styles.savedRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('filters.apply', { name })}
                accessibilityState={{ selected }}
                onPress={() => onApply(item)}
                style={({ pressed }) => [
                  styles.apply,
                  pressed && { backgroundColor: colors.pressedSurface },
                ]}
              >
                <FadeText
                  containerStyle={styles.shrinks}
                  style={{ fontSize: fontSizes.body, color: colors.text }}
                >
                  {name}
                </FadeText>
                {selected && (
                  <SymbolView
                    name={{ ios: 'checkmark', android: 'check' }}
                    size={16}
                    tintColor={colors.accent}
                  />
                )}
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('filters.deleteName', { name })}
                onPress={() => confirmDelete(name)}
                style={({ pressed }) => [
                  styles.remove,
                  pressed && { backgroundColor: colors.pressedSurface },
                ]}
              >
                <SymbolView
                  name={{
                    ios: 'minus.circle',
                    android: 'remove_circle_outline',
                  }}
                  size={20}
                  tintColor={colors.textMuted}
                />
              </Pressable>
            </View>
          );
        })}
      </GroupedSection>
    </>
  );
}

export function FilterRows({
  state,
  change,
}: {
  state: ListFilterState;
  change: ChangeFilter;
}) {
  const t = useMessages();

  const colors = useThemeColors();
  const { filter } = state;
  const { prompt: openNameDialog, dialog } = useFilterNamePrompt((name) =>
    state.editSaved(name, 'save'),
  );
  const alreadySaved = state.selectedNames.size > 0;
  const canSave = state.active && !alreadySaved;
  const saveLabel = alreadySaved
    ? t('filters.saved')
    : t('filters.saveCurrent');
  // Preserve what the keyboard typed until the sheet closes. Only valid, normalized bounds are stored.
  const [raw, setRaw] = useState({ min: filter.min, max: filter.max });
  function amountField(
    side: 'min' | 'max',
    label: string,
    placeholder: string,
  ) {
    return (
      <TextInput
        accessibilityLabel={label}
        placeholder={placeholder}
        placeholderTextColor={colors.placeholder}
        keyboardType="decimal-pad"
        style={[
          styles.input,
          { color: colors.text, backgroundColor: colors.segmentedTrack },
        ]}
        value={raw[side]}
        onChangeText={(text) => {
          setRaw((current) => ({ ...current, [side]: text }));
          change(setAmount(side, text));
        }}
      />
    );
  }
  const row = (menu: FilterMenu) => (
    <MenuField
      {...menuProps(menu, change)}
      showMenuTitle
      value={menu.value || menu.placeholder}
    />
  );
  return (
    <>
      <GroupedSection style={styles.section}>
        {row(state.category)}
        {row(state.scope)}
        {state.scope.field === 'ledgers' && (
          <View style={styles.row}>
            <Text style={[styles.label, { color: colors.text }]}>
              {t('filters.paidByMe')}
            </Text>
            <Switch
              accessibilityLabel={t('filters.paidByMe')}
              accessibilityRole="switch"
              value={filter.paidByMe}
              onValueChange={(paidByMe) =>
                change((current) => ({ ...current, paidByMe }))
              }
            />
          </View>
        )}
        <View style={styles.row}>
          <Text style={[styles.label, { color: colors.text }]}>
            {t('ledger.amount')}
          </Text>
          {amountField('min', t('filters.lowest'), t('filters.min'))}
          <Text style={{ color: colors.textMuted }}>–</Text>
          {amountField('max', t('filters.highest'), t('filters.max'))}
        </View>
        {state.currency && row(state.currency)}
        {row(state.store)}
      </GroupedSection>
      <GroupedSection style={styles.section}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={saveLabel}
          disabled={!canSave}
          accessibilityState={{ disabled: !canSave }}
          onPress={() => {
            const suggestion = [
              menuText(state.category, t),
              menuText(state.scope, t),
              filter.paidByMe && t('filters.paidByMe'),
              amountText(filter, t),
              filter.currency,
              menuText(state.store, t),
            ]
              .filter(Boolean)
              .join(t('common.listSeparator'));
            openNameDialog(cleanSyncText(suggestion));
          }}
          style={styles.row}
        >
          <Text
            style={[
              styles.label,
              { color: canSave ? colors.accent : colors.placeholder },
            ]}
          >
            {saveLabel}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('filters.clear')}
          disabled={!state.active}
          accessibilityState={{ disabled: !state.active }}
          style={styles.row}
          onPress={() => {
            setRaw({ min: '', max: '' });
            change(() => NO_FILTER);
          }}
        >
          <Text
            style={[
              styles.label,
              { color: state.active ? colors.accent : colors.placeholder },
            ]}
          >
            {t('filters.clear')}
          </Text>
        </Pressable>
      </GroupedSection>
      {dialog}
    </>
  );
}

export function FilterCapsules({
  state,
  onAmountPresented,
}: {
  state: CapsuleFilterState;
  onAmountPresented: (open: boolean) => void;
}) {
  const t = useMessages();

  const { filter, change } = state;
  function capsule(menu: FilterMenu) {
    return (
      <CapsuleMenu {...menuProps(menu, change)} text={menuText(menu, t)} />
    );
  }
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={styles.capsules}
      contentContainerStyle={styles.capsuleContent}
    >
      {capsule(state.category)}
      {capsule(state.scope)}
      {state.scope.field === 'ledgers' && (
        <CapsuleButton
          label={t('filters.paidByMe')}
          value=""
          selected={filter.paidByMe}
          onPress={() =>
            change((current) => ({ ...current, paidByMe: !current.paidByMe }))
          }
        />
      )}
      <AmountCapsule
        label={t('ledger.amount')}
        value={amountText(filter, t)}
        min={filter.min}
        max={filter.max}
        onAmount={(side, text) => change(setAmount(side, text))}
        onPresented={onAmountPresented}
      />
      {state.currency && capsule(state.currency)}
      {capsule(state.store)}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  heading: {
    fontSize: fontSizes.footnote,
    marginHorizontal: 16,
    marginBottom: 8,
  },
  savedSection: { marginBottom: 16 },
  savedRow: { flexDirection: 'row' },
  apply: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 52,
    paddingHorizontal: 16,
    gap: 8,
  },
  shrinks: { flexShrink: 1 },
  remove: { width: 48, alignItems: 'center', justifyContent: 'center' },
  section: { marginTop: 16 },
  row: {
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  label: { flex: 1, fontSize: fontSizes.body },
  input: {
    width: '25%',
    maxWidth: 100,
    minHeight: 36,
    borderRadius: radii.field,
    paddingHorizontal: 4,
    textAlign: 'center',
    fontSize: fontSizes.body,
  },
  // The first date's line follows, with no line of its own for the sort button between them.
  capsules: { marginHorizontal: -20, flexGrow: 0, marginBottom: 16 },
  capsuleContent: { gap: 8, paddingHorizontal: 20, alignItems: 'center' },
});
