import type { Translate } from '../ui/i18n';
import { formatCurrency } from '../ui/i18n/formats';
import { useRef, type ReactNode } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import {
  splitEvenly,
  type Share,
  type SyncMoney,
} from '@shared-expense/domain';
import type { GroupMember } from '../groups';
import { useLocalDatabase, useLocalIdentity } from '../shell';
import type { Database } from '../storage';
import { moneyWithSplit } from '../sync/records';
import { GroupedSection } from '../ui/grouped-section';
import { useThemeColors } from '../ui/theme';
import {
  useLocale,
  useMessages,
  message as currentMessage,
} from '../ui/i18n/provider';
import { participantName } from './expense-card';
import { keepCurrentMoney, restoreOwnMoney } from './review';
import { POSSIBLE_DUPLICATE, REPLACED, ReviewIcon } from './review-mark';
import { WAY_NAMES, sameShares, wayOfMoney } from './split';
import type { ExpenseView } from './use-expenses';
import { fontSizes } from '../ui/sizes';

/** The money a side names people for: an expense's own, or a money unit's without the split it carries. */
type Money = Omit<SyncMoney, 'split'>;

/** What the block says under two sides whose every line is the same (LEDGER-152.6). */
const SPLIT_DETAILS_DIFFER = 'sync.splitOnly';

/**
 * The mark's block above the details of an expense that needs review (LEDGER-152.6): the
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
  const t = useMessages();

  const locale = useLocale();
  const database = useLocalDatabase();
  const colors = useThemeColors();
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

  const { userId } = useLocalIdentity();
  // Each side's lines: its amount, who paid, who shares it, and its way when its money
  // carries a split this app writes.
  const linesOf = (money: SyncMoney) => [
    formatCurrency(money.amountMinor, money.currency, locale),
    ...moneyPeople(money, expense, userId, t, locale),
    ...splitLine(money, t),
  ];
  // The money the expense holds now, with the split its record's money carries.
  const current = linesOf(moneyWithSplit(expense, expense.held));
  const mine = linesOf(yours);
  const side = (heading: string, [summary, ...lines]: string[]) => (
    <ReviewSideLines heading={heading} summary={summary} lines={lines} />
  );
  return (
    <ReviewPanel title={t(REPLACED)} explanation={t('sync.expenseChanged')}>
      {side(
        t('sync.current'),
        // Under the side's own lines, and no line of the side: the two are compared without it.
        expense.changedBy
          ? [
              ...current,
              t('sync.changedBy', {
                name: changedByName(expense.changedBy, userId, t),
              }),
            ]
          : current,
      )}
      {side(t('sync.yours'), mine)}
      {current.join('\n') === mine.join('\n') && (
        <Text
          style={[
            styles.differ,
            { color: colors.textMuted, borderTopColor: colors.separator },
          ]}
        >
          {t(SPLIT_DETAILS_DIFFER)}
        </Text>
      )}
      <ReviewAction
        label={t('sync.keep')}
        onPress={() => void choose(keepCurrentMoney)}
      />
      <ReviewAction
        label={t('sync.mine')}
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
  const t = useMessages();

  return (
    <ReviewPanel
      title={t(POSSIBLE_DUPLICATE)}
      explanation={t('sync.duplicateExplanation')}
    >
      <ReviewSide
        heading={t('sync.otherHeading')}
        expense={other}
        money={other}
        summary={other.title}
      />
      <ReviewAction
        label={t('sync.other')}
        onPress={() =>
          router.navigate({ pathname: './[id]', params: { id: other.id } })
        }
      />
      <ReviewAction
        label={t('sync.notDuplicate')}
        disabled={archived}
        onPress={() => void saveReviewChoice(onDistinct)}
      />
      <ReviewAction
        label={t('sync.delete')}
        destructive
        disabled={archived}
        onPress={onDelete}
      />
    </ReviewPanel>
  );
}

/** The member who changed the current amount group, named as the block's other lines name people (LEDGER-414.2). */
const changedByName = (member: GroupMember, userId: string, t: Translate) =>
  participantName({ members: [member] }, member.id, userId, t);

async function saveReviewChoice(save: () => Promise<void>) {
  try {
    await save();
  } catch {
    Alert.alert(
      currentMessage('ledger.saveError'),
      currentMessage('ledger.saveFailed'),
      [{ text: currentMessage('common.ok') }],
    );
  }
}

/**
 * The line that names the way of an amount group whose split is one this app writes, such
 * as "Split by percentage"; none for any other group, one split Equally too (LEDGER-152.6).
 */
function splitLine(money: SyncMoney, t: Translate): string[] {
  const way = wayOfMoney(money);
  return way
    ? [
        t('ledger.splitWay', {
          way: t(WAY_NAMES[way.way]).toLowerCase(),
        }),
      ]
    : [];
}

/**
 * The two lines that name who paid and who shares an amount group. With `locale`, each
 * payer's name is followed by what they paid once two or more payments are in the group,
 * and each sharer's by their share when the shares are no even split of the amount in
 * their order (LEDGER-152.6); without it the lines hold names only (LEDGER-157.2).
 */
export function moneyPeople(
  money: Money,
  expense: Pick<ExpenseView, 'members'>,
  userId: string,
  t: Translate,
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
          participantName(expense, participant, userId, t) +
          (paid
            ? ` ${formatCurrency(amountMinor, money.currency, locale!)}`
            : ''),
      )
      .join(t('common.listSeparator'));
  return [
    t('ledger.payers', { names: names(money.payments, amounts) }),
    t('ledger.sharers', { names: names(money.shares, uneven) }),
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
  const t = useMessages();
  return (
    <ReviewSideLines
      heading={heading}
      summary={summary}
      lines={moneyPeople(money, expense, userId, t, locale)}
    />
  );
}

/** What stands above some lines of a block and says what they are. */
export function ReviewLabel({ children }: { children: string }) {
  const colors = useThemeColors();
  return (
    <Text style={[styles.label, { color: colors.textMuted }]}>{children}</Text>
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
      <ReviewLabel>{heading}</ReviewLabel>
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
  label: { fontSize: fontSizes.footnote, marginBottom: 2 },
  amount: { fontSize: fontSizes.title3, fontWeight: '600' },
  people: { fontSize: fontSizes.subheadline },
  differ: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: fontSizes.subheadline,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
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
