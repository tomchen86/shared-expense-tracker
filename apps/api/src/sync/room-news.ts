import type {
  RoomNotice,
  UploadEventsResponse,
} from '@shared-expense/domain/api';
import type { ISql } from 'postgres';
import type { Rooms } from '../app';
import type { ApplicantFilter, RoomOrder } from './group-room';
import { memberDevices, storedNew, type LockedGroup } from './groups';

/**
 * What a request will tell the rooms of its groups once it has stored what it stores
 * (ADR-0052): the code that writes collects the orders in its transaction, and the route
 * hands them to the rooms after the commit. A request that stores nothing collects none.
 */
export class RoomNews {
  private readonly orders = new Map<string, RoomOrder[]>();

  private add(groupId: string, order: RoomOrder) {
    const orders = this.orders.get(groupId) ?? [];
    orders.push(order);
    this.orders.set(groupId, orders);
  }

  /**
   * The notice to the group's member devices as this transaction finds them, except
   * `except`: the room closes any other member connection (SYNC-362.1).
   */
  async toMembers(
    tx: ISql,
    groupId: string,
    notice: RoomNotice,
    except?: string,
  ) {
    this.add(groupId, {
      notify: notice,
      members: await memberDevices(tx, groupId),
      ...(except === undefined ? {} : { except }),
    });
  }

  /**
   * The `ledger` notice to the group's member devices but the one that sent the request,
   * when `stored`, what storing its events in the locked `group` answered, holds an event
   * the group did not have (SYNC-361.1).
   */
  async ledgerIfNew(
    tx: ISql,
    groupId: string,
    group: LockedGroup,
    stored: UploadEventsResponse,
    sender: string,
  ) {
    if (storedNew(group, stored))
      await this.toMembers(tx, groupId, 'ledger', sender);
  }

  /** The notice to one member device's connection. */
  toDevice(groupId: string, device: string, notice: RoomNotice) {
    this.add(groupId, { notify: notice, device });
  }

  /** A `ledger` notice to a device taken out of the group, and then its connection closed. */
  outOfGroup(groupId: string, device: string) {
    this.toDevice(groupId, device, 'ledger');
    this.add(groupId, { close: 'member', device });
  }

  /** Closes a member device's connection with no notice. */
  closeMember(groupId: string, device: string) {
    this.add(groupId, { close: 'member', device });
  }

  /** The `requests` notice to these connections of devices with a request. */
  toApplicants(groupId: string, applicants: ApplicantFilter) {
    this.add(groupId, { notify: 'requests', applicants });
  }

  /** Closes these connections of devices with a request. */
  closeApplicants(groupId: string, applicants: ApplicantFilter) {
    this.add(groupId, { close: 'applicants', applicants });
  }

  /** Moves the orders of `other` after these, for a request that collected them apart. */
  take(other: RoomNews) {
    for (const [groupId, orders] of other.orders) {
      for (const order of orders) this.add(groupId, order);
    }
  }

  /**
   * Tells each room its orders. A room that cannot be told is not tried again: the
   * request's answer is the same either way, and the next notice makes up for it.
   */
  async tell(rooms: Rooms) {
    await Promise.all(
      [...this.orders].map(([groupId, orders]) =>
        rooms.tell(groupId, orders).catch(() => undefined),
      ),
    );
  }
}
