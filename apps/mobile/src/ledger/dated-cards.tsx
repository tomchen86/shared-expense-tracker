import { Fragment, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useThemeColors } from '../ui/theme';
import { useLocale } from '../ui/i18n/provider';
import { formatExpenseDate } from './format-date';
import { fontSizes } from '../ui/sizes';

/**
 * The card or the row of each of `items`, in their order, with the date as a heading above each run
 * of them of that day.
 */
export function DatedCards<Item extends { id: string; date: string }>({
  items,
  card,
}: {
  items: Item[];
  card: (item: Item) => ReactNode;
}) {
  return items.map((item, index) => (
    <Fragment key={item.id}>
      <DateHeading item={item} previous={items[index - 1]} />
      {card(item)}
    </Fragment>
  ));
}

/**
 * The date above `item`'s card or row, when the one before it, `previous`, is of another day or there
 * is none, with `trailing` at the right of its line.
 */
export function DateHeading({
  item,
  previous,
  trailing,
}: {
  item: { date: string };
  previous: { date: string } | undefined;
  trailing?: ReactNode;
}) {
  const colors = useThemeColors();
  const locale = useLocale();
  if (item.date === previous?.date) return null;
  return (
    <View style={[styles.line, previous !== undefined && styles.notFirst]}>
      <Text
        accessibilityRole="header"
        style={[styles.date, { color: colors.textMuted }]}
      >
        {formatExpenseDate(item.date, locale)}
      </Text>
      {trailing}
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 16,
    marginBottom: 8,
  },
  // At the largest text what is beside it would leave less than a year's width, and at a thousand
  // items less than a digit's (SHELL-163.1).
  date: { flex: 1, minWidth: '45%', fontSize: fontSizes.footnote },
  notFirst: { marginTop: 12 },
});
