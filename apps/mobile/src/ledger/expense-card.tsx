import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type ColorValue,
} from 'react-native';
import { SymbolView } from 'expo-symbols';
import { formatCurrency } from '@shared-expense/domain';
import { CategoryEmoji } from '../ui/category-emoji';
import { FadeText } from '../ui/fade-text';
import { GroupedSection } from '../ui/grouped-section';
import { materialSymbolFrame } from '../ui/material-symbol-frame';
import { SwipeAction, useSidewaysDragIsNoPress } from '../ui/swipe-action';
import { useThemeColors } from '../ui/theme';
import { useDisplayLocale } from '../ui/use-display-locale';
import { useLocalIdentity } from '../shell';
import { formatExpenseDate } from './format-date';
import type { RepaymentPeople, RepaymentRow } from './repayments';
import { POSSIBLE_DUPLICATE, REPLACED, ReviewIcon } from './review-mark';
import type { ExpenseView } from './use-expenses';
import { circle, fontSizes } from '../ui/sizes';

/** What an expense's details call the participant: by name as it is now, and yours with " (You)" (LEDGER-66.6). */
export function participantName(
  expense: Pick<ExpenseView, 'members'>,
  participant: string,
  userId: string,
) {
  const member = expense.members.find((item) => item.id === participant);
  return (
    (member?.name ?? participant) + (member?.userId === userId ? ' (You)' : '')
  );
}

/**
 * The trailing label on an expense card viewed in its group's ledger (GROUPS-61.7): who
 * paid, you first when two did, or how many did.
 */
export function paidBy(expense: ExpenseView, userId: string) {
  const payers = expense.payments.map(({ participant }) => {
    const payer = expense.members.find((member) => member.id === participant);
    return payer?.userId === userId
      ? { yours: true, name: 'You' }
      : { yours: false, name: payer?.name ?? participant };
  });
  if (payers.length > 2) return `Paid by ${payers.length} people`;
  return `Paid by ${[...payers.filter((payer) => payer.yours), ...payers.filter((payer) => !payer.yours)].map((payer) => payer.name).join(' and ')}`;
}

/** What a card's button looks like, an expense's and a repayment's alike, also while it is pressed. */
const contentStyle =
  (pressedSurface: ColorValue) =>
  ({ pressed }: { pressed: boolean }) => [
    styles.content,
    pressed && { backgroundColor: pressedSurface },
  ];

export function ExpenseCard({
  expense,
  amountMinor = expense.amountMinor,
  trailing,
  onPress,
  onDelete,
}: {
  expense: ExpenseView;
  amountMinor?: number;
  /** What the card shows at the right of the category, in place of the group's name. */
  trailing?: string;
  onPress: () => void;
  onDelete?: () => void;
}) {
  const colors = useThemeColors();
  const dragIsNoPress = useSidewaysDragIsNoPress();
  const locale = useDisplayLocale();
  const amount = formatCurrency(amountMinor, expense.currency, locale);
  const date = formatExpenseDate(expense.date, locale);
  const right =
    trailing ??
    (expense.group &&
      `${expense.group.name}${expense.group.archived ? ' · Archived' : ''}`);
  const marks = [
    ...(expense.yours ? [REPLACED] : []),
    ...(expense.duplicateOf ? [POSSIBLE_DUPLICATE] : []),
  ];
  const metadata = [
    expense.categoryLabel,
    ...(right ? [right] : []),
    date,
    ...(expense.unsent ? ['Not sent yet'] : []),
    ...marks,
  ];
  const card = (
    <GroupedSection>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[expense.title, amount, ...metadata].join(', ')}
        accessibilityActions={
          onDelete ? [{ name: 'delete', label: 'Delete expense' }] : undefined
        }
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === 'delete') onDelete?.();
        }}
        onPress={onPress}
        style={contentStyle(colors.pressedSurface)}
      >
        <CategoryEmoji name={expense.category.name} />
        <View style={styles.lines}>
          <View style={styles.main}>
            <View style={styles.titleBox}>
              <FadeText
                containerStyle={styles.shrinks}
                style={[styles.title, { color: colors.text }]}
              >
                {expense.title}
              </FadeText>
              {expense.unsent && (
                <SymbolView
                  name={{ ios: 'clock', android: 'schedule' }}
                  size={16}
                  tintColor={colors.textMuted}
                  style={materialSymbolFrame}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                />
              )}
            </View>
            <Text style={[styles.amount, { color: colors.text }]}>
              {amount}
            </Text>
          </View>
          <View style={styles.category}>
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={[styles.dot, { backgroundColor: expense.category.color }]}
            />
            <FadeText
              containerStyle={styles.shrinks}
              style={[styles.detail, { color: colors.textMuted }]}
            >
              {expense.categoryLabel}
            </FadeText>
            <View style={styles.gap} />
            {right && (
              <FadeText
                containerStyle={styles.shrinks}
                style={[styles.detail, { color: colors.textMuted }]}
              >
                {right}
              </FadeText>
            )}
          </View>
          {marks.map((mark) => (
            <View key={mark} style={styles.mark}>
              <ReviewIcon size={16} />
              <Text style={[styles.markText, { color: colors.text }]}>
                {mark}
              </Text>
            </View>
          ))}
        </View>
      </Pressable>
    </GroupedSection>
  );
  return (
    <View style={styles.card} {...(onDelete ? {} : dragIsNoPress)}>
      {onDelete ? (
        <SwipeAction
          caption="Delete"
          icon={{ ios: 'trash.fill', android: 'delete' }}
          accessibilityLabel={`Delete ${expense.title} expense`}
          onPress={onDelete}
        >
          {card}
        </SwipeAction>
      ) : (
        card
      )}
    </View>
  );
}

/**
 * A repayment's first line, as its row and its details write it (LEDGER-350.3, LEDGER-371.1):
 * each by the name they have now, or by the ID that is no member's (LEDGER-389.1).
 */
export function repaymentTitle(repayment: RepaymentPeople, userId: string) {
  const payer = repayment.payerUserId === userId ? 'You' : repayment.payerName;
  const receiver =
    repayment.receiverUserId === userId ? 'you' : repayment.receiverName;
  return `${payer} paid ${receiver}`;
}

/**
 * A repayment's first line for who paid and who received by member ID, with the names
 * `members` gives them: Changes Not Applied names them this way (LEDGER-387.1).
 */
export function repaymentTitleAmong(
  { payer, receiver }: { payer: string; receiver: string },
  members: readonly { id: string; userId: string | null; name: string }[],
  userId: string,
) {
  // One who is no member, nor a former one, is named by the ID (LEDGER-389.1).
  const [from, to] = [payer, receiver].map(
    (id) =>
      members.find((member) => member.id === id) ?? {
        id,
        userId: null,
        name: id,
      },
  );
  return repaymentTitle(
    {
      payerName: from.name,
      payerUserId: from.userId,
      receiverName: to.name,
      receiverUserId: to.userId,
    },
    userId,
  );
}

/**
 * A repayment's row on its group's screen and on Deleted Expenses (LEDGER-350.3, LEDGER-379.1):
 * a card like an expense's with no Delete, and a symbol where the emoji is, which a screen
 * reader skips. While an event of it is not uploaded it draws the clock an expense's card
 * draws (LEDGER-388.1), and while it needs review the mark's line (LEDGER-384.1).
 */
export function RepaymentCard({
  repayment,
  onPress,
}: {
  repayment: RepaymentRow;
  onPress: () => void;
}) {
  const colors = useThemeColors();
  const dragIsNoPress = useSidewaysDragIsNoPress();
  const locale = useDisplayLocale();
  const { userId } = useLocalIdentity();
  const amount = formatCurrency(
    repayment.amountMinor,
    repayment.currency,
    locale,
  );
  const title = repaymentTitle(repayment, userId);
  return (
    <View style={styles.card} {...dragIsNoPress}>
      <GroupedSection>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={[
            title,
            amount,
            'Repayment',
            formatExpenseDate(repayment.date, locale),
            ...(repayment.unsent ? ['Not sent yet'] : []),
            ...(repayment.yours ? [REPLACED] : []),
          ].join(', ')}
          onPress={onPress}
          style={contentStyle(colors.pressedSurface)}
        >
          <SymbolView
            name={{ ios: 'arrow.left.arrow.right', android: 'swap_horiz' }}
            size={fontSizes.cardEmoji}
            tintColor={colors.textMuted}
            style={materialSymbolFrame}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          />
          <View style={styles.lines}>
            <View style={styles.main}>
              <View style={styles.titleBox}>
                <FadeText
                  containerStyle={styles.shrinks}
                  style={[styles.title, { color: colors.text }]}
                >
                  {title}
                </FadeText>
                {repayment.unsent && (
                  <SymbolView
                    name={{ ios: 'clock', android: 'schedule' }}
                    size={16}
                    tintColor={colors.textMuted}
                    style={materialSymbolFrame}
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                  />
                )}
              </View>
              <Text style={[styles.amount, { color: colors.text }]}>
                {amount}
              </Text>
            </View>
            <Text style={[styles.repayment, { color: colors.textMuted }]}>
              Repayment
            </Text>
            {repayment.yours && (
              <View style={styles.mark}>
                <ReviewIcon size={16} />
                <Text style={[styles.markText, { color: colors.text }]}>
                  {REPLACED}
                </Text>
              </View>
            )}
          </View>
        </Pressable>
      </GroupedSection>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: 12 },
  content: {
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  lines: { flex: 1 },
  main: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  titleBox: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { fontSize: fontSizes.cardTitle, fontWeight: '700' },
  amount: { fontSize: fontSizes.callout, fontWeight: '600' },
  category: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  // The category's color, which does not grow with the text (LEDGER-33.5).
  dot: circle(12),
  shrinks: { flexShrink: 1 },
  gap: { flexGrow: 1, minWidth: 4 },
  detail: { fontSize: fontSizes.cardDetail },
  // Where a card's category line is.
  repayment: { marginTop: 8, fontSize: fontSizes.cardDetail },
  mark: { marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 6 },
  // Wraps at large text sizes instead of fading out: the mark is read whole (LEDGER-155.1).
  markText: { flexShrink: 1, fontSize: fontSizes.cardDetail },
});
