import { message as currentMessage, useMessages } from '../ui/i18n/provider';
import { useEffect, useRef, type RefObject } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { MAX_SHARED_GROUP_MEMBERS } from '@shared-expense/domain';
import { useLocalDatabase } from '../shell';
import {
  joinRequestDecision,
  type JoinDecision,
  type ReceivedJoinRequest,
} from '../sharing/join-decisions';
import {
  answerJoinRequest,
  refreshReceivedRequests,
  useReceivedRequests,
} from '../sharing/received-requests';
import { showActionMenu } from '../ui/action-menu';
import { GroupedSection } from '../ui/grouped-section';
import { useThemeColors } from '../ui/theme';
import { memberNameKey, type GroupMember } from './index';
import { fontSizes } from '../ui/sizes';

const WENT_WRONG = 'common.failed';

/** The sentence a request's menu shows in place of Approve (SHARING-194.2). */
function cannotApproveText({ reason, member }: JoinDecision) {
  switch (reason) {
    case 'not-a-member':
      return currentMessage('join.former');
    case 'is-you':
      return currentMessage('join.yours', { name: member!.name });
    case 'has-a-phone':
      return currentMessage('join.already', { name: member!.name });
    case 'no-phone':
      return currentMessage('join.noPhone', { name: member!.name });
    case 'revoking':
      return currentMessage('join.expired');
    case 'group-full':
      return currentMessage('join.overLimit', {
        count: MAX_SHARED_GROUP_MEMBERS,
      });
    case 'same-name':
      return currentMessage('join.nameTaken', { name: member!.name });
    default:
      return currentMessage(WENT_WRONG);
  }
}

/**
 * The Requests section of an unarchived shared ledger's Members (GROUPS-131.3): the join
 * requests the phone has listed, each with the menu that approves or declines it
 * (GROUPS-132.2). Members refreshes the list on opening (SHARING-190.2).
 * Invite reads the same live list, with its own menu and dismissal lifetime.
 */
export function JoinRequests({
  groupId,
  members,
  formerMembers,
  busy,
  busyRef,
  refreshOnOpen = true,
}: {
  groupId: string;
  members: readonly GroupMember[];
  /** The most recently removed first. */
  formerMembers: readonly GroupMember[];
  /** Whether Members is locked (GROUPS-27.3), as drawn and as of now. */
  busy: boolean;
  busyRef: RefObject<boolean>;
  refreshOnOpen?: boolean;
}) {
  const t = useMessages();

  const database = useLocalDatabase();
  const colors = useThemeColors();
  const { requests, processing } = useReceivedRequests(database, groupId);
  const open = useRef(true);
  const openingMenu = useRef(false);
  useEffect(() => {
    open.current = true;
    if (refreshOnOpen) void refreshReceivedRequests(database, groupId);
    return () => {
      open.current = false;
    };
  }, [database, groupId, refreshOnOpen]);

  async function answer(
    request: ReceivedJoinRequest,
    action: 'approve' | 'reject',
    addBack?: string,
    /** The chosen member's name as the menu showed it (SHARING-326.1). */
    memberName?: string,
  ) {
    // The menu or the question can have been open already when Members was locked.
    if (busyRef.current) return;
    const result = await answerJoinRequest(
      database,
      groupId,
      request,
      action,
      addBack,
    );
    // Once the opening screen is closed the answer stands, and nothing is said.
    if (!result || !open.current) return;
    let message: string;
    switch (result.outcome) {
      case 'approved':
      case 'rejected':
        return;
      case 'no-answer':
        message = currentMessage('common.offline');
        break;
      case 'answered':
        message = currentMessage('join.answered');
        break;
      case 'members-full':
        message = currentMessage('join.limit', {
          count: MAX_SHARED_GROUP_MEMBERS,
        });
        break;
      // Only a takeover waits, and its menu named the member it takes over.
      case 'waiting-for-snapshot':
        message = currentMessage('join.catchingUp', { name: memberName! });
        break;
      case 'cannot-approve': {
        const decision = await joinRequestDecision(
          database,
          groupId,
          request,
        ).catch(() => undefined);
        message =
          decision?.reason === result.reason
            ? cannotApproveText(decision)
            : currentMessage(WENT_WRONG);
        break;
      }
      default:
        message = currentMessage(WENT_WRONG);
    }
    if (open.current)
      Alert.alert(
        action === 'approve'
          ? currentMessage('join.approveError')
          : currentMessage('join.declineError'),
        message,
        [{ text: currentMessage('common.ok') }],
      );
  }

  /**
   * Approves, after asking first when the request is for a new member whose name a
   * former member has: someone who left can only ask as a new member, and a member says
   * whether it is the same person (SHARING-288.1).
   */
  function approve(request: ReceivedJoinRequest, memberName?: string) {
    // As in answer(), and before the question: Add Back there could come after the lock.
    if (busyRef.current) return;
    const former =
      request.memberId === null
        ? formerMembers.find(
            ({ name }) => memberNameKey(name) === memberNameKey(request.name),
          )
        : undefined;
    if (!former) return void answer(request, 'approve', undefined, memberName);
    Alert.alert(
      currentMessage('join.addBackTitle', { name: former.name }),
      currentMessage('join.addBackWarning', { name: former.name }),
      [
        { text: currentMessage('common.cancel'), style: 'cancel' },
        {
          text: currentMessage('join.addBack'),
          onPress: () => void answer(request, 'approve', former.id),
        },
      ],
      { cancelable: true },
    );
  }

  async function openMenu(request: ReceivedJoinRequest) {
    if (busyRef.current || openingMenu.current) return;
    openingMenu.current = true;
    const decision = await joinRequestDecision(
      database,
      groupId,
      request,
    ).catch(() => undefined);
    openingMenu.current = false;
    // Members was closed or locked during the read (GROUPS-133.2).
    if (!open.current || busyRef.current) return;
    const blocked = !decision || !!decision.reason;
    const name = decision?.member?.name;
    showActionMenu({
      title: request.name,
      message: blocked
        ? cannotApproveText(decision ?? {})
        : request.takeover
          ? currentMessage('join.takeover', {
              requester: request.name,
              name: name!,
            })
          : currentMessage('join.privileges'),
      actions: [
        ...(blocked
          ? []
          : [
              {
                label: currentMessage('join.approve'),
                onPress: () => approve(request, name),
              },
            ]),
        {
          label: currentMessage('join.decline'),
          destructive: true,
          onPress: () => void answer(request, 'reject'),
        },
      ],
    });
  }

  if (requests.length === 0) return null;
  return (
    <>
      <Text style={[styles.header, { color: colors.textMuted }]}>
        {t('join.requests')}
      </Text>
      <GroupedSection style={styles.section}>
        {requests.map((request) => {
          const member = members.find(({ id }) => id === request.memberId);
          const line =
            processing?.deviceId === request.deviceId
              ? processing.action === 'approve'
                ? t('join.approving')
                : t('join.declining')
              : request.memberId === null
                ? t('join.wantsNew')
                : member
                  ? request.takeover
                    ? t('join.wantsTakeover', { name: member.name })
                    : t('join.wantsJoin', { name: member.name })
                  : t('join.wantsFormer');
          return (
            <Pressable
              key={request.deviceId}
              accessibilityRole="button"
              accessibilityLabel={
                request.name + t('common.speechSeparator') + line
              }
              accessibilityState={{ disabled: busy }}
              disabled={busy}
              // One request at a time: no row answers while one is being answered.
              onPress={() => {
                if (!processing) void openMenu(request);
              }}
              style={({ pressed }) => [
                styles.row,
                pressed && { backgroundColor: colors.pressedSurface },
              ]}
            >
              <View style={styles.lines}>
                <Text style={[styles.name, { color: colors.text }]}>
                  {request.name}
                </Text>
                <Text style={[styles.line, { color: colors.textMuted }]}>
                  {line}
                </Text>
              </View>
              <Text accessible={false} style={{ color: colors.textMuted }}>
                ›
              </Text>
            </Pressable>
          );
        })}
      </GroupedSection>
    </>
  );
}

const styles = StyleSheet.create({
  header: {
    fontSize: fontSizes.footnote,
    textTransform: 'uppercase',
    marginHorizontal: 16,
    marginBottom: 8,
  },
  section: { marginBottom: 20 },
  row: {
    minHeight: 54,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
  },
  lines: { flex: 1, gap: 2 },
  name: { fontSize: fontSizes.body },
  line: { fontSize: fontSizes.rowDetail },
});
