// The way back from Shortcuts after "2. Run It Once" (SHELL-125.1). Any website or app can open
// these links, so one counts only while a run waits, and says nothing but how that run ended
// (SHELL-128.1).

const BACK = 'shared-expense-tracker://recording-run/';

/** What the run has behind its name, for Shortcuts to open the app again however it ends. */
export const WAYS_BACK = ['success', 'cancel', 'error']
  .map((end) => `&x-${end}=${encodeURIComponent(BACK + end)}`)
  .join('');

let waiting: ((endedWell: boolean) => void) | undefined;

/** Hands the first of the links that opens the app from now on to `onEnd`, and none after it. */
export function waitForRun(onEnd: (endedWell: boolean) => void) {
  waiting = onEnd;
}

export function stopWaiting() {
  waiting = undefined;
}

/** Whether `link` is one of these links, which open no screen. */
export function receiveRunLink(link: string): boolean {
  if (!link.startsWith(BACK)) return false;
  const onEnd = waiting;
  stopWaiting();
  // Shortcuts puts more behind it.
  onEnd?.(link.startsWith(`${BACK}success`));
  return true;
}
