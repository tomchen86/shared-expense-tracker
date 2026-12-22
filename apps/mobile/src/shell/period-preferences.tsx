import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { Alert } from 'react-native';
import { isLocalDate } from '@shared-expense/domain';
import type { Database } from '../storage';
import {
  phonePreferences,
  type PhonePreferences,
} from '../storage/phone-preferences';
import { message } from '../ui/i18n/provider';

/** Which optional periods the menus offer (SHELL-88.1). */
export interface PeriodPreferences {
  quarter: boolean;
  fortnight: boolean;
  /** The first day of a fortnight, once Fortnight has been on. */
  payday?: string;
}

const NONE: PeriodPreferences = { quarter: false, fortnight: false };

/** None from a file in a form the app does not write. */
function parsed(text: string): PeriodPreferences {
  const { quarter, fortnight, payday } = JSON.parse(text);
  const isDate = typeof payday === 'string' && isLocalDate(payday);
  return typeof quarter === 'boolean' &&
    typeof fortnight === 'boolean' &&
    (isDate || (payday === undefined && !fortnight))
    ? { quarter, fortnight, payday }
    : NONE;
}

const Preferences = createContext<{
  preferences: PeriodPreferences;
  change: (update: Partial<PeriodPreferences>) => void;
}>({ preferences: NONE, change: () => undefined });

export const usePeriodPreferences = () => useContext(Preferences);

/** Keeps the optional periods of this phone, for every screen and also after Replace (SHELL-89.1). */
export function PeriodPreferencesProvider({
  database,
  children,
}: {
  database: Database;
  children: ReactNode;
}) {
  const [stored, setStored] = useState<PhonePreferences>();
  const [preferences, setPreferences] = useState(NONE);
  useEffect(() => {
    let active = true;
    void phonePreferences(database)
      .then((found) => {
        if (!active) return;
        setStored(found);
        const text = found.read();
        if (text !== undefined) setPreferences(parsed(text));
      })
      // Without them the app works as if both were off.
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [database]);

  function change(update: Partial<PeriodPreferences>) {
    const next = { ...preferences, ...update };
    try {
      if (!stored) throw new Error('The preferences have no file');
      stored.write(JSON.stringify(next));
      setPreferences(next);
    } catch {
      Alert.alert(
        message('common.settingsError'),
        message('common.saveSettingsError'),
        [{ text: message('common.ok') }],
      );
    }
  }

  return (
    <Preferences.Provider value={{ preferences, change }}>
      {children}
    </Preferences.Provider>
  );
}
