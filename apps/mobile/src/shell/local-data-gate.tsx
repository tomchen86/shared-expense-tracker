import { useMessages } from '../ui/i18n/provider';
import {
  createContext,
  Fragment,
  useContext,
  useEffect,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import type { InsightChartPreference } from '@shared-expense/domain';
import { ensureDefaultCategories } from '../categories/repository';
import {
  readListOrders,
  saveListOrder,
  type ListOrder,
} from '../ledger/list-order';
import { watchWaitingPayments } from '../ledger/waiting-payments';
import {
  initializeDatabase,
  type Database,
  type SqlExecutor,
} from '../storage';
import { AccountProvider } from '../accounts/account-provider';
import { useSyncTriggers } from '../sync/use-sync-triggers';
import { watchReceivedRequests } from '../sharing/received-requests';
import { useDoorbell } from '../sharing/use-doorbell';
import { watchInviteCards } from '../sharing/refresh-invite-card';
import { applyAppearanceOption, type AppearanceOption } from '../ui/appearance';
import {
  ReduceTransparencyProvider,
  useReduceTransparencyController,
} from '../ui/reduce-transparency';
import { useThemeColors } from '../ui/theme';
import {
  ensureLocalIdentity,
  readLocalAppearance,
  readLocalChartType,
  readLocalHintsShown,
  readLocalScanSetting,
  saveLocalAppearance,
  saveLocalChartType,
  saveLocalHintShown,
  saveLocalName,
  saveLocalScanSetting,
  type Hint,
  type LocalIdentity,
} from './identity';
import { appMigrations } from './migrations';
import { keptLink } from './page-links';
import { PeriodPreferencesProvider } from './period-preferences';
import { RecordingSettingProvider } from './recording-setting';
import { prepareWelcome } from './welcome';
import { passWelcome } from './welcome-mark';
import { WelcomePage, type WelcomeRow } from './welcome-page';

interface LocalData {
  database: Database;
  identity: LocalIdentity;
  appearance: AppearanceOption;
  chartType: InsightChartPreference;
  /** Whether New Expense offers to scan a receipt (SHELL-110.1). */
  scansReceipts: boolean;
  /** Which of the hints have shown (LEDGER-672.3). */
  hintsShown: Record<Hint, boolean>;
  listOrders: Map<string, ListOrder>;
}

/**
 * Runs a step that follows a committed `replaceData`. The data is already replaced, so a
 * step that throws must not make `replaceData` reject: the caller would say nothing changed.
 */
function afterCommit(step: () => void) {
  try {
    step();
  } catch {
    // Everything inside still starts again on the new data.
  }
}

/** What the app keeps in memory of the local data, read in the transaction that opens or replaces it. */
async function readLocalData(transaction: SqlExecutor) {
  return {
    identity: await ensureLocalIdentity(transaction),
    appearance: await readLocalAppearance(transaction),
    chartType: await readLocalChartType(transaction),
    scansReceipts: await readLocalScanSetting(transaction),
    hintsShown: await readLocalHintsShown(transaction),
    listOrders: await readListOrders(transaction),
  };
}

/** What everything inside the gate last started on. */
export type StartedOn =
  /** The app was launched. */
  | 'launch'
  /**
   * The data an import wrote, which is no opening of the app and asks the API nothing
   * (SHARING-210.2, BACKUP-11.5).
   */
  | 'import'
  /** The data a transfer wrote, which is no opening for the push token (SHARING-412.2). */
  | 'transfer';

interface LocalDataContextValue extends LocalData {
  startedOn: StartedOn;
  /**
   * Runs `replace` in one transaction, then starts everything inside the gate again on
   * the data it wrote, as the app is after loading (BACKUP-14.1). It rejects only when the
   * transaction fails, which changes nothing.
   */
  replaceData: (
    replace: (transaction: SqlExecutor) => Promise<void>,
  ) => Promise<void>;
  /**
   * Starts everything inside the gate again on the local data as it is, for data a
   * transfer replaced in a transaction of its own (SHARING-354.2).
   */
  reloadData: () => Promise<void>;
  saveName: (name: string) => Promise<void>;
  saveAppearance: (appearance: AppearanceOption) => Promise<void>;
  saveChartType: (chartType: InsightChartPreference) => Promise<void>;
  saveScanSetting: (scansReceipts: boolean) => Promise<void>;
  saveHintShown: (hint: Hint) => Promise<void>;
  changeListOrder: (spaceId: string, order: ListOrder) => Promise<void>;
}

const LocalDataContext = createContext<LocalDataContextValue | null>(null);

export interface LocalDataGateProps {
  /** The caller closes the returned connections when the app closes. */
  openDatabase: () => Promise<Database>;
  development: boolean;
  /**
   * Called once `replaceData` has replaced the local data, just before everything inside
   * starts again. Everything inside starts again on the new data even if it throws.
   */
  onReplaced?: () => void;
  /** Writes test data before the first screen shows (ADR-0018). */
  seed?: (database: Database, identity: LocalIdentity) => Promise<void>;
  children: ReactNode;
}

type Startup =
  | { status: 'loading' }
  | { status: 'error' }
  | {
      status: 'ready';
      data: LocalData;
      starts: number;
      startedOn: StartedOn;
      /** The rows of the welcome page, while it shows in the place of everything inside. */
      welcome?: WelcomeRow[];
      /** The link that came while the page was open, to open once the screens are there. */
      link?: string;
    };

export function LocalDataGate({
  openDatabase,
  development,
  onReplaced,
  seed,
  children,
}: LocalDataGateProps): ReactElement {
  const t = useMessages();

  const transparency = useReduceTransparencyController();
  const { waitUntilReady } = transparency;
  const colors = useThemeColors();
  const [startup, setStartup] = useState<Startup>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    setStartup({ status: 'loading' });
    async function open() {
      const transparencyReady = waitUntilReady();
      const readWelcome = prepareWelcome();
      const database = await openDatabase();
      if (!active) return;
      const opened = await initializeDatabase(
        database,
        appMigrations,
        development,
        async (transaction) => {
          const data = await readLocalData(transaction);
          await ensureDefaultCategories(
            transaction,
            data.identity.personalSpaceId,
          );
          return data;
        },
      );
      await seed?.(database, opened.identity);
      // A seed changes what was read, such as which hints have shown (LEDGER-672.3).
      const data = seed ? await database.transaction(readLocalData) : opened;
      await transparencyReady;
      const welcome = await readWelcome(database, data.identity);
      if (!active) return;
      applyAppearanceOption(data.appearance);
      setStartup({
        status: 'ready',
        data: { ...data, database },
        starts: 0,
        startedOn: 'launch',
        welcome,
      });
    }
    void open().catch(() => {
      if (active) setStartup({ status: 'error' });
    });
    return () => {
      active = false;
    };
  }, [openDatabase, development, seed, waitUntilReady]);

  // Outside what starts again when the data is replaced: an import opens no app.
  const readyDatabase =
    startup.status === 'ready' ? startup.data.database : undefined;
  useSyncTriggers(readyDatabase);
  useDoorbell(readyDatabase);
  useEffect(
    () => readyDatabase && watchInviteCards(readyDatabase),
    [readyDatabase],
  );
  useEffect(
    () => readyDatabase && watchReceivedRequests(readyDatabase),
    [readyDatabase],
  );
  useEffect(
    () => readyDatabase && watchWaitingPayments(readyDatabase),
    [readyDatabase],
  );

  // After the effects of everything inside, so the navigator is there. The first screens of the link's
  // tab lie under its screen, as they do without the page (SHELL-145.1).
  const link = startup.status === 'ready' ? startup.link : undefined;
  useEffect(() => {
    if (link) router.navigate(link as Href, { withAnchor: true });
  }, [link]);

  if (startup.status === 'ready') {
    const { database } = startup.data;
    async function replaceData(
      replace: (transaction: SqlExecutor) => Promise<void>,
    ) {
      startAgain(
        await database.transaction(async (transaction) => {
          await replace(transaction);
          return readLocalData(transaction);
        }),
        'import',
      );
    }
    async function reloadData() {
      startAgain(await database.transaction(readLocalData), 'transfer');
    }
    function startAgain(
      data: Awaited<ReturnType<typeof readLocalData>>,
      startedOn: StartedOn,
    ) {
      afterCommit(() => applyAppearanceOption(data.appearance));
      afterCommit(() => onReplaced?.());
      setStartup((current) =>
        current.status === 'ready' && current.data.database === database
          ? {
              status: 'ready',
              data: { database, ...data },
              starts: current.starts + 1,
              startedOn,
            }
          : current,
      );
    }
    function passPage() {
      const link = keptLink();
      setStartup((current) =>
        current.status === 'ready'
          ? { ...current, welcome: undefined, link }
          : current,
      );
      // The page has closed all the same, and the next launch can show it again (SHELL-147.1).
      void passWelcome(database).catch(() => {});
    }
    async function saveName(name: string) {
      await saveLocalName(database, name);
      setStartup((current) =>
        current.status === 'ready' && current.data.database === database
          ? {
              ...current,
              data: {
                ...current.data,
                identity: { ...current.data.identity, name },
              },
            }
          : current,
      );
    }
    async function saveAppearance(appearance: AppearanceOption) {
      await saveLocalAppearance(database, appearance);
      applyAppearanceOption(appearance);
      setStartup((current) =>
        current.status === 'ready' && current.data.database === database
          ? {
              ...current,
              data: {
                ...current.data,
                appearance,
              },
            }
          : current,
      );
    }
    async function saveChartType(chartType: InsightChartPreference) {
      await saveLocalChartType(database, chartType);
      setStartup((current) =>
        current.status === 'ready' && current.data.database === database
          ? { ...current, data: { ...current.data, chartType } }
          : current,
      );
    }
    async function saveScanSetting(scansReceipts: boolean) {
      await saveLocalScanSetting(database, scansReceipts);
      setStartup((current) =>
        current.status === 'ready' && current.data.database === database
          ? { ...current, data: { ...current.data, scansReceipts } }
          : current,
      );
    }
    async function saveHintShown(hint: Hint) {
      // Before it is saved: when that fails, the hint still shows only once in this run.
      setStartup((current) =>
        current.status === 'ready' && current.data.database === database
          ? {
              ...current,
              data: {
                ...current.data,
                hintsShown: { ...current.data.hintsShown, [hint]: true },
              },
            }
          : current,
      );
      await saveLocalHintShown(database, hint);
    }
    async function changeListOrder(spaceId: string, order: ListOrder) {
      await saveListOrder(database, spaceId, order);
      setStartup((current) =>
        current.status === 'ready' && current.data.database === database
          ? {
              ...current,
              data: {
                ...current.data,
                listOrders: new Map(current.data.listOrders).set(
                  spaceId,
                  order,
                ),
              },
            }
          : current,
      );
    }
    return (
      <ReduceTransparencyProvider controller={transparency}>
        <LocalDataContext.Provider
          value={{
            ...startup.data,
            startedOn: startup.startedOn,
            replaceData,
            reloadData,
            saveName,
            saveAppearance,
            saveChartType,
            saveScanSetting,
            saveHintShown,
            changeListOrder,
          }}
        >
          <PeriodPreferencesProvider database={database}>
            <RecordingSettingProvider database={database}>
              <AccountProvider database={database} starts={startup.starts}>
                {startup.welcome ? (
                  // Nothing inside is there yet, as while the data loads: so no link, hint or alert
                  // comes over the page, and a screen reader finds the page alone (SHELL-145.1).
                  <WelcomePage rows={startup.welcome} onContinue={passPage} />
                ) : (
                  // Everything inside keeps no state from the data that was replaced.
                  <Fragment key={startup.starts}>{children}</Fragment>
                )}
              </AccountProvider>
            </RecordingSettingProvider>
          </PeriodPreferencesProvider>
        </LocalDataContext.Provider>
      </ReduceTransparencyProvider>
    );
  }
  return (
    <View style={[styles.center, { backgroundColor: colors.background }]}>
      {startup.status === 'loading' ? (
        <ActivityIndicator
          accessibilityLabel={t('shell.loading')}
          color={colors.textMuted}
        />
      ) : (
        <>
          <Text accessibilityRole="header" style={{ color: colors.text }}>
            {t('shell.loadError')}
          </Text>
          <Text style={{ color: colors.textMuted }}>
            {t('shell.unchanged')}
          </Text>
        </>
      )}
    </View>
  );
}

function useLocalData(): LocalDataContextValue {
  const data = useContext(LocalDataContext);
  if (!data)
    throw new Error('Local data is only available inside LocalDataGate');
  return data;
}

export function useLocalIdentity(): LocalIdentity {
  return useLocalData().identity;
}
export function useLocalDatabase(): Database {
  return useLocalData().database;
}
export function useReplaceLocalData(): LocalDataContextValue['replaceData'] {
  return useLocalData().replaceData;
}
export function useReloadLocalData(): LocalDataContextValue['reloadData'] {
  return useLocalData().reloadData;
}
export function useStartedOn(): StartedOn {
  return useLocalData().startedOn;
}
export function useSaveLocalName(): LocalDataContextValue['saveName'] {
  return useLocalData().saveName;
}
export function useAppearanceOption(): AppearanceOption {
  return useLocalData().appearance;
}
export function useSaveAppearanceOption(): LocalDataContextValue['saveAppearance'] {
  return useLocalData().saveAppearance;
}
export function useChartType(): InsightChartPreference {
  return useLocalData().chartType;
}
export function useListOrder(groupId?: string) {
  const { listOrders, identity, changeListOrder } = useLocalData();
  const spaceId = groupId ?? identity.personalSpaceId;
  return {
    order: listOrders.get(spaceId) ?? 'newest',
    save: (order: ListOrder) => changeListOrder(spaceId, order),
  };
}
export function useSaveChartType(): LocalDataContextValue['saveChartType'] {
  return useLocalData().saveChartType;
}
export function useScanSetting(): boolean {
  return useLocalData().scansReceipts;
}
export function useSaveScanSetting(): LocalDataContextValue['saveScanSetting'] {
  return useLocalData().saveScanSetting;
}
export function useHintsShown() {
  const { hintsShown, saveHintShown } = useLocalData();
  return { shown: hintsShown, save: saveHintShown };
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
