import { formatCurrency } from '../ui/i18n/formats';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useLocalDatabase, useLocalIdentity } from '../shell';
import { GroupedSection } from '../ui/grouped-section';
import { HeaderActions } from '../ui/header-actions';
import { fontSizes } from '../ui/sizes';
import { useThemeColors } from '../ui/theme';
import { useLocale, useMessages } from '../ui/i18n/provider';
import { repaymentTitle } from './expense-card';
import { DetailRow, styles } from './expense-screen';
import { formatExpenseDate } from './format-date';
import { RepaymentReviewBlock } from './repayment-review-block';
import { readRepayment, type RepaymentDetails } from './repayments';
import { useTrashActions } from './trash-provider';
import { useRepayment } from './use-expenses';

/** Whether the repayment's group can only be looked at: archived, or a read-only copy. */
export const isLockedRepayment = (repayment: RepaymentDetails) =>
  repayment.archived === 1 || repayment.readOnly !== null;

/**
 * A repayment's details, pushed from its row on its group's screen (LEDGER-370.1,
 * LEDGER-371.1), or with `trashed` the read-only details of one in the trash, pushed from its
 * group's Deleted Expenses (LEDGER-380.1). They follow the stored repayment while they are
 * open, also when another phone's event changes it, deletes it or restores it
 * (LEDGER-390.1), and show the mark's block while it needs review (LEDGER-385.2).
 */
export function RepaymentScreen({ trashed = false }: { trashed?: boolean }) {
  const t = useMessages();

  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useThemeColors();
  const locale = useLocale();
  const database = useLocalDatabase();
  const { userId } = useLocalIdentity();
  const actions = useTrashActions();
  const read = useRepayment(id);
  const saving = useRef(false);
  // What the screen shows while it goes back after a Delete or a Restore.
  const [leaving, setLeaving] = useState<RepaymentDetails>();
  const [, showReadError] = useState();
  const repayment =
    leaving ??
    (read && (read.trashOrder !== null) === trashed ? read : undefined);
  const copy = repayment?.readOnly != null;
  const locked = repayment ? isLockedRepayment(repayment) : false;

  /** Once, also when the action arrives again before it is saved (LEDGER-377.1, LEDGER-381.1). */
  async function changeAndReturn(
    current: RepaymentDetails,
    change: (id: string) => Promise<boolean>,
  ) {
    if (saving.current) return;
    saving.current = true;
    setLeaving(current);
    try {
      if (await change(current.id)) router.back();
      else setLeaving(undefined);
    } finally {
      saving.current = false;
    }
  }

  /** Opens Edit Repayment if the repayment, read now, can be changed (SHELL-64.1). */
  async function editIfAllowed() {
    const now = await readRepayment(database, id);
    if (now && now.trashOrder === null && !isLockedRepayment(now))
      router.navigate(`/repayments/${id}/edit`);
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <HeaderActions
        edit={
          trashed || !repayment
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
          trashed || !repayment
            ? undefined
            : {
                label: t('repayments.actions'),
                actions: [
                  {
                    label: t('common.delete'),
                    destructive: true,
                    disabled: locked,
                    onPress: () =>
                      void changeAndReturn(repayment, actions.moveRepayment),
                  },
                ],
              }
        }
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
      >
        {repayment ? (
          <>
            {trashed && (
              <>
                <Text
                  style={{ color: colors.textMuted, fontSize: fontSizes.body }}
                >
                  {t('repayments.deleted')}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('common.restore')}
                  accessibilityState={{ disabled: copy }}
                  disabled={copy}
                  style={styles.restore}
                  onPress={() =>
                    void changeAndReturn(repayment, actions.restoreRepayment)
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
            {!trashed && repayment.yours && (
              <RepaymentReviewBlock
                repayment={repayment}
                yours={repayment.yours}
              />
            )}
            <Text style={[styles.title, { color: colors.text }]}>
              {repaymentTitle(repayment, userId, t)}
            </Text>
            <View style={styles.amountRow}>
              <Text style={[styles.amount, { color: colors.text }]}>
                {formatCurrency(
                  repayment.amountMinor,
                  repayment.currency,
                  locale,
                )}
              </Text>
              <Text style={[styles.date, { color: colors.textMuted }]}>
                {formatExpenseDate(repayment.date, locale)}
              </Text>
            </View>
            <GroupedSection style={styles.groupRows}>
              <DetailRow
                label={t('groups.singular')}
                value={repayment.groupName}
              />
              {locked && (
                <DetailRow
                  label={t('common.status')}
                  value={copy ? t('groups.copy') : t('ledger.archived')}
                />
              )}
            </GroupedSection>
          </>
        ) : read !== undefined ? (
          <Text style={[styles.missing, { color: colors.textMuted }]}>
            {t('repayments.missing')}
          </Text>
        ) : null}
      </ScrollView>
    </View>
  );
}

/** A repayment in the trash, from its group's Deleted Expenses (LEDGER-380.1). */
export function DeletedRepaymentScreen() {
  return <RepaymentScreen trashed />;
}
