import { useMessages, message as currentMessage } from './i18n/provider';
import { useState } from 'react';
import {
  Alert,
  Pressable,
  StyleSheet,
  View,
  type ColorValue,
} from 'react-native';
import { Stack } from 'expo-router';
import { SymbolView, type AndroidSymbol } from 'expo-symbols';
import type { HeaderAction, HeaderActionsProps } from './header-actions';
import { HintTooltip } from './button-hint.android';
import { screenReaderActions, type HeldAction } from './held-actions';
import { useCoversScreens } from './in-front';
import { ListDialog } from './list-dialog.android';
import { materialSymbolFrame } from './material-symbol-frame';
import { useThemeColors } from './theme';
import { circle } from './sizes';

export function ActionButton({
  label,
  onPress,
  disabled,
  icon,
  color,
  badge = false,
  held = [],
  onHold,
}: HeaderAction & {
  icon: AndroidSymbol;
  color: ColorValue;
  /** A dot at the icon's top right, Material's small badge. */
  badge?: boolean;
  /** What `onHold` offers, which a screen reader has as actions of the button. */
  held?: HeldAction[];
  onHold?: () => void;
}) {
  const colors = useThemeColors();
  const { accessibilityActions, onAccessibilityAction } =
    screenReaderActions(held);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      onLongPress={onHold}
      accessibilityActions={accessibilityActions}
      // TalkBack offers the actions of a disabled button too.
      onAccessibilityAction={(event) => {
        if (!disabled) onAccessibilityAction(event);
      }}
      android_ripple={{ borderless: true, radius: 24 }}
      style={[styles.button, disabled && styles.disabled]}
    >
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <SymbolView
          name={{ android: icon }}
          tintColor={color}
          size={24}
          style={materialSymbolFrame}
        />
        {badge && (
          <View style={[styles.badge, { backgroundColor: colors.error }]} />
        )}
      </View>
    </Pressable>
  );
}

export function HeaderActions({
  cancel,
  confirm,
  edit,
  add,
  filter,
  scan,
  menu,
  search,
  choices,
}: HeaderActionsProps) {
  const t = useMessages();

  const colors = useThemeColors();
  const enabledActions =
    menu?.actions.filter((action) => !action.disabled) ?? [];
  const current = choices?.options.find((option) => option.selected);
  const [listOpen, setListOpen] = useState(false);
  const [scanListOpen, setScanListOpen] = useState(false);
  useCoversScreens(listOpen || scanListOpen);

  return (
    <>
      <Stack.Screen
        options={{
          headerLeft: cancel
            ? () => (
                <ActionButton {...cancel} icon="close" color={colors.text} />
              )
            : undefined,
          headerRight: () => (
            <View style={styles.row}>
              {/* At the whole row and not in its button: the tooltip's right edge is then the last
                  button's, and it fits a narrow phone. The button of the search is the bar's own and
                  not in the row. First, so it lies under the buttons. */}
              {scan?.hint && <HintTooltip hint={scan.hint} />}
              {menu?.hint && (
                <HintTooltip
                  hint={menu.hint}
                  style={search ? styles.upToSearch : undefined}
                />
              )}
              {edit && (
                <ActionButton {...edit} icon="edit" color={colors.accent} />
              )}
              {add && (
                <ActionButton {...add} icon="add" color={colors.accent} />
              )}
              {scan && (
                <ActionButton
                  {...scan}
                  icon="document_scanner"
                  color={colors.text}
                  onHold={() => setScanListOpen(true)}
                />
              )}
              {confirm && (
                <ActionButton {...confirm} icon="check" color={colors.accent} />
              )}
              {choices && (
                <ActionButton
                  label={
                    current
                      ? t('shell.selection', {
                          menu: choices.label,
                          option: current.label,
                        })
                      : choices.label
                  }
                  icon={choices.icon.android as AndroidSymbol}
                  color={colors.text}
                  onPress={() =>
                    Alert.alert(
                      choices.label,
                      undefined,
                      choices.options.map((option) => ({
                        text: option.selected
                          ? currentMessage('shell.selected', {
                              option: option.label,
                            })
                          : option.label,
                        onPress: option.onPress,
                      })),
                      { cancelable: true },
                    )
                  }
                />
              )}
              {filter && (
                <ActionButton
                  {...filter}
                  icon="filter_list"
                  color={filter.active ? colors.accent : colors.text}
                />
              )}
              {menu && (
                <ActionButton
                  label={
                    menu.badge ? (menu.badgeLabel ?? menu.label) : menu.label
                  }
                  icon="more_vert"
                  color={colors.text}
                  badge={menu.badge}
                  disabled={enabledActions.length === 0}
                  onPress={() => setListOpen(true)}
                />
              )}
            </View>
          ),
        }}
      />
      {menu && listOpen && (
        <ListDialog
          title={menu.label}
          actions={enabledActions}
          onClose={() => setListOpen(false)}
        />
      )}
      {scan && scanListOpen && (
        <ListDialog
          title={scan.label}
          actions={scan.held}
          onClose={() => setScanListOpen(false)}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  upToSearch: { ...StyleSheet.absoluteFill, right: -48 },
  button: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.38 },
  // Material 3's small badge: a 6 dp dot on the icon's top right corner.
  badge: {
    position: 'absolute',
    top: 0,
    right: 0,
    ...circle(6),
  },
});
