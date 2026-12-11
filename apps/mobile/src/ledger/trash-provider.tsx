import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AccessibilityInfo, Alert } from 'react-native';
import { useLocalDatabase, useLocalIdentity } from '../shell';
import { BottomNotice } from '../ui/bottom-notice';
import { subscribeToExpenses, type Expense } from './expenses';
import { readRepayment, setRepaymentTrashed } from './repayments';
import {
  deleteTrashedExpenses,
  moveExpenseToTrash,
  restoreExpense,
  type TrashedPlace,
} from './trash';

interface TrashActions {
  move: (expense: Expense) => Promise<boolean>;
  restore: (id: string) => Promise<boolean>;
  remove: (id?: string) => Promise<boolean>;
  /** Moves the repayment to its group's trash, with the Undo notice (LEDGER-377.1, LEDGER-378.1). */
  moveRepayment: (id: string) => Promise<boolean>;
  restoreRepayment: (id: string) => Promise<boolean>;
}

const TrashContext = createContext<TrashActions | null>(null);

export function useTrashActions() {
  const actions = useContext(TrashContext);
  if (!actions) throw new Error('TrashProvider is missing');
  return actions;
}

export function TrashProvider({ children }: { children: ReactNode }) {
  const database = useLocalDatabase();
  const { personalSpaceId } = useLocalIdentity();
  const [notice, setNotice] = useState<{
    /** The expense or the repayment that Undo restores. */
    id: string;
    /** Whether it is a personal expense, which emptying the trash deletes. */
    personal: boolean;
    /** What Undo's name says was deleted: the expense's title, or "repayment" (LEDGER-378.1). */
    name: string;
    undo: () => void;
    shownAt: number;
    /** The notice's line: Moved to Trash, or Deleted from the group (LEDGER-73.3). */
    line: string;
  }>();
  const [screenReader, setScreenReader] = useState(false);
  const pending = useRef(new Set<string>());
  const mounted = useRef(false);

  useEffect(
    () =>
      subscribeToExpenses(database, (leftTrash) => {
        if (leftTrash?.size)
          setNotice((current) =>
            current && leftTrash.has(current.id) ? undefined : current,
          );
      }),
    [database],
  );

  useEffect(() => {
    mounted.current = true;
    let active = true;
    let changed = false;
    const subscription = AccessibilityInfo.addEventListener(
      'screenReaderChanged',
      (enabled) => {
        changed = true;
        setScreenReader(enabled);
        setNotice((current) =>
          current ? { ...current, shownAt: Date.now() } : undefined,
        );
      },
    );
    void AccessibilityInfo.isScreenReaderEnabled().then((enabled) => {
      if (active && !changed) setScreenReader(enabled);
    });
    return () => {
      active = false;
      mounted.current = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const remaining =
      notice.shownAt + (screenReader ? 15000 : 5000) - Date.now();
    const timeout = setTimeout(
      () => setNotice(undefined),
      Math.max(0, remaining),
    );
    return () => clearTimeout(timeout);
  }, [notice, screenReader]);

  /**
   * Runs one write of the trash at a time for `key`: whether it changed anything, or
   * `'failed'` when it could not be saved.
   */
  async function attempt(
    key: string,
    write: () => Promise<boolean>,
    committed: () => void,
  ) {
    // Native actions can arrive twice before React renders a disabled control.
    if (pending.current.has(key)) return false;
    pending.current.add(key);
    try {
      const changed = await write();
      if (changed && mounted.current) committed();
      return changed && mounted.current;
    } catch {
      return 'failed';
    } finally {
      pending.current.delete(key);
    }
  }

  /** Says that a change of the trash could not be saved (LEDGER-82.2, LEDGER-382.2). */
  function sayNotSaved() {
    if (mounted.current)
      Alert.alert(
        'Unable to Update Trash',
        'Your change could not be saved. Please try again.',
      );
  }

  async function update(
    key: string,
    write: () => Promise<boolean>,
    committed: () => void,
  ) {
    const changed = await attempt(key, write, committed);
    if (changed === 'failed') sayNotSaved();
    return changed === true;
  }

  function clearNotice(id?: string) {
    setNotice((current) => {
      const cleared = id === undefined ? current?.personal : current?.id === id;
      return cleared ? undefined : current;
    });
  }

  /**
   * The Undo of one notice. It ignores a press while an earlier press of it runs, the read
   * of whether the group became a read-only copy too, since `attempt` frees its key before
   * that read; and once a press has cleared the notice, it ignores the presses that land
   * before React takes the notice off the screen. Either would show the alert again
   * (LEDGER-391.3, LEDGER-392.3). A press that left the notice up, as a failed write does
   * (LEDGER-82.2, LEDGER-382.2), lets the next press run as a new Undo.
   */
  function undoOnce(press: () => Promise<boolean>) {
    let running = false;
    let cleared = false;
    async function run() {
      if (running || cleared) return;
      running = true;
      try {
        cleared = await press();
      } finally {
        running = false;
      }
    }
    return () => void run();
  }

  /**
   * Undo on a notice, which restores with `restore`; whether it cleared the notice. When
   * nothing was restored and `isCopy` reads that the group became a read-only copy after
   * the notice came up, the notice goes and one alert says that, with `cannotChange`, also
   * when the write failed: the copy is the reason, and trying again would not help
   * (LEDGER-391.3, LEDGER-392.3). A write that failed in any other group says so and
   * leaves the notice up (LEDGER-82.2, LEDGER-382.2).
   */
  async function undo(
    id: string,
    restore: () => Promise<boolean>,
    isCopy: () => Promise<unknown>,
    cannotChange: string,
  ) {
    const restored = await attempt(id, restore, () => clearNotice(id));
    if (restored === true) return true;
    const copy = await isCopy().catch(() => undefined);
    if (!copy || !mounted.current) {
      if (restored === 'failed') sayNotSaved();
      return false;
    }
    clearNotice(id);
    Alert.alert('Read-only Copy', cannotChange);
    return true;
  }

  const undoRepayment = (id: string) =>
    undo(
      id,
      async () =>
        (await setRepaymentTrashed(database, id, false)) !== undefined,
      async () => (await readRepayment(database, id))?.readOnly,
      "This group is a read-only copy. Repayments can't be changed.",
    );

  const undoExpense = (id: string) =>
    undo(
      id,
      () => restoreExpense(database, personalSpaceId, id),
      async () =>
        (
          await database.all(
            `SELECT 1 FROM expenses e JOIN sync_groups s ON s.groupId = e.spaceId
             WHERE e.id = ? AND s.readOnly IS NOT NULL`,
            [id],
          )
        ).length > 0,
      "This group is a read-only copy. Its expenses can't be changed.",
    );

  const actions: TrashActions = {
    move: (expense) => {
      let place: TrashedPlace | undefined;
      return update(
        expense.id,
        async () => {
          place = await moveExpenseToTrash(
            database,
            personalSpaceId,
            expense.id,
          );
          return place !== undefined;
        },
        () => {
          // A group expense names its group as it was called when it was saved (LEDGER-73.3).
          const group = place!.groupName;
          const [line, said] =
            group === undefined
              ? ['Moved to Trash', 'moved to Trash']
              : [`Deleted from ${group}`, `deleted from ${group}`];
          setNotice({
            id: expense.id,
            personal: expense.spaceId === personalSpaceId,
            name: expense.title,
            undo: undoOnce(() => undoExpense(expense.id)),
            shownAt: Date.now(),
            line,
          });
          AccessibilityInfo.announceForAccessibility(
            `${expense.title} ${said}. Undo available.`,
          );
        },
      );
    },
    restore: (id) =>
      update(
        id,
        () => restoreExpense(database, personalSpaceId, id),
        () => clearNotice(id),
      ),
    remove: (id) =>
      update(
        id ?? 'empty-trash',
        () => deleteTrashedExpenses(database, personalSpaceId, id),
        () => clearNotice(id),
      ),
    moveRepayment: (id) => {
      let group: string | undefined;
      return update(
        id,
        async () => {
          group = (await setRepaymentTrashed(database, id, true))?.groupName;
          return group !== undefined;
        },
        () => {
          setNotice({
            id,
            personal: false,
            name: 'repayment',
            undo: undoOnce(() => undoRepayment(id)),
            shownAt: Date.now(),
            line: `Deleted from ${group}`,
          });
          AccessibilityInfo.announceForAccessibility(
            `Repayment deleted from ${group}. Undo available.`,
          );
        },
      );
    },
    restoreRepayment: (id) =>
      update(
        id,
        async () =>
          (await setRepaymentTrashed(database, id, false)) !== undefined,
        () => clearNotice(id),
      ),
  };

  return (
    <TrashContext.Provider value={actions}>
      {children}
      {notice && (
        <BottomNotice
          message={notice.line}
          oneLine
          action={{
            label: 'Undo',
            accessibilityLabel: `Undo deletion of ${notice.name}`,
            onPress: notice.undo,
          }}
        />
      )}
    </TrashContext.Provider>
  );
}
