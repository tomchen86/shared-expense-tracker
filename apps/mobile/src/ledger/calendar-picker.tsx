import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocale, useMessages } from '../ui/i18n/provider';
import { monthOnly } from '../ui/i18n/months';
import { MenuFace } from '../ui/menu-face';
import { MenuField } from '../ui/menu-field';
import { PeriodArrow } from '../ui/period-arrow';
import { PeriodPicker } from '../ui/period-picker';
import { fontSizes, radii } from '../ui/sizes';
import { useThemeColors } from '../ui/theme';
import { readListYears } from './expense-list';
import { calendarLabel, type Period } from './list-period';
import { useExpenseRead } from './use-expenses';

interface CalendarPickerProps {
  /** Which picker is open. */
  kind: 'month' | 'year' | undefined;
  /** The group whose list the years are of; without it, the expense list. */
  groupId: string | undefined;
  /** The period shown, marked when it is one of the choices. */
  period: Period;
  /** The first day of the period shown, whose year Select Month opens on. */
  first: string;
  day: string;
  onSelect: (period: Period) => void;
  onClose: () => void;
}

/** Select Month and Select Year (LEDGER-435.1 to LEDGER-437.1). */
export function CalendarPicker({
  kind,
  groupId,
  onClose,
  ...choices
}: CalendarPickerProps) {
  const t = useMessages();
  const { data: years } = useExpenseRead(
    JSON.stringify(['years', groupId]),
    (database, identity) => readListYears(database, identity, groupId),
    { enabled: kind !== undefined },
  );
  return (
    <PeriodPicker
      title={t(kind === 'month' ? 'period.selectMonth' : 'period.selectYear')}
      visible={kind !== undefined && years !== undefined}
      onClose={onClose}
    >
      {kind && years && (
        <Choices
          {...choices}
          kind={kind}
          years={years.length > 0 ? years : [choices.day.slice(0, 4)]}
        />
      )}
    </PeriodPicker>
  );
}

function Choices({
  kind,
  years,
  period,
  first,
  day,
  onSelect,
}: Pick<CalendarPickerProps, 'period' | 'first' | 'day' | 'onSelect'> & {
  kind: 'month' | 'year';
  /** Newest first. */
  years: string[];
}) {
  const t = useMessages();
  const locale = useLocale();
  // The year whose months show, once the user has moved to another.
  const [moved, setMoved] = useState<string>();
  const year =
    years.find((item) => item === moved) ??
    years.find((item) => item <= first.slice(0, 4)) ??
    years[years.length - 1];
  const at = years.indexOf(year);
  const moveTo = (next: string | undefined) =>
    next === undefined ? undefined : () => setMoved(next);
  const keys =
    kind === 'year'
      ? years
      : Array.from(
          { length: 12 },
          (_, month) => `${year}-${String(month + 1).padStart(2, '0')}`,
        );
  return (
    <>
      {kind === 'month' && (
        <View style={styles.year}>
          <PeriodArrow to="previous" onPress={moveTo(years[at + 1])} />
          <View style={styles.menu}>
            <MenuField
              sheet
              showMenuTitle
              label={t('period.selectYear')}
              title={t('period.selectYear')}
              value={calendarLabel(year, locale)}
              options={years.map((id) => ({
                id,
                name: calendarLabel(id, locale),
              }))}
              selected={[year]}
              onSelect={setMoved}
              trigger={
                <MenuFace style={styles.yearName}>
                  {calendarLabel(year, locale)}
                </MenuFace>
              }
            />
          </View>
          <PeriodArrow to="next" onPress={moveTo(years[at - 1])} />
        </View>
      )}
      <View style={styles.grid}>
        {keys.map((key) => (
          <Choice
            key={key}
            name={calendarLabel(key, locale)}
            shown={
              kind === 'year'
                ? calendarLabel(key, locale)
                : monthOnly(Number(key.slice(5)), t, true)
            }
            selected={period.kind === kind && period.key === key}
            // A year with an expense can be chosen even when it is still to come.
            disabled={kind === 'month' && key > day.slice(0, 7)}
            onPress={() => onSelect({ kind, key })}
          />
        ))}
      </View>
    </>
  );
}

function Choice({
  name,
  shown,
  selected,
  disabled,
  onPress,
}: {
  /** What a screen reader reads: the whole name of the period. */
  name: string;
  shown: string;
  selected: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.choice,
        selected && {
          backgroundColor: colors.pressedSurface,
          borderColor: colors.accent,
        },
        pressed && styles.pressed,
      ]}
    >
      {/* Three across at every text size (LEDGER-435.1), so large text shrinks to its third. */}
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        style={[
          styles.choiceName,
          { color: disabled ? colors.placeholder : colors.text },
        ]}
      >
        {shown}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  year: { flexDirection: 'row', alignItems: 'center' },
  menu: { flex: 1 },
  yearName: { fontSize: fontSizes.body, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', padding: 8 },
  choice: {
    width: '33.33%',
    minHeight: 48,
    padding: 8,
    borderWidth: 2,
    borderColor: 'transparent',
    borderRadius: radii.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceName: { fontSize: fontSizes.body, textAlign: 'center' },
  pressed: { opacity: 0.4 },
});
