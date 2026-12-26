import type { ReactNode } from 'react';
import { displayName } from '../categories/display';
import type { Translate } from '../ui/i18n';
import { formatCurrency } from '../ui/i18n/formats';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type ColorValue,
} from 'react-native';
import { SymbolView } from 'expo-symbols';
import { CategoryEmoji, categoryEmoji } from '../ui/category-emoji';
import { FadeText } from '../ui/fade-text';
import { GroupedSection } from '../ui/grouped-section';
import { materialSymbolFrame } from '../ui/material-symbol-frame';
import { SwipeAction, useSidewaysDragIsNoPress } from '../ui/swipe-action';
import { useThemeColors } from '../ui/theme';
import { useLocale, useMessages } from '../ui/i18n/provider';
import { useLocalIdentity } from '../shell';
import { formatExpenseDate } from './format-date';
import { noteExcerpt } from './list-search';
import { amountPaid, type PendingPayment } from './pending-payments';
import type { RepaymentPeople, RepaymentRow } from './repayments';
import { POSSIBLE_DUPLICATE, REPLACED, ReviewIcon } from './review-mark';
import { expenseCategory, type ExpenseView } from './use-expenses';
import { circle, fontSizes } from '../ui/sizes';

/** What an expense's details call the participant: by name as it is now, and yours with " (You)" (LEDGER-66.7). */
export function participantName(
  expense: Pick<ExpenseView, 'members'>,
  participant: string,
  userId: string,
  t: Translate,
) {
  const member = expense.members.find((item) => item.id === participant);
  const name = member?.name ?? participant;
  return member?.userId === userId ? t('groups.youSuffix', { name }) : name;
}

/**
 * The trailing label on an expense card viewed in its group's ledger (GROUPS-61.7): who
 * paid, you first when two did, or how many did.
 */
export function paidBy(expense: ExpenseView, userId: string, t: Translate) {
  const payers = expense.payments.map(({ participant }) => {
    const payer = expense.members.find((member) => member.id === participant);
    return payer?.userId === userId
      ? { yours: true, name: t('groups.you') }
      : { yours: false, name: payer?.name ?? participant };
  });
  if (payers.length > 2) return t('groups.payers', { count: payers.length });
  const [first, second] = [
    ...payers.filter((p) => p.yours),
    ...payers.filter((p) => !p.yours),
  ].map((p) => p.name);
  return second === undefined
    ? t('groups.paidBy', { name: first })
    : t('groups.paidByTwo', { first, second });
}

/** What a card's button looks like, an expense's and a repayment's alike, also while it is pressed. */
const contentStyle =
  (pressedSurface: ColorValue) =>
  ({ pressed }: { pressed: boolean }) => [
    styles.content,
    pressed && { backgroundColor: pressedSurface },
  ];

/** A card's upper line, of an expense, a repayment and a pending payment alike. */
function TitleLine({
  title,
  unsent = false,
  amount,
  amountColor,
}: {
  title: string;
  /** Whether it has the clock of what is not uploaded yet. */
  unsent?: boolean;
  amount?: string;
  amountColor?: ColorValue;
}) {
  const colors = useThemeColors();
  return (
    <View style={styles.main}>
      <View style={styles.titleBox}>
        <FadeText
          containerStyle={styles.shrinks}
          style={[styles.title, { color: colors.text }]}
        >
          {title}
        </FadeText>
        {unsent && (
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
      {amount !== undefined && (
        <Text style={[styles.amount, { color: amountColor ?? colors.text }]}>
          {amount}
        </Text>
      )}
    </View>
  );
}

/** A card's line with its category, and at its right `children`. */
function CategoryLine({
  name,
  color,
  children,
}: {
  name: string;
  color: string;
  children: ReactNode;
}) {
  const colors = useThemeColors();
  return (
    <View style={styles.category}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.dot, { backgroundColor: color }]}
      />
      <FadeText
        containerStyle={styles.shrinks}
        style={[styles.detail, { color: colors.textMuted }]}
      >
        {name}
      </FadeText>
      <View style={styles.gap} />
      {children}
    </View>
  );
}

export function ExpenseCard({
  expense,
  amountMinor = expense.amountMinor,
  trailing,
  search = '',
  onPress,
  onDelete,
}: {
  expense: ExpenseView;
  amountMinor?: number;
  /** What the card shows at the right of the category, in place of the group's name. */
  trailing?: string;
  /** What the list is searched for: the card shows where its note matches (LEDGER-442.1). */
  search?: string;
  onPress: () => void;
  onDelete?: () => void;
}) {
  const t = useMessages();

  const colors = useThemeColors();
  const dragIsNoPress = useSidewaysDragIsNoPress();
  const locale = useLocale();
  const amount = formatCurrency(amountMinor, expense.currency, locale);
  const date = formatExpenseDate(expense.date, locale);
  const right =
    trailing ??
    (expense.group &&
      (expense.group.archived
        ? t('groups.archivedName', { name: expense.group.name })
        : expense.group.name));
  const marks = [
    ...(expense.yours ? [t(REPLACED)] : []),
    ...(expense.duplicateOf ? [t(POSSIBLE_DUPLICATE)] : []),
  ];
  const excerpt = noteExcerpt(expense.note, search, [
    expense.title,
    displayName(expense.category, t),
    trailing === undefined ? expense.group?.name : undefined,
  ]);
  const throughMatch = excerpt && (
    <>
      {excerpt.before}
      <Text style={styles.match}>{excerpt.match}</Text>
    </>
  );
  const metadata = [
    ...(excerpt ? [excerpt.before + excerpt.match + excerpt.after] : []),
    expenseCategory(expense, t),
    ...(right ? [right] : []),
    date,
    ...(expense.unsent ? [t('sync.unsent')] : []),
    ...marks,
  ];
  const card = (
    <GroupedSection>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[expense.title, amount, ...metadata].join(
          t('common.speechSeparator'),
        )}
        accessibilityActions={
          onDelete ? [{ name: 'delete', label: t('ledger.delete') }] : undefined
        }
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === 'delete') onDelete?.();
        }}
        onPress={onPress}
        style={contentStyle(colors.pressedSurface)}
      >
        <CategoryEmoji emoji={expense.categoryEmoji} />
        <View style={styles.lines}>
          <TitleLine
            title={expense.title}
            unsent={expense.unsent}
            amount={amount}
          />
          {excerpt && (
            <FadeText
              keepInSight={throughMatch}
              style={[styles.detail, { color: colors.textMuted }]}
            >
              {throughMatch}
              {excerpt.after}
            </FadeText>
          )}
          <CategoryLine
            name={expenseCategory(expense, t)}
            color={expense.category.color}
          >
            {right && (
              <FadeText
                containerStyle={styles.shrinks}
                style={[styles.detail, { color: colors.textMuted }]}
              >
                {right}
              </FadeText>
            )}
          </CategoryLine>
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
          caption={t('common.delete')}
          icon={{ ios: 'trash.fill', android: 'delete' }}
          accessibilityLabel={t('ledger.deleteName', { title: expense.title })}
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
export function repaymentTitle(
  repayment: RepaymentPeople,
  userId: string,
  t: Translate,
) {
  const { payerName: payer, receiverName: receiver } = repayment;
  if (repayment.payerUserId === userId)
    return t('repayments.youPaid', { receiver });
  if (repayment.receiverUserId === userId)
    return t('repayments.paidYou', { payer });
  return t('repayments.paid', { payer, receiver });
}

/**
 * A repayment's first line for who paid and who received by member ID, with the names
 * `members` gives them: Changes Not Applied names them this way (LEDGER-387.1).
 */
export function repaymentTitleAmong(
  { payer, receiver }: { payer: string; receiver: string },
  members: readonly { id: string; userId: string | null; name: string }[],
  userId: string,
  t: Translate,
) {
  // One who is no member, nor a former one, is named by the ID (LEDGER-389.1).
  const [from, to] = [payer, receiver].map(
    (id) =>
      members.find((member) => member.id === id) ?? {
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
    t,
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
  const t = useMessages();

  const colors = useThemeColors();
  const dragIsNoPress = useSidewaysDragIsNoPress();
  const locale = useLocale();
  const { userId } = useLocalIdentity();
  const amount = formatCurrency(
    repayment.amountMinor,
    repayment.currency,
    locale,
  );
  const title = repaymentTitle(repayment, userId, t);
  return (
    <View style={styles.card} {...dragIsNoPress}>
      <GroupedSection>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={[
            title,
            amount,
            t('repayments.title'),
            formatExpenseDate(repayment.date, locale),
            ...(repayment.unsent ? [t('sync.unsent')] : []),
            ...(repayment.yours ? [t(REPLACED)] : []),
          ].join(t('common.speechSeparator'))}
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
            <TitleLine
              title={title}
              unsent={repayment.unsent}
              amount={amount}
            />
            <Text style={[styles.repayment, { color: colors.textMuted }]}>
              {t('repayments.title')}
            </Text>
            {repayment.yours && (
              <View style={styles.mark}>
                <ReviewIcon size={16} />
                <Text style={[styles.markText, { color: colors.text }]}>
                  {t(REPLACED)}
                </Text>
              </View>
            )}
          </View>
        </Pressable>
      </GroupedSection>
    </View>
  );
}

/**
 * A pending payment's row on the expense list (LEDGER-722.2): a card like an expense's, which a tap
 * opens New Expense from (LEDGER-723.2) and a swipe dismisses (LEDGER-743.1).
 */
export function PendingPaymentCard({
  payment,
  onPress,
  onDismiss,
}: {
  payment: PendingPayment;
  onPress: () => void;
  onDismiss: () => void;
}) {
  const t = useMessages();
  const colors = useThemeColors();
  const locale = useLocale();
  const paid = amountPaid(payment);
  const amount =
    paid && formatCurrency(paid.amountMinor, paid.currency, locale);
  const { title } = payment;
  const shownTitle = title ?? t('ledger.payment');
  const category = displayName(payment.category, t);
  return (
    <View style={styles.card}>
      <SwipeAction
        caption={t('ledger.dismiss')}
        icon={{ ios: 'minus', android: 'remove' }}
        accessibilityLabel={
          title === null
            ? t('ledger.dismissNameless')
            : t('ledger.dismissNamed', { title })
        }
        onPress={onDismiss}
      >
        <GroupedSection>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={[
              shownTitle,
              ...(amount ? [amount] : []),
              t('ledger.pending'),
              category,
              formatExpenseDate(payment.date, locale),
            ].join(t('common.speechSeparator'))}
            accessibilityHint={t('ledger.openNew')}
            accessibilityActions={[
              { name: 'dismiss', label: t('ledger.dismissNameless') },
            ]}
            // The row has no other action.
            onAccessibilityAction={onDismiss}
            onPress={onPress}
            style={contentStyle(colors.pressedSurface)}
          >
            <CategoryEmoji emoji={categoryEmoji(payment.category)} />
            <View style={styles.lines}>
              <TitleLine
                title={shownTitle}
                amount={amount}
                amountColor={colors.textMuted}
              />
              <CategoryLine name={category} color={payment.category.color}>
                <Text style={[styles.detail, { color: colors.textMuted }]}>
                  {t('ledger.pending')}
                </Text>
              </CategoryLine>
            </View>
          </Pressable>
        </GroupedSection>
      </SwipeAction>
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
  // The category's color, which does not grow with the text (LEDGER-33.6).
  dot: circle(12),
  shrinks: { flexShrink: 1 },
  gap: { flexGrow: 1, minWidth: 4 },
  detail: { fontSize: fontSizes.cardDetail },
  match: { fontWeight: '700' },
  // Where a card's category line is.
  repayment: { marginTop: 8, fontSize: fontSizes.cardDetail },
  mark: { marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 6 },
  // Wraps at large text sizes instead of fading out: the mark is read whole (LEDGER-155.1).
  markText: { flexShrink: 1, fontSize: fontSizes.cardDetail },
});
