import { useMessages } from './i18n/provider';
import { StyleSheet, Text, View } from 'react-native';
import {
  BasicAlertDialog,
  RNHostView,
  Surface,
} from '@expo/ui/jetpack-compose';
import { clip, fillMaxWidth, Shapes } from '@expo/ui/jetpack-compose/modifiers';
import type { HeaderAction } from './header-actions';
import { MaterialHost } from './material.android';
import { useThemeColors } from './theme';
import { fontSizes } from './sizes';

/**
 * Material's list dialog that a `more_vert` menu opens (SHELL-48.3): the menu's name as its
 * title, a row for each action, any number of them, and Cancel last. Each row and Cancel is
 * one button for TalkBack, named after its text; a row with extra text, such as a count, is
 * named "<action>, <text>" and shows the text at its end. Back and a tap outside close it
 * (SHELL-51.1). The host exists only while the dialog is open, which covers the screen
 * anyway, so it takes touches like any view.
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
  const t = useMessages();

  const colors = useThemeColors();
  return (
    <MaterialHost style={StyleSheet.absoluteFill}>
      <BasicAlertDialog onDismissRequest={onClose}>
        <Surface modifiers={[clip(Shapes.RoundedCorner(28))]}>
          <RNHostView
            matchContents={{ vertical: true }}
            modifiers={[fillMaxWidth()]}
          >
            <View style={styles.dialog}>
              <Text style={[styles.title, { color: colors.text }]}>
                {title}
              </Text>
              {actions.map((action) => {
                const choose = () => {
                  onClose();
                  action.onPress();
                };
                return (
                  <View key={action.label} style={styles.row}>
                    {/* The text is the button, so TalkBack finds one node per row. */}
                    <Text
                      accessibilityRole="button"
                      accessibilityLabel={
                        action.detail === undefined
                          ? action.label
                          : action.label +
                            t('common.speechSeparator') +
                            action.detail
                      }
                      numberOfLines={1}
                      onPress={choose}
                      style={[styles.label, { color: colors.text }]}
                    >
                      {action.label}
                    </Text>
                    {action.detail !== undefined && (
                      <Text
                        importantForAccessibility="no"
                        onPress={choose}
                        style={[styles.detail, { color: colors.textMuted }]}
                      >
                        {action.detail}
                      </Text>
                    )}
                  </View>
                );
              })}
              <Text
                accessibilityRole="button"
                accessibilityLabel={t('common.cancel')}
                onPress={onClose}
                style={[styles.cancel, { color: colors.accent }]}
              >
                {t('common.cancel')}
              </Text>
            </View>
          </RNHostView>
        </Surface>
      </BasicAlertDialog>
    </MaterialHost>
  );
}

const styles = StyleSheet.create({
  // Material 3's dialog: a headline 24 dp in from its edges, then the list.
  dialog: { paddingTop: 24, paddingBottom: 18 },
  title: {
    fontSize: fontSizes.headlineSmall,
    lineHeight: 32,
    marginHorizontal: 24,
    marginBottom: 8,
  },
  row: { flexDirection: 'row', alignItems: 'center' },
  // Each text fills its part of a 56 dp row, so the whole row takes the press.
  label: {
    flex: 1,
    fontSize: fontSizes.bodyLarge,
    lineHeight: 24,
    letterSpacing: 0.5,
    paddingVertical: 16,
    paddingLeft: 24,
    paddingRight: 16,
  },
  detail: {
    fontSize: fontSizes.bodyMedium,
    lineHeight: 24,
    letterSpacing: 0.25,
    paddingVertical: 16,
    paddingRight: 24,
  },
  cancel: {
    alignSelf: 'flex-end',
    fontSize: fontSizes.labelLarge,
    lineHeight: 20,
    fontWeight: '500',
    letterSpacing: 0.1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 8,
    marginRight: 12,
  },
});
