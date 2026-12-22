import { MembersScreen } from '../../../../src/groups/members-screen';

export default function MatchedGroupMembersRoute() {
  return <MembersScreen base="/matched-group" />;
}
import { sheetReadError } from '../../../../src/shell/read-error';

export const ErrorBoundary = sheetReadError('common.close');
