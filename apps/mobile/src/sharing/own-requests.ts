import type { Database, SqlExecutor } from '../storage';
import { localDataReplacements } from '../sync/replacements';
import type { JoinResult } from './join-decisions';
import type { CancelResult, JoinRequest, SendResult } from './join-requests';

// What this phone holds of its own requests to join, by the code of their invite: the row
// in the local data, and in memory what is under way about each.

/** What a join request's key is derived for, and what its associated data starts with (SHARING-135.2). */
export const REQUEST_PURPOSE = 'shared-expense/invite/request/v1';

export type StoredJoinRequest = Omit<JoinRequest, 'takeover'> & {
  takeover: number | null;
};

export function fromStored({
  takeover,
  ...request
}: StoredJoinRequest): JoinRequest {
  return { ...request, ...(takeover === 1 && { takeover: true }) };
}

export async function requestByCode(
  db: SqlExecutor,
  code: string,
): Promise<JoinRequest | undefined> {
  const [request] = await db.all<StoredJoinRequest>(
    'SELECT * FROM join_requests WHERE code = ?',
    [code],
  );
  return request && fromStored(request);
}

/**
 * What is under way about a request, whoever started it: each is there until it has a
 * result. The object also stands for the request itself: the data can be replaced, by an
 * import or a move, and the user ask again under the same invite, and that request has
 * another one (SHARING-521.1).
 */
export interface RequestState {
  /** How many times the data had been replaced when the phone began with the request. */
  readonly replacements: number;
  sending?: Promise<SendResult>;
  cancelling?: Promise<CancelResult>;
  /** The question about it, and joining when it is approved. */
  asking?: Promise<JoinResult>;
  /** The group the API has said that it is approved for. */
  groupId?: string;
}

const states = new WeakMap<Database, Map<string, RequestState>>();

/** From now on `state` is that of the request under `code`. */
export function setState(
  database: Database,
  code: string,
  state: RequestState = { replacements: localDataReplacements(database) },
): RequestState {
  if (!states.has(database)) states.set(database, new Map());
  states.get(database)!.set(code, state);
  return state;
}

/** The state of the last request the user made under `code`. */
export const stateOf = (database: Database, code: string): RequestState =>
  states.get(database)?.get(code) ?? setState(database, code);
