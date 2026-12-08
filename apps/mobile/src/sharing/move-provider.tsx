import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Alert } from 'react-native';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import {
  isTransferVerificationCode,
  readTransferPairingCode,
} from '@shared-expense/domain/crypto';
import { counted, exportedWhen, listed } from '../backup/use-backup';
import { useLocalDatabase, useReloadLocalData } from '../shell';
import { useDisplayLocale } from '../ui/use-display-locale';
import {
  finishWaitingTransfer,
  receiveMove,
  sendMove,
  type ReceiveMoveFailure,
  type SendMoveFailure,
  type TransferSummary,
} from './move';
import { holdingTransferRefusal, showTransferRefusal } from './transfer-finish';

// What Move to a New Phone keeps while the app runs (SHARING-340.2 to 385.1): how far a
// move is, the pairing code and the digits the new phone shows, which are kept in memory
// only, and the text typed on the old phone. It lives above the screens, so a move goes
// on when the screen is left, and a restart of the app forgets it.

const UNABLE_TO_SHOW = 'Unable to Show QR Code';
const UNABLE_TO_MOVE = 'Unable to Move Data';
const CONNECT = 'Connect to the internet and try again.';
const WENT_WRONG = 'Something went wrong. Try again.';
const KEEP_AWAKE_TAG = 'move-to-a-new-phone';

const RECEIVE_FAILURES: Record<ReceiveMoveFailure, [string, string]> = {
  offline: [UNABLE_TO_SHOW, CONNECT],
  error: [UNABLE_TO_SHOW, WENT_WRONG],
  expired: ['QR Code Expired', 'Show a new QR code to try again.'],
  unusable: [
    UNABLE_TO_MOVE,
    "The data from your old phone can't be used. Show a new QR code and try again. Your data was not changed.",
  ],
  'too-many-codes': [
    UNABLE_TO_MOVE,
    'The wrong code was entered too many times. Show a new QR code and try again. Your data was not changed.',
  ],
  newer: [
    UNABLE_TO_MOVE,
    'Your old phone has a newer version of the app. Update the app on this phone, then try again. Your data was not changed.',
  ],
  stopped: [
    UNABLE_TO_MOVE,
    'The move was stopped on your old phone. Your data was not changed.',
  ],
  lost: [
    UNABLE_TO_MOVE,
    'The connection was lost. Your data was not changed. Show a new QR code and try again.',
  ],
  'not-written': [
    UNABLE_TO_MOVE,
    'Your data could not be moved. Your data was not changed.',
  ],
};

/** What a new phone that is in shared ledgers says instead of replacing its data (SHARING-394.1). */
const leaveFirst = (groups: string[]): [string, string] => [
  'Leave Shared Groups First',
  `This phone is still a member of ${listed(groups)}, and moving the data here would remove ${
    groups.length === 1
      ? 'that group from it. Leave the group first'
      : 'those groups from it. Leave them first'
  }, then try again.`,
];

const SEND_FAILURES: Record<SendMoveFailure, [string, string]> = {
  offline: [UNABLE_TO_MOVE, CONNECT],
  unsent: [
    UNABLE_TO_MOVE,
    "Some changes in your shared groups haven't been sent yet. Try again later.",
  ],
  'too-large': [
    UNABLE_TO_MOVE,
    'This phone has more data than can be moved this way.',
  ],
  error: [UNABLE_TO_MOVE, WENT_WRONG],
  'not-reached': [
    UNABLE_TO_MOVE,
    "This phone couldn't reach your new phone. Make sure it still shows the QR code, or show a new one, then try again.",
  ],
  'bad-qr': [
    UNABLE_TO_MOVE,
    "This QR code can't be used. Show a new one on your new phone and try again.",
  ],
  stopped: [
    UNABLE_TO_MOVE,
    'The move was stopped on your new phone. Nothing was moved from this phone.',
  ],
  lost: [
    UNABLE_TO_MOVE,
    'The connection to your new phone was lost. Nothing was moved from this phone. Show a new QR code on the new phone and try again.',
  ],
  check: [
    'Check Your New Phone',
    'The connection to your new phone was lost. Look at the new phone to see whether the move finished.',
  ],
};

/** How far a move is, for the screen (SHARING-373.1 to 382.2). */
export type MoveStage =
  | { at: 'preparing' }
  // The new phone
  | { at: 'qr'; pairing: string }
  | { at: 'digits'; code: string }
  | { at: 'waiting-for-old' }
  | { at: 'receiving'; received: number; count: number }
  | { at: 'finishing' }
  // The old phone
  | { at: 'entering'; checking: boolean }
  | { at: 'starting' }
  | { at: 'sending'; acknowledged: number; count: number }
  | { at: 'waiting-for-new' };

interface MoveContextValue {
  /** Whether a move, or a Try Again, is in progress (SHARING-358.2). */
  busy: boolean;
  /** The move in progress; undefined while there is none. */
  stage: MoveStage | undefined;
  /** What is in Code from New Phone. */
  text: string;
  setText: (text: string) => void;
  /** What is in Verification Code. */
  digits: string;
  setDigits: (digits: string) => void;
  showQr: () => void;
  /** Starts the old phone's side with a pairing code the scanner read. */
  send: (pairing: string) => void;
  /** The same with the pairing code in Code from New Phone. */
  sendTyped: () => void;
  /** Sends the digits in Verification Code. */
  submitDigits: () => void;
  cancel: () => void;
  tryAgain: () => void;
}

const MoveContext = createContext<MoveContextValue | null>(null);

export function useMove(): MoveContextValue {
  const value = useContext(MoveContext);
  if (!value) throw new Error('Only inside MoveProvider');
  return value;
}

const confirmReplace = (message: string) =>
  new Promise<boolean>((resolve) =>
    Alert.alert('Replace All Data?', message, [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
      { text: 'Replace', style: 'destructive', onPress: () => resolve(true) },
    ]),
  );

export function MoveProvider({ children }: { children: ReactNode }) {
  const database = useLocalDatabase();
  const reloadData = useReloadLocalData();
  const locale = useDisplayLocale();
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState<MoveStage>();
  const [text, setText] = useState('');
  const [digits, setDigits] = useState('');
  const running = useRef(false);
  const cancelling = useRef<AbortController>(undefined);
  const answerDigits = useRef<(code: string) => void>(undefined);

  /** One at a time, however fast the buttons are pressed (SHARING-358.2). */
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

  /**
   * A move, from the press that starts it to its end: the screen stays on for as long
   * (SHARING-385.1), and what `work` resolves with is done once the move is over.
   */
  const move = useCallback(
    (work: (cancelled: AbortSignal) => Promise<(() => void) | void>) =>
      run(async () => {
        const cancel = new AbortController();
        cancelling.current = cancel;
        setStage({ at: 'preparing' });
        void activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => undefined);
        let after: (() => void) | void;
        try {
          after = await work(cancel.signal);
        } finally {
          answerDigits.current = undefined;
          setStage(undefined);
          void deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => undefined);
        }
        after?.();
      }),
    [run],
  );

  const showQr = useCallback(
    () =>
      void move(async (cancelled) => {
        const describe = ({
          exportedAtMs,
          groups,
          expenses,
        }: TransferSummary) =>
          `The data on your old phone is from ${exportedWhen(exportedAtMs, locale)} and has ${counted(groups, 'group')} and ${counted(expenses, 'expense')}. Moving it here replaces all the data on this phone, and your old phone will lose access to your shared groups. This cannot be undone.`;
        // A refusal to finish is told once the app is back as it loads (SHARING-356.2).
        return holdingTransferRefusal(database, async () => {
          const result = await receiveMove(database, {
            showPairing: (pairing) => setStage({ at: 'qr', pairing }),
            showCode: (code) => setStage({ at: 'digits', code }),
            progress: (at) =>
              setStage(
                at === 'waiting'
                  ? { at: 'waiting-for-old' }
                  : at === 'finishing'
                    ? { at: 'finishing' }
                    : { at: 'receiving', ...at },
              ),
            confirm: (summary) => confirmReplace(describe(summary)),
            replaceLocalData: (replace) => database.transaction(replace),
            cancelled,
          });
          if (result.outcome === 'cancelled') return;
          if (result.outcome === 'member')
            return () => Alert.alert(...leaveFirst(result.groups));
          if (result.outcome !== 'failed') return reloadData();
          return () => Alert.alert(...RECEIVE_FAILURES[result.reason]);
        });
      }),
    [database, locale, move, reloadData],
  );

  const send = useCallback(
    (pairing: string) =>
      void move(async (cancelled) => {
        let asked = 0;
        const result = await sendMove(database, pairing, {
          askCode: () =>
            new Promise((resolve) => {
              if (asked > 0)
                Alert.alert(
                  'Incorrect Code',
                  "That code doesn't match the one on your new phone. Check it and try again.",
                );
              asked += 1;
              setDigits('');
              answerDigits.current = resolve;
              setStage({ at: 'entering', checking: false });
            }),
          progress: (at) =>
            setStage(
              at === 'starting'
                ? { at: 'starting' }
                : at === 'sent'
                  ? { at: 'waiting-for-new' }
                  : { at: 'sending', ...at },
            ),
          cancelled,
        });
        if (result.outcome === 'moved')
          return () =>
            Alert.alert(
              'Move Complete',
              'Your data is on your new phone. This phone keeps your personal expenses and a read-only copy of each shared group.',
            );
        if (result.outcome === 'failed')
          return () => Alert.alert(...SEND_FAILURES[result.reason]);
      }),
    [database, move],
  );

  const sendTyped = useCallback(() => {
    if (readTransferPairingCode(text)) send(text);
  }, [send, text]);

  const submitDigits = useCallback(() => {
    const answer = answerDigits.current;
    if (!answer || !isTransferVerificationCode(digits)) return;
    answerDigits.current = undefined;
    setStage({ at: 'entering', checking: true });
    answer(digits);
  }, [digits]);

  const cancel = useCallback(() => cancelling.current?.abort(), []);

  const tryAgain = useCallback(
    () =>
      void run(async () => {
        const finished = await finishWaitingTransfer(database);
        if (finished === 'no-answer') Alert.alert(UNABLE_TO_MOVE, CONNECT);
        else showTransferRefusal(database);
      }),
    [database, run],
  );

  const value = useMemo(
    () => ({
      busy,
      stage,
      text,
      setText,
      digits,
      setDigits,
      showQr,
      send,
      sendTyped,
      submitDigits,
      cancel,
      tryAgain,
    }),
    [
      busy,
      stage,
      text,
      digits,
      showQr,
      send,
      sendTyped,
      submitDigits,
      cancel,
      tryAgain,
    ],
  );
  return <MoveContext.Provider value={value}>{children}</MoveContext.Provider>;
}
