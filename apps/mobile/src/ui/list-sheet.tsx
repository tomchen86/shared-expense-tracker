import type { ReactNode } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import type { HeaderAction } from './header-actions';
import { useThemeColors } from './theme';
import { fontSizes, radii } from './sizes';

export interface ListSheetProps {
  visible: boolean;
  title: string;
  cancel: HeaderAction;
  onClose: () => void;
  /** Whether a swipe can close it. */
  dismissible?: boolean;
  /** The rows of its one section. */
  children: ReactNode;
}

/** A sheet with a title, Cancel and one section of rows to choose from. */
export function ListSheet({
  visible,
  title,
  cancel,
  onClose,
  dismissible = true,
  children,
}: ListSheetProps) {
  const colors = useThemeColors();
  if (!visible) return null;
  return (
    <Modal
      allowSwipeDismissal={dismissible}
      animationType="slide"
      onRequestClose={onClose}
      presentationStyle="pageSheet"
      visible
    >
      <SafeAreaProvider>
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
          <View
            style={[styles.header, { borderBottomColor: colors.separator }]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={cancel.label}
              disabled={cancel.disabled}
              accessibilityState={{ disabled: !!cancel.disabled }}
              onPress={cancel.onPress}
              style={styles.cancel}
            >
              <Text style={{ color: colors.accent }}>{cancel.label}</Text>
            </Pressable>
            <Text
              accessibilityRole="header"
              style={[styles.title, { color: colors.text }]}
            >
              {title}
            </Text>
          </View>
          <ScrollView contentContainerStyle={styles.content}>
            <View style={[styles.section, { backgroundColor: colors.surface }]}>
              {children}
            </View>
          </ScrollView>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: 56,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: { fontSize: fontSizes.body, fontWeight: '600', flex: 1 },
  cancel: { minHeight: 48, minWidth: 64, justifyContent: 'center' },
  content: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 32 },
  section: { borderRadius: radii.card, overflow: 'hidden' },
});
