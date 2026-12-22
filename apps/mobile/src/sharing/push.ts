import Constants from 'expo-constants';
import type {
  NotificationResponse,
  NotificationPermissionsStatus,
} from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { Linking } from 'react-native';

// The one file through which the app reaches the system's notifications (ADR-0059,
// ADR-0068): the permission, Android's notification categories, this app's page in the
// system's settings, this installation's Expo push token, a push that arrives while the
// app is open, and a tap on a notification. Tests stand in for this file.

/** What the system says about notifications for this app (SHARING-410.2). */
export type PushPermission =
  /** The user has not been asked yet. */
  'undetermined' | 'allowed' | 'denied';

/** What the system does with a push that arrives while the app is open (SHARING-415.1). */
export type PushPresentation = 'hidden' | 'shown';

/** Android's notification categories, by the ID a push names (SHARING-468.1). */
export type PushCategory = 'join-requests' | 'new-expenses' | 'repayments';

// Loading Expo's module also starts its native token listener. Under Jest
// there is no native installation, even in tests that open the whole app.
const notifications: typeof import('expo-notifications') | undefined =
  process.env.NODE_ENV === 'test'
    ? undefined
    : // eslint-disable-next-line @typescript-eslint/no-require-imports
      require('expo-notifications');

const asked = 'join-notifications.asked';

/** Only Android has notification categories, and only its answer has an `android` part. */
const onAndroid = async () =>
  !!notifications && !!(await notifications.getPermissionsAsync()).android;

let categoryNames: Partial<Record<PushCategory, string>> = {};

/** Has Android keep every category under the name it was last given. */
async function keepCategories() {
  if (!notifications || !(await onAndroid())) return;
  for (const [id, name] of Object.entries(categoryNames))
    await notifications.setNotificationChannelAsync(id, {
      name,
      importance: notifications.AndroidImportance.HIGH,
      // Omit sound for the system default. SDK 58 treats a string as a filename.
      showBadge: false,
    });
}

/**
 * Has Android keep the three categories under these names (SHARING-468.1): it makes the ones
 * it does not have, and of the others changes only the name, so what the user has set for
 * one stays. Does nothing on iOS, which has none.
 */
export async function namePushCategories(
  names: Record<PushCategory, string>,
): Promise<void> {
  categoryNames = names;
  await keepCategories();
}

/** The categories the user has turned off in Android's settings (SHARING-465.1); none on iOS. */
export async function readPushCategoriesOff(): Promise<PushCategory[]> {
  if (!notifications || !(await onAndroid())) return [];
  const off = (await notifications.getNotificationChannelsAsync())
    .filter(
      ({ importance }) => importance === notifications.AndroidImportance.NONE,
    )
    .map(({ id }) => id);
  // Expo makes one of its own for a push that names none.
  return (Object.keys(categoryNames) as PushCategory[]).filter((id) =>
    off.includes(id),
  );
}

/** Opens this app's notification settings in the system's settings (SHARING-464.1). */
export async function openPushSettings(): Promise<void> {
  const page = (await onAndroid())
    ? Linking.sendIntent('android.settings.APP_NOTIFICATION_SETTINGS', [
        {
          key: 'android.provider.extra.APP_PACKAGE',
          value: Constants.expoConfig?.android?.package ?? '',
        },
      ])
    : // UIApplication.openNotificationSettingsURLString
      Linking.openURL('app-settings:notifications');
  // A system without that page has the app's own, which leads there.
  await page.catch(() => Linking.openSettings());
}

function allowed(result: NotificationPermissionsStatus) {
  return (
    result.granted ||
    (result.ios !== undefined &&
      result.ios.status === notifications?.IosAuthorizationStatus.PROVISIONAL)
  );
}

/** What the system says now, without asking the user anything. */
export async function readPushPermission(): Promise<PushPermission> {
  if (!notifications) return 'denied';
  const result = await notifications.getPermissionsAsync();
  if (allowed(result)) return 'allowed';
  if (result.android) {
    // SDK 58 can report denied before the first prompt (notifications disabled
    // by default), and canAskAgain even after one refusal. Remember that ask
    // on this installation only.
    if (!result.canAskAgain || (await SecureStore.getItemAsync(asked)))
      return 'denied';
    return 'undetermined';
  }
  return result.status === 'undetermined' ? 'undetermined' : 'denied';
}

/**
 * Shows the system's prompt, and resolves with the user's answer. On Android the
 * notification categories exist before the prompt shows (SHARING-419.3, SHARING-468.1).
 */
export async function askPushPermission(): Promise<PushPermission> {
  if (!notifications) return 'denied';
  await keepCategories();
  const result = await notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowSound: true, allowBadge: false },
  });
  if (result.android) await SecureStore.setItemAsync(asked, '1');
  return allowed(result) ? 'allowed' : 'denied';
}

/**
 * This installation's Expo push token. Rejects when it cannot be read. On Android the
 * notification categories exist before the token is read, so before a push that names one
 * can arrive: Android before version 13 allows notifications without a prompt, so the app
 * hands its token there without ever asking (SHARING-410.2, SHARING-411.3).
 */
export async function readPushToken(): Promise<string> {
  if (!notifications) throw new Error('Notifications unavailable');
  await keepCategories();
  return (await notifications.getExpoPushTokenAsync()).data;
}

/**
 * Calls `listener` with the data of each notification the user taps, the one that
 * launched the app included: that one once, when the first listener is added. Returns
 * what takes the listener off.
 */
export function onPushTap(listener: (data: unknown) => void): () => void {
  if (!notifications) return () => {};
  const tapped = (response: NotificationResponse) => {
    notifications.clearLastNotificationResponse();
    listener(response.notification.request.content.data);
  };
  const subscription =
    notifications.addNotificationResponseReceivedListener(tapped);
  const launch = notifications.getLastNotificationResponse();
  if (launch) tapped(launch);
  return () => subscription.remove();
}

/**
 * From now on the system asks `decide`, with the push's data, what to do with a push
 * that arrives while the app is in the foreground. Returns what ends that.
 */
export function presentPushesAs(
  decide: (data: unknown) => PushPresentation,
): () => void {
  if (!notifications) return () => {};
  notifications.setNotificationHandler({
    async handleNotification({ request }) {
      const shown = decide(request.content.data) === 'shown';
      return {
        shouldShowBanner: shown,
        shouldShowList: shown,
        shouldPlaySound: shown,
        shouldSetBadge: false,
      };
    },
  });
  return () => notifications.setNotificationHandler(null);
}
