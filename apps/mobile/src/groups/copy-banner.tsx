import { useMessages } from '../ui/i18n/provider';
import { Pressable, StyleSheet, Text } from 'react-native';
import type { ReadOnlyCopy } from '../sync/read-only-copy';
import { GroupedSection } from '../ui/grouped-section';
import { useThemeColors } from '../ui/theme';
import { fontSizes } from '../ui/sizes';

const COPY_BANNERS: Record<
  ReadOnlyCopy['reason'],
  import('../ui/i18n').LabelKey
> = {
  'not-a-member': 'groups.removed',
  left: 'groups.left',
  lapsed: 'groups.cannotSync',
};

/** What a read-only copy's screen shows among its notices: why it is one, what it never sent, and Delete Copy (GROUPS-155.6, GROUPS-157.2). */
export function CopyBanner({
  copy,
  deleting,
  onDelete,
}: {
  copy: ReadOnlyCopy;
  deleting: boolean;
  onDelete: () => void;
}) {
  const t = useMessages();

  const colors = useThemeColors();
  return (
    <GroupedSection style={styles.banner}>
      <Text style={{ color: colors.text, fontSize: fontSizes.callout }}>
        {copy.takenOver
          ? t('groups.replaced')
          : copy.transferred
            ? t('groups.moved')
            : t(COPY_BANNERS[copy.reason])}
      </Text>
      {copy.unsent > 0 && (
        <Text style={[styles.unsent, { color: colors.textMuted }]}>
          {copy.unsent === 1
            ? t('groups.notSent.one')
            : t('groups.notSent.other', { count: copy.unsent })}
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('groups.deleteCopy')}
        accessibilityState={{ disabled: deleting }}
        disabled={deleting}
        onPress={onDelete}
        style={({ pressed }) => [
          styles.action,
          pressed && { backgroundColor: colors.pressedSurface },
        ]}
      >
        <Text style={{ color: colors.error, fontSize: fontSizes.body }}>
          {t('groups.deleteCopy')}
        </Text>
      </Pressable>
    </GroupedSection>
  );
}

const styles = StyleSheet.create({
  banner: { marginBottom: 20, padding: 16 },
  unsent: { fontSize: fontSizes.subheadline, lineHeight: 20, marginTop: 8 },
  action: { minHeight: 44, justifyContent: 'center', marginTop: 8 },
});
