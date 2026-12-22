const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

// Expo's Asset.create writes through MediaStore from API 30. Both media-library
// and file-system declare storage write through API 32 in their library manifests.
module.exports = (config) =>
  withAndroidManifest(config, (mod) => {
    const manifest = AndroidConfig.Manifest.ensureToolsAvailable(
      mod.modResults,
    );
    const write = 'android.permission.WRITE_EXTERNAL_STORAGE';
    AndroidConfig.Permissions.ensurePermission(manifest, write);
    const permission = manifest.manifest['uses-permission'].find(
      (entry) => entry.$['android:name'] === write,
    );
    permission.$['android:maxSdkVersion'] = '29';
    permission.$['tools:replace'] = 'android:maxSdkVersion';
    return mod;
  });
