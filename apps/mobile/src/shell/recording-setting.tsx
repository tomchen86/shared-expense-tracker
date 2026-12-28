import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';
import {
  readNotificationAccess,
  turnRecordingSwitch,
  type NotificationAccess,
  type RecordingSwitch,
} from '../ledger/recorded-notifications';
import {
  notifyPaymentsRecorded,
  readRecordingSetting,
} from '../ledger/recorded-payments';
import {
  keepShortcutRun,
  readRecordingProgress,
  subscribeToRecordingProgress,
  type RecordingProgress,
} from '../ledger/recording-progress';
import type { Database } from '../storage';

const Setting = createContext<{
  /**
   * Null where there is no setting, and until the phone has said how the switch is, what is done and,
   * on Android, how the access is (SHELL-120.3).
   */
  recording: RecordingSwitch | null;
  /** What is done of the setup on this phone (SHELL-154.1). */
  progress: Partial<RecordingProgress>;
  /** Null on an iPhone, which has none, and undefined until the phone has said it. */
  access: NotificationAccess | null | undefined;
  /** Rejects when it could not be saved: the switch is then as it was. */
  turn: (on: boolean) => Promise<void>;
  /** The shortcut has run, and ended well or not (SHELL-126.2, SHELL-127.2). */
  keepRun: (endedWell: boolean) => void;
  /** Asks Android again how the access is (SHELL-136.1). */
  lookAtAccess: () => void;
}>({
  recording: null,
  progress: {},
  access: undefined,
  turn: async () => undefined,
  keepRun: () => undefined,
  lookAtAccess: () => undefined,
});

export const useRecordingSetting = () => useContext(Setting);

/**
 * Keeps how this phone's recording switch and access to notifications are, and what is done of the
 * setup, for Settings and the recording screen.
 */
export function RecordingSettingProvider({
  database,
  children,
}: {
  database: Database;
  children: ReactNode;
}) {
  const [recording, setRecording] = useState<RecordingSwitch | null>(null);
  const [access, setAccess] = useState<NotificationAccess | null>();
  /** Each part is missing until the phone has said it. */
  const [progress, setProgress] = useState<Partial<RecordingProgress>>({});
  const looks = useRef(0);

  const lookAtAccess = useCallback(() => {
    const mine = ++looks.current;
    void readNotificationAccess().then((now) => {
      // It can take 5 seconds, in which the user can have given it or taken it away.
      if (mine === looks.current) setAccess(now);
    });
  }, []);

  useEffect(() => {
    void readRecordingSetting().then(setRecording);
    // Wherever the app is: this also has Android connect the listener (LEDGER-762.1).
    lookAtAccess();
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') lookAtAccess();
    });
    return () => appState.remove();
  }, [lookAtAccess]);

  useEffect(() => {
    // Listens before it reads, and what it hears meanwhile is newer than what it then has read.
    const stopListening = subscribeToRecordingProgress(database, (changed) =>
      setProgress((now) => ({ ...now, ...changed })),
    );
    void readRecordingProgress(database).then((kept) =>
      setProgress((now) => ({ ...kept, ...now })),
    );
    return stopListening;
  }, [database]);

  async function turn(on: boolean) {
    await turnRecordingSwitch(on);
    setRecording(on ? 'on' : 'off');
    // Android gets its 5 seconds again (LEDGER-764.1).
    setAccess((was) => (was === 'notConnected' ? 'given' : was));
    if (on) lookAtAccess();
    // Only now: who is told reads the switch again (LEDGER-702.1).
    notifyPaymentsRecorded(database);
  }

  const isKnown =
    access !== undefined &&
    progress.shortcutRan !== undefined &&
    progress.paymentCameIn !== undefined;
  return (
    <Setting.Provider
      value={{
        recording: isKnown ? recording : null,
        progress,
        access,
        turn,
        keepRun: (endedWell) => void keepShortcutRun(database, endedWell),
        lookAtAccess,
      }}
    >
      {children}
    </Setting.Provider>
  );
}
