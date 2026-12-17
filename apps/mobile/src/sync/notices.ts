import { currentLocale } from '../ui/i18n/current';
import { translate, type LabelKey } from '../ui/i18n';
import { toLocalDate } from '@shared-expense/domain';
import { formatExpenseDate } from '../ledger/format-date';
import type { Database, SqlExecutor } from '../storage';
import { notifyApplied } from './apply';
import { countGroupUnapplied } from './unapplied';

const UPDATE_NOTICE = 'sync.newer';
const FULL_NOTICE = 'sync.storage';
const WAITING_NOTICE = 'sync.behind';
const OFFLINE_NOTICE = 'sync.offline';
const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

/** The phone's clock when this ledger last received a page, including an empty page. */
export async function lastSyncedAt(database: SqlExecutor, groupId: string) {
  const [ledger] = await database.all<{ lastSyncedAt: number | null }>(
    'SELECT lastSyncedAt FROM sync_groups WHERE groupId = ? AND readOnly IS NULL',
    [groupId],
  );
  return ledger?.lastSyncedAt ?? null;
}

// A local calendar date, or no answer. Both are decided only when a sync ends and
// forgotten on restart (SYNC-315.1, SYNC-316.2).
const noAnswer = Symbol('no answer');
type EndNotice = string | typeof noAnswer;
const endNotices = new WeakMap<SqlExecutor, Map<string, EndNotice>>();

export async function recordSyncEnd(
  database: Database,
  groupId: string,
  unanswered: boolean,
) {
  const last = await lastSyncedAt(database, groupId);
  let next: EndNotice | undefined;
  if (last !== null && Date.now() - last >= THREE_DAYS_MS)
    next = toLocalDate(
      new Date(last),
      Intl.DateTimeFormat().resolvedOptions().timeZone,
    );
  else if (unanswered) next = noAnswer;

  const notices = endNotices.get(database) ?? new Map<string, EndNotice>();
  if (next === notices.get(groupId)) return;
  if (next === undefined) notices.delete(groupId);
  else notices.set(groupId, next);
  endNotices.set(database, notices);
  notifyApplied(database, groupId);
}

/** Read the facts once. They may still be on screen during a settings change. */
export async function readSyncStatus(database: SqlExecutor, groupId: string) {
  const [[ledger], unapplied] = await Promise.all([
    database.all<{
      waitsForUpdate: number;
      groupFull: number;
      waitsForSnapshot: number;
      snapshotNeedsUpdate: number;
    }>(
      `SELECT waitsForUpdate, groupFull, waitsForSnapshot,
              waitsForSnapshot AND snapshotNeedingUpdate IS NOT NULL AS snapshotNeedsUpdate
       FROM sync_groups WHERE groupId = ? AND readOnly IS NULL`,
      [groupId],
    ),
    countGroupUnapplied(database, groupId),
  ]);
  const reasons: (LabelKey | { lastSynced: string })[] = [];
  if (ledger) {
    if (ledger.waitsForUpdate || ledger.snapshotNeedsUpdate)
      reasons.push(UPDATE_NOTICE);
    if (ledger.groupFull) reasons.push(FULL_NOTICE);
    if (ledger.waitsForSnapshot) {
      if (!ledger.snapshotNeedsUpdate) reasons.push(WAITING_NOTICE);
    } else {
      const ended = endNotices.get(database)?.get(groupId);
      if (ended === noAnswer) reasons.push(OFFLINE_NOTICE);
      else if (ended) reasons.push({ lastSynced: ended });
    }
  }
  return { reasons, unapplied };
}

export function syncNoticesIn(
  { reasons, unapplied }: Awaited<ReturnType<typeof readSyncStatus>>,
  locale: string,
) {
  const t = translate(locale);
  const lines = reasons.map((reason) =>
    typeof reason === 'string'
      ? t(reason)
      : t('sync.last', { date: formatExpenseDate(reason.lastSynced, locale) }),
  );
  return { lines, unapplied };
}

/** The sync loop's one-shot view of a ledger's notices. */
export async function readSyncNotices(
  database: SqlExecutor,
  groupId: string,
  locale?: string,
) {
  return syncNoticesIn(
    await readSyncStatus(database, groupId),
    locale ?? currentLocale(),
  );
}
