import { isGroupId, isInviteCode } from '@shared-expense/domain/api';
import {
  router,
  useLocalSearchParams,
  useNavigationContainerRef,
} from 'expo-router';
import { useIsFocused } from 'expo-router/react-navigation';
import { useEffect } from 'react';
import type { Group } from '../groups';
import type { Database } from '../storage';
import type { InviteCredentials } from './invite-card';
import type { JoinRequest } from './join-requests';
import { requestByCode } from './own-requests';
import { onPushTap } from './push';
import { refreshReceivedRequests } from './received-requests';

// A route parameter identifies one visit, not a standing instruction for a
// group. Only a tap in this app can issue it. A normal link cannot open a sheet.
let nextTap = 0;
const pending = new WeakMap<Database, { id: string; tap: string }>();

/** Let the focused group finish its read before Members takes focus away. */
export function useMembersFromPush(
  db: Database,
  group: Group | null | undefined,
) {
  const { membersTap, id } = useLocalSearchParams<{
    membersTap?: string;
    id: string;
  }>();
  const focused = useIsFocused();
  useEffect(() => {
    const visit = pending.get(db);
    if (!visit || visit.tap !== membersTap || visit.id !== id) return;
    if (focused && group === undefined) return;
    pending.delete(db);
    if (focused && group?.id === id && group.shared && !group.archived) {
      router.navigate({ pathname: '/groups/members', params: { id } });
    }
  }, [db, focused, group, id, membersTap]);
}

// Each Members that cannot be closed now, and the taps that wait for it (SHARING-467.4).
const held = new Set<object>();
const waiting = new Set<() => void>();

/** While `holding`, this Members cannot be closed, and a tap that would close it waits. */
export function useHoldPushTaps(holding: boolean) {
  useEffect(() => {
    if (!holding) return;
    const members = {};
    held.add(members);
    return () => {
      held.delete(members);
      waiting.forEach((goOn) => goOn());
      waiting.clear();
    };
  }, [holding]);
}

interface NavigatorState {
  key: string;
  /** Not there until the navigator has handled an action. */
  type?: string;
  index: number;
  routes: {
    key: string;
    name: string;
    params?: { id?: string };
    state?: unknown;
  }[];
}

/**
 * Closes every Members that may close, whichever group's it is and whichever tab it is on
 * (SHARING-511.1). The one of the group `shown` on the Groups tab stays, and the result
 * says whether it is there (SHARING-510.1).
 */
function closeMembers(
  navigation: {
    getRootState: () => unknown;
    dispatch: (action: {
      type: string;
      payload: { count: number };
      target: string;
      source: string;
    }) => void;
  },
  shown?: string,
) {
  let stays = false;
  const closeIn = ({ key, type, index, routes }: NavigatorState) => {
    const top = routes[index];
    // Under another screen of its stack, or under a form over the tabs, Members stays with
    // what was typed: iOS cannot take a sheet from under another one.
    for (const { state } of type === 'stack' ? [top] : routes)
      if (state) closeIn(state as NavigatorState);
    if (!/(^|\/)members$/.test(top.name)) return;
    // The other tabs' Members have a longer route name.
    if (top.name === 'members' && top.params?.id === shown) {
      stays = true;
      return;
    }
    // It names Members: one that is closing already must not take the screen under it along.
    navigation.dispatch({
      type: 'POP',
      payload: { count: 1 },
      target: key,
      source: top.key,
    });
  };
  const root = navigation.getRootState();
  if (root) closeIn(root as NavigatorState);
  return stays;
}

/** Opens a group's screen as its link does (SHARING-130.2). */
export function navigateToGroup(group: { id: string; archived: number }) {
  router.navigate(
    group.archived
      ? `/settings/archived-groups/${group.id}`
      : `/groups/${group.id}`,
  );
}

/** Subscribe after the database opens, before the opening asks about pending requests. */
export function usePushTaps(
  db: Database,
  open: (link: InviteCredentials, request: JoinRequest) => Promise<void>,
  close: () => void,
) {
  const navigation = useNavigationContainerRef();

  useEffect(() => {
    let current: string | undefined;
    async function tapped(data: unknown) {
      const tap = String(++nextTap);
      current = tap;
      pending.delete(db);
      if (!data || typeof data !== 'object' || !('kind' in data)) return;
      if (
        data.kind === 'join-request' &&
        'groupId' in data &&
        isGroupId(data.groupId)
      ) {
        const [group] = await db.all(
          `SELECT 1 FROM groups g JOIN sync_groups s ON s.groupId = g.id
           WHERE g.id = ? AND g.archived = 0 AND s.readOnly IS NULL`,
          [data.groupId],
        );
        if (tap === current && group) {
          close();
          const id = data.groupId;
          if (closeMembers(navigation, id)) {
            router.navigate({ pathname: '/groups/members', params: { id } });
            // It lists the requests by itself only when it opens.
            void refreshReceivedRequests(db, id);
            return;
          }
          pending.set(db, { id, tap });
          router.navigate({
            pathname: '/groups/[id]',
            params: { id, membersTap: tap },
          });
        }
      } else if (
        (data.kind === 'new-expense' || data.kind === 'new-repayment') &&
        'groupId' in data &&
        isGroupId(data.groupId)
      ) {
        let group: { id: string; archived: number } | undefined;
        do {
          if (held.size > 0)
            await new Promise<void>((goOn) => waiting.add(goOn));
          // After the wait, for the group as it is by then: one the user left is a copy.
          [group] = await db.all<{ id: string; archived: number }>(
            `SELECT g.id, g.archived FROM groups g JOIN sync_groups s ON s.groupId = g.id
             WHERE g.id = ? AND s.readOnly IS NULL`,
            [data.groupId],
          );
        } while (held.size > 0);
        if (tap === current && group) {
          close();
          // Else a second screen of the group would open over it (SHARING-467.4).
          closeMembers(navigation);
          navigateToGroup(group);
        }
      } else if (
        (data.kind === 'join-approved' || data.kind === 'join-declined') &&
        'code' in data &&
        isInviteCode(data.code)
      ) {
        const request = await requestByCode(db, data.code);
        if (tap === current && request) {
          await open({ code: request.code, secret: request.secret }, request);
        }
      }
    }
    const remove = onPushTap(
      (data) => void tapped(data).catch(() => undefined),
    );
    return () => {
      current = undefined;
      pending.delete(db);
      remove();
    };
  }, [db, open, close, navigation]);
}
