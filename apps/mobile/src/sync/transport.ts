import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';
import { utf8Text } from '@shared-expense/domain';
import type { UploadedEvent } from '@shared-expense/domain/api';
import { encrypt } from '@shared-expense/domain/crypto';
import { getRandomValues } from 'expo-crypto';
import { GROUP_KEY_HEX, readGroupKeyEntry } from '../sharing/group-key';

/** How long a request of a sync may take to be answered in full (SYNC-97.1). */
export const GIVE_UP_AFTER_MS = 60_000;

/**
 * The group key of one key epoch (SYNC-66.1), including for a snapshot. A caller
 * that distinguishes a failed secure-store read from an absent key can throw from
 * `onReadError` (SYNC-95.1).
 */
export async function readGroupKey(
  groupId: string,
  epoch: number,
  onReadError: (cause: unknown) => null = () => null,
): Promise<Uint8Array | undefined> {
  const value = await readGroupKeyEntry(groupId, epoch).catch(onReadError);
  return value !== null && GROUP_KEY_HEX.test(value)
    ? hexToBytes(value)
    : undefined;
}

/** The JSON value in a UTF-8 body, or null if it cannot be decoded. */
export function jsonIn(bytes: Uint8Array): unknown {
  try {
    return JSON.parse(utf8Text(bytes));
  } catch {
    return null;
  }
}

/** What an event is encrypted with besides its key: five lines of ASCII (SYNC-67.1). */
export const associatedData = (
  groupId: string,
  eventId: string,
  deviceId: string,
  epoch: number,
) =>
  utf8ToBytes(
    ['shared-expense/event/v1', groupId, eventId, deviceId, String(epoch)].join(
      '\n',
    ),
  );

/**
 * An event's plaintext (SYNC-67.1): its stored content written as JSON. The phone writes
 * the content so, and this gives the same text again; an import can bring content with
 * other spacing or a key written twice, which goes up once, with the last value written
 * (BACKUP-60.1), as every read of it takes.
 *
 * Content that is no JSON, which only an import before BACKUP-58.1 can have brought, goes
 * up as it is stored, so the events of its batch still go up: the phones that receive it
 * refuse it.
 */
export function eventPlaintext(content: string): Uint8Array {
  try {
    return utf8ToBytes(JSON.stringify(JSON.parse(content)));
  } catch {
    return utf8ToBytes(content);
  }
}

/** `events` as an upload carries them, each encrypted under `key` with a nonce of its own (SYNC-67.1). */
export function encryptEvents(
  groupId: string,
  deviceId: string,
  epoch: number,
  key: Uint8Array,
  events: readonly { id: string; content: string }[],
): UploadedEvent[] {
  return events.map(({ id, content }) => ({
    id,
    content: bytesToHex(
      encrypt({
        key,
        nonce: getRandomValues(new Uint8Array(24)),
        plaintext: eventPlaintext(content),
        associatedData: associatedData(groupId, id, deviceId, epoch),
      }),
    ),
  }));
}
