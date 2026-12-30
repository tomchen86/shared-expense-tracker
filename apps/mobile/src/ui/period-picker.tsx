import { useMessages } from './i18n/provider';
import type { ReactNode } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SymbolView } from 'expo-symbols';
import { useCoversScreens } from './in-front';
import { materialSymbolFrame } from './material-symbol-frame';
import { useThemeColors } from './theme';
import { fontSizes, radii } from './sizes';

export interface PeriodPickerProps {
  title: string;
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
}

export function PeriodPicker({
  title,
  visible,
  onClose: close,
  children,
}: PeriodPickerProps) {
  const t = useMessages();
  const colors = useThemeColors();
  useCoversScreens(visible);
  return (
    <Modal
      transparent
      animationType="fade"
      visible={visible}
      onRequestClose={close}
    >
      <View style={styles.backdrop}>
        <Pressable
          accessible={false}
          importantForAccessibility="no"
          onPress={close}
          style={StyleSheet.absoluteFill}
        />
        <View style={[styles.dialog, { backgroundColor: colors.surface }]}>
          <View style={styles.header}>
            <Text
              accessibilityRole="header"
              style={[styles.title, { color: colors.text }]}
            >
              {title}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('period.close', { title })}
              android_ripple={{ borderless: true, radius: 24 }}
              onPress={close}
              style={styles.close}
            >
              <SymbolView
                name={{ ios: 'xmark', android: 'close' }}
                tintColor={colors.text}
                size={24}
                style={materialSymbolFrame}
              />
            </Pressable>
          </View>
          <ScrollView>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
    // eslint-disable-next-line no-restricted-syntax -- Material's scrim behind an Android dialog (ADR-0054).
    backgroundColor: 'rgba(0, 0, 0, 0.32)',
  },
  dialog: {
    borderRadius: radii.materialDialog,
    maxHeight: '80%',
    paddingBottom: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 24,
    paddingRight: 4,
    paddingTop: 12,
  },
  title: { flex: 1, fontSize: fontSizes.title2 },
  close: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
