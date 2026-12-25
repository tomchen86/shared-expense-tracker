import { useEffect, useState, type ReactNode } from 'react';
import { Linking, Pressable, StyleSheet, Text } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { RECORDING_SHORTCUTS } from '../ledger/recording-shortcuts';
import { GroupedSection } from '../ui/grouped-section';
import { languageOf } from '../ui/i18n/locale';
import { useLocale, useMessages } from '../ui/i18n/provider';
import { phoneSystem } from '../ui/phone-system';
import { fontSizes } from '../ui/sizes';
import { useThemeColors } from '../ui/theme';
import { WAYS_BACK, stopWaiting, waitForRun } from './recording-run';
import { RecordingOnAndroid } from './recording-on-android';
import { Note, RecordingPage, say } from './recording-page';
import { useRecordingSetting } from './recording-setting';
import { alertSaveFailed } from './settings-screen';

/** The setting for recording payments (SHELL-121.2). */
export function RecordingScreen() {
  const { recording } = useRecordingSetting();
  // Where there is no setting, only a link to this path comes here.
  if (!recording) return null;
  return phoneSystem === 'android' ? (
    <RecordingOnAndroid />
  ) : (
    <RecordingOnIPhone />
  );
}

/** On an iPhone, and while the switch is on, how to set the shortcut up (SHELL-122.2). */
function RecordingOnIPhone() {
  const t = useMessages();
  const colors = useThemeColors();
  const locale = useLocale();
  const shortcut = RECORDING_SHORTCUTS?.[languageOf(locale)];
  const { recording, turn } = useRecordingSetting();
  const [hasRun, setHasRun] = useState(false);
  // No run waits once the switch was turned, or the screen left (SHELL-128.1).
  useEffect(() => stopWaiting, [recording]);

  if (!shortcut) return null;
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
    <RecordingPage
      note="recording.note"
      onTurn={(on) => void turn(on).catch(alertSaveFailed)}
    >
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
            onPress={() => void open(`shortcuts://open-shortcut?name=${name}`)}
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
    </RecordingPage>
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

const styles = StyleSheet.create({
  nextSection: { marginTop: 32 },
  step: {
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  stepLabel: { fontSize: fontSizes.body, flex: 1 },
});
