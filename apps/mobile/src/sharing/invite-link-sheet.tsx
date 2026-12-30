import { useMessages } from '../ui/i18n/provider';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalIdentity } from '../shell';
import { InviteAction } from '../ui/invite-action';
import { ScreenWithSheet } from '../ui/screen-with-sheet';
import { useThemeColors } from '../ui/theme';
import { JoinForm, useJoinForm } from './join-form';
import { RequestCardsContext, useJoinGroup } from './use-join-group';
import { fontSizes } from '../ui/sizes';

/** The system's invite and a stored request open the same sheet over the current route. */
export function InviteLinkSheet({ children }: { children: ReactNode }) {
  const t = useMessages();

  const { page, close, cards, submit, retry, forget, askToCancel } =
    useJoinGroup();
  const { name } = useLocalIdentity();
  const form = useJoinForm(
    page?.kind === 'form' ? page : undefined,
    name,
    submit,
  );
  const colors = useThemeColors();
  const text = [styles.text, { color: colors.text }];
  const title = [styles.title, { color: colors.text }];
  function content() {
    if (!page) return null;
    switch (page.kind) {
      case 'form': {
        const { again } = page;
        if (!form) return <Text style={text}>{t('join.sending')}</Text>;
        return (
          <JoinForm
            form={form}
            onCancel={again && (() => askToCancel(page.link, again))}
          />
        );
      }
      case 'approved':
        return (
          <View style={styles.content}>
            <Text accessibilityRole="header" style={title}>
              {t('join.approved')}
            </Text>
            <Text style={text}>
              {t(page.reason ? unfinished[page.reason] : 'join.finishing', {
                group: page.request.groupName,
              })}
            </Text>
            {/* A newer app is what finishes it: trying again would not. */}
            {page.reason && page.reason !== 'update-needed' && (
              <InviteAction label={t('common.retry')} inline onPress={retry} />
            )}
          </View>
        );
      case 'ended':
        return (
          <View style={styles.content}>
            <Text accessibilityRole="header" style={title}>
              {page.request.outcome === 'declined'
                ? t('join.declined')
                : t('join.invalid')}
            </Text>
            <Text style={text}>
              {t(
                page.request.outcome === 'declined'
                  ? 'join.declinedBody'
                  : 'join.invalidBody',
                { group: page.request.groupName },
              )}
            </Text>
            <InviteAction label={t('common.ok')} inline onPress={forget} />
          </View>
        );
      case 'loading':
        return <Text style={text}>{t('join.loading')}</Text>;
      case 'sending':
        return <Text style={text}>{t('join.sending')}</Text>;
      case 'notice':
        return (
          <View style={styles.content}>
            <Text style={text}>{t(page.message)}</Text>
            {page.retry && (
              <InviteAction label={t('common.retry')} inline onPress={retry} />
            )}
          </View>
        );
      case 'request':
        return (
          <View style={styles.content}>
            {page.request.sent ? (
              <>
                <Text accessibilityRole="header" style={title}>
                  {t('join.waiting')}
                </Text>
                <Text style={text}>
                  {t('join.waitingBody', { group: page.request.groupName })}
                </Text>
              </>
            ) : (
              <>
                <Text accessibilityRole="header" style={title}>
                  {t('join.unsentBody')}
                </Text>
                {page.reason && <Text style={text}>{t(page.reason)}</Text>}
                <InviteAction
                  label={t('common.retry')}
                  inline
                  onPress={retry}
                />
              </>
            )}
            <InviteAction
              label={t('join.cancel')}
              destructive
              onPress={() => askToCancel(page.link, page.request)}
            />
          </View>
        );
    }
  }
  return (
    <RequestCardsContext.Provider value={cards}>
      <ScreenWithSheet
        title={t('join.title')}
        onClose={close}
        confirm={
          form && {
            label: t('join.send'),
            word: t('join.sendWord'),
            disabled: form.disabled,
            onPress: form.send,
          }
        }
        sheet={content()}
      >
        {children}
      </ScreenWithSheet>
    </RequestCardsContext.Provider>
  );
}

/** Why joining did not finish, as an approved request says it (SHARING-221.2). */
const unfinished = {
  'no-answer': 'join.connect',
  'update-needed': 'join.update',
  failed: 'join.unfinished',
} as const;

const styles = StyleSheet.create({
  content: { gap: 16 },
  title: { fontSize: fontSizes.title2, textAlign: 'center', fontWeight: '600' },
  text: { fontSize: fontSizes.body, textAlign: 'center' },
});
