import { useMessages } from '../ui/i18n/provider';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { ReviewIcon } from '../ledger/review-mark';
import { GroupedSection } from '../ui/grouped-section';
import { useThemeColors } from '../ui/theme';
import { fontSizes } from '../ui/sizes';

/**
 * A button among a group's notices (GROUPS-177.2), or above its Balances, that says what waits for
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
  const t = useMessages();

  return (
    <NoticeButton
      label={
        count === 1
          ? t('sync.reviewExpenses.one')
          : t('sync.reviewExpenses.other', { count })
      }
      hint={t('sync.openFirst')}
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
  const t = useMessages();

  return (
    <NoticeButton
      label={
        count === 1
          ? t('sync.reviewRepayments.one')
          : t('sync.reviewRepayments.other', { count })
      }
      hint={t('sync.openFirst')}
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
  const t = useMessages();

  return (
    <NoticeButton
      label={
        count === 1
          ? t('sync.rejected.one')
          : t('sync.rejected.other', { count })
      }
      hint={t('sync.openList')}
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
  const t = useMessages();

  return (
    <NoticeButton
      label={
        count === 1
          ? t('join.requestsCount.one')
          : t('join.requestsCount.other', { count })
      }
      hint={t('sync.openMembers')}
      onPress={onPress}
    />
  );
}

/** The row above the blocks of Balances that opens the group's New Repayment (GROUPS-178.1). */
export function RecordRepaymentButton({ onPress }: { onPress: () => void }) {
  const t = useMessages();

  return (
    <NoticeButton
      label={t('repayments.record')}
      hint={t('repayments.openNew')}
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
