import {
  createContext,
  startTransition,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useOptimistic,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  type FlatListProps,
  type ListRenderItemInfo,
} from 'react-native';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { SymbolView } from 'expo-symbols';
import { router } from 'expo-router';
import { useListOrder, useLocalIdentity } from '../shell';
import { HintedPressable } from '../ui/button-hint';
import { DateField } from '../ui/date-field';
import { DateRange } from '../ui/date-range';
import { FadeText } from '../ui/fade-text';
import { GroupedSection } from '../ui/grouped-section';
import { HeaderSearch } from '../ui/header-search';
import type { ButtonHint } from '../ui/held-actions';
import { materialSymbolFrame } from '../ui/material-symbol-frame';
import { MenuField } from '../ui/menu-field';
import { Sheet } from '../ui/sheet';
import {
  SwipeFlatList,
  SwipeListScope,
  useListScrollGesture,
  useSidewaysDragIsNoPress,
} from '../ui/swipe-action';
import { useThemeColors } from '../ui/theme';
import {
  useLocale,
  message as currentMessage,
  useMessages,
} from '../ui/i18n/provider';
import { usePeriodSwipe } from '../ui/use-period-swipe';
import { DateHeading } from './dated-cards';
import { listHandoff, searchHandoff } from './list-handoff';
import { ORDER_NAMES, ORDER_OPTIONS, type ListOrder } from './list-order';
import {
  afterComingBack,
  datesOf,
  earlierPeriod,
  emptyPeriodName,
  insightsParams,
  monthOf,
  onPeriod,
  periodName,
  today,
} from './list-period';
import { formatItemCount } from './list-search';
import { PeriodBar, usePeriodBar } from './period-bar';
import { useToday } from './use-today';
import type { ExpenseView, GroupWithFormerMembers } from './use-expenses';
import {
  PAGE,
  useListCards,
  useListOptions,
  useListSummary,
  usePendingPayments,
} from './use-expense-list';
import { NO_FILTER, hasFilter } from './list-filter';
import { PendingPaymentCard, RepaymentCard } from './expense-card';
import {
  isPendingPayment,
  paymentsInList,
  type PendingPayment,
} from './pending-payments';
import {
  isRepayment,
  withRows,
  type RowAmongCards,
  type RepaymentRow,
} from './repayments';
import { FilterCapsules, FilterRows, SavedFilterRows } from './list-filter-ui';
import {
  useListFilter,
  useRememberedFilter,
  type ChangeFilter,
  type ListFilterState,
} from './use-list-filter';
import { fontSizes } from '../ui/sizes';

/**
 * The period of one list (LEDGER-107.3), its filter, order and search, and what they leave of
 * the list's expenses, which the list reads for what it shows (ADR-0053). A group ID names a
 * group's screen, which opens on all dates and calls them Group Total while it has no filter; the
 * expense list opens on this month. A screen with an `initialSearch` opens searching for it.
 */
export function useListPeriod(
  groupId: string | undefined,
  initialSearch?: string,
) {
  const t = useMessages();

  const inGroup = groupId !== undefined;
  const { personalSpaceId } = useLocalIdentity();
  const remembered = useRememberedFilter(groupId ?? personalSpaceId);
  const [sheetChanges, setSheetChanges] = useState(0);
  const locale = useLocale();
  const [list, setList] = useState(() => {
    const day = today();
    return onPeriod(inGroup ? { kind: 'all' } : monthOf(day), day);
  });
  // A list left on the period with today in it is on the new one when the user comes back to the
  // app after the calendar has moved on (LEDGER-146.3). Not while the app stays in front.
  const day = useToday((on) =>
    setList((current) => afterComingBack(current, on)),
  );
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [amountPopoverOpen, setAmountPopoverOpen] = useState(false);
  const { period } = list;
  const dates = datesOf(list, day);

  const { order: savedOrder, save } = useListOrder(groupId);
  const [order, showOrder] = useOptimistic(savedOrder);
  const chooseOrder = (id: string) => {
    if (id === order) return;
    const next = id as ListOrder;
    startTransition(async () => {
      showOrder(next);
      try {
        await save(next);
      } catch {
        Alert.alert(
          currentMessage('common.settingsError'),
          currentMessage('common.saveSettingsError'),
          [{ text: currentMessage('common.ok') }],
        );
      }
    });
  };
  const [searchText, setText] = useState(initialSearch ?? '');
  // The search a screen opens with looks past the filter, which is back when that search ends
  // (LEDGER-441.1).
  const [unfiltered, setUnfiltered] = useState(initialSearch !== undefined);
  const setSearchText = useCallback((text: string) => {
    setText(text);
    if (text.trim() === '') setUnfiltered(false);
  }, []);
  const sendList = listHandoff.useSend();
  const sendSearch = searchHandoff.useSend();
  const query = searchText.trim();
  const applied = unfiltered ? NO_FILTER : remembered.filter;

  // The cards are read a page at a time: more as the end of those read comes near.
  const selection = { groupId, dates, filter: applied };
  const pages = JSON.stringify([selection, order, query]);
  const [paging, setPaging] = useState({ pages, limit: PAGE });
  const limit = paging.pages === pages ? paging.limit : PAGE;
  const read = useListCards(selection, order, query, limit);
  const summary = useListSummary(selection);
  const { pending, isPending } = usePendingPayments(
    !inGroup && read.data !== undefined,
  );
  const hasPayments = paymentsInList(pending, selection, query).length > 0;
  const options = useListOptions(
    groupId,
    filtersOpen || hasFilter(remembered.filter) || amountPopoverOpen,
  );
  const shown = read.data;
  const filter = useListFilter(
    groupId,
    remembered,
    options,
    shown?.context.groups ?? NO_GROUPS,
    shown?.context.categories ?? [],
  );
  const changeInSheet: ChangeFilter = (update) =>
    filter.change(update, () => setSheetChanges((count) => count + 1));

  const bar = usePeriodBar({
    list,
    setList,
    day,
    groupId,
    allName:
      inGroup && !filter.active ? t('filters.groupTotal') : t('period.all'),
    customStart: list.range,
  });
  const { range, setPeriod } = bar;

  // An expense the user just added or put back stays in sight: one dated outside the period
  // moves the list to its month (LEDGER-117.2). The last one decides.
  const { placed } = read;
  const [seen, setSeen] = useState(placed);
  if (shown && placed !== seen) {
    setSeen(placed);
    const outside = placed.filter((id) => {
      const date = shown.placedDates.get(id);
      return (
        date !== undefined && dates && (date < dates.from || date > dates.to)
      );
    });
    const last = outside.at(-1);
    if (last) setPeriod(monthOf(shown.placedDates.get(last)!));
  }

  // The list has expenses, but none pass both its dates and its conditions, and no payment waits
  // among them (LEDGER-116.4, LEDGER-138.1).
  const empty = summary?.count === 0 && summary.any && !hasPayments;
  const earlier =
    empty && dates
      ? earlierPeriod(
          period,
          dates.from,
          summary.latestBefore === undefined ? [] : [summary.latestBefore],
        )
      : undefined;
  // What the cards are: a search's, once its cards are read, or else the period's.
  const searching = shown !== undefined && shown.query !== '';
  // The cards with the repayments among them on a group's screen (LEDGER-350.3), and the pending
  // payments on the expense list (LEDGER-716.2); none while a search is typed (LEDGER-351.1).
  const count = summary?.count;
  const rows = useMemo(
    () =>
      shown &&
      withRows(
        shown.cards,
        [
          ...shown.repayments,
          ...paymentsInList(pending, shown.selection, shown.query),
        ],
        shown.order,
        shown.complete || (count !== undefined && shown.cards.length >= count),
        inGroup ? undefined : ({ yourShare }) => yourShare,
      ),
    [shown, count, pending, inGroup],
  );

  const openFilters = () => setFiltersOpen(true);
  return {
    /**
     * The cards the list shows, in its order: the first of them, more once `more` is called. Those
     * of the period, or the ones a search matches. Undefined until they are read.
     */
    cards: shown?.cards,
    /** The cards with the repayments or the pending payments among them, as the list draws them. */
    rows: query === '' ? rows : shown?.cards,
    /** Whether the cards are those a search matches, and the search. */
    searching,
    searched: shown?.query ?? '',
    /** How many cards the list shows: the period's (`summary`) or the search's. */
    count: searching ? shown.matches : summary?.count,
    /** Reads more of the cards, while the list shows more than are read. */
    more: () => {
      const count = searching ? shown.matches : summary?.count;
      if (shown && count !== undefined && shown.cards.length < count)
        setPaging({ pages, limit: limit + PAGE });
    },
    searchText,
    setSearchText,
    /** What the search field opens with, on a screen that opens searching. */
    initialSearch,
    /** The groups with matches the search leaves out, on the expense list (LEDGER-440.1). */
    groupMatches: shown?.groupMatches ?? [],
    /** Opens one of them on the same search. */
    openGroup: (id: string) =>
      router.navigate({
        pathname: '/matched-group/[id]',
        params: { id, search: sendSearch(searchText) },
      }),
    order,
    chooseOrder,
    /**
     * The count and the totals of the period, and whether the list has expenses at all; undefined
     * until they are read for this period and filter.
     */
    summary,
    /** Whether the list has a pending payment in its period, to show with its cards or alone. */
    hasPayments,
    isPending,
    filter,
    /** Whether the filter narrows what the list shows: not in the search a screen opens with. */
    filtered: filter.active && !unfiltered,
    amountPopoverOpen,
    setAmountPopoverOpen,
    /** Changes that return a scrolled-away period row to view (LEDGER-147.4). */
    key: JSON.stringify([period, range, sheetChanges]),
    ...bar,
    /** What to say in place of the cards when the period holds none, and the way to an earlier one that does. */
    empty: empty
      ? {
          name: emptyPeriodName(list, day, locale),
          earlier: earlier && {
            name: periodName(earlier, t('period.all'), locale),
            show: () => setPeriod(earlier),
          },
        }
      : undefined,
    /** The search params that open Insights on the period and the filter. */
    insights: () => ({
      ...insightsParams(list, day),
      source: sendList({ list, filter: applied }),
    }),
    filterAction: {
      label: filter.active ? t('filters.on') : t('filters.title'),
      active: filter.active,
      onPress: openFilters,
    },
    /** Filters, to render over the list's screen. */
    filters: (
      <Filters
        filter={filter}
        change={changeInSheet}
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        bar={bar}
      />
    ),
  };
}

export type ListPeriodState = ReturnType<typeof useListPeriod>;

/** Date and its optional custom range come before the filter conditions (LEDGER-109.3). */
function Filters({
  filter,
  change,
  visible,
  onClose,
  bar,
}: {
  filter: ListFilterState;
  change: ChangeFilter;
  visible: boolean;
  onClose: () => void;
  bar: ReturnType<typeof usePeriodBar>;
}) {
  const t = useMessages();

  const { range, day, setRange } = bar;
  return (
    <Sheet
      visible={visible}
      title={t('filters.title')}
      confirm={{ label: t('common.done'), onPress: onClose }}
      onClose={onClose}
      swipeRows
    >
      <SavedFilterRows
        state={filter}
        onApply={(item) => {
          change(item);
          onClose();
        }}
      />
      <GroupedSection>
        <MenuField
          showMenuTitle
          title={t('common.date')}
          label={t('common.date')}
          value={bar.optionName}
          options={bar.options}
          selected={bar.option === undefined ? [] : [bar.option]}
          onSelect={bar.choose}
        />
        {range && (
          <>
            <DateField
              label={t('period.from')}
              value={range.from}
              maximumDate={day}
              onChange={(from) => setRange({ ...range, from })}
            />
            <DateField
              label={t('period.to')}
              value={range.to}
              maximumDate={day}
              onChange={(to) => setRange({ ...range, to })}
            />
          </>
        )}
      </GroupedSection>
      {visible && <FilterRows state={filter} change={change} />}
    </Sheet>
  );
}

/** How long what is under a custom range's dates takes to move when they appear or go (LEDGER-113.1). */
const RANGE_SHIFT = 300;

/**
 * Tells the height of the screen's title bar, which changes as a large title closes, without the list
 * rendering again each time it does.
 */
function TitleBarHeight({ onHeight }: { onHeight: (height: number) => void }) {
  const height = useHeaderHeight();
  useLayoutEffect(() => onHeight(height), [height, onHeight]);
  return null;
}

/**
 * What a PeriodList draws above its cards and for each of them. Its lists take them from here and
 * not as props, so that they only work out again which cards to draw when the expenses change,
 * not each time the screen renders.
 */
const ListParts = createContext<{
  header: ReactNode;
  row: (item: ListItem, index: number) => ReactNode;
} | null>(null);

function ListHeader() {
  return useContext(ListParts)!.header;
}

/** What a list draws under a date: an expense's card, or a row among the cards. */
type ListItem = ExpenseView | RowAmongCards;

function ListRow({ item, index }: ListRenderItemInfo<ListItem>) {
  return useContext(ListParts)!.row(item, index);
}

const renderRow = (info: ListRenderItemInfo<ListItem>) => <ListRow {...info} />;

const itemId = (item: ListItem) => item.id;

/** One array, so that a list waiting for its cards is given the same one each time. */
const NO_ITEMS: ListItem[] = [];
const NO_GROUPS: GroupWithFormerMembers[] = [];

interface PeriodListProps extends Pick<
  FlatListProps<ListItem>,
  'onScroll' | 'scrollEventThrottle' | 'refreshControl'
> {
  periods: ListPeriodState;
  /** Whether the screen can search its expenses, across all dates. */
  search?: boolean;
  /** On a pushed screen: iOS's back gesture gets the drags to the right that nothing here uses. */
  backSwipe?: boolean;
  /** What stands above the period row. */
  top?: ReactNode;
  /**
   * The total under the period row, which opens Insights: what it shows, as an ordinary line with
   * `plain`, and what a screen reader reads for it. Without it the list shows no period row.
   */
  total?: {
    value: string;
    plain?: boolean;
    accessibilityLabel: string;
    onPress?: () => void;
    /** For a total that has `onPress`. */
    hint?: ButtonHint;
    /** Hears whether no part of the total is under the header, each time that can have changed. */
    onInView?: (isInView: boolean) => void;
  };
  /** What stands under the total and stays while the periods change. */
  summary?: ReactNode;
  /**
   * What stands under the summary, or under `top` while the list shows no total: above the
   * capsules, the cards and whatever stands in their place, such as a group's notices.
   */
  below?: ReactNode;
  /** What stands in place of the cards when the list has none to show in any period. */
  message?: ReactNode;
  card: (expense: ExpenseView) => ReactNode;
  /** A group's screen: opens the details of a repayment whose row is pressed (LEDGER-370.1). */
  onRepaymentPress?: (repayment: RepaymentRow) => void;
  /** The expense list: what a tap on a pending payment's row does, and its "Dismiss". */
  onPaymentPress?: (payment: PendingPayment) => void;
  onPaymentDismiss?: (payment: PendingPayment) => void;
}

/**
 * A list of expense cards for the period or the current search. The header and the dated cards
 * scroll together. Only cards on and near the screen are drawn (LEDGER-118.2).
 */
export function PeriodList({ backSwipe, ...props }: PeriodListProps) {
  return (
    <SwipeListScope backSwipe={backSwipe}>
      <PeriodListBody {...props} />
    </SwipeListScope>
  );
}

function PeriodListBody({
  periods,
  search,
  top,
  total,
  summary,
  below,
  message,
  card,
  onRepaymentPress,
  onPaymentPress,
  onPaymentDismiss,
  refreshControl,
  onScroll,
  scrollEventThrottle,
}: Omit<PeriodListProps, 'backSwipe'>) {
  const t = useMessages();

  const colors = useThemeColors();
  const locale = useLocale();
  const { filter, filtered, searching, order, chooseOrder } = periods;
  const groups = searching ? periods.groupMatches : [];
  const clear = () => filter.change(() => NO_FILTER);
  const showCapsules = filtered || periods.amountPopoverOpen;
  const activeText = searching ? periods.searchText : '';
  const latest = useRef({ onScroll, onInView: total?.onInView });
  useLayoutEffect(() => {
    latest.current = { onScroll, onInView: total?.onInView };
  });
  // Where the list is, and where it rests: under a see-through title bar that is a negative
  // offset, which the list reports as it opens.
  const position = useRef<{ y: number; rest: number }>(undefined);
  const titleBarHeight = useRef(0);
  const rowTop = useRef<number>(undefined);
  const rowHeight = useRef(0);
  const totalTop = useRef(0);
  /** How much of the top of the list is out of sight: scrolled away, or under the title bar. */
  const outOfSight = useCallback(() => {
    const at = position.current;
    return at ? at.y + Math.min(-at.rest, titleBarHeight.current) : 0;
  }, []);
  const lookAtTotal = useCallback(
    () =>
      latest.current.onInView?.(
        outOfSight() <= (rowTop.current ?? 0) + totalTop.current,
      ),
    [outOfSight],
  );
  const scrolled = useCallback<NonNullable<typeof onScroll>>(
    (event) => {
      const { y } = event.nativeEvent.contentOffset;
      position.current = { y, rest: position.current?.rest ?? Math.min(y, 0) };
      latest.current.onScroll?.(event);
      lookAtTotal();
    },
    [lookAtTotal],
  );
  const titleBarChanged = useCallback(
    (height: number) => {
      titleBarHeight.current = height;
      lookAtTotal();
    },
    [lookAtTotal],
  );

  const list = useRef<FlatList<ListItem>>(null);
  const previous = useRef({ period: periods.key, text: activeText });
  useLayoutEffect(() => {
    const last = previous.current;
    previous.current = { period: periods.key, text: activeText };
    const at = position.current;
    if (at === undefined) return;
    // Editing or ending a search returns to the top (LEDGER-148.1). Changing dates or a condition
    // in Filters does so only with the period row entirely out of sight (LEDGER-147.4).
    if (last.text === activeText) {
      if (
        activeText ||
        last.period === periods.key ||
        rowTop.current === undefined
      )
        return;
      if (outOfSight() < rowTop.current + rowHeight.current) return;
    }
    // Animated: iOS then opens a large title that had closed, as when a finger scrolls there. A
    // jump to the same offset opens it too, and leaves the content the title's height too low.
    list.current?.scrollToOffset({ offset: at.rest, animated: true });
  }, [activeText, periods.key, outOfSight]);
  const { steps } = periods;
  const shown = periods.rows ?? NO_ITEMS;
  // One sideways swipe for the top of the list and all that slides with it (LEDGER-114.3): to the
  // right for the period before, to the left for the one after. A period with neither keeps no
  // drag, so that iOS's back gesture gets one to the right on a pushed screen.
  const swipe = usePeriodSwipe({
    selectedKey: periods.name,
    previous: steps ? 'previous' : undefined,
    next: steps?.next ? 'next' : undefined,
    enabled: steps !== undefined,
    scrollGesture: useListScrollGesture(),
    onSelect: (key) =>
      key === 'previous' ? steps?.previous() : steps?.next?.(),
  });
  // Whatever the period, a sideways drag is no press on the total or the name. The swipe sees to
  // that where there is one; where there is none, the top of the list takes the drag itself. Not
  // both: on Android, taking the drag here can cancel the swipe that has just begun.
  const dragIsNoPress = useSidewaysDragIsNoPress();

  // The dates of a custom range take their place at once. What is under them starts where it
  // was and moves to its new place, while the dates fade in or out (LEDGER-113.1).
  const hasRange = total !== undefined && periods.range !== undefined;
  const shift = useSharedValue(0);
  const rangeHeight = useRef(50);
  const hadRange = useRef(hasRange);
  useLayoutEffect(() => {
    if (hadRange.current === hasRange) return;
    hadRange.current = hasRange;
    shift.value = hasRange ? -rangeHeight.current : rangeHeight.current;
    shift.value = withTiming(0, { duration: RANGE_SHIFT });
  }, [hasRange, shift]);
  const noticeSwipe = usePanGesture(swipe.panConfig);
  const { offset } = swipe;
  const pageStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: offset.value }, { translateY: shift.value }],
  }));
  const shiftStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: shift.value }],
  }));

  // At the right of the first date's line, so it scrolls with the cards (LEDGER-122.6).
  const listLine = (
    <View style={styles.listLine}>
      {(searching || filtered) && periods.count !== undefined && (
        <Text style={[styles.matchCount, { color: colors.text }]}>
          {formatItemCount(periods.count, locale)}
        </Text>
      )}
      <MenuField
        label={t('filters.sort')}
        title={t('filters.sort')}
        value={t(ORDER_NAMES[order])}
        options={ORDER_OPTIONS.map(({ id, name }) => ({ id, name: t(name) }))}
        selected={[order]}
        onSelect={chooseOrder}
        trigger={
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            pointerEvents="none"
            style={styles.sortButton}
          >
            <SymbolView
              name={{ ios: 'arrow.up.arrow.down', android: 'swap_vert' }}
              size={18}
              style={materialSymbolFrame}
              weight="medium"
              tintColor={order === 'newest' ? colors.textMuted : colors.accent}
            />
          </View>
        }
      />
    </View>
  );

  const header = (
    <>
      {top}
      {!searching && total && (
        // Measured out here: inside, a view is laid out against the gesture detector's own.
        <View
          onLayout={(event) => {
            rowTop.current = event.nativeEvent.layout.y;
          }}
        >
          <GestureDetector gesture={swipe.pan}>
            <View
              collapsable={false}
              style={styles.overview}
              {...(steps ? {} : dragIsNoPress)}
            >
              {/* As wide as the list, so the arrows stay under the finger from month to month. */}
              <View
                onLayout={(event) => {
                  rowHeight.current = event.nativeEvent.layout.height;
                }}
              >
                <PeriodBar bar={periods} swipe={swipe} />
              </View>
              {periods.range && (
                <Animated.View
                  entering={FadeIn.duration(RANGE_SHIFT)}
                  exiting={FadeOut.duration(120)}
                  onLayout={(event) => {
                    rangeHeight.current =
                      event.nativeEvent.layout.height + styles.overview.gap;
                  }}
                >
                  <DateRange
                    from={periods.range.from}
                    to={periods.range.to}
                    maximumDate={periods.day}
                    onChange={periods.setRange}
                  />
                </Animated.View>
              )}
              <Animated.View
                style={[styles.totalPlace, pageStyle]}
                onLayout={(event) => {
                  totalTop.current = event.nativeEvent.layout.y;
                  lookAtTotal();
                }}
              >
                <TotalLine {...total} />
              </Animated.View>
              {summary && (
                <Animated.View style={[styles.summary, shiftStyle]}>
                  {summary}
                </Animated.View>
              )}
            </View>
          </GestureDetector>
        </View>
      )}
      {below}
      {showCapsules && (
        <FilterCapsules
          state={filter}
          onAmountPresented={periods.setAmountPopoverOpen}
        />
      )}
      {/* In the cards' place, under what stands above the cards (GROUPS-177.2). */}
      {!searching && (showCapsules || total) && periods.empty && (
        <GestureDetector gesture={noticeSwipe}>
          <View collapsable={false} {...(steps ? {} : dragIsNoPress)}>
            <Animated.View style={pageStyle}>
              <EmptyPeriod
                {...periods.empty}
                clear={filtered ? clear : undefined}
              />
            </Animated.View>
          </View>
        </GestureDetector>
      )}
      {message}
      {searching &&
        periods.count === 0 &&
        (periods.summary?.any || groups.length > 0) && (
          <View style={[styles.empty, groups.length > 0 && styles.beforeMore]}>
            <SymbolView
              name={{ ios: 'magnifyingglass', android: 'search' }}
              size={44}
              style={materialSymbolFrame}
              tintColor={colors.textMuted}
            />
            <Text
              accessibilityRole="header"
              style={[styles.emptyTitle, { color: colors.text }]}
            >
              {t('filters.noResults', { query: periods.searched })}
            </Text>
            {(filtered || groups.length === 0) && (
              <Text style={[styles.emptyHint, { color: colors.textMuted }]}>
                {filtered
                  ? t('filters.filteredSearch')
                  : t('filters.searchHint')}
              </Text>
            )}
            {filtered && (
              <NoticeButton label={t('filters.clear')} onPress={clear} />
            )}
          </View>
        )}
      {/*
        The cards are a list of their own inside the screen's list, which scrolls them and tells
        them where the screen is. So one view around them all slides them with the period: a view
        that moves on each card is not let go when its card leaves the screen, and scrolling
        through 2,000 expenses and back cost 260 MB more.
      */}
      <Animated.View style={searching ? undefined : pageStyle}>
        <FlatList
          data={shown}
          onEndReached={periods.more}
          keyExtractor={itemId}
          renderItem={renderRow}
        />
      </Animated.View>
      {/* After the last card: the list reads more of them as the end of those read comes near. */}
      {groups.length > 0 && shown.length === periods.count && (
        <GroupMatches
          title={
            shown.length > 0 ? t('filters.alsoGroups') : t('filters.inGroups')
          }
          groups={groups}
          onOpen={periods.openGroup}
        />
      )}
    </>
  );

  return (
    <ListParts.Provider
      value={{
        header,
        row: (item, index) => (
          <>
            <DateHeading
              item={item}
              previous={shown[index - 1]}
              // Only while the list has a card to sort (LEDGER-122.6).
              trailing={
                index === 0 && periods.cards?.length ? listLine : undefined
              }
            />
            {isRepayment(item) ? (
              <RepaymentCard
                repayment={item}
                onPress={() => onRepaymentPress?.(item)}
              />
            ) : isPendingPayment(item) ? (
              <PendingPaymentCard
                payment={item}
                onPress={() => onPaymentPress?.(item)}
                onDismiss={() => onPaymentDismiss?.(item)}
              />
            ) : (
              card(item)
            )}
          </>
        ),
      }}
    >
      {search && (
        <HeaderSearch
          placeholder={t('filters.search')}
          initialText={periods.initialSearch}
          onChangeText={periods.setSearchText}
        />
      )}
      {/* Everything is the list's header: the list is here to scroll, and for the cards' list. */}
      <TitleBarHeight onHeight={titleBarChanged} />
      <SwipeFlatList
        listRef={list}
        refreshControl={refreshControl}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        // Where the list rests under a see-through title bar is above its content, and iOS
        // scrolls there from code only with this.
        scrollToOverflowEnabled
        contentContainerStyle={styles.content}
        ListHeaderComponentStyle={styles.header}
        scrollEventThrottle={scrollEventThrottle}
        onScroll={scrolled}
        data={NO_ITEMS}
        renderItem={renderRow}
        ListHeaderComponent={ListHeader}
      />
      {periods.picker}
    </ListParts.Provider>
  );
}

/** The total under the period row: a button that opens Insights, or with no amount only its text. */
function TotalLine({
  value,
  plain,
  accessibilityLabel,
  onPress,
  hint,
}: NonNullable<PeriodListProps['total']>) {
  const t = useMessages();

  const colors = useThemeColors();
  const line = (
    <FadeText
      containerStyle={styles.shrinks}
      minFontSize={20}
      style={[plain ? styles.count : styles.amount, { color: colors.text }]}
    >
      {value}
    </FadeText>
  );
  if (!onPress)
    return (
      <View
        accessible
        accessibilityLabel={accessibilityLabel}
        style={styles.total}
      >
        {line}
      </View>
    );
  return (
    <HintedPressable
      hint={hint}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={t('filters.openInsights')}
      onPress={onPress}
      style={({ pressed }) => [styles.total, pressed && styles.pressed]}
    >
      {line}
      <Text accessible={false} style={{ color: colors.textMuted }}>
        ›
      </Text>
    </HintedPressable>
  );
}

/** The groups with matches a search on the expense list leaves out, under its cards (LEDGER-440.1). */
function GroupMatches({
  title,
  groups,
  onOpen,
}: {
  title: string;
  groups: ListPeriodState['groupMatches'];
  onOpen: (id: string) => void;
}) {
  const t = useMessages();

  const colors = useThemeColors();
  return (
    <View style={styles.groupMatches}>
      <Text
        accessibilityRole="header"
        style={[styles.groupMatchesTitle, { color: colors.text }]}
      >
        {title}
      </Text>
      {groups.map(({ id, name, count }) => (
        <NoticeButton
          key={id}
          label={t('filters.groupMatches', { name, count })}
          shown={`${name} · ${count} ›`}
          onPress={() => onOpen(id)}
        />
      ))}
    </View>
  );
}

/** The empty period or filter notice, with the nearest earlier period that has a matching card. */
function EmptyPeriod({
  name,
  earlier,
  clear,
}: {
  clear?: () => void;
  /** What the period is called. */
  name: string;
  /** An earlier period that holds expenses, and the way to it. */
  earlier?: { name: string; show: () => void };
}) {
  const t = useMessages();

  const colors = useThemeColors();
  return (
    <View style={styles.empty}>
      <SymbolView
        name={
          clear
            ? { ios: 'line.3.horizontal.decrease', android: 'filter_list' }
            : { ios: 'calendar', android: 'calendar_today' }
        }
        size={44}
        style={materialSymbolFrame}
        tintColor={colors.textMuted}
      />
      <Text
        accessibilityRole="header"
        style={[styles.emptyTitle, { color: colors.text }]}
      >
        {clear ? t('filters.noMatches') : t('filters.empty', { period: name })}
      </Text>
      {clear && (
        <>
          <Text style={[styles.emptyHint, { color: colors.textMuted }]}>
            {t('filters.filtered')}
          </Text>
          <NoticeButton label={t('filters.clear')} onPress={clear} />
        </>
      )}
      {earlier && (
        <NoticeButton
          label={t('filters.earlier', { period: earlier.name })}
          onPress={earlier.show}
        />
      )}
    </View>
  );
}

function NoticeButton({
  label,
  shown = label,
  onPress,
}: {
  label: string;
  /** What it shows, when that is not its accessibility label. */
  shown?: string;
  onPress: () => void;
}) {
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.show, pressed && styles.pressed]}
    >
      <Text style={[styles.showText, { color: colors.accent }]}>{shown}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingBottom: 112 },
  // The space above the content is the header's, so that what `top` measures of itself, as a
  // group's large title does to tell when it has scrolled away, counts from where the content
  // begins and not from 20 points below it.
  header: { paddingTop: 20 },
  overview: { marginBottom: 24, gap: 6 },
  // The sort button is taller than the date's line; it overlaps the space around the line
  // instead of making the line taller.
  listLine: {
    flexDirection: 'row',
    alignItems: 'center',
    // The count wraps where the date needs the room.
    flexShrink: 1,
    marginVertical: -14,
  },
  matchCount: { fontSize: fontSizes.subheadline, flexShrink: 1 },
  sortButton: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The place is measured, so the space above the total is not in it.
  totalPlace: { marginTop: 8 },
  total: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
  },
  shrinks: { flexShrink: 1 },
  // Apart from the total above it, as the cards are.
  summary: { marginTop: 18 },
  amount: { fontSize: fontSizes.largeTitle, fontWeight: '700' },
  count: { fontSize: fontSizes.title3, fontWeight: '600' },
  pressed: { opacity: 0.4 },
  // Room under the words for a swipe to land on.
  empty: {
    alignItems: 'center',
    paddingTop: 48,
    paddingBottom: 160,
    paddingHorizontal: 24,
    gap: 8,
  },
  emptyTitle: {
    fontSize: fontSizes.title2,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptyHint: {
    fontSize: fontSizes.callout,
    lineHeight: 22,
    textAlign: 'center',
  },
  // Without the room, as the groups with matches follow.
  beforeMore: { paddingBottom: 0 },
  show: { minHeight: 44, justifyContent: 'center', marginTop: 4 },
  showText: { fontSize: fontSizes.body, textAlign: 'center' },
  groupMatches: { alignItems: 'center', marginTop: 24 },
  groupMatchesTitle: {
    fontSize: fontSizes.title3,
    fontWeight: '600',
    textAlign: 'center',
  },
});
