import type { AddedKind } from '@shared-expense/domain/api';
import type { ISql } from 'postgres';
import type { AppEnv } from '../app';
import type { Sql } from '../database/connect';

type Language = 'en' | 'zh-Hant';
export type PushRecipient = {
  device_id: string;
  token: string;
  language: Language;
};
type Decision = { kind: 'join-approved' | 'join-declined'; code: string };
/** What a message carries: its kind, and the group or the invite a tap on it opens. */
type PushData =
  | { kind: 'join-request' | 'new-expense' | 'new-repayment'; groupId: string }
  | Decision;
type Message = { recipient: PushRecipient; data: PushData };

/** The shortest time between two pushes of one kind to a phone for a group (SHARING-452.1). */
const PUSH_INTERVAL_MS = 60_000;

// The texts take no parameters: the API knows no name, amount or number to put in them.
const text: Record<
  Language,
  Record<PushData['kind'], { title: string; body: string }>
> = {
  en: {
    'join-request': {
      title: 'Join Request',
      body: 'Someone wants to join your shared group.',
    },
    'join-approved': {
      title: 'Request Approved',
      body: "You've joined the shared group.",
    },
    'join-declined': {
      title: 'Request Declined',
      body: "Your request to join wasn't approved.",
    },
    'new-expense': {
      title: 'New Expense',
      body: "There's a new expense in your shared group.",
    },
    'new-repayment': {
      title: 'Repayment',
      body: "There's a new repayment in your shared group.",
    },
  },
  'zh-Hant': {
    'join-request': {
      title: '加入申請',
      body: '有人想加入你的共用群組。',
    },
    'join-approved': { title: '申請已核准', body: '你已加入共用群組。' },
    'join-declined': { title: '申請遭拒', body: '你的加入申請未獲核准。' },
    'new-expense': { title: '新支出', body: '你的共用群組有新的支出。' },
    'new-repayment': { title: '還款', body: '你的共用群組有新的還款。' },
  },
};

/** The Android notification category of each kind. The phone makes all three (SHARING-468.1). */
const category: Record<PushData['kind'], string> = {
  'join-request': 'join-requests',
  'join-approved': 'join-requests',
  'join-declined': 'join-requests',
  'new-expense': 'new-expenses',
  'new-repayment': 'repayments',
};

/** What is pushed for a kind of record, and a member phone's columns for it (sharing/0014). */
const pushOf = {
  expense: {
    kind: 'new-expense',
    setting: 'notify_expenses',
    pushedAt: 'expense_pushed_at_ms',
  },
  repayment: {
    kind: 'new-repayment',
    setting: 'notify_repayments',
    pushedAt: 'repayment_pushed_at_ms',
  },
} as const;

/**
 * What a request will push once it has stored what it stores (ADR-0068): the code that
 * writes takes the recipients in its transaction, and the route sends after the commit.
 */
export class PushNews {
  private readonly messages: Message[] = [];

  constructor(private readonly env: AppEnv['Bindings']) {}

  private add(recipients: PushRecipient[], data: PushData) {
    this.messages.push(...recipients.map((recipient) => ({ recipient, data })));
  }

  /** A request to join, to the member phones that have those on in the group (SHARING-401.3). */
  async toMembers(tx: ISql, groupId: string) {
    if (!this.env.expoAccessToken) return;
    const recipients = await tx<PushRecipient[]>`
      SELECT device_id, token, language FROM group_members JOIN push_tokens USING (device_id)
      WHERE group_id = ${groupId} AND notify_join_requests ORDER BY device_id`;
    this.add(recipients, { kind: 'join-request', groupId });
  }

  async toApplicant(tx: ISql, deviceId: string, data: Decision) {
    if (!this.env.expoAccessToken) return;
    const recipients = await tx<PushRecipient[]>`
      SELECT device_id, token, language FROM push_tokens WHERE device_id = ${deviceId}`;
    this.add(recipients, data);
  }

  /**
   * Each kind an upload adds, to the group's other member phones that have the kind on
   * there and were sent none for a minute (SHARING-450.1, SHARING-452.1). The statement
   * that finds those phones records the upload's time for them. The upload holds the
   * group's row until it commits, so the next one judges by the time recorded here.
   */
  async toOtherMembers(
    tx: ISql,
    upload: { groupId: string; deviceId: string; now: number },
    added: readonly AddedKind[],
  ) {
    if (!this.env.expoAccessToken) return;
    const { groupId, deviceId, now } = upload;
    for (const adds of added) {
      const { kind, setting, pushedAt } = pushOf[adds];
      const recipients = await tx<PushRecipient[]>`
        UPDATE group_members m SET ${tx(pushedAt)} = ${now}
        FROM push_tokens t
        WHERE m.group_id = ${groupId} AND m.device_id <> ${deviceId}
          AND t.device_id = m.device_id AND m.${tx(setting)}
          AND coalesce(m.${tx(pushedAt)} <= ${now - PUSH_INTERVAL_MS}, true)
        RETURNING t.device_id, t.token, t.language`;
      this.add(recipients, { kind, groupId });
    }
  }

  send() {
    const { sql, now, expoAccessToken, usage } = this.env;
    if (!expoAccessToken || !this.messages.length) return;
    usage.afterAnswer(
      sendPush(sql, now, expoAccessToken, this.messages).catch(() => {
        // Expo's errors and the request itself may contain secrets.
        console.error('Could not send notifications');
      }),
    );
  }
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function notRegistered(value: unknown) {
  return (
    record(value) &&
    value.status === 'error' &&
    record(value.details) &&
    value.details.error === 'DeviceNotRegistered'
  );
}

/** A single attempt, with the deadline covering the body too. */
async function expo(
  accessToken: string,
  operation: 'send' | 'getReceipts',
  body: unknown,
) {
  const abort = new AbortController();
  let timer: ReturnType<typeof setTimeout>;
  const deadline = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => {
      abort.abort();
      resolve(undefined);
    }, 5_000);
  });
  try {
    const request = fetch(`https://exp.host/--/api/v2/push/${operation}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      // workerd supports manual redirects. Reject the 3xx below without forwarding credentials.
      redirect: 'manual',
      signal: abort.signal,
    }).then(async (answer) => {
      if (answer.status !== 200) {
        await answer.body?.cancel();
        return undefined;
      }
      const result: unknown = await answer.json();
      return record(result) ? result.data : undefined;
    });
    return await Promise.race([request, deadline]);
  } finally {
    clearTimeout(timer!);
  }
}

async function sendPush(
  sql: Sql,
  now: () => number,
  accessToken: string,
  messages: readonly Message[],
) {
  const tickets = await expo(
    accessToken,
    'send',
    messages.map(({ recipient: { token, language }, data }) => ({
      to: token,
      ...text[language][data.kind],
      sound: 'default',
      priority: 'high',
      ttl: 604_800,
      channelId: category[data.kind],
      ...('groupId' in data && { threadId: data.groupId }),
      data,
    })),
  );
  if (!Array.isArray(tickets) || tickets.length !== messages.length) {
    throw new Error('Missing push tickets');
  }

  const time = now();
  await Promise.all(
    messages.map(async ({ recipient: { device_id, token } }, index) => {
      const ticket: unknown = tickets[index];
      if (notRegistered(ticket)) {
        await sql`DELETE FROM push_tokens WHERE device_id = ${device_id} AND token = ${token}`;
      } else if (
        record(ticket) &&
        ticket.status === 'ok' &&
        typeof ticket.id === 'string' &&
        ticket.id.length > 0 &&
        ticket.id.length <= 100
      ) {
        // The token may have changed during the send. Hold the matching row until
        // the insert commits, so a later change takes this ticket with it.
        await sql`
          INSERT INTO push_tickets (id, device_id, accepted_at_ms)
          SELECT ${ticket.id}, device_id, ${time} FROM push_tokens
          WHERE device_id = ${device_id} AND token = ${token} FOR KEY SHARE
          ON CONFLICT (id) DO NOTHING`;
      }
    }),
  );
}

const RECEIPT_BATCH = 1_000;
const DAY_MS = 86_400_000;

export async function checkPushReceipts(
  sql: Sql,
  accessToken: string | undefined,
  now: number,
) {
  const tickets = await sql<{ id: string }[]>`SELECT id FROM push_tickets`;
  let failed = false;
  for (let start = 0; start < tickets.length; start += RECEIPT_BATCH) {
    const ids = tickets.slice(start, start + RECEIPT_BATCH).map(({ id }) => id);
    const receipts = accessToken
      ? await expo(accessToken, 'getReceipts', { ids }).catch(() => undefined)
      : undefined;
    if (!record(receipts)) {
      failed = true;
      continue;
    }
    const answered = ids.filter((id) => Object.hasOwn(receipts, id));
    if (!answered.length) continue;
    const invalid = answered.filter((id) => notRegistered(receipts[id]));
    await sql.begin('isolation level read committed', async (tx) => {
      // A token change deletes the old row and its tickets. Match the ticket
      // in this DELETE itself, never a device ID remembered across the fetch.
      if (invalid.length) {
        // Match the lock order of a hand-over, then recheck the tickets in case
        // one disappeared while we waited for its token row.
        await tx`SELECT device_id FROM push_tokens WHERE device_id IN (
          SELECT device_id FROM push_tickets WHERE id IN ${tx(invalid)}
        ) ORDER BY device_id FOR UPDATE`;
        await tx`DELETE FROM push_tokens WHERE device_id IN (
          SELECT device_id FROM push_tickets WHERE id IN ${tx(invalid)}
        )`;
      }
      await tx`DELETE FROM push_tickets WHERE id IN ${tx(answered)}`;
    });
  }
  if (tickets.length)
    await sql`DELETE FROM push_tickets WHERE accepted_at_ms < ${now - DAY_MS}`;
  if (failed) throw new Error('Could not check push receipts');
}
