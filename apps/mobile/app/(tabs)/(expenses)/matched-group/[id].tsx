import { GroupScreen } from '../../../../src/groups/group-screen';

/** A group that a search on the expense list found (LEDGER-441.1). */
export default function MatchedGroupRoute() {
  return <GroupScreen base="/matched-group" />;
}
export { GroupReadError as ErrorBoundary } from '../../../../src/shell/read-error';
