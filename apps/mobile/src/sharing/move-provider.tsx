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
import { exportedWhen, listed } from '../backup/use-backup';
import { useLocalDatabase, useReloadLocalData } from '../shell';
import { holdUntilLoaded } from '../sync/replacements';
import type { LabelKey } from '../ui/i18n';
import { currentLocale } from '../ui/i18n/current';
import { message as currentMessage } from '../ui/i18n/provider';
import {
  finishWaitingTransfer,
  receiveMove,
  sendMove,
  type ReceiveMoveFailure,
  type SendMoveFailure,
  type TransferSummary,
} from './move';
import { showTransferRefusal } from './transfer-finish';

// What Move to a New Phone keeps while the app runs (SHARING-340.2 to 385.1): how far a
// move is, the pairing code and the digits the new phone shows, which are kept in memory
// only, and the text typed on the old phone. It lives above the screens, so a move goes
// on when the screen is left, and a restart of the app forgets it.

const UNABLE_TO_SHOW = 'move.qrError';
const UNABLE_TO_MOVE = 'move.error';
const CONNECT = 'common.offline';
const WENT_WRONG = 'move.failed';
const KEEP_AWAKE_TAG = 'move-to-a-new-phone';

const RECEIVE_FAILURES: Record<ReceiveMoveFailure, [LabelKey, LabelKey]> = {
  offline: [UNABLE_TO_SHOW, CONNECT],
  error: [UNABLE_TO_SHOW, WENT_WRONG],
  expired: ['move.expired', 'move.newQr'],
  unusable: [UNABLE_TO_MOVE, 'move.invalidData'],
  'too-many-codes': [UNABLE_TO_MOVE, 'move.attempts'],
  newer: [UNABLE_TO_MOVE, 'move.newer'],
  stopped: [UNABLE_TO_MOVE, 'move.stoppedOld'],
  lost: [UNABLE_TO_MOVE, 'move.connectionLost'],
  'not-cancelled': [UNABLE_TO_MOVE, CONNECT],
  'not-written': [UNABLE_TO_MOVE, 'move.unchanged'],
};

/** What a new phone that is in shared ledgers says instead of replacing its data (SHARING-394.1). */
const leaveFirst = (groups: string[]): [string, string] => [
  currentMessage('backup.leaveFirst'),
  currentMessage(groups.length === 1 ? 'move.leaveOne' : 'move.leaveMany', {
    names: listed(groups),
  }),
];

function alertFailure(title: LabelKey, body: LabelKey) {
  Alert.alert(currentMessage(title), currentMessage(body), [
    { text: currentMessage('common.ok') },
  ]);
}

const SEND_FAILURES: Record<SendMoveFailure, [LabelKey, LabelKey]> = {
  offline: [UNABLE_TO_MOVE, CONNECT],
  unsent: [UNABLE_TO_MOVE, 'move.unsent'],
  'too-large': [UNABLE_TO_MOVE, 'move.tooLarge'],
  error: [UNABLE_TO_MOVE, WENT_WRONG],
  'not-reached': [UNABLE_TO_MOVE, 'move.unreachable'],
  'bad-qr': [UNABLE_TO_MOVE, 'move.badQr'],
  stopped: [UNABLE_TO_MOVE, 'move.stoppedNew'],
  lost: [UNABLE_TO_MOVE, 'move.disconnected'],
  check: ['move.checkNew', 'move.checkConnection'],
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
    Alert.alert(currentMessage('backup.replaceTitle'), message, [
      {
        text: currentMessage('common.cancel'),
        style: 'cancel',
        onPress: () => resolve(false),
      },
      {
        text: currentMessage('backup.replace'),
        style: 'destructive',
        onPress: () => resolve(true),
      },
    ]),
  );

export function MoveProvider({ children }: { children: ReactNode }) {
  const database = useLocalDatabase();
  const reloadData = useReloadLocalData();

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
          currentMessage('move.summary', {
            when: exportedWhen(exportedAtMs, currentLocale()),
            groups,
            expenses,
          });
        // What there is to tell of the replacement is told once the app is back as it
        // loads (SHARING-356.2, SHARING-520.1).
        let loaded: (() => void) | undefined;
        try {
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
            replaceLocalData: (replace) => {
              loaded = holdUntilLoaded(database);
              return database.transaction(replace);
            },
            cancelled,
          });
          if (result.outcome === 'cancelled') return;
          if (result.outcome === 'member')
            return () => {
              const [title, body] = leaveFirst(result.groups);
              Alert.alert(title, body, [{ text: currentMessage('common.ok') }]);
            };
          if (result.outcome !== 'failed') return await reloadData();
          return () => alertFailure(...RECEIVE_FAILURES[result.reason]);
        } finally {
          loaded?.();
          showTransferRefusal(database);
        }
      }),
    [database, move, reloadData],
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
                  currentMessage('move.wrongCode'),
                  currentMessage('move.mismatch'),
                  [{ text: currentMessage('common.ok') }],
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
              currentMessage('move.complete'),
              currentMessage('move.completeBody'),
              [{ text: currentMessage('common.ok') }],
            );
        if (result.outcome === 'failed')
          return () => alertFailure(...SEND_FAILURES[result.reason]);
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
        if (finished === 'no-answer') alertFailure(UNABLE_TO_MOVE, CONNECT);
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
