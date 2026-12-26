import { displayName } from '../categories/display';
import { formatCurrency } from '../ui/i18n/formats';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Alert } from 'react-native';
import { router, useNavigation } from 'expo-router';
import { useIsFocused, usePreventRemove } from 'expo-router/react-navigation';
import { phoneSettings } from '../ui/use-display-locale';
import {
  categoryNameKey,
  currencyCodes,
  formatAmount,
  isLocalDate,
  merchantCategory,
  parseAmount,
  tidyStoreName,
  toLocalDate,
} from '@shared-expense/domain';
import {
  createCategory,
  isUncategorizedCategory,
  listCategories,
  type Category,
} from '../categories';
import {
  isReadOnlyGroup,
  listEveryMember,
  listGroups,
  type Group,
  type GroupMember,
  type ListedMember,
} from '../groups';
import { useLocalDatabase, useLocalIdentity } from '../shell';
import {
  useLocale,
  useMessages,
  message as currentMessage,
} from '../ui/i18n/provider';
import { subscribeToAppliedEvents } from '../sync/apply';
import { SyncEventTooLargeError, unstampedExpenseUnits } from '../sync/records';
import {
  ArchivedExpenseError,
  ReadOnlyCopyError,
  categoryForStore,
  listRecentStores,
  readExpenseToEdit,
  sameStore,
  saveExpense,
  type Expense,
  type ExpenseUnits,
  type RecentStores,
  type Store,
} from './expenses';
import { formatBalance } from '../groups/format-balance';
import { normalizeAmount } from './list-filter';
import { paymentDraft } from './payment-draft';
import { dismissPayment, type PaymentToEnter } from './pending-payments';
import {
  holdsNoAmount,
  paidTotal,
  payerPayments,
  storedPayers,
  typedPaid,
  type PayerDraft,
} from './payer-amounts';
import type { PersonalItems } from './personal-items';
import { doubtAbout } from './scanned-items';
import type { ScannedStore } from './scanned-store';
import {
  ITEM_LIMIT,
  LEFT_OVER_NAMES,
  WAY_NAMES,
  sameShares,
  splitShares,
  typedPercentage,
  type AmountSplit,
  type ExpenseSplit,
  type ItemSplit,
  type LeftOverSplit,
  type LeftOverWay,
  type SplitBy,
  type SplitWay,
} from './split';
import type { TotalNotice } from './payer-fields';

export interface LoadedForm {
  categories: Category[];
  groups: Group[];
  /**
   * Every group's members and former members, in the order `listEveryMember` gives: the
   * members in the order of Members, and a member added or added back after a removal after
   * the former members already removed. The form names a former member by their stored name
   * (LEDGER-47.5, LEDGER-249.1), and keeps listing a member removed while it was open where
   * they were (LEDGER-412.1).
   */
  everyMember: ListedMember[];
  initialGroupId?: string;
  expense?: Expense;
  /** The way `expense` has (LEDGER-287.5), read with it. */
  split?: ExpenseSplit;
  /** What `expense`, a personal one, keeps of its receipt (LEDGER-635.1), read with it. */
  personalItems?: PersonalItems;
  /** The units the record of a shared ledger's expense held when `expense` was read. */
  units?: ExpenseUnits;
}

/**
 * What `begin` reads from the local data, once a read has ended: a read that ends after a
 * later one has begun changes nothing. With it, how to begin a read, and how to wait for the
 * last one, whose answer or failure is the one that shows.
 */
function useLatestRead<T>(begin: () => Promise<T>) {
  const [value, setValue] = useState<T>();
  const [error, setError] = useState<unknown>();
  const latest = useRef<Promise<T>>(undefined);
  const read = useCallback(() => {
    const request = begin();
    latest.current = request;
    request.then(
      (answer) => {
        if (latest.current === request) setValue(() => answer);
      },
      (failure: unknown) => {
        if (latest.current === request) setError(failure);
      },
    );
    return request;
  }, [begin]);
  const last = useCallback(async () => {
    let request: Promise<T>;
    do {
      request = latest.current!;
      await request.catch(() => undefined);
    } while (request !== latest.current);
    return request;
  }, []);
  if (error) throw error;
  return [value, read, last] as const;
}

/**
 * What the form shows from the local data, read again each time it comes back into focus. The
 * recent stores are read apart from the rest: they alone follow a sync while the form is
 * open, whichever ledger it changes (SYNC-390.4, LEDGER-591.1).
 */
export function useExpenseFormData(
  expenseId: string | undefined,
  initialGroupId: string | undefined,
) {
  const database = useLocalDatabase();
  const focused = useIsFocused();
  const readForm = useCallback(() => {
    return Promise.all([
      listCategories(database),
      expenseId ? readExpenseToEdit(database, expenseId) : undefined,
      listGroups(database),
      listEveryMember(database),
    ]).then(([categories, toEdit, groups, everyMember]) => {
      // The form edits no expense that is in the trash.
      const { expense, units, split, personalItems } =
        toEdit?.expense.trashOrder === undefined ? { ...toEdit } : {};
      return {
        categories,
        expense,
        units,
        split,
        personalItems,
        groups,
        everyMember,
        initialGroupId: groups.find(
          (group) => group.id === initialGroupId && !isReadOnlyGroup(group),
        )?.id,
      };
    });
  }, [database, expenseId, initialGroupId]);
  const [loaded, read, lastRead] = useLatestRead<LoadedForm>(readForm);
  const [recentStores, readStores] = useLatestRead(
    useCallback(() => listRecentStores(database), [database]),
  );
  useEffect(() => {
    void read();
    void readStores();
  }, [read, readStores, focused]);
  useEffect(
    () => subscribeToAppliedEvents(database, () => void readStores()),
    [database, readStores],
  );
  return {
    loaded,
    recentStores,
    lastRead,
    reread: read,
  };
}

export type ExpenseFormProps = LoadedForm & {
  /** The payment that New Expense opened from (LEDGER-730.1), as it was then (LEDGER-737.1). */
  payment?: PaymentToEnter;
  /** The stores used recently, which the Store row and the Store sheet list (LEDGER-253.7). */
  recentStores: RecentStores;
  /** What the last read brings, once none that began later is still to end. */
  lastRead: () => Promise<LoadedForm>;
  reread: () => Promise<LoadedForm>;
};

/** `texts` without what was typed for `id`. */
function without(texts: ReadonlyMap<string, string>, id: string) {
  const rest = new Map(texts);
  rest.delete(id);
  return rest;
}

/** The sharers who do not share what is left over: nobody, once that would leave nobody to share it (LEDGER-294.1). */
const skipsAmong = (participants: string[], skips: string[]) =>
  participants.every((id) => skips.includes(id)) ? [] : skips;

/**
 * What a save keeps with a split By amount or By item, as text to compare, whatever the
 * split's order (LEDGER-59.6).
 */
const keptText = (participants: string[], kept: AmountSplit | ItemSplit) =>
  JSON.stringify([
    kept.leftOver,
    participants
      .map((id, index) => [
        id,
        'amounts' in kept ? kept.amounts[index] : 0,
        !kept.between || kept.between.includes(id),
        kept.percentages?.[index],
      ])
      .sort(),
    'items' in kept
      ? [
          kept.discountMinor,
          ...kept.items.map((item) => [
            item.name,
            item.amountMinor,
            item.people && [...item.people].sort(),
          ]),
        ]
      : [],
  ]);

/** An item on the form (LEDGER-300.3): the text of its fields, and its people, none while it is for everyone (LEDGER-301.1). */
export interface ItemDraft {
  /** Which item it is, kept while the items before it are removed. */
  key: number;
  name: string;
  amount: string;
  people: string[];
  /** Whether a scan put it on the form (LEDGER-617.1). */
  isScanned?: boolean;
  /** Whether that was the scan of a receipt that read no name for it (LEDGER-618.1). */
  isUnnamed?: boolean;
}

/** `people` in the split's order, or none once that is everyone in the split, or nobody (LEDGER-301.1). */
const itemPeople = (participants: string[], people: string[]) => {
  const kept = participants.filter((id) => people.includes(id));
  return kept.length === participants.length ? [] : kept;
};

/**
 * Whether what the discount field holds counts: a personal expense has no discount without an item,
 * and its form does not show the field then (LEDGER-633.1, LEDGER-615.2).
 */
export const hasDiscount = (draft: {
  split: boolean;
  items: readonly ItemDraft[];
}) => draft.split || draft.items.length > 0;

type TextField = 'amount' | 'title' | 'note' | 'date';

/**
 * Who gave each of these last, while the user or a scanned receipt has (LEDGER-581.2); the items go
 * with their discount (LEDGER-616.1), and the store only the user's (LEDGER-661.1).
 */
export type GivenBy = {
  [field in TextField | 'items']?: 'user' | 'scan';
} & { store?: 'user' };

/** The currency a new expense starts in: the region's, or USD when the app has no format for it. */
export function defaultCurrency() {
  const { currency } = phoneSettings();
  const available = currencyCodes();
  return (
    available.find((code) => code === currency) ??
    available.find((code) => code === 'USD')!
  );
}

/** The draft on the form: what it holds, what can be chosen, and saving it. */
export function useExpenseForm({
  payment,
  categories,
  expense,
  units,
  split,
  personalItems: storedItems,
  groups,
  everyMember,
  recentStores,
  initialGroupId,
  lastRead,
  reread,
}: ExpenseFormProps) {
  const t = useMessages();

  const database = useLocalDatabase();
  const identity = useLocalIdentity();
  const locale = useLocale();
  const groupLocked = !!expense && expense.spaceId !== identity.personalSpaceId;
  const today = toLocalDate(
    new Date(),
    Intl.DateTimeFormat().resolvedOptions().timeZone,
  );
  /**
   * You as the only payer of a group's expense (LEDGER-50.6), or nobody outside a group.
   * `among` are the groups as they were read last.
   */
  function yourPayer(
    groupId: string | undefined,
    among = groups,
  ): PayerDraft[] {
    const yours = among
      .find((item) => item.id === groupId)
      ?.members.find((member) => member.userId === identity.userId);
    return yours ? [{ id: yours.id, paid: '' }] : [];
  }
  /** Every member the group has in `among`, in the order of Members (LEDGER-50.6). */
  const everyone = (groupId: string | undefined, among = groups) =>
    among
      .find((item) => item.id === groupId)
      ?.members.map((member) => member.id) ?? [];
  /** The members `draft` has listed, then those its group has now that it has not listed yet. */
  const listedAfterRead = (draft: {
    groupId: string | undefined;
    listedMembers: string[];
  }) => [
    ...draft.listedMembers,
    ...everyone(draft.groupId).filter(
      (id) => !draft.listedMembers.includes(id),
    ),
  ];
  const [initial] = useState(() => {
    const groupId = groupLocked ? expense.spaceId : initialGroupId;
    const spaceId = groupId ?? identity.personalSpaceId;
    const currency = expense?.currency ?? defaultCurrency();
    const sharers = groupLocked
      ? expense.shares.map((share) => share.participant)
      : everyone(groupId);
    // What a group's expense split By amount or By item is stored with (LEDGER-55.5).
    const byAmount = groupLocked ? split?.byAmount : undefined;
    const byItem = groupLocked ? split?.byItem : undefined;
    const kept = byAmount ?? byItem;
    // The items and the discount, By item's or a personal expense's (LEDGER-636.1).
    const opensWith = byItem ?? storedItems;
    const categoryId =
      expense?.category.id ??
      categories.find(
        (category) => category.spaceId === spaceId && !category.isArchived,
      )!.id;
    return {
      split: !!groupId,
      groupId,
      // The read of the group that was chosen last, until the form has that group.
      groupRead: undefined as Promise<LoadedForm> | undefined,
      // The members the form has listed for its group, in the order it listed them: those
      // the group had when it was chosen, or when the form opened, in the order of Members,
      // then those each read since added after them. On this form each stays one, in their
      // place, though an event applied since removes them (LEDGER-412.1).
      listedMembers: everyone(groupId),
      // The payers in the order they pay, each with the text of their amount field
      // (LEDGER-48.3, LEDGER-249.1).
      payers: groupLocked
        ? storedPayers(expense.payments, expense.amountMinor, expense.currency)
        : yourPayer(groupId),
      participants: sharers,
      // The way chosen, which a group's expense opens with (LEDGER-55.5). While it is
      // undefined, the expense had no way and none was chosen from the list since.
      way: groupLocked ? split?.way : ('equally' as SplitWay | undefined),
      // The text of each sharer's percentage field, by their ID (LEDGER-283.2): a Map,
      // because another phone's member can have an ID such as `constructor`.
      percentages: new Map(
        groupLocked && split
          ? split.percentages.map((percentage, index) => [
              expense.shares[index].participant,
              String(percentage),
            ])
          : [],
      ),
      // Whether the user has begun on the percentage fields (LEDGER-285.3): Edit Expense's
      // own percentages count, and so does any change to a field since the form opened or
      // since LEDGER-50.6 last dropped their text. Nothing undoes it but that drop.
      percentagesBegun: groupLocked && !!split && split.percentages.length > 0,
      // By amount: the text of each sharer's amount field (LEDGER-291.1), how what the
      // amounts leave is split (LEDGER-293.3), the sharers who do not share it, nobody at
      // first (LEDGER-294.1), and the text of each sharer's field for a percentage of it
      // (LEDGER-295.1). An amount of 0 was not stored, and its field is empty.
      amounts: new Map(
        sharers.flatMap((id, index): [string, string][] =>
          byAmount?.amounts[index]
            ? [[id, formatAmount(byAmount.amounts[index], currency)!]]
            : [],
        ),
      ),
      // By item: each item's fields and people (LEDGER-300.3, LEDGER-301.1), an amount of 0
      // with an empty field; the item Add Item added last, whose name field takes focus as it
      // appears, until another way is chosen; and the text of the discount's field, empty for
      // none (LEDGER-613.2).
      items: (opensWith?.items ?? []).map((item, index): ItemDraft => ({
        key: index,
        name: item.name ?? '',
        amount: item.amountMinor
          ? formatAmount(item.amountMinor, currency)!
          : '',
        people: item.people ?? [],
      })),
      focusedItem: undefined as number | undefined,
      discount: opensWith?.discountMinor
        ? formatAmount(opensWith.discountMinor, currency)!
        : '',
      // What the receipt whose items a scan put on the form adds to them, such as tax or a tip
      // (LEDGER-617.1).
      charges: [] as number[],
      // The Left over setting, which By amount and By item share (LEDGER-293.3).
      leftOver: kept?.leftOver ?? ('equally' as LeftOverWay),
      leftOverSkips: sharers.filter(
        (id) => kept?.between && !kept.between.includes(id),
      ),
      leftOverPercentages: new Map(
        kept?.percentages?.map((percentage, index): [string, string] => [
          sharers[index],
          String(percentage),
        ]),
      ),
      // The same for the Left over percentage fields, which By amount and By item share and
      // which count apart from By percentage's (LEDGER-296.2).
      leftOverBegun: !!kept?.percentages,
      currency,
      amount: expense
        ? formatAmount(expense.amountMinor, expense.currency)!
        : '',
      title: expense?.title ?? '',
      categoryId,
      date: expense?.date ?? today,
      note: expense?.note ?? '',
      store: expense?.store,
      // The store that the last scan read, if it read one.
      scannedStore: undefined as ScannedStore | undefined,
      // The text that the Store sheet opens with: the scanned store name, until the user chooses a
      // store or none (LEDGER-663.1).
      storeSearch: '',
      // New Expense's category follows the title until one is chosen (LEDGER-245.2,
      // LEDGER-246.1); this is the category it has while the title names no merchant.
      follows: !expense,
      fallbackCategoryId: categoryId,
      givenBy: {} as GivenBy,
      // How many times a scan has given each of these. The fields of the title, the amount and the
      // items are new ones each time, for on a busy phone a key pressed before the scan can arrive
      // after it, with the old text. The date's stays: it says by itself what was chosen.
      scans: {} as { [field in TextField | 'items']?: number },
      ...(payment &&
        paymentDraft(payment, recentStores.stores, today, currency)),
    };
  });
  // What the form opened with, the expense's way included: a save writes what differs from
  // it (SYNC-23.6). The form reads the expense again each time it comes back into focus, and
  // keeps this.
  const [opened] = useState(() => ({
    expense,
    units: units ?? (groupLocked ? unstampedExpenseUnits(expense) : undefined),
    way: split,
  }));
  type Draft = typeof initial;
  const amountOf = (draft: Draft) =>
    parseAmount(normalizeAmount(draft.amount), initial.currency);
  /** What each payer paid when the form opened: nothing while New Expense has no amount. */
  const [openedPayments] = useState(() =>
    payerPayments(amountOf(initial), initial.payers, initial.currency),
  );
  /**
   * The form's way (LEDGER-55.5): the one chosen, or for an expense that had none, still
   * none while the amount and the people are the ones it opened with, and Equally otherwise.
   */
  function wayOf(draft: Draft): SplitWay | undefined {
    if (draft.way) return draft.way;
    const stored = opened.expense!;
    return amountOf(draft) === stored.amountMinor &&
      draft.participants.length === stored.shares.length &&
      stored.shares.every((share) =>
        draft.participants.includes(share.participant),
      )
      ? undefined
      : 'equally';
  }
  /** A sharer's percentage: 0 for an empty field, undefined for text that is none. */
  const percentageOf = (draft: Draft, id: string) =>
    typedPercentage(draft.percentages.get(id) ?? '');
  /** Each sharer's percentage, in the split's order. */
  const percentagesOf = (draft: Draft) =>
    draft.participants.map((id) => percentageOf(draft, id));
  /** The text of each sharer's amount field of a split By amount, in the split's order. */
  const amountTextsOf = (draft: Draft) =>
    draft.participants.map((id) => draft.amounts.get(id) ?? '');
  /** Each sharer's percentage of what is left over, in the split's order, read as `percentageOf` reads one. */
  const leftOverPercentagesOf = (draft: Draft) =>
    draft.participants.map((id) =>
      typedPercentage(draft.leftOverPercentages.get(id) ?? ''),
    );
  /** The amounts typed in `texts`, empty ones as 0; nothing while a field holds text that is no amount. */
  function typedAmounts(texts: string[]) {
    const typed = texts.map((text) => typedPaid(text, initial.currency));
    return typed.includes('invalid')
      ? undefined
      : typed.map((amount) => (amount === 'empty' ? 0 : (amount as number)));
  }
  /** What `assigned` leaves of the form's amount, undefined while the form has no amount. */
  function leftBy(draft: Draft, assigned: number) {
    const total = amountOf(draft);
    return total === undefined ? undefined : total - assigned;
  }
  /**
   * The Left over setting a save keeps when the amounts or the items leave `left`
   * (LEDGER-287.5): none of it unless they leave some, and undefined while a percentage
   * field of it holds text that is no percentage.
   */
  function leftOverOf(
    draft: Draft,
    left: number | undefined,
  ): LeftOverSplit | undefined {
    if (!(left! > 0)) return { leftOver: 'equally' };
    if (draft.leftOver === 'percentage') {
      const percentages = leftOverPercentagesOf(draft);
      return percentages.includes(undefined)
        ? undefined
        : { leftOver: 'percentage', percentages: percentages as number[] };
    }
    return {
      leftOver: draft.leftOver,
      // Who shares it is kept only when not everyone does.
      ...(draft.leftOver === 'equally' &&
        draft.leftOverSkips.length > 0 && {
          between: draft.participants.filter(
            (id) => !draft.leftOverSkips.includes(id),
          ),
        }),
    };
  }
  /**
   * A split By amount as the form holds it: `left`, what the amounts leave of the form's
   * amount; and `byAmount`, what a save keeps with the way (LEDGER-287.5), undefined while a
   * field it would keep holds text that is no amount or no percentage.
   */
  function amountSplitOf(draft: Draft): {
    left?: number;
    byAmount?: AmountSplit;
  } {
    const amounts = typedAmounts(amountTextsOf(draft));
    if (!amounts) return {};
    const left = leftBy(
      draft,
      amounts.reduce((sum, amount) => sum + amount, 0),
    );
    const leftOver = leftOverOf(draft, left);
    return { left, byAmount: leftOver && { amounts, ...leftOver } };
  }
  /**
   * A split By item as the form holds it: `left`, what the items less the discount leave of the
   * form's amount; `discountOver`, by how much the discount is more than the items
   * (LEDGER-614.1); and `byItem`, what a save keeps with the way (LEDGER-287.5): the items in
   * the form's order, without those with no name and an amount of 0, each name without the
   * spaces around it, and the discount unless it is 0. Undefined while a field it would keep
   * holds text that is no amount or no percentage.
   */
  function itemSplitOf(draft: Draft): {
    left?: number;
    discountOver?: number;
    byItem?: ItemSplit;
  } {
    const typed = typedAmounts([
      draft.discount,
      ...draft.items.map((item) => item.amount),
    ]);
    if (!typed) return {};
    const [discountMinor, ...amounts] = typed;
    const assigned = amounts.reduce(
      (sum, amount) => sum + amount,
      -discountMinor,
    );
    const left = leftBy(draft, assigned);
    const leftOver = leftOverOf(draft, left);
    const items = draft.items.flatMap((item, index) => {
      const name = item.name.trim();
      return name === '' && amounts[index] === 0
        ? []
        : [
            {
              ...(name !== '' && { name }),
              amountMinor: amounts[index],
              ...(item.people.length > 0 && { people: item.people }),
            },
          ];
    });
    return {
      left,
      ...(assigned < 0 && { discountOver: -assigned }),
      byItem: leftOver && {
        items,
        ...(discountMinor > 0 && { discountMinor }),
        ...leftOver,
      },
    };
  }
  /**
   * What a save stores of a personal expense's items (LEDGER-635.1): what By item keeps, but a
   * discount only with an item. Nothing for a group's expense (LEDGER-637.1), or while the form has
   * no item, whatever its discount holds then (LEDGER-633.1). Undefined while a field holds text
   * that is no amount.
   */
  function personalItemsOf(draft: Draft): PersonalItems | undefined {
    if (draft.split || draft.items.length === 0) return { items: [] };
    const { byItem } = itemSplitOf(draft);
    return byItem?.items.length === 0 ? { items: [] } : byItem;
  }
  /**
   * What LEDGER-284.6 compares with what the form opened with, as text: the amount, the
   * sharers in their order, the way, and the numbers a save keeps with that way
   * (LEDGER-287.5), as LEDGER-59.6 compares them. Each item a save keeps counts with its
   * amount and its people, not its name; what a save does not keep does not count.
   */
  function numbersOf(draft: Draft) {
    const way = wayOf(draft);
    const byItem = way === 'item' ? itemSplitOf(draft).byItem : undefined;
    return JSON.stringify([
      amountOf(draft),
      draft.participants,
      way,
      way === 'percentage' ? percentagesOf(draft) : null,
      way === 'amount' ? amountSplitOf(draft).byAmount : null,
      byItem && {
        ...byItem,
        items: byItem.items.map((item) => [item.amountMinor, item.people]),
      },
    ]);
  }
  /**
   * What the form splits the amount by (LEDGER-284.6): undefined while a field of its way
   * holds text that is no percentage or no amount.
   */
  function splitBy(
    draft: Draft,
    byAmount: AmountSplit | undefined,
    byItem: ItemSplit | undefined,
    keeps: string | undefined,
  ): SplitBy | undefined {
    const { participants } = draft;
    const way = wayOf(draft);
    // The shares the expense stores, while the form's numbers are the ones it opened with
    // and do not give them (LEDGER-284.6).
    const kept =
      keeps !== undefined && keeps === numbersOf(draft)
        ? { keptShares: opened.expense!.shares }
        : {};
    if (way === 'equally') return { participants, ...kept };
    if (way === 'amount')
      return byAmount && { participants, byAmount, ...kept };
    if (way === 'item') return byItem && { participants, byItem, ...kept };
    if (way === 'percentage') {
      const percentages = percentagesOf(draft);
      return percentages.includes(undefined)
        ? undefined
        : { participants, percentages: percentages as number[], ...kept };
    }
    // No way: the shares the expense opened with, in the split's order.
    return {
      shares: participants.map((id) =>
        opened.expense!.shares.find((share) => share.participant === id)!,
      ),
    };
  }
  /**
   * The form's way, what it splits by, and each sharer's share when it gives one; By amount
   * and By item, also what the amounts or the items leave and what a save keeps with the way.
   * `keeps` is `numbersOf` the form as it opened, while its shares are the stored ones.
   */
  function splitOf(draft: Draft, keeps?: string) {
    const amountMinor = amountOf(draft);
    const way = wayOf(draft);
    const {
      left,
      discountOver,
      byAmount,
      byItem,
    }: ReturnType<typeof amountSplitOf> & ReturnType<typeof itemSplitOf> =
      way === 'amount'
        ? amountSplitOf(draft)
        : way === 'item'
          ? itemSplitOf(draft)
          : {};
    const by = splitBy(draft, byAmount, byItem, keeps);
    return {
      way,
      left,
      discountOver,
      byAmount,
      byItem,
      by,
      shares:
        amountMinor === undefined || !by
          ? undefined
          : splitShares(amountMinor, by),
    };
  }
  // A group's expense whose way and numbers do not give the shares it stores, as money
  // received with such a split (SYNC-391.2): the form keeps those shares until one of the
  // numbers differs from what it opened with (LEDGER-284.6).
  const [keeps] = useState(() => {
    const first = splitOf(initial);
    return groupLocked &&
      first.way !== undefined &&
      !sameShares(first.shares!, expense.shares)
      ? numbersOf(initial)
      : undefined;
  });
  /** What the form opened with of the split. */
  const [openedSplit] = useState(() => splitOf(initial, keeps));
  /** And of a personal expense's items, as text to compare. */
  const [openedItems] = useState(() =>
    JSON.stringify(personalItemsOf(initial)),
  );
  const [form, setForm] = useState(initial);
  // What the form holds now, which Add and Save save. `form` can be older: when the
  // phone is busy, the keys typed or the choice made just before Add or Save reach
  // React in the same batch as it, and `form` is still from the render before them.
  const latestForm = useRef(initial);
  function update(next: (previous: Draft) => Draft) {
    latestForm.current = next(latestForm.current);
    setForm(latestForm.current);
  }
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const savingRef = useRef(false);
  const closingRef = useRef(false);
  // What puts the group chosen last on the form, or takes it off.
  const groupChange = useRef<Promise<void>>(undefined);
  const mountedRef = useRef(true);
  const navigation = useNavigation();
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Somebody who is no member of the group among the people who pay or share the expense
  // locks its money: a former member (LEDGER-60.6), or an ID the group has no member for
  // (LEDGER-411.1). A stored payment of 0 makes nobody a payer (LEDGER-55.5). It is decided
  // once, from the expense and the members the form opened with: what the form reads later
  // neither locks it nor unlocks it.
  const [financialLocked] = useState(
    () =>
      groupLocked &&
      [
        ...expense.payments.filter((payment) => payment.amountMinor !== 0),
        ...expense.shares,
      ].some((share) => !initial.listedMembers.includes(share.participant)),
  );

  /**
   * What `draft` makes of the form: its space and its category, one of `among`, whether it changed,
   * and whether it can be saved.
   */
  function derive(draft: Draft, among = categories) {
    const spaceId = draft.groupId ?? identity.personalSpaceId;
    const spaceCategories = among.filter((item) => item.spaceId === spaceId);
    const category =
      spaceCategories.find((item) => item.id === draft.categoryId) ??
      spaceCategories.find(isUncategorizedCategory)!;
    const amountMinor = amountOf(draft);
    const payments = payerPayments(amountMinor, draft.payers, initial.currency);
    const { way, left, discountOver, byAmount, byItem, by, shares } = splitOf(
      draft,
      keeps,
    );
    const personalItems = personalItemsOf(draft);
    const dirty =
      draft.amount.trim() !== initial.amount.trim() ||
      draft.title.trim() !== initial.title.trim() ||
      draft.note.trim() !== initial.note.trim() ||
      !sameStore(draft.store, initial.store) ||
      category.id !== initial.categoryId ||
      draft.date !== initial.date ||
      draft.split !== initial.split ||
      draft.groupId !== initial.groupId ||
      draft.payers.length !== initial.payers.length ||
      draft.payers.some(
        (payer) => !initial.payers.some((first) => first.id === payer.id),
      ) ||
      // Who pays how much, however it is typed (LEDGER-59.6).
      holdsNoAmount(draft.payers, initial.currency) ||
      !!payments?.some(
        ({ participant, amountMinor: paid }) =>
          paid !==
          openedPayments?.find((first) => first.participant === participant)!
            .amountMinor,
      ) ||
      draft.participants.length !== initial.participants.length ||
      draft.participants.some((id) => !initial.participants.includes(id)) ||
      // A personal expense's items as a save stores them (LEDGER-634.1).
      JSON.stringify(personalItems) !== openedItems ||
      // The way, each sharer's percentage however it is typed, what a save keeps with a
      // split By amount or By item, and what each sharer's share comes to (LEDGER-59.6).
      // Text left in the fields of another way does not count.
      way !== openedSplit.way ||
      (way === 'amount' &&
        (!byAmount ||
          keptText(draft.participants, byAmount) !==
            keptText(initial.participants, openedSplit.byAmount!))) ||
      (way === 'item' &&
        (!byItem ||
          keptText(draft.participants, byItem) !==
            keptText(initial.participants, openedSplit.byItem!))) ||
      (way === 'percentage' &&
        (!by ||
          draft.participants.some(
            (id) => percentageOf(draft, id) !== percentageOf(initial, id),
          ))) ||
      !!shares?.some(
        (share) =>
          share.amountMinor !==
          openedSplit.shares?.find(
            (first) => first.participant === share.participant,
          )?.amountMinor,
      );
    // While the money is locked, a save keeps the stored amount, payments and shares, so
    // nothing typed for them holds it back (LEDGER-60.6).
    const savedAmountMinor = financialLocked
      ? expense!.amountMinor
      : amountMinor;
    const canSave =
      // What a payment filled in can be added as it is (LEDGER-20.2).
      (dirty || !!payment) &&
      !!draft.title.trim() &&
      savedAmountMinor !== undefined &&
      // Of a personal expense's items, only a text that is no amount holds it back (LEDGER-632.1).
      !!personalItems &&
      (financialLocked ||
        !draft.split ||
        // The group that is still read brings a payer and people who share equally.
        !!draft.groupRead ||
        (!!draft.groupId &&
          // Somebody shares it, and their way gives each a share (LEDGER-53.1, LEDGER-285.3,
          // LEDGER-292.1, LEDGER-296.2).
          !!shares &&
          // Somebody pays, and what they pay adds up to the amount (LEDGER-53.1, LEDGER-251.2).
          !!payments &&
          paidTotal(payments) === amountMinor));
    return {
      spaceId,
      spaceCategories,
      category,
      dirty,
      amountMinor,
      savedAmountMinor,
      payments,
      way,
      left,
      discountOver,
      byAmount,
      byItem,
      by,
      shares,
      personalItems,
      canSave,
    };
  }

  const {
    spaceId,
    spaceCategories,
    category,
    dirty,
    amountMinor,
    payments,
    way,
    left,
    discountOver,
    byAmount,
    byItem,
    by,
    shares,
    canSave,
  } = derive(form);
  const group = groups.find((item) => item.id === form.groupId);
  // Who the lists offer (LEDGER-48.3, LEDGER-412.1): every member the form has listed for
  // the chosen group, removed since or not, in the order it listed them, then the members
  // the group has now that it has not listed yet, in the order of Members.
  const listed = listedAfterRead(form);
  const members: GroupMember[] = everyMember
    .filter((row) => row.groupId === form.groupId && listed.includes(row.id))
    .sort((a, b) => listed.indexOf(a.id) - listed.indexOf(b.id));
  // Each read adds the members it brings to what the form has listed, so that the form keeps
  // listing them once they are removed (LEDGER-412.1). Only a new read does: until a group
  // chosen on Select Group is rendered with the read it was chosen from, `groups` can be
  // older than it.
  const listedRead = useRef(everyMember);
  useEffect(() => {
    if (listedRead.current === everyMember) return;
    listedRead.current = everyMember;
    update((previous) => ({
      ...previous,
      listedMembers: listedAfterRead(previous),
    }));
  });
  const memberName = (member: GroupMember) =>
    member.userId === identity.userId
      ? t('groups.youSuffix', { name: member.name })
      : member.name;
  // A payer's or a sharer's name on the form: a member's, or a former member's stored one
  // (LEDGER-47.5, LEDGER-249.1). An ID the phone has no member for keeps the ID
  // (LEDGER-411.1).
  const names = new Map(
    [...form.payers.map(({ id }) => id), ...form.participants].map((id) => [
      id,
      id,
    ]),
  );
  for (const member of everyMember) names.set(member.id, memberName(member));
  // The payers as the form names them, each with what their empty field hints: what they
  // pay now (LEDGER-249.1).
  const payers = form.payers.map(({ id, paid }, index) => ({
    id,
    name: names.get(id)!,
    paid,
    hint:
      paid === '' && payments
        ? formatAmount(payments[index].amountMinor, initial.currency)
        : undefined,
  }));
  // Whether the split is between exactly the group's members on this form (LEDGER-47.5,
  // LEDGER-412.1).
  const splitsEveryone =
    !!group &&
    form.participants.length === members.length &&
    members.every((member) => form.participants.includes(member.id));
  // The sharers as the form names them, each with the text of their percentage field.
  const sharers = form.participants.map((id) => ({
    id,
    name: names.get(id)!,
    percentage: form.percentages.get(id) ?? '',
  }));
  // What the percentages add up to while that is not 100 (LEDGER-285.3): nothing while a
  // field holds text that is no percentage, which has no sum.
  // It is in the secondary text colour while they fall short, and red once over.
  const percentageNotice = (
    percentages: number[] | false | undefined,
  ): TotalNotice | undefined => {
    const sum = (percentages || [100]).reduce((total, part) => total + part, 0);
    return sum === 100
      ? undefined
      : {
          text: t('ledger.percentageSum', { sum: String(sum) }),
          over: sum > 100,
        };
  };
  // The sharers' amount fields of a split By amount, each hinting 0 (LEDGER-291.1), and by
  // how much they come to more than the form's amount (LEDGER-292.1).
  const amountSharers = form.participants.map((id) => ({
    id,
    name: names.get(id)!,
    paid: form.amounts.get(id) ?? '',
    hint: formatAmount(0, initial.currency),
  }));
  // By how much the amounts, or the items less the discount, come to more than the form's amount
  // (LEDGER-292.1, LEDGER-302.3), or the discount to more than the items (LEDGER-614.1).
  const over =
    left! < 0 ? formatCurrency(-left!, initial.currency, locale) : undefined;
  const amountNotice: TotalNotice | undefined =
    way === 'amount' && over
      ? { text: t('ledger.splitOver', { amount: over }), over: true }
      : undefined;
  const itemsNotice: TotalNotice | undefined =
    way === 'item' && over
      ? { text: t('ledger.itemsOver', { amount: over }), over: true }
      : discountOver
        ? {
            text: t('ledger.discountOver', {
              amount: formatCurrency(discountOver, initial.currency, locale),
            }),
            over: true,
          }
        : undefined;
  // What a scan left in doubt about its items, without the amount below a sentence that says one
  // (LEDGER-617.1, LEDGER-618.1); a personal expense's form has no such sentence (LEDGER-631.1).
  const doubt =
    way === 'item' || !form.split
      ? doubtAbout(form, itemSplitOf(form).left, initial.currency)
      : undefined;
  const scanNotice: TotalNotice | undefined =
    doubt === undefined
      ? undefined
      : {
          text:
            doubt === 'nameless'
              ? t('ledger.itemNameless')
              : itemsNotice
                ? t('ledger.itemsMisread')
                : t('ledger.itemsMismatch', {
                    amount: formatCurrency(doubt, initial.currency, locale),
                  }),
          over: false,
        };
  /** What the For row of an item says after its label, by the people it is for (LEDGER-301.1). */
  const forValue = (people: string[]) =>
    people.length === 0
      ? t('ledger.everyone')
      : people.length > 2
        ? t('groups.people', { count: people.length })
        : people.length === 1
          ? names.get(people[0])!
          : t('groups.both', {
              first: names.get(people[0])!,
              second: names.get(people[1])!,
            });
  // The items, numbered from 1 (LEDGER-300.3), each with who shares it under By item
  // (LEDGER-301.1).
  const items = form.items.map((item, index) => ({
    key: item.key,
    number: index + 1,
    name: item.name,
    amount: item.amount,
    focused: item.key === form.focusedItem,
    forValue: forValue(item.people),
    people: item.people.length > 0 ? item.people : form.participants,
  }));
  // The Left over row, while the amounts leave some of the form's amount to people
  // (LEDGER-293.3), and under it who shares it (LEDGER-294.1) or each sharer's percentage
  // of it, with the sentence for percentages that do not add up to 100 (LEDGER-296.2).
  const sharing = form.participants.length - form.leftOverSkips.length;
  const leftOver =
    form.participants.length > 0 && left! > 0 && !discountOver
      ? {
          label: t('ledger.leftOver', {
            amount: formatCurrency(left!, initial.currency, locale),
          }),
          way: form.leftOver,
          value: t(LEFT_OVER_NAMES[form.leftOver]),
          between: form.participants.filter(
            (id) => !form.leftOverSkips.includes(id),
          ),
          betweenValue:
            form.leftOverSkips.length === 0
              ? t('ledger.everyone')
              : t('groups.people', { count: sharing }),
          sharers: form.participants.map((id) => ({
            id,
            name: names.get(id)!,
            percentage: form.leftOverPercentages.get(id) ?? '',
          })),
          // Nothing before the user begins on them (LEDGER-296.2).
          notice: percentageNotice(
            form.leftOverBegun && (byAmount ?? byItem)?.percentages,
          ),
        }
      : undefined;
  // RESULT (LEDGER-286.3): each sharer, then each payer outside the split who pays
  // something, with their share and what paying less it comes to, in Balances' words.
  const result =
    group && payments && shares && paidTotal(payments) === amountMinor
      ? [
          ...shares,
          ...payments
            .filter(
              (payment) =>
                payment.amountMinor !== 0 &&
                !form.participants.includes(payment.participant),
            )
            .map(({ participant }) => ({ participant, amountMinor: 0 })),
        ].map(({ participant, amountMinor: share }) => ({
          id: participant,
          name: names.get(participant)!,
          share: formatCurrency(share, initial.currency, locale),
          balance: formatBalance(
            BigInt(
              (payments.find((payment) => payment.participant === participant)
                ?.amountMinor ?? 0) - share,
            ),
            initial.currency,
            locale,
          ),
        }))
      : undefined;
  // By how much what the payers pay misses the amount (LEDGER-251.2).
  const paidOff =
    payments && form.payers.length > 1 ? paidTotal(payments) - amountMinor! : 0;
  const paidNotice: TotalNotice | undefined =
    paidOff === 0
      ? undefined
      : {
          text: t(paidOff < 0 ? 'ledger.paidShort' : 'ledger.paidOver', {
            amount: formatCurrency(Math.abs(paidOff), initial.currency, locale),
          }),
          over: paidOff > 0,
        };

  /**
   * Whether a scan has replaced what `field` held since the form was drawn as the caller has it.
   * What the user typed or pressed there then belongs to what is gone, and changes nothing
   * (LEDGER-581.2, LEDGER-616.1).
   */
  const isReplaced = (field: TextField | 'items') =>
    latestForm.current.scans[field] !== form.scans[field];

  /** What goes with what `by` gives `draft` for `field`. */
  const given = (
    { givenBy, scans }: Draft,
    field: TextField | 'items',
    by: 'user' | 'scan',
  ) => ({
    givenBy: { ...givenBy, [field]: by },
    scans:
      by === 'scan' ? { ...scans, [field]: (scans[field] ?? 0) + 1 } : scans,
  });

  function change(key: TextField, value: string, by: 'user' | 'scan' = 'user') {
    if (
      savingRef.current ||
      // A date says by itself what was chosen, however late it arrives.
      (by === 'user' && key !== 'date' && isReplaced(key))
    )
      return;
    const before = latestForm.current;
    const next = { ...before, [key]: value, ...given(before, key, by) };
    // With a scan's title comes its store, which decides the category too (takeScannedStore).
    if (key !== 'title' || by === 'scan') update(() => next);
    else updateWithCategory(next);
  }

  /**
   * Puts `changed` on the form, with the category that goes with it, and has the screen reader say
   * another one (LEDGER-247.1, LEDGER-665.1).
   */
  function updateWithCategory(changed: Draft) {
    const shown = derive(latestForm.current).category;
    const next = withCategory(changed);
    update(() => next);
    const now = derive(next).category;
    if (now.id !== shown.id)
      AccessibilityInfo.announceForAccessibilityWithOptions(
        currentMessage('categories.suggested', {
          name: displayName(now, currentMessage),
        }),
        { queue: true },
      );
  }

  /** Chooses a category from the list: one other than the form's stops it following the title (LEDGER-246.1). */
  function chooseCategory(id: string) {
    if (savingRef.current || id === derive(latestForm.current).category.id)
      return;
    update((previous) => ({ ...previous, categoryId: id, follows: false }));
  }

  /**
   * Whether the form's category still follows the title (LEDGER-246.1). A category
   * deleted while it is on the form has been replaced with Uncategorized, which ends it.
   */
  function followsTitle(draft: Draft, among: Category[]) {
    return draft.follows && among.some((item) => item.id === draft.categoryId);
  }

  /** `draft` with the category that its scanned store or its title gives it, while they decide it. */
  function withCategory(draft: Draft, among = categories): Draft {
    return followsTitle(draft, among)
      ? { ...draft, categoryId: categoryForTitle(draft, among).id }
      : draft;
  }

  /** The form's category while the title names no merchant: `fallbackCategoryId`, or Uncategorized once it is deleted. */
  function fallbackCategory(draft: Draft, spaceCategories: Category[]) {
    return (
      spaceCategories.find((item) => item.id === draft.fallbackCategoryId) ??
      spaceCategories.find(isUncategorizedCategory)!
    );
  }

  /** The category the scanned store of `draft` gives the form, or else its title (LEDGER-245.2, LEDGER-664.1). */
  function categoryForTitle(draft: Draft, among: Category[]) {
    const inSpace = among.filter(
      (item) => item.spaceId === (draft.groupId ?? identity.personalSpaceId),
    );
    // Not found while it is the answer for a space that the form has left.
    const scanned = inSpace.find(
      (item) => item.id === draft.scannedStore?.categoryId,
    );
    if (scanned) return scanned;
    const merchant = merchantCategory(draft.title);
    return (
      (merchant !== undefined &&
        inSpace.find(
          (item) =>
            !item.isArchived &&
            categoryNameKey(item.name) === categoryNameKey(merchant),
        )) ||
      fallbackCategory(draft, inSpace)
    );
  }

  /** Puts `store` on the form, or takes the form's store off: the title and the category stay (LEDGER-260.1). */
  function chooseStore(store: Store | undefined) {
    update((previous) => ({
      ...previous,
      store,
      storeSearch: '',
      givenBy: { ...previous.givenBy, store: 'user' },
    }));
  }

  /**
   * The category of the store that a receipt names `printed`, in the space that the form has when
   * the answer is there (LEDGER-664.1). None when the expenses cannot be read.
   */
  async function categoryOfStore(printed: string): Promise<string | undefined> {
    const { groupId } = latestForm.current;
    const id = await categoryForStore(
      database,
      printed,
      groupId ?? identity.personalSpaceId,
    ).catch(() => undefined);
    return latestForm.current.groupId === groupId
      ? id
      : categoryOfStore(printed);
  }

  /**
   * Takes the store that a scan read, or that it read none, in the place of the last one's: the one
   * used before is the form's unless the user has chosen one (LEDGER-661.1, LEDGER-666.1).
   */
  function takeScannedStore(scannedStore: ScannedStore | undefined) {
    if (savingRef.current) return;
    const before = latestForm.current;
    updateWithCategory({
      ...before,
      scannedStore,
      storeSearch: scannedStore ? tidyStoreName(scannedStore.printed) : '',
      store:
        before.givenBy.store === 'user' ? before.store : scannedStore?.used,
    });
  }

  /**
   * Looks the scanned store's category up again, in the space that the form has changed to, among
   * the categories that were read for the change (LEDGER-664.1).
   */
  async function updateStoreCategory(among: Category[]) {
    const asked = latestForm.current.scannedStore;
    if (!asked) return;
    const categoryId = await categoryOfStore(asked.printed);
    // Another receipt brought its own meanwhile.
    if (latestForm.current.scannedStore !== asked) return;
    update((previous) =>
      withCategory(
        { ...previous, scannedStore: { ...asked, categoryId } },
        among,
      ),
    );
  }

  function changeDate(date: string) {
    if (isLocalDate(date) && date <= today) change('date', date);
  }

  /**
   * Takes the group Select Group chose, or none. The form first reads the members and the
   * categories the group has now, which an event applied since its last read may have changed
   * (LEDGER-50.6, LEDGER-412.1). What the user does last counts: another choice meanwhile, also of
   * the group that the form still has, and turning the switch off leave nothing of this one.
   */
  async function takeGroup(groupId?: string) {
    const read = groupId === undefined ? undefined : reread();
    update((previous) => ({
      ...previous,
      groupRead: groupId === previous.groupId ? undefined : read,
    }));
    // A read that fails after a later one has begun shows no error: the later one answers for it.
    // When that fails too, the form shows the read error (SHELL-60.1).
    const now = read
      ? await read.catch(lastRead).catch(() => undefined)
      : { groups, categories };
    const before = latestForm.current;
    if (!now || before.groupRead !== read || groupId === before.groupId) return;
    const target = now.categories.filter(
      (item) => item.spaceId === (groupId ?? identity.personalSpaceId),
    );
    // The category of the same name in the new space (LEDGER-51.2). While the category
    // follows the title, that is done to the one it has when the title names no merchant.
    const follows = followsTitle(before, now.categories);
    const shown = derive(before, now.categories);
    const switched = follows
      ? fallbackCategory(before, shown.spaceCategories)
      : shown.category;
    const matching =
      target.find(
        (item) =>
          !item.isArchived &&
          categoryNameKey(item.name) === categoryNameKey(switched.name),
      ) ?? target.find(isUncategorizedCategory)!;
    const next: Draft = {
      ...before,
      groupId,
      groupRead: undefined,
      categoryId: matching.id,
      fallbackCategoryId: matching.id,
      follows,
      listedMembers: everyone(groupId, now.groups),
      payers: yourPayer(groupId, now.groups),
      // Everyone shares it equally, and nothing typed for another group is kept but what is the
      // receipt's: the items, each for everyone, and their discount (LEDGER-50.6).
      participants: everyone(groupId, now.groups),
      way: 'equally',
      percentages: new Map(),
      amounts: new Map(),
      items: before.items.map((item) => ({ ...item, people: [] })),
      focusedItem: undefined,
      leftOver: 'equally',
      leftOverSkips: [],
      leftOverPercentages: new Map(),
      // With their text gone, the user has not begun on them again (LEDGER-285.3,
      // LEDGER-296.2).
      percentagesBegun: false,
      leftOverBegun: false,
    };
    if (follows) next.categoryId = categoryForTitle(next, now.categories).id;
    update(() => next);
    await updateStoreCategory(now.categories);
  }

  /**
   * Takes another group, or none, and what `changed` holds with it, unless the form is saving or its
   * expense stays in its group.
   */
  function changeGroup(groupId?: string, changed?: Partial<Draft>) {
    if (savingRef.current || groupLocked) return;
    update((previous) => ({ ...previous, ...changed }));
    groupChange.current = takeGroup(groupId);
  }

  const chooseGroup = (groupId: string) => changeGroup(groupId);

  /**
   * Turns "Split with others" on or off, both without a group: while it is off the form has none.
   * No item field takes focus as it comes back (LEDGER-630.1).
   */
  const changeSplit = (enabled: boolean) =>
    changeGroup(undefined, { split: enabled, focusedItem: undefined });

  /**
   * Adds a member at the end of the payers, or takes a payer out with what was typed for
   * them; what was typed for the payer left alone goes too (LEDGER-48.3, LEDGER-249.1).
   * Returns how many payers that leaves, which the next render shows.
   */
  function togglePayer(id: string) {
    if (savingRef.current || financialLocked)
      return latestForm.current.payers.length;
    update((previous) => {
      const others = previous.payers.filter((payer) => payer.id !== id);
      const payers =
        others.length < previous.payers.length
          ? others
          : [...previous.payers, { id, paid: '' }];
      return {
        ...previous,
        payers: payers.length === 1 ? [{ id: payers[0].id, paid: '' }] : payers,
      };
    });
    return latestForm.current.payers.length;
  }

  function changePaid(id: string, paid: string) {
    if (savingRef.current || financialLocked) return;
    update((previous) => ({
      ...previous,
      payers: previous.payers.map((payer) =>
        payer.id === id ? { id, paid } : payer,
      ),
    }));
  }

  function toggleParticipant(id: string) {
    if (savingRef.current || financialLocked) return;
    update((previous) => {
      const participants = previous.participants.includes(id)
        ? previous.participants.filter((item) => item !== id)
        : [...previous.participants, id];
      return {
        ...previous,
        participants,
        // What was typed for a person goes when they leave the split (LEDGER-283.2,
        // LEDGER-291.1, LEDGER-295.1), and a person who joins it shares what is left over
        // (LEDGER-294.1) and the items for everyone; one who leaves it leaves every item
        // (LEDGER-301.1).
        items: previous.items.map((item) => ({
          ...item,
          people:
            item.people.length === 0
              ? []
              : itemPeople(
                  participants,
                  item.people.filter((person) => person !== id),
                ),
        })),
        percentages: without(previous.percentages, id),
        amounts: without(previous.amounts, id),
        leftOverPercentages: without(previous.leftOverPercentages, id),
        leftOverSkips: skipsAmong(
          participants,
          previous.leftOverSkips.filter((item) => item !== id),
        ),
      };
    });
  }

  /** Chooses a way from the Split list (LEDGER-282.3): no item field takes focus as it comes back (LEDGER-300.3). */
  function chooseWay(chosen: SplitWay) {
    if (savingRef.current || financialLocked) return;
    update((previous) => ({
      ...previous,
      way: chosen,
      focusedItem: undefined,
    }));
  }

  function changePercentage(id: string, text: string) {
    if (savingRef.current || financialLocked) return;
    update((previous) => ({
      ...previous,
      percentages: new Map(previous.percentages).set(id, text),
      percentagesBegun: true,
    }));
  }

  /**
   * Changes what the form holds of a split By amount or By item, unless it is saving or its money
   * is locked, or `next` gives nothing to change.
   */
  function changeByAmount(next: (previous: Draft) => Partial<Draft> | false) {
    if (savingRef.current || financialLocked) return;
    update((previous) => ({ ...previous, ...next(previous) }));
  }

  const changeAmount = (id: string, text: string) =>
    changeByAmount(({ amounts }) => ({
      amounts: new Map(amounts).set(id, text),
    }));

  /**
   * Changes the items or their discount for the user, whose they are from then on (LEDGER-616.1).
   */
  const editItems = (next: (previous: Draft) => Partial<Draft> | false) =>
    changeByAmount(
      (previous) =>
        !isReplaced('items') && {
          ...given(previous, 'items', 'user'),
          ...next(previous),
        },
    );

  /** The key of the next item added to `items`. */
  const nextKey = (items: ItemDraft[]) =>
    Math.max(-1, ...items.map((item) => item.key)) + 1;

  /** Adds an empty item for everyone after the last, whose name field takes focus (LEDGER-300.3). */
  const addItem = () =>
    editItems(({ items }) => {
      if (items.length >= ITEM_LIMIT) return {};
      const key = nextKey(items);
      return {
        items: [...items, { key, name: '', amount: '', people: [] }],
        focusedItem: key,
      };
    });

  /**
   * Takes the item `key` off the form, with what it holds (LEDGER-300.3), and a personal expense's
   * discount with its last item (LEDGER-633.1).
   */
  const removeItem = (key: number) =>
    editItems((previous) => {
      const items = previous.items.filter((item) => item.key !== key);
      return hasDiscount({ ...previous, items })
        ? { items }
        : { items, discount: '' };
    });

  const changeItem = (key: number, field: 'name' | 'amount', text: string) =>
    editItems(({ items }) => ({
      items: items.map((item) =>
        item.key === key ? { ...item, [field]: text } : item,
      ),
    }));

  /** Not once the form shows no discount: a key can arrive after the last item is gone (LEDGER-633.1). */
  const changeDiscount = (discount: string) =>
    editItems((previous) => hasDiscount(previous) && { discount });

  /**
   * Puts what a scan gave in the place of the form's items, their discount and the charges that go
   * with them, each item for everyone (LEDGER-615.2).
   */
  const takeScannedItems = ({
    items,
    ...rest
  }: Pick<Draft, 'discount' | 'charges'> & {
    items: Omit<ItemDraft, 'key' | 'people'>[];
  }) =>
    changeByAmount((previous) => ({
      ...rest,
      items: items.map((item, index) => ({ ...item, key: index, people: [] })),
      focusedItem: undefined,
      ...given(previous, 'items', 'scan'),
    }));

  /** Takes a sharer out of who shares the item `key`, or puts them back; nobody left is everyone (LEDGER-301.1). */
  const toggleItemPerson = (key: number, id: string) =>
    editItems(({ items, participants }) => ({
      items: items.map((item) => {
        if (item.key !== key) return item;
        const people = item.people.length > 0 ? item.people : participants;
        return {
          ...item,
          people: itemPeople(
            participants,
            people.includes(id)
              ? people.filter((person) => person !== id)
              : [...people, id],
          ),
        };
      }),
    }));

  /** Chooses a way from the Left Over list (LEDGER-293.3). */
  const chooseLeftOver = (leftOver: LeftOverWay) =>
    changeByAmount(() => ({ leftOver }));

  /** Takes a sharer out of the people who share what is left over, or puts them back (LEDGER-294.1). */
  const toggleLeftOverSharer = (id: string) =>
    changeByAmount(({ participants, leftOverSkips }) => ({
      leftOverSkips: skipsAmong(
        participants,
        leftOverSkips.includes(id)
          ? leftOverSkips.filter((item) => item !== id)
          : [...leftOverSkips, id],
      ),
    }));

  const changeLeftOverPercentage = (id: string, text: string) =>
    changeByAmount(({ leftOverPercentages }) => ({
      leftOverPercentages: new Map(leftOverPercentages).set(id, text),
      leftOverBegun: true,
    }));

  /** Adds a category to the form's space and chooses it. */
  async function addCategory(input: {
    name: string;
    color: string;
    icon: string | null;
  }) {
    const { id } = await createCategory(database, {
      ...input,
      createdByUserId: identity.userId,
      spaceId,
    });
    // The form has to learn when the category is deleted later, so it comes from a read.
    await reread().catch(() => undefined);
    if (!savingRef.current)
      update((previous) => ({ ...previous, categoryId: id, follows: false }));
  }

  usePreventRemove((dirty || saving) && !leaving, ({ repeat }) => {
    if (savingRef.current) return;
    // Expo Router blocks the action again unless the prevention is off when it repeats.
    const leave = () => {
      setLeaving(true);
      repeat();
    };
    if (closingRef.current) {
      leave();
      return;
    }
    Alert.alert(
      currentMessage('common.discardTitle'),
      currentMessage('common.discardWarning'),
      [
        { text: currentMessage('common.keepEditing'), style: 'cancel' },
        {
          text: currentMessage('common.discard'),
          style: 'destructive',
          onPress: leave,
        },
      ],
    );
  });

  function close() {
    // Once the form is gone, as by Back right behind Add, this would close the screen below it.
    if (savingRef.current || !navigation.isFocused()) return;
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  const askingRef = useRef(false);
  /**
   * Runs what Add or Dismiss Payment does when the form is ready for it, unless one of them is
   * under way: of two that are tapped together the first counts. Only refs can tell, for React has
   * not drawn the form again when the second comes.
   */
  function start(run: () => void, isReady: boolean) {
    const isBusy = askingRef.current || savingRef.current || closingRef.current;
    if (isReady && !isBusy) run();
  }

  async function save() {
    savingRef.current = true;
    setSaving(true);
    try {
      // The group chosen last may still be read: what is saved is the form with it.
      await groupChange.current;
      // A read made when the form came back may have dropped its category (SHELL-64.1).
      // When it fails, the form shows the read error, not a save alert (SHELL-60.1).
      const read = await lastRead().catch(() => undefined);
      const draft = latestForm.current;
      const latest = read && derive(draft, read.categories);
      if (!latest?.canSave) return;
      await saveExpense(
        database,
        identity,
        {
          title: draft.title,
          amountMinor: latest.savedAmountMinor!,
          currency: initial.currency,
          date: draft.date,
          categoryId: latest.category.id,
          note: draft.note,
          // Only a store other than the expense's own is saved: one left as it was keeps every
          // column it has, a location from an iPhone included (LEDGER-262.2).
          ...(sameStore(draft.store, opened.expense?.store)
            ? {}
            : { store: draft.store ?? null }),
          personalItems: latest.personalItems,
          entersPayment: payment?.notificationIds,
        },
        opened.expense,
        !draft.split
          ? undefined
          : financialLocked
            ? // Locked money is kept as it is stored, whatever the form holds.
              { groupId: draft.groupId!, locked: true }
            : {
                groupId: draft.groupId!,
                // A payer who pays 0 is not stored (LEDGER-54.3).
                payments: latest.payments!.filter(
                  ({ amountMinor }) => amountMinor !== 0,
                ),
                ...latest.by!,
              },
        opened.units,
        opened.way,
      );
      savingRef.current = false;
      closingRef.current = true;
      close();
    } catch (error) {
      if (error instanceof ReadOnlyCopyError)
        Alert.alert(
          currentMessage('groups.copyTitle'),
          currentMessage('ledger.copy'),
          [{ text: currentMessage('common.ok') }],
        );
      else if (error instanceof ArchivedExpenseError)
        Alert.alert(
          currentMessage('ledger.historical'),
          currentMessage('ledger.restore'),
          [{ text: currentMessage('common.ok') }],
        );
      else
        Alert.alert(
          currentMessage('ledger.saveError'),
          error instanceof SyncEventTooLargeError
            ? // A form By item with an item to store names the items too (SYNC-27.3).
              derive(latestForm.current).byItem?.items.length
              ? currentMessage('ledger.itemsTooLarge')
              : currentMessage('ledger.tooLarge')
            : currentMessage('ledger.saveFailed'),
          [{ text: currentMessage('common.ok') }],
        );
    } finally {
      savingRef.current = false;
      if (mountedRef.current) setSaving(false);
    }
  }

  /** Dismisses the payment that the form opened from, and closes the form (LEDGER-747.1). */
  async function dismiss() {
    savingRef.current = true;
    setSaving(true);
    const dismissed = await dismissPayment(database, payment!).then(
      () => true,
      () => false,
    );
    savingRef.current = false;
    closingRef.current = dismissed;
    setSaving(false);
    if (dismissed) close();
    else
      Alert.alert(
        currentMessage('ledger.paymentError'),
        currentMessage('common.saveFailed'),
        [{ text: currentMessage('common.ok') }],
      );
  }

  /** Asks what becomes of the payment that the form opened from (LEDGER-747.1, LEDGER-748.1). */
  function askToDismiss() {
    askingRef.current = true;
    const choice = (then?: () => void) => () => {
      askingRef.current = false;
      then?.();
    };
    Alert.alert(
      currentMessage('ledger.dismissTitle'),
      currentMessage('ledger.dismissWarning'),
      [
        {
          text: currentMessage('ledger.dismiss'),
          style: 'destructive',
          onPress: choice(() => void dismiss()),
        },
        { text: currentMessage('ledger.decideLater'), onPress: choice(close) },
        {
          text: currentMessage('common.keepEditing'),
          style: 'cancel',
          onPress: choice(),
        },
      ],
      // Android closes it without an answer when another alert comes.
      { onDismiss: choice() },
    );
  }

  return {
    form,
    latestForm,
    initial,
    currency: initial.currency,
    today,
    saving,
    canSave,
    isEdit: !!expense,
    groups,
    group,
    members,
    payers,
    paidNotice,
    splitsEveryone,
    wayName: way ? t(WAY_NAMES[way]) : t('ledger.notSelected'),
    way,
    sharers,
    // Nothing before the user begins on the fields (LEDGER-285.3).
    percentageNotice: percentageNotice(
      form.percentagesBegun &&
        way === 'percentage' &&
        by &&
        form.participants.length > 0 &&
        (percentagesOf(form) as number[]),
    ),
    amountSharers,
    amountNotice,
    items,
    itemsFull: form.items.length >= ITEM_LIMIT,
    itemsNotice,
    scanNotice,
    leftOver,
    result,
    category,
    spaceCategories,
    recentStores,
    groupLocked,
    financialLocked,
    memberName,
    change,
    chooseCategory,
    chooseStore,
    categoryOfStore,
    takeScannedStore,
    changeDate,
    chooseGroup,
    changeSplit,
    togglePayer,
    changePaid,
    toggleParticipant,
    chooseWay,
    changePercentage,
    changeAmount,
    addItem,
    removeItem,
    changeItem,
    changeDiscount,
    takeScannedItems,
    toggleItemPerson,
    chooseLeftOver,
    toggleLeftOverSharer,
    changeLeftOverPercentage,
    addCategory,
    /** What the payment's notifications said, on a form that was opened from one (LEDGER-749.1). */
    notificationTexts: payment?.texts,
    close,
    askToDismiss: () => start(askToDismiss, true),
    save: () => start(() => void save(), derive(latestForm.current).canSave),
  };
}

export type ExpenseFormEditor = ReturnType<typeof useExpenseForm>;
