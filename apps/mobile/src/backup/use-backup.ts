import { useRef, useState } from 'react';
import { Alert } from 'react-native';
import { storeWaitingPaymentsQuietly } from '../ledger/waiting-payments';
import { useLocalDatabase, useReplaceLocalData } from '../shell';
import type { Database } from '../storage';
import { pickFile, removePath } from '../storage/expo-files';
import { holdUntilLoaded } from '../sync/replacements';
import { untilInFront } from '../ui/back-in-app';
import { formatDay, shortTime } from '../ui/i18n/formats';
import { translate, type Translate } from '../ui/i18n';
import { currentLocale } from '../ui/i18n/current';
import { message as currentMessage } from '../ui/i18n/provider';
import { exportData } from './export';
import {
  importData,
  LeaveGroupsFirst,
  NewerExportFile,
  readExportFile,
  type ExportFileSummary,
} from './import';

const CANNOT_IMPORT = 'backup.importError';

export function exportedWhen(moment: Date | number, locale: string) {
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
  return translate(locale)('backup.when', {
    date: formatDay(moment, locale, timeZone),
    time: shortTime(moment, locale, timeZone),
  });
}

function describe(
  { exportedAt, groups, expenses, unsentLost, couldBeSent }: ExportFileSummary,
  locale: string,
) {
  const t = translate(locale);
  const summary = t('backup.summary', {
    when: exportedWhen(exportedAt, locale),
    groups,
    expenses,
  });
  if (!unsentLost) return summary;
  return [summary, lossWarning(unsentLost, couldBeSent, t)].join('\n\n');
}

// Include every lost change in the count. Reconnecting can send only those
// in shared ledgers this phone still belongs to (BACKUP-11.4).
function lossWarning(count: number, couldBeSent: number, t: Translate) {
  if (couldBeSent === 0)
    return count === 1
      ? t('backup.lost.one')
      : t('backup.lost.other', { count });
  if (count === 1) return t('backup.canSend.one');
  return couldBeSent < count
    ? t('backup.canSend.mixed', { count })
    : t('backup.canSend.other', { count });
}

export function listed(names: string[]) {
  if (names.length < 2) return names.join('');
  const t = translate(currentLocale());
  return t('backup.list', {
    others: names.slice(0, -1).join(t('common.listSeparator')),
    last: names.at(-1)!,
  });
}

/**
 * Asks whether to replace all the data, for an import or a move, once the user is in the
 * app. On Android an alert that shows by itself closes this question, which then counts as
 * "Cancel".
 *
 * Resolves with nothing on "Cancel". On "Replace" it resolves with the function to call
 * however the replacement ends: from the tap until then the payments that are recorded wait,
 * and are stored in the data that the phone then has (BACKUP-122.2).
 */
export async function confirmReplace(database: Database, message: string) {
  await untilInFront();
  return new Promise<(() => void) | undefined>((resolve) =>
    Alert.alert(
      currentMessage('backup.replaceTitle'),
      message,
      [
        {
          text: currentMessage('common.cancel'),
          style: 'cancel',
          onPress: () => resolve(undefined),
        },
        {
          text: currentMessage('backup.replace'),
          style: 'destructive',
          onPress: () => {
            const loaded = holdUntilLoaded(database);
            resolve(() => {
              loaded();
              storeWaitingPaymentsQuietly(database);
            });
          },
        },
      ],
      { onDismiss: () => resolve(undefined) },
    ),
  );
}

/**
 * Says that the file is not imported while the phone is in `groups`: the API would go on
 * counting it in groups its data no longer holds (BACKUP-28.1, BACKUP-115.1).
 */
function askToLeave(groups: string[]) {
  Alert.alert(
    currentMessage('backup.leaveFirst'),
    currentMessage(
      groups.length === 1 ? 'backup.leaveOne' : 'backup.leaveMany',
      { names: listed(groups) },
    ),
    [{ text: currentMessage('common.ok') }],
  );
}

/** Export Data and Import Data of the Settings root; `busy` while either is in progress. */
export function useBackup() {
  const database = useLocalDatabase();
  const replaceLocalData = useReplaceLocalData();

  const [busy, setBusy] = useState(false);
  const running = useRef(false);

  /** One export or import at a time, however fast the rows are pressed (BACKUP-8.1, BACKUP-22.1). */
  async function run(work: () => Promise<void>) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      await work();
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  /** Checks the picked file, asks, and replaces the local data; rejects when that is stopped or fails. */
  async function importPicked(file: string) {
    let summary: ExportFileSummary;
    try {
      summary = await readExportFile(database, file);
    } catch (error) {
      Alert.alert(
        currentMessage(CANNOT_IMPORT),
        error instanceof NewerExportFile
          ? currentMessage('backup.newer')
          : currentMessage('backup.damaged'),
        [{ text: currentMessage('common.ok') }],
      );
      return;
    }
    if (summary.memberOf.length > 0) return askToLeave(summary.memberOf);
    const letGo = await confirmReplace(
      database,
      describe(summary, currentLocale()),
    );
    if (!letGo) return;
    try {
      await importData(database, file, replaceLocalData);
    } finally {
      letGo();
    }
  }

  return {
    busy,
    exportData: () =>
      run(() =>
        exportData(database).catch(() =>
          Alert.alert(
            currentMessage('backup.exportError'),
            currentMessage('backup.exportFailed'),
            [{ text: currentMessage('common.ok') }],
          ),
        ),
      ),
    importData: () =>
      run(async () => {
        try {
          const file = await pickFile();
          if (file === undefined) return;
          try {
            await importPicked(file);
          } finally {
            await removePath(file).catch(() => undefined);
          }
        } catch (error) {
          if (error instanceof LeaveGroupsFirst)
            return askToLeave(error.groups);
          Alert.alert(
            currentMessage(CANNOT_IMPORT),
            currentMessage('backup.importFailed'),
            [{ text: currentMessage('common.ok') }],
          );
        }
      }),
  };
}
