import { isGroupId, isInviteCode } from '@shared-expense/domain/api';
import { router, useNavigationContainerRef } from 'expo-router';
import { useEffect } from 'react';
import type { Database } from '../storage';
import type { InviteCredentials } from './invite-card';
import { requestByCode, type JoinRequest } from './join-requests';
import { onPushTap } from './push';

/** Subscribe after the database opens, before the opening asks about pending requests. */
export function usePushTaps(
  db: Database,
  open: (link: InviteCredentials, request: JoinRequest) => Promise<void>,
  close: () => void,
) {
  const navigation = useNavigationContainerRef();

  useEffect(() => {
    let active = true;
    let stopWaiting: (() => void) | undefined;

    // Open the sheet once the Groups stack shows its group underneath,
    // including when the tap launched the app on another tab.
    function showMembers(id: string) {
      stopWaiting?.();
      const showing = (name: string) => {
        const route = navigation.getCurrentRoute() as
          { name: string; params?: { id?: string } } | undefined;
        return route?.name === name && route.params?.id === id;
      };
      if (showing('members')) return;
      const show = () =>
        router.navigate({ pathname: '/groups/members', params: { id } });
      if (showing('[id]')) return show();
      stopWaiting = navigation.addListener('state', () => {
        if (!showing('[id]')) return;
        stopWaiting?.();
        show();
      });
      router.navigate(`/groups/${id}`);
    }

    async function tapped(data: unknown) {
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
        if (active && group) {
          close();
          showMembers(data.groupId);
        }
      } else if (
        (data.kind === 'join-approved' || data.kind === 'join-declined') &&
        'code' in data &&
        isInviteCode(data.code)
      ) {
        const request = await requestByCode(db, data.code);
        if (active && request) {
          stopWaiting?.();
          await open({ code: request.code, secret: request.secret }, request);
        }
      }
    }
    const remove = onPushTap(
      (data) => void tapped(data).catch(() => undefined),
    );
    return () => {
      active = false;
      stopWaiting?.();
      remove();
    };
  }, [db, open, close, navigation]);
}
