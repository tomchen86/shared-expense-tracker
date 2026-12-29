import {
  categoryLabels,
  displayName,
  type DisplayCategory,
} from '../categories/display';
import {
  formatCurrency,
  decimalFormat,
  compareLabels,
} from '../ui/i18n/formats';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Alert,
  Pressable,
  FlatList,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  GestureDetector,
  GestureHandlerRootView,
  usePanGesture,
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
import { NO_FILTER, hasFilter, type ListFilter } from '../ledger/list-filter';
import { FilterCapsules } from '../ledger/list-filter-ui';
import { listHandoff } from '../ledger/list-handoff';
import {
  onPeriod,
  calendarLabel,
  type ListPeriod,
  datesOf,
  type Dates,
} from '../ledger/list-period';
import { PeriodBar, usePeriodBar } from '../ledger/period-bar';
import { useListOptions } from '../ledger/use-expense-list';
import { useToday } from '../ledger/use-today';
import type { ExpenseView } from '../ledger/use-expenses';
import { useCapsuleFilter } from '../ledger/use-list-filter';
import { useChartType, useSaveChartType, useLocalIdentity } from '../shell';
import { CategoryChart } from '../ui/category-chart';
import { DateRange } from '../ui/date-range';
import { FadeText } from '../ui/fade-text';
import { GroupedSection } from '../ui/grouped-section';
import { HeaderActions, type HeaderChoice } from '../ui/header-actions';
import { MenuFace } from '../ui/menu-face';
import { MenuField } from '../ui/menu-field';
import { useSidewaysDragIsNoPress } from '../ui/swipe-action';
import { useHeadingLook } from '../ui/heading-look';
import { useThemeColors } from '../ui/theme';
import {
  useLocale,
  useMessages,
  message as currentMessage,
} from '../ui/i18n/provider';
import { usePeriodSwipe } from '../ui/use-period-swipe';
import { rowOf, type Breakdown } from './breakdown';
import {
  CategoryExpensesScreen,
  ContributingExpense,
  type CategoryPeriod,
} from './category-expenses-screen';
import { rowHandoff } from './row-handoff';
import { useInsightsInput } from './use-insights-input';
import { fontSizes, circle } from '../ui/sizes';

type Mode = 'month' | 'year' | 'custom' | 'all';

/** The first and last date an expense can have: All Time is a range like any other here. */
const ALL_DATES: Dates = { from: '0000-01-01', to: '9999-12-31' };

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
  return { mode: period === 'all' ? 'all' : 'month' };
}

function orderedDates(range: Dates) {
  return range.from <= range.to ? range : { from: range.to, to: range.from };
}

/** One "Total Spent", then for each currency its total, your share on a group's Insights, and the comparison. */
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
              <Text style={[styles.yourShare, { color: colors.textMuted }]}>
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
    source?: string;
    row?: string;
    period?: string;
    from?: string;
    to?: string;
    categoryKey?: string;
    categoryName?: string;
    origin?: string;
    currency?: string;
  }>();
  const { categoryKey, categoryName, currency, groupId } = params;
  const row = rowHandoff.useReceived(params.row);
  const { userId } = useLocalIdentity();
  const locale = useLocale();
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
          shownPeriod={row?.period}
          filter={row?.filter}
          breakdown={row?.breakdown}
          categoryKey={categoryKey}
          title={
            row?.example && row.breakdown !== 'categories'
              ? rowOf(
                  row.example,
                  row.breakdown,
                  userId,
                  compareLabels(locale),
                  t,
                ).name
              : displayName(
                  {
                    name: categoryName,
                    nameTemplate:
                      params.origin === 'template' &&
                      isCategoryTemplate(categoryName)
                        ? categoryName
                        : undefined,
                    isUncategorized: params.origin === 'reserved',
                  },
                  t,
                )
          }
          currency={currency}
          period={period}
        />
      );
  }
  return (
    <InsightsOverview
      group={group}
      groupId={group ? groupId : undefined}
      params={params}
    />
  );
}

function InsightsOverview({
  group,
  groupId,
  params,
}: {
  group: boolean;
  groupId?: string;
  params: { source?: string; period?: string; from?: string; to?: string };
}) {
  const t = useMessages();

  const colors = useThemeColors();
  const headingLook = useHeadingLook();
  const locale = useLocale();
  // What the list whose total opened this showed (INSIGHTS-60.1); none for a URL of its own.
  const visit = listHandoff.useReceived(params.source);
  const [filter, setFilter] = useState(visit?.filter ?? NO_FILTER);
  const [amountOpen, setAmountOpen] = useState(false);
  // What the total can be broken down by: not by what the filter already leaves one of.
  const choices: { id: Breakdown; name: string }[] = [];
  if (filter.categories.length !== 1)
    choices.push({ id: 'categories', name: t('categories.singular') });
  if (filter.stores?.length !== 1)
    choices.push({ id: 'stores', name: t('ledger.store') });
  if (group) {
    if (filter.payers.length !== 1)
      choices.push({ id: 'payers', name: t('insights.paidBy') });
  } else if (filter.ledgers.length !== 1)
    choices.push({ id: 'ledgers', name: t('filters.ledger') });
  const [chosen, setChosen] = useState<Breakdown>();
  const choice = choices.find((item) => item.id === chosen) ?? choices[0];
  const breakdown = choice?.id;
  if (breakdown !== chosen) setChosen(breakdown);
  const input = useInsightsInput(group, groupId, filter, breakdown);
  const capsules = useCapsuleFilter(
    groupId,
    {
      filter,
      change: (edit) =>
        setFilter(typeof edit === 'function' ? edit : edit.filter),
    },
    useListOptions(groupId, hasFilter(filter) || amountOpen),
    input?.groups ?? [],
    input?.allCategories ?? [],
  );

  const savedChartType = useChartType();
  const saveChartType = useSaveChartType();
  const [chosenChartType, setChosenChartType] =
    useState<InsightChartPreference>();
  const saving = useRef(false);
  const chartType = chosenChartType ?? savedChartType;
  // On another day the period stays: only the lists follow the calendar (LEDGER-146.3).
  const day = useToday();
  const [start] = useState(() => startOf(params, day));
  const [list, setList] = useState<ListPeriod>(() => {
    if (visit) return visit.list;
    const { mode, key, range } = start;
    return onPeriod(
      mode === 'all' || mode === 'custom'
        ? { kind: mode }
        : { kind: mode, key: key ?? day.slice(0, 7) },
      day,
      range,
    );
  });
  const sendRow = rowHandoff.useSend();
  const { period } = list;
  const dates = datesOf(list, day);
  const bar = usePeriodBar({
    list,
    setList,
    day,
    groupId,
    allName: t('period.all'),
    // The dates shown, no later than today (INSIGHTS-46.3). Chosen again, a custom range stays.
    customStart:
      period.kind === 'custom'
        ? list.range
        : dates && { from: dates.from, to: dates.to > day ? day : dates.to },
  });
  // A month or a year is compared with the one before it that has expenses; every other period
  // is totalled as a range of dates (INSIGHTS-70.1).
  const calendar = period.kind === 'month' || period.kind === 'year';
  const key = calendar ? period.key : undefined;
  const { from, to } = dates ?? ALL_DATES;
  const insights = useMemo(
    () => input && buildInsights({ ...input, chartPreference: chartType }),
    [input, chartType],
  );
  const periods =
    (period.kind === 'year' ? insights?.years : insights?.months) ?? [];
  const selected = periods.find((item) => item.key === key);
  const previousKey =
    periods[periods.findIndex((item) => item.key === key) - 1]?.key;
  const previous = previousKey
    ? { label: calendarLabel(previousKey, locale) }
    : undefined;

  // The month or year of a URL that has no expenses gives way to one that has as the screen opens
  // (INSIGHTS-45.2). After that only expenses changing does it: a period that had some and has
  // none left, with the same filter (INSIGHTS-40.3).
  const [seen, setSeen] = useState<{
    list: ListPeriod;
    filter: ListFilter;
    populated: boolean;
  }>();
  const populated = selected !== undefined;
  const same = seen?.list === list && seen.filter === filter;
  if (input?.ready && insights && !(same && seen.populated === populated)) {
    setSeen({ list, filter, populated });
    const opening = seen === undefined && visit === undefined;
    // A URL without a period opens on the latest month (INSIGHTS-21.2).
    const latest = opening && start.key === undefined;
    if (calendar && (latest || (!populated && (opening || same)))) {
      const sameYear = periods.filter(
        (item) => item.key.slice(0, 4) === key?.slice(0, 4),
      );
      const next = (latest ? undefined : sameYear.at(-1)) ?? periods.at(-1);
      if (next) bar.setPeriod({ kind: period.kind, key: next.key });
    }
  }
  const rangeTotals = useMemo(
    () =>
      input && !calendar && insights
        ? buildRangeInsights({ ...input, chartPreference: chartType, from, to })
        : undefined,
    [input, calendar, insights, chartType, from, to],
  );
  const currencies = calendar ? (selected?.currencies ?? []) : rangeTotals;
  const hasExpenses = !!currencies?.length;
  // The expenses themselves, once there is nothing left to break the total down by (INSIGHTS-68.1).
  const cards = useMemo(() => {
    if (!input || breakdown || !hasExpenses) return [];
    const totals = buildCategoryExpenses({
      ...input,
      ...(key ? { period: key } : { from, to }),
    });
    const ids = new Set(
      totals?.flatMap((item) =>
        item.categories.flatMap((category) =>
          category.expenses.map((expense) => expense.id),
        ),
      ),
    );
    return input.expenses.filter((expense) => ids.has(expense.id));
  }, [breakdown, hasExpenses, from, to, input, key]);
  const { steps } = bar;
  const swipe = usePeriodSwipe({
    selectedKey: bar.name,
    previous: steps ? 'previous' : undefined,
    next: steps?.next ? 'next' : undefined,
    enabled: steps !== undefined,
    onSelect: (key) =>
      key === 'previous' ? steps?.previous() : steps?.next?.(),
  });
  const pageSwipe = usePanGesture(swipe.panConfig);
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
  /** Resolve the pressed position against the very data that drew the rows. Only its key travels. */
  function openCategory(
    currency: string,
    row: number,
    representative: DisplayCategory,
    period: CategoryPeriod,
  ) {
    if (!input?.ready || !breakdown) return;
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
          row: sendRow({
            period: list.period,
            filter,
            breakdown,
            example: category.expenses[0],
          }),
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
      {choice && choices.length > 1 ? (
        <MenuField
          sheet
          showMenuTitle
          label={t('insights.breakdown')}
          title={t('insights.breakdown')}
          value={choice.name}
          selected={[choice.id]}
          options={choices}
          onSelect={(id) => setChosen(id as Breakdown)}
          trigger={<MenuFace style={styles.name}>{choice.name}</MenuFace>}
        />
      ) : (
        <Text
          accessibilityRole="header"
          style={[styles.name, styles.onlyName, { color: colors.text }]}
        >
          {choice?.name ?? t('ledger.expenses')}
        </Text>
      )}
      {breakdown &&
        currencies.map((currency) => {
          const heading = t(`insights.${breakdown}`, {
            currency: currency.currency,
          });
          const labels =
            breakdown === 'categories' &&
            categoryLabels(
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
              {...(steps ? {} : dragIsNoPress)}
            >
              <View
                accessible
                accessibilityRole="header"
                accessibilityLabel={heading}
                style={styles.heading}
              >
                {currencies.length > 1 && (
                  // The view around it is the heading.
                  <Text style={[headingLook, styles.code]}>
                    {currency.currency}
                  </Text>
                )}
              </View>
              <GroupedSection style={styles.categories}>
                <CategoryChart {...currency.chart} />
                {currency.categories.map((category, row) => {
                  const amount = money(category.amountMinor, currency.currency);
                  const name = labels
                    ? labels.get(String(row))!
                    : category.name;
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
                        style={[
                          styles.dot,
                          { backgroundColor: category.color },
                        ]}
                      />
                      <View style={styles.rowText}>
                        <FadeText
                          style={[styles.rowName, { color: colors.text }]}
                        >
                          {name}
                        </FadeText>
                        <Text
                          style={[
                            styles.rowAmount,
                            { color: colors.textMuted },
                          ]}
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
  const charted = !!(insights && currencies?.length && breakdown);
  let body: ReactNode = null;
  if (input === null)
    body = (
      <Text style={[styles.messageHint, { color: colors.textMuted }]}>
        {t('groups.missing')}
      </Text>
    );
  else if (input && !insights) body = tooLarge;
  else if (insights && !visit && !insights.months.length)
    body = message(t('insights.empty'), t('insights.emptyHint'));
  else if (insights)
    body = (
      <>
        <GestureDetector gesture={swipe.pan}>
          <View
            collapsable={false}
            style={styles.controls}
            {...(steps ? {} : dragIsNoPress)}
          >
            <PeriodBar bar={bar} swipe={swipe} />
            {bar.range && (
              <DateRange
                {...bar.range}
                maximumDate={day}
                onChange={bar.setRange}
              />
            )}
          </View>
        </GestureDetector>
        {(capsules.active || amountOpen) && (
          <FilterCapsules state={capsules} onAmountPresented={setAmountOpen} />
        )}
        <GestureDetector gesture={pageSwipe}>
          <View collapsable={false} {...(steps ? {} : dragIsNoPress)}>
            <Animated.View style={swipe.pageStyle}>
              {!currencies
                ? tooLarge
                : !currencies.length
                  ? message(t('insights.emptyRange'), t('insights.changeDates'))
                  : page(currencies, key ? { period: key } : { from, to })}
            </Animated.View>
          </View>
        </GestureDetector>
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
          <FlatList<ExpenseView>
            contentInsetAdjustmentBehavior="automatic"
            contentContainerStyle={styles.content}
            ListHeaderComponent={body ?? undefined}
            data={cards}
            keyExtractor={(item) => item.id}
            renderItem={({ item, index }) => (
              <SwipeCard swipe={swipe}>
                <ContributingExpense
                  expense={item}
                  previous={cards[index - 1]}
                  group={group}
                />
              </SwipeCard>
            )}
          />
        </GestureDetector>
      </GestureHandlerRootView>
      {bar.picker}
    </SafeAreaView>
  );
}

function SwipeCard({
  swipe,
  children,
}: {
  swipe: ReturnType<typeof usePeriodSwipe>;
  children: ReactNode;
}) {
  const pan = usePanGesture(swipe.panConfig);
  return (
    <GestureDetector gesture={pan}>
      <Animated.View collapsable={false} style={swipe.pageStyle}>
        {children}
      </Animated.View>
    </GestureDetector>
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
  controls: { gap: 8, marginBottom: 16 },
  name: { fontSize: fontSizes.title3, fontWeight: '600' },
  onlyName: { textAlign: 'center' },
  card: { padding: 16, marginBottom: 12 },
  cardLabel: { fontSize: fontSizes.footnote, fontWeight: '600' },
  total: { fontSize: fontSizes.title1, fontWeight: '700', marginTop: 4 },
  nextTotal: { marginTop: 12 },
  yourShare: { fontSize: fontSizes.body, marginTop: 2 },
  comparison: { fontSize: fontSizes.subheadline, marginTop: 4 },
  currency: { marginTop: 20 },
  heading: { minHeight: 8, marginLeft: 16 },
  code: { marginBottom: 8 },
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
