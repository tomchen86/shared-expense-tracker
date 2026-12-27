import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SymbolView } from 'expo-symbols';
import { FadeText } from './fade-text';
import type { HeaderAction, HeaderActionsProps } from './header-actions';
import { ActionButton } from './header-actions.android';
import { useCoversScreens } from './in-front';
import { ListDialog } from './list-dialog.android';
import { materialSymbolFrame } from './material-symbol-frame';
import { SwipeScrollView } from './swipe-action';
import { useThemeColors } from './theme';
import { useKeyboardInset } from './use-keyboard-inset';
import { circle, fontSizes } from './sizes';

export interface SheetProps {
  visible: boolean;
  title: string;
  cancel?: HeaderAction & { icon?: 'close' };
  confirm?: HeaderAction;
  menu?: Pick<NonNullable<HeaderActionsProps['menu']>, 'label' | 'actions'>;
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
  menu,
  onClose,
  dismissible = true,
  swipeRows = false,
  children,
}: SheetProps) {
  useCoversScreens(visible);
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
          {cancel?.icon ? (
            <View
              accessible
              accessibilityRole="header"
              accessibilityLabel={title}
              style={{ flex: 1 }}
            >
              <FadeText style={[styles.title, { color: colors.text }]}>
                {title}
              </FadeText>
            </View>
          ) : (
            <Text
              accessibilityRole="header"
              style={[styles.title, { flex: 1, color: colors.text }]}
            >
              {title}
            </Text>
          )}
          {(confirm || !menu) && action(confirm)}
          {menu && <SheetMenu {...menu} />}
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

function SheetMenu({ label, actions }: NonNullable<SheetProps['menu']>) {
  const colors = useThemeColors();
  const [open, setOpen] = useState(false);
  const enabled = actions.filter((action) => !action.disabled);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        disabled={enabled.length === 0}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.menu,
          pressed && { backgroundColor: colors.pressedSurface },
        ]}
      >
        <SymbolView
          name={{ android: 'more_vert' }}
          tintColor={colors.text}
          size={24}
          style={materialSymbolFrame}
          importantForAccessibility="no-hide-descendants"
        />
      </Pressable>
      {open && (
        <ListDialog
          title={label}
          actions={enabled}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  menu: { ...circle(48), alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 },
  title: {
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
