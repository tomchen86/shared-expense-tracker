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
type PushData = { kind: 'join-request'; groupId: string } | Decision;

// These messages need no text parameters. Group and invite IDs only route taps.
type Message = { code: 'request' | 'approval' | 'rejection'; parameters: [] };
type PendingPush = {
  recipients: PushRecipient[];
  message: Message;
  data: PushData;
};

const text: Record<
  Language,
  Record<Message['code'], { title: string; body: string }>
> = {
  en: {
    request: {
      title: 'Join Request',
      body: 'Someone wants to join your shared group.',
    },
    approval: {
      title: 'Request Approved',
      body: "You've joined the shared group.",
    },
    rejection: {
      title: 'Request Declined',
      body: "Your request to join wasn't approved.",
    },
  },
  'zh-Hant': {
    request: { title: '加入申請', body: '有人想加入你的共用群組。' },
    approval: { title: '申請已核准', body: '你已加入共用群組。' },
    rejection: { title: '申請遭拒', body: '你的加入申請未獲核准。' },
  },
};

/** Take the recipients in the transaction, and send only once the route sees it commit. */
export class JoinPush {
  private pending?: PendingPush;

  constructor(private readonly env: AppEnv['Bindings']) {}

  async toMembers(tx: ISql, groupId: string) {
    if (!this.env.expoAccessToken) return;
    const recipients = await tx<PushRecipient[]>`
      SELECT device_id, token, language FROM group_members JOIN push_tokens USING (device_id)
      WHERE group_id = ${groupId} ORDER BY device_id`;
    this.pending = {
      recipients,
      message: { code: 'request', parameters: [] },
      data: { kind: 'join-request', groupId },
    };
  }

  async toApplicant(tx: ISql, deviceId: string, data: Decision) {
    if (!this.env.expoAccessToken) return;
    const recipients = await tx<PushRecipient[]>`
      SELECT device_id, token, language FROM push_tokens WHERE device_id = ${deviceId}`;
    this.pending = {
      recipients,
      message: {
        code: data.kind === 'join-approved' ? 'approval' : 'rejection',
        parameters: [],
      },
      data,
    };
  }

  send() {
    const { sql, now, expoAccessToken, usage } = this.env;
    if (!expoAccessToken || !this.pending?.recipients.length) return;
    usage.afterAnswer(
      sendPush(sql, now, expoAccessToken, this.pending).catch(() => {
        // Expo's errors and the request itself may contain secrets.
        console.error('Could not send join notifications');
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
  { recipients, message, data }: PendingPush,
) {
  const messages = recipients.map(({ token, language }) => ({
    to: token,
    ...text[language][message.code],
    sound: 'default',
    priority: 'high',
    ttl: 604_800,
    channelId: 'join-requests',
    ...(data.kind === 'join-request' && { threadId: data.groupId }),
    data,
  }));
  const tickets = await expo(accessToken, 'send', messages);
  if (!Array.isArray(tickets) || tickets.length !== recipients.length) {
    throw new Error('Missing push tickets');
  }

  const time = now();
  await Promise.all(
    recipients.map(async ({ device_id, token }, index) => {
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
