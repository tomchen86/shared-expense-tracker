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
   * Runs `write`, one at a time for `key`, and then `committed` if it changed anything;
   * whether it did. Rejects when the change could not be saved.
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
    } finally {
      pending.current.delete(key);
    }
  }

  /**
   * Says that a change of the trash could not be saved (LEDGER-82.2, LEDGER-382.2); false,
   * as nothing changed.
   */
  function notSaved() {
    if (mounted.current)
      Alert.alert(
        'Unable to Update Trash',
        'Your change could not be saved. Please try again.',
      );
    return false;
  }

  const update = (
    key: string,
    write: () => Promise<boolean>,
    committed: () => void,
  ) => attempt(key, write, committed).catch(notSaved);

  function clearNotice(id?: string) {
    setNotice((current) => {
      const cleared = id === undefined ? current?.personal : current?.id === id;
      return cleared ? undefined : current;
    });
  }

  /** Restores the expense, without a word when that cannot be saved: `attempt` rejects. */
  const restoring = (id: string) =>
    attempt(
      id,
      () => restoreExpense(database, personalSpaceId, id),
      () => clearNotice(id),
    );

  /** Restores the repayment, as `restoring` does an expense. */
  const restoringRepayment = (id: string) =>
    attempt(
      id,
      async () =>
        (await setRepaymentTrashed(database, id, false)) !== undefined,
      () => clearNotice(id),
    );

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
   * Undo on a repayment's notice; whether it cleared the notice. When nothing was restored
   * and its group became a read-only copy after the notice came up, the notice goes and one
   * alert says why, also when the write failed: the copy is the reason, and trying again
   * would not help (LEDGER-391.3). In any other group, a write that failed says so and
   * leaves the notice up (LEDGER-382.2).
   */
  async function undoRepayment(id: string) {
    const restored = restoringRepayment(id);
    if (await restored.catch(() => false)) return true;
    const now = await readRepayment(database, id).catch(() => undefined);
    if (!now?.readOnly || !mounted.current) return restored.catch(notSaved);
    clearNotice(id);
    Alert.alert(
      'Read-only Copy',
      "This group is a read-only copy. Repayments can't be changed.",
    );
    return true;
  }

  /**
   * Undo on an expense's notice: on a read-only copy, and after a write that failed, as
   * undoRepayment does (LEDGER-392.3, LEDGER-82.2).
   */
  async function undoExpense(id: string) {
    const restored = restoring(id);
    if (await restored.catch(() => false)) return true;
    const [copy] = await database
      .all(
        `SELECT 1 FROM expenses e JOIN sync_groups s ON s.groupId = e.spaceId
         WHERE e.id = ? AND s.readOnly IS NOT NULL`,
        [id],
      )
      .catch(() => []);
    if (!copy || !mounted.current) return restored.catch(notSaved);
    clearNotice(id);
    Alert.alert(
      'Read-only Copy',
      "This group is a read-only copy. Its expenses can't be changed.",
    );
    return true;
  }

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
    restore: (id) => restoring(id).catch(notSaved),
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
    restoreRepayment: (id) => restoringRepayment(id).catch(notSaved),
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
