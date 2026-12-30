import type { Provider } from '@shared-expense/domain/api';
import * as SecureStore from 'expo-secure-store';
import { SEED_OPTIONS, storedDeviceId } from '../sharing/device-identity';
import type { SqlExecutor } from '../storage';

/** What the phone keeps of a sign-in (ACCOUNTS-40.1, ADR-0102). */
export interface NotedSignIn {
  provider: Provider;
  /** The ID that the provider has for the person. */
  subject: string;
  /** When the provider issued the token: milliseconds since the Unix epoch. */
  signedInAtMs: number;
  /** Whether the phone has learned that the API took it. Until then the phone is signed out. */
  taken: boolean;
}

// Beside the seed and kept as it is, so that it stays on this phone; and under the device ID that
// signed in, so that no other one looks signed in, wherever the local data comes from.
const entry = (deviceId: string) => `signed-in.${deviceId}`;

/** Rejects when the secure store cannot be read, which does not mean that nothing is noted. */
export async function readNote(deviceId: string): Promise<NotedSignIn | null> {
  const note = await SecureStore.getItemAsync(entry(deviceId), SEED_OPTIONS);
  return note === null ? null : (JSON.parse(note) as NotedSignIn);
}

/** What is noted for the device ID that the phone has now, with that ID. */
export async function readCurrentNote(database: SqlExecutor) {
  const deviceId = await storedDeviceId(database);
  if (deviceId === null) return null;
  const note = await readNote(deviceId);
  return note && { ...note, deviceId };
}

export const saveNote = (deviceId: string, note: NotedSignIn) =>
  SecureStore.setItemAsync(entry(deviceId), JSON.stringify(note), SEED_OPTIONS);

export const deleteNote = (deviceId: string) =>
  SecureStore.deleteItemAsync(entry(deviceId), SEED_OPTIONS);
