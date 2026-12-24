import type { Database } from '../storage';
import { askJoinResult } from './join-decisions';
import { stateOf } from './own-requests';

// The questions this phone asks about its own requests (SHARING-210.2) are asked one at a
// time for a request, whoever asks: Join Group, the opening of the app, a move that could
// not cancel one, or the doorbell (SHARING-393.2). Join Group asks with what it shows; it
// says so here while it is there, so that a question another one asks shows on it too.

type Asker = (code: string) => Promise<unknown>;
const askers = new WeakMap<Database, Asker>();

/** From now on `asker` asks this database's questions. Returns the function that ends it. */
export function askWith(database: Database, asker: Asker) {
  askers.set(database, asker);
  return () => {
    askers.delete(database);
  };
}

/**
 * Asks about the request under `code` once more, after the questions that are on their
 * way, if any are: what made the phone ask happened after those were sent (SHARING-393.2).
 */
export async function askAgain(database: Database, code: string) {
  const underWay = () => stateOf(database, code).asking;
  for (let job = underWay(); job; job = underWay())
    await job.catch(() => undefined);
  await (askers.get(database) ?? ((each) => askJoinResult(database, each)))(
    code,
  );
}
