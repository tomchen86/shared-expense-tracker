import { translate } from '../ui/i18n';
import { currentLocale } from '../ui/i18n/current';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentRef,
} from 'react';
import {
  AccessibilityInfo,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ScrollViewProps,
} from 'react-native';
import {
  router,
  Stack,
  useLocalSearchParams,
  useNavigation,
} from 'expo-router';
import {
  CommonActions,
  useNavigationState,
  usePreventRemove,
  useRoute,
} from 'expo-router/react-navigation';
import {
  canAddGroupMember,
  cleanSyncText,
  MAX_SHARED_GROUP_MEMBERS,
  toLocalDate,
} from '@shared-expense/domain';
import { formatExpenseDate } from '../ledger/format-date';
import { useLocalDatabase, useLocalIdentity } from '../shell';
import { apiUrl } from '../sharing/api-address';
import { InviteContent } from '../sharing/invite-sheet';
import { leaveSharedGroup, removeMemberDevices } from '../sharing/removal';
import { useHoldPushTaps } from '../sharing/use-push-taps';
import { fetchDeviceSyncTimes } from '../sync/roster';
import { showActionMenu } from '../ui/action-menu';
import { GroupedSection } from '../ui/grouped-section';
import { HeaderActions } from '../ui/header-actions';
import { Sheet } from '../ui/sheet';
import { useThemeColors } from '../ui/theme';
import {
  useLocale,
  message as currentMessage,
  useMessages,
} from '../ui/i18n/provider';
import { useSheetScroll } from '../ui/use-sheet-scroll';
import { useKeyboardScroll } from '../ui/use-keyboard-scroll';
import { useRevealBelow } from '../ui/use-reveal-below';

import { outstandingBalances } from './format-balance';
import type { GroupBase } from './group-base';
import { readGroupAmounts } from './group-amounts';
import {
  addGroupMember,
  isReadOnlyGroup,
  listGroups,
  memberNameKey,
  MemberNameExistsError,
  removeGroupMember,
  type GroupMember,
} from './index';
import { JoinRequests } from './join-requests';
import { NotificationSection } from './notification-section';
import { nameSaveErrorMessage } from './name-save-error';
import { alertReadOnlyCopy } from './read-only-copy-alert';
import { readGroupDetails, useGroup, type GroupDetails } from './use-group';
import { ReadOnlyCopyError } from '../sync/records';
import { fontSizes } from '../ui/sizes';

const ALREADY_EXISTS = 'groups.duplicateMember';
const CONNECT = 'common.offline';
const WENT_WRONG = 'common.failed';

function memberSyncLine(ms: number | undefined, locale: string) {
  const t = translate(locale);
  if (ms === undefined) return t('groups.joined');
  const now = new Date();
  // Future times also say today, including times past the range of a JavaScript Date.
  if (ms >= now.getTime()) return t('groups.syncedToday');
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const day = toLocalDate(new Date(ms), zone);
  return day === toLocalDate(now, zone)
    ? t('groups.syncedToday')
    : t('groups.synced', { date: formatExpenseDate(day, locale) });
}

export function MembersScreen({ base = '/groups' }: { base?: GroupBase }) {
  const t = useMessages();

  const { id } = useLocalSearchParams<{ id: string }>();
  const database = useLocalDatabase();
  const identity = useLocalIdentity();
  const colors = useThemeColors();
  const sheetScroll = useSheetScroll();
  const keyboardScroll = useKeyboardScroll(
    sheetScroll.scrollProps.contentInsetAdjustmentBehavior,
  );
  const reveal = useRevealBelow(keyboardScroll.ref);
  const sheetScrollProps: ScrollViewProps = sheetScroll.scrollProps;

  const locale = useLocale();
  const [group, setGroup, pendingRead] = useGroup(id, {
    startFromLatest: true,
  });
  const [progress, setProgress] = useState<{
    groupId: string;
    times: Map<string, number | null>;
  }>();
  useEffect(() => {
    const url = apiUrl();
    if (!url) return;
    let open = true;
    async function load(url: string) {
      const fresh = await (pendingRead() ?? readGroupDetails(database, id));
      if (
        !open ||
        !fresh?.shared ||
        fresh.archived ||
        !fresh.members.some(
          (m) => m.userId !== null && m.userId !== identity.userId,
        )
      )
        return;
      const times = await fetchDeviceSyncTimes(database, id, url);
      if (open && times) setProgress({ groupId: id, times });
    }
    void load(url).catch(() => undefined);
    return () => {
      open = false;
    };
  }, [database, id, identity.userId, pendingRead]);

  // The answer belongs to this opening. The roster can still change while Members is open.
  const memberTimes = new Map<string, number>();
  if (progress?.groupId === id) {
    for (const { deviceId, memberId, userId } of group?.phones ?? []) {
      const ms = progress.times.get(deviceId);
      if (ms != null && userId !== identity.userId)
        memberTimes.set(
          memberId,
          Math.max(ms, memberTimes.get(memberId) ?? ms),
        );
    }
  }
  // An archived group and a read-only copy only list their members (GROUPS-156.2).
  const editable = group && !isReadOnlyGroup(group);
  const canAdd = group && canAddGroupMember(group.shared, group.members.length);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  // The member whose phones are being removed, or you while you leave (GROUPS-151.2).
  const [working, setWorking] = useState<{
    memberId: string;
    line: 'groups.removing' | 'groups.leaving';
  }>();
  // Members closes once you have left, when nothing keeps it from closing any more
  // (SHARING-276.3). Under a screen that a notification or a link has opened over it, it
  // waits until you are back on it: iOS cannot take a sheet from under another one, and
  // would build the screens above it anew.
  const navigation = useNavigation();
  const route = useRoute();
  const onTop = useNavigationState(
    (state) => state.routes[state.index].key === route.key,
  );
  const [left, setLeft] = useState(false);
  const closing = left && onTop;
  useEffect(() => {
    if (closing && !busy)
      // With the stack as its target, the action closes the screen it comes from.
      navigation.dispatch({
        ...CommonActions.goBack(),
        target: navigation.getState()?.key,
      });
  }, [closing, busy, navigation]);
  // Until there is a result, and until Members has closed itself after a leave.
  useHoldPushTaps(busy || closing);
  const [adding, setAdding] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const closeInvite = useCallback(() => setInviteOpen(false), []);
  const [name, setName] = useState('');
  const [duplicate, setDuplicate] = useState(false);
  const field = useRef<ComponentRef<typeof TextInput>>(null);
  const fieldRow = useRef<ComponentRef<typeof View>>(null);
  usePreventRemove(busy, () => {});
  // Another phone took the last place: the field closes, and is empty when it opens again.
  if (adding && canAdd === false) {
    setAdding(false);
    setName('');
    setDuplicate(false);
  }

  function showDuplicate() {
    setDuplicate(true);
    AccessibilityInfo.announceForAccessibility(currentMessage(ALREADY_EXISTS));
  }

  /**
   * A change of the members that stored nothing, because the group is a read-only copy by
   * now: says so, and draws Members as the copy's, which has no name field (SYNC-460.1).
   */
  async function refusedForCopy() {
    alertReadOnlyCopy('members');
    setAdding(false);
    setName('');
    setDuplicate(false);
    await readGroupDetails(database, id).then(setGroup, () => undefined);
  }

  async function add(text: string, former?: GroupMember) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await addGroupMember(database, id, text, former?.id);
      const updated = (await listGroups(database)).find(
        (item) => item.id === id,
      )!;
      setGroup(
        (current) =>
          current && {
            ...current,
            ...updated,
            formerMembers: current.formerMembers.filter(
              (member) => member.id !== former?.id,
            ),
          },
      );
      setName('');
      setDuplicate(false);
      if (canAddGroupMember(updated.shared, updated.members.length))
        field.current?.focus();
      else setAdding(false);
    } catch (error) {
      if (error instanceof MemberNameExistsError) showDuplicate();
      else if (error instanceof ReadOnlyCopyError) await refusedForCopy();
      else
        Alert.alert(
          currentMessage('groups.addMemberError'),
          nameSaveErrorMessage(error, 'member'),
          [{ text: currentMessage('common.ok') }],
        );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  // `text` is what the field holds when Return is pressed. The name in state can be older:
  // keys typed just before Return reach React in the same batch as Return when the phone
  // is busy, and `name` here is still from the render before them.
  function submit(text: string) {
    if (busyRef.current || !group) return;
    if (!text.trim()) {
      setAdding(false);
      setName('');
      setDuplicate(false);
      return;
    }
    if (
      group.members.some(
        (member) => memberNameKey(member.name) === memberNameKey(text),
      )
    ) {
      showDuplicate();
      return;
    }
    const former = group.formerMembers.find(
      (member) => memberNameKey(member.name) === memberNameKey(text),
    );
    if (former) {
      Alert.alert(
        currentMessage('join.addBackTitle', { name: former.name }),
        currentMessage('join.addBackWarning', { name: former.name }),
        [
          { text: currentMessage('common.cancel'), style: 'cancel' },
          {
            text: currentMessage('join.addBack'),
            onPress: () => void add(text, former),
          },
        ],
        { cancelable: true },
      );
    } else void add(text);
  }

  async function remove(member: GroupMember) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await removeGroupMember(database, id, member.id);
      setGroup(
        (current) =>
          current && {
            ...current,
            members: current.members.filter(
              (candidate) => candidate.id !== member.id,
            ),
            formerMembers: [member, ...current.formerMembers],
          },
      );
    } catch (error) {
      if (error instanceof ReadOnlyCopyError) await refusedForCopy();
      else
        Alert.alert(
          currentMessage('groups.removeMemberError'),
          currentMessage('groups.removeMemberFailed'),
          [{ text: currentMessage('common.ok') }],
        );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  /** Runs a removal or a leave with Members locked, and resolves once it has ended. */
  async function locked<T>(
    lock: NonNullable<typeof working>,
    work: () => Promise<T>,
  ): Promise<T | undefined> {
    if (busyRef.current) return undefined;
    busyRef.current = true;
    setBusy(true);
    setWorking(lock);
    try {
      return await work();
    } finally {
      // What the removal's own sync left, whether or not it went through.
      const fresh = await readGroupDetails(database, id).catch(() => undefined);
      if (fresh) setGroup(fresh);
      busyRef.current = false;
      setBusy(false);
      setWorking(undefined);
    }
  }

  /** Asks first: the member's phones lose access at once, and it needs the network (GROUPS-150.1). */
  function confirmRemove(member: GroupMember) {
    Alert.alert(
      currentMessage('groups.removeName', { name: member.name }),
      currentMessage('groups.removeWarning', { name: member.name }),
      [
        { text: currentMessage('common.cancel'), style: 'cancel' },
        {
          text: currentMessage('common.remove'),
          style: 'destructive',
          onPress: () =>
            void locked({ memberId: member.id, line: 'groups.removing' }, () =>
              removeMemberDevices(database, id, member.id),
            ).then((result) => {
              if (result?.outcome === 'read-only-copy')
                alertReadOnlyCopy('members');
              else if (result && result.outcome !== 'removed')
                Alert.alert(
                  currentMessage('groups.removeMemberError'),
                  result.outcome === 'no-answer'
                    ? currentMessage(CONNECT)
                    : currentMessage(WENT_WRONG),
                  [{ text: currentMessage('common.ok') }],
                );
            }),
        },
      ],
      { cancelable: true },
    );
  }

  /** Asks first, with what you still owe or are owed (GROUPS-152.2). */
  async function confirmLeave(group: GroupDetails, you: GroupMember) {
    const amounts = (await readGroupAmounts(database, [group])).get(group.id)!;
    const balance = outstandingBalances(amounts, you.id, currentLocale());
    const message = [
      currentMessage('groups.leaveWarning'),
      balance.join('\n'),
      ...(group.phones.length === 0
        ? [currentMessage('groups.lastPhone')]
        : []),
    ]
      .filter(Boolean)
      .join('\n\n');
    Alert.alert(
      currentMessage('groups.leaveName', { name: group.name }),
      message,
      [
        { text: currentMessage('common.cancel'), style: 'cancel' },
        {
          text: currentMessage('groups.leaveAction'),
          style: 'destructive',
          onPress: () =>
            void locked({ memberId: you.id, line: 'groups.leaving' }, () =>
              leaveSharedGroup(database, id),
            ).then((result) => {
              if (!result) return;
              if (result.outcome === 'left') setLeft(true);
              else
                Alert.alert(
                  currentMessage('groups.leaveError'),
                  result.outcome === 'no-answer'
                    ? currentMessage(CONNECT)
                    : currentMessage(WENT_WRONG),
                  [{ text: currentMessage('common.ok') }],
                );
            }),
        },
      ],
      { cancelable: true },
    );
  }

  function openMenu(member: GroupMember) {
    if (busyRef.current || !group) return;
    const own = member.userId === identity.userId;
    // Another phone represents him: it is removed with him, online (GROUPS-25.4).
    const hasPhone = group.phones.some((phone) => phone.memberId === member.id);
    showActionMenu({
      title: member.name,
      message: own ? undefined : t('groups.removeHint'),
      actions: [
        {
          label: t('common.rename'),
          onPress: () => {
            if (!busyRef.current)
              router.navigate({
                pathname: `${base}/rename-member`,
                params: { id, memberId: member.id },
              });
          },
        },
        ...(own
          ? group.shared
            ? [
                {
                  label: t('groups.leave'),
                  destructive: true,
                  onPress: () =>
                    void confirmLeave(group, member).catch(() => undefined),
                },
              ]
            : []
          : [
              {
                label: t('groups.remove'),
                destructive: true,
                onPress: () =>
                  hasPhone ? confirmRemove(member) : void remove(member),
              },
            ]),
      ],
    });
  }

  /** The rows above the name field, or the keyboard, have moved it: back into sight (GROUPS-215.1). */
  function scrollToField() {
    if (field.current?.isFocused())
      reveal.reveal({ row: fieldRow, end: fieldRow, edge: 'bottom' });
  }

  return (
    <>
      <Stack.Screen
        options={{
          ...sheetScroll.screenOptions,
          gestureEnabled: !busy,
          contentStyle: { backgroundColor: colors.background },
        }}
      />

      <HeaderActions
        cancel={{
          label: t('common.close'),
          disabled: busy,
          onPress: () => {
            if (!busyRef.current) router.back();
          },
        }}
      />
      <ScrollView
        {...keyboardScroll}
        keyboardShouldPersistTaps="handled"
        {...sheetScrollProps}
        onContentSizeChange={(width, height) => {
          sheetScrollProps.onContentSizeChange?.(width, height);
          scrollToField();
        }}
        onLayout={scrollToField}
        onScroll={(event) => {
          keyboardScroll.onScroll(event);
          reveal.onScroll(event);
        }}
        onScrollBeginDrag={reveal.onScrollBeginDrag}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: 32 + sheetScroll.bottomPadding },
        ]}
      >
        {editable && (
          <GroupedSection style={{ marginBottom: 20 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('join.inviteLink')}
              disabled={busy}
              onPress={() => {
                field.current?.blur();
                setInviteOpen(true);
              }}
              android_ripple={{ color: colors.pressedSurface }}
              style={({ pressed }) => [
                styles.row,
                pressed && { backgroundColor: colors.pressedSurface },
              ]}
            >
              <Text
                style={[styles.label, styles.name, { color: colors.accent }]}
              >
                {t('join.inviteLink')}
              </Text>
              <Text accessible={false} style={{ color: colors.textMuted }}>
                ›
              </Text>
            </Pressable>
          </GroupedSection>
        )}
        {editable && group.shared && (
          <JoinRequests
            groupId={id}
            members={group.members}
            formerMembers={group.formerMembers}
          />
        )}
        <GroupedSection>
          {group?.members.map((member) => {
            const you = member.userId === identity.userId;
            const label = you
              ? t('groups.youSuffix', { name: member.name })
              : member.name;
            // Someone else whose own phone is in the shared ledger (GROUPS-24.5), unless
            // the row says what is being done about him or you (GROUPS-151.2).
            const second =
              working?.memberId === member.id
                ? t(working.line)
                : group.shared && !you && member.userId !== null
                  ? memberSyncLine(memberTimes.get(member.id), locale)
                  : undefined;
            if (!editable)
              return (
                <View key={member.id} style={styles.row}>
                  <Text
                    style={[styles.label, styles.name, { color: colors.text }]}
                  >
                    {label}
                  </Text>
                </View>
              );
            return (
              <Pressable
                key={member.id}
                accessibilityRole="button"
                accessibilityLabel={
                  second ? label + t('common.speechSeparator') + second : label
                }
                accessibilityState={{ disabled: busy }}
                disabled={busy}
                onPress={() => openMenu(member)}
                style={({ pressed }) => [
                  styles.row,
                  pressed && { backgroundColor: colors.pressedSurface },
                ]}
              >
                <View style={styles.label}>
                  <Text style={[styles.name, { color: colors.text }]}>
                    {label}
                  </Text>
                  {second && (
                    <Text style={[styles.joined, { color: colors.textMuted }]}>
                      {second}
                    </Text>
                  )}
                </View>
                <Text accessible={false} style={{ color: colors.textMuted }}>
                  ›
                </Text>
              </Pressable>
            );
          })}
          {editable &&
            canAdd &&
            (adding ? (
              <View
                ref={fieldRow}
                collapsable={false}
                onLayout={reveal.onLayout}
              >
                <TextInput
                  ref={field}
                  accessibilityLabel={t('groups.memberName')}
                  placeholder={t('groups.enterMember')}
                  placeholderTextColor={colors.textMuted}
                  value={name}
                  autoFocus
                  autoCapitalize="words"
                  autoCorrect={false}
                  returnKeyType="done"
                  submitBehavior="submit"
                  onChangeText={(value) => {
                    if (!busyRef.current) {
                      // Without what no event's text may hold (SHELL-76.1).
                      setName(cleanSyncText(value));
                      setDuplicate(false);
                    }
                  }}
                  // The text the Return came with can be one the field has not shown,
                  // and so not cleaned, yet.
                  onSubmitEditing={({ nativeEvent }) =>
                    submit(cleanSyncText(nativeEvent.text))
                  }
                  style={[styles.input, { color: colors.text }]}
                />
                {duplicate && (
                  <Text style={[styles.error, { color: colors.error }]}>
                    {t(ALREADY_EXISTS)}
                  </Text>
                )}
              </View>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('groups.addMember')}
                accessibilityState={{ disabled: busy }}
                disabled={busy}
                onPress={() => {
                  if (!busyRef.current) setAdding(true);
                }}
                style={({ pressed }) => [
                  styles.row,
                  pressed && { backgroundColor: colors.pressedSurface },
                ]}
              >
                <Text
                  style={[styles.label, styles.name, { color: colors.accent }]}
                >
                  {t('groups.addMember')}
                </Text>
              </Pressable>
            ))}
        </GroupedSection>
        {editable && !canAdd && (
          <Text style={[styles.footer, { color: colors.textMuted }]}>
            {t('groups.limit', { count: MAX_SHARED_GROUP_MEMBERS })}
          </Text>
        )}
        {group?.shared && !group.readOnlyCopy && apiUrl() !== undefined && (
          <NotificationSection key={id} groupId={id} />
        )}
      </ScrollView>
      <Sheet
        visible={inviteOpen}
        title={t('groups.invite')}
        cancel={{
          label: t('common.close'),
          icon: 'close',
          onPress: closeInvite,
        }}
        onClose={closeInvite}
        measureDetent
      >
        {inviteOpen && <InviteContent groupId={id} onClose={closeInvite} />}
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 32 },
  row: {
    minHeight: 54,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  label: { flex: 1 },
  name: { fontSize: fontSizes.body },
  joined: { fontSize: fontSizes.subheadline },
  input: { minHeight: 54, paddingHorizontal: 16, fontSize: fontSizes.body },
  error: {
    fontSize: fontSizes.subheadline,
    marginHorizontal: 16,
    marginBottom: 12,
  },
  footer: { fontSize: fontSizes.footnote, marginHorizontal: 16, marginTop: 8 },
});
