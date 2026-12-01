import { readTransferLink } from '@shared-expense/domain/crypto';
import { receiveInviteLink } from '../src/sharing/invite-links';
import { receiveTransferLink } from '../src/sharing/transfer-links';

// The app's scheme (app.json). Expo Router decodes a deep link's query once more
// than the link encodes it (#65), but takes a path as it is.
const SCHEME = 'shared-expense-tracker://';

function isInviteLink(path: string) {
  if (path.startsWith(`${SCHEME}i/`)) return true;
  try {
    const url = new URL(path);
    return url.protocol === 'https:' && url.pathname.startsWith('/i/');
  } catch {
    // Expo Router also passes paths relative to the app root.
    return false;
  }
}

function isTransferPath(path: string) {
  if (/^shared-expense-tracker:\/\/t(#|$)/.test(path)) return true;
  try {
    const url = new URL(path);
    return url.protocol === 'https:' && url.pathname === '/t';
  } catch {
    return false;
  }
}

/** Keeps the original invite for its sheet, a transfer code for its screen, and routes other links as usual. */
export function redirectSystemPath({
  path,
  initial,
}: {
  path: string;
  initial: boolean;
}) {
  if (isInviteLink(path)) {
    receiveInviteLink(path);
    // Start on Expenses, or keep the screen already underneath the sheet.
    return initial ? '/' : null;
  }
  // The code is read from the link as it came: routing drops what follows `#`.
  const code = readTransferLink(path);
  if (code !== undefined) receiveTransferLink(code);
  // A transfer link's path has no screen: one with no code opens nothing (SHARING-346.1).
  if (code !== undefined || isTransferPath(path)) return initial ? '/' : null;
  if (!path.startsWith(SCHEME)) return path;
  const route = path.slice(SCHEME.length).replace(/^\/+/, '');
  // An E2E flow's seed (ADR-0018) is read when the app starts, not routed.
  return route.startsWith('?seed=') ? '/' : `/${route}`;
}
