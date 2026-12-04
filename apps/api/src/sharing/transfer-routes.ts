import {
  FINISH_TRANSFER_SHARED_REFUSAL_STATUS,
  REFUSAL_STATUS,
  TRANSFER_REFUSAL_STATUS,
  isApproveTransferRequest,
  isFinishTransferRequest,
  isTransferId,
} from '@shared-expense/domain/api';
import { Hono, type Context } from 'hono';
import type { AppEnv } from '../app';
import { RoomNews } from '../sync/room-news';
import { jsonOf } from './signed-requests';
import {
  approveTransfer,
  finishTransfer,
  openTransfer,
  transferRoomSide,
  type TransferApiRefusal,
} from './transfers';

const STATUS = {
  request: REFUSAL_STATUS.request,
  ...TRANSFER_REFUSAL_STATUS,
  ...FINISH_TRANSFER_SHARED_REFUSAL_STATUS,
};

// What a transfer answers changes with every approval and finish: nothing caches it.
const NO_STORE = { 'Cache-Control': 'no-store' };

function answer(body: object | TransferApiRefusal) {
  return Response.json(body, {
    status: 'error' in body ? STATUS[(body as TransferApiRefusal).error] : 200,
    headers: NO_STORE,
  });
}

const REQUEST = { error: 'request' } as const;

/** The transfer ID of a path with no query; undefined when either is wrong (SHARING-319.2). */
function target(c: Context<AppEnv>): string | undefined {
  const transferId = c.req.param('transferId');
  if (isTransferId(transferId) && !c.req.url.includes('?')) return transferId;
}

/**
 * The transfer routes (ADR-0051). They run after signature verification, and each checks
 * how its request is written before it looks up a transfer. Hono brings a HEAD to a GET
 * route; it goes on like a request for a path with no route (SHARING-336.2).
 */
export const transferRoutes = new Hono<AppEnv>()
  .put('/transfers/:transferId', async (c) => {
    const transferId = target(c);
    const body = await c.req.arrayBuffer();
    if (!transferId || body.byteLength > 0) return answer(REQUEST);
    return answer(
      await openTransfer(c.env.sql, transferId, c.var.deviceId, c.env.now),
    );
  })
  .post('/transfers/:transferId/approval', async (c) => {
    const transferId = target(c);
    const approval = jsonOf(new Uint8Array(await c.req.arrayBuffer()));
    if (!transferId || !isApproveTransferRequest(approval)) {
      return answer(REQUEST);
    }
    return answer(
      await approveTransfer(
        c.env.sql,
        transferId,
        c.var.deviceId,
        approval,
        c.env.now,
      ),
    );
  })
  .get('/transfers/:transferId/socket', async (c, next) => {
    if (c.req.method !== 'GET') return next();
    const transferId = target(c);
    if (!transferId || c.req.header('upgrade')?.toLowerCase() !== 'websocket') {
      return answer(REQUEST);
    }
    const side = await transferRoomSide(
      c.env.sql,
      transferId,
      c.var.deviceId,
      c.env.now(),
    );
    if (typeof side !== 'string') return answer(side);
    // The room is named after its transfer, and answers for itself from here on: who
    // is connected is only known there (SHARING-369.1).
    return c.env.rooms.join(transferId, side, c.req.raw);
  })
  .post('/transfers/:transferId/finish', async (c) => {
    const transferId = target(c);
    const finish = jsonOf(new Uint8Array(await c.req.arrayBuffer()));
    if (!transferId || !isFinishTransferRequest(finish)) return answer(REQUEST);
    const news = new RoomNews();
    const finished = await finishTransfer(
      c.env.sql,
      transferId,
      c.var.deviceId,
      finish,
      c.env.now,
      news,
    );
    await news.tell(c.env.rooms);
    return answer(finished);
  });
