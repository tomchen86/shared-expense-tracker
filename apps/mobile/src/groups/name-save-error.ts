import { message as currentMessage } from '../ui/i18n/provider';
import { SyncEventTooLargeError } from '../sync/records';

export function nameSaveErrorMessage(error: unknown, kind: 'group' | 'member') {
  if (error instanceof SyncEventTooLargeError)
    return currentMessage('groups.nameTooLong');
  return kind === 'group'
    ? currentMessage('groups.saveFailed')
    : currentMessage('groups.memberSaveFailed');
}
