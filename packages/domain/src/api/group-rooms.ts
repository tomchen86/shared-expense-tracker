// What a phone and the API share about a group's room (ADR-0050, ADR-0052): the two paths
// a phone connects on, and the notices the room sends (SYNC-365.1).

/** What a notice says has changed: what a sync of the group brings, or its join requests. */
export type RoomNotice = 'ledger' | 'requests';

/** The text a phone sends on a connection, and the room's answer to it (SYNC-364.1). */
export const ROOM_PING = 'ping';
export const ROOM_PONG = 'pong';

/** The path a member device connects to the group's room on. */
export function groupSocketPath(groupId: string): string {
  return `/groups/${groupId}/socket`;
}

/** The path a device that has a request under the invite connects to its group's room on. */
export function inviteSocketPath(code: string): string {
  return `/invites/${code}/socket`;
}

/** The text message that is the notice of this kind. */
export function roomNoticeText(notice: RoomNotice): string {
  return JSON.stringify({ type: notice });
}

/** The notice `text` is, or undefined when it is neither. */
export function readRoomNotice(text: string): RoomNotice | undefined {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }
  const keys = Object.keys(value);
  if (keys.length !== 1 || keys[0] !== 'type') return undefined;
  const type = (value as { type: unknown }).type;
  return type === 'ledger' || type === 'requests' ? type : undefined;
}
