import { formatCurrency } from '../ui/i18n/formats';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useLocalIdentity } from '../shell';
import { GroupedSection } from '../ui/grouped-section';
import { HeaderActions } from '../ui/header-actions';
import { useThemeColors } from '../ui/theme';
import { useSheetScroll } from '../ui/use-sheet-scroll';
import { useLocale, useMessages } from '../ui/i18n/provider';
import { isReadOnlyGroup } from './index';
import { RecordRepaymentButton } from './review-button';
import { useGroup } from './use-group';
import { formatBalance } from './format-balance';
import { useGroupAmounts } from './group-amounts';
import { fontSizes } from '../ui/sizes';

export function BalancesScreen() {
  const t = useMessages();

  const { id } = useLocalSearchParams<{ id: string }>();
  const [group] = useGroup(id);
  const read = useGroupAmounts(group ? [group] : undefined);
  const { userId } = useLocalIdentity();
  const colors = useThemeColors();
  const sheetScroll = useSheetScroll();
  const locale = useLocale();
  const amounts = (group && read?.get(group.id)) ?? [];
  // Each currency's rows: the members, then the former members it has a balance for, in the
  // order they were removed (GROUPS-71.3), then each ID an expense or a repayment names that
  // is neither, by the ID, in the order of its UTF-16 code units (GROUPS-196.1, GROUPS-204.1).
  const blocks = amounts.map(({ currency, members }) => ({
    currency,
    rows: [
      ...group!.members,
      ...group!.formerMembers
        .slice()
        .reverse()
        .filter((member) => members.has(member.id)),
      ...[...members.keys()]
        .filter(
          (id) =>
            ![...group!.members, ...group!.formerMembers].some(
              (member) => member.id === id,
            ),
        )
        .sort()
        .map((id) => ({ id, userId: null, name: id })),
    ].map((member) => ({ member, balance: members.get(member.id)! })),
  }));
  return (
    <>
      <Stack.Screen
        options={{
          ...sheetScroll.screenOptions,
          contentStyle: { backgroundColor: colors.background },
        }}
      />

      <HeaderActions
        cancel={{ label: t('common.close'), onPress: () => router.back() }}
      />
      <ScrollView
        collapsable={false}
        {...sheetScroll.scrollProps}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: 32 + sheetScroll.bottomPadding },
        ]}
      >
        {blocks.length > 0 &&
          blocks.every(({ rows }) =>
            rows.every(({ balance }) => balance.net === 0n),
          ) && (
            <Text
              numberOfLines={1}
              style={[styles.settled, { color: colors.textMuted }]}
            >
              {t('groups.everyoneSettled')}
            </Text>
          )}
        {group && !isReadOnlyGroup(group) && (
          <RecordRepaymentButton
            onPress={() =>
              router.navigate({
                pathname: '/repayments/new',
                params: { groupId: group.id },
              })
            }
          />
        )}
        {blocks.map(({ currency, rows }) => (
          <View key={currency} style={styles.section}>
            {blocks.length > 1 && (
              <Text style={[styles.heading, { color: colors.textMuted }]}>
                {currency}
              </Text>
            )}
            <GroupedSection>
              {rows.map(({ member, balance }) => (
                <View key={member.id} style={styles.row}>
                  <Text
                    style={{ color: colors.text, fontSize: fontSizes.body }}
                  >
                    {member.userId === userId
                      ? t('groups.youSuffix', { name: member.name })
                      : member.name}
                  </Text>
                  <Text style={{ color: colors.text }}>
                    {formatBalance(balance.net, currency, locale)}
                  </Text>
                  <Text style={{ color: colors.textMuted }}>
                    {t('groups.paymentShare', {
                      paid: formatCurrency(balance.paid, currency, locale),
                      share: formatCurrency(balance.share, currency, locale),
                    })}
                  </Text>
                  {(balance.repaid !== 0n || balance.received !== 0n) && (
                    <Text style={{ color: colors.textMuted }}>
                      {t('groups.repaymentTotals', {
                        repaid: formatCurrency(
                          balance.repaid,
                          currency,
                          locale,
                        ),
                        received: formatCurrency(
                          balance.received,
                          currency,
                          locale,
                        ),
                      })}
                    </Text>
                  )}
                </View>
              ))}
            </GroupedSection>
          </View>
        ))}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 32 },
  section: { marginBottom: 20 },
  // On the rows' text edge.
  settled: {
    fontSize: fontSizes.footnote,
    marginHorizontal: 16,
    marginBottom: 12,
  },
  heading: {
    fontSize: fontSizes.footnote,
    marginHorizontal: 16,
    marginBottom: 8,
  },
  row: { padding: 16, gap: 8 },
});
