import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  Alert,
  AppState,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useIsFocused } from 'expo-router/react-navigation';
import type { NotificationSettings } from '@shared-expense/domain/api';
import {
  readNotificationSettings,
  saveNotificationSettings,
  type SettingsAnswer,
} from '../sharing/notification-settings';
import {
  openPushSettings,
  readPushCategoriesOff,
  readPushPermission,
  type PushCategory,
  type PushPermission,
} from '../sharing/push';
import { offerNotifications, onPromptAnswered } from '../sharing/push-token';
import { useLocalDatabase } from '../shell';
import { GroupedSection } from '../ui/grouped-section';
import type { LabelKey } from '../ui/i18n';
import { message as currentMessage, useMessages } from '../ui/i18n/provider';
import { fontSizes } from '../ui/sizes';
import { useThemeColors } from '../ui/theme';

type Setting = keyof NotificationSettings;

const KINDS: { setting: Setting; name: LabelKey; category: PushCategory }[] = [
  {
    setting: 'joinRequests',
    name: 'notifications.joinRequests',
    category: 'join-requests',
  },
  {
    setting: 'newExpenses',
    name: 'notifications.newExpenses',
    category: 'new-expenses',
  },
  {
    setting: 'repayments',
    name: 'notifications.repayments',
    category: 'repayments',
  },
];

const REASON = {
  'no-answer': 'common.offline',
  failed: 'common.failed',
} as const;

/** This phone's settings in the group, as the API has them, and a change of one of them. */
function useNotificationSettings(groupId: string) {
  const database = useLocalDatabase();
  const focused = useIsFocused();
  /** Undefined until the API has answered. */
  const [answer, setAnswer] = useState<SettingsAnswer>();
  const [saving, setSaving] = useState<Setting>();
  const asked = useRef(0);
  // Two switches can be turned before the first one's change is drawn.
  const busy = useRef(false);
  const open = useRef(true);

  const ask = useCallback(() => {
    const mine = ++asked.current;
    setAnswer(undefined);
    void readNotificationSettings(database, groupId).then((said) => {
      if (open.current && mine === asked.current) setAnswer(said);
    });
  }, [database, groupId]);

  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  // At each focus, and not only when Members opens: a tap on a notification can lead to a
  // second Members of the group, and a change sends all three settings, so those this one
  // had could undo what was changed there: they go before they are drawn again. The answer
  // to its own change is new enough.
  useLayoutEffect(() => {
    if (focused && !busy.current) ask();
  }, [focused, ask]);

  async function turn(setting: Setting, on: boolean) {
    if (busy.current || typeof answer !== 'object') return;
    busy.current = true;
    const change = { ...answer, [setting]: on };
    setAnswer(change);
    setSaving(setting);
    if (on) offerNotifications(database);
    const said = await saveNotificationSettings(database, groupId, change);
    // Once Members was closed nothing is said, open again or not (SHARING-463.1).
    if (!open.current) return;
    busy.current = false;
    setSaving(undefined);
    if (typeof said === 'object') {
      setAnswer(said);
      return;
    }
    // A change whose answer was lost may have been stored.
    ask();
    Alert.alert(
      currentMessage('common.settingsError'),
      currentMessage(REASON[said]),
      [{ text: currentMessage('common.ok') }],
    );
  }

  return { answer, saving, ask, turn };
}

/**
 * What the system says about this app's notifications: looked at when Members opens, when
 * the app comes back, and once the user has answered a prompt (SHARING-464.1).
 */
function useSystemNotifications() {
  const [says, setSays] = useState<{
    permission?: PushPermission;
    off: PushCategory[];
  }>({ off: [] });

  useEffect(() => {
    let looks = 0;
    // What cannot be read stays as it was, and hides nothing of the rest.
    const unread = () => ({});
    const look = () => {
      const mine = ++looks;
      void Promise.all([
        readPushPermission().then((permission) => ({ permission }), unread),
        readPushCategoriesOff().then((off) => ({ off }), unread),
      ]).then(([permission, off]) => {
        if (mine === looks)
          setSays((known) => ({ ...known, ...permission, ...off }));
      });
    };
    look();
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') look();
    });
    const stopListening = onPromptAnswered(look);
    return () => {
      looks += 1;
      appState.remove();
      stopListening();
    };
  }, []);

  return says;
}

/**
 * The Notifications section at the end of a shared ledger's Members (GROUPS-215.1): a switch
 * for each kind, on or off as the API has it, and what the system has turned off.
 */
export function NotificationSection({ groupId }: { groupId: string }) {
  const t = useMessages();
  const database = useLocalDatabase();
  const colors = useThemeColors();
  const { answer, saving, ask, turn } = useNotificationSettings(groupId);
  const { permission, off } = useSystemNotifications();
  const settings = typeof answer === 'object' ? answer : undefined;
  // Android's categories say nothing while the whole app is off.
  const categoriesOff =
    permission === undefined || permission === 'allowed' ? off : [];

  const openSettings = () => void openPushSettings().catch(() => undefined);

  return (
    <>
      <Text
        accessibilityRole="header"
        style={[styles.header, { color: colors.textMuted }]}
      >
        {t('notifications.title')}
      </Text>
      {permission === 'denied' && (
        <Note
          style={styles.above}
          text={t('notifications.off')}
          button={t('notifications.openSettings')}
          onPress={openSettings}
        />
      )}
      {permission === 'undetermined' && (
        <Note
          style={styles.above}
          text={t('notifications.notAsked')}
          button={t('notifications.turnOn')}
          onPress={() => offerNotifications(database)}
        />
      )}
      <GroupedSection>
        {KINDS.map(({ setting, name, category }) => {
          const line =
            saving === setting
              ? t('notifications.saving')
              : categoriesOff.includes(category)
                ? t('notifications.off')
                : undefined;
          return (
            <View key={setting} style={styles.row}>
              <View style={styles.lines}>
                <Text style={[styles.name, { color: colors.text }]}>
                  {t(name)}
                </Text>
                {line && (
                  <Text style={[styles.line, { color: colors.textMuted }]}>
                    {line}
                  </Text>
                )}
              </View>
              {settings && (
                <Switch
                  accessibilityRole="switch"
                  accessibilityLabel={t(name)}
                  accessibilityState={{ disabled: saving !== undefined }}
                  disabled={saving !== undefined}
                  value={settings[setting]}
                  onValueChange={(on) => void turn(setting, on)}
                  style={styles.switch}
                />
              )}
            </View>
          );
        })}
      </GroupedSection>
      {typeof answer === 'string' && (
        <Note
          style={styles.below}
          text={t(REASON[answer])}
          button={t('common.retry')}
          onPress={ask}
        />
      )}
      {categoriesOff.length > 0 && (
        <Note
          style={styles.below}
          button={t('notifications.openSettings')}
          onPress={openSettings}
        />
      )}
    </>
  );
}

/** A button in a card of its own, under the sentence that says what it is for. */
function Note({
  text,
  button,
  onPress,
  style,
}: {
  text?: string;
  button: string;
  onPress: () => void;
  style: StyleProp<ViewStyle>;
}) {
  const colors = useThemeColors();
  return (
    <GroupedSection style={style}>
      {text && (
        <Text style={[styles.note, { color: colors.text }]}>{text}</Text>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={button}
        onPress={onPress}
        style={({ pressed }) => [
          styles.row,
          pressed && { backgroundColor: colors.pressedSurface },
        ]}
      >
        <Text style={[styles.lines, styles.name, { color: colors.accent }]}>
          {button}
        </Text>
      </Pressable>
    </GroupedSection>
  );
}

const styles = StyleSheet.create({
  // As the title of Requests, the other titled section of Members.
  header: {
    fontSize: fontSizes.footnote,
    textTransform: 'uppercase',
    marginHorizontal: 16,
    marginTop: 28,
    marginBottom: 8,
  },
  above: { marginBottom: 12 },
  below: { marginTop: 12 },
  row: {
    minHeight: 54,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  lines: { flex: 1, gap: 2 },
  name: { fontSize: fontSizes.body },
  line: { fontSize: fontSizes.rowDetail },
  // React Native's own style puts it at the top of the row.
  switch: { alignSelf: 'center' },
  note: {
    fontSize: fontSizes.callout,
    marginHorizontal: 16,
    marginTop: 16,
  },
});
