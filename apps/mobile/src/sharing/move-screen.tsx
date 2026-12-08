import { useCallback, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Camera } from 'expo-camera';
import { router } from 'expo-router';
import {
  isTransferVerificationCode,
  readTransferPairingCode,
} from '@shared-expense/domain/crypto';
import { useLocalDatabase } from '../shell';
import { useSyncedFocusEffect } from '../sync/use-synced-focus-effect';
import { GroupedSection } from '../ui/grouped-section';
import { QrCode } from '../ui/qr-code';
import { useThemeColors } from '../ui/theme';
import { useMove, type MoveStage } from './move-provider';
import { fontSizes } from '../ui/sizes';

type Side = 'send' | 'receive' | 'waiting';

/** The line that says how far a move is (SHARING-382.2). */
function progressOf(stage: MoveStage): string | undefined {
  switch (stage.at) {
    case 'preparing':
      return 'Preparing…';
    case 'waiting-for-old':
      return 'Waiting for your old phone…';
    case 'receiving':
      return `Receiving… ${Math.floor((stage.received * 100) / stage.count)}%`;
    case 'finishing':
      return 'Finishing…';
    case 'starting':
      return 'Starting…';
    case 'sending':
      return `Sending… ${Math.floor((stage.acknowledged * 100) / stage.count)}%`;
    case 'waiting-for-new':
      return 'Waiting for your new phone…';
  }
}

/** Opens the scanner once the system lets the app use the camera (SHARING-376.1). */
async function openScanner() {
  let permission = await Camera.getCameraPermissionsAsync();
  if (!permission.granted && permission.status === 'undetermined')
    permission = await Camera.requestCameraPermissionsAsync();
  if (permission.granted) router.push('/move-scan');
  else
    Alert.alert(
      'Camera Access Needed',
      'To scan, allow camera access for this app in the Settings app. You can also paste the code instead.',
    );
}

/**
 * Move to a New Phone (SHARING-340.2): a phone in a shared ledger scans the QR code of
 * the new phone, any other shows one, and while a moved ledger waits to finish it offers
 * Try Again. It follows the local data while it is open, and a move in progress.
 */
export function MoveScreen() {
  const database = useLocalDatabase();
  const colors = useThemeColors();
  const move = useMove();
  const { stage } = move;
  const [side, setSide] = useState<Side>();

  useSyncedFocusEffect(
    database,
    undefined,
    useCallback(() => {
      let active = true;
      void database
        .all<{ waiting: number; member: number }>(
          `SELECT EXISTS (SELECT 1 FROM sync_groups WHERE transferEvent IS NOT NULL) AS waiting,
             EXISTS (SELECT 1 FROM sync_groups WHERE readOnly IS NULL) AS member`,
        )
        .then(([{ waiting, member }]) => {
          if (active)
            setSide(waiting ? 'waiting' : member ? 'send' : 'receive');
        });
      return () => {
        active = false;
      };
    }, [database]),
  );

  const text = { color: colors.text, fontSize: fontSizes.body, lineHeight: 22 };
  const muted = [styles.note, { color: colors.textMuted }];
  const button = (label: string, onPress: () => void, enabled = true) => (
    <GroupedSection>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: !enabled }}
        disabled={!enabled}
        onPress={onPress}
        style={({ pressed }) => [
          styles.button,
          pressed && { backgroundColor: colors.pressedSurface },
        ]}
      >
        <Text
          style={{
            color: enabled ? colors.accent : colors.textMuted,
            fontSize: fontSizes.body,
          }}
        >
          {label}
        </Text>
      </Pressable>
    </GroupedSection>
  );
  const cancel = button('Cancel', move.cancel);

  let content = null;
  if (stage?.at === 'qr')
    content = (
      <>
        <View style={styles.qr}>
          <QrCode value={stage.pairing} accessibilityLabel="Move QR code" />
        </View>
        <Text style={text}>
          On your old phone, go to Settings &gt; Move to a New Phone and scan
          this code.
        </Text>
        {button(
          'Share Code',
          () => void Share.share({ message: stage.pairing }).catch(() => {}),
        )}
        <Text style={muted}>
          If the old phone can&apos;t scan, share the code to it and paste it
          there.
        </Text>
        {cancel}
      </>
    );
  else if (stage?.at === 'digits')
    content = (
      <>
        <Text style={text}>Enter this code on your old phone.</Text>
        <Text selectable style={[text, styles.digits]}>
          {`${stage.code.slice(0, 3)} ${stage.code.slice(3)}`}
        </Text>
        {cancel}
      </>
    );
  else if (stage?.at === 'entering')
    content = (
      <>
        <Text style={text}>Enter the code shown on your new phone.</Text>
        <GroupedSection>
          <TextInput
            accessibilityLabel="Verification Code"
            value={move.digits}
            onChangeText={move.setDigits}
            editable={!stage.checking}
            keyboardType="number-pad"
            maxLength={6}
            style={[styles.field, styles.digitsField, { color: colors.text }]}
          />
        </GroupedSection>
        {button(
          'Move to New Phone',
          move.submitDigits,
          !stage.checking && isTransferVerificationCode(move.digits),
        )}
        {cancel}
      </>
    );
  else if (stage)
    content = (
      <>
        <Text style={text}>{progressOf(stage)}</Text>
        {/* Once the new phone has it all, what happens next is its user's: on the old
            phone nothing, on the new one the confirmation (SHARING-382.2). */}
        {stage.at !== 'waiting-for-new' &&
          stage.at !== 'finishing' &&
          !(stage.at === 'receiving' && stage.received === stage.count) &&
          cancel}
      </>
    );
  else if (side === 'waiting')
    content = (
      <>
        <Text style={text}>
          Your data is on this phone. Connect to the internet to finish moving
          your shared groups.
        </Text>
        {button('Try Again', move.tryAgain, !move.busy)}
      </>
    );
  else if (side === 'send')
    content = (
      <>
        <Text style={text}>
          Move everything on this phone to a new phone, including your place in
          your shared groups. Afterward, this phone keeps your personal expenses
          and a read-only copy of each shared group.
        </Text>
        <Text style={text}>
          On the new phone, go to Settings &gt; Move to a New Phone and tap Show
          QR Code. Then scan it here.
        </Text>
        {button('Scan QR Code', () => void openScanner(), !move.busy)}
        <Text style={muted}>
          Can&apos;t scan? On the new phone, tap Share Code, send the code to
          this phone, and paste it here.
        </Text>
        <GroupedSection>
          <TextInput
            accessibilityLabel="Code from New Phone"
            placeholder="Paste code"
            placeholderTextColor={colors.textMuted}
            value={move.text}
            onChangeText={move.setText}
            editable={!move.busy}
            autoCorrect={false}
            autoCapitalize="none"
            spellCheck={false}
            style={[styles.field, { color: colors.text }]}
          />
        </GroupedSection>
        {button(
          'Continue',
          move.sendTyped,
          !move.busy && readTransferPairingCode(move.text) !== undefined,
        )}
      </>
    );
  else if (side === 'receive')
    content = (
      <>
        <Text style={text}>
          Move everything from your old phone to this one, including your place
          in your shared groups.
        </Text>
        <Text style={text}>
          Tap Show QR Code. Then, on your old phone, go to Settings &gt; Move to
          a New Phone and scan it.
        </Text>
        {button('Show QR Code', move.showQr, !move.busy)}
        <Text style={muted}>
          This moves a phone that is in a shared group. To move only personal
          expenses, use Export Data on the old phone and Import Data on this
          one.
        </Text>
      </>
    );

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
    >
      {content}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 16 },
  qr: { alignItems: 'center' },
  digits: {
    textAlign: 'center',
    fontSize: fontSizes.largeTitle,
    lineHeight: 41,
    fontVariant: ['tabular-nums'],
  },
  note: { fontSize: fontSizes.subheadline, lineHeight: 20 },
  button: { minHeight: 44, paddingHorizontal: 16, justifyContent: 'center' },
  // 15 points: at 17 an iPhone's field cuts a pairing code shorter than it need be.
  field: {
    fontSize: fontSizes.subheadline,
    minHeight: 44,
    paddingHorizontal: 16,
  },
  digitsField: { fontSize: fontSizes.title2, fontVariant: ['tabular-nums'] },
});
