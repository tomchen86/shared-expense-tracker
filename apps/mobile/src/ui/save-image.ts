import type { ComponentRef } from 'react';
import { Platform, type View } from 'react-native';

/** Save a native view alone. The caller owns the view only while its sheet is open. */
export async function saveImage(
  paper: ComponentRef<typeof View>,
  isOpen: () => boolean,
) {
  // Do not load the native photo and capture modules until the user saves.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const photos: typeof import('expo-media-library') = require('expo-media-library');
  // SDK 58 uses MediaStore directly from Android 11. Asking for write-only
  // there would still request external storage on Android 11 and 12.
  if (
    Platform.OS === 'ios' ||
    (Platform.OS === 'android' && Platform.Version < 30)
  ) {
    let permission = await photos.getPermissionsAsync(true);
    if (!permission.granted && permission.canAskAgain && isOpen())
      permission = await photos.requestPermissionsAsync(true);
    if (!permission.granted) return 'denied';
  }

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const shot: typeof import('react-native-view-shot') = require('react-native-view-shot');
  if (!isOpen()) return;
  const file = await shot.captureRef(paper, {
    format: 'png',
    result: 'tmpfile',
    // The paper may have scrolled out of sight on iOS.
    useRenderInContext: true,
  });
  try {
    // iOS returns a path, Android a file URI. Asset.create takes a URI.
    if (isOpen())
      await photos.Asset.create(file.startsWith('/') ? `file://${file}` : file);
  } finally {
    // Release with the original path even on dismissal or a failed write.
    try {
      shot.releaseCapture(file);
    } catch {
      // A cache cleanup failure must not turn a successful save into a retry.
    }
  }
}
