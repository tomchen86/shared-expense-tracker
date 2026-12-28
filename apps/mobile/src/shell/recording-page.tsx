import type { ReactNode } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SymbolView } from 'expo-symbols';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GroupedSection } from '../ui/grouped-section';
import type { LabelKey } from '../ui/i18n';
import { message, useMessages } from '../ui/i18n/provider';
import { materialSymbolFrame, symbolScale } from '../ui/material-symbol-frame';
import { fontSizes } from '../ui/sizes';
import { useThemeColors } from '../ui/theme';
import { useRecordingSetting } from './recording-setting';
import { SwitchRow } from './settings-screen';

export const say = (title: LabelKey, help: LabelKey) =>
  Alert.alert(message(title), message(help), [{ text: message('common.ok') }]);

/** What the recording screen has on every phone: the switch with its text (SHELL-121.2). */
export function RecordingPage({
  note,
  onTurn,
  children,
}: {
  note: LabelKey;
  onTurn: (on: boolean) => void;
  /** What stands below. */
  children: ReactNode;
}) {
  const t = useMessages();
  const colors = useThemeColors();
  const { recording } = useRecordingSetting();
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={[styles.screen, { backgroundColor: colors.background }]}
    >
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
      >
        <GroupedSection>
          <SwitchRow
            label={t('recording.setting')}
            value={recording === 'on'}
            onChange={onTurn}
          />
        </GroupedSection>
        <Note>{t(note)}</Note>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function Note({ children }: { children: string }) {
  const colors = useThemeColors();
  return (
    <Text style={[styles.note, { color: colors.textMuted }]}>{children}</Text>
  );
}

/**
 * One thing of the setup, with a checkmark once it is done. Without `onPress` it opens nothing: it is no
 * button then, and its name has the color of plain text (SHELL-150.1, SHELL-151.1).
 */
export function Step({
  label,
  isDone = false,
  onPress,
}: {
  label: string;
  isDone?: boolean;
  onPress?: () => void;
}) {
  const t = useMessages();
  const colors = useThemeColors();
  const { fontScale } = useWindowDimensions();
  const accessibilityLabel = isDone
    ? t('recording.stepDone', { step: label })
    : label;
  const row = (
    <>
      <Text
        style={[
          styles.stepLabel,
          { color: onPress ? colors.accent : colors.text },
        ]}
      >
        {label}
      </Text>
      {isDone && (
        <SymbolView
          name={{ ios: 'checkmark', android: 'check' }}
          size={20 * symbolScale(fontScale)}
          style={materialSymbolFrame}
          tintColor={colors.accent}
        />
      )}
    </>
  );
  return (
    <GroupedSection style={pageStyles.nextSection}>
      {onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          onPress={onPress}
          style={({ pressed }) => [
            styles.step,
            pressed && { backgroundColor: colors.pressedSurface },
          ]}
        >
          {row}
        </Pressable>
      ) : (
        <View
          accessible
          accessibilityLabel={accessibilityLabel}
          style={styles.step}
        >
          {row}
        </View>
      )}
    </GroupedSection>
  );
}

/** For what stands below the switch. */
export const pageStyles = StyleSheet.create({
  nextSection: { marginTop: 32 },
  sectionLabel: {
    fontSize: fontSizes.footnote,
    marginLeft: 16,
    marginBottom: 8,
  },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: 16 },
});

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 32 },
  note: { fontSize: fontSizes.footnote, marginHorizontal: 16, marginTop: 8 },
  step: {
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  stepLabel: { fontSize: fontSizes.body, flex: 1 },
});
