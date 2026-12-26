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
import type { Database } from '../storage';

const Setting = createContext<{
  /**
   * Null where there is no setting, and until the phone has said how the switch and, on Android,
   * the access are (SHELL-120.2).
   */
  recording: RecordingSwitch | null;
  /** Null on an iPhone, which has none, and undefined until the phone has said it. */
  access: NotificationAccess | null | undefined;
  /** Rejects when it could not be saved: the switch is then as it was. */
  turn: (on: boolean) => Promise<void>;
  /** Asks Android again how the access is (SHELL-136.1). */
  lookAtAccess: () => void;
}>({
  recording: null,
  access: undefined,
  turn: async () => undefined,
  lookAtAccess: () => undefined,
});

export const useRecordingSetting = () => useContext(Setting);

/**
 * Keeps how this phone's recording switch and access to notifications are, for Settings and the
 * recording screen.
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

  async function turn(on: boolean) {
    await turnRecordingSwitch(on);
    setRecording(on ? 'on' : 'off');
    // Android gets its 5 seconds again (LEDGER-764.1).
    setAccess((was) => (was === 'notConnected' ? 'given' : was));
    if (on) lookAtAccess();
    // Only now: who is told reads the switch again (LEDGER-702.1).
    notifyPaymentsRecorded(database);
  }

  return (
    <Setting.Provider
      value={{
        recording: access === undefined ? null : recording,
        access,
        turn,
        lookAtAccess,
      }}
    >
      {children}
    </Setting.Provider>
  );
}
