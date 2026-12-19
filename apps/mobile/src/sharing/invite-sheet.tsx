import { useEffect, useRef, useState } from 'react';
import { Alert, Share, StyleSheet, Text, View } from 'react-native';
import { useLocalDatabase } from '../shell';
import { subscribeToAppliedEvents } from '../sync/apply';
import { inviteByCode } from '../sync/invites';
import { InviteAction } from '../ui/invite-action';
import { QrCode } from '../ui/qr-code';
import { useThemeColors } from '../ui/theme';
import { formatDay } from '../ui/i18n/formats';
import {
  useLocale,
  message as currentMessage,
  useMessages,
} from '../ui/i18n/provider';
import { apiUrl } from './api-address';
import { InviteRequestError } from './invite-api';
import { prepareInvite, revokeInvite, type InviteResult } from './invites';
import { fontSizes } from '../ui/sizes';
import { offerNotifications } from './push-token';

const messages = {
  offline: 'join.inviteOffline',
  unavailable: 'join.unshareable',
  exists: 'join.existing',
  error: 'common.failed',
  members: 'join.fullInvite',
  size: 'join.longNames',
  groups: 'join.shareLimit',
  closed: 'join.unavailable',
} as const;

function expiryDate(ms: number, locale: string) {
  return formatDay(
    ms,
    locale,
    Intl.DateTimeFormat().resolvedOptions().timeZone,
  );
}

export function InviteContent({
  groupId,
  onClose,
}: {
  groupId: string;
  onClose: () => void;
}) {
  const t = useMessages();

  const database = useLocalDatabase();
  const colors = useThemeColors();
  const locale = useLocale();
  const [result, setResult] = useState<InviteResult>();
  const [attempt, setAttempt] = useState(0);
  const revoking = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    void prepareInvite(database, groupId).then((next) => {
      if (mounted.current) setResult(next);
    });
    return () => {
      mounted.current = false;
    };
  }, [database, groupId, attempt]);

  const invite = typeof result === 'object' ? result : undefined;
  const code = invite?.code;
  useEffect(() => {
    if (code) offerNotifications(database);
  }, [database, code]);
  useEffect(() => {
    if (!code) return;
    let open = true;
    const read = () => {
      void inviteByCode(database, groupId, code)
        .then((stored) => {
          if (!open) return;
          if (stored) setResult(stored);
          else onClose();
        })
        .catch(() => undefined);
    };
    const unsubscribe = subscribeToAppliedEvents(database, (changed) => {
      if (changed === groupId) read();
    });
    read();
    return () => {
      open = false;
      unsubscribe();
    };
  }, [database, groupId, code, onClose]);

  async function revoke(codeToRevoke: string) {
    if (revoking.current) return;
    revoking.current = true;
    try {
      await revokeInvite(database, groupId, codeToRevoke);
      // The same notification closes the sheet for a local or remote revocation.
    } catch (error) {
      if (mounted.current)
        Alert.alert(
          currentMessage('join.revokeError'),
          error instanceof InviteRequestError && error.reason === 'no-answer'
            ? currentMessage('common.offline')
            : currentMessage(messages.error),
          [{ text: currentMessage('common.ok') }],
        );
    } finally {
      revoking.current = false;
    }
  }

  const askToRevoke = () => {
    if (!code || revoking.current) return;
    Alert.alert(
      currentMessage('join.revokeTitle'),
      currentMessage('join.revokeWarning'),
      [
        { text: currentMessage('common.cancel'), style: 'cancel' },
        {
          text: currentMessage('join.revoke'),
          style: 'destructive',
          onPress: () => void revoke(code),
        },
      ],
      { cancelable: true },
    );
  };
  const base = apiUrl();
  const link =
    invite && base && new URL(`${base}/i/${invite.code}#${invite.secret}`).href;
  const textStyle = [styles.text, { color: colors.text }];
  return (
    <View style={styles.content}>
      {invite && link ? (
        <>
          <QrCode value={link} accessibilityLabel={t('join.qr')} />
          <Text selectable style={textStyle}>
            {link}
          </Text>
          <InviteAction
            label={t('join.share')}
            onPress={() => {
              void Share.share({ message: link }).catch(() => undefined);
            }}
          />
          <Text style={textStyle}>{t('join.shareHint')}</Text>
          <Text style={[styles.text, { color: colors.textMuted }]}>
            {t('join.expires', {
              date: expiryDate(invite.expiresAtMs, locale),
            })}
          </Text>
          <InviteAction
            label={t('join.revokeLink')}
            destructive
            onPress={askToRevoke}
          />
        </>
      ) : (
        <>
          <Text style={textStyle}>
            {typeof result === 'string'
              ? t(messages[result])
              : t('join.creating')}
          </Text>
          {(result === 'error' ||
            result === 'offline' ||
            result === 'exists') && (
            <InviteAction
              label={t('common.retry')}
              onPress={() => {
                setResult(undefined);
                setAttempt(attempt + 1);
              }}
            />
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16 },
  text: { fontSize: fontSizes.body, textAlign: 'center' },
});
