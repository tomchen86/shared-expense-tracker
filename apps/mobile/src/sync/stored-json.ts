/**
 * What a stored JSON text holds at `path`, key by key: a record of sync_records, a result of
 * sync_received, an own money change, or an unsent or refused event (sync_outbox,
 * sync_refusals), read as the backup import judges it, as the phone sends an event, and as
 * the rest of the phone reads one, with `JSON.parse`. Where a key is written twice, that takes the
 * last one and SQLite's JSON functions the first, so no statement reads into such a text:
 * it selects the text, and the code reads it here.
 *
 * Undefined where the text holds nothing there, where there is no text, and for a text that
 * is no JSON to `JSON.parse`, which only an import can bring: that one holds no unit. A JSON
 * null is null, as it is stored.
 */
export function storedJson(text: unknown, ...path: unknown[]): unknown {
  if (typeof text !== 'string') return undefined;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  for (const key of path) {
    if (
      typeof key !== 'string' ||
      typeof value !== 'object' ||
      value === null ||
      Array.isArray(value) ||
      !Object.hasOwn(value, key)
    )
      return undefined;
    value = (value as Record<string, unknown>)[key];
  }
  return value;
}
