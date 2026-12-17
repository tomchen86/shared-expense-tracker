import {
  categoryLabels,
  displayName,
  type DisplayCategory,
} from '../categories/display';
import { formatCurrency, decimalFormat } from '../ui/i18n/formats';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import {
  GestureDetector,
  GestureHandlerRootView,
} from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  buildCategoryExpenses,
  buildInsights,
  buildRangeInsights,
  currencyDecimals,
  isLocalDate,
  isCategoryTemplate,
  type InsightChartPreference,
  type InsightCurrency,
} from '@shared-expense/domain';
import {
  calendarLabel,
  datesOf,
  today,
  type Dates,
} from '../ledger/list-period';
import { useChartType, useSaveChartType } from '../shell';
import { CategoryChart } from '../ui/category-chart';
import { DateRange } from '../ui/date-range';
import { FadeText } from '../ui/fade-text';
import { GroupedSection } from '../ui/grouped-section';
import { HeaderActions, type HeaderChoice } from '../ui/header-actions';
import { PeriodPicker } from '../ui/period-picker';
import { SegmentedControl } from '../ui/segmented-control';
import { useSidewaysDragIsNoPress } from '../ui/swipe-action';
import { useThemeColors } from '../ui/theme';
import {
  useLocale,
  useMessages,
  message as currentMessage,
} from '../ui/i18n/provider';
import { usePeriodSwipe } from '../ui/use-period-swipe';
import {
  CategoryExpensesScreen,
  type CategoryPeriod,
} from './category-expenses-screen';
import { useInsightsInput } from './use-insights-input';
import { fontSizes, circle } from '../ui/sizes';

/** Insights looks at one month, one year, or with `custom` the days from From to To (INSIGHTS-46.1). */
type Mode = 'month' | 'year' | 'custom';

const AGGREGATIONS = [
  { label: 'insights.month', value: 'month' },
  { label: 'insights.year', value: 'year' },
  { label: 'insights.custom', value: 'custom' },
] as const;

/** The first and last day of a month (YYYY-MM) or a year (YYYY), the last no later than `day`. */
function rangeOf(key: string, day: string): Dates {
  const { from, to } = datesOf(
    { period: { kind: key.length === 4 ? 'year' : 'month', key } },
    day,
  )!;
  return { from, to: to < day ? to : day };
}

/**
 * Valid dates take precedence over a month or year. The overview caps its initial dates at
 * today. A category keeps the dates it was opened with even if the phone's day changes.
 */
function startOf(
  { period, from, to }: { period?: unknown; from?: unknown; to?: unknown },
  day?: string,
): { mode: Mode; key?: string; range?: Dates } {
  const earlier = (date: string) =>
    day !== undefined && date > day ? day : date;
  if (
    typeof from === 'string' &&
    typeof to === 'string' &&
    isLocalDate(from) &&
    isLocalDate(to)
  )
    return { mode: 'custom', range: { from: earlier(from), to: earlier(to) } };
  if (typeof period === 'string' && isLocalDate(`${period}-01`))
    return { mode: 'month', key: period };
  if (typeof period === 'string' && /^\d{4}$/.test(period))
    return { mode: 'year', key: period };
  return { mode: 'month' };
}

function orderedDates(range: Dates) {
  return range.from <= range.to ? range : { from: range.to, to: range.from };
}

/** One TOTAL SPENT, then for each currency its total, your share on a group's Insights, and the comparison. */
function TotalCard({
  currencies,
  money,
  comparisonOf,
}: {
  currencies: InsightCurrency[];
  money: (amountMinor: number, currency: string) => string;
  comparisonOf: (currency: InsightCurrency) => string | undefined;
}) {
  const t = useMessages();

  const colors = useThemeColors();
  return (
    <GroupedSection style={styles.card}>
      <Text style={[styles.cardLabel, { color: colors.textMuted }]}>
        {t('insights.total')}
      </Text>
      {currencies.map((currency, row) => {
        const total = money(currency.totalMinor, currency.currency);
        const yourShare =
          currency.yourShareMinor === undefined
            ? undefined
            : money(currency.yourShareMinor, currency.currency);
        const comparison = comparisonOf(currency);
        return (
          <View
            key={currency.currency}
            accessible
            accessibilityLabel={[
              yourShare
                ? t('insights.totalAndShare', {
                    amount: total,
                    share: yourShare,
                  })
                : t('insights.totalSpoken', { amount: total }),
              comparison,
            ]
              .filter(Boolean)
              .join(' ')}
            style={row > 0 && styles.nextTotal}
          >
            <Text style={[styles.total, { color: colors.text }]}>{total}</Text>
            {yourShare && (
              <Text style={[styles.yourShare, { color: colors.text }]}>
                {t('groups.yourShare', { amount: yourShare })}
              </Text>
            )}
            {comparison && (
              <Text style={[styles.comparison, { color: colors.textMuted }]}>
                {comparison}
              </Text>
            )}
          </View>
        );
      })}
    </GroupedSection>
  );
}

/** The personal Insights, or with `group` the Insights of the `groupId` search param. */
export function InsightsScreen({ group = false }: { group?: boolean }) {
  const t = useMessages();
  const params = useLocalSearchParams<{
    groupId?: string;
    period?: string;
    from?: string;
    to?: string;
    categoryKey?: string;
    categoryName?: string;
    origin?: string;
    currency?: string;
  }>();
  const { categoryKey, categoryName, currency, groupId } = params;
  if (
    typeof categoryKey === 'string' &&
    typeof categoryName === 'string' &&
    typeof currency === 'string' &&
    currencyDecimals(currency) !== undefined
  ) {
    const { key, range } = startOf(params);
    const period = range
      ? orderedDates(range)
      : key
        ? { period: key }
        : undefined;
    if (period)
      return (
        <CategoryExpensesScreen
          group={group}
          groupId={groupId}
          categoryKey={categoryKey}
          title={displayName(
            {
              name: categoryName,
              nameTemplate:
                params.origin === 'template' && isCategoryTemplate(categoryName)
                  ? categoryName
                  : undefined,
              isUncategorized: params.origin === 'reserved',
            },
            t,
          )}
          currency={currency}
          period={period}
        />
      );
  }
  return <InsightsOverview group={group} groupId={groupId} params={params} />;
}

function InsightsOverview({
  group,
  groupId,
  params,
}: {
  group: boolean;
  groupId?: string;
  params: { period?: string; from?: string; to?: string };
}) {
  const t = useMessages();

  const colors = useThemeColors();
  const locale = useLocale();
  const input = useInsightsInput(group, groupId);
  const savedChartType = useChartType();
  const saveChartType = useSaveChartType();
  const [chosenChartType, setChosenChartType] =
    useState<InsightChartPreference>();
  const saving = useRef(false);
  const chartType = chosenChartType ?? savedChartType;
  const day = today();
  // What the URL names, as the screen opens (INSIGHTS-45.1).
  const [start] = useState(() => startOf(params, day));
  const [mode, setMode] = useState(start.mode);
  const [key, setKey] = useState(start.key);
  // The custom range as it was chosen; From can be the later day.
  const [range, setRange] = useState(
    start.range ?? rangeOf(day.slice(0, 7), day),
  );
  const { from: first, to: last } = orderedDates(range);

  const insights = useMemo(
    () => input && buildInsights({ ...input, chartPreference: chartType }),
    [input, chartType],
  );
  // The currencies of the custom range; undefined when the domain refuses it (INSIGHTS-44.1).
  const custom = useMemo(
    () =>
      input && mode === 'custom'
        ? buildRangeInsights({
            ...input,
            chartPreference: chartType,
            from: first,
            to: last,
          })
        : undefined,
    [input, mode, chartType, first, last],
  );
  const periods = (
    insights && mode !== 'custom'
      ? mode === 'month'
        ? insights.months
        : insights.years
      : []
  ).map(({ key, currencies }) => ({
    key,
    currencies,
    label: calendarLabel(key, locale),
  }));
  // A period left without expenses, or one the URL names that has none, gives way to the latest
  // one of its year, else the latest one (INSIGHTS-40.1, INSIGHTS-45.1); with no period named,
  // none is chosen yet on opening (INSIGHTS-21.2).
  const selected =
    periods.find((period) => period.key === key) ??
    periods
      .filter((period) => period.key.slice(0, 4) === key?.slice(0, 4))
      .at(-1) ??
    periods.at(-1);
  if (selected && selected.key !== key) setKey(selected.key);
  const index = selected ? periods.indexOf(selected) : -1;
  const previous = periods[index - 1];
  const next = periods[index + 1];

  const swipe = usePeriodSwipe({
    selectedKey: selected?.key,
    previous: previous?.key,
    next: next?.key,
    enabled: periods.length > 1,
    onSelect: setKey,
  });

  const dragIsNoPress = useSidewaysDragIsNoPress();

  async function chooseChartType(chosen: InsightChartPreference) {
    if (saving.current || chosen === chartType) return;
    saving.current = true;
    setChosenChartType(chosen);
    try {
      await saveChartType(chosen);
    } catch {
      Alert.alert(
        currentMessage('common.settingsError'),
        currentMessage('common.saveSettingsError'),
        [{ text: currentMessage('common.ok') }],
      );
    } finally {
      saving.current = false;
      setChosenChartType(undefined);
    }
  }
  const chartOption = (
    value: InsightChartPreference,
    label: string,
  ): HeaderChoice => ({
    label,
    selected: value === chartType,
    onPress: () => void chooseChartType(value),
  });

  const money = (amountMinor: number, currency: string) =>
    formatCurrency(amountMinor, currency, locale);
  const decimal = decimalFormat(locale);
  const percentage = decimalFormat(locale, true);
  function comparisonOf({ currency, comparison }: InsightCurrency) {
    if (!comparison || !previous) return undefined;
    const { deltaMinor, deltaPercent } = comparison;
    if (deltaPercent === null)
      return t('insights.noPrevious', { period: previous.label });
    if (deltaMinor === 0) return t('insights.same', { period: previous.label });
    return t(deltaMinor > 0 ? 'insights.more' : 'insights.less', {
      amount: money(Math.abs(deltaMinor), currency),
      period: previous.label,
      percentText: decimal.format(Math.abs(deltaPercent)),
    });
  }

  const message = (title: string, hint: string) => (
    <View style={styles.message}>
      <Text
        accessibilityRole="header"
        style={[styles.messageTitle, { color: colors.text }]}
      >
        {title}
      </Text>
      <Text style={[styles.messageHint, { color: colors.textMuted }]}>
        {hint}
      </Text>
    </View>
  );
  const step = (
    label: string,
    to: string | undefined,
    side: -1 | 1,
    icon: SymbolViewProps['name'],
  ) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: to === undefined }}
      disabled={to === undefined}
      onPress={() => to && swipe.step(to, side)}
      style={styles.step}
    >
      <SymbolView
        name={icon}
        tintColor={to === undefined ? colors.placeholder : colors.text}
        size={22}
        weight="semibold"
      />
    </Pressable>
  );

  /** Resolve the pressed position against the very data that drew the rows. Only its key travels. */
  function openCategory(
    currency: string,
    row: number,
    representative: DisplayCategory,
    period: CategoryPeriod,
  ) {
    if (!input) return;
    const currencies = buildCategoryExpenses({ ...input, ...period });
    const category = currencies?.find((item) => item.currency === currency)
      ?.categories[row];
    if (!category) return;
    router.push(
      {
        pathname: './insights',
        // Local search params decode once more than the URL parser. Preserve literal percent escapes.
        params: {
          groupId,
          ...period,
          currency,
          categoryKey: encodeURIComponent(category.key),
          categoryName: encodeURIComponent(representative.name),
          origin: representative.isUncategorized
            ? 'reserved'
            : representative.nameTemplate
              ? 'template'
              : 'literal',
        },
      },
      {
        dangerouslySingular: (_, params) => JSON.stringify(params),
      },
    );
  }

  /** The totals and the categories of the currencies of one period. */
  const page = (currencies: InsightCurrency[], period: CategoryPeriod) => (
    <>
      <TotalCard
        currencies={currencies}
        money={money}
        comparisonOf={comparisonOf}
      />
      {currencies.map((currency) => {
        const labels = categoryLabels(
          currency.categories.map((category, row) => ({
            ...category,
            id: String(row),
          })),
          t,
        );
        return (
          <View
            key={currency.currency}
            style={styles.currency}
            {...(periods.length > 1 ? {} : dragIsNoPress)}
          >
            <Text
              accessibilityRole="header"
              style={[styles.heading, { color: colors.textMuted }]}
            >
              {t('insights.categories', { currency: currency.currency })}
            </Text>
            <GroupedSection style={styles.categories}>
              <CategoryChart {...currency.chart} />
              {currency.categories.map((category, row) => {
                const amount = money(category.amountMinor, currency.currency);
                const name = labels.get(String(row))!;
                return (
                  <Pressable
                    key={row}
                    accessibilityRole="button"
                    accessibilityHint={t('insights.show')}
                    onPress={() =>
                      openCategory(currency.currency, row, category, period)
                    }
                    accessibilityLabel={t('insights.row', {
                      name,
                      amount,
                      percentText: decimal.format(category.percent),
                    })}
                    style={({ pressed }) => [
                      styles.row,
                      pressed && { backgroundColor: colors.pressedSurface },
                    ]}
                  >
                    <View
                      accessible={false}
                      style={[styles.dot, { backgroundColor: category.color }]}
                    />
                    <View style={styles.rowText}>
                      <FadeText
                        style={[styles.rowName, { color: colors.text }]}
                      >
                        {name}
                      </FadeText>
                      <Text
                        style={[styles.rowAmount, { color: colors.textMuted }]}
                      >
                        {`${amount} · ${percentage.format(category.percent / 100)}`}
                      </Text>
                    </View>
                    <Text
                      accessible={false}
                      style={{ color: colors.textMuted }}
                    >
                      ›
                    </Text>
                  </Pressable>
                );
              })}
            </GroupedSection>
          </View>
        );
      })}
    </>
  );

  const tooLarge = message(t('insights.overflowTitle'), t('insights.overflow'));
  // Whether the totals of a period show, which the chart menu is for.
  const charted =
    mode === 'custom'
      ? !!insights?.months.length && !!custom?.length
      : selected !== undefined;
  let body: ReactNode = null;
  if (input === null)
    body = (
      <Text style={[styles.messageHint, { color: colors.textMuted }]}>
        {t('groups.missing')}
      </Text>
    );
  else if (input && !insights) body = tooLarge;
  else if (insights?.months.length === 0)
    body = message(t('insights.empty'), t('insights.emptyHint'));
  else if (insights && (selected || mode === 'custom'))
    body = (
      <>
        <SegmentedControl
          label={t('insights.period')}
          options={AGGREGATIONS.map(({ value, label }) => ({
            value,
            label: t(label),
          }))}
          value={mode}
          onChange={(chosen) => {
            if (chosen === mode) return;
            setMode(chosen);
            // Custom starts on the dates of the period that was showing (INSIGHTS-46.1). Back
            // from it, the month or year its dates end in; otherwise the year of the month, or
            // the latest month of the year (INSIGHTS-29.1).
            if (chosen === 'custom') setRange(rangeOf(selected!.key, day));
            else if (mode === 'custom')
              setKey(last.slice(0, chosen === 'month' ? 7 : 4));
            else setKey(selected!.key.slice(0, 4));
          }}
        />
        {mode === 'custom' ? (
          <>
            <View style={styles.periods}>
              <DateRange
                from={range.from}
                to={range.to}
                maximumDate={day}
                onChange={setRange}
              />
            </View>
            {custom === undefined
              ? tooLarge
              : custom.length === 0
                ? message(t('insights.emptyRange'), t('insights.changeDates'))
                : page(custom, { from: first, to: last })}
          </>
        ) : (
          selected && (
            <GestureDetector gesture={swipe.pan}>
              <View collapsable={false}>
                <View style={styles.periods}>
                  {periods.length > 1 &&
                    step(t('insights.previous'), previous?.key, -1, {
                      ios: 'chevron.left',
                      android: 'chevron_left',
                    })}
                  <View style={styles.period}>
                    <Animated.View style={swipe.nameStyle}>
                      <PeriodPicker
                        kind={mode}
                        periods={periods}
                        selectedKey={selected.key}
                        onSelect={setKey}
                      />
                    </Animated.View>
                  </View>
                  {periods.length > 1 &&
                    step(t('insights.next'), next?.key, 1, {
                      ios: 'chevron.right',
                      android: 'chevron_right',
                    })}
                </View>
                <Animated.View style={swipe.pageStyle}>
                  {page(selected.currencies, { period: selected.key })}
                </Animated.View>
              </View>
            </GestureDetector>
          )
        )}
      </>
    );

  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <HeaderActions
        choices={
          charted
            ? {
                label: t('insights.chart'),
                title: t('insights.visualization'),
                icon: { ios: 'chart.bar.xaxis', android: 'bar_chart' },
                options: [
                  chartOption('auto', t('insights.auto')),
                  chartOption('donut', t('insights.donut')),
                  chartOption('bar', t('insights.bar')),
                ],
              }
            : undefined
        }
      />
      <GestureHandlerRootView style={{ flex: 1 }}>
        <GestureDetector gesture={swipe.scrollGesture}>
          <ScrollView
            contentInsetAdjustmentBehavior="automatic"
            contentContainerStyle={styles.content}
          >
            {body}
          </ScrollView>
        </GestureDetector>
      </GestureHandlerRootView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 40 },
  message: { marginTop: 48, alignItems: 'center', gap: 8 },
  messageTitle: {
    fontSize: fontSizes.title3,
    fontWeight: '700',
    textAlign: 'center',
  },
  messageHint: { fontSize: fontSizes.callout, textAlign: 'center' },
  periods: {
    marginTop: 16,
    marginBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  period: { flex: 1, alignItems: 'center', overflow: 'hidden' },
  step: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: { padding: 16, marginBottom: 12 },
  cardLabel: { fontSize: fontSizes.footnote, fontWeight: '600' },
  total: { fontSize: fontSizes.title1, fontWeight: '700', marginTop: 4 },
  nextTotal: { marginTop: 12 },
  yourShare: { fontSize: fontSizes.body, fontWeight: '600', marginTop: 2 },
  comparison: { fontSize: fontSizes.subheadline, marginTop: 4 },
  currency: { marginTop: 20 },
  heading: { fontSize: fontSizes.footnote, marginLeft: 16, marginBottom: 8 },
  categories: { paddingHorizontal: 16, paddingBottom: 8 },
  row: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
  },
  dot: circle(12),
  rowText: { flex: 1 },
  rowName: { fontSize: fontSizes.body },
  rowAmount: { fontSize: fontSizes.subheadline, marginTop: 2 },
});
