import type { ReactNode } from 'react';
import { Alert, ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GroupedSection } from '../ui/grouped-section';
import type { LabelKey } from '../ui/i18n';
import { message, useMessages } from '../ui/i18n/provider';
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
});
