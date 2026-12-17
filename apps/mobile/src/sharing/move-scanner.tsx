import { useMessages } from '../ui/i18n/provider';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CameraView } from 'expo-camera';
import { router, Stack } from 'expo-router';
import { readTransferPairingCode } from '@shared-expense/domain/crypto';
import { useThemeColors } from '../ui/theme';
import { useMove } from './move-provider';
import { fontSizes, radii } from '../ui/sizes';

/**
 * The scanner of Move to a New Phone (SHARING-376.1): it reads QR codes only, closes
 * with the first that holds a pairing code and starts the old phone's side with it. The
 * camera is on only while this screen is open, and nothing it sees is kept.
 */
export function MoveScanner() {
  const t = useMessages();

  const colors = useThemeColors();
  const move = useMove();
  const [other, setOther] = useState(false);
  const read = useRef(false);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      {/* The sheet's own background, not the navigation theme's (SHELL-67.5). */}
      <Stack.Screen
        options={{ contentStyle: { backgroundColor: colors.background } }}
      />
      <CameraView
        accessibilityLabel={t('move.scanner')}
        style={styles.camera}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={({ data }) => {
          // A camera reports the code it sees again and again: the first one counts.
          if (read.current) return;
          if (!readTransferPairingCode(data)) return setOther(true);
          read.current = true;
          router.back();
          move.send(data);
        }}
      />
      <Text style={[styles.hint, { color: colors.text }]}>
        {t('move.point')}
      </Text>
      {other && (
        <Text style={[styles.hint, { color: colors.error }]}>
          {t('move.wrongQr')}
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.cancel')}
        onPress={() => router.back()}
        style={styles.cancel}
      >
        <Text style={{ color: colors.accent, fontSize: fontSizes.body }}>
          {t('common.cancel')}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 20, gap: 16 },
  camera: { flex: 1, borderRadius: radii.cameraFrame, overflow: 'hidden' },
  hint: { fontSize: fontSizes.body, lineHeight: 22, textAlign: 'center' },
  cancel: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
