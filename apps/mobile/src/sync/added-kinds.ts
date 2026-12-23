import type { SyncEvent, SyncUnits } from '@shared-expense/domain';
import type { AddedKind } from '@shared-expense/domain/api';
import type { SqlExecutor } from '../storage';
import { storedJson } from './stored-json';

// Which kinds of record the events of an upload add to the group: all the phone tells the
// API of what they hold (ADR-0077, SYNC-520.1). It is decided here and nowhere else.

/** The kinds, in the order an upload names them. */
const KINDS = ['expense', 'repayment'] as const;

const TABLES: Record<AddedKind, string> = {
  expense: 'expenses',
  repayment: 'repayments',
};

/**
 * What a record's first event holds, no unit of it with a base: an expense's (SYNC-22.4),
 * which has the store too when there is one, and a repayment's (SYNC-421.1, SYNC-427.3).
 * No later event the app writes holds all of them.
 */
const FIRST_UNITS: { [K in AddedKind]: readonly (keyof SyncUnits[K])[] } = {
  expense: ['title', 'date', 'note', 'category', 'money', 'trashed'],
  repayment: ['date', 'money', 'trashed'],
};

/** The ID of the record of this kind that an event is the first of, if it is one's. */
function firstOf(kind: AddedKind, content: string): string | undefined {
  // Content the app did not write itself is what an import let in: an event, whole.
  const event = storedJson(content) as SyncEvent | null | undefined;
  if (event?.type !== kind || !('units' in event)) return undefined;
  const units: Partial<Record<string, { base?: unknown }>> = event.units;
  return FIRST_UNITS[kind].every((name) => units[name] && !units[name].base)
    ? event.id
    : undefined;
}

/**
 * `events`, unsent ones of this phone, each with the kind of record it adds, if it adds
 * one as things are now: it is the record's first event, the phone has the record outside
 * the trash, and does not know that the API has the event already. It knows that once the
 * API has confirmed the event, though it goes up again (SYNC-161.1), and once a page has
 * brought the event back (`returned`). That the event was sent says nothing: it may never
 * have arrived.
 */
export async function withAddedKinds<T extends { id: string; content: string }>(
  executor: SqlExecutor,
  events: readonly T[],
): Promise<(T & { adds?: AddedKind })[]> {
  const adds = new Map<string, AddedKind>();
  for (const kind of KINDS) {
    const first = events.flatMap(({ id, content }) => {
      const record = firstOf(kind, content);
      return record === undefined ? [] : [[id, record]];
    });
    if (first.length === 0) continue;
    const adding = await executor.all<{ id: string }>(
      `SELECT o.id FROM json_each(?) first JOIN sync_outbox o ON o.id = first.key
       JOIN ${TABLES[kind]} r ON r.id = first.value AND r.spaceId = o.groupId
       WHERE r.trashOrder IS NULL AND o.returned = 0
         AND NOT EXISTS (SELECT 1 FROM sync_uploaded_events WHERE eventId = o.id)`,
      [JSON.stringify(Object.fromEntries(first))],
    );
    for (const { id } of adding) adds.set(id, kind);
  }
  return events.map((event) => ({ ...event, adds: adds.get(event.id) }));
}

/**
 * What an upload of `events` says it adds: each kind once, always in the same order. The
 * order of the events would tell the API which of them is which (SYNC-520.1).
 */
export const addedBy = (events: readonly { adds?: AddedKind }[]): AddedKind[] =>
  KINDS.filter((kind) => events.some(({ adds }) => adds === kind));
