import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SymbolView } from 'expo-symbols';
import { GroupedSection } from '../ui/grouped-section';
import { useMessages } from '../ui/i18n/provider';
import { materialSymbolFrame } from '../ui/material-symbol-frame';
import { fontSizes } from '../ui/sizes';
import { useThemeColors } from '../ui/theme';

/** That a receipt is being read, and the button that ends it (LEDGER-579.1, LEDGER-587.1). */
export function ReadingRow({ onStop }: { onStop: () => void }) {
  const t = useMessages();
  const colors = useThemeColors();
  return (
    <GroupedSection style={styles.row}>
      <ActivityIndicator color={colors.textMuted} />
      <Text style={[styles.text, { color: colors.text }]}>
        {t('scan.reading')}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('scan.stop')}
        onPress={onStop}
        style={styles.stop}
      >
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <SymbolView
            name={{ ios: 'stop.circle', android: 'stop_circle' }}
            size={24}
            tintColor={colors.accent}
            style={materialSymbolFrame}
          />
        </View>
      </Pressable>
    </GroupedSection>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 54,
    paddingLeft: 16,
    marginBottom: 24,
  },
  text: { flex: 1, fontSize: fontSizes.body, paddingVertical: 14 },
  stop: {
    minWidth: 54,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
