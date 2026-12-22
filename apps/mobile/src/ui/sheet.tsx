import { useRef, type ComponentRef, type ReactNode } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { HeaderAction } from './header-actions';
import { ActionButton } from './header-actions.android';
import { SwipeScrollView } from './swipe-action';
import { useThemeColors } from './theme';
import { useKeyboardInset } from './use-keyboard-inset';
import { fontSizes } from './sizes';

export interface SheetProps {
  visible: boolean;
  title: string;
  cancel?: HeaderAction & { icon?: 'close' };
  confirm?: HeaderAction;
  onClose: () => void;
  dismissible?: boolean;
  /** Size an iOS sheet from its measured body when the content changes as it opens. */
  measureDetent?: boolean;
  /**
   * Open an iOS sheet at the full available height and keep it there, whatever it holds, as
   * the Store sheet (LEDGER-420.1). Android's sheets already fill the screen.
   */
  fullHeight?: boolean;
  /** The sheet lists SwipeAction rows, which share its scroll view's gesture. */
  swipeRows?: boolean;
  children: ReactNode;
}

export function Sheet({
  visible,
  title,
  cancel,
  confirm,
  onClose,
  dismissible = true,
  swipeRows = false,
  children,
}: SheetProps) {
  const Scroll = swipeRows ? SwipeScrollView : ScrollView;
  const colors = useThemeColors();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const keyboardInset = useKeyboardInset(scroll);
  function action(item: HeaderAction | undefined) {
    return item ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={item.label}
        accessibilityState={{ disabled: !!item.disabled }}
        disabled={item.disabled}
        onPress={item.onPress}
        style={styles.button}
      >
        <Text
          style={{
            color: item.disabled ? colors.textMuted : colors.accent,
            fontSize: fontSizes.body,
          }}
        >
          {item.label}
        </Text>
      </Pressable>
    ) : (
      <View style={styles.button} />
    );
  }
  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={() => {
        if (dismissible) onClose();
      }}
    >
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <View style={styles.header}>
          {cancel?.icon ? (
            <ActionButton {...cancel} icon={cancel.icon} color={colors.text} />
          ) : (
            action(cancel)
          )}
          <Text
            accessibilityRole="header"
            style={[styles.title, { color: colors.text }]}
          >
            {title}
          </Text>
          {action(confirm)}
        </View>
        <Scroll
          ref={scroll}
          style={keyboardInset}
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
        >
          {children}
        </Scroll>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 },
  title: {
    flex: 1,
    textAlign: 'center',
    fontSize: fontSizes.body,
    fontWeight: '600',
  },
  button: {
    minWidth: 64,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { padding: 20 },
});
