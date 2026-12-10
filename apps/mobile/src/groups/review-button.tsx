import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { ReviewIcon } from '../ledger/review-mark';
import { GroupedSection } from '../ui/grouped-section';
import { useThemeColors } from '../ui/theme';
import { fontSizes } from '../ui/sizes';

/**
 * A button among a group's notices (GROUPS-177.1), or above its Balances, that says what waits for
 * the person or what they can do, and leads there. A screen reader reads the sentence and the
 * hint, not the icon or the chevron.
 */
function NoticeButton({
  label,
  hint,
  icon,
  onPress,
}: {
  label: string;
  hint: string;
  icon?: ReactNode;
  onPress: () => void;
}) {
  const colors = useThemeColors();
  return (
    <GroupedSection style={styles.section}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={hint}
        onPress={onPress}
        style={({ pressed }) => [
          styles.button,
          pressed && { backgroundColor: colors.pressedSurface },
        ]}
      >
        {icon}
        <Text style={[styles.text, { color: colors.text }]}>{label}</Text>
        <Text accessible={false} style={{ color: colors.textMuted }}>
          ›
        </Text>
      </Pressable>
    </GroupedSection>
  );
}

/** What a button says of `count` expenses or repayments that need review. */
const needReview = (count: number, what: 'expense' | 'repayment') =>
  count === 1 ? `1 ${what} needs review` : `${count} ${what}s need review`;

/**
 * The button that says how many of the group's expenses need review, and opens the
 * first (GROUPS-107.3).
 */
export function ReviewButton({
  count,
  onPress,
}: {
  count: number;
  onPress: () => void;
}) {
  return (
    <NoticeButton
      label={needReview(count, 'expense')}
      hint="Opens the first one"
      icon={<ReviewIcon size={18} />}
      onPress={onPress}
    />
  );
}

/**
 * The button that says how many of the group's repayments need review, and opens the first
 * (GROUPS-197.1).
 */
export function RepaymentReviewButton({
  count,
  onPress,
}: {
  count: number;
  onPress: () => void;
}) {
  return (
    <NoticeButton
      label={needReview(count, 'repayment')}
      hint="Opens the first one"
      icon={<ReviewIcon size={18} />}
      onPress={onPress}
    />
  );
}

/**
 * The button that says how many changes weren't applied to the group, and opens
 * Changes Not Applied (GROUPS-170.3).
 */
export function UnappliedButton({
  count,
  onPress,
}: {
  count: number;
  onPress: () => void;
}) {
  return (
    <NoticeButton
      label={
        count === 1
          ? "1 change wasn't applied"
          : `${count} changes weren't applied`
      }
      hint="Opens the list"
      icon={<ReviewIcon size={18} />}
      onPress={onPress}
    />
  );
}

/**
 * The button that says how many people have asked to join the shared ledger, and opens
 * its Members (GROUPS-130.2).
 */
export function JoinRequestsButton({
  count,
  onPress,
}: {
  count: number;
  onPress: () => void;
}) {
  return (
    <NoticeButton
      label={
        count === 1 ? '1 person wants to join' : `${count} people want to join`
      }
      hint="Opens Members"
      onPress={onPress}
    />
  );
}

/** The row above the blocks of Balances that opens the group's New Repayment (GROUPS-178.1). */
export function RecordRepaymentButton({ onPress }: { onPress: () => void }) {
  return (
    <NoticeButton
      label="Record Repayment"
      hint="Opens New Repayment"
      onPress={onPress}
    />
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: 20 },
  button: {
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  text: { flex: 1, fontSize: fontSizes.callout },
});
