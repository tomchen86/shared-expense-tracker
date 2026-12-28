import type { InsightChartPreference } from '@shared-expense/domain';
import { createUuid, type SqlExecutor } from '../storage';
import type { AppearanceOption } from '../ui/appearance';

export interface LocalIdentity {
  userId: string;
  personalSpaceId: string;
  personalParticipantId: string;
  name: string;
}

export async function saveLocalName(
  database: SqlExecutor,
  name: string,
): Promise<void> {
  await database.run('UPDATE local_identity SET name = ? WHERE singleton = 1', [
    name,
  ]);
}

export async function readLocalAppearance(
  executor: SqlExecutor,
): Promise<AppearanceOption> {
  const [row] = await executor.all<{ appearance: AppearanceOption }>(
    'SELECT appearance FROM local_identity WHERE singleton = 1',
  );
  return row ? row.appearance : 'system';
}

export async function saveLocalAppearance(
  database: SqlExecutor,
  appearance: AppearanceOption,
): Promise<void> {
  await database.run(
    'UPDATE local_identity SET appearance = ? WHERE singleton = 1',
    [appearance],
  );
}

/** The chart type both Insights use (INSIGHTS-26.2). */
export async function readLocalChartType(
  executor: SqlExecutor,
): Promise<InsightChartPreference> {
  const [row] = await executor.all<{ chartType: InsightChartPreference }>(
    'SELECT chartType FROM local_identity WHERE singleton = 1',
  );
  return row ? row.chartType : 'auto';
}

export async function saveLocalChartType(
  database: SqlExecutor,
  chartType: InsightChartPreference,
): Promise<void> {
  await database.run(
    'UPDATE local_identity SET chartType = ? WHERE singleton = 1',
    [chartType],
  );
}

/** Whether New Expense offers to scan a receipt (SHELL-110.1). */
export async function readLocalScanSetting(
  executor: SqlExecutor,
): Promise<boolean> {
  const [row] = await executor.all<{ scansReceipts: number }>(
    'SELECT scansReceipts FROM local_identity WHERE singleton = 1',
  );
  return row?.scansReceipts === 1;
}

export async function saveLocalScanSetting(
  database: SqlExecutor,
  scansReceipts: boolean,
): Promise<void> {
  await database.run(
    'UPDATE local_identity SET scansReceipts = ? WHERE singleton = 1',
    [Number(scansReceipts)],
  );
}

/** The hints. The phone keeps for each whether it has shown, so that it shows once (LEDGER-672.3). */
export type Hint =
  /** That + can be held (LEDGER-670.2). */
  | 'add'
  /** That New Expense's scan button can be held (LEDGER-671.2). */
  | 'scan'
  /** How to add the first expense (LEDGER-770.1). */
  | 'firstExpense'
  /** What scanning a receipt does (LEDGER-772.1). */
  | 'firstScan'
  /** Where to invite somebody to a group (GROUPS-225.1). */
  | 'invite'
  /** What a tap on the total above the expense list opens (LEDGER-773.1). */
  | 'insights';

/** Which of the hints have shown (LEDGER-672.3). */
export async function readLocalHintsShown(
  executor: SqlExecutor,
): Promise<Record<Hint, boolean>> {
  const [row] = await executor.all<Record<`${Hint}HintShown`, number>>(
    `SELECT addHintShown, scanHintShown, firstExpenseHintShown, firstScanHintShown, inviteHintShown,
       insightsHintShown
     FROM local_identity WHERE singleton = 1`,
  );
  return {
    add: row?.addHintShown === 1,
    scan: row?.scanHintShown === 1,
    firstExpense: row?.firstExpenseHintShown === 1,
    firstScan: row?.firstScanHintShown === 1,
    invite: row?.inviteHintShown === 1,
    insights: row?.insightsHintShown === 1,
  };
}

export async function saveLocalHintShown(
  database: SqlExecutor,
  hint: Hint,
): Promise<void> {
  await database.run(
    `UPDATE local_identity SET ${hint}HintShown = 1 WHERE singleton = 1`,
  );
}

export async function ensureLocalIdentity(
  transaction: SqlExecutor,
): Promise<LocalIdentity> {
  const [existing] = await transaction.all<LocalIdentity>(
    'SELECT userId, personalSpaceId, personalParticipantId, name FROM local_identity WHERE singleton = 1',
  );
  if (existing) return existing;

  const ids = new Set<string>();
  while (ids.size < 3) ids.add(await createUuid(transaction));
  const [userId, personalSpaceId, personalParticipantId] = [...ids];
  await transaction.run(
    'INSERT INTO local_identity (singleton, userId, personalSpaceId, personalParticipantId, name) VALUES (1, ?, ?, ?, ?)',
    [userId, personalSpaceId, personalParticipantId, ''],
  );
  return { userId, personalSpaceId, personalParticipantId, name: '' };
}
