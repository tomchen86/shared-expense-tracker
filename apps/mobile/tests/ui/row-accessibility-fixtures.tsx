import { MembersScreen } from '../../src/groups/members-screen';
import { StoreSheet } from '../../src/ledger/store-field';

jest.mock('../../src/shell', () => ({
  useLocalIdentity: () => ({ userId: 'me' }),
  useLocalDatabase: () => null,
}));
jest.mock('../../src/groups/use-group', () => ({
  useGroup: () => [
    {
      shared: true,
      archived: false,
      members: [{ id: 'one', userId: 'other', name: 'Alex' }],
      formerMembers: [],
    },
  ],
}));
jest.mock('../../src/sharing/api-address', () => ({ apiUrl: () => undefined }));
jest.mock('../../src/sharing/received-requests', () => ({
  refreshReceivedRequests: () => {},
  useReceivedRequests: () => ({
    requests: [{ deviceId: 'phone', memberId: null, name: 'Sam' }],
  }),
}));

export function MemberAndStoreRows() {
  return (
    <>
      <MembersScreen />
      <StoreSheet
        text=""
        recent={{
          stores: [
            {
              name: '書店',
              address: '和平路',
              latitude: null,
              longitude: null,
            },
          ],
          center: undefined,
        }}
        onPick={() => {}}
        onCancel={() => {}}
      />
    </>
  );
}
