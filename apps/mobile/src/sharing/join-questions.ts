import type { Database } from '../storage';
import { askJoinResult, type JoinResult } from './join-decisions';

// The questions this phone has on their way about its own requests (SHARING-210.1), one
// at a time for a request, whoever asked: Join Group, the opening of the app, or the
// doorbell (SHARING-393.1). Join Group asks with what it shows; it says so here while it
// is there, so that a question the doorbell asks shows on it too.

const onTheirWay = new WeakMap<Database, Map<string, Promise<JoinResult>>>();

/** The questions on their way, by the request's code. */
export function questionsOf(database: Database) {
  let questions = onTheirWay.get(database);
  if (!questions) {
    questions = new Map();
    onTheirWay.set(database, questions);
  }
  return questions;
}

type Asker = (code: string) => Promise<unknown>;
const askers = new WeakMap<Database, Asker>();

/** From now on `asker` asks this database's questions. Returns the function that ends it. */
export function askWith(database: Database, asker: Asker) {
  askers.set(database, asker);
  return () => {
    if (askers.get(database) === asker) askers.delete(database);
  };
}

/** Asks once with nothing on a screen to show: a question on its way is the one waited for. */
function askQuietly(database: Database, code: string) {
  const questions = questionsOf(database);
  let job = questions.get(code);
  if (!job) {
    job = askJoinResult(database, code).finally(() => {
      questions.delete(code);
    });
    questions.set(code, job);
  }
  return job;
}

/**
 * Asks about the request under `code` once more, after the question that is on its way,
 * if one is: what made the phone ask happened after that one was sent (SHARING-393.1).
 */
export async function askAgain(database: Database, code: string) {
  await questionsOf(database)
    .get(code)
    ?.catch(() => undefined);
  const asker = askers.get(database);
  await (asker ? asker(code) : askQuietly(database, code));
}
