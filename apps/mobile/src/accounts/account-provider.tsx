import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Alert } from 'react-native';
import { storedDeviceId } from '../sharing/device-identity';
import type { Database } from '../storage';
import type { LabelKey } from '../ui/i18n';
import { message } from '../ui/i18n/provider';
import { readCurrentNote } from './noted-sign-in';
import {
  WENT_WRONG,
  checkSignIn,
  signIn,
  signOut,
  type Failure,
  type Visit,
} from './sign-in';

interface AccountContextValue {
  /** What the secure store last said for the device ID the phone has; undefined while it has not. */
  signedIn: boolean | undefined;
  /** Whether a sign-in, a sign-out or the question to the API is under way (ACCOUNTS-36.1). */
  busy: boolean;
  /** Reads again whether the phone is signed in, and asks nobody. */
  look: () => Promise<unknown>;
  /** The account page has opened. The function it returns is for when the user leaves it. */
  open: () => () => void;
  signIn: () => void;
  /** Asks the user first. */
  signOut: () => void;
}

const AccountContext = createContext<AccountContextValue | null>(null);

export function useAccount(): AccountContextValue {
  const value = useContext(AccountContext);
  if (!value) throw new Error('Only inside AccountProvider');
  return value;
}

/**
 * Keeps whether the phone is signed in, for Settings and the account page, and what is under way. It
 * stays while an import starts everything inside again, so that also then only one thing is under way.
 */
export function AccountProvider({
  database,
  starts,
  children,
}: {
  database: Database;
  /** How often the local data has been replaced. */
  starts: number;
  children: ReactNode;
}) {
  const [signedIn, setSignedIn] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const looks = useRef(0);
  const visit = useRef<Visit>(undefined);
  /** What the page began when it last opened: the first look and the question to the API. */
  const opening = useRef<Promise<unknown>>(undefined);

  // What was read before the data was replaced can be another device ID's.
  useLayoutEffect(() => {
    looks.current += 1;
    setSignedIn(undefined);
  }, [starts]);

  /**
   * The one place that says who is signed in: what came of a request goes into the secure store, and
   * is read from there for the device ID that the phone has by then (ACCOUNTS-48.1).
   */
  const look = useCallback(async () => {
    const mine = ++looks.current;
    const note = await readCurrentNote(database).catch(() => undefined);
    // A later look has read what is true now.
    if (mine === looks.current)
      setSignedIn(note === null ? false : note?.taken);
    return note;
  }, [database]);

  /** Does one thing at a time, however fast the buttons are tapped. Without a title no alert shows. */
  const run = useCallback(
    async (
      work: () => Promise<Failure | void>,
      left?: AbortSignal,
      title?: LabelKey,
    ) => {
      if (running.current) return;
      running.current = true;
      setBusy(true);
      // The error is dropped here, and not written down.
      const failure = await work().catch((): Failure => WENT_WRONG);
      await look();
      running.current = false;
      setBusy(false);
      if (failure && title && !left?.aborted)
        Alert.alert(message(title), message(failure), [
          { text: message('common.ok') },
        ]);
    },
    [look],
  );

  const open = useCallback(() => {
    const leaving = new AbortController();
    const mine = { left: leaving.signal };
    visit.current = mine;
    opening.current = look().then((note) => {
      if (note) return run(() => checkSignIn(database, note.deviceId));
    });
    return () => {
      leaving.abort();
      // With it goes the token that it may still have.
      if (visit.current === mine) visit.current = undefined;
    };
  }, [database, look, run]);

  const value = useMemo(
    () => ({
      signedIn,
      busy,
      look,
      open,
      signIn: () => {
        const mine = visit.current;
        if (mine)
          void run(
            () => signIn(database, mine),
            mine.left,
            'accounts.signInFailed',
          );
      },
      signOut: () => {
        const left = visit.current?.left;
        Alert.alert(
          message('accounts.signOutTitle'),
          message('accounts.signOutNote'),
          [
            { text: message('common.cancel'), style: 'cancel' },
            {
              text: message('accounts.signOut'),
              style: 'destructive',
              onPress: () => {
                // Read now: while this waits, an import can bring another one (ACCOUNTS-48.1).
                const deviceId = storedDeviceId(database);
                // That it cannot be read is told once the wait is over.
                deviceId.catch(() => undefined);
                const confirmed = () =>
                  run(
                    async () => signOut(database, await deviceId),
                    left,
                    'accounts.signOutFailed',
                  );
                // The alert can open before the page's question begins, and be answered during it.
                void Promise.resolve(opening.current).then(confirmed);
              },
            },
          ],
        );
      },
    }),
    [signedIn, busy, look, open, run, database],
  );
  return (
    <AccountContext.Provider value={value}>{children}</AccountContext.Provider>
  );
}
