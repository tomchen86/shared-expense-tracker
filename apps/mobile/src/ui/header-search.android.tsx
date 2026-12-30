import { memo, useCallback, useRef, useState } from 'react';
import { BackHandler, Keyboard } from 'react-native';
import { Stack, useFocusEffect } from 'expo-router';
import type { SearchBarCommands } from 'react-native-screens';
import type { HeaderSearchProps } from './header-search';
import { useThemeColors } from './theme';

export const HeaderSearch = memo(function HeaderSearch({
  placeholder,
  initialText,
  onChangeText,
}: HeaderSearchProps) {
  const colors = useThemeColors();
  const field = useRef<SearchBarCommands>(null);
  // Android opens the field once for each screen, with `autoFocus`; it takes a text only when open.
  const pending = useRef(initialText);
  const [open, setOpen] = useState(false);
  useFocusEffect(
    useCallback(() => {
      if (!open) return;
      // A focused SearchAutoComplete consumes Back before React Native, even with the IME hidden.
      const hide = Keyboard.addListener('keyboardDidHide', () => {
        field.current?.blur();
      });
      const back = BackHandler.addEventListener('hardwareBackPress', () => {
        if (!field.current) return false;
        field.current.cancelSearch();
        return true;
      });
      return () => {
        hide.remove();
        back.remove();
      };
    }, [open]),
  );
  return (
    <Stack.SearchBar
      ref={field}
      placeholder={placeholder}
      // Android reads its own only once, when the screen opens (SHELL-165.1).
      headerIconColor={colors.textMuted}
      textColor={colors.text}
      hintTextColor={colors.placeholder}
      placement="integratedButton"
      allowToolbarIntegration={false}
      hideWhenScrolling={false}
      disableBackButtonOverride
      autoFocus={initialText !== undefined}
      onOpen={() => {
        setOpen(true);
        if (!pending.current) return;
        field.current?.setText(pending.current);
        pending.current = undefined;
      }}
      onClose={() => {
        setOpen(false);
        onChangeText('');
      }}
      onChangeText={(event) => onChangeText(event.nativeEvent.text)}
      onSearchButtonPress={() => field.current?.blur()}
    />
  );
});
