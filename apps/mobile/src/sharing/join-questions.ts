import type { Database } from '../storage';
import { askJoinResult, type JoinResult } from './join-decisions';

// The questions this phone has on their way about its own requests (SHARING-210.1), one
// at a time for a request, whoever asked: Join Group, the opening of the app, or the
// doorbell (SHARING-393.2). Join Group asks with what it shows; it says so here while it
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
    askers.delete(database);
  };
}

/** Asks once with nothing on a screen to show it. */
function askQuietly(database: Database, code: string) {
  const questions = questionsOf(database);
  const job = askJoinResult(database, code).finally(() => {
    questions.delete(code);
  });
  questions.set(code, job);
  return job;
}

/**
 * Asks about the request under `code` once more, after the questions that are on their
 * way, if any are: what made the phone ask happened after those were sent (SHARING-393.2).
 */
export async function askAgain(database: Database, code: string) {
  const questions = questionsOf(database);
  for (let job = questions.get(code); job; job = questions.get(code))
    await job.catch(() => undefined);
  await (askers.get(database) ?? ((each) => askQuietly(database, each)))(code);
}
