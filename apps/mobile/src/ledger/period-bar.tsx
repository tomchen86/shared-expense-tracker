import { useState, type Dispatch, type SetStateAction } from 'react';
import { StyleSheet, View } from 'react-native';
import { usePeriodPreferences } from '../shell/period-preferences';
import { GlassSurface } from '../ui/glass-surface';
import { useLocale, useMessages } from '../ui/i18n/provider';
import { PeriodArrow } from '../ui/period-arrow';
import { PeriodName } from '../ui/period-name';
import { radii } from '../ui/sizes';
import type { usePeriodSwipe } from '../ui/use-period-swipe';
import { CalendarPicker } from './calendar-picker';
import {
  datesOf,
  firstRange,
  hasNext,
  onPeriod,
  optionOf,
  periodMenu,
  periodName,
  periodOf,
  periodOptions,
  stepped,
  today,
  type Dates,
  type ListPeriod,
  type Period,
} from './list-period';

/** What the period bar of a list or of Insights shows and does (LEDGER-108.4, INSIGHTS-28.3). */
export function usePeriodBar({
  list,
  setList,
  day,
  groupId,
  allName,
  customStart,
}: {
  list: ListPeriod;
  setList: Dispatch<SetStateAction<ListPeriod>>;
  /** Today, as the screen has it from useToday. */
  day: string;
  groupId: string | undefined;
  /** What all dates are called here. */
  allName: string;
  /** What Custom Range starts with; without it, this month up to today (LEDGER-112.2). */
  customStart: Dates | undefined;
}) {
  const t = useMessages();
  const locale = useLocale();
  const { preferences } = usePeriodPreferences();
  const [picker, setPicker] = useState<'month' | 'year'>();
  const { period } = list;

  const setPeriod = (next: Period) =>
    setList((current) => onPeriod(next, today(), current.range));
  function choose(id: string) {
    if (id === 'selectMonth') return setPicker('month');
    if (id === 'selectYear') return setPicker('year');
    const on = today();
    const next = periodOf(id, on, preferences.payday);
    if (next.kind !== 'custom') return setPeriod(next);
    setList(onPeriod(next, on, customStart ?? firstRange(on)));
  }

  const name = periodName(period, allName, locale);
  const options = periodOptions(t, preferences);
  const option = optionOf(options, period, day, preferences.payday);
  return {
    /** The name on the period row. */
    name,
    /** Today, the latest day a custom range can reach. */
    day,
    /** What Filters' Date offers, and what it shows (LEDGER-109.3). */
    options,
    optionName: option?.name ?? name,
    /** What the menu of the name offers (LEDGER-434.1). */
    menu: periodMenu(t, preferences),
    /** The option the period is, in both; none for an earlier month, say. */
    option: option?.id,
    choose,
    setPeriod,
    /** To the period before and after; none for a period without others of its kind. */
    steps:
      'key' in period
        ? {
            previous: () => setPeriod(stepped(period, -1)),
            next: hasNext(period, day)
              ? () => setPeriod(stepped(period, 1))
              : undefined,
          }
        : undefined,
    /** The dates of a custom range as they were chosen; none on another period. */
    range:
      period.kind === 'custom' ? (list.range ?? firstRange(day)) : undefined,
    setRange: (range: Dates) => setList((current) => ({ ...current, range })),
    /** Select Month and Select Year, to render over the screen. */
    picker: (
      <CalendarPicker
        kind={picker}
        groupId={groupId}
        period={period}
        first={datesOf(list, day)?.from ?? day}
        day={day}
        onSelect={(next) => {
          setPeriod(next);
          setPicker(undefined);
        }}
        onClose={() => setPicker(undefined)}
      />
    ),
  };
}

/** The name of the period between its two arrows. `swipe` slides the periods past each other. */
export function PeriodBar({
  bar,
  swipe,
}: {
  bar: Pick<
    ReturnType<typeof usePeriodBar>,
    'name' | 'menu' | 'option' | 'choose' | 'steps'
  >;
  swipe: ReturnType<typeof usePeriodSwipe>;
}) {
  const { steps } = bar;
  return (
    <GlassSurface style={styles.capsule}>
      {steps && (
        <PeriodArrow to="previous" onPress={() => swipe.step('previous', -1)} />
      )}
      <View style={styles.period}>
        <PeriodName
          name={bar.name}
          options={bar.menu}
          selected={bar.option}
          slideStyle={swipe.nameStyle}
          onSelect={bar.choose}
        />
      </View>
      {steps && (
        <PeriodArrow
          to="next"
          onPress={steps.next && (() => swipe.step('next', 1))}
        />
      )}
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  capsule: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    borderRadius: radii.tag,
    overflow: 'hidden',
  },
  period: { flex: 1, alignItems: 'center', overflow: 'hidden' },
});
