import { memo, useCallback, useRef, type RefObject } from 'react';
import { Platform } from 'react-native';
import { Stack } from 'expo-router';
import type { SearchBarCommands } from 'react-native-screens';

export interface HeaderSearchProps {
  placeholder: string;
  /** What the field is already open with, on a screen that opens searching (LEDGER-441.1). */
  initialText?: string;
  onChangeText: (text: string) => void;
}

/** The system search field in the screen's navigation bar (SHELL-73.2). */
export const HeaderSearch = memo(function HeaderSearch({
  placeholder,
  initialText,
  onChangeText,
}: HeaderSearchProps) {
  const field = useRef<SearchBarCommands>(null);
  const pending = useRef(initialText);
  // The header mounts the field after this component, and hands over new commands each time it
  // draws it again.
  const attach = useCallback((commands: SearchBarCommands | null) => {
    field.current = commands;
    if (!commands || !pending.current) return;
    commands.setText(pending.current);
    commands.focus();
    pending.current = undefined;
  }, []);
  const close = () => onChangeText('');
  return (
    <Stack.SearchBar
      // A callback works like any other ref here; only its type leaves one out.
      ref={attach as unknown as RefObject<SearchBarCommands | null>}
      placeholder={placeholder}
      placement={
        Platform.OS === 'ios' && parseInt(Platform.Version, 10) < 26
          ? 'automatic'
          : 'integratedButton'
      }
      allowToolbarIntegration={false}
      hideWhenScrolling={false}
      onChangeText={(event) => onChangeText(event.nativeEvent.text)}
      onSearchButtonPress={() => field.current?.blur()}
      onCancelButtonPress={close}
      onClose={close}
    />
  );
});
