import { useEffect, useState, type ReactNode } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
} from 'react-native';
import { SymbolView } from 'expo-symbols';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RECORDING_SHORTCUTS } from '../ledger/recording-shortcuts';
import { GroupedSection } from '../ui/grouped-section';
import type { LabelKey } from '../ui/i18n';
import { languageOf } from '../ui/i18n/locale';
import { message, useLocale, useMessages } from '../ui/i18n/provider';
import { fontSizes } from '../ui/sizes';
import { useThemeColors } from '../ui/theme';
import { WAYS_BACK, stopWaiting, waitForRun } from './recording-run';
import { useRecordingSetting } from './recording-setting';
import { SwitchRow, alertSaveFailed } from './settings-screen';

const say = (title: LabelKey, help: LabelKey) =>
  Alert.alert(message(title), message(help), [{ text: message('common.ok') }]);

/** The setting for recording payments (SHELL-121.1), and while it is on, how to set it up. */
export function RecordingScreen() {
  const t = useMessages();
  const colors = useThemeColors();
  const locale = useLocale();
  const shortcut = RECORDING_SHORTCUTS?.[languageOf(locale)];
  const { recording, turn } = useRecordingSetting();
  const [hasRun, setHasRun] = useState(false);
  // No run waits once the switch was turned, or the screen left (SHELL-128.1).
  useEffect(() => stopWaiting, [recording]);

  // Where there is no setting, only a link to this path comes here.
  if (!shortcut || !recording) return null;
  const name = encodeURIComponent(shortcut.name);

  async function open(url: string) {
    try {
      await Linking.openURL(url);
    } catch {
      stopWaiting();
      say('recording.notOpened', 'recording.notOpenedHelp');
    }
  }

  function run() {
    waitForRun((endedWell) => {
      setHasRun(endedWell);
      if (!endedWell) say('recording.notRun', 'recording.notRunHelp');
    });
    void open(
      `shortcuts://x-callback-url/run-shortcut?name=${name}${WAYS_BACK}`,
    );
  }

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
            onChange={(on) => void turn(on).catch(alertSaveFailed)}
          />
        </GroupedSection>
        <Note>{t('recording.note')}</Note>
        {recording === 'on' && (
          <>
            <Step
              label={t('recording.get')}
              onPress={() => void open(shortcut.link)}
            />
            <Note>{t('recording.getNote')}</Note>
            <Step
              label={t('recording.run')}
              accessibilityLabel={hasRun ? t('recording.runDone') : undefined}
              onPress={run}
            >
              {hasRun && (
                <SymbolView
                  name={{ ios: 'checkmark', android: 'check' }}
                  size={20}
                  tintColor={colors.accent}
                />
              )}
            </Step>
            <Note>{t('recording.runNote')}</Note>
            <Step
              label={t('recording.addBank')}
              onPress={() =>
                void open(`shortcuts://open-shortcut?name=${name}`)
              }
            />
            <Note>{t('recording.addBankNote')}</Note>
          </>
        )}
        {recording === 'off' && (
          <>
            <Note>{t('recording.hidden')}</Note>
            <Note>{t('recording.stillThere')}</Note>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Step({
  label,
  accessibilityLabel = label,
  onPress,
  children,
}: {
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  children?: ReactNode;
}) {
  const colors = useThemeColors();
  return (
    <GroupedSection style={styles.nextSection}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        style={({ pressed }) => [
          styles.step,
          pressed && { backgroundColor: colors.pressedSurface },
        ]}
      >
        <Text style={[styles.stepLabel, { color: colors.accent }]}>
          {label}
        </Text>
        {children}
      </Pressable>
    </GroupedSection>
  );
}

function Note({ children }: { children: string }) {
  const colors = useThemeColors();
  return (
    <Text style={[styles.note, { color: colors.textMuted }]}>{children}</Text>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 32 },
  nextSection: { marginTop: 32 },
  step: {
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  stepLabel: { fontSize: fontSizes.body, flex: 1 },
  note: { fontSize: fontSizes.footnote, marginHorizontal: 16, marginTop: 8 },
});
