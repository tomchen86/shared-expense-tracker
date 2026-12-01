import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Alert } from 'react-native';
import { router } from 'expo-router';
import {
  formatTransferCode,
  readTransferCode,
} from '@shared-expense/domain/crypto';
import { counted, exportedWhen, listed } from '../backup/use-backup';
import { useLocalDatabase, useReloadLocalData } from '../shell';
import { useDisplayLocale } from '../ui/use-display-locale';
import {
  createTransferCode,
  finishWaitingTransfer,
  moveWithTransferCode,
  sharedLedgersIn,
  type MoveResult,
  type TransferSummary,
} from './transfer';
import { holdingTransferRefusal, showTransferRefusal } from './transfer-finish';
import { onTransferLink } from './transfer-links';

// What Move to a New Phone keeps while the app runs (SHARING-340.1 to 359.1): the code
// the old phone shows, which is kept in memory only, the text typed on the new phone, and
// whether a transfer is in progress. It lives above the screens, so a transfer goes on
// when the screen is left, and a restart of the app forgets the code.

const UNABLE_TO_CREATE = 'Unable to Create Transfer Code';
const UNABLE_TO_MOVE = 'Unable to Move Data';
const CONNECT = 'Connect to the internet and try again.';

const CREATE_FAILURES = {
  offline: CONNECT,
  unsent:
    "Some changes in your shared groups haven't been sent yet. Try again later.",
  'too-large': 'This phone has more data than a transfer code can move.',
  error: 'Something went wrong. Try again.',
};

const MOVE_FAILURES: Record<
  Exclude<Extract<MoveResult, { outcome: 'failed' }>['reason'], 'in-a-group'>,
  string
> = {
  offline: CONNECT,
  'no-transfer':
    "This transfer code wasn't found. Check the code, or create a new one on your old phone. Your data was not changed.",
  expired:
    'This transfer code has expired. Create a new one on your old phone. Your data was not changed.',
  used: 'This transfer code has already been used. To move again, create a new code on the phone that has your data now. Your data was not changed.',
  stale:
    'Your shared groups changed after this transfer code was created. Create a new one on your old phone. Your data was not changed.',
  'too-many-guesses':
    'Too many codes were tried on this phone. Wait an hour, then try again.',
  unusable:
    "The data from your old phone can't be used. Create a new code on your old phone and try again. Your data was not changed.",
  newer:
    'Your old phone has a newer version of the app. Update the app on this phone, then try again. Your data was not changed.',
  'not-written': 'Your data could not be moved. Your data was not changed.',
};

/** The code the old phone shows, until it expires (SHARING-343.1). */
export interface ShownCode {
  code: string;
  expiresAtMs: number;
}

interface TransferContextValue {
  busy: boolean;
  shown: ShownCode | undefined;
  forgetShown: () => void;
  text: string;
  setText: (text: string) => void;
  create: () => void;
  move: () => void;
  tryAgain: () => void;
}

const TransferContext = createContext<TransferContextValue | null>(null);

export function useTransfer(): TransferContextValue {
  const value = useContext(TransferContext);
  if (!value) throw new Error('Only inside TransferProvider');
  return value;
}

const confirmReplace = (message: string) =>
  new Promise<boolean>((resolve) =>
    Alert.alert('Replace All Data?', message, [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
      { text: 'Replace', style: 'destructive', onPress: () => resolve(true) },
    ]),
  );

export function TransferProvider({ children }: { children: ReactNode }) {
  const database = useLocalDatabase();
  const reloadData = useReloadLocalData();
  const locale = useDisplayLocale();
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState<ShownCode>();
  const [text, setText] = useState('');
  const running = useRef(false);

  /** One transfer at a time, however fast the buttons are pressed (SHARING-358.1). */
  const run = useCallback(async (work: () => Promise<void>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      await work();
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, []);

  const create = useCallback(
    () =>
      void run(async () => {
        const made = await createTransferCode(database);
        if (made.outcome === 'created')
          setShown({ code: made.code, expiresAtMs: made.expiresAtMs });
        else if (made.outcome === 'failed')
          Alert.alert(UNABLE_TO_CREATE, CREATE_FAILURES[made.reason]);
      }),
    [database, run],
  );

  const moveWith = useCallback(
    (code: string) =>
      void run(async () => {
        const describe = ({
          exportedAtMs,
          groups,
          expenses,
        }: TransferSummary) =>
          `The data on your old phone is from ${exportedWhen(exportedAtMs, locale)} and has ${counted(groups, 'group')} and ${counted(expenses, 'expense')}. Moving it here replaces all the data on this phone, and your old phone will lose access to your shared groups. This cannot be undone.`;
        // A refusal to finish is told once the app is back as it loads (SHARING-356.1).
        await holdingTransferRefusal(database, async () => {
          const result = await moveWithTransferCode(
            database,
            code,
            (replace) => database.transaction(replace),
            (summary) => confirmReplace(describe(summary)),
          );
          if (result.outcome === 'cancelled') return;
          if (result.outcome !== 'failed') return reloadData();
          if (result.reason !== 'in-a-group')
            return Alert.alert(UNABLE_TO_MOVE, MOVE_FAILURES[result.reason]);
          const names = (await sharedLedgersIn(database)).map(
            ({ name }) => name,
          );
          Alert.alert(
            'Leave Shared Groups First',
            `This phone is still a member of ${listed(names)}, and moving here would remove ${
              names.length === 1
                ? 'that group from it. Leave the group first'
                : 'those groups from it. Leave them first'
            }, then try again.`,
          );
        });
      }),
    [database, locale, reloadData, run],
  );

  const move = useCallback(() => {
    const code = readTransferCode(text);
    if (code !== undefined) moveWith(code);
  }, [moveWith, text]);

  const tryAgain = useCallback(
    () =>
      void run(async () => {
        const finished = await finishWaitingTransfer(database);
        if (finished === 'no-answer') Alert.alert(UNABLE_TO_MOVE, CONNECT);
        else showTransferRefusal(database);
      }),
    [database, run],
  );

  // A transfer link opens the screen, and on a phone that can take the data, continues
  // with its code (SHARING-346.1).
  useEffect(
    () =>
      onTransferLink((code) => {
        // Only the Settings root goes under it, also when the link starts the app.
        router.navigate('/settings');
        if (router.canDismiss()) router.dismissAll();
        router.navigate('/settings/move', { withAnchor: true });
        if (running.current) return;
        void database
          .all(
            'SELECT 1 FROM sync_groups WHERE transferEvent IS NOT NULL LIMIT 1',
          )
          .then((waiting) => {
            if (waiting.length > 0 || running.current) return;
            setText(formatTransferCode(code));
            moveWith(code);
          });
      }),
    [database, moveWith],
  );

  const value = useMemo(
    () => ({
      busy,
      shown,
      forgetShown: () => setShown(undefined),
      text,
      setText,
      create,
      move,
      tryAgain,
    }),
    [busy, shown, text, create, move, tryAgain],
  );
  return (
    <TransferContext.Provider value={value}>
      {children}
    </TransferContext.Provider>
  );
}
