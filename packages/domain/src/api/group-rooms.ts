// What a phone and the API share about a group's room (ADR-0050): the two paths a phone
// connects on, and the notices the room sends (SYNC-365.1). Issue 277 builds these: until
// then each is a stub, so that the tests that call them build and fail.

/** What a notice says has changed: what a sync of the group brings, or its join requests. */
export type RoomNotice = 'ledger' | 'requests';

const notBuilt = (): never => {
  throw new Error('Not implemented: issue 277');
};

/** The path a member device connects to the group's room on. */
export function groupSocketPath(groupId: string): string {
  void groupId;
  return notBuilt();
}

/** The path a device that has a request under the invite connects to its group's room on. */
export function inviteSocketPath(code: string): string {
  void code;
  return notBuilt();
}

/** The text message that is the notice of this kind. */
export function roomNoticeText(notice: RoomNotice): string {
  void notice;
  return notBuilt();
}

/** The notice `text` is, or undefined when it is neither. */
export function readRoomNotice(text: string): RoomNotice | undefined {
  void text;
  return notBuilt();
}
