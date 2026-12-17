import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useLocalIdentity } from '../shell';
import { AddButton } from '../ui/add-button';
import { BottomNotice } from '../ui/bottom-notice';
import { useThemeColors } from '../ui/theme';
import { useTabRootBack } from '../ui/use-tab-root-back';
import { SwipeScrollView } from '../ui/swipe-action';
import {
  useLocale,
  message as currentMessage,
  useMessages,
} from '../ui/i18n/provider';
import { groupCardLines } from './format-balance';
import { useGroupAmounts } from './group-amounts';
import { GroupCard } from './group-card';
import { JoinRequestCards } from './join-request-cards';
import { useGroups } from './use-groups';
import { useGroupArchive } from './use-group-archive';
import { useRequireName } from './use-require-name';
import { fontSizes } from '../ui/sizes';

export function GroupsScreen() {
  const t = useMessages();

  useTabRootBack('/');
  const colors = useThemeColors();
  const requireName = useRequireName();
  const [groups, setGroups] = useGroups();
  const { userId } = useLocalIdentity();
  const locale = useLocale();
  const { pending, save } = useGroupArchive();
  const [notice, setNotice] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const activeGroups = groups?.filter((group) => !group.archived);
  const amounts = useGroupAmounts(activeGroups);

  function archive(id: string) {
    void save(id, true, () => {
      setGroups((current) =>
        current?.map((group) =>
          group.id === id ? { ...group, archived: true } : group,
        ),
      );
      setNotice(true);
      AccessibilityInfo.announceForAccessibility(
        currentMessage('groups.archivedNotice'),
      );
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setNotice(false), 4500);
    });
  }

  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={[styles.screen, { backgroundColor: colors.background }]}
    >
      <SwipeScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
      >
        <JoinRequestCards />
        {activeGroups?.length === 0 ? (
          <Text style={[styles.empty, { color: colors.textMuted }]}>
            {t('groups.none')}
          </Text>
        ) : (
          activeGroups?.map((group) => (
            <GroupCard
              key={group.id}
              group={group}
              lines={
                amounts?.has(group.id)
                  ? groupCardLines(
                      amounts.get(group.id)!,
                      group.members.find((member) => member.userId === userId)!
                        .id,
                      locale,
                    )
                  : ['', '']
              }
              archiving={pending.has(group.id)}
              onPress={() => router.push(`/groups/${group.id}`)}
              onArchive={() => archive(group.id)}
            />
          ))
        )}
      </SwipeScrollView>
      {notice && <BottomNotice message={t('groups.archivedNotice')} />}
      <AddButton
        label={t('groups.add')}
        onPress={() => {
          if (!requireName()) router.navigate('/groups/new');
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 112 },
  empty: { textAlign: 'center', marginTop: 48, fontSize: fontSizes.callout },
});
