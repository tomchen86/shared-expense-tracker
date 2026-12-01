import { useCallback, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  formatTransferCode,
  readTransferCode,
  transferLink,
} from '@shared-expense/domain/crypto';
import { formatMoment } from '../backup/use-backup';
import { useLocalDatabase } from '../shell';
import { useSyncedFocusEffect } from '../sync/use-synced-focus-effect';
import { GroupedSection } from '../ui/grouped-section';
import { QrCode } from '../ui/qr-code';
import { useThemeColors } from '../ui/theme';
import { useDisplayLocale } from '../ui/use-display-locale';
import { apiUrl } from './api-address';
import { readCorrectedTime } from './device-identity';
import { useTransfer } from './transfer-provider';

type Side = 'create' | 'enter' | 'waiting';

/**
 * Move to a New Phone (SHARING-340.1): on a phone in a shared ledger it makes a transfer
 * code, on any other it takes one, and while a moved ledger waits to finish it offers
 * Try Again. It follows the local data while it is open.
 */
export function MoveScreen() {
  const database = useLocalDatabase();
  const colors = useThemeColors();
  const locale = useDisplayLocale();
  const transfer = useTransfer();
  const { shown, forgetShown } = transfer;
  const [side, setSide] = useState<Side>();

  useSyncedFocusEffect(
    database,
    undefined,
    useCallback(() => {
      let active = true;
      void Promise.all([
        database.all<{ waiting: number; member: number }>(
          `SELECT EXISTS (SELECT 1 FROM sync_groups WHERE transferEvent IS NOT NULL) AS waiting,
             EXISTS (SELECT 1 FROM sync_groups WHERE readOnly IS NULL) AS member`,
        ),
        readCorrectedTime(database),
      ]).then(([[{ waiting, member }], now]) => {
        if (!active) return;
        // The code goes once it expires or the phone is in no shared ledger (SHARING-343.1).
        if (shown && (now >= shown.expiresAtMs || !member)) forgetShown();
        setSide(waiting ? 'waiting' : member ? 'create' : 'enter');
      });
      return () => {
        active = false;
      };
    }, [database, shown, forgetShown]),
  );

  const text = { color: colors.text, fontSize: 17, lineHeight: 22 };
  const muted = [styles.note, { color: colors.textMuted }];
  const button = (label: string, onPress: () => void, enabled: boolean) => (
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
            fontSize: 17,
          }}
        >
          {label}
        </Text>
      </Pressable>
    </GroupedSection>
  );

  const url = apiUrl();
  let content = null;
  if (side === 'waiting')
    content = (
      <>
        <Text style={text}>
          Your data is on this phone. Connect to the internet to finish moving
          your shared groups.
        </Text>
        {button('Try Again', transfer.tryAgain, !transfer.busy)}
      </>
    );
  else if (side === 'create' && shown)
    content = (
      <>
        <View style={styles.qr}>
          <QrCode
            value={transferLink(url ?? '', shown.code)}
            accessibilityLabel="Transfer code QR code"
          />
        </View>
        {/* One line, so the code never breaks inside a group of four. */}
        <Text
          selectable
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[text, styles.code]}
        >
          {formatTransferCode(shown.code)}
        </Text>
        <Text style={[text, styles.center]}>
          {`Expires at ${formatMoment(shown.expiresAtMs, locale, { timeStyle: 'short' })}`}
        </Text>
        <Text style={muted}>
          On your new phone, scan this code with the camera, or go to Settings
          &gt; Move to a New Phone and enter it.
        </Text>
        <Text style={muted}>
          Personal expenses you add on this phone from now on won&apos;t be
          moved. To include them, create a new code.
        </Text>
        {button('Create New Code', transfer.create, !transfer.busy)}
      </>
    );
  else if (side === 'create')
    content = (
      <>
        <Text style={text}>
          Move everything on this phone to a new phone, including your place in
          your shared groups. Afterward, this phone keeps your personal expenses
          and a read-only copy of each shared group.
        </Text>
        {button('Create Transfer Code', transfer.create, !transfer.busy)}
      </>
    );
  else if (side === 'enter')
    content = (
      <>
        <Text style={text}>
          Enter the transfer code shown on your old phone. To get one, go to
          Settings &gt; Move to a New Phone on the old phone.
        </Text>
        <GroupedSection>
          <TextInput
            accessibilityLabel="Transfer Code"
            placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"
            placeholderTextColor={colors.textMuted}
            value={transfer.text}
            onChangeText={transfer.setText}
            editable={!transfer.busy}
            autoCorrect={false}
            autoCapitalize="characters"
            keyboardType="ascii-capable"
            spellCheck={false}
            style={[styles.field, { color: colors.text }]}
          />
        </GroupedSection>
        {button(
          'Continue',
          transfer.move,
          !transfer.busy && readTransferCode(transfer.text) !== undefined,
        )}
        <Text style={muted}>
          A transfer code moves a phone that is in a shared group. To move only
          personal expenses, use Export Data on the old phone and Import Data on
          this one.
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
  code: { textAlign: 'center', fontSize: 22, fontVariant: ['tabular-nums'] },
  center: { textAlign: 'center' },
  note: { fontSize: 15, lineHeight: 20 },
  button: { minHeight: 44, paddingHorizontal: 16, justifyContent: 'center' },
  // 15 points: at 17 an iPhone's field cuts a whole code short (34 characters).
  field: { fontSize: 15, minHeight: 44, paddingHorizontal: 16 },
});
