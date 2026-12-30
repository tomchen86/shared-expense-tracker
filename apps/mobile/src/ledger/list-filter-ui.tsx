import { useMessages } from '../ui/i18n/provider';
import type { Translate } from '../ui/i18n';
import { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { cleanSyncText } from '@shared-expense/domain';
import { FadeText } from '../ui/fade-text';
import {
  AmountCapsule,
  CapsuleButton,
  CapsuleMenu,
} from '../ui/filter-capsules';
import { GroupedSection, useRowFill } from '../ui/grouped-section';
import { SectionHeading } from '../ui/section-heading';
import { materialSymbolFrame, symbolScale } from '../ui/material-symbol-frame';
import { MenuField } from '../ui/menu-field';
import { SwipeAction, useCloseSwipeRows } from '../ui/swipe-action';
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
import { Switch } from '../ui/switch';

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
  const rowFill = useRowFill();
  const closeRows = useCloseSwipeRows();
  if (!state.savedFilters.length) return null;
  return (
    <>
      <SectionHeading style={styles.heading}>
        {t('filters.savedHeading')}
      </SectionHeading>
      <GroupedSection style={styles.savedSection}>
        {state.savedFilters.map((item) => {
          const { name } = item;
          const selected = state.selectedNames.has(name);
          return (
            <SwipeAction
              key={name}
              icon={{ ios: 'trash.fill', android: 'delete' }}
              accessibilityLabel={t('common.delete')}
              // Until the deletion is saved, and for good when it cannot be (LEDGER-448.1).
              staysInList
              onPress={() => state.editSaved(name, 'delete')}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('filters.apply', { name })}
                accessibilityState={{ selected }}
                accessibilityActions={[
                  { name: 'delete', label: t('common.delete') },
                ]}
                onAccessibilityAction={(event) => {
                  if (event.nativeEvent.actionName !== 'delete') return;
                  closeRows();
                  state.editSaved(name, 'delete');
                }}
                onPress={() => {
                  closeRows();
                  onApply(item);
                }}
                style={({ pressed }) => [
                  styles.apply,
                  { backgroundColor: rowFill },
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
                    style={materialSymbolFrame}
                    tintColor={colors.accent}
                  />
                )}
              </Pressable>
            </SwipeAction>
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
  const stacked = useWindowDimensions().fontScale > 1.3;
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
          stacked ? styles.fill : styles.inlineInput,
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
  const bounds = (
    <>
      {amountField('min', t('filters.lowest'), t('filters.min'))}
      <Text style={{ color: colors.textMuted }}>–</Text>
      {amountField('max', t('filters.highest'), t('filters.max'))}
    </>
  );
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
            <Text style={[styles.label, styles.fill, { color: colors.text }]}>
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
        <View style={[styles.row, stacked && styles.stacked]}>
          <Text
            style={[
              styles.label,
              !stacked && styles.fill,
              { color: colors.text },
            ]}
          >
            {t('ledger.amount')}
          </Text>
          {stacked ? <View style={styles.bounds}>{bounds}</View> : bounds}
        </View>
        {state.currency && row(state.currency)}
        {row(state.store)}
      </GroupedSection>
      <View style={styles.section}>
        <EndAction
          label={saveLabel}
          disabled={!canSave}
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
        />
        <EndAction
          label={t('filters.remove')}
          icon={{ ios: 'minus.circle', android: 'do_not_disturb_on' }}
          disabled={!state.active}
          onPress={() => {
            setRaw({ min: '', max: '' });
            change(() => NO_FILTER);
          }}
        />
      </View>
      {dialog}
    </>
  );
}

/** One of the two actions at the end of Filters: centered, with no card around it (LEDGER-445.1). */
function EndAction({
  label,
  icon,
  disabled,
  onPress,
}: {
  label: string;
  icon?: SymbolViewProps['name'];
  disabled: boolean;
  onPress: () => void;
}) {
  const colors = useThemeColors();
  const { fontScale } = useWindowDimensions();
  const color = disabled ? colors.textMuted : colors.accent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      accessibilityState={{ disabled }}
      onPress={onPress}
      style={({ pressed }) => [styles.endAction, pressed && styles.pressed]}
    >
      {icon && (
        <SymbolView
          name={icon}
          size={fontSizes.body * symbolScale(fontScale)}
          style={materialSymbolFrame}
          tintColor={color}
        />
      )}
      <Text style={[styles.endActionText, { color }]}>{label}</Text>
    </Pressable>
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
  heading: { marginHorizontal: 16, marginBottom: 8 },
  savedSection: { marginBottom: 16 },
  apply: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 52,
    paddingHorizontal: 16,
    gap: 8,
  },
  shrinks: { flexShrink: 1 },
  section: { marginTop: 16 },
  row: {
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  label: { fontSize: fontSizes.body },
  fill: { flex: 1 },
  stacked: { flexDirection: 'column', alignItems: 'stretch' },
  bounds: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  endAction: {
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  endActionText: {
    flexShrink: 1,
    fontSize: fontSizes.body,
    textAlign: 'center',
  },
  pressed: { opacity: 0.6 },
  inlineInput: { width: '25%', maxWidth: 100 },
  input: {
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
