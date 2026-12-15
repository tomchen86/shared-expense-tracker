// The one file through which the app reaches the system's notifications (ADR-0059,
// ADR-0068): the permission, this installation's Expo push token, a push that arrives
// while the app is open, and a tap on a notification. Tests stand in for this file.

/** What the system says about notifications for this app (SHARING-410.1). */
export type PushPermission =
  /** The user has not been asked yet. */
  'undetermined' | 'allowed' | 'denied';

/** What the system does with a push that arrives while the app is open (SHARING-415.1). */
export type PushPresentation = 'hidden' | 'shown';

const notYet = (): never => {
  throw new Error('Not implemented: issue 440');
};

/** What the system says now, without asking the user anything. */
export function readPushPermission(): Promise<PushPermission> {
  return notYet();
}

/**
 * Shows the system's prompt, and resolves with the user's answer. On Android the
 * notification category of SHARING-419.1 exists before the prompt shows, when this is called before `readPushToken`.
 */
export function askPushPermission(): Promise<PushPermission> {
  return notYet();
}

/**
 * This installation's Expo push token. Rejects when it cannot be read. On Android the
 * notification category of SHARING-419.1 exists before the token is read: Android before
 * version 13 allows notifications without a prompt, so the app hands its token there
 * without ever asking (SHARING-410.1, SHARING-411.1).
 */
export function readPushToken(): Promise<string> {
  return notYet();
}

/**
 * Calls `listener` with the data of each notification the user taps, the one that
 * launched the app included: that one once, when the first listener is added. Returns
 * what takes the listener off.
 */
export function onPushTap(listener: (data: unknown) => void): () => void {
  void listener;
  return notYet();
}

/**
 * From now on the system asks `decide`, with the push's data, what to do with a push
 * that arrives while the app is in the foreground. Returns what ends that.
 */
export function presentPushesAs(
  decide: (data: unknown) => PushPresentation,
): () => void {
  void decide;
  return notYet();
}
