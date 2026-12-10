import { useRef, type ReactNode } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import {
  formatCurrency,
  splitEvenly,
  type Share,
  type SyncMoney,
} from '@shared-expense/domain';
import { useLocalDatabase, useLocalIdentity } from '../shell';
import type { Database } from '../storage';
import { GroupedSection } from '../ui/grouped-section';
import { useThemeColors } from '../ui/theme';
import { useDisplayLocale } from '../ui/use-display-locale';
import { participantName } from './expense-card';
import { keepCurrentMoney, restoreOwnMoney } from './review';
import { POSSIBLE_DUPLICATE, REPLACED, ReviewIcon } from './review-mark';
import { sameShares } from './split';
import type { ExpenseView } from './use-expenses';
import { fontSizes } from '../ui/sizes';

/** The money a side shows: an expense's own, or a money unit's without the split it carries. */
type Money = Omit<SyncMoney, 'split'>;

/**
 * The mark's block above the details of an expense that needs review (LEDGER-152.3): the
 * money the expense has now beside the money the user entered, and the two ways to settle
 * it (LEDGER-153.1, LEDGER-154.1).
 */
export function ReviewBlock({
  expense,
  yours,
}: {
  expense: ExpenseView;
  yours: SyncMoney;
}) {
  const locale = useDisplayLocale();
  const database = useLocalDatabase();
  const archived = expense.group?.archived === true;
  // A press while a choice is being saved does nothing (LEDGER-153.1, LEDGER-154.1).
  const saving = useRef(false);

  async function choose(
    save: (database: Database, expenseId: string) => Promise<void>,
  ) {
    if (saving.current) return;
    saving.current = true;
    try {
      await saveReviewChoice(() => save(database, expense.id));
    } finally {
      saving.current = false;
    }
  }

  const side = (heading: string, money: Money) => (
    <ReviewSide
      heading={heading}
      expense={expense}
      money={money}
      summary={formatCurrency(money.amountMinor, money.currency, locale)}
      locale={locale}
    />
  );
  return (
    <ReviewPanel
      title={REPLACED}
      explanation="This expense was changed on another phone before your change reached it. Choose which version to keep."
    >
      {side('CURRENT', expense)}
      {side('YOURS', yours)}
      <ReviewAction
        label="Keep Current"
        onPress={() => void choose(keepCurrentMoney)}
      />
      <ReviewAction
        label="Use Mine"
        disabled={archived}
        onPress={() => void choose(restoreOwnMoney)}
      />
    </ReviewPanel>
  );
}

export function DuplicateBlock({
  other,
  archived,
  onDistinct,
  onDelete,
}: {
  other: ExpenseView;
  archived: boolean;
  onDistinct: () => Promise<void>;
  onDelete: () => void;
}) {
  return (
    <ReviewPanel
      title={POSSIBLE_DUPLICATE}
      explanation="Another expense in this group has the same amount and date. If they are the same expense, delete one of them."
    >
      <ReviewSide
        heading="OTHER EXPENSE"
        expense={other}
        money={other}
        summary={other.title}
      />
      <ReviewAction
        label="View Other Expense"
        onPress={() =>
          router.navigate({ pathname: './[id]', params: { id: other.id } })
        }
      />
      <ReviewAction
        label="Not a Duplicate"
        disabled={archived}
        onPress={() => void saveReviewChoice(onDistinct)}
      />
      <ReviewAction
        label="Delete This Expense"
        destructive
        disabled={archived}
        onPress={onDelete}
      />
    </ReviewPanel>
  );
}

async function saveReviewChoice(save: () => Promise<void>) {
  try {
    await save();
  } catch {
    Alert.alert(
      'Unable to Save Expense',
      'Your expense could not be saved. Please try again.',
    );
  }
}

/**
 * The two lines that name who paid and who shares an amount group. With `locale`, each
 * payer's name is followed by what they paid once two or more payments are in the group,
 * and each sharer's by their share when the shares are no even split of the amount in
 * their order (LEDGER-152.3); without it the lines hold names only (LEDGER-157.1).
 */
export function moneyPeople(
  money: Money,
  expense: Pick<ExpenseView, 'members'>,
  userId: string,
  locale?: string,
) {
  const amounts = locale !== undefined && money.payments.length > 1;
  const even = splitEvenly(
    money.amountMinor,
    money.shares.map((share) => share.participant),
  );
  const uneven =
    locale !== undefined && !(even && sameShares(even, money.shares));
  const names = (allocations: readonly Share<string>[], paid: boolean) =>
    allocations
      .map(
        ({ participant, amountMinor }) =>
          participantName(expense, participant, userId) +
          (paid
            ? ` ${formatCurrency(amountMinor, money.currency, locale!)}`
            : ''),
      )
      .join(', ');
  return [
    `Paid by ${names(money.payments, amounts)}`,
    `Split between ${names(money.shares, uneven)}`,
  ];
}

function ReviewSide({
  heading,
  expense,
  money,
  summary,
  locale,
}: {
  heading: string;
  expense: ExpenseView;
  money: Money;
  summary: string;
  /** Given for an amount group, whose payers are followed by what they paid. */
  locale?: string;
}) {
  const { userId } = useLocalIdentity();
  return (
    <ReviewSideLines
      heading={heading}
      summary={summary}
      lines={moneyPeople(money, expense, userId, locale)}
    />
  );
}

/** One side of a mark's block: its heading, what it sums up to, and the lines that say whose it is. */
export function ReviewSideLines({
  heading,
  summary,
  lines,
}: {
  heading: string;
  summary: string;
  lines: readonly string[];
}) {
  const colors = useThemeColors();
  return (
    <View style={[styles.side, { borderTopColor: colors.separator }]}>
      <Text style={[styles.heading, { color: colors.textMuted }]}>
        {heading}
      </Text>
      <Text style={[styles.amount, { color: colors.text }]}>{summary}</Text>
      {lines.map((line) => (
        <Text key={line} style={[styles.people, { color: colors.textMuted }]}>
          {line}
        </Text>
      ))}
    </View>
  );
}

export function ReviewAction({
  label,
  onPress,
  disabled = false,
  destructive = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  destructive?: boolean;
}) {
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { borderTopColor: colors.separator },
        pressed && { backgroundColor: colors.pressedSurface },
      ]}
    >
      <Text
        style={[
          styles.buttonText,
          {
            color: disabled
              ? colors.placeholder
              : destructive
                ? colors.error
                : colors.accent,
          },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function ReviewPanel({
  title,
  explanation,
  children,
}: {
  title: string;
  explanation: string;
  children: ReactNode;
}) {
  const colors = useThemeColors();
  return (
    <GroupedSection style={styles.block}>
      <View style={styles.top}>
        <View style={styles.title}>
          <ReviewIcon size={20} />
          <Text style={[styles.titleText, { color: colors.text }]}>
            {title}
          </Text>
        </View>
        <Text style={[styles.explanation, { color: colors.textMuted }]}>
          {explanation}
        </Text>
      </View>
      {children}
    </GroupedSection>
  );
}

const styles = StyleSheet.create({
  block: { marginBottom: 24 },
  top: { padding: 16, gap: 8 },
  title: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  titleText: { flexShrink: 1, fontSize: fontSizes.body, fontWeight: '600' },
  explanation: { fontSize: fontSizes.subheadline, lineHeight: 20 },
  side: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 2,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  heading: { fontSize: fontSizes.footnote, marginBottom: 2 },
  amount: { fontSize: fontSizes.title3, fontWeight: '600' },
  people: { fontSize: fontSizes.subheadline },
  button: {
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  buttonText: { fontSize: fontSizes.body, textAlign: 'center' },
});
