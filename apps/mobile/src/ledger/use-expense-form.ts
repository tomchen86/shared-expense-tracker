import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Alert } from 'react-native';
import { router } from 'expo-router';
import { useIsFocused, usePreventRemove } from 'expo-router/react-navigation';
import { getLocales } from 'expo-localization';
import {
  categoryNameKey,
  currencyDecimals,
  formatAmount,
  formatCurrency,
  isLocalDate,
  merchantCategory,
  parseAmount,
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
  listFormerMembers,
  listGroups,
  type Group,
  type GroupMember,
} from '../groups';
import { useLocalDatabase, useLocalIdentity } from '../shell';
import { useDisplayLocale } from '../ui/use-display-locale';
import { SyncEventTooLargeError, unstampedExpenseUnits } from '../sync/records';
import {
  ArchivedExpenseError,
  ReadOnlyCopyError,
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
import {
  holdsNoAmount,
  paidTotal,
  payerPayments,
  storedPayers,
  type PayerDraft,
} from './payer-amounts';
import {
  WAY_NAMES,
  splitShares,
  typedPercentage,
  type ExpenseSplit,
  type SplitBy,
  type SplitWay,
} from './split';

export interface LoadedForm {
  categories: Category[];
  groups: Group[];
  formerMembers: GroupMember[];
  /** The stores used recently, which the Store row and the Store sheet list (LEDGER-253.2). */
  recentStores: RecentStores;
  initialGroupId?: string;
  expense?: Expense;
  /** The way `expense` has (LEDGER-287.1), read with it. */
  split?: ExpenseSplit;
  /** The units the record of a shared ledger's expense held when `expense` was read. */
  units?: ExpenseUnits;
  /** `moneyReplacements` of `expense` when it was read (LEDGER-56.5). */
  replaced?: number;
}

/** What the form shows from the local data, read again each time it comes back into focus. */
export function useExpenseFormData(
  expenseId: string | undefined,
  initialGroupId: string | undefined,
) {
  const database = useLocalDatabase();
  const focused = useIsFocused();
  const [loaded, setLoaded] = useState<LoadedForm>();
  const [error, setError] = useState<unknown>();
  const latestRead = useRef<Promise<LoadedForm>>(undefined);
  const read = useCallback(() => {
    const request = Promise.all([
      listCategories(database),
      expenseId ? readExpenseToEdit(database, expenseId) : undefined,
      listGroups(database),
      listRecentStores(database),
    ]).then(async ([categories, toEdit, groups, recentStores]) => {
      // The form edits no expense that is in the trash.
      const { expense, units, split, replaced } =
        toEdit?.expense.trashOrder === undefined ? { ...toEdit } : {};
      // Of every group: New Expense names a payer who left its group while it was open
      // by their stored name too (LEDGER-47.3, LEDGER-249.1).
      const formerMembers = (
        await Promise.all(
          groups.map((group) => listFormerMembers(database, group.id)),
        )
      ).flat();
      return {
        categories,
        expense,
        units,
        split,
        replaced,
        groups,
        formerMembers,
        recentStores,
        initialGroupId: groups.find(
          (group) => group.id === initialGroupId && !isReadOnlyGroup(group),
        )?.id,
      };
    });
    latestRead.current = request;
    request.then(
      (form) => {
        if (latestRead.current === request) setLoaded(form);
      },
      (failure: unknown) => {
        if (latestRead.current === request) setError(failure);
      },
    );
    return request;
  }, [database, expenseId, initialGroupId]);
  useEffect(() => {
    void read();
  }, [read, focused]);
  if (error) throw error;
  return { loaded, latestRead: () => latestRead.current!, reread: read };
}

export type ExpenseFormProps = LoadedForm & {
  latestRead: () => Promise<LoadedForm>;
  reread: () => Promise<LoadedForm>;
};

/** The currency a new expense starts in: the region's, or USD when the app has no format for it. */
export function defaultCurrency() {
  const reported = getLocales()[0]?.currencyCode ?? 'USD';
  return currencyDecimals(reported) === undefined ? 'USD' : reported;
}

/** The draft on the form: what it holds, what can be chosen, and saving it. */
export function useExpenseForm({
  categories,
  expense,
  units,
  split,
  replaced,
  groups,
  formerMembers,
  recentStores,
  initialGroupId,
  latestRead,
  reread,
}: ExpenseFormProps) {
  const database = useLocalDatabase();
  const identity = useLocalIdentity();
  const locale = useDisplayLocale();
  const groupLocked = !!expense && expense.spaceId !== identity.personalSpaceId;
  const today = toLocalDate(
    new Date(),
    Intl.DateTimeFormat().resolvedOptions().timeZone,
  );
  /** You as the only payer of a group's expense (LEDGER-50.3), or nobody outside a group. */
  function yourPayer(groupId: string | undefined): PayerDraft[] {
    const yours = groups
      .find((item) => item.id === groupId)
      ?.members.find((member) => member.userId === identity.userId);
    return yours ? [{ id: yours.id, paid: '' }] : [];
  }
  /** Every member the group has now, in the order of Members (LEDGER-50.3). */
  const everyone = (groupId: string | undefined) =>
    groups
      .find((item) => item.id === groupId)
      ?.members.map((member) => member.id) ?? [];
  const [initial] = useState(() => {
    const groupId = groupLocked ? expense.spaceId : initialGroupId;
    const spaceId = groupId ?? identity.personalSpaceId;
    const categoryId =
      expense?.category.id ??
      categories.find(
        (category) => category.spaceId === spaceId && !category.isArchived,
      )!.id;
    return {
      split: !!groupId,
      groupId,
      // The payers in the order they pay, each with the text of their amount field
      // (LEDGER-48.3, LEDGER-249.1).
      payers: groupLocked
        ? storedPayers(expense.payments, expense.amountMinor, expense.currency)
        : yourPayer(groupId),
      participants: groupLocked
        ? expense.shares.map((share) => share.participant)
        : everyone(groupId),
      // The way chosen, which a group's expense opens with (LEDGER-55.3). While it is
      // undefined, the expense had no way and none was chosen from the list since.
      way: groupLocked ? split?.way : ('equally' as SplitWay | undefined),
      // The text of each sharer's percentage field, by their ID (LEDGER-283.1): a Map,
      // because another phone's member can have an ID such as `constructor`.
      percentages: new Map(
        groupLocked && split
          ? split.percentages.map((percentage, index) => [
              expense.shares[index].participant,
              String(percentage),
            ])
          : [],
      ),
      currency: expense?.currency ?? defaultCurrency(),
      amount: expense
        ? formatAmount(expense.amountMinor, expense.currency)!
        : '',
      title: expense?.title ?? '',
      categoryId,
      date: expense?.date ?? today,
      note: expense?.note ?? '',
      store: expense?.store,
      // New Expense's category follows the title until one is chosen (LEDGER-245.1,
      // LEDGER-246.1); this is the category it has while the title names no merchant.
      follows: !expense,
      fallbackCategoryId: categoryId,
    };
  });
  // What the form opened with: a save writes what differs from it (SYNC-23.3). The form
  // reads the expense again each time it comes back into focus, and keeps this.
  const [opened] = useState(() => ({
    expense,
    units: units ?? (groupLocked ? unstampedExpenseUnits(expense) : undefined),
    replaced,
  }));
  type Draft = typeof initial;
  const amountOf = (draft: Draft) =>
    parseAmount(normalizeAmount(draft.amount), initial.currency);
  /** What each payer paid when the form opened: nothing while New Expense has no amount. */
  const [openedPayments] = useState(() =>
    payerPayments(amountOf(initial), initial.payers, initial.currency),
  );
  /**
   * The form's way (LEDGER-55.3): the one chosen, or for an expense that had none, still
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
  /**
   * What the form splits the amount by (LEDGER-284.1): undefined while a percentage field
   * holds text that is no percentage.
   */
  function splitBy(draft: Draft): SplitBy | undefined {
    const { participants } = draft;
    const way = wayOf(draft);
    if (way === 'equally') return { participants };
    if (way === 'percentage') {
      const percentages = percentagesOf(draft);
      return percentages.includes(undefined)
        ? undefined
        : { participants, percentages: percentages as number[] };
    }
    // No way: the shares the expense opened with, in the split's order.
    return {
      shares: participants.map((id) =>
        opened.expense!.shares.find((share) => share.participant === id)!,
      ),
    };
  }
  /** The form's way, what it splits by, and each sharer's share when it gives one. */
  function splitOf(draft: Draft) {
    const amountMinor = amountOf(draft);
    const by = splitBy(draft);
    return {
      way: wayOf(draft),
      by,
      shares:
        amountMinor === undefined || !by
          ? undefined
          : splitShares(amountMinor, by),
    };
  }
  /** What the form opened with of the split. */
  const [openedSplit] = useState(() => splitOf(initial));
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
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // A former member among the people who pay or share the expense locks its money
  // (LEDGER-60.3). A stored payment of 0 makes nobody a payer (LEDGER-55.3).
  const financialLocked =
    groupLocked &&
    [
      ...expense.payments.filter((payment) => payment.amountMinor !== 0),
      ...expense.shares,
    ].some(
      (share) =>
        !groups
          .find((item) => item.id === expense.spaceId)
          ?.members.some((member) => member.id === share.participant),
    );

  /** What `draft` makes of the form: its space and category, whether it changed, and whether it can be saved. */
  function derive(draft: Draft) {
    const spaceId = draft.groupId ?? identity.personalSpaceId;
    const spaceCategories = categories.filter(
      (item) => item.spaceId === spaceId,
    );
    const category =
      spaceCategories.find((item) => item.id === draft.categoryId) ??
      spaceCategories.find(isUncategorizedCategory)!;
    const amountMinor = amountOf(draft);
    const payments = payerPayments(amountMinor, draft.payers, initial.currency);
    const { way, by, shares } = splitOf(draft);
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
      // Who pays how much, however it is typed (LEDGER-59.3).
      holdsNoAmount(draft.payers, initial.currency) ||
      !!payments?.some(
        ({ participant, amountMinor: paid }) =>
          paid !==
          openedPayments?.find((first) => first.participant === participant)!
            .amountMinor,
      ) ||
      draft.participants.length !== initial.participants.length ||
      draft.participants.some((id) => !initial.participants.includes(id)) ||
      // The way, each sharer's percentage however it is typed, and what each sharer's
      // share comes to (LEDGER-59.3). Text left in the fields counts only by percentage.
      way !== openedSplit.way ||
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
    // nothing typed for them holds it back (LEDGER-60.3).
    const savedAmountMinor = financialLocked
      ? expense.amountMinor
      : amountMinor;
    const canSave =
      dirty &&
      !!draft.title.trim() &&
      savedAmountMinor !== undefined &&
      (financialLocked ||
        !draft.split ||
        (!!draft.groupId &&
          // Somebody shares it, and their way gives each a share (LEDGER-53.1, LEDGER-285.1).
          !!shares &&
          // Somebody pays, and what they pay adds up to the amount (LEDGER-53.1, LEDGER-251.1).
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
      by,
      shares,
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
    by,
    shares,
    canSave,
  } = derive(form);
  const group = groups.find((item) => item.id === form.groupId);
  const members = group?.members ?? [];
  const memberName = (member: GroupMember) =>
    member.name + (member.userId === identity.userId ? ' (You)' : '');
  // A payer's or a sharer's name on the form. One who left the group while New Expense was
  // open is in neither list, and keeps the ID.
  const names = new Map(
    [...form.payers.map(({ id }) => id), ...form.participants].map((id) => [
      id,
      id,
    ]),
  );
  for (const member of [...members, ...formerMembers])
    names.set(member.id, memberName(member));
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
  // Whether the split is between exactly the group's members of now (LEDGER-47.3).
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
  // What the percentages add up to while that is not 100 (LEDGER-285.1): nothing while a
  // field holds text that is no percentage, which has no sum.
  const percentageSum =
    way === 'percentage' && by && form.participants.length > 0
      ? percentagesOf(form).reduce<number>((sum, part) => sum + part!, 0)
      : 100;
  const percentageNotice =
    percentageSum === 100
      ? undefined
      : `The percentages add up to ${percentageSum}%, not 100%.`;
  // RESULT (LEDGER-286.1): each sharer, then each payer outside the split who pays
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
  // By how much what the payers pay misses the amount (LEDGER-251.1).
  const paidOff =
    payments && form.payers.length > 1 ? paidTotal(payments) - amountMinor! : 0;
  const paidNotice =
    paidOff === 0
      ? undefined
      : `The amounts paid are ${formatCurrency(Math.abs(paidOff), initial.currency, locale)} ${paidOff < 0 ? 'short' : 'over'}.`;

  function change(key: 'amount' | 'title' | 'note' | 'date', value: string) {
    if (savingRef.current) return;
    if (key !== 'title') {
      update((previous) => ({ ...previous, [key]: value }));
      return;
    }
    const before = latestForm.current;
    const shown = derive(before).category;
    const next = { ...before, title: value };
    if (followsTitle(before)) next.categoryId = categoryForTitle(next).id;
    update(() => next);
    const now = derive(next).category;
    if (now.id !== shown.id)
      AccessibilityInfo.announceForAccessibilityWithOptions(
        `Category set to ${now.name}`,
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
  function followsTitle(draft: Draft) {
    return (
      draft.follows && categories.some((item) => item.id === draft.categoryId)
    );
  }

  /** The form's category while the title names no merchant: `fallbackCategoryId`, or Uncategorized once it is deleted. */
  function fallbackCategory(draft: Draft, spaceCategories: Category[]) {
    return (
      spaceCategories.find((item) => item.id === draft.fallbackCategoryId) ??
      spaceCategories.find(isUncategorizedCategory)!
    );
  }

  /** The category the title of `draft` gives the form (LEDGER-245.1). */
  function categoryForTitle(draft: Draft) {
    const inSpace = categories.filter(
      (item) => item.spaceId === (draft.groupId ?? identity.personalSpaceId),
    );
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
    update((previous) => ({ ...previous, store }));
  }

  function changeDate(date: string) {
    if (isLocalDate(date) && date <= today) change('date', date);
  }

  function chooseGroup(groupId?: string) {
    if (savingRef.current || groupLocked || groupId === form.groupId) return;
    const before = latestForm.current;
    const target = categories.filter(
      (item) => item.spaceId === (groupId ?? identity.personalSpaceId),
    );
    // The category of the same name in the new space (LEDGER-51.2). While the category
    // follows the title, that is done to the one it has when the title names no merchant.
    const follows = followsTitle(before);
    const switched = follows
      ? fallbackCategory(before, derive(before).spaceCategories)
      : derive(before).category;
    const matching =
      target.find(
        (item) =>
          !item.isArchived &&
          categoryNameKey(item.name) === categoryNameKey(switched.name),
      ) ?? target.find(isUncategorizedCategory)!;
    const next: Draft = {
      ...before,
      groupId,
      categoryId: matching.id,
      fallbackCategoryId: matching.id,
      follows,
      payers: yourPayer(groupId),
      // Everyone shares it equally, and nothing typed for another group is kept (LEDGER-50.3).
      participants: everyone(groupId),
      way: 'equally',
      percentages: new Map(),
    };
    if (follows) next.categoryId = categoryForTitle(next).id;
    update(() => next);
  }

  function changeSplit(enabled: boolean) {
    if (savingRef.current || groupLocked) return;
    update((previous) => ({ ...previous, split: enabled }));
    if (!enabled) chooseGroup();
  }

  /**
   * Adds a member at the end of the payers, or takes a payer out with what was typed for
   * them; what was typed for the payer left alone goes too (LEDGER-48.3, LEDGER-249.1).
   */
  function togglePayer(id: string) {
    if (savingRef.current || financialLocked) return;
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
      // What was typed for a person goes when they leave the split (LEDGER-283.1).
      const percentages = new Map(previous.percentages);
      percentages.delete(id);
      return {
        ...previous,
        participants: previous.participants.includes(id)
          ? previous.participants.filter((item) => item !== id)
          : [...previous.participants, id],
        percentages,
      };
    });
  }

  /** Chooses a way from the Split list (LEDGER-282.1). */
  function chooseWay(chosen: SplitWay) {
    if (savingRef.current || financialLocked) return;
    update((previous) => ({ ...previous, way: chosen }));
  }

  function changePercentage(id: string, text: string) {
    if (savingRef.current || financialLocked) return;
    update((previous) => ({
      ...previous,
      percentages: new Map(previous.percentages).set(id, text),
    }));
  }

  /** Adds a category to the form's space and chooses it. */
  async function addCategory(input: { name: string; color: string }) {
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
    Alert.alert('Discard Changes?', 'Your changes will not be saved.', [
      { text: 'Keep Editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: leave },
    ]);
  });

  function close() {
    if (savingRef.current) return;
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  async function save() {
    const draft = latestForm.current;
    const latest = derive(draft);
    if (
      closingRef.current ||
      savingRef.current ||
      !latest.canSave ||
      latest.savedAmountMinor === undefined
    )
      return;
    // A payer who pays 0 is not stored (LEDGER-54.3). Locked money is kept as it is stored.
    const paid = (financialLocked ? expense.payments : latest.payments!).filter(
      (payment) => payment.amountMinor !== 0,
    );
    savingRef.current = true;
    setSaving(true);
    try {
      // A read made when the form came back may have dropped its category (SHELL-64.1).
      // When it fails, the form shows the read error, not a save alert (SHELL-60.1).
      const read = await latestRead().catch(() => undefined);
      if (!read) return;
      const inSpace = read.categories.filter(
        (item) => item.spaceId === latest.spaceId,
      );
      const categoryId = (
        inSpace.find((item) => item.id === latest.category.id) ??
        inSpace.find(isUncategorizedCategory)!
      ).id;
      await saveExpense(
        database,
        identity,
        {
          title: draft.title,
          amountMinor: latest.savedAmountMinor,
          currency: initial.currency,
          date: draft.date,
          categoryId,
          note: draft.note,
          // Only a store the form changed is saved: one left as it was keeps every column
          // it has, a location from an iPhone included (LEDGER-262.2).
          ...(sameStore(draft.store, initial.store)
            ? {}
            : { store: draft.store ?? null }),
        },
        opened.expense,
        draft.split
          ? {
              groupId: draft.groupId!,
              payments: paid,
              // Locked money is kept whatever the form holds.
              ...(latest.by ?? { participants: draft.participants }),
            }
          : undefined,
        opened.units,
        opened.replaced,
      );
      savingRef.current = false;
      closingRef.current = true;
      close();
    } catch (error) {
      if (error instanceof ReadOnlyCopyError)
        Alert.alert(
          'Read-only Copy',
          "This group is a read-only copy. Its expenses can't be changed.",
        );
      else if (error instanceof ArchivedExpenseError)
        Alert.alert(
          'Historical Shared Expense',
          'Restore its group before editing this expense.',
        );
      else
        Alert.alert(
          'Unable to Save Expense',
          error instanceof SyncEventTooLargeError
            ? 'This expense is too large to sync. Shorten the title or note and try again.'
            : 'Your expense could not be saved. Please try again.',
        );
    } finally {
      savingRef.current = false;
      if (mountedRef.current) setSaving(false);
    }
  }

  return {
    form,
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
    wayName: way ? WAY_NAMES[way] : 'not selected',
    way,
    sharers,
    percentageNotice,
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
    changeDate,
    chooseGroup,
    changeSplit,
    togglePayer,
    changePaid,
    toggleParticipant,
    chooseWay,
    changePercentage,
    addCategory,
    close,
    save,
  };
}

export type ExpenseFormEditor = ReturnType<typeof useExpenseForm>;
