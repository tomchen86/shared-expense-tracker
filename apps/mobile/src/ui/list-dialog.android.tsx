import { StyleSheet, Text, View } from 'react-native';
import {
  BasicAlertDialog,
  Column,
  RNHostView,
  Shape,
  Surface,
  TextButton,
} from '@expo/ui/jetpack-compose';
import {
  align,
  clip,
  fillMaxWidth,
  height,
  padding,
  semantics,
  Shapes,
} from '@expo/ui/jetpack-compose/modifiers';
import type { HeaderAction } from './header-actions';
import { MaterialHost } from './material.android';
import { useThemeColors } from './theme';

/**
 * Material's list dialog that a `more_vert` menu opens (SHELL-48.3): the menu's name as its
 * title, a row for each action, any number of them, and Cancel last. Each row and Cancel is
 * a Compose button that TalkBack reads as one node named after its text; a row with extra
 * text, such as a count, is named "<action>, <text>" and shows the text at its end. Back and
 * a tap outside close it (SHELL-51.1).
 */
export function ListDialog({
  title,
  actions,
  onClose,
}: {
  title: string;
  actions: HeaderAction[];
  onClose: () => void;
}) {
  const colors = useThemeColors();
  return (
    <MaterialHost style={StyleSheet.absoluteFill} pointerEvents="none">
      <BasicAlertDialog onDismissRequest={onClose}>
        <Surface modifiers={[clip(Shapes.RoundedCorner(28))]}>
          <Column modifiers={[padding(0, 24, 0, 18)]}>
            <RNHostView
              matchContents={{ vertical: true }}
              modifiers={[fillMaxWidth()]}
            >
              <Text style={[styles.title, { color: colors.text }]}>
                {title}
              </Text>
            </RNHostView>
            {actions.map((action) => {
              const name =
                action.detail === undefined
                  ? action.label
                  : `${action.label}, ${action.detail}`;
              return (
                <TextButton
                  key={action.label}
                  onClick={() => {
                    onClose();
                    action.onPress();
                  }}
                  shape={Shape.Rectangle({})}
                  contentPadding={{ start: 24, end: 24, top: 0, bottom: 0 }}
                  modifiers={[
                    fillMaxWidth(),
                    height(56),
                    semantics({ contentDescription: name }),
                  ]}
                >
                  <RNHostView
                    matchContents={{ vertical: true }}
                    modifiers={[fillMaxWidth()]}
                  >
                    {/*
                      TalkBack reads the button, and the press goes to it: the hosted view
                      takes no touch. Tests find the row by its text.
                    */}
                    <View pointerEvents="none" style={styles.row}>
                      <Text
                        accessibilityRole="button"
                        accessibilityLabel={name}
                        importantForAccessibility="no"
                        numberOfLines={1}
                        style={[styles.label, { color: colors.text }]}
                      >
                        {action.label}
                      </Text>
                      {action.detail !== undefined && (
                        <Text
                          importantForAccessibility="no"
                          style={[styles.detail, { color: colors.textMuted }]}
                        >
                          {action.detail}
                        </Text>
                      )}
                    </View>
                  </RNHostView>
                </TextButton>
              );
            })}
            <TextButton
              onClick={onClose}
              modifiers={[
                align('end'),
                padding(0, 8, 12, 0),
                semantics({ contentDescription: 'Cancel' }),
              ]}
            >
              <RNHostView matchContents>
                <View pointerEvents="none">
                  <Text
                    accessibilityRole="button"
                    accessibilityLabel="Cancel"
                    importantForAccessibility="no"
                    style={[styles.cancel, { color: colors.accent }]}
                  >
                    Cancel
                  </Text>
                </View>
              </RNHostView>
            </TextButton>
          </Column>
        </Surface>
      </BasicAlertDialog>
    </MaterialHost>
  );
}

const styles = StyleSheet.create({
  // Material 3's dialog: a headline 24 dp in from its edges, then the list.
  title: {
    fontSize: 24,
    lineHeight: 32,
    marginHorizontal: 24,
    marginBottom: 16,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  label: { flex: 1, fontSize: 16, lineHeight: 24, letterSpacing: 0.5 },
  detail: { fontSize: 14, lineHeight: 20, letterSpacing: 0.25 },
  cancel: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
    letterSpacing: 0.1,
    includeFontPadding: false,
  },
});
