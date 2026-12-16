import { Alert } from 'react-native';

/**
 * Says why a save of a group's name, its members or its categories stored nothing: the group
 * is a read-only copy by now (SYNC-460.1). The same alert as a save of one of its expenses or
 * repayments shows (LEDGER-221.1, LEDGER-376.1).
 */
export function alertReadOnlyCopy(what: 'name' | 'members' | 'categories') {
  Alert.alert(
    'Read-only Copy',
    `This group is a read-only copy. Its ${what} can't be changed.`,
  );
}
