const path = require('node:path');

const mobile = path.resolve(__dirname, '../../apps/mobile');
const withAndroidPhotoWrite = require(
  path.join(mobile, 'plugins/android-photo-write.cjs'),
);
const { plugins, android, ios, locales } = require(
  path.join(mobile, 'app.json'),
).expo;

const WRITE = 'android.permission.WRITE_EXTERNAL_STORAGE';
const INTERNET = { $: { 'android:name': 'android.permission.INTERNET' } };

/** The permissions the plugin leaves in a manifest that has `permissions`. */
async function permissionsFrom(permissions) {
  const config = withAndroidPhotoWrite({ name: 'app', slug: 'app' });
  const { modResults } = await config.mods.android.manifest({
    ...config,
    modRequest: {},
    modResults: { manifest: { $: {}, 'uses-permission': permissions } },
  });
  return modResults.manifest['uses-permission'];
}

test.each([
  ['has no write permission', []],
  ['has it for every version', [{ $: { 'android:name': WRITE } }]],
  [
    'has it up to another version',
    [{ $: { 'android:name': WRITE, 'android:maxSdkVersion': '32' } }],
  ],
])(
  'a manifest that %s gets it once, up to Android 10, over what a library declares',
  async (_, declared) => {
    expect(await permissionsFrom([INTERNET, ...declared])).toEqual([
      INTERNET,
      {
        $: {
          'android:name': WRITE,
          'android:maxSdkVersion': '29',
          'tools:replace': 'android:maxSdkVersion',
        },
      },
    ]);
  },
);

test('app.json applies the plugin, and blocks reading media and its location but not the write', () => {
  expect(plugins).toContain('./plugins/android-photo-write.cjs');
  expect(android.blockedPermissions).toEqual(
    expect.arrayContaining([
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.READ_MEDIA_VISUAL_USER_SELECTED',
      'android.permission.READ_MEDIA_IMAGES',
      'android.permission.READ_MEDIA_VIDEO',
      'android.permission.READ_MEDIA_AUDIO',
      'android.permission.ACCESS_MEDIA_LOCATION',
    ]),
  );
  expect(android.blockedPermissions).not.toContain(WRITE);
});

test('iOS is given a text for adding photos, and none for reading them', () => {
  // Left out, photosPermission would be the package's own text: only false gives none.
  expect(plugins).toContainEqual([
    'expo-media-library',
    expect.objectContaining({
      photosPermission: false,
      savePhotosPermission: expect.stringMatching(/\S/),
    }),
  ]);
  expect(ios.infoPlist).not.toHaveProperty('NSPhotoLibraryUsageDescription');
  for (const file of Object.values(locales)) {
    const texts = require(path.join(mobile, file)).ios;
    expect(texts).toHaveProperty(
      'NSPhotoLibraryAddUsageDescription',
      expect.stringMatching(/\S/),
    );
    expect(texts).not.toHaveProperty('NSPhotoLibraryUsageDescription');
  }
});
