import { spawn } from 'node:child_process';
import path from 'node:path';

const API_ROOT = path.resolve(__dirname, '../..');
const STARTUP_TIMEOUT_MS = 90_000;

/**
 * `wrangler dev` for the API as it is deployed (ADR-0064): the Worker the phones reach,
 * whose address Wrangler prints, and the Worker next to the database behind it.
 */
export const WRANGLER_DEV_API = [
  'dev',
  ...['--config', 'wrangler.jsonc'],
  ...['--config', 'wrangler.database.jsonc'],
];

export interface RunningCommand {
  url: string;
  stop(): Promise<void>;
}

/**
 * Starts a command from apps/api's node_modules in a process group of its own, for the
 * caller to read, signal, and wait for.
 */
export function startCommand(
  name: string,
  args: string[],
  env: NodeJS.ProcessEnv,
) {
  return spawn(path.join(API_ROOT, 'node_modules/.bin', name), args, {
    cwd: API_ROOT,
    env: { ...process.env, NO_COLOR: '1', ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
    // Its own process group, to stop what it starts as well (tsx's Node, Wrangler's workerd).
    detached: true,
  });
}

/**
 * Starts a command from apps/api's node_modules and waits for it to print its URL. Until
 * then only `interrupted` stops it: the terminal's Ctrl-C does not reach its process group.
 */
export function startServerCommand(
  name: string,
  args: string[],
  env: NodeJS.ProcessEnv,
  interrupted?: AbortSignal,
): Promise<RunningCommand> {
  const child = startCommand(name, args, env);
  const exited = new Promise<void>((resolve) =>
    child.once('exit', () => resolve()),
  );
  const stop = async () => {
    if (child.exitCode === null && child.signalCode === null) {
      process.kill(-child.pid!, 'SIGTERM');
    }
    await exited;
  };
  return new Promise((resolve, reject) => {
    let output = '';
    const fail = (reason: string) => {
      clearTimeout(timer);
      reject(new Error(`${name} ${reason}:\n${output}`));
    };
    const timer = setTimeout(() => {
      fail(`printed no URL in ${STARTUP_TIMEOUT_MS} ms`);
      void stop();
    }, STARTUP_TIMEOUT_MS);
    const read = (chunk: Buffer) => {
      output += chunk.toString();
      // "API listening on" from src/node.ts, "Ready on" from Wrangler.
      const url = /(?:listening|Ready) on (http:\S+)/.exec(output)?.[1];
      if (url) {
        clearTimeout(timer);
        interrupted?.removeEventListener('abort', interrupt);
        resolve({ url, stop });
      }
    };
    const interrupt = () => void stop();
    child.stdout.on('data', read);
    child.stderr.on('data', read);
    child.once('exit', (code) =>
      fail(
        interrupted?.aborted ? 'was interrupted' : `exited with code ${code}`,
      ),
    );
    child.once('error', (error) => fail(`did not start: ${error.message}`));
    if (interrupted?.aborted) interrupt();
    else interrupted?.addEventListener('abort', interrupt, { once: true });
  });
}

/** Runs a command from apps/api's node_modules to its end and resolves with its exit code. */
export function runCommand(
  name: string,
  args: string[],
  env: NodeJS.ProcessEnv,
): Promise<number | null> {
  const child = startCommand(name, args, env);
  return new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', resolve);
  });
}
