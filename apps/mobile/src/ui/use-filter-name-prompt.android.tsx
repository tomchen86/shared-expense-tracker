import { useMessages } from './i18n/provider';
import { useState, useSyncExternalStore } from 'react';
import { Keyboard, Pressable, StatusBar, StyleSheet } from 'react-native';
import {
  BasicAlertDialog,
  Column,
  FlowRow,
  RNHostView,
  Spacer,
  Surface,
  Text,
  TextButton,
  TextField,
} from '@expo/ui/jetpack-compose';
import {
  align,
  clip,
  fillMaxWidth,
  height,
  onSizeChanged,
  padding,
  paddingAll,
  semantics,
  Shapes,
} from '@expo/ui/jetpack-compose/modifiers';
import { cleanSyncText } from '@shared-expense/domain';
import {
  MaterialHost,
  MaterialLabel,
  useTextWithCaretAtEnd,
} from './material.android';

function subscribeToKeyboard(onChange: () => void) {
  const shown = Keyboard.addListener('keyboardDidShow', onChange);
  const hidden = Keyboard.addListener('keyboardDidHide', onChange);
  return () => {
    shown.remove();
    hidden.remove();
  };
}

const keyboardTop = () => Keyboard.metrics()?.screenY;

const hasName = (text: string) => !!cleanSyncText(text).trim();

export function useFilterNamePrompt(onSave: (name: string) => void) {
  const [suggestion, setSuggestion] = useState<string>();
  const close = () => setSuggestion(undefined);
  return {
    prompt: setSuggestion,
    dialog: suggestion !== undefined && (
      <FilterNameDialog
        suggestion={suggestion}
        onClose={close}
        onSave={(name) => {
          close();
          onSave(name);
        }}
      />
    ),
  };
}

function FilterNameDialog({
  suggestion,
  onClose,
  onSave,
}: {
  suggestion: string;
  onClose: () => void;
  onSave: (name: string) => void;
}) {
  const t = useMessages();

  const field = useTextWithCaretAtEnd(suggestion);
  const [canSave, setCanSave] = useState(() => hasName(suggestion));
  const keyboardY = useSyncExternalStore(subscribeToKeyboard, keyboardTop);
  const [dialogHeight, setDialogHeight] = useState(0);
  // Equal gaps size the dialog window to the space between the status bar and keyboard,
  // centering the surface there. When it won't fit, Android pans to the focused field
  // and Back reveals the buttons.
  const spareHeight =
    (keyboardY ?? 0) - (StatusBar.currentHeight ?? 0) - dialogHeight;
  const gap = dialogHeight > 0 ? Math.max(0, spareHeight / 2) : 0;
  function save() {
    // Compose can hold a newer edit than the last onValueChange (LEDGER-427.1).
    const name = field.value.get();
    if (hasName(name)) onSave(name);
  }
  return (
    <MaterialHost style={StyleSheet.absoluteFill} pointerEvents="none">
      <BasicAlertDialog onDismissRequest={onClose}>
        <Column>
          <RNHostView modifiers={[fillMaxWidth(), height(gap)]}>
            <Pressable
              accessible={false}
              focusable={false}
              importantForAccessibility="no-hide-descendants"
              onPress={onClose}
              style={{ flex: 1 }}
            />
          </RNHostView>
          <Surface
            modifiers={[
              clip(Shapes.RoundedCorner(28)),
              onSizeChanged(({ height }) => setDialogHeight(height)),
            ]}
          >
            <Column modifiers={[paddingAll(24)]}>
              <Text
                style={{ typography: 'headlineSmall' }}
                modifiers={[padding(0, 0, 0, 16)]}
              >
                {t('filters.save')}
              </Text>
              <TextField
                {...field}
                autoFocus
                singleLine
                onValueChange={(text) => setCanSave(hasName(text))}
                modifiers={[
                  fillMaxWidth(),
                  semantics({ contentDescription: t('filters.filterName') }),
                ]}
              >
                <TextField.Label>
                  <Text>{t('filters.filterName')}</Text>
                </TextField.Label>
              </TextField>
              <FlowRow
                modifiers={[align('end'), padding(0, 24, 0, 0)]}
                horizontalArrangement={{ spacedBy: 8 }}
                verticalArrangement={{ spacedBy: 12 }}
              >
                <TextButton onClick={onClose}>
                  <Text style={{ typography: 'labelLarge' }}>
                    {t('common.cancel')}
                  </Text>
                </TextButton>
                <TextButton
                  enabled={canSave}
                  onClick={save}
                  modifiers={[
                    semantics({ contentDescription: t('common.save') }),
                  ]}
                >
                  {canSave ? (
                    <Text style={{ typography: 'labelLarge' }}>
                      {t('common.save')}
                    </Text>
                  ) : (
                    // Expose the disabled state on the named text, as well as on the button.
                    <MaterialLabel
                      accessibilityRole="button"
                      accessibilityState={{ disabled: true }}
                      color="onSurface"
                    >
                      {t('common.save')}
                    </MaterialLabel>
                  )}
                </TextButton>
              </FlowRow>
            </Column>
          </Surface>
          <Spacer modifiers={[height(gap)]} />
        </Column>
      </BasicAlertDialog>
    </MaterialHost>
  );
}
