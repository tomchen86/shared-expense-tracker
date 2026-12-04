import {
  groupSocketPath,
  inviteSocketPath,
  readRoomNotice,
  roomNoticeText,
} from '../../src/api';

// What a phone and the API share about a group's room (ADR-0050; docs/specs/sync/spec.md,
// SYNC-365.1): the two paths a phone connects on, and the two notices the room sends. The
// phone and the API write and read them with these functions.

const BRISBANE = '9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8';
const CODE_A = '3q2-7wEjRWeJq83vEjRWeA';

const LEDGER = '{"type":"ledger"}';
const REQUESTS = '{"type":"requests"}';

test("[SYNC-365.1] a member device connects on the group's path with /socket after it", () => {
  expect(groupSocketPath(BRISBANE)).toBe(
    '/groups/9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8/socket',
  );
});

test("[SYNC-365.1] a device with a request connects on the invite's path with /socket after it", () => {
  expect(inviteSocketPath(CODE_A)).toBe(
    '/invites/3q2-7wEjRWeJq83vEjRWeA/socket',
  );
});

test('[SYNC-365.1] writes the two notices as an object with a type and nothing else', () => {
  expect(roomNoticeText('ledger')).toBe(LEDGER);
  expect(roomNoticeText('requests')).toBe(REQUESTS);
});

test.each<[string, string]>([
  ['ledger', LEDGER],
  ['requests', REQUESTS],
  // A phone reads what any writer of JSON sends.
  ['ledger', '{ "type" : "ledger" }'],
])('[SYNC-365.1] reads the %s notice from %s', (notice, text) => {
  expect(readRoomNotice(text)).toBe(notice);
});

test.each<[string, string]>([
  ['text that is no JSON', 'not json'],
  ['the answer to a ping', 'pong'],
  ['an array', '["ledger"]'],
  ['a string', '"ledger"'],
  // JSON, and no object: there is nothing to look for a type in.
  ['null', 'null'],
  ['a number', '1'],
  ['an object with no type', '{}'],
  ['a type that is neither', '{"type":"events"}'],
  ['a type in capitals', '{"type":"Ledger"}'],
  ['a type that is no text', '{"type":1}'],
  ['a notice with another field', '{"type":"ledger","groupId":"x"}'],
  ['a notice with content', '{"type":"requests","count":2}'],
  ['nothing', ''],
])('[SYNC-365.1] reads no notice from %s', (_, text) => {
  // The text beside it, with nothing wrong, is one.
  expect(readRoomNotice(LEDGER)).toBe('ledger');
  expect(readRoomNotice(text)).toBeUndefined();
});
