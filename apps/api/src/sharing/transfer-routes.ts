import {
  FINISH_TRANSFER_SHARED_REFUSAL_STATUS,
  REFUSAL_STATUS,
  TRANSFER_CHUNK_COUNT_LIMIT,
  TRANSFER_REFUSAL_STATUS,
  isFinishTransferRequest,
  isTransferId,
  isUploadTransferChunkRequest,
} from '@shared-expense/domain/api';
import { Hono, type Context } from 'hono';
import type { AppEnv } from '../app';
import { jsonOf } from './signed-requests';
import {
  finishTransfer,
  readTransfer,
  uploadTransferChunk,
  type TransferApiRefusal,
} from './transfers';

const STATUS = {
  request: REFUSAL_STATUS.request,
  ...TRANSFER_REFUSAL_STATUS,
  ...FINISH_TRANSFER_SHARED_REFUSAL_STATUS,
};

// What a transfer answers changes with every chunk and finish: nothing caches it.
const NO_STORE = { 'Cache-Control': 'no-store' };

function answer(body: object | TransferApiRefusal) {
  return Response.json(body, {
    status: 'error' in body ? STATUS[(body as TransferApiRefusal).error] : 200,
    headers: NO_STORE,
  });
}

const REQUEST = { error: 'request' } as const;

// A chunk's index in decimal, with no sign, point or leading zero (SHARING-319.1).
const INDEX = /^(0|[1-9][0-9]{0,2})$/;

/** The transfer ID and chunk index of a path with no query; undefined when either is wrong. */
function target(c: Context<AppEnv>) {
  const { transferId, index } = c.req.param() as {
    transferId: string;
    index?: string;
  };
  if (!isTransferId(transferId) || c.req.url.includes('?')) return;
  if (index === undefined) return { transferId, index: undefined };
  const number = Number(index);
  if (!INDEX.test(index) || number >= TRANSFER_CHUNK_COUNT_LIMIT) return;
  return { transferId, index: number };
}

/**
 * The transfer routes (ADR-0048). They run after signature verification, and each checks
 * how its request is written before it looks up a transfer. Hono brings a HEAD to a GET
 * route; it goes on like a request for a path with no route (SHARING-336.1).
 */
export const transferRoutes = new Hono<AppEnv>()
  .get('/transfers/:transferId', async (c, next) => {
    if (c.req.method !== 'GET') return next();
    const found = target(c);
    if (!found) return answer(REQUEST);
    return answer(
      await readTransfer(
        c.env.sql,
        found.transferId,
        c.var.deviceId,
        undefined,
        c.env.now(),
      ),
    );
  })
  .get('/transfers/:transferId/chunks/:index', async (c, next) => {
    if (c.req.method !== 'GET') return next();
    const found = target(c);
    if (!found) return answer(REQUEST);
    return answer(
      await readTransfer(
        c.env.sql,
        found.transferId,
        c.var.deviceId,
        found.index,
        c.env.now(),
      ),
    );
  })
  .put('/transfers/:transferId/chunks/:index', async (c) => {
    const found = target(c);
    const upload = jsonOf(new Uint8Array(await c.req.arrayBuffer()));
    if (!found || !isUploadTransferChunkRequest(upload)) {
      return answer(REQUEST);
    }
    return answer(
      await uploadTransferChunk(
        c.env.sql,
        found.transferId,
        found.index!,
        c.var.deviceId,
        upload,
        c.env.now,
      ),
    );
  })
  .post('/transfers/:transferId/finish', async (c) => {
    const found = target(c);
    const finish = jsonOf(new Uint8Array(await c.req.arrayBuffer()));
    if (!found || !isFinishTransferRequest(finish)) return answer(REQUEST);
    return answer(
      await finishTransfer(
        c.env.sql,
        found.transferId,
        c.var.deviceId,
        finish,
        c.env.now,
      ),
    );
  });
