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
import { normalizeAmount } from './list-filter';
import {
  holdsNoAmount,
  paidTotal,
  payerPayments,
  storedPayers,
  type PayerDraft,
} from './payer-amounts';

export interface LoadedForm {
  categories: Category[];
  groups: Group[];
  formerMembers: GroupMember[];
  /** The stores used recently, which the Store row and the Store sheet list (LEDGER-253.1). */
  recentStores: RecentStores;
  initialGroupId?: string;
  expense?: Expense;
  /** The units the record of a shared ledger's expense held when `expense` was read. */
  units?: ExpenseUnits;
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
      const { expense, units } =
        toEdit?.expense.trashOrder === undefined ? { ...toEdit } : {};
      // Of every group: New Expense names a payer who left its group while it was open
      // by their stored name too (LEDGER-47.2, LEDGER-249.1).
      const formerMembers = (
        await Promise.all(
          groups.map((group) => listFormerMembers(database, group.id)),
        )
      ).flat();
      return {
        categories,
        expense,
        units,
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
  /** You as the only payer of a group's expense (LEDGER-50.2), or nobody outside a group. */
  function yourPayer(groupId: string | undefined): PayerDraft[] {
    const yours = groups
      .find((item) => item.id === groupId)
      ?.members.find((member) => member.userId === identity.userId);
    return yours ? [{ id: yours.id, paid: '' }] : [];
  }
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
        : ([] as string[]),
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
  }));
  type Draft = typeof initial;
  const amountOf = (draft: Draft) =>
    parseAmount(normalizeAmount(draft.amount), initial.currency);
  /** What each payer paid when the form opened: nothing while New Expense has no amount. */
  const [openedPayments] = useState(() =>
    payerPayments(amountOf(initial), initial.payers, initial.currency),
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
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // A former member among the people who pay or share the expense locks its money
  // (LEDGER-60.2). A stored payment of 0 makes nobody a payer (LEDGER-55.2).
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
      // Who pays how much, however it is typed (LEDGER-59.2).
      holdsNoAmount(draft.payers, initial.currency) ||
      !!payments?.some(
        ({ participant, amountMinor: paid }) =>
          paid !==
          openedPayments?.find((first) => first.participant === participant)!
            .amountMinor,
      ) ||
      draft.participants.length !== initial.participants.length ||
      draft.participants.some((id) => !initial.participants.includes(id));
    // While the money is locked, a save keeps the stored amount, payments and shares, so
    // nothing typed for them holds it back (LEDGER-60.2).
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
          draft.participants.length > 0 &&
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
    canSave,
  } = derive(form);
  const group = groups.find((item) => item.id === form.groupId);
  const members = group?.members ?? [];
  const memberName = (member: GroupMember) =>
    member.name + (member.userId === identity.userId ? ' (You)' : '');
  // A payer's name on the form. One who left the group while New Expense was open is
  // in neither list, and keeps the ID.
  const payerNames = new Map(form.payers.map(({ id }) => [id, id]));
  for (const member of [...members, ...formerMembers])
    payerNames.set(member.id, memberName(member));
  // The payers as the form names them, each with what their empty field hints: what they
  // pay now (LEDGER-249.1).
  const payers = form.payers.map(({ id, paid }, index) => ({
    id,
    name: payerNames.get(id)!,
    paid,
    hint:
      paid === '' && payments
        ? formatAmount(payments[index].amountMinor, initial.currency)
        : undefined,
  }));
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
    if (savingRef.current) return;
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
      participants: [],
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
    update((previous) => ({
      ...previous,
      participants: previous.participants.includes(id)
        ? previous.participants.filter((item) => item !== id)
        : [...previous.participants, id],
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
    // A payer who pays 0 is not stored (LEDGER-54.2). Locked money is kept as it is stored.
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
          // Only a store the form changed is saved, so Android, whose form has none, keeps
          // the one the expense has (LEDGER-252.1).
          ...(sameStore(draft.store, initial.store)
            ? {}
            : { store: draft.store ?? null }),
        },
        opened.expense,
        draft.split
          ? {
              groupId: draft.groupId!,
              payments: paid,
              participants: draft.participants,
            }
          : undefined,
        opened.units,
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
    addCategory,
    close,
    save,
  };
}

export type ExpenseFormEditor = ReturnType<typeof useExpenseForm>;
