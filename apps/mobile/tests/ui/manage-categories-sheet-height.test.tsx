import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Dimensions, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { screen, waitFor } from '@testing-library/react-native';
import {
  ManageCategoriesScreen,
  ensureDefaultCategories,
} from '../../src/categories';
import { ManageCategoriesSheet } from '../../src/categories/manage-categories-screen';
import { createGroup, listGroups } from '../../src/groups';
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
  await createGroup(database, 'Brisbane', identity);
  [{ id: groupId }] = await listGroups(database);
});

afterEach(async () => {
  await database.close();
  rmSync(directory, { recursive: true, force: true });
});

async function listMaxHeight(index: typeof ManageCategoriesSheet) {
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
  // The list mounts once the group is read.
  const list = await waitFor(() => {
    const lists = screen.container.queryAll(
      (node) => String(node.type) === 'RCTScrollView',
    );
    expect(lists).toHaveLength(1);
    return lists[0];
  });
  return {
    maxHeight: StyleSheet.flatten(list.props.style)?.maxHeight,
    fullHeight: height - TOP_INSET,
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
