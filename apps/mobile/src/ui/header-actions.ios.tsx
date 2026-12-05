import { Stack } from 'expo-router';
import type { SFSymbol } from 'expo-symbols';
import type { HeaderActionsProps } from './header-actions';
import { useThemeColors } from './theme';

export function HeaderActions({
  cancel,
  confirm,
  edit,
  add,
  filter,
  menu,
  choices,
}: HeaderActionsProps) {
  const colors = useThemeColors();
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
            tintColor={filter.active ? colors.accent : undefined}
            accessibilityLabel={filter.label}
            disabled={filter.disabled}
            onPress={filter.onPress}
          />
        )}
        {menu && (
          <Stack.Toolbar.Menu
            icon="ellipsis.circle"
            accessibilityLabel={
              menu.badge ? (menu.badgeLabel ?? menu.label) : menu.label
            }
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
