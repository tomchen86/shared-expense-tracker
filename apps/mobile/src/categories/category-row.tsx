import { useMessages } from '../ui/i18n/provider';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRowFill } from '../ui/grouped-section';
import { SwipeAction, useCloseSwipeRows } from '../ui/swipe-action';
import { useThemeColors } from '../ui/theme';
import { isUncategorizedCategory, type Category } from './repository';
import { fontSizes, circle } from '../ui/sizes';

interface CategoryRowProps {
  category: Category;
  label: string;
  used: boolean;
  readOnly?: boolean;
  onPress?: () => void;
  onRemove: () => void;
}

export function CategoryRow({
  category,
  label,
  used,
  readOnly = false,
  onPress,
  onRemove,
}: CategoryRowProps) {
  const t = useMessages();

  const colors = useThemeColors();
  const rowFill = useRowFill();
  const closeRows = useCloseSwipeRows();
  const reserved = isUncategorizedCategory(category);
  const action =
    reserved || readOnly || (category.isArchived && used)
      ? undefined
      : category.isArchived
        ? t('common.delete')
        : t('common.remove');
  const content = (
    <>
      <View style={[styles.dot, { backgroundColor: category.color }]} />
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
      {category.isArchived && !readOnly && (
        <Text style={{ color: colors.accent }}>{t('categories.restore')}</Text>
      )}
    </>
  );

  if (reserved) return <View style={styles.row}>{content}</View>;
  if (readOnly)
    return (
      <View accessible accessibilityLabel={label} style={styles.row}>
        {content}
      </View>
    );

  return (
    <SwipeAction
      icon={{ ios: 'trash.fill', android: 'delete' }}
      accessibilityLabel={action}
      disabled={!action}
      staysInList
      onPress={onRemove}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          category.isArchived
            ? t('categories.restoreName', { name: label })
            : label
        }
        accessibilityActions={
          action ? [{ name: 'remove', label: action }] : undefined
        }
        onAccessibilityAction={(event) => {
          if (action && event.nativeEvent.actionName === 'remove') {
            closeRows();
            onRemove();
          }
        }}
        onPress={() => {
          closeRows();
          onPress?.();
        }}
        style={({ pressed }) => [
          styles.row,
          { backgroundColor: rowFill },
          pressed && { backgroundColor: colors.pressedSurface },
        ]}
      >
        {content}
      </Pressable>
    </SwipeAction>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  dot: { ...circle(20), marginRight: 14 },
  label: { fontSize: fontSizes.body, flex: 1 },
});
