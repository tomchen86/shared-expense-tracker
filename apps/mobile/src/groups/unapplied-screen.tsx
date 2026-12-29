import { translate } from '../ui/i18n';
import { displayName } from '../categories/display';
import { formatCurrency } from '../ui/i18n/formats';
import { useCallback, useRef, useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
  checkSyncEvent,
  moneyRefusal,
  type SyncEvent,
} from '@shared-expense/domain';
import { repaymentTitleAmong } from '../ledger/expense-card';
import { formatExpenseDate } from '../ledger/format-date';
import {
  moneyPeople,
  ReviewAction,
  ReviewLabel,
  ReviewPanel,
} from '../ledger/review-block';
import { useLocalDatabase, useLocalIdentity } from '../shell';
import { dismissUnapplied, listGroupUnapplied } from '../sync/unapplied';
import { useSyncedFocusEffect } from '../sync/use-synced-focus-effect';
import { HeaderActions } from '../ui/header-actions';
import { useThemeColors } from '../ui/theme';
import {
  useLocale,
  message as currentMessage,
  useMessages,
} from '../ui/i18n/provider';
import { useSheetScroll } from '../ui/use-sheet-scroll';
import type { GroupMember } from './index';
import { useGroup } from './use-group';
import { fontSizes } from '../ui/sizes';

type Changes = Awaited<ReturnType<typeof listGroupUnapplied>>;

const clockExplanation = 'sync.clockAhead';
const otherExplanation = 'sync.refused';

function describe(
  change: Changes[number],
  members: GroupMember[],
  userId: string,
  locale: string,
) {
  const t = translate(locale);
  // A label is told from the lines below it by what it is: an expense can have its words as
  // its name (LEDGER-790.1).
  const lines: (string | { label: string })[] = [];
  // Content the domain does not accept as an event, which only an import can bring under
  // another reason, shows as one of the structure (GROUPS-205.1).
  const verdict = checkSyncEvent(change.content, null);
  if (
    change.reason === 'structure' ||
    verdict.status === 'unsupported' ||
    (verdict.status === 'refused' && verdict.reason === 'structure')
  )
    return { title: t('sync.notApplied'), lines };
  const event = change.content as SyncEvent;
  if (event.type === 'repayment') {
    // A repayment's block (LEDGER-387.2): the repayment as it is stored now, in the trash
    // or out of it, then what the event set, in this order.
    const units = 'units' in event ? event.units : undefined;
    const added = units !== undefined && Object.keys(units).length === 3;
    if (!added && change.currentName)
      lines.push(
        { label: t('repayments.title') },
        repaymentTitleAmong(
          JSON.parse(change.currentName) as { payer: string; receiver: string },
          members,
          userId,
          t,
        ),
      );
    if (units) {
      lines.push({ label: t('sync.entered') });
      const money = units.money?.value;
      if (money && moneyRefusal(money) === undefined)
        lines.push(
          formatCurrency(money.amountMinor, money.currency, locale),
          repaymentTitleAmong(money, members, userId, t),
        );
      if (units.date) lines.push(formatExpenseDate(units.date.value, locale));
      if (units.trashed && !added)
        lines.push(
          units.trashed.value ? t('sync.deleted') : t('sync.restored'),
        );
    }
    return {
      title: added
        ? t('sync.repaymentFailed')
        : t('sync.repaymentChangeFailed'),
      lines,
    };
  }
  if (event.type !== 'expense') {
    switch (event.type) {
      case 'group':
        lines.push(t('sync.groupName', { name: event.units.name!.value }));
        break;
      case 'category':
      case 'member': {
        const unit = 'units' in event ? event.units.name?.value : undefined;
        // A rejected rename names the attempted value. For a color, archive
        // or icon change, use the category as it is on this phone now.
        const name = unit ?? change.currentCategory ?? change.currentName;
        const labels =
          event.type === 'category'
            ? ({
                named: 'sync.categoryName',
                unnamed: 'categories.singular',
              } as const)
            : ({ named: 'sync.memberName', unnamed: 'groups.member' } as const);
        lines.push(
          name
            ? t(labels.named, { name: displayName(name, t) })
            : t(labels.unnamed),
        );
        break;
      }
      case 'invite':
        lines.push(t('join.link'));
        break;
      case 'distinct':
        lines.push(t('sync.notDuplicate'));
        break;
      case 'device':
        // An approval's entry names a member; a rotation's says a device left (GROUPS-172.4).
        lines.push(
          event.units.member?.value === null
            ? t('sync.memberRemoval')
            : t('sync.approval'),
        );
        break;
    }
    return { title: t('sync.groupFailed'), lines };
  }

  const units = 'units' in event ? event.units : undefined;
  // The six units of an expense's first event, with or without its store (LEDGER-230.6).
  const added =
    units && Object.keys(units).filter((name) => name !== 'store').length === 6;
  if (!added && change.currentName)
    lines.push({ label: t('ledger.expense') }, change.currentName);
  if (units) {
    lines.push({ label: t('sync.entered') });
    if (units.title) lines.push(units.title.value);
    const money = units.money?.value;
    if (money && moneyRefusal(money) === undefined)
      lines.push(
        formatCurrency(money.amountMinor, money.currency, locale),
        ...moneyPeople(money, { members }, userId, t, locale),
      );
    if (units.date) lines.push(formatExpenseDate(units.date.value, locale));
    if (units.category) lines.push(units.category.value.name);
    if (units.store) lines.push(units.store.value?.name ?? t('sync.noStore'));
    if (units.note) lines.push(units.note.value ?? t('sync.noNote'));
    // A shared ledger's expense goes to its group's Deleted Expenses, not to Trash (LEDGER-230.6).
    if (units.trashed && !added)
      lines.push(units.trashed.value ? t('sync.deleted') : t('sync.restored'));
  }
  return {
    title: added ? t('sync.expenseFailed') : t('sync.expenseChangeFailed'),
    lines,
  };
}

export function UnappliedScreen() {
  const t = useMessages();

  const { id } = useLocalSearchParams<{ id: string }>();
  const database = useLocalDatabase();
  const { userId } = useLocalIdentity();
  const [group] = useGroup(id, { startFromLatest: true });
  const locale = useLocale();
  const colors = useThemeColors();
  const scroll = useSheetScroll();
  const [changes, setChanges] = useState<Changes>([]);
  const [error, setError] = useState<unknown>();
  const saving = useRef(new Set<string>());
  useSyncedFocusEffect(
    database,
    id,
    useCallback(() => {
      let active = true;
      void listGroupUnapplied(database, id).then(
        (rows) => {
          if (!active) return;
          setChanges(rows);
          if (!rows.length && saving.current.size) router.back();
        },
        (failure: unknown) => {
          if (active) setError(failure);
        },
      );
      return () => {
        active = false;
      };
    }, [database, id]),
  );

  async function dismiss(changeId: string) {
    if (saving.current.has(changeId)) return;
    saving.current.add(changeId);
    try {
      await dismissUnapplied(database, id, changeId);
    } catch {
      saving.current.delete(changeId);
      Alert.alert(
        currentMessage('sync.dismissError'),
        currentMessage('common.saveFailed'),
        [{ text: currentMessage('common.ok') }],
      );
    }
  }
  if (error) throw error;
  return (
    <>
      <Stack.Screen
        options={{
          ...scroll.screenOptions,
          contentStyle: { backgroundColor: colors.background },
        }}
      />
      <HeaderActions
        cancel={{ label: t('common.close'), onPress: () => router.back() }}
      />
      <ScrollView
        collapsable={false}
        {...scroll.scrollProps}
        contentContainerStyle={{
          padding: 20,
          paddingBottom: 32 + scroll.bottomPadding,
        }}
      >
        {group &&
          changes.map((change) => {
            const { title, lines } = describe(
              change,
              [...group.members, ...group.formerMembers],
              userId,
              locale,
            );
            return (
              <ReviewPanel
                key={change.id}
                title={title}
                explanation={
                  change.reason === 'clock'
                    ? t(clockExplanation)
                    : t(otherExplanation)
                }
              >
                {lines.length > 0 && (
                  <View
                    style={{ paddingHorizontal: 16, paddingBottom: 16, gap: 4 }}
                  >
                    {lines.map((line, index) =>
                      typeof line === 'string' ? (
                        <Text
                          key={index}
                          style={{
                            fontSize: fontSizes.callout,
                            color: colors.text,
                          }}
                        >
                          {line}
                        </Text>
                      ) : (
                        // Nearer to its own lines than to the ones above it.
                        <View key={index} style={index > 0 && { marginTop: 8 }}>
                          <ReviewLabel>{line.label}</ReviewLabel>
                        </View>
                      ),
                    )}
                  </View>
                )}
                <ReviewAction
                  label={t('sync.dismiss')}
                  onPress={() => void dismiss(change.id)}
                />
              </ReviewPanel>
            );
          })}
      </ScrollView>
    </>
  );
}
