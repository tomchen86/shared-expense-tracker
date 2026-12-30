import { useEffect } from 'react';
import { Linking, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useThemeColors } from '../ui/theme';
import { RECORDING_SHORTCUTS } from '../ledger/recording-shortcuts';
import { languageOf } from '../ui/i18n/locale';
import { useLocale, useMessages } from '../ui/i18n/provider';
import { phoneSystem } from '../ui/phone-system';
import { WAYS_BACK, stopWaiting, waitForRun } from './recording-run';
import { RecordingOnAndroid } from './recording-on-android';
import { Note, RecordingPage, Step, say } from './recording-page';
import { useRecordingSetting } from './recording-setting';
import { alertSaveFailed } from './settings-screen';

/** The setting for recording payments (SHELL-121.2). */
export function RecordingScreen() {
  const { recording } = useRecordingSetting();
  const colors = useThemeColors();
  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={[styles.screen, { backgroundColor: colors.background }]}
    >
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
      >
        {recording &&
          (phoneSystem === 'android' ? (
            <RecordingOnAndroid />
          ) : (
            <RecordingOnIPhone />
          ))}
      </ScrollView>
    </SafeAreaView>
  );
}

/** On an iPhone, and while the switch is on, how to set the shortcut up (SHELL-122.3). */
function RecordingOnIPhone() {
  const t = useMessages();
  const locale = useLocale();
  const shortcut = RECORDING_SHORTCUTS?.[languageOf(locale)];
  const { recording, progress, turn, keepRun } = useRecordingSetting();
  // No run waits once the switch was turned, or the screen left (SHELL-128.2).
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
      keepRun(endedWell);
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
            // Only a shortcut that was added can run (SHELL-126.2).
            isDone={progress.shortcutRan}
            onPress={() => void open(shortcut.link)}
          />
          <Note>{t('recording.getNote')}</Note>
          <Step
            label={t('recording.run')}
            isDone={progress.shortcutRan}
            onPress={run}
          />
          <Note>{t('recording.runNote')}</Note>
          <Step label={t('recording.pay')} isDone={progress.paymentCameIn} />
          {!progress.paymentCameIn && (
            <>
              <Note>{t('recording.payNote')}</Note>
              {/* Until the first two are done, they are what is missing (SHELL-157.1). */}
              {progress.shortcutRan && <Note>{t('recording.lookAt')}</Note>}
            </>
          )}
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

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 32 },
});
