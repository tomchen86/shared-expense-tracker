import {
  Fragment,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { Alert, AppState, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import {
  openNotificationAccess,
  readListedApps,
} from '../ledger/recorded-notifications';
import { GroupedSection } from '../ui/grouped-section';
import { compareLabels } from '../ui/i18n/formats';
import { message, useLocale, useMessages } from '../ui/i18n/provider';
import { fontSizes } from '../ui/sizes';
import { useThemeColors } from '../ui/theme';
import { Note, RecordingPage, Step, pageStyles, say } from './recording-page';
import { useRecordingSetting } from './recording-setting';
import { ValueRow, alertSaveFailed } from './settings-screen';

/** The recording screen on Android: the access to notifications, and what it is for (SHELL-130.2). */
export function RecordingOnAndroid() {
  const t = useMessages();
  const { recording, access, progress, turn, lookAtAccess } =
    useRecordingSetting();
  /** Undefined until the phone has named them (SHELL-135.2). */
  const [apps, setApps] = useState<string[]>();
  const isOn = recording === 'on';
  const isMissing = access === 'missing';
  // An alert that is open knows only how it was when it opened.
  const mustOpen = useRef(isMissing);
  useLayoutEffect(() => {
    mustOpen.current = isMissing;
  });

  useFocusEffect(
    useCallback(() => {
      lookAtAccess();
      const lookForApps = () => void readListedApps().then(setApps);
      lookForApps();
      const appState = AppState.addEventListener('change', (state) => {
        if (state === 'active') lookForApps();
      });
      return () => appState.remove();
    }, [lookAtAccess]),
  );

  const openAccess = () =>
    void openNotificationAccess().catch(() =>
      say('recording.noSettings', 'recording.noSettingsHelp'),
    );

  async function agree() {
    try {
      if (!isOn) await turn(true);
    } catch {
      alertSaveFailed();
      return;
    }
    if (mustOpen.current) openAccess();
  }

  /** Google Play has the user told, and asked, before anything is read (SHELL-131.1). */
  const askFirst = () =>
    Alert.alert(
      message('recording.ask'),
      message('recording.askHelp'),
      [
        { text: message('common.cancel'), style: 'cancel' },
        { text: message('recording.agree'), onPress: () => void agree() },
      ],
      { cancelable: true },
    );

  function change(on: boolean) {
    if (on && (recording === 'untouched' || isMissing)) askFirst();
    else void turn(on).catch(alertSaveFailed);
  }

  const value = t(isMissing ? 'recording.notAllowed' : 'recording.allowed');
  return (
    <RecordingPage note="recording.noteOnAndroid" onTurn={change}>
      {recording === 'off' && <Note>{t('recording.hidden')}</Note>}
      {(isOn || !isMissing) && (
        <GroupedSection style={pageStyles.nextSection}>
          <ValueRow
            label={t('recording.access')}
            value={value}
            accessibilityLabel={t('recording.accessRow', { value })}
            onPress={isMissing ? askFirst : openAccess}
          />
        </GroupedSection>
      )}
      {isOn && isMissing && <Note>{t('recording.nothingYet')}</Note>}
      {isOn && access === 'notConnected' && (
        <Note>{t('recording.notConnected')}</Note>
      )}
      {/* Only while a payment can come in (SHELL-151.1). */}
      {isOn && access === 'given' && apps && apps.length > 0 && (
        <>
          <Step
            label={t('recording.payOnAndroid')}
            isDone={progress.paymentCameIn}
          />
          {!progress.paymentCameIn && (
            <>
              <Note>{t('recording.payNoteOnAndroid')}</Note>
              <Note>{t('recording.lookAtOnAndroid')}</Note>
            </>
          )}
        </>
      )}
      {isOn && apps && apps.length > 0 && <ListedApps names={apps} />}
      {apps?.length === 0 && <Note>{t('recording.noApp')}</Note>}
    </RecordingPage>
  );
}

function ListedApps({ names }: { names: string[] }) {
  const t = useMessages();
  const colors = useThemeColors();
  const compare = compareLabels(useLocale());
  return (
    <>
      <Text
        accessibilityRole="header"
        style={[
          pageStyles.sectionLabel,
          pageStyles.nextSection,
          { color: colors.textMuted },
        ]}
      >
        {t('recording.from')}
      </Text>
      <GroupedSection>
        {[...new Set(names)].sort(compare).map((name, index) => (
          <Fragment key={name}>
            {index > 0 && (
              <View
                style={[
                  pageStyles.separator,
                  { backgroundColor: colors.separator },
                ]}
              />
            )}
            <Text style={[styles.app, { color: colors.text }]}>{name}</Text>
          </Fragment>
        ))}
      </GroupedSection>
      <Note>{t('recording.notHere')}</Note>
    </>
  );
}

const styles = StyleSheet.create({
  app: {
    fontSize: fontSizes.body,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
});
