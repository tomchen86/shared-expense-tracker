import { formatCurrency } from '../ui/i18n/formats';
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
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
import { useGroupAmounts, type GroupAmounts } from './group-amounts';
import { fontSizes } from '../ui/sizes';

type MemberBalance = NonNullable<
  ReturnType<GroupAmounts[number]['members']['get']>
>;

export function BalancesScreen() {
  const t = useMessages();

  const { id } = useLocalSearchParams<{ id: string }>();
  const [group] = useGroup(id);
  const read = useGroupAmounts(group ? [group] : undefined);
  const { userId } = useLocalIdentity();
  const colors = useThemeColors();
  const sheetScroll = useSheetScroll();
  const amounts = (group && read?.get(group.id)) ?? [];
  // Each currency's rows: the members, then the former members it has a balance for, in the
  // order they were removed (GROUPS-71.4), then each ID an expense or a repayment names that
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
                <BalanceRow
                  key={member.id}
                  name={
                    member.userId === userId
                      ? t('groups.youSuffix', { name: member.name })
                      : member.name
                  }
                  balance={balance}
                  currency={currency}
                />
              ))}
            </GroupedSection>
          </View>
        ))}
      </ScrollView>
    </>
  );
}

/** A person's net in one currency, and below it each amount it is made of that is not 0. */
function BalanceRow({
  name,
  balance: { net, paid, share, repaid, received },
  currency,
}: {
  name: string;
  balance: MemberBalance;
  currency: string;
}) {
  const t = useMessages();
  const locale = useLocale();
  const colors = useThemeColors();
  const { fontScale } = useWindowDimensions();
  const shownNet = formatBalance(net, currency, locale);
  const parts = (
    [
      ['groups.partPaid', paid],
      ['groups.partShare', share],
      ['groups.partRepaid', repaid],
      ['groups.partReceived', received],
    ] as const
  )
    .filter(([, amount]) => amount !== 0n)
    .map(([part, amount]) =>
      t(part, { amount: formatCurrency(amount, currency, locale) }),
    );
  return (
    // One item for a screen reader (GROUPS-206.1).
    <View
      accessible
      accessibilityLabel={[name, shownNet, ...parts].join(
        t('common.speechSeparator'),
      )}
      style={styles.row}
    >
      <View style={styles.nameAndNet}>
        <Text style={[styles.name, { color: colors.text }]}>{name}</Text>
        <Text {...wordAndAmount} style={[styles.net, { color: colors.text }]}>
          {shownNet}
        </Text>
      </View>
      {parts.length > 0 && (
        <View style={[styles.parts, { columnGap: SPACE * fontScale }]}>
          {parts.map((part, index) => (
            <Text
              key={part}
              {...wordAndAmount}
              style={[styles.part, { color: colors.textMuted }]}
            >
              {/* The dot stays with the amount before it, so a line starts with a word. */}
              {index < parts.length - 1 ? `${part}\u00A0·` : part}
            </Text>
          ))}
        </View>
      )}
    </View>
  );
}

/**
 * A word and an amount that go to the next line together (GROUPS-207.1). Wider than the row, they
 * break between the two, and an amount still too wide for its line shrinks until it fits. That
 * takes Android's simple line breaker, which breaks inside a word only when the word is alone on
 * its line: such an amount then needs a third line, so the text shrinks. The default one prefers
 * two lines, the first of them ending inside the amount.
 */
const wordAndAmount = {
  numberOfLines: 2,
  adjustsFontSizeToFit: true,
  textBreakStrategy: 'simple',
} as const;

/** About a space of the amounts' text. */
const SPACE = 4;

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
  row: { paddingHorizontal: 16, paddingVertical: 12, gap: 4 },
  // The net goes below a name that leaves it no room.
  nameAndNet: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: 12,
  },
  name: { fontSize: fontSizes.body },
  net: { fontSize: fontSizes.body },
  parts: { flexDirection: 'row', flexWrap: 'wrap' },
  part: { fontSize: fontSizes.rowDetail },
});
