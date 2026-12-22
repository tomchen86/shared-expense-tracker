import { GroupScreen } from '../../../../src/groups/group-screen';

export default function ArchivedGroupRoute() {
  return <GroupScreen base="/settings/archived-groups" />;
}
export { GroupReadError as ErrorBoundary } from '../../../../src/shell/read-error';
