import { processColor, View, type ColorValue } from 'react-native';
import { Stack } from 'expo-router';
import { Button, Host, Image, Menu } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  contentShape,
  disabled,
  frame,
  shapes,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import type { SFSymbol } from 'expo-symbols';
import { useTip } from './button-hint.ios';
import type { HeaderActionsProps } from './header-actions';
import type { HeldAction } from './held-actions';
import { useThemeColors } from './theme';

/**
 * The filled symbol of a filter that is on (SHELL-91.1): its lines, then its disc. The patched bar
 * item takes the colors as the bridge carries them, and Expo Router hands them on without a type.
 */
const filterOn = (accent: ColorValue) => ({
  icon: 'line.3.horizontal.decrease.circle.fill' as const,
  symbolColors: [processColor('white'), processColor(accent)],
});

/** The size of the bar's own buttons. */
const BAR_BUTTON = { width: 36, height: 36 };

/** The entries of the system menu that holding a button opens. */
export const HeldEntries = ({ held }: { held: HeldAction[] }) =>
  held.map(({ label, icon, onPress }) => (
    <Button
      key={label}
      label={label}
      systemImage={icon as SFSymbol}
      onPress={onPress}
    />
  ));

export function HeaderActions({
  cancel,
  confirm,
  edit,
  add,
  filter,
  scan,
  menu,
  choices,
}: HeaderActionsProps) {
  const colors = useThemeColors();
  const scanButton = useTip(scan?.hint);
  const menuLabel = menu?.badge ? (menu.badgeLabel ?? menu.label) : menu?.label;
  useTip(menu?.hint, menuLabel);
  return (
    <>
      <Stack.Toolbar placement="left">
        {cancel && (
          <Stack.Toolbar.Button
            variant="plain"
            icon="xmark"
            accessibilityLabel={cancel.label}
            disabled={cancel.disabled}
            onPress={cancel.onPress}
          />
        )}
      </Stack.Toolbar>
      <Stack.Toolbar placement="right">
        {edit && (
          <Stack.Toolbar.Button
            variant="plain"
            accessibilityLabel={edit.label}
            disabled={edit.disabled}
            onPress={edit.onPress}
          >
            {edit.label}
          </Stack.Toolbar.Button>
        )}
        {add && (
          <Stack.Toolbar.Button
            variant="plain"
            icon="plus"
            accessibilityLabel={add.label}
            disabled={add.disabled}
            onPress={add.onPress}
          />
        )}
        {filter && (
          <Stack.Toolbar.Button
            variant="plain"
            icon="line.3.horizontal.decrease"
            {...(filter.active && filterOn(colors.accent))}
            separateBackground
            accessibilityLabel={filter.label}
            disabled={filter.disabled}
            onPress={filter.onPress}
          />
        )}
        {menu && (
          <Stack.Toolbar.Menu
            icon="ellipsis.circle"
            // Beside the filter button, each button has a glass circle of its own (SHELL-90.1).
            separateBackground={!!filter}
            accessibilityLabel={menuLabel}
          >
            {/* No text: the patched bar item draws UIKit's dot for an empty badge. */}
            {menu.badge && <Stack.Toolbar.Badge />}
            {menu.actions.map((action, index) => (
              <Stack.Toolbar.MenuAction
                key={index}
                disabled={action.disabled}
                destructive={action.destructive}
                subtitle={action.detail}
                onPress={action.onPress}
              >
                {action.label}
              </Stack.Toolbar.MenuAction>
            ))}
          </Stack.Toolbar.Menu>
        )}
        {choices && (
          <Stack.Toolbar.Menu
            icon={choices.icon.ios as SFSymbol}
            title={choices.title}
            accessibilityLabel={choices.label}
          >
            {choices.options.map((option) => (
              <Stack.Toolbar.MenuAction
                key={option.label}
                isOn={option.selected}
                onPress={option.onPress}
              >
                {option.label}
              </Stack.Toolbar.MenuAction>
            ))}
          </Stack.Toolbar.Menu>
        )}
        {/* No bar item of Expo Router's takes both an action and a menu; SwiftUI's menu does. */}
        {scan && (
          <Stack.Toolbar.View>
            <View ref={scanButton} collapsable={false}>
              <Host style={BAR_BUTTON}>
                <Menu
                  label={
                    <Image
                      systemName="doc.viewfinder"
                      size={22}
                      modifiers={[
                        frame(BAR_BUTTON),
                        contentShape(shapes.rectangle()),
                      ]}
                    />
                  }
                  onPrimaryAction={scan.onPress}
                  modifiers={[
                    accessibilityLabel(scan.label),
                    disabled(!!scan.disabled),
                    // Not a color on the icon, which would stay as it is on a disabled button.
                    tint(colors.text),
                  ]}
                >
                  <HeldEntries held={scan.held} />
                </Menu>
              </Host>
            </View>
          </Stack.Toolbar.View>
        )}
        {confirm && (
          <Stack.Toolbar.Button
            variant="prominent"
            icon="checkmark"
            accessibilityLabel={confirm.label}
            disabled={confirm.disabled}
            onPress={confirm.onPress}
          />
        )}
      </Stack.Toolbar>
    </>
  );
}
