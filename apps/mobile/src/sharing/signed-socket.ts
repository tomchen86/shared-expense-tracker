import type { Database } from '../storage';
import { inDeviceTurn, signatureHeaders } from './api-request';
import { ensureDevice } from './device-identity';

/** `WebSocket` as React Native has it: a third argument carries the upgrade's headers. */
type PhoneWebSocket = new (
  url: string,
  protocols: string[] | undefined,
  options: { headers: Record<string, string> },
) => WebSocket;

/**
 * Opens a WebSocket connection to `path`, whose upgrade is a request signed as any other
 * is, with no body (SHARING-25.1), by the device identity this phone has. Resolves with
 * the open connection, which gives a binary message as an `ArrayBuffer`, or with nothing
 * when it did not open within `giveUpAfterMs`: a phone is not told why (ADR-0050).
 */
export async function openSignedSocket(
  database: Database,
  {
    apiUrl,
    path,
    giveUpAfterMs,
  }: { apiUrl: string; path: string; giveUpAfterMs: number },
): Promise<WebSocket | undefined> {
  const device = await inDeviceTurn(() => ensureDevice(database));
  if (device === 'lost') return undefined;
  const headers = await signatureHeaders(
    database,
    device,
    'GET',
    path,
    new Uint8Array(0),
  );
  return new Promise((resolve) => {
    let socket: WebSocket;
    try {
      socket = new (WebSocket as unknown as PhoneWebSocket)(
        `${apiUrl.replace(/^http/, 'ws')}${path}`,
        undefined,
        { headers },
      );
    } catch {
      return resolve(undefined);
    }
    socket.binaryType = 'arraybuffer';
    const settle = (opened: boolean) => {
      clearTimeout(timer);
      socket.onopen = socket.onerror = socket.onclose = null;
      if (!opened) socket.close();
      resolve(opened ? socket : undefined);
    };
    const timer = setTimeout(() => settle(false), giveUpAfterMs);
    socket.onopen = () => settle(true);
    socket.onerror = socket.onclose = () => settle(false);
  });
}
