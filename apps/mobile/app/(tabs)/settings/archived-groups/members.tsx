import { MembersScreen } from '../../../../src/groups/members-screen';

export default function ArchivedGroupMembersRoute() {
  return <MembersScreen base="/settings/archived-groups" />;
}
import { sheetReadError } from '../../../../src/shell/read-error';

export const ErrorBoundary = sheetReadError('common.close');
