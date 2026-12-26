/** A shortcut that hands payments' notifications to the action of LEDGER-685.1. */
export interface RecordingShortcut {
  /** Its iCloud link, `https://www.icloud.com/shortcuts/<ID>`, with which the user adds it. */
  link: string;
  /** Its name in Shortcuts, by which the app has it run and shown (SHELL-125.1). */
  name: string;
}

/**
 * The shortcut for each language of the interface, or null: such a build has no setting for
 * recording payments on an iPhone (SHELL-120.2). Android needs no shortcut. There are two because
 * the name and the question that Shortcuts asks when a shortcut is added are part of the shortcut, in
 * one language.
 *
 * Each is made with a build that is signed as the released app is, since a shortcut finds the action
 * by the app that offers it. It has to hold:
 *
 * - an automation that runs when a notification arrives from Wallet, which is chosen beforehand;
 * - the action `RecordPaymentNotificationIntent`, with the notification's app, title, subtitle and
 *   body in its four parameters;
 * - one question for the user who adds it, whether the automation is on, without a default value: a
 *   default of on shows as on in Shortcuts and is stored as off.
 *
 * Whoever has added a shortcut keeps it as it was then, also after a link here has changed.
 */
export const RECORDING_SHORTCUTS: Record<
  'en' | 'zh-Hant',
  RecordingShortcut
> | null = null;
