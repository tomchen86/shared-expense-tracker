import type { Translate } from '../ui/i18n';
import { formatCurrency } from '../ui/i18n/formats';
import { useRef, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { isReadOnlyGroup, listGroups } from '../groups';
import { useLocalDatabase, useLocalIdentity } from '../shell';
import { markExpensesDistinct } from '../sync/duplicates';
import { readExpense } from './expenses';
import { GroupedSection } from '../ui/grouped-section';
import { HeaderActions } from '../ui/header-actions';
import { useThemeColors } from '../ui/theme';
import {
  useLocale,
  message as currentMessage,
  useMessages,
} from '../ui/i18n/provider';
import { participantName } from './expense-card';
import { formatExpenseDate } from './format-date';
import type { PersonalItems } from './personal-items';
import { DuplicateBlock, ReviewBlock } from './review-block';
import {
  LEFT_OVER_NAMES,
  WAY_NAMES,
  type ExpenseSplit,
  type SplitItem,
} from './split';
import { StoreCard } from './store-field';
import {
  expenseCategory,
  useExpenseAndDuplicate,
  type ExpensePlace,
  type ExpenseView,
} from './use-expenses';
import { useTrashActions } from './trash-provider';
import { fontSizes, radii, circle } from '../ui/sizes';

/** The line above Restore on the read-only details of an expense in the trash. */
const IN_TRASH: Record<
  Exclude<ExpensePlace, 'out'>,
  import('../ui/i18n').LabelKey
> = {
  trash: 'trash.inTrash',
  deleted: 'trash.inDeleted',
};

/**
 * An expense's details, or with `trashed` the read-only details of one in the trash: a
 * personal expense from Trash (LEDGER-78.5) or a group expense from its group's Deleted
 * Expenses (LEDGER-242.2).
 */
export function ExpenseScreen({
  trashed,
}: {
  trashed?: Exclude<ExpensePlace, 'out'>;
}) {
  const t = useMessages();

  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useThemeColors();
  const locale = useLocale();
  const expenses = useExpenseAndDuplicate(id, trashed ?? 'out');
  const actions = useTrashActions();
  const database = useLocalDatabase();
  const saving = useRef(false);
  const [leavingExpense, setLeavingExpense] = useState<ExpenseView>();
  const [, showReadError] = useState();
  const expense = leavingExpense ?? expenses?.find((item) => item.id === id);
  const otherId = expense?.duplicateOf;
  const other = otherId && expenses?.find((item) => item.id === otherId);
  const { userId } = useLocalIdentity();
  const position = expense ? expense.yourPaid - expense.yourShare : 0;
  // A read-only copy is shown as an archived group's expenses are, in its own words,
  // whether or not it is archived too (LEDGER-220.1).
  const copy = expense?.group?.readOnlyCopy !== undefined;
  const locked = expense?.group ? isReadOnlyGroup(expense.group) : false;

  async function saveOnce(change: () => Promise<void>) {
    if (saving.current) return;
    saving.current = true;
    try {
      await change();
    } finally {
      saving.current = false;
    }
  }

  function changeAndReturn(
    current: ExpenseView,
    change: () => Promise<boolean>,
  ) {
    return saveOnce(async () => {
      setLeavingExpense(current);
      if (await change()) router.back();
      else setLeavingExpense(undefined);
    });
  }

  function moveToTrash(current: ExpenseView) {
    return changeAndReturn(current, () => actions.move(current));
  }

  /** Opens Edit Expense if the expense, read now, is out of the trash and in an unarchived space (SHELL-64.1). */
  async function editIfAllowed() {
    const [item, groups] = await Promise.all([
      readExpense(database, id),
      listGroups(database),
    ]);
    const archived = new Set(
      groups.filter(isReadOnlyGroup).map((group) => group.id),
    );
    if (item && item.trashOrder === undefined && !archived.has(item.spaceId))
      router.navigate(`/expenses/${id}/edit`);
  }

  function deletePermanently(current: ExpenseView) {
    Alert.alert(
      currentMessage('trash.deleteTitle'),
      currentMessage('trash.deleteWarning'),
      [
        { text: currentMessage('common.cancel'), style: 'cancel' },
        {
          text: currentMessage('common.delete'),
          style: 'destructive',
          onPress: () =>
            void changeAndReturn(current, () => actions.remove(current.id)),
        },
      ],
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <HeaderActions
        edit={
          trashed || !expense
            ? undefined
            : {
                label: t('common.edit'),
                disabled: locked,
                onPress: () =>
                  void editIfAllowed().catch((failure: unknown) =>
                    // Thrown in the next render, so the screen shows the read error (SHELL-60.1).
                    showReadError(() => {
                      throw failure;
                    }),
                  ),
              }
        }
        menu={
          // A group expense is never deleted for good (LEDGER-80.2).
          expense && trashed !== 'deleted'
            ? {
                label: t('ledger.actions'),
                actions: [
                  {
                    label: trashed
                      ? t('trash.permanently')
                      : t('common.delete'),
                    destructive: true,
                    disabled: !trashed && locked,
                    onPress: trashed
                      ? () => deletePermanently(expense)
                      : () => void moveToTrash(expense),
                  },
                ],
              }
            : undefined
        }
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
      >
        {expense ? (
          <>
            {trashed && (
              <>
                <Text
                  style={{ color: colors.textMuted, fontSize: fontSizes.body }}
                >
                  {t(IN_TRASH[trashed])}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('common.restore')}
                  accessibilityState={{ disabled: copy }}
                  disabled={copy}
                  style={styles.restore}
                  onPress={() =>
                    void changeAndReturn(expense, () =>
                      actions.restore(expense.id),
                    )
                  }
                >
                  <Text
                    style={{ color: colors.accent, fontSize: fontSizes.body }}
                  >
                    {t('common.restore')}
                  </Text>
                </Pressable>
              </>
            )}
            {expense.yours && (
              <ReviewBlock expense={expense} yours={expense.yours} />
            )}
            {other && (
              <DuplicateBlock
                other={other}
                archived={locked}
                onDistinct={() =>
                  saveOnce(() =>
                    markExpensesDistinct(
                      database,
                      expense.spaceId,
                      expense.id,
                      other.id,
                    ),
                  )
                }
                onDelete={() => void moveToTrash(expense)}
              />
            )}
            <Text style={[styles.title, { color: colors.text }]}>
              {expense.title}
            </Text>
            <View style={styles.amountRow}>
              <Text style={[styles.amount, { color: colors.text }]}>
                {formatCurrency(expense.amountMinor, expense.currency, locale)}
              </Text>
              <Text style={[styles.date, { color: colors.textMuted }]}>
                {formatExpenseDate(expense.date, locale)}
              </Text>
            </View>
            <CategoryTag
              color={expense.category.color}
              name={expenseCategory(expense, t)}
            />
            <StoreCard store={expense.store} />
            {locked && !trashed && (
              <GroupedSection style={styles.history}>
                <Text style={{ color: colors.text }}>
                  {t('ledger.history')}
                </Text>
                <Text style={{ color: colors.textMuted }}>
                  {copy ? t('ledger.historyHint') : t('ledger.historyArchived')}
                </Text>
              </GroupedSection>
            )}
            {expense.group && (
              <>
                <Text style={[styles.heading, { color: colors.textMuted }]}>
                  {t('ledger.position')}
                </Text>
                <GroupedSection>
                  <DetailRow
                    label={t('ledger.youPaid')}
                    value={formatCurrency(
                      expense.yourPaid,
                      expense.currency,
                      locale,
                    )}
                  />
                  <DetailRow
                    label={t('ledger.share')}
                    value={formatCurrency(
                      expense.yourShare,
                      expense.currency,
                      locale,
                    )}
                  />
                  <DetailRow
                    label={
                      position > 0
                        ? t('ledger.owed')
                        : position < 0
                          ? t('ledger.owe')
                          : t('groups.settled')
                    }
                    value={formatCurrency(
                      Math.abs(position),
                      expense.currency,
                      locale,
                    )}
                  />
                </GroupedSection>
                {(
                  [
                    [t('ledger.payersHeading'), expense.payments],
                    [t('ledger.splitHeading'), expense.shares],
                  ] as const
                ).map(([heading, allocations]) => (
                  <View key={heading}>
                    <Text style={[styles.heading, { color: colors.textMuted }]}>
                      {heading}
                    </Text>
                    <GroupedSection>
                      {allocations.map((share) => (
                        <DetailRow
                          key={share.participant}
                          label={participantName(
                            expense,
                            share.participant,
                            userId,
                            t,
                          )}
                          value={formatCurrency(
                            share.amountMinor,
                            expense.currency,
                            locale,
                          )}
                        />
                      ))}
                    </GroupedSection>
                  </View>
                ))}
                {expense.split && (
                  <>
                    <Text style={[styles.heading, { color: colors.textMuted }]}>
                      {t('ledger.howSplit')}
                    </Text>
                    <GroupedSection>
                      <DetailRow
                        label={t('ledger.split')}
                        value={t(WAY_NAMES[expense.split.way])}
                      />
                      {expense.split.percentages.map((percentage, index) => {
                        const { participant } = expense.shares[index];
                        return (
                          <DetailRow
                            key={participant}
                            label={participantName(
                              expense,
                              participant,
                              userId,
                              t,
                            )}
                            value={`${percentage}%`}
                          />
                        );
                      })}
                      {amountRows(
                        t,
                        expense,
                        expense.split,
                        (participant) =>
                          participantName(expense, participant, userId, t),
                        (amountMinor) =>
                          formatCurrency(amountMinor, expense.currency, locale),
                      ).map(([label, value, people], index) => (
                        <DetailRow
                          key={index}
                          label={label}
                          value={value}
                          subtitle={people}
                        />
                      ))}
                    </GroupedSection>
                  </>
                )}
              </>
            )}
            {expense.group && (
              <GroupedSection style={styles.groupRows}>
                <DetailRow
                  label={t('groups.singular')}
                  value={expense.group.name}
                />
                {locked && (
                  <DetailRow
                    label={t('common.status')}
                    value={copy ? t('groups.copy') : t('ledger.archived')}
                  />
                )}
              </GroupedSection>
            )}
            {!!expense.personalItems?.items.length && (
              <>
                <Text style={[styles.heading, { color: colors.textMuted }]}>
                  {t('ledger.itemsHeading')}
                </Text>
                <GroupedSection>
                  {itemRows(t, expense.personalItems, (amountMinor) =>
                    formatCurrency(amountMinor, expense.currency, locale),
                  ).map(([name, amount], index) => (
                    // Not a DetailRow: here the name gives way, and the amount shows whole.
                    <View key={index} style={[styles.row, styles.itemRow]}>
                      <Text style={[styles.itemName, { color: colors.text }]}>
                        {name}
                      </Text>
                      <Text
                        style={[styles.itemAmount, { color: colors.textMuted }]}
                      >
                        {amount}
                      </Text>
                    </View>
                  ))}
                </GroupedSection>
              </>
            )}
            {expense.note && (
              <>
                <Text style={[styles.heading, { color: colors.textMuted }]}>
                  {t('ledger.noteHeading')}
                </Text>
                <GroupedSection>
                  <Text style={[styles.note, { color: colors.text }]}>
                    {expense.note}
                  </Text>
                </GroupedSection>
              </>
            )}
          </>
        ) : expenses !== undefined ? (
          <Text style={[styles.missing, { color: colors.textMuted }]}>
            {t('ledger.missing')}
          </Text>
        ) : null}
      </ScrollView>
    </View>
  );
}

/** The expense's category as a capsule tinted with its color. */
function CategoryTag({ color, name }: { color: string; name: string }) {
  const t = useMessages();

  const colors = useThemeColors();
  return (
    <View
      accessible
      accessibilityLabel={t('categories.spoken', { name })}
      style={[styles.tag, { backgroundColor: `${color}2E` }]}
    >
      <View style={[styles.tagDot, { backgroundColor: color }]} />
      <Text style={[styles.tagName, { color: colors.text }]}>{name}</Text>
    </View>
  );
}

/**
 * A row for each item, with its name, or Item and its number when it has none, and its amount, then
 * one for the discount on all of them. Under each item of a split, `people` says who shares it.
 */
function itemRows(
  t: Translate,
  { items, discountMinor }: PersonalItems,
  money: (amountMinor: number) => string,
  people?: (item: SplitItem) => string,
): [string, string, string?][] {
  return [
    ...items.map((item, index): [string, string, string?] => [
      item.name ?? t('ledger.item', { number: index + 1 }),
      money(item.amountMinor),
      people?.(item),
    ]),
    ...(discountMinor
      ? [[t('ledger.discount'), `-${money(discountMinor)}`] as [string, string]]
      : []),
  ];
}

/**
 * The rows HOW IT WAS SPLIT has under Split for a split By amount or By item (LEDGER-66.7):
 * each stored amount, or each stored item with who shares it and the discount on all of them,
 * then, while they leave some of the expense's amount, what is left over with its way and the
 * people who share it, when not everyone does, or each sharer's percentage of it.
 */
function amountRows(
  t: Translate,
  expense: { amountMinor: number; shares: { participant: string }[] },
  { byAmount, byItem }: ExpenseSplit,
  name: (participant: string) => string,
  money: (amountMinor: number) => string,
): [string, string, string?][] {
  const kept = byAmount ?? byItem;
  if (!kept) return [];
  const sharers = expense.shares.map((share) => share.participant);
  const rows: [string, string, string?][] = byAmount
    ? sharers.flatMap((id, index) =>
        byAmount.amounts[index]
          ? [[name(id), money(byAmount.amounts[index])] as [string, string]]
          : [],
      )
    : itemRows(t, byItem!, money, ({ people }) =>
        people
          ? people.map(name).join(t('common.listSeparator'))
          : t('ledger.everyone'),
      );
  const left =
    expense.amountMinor +
    (byItem?.discountMinor ?? 0) -
    (byAmount?.amounts ?? byItem!.items.map((item) => item.amountMinor)).reduce(
      (sum, amount) => sum + amount,
      0,
    );
  return [
    ...rows,
    ...(left > 0
      ? [
          [
            t('ledger.leftOver', { amount: money(left) }),
            t(LEFT_OVER_NAMES[kept.leftOver]),
          ] as [string, string],
          ...(kept.between
            ? [
                [
                  t('ledger.shareBetween'),
                  kept.between.map(name).join(t('common.listSeparator')),
                ] as [string, string],
              ]
            : []),
          ...(kept.percentages ?? []).map(
            (percentage, index) =>
              [name(sharers[index]), `${percentage}%`] as [string, string],
          ),
        ]
      : []),
  ];
}

/** A row of the details: a label, with a line under it when there is a `subtitle`, and a value at its end. */
export function DetailRow({
  label,
  value,
  subtitle,
}: {
  label: string;
  value: string;
  subtitle?: string;
}) {
  const colors = useThemeColors();
  return (
    <View style={styles.row}>
      {subtitle === undefined ? (
        <Text style={{ color: colors.text }}>{label}</Text>
      ) : (
        <View style={styles.labels}>
          <Text style={{ color: colors.text }}>{label}</Text>
          <Text style={[styles.subtitle, { color: colors.textMuted }]}>
            {subtitle}
          </Text>
        </View>
      )}
      <Text style={[styles.value, { color: colors.textMuted }]}>{value}</Text>
    </View>
  );
}

/** Shared with a repayment's details, which are laid out as an expense's (LEDGER-371.1). */
export const styles = StyleSheet.create({
  restore: {
    minHeight: 48,
    justifyContent: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 16,
    marginVertical: 12,
  },
  content: { padding: 20, paddingBottom: 40 },
  title: { fontSize: fontSizes.detailTitle, fontWeight: '700' },
  amountRow: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    columnGap: 12,
  },
  amount: { fontSize: fontSizes.largeAmount, fontWeight: '600' },
  date: { fontSize: fontSizes.subheadline },
  tag: {
    marginTop: 12,
    alignSelf: 'flex-start',
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radii.tag,
  },
  tagDot: circle(10),
  tagName: {
    flexShrink: 1,
    fontSize: fontSizes.subheadline,
    fontWeight: '500',
  },
  groupRows: { marginTop: 28 },
  history: { padding: 16, marginTop: 20, gap: 8 },
  heading: {
    marginTop: 28,
    marginBottom: 8,
    marginLeft: 16,
    fontSize: fontSizes.footnote,
  },
  row: {
    minHeight: 54,
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 16,
  },
  // An amount that would leave the name less than two fifths of the row, as large text can,
  // goes below the name instead of squeezing it out of sight. The least width is a minWidth:
  // Yoga takes the flexBasis of a row's only child that grows and shrinks as 0.
  itemRow: { flexWrap: 'wrap', alignContent: 'center', rowGap: 4 },
  itemName: { minWidth: '40%', flexGrow: 1, flexShrink: 1 },
  itemAmount: { marginLeft: 'auto', textAlign: 'right' },
  value: { flexShrink: 1, textAlign: 'right' },
  labels: { flexShrink: 1, gap: 2 },
  subtitle: { fontSize: fontSizes.footnote },
  note: { padding: 16, fontSize: fontSizes.body },
  missing: { textAlign: 'center', marginTop: 48, fontSize: fontSizes.callout },
});
