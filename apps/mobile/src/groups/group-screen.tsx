import { useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useLocalDatabase, useLocalIdentity } from '../shell';
import { AddButton } from '../ui/add-button';
import { GroupedSection } from '../ui/grouped-section';
import { HeaderActions } from '../ui/header-actions';
import { useThemeColors } from '../ui/theme';
import {
  useLocale,
  message as currentMessage,
  useMessages,
} from '../ui/i18n/provider';
import { ExpenseCard, paidBy } from '../ledger/expense-card';
import { searchHandoff } from '../ledger/list-handoff';
import { PeriodList, useListPeriod } from '../ledger/list-period-ui';
import { useTrashActions } from '../ledger/trash-provider';
import { useAddExpense } from '../ledger/use-add-expense';
import { useUnseenDeletions } from '../ledger/use-deleted-expenses';
import {
  useGroupReview,
  useRepaymentsToReview,
} from '../ledger/use-expense-list';
import { apiUrl } from '../sharing/api-address';
import { useMembersFromPush } from '../sharing/use-push-taps';
import { useReceivedRequests } from '../sharing/received-requests';
import { syncGroup } from '../sync/loop';
import { deleteReadOnlyCopy, type ReadOnlyCopy } from '../sync/read-only-copy';
import { useSyncNotices } from '../sync/use-sync-notices';
import { groupTotals, yourNets } from './format-balance';
import { useGroupAmounts } from './group-amounts';
import type { GroupBase } from './group-base';
import { GroupLargeTitle, useLargeTitleScroll } from './group-large-title';
import { CopyBanner } from './copy-banner';
import { GroupSummary } from './group-summary';
import { isReadOnlyGroup } from './index';
import {
  JoinRequestsButton,
  RepaymentReviewButton,
  ReviewButton,
  UnappliedButton,
} from './review-button';
import { useGroup } from './use-group';
import { useGroupArchive } from './use-group-archive';
import { fontSizes } from '../ui/sizes';

export function GroupScreen({ base = '/groups' }: { base?: GroupBase }) {
  const t = useMessages();

  const { id, search } = useLocalSearchParams<{
    id: string;
    search?: string;
  }>();
  const colors = useThemeColors();
  const [group, setGroup, pendingRead] = useGroup(id);
  const database = useLocalDatabase();
  useMembersFromPush(database, group);
  const locale = useLocale();
  const notices = useSyncNotices(
    database,
    group?.shared ? id : undefined,
    locale,
  );
  const url = group?.shared ? apiUrl() : undefined;
  const [pulling, setPulling] = useState<string>();
  function refresh(url: string) {
    setPulling(id);
    const done = () => setPulling(undefined);
    void syncGroup(database, { groupId: id, apiUrl: url }).then(done, done);
  }
  // Only an unarchived shared ledger has any (SHARING-190.2).
  const asking = useReceivedRequests(database, id).requests.length;
  /** Runs `go` if the group can be changed, once a read in progress has finished. */
  function whenUnarchived(go: () => void) {
    const read = pendingRead();
    if (read === undefined) {
      if (group && !isReadOnlyGroup(group)) go();
      return;
    }
    void read.then(
      (fresh) => {
        if (fresh && !isReadOnlyGroup(fresh)) go();
      },
      () => undefined,
    );
  }
  const { next, ...addExpense } = useAddExpense(id, whenUnarchived, [
    {
      name: 'invite',
      // Only a group that nobody else is in yet, and that can be changed (GROUPS-225.1). Until it is
      // read there is no + either, whose hint could come first.
      isDue:
        !!group &&
        !isReadOnlyGroup(group) &&
        !group.shared &&
        group.members.length === 1,
    },
  ]);
  // An archived group and a read-only copy can only be looked at (GROUPS-156.2).
  const readOnly = group ? isReadOnlyGroup(group) : false;
  const [deleting, setDeleting] = useState(false);
  /** Deletes this copy from the phone once the user has confirmed (GROUPS-157.2 to 159.1). */
  function deleteCopy(copy: ReadOnlyCopy) {
    Alert.alert(
      currentMessage('groups.deleteCopyTitle'),
      copy.unsent
        ? copy.unsent === 1
          ? currentMessage('groups.deleteUnsent.one')
          : currentMessage('groups.deleteUnsent.other', { count: copy.unsent })
        : currentMessage('groups.deleteWarning'),
      [
        { text: currentMessage('common.cancel'), style: 'cancel' },
        {
          text: currentMessage('common.delete'),
          style: 'destructive',
          onPress: () => {
            setDeleting(true);
            deleteReadOnlyCopy(database, id).then(
              () => router.back(),
              () => {
                setDeleting(false);
                Alert.alert(
                  currentMessage('groups.deleteCopyError'),
                  currentMessage('groups.deleteCopyFailed'),
                  [{ text: currentMessage('common.ok') }],
                );
              },
            );
          },
        },
      ],
      { cancelable: true },
    );
  }
  const { pending, save } = useGroupArchive();
  const { move } = useTrashActions();
  const { userId } = useLocalIdentity();
  const titleScroll = useLargeTitleScroll();
  // The Expenses tab has one details screen, whichever list opens it (LEDGER-36.1).
  const expenses =
    base === '/matched-group' ? '/expenses' : (`${base}/expenses` as const);
  const periods = useListPeriod(id, searchHandoff.useReceived(search));
  // Expenses and repayments another phone deleted that this phone has not seen (GROUPS-175.3).
  const unseen = useUnseenDeletions(id) ?? 0;
  // Every expense of the group that needs review, whatever the list shows of them, in the
  // order of LEDGER-28.1 (GROUPS-107.3).
  const toReview =
    useGroupReview(id)?.filter(
      (expense) => expense.yours || expense.duplicateOf,
    ) ?? [];
  // Every repayment of the group that needs review, the first of Newest First first
  // (GROUPS-197.1).
  const repaymentsToReview = useRepaymentsToReview(id) ?? [];
  // Your balance uses every expense and every repayment out of the trash (GROUPS-69.7). The total uses every
  // card that passes the dates and the filter, and no repayment (GROUPS-68.10, LEDGER-118.2).
  const read = useGroupAmounts(group ? [group] : undefined);
  const amounts = (group && read?.get(group.id)) ?? [];
  // Undefined while the period's total is read.
  const total =
    group && periods.summary
      ? groupTotals(periods.summary.totals, locale)
      : undefined;
  const ownId = group?.members.find((member) => member.userId === userId)?.id;
  const rename = () =>
    whenUnarchived(() =>
      router.navigate({ pathname: `${base}/rename`, params: { id } }),
    );
  const membersAction = {
    label: t('groups.members'),
    onPress: () =>
      router.navigate({ pathname: `${base}/members`, params: { id } }),
  };
  const categoriesAction = {
    label: t('categories.title'),
    onPress: () =>
      router.navigate({
        pathname: '/manage-categories',
        params: { scopeKind: 'group', spaceId: id },
      }),
  };
  // The last item, whatever the group is (GROUPS-174.2), with the count of GROUPS-175.3.
  const deletedAction = {
    label: t('trash.deleted'),
    ...(unseen > 0 && { detail: String(unseen) }),
    onPress: () =>
      router.navigate({ pathname: `${base}/deleted`, params: { id } }),
  };
  const canSearch = !!group && periods.cards !== undefined;
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Stack.Screen
        options={{
          title: group
            ? titleScroll.scrolledAway
              ? group.name
              : ''
            : t('groups.details'),
        }}
      />
      {group && (
        <HeaderActions
          filter={periods.filterAction}
          search={canSearch}
          menu={{
            label: t('groups.actions'),
            badge: unseen > 0,
            badgeLabel: t('groups.actionsWithDeleted'),
            hint: next?.name === 'invite' ? next.hint : undefined,
            actions: readOnly
              ? [membersAction, categoriesAction, deletedAction]
              : [
                  membersAction,
                  { label: t('groups.rename'), onPress: rename },
                  categoriesAction,
                  deletedAction,
                ],
          }}
        />
      )}
      {group !== undefined && (
        <PeriodList
          backSwipe
          refreshControl={
            url ? (
              <RefreshControl
                refreshing={pulling === id}
                onRefresh={() => refresh(url)}
              />
            ) : undefined
          }
          periods={periods}
          search={canSearch}
          scrollEventThrottle={16}
          onScroll={titleScroll.onScroll}
          top={
            group && (
              <GroupLargeTitle
                name={group.name}
                onLayout={titleScroll.onTitleLayout}
                onRename={readOnly ? undefined : rename}
              />
            )
          }
          total={
            amounts.length > 0
              ? {
                  value: total === undefined ? '' : total || '—',
                  accessibilityLabel:
                    total === undefined
                      ? periods.name
                      : total
                        ? t('groups.total', {
                            period: periods.name,
                            amount: total,
                          })
                        : t('groups.emptyTotal', { period: periods.name }),
                  onPress: total
                    ? () =>
                        router.navigate({
                          pathname: `${base}/insights`,
                          params: { groupId: id, ...periods.insights() },
                        })
                    : undefined,
                }
              : undefined
          }
          summary={
            <GroupSummary
              nets={yourNets(amounts, ownId!, locale)}
              onOpenBalances={() =>
                router.navigate({
                  pathname: `${base}/balances`,
                  params: { id },
                })
              }
            />
          }
          // In one place under your net balance, or under the large title while there is none
          // (GROUPS-177.2).
          below={
            <>
              {notices.lines.map((notice) => (
                <Text
                  key={notice}
                  style={[styles.notice, { color: colors.textMuted }]}
                >
                  {notice}
                </Text>
              ))}
              {toReview.length > 0 && !group?.readOnlyCopy && (
                <ReviewButton
                  count={toReview.length}
                  onPress={() =>
                    router.navigate(`${expenses}/${toReview[0].id}`)
                  }
                />
              )}
              {repaymentsToReview.length > 0 && (
                <RepaymentReviewButton
                  count={repaymentsToReview.length}
                  onPress={() =>
                    router.navigate(
                      `${base}/repayments/${repaymentsToReview[0].id}`,
                    )
                  }
                />
              )}
              {notices.unapplied > 0 && (
                <UnappliedButton
                  count={notices.unapplied}
                  onPress={() =>
                    router.navigate({
                      pathname: `${base}/unapplied`,
                      params: { id },
                    })
                  }
                />
              )}
              {asking > 0 && group?.shared && !group.archived && (
                <JoinRequestsButton
                  count={asking}
                  onPress={membersAction.onPress}
                />
              )}
              {group?.copy && (
                <CopyBanner
                  copy={group.copy}
                  deleting={deleting}
                  onDelete={() => deleteCopy(group.copy!)}
                />
              )}
              {group?.archived && !group.readOnlyCopy && (
                <ArchivedBanner
                  restoring={pending.has(id)}
                  onRestore={() =>
                    void save(id, false, () =>
                      setGroup(
                        (current) => current && { ...current, archived: false },
                      ),
                    )
                  }
                />
              )}
            </>
          }
          message={
            (!group || periods.summary?.any === false) && (
              <Text style={[styles.message, { color: colors.textMuted }]}>
                {group ? t('groups.empty') : t('groups.missing')}
              </Text>
            )
          }
          onRepaymentPress={(repayment) =>
            router.navigate(`${base}/repayments/${repayment.id}`)
          }
          card={(expense) => (
            <ExpenseCard
              expense={expense}
              search={periods.searched}
              trailing={paidBy(expense, userId, t)}
              onPress={() => router.navigate(`${expenses}/${expense.id}`)}
              onDelete={readOnly ? undefined : () => void move(expense)}
            />
          )}
        />
      )}
      {periods.filters}
      {group && !readOnly && (
        <AddButton
          {...addExpense}
          hint={next?.name === 'add' ? next.hint : undefined}
        />
      )}
    </View>
  );
}

function ArchivedBanner({
  restoring,
  onRestore,
}: {
  restoring: boolean;
  onRestore: () => void;
}) {
  const t = useMessages();

  const colors = useThemeColors();
  return (
    <GroupedSection style={styles.banner}>
      <Text style={{ color: colors.text, fontSize: fontSizes.callout }}>
        {t('groups.archivedReadOnly')}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('groups.restore')}
        accessibilityState={{ disabled: restoring }}
        disabled={restoring}
        onPress={onRestore}
        style={({ pressed }) => [
          styles.restore,
          pressed && { backgroundColor: colors.pressedSurface },
        ]}
      >
        <Text style={{ color: colors.accent, fontSize: fontSizes.body }}>
          {t('groups.restore')}
        </Text>
      </Pressable>
    </GroupedSection>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 112 },
  // On the cards' text edge.
  notice: {
    fontSize: fontSizes.subheadline,
    lineHeight: 20,
    marginHorizontal: 16,
    marginBottom: 16,
  },
  banner: { marginBottom: 20, padding: 16 },
  restore: { minHeight: 44, justifyContent: 'center', marginTop: 8 },
  message: {
    padding: 20,
    marginTop: 48,
    textAlign: 'center',
    fontSize: fontSizes.callout,
  },
});
