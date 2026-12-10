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
import { formatCurrency } from '@shared-expense/domain';
import { isReadOnlyGroup, listGroups } from '../groups';
import { useLocalDatabase, useLocalIdentity } from '../shell';
import { markExpensesDistinct } from '../sync/duplicates';
import { readExpense } from './expenses';
import { GroupedSection } from '../ui/grouped-section';
import { HeaderActions } from '../ui/header-actions';
import { useThemeColors } from '../ui/theme';
import { useDisplayLocale } from '../ui/use-display-locale';
import { participantName } from './expense-card';
import { formatExpenseDate } from './format-date';
import { DuplicateBlock, ReviewBlock } from './review-block';
import { LEFT_OVER_NAMES, WAY_NAMES, type ExpenseSplit } from './split';
import { StoreCard } from './store-field';
import {
  useExpenseAndDuplicate,
  type ExpensePlace,
  type ExpenseView,
} from './use-expenses';
import { useTrashActions } from './trash-provider';
import { fontSizes, radii, circle } from '../ui/sizes';

/** The line above Restore on the read-only details of an expense in the trash. */
const IN_TRASH: Record<Exclude<ExpensePlace, 'out'>, string> = {
  trash: 'This expense is in the Trash.',
  deleted: 'This expense is in Deleted Expenses.',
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
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useThemeColors();
  const locale = useDisplayLocale();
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
    Alert.alert('Delete Expense?', 'This permanently deletes the expense.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          void changeAndReturn(current, () => actions.remove(current.id)),
      },
    ]);
  }
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <HeaderActions
        edit={
          trashed || !expense
            ? undefined
            : {
                label: 'Edit',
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
                label: 'Expense actions',
                actions: [
                  {
                    label: trashed ? 'Delete Permanently' : 'Delete',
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
                  {IN_TRASH[trashed]}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Restore"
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
                    Restore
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
              name={expense.categoryLabel}
            />
            <StoreCard store={expense.store} />
            {locked && !trashed && (
              <GroupedSection style={styles.history}>
                <Text style={{ color: colors.text }}>Shared history</Text>
                <Text style={{ color: colors.textMuted }}>
                  {copy
                    ? 'Payments and shares are preserved as read-only history.'
                    : 'Payments and shares are preserved as read-only history. Restore this group before editing.'}
                </Text>
              </GroupedSection>
            )}
            {expense.group && (
              <>
                <Text style={[styles.heading, { color: colors.textMuted }]}>
                  YOUR POSITION
                </Text>
                <GroupedSection>
                  <DetailRow
                    label="You paid"
                    value={formatCurrency(
                      expense.yourPaid,
                      expense.currency,
                      locale,
                    )}
                  />
                  <DetailRow
                    label="Your share"
                    value={formatCurrency(
                      expense.yourShare,
                      expense.currency,
                      locale,
                    )}
                  />
                  <DetailRow
                    label={
                      position > 0
                        ? 'You are owed'
                        : position < 0
                          ? 'You owe'
                          : 'Settled up'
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
                    ['PAID BY', expense.payments],
                    ['SPLIT', expense.shares],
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
                      HOW IT WAS SPLIT
                    </Text>
                    <GroupedSection>
                      <DetailRow
                        label="Split"
                        value={WAY_NAMES[expense.split.way]}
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
                            )}
                            value={`${percentage}%`}
                          />
                        );
                      })}
                      {amountRows(
                        expense,
                        expense.split,
                        (participant) =>
                          participantName(expense, participant, userId),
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
                <DetailRow label="Group" value={expense.group.name} />
                {locked && (
                  <DetailRow
                    label="Status"
                    value={copy ? 'Read-only copy' : 'Archived · Read-only'}
                  />
                )}
              </GroupedSection>
            )}
            {expense.note && (
              <>
                <Text style={[styles.heading, { color: colors.textMuted }]}>
                  NOTE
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
            Expense not found.
          </Text>
        ) : null}
      </ScrollView>
    </View>
  );
}

/** The expense's category as a capsule tinted with its color. */
function CategoryTag({ color, name }: { color: string; name: string }) {
  const colors = useThemeColors();
  return (
    <View
      accessible
      accessibilityLabel={`Category, ${name}`}
      style={[styles.tag, { backgroundColor: `${color}2E` }]}
    >
      <View style={[styles.tagDot, { backgroundColor: color }]} />
      <Text style={[styles.tagName, { color: colors.text }]}>{name}</Text>
    </View>
  );
}

/**
 * The rows HOW IT WAS SPLIT has under Split for a split By amount or By item (LEDGER-66.6):
 * each stored amount, or each stored item with who shares it, then, while they leave some
 * of the expense's amount, what is left over with its way and the people who share it,
 * when not everyone does, or each sharer's percentage of it.
 */
function amountRows(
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
    : byItem!.items.map((item, index) => [
        item.name ?? `Item ${index + 1}`,
        money(item.amountMinor),
        item.people ? item.people.map(name).join(', ') : 'Everyone',
      ]);
  const left =
    expense.amountMinor -
    (byAmount?.amounts ?? byItem!.items.map((item) => item.amountMinor)).reduce(
      (sum, amount) => sum + amount,
      0,
    );
  return [
    ...rows,
    ...(left > 0
      ? [
          [`Left over ${money(left)}`, LEFT_OVER_NAMES[kept.leftOver]] as [
            string,
            string,
          ],
          ...(kept.between
            ? [
                ['Between', kept.between.map(name).join(', ')] as [
                  string,
                  string,
                ],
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
  value: { flexShrink: 1, textAlign: 'right' },
  labels: { flexShrink: 1, gap: 2 },
  subtitle: { fontSize: fontSizes.footnote },
  note: { padding: 16, fontSize: fontSizes.body },
  missing: { textAlign: 'center', marginTop: 48, fontSize: fontSizes.callout },
});
