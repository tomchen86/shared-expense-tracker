// A phone's device identity, and the requests it signs for the API
// (docs/specs/sharing/spec.md, ADR-0015). No screen is here: the features that create
// or join a shared ledger call these.
export { apiUrl } from './api-address';
export { sendApiRequest } from './api-request';
export type { ApiRequest, ApiResult } from './api-request';
export {
  readClockOffsetMs,
  readCorrectedTime,
  readDeviceIdentity,
  SEED_OPTIONS,
} from './device-identity';
export type { DeviceIdentity } from './device-identity';
// Inviting, asking to join and answering a request, for callers outside this folder.
export { prepareInvite, type InviteResult } from './invites';
export {
  sendJoinRequest,
  listJoinRequests,
  type JoinRequest,
} from './join-requests';
export {
  approveJoinRequest,
  askJoinResult,
  listReceivedJoinRequests,
  rejectJoinRequest,
  type ApproveResult,
  type CannotApprove,
  type JoinResult,
  type ReceivedJoinRequest,
  type RejectResult,
} from './join-decisions';
// Removing a member's phones and leaving, for callers outside this folder.
export {
  leaveSharedGroup,
  removeMemberDevices,
  type LeaveResult,
  type RemoveResult,
} from './removal';
// Moving to a new phone from the QR code it shows, for callers outside this folder.
export {
  receiveMove,
  sendMove,
  type ReceiveMoveResult,
  type ReceiveMoveSteps,
  type SendMoveResult,
  type SendMoveSteps,
} from './move';
// Moving to a new phone with a transfer code, for callers outside this folder.
export {
  createTransferCode,
  moveWithTransferCode,
  type CreateTransferCodeResult,
  type MoveResult,
  type TransferSummary,
} from './transfer';
