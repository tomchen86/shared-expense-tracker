import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  turnRecordingSwitch,
  type RecordingSwitch,
} from '../ledger/recorded-notifications';
import {
  notifyPaymentsRecorded,
  readRecordingSetting,
} from '../ledger/recorded-payments';
import type { Database } from '../storage';

const Setting = createContext<{
  /** Null where there is no setting, and until the phone has answered (SHELL-120.1). */
  recording: RecordingSwitch | null;
  /** Rejects when it could not be saved: the switch is then as it was. */
  turn: (on: boolean) => Promise<void>;
}>({ recording: null, turn: async () => undefined });

export const useRecordingSetting = () => useContext(Setting);

/** Keeps how this phone's recording switch is, for Settings and the recording screen. */
export function RecordingSettingProvider({
  database,
  children,
}: {
  database: Database;
  children: ReactNode;
}) {
  const [recording, setRecording] = useState<RecordingSwitch | null>(null);
  useEffect(() => {
    void readRecordingSetting().then(setRecording);
  }, []);

  async function turn(on: boolean) {
    await turnRecordingSwitch(on);
    setRecording(on ? 'on' : 'off');
    // Only now: who is told reads the switch again (LEDGER-702.1).
    notifyPaymentsRecorded(database);
  }

  return (
    <Setting.Provider value={{ recording, turn }}>{children}</Setting.Provider>
  );
}
