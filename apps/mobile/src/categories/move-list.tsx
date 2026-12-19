import { categoryLabels, displayName } from './display';
import { useMessages } from '../ui/i18n/provider';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ListSheet } from '../ui/list-sheet';
import { useThemeColors } from '../ui/theme';
import type { Category } from './repository';
import { fontSizes, circle } from '../ui/sizes';

/** Remove's Move Expenses… list: the categories to move `category`'s expenses to. */
export function MoveList({
  category,
  categories,
  updating,
  onMove,
  onCancel,
}: {
  /** The category whose expenses move; null while the list is closed. */
  category: Category | null;
  /** The active categories, which the list offers besides `category`. */
  categories: readonly Category[];
  /** Whether a move is being saved: nothing can be chosen or closed meanwhile. */
  updating: boolean;
  onMove: (target: Category) => void;
  onCancel: () => void;
}) {
  const t = useMessages();

  // The sheet keeps its title and rows while it slides away.
  const [shown, setShown] = useState(category);
  if (category !== null && category !== shown) setShown(category);
  return (
    <ListSheet
      visible={category !== null}
      title={
        shown ? t('categories.moveTitle', { name: displayName(shown, t) }) : ''
      }
      cancel={{
        label: t('common.cancel'),
        onPress: onCancel,
        disabled: updating,
      }}
      dismissible={!updating}
      onClose={onCancel}
    >
      {shown && (
        <MoveTargets
          targets={categories.filter((target) => target.id !== shown.id)}
          updating={updating}
          onMove={onMove}
        />
      )}
    </ListSheet>
  );
}

/** The rows, which read their colours where they are drawn: in the sheet. */
function MoveTargets({
  targets,
  updating,
  onMove,
}: {
  targets: readonly Category[];
  updating: boolean;
  onMove: (target: Category) => void;
}) {
  const colors = useThemeColors();
  const labels = categoryLabels(targets, useMessages());
  return targets.map((target) => (
    <Pressable
      key={target.id}
      accessibilityRole="button"
      accessibilityLabel={labels.get(target.id)!}
      accessibilityState={{ disabled: updating }}
      disabled={updating}
      onPress={() => onMove(target)}
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: colors.pressedSurface },
      ]}
    >
      <View style={[styles.colorDot, { backgroundColor: target.color }]} />
      <Text style={[styles.rowLabel, { color: colors.text }]}>
        {labels.get(target.id)!}
      </Text>
    </Pressable>
  ));
}

const styles = StyleSheet.create({
  row: {
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  colorDot: {
    ...circle(20),
    marginRight: 14,
  },
  rowLabel: { fontSize: fontSizes.body, flex: 1 },
});
