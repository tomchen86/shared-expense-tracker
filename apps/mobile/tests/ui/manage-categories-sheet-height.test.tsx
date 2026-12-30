import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Dimensions, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { act, screen, waitFor, within } from '@testing-library/react-native';
import {
  ManageCategoriesScreen,
  ensureDefaultCategories,
} from '../../src/categories';
import { ManageCategoriesSheet } from '../../src/categories/manage-categories-screen';
import * as groups from '../../src/groups';
import { formPresentation } from '../../src/ui/form-presentation';
import { LocalDataGate } from '../../src/shell';
import { ensureLocalIdentity } from '../../src/shell/identity';
import { appMigrations } from '../../src/shell/migrations';
import { initializeDatabase, type Database } from '../../src/storage';
import { openNodeDatabase } from '../../src/storage/node';

// Where the Group Categories sheet is a native form sheet (iOS), its list is laid out as tall as
// its rows while the sheet fits its content, and native code sizes it to the sheet only when it
// finds it (#363). There the list carries its own bound, the sheet's full height; where the sheet
// is a full screen (Android), nothing changes. Only a device shows the layout itself: this checks
// that the bound reaches the list.

const TOP_INSET = 62;

let directory: string;
let database: Database;
let groupId: string;

beforeEach(async () => {
  directory = mkdtempSync(join(tmpdir(), 'manage-categories-sheet-height-'));
  database = openNodeDatabase(join(directory, 'app.db'));
  const identity = await initializeDatabase(
    database,
    appMigrations,
    false,
    async (tx) => {
      const identity = await ensureLocalIdentity(tx);
      await ensureDefaultCategories(tx, identity.personalSpaceId);
      return identity;
    },
  );
  await groups.createGroup(database, 'Brisbane', identity);
  [{ id: groupId }] = await groups.listGroups(database);
});

afterEach(async () => {
  jest.restoreAllMocks();
  await database.close();
  rmSync(directory, { recursive: true, force: true });
});

async function openCategories(index: typeof ManageCategoriesSheet) {
  const { width, height } = Dimensions.get('window');
  await renderRouter(
    {
      _layout: () => (
        <SafeAreaProvider
          initialMetrics={{
            frame: { x: 0, y: 0, width, height },
            insets: { top: TOP_INSET, left: 0, right: 0, bottom: 34 },
          }}
        >
          <LocalDataGate
            development={false}
            openDatabase={async () => database}
          >
            <Stack />
          </LocalDataGate>
        </SafeAreaProvider>
      ),
      index,
    },
    { initialUrl: `/?scopeKind=group&spaceId=${groupId}` },
  );
  return height - TOP_INSET;
}

function scroll() {
  const lists = screen.container.queryAll(
    (node) => String(node.type) === 'RCTScrollView',
  );
  expect(lists).toHaveLength(1);
  return lists[0];
}

test('Group Categories keeps its scroll view while reading the group', async () => {
  const read = Promise.withResolvers<groups.Group[]>();
  const stored = await groups.listGroups(database);
  jest.spyOn(groups, 'listGroups').mockReturnValue(read.promise);
  await openCategories(ManageCategoriesSheet);
  const list = scroll();
  expect(within(list).queryAllByText(/./)).toHaveLength(0);
  expect(within(list).queryAllByLabelText(/./)).toHaveLength(0);
  await act(async () => read.resolve(stored));
  expect(scroll()).toBe(list);
  expect(within(list).getByText('Shopping')).toBeOnTheScreen();
});

async function listMaxHeight(index: typeof ManageCategoriesSheet) {
  const fullHeight = await openCategories(index);
  await waitFor(() => expect(screen.getByText('Shopping')).toBeOnTheScreen());
  const list = scroll();
  return {
    maxHeight: StyleSheet.flatten(list.props.style)?.maxHeight,
    fullHeight,
  };
}

test('the Group Categories sheet bounds its list at the sheet full height where it is a native form sheet', async () => {
  const { maxHeight, fullHeight } = await listMaxHeight(ManageCategoriesSheet);
  // Typed from form-presentation.ts; Jest resolves the iOS file in the iOS project.
  const nativeFormSheet =
    (formPresentation.presentation as string) === 'formSheet';
  expect(maxHeight).toBe(nativeFormSheet ? fullHeight : undefined);
});

test('the pushed Manage Categories screen leaves its list unbounded', async () => {
  const { maxHeight } = await listMaxHeight(ManageCategoriesScreen);
  expect(maxHeight).toBeUndefined();
});
