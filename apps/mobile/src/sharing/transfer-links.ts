// A transfer link can arrive before the local data is open. Until the app can act on it,
// only the latest one is kept (SHARING-346.1), as with invite links.
let pending: string | undefined;
let present: ((code: string) => void) | undefined;

/** Hands the app the code of a transfer link, in its standard form. */
export function receiveTransferLink(code: string) {
  if (present) present(code);
  else pending = code;
}

export function onTransferLink(open: (code: string) => void) {
  present = open;
  if (pending !== undefined) {
    const code = pending;
    pending = undefined;
    open(code);
  }
  return () => {
    if (present === open) present = undefined;
  };
}
