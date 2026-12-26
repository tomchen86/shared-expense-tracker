import type { Translate } from '../ui/i18n';
import { message as currentMessage, useMessages } from '../ui/i18n/provider';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AccessibilityInfo, Alert } from 'react-native';
import { useLocalDatabase, useLocalIdentity } from '../shell';
import type { SqlExecutor } from '../storage';
import { BottomNotice } from '../ui/bottom-notice';
import { subscribeToExpenses, type Expense } from './expenses';
import {
  dismissPayment,
  takeDismissalBack,
  type PendingPayment,
} from './pending-payments';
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
  /** Dismisses the payment, with the Undo notice (LEDGER-742.1, LEDGER-744.1). */
  dismissPayment: (payment: PendingPayment) => Promise<boolean>;
}

const TrashContext = createContext<TrashActions | null>(null);

/** The row that Undo changes, by what the notice is of. Without it there is nothing to undo. */
const TO_UNDO = {
  expense: 'expenses WHERE id = ? AND trashOrder IS NOT NULL',
  repayment: 'repayments WHERE id = ? AND trashOrder IS NOT NULL',
  payment: 'dismissed_payments WHERE recordedPaymentId = ?',
};

interface Notice {
  /** The expense or the repayment that Undo restores, or the payment that it shows again. */
  id: string;
  of: keyof typeof TO_UNDO;
  /** Whether it is a personal expense, which emptying the trash deletes. */
  personal: boolean;
  /** The title in Undo's name: the expense's, or the payment's if it has one. */
  name?: string;
  undo: () => void;
  shownAt: number;
  /** The notice's line: Moved to Trash, or Deleted from the group (LEDGER-73.3). */
  group?: string;
}

/** Whether the notice's expense or repayment is still in a trash, or its payment still dismissed. */
async function canUndo(database: SqlExecutor, notice: Notice) {
  const [row] = await database.all(`SELECT 1 FROM ${TO_UNDO[notice.of]}`, [
    notice.id,
  ]);
  return row !== undefined;
}

/** The accessibility label of the notice's Undo (LEDGER-73.3, LEDGER-378.1, LEDGER-744.1). */
function undoName({ of, name }: Notice, t: Translate) {
  if (of === 'payment')
    return name === undefined
      ? t('ledger.undoDismissalNameless')
      : t('ledger.undoDismissal', { title: name });
  return name === undefined
    ? t('trash.undoRepayment')
    : t('trash.undoNamed', { name });
}

export function useTrashActions() {
  const actions = useContext(TrashContext);
  if (!actions) throw new Error('TrashProvider is missing');
  return actions;
}

export function TrashProvider({ children }: { children: ReactNode }) {
  const t = useMessages();

  const database = useLocalDatabase();
  const { personalSpaceId } = useLocalIdentity();
  const [notice, setNotice] = useState<Notice>();
  const [screenReader, setScreenReader] = useState(false);
  const pending = useRef(new Set<string>());
  const mounted = useRef(false);
  const shownNotice = useRef<Notice>(undefined);

  /**
   * The notice goes at once when what it would restore is no longer stored on this phone,
   * or no longer in its trash, or its payment no longer dismissed, whatever did that but its own
   * Undo: an applied event, Delete Copy, a sync's start or a snapshot (LEDGER-413.2, SYNC-44.1,
   * SYNC-389.3). So it is read again on each change of the expenses and repayments, and once as
   * the notice comes up, in case that change came before this provider knew of the notice.
   */
  const closeIfGone = useCallback(
    (shown: Notice) => {
      // The same notice keeps its Undo when a screen reader's change shows it again.
      const close = () =>
        setNotice((current) =>
          current?.undo === shown.undo ? undefined : current,
        );
      void canUndo(database, shown).then(
        (kept) => kept || close(),
        () => undefined,
      );
    },
    [database],
  );

  useEffect(
    () =>
      subscribeToExpenses(database, (leftTrash) => {
        if (leftTrash?.size)
          setNotice((current) =>
            current && leftTrash.has(current.id) ? undefined : current,
          );
        if (shownNotice.current) closeIfGone(shownNotice.current);
      }),
    [database, closeIfGone],
  );

  useEffect(() => {
    shownNotice.current = notice;
    if (notice) closeIfGone(notice);
  }, [notice, closeIfGone]);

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
   * Says that a change of the trash, or of a payment, could not be saved (LEDGER-82.2,
   * LEDGER-382.2, LEDGER-746.1); false, as nothing changed.
   */
  function sayNotSaved(title: 'trash.updateError' | 'ledger.paymentError') {
    if (mounted.current)
      Alert.alert(currentMessage(title), currentMessage('common.saveFailed'), [
        { text: currentMessage('common.ok') },
      ]);
    return false;
  }
  const notSaved = () => sayNotSaved('trash.updateError');

  const update = (
    key: string,
    write: () => Promise<boolean>,
    committed: () => void,
  ) => attempt(key, write, committed).catch(notSaved);

  /** The same for a change of what became of the payment. */
  const updatePayment = (
    { id }: PendingPayment,
    write: () => Promise<boolean>,
    committed: () => void,
  ) =>
    attempt(id, write, committed).catch(() =>
      sayNotSaved('ledger.paymentError'),
    );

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
      currentMessage('groups.copyTitle'),
      currentMessage('repayments.cannotChange'),
      [{ text: currentMessage('common.ok') }],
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
      currentMessage('groups.copyTitle'),
      currentMessage('ledger.copy'),
      [{ text: currentMessage('common.ok') }],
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
          setNotice({
            id: expense.id,
            of: 'expense',
            personal: expense.spaceId === personalSpaceId,
            name: expense.title,
            undo: undoOnce(() => undoExpense(expense.id)),
            shownAt: Date.now(),
            group,
          });
          AccessibilityInfo.announceForAccessibility(
            group === undefined
              ? currentMessage('trash.spokenMoved', { title: expense.title })
              : currentMessage('trash.spokenDeleted', {
                  title: expense.title,
                  group,
                }),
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
            of: 'repayment',
            personal: false,
            name: undefined,
            undo: undoOnce(() => undoRepayment(id)),
            shownAt: Date.now(),
            group,
          });
          AccessibilityInfo.announceForAccessibility(
            currentMessage('trash.repaymentDeleted', { group: group! }),
          );
        },
      );
    },
    restoreRepayment: (id) => restoringRepayment(id).catch(notSaved),
    dismissPayment: (payment) => {
      const { id, title } = payment;
      return updatePayment(
        payment,
        () => dismissPayment(database, payment),
        () => {
          setNotice({
            id,
            of: 'payment',
            personal: false,
            name: title ?? undefined,
            undo: undoOnce(() =>
              updatePayment(
                payment,
                () => takeDismissalBack(database, payment).then(() => true),
                () => clearNotice(id),
              ),
            ),
            shownAt: Date.now(),
          });
          AccessibilityInfo.announceForAccessibility(
            title === null
              ? currentMessage('ledger.spokenDismissedNameless')
              : currentMessage('ledger.spokenDismissed', { title }),
          );
        },
      );
    },
  };

  return (
    <TrashContext.Provider value={actions}>
      {children}
      {notice && (
        <BottomNotice
          message={
            notice.of === 'payment'
              ? t('ledger.dismissed')
              : notice.group === undefined
                ? t('trash.moved')
                : t('trash.deletedFrom', { group: notice.group })
          }
          oneLine
          action={{
            label: t('trash.undo'),
            accessibilityLabel: undoName(notice, t),
            onPress: notice.undo,
          }}
        />
      )}
    </TrashContext.Provider>
  );
}
