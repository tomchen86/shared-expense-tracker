import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { appName } from '../../app-name';
import { useLocalDatabase } from '../shell';
import { subscribeToAppliedEvents } from '../sync/apply';
import { inviteByCode } from '../sync/invites';
import { GroupedSection } from '../ui/grouped-section';
import { InviteAction, ShareInvite } from '../ui/invite-action';
import { QrCode, useInvitePaper } from '../ui/qr-code';
import { saveImage } from '../ui/save-image';
import { Sheet } from '../ui/sheet';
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

export function InviteSheet({
  visible,
  groupId,
  groupName,
  onClose,
  children,
}: {
  visible: boolean;
  groupId: string;
  groupName: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const t = useMessages();

  const database = useLocalDatabase();
  const colors = useThemeColors();
  const locale = useLocale();
  const [result, setResult] = useState<InviteResult>();
  const [attempt, setAttempt] = useState(0);
  // This component outlives an opening, so each opening gets a guard of its own.
  const revoking = useRef({ sent: false });
  const paper = useInvitePaper();

  useEffect(() => {
    revoking.current = { sent: false };
    if (!visible) {
      setResult(undefined);
      return;
    }
    let open = true;
    void prepareInvite(database, groupId).then((next) => {
      if (open) setResult(next);
    });
    return () => {
      open = false;
    };
  }, [visible, database, groupId, attempt]);

  const invite = visible && typeof result === 'object' ? result : undefined;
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
    const guard = revoking.current;
    if (guard.sent) return;
    guard.sent = true;
    const target = paper.view.current;
    try {
      await revokeInvite(database, groupId, codeToRevoke);
      // The same notification closes the sheet for a local or remote revocation.
    } catch (error) {
      if (target && target === paper.view.current)
        Alert.alert(
          currentMessage('join.revokeError'),
          error instanceof InviteRequestError && error.reason === 'no-answer'
            ? currentMessage('common.offline')
            : currentMessage(messages.error),
          [{ text: currentMessage('common.ok') }],
        );
    } finally {
      guard.sent = false;
    }
  }

  const askToRevoke = () => {
    if (!code || revoking.current.sent) return;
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

  async function run(action: 'share' | 'copy' | 'save') {
    const target = paper.view.current;
    if (!target || !link) return;
    // A prompt or an export can finish after dismissal, even after a new opening.
    const isOpen = () => paper.view.current === target;
    let error: 'join.allowPhotos' | 'common.failed' = 'common.failed';
    try {
      if (action === 'share') {
        const welcome = currentMessage('join.introduction', {
          app: appName(),
          group: groupName,
        });
        await Share.share({ message: `${welcome}\n${link}` });
        return;
      }
      if (action === 'copy') {
        // Load the clipboard bridge only for the explicit copy action.
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const clipboard: typeof import('expo-clipboard') = require('expo-clipboard');
        if (
          await clipboard.setStringAsync(link, {
            android: { isSensitive: true },
          })
        )
          return;
      } else if ((await paper.logo.current) !== false && isOpen()) {
        if ((await saveImage(target, isOpen)) !== 'denied') return;
        error = 'join.allowPhotos';
      }
    } catch {
      // Do not expose a native error or the invite in the alert.
    }
    if (isOpen())
      Alert.alert(currentMessage(error), undefined, [
        { text: currentMessage('common.ok') },
      ]);
  }
  const share = () => void run('share');
  const menu = link
    ? {
        label: t('join.actions'),
        actions: [
          { label: t('join.copy'), onPress: () => void run('copy') },
          { label: t('join.saveImage'), onPress: () => void run('save') },
          { label: t('join.share'), onPress: share },
        ],
      }
    : undefined;

  const textStyle = [styles.text, { color: colors.text }];
  return (
    <Sheet
      visible={visible}
      title={groupName}
      cancel={{ label: t('common.close'), icon: 'close', onPress: onClose }}
      menu={menu}
      onClose={onClose}
      measureDetent
    >
      {invite && link ? (
        <>
          <GroupedSection style={styles.card}>
            <InviteCode link={link} paper={paper} />
            <ShareInvite label={t('join.share')} onPress={share} />
            <Text style={[styles.advice, { color: colors.textMuted }]}>
              {t('join.shareHint')}
            </Text>
            <View style={[styles.expiry, { borderTopColor: colors.separator }]}>
              <Text style={[styles.date, { color: colors.textMuted }]}>
                {t('join.expires', {
                  date: expiryDate(invite.expiresAtMs, locale),
                })}
              </Text>
              <View style={styles.revoke}>
                <InviteAction
                  label={t('join.revokeLink')}
                  destructive
                  inRow
                  onPress={askToRevoke}
                />
              </View>
            </View>
          </GroupedSection>
          {children}
        </>
      ) : (
        <View style={styles.content}>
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
        </View>
      )}
    </Sheet>
  );
}

function InviteCode({
  link,
  paper,
}: {
  link: string;
  paper: ReturnType<typeof useInvitePaper>;
}) {
  const t = useMessages();
  const [enlarged, setEnlarged] = useState(false);
  const [width, setWidth] = useState<number>();
  return (
    <View onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
      <Pressable
        style={styles.code}
        accessibilityRole="button"
        accessibilityLabel={t(enlarged ? 'join.shrink' : 'join.enlarge')}
        onPress={() => setEnlarged((value) => !value)}
        // Pressability suppresses the tap on release only with a long-press handler.
        onLongPress={() => {}}
      >
        <QrCode value={link} invite={{ paper, enlarged, width }} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16 },
  text: { fontSize: fontSizes.body, textAlign: 'center' },
  card: { paddingTop: 20, paddingHorizontal: 16, gap: 16, marginBottom: 20 },
  code: { alignSelf: 'center' },
  advice: { fontSize: fontSizes.subheadline, textAlign: 'center' },
  expiry: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 56,
    paddingVertical: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  date: {
    flex: 1,
    fontSize: fontSizes.subheadline,
    fontVariant: ['tabular-nums'],
  },
  revoke: { width: '48%', minHeight: 44, justifyContent: 'center' },
});
